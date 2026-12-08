import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { generateHeightfield, buildTerrainMesh, fieldTexture, wetU } from './engine/terrain.js';
import { createGrass, createForest } from './engine/vegetation.js';
import { createPhysics } from './engine/physics.js';
import { createCharacter } from './engine/character.js';
import { createEnvironment, dayU } from './engine/environment.js';
import { createWeather } from './engine/weather.js';
import { createMaterialLibrary, winTime } from './engine/materials.js';
import { buildCity } from './game/city.js';
import { createEffects } from './engine/effects.js';
import { createPost } from './engine/post.js';
import { createAudio } from './engine/audio.js';
import { buildWorld } from './game/world.js';
import { L } from './game/layout.js';
import { createUI, settings, saveSettings } from './game/ui.js';
import { buildPlaygrounds } from './game/playgrounds.js';
import { createNet } from './net/net.js';
import { initLobby } from './net/lobby.js';
import { PROFILE, POWERUPS } from './game/data.js';
import { CHARACTERS, MODELS, CREDITS } from './game/characters.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const coarse = matchMedia('(pointer:coarse)').matches;
const qp = new URLSearchParams(location.search);
const qset = settings.quality;
const low = qp.has('hq') ? false : qp.has('low') || qset === 'low' || (qset === 'auto' && (coarse || Math.min(innerWidth, innerHeight) < 700));
const DPR_CAP = { low: 1.2, medium: 1.35, ultra: 2 }[qset] || (low ? 1.4 : 1.6);
let dpr = Math.min(devicePixelRatio || 1, DPR_CAP);
const quality = { low, dpr };
const setStatus = (txt, p) => { $('load-txt').textContent = txt; if (p != null) $('load-bar').style.width = Math.round(p * 100) + '%'; };

// ── renderer ──
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight);
// If the browser resets the GPU (driver hiccup, phone memory pressure) the canvas goes black: say so and recover.
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); const n = document.getElementById('gpu-lost'); if (n) n.hidden = false; setTimeout(() => location.reload(), 2500); });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 5000);

// ── load assets ──
const manager = new THREE.LoadingManager();
manager.onProgress = (url, a, b) => setStatus(`Loading assets  ${a}/${b}`, a / b * 0.75);
const gltfL = new GLTFLoader(manager), texL = new THREE.TextureLoader(manager), fontL = new FontLoader(manager);
const CITY_ASSETS = ['tower_fins', 'tower_crown', 'tower_block', 'apartment', 'lab_cyan', 'lab_magenta', 'storefront', 'streetlight', 'traffic_signal', 'electrical_box', 'barrier', 'bench', 'trash_bin', 'manhole', 'drain', 'street_sign', 'billboard', 'server_rack', 'kiosk', 'monitor', 'workstation', 'security_camera', 'control_panel', 'planter_tree_a', 'planter_tree_b', 'planter_bush', 'car'];
const load = (l, url) => new Promise((res, rej) => l.load(url, res, undefined, rej));
const tex = url => load(texL, 'assets/textures/' + url).then(t => { t.colorSpace = /bump|rough|water/.test(url) ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; return t; });

