// Title-screen lobby: character picker, sign in / create account (when the multiplayer server is reachable),
// resume a saved session, or explore solo. Calls begin(online) once the player is ready.
import { CHARACTERS } from '../game/characters.js';
import { serverAvailable, auth, loadSession, logout } from './net.js';

const $ = id => document.getElementById(id);
export async function initLobby({ player, net, begin, settings, saveSettings }) {
  // ── characters ──
  const pick = $('char-pick'), avail = new Set(player.available.map(c => c.id));
  const list = CHARACTERS.filter(c => avail.has(c.id));
  pick.innerHTML = '';
  for (const c of list) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ch'; b.setAttribute('role', 'radio'); b.dataset.id = c.id;
    const t = document.createElement('b'); const dot = document.createElement('i'); dot.style.background = c.glow; t.append(dot, document.createTextNode(c.name));
    const s = document.createElement('span'); s.textContent = c.blurb; b.append(t, s); pick.append(b);
  }
  const select = id => {
    pick.querySelectorAll('.ch').forEach(b => b.setAttribute('aria-checked', String(b.dataset.id === id)));
    settings.char = id; saveSettings(); player.setCharacter(id); net.setChar(id);
  };
  pick.onclick = e => { const b = e.target.closest('.ch'); if (b) select(b.dataset.id); };
  pick.onkeydown = e => { if (!/Arrow/.test(e.key)) return; const ids = list.map(c => c.id); const i = ids.indexOf(settings.char); select(ids[(i + (/Right|Down/.test(e.key) ? 1 : ids.length - 1)) % ids.length]); pick.querySelector('[aria-checked=true]').focus(); e.preventDefault(); };
  select(avail.has(settings.char) ? settings.char : list[0].id);

  // ── multiplayer ──
  $('start').onclick = () => begin(false);
  const note = $('mp-note'), form = $('auth-form'), sess = $('mp-session');
  const up = await serverAvailable();
  if (!up) { note.textContent = 'Multiplayer runs on the Render server. This copy is solo-only, so explore offline.'; return; }
  let mode = 'login';
  const showSession = () => { const s = loadSession(); sess.hidden = !s; form.hidden = !!s; note.textContent = s ? '' : 'Sign in to see other explorers and chat. New here? Create an account: just a name and a password.'; note.hidden = !!s; if (s) $('mp-name').textContent = s.name; };
  showSession();
  $('auth-tabs').onclick = e => { const b = e.target.closest('button'); if (!b) return; mode = b.dataset.k; $('auth-tabs').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('auth-go').textContent = mode === 'login' ? 'Sign in & play online' : 'Create account & play'; $('auth-pass').autocomplete = mode === 'login' ? 'current-password' : 'new-password'; $('auth-err').textContent = ''; };
  for (const id of ['auth-name', 'auth-pass']) { $(id).addEventListener('keydown', e => e.stopPropagation()); $(id).addEventListener('keyup', e => e.stopPropagation()); }
  form.onsubmit = async e => {
    e.preventDefault(); const go = $('auth-go'); go.disabled = true; $('auth-err').textContent = '';
    try { await auth(mode, $('auth-name').value.trim(), $('auth-pass').value); $('auth-pass').value = ''; begin(true); }
    catch (err) { $('auth-err').textContent = err.message; }
    finally { go.disabled = false; }
  };
  $('mp-continue').onclick = () => begin(true);
  $('mp-out').onclick = async () => { await logout(); showSession(); };
}
