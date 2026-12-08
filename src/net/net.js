// Multiplayer client: account API, WebSocket session, remote players (interpolated avatars with name tags),
// chat, online count, reconnect. Server messages are data: names and chat text only ever reach the DOM as text.
import * as THREE from 'three';
import { createAvatar } from '../engine/avatar.js';

const SESSION_KEY = 'abhiram.session';
const $ = id => document.getElementById(id);
export const loadSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; } };
const saveSession = s => { try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); } catch {} };

export async function serverAvailable() {
  if (location.protocol === 'file:') return false;
  // two tries with a generous timeout: the first frames (shader compiles) can block the page for seconds on slow
  // devices, and a sleeping Render instance takes a while to wake up
  for (let k = 0; k < 2; k++) {
    try { const r = await fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(15000) }); if (r.status === 404) return false; if (r.ok) { const j = await r.json(); if (j && j.ok === true) return true; } } catch { }
    await new Promise(res => setTimeout(res, 1500));
  }
  return false;
}
export async function auth(kind, name, password) {
  const r = await fetch(`/api/${kind}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, password }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Could not ${kind === 'login' ? 'sign in' : 'create the account'} (${r.status}).`);
  saveSession({ token: j.token, name: j.name }); return j;
}
export async function logout() { const s = loadSession(); saveSession(null); if (s) fetch('/api/logout', { method: 'POST', headers: { authorization: 'Bearer ' + s.token } }).catch(() => {}); }