(async function boot() {
  const cityModels = {};
  const gear = {};
  const [avatar, anims, font, grass, brick, brickBump, brickRough, wood, woodBump, woodRough, waterN] = await Promise.all([
    load(gltfL, 'assets/models/Xbot.glb').then(g => { ['backpack', 'visor', 'belt'].forEach(n => load(gltfL, `assets/models/character/${n}.glb`).then(x => { gear[n] = x; })); return g; }), Promise.resolve(null),
    load(fontL, 'assets/fonts/helvetiker_bold.typeface.json').catch(() => null),
    ...CITY_ASSETS.map(n => load(gltfL, `assets/models/city/${n}.glb`).then(g => { cityModels[n] = g; })),
    tex('grass.jpg'), tex('brick_diffuse.jpg'), tex('brick_bump.jpg'), tex('brick_roughness.jpg'), tex('wood_diffuse.jpg'), tex('wood_bump.jpg'), tex('wood_roughness.jpg'), tex('waternormals.jpg'),
  ].map((p, i) => i >= 3 && i < 3 + CITY_ASSETS.length ? p : p)).then(r => [r[0], r[1], r[2], ...r.slice(3 + CITY_ASSETS.length)]);
  setStatus('Generating terrain', 0.8); await frame();
  const field = generateHeightfield(5744);
  const terrain = buildTerrainMesh(field, grass, quality); scene.add(terrain);
  setStatus('Growing grass and forest', 0.88); await frame();
  const env = createEnvironment({ scene, renderer, waterNormals: waterN, quality });
  const fieldTex = fieldTexture(field);
  const grassSys = createGrass(fieldTex, quality); scene.add(grassSys.mesh);
  const lib = createMaterialLibrary(quality, wetU);
  const physics = createPhysics(field);
  const forest = createForest(field, quality, scene); physics.circles.push(...forest.colliders);
  setStatus('Building Neon District', 0.94); await frame();
  const effects = createEffects(renderer);
  const weather = createWeather(scene, quality, fieldTex, physics);
  const world = buildWorld({ scene, field, physics, textures: { brick, brickBump, brickRough, wood, woodBump, woodRough }, font, quality, effects, models: cityModels, lib, weather });
  const city = buildCity({ scene, field, physics, models: cityModels, lib, quality, weather, interactItems: world.interact, camera });
  const play = buildPlaygrounds({ scene, field, physics, lib, textures: { wood }, interact: world.interact });
  city.emitters.push(...world.emitters, ...play.emitters); city.addStreaks(); weather.buildDrips();
  await Promise.all(['backpack', 'visor', 'belt'].map(n => gear[n] ? null : load(gltfL, `assets/models/character/${n}.glb`).then(x => { gear[n] = x; }).catch(() => {})));
  // extra characters load in parallel with the city; a failed one simply drops out of the picker
  const charAssets = { xbot: avatar, gear };
  await Promise.all(Object.entries(MODELS).filter(([k]) => k !== 'xbot').map(([k, m]) => load(gltfL, m.url).then(g => { charAssets[k] = g; }).catch(e => console.warn('character', k, e))));
  const available = CHARACTERS.filter(c => charAssets[c.model]);
  const startChar = available.find(c => c.id === settings.char) ? settings.char : 'explorer';
  const player = createCharacter({ assets: charAssets, charId: startChar, scene, physics, field, spawn: L.SPAWN });
  player.assets = charAssets; player.available = available;
  const birds = { update() {} };
  const post = createPost(renderer, scene, camera, quality); post.resize(innerWidth, innerHeight, dpr);
  const audio = createAudio();
  setStatus('Ready', 1);
  start({ field, env, grassSys, forest, physics, effects, world, player, birds, post, audio, weather, city, play });
})().catch(e => { console.error(e); setStatus('Could not start: ' + e.message); });
const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

function mapBackground(field, range) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S), n = new THREE.Vector3();
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const wx = (x / S - 0.5) * 2 * range, wz = (y / S - 0.5) * 2 * range, h = field.height(wx, wz); field.normal(wx, wz, n);
    const shade = 0.55 + 0.45 * Math.max(0, n.x * -0.5 + n.y * 0.7 + n.z * -0.5);
    let col = h < L.WATER ? [40, 92, 120] : h > 30 ? [120, 118, 110] : [70 + h * 0.8, 104 + h * 0.6, 58];
    const p = field.path(wx, wz); col = col.map((v, i) => v * (1 - p) + [196, 182, 150][i] * p);
    if (Math.hypot(wx, wz) < L.PLAZA_R + 1.5) col = [200, 195, 185];
    const k = (y * S + x) * 4; im.data[k] = col[0] * shade; im.data[k + 1] = col[1] * shade; im.data[k + 2] = col[2] * shade; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0); return c;
}

