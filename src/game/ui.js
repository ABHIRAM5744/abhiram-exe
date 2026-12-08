// Menus: GitHub explorer (Tab), city map (M), pause (Esc), settings, missions + discovery toasts.
import { loadRepos, CATEGORIES, categoryOf, GH_USER } from './github.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ── settings (persisted) ──
export const DEFAULTS = { quality: 'auto', volume: 0.8, sens: 1, time: 'storm', rain: 'auto', bloom: 0.55, grain: true, char: 'explorer' };
export const settings = (() => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('abhiram.v3') || '{}') }; } catch { return { ...DEFAULTS }; } })();
export const saveSettings = () => { try { localStorage.setItem('abhiram.v3', JSON.stringify(settings)); } catch {} };

export function createUI({ onTravel, onSettings, interact, mapBg, mapRange, worldBg = null, worldRange = 1024, zones = [], onZone = () => {}, roads = [] }) {
  let mapMode = 'city';
  const panels = ['gh', 'map', 'pause', 'settings', 'zones'];
  const open = id => { panels.forEach(p => $(p).classList.toggle('hidden', p !== id)); state.open = id; };
  const close = () => { panels.forEach(p => $(p).classList.add('hidden')); state.open = null; };
  const state = { open: null, paused: false };

  // ── GitHub explorer ──
  let repos = [], cat = 'All', q = '';
  const chips = $('gh-cats');
  chips.innerHTML = ['All', ...CATEGORIES].map(c => `<button data-c="${esc(c)}" class="${c === 'All' ? 'on' : ''}">${esc(c)}</button>`).join('');
  chips.onclick = e => { const b = e.target.closest('button'); if (!b) return; cat = b.dataset.c; chips.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); renderRepos(); };
  $('gh-q').addEventListener('input', e => { q = e.target.value.toLowerCase(); renderRepos(); });
  $('gh-q').addEventListener('keydown', e => e.stopPropagation());
  function renderRepos() {
    const list = repos.filter(r => (cat === 'All' || r.cat === cat) && (!q || (r.name + ' ' + r.language + ' ' + r.description + ' ' + r.topics.join(' ')).toLowerCase().includes(q)));
    $('gh-list').innerHTML = list.length ? list.map(r => `
      <div class="repo">
        <div class="r-top"><b>${esc(r.name)}</b><span>${r.stars ? '★ ' + esc(r.stars) : ''}</span></div>
        ${r.description ? `<p>${esc(r.description)}</p>` : ''}
        <div class="r-meta">${r.language ? `<i>${esc(r.language)}</i>` : ''}<i>${esc(r.cat)}</i>${r.updated ? `<i>updated ${esc(r.updated)}</i>` : ''}${r.topics.slice(0, 4).map(t => `<i>#${esc(t)}</i>`).join('')}</div>
        <div class="r-links"><a href="${esc(r.url)}" target="_blank" rel="noopener">SOURCE</a>${r.homepage ? `<a class="primary" href="${esc(r.homepage)}" target="_blank" rel="noopener">LIVE</a>` : ''}</div>
      </div>`).join('') : '<p class="empty">No repositories match that search.</p>';
    $('gh-count').textContent = `${list.length} of ${repos.length} repositories`;
  }
  loadRepos().then(({ list, live }) => {
    repos = list.map(r => ({ ...r, cat: categoryOf(r.name) }));
    $('gh-src').textContent = live ? `Live from api.github.com/${GH_USER}` : `Offline snapshot of github.com/${GH_USER} (7 Dec 2026)`;
    renderRepos();
  });

  // ── map ──
  const mc = $('map-c'), mg = mc.getContext('2d');
  let mapHits = [];
  function drawMap(player, yaw = 0) {
    const W = mc.width = mc.clientWidth * devicePixelRatio, H = mc.height = mc.clientHeight * devicePixelRatio;
    const S = Math.min(W, H), ox = (W - S) / 2, oy = (H - S) / 2, dpr = devicePixelRatio;
    if (typeof worldBg === 'function') worldBg = worldBg();          // built the first time the world map opens
    const world = mapMode === 'world' && worldBg, R = world ? worldRange : mapRange;
    const P = (x, z) => [ox + (x / R * 0.5 + 0.5) * S, oy + (z / R * 0.5 + 0.5) * S];
    mg.fillStyle = '#0d1116'; mg.fillRect(0, 0, W, H);
    mg.drawImage(world ? worldBg : mapBg, ox, oy, S, S);
    mapHits = [];
    mg.font = `600 ${11 * dpr}px Inter, Arial, sans-serif`;
    if (world) {
      // highways, then every town / playground as a labelled, tappable marker
      mg.strokeStyle = 'rgba(255,214,120,.95)'; mg.lineWidth = 3 * dpr; mg.lineCap = 'round';
      for (const r of roads) { mg.beginPath(); r.samples.forEach((p, i) => { const [x, y] = P(p.x, p.z); i ? mg.lineTo(x, y) : mg.moveTo(x, y); }); mg.stroke(); }
      mg.font = `700 ${13 * dpr}px Inter, Arial, sans-serif`;
      for (const z of zones) {
        const [x, y] = P(z.pos.x, z.pos.z);
        mg.fillStyle = z.color || '#27e1ff'; mg.strokeStyle = '#fff'; mg.lineWidth = 2 * dpr; mg.beginPath(); mg.arc(x, y, 8 * dpr, 0, 7); mg.fill(); mg.stroke();
        mg.textAlign = 'center'; mg.lineWidth = 4 * dpr; mg.strokeStyle = 'rgba(10,12,16,.85)'; mg.strokeText(z.name, x, y - 14 * dpr); mg.fillStyle = '#f2f4f7'; mg.fillText(z.name, x, y - 14 * dpr);
        mapHits.push({ x: x / dpr, y: y / dpr, zone: z });
      }
    }
    for (const it of world ? [] : interact) {
      const [x, y] = P(it.pos.x, it.pos.z); const r = (it.type === 'link' ? 4 : 7) * dpr;
      mg.fillStyle = it.color; mg.strokeStyle = '#fff'; mg.lineWidth = 2 * dpr; mg.beginPath(); mg.arc(x, y, r, 0, 7); mg.fill(); mg.stroke();
      if (it.type !== 'link') {
        const label = it.type === 'profile' ? (it.data.id === 'identity' ? 'Observatory · identity terminal' : 'Player 1 HQ') : `${it.data.level}. ${it.data.name}`;
        const under = it.data.id === 'identity'; mg.textAlign = under ? 'center' : it.pos.x < -10 ? 'right' : 'left'; const tx = under ? x : x + (it.pos.x < -10 ? -11 : 11) * dpr; const ty = under ? y + 22 * dpr : y + 4 * dpr;
        mg.lineWidth = 4 * dpr; mg.strokeStyle = 'rgba(10,12,16,.85)'; mg.strokeText(label, tx, ty); mg.fillStyle = '#f2f4f7'; mg.fillText(label, tx, ty);
      }
      mapHits.push({ x: x / dpr, y: y / dpr, it });
    }
    const [px, py] = P(player.x, player.z);
    mg.save(); mg.translate(px, py); mg.rotate(-yaw + Math.PI); mg.fillStyle = '#fff'; mg.strokeStyle = '#0b84ff'; mg.lineWidth = 3 * dpr;
    mg.beginPath(); mg.moveTo(0, -11 * dpr); mg.lineTo(7 * dpr, 8 * dpr); mg.lineTo(0, 4 * dpr); mg.lineTo(-7 * dpr, 8 * dpr); mg.closePath(); mg.stroke(); mg.fill(); mg.restore();
  }
  mc.addEventListener('click', e => {
    const r = mc.getBoundingClientRect(); let best = null, bd = 30;
    for (const h of mapHits) { const d = Math.hypot(h.x - (e.clientX - r.left), h.y - (e.clientY - r.top)); if (d < bd) { bd = d; best = h.it || h.zone; } }
    const hit = mapHits.find(h => h.it === best || h.zone === best);
    if (best) { close(); hit && hit.zone ? onZone(hit.zone) : onTravel(best); }
  });

  // ── settings ──
  const S = $('settings-form');
  function syncForm() { for (const [k, v] of Object.entries(settings)) { const el = S.elements[k]; if (!el) continue; el.type === 'checkbox' ? (el.checked = v) : (el.value = v); } }
  S.addEventListener('input', e => { const el = e.target; settings[el.name] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value; saveSettings(); onSettings(settings); });
  S.addEventListener('submit', e => e.preventDefault());
  $('set-reset').onclick = () => { Object.assign(settings, DEFAULTS); saveSettings(); syncForm(); onSettings(settings); };
  syncForm();

  // ── pause menu buttons ──
  $('pause').addEventListener('click', e => {
    const a = e.target.closest('[data-go]')?.dataset.go; if (!a) return;
    if (a === 'resume') close(); else open(a);
  });
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = close);

  // ── missions ──
  const missions = [
    { id: 'm1', title: 'Enter the city', hint: 'Walk to the glowing ABHIRAM.EXE monument in Neon Plaza' },
    { id: 'm2', title: 'Discover the security lab', hint: 'Find the VIRUS // Voice SOC or CipherPulse pavilion' },
    { id: 'm3', title: 'Access the AI lab', hint: 'Open the NeuroQueue or SHL Recommender pavilion' },
    { id: 'm4', title: 'Explore the GitHub network', hint: 'Press Tab or tap ⌘ to open the repository explorer' },
    { id: 'm5', title: 'Reach the observatory', hint: 'Take the ramp west of the ring road up to the identity terminal' },
  ];
  const done = new Set();
  function renderMission() {
    const next = missions.find(m => !done.has(m.id));
    $('obj').innerHTML = next ? `<b>MISSION ${missions.indexOf(next) + 1}/5 · ${esc(next.title)}</b><span>${esc(next.hint)}</span>` : `<b>ALL MISSIONS COMPLETE</b><span>Thanks for exploring. Say hi on LinkedIn.</span>`;
  }
  function complete(id) {
    if (done.has(id)) return; done.add(id);
    const m = missions.find(x => x.id === id); toast(`MISSION COMPLETE · ${m.title}`); renderMission();
  }
  renderMission();
  let toastT;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); t.classList.remove('go'); void t.offsetWidth; t.classList.add('go'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 3400); }

  return {
    state, open, close, toast, complete, drawMap,
    setMapMode(m) { mapMode = m; },
    get mapMode() { return mapMode; },
    toggle(id) { state.open === id ? close() : open(id); if (id === 'gh' && state.open === 'gh') complete('m4'); },
  };
}