export function createNet({ scene, assets, player, toast, makeCar = null }) {
  const remotes = new Map(); let ws = null, me = null, wantOnline = false, retry = 0, retryT = null, lastSend = 0, lastPos = new THREE.Vector3(1e9, 0, 0), lastA = -1, lastRy = 0;
  let clockOffset = 0, unread = 0; const status = t => { $('chat-status').textContent = t; };
  const online = () => { const n = remotes.size + (me ? 1 : 0); const el = $('online'); el.hidden = !me; el.textContent = `${n} explorer${n === 1 ? '' : 's'} online`; };

  // ── chat UI ──
  const log = $('chat-log'), chatBox = $('chat');
  function line(name, text, sys = false) {
    const p = document.createElement('p');
    if (sys) { p.className = 'sys'; p.textContent = text; }
    else { const w = document.createElement('span'); w.className = 'who'; w.textContent = name; w.style.color = name === me?.name ? '#27e1ff' : '#ffd23d'; p.append(w, document.createTextNode(text)); }
    log.append(p); while (log.children.length > 120) log.firstChild.remove(); log.scrollTop = log.scrollHeight;
    if (chatBox.classList.contains('hidden') && !sys) { unread++; const b = $('chat-badge'); b.hidden = false; b.textContent = unread > 9 ? '9+' : unread; }
  }
  function openChat(focus = true) { chatBox.classList.remove('hidden'); unread = 0; $('chat-badge').hidden = true; log.scrollTop = log.scrollHeight; if (focus) $('chat-in').focus(); }
  function closeChat() { chatBox.classList.add('hidden'); $('chat-in').blur(); }
  $('btn-chat').onclick = () => chatBox.classList.contains('hidden') ? openChat() : closeChat();
  $('chat-x').onclick = closeChat;
  $('chat-in').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeChat(); });
  $('chat-in').addEventListener('keyup', e => e.stopPropagation());
  $('chat-form').addEventListener('submit', e => {
    e.preventDefault(); const t = $('chat-in').value.trim(); if (!t) return;
    if (!ws || ws.readyState !== 1) { line('', me ? 'Reconnecting… message not sent.' : 'Sign in on the start screen to chat with other explorers.', true); return; }
    ws.send(JSON.stringify({ t: 'chat', text: t })); $('chat-in').value = '';
  });
  addEventListener('keydown', e => { if (e.key === 'Enter' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && wantOnline) { e.preventDefault(); openChat(); } });

  // ── remote players ──
  function addRemote(p) {
    if (!me || p.id === me.id || remotes.has(p.id)) return;
    const avatar = createAvatar({ assets, charId: p.char, scene, name: p.name });
    avatar.group.position.set(p.x, p.y, p.z); avatar.group.rotation.y = p.ry;
    remotes.set(p.id, { id: p.id, name: p.name, char: p.char, avatar, buf: [{ t: Date.now() + clockOffset, x: p.x, y: p.y, z: p.z, ry: p.ry, a: p.a || 0 }], speed: 0, prev: new THREE.Vector3(p.x, p.y, p.z) });
  }
  function removeRemote(id) { const r = remotes.get(id); if (!r) return; r.avatar.dispose(); if (r.car) scene.remove(r.car); remotes.delete(id); }
  function clearRemotes() { for (const id of [...remotes.keys()]) removeRemote(id); }

  function onMessage(m) {
    if (m.t === 'welcome') {
      me = m.you; retry = 0; clearRemotes(); for (const p of m.players) addRemote(p);
      log.textContent = ''; for (const c of m.chat || []) line(c.name, c.text);
      unread = 0; $('chat-badge').hidden = true; // history isn't news
      line('', `You joined as ${me.name}. Press Enter to chat.`, true); status('online'); online();
      lastPos.set(1e9, 0, 0); // force an immediate position send
    } else if (m.t === 'join') { addRemote(m.p); line('', `${m.p.name} entered the city`, true); online(); }
    else if (m.t === 'leave') { const r = remotes.get(m.id); if (r) line('', `${r.name} left`, true); removeRemote(m.id); online(); }
    else if (m.t === 'snap') {
      clockOffset += ((m.ts - Date.now()) - clockOffset) * 0.1;
      for (const [id, x, y, z, ry, a] of m.p) { const r = remotes.get(id); if (!r) continue; r.buf.push({ t: m.ts, x, y, z, ry, a }); if (r.buf.length > 30) r.buf.shift(); }
    } else if (m.t === 'chat') line(m.m.name, m.m.text);
    else if (m.t === 'char') { const r = remotes.get(m.id); if (r) { const s = r.buf[r.buf.length - 1]; r.avatar.dispose(); r.avatar = createAvatar({ assets, charId: m.char, scene, name: r.name }); r.char = m.char; r.avatar.group.position.set(s.x, s.y, s.z); } }
    else if (m.t === 'emote') remotes.get(m.id)?.avatar.interact();
    else if (m.t === 'error') {
      if (m.code === 'slow') line('', m.msg, true);
      else { toast && toast(m.msg); line('', m.msg, true); if (m.code === 'auth' || m.code === 'replaced') { wantOnline = false; if (m.code === 'auth') saveSession(null); } }
    }
  }

  function connect() {
    const s = loadSession(); if (!s) return;
    wantOnline = true; clearTimeout(retryT); status('connecting…');
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}/ws`);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', token: s.token, char: player.charId }));
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } onMessage(m); };
    ws.onclose = e => {
      const wasMe = !!me; me = null; clearRemotes(); online();
      if (!wantOnline || [4003, 4005].includes(e.code)) { status(e.code === 4005 ? 'signed in elsewhere' : 'offline'); wantOnline = wantOnline && ![4003, 4005].includes(e.code); return; }
      const wait = Math.min(15000, 1000 * 2 ** retry++); status(`reconnecting in ${Math.round(wait / 1000)}s`); if (wasMe) line('', 'Connection lost. Reconnecting…', true);
      retryT = setTimeout(connect, wait);
    };
  }
  // say goodbye when the tab closes so others see us leave at once (not at the next heartbeat)
  addEventListener('pagehide', () => { if (ws && ws.readyState === 1) ws.close(1000, 'bye'); });
  function disconnect() { wantOnline = false; clearTimeout(retryT); if (ws) ws.close(1000); ws = null; me = null; clearRemotes(); online(); status('offline'); }
  function setChar(id) { if (ws && ws.readyState === 1 && me) ws.send(JSON.stringify({ t: 'char', char: id })); }
  function emote() { if (ws && ws.readyState === 1 && me) ws.send(JSON.stringify({ t: 'emote' })); }

  const tmp = new THREE.Vector3();
  function update(dt) {
    // send own state at up to 10 Hz when moving, otherwise a keep-alive every 2 s
    const now = performance.now();
    if (ws && ws.readyState === 1 && me) {
      const p = player.root.position, a = player.driving ? 3 : player.anim, moved = p.distanceTo(lastPos);
      if ((now - lastSend > 100 && (moved > 0.05 || a !== lastA || Math.abs(player.st.yaw - lastRy) > 0.05)) || now - lastSend > 2000) {
        ws.send(JSON.stringify({ t: 'state', x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), ry: +player.st.yaw.toFixed(3), a, tp: moved > 25 ? 1 : 0 }));
        lastSend = now; lastPos.copy(p); lastA = a; lastRy = player.st.yaw;
      }
    }
    // remote players: render 150 ms in the past and interpolate between the two surrounding snapshots
    const rt = Date.now() + clockOffset - 150;
    for (const r of remotes.values()) {
      const b = r.buf; let i = b.length - 1; while (i > 0 && b[i - 1].t > rt) i--;
      const s0 = b[Math.max(0, i - 1)], s1 = b[i];
      const k = s1.t === s0.t ? 1 : THREE.MathUtils.clamp((rt - s0.t) / (s1.t - s0.t), 0, 1);
      const g = r.avatar.group;
      if (Math.hypot(s1.x - g.position.x, s1.z - g.position.z) > 25) g.position.set(s1.x, s1.y, s1.z); // teleported
      else g.position.set(s0.x + (s1.x - s0.x) * k, s0.y + (s1.y - s0.y) * k, s0.z + (s1.z - s0.z) * k);
      let d = s1.ry - s0.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y = s0.ry + d * k;
      const sp = tmp.copy(g.position).sub(r.prev).setY(0).length() / Math.max(dt, 1e-3); r.prev.copy(g.position);
      r.speed += ((s1.a === 0 ? 0 : sp) - r.speed) * Math.min(1, dt * 6);
      // remote player in a car: show a car (with their name tag on it) instead of the walking avatar
      const inCar = s1.a === 3 && makeCar;
      if (inCar && !r.car) { r.car = makeCar('#9aa7b8'); }
      if (r.car) { r.car.visible = !!inCar; if (inCar) { r.car.position.copy(g.position); r.car.rotation.set(0, g.rotation.y, 0); } }
      r.avatar.model.visible = !inCar;
      r.avatar.update(dt, inCar ? 0 : r.speed, true, false);
    }
  }
  return { connect, disconnect, update, setChar, emote, openChat, get online() { return !!me; }, get remotes() { return remotes; } };
}