function start(G) {
  const { field, env, grassSys, forest, physics, effects, world, player, birds, post, audio, weather, city, play } = G;
  const MAP_R = 190;
  // ── UI ──
  const card = $('card'), inv = $('inv'), prompt = $('prompt');
  const seen = new Set();
  const levelItems = world.interact.filter(i => i.type !== 'link' && i.data.id !== 'identity');
  const ui = createUI({ interact: world.interact, mapBg: mapBackground(field, MAP_R), mapRange: MAP_R, onTravel: it => { stopTour(); travel(it, true); }, onSettings: applySettings });
  function openCard(it) {
    if (it.type === 'profile') return openInv(it);
    let p = it.data; inv.classList.add('hidden');
    if (it.type === 'link') { const mail = p.url.startsWith('mailto:'); p = { name: p.name, color: it.color, tagline: 'Contact', tech: [], desc: mail ? p.url.slice(7) : p.url.replace('https://', ''), live: p.url, link: true }; }
    card.style.setProperty('--c', p.color);
    $('c-level').textContent = p.link ? 'OVERLOOK · CONTACT' : `LEVEL ${String(p.level).padStart(2, '0')} / 12`;
    $('c-name').textContent = p.name; $('c-tag').textContent = p.tagline; $('c-desc').textContent = p.desc;
    $('c-tech').innerHTML = (p.tech || []).map(t => `<span>${esc(t)}</span>`).join('');
    $('c-extra').innerHTML = (p.extra || []).map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">▸ ${esc(n)}</a>`).join('');
    $('c-actions').innerHTML = (p.live ? `<a class="primary" href="${esc(p.live)}" target="_blank" rel="noopener">${p.link ? 'Open ' + esc(p.name.toLowerCase()) : 'Play live'}</a>` : '') + (p.repo ? `<a href="${esc(p.repo)}" target="_blank" rel="noopener">View source</a>` : '');
    card.classList.remove('hidden'); card.scrollTop = 0; audio.blip(660);
    effects.burst(it.pos.x, it.pos.y + 0.1, it.pos.z); player.interact(it.pos); net.emote();
    if (it.type === 'project') {
      if (!seen.has(it)) ui.toast(`Discovered · ${p.name}`);
      seen.add(it); it.btn && it.btn.classList.add('seen');
      if (['virus', 'cipherpulse'].includes(p.id)) ui.complete('m2');
      if (['neuroqueue', 'shl'].includes(p.id)) ui.complete('m3');
      if (p.id === 'archive') ui.complete('m4');
    }
  }
  function openInv(it) {
    card.classList.add('hidden');
    $('p-name').textContent = PROFILE.name; $('p-title').textContent = PROFILE.title;
    $('p-stats').innerHTML = PROFILE.stats.map(([k, v]) => `<li><b>${esc(k)}</b>${esc(v)}</li>`).join('');
    $('p-power').innerHTML = POWERUPS.map(p => `<span>${esc(p.name)}</span>`).join('');
    const Lk = PROFILE.links;
    $('p-links').innerHTML = `<a class="primary" href="${Lk.github}" target="_blank" rel="noopener">GitHub</a><a href="${Lk.linkedin}" target="_blank" rel="noopener">LinkedIn</a><a href="${Lk.instagram}" target="_blank" rel="noopener">Instagram</a><a href="${Lk.email}">Email</a>`;
    inv.classList.remove('hidden'); audio.blip(520); if (it) player.interact(it.pos);
    if (it) { seen.add(it); it.btn && it.btn.classList.add('seen'); if (it.data.id === 'identity') ui.complete('m5'); }
  }
  const closeAll = () => { card.classList.add('hidden'); inv.classList.add('hidden'); };
  $('card-x').onclick = closeAll; $('inv-x').onclick = closeAll;
  // level bar
  const lb = $('levelbar');
  levelItems.forEach(it => { const b = document.createElement('button'); b.textContent = it.type === 'profile' ? 'P1' : it.data.level; b.title = it.data.name; b.style.setProperty('--c', it.color); it.btn = b; b.onclick = () => { stopTour(); travel(it, true); }; lb.appendChild(b); });
  $('btn-map').onclick = () => { closeAll(); ui.toggle('map'); };
  // ── World panel: playgrounds + time of day ──
  const idItem = world.interact.find(i => i.data.id === 'identity');
  const ZONES = [
    { id: 'plaza', name: 'Neon Plaza', blurb: 'The ABHIRAM.EXE monument and all 12 project pavilions', pos: new THREE.Vector3(L.SPAWN.x, 0, L.SPAWN.z), look: new THREE.Vector3(0, 0, 0) },
    { id: 'overlook', name: 'Mountain Overlook', blurb: 'Hilltop over the forest and peaks, with the profile terminal', pos: idItem.pos.clone().add(new THREE.Vector3(5, 0, 2)), look: idItem.pos.clone() },
    ...play.zones,
  ];
  $('zone-list').innerHTML = ZONES.map((z, i) => `<button class="zone" data-i="${i}"><b>${esc(z.name)}</b><span>${esc(z.blurb)}</span></button>`).join('');
  $('zone-list').onclick = e => { const b = e.target.closest('.zone'); if (b) { stopTour(); travelTo(ZONES[+b.dataset.i]); } };
  const syncSeg = () => $('time-seg').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === settings.time));
  $('time-seg').onclick = e => { const b = e.target.closest('button'); if (!b) return; settings.time = b.dataset.t; saveSettings(); applySettings(settings); syncSeg(); const f = document.querySelector('#settings-form [name=time]'); if (f) f.value = settings.time; };
  syncSeg();
  $('btn-world').onclick = () => { closeAll(); ui.toggle('zones'); syncSeg(); };
  function travelTo(z) {
    closeAll(); ui.close(); hit = 1; audio.warp();
    setTimeout(() => { player.teleport(z.pos.x, z.pos.z); player.st.yaw = Math.atan2(z.look.x - z.pos.x, z.look.z - z.pos.z); player.st.camYaw = player.st.yaw + Math.PI; effects.burst(z.pos.x, player.root.position.y + 0.1, z.pos.z); ui.toast(z.name); }, 200);
  }
  play.onGoal = sc => { ui.toast(`GOAL!  ${sc[0]} – ${sc[1]}`); audio.warp(); };
  $('btn-gh').onclick = () => { closeAll(); ui.toggle('gh'); };
  $('btn-inv').onclick = () => inv.classList.contains('hidden') ? openInv() : closeAll();
  $('btn-pause').onclick = () => { closeAll(); ui.toggle('pause'); };
  $('btn-sound').onclick = e => { e.currentTarget.textContent = audio.toggle() ? 'Sound off' : 'Sound on'; };
  $('btn-tour').onclick = () => tour ? stopTour() : startTour();
  let near = null;
  const act = () => { if (near) openCard(near); };
  prompt.onclick = act; $('btn-act').onclick = act;
  addEventListener('keydown', e => {
    if (/INPUT|SELECT/.test(e.target.tagName)) { if (e.code === 'Escape') e.target.blur(); return; }
    if (!started) return; // the lobby buttons handle the title screen
    if (e.code === 'KeyE' || (e.code === 'Enter' && !net.online)) act();
    if (e.code === 'Tab') { e.preventDefault(); closeAll(); ui.toggle('gh'); }
    if (e.code === 'KeyM') { closeAll(); ui.toggle('map'); }
    if (e.code === 'KeyT') $('btn-tour').click();
    if (e.code === 'Escape') { stopTour(); if (!card.classList.contains('hidden') || !inv.classList.contains('hidden')) closeAll(); else if (ui.state.open) ui.close(); else ui.open('pause'); }
  });
  // click a pavilion to walk there
  $('c').addEventListener('click', e => {
    if (!started || (player.st.lastDragMoved || 0) > 8) return;
    let best = null, bd = 80;
    for (const it of world.interact) { const p = it.pos.clone(); p.y += 2; p.project(camera); if (p.z > 1) continue;
      const d = Math.hypot((p.x + 1) / 2 * innerWidth - e.clientX, (1 - p.y) / 2 * innerHeight - e.clientY); if (d < bd) { bd = d; best = it; } }
    if (best && best.pos.distanceTo(player.root.position) < 60) { stopTour(); travel(best, true); }
  });
  let hit = 0;
  function travel(it, open = true, cb) {
    if (!it) return; closeAll();
    const target = it.pos.clone(); const far = player.root.position.distanceTo(target) > 22;
    const go = () => player.walkTo(target, () => { if (open) openCard(it); cb && cb(); });
    if (far) {
      hit = 1; audio.warp();
      setTimeout(() => { const d = new THREE.Vector3(-target.x, 0, -target.z).normalize(); const x = target.x + d.x * 6, z = target.z + d.z * 6; player.teleport(x, z); player.st.camYaw = Math.atan2(x - target.x, z - target.z); effects.burst(x, player.root.position.y + 0.1, z); go(); }, 200);
    } else go();
  }
  let tour = null;
  function startTour() {
    const stops = [...levelItems, world.interact.find(i => i.data.id === 'identity')]; let k = 0;
    tour = {}; $('btn-tour').classList.add('on'); $('btn-tour').textContent = 'Stop tour';
    const next = () => { if (!tour) return; if (k >= stops.length) { stopTour(); return; } travel(stops[k++], true, () => { if (tour) tour.t = setTimeout(() => { closeAll(); next(); }, 5200); }); };
    next();
  }
  function stopTour() { if (!tour) return; clearTimeout(tour.t); tour = null; player.st.auto = null; $('btn-tour').classList.remove('on'); $('btn-tour').textContent = 'Tour'; }
  addEventListener('keydown', e => { if (tour && /^(Key[WASD]|Arrow)/.test(e.code)) stopTour(); });

  let autoAdapt = settings.quality === 'auto' && !qp.has('noadapt');
  function applySettings(s) {
    if (s.quality !== qset) { location.reload(); return; }
    audio.setVolume(s.volume); env.setTime(s.time); post.bloom.strength = s.bloom; post.final.uniforms.uGrain.value = s.grain ? 0.035 : 0; player.st.sens = s.sens;
    weather.setIntensity(s.rain === 'auto' ? (env.preset.rain ?? 1) : +s.rain);
  }
  applySettings(settings);

  // ── title → start ──
  let started = false, startT = 0;
  $('loading').classList.add('done'); setTimeout(() => $('loading').remove(), 900);
  $('title').classList.remove('hidden');
  // multiplayer: remote players, chat, presence (solo when there is no server, e.g. on a static host)
  const net = createNet({ scene, assets: player.assets, player, toast: m => ui.toast(m) });
  function begin(online) {
    if (online) net.connect();
    if (started) return; started = true; startT = clock.elapsedTime;
    audio.start(); audio.blip(440); audio.warp();
    $('title').classList.add('out'); setTimeout(() => $('title').classList.add('hidden'), 900);
    $('hud').classList.remove('hidden');
    if (coarse) { $('stick').classList.remove('hidden'); $('mob-btns').classList.remove('hidden'); }
    ui.toast(online ? 'Online · press Enter to chat' : 'Mission 1 · Enter the city');
  }
  initLobby({ player, net, begin, settings, saveSettings });
  // mid-game character switch (World panel) + model credits
  const cseg = $('char-seg');
  cseg.innerHTML = player.available.map(c => `<button data-c="${esc(c.id)}">${esc(c.name)}</button>`).join('');
  const syncChar = () => cseg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.c === player.charId));
  cseg.onclick = e => { const b = e.target.closest('button'); if (!b) return; player.setCharacter(b.dataset.c); settings.char = b.dataset.c; saveSettings(); net.setChar(b.dataset.c); syncChar(); };
  $('btn-world').addEventListener('click', syncChar);
  $('credits').textContent = 'Credits: ' + CREDITS.join(' ');

  // ── loop ──
  const clock = new THREE.Clock();
  let frames = 0, fpsT = 0, mapF = 0;
  // Continuous quality ladder (Settings > Quality = Auto): every 3 s, drop a step below 50 fps, climb back after two
  // windows above 58 fps. A step that made fps fall again becomes the ceiling, so it never oscillates.
  const dpr0 = dpr, LADDER = [{ s: 1, sh: 1 }, { s: 0.85, sh: 1 }, { s: 0.85, sh: 2 }, { s: 0.7, sh: 2 }, { s: 0.6, sh: 3 }];
  let step = 0, ceil = 0, good = 0, shF = 0, climbed = false;
  function applyStep() { const L0 = LADDER[step]; dpr = Math.max(0.5, dpr0 * L0.s); renderer.setPixelRatio(dpr); post.resize(innerWidth, innerHeight, dpr); renderer.shadowMap.autoUpdate = L0.sh === 1; }
  function adapt(dt) {
    if (LADDER[step].sh > 1 && (shF++ % LADDER[step].sh === 0)) renderer.shadowMap.needsUpdate = true;
    frames++; fpsT += dt; if (fpsT < 3) return;
    const fps = frames / fpsT; frames = 0; fpsT = 0;
    if (fps < 50 && step < LADDER.length - 1) { if (climbed) ceil = step + 1; climbed = false; good = 0; step++; applyStep(); }
    else if (fps > 58) { if (++good >= 2 && step > ceil) { step--; good = 0; climbed = true; applyStep(); } }
    else { good = 0; climbed = false; }
    window.__quality = { step, ceil, fps: Math.round(fps), dpr };
  }
  const camFrom = new THREE.Vector3(), lookFrom = new THREE.Vector3();
  function loop() {
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    const since = started ? t - startT : -1, cinematic = !started || since < 2.8;
    player.st.blocked = !!ui.state.open || !started;
    player.update(dt, camera, cinematic);
    if (cinematic) {
      // slow drone orbit over the park, then swoop down behind the player
      const a = t * 0.035 + 1.2, orbit = new THREE.Vector3(Math.cos(a) * 64, 16 + Math.sin(t * 0.13) * 3, Math.sin(a) * 64), lookAt = new THREE.Vector3(0, 7, 0);
      if (!started) { camera.position.copy(orbit); camera.lookAt(lookAt); camFrom.copy(orbit); lookFrom.copy(lookAt); }
      else {
        const k = THREE.MathUtils.smootherstep(since / 2.8, 0, 1), st = player.st, cp = Math.cos(st.camPitch);
        const pl = player.root.position, behind = new THREE.Vector3(pl.x + Math.sin(st.camYaw) * cp * st.dist, pl.y + 1.55 + Math.sin(st.camPitch) * st.dist, pl.z + Math.cos(st.camYaw) * cp * st.dist);
        camera.position.lerpVectors(camFrom, behind, k); camera.lookAt(new THREE.Vector3().lerpVectors(lookFrom, pl.clone().setY(pl.y + 1.55), k));
      }
    }
    const pos = player.root.position;
    const w = weather.update(t, dt, camera, d => audio.thunder(d));
    wetU.value += ((env.preset.day ? 0.0 : Math.max(0.35, w.rain)) - wetU.value) * Math.min(1, dt * (env.preset.day ? 0.8 : 0.3));
    winTime.value = t;
    env.update(t, dt, started ? pos : new THREE.Vector3(0, 0, 0), w.flash, w.rain);
    city.update(t, dt, started ? pos.clone().lerp(camera.position, 0.3) : new THREE.Vector3(0, 2, 0), wetU.value, pos);
    post.final.uniforms.uFlash.value = w.flash;
    audio.setRain(w.rain);
    let sd = 99; for (const e of world.emitters) if (e.kind === 'sign') sd = Math.min(sd, e.pos.distanceTo(pos)); audio.setBuzz(Math.max(0, 1 - sd / 9) * 0.6);
    grassSys.update(t, camera, started ? pos : camera.position.clone().setY(0).multiplyScalar(0.35));
    forest.update(t); birds.update(t, dt); world.update(t, camera); play.update(t, dt, started ? player : null); net.update(dt);
    effects.update(dt, started ? pos : new THREE.Vector3(9999, 0, 9999));
    if (player.st.step) weather.splashAt(pos.x, pos.y, pos.z);
    if (player.st.landed) weather.splashAt(pos.x, pos.y, pos.z, 2);
    if (player.st.step) audio.step(Math.hypot(pos.x, pos.z) < L.PLAZA_R + 1.6 || field.path(pos.x, pos.z) > 0.5 || pos.y > field.height(pos.x, pos.z) + 0.2 ? 'stone' : 'grass');
    if (player.st.landed) audio.land();
    audio.update(dt, Math.hypot(pos.x - L.LAKE.x, pos.z - L.LAKE.z) - L.LAKE.r, pos.y);
    if (started && Math.hypot(pos.x, pos.z) < 20) ui.complete('m1');
    if (ui.state.open === 'map' && mapF++ % 6 === 0) ui.drawMap(pos, player.st.yaw);

    // interaction prompt + location label
    near = null; let nd = 1e9, zoneName = '';
    for (const it of world.interact) {
      const d = Math.hypot(it.pos.x - pos.x, it.pos.z - pos.z);
      if (d < it.radius && d < nd && Math.abs(it.pos.y - pos.y) < 2.5) { nd = d; near = it; }
      if (d < 12 && it.type === 'project') zoneName = `Level ${String(it.data.level).padStart(2, '0')} · ${it.data.name}`;
    }
    if (!zoneName) zoneName = Math.hypot(pos.x - L.ARENA.x, pos.z - L.ARENA.z) < L.ARENA.r + 6 ? 'Neon Arena' : Math.hypot(pos.x - L.LAKE.x, pos.z - L.LAKE.z) > L.LAKE.r - 4 && Math.hypot(pos.x - L.LAKE.x, pos.z - L.LAKE.z) < L.LAKE.r + 24 && pos.x > L.LAKE.x + 20 ? 'Harbour Beach' : Math.hypot(pos.x, pos.z) < L.PLAZA_R + 4 ? 'Neon Plaza' : Math.hypot(pos.x - L.LOOK.x, pos.z - L.LOOK.z) < L.LOOK.r + 4 ? 'Mountain Overlook' : Math.hypot(pos.x - L.LAKE.x, pos.z - L.LAKE.z) < L.LAKE.r + 25 ? 'Harbour basin' : Math.hypot(pos.x, pos.z) < 75 ? 'Ring road district' : Math.hypot(pos.x, pos.z) < 180 ? 'Neon District' : 'City outskirts';
    $('loc').textContent = zoneName;
    if (started && near && !ui.state.open) {
      prompt.classList.remove('hidden'); prompt.style.setProperty('--c', near.color);
      const what = near.type === 'link' ? `Open ${near.data.name.toLowerCase()}` : near.type === 'profile' ? 'View profile' : `Enter · ${near.data.name}`;
      prompt.innerHTML = coarse ? esc(what) : `<kbd>E</kbd>${esc(what)}`;
      $('btn-act').classList.toggle('hidden', !coarse);
    } else { prompt.classList.add('hidden'); $('btn-act').classList.add('hidden'); }
    $('progress').textContent = `${[...seen].filter(i => i.type === 'project').length}/12 projects discovered`;

    post.bloom.strength = settings.bloom * (1 - 0.7 * dayU.value); post.bloom.threshold = 0.82 + 0.14 * dayU.value;
    hit = Math.max(0, hit - dt * 2.5);
    const U = post.final.uniforms; U.uTime.value = t; U.uHit.value = hit;
    post.composer.render(dt);
    effects.draw(camera);

    if (started && autoAdapt && dt < 0.25) adapt(dt);
  }
  loop();
  function onResize() { camera.aspect = innerWidth / innerHeight; camera.fov = innerWidth < innerHeight ? 68 : 55; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); post.resize(innerWidth, innerHeight, dpr); }
  addEventListener('resize', onResize); onResize();
  window.__game = { camera, renderer, scene, player, world, travel, env, ui, post, net, play };
}
