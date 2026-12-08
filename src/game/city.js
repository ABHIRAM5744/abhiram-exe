// Neon District: places the Blender asset library around the existing layout and adds city life
// (streetlights with a pooled set of real lights, light cones, wet-road reflections, traffic, billboards, drips).
import * as THREE from 'three';
import { dayU } from '../engine/environment.js';
import { L, SLOTS, SPOKES, AVENUES, CITY_R, OUTER_R, segDist } from './layout.js';
import { instanceAsset } from '../engine/materials.js';
import { makeNoise } from '../engine/noise.js';

const THEME = { virus: 'sec', cipherpulse: 'sec', cryptopegion: 'sec', terminal: 'sec', neuroqueue: 'ai', shl: 'ai', bolo: 'ai', patient: 'dev', projectdesk: 'dev', galaxy: 'dev', archive: 'dev', rse: 'client', hq: 'hq' };
export const themeOf = id => THEME[id] || 'dev';

export function buildCity({ scene, field, physics, models, carModels = [], lib, quality, weather, interactItems, camera }) {
  const nz = makeNoise(2026);
  const emitters = [], animated = [];
  const P = {}; const put = (k, p) => (P[k] = P[k] || []).push(p);
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const ground = (x, z) => field.height(x, z);
  const bbox = {}; for (const [k, g] of Object.entries(models)) { const b = new THREE.Box3().setFromObject(g.scene); bbox[k] = b.getSize(new THREE.Vector3()); }
  const addCollider = (k, x, z, ry, pad = 0.6) => { const s = bbox[k]; physics.boxes.push({ x, z, hw: s.x / 2 - pad, hd: s.z / 2 - pad, rot: -ry, top: ground(x, z) + s.y, bottom: ground(x, z) - 1 }); };
  const faceCenter = (x, z) => Math.atan2(-x, -z);

  // ── project HQ towers: one behind every pavilion, styled by theme ──
  const towerFor = { sec: 'tower_fins', ai: 'tower_crown', dev: 'tower_block', client: 'apartment', hq: 'tower_crown' };
  SLOTS.forEach((s, i) => {
    const it = interactItems[i]; const id = it ? (it.data.id || 'hq') : 'dev';
    const a = Math.atan2(s.z, s.x), R = L.PAV_R + 17, x = Math.cos(a) * R, z = Math.sin(a) * R, ry = faceCenter(x, z);
    const k = towerFor[themeOf(id)]; put(k, { pos: v3(x, ground(x, z), z), ry }); addCollider(k, x, z, ry);
  });

  // ── city blocks ──
  const blockTypes = ['tower_fins', 'tower_crown', 'tower_block', 'apartment', 'apartment', 'lab_cyan', 'lab_magenta'];
  const placed = [];
  for (let ring = 0; ring < 3; ring++) {
    const R = 116 + ring * 26, n = Math.floor(2 * Math.PI * R / 30);
    for (let i = 0; i < n; i++) {
      const a = (i + (ring % 2) * 0.5) / n * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R;
      if (AVENUES.some(av => Math.abs(Math.atan2(Math.sin(a - av), Math.cos(a - av))) * R < 13)) continue;
      if (Math.hypot(x - L.LAKE.x, z - L.LAKE.z) < L.LAKE.r + 22) continue;
      if (Math.hypot(x - L.LOOK.x, z - L.LOOK.z) < L.LOOK.r + 26) continue;
      if (segDist(x, z, -L.RING_R - 4, 0, L.LOOK.x + L.LOOK.r * 0.6, L.LOOK.z).d < 16) continue;
      if (Math.abs(ground(x, z) - L.BASE) > 1.5) continue;
      const k = blockTypes[Math.floor(nz.rand() * blockTypes.length)], ry = faceCenter(x, z) + (nz.rand() < 0.3 ? Math.PI / 2 : 0);
      put(k, { pos: v3(x, ground(x, z), z), ry }); placed.push([x, z]); addCollider(k, x, z, ry);
    }
  }
  // storefront row facing the outer ring road
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * Math.PI * 2 + 0.06, R = OUTER_R + 9, x = Math.cos(a) * R, z = Math.sin(a) * R;
    if (AVENUES.some(av => Math.abs(Math.atan2(Math.sin(a - av), Math.cos(a - av))) * R < 8) || Math.hypot(x - L.LAKE.x, z - L.LAKE.z) < L.LAKE.r + 14 || segDist(x, z, -L.RING_R - 4, 0, L.LOOK.x, L.LOOK.z).d < 10) continue;
    put('storefront', { pos: v3(x, ground(x, z), z), ry: faceCenter(x, z) + Math.PI }); addCollider('storefront', x, z, faceCenter(x, z) + Math.PI, 0.1);
  }

  // ── streetlights along roads (Blender model: arm points to local +z) ──
  const lamps = [];
  function lampAt(x, z, tx, tz) { const ry = Math.atan2(tx - x, tz - z); put('streetlight', { pos: v3(x, ground(x, z), z), ry }); lamps.push({ x, z, ry }); physics.circles.push({ x, z, r: 0.25 }); }
  const ringN = 30;
  for (let i = 0; i < ringN; i++) { const a = (i + 0.5) / ringN * Math.PI * 2, side = i % 2 ? 1 : -1, R = L.RING_R + side * 5.3; lampAt(Math.cos(a) * R, Math.sin(a) * R, Math.cos(a) * L.RING_R, Math.sin(a) * L.RING_R); }
  for (let i = 0; i < 40; i++) { const a = (i + 0.25) / 40 * Math.PI * 2, R = OUTER_R + (i % 2 ? 5.8 : -5.8); const x = Math.cos(a) * R, z = Math.sin(a) * R; if (Math.hypot(x - L.LAKE.x, z - L.LAKE.z) < L.LAKE.r + 4) continue; lampAt(x, z, Math.cos(a) * OUTER_R, Math.sin(a) * OUTER_R); }
  for (const av of AVENUES) for (let d = L.RING_R + 16; d < CITY_R - 6; d += 20) { const s = (d / 20) % 2 < 1 ? 1 : -1, nx = -Math.sin(av) * s * 5.6, nzz = Math.cos(av) * s * 5.6; lampAt(Math.cos(av) * d + nx, Math.sin(av) * d + nzz, Math.cos(av) * d, Math.sin(av) * d); }
  for (const a of SPOKES) for (const d of [24, 40]) lampAt(Math.cos(a) * d - Math.sin(a) * 4.2, Math.sin(a) * d + Math.cos(a) * 4.2, Math.cos(a) * d, Math.sin(a) * d);
  const warm = new THREE.Color('#ffae5c'), led = new THREE.Color('#a8d8ff');
  lamps.forEach((l, i) => {
    const hx = l.x + Math.sin(l.ry) * 1.6, hz = l.z + Math.cos(l.ry) * 1.6, hy = ground(l.x, l.z) + 7.4;
    const c = i % 4 === 3 ? led : warm;
    emitters.push({ pos: v3(hx, hy - 0.3, hz), color: c, power: 42, streak: true, kind: 'lamp', cone: true, broken: i === 7 });
  });

  // ── traffic signals at junctions ──
  for (const a of [...SPOKES]) { const x = Math.cos(a) * (L.RING_R - 6.5) + Math.cos(a + Math.PI / 2) * 4.5, z = Math.sin(a) * (L.RING_R - 6.5) + Math.sin(a + Math.PI / 2) * 4.5; put('traffic_signal', { pos: v3(x, ground(x, z), z), ry: Math.atan2(Math.cos(a + Math.PI / 2) * -1, Math.sin(a + Math.PI / 2) * -1) }); physics.circles.push({ x, z, r: 0.2 }); emitters.push({ pos: v3(x, ground(x, z) + 5.2, z), color: new THREE.Color('#ff2020'), power: 6, streak: true, kind: 'signal' }); }
  for (const av of AVENUES) { const x = Math.cos(av) * (OUTER_R - 7) + Math.cos(av + Math.PI / 2) * 5, z = Math.sin(av) * (OUTER_R - 7) + Math.sin(av + Math.PI / 2) * 5; put('traffic_signal', { pos: v3(x, ground(x, z), z), ry: Math.atan2(-Math.cos(av + Math.PI / 2), -Math.sin(av + Math.PI / 2)) }); physics.circles.push({ x, z, r: 0.2 }); }

  // ── street furniture ──
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + 0.2, R = L.PLAZA_R + 2.8, x = Math.cos(a) * R, z = Math.sin(a) * R;
    put(i % 2 ? 'planter_tree_a' : 'planter_tree_b', { pos: v3(x, ground(x, z), z), ry: nz.rand() * 6 }); physics.circles.push({ x, z, r: 1.2 }); }
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2 + 0.1, R = L.RING_R - 6.8, x = Math.cos(a) * R, z = Math.sin(a) * R, ry = faceCenter(x, z);
    const k = ['bench', 'trash_bin', 'electrical_box', 'planter_bush', 'bench', 'planter_tree_a'][i % 6];
    if (SLOTS.some(s => Math.hypot(s.x * 0.84 - x, s.z * 0.84 - z) < 5)) continue;
    put(k, { pos: v3(x, ground(x, z), z), ry: ry + Math.PI }); physics.circles.push({ x, z, r: k.startsWith('planter_tree') ? 1.2 : 0.6 });
  }
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, R = L.RING_R + (i % 2 ? 1.6 : -1.8), x = Math.cos(a) * R, z = Math.sin(a) * R; put('manhole', { pos: v3(x, ground(x, z) + 0.01, z), ry: a }); }
  for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2, R = L.RING_R + (i % 2 ? 4.3 : -4.3), x = Math.cos(a) * R, z = Math.sin(a) * R; put('drain', { pos: v3(x, ground(x, z) + 0.01, z), ry: -a }); }
  for (const a of SPOKES) { const x = Math.cos(a) * 20 + Math.cos(a + 1.57) * 3.6, z = Math.sin(a) * 20 + Math.sin(a + 1.57) * 3.6; put('street_sign', { pos: v3(x, ground(x, z), z), ry: a }); }
  // road works barriers near the harbour
  for (let i = 0; i < 5; i++) { const a = -0.35 + i * 0.05, R = OUTER_R + 2.5, x = Math.cos(a) * R, z = Math.sin(a) * R; put('barrier', { pos: v3(x, ground(x, z), z), ry: -a }); physics.circles.push({ x, z, r: 0.9 }); emitters.push({ pos: v3(x, ground(x, z) + 0.5, z), color: new THREE.Color('#ffaa10'), power: 2, streak: false, kind: 'barrier', blink: i }); }

  // ── billboards with animated adverts ──
  const ad = makeAdTexture();
  const boards = [];
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 + 0.31, R = OUTER_R - 7.5, x = Math.cos(a) * R, z = Math.sin(a) * R; if (Math.hypot(x - L.LAKE.x, z - L.LAKE.z) < L.LAKE.r + 4) continue; const ry = Math.atan2(Math.cos(a), Math.sin(a)) + Math.PI; put('billboard', { pos: v3(x, ground(x, z), z), ry }); boards.push({ x, z }); physics.circles.push({ x, z, r: 0.3 }); emitters.push({ pos: v3(x, ground(x, z) + 5.4, z), color: new THREE.Color('#9a5bff'), power: 16, streak: true, kind: 'ad' }); }

  // ── instantiate everything ──
  for (const [k, list] of Object.entries(P)) if (models[k]) instanceAsset(models[k], list, lib, scene, { shadow: quality.shadow > 0 && /tree|bench|bin|box|barrier/.test(k), screenMap: k === 'billboard' ? ad.tex : null });

  // ── light cones + pools (the visible light in the rain) ──
  const coneU = { uTime: { value: 0 }, uRain: { value: 1 } };
  // Light shafts are camera-facing quads (cylindrical billboards) with a soft trapezoid falloff computed in the
  // shader: no geometry edge ever meets the ground, so no hard rings at the lamp bases.
  const coneMat = c => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...coneU, uColor: { value: c } },
    vertexShader: `varying vec2 vUv; varying float vY; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vY = w.y; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec2 vUv; varying float vY; uniform vec3 uColor; uniform float uTime,uRain;
      void main(){ float t = clamp(vUv.y, 0., 1.); float halfW = mix(.5, .05, t); float x = abs(vUv.x-.5)/halfW;
        float edge = 1.-smoothstep(.15, 1., x); float a = edge*edge*t*t*smoothstep(.0,.55,t)*(.05+.1*uRain);
        a *= .85+.15*sin(vY*6.-uTime*9.); gl_FragColor = vec4(uColor*a,1.); }` });
  const shafts = [], pools = [];
  const glowTex = radialTex();
  for (const e of emitters.filter(e => e.cone)) {
    const gy = ground(e.pos.x, e.pos.z), ch = e.pos.y - gy - 0.2;
    const cone = new THREE.Mesh(new THREE.PlaneGeometry(5.2, ch), coneMat(e.color));
    cone.position.set(e.pos.x, gy + 0.2 + ch / 2, e.pos.z); cone.frustumCulled = true; scene.add(cone); shafts.push(cone);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: glowTex, color: e.color.clone().multiplyScalar(0.28), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(e.pos.x, ground(e.pos.x, e.pos.z) + 0.04, e.pos.z); scene.add(pool); pools.push(pool);
    if (e.broken) animated.push(t => { const on = (Math.sin(t * 23) + Math.sin(t * 7.3) + Math.sin(t * 1.3)) > -0.6; e.mult = on ? 1 : 0.05; cone.userData.on = pool.userData.on = on; });
  }
  for (const e of emitters.filter(e => e.kind === 'barrier')) animated.push(t => { e.mult = Math.sin(t * 5 + e.blink) > 0 ? 1 : 0.1; });

  // ── traffic: cars driving both directions on the ring roads ──
  const cars = [];
  const carCount = quality.cars;
  for (let i = 0; i < carCount; i++) {
    const outer = i % 3 === 0, dir = i % 2 ? 1 : -1, R = (outer ? OUTER_R : L.RING_R) + dir * 1.8;
    let car;
    if (carModels && carModels.length) {
      // v14: realistic cars, shared geometry, one paint material per colour
      const src = carModels[i % carModels.length].scene; src.updateMatrixWorld(true); car = new THREE.Group();
      const paint = lib.carPaint(new THREE.Color().setHSL(nz.rand(), 0.25 + nz.rand() * 0.35, 0.16 + nz.rand() * 0.4));
      src.traverse(o => { if (!o.isMesh) return; const n = (o.material.name || '').toUpperCase(); const m = new THREE.Mesh(o.geometry, n === 'METAL_PAINT' ? paint : n === 'GLASS' ? lib.CAR_GLASS : (lib[n] || lib.CAR_PLASTIC)); m.applyMatrix4(o.matrixWorld); m.castShadow = n === 'METAL_PAINT'; car.add(m); });
      car.add(lib.carShadow()); const w = new THREE.Group(); w.add(car); car = w;
    } else {
      car = models.car.scene.clone(true); car.traverse(o => { if (o.isMesh) { const n = (o.material.name || '').toUpperCase(); o.material = lib[n] || lib.METAL_PAINT; if (n === 'METAL_PAINT') { o.material = o.material.clone(); o.material.color = new THREE.Color().setHSL(nz.rand(), 0.35, 0.28 + nz.rand() * 0.3); } o.castShadow = true; } });
    }
    scene.add(car);
    const em = { pos: new THREE.Vector3(), color: new THREE.Color('#dfeaff'), power: 30, streak: true, kind: 'car' };
    emitters.push(em); cars.push({ car, R, dir, a: nz.rand() * Math.PI * 2, speed: (outer ? 12 : 8) + nz.rand() * 3, em, v: 0 });
  }

  // ── roof drips under pavilion roofs and storefront awnings ──
  // (pavilion roof edges are registered by world.js; here we add awnings)

  // ── dynamic light pool + wet streaks ──
  const POOL = quality.lights;
  const pool = Array.from({ length: POOL }, () => { const l = new THREE.PointLight('#fff', 0, 26, 1.6); scene.add(l); return l; });
  const streakTex = makeStreakTex(); const streaks = [];
  function addStreaks() { for (const e of emitters) if (e.streak && !e._s) { const len = e.kind === 'lamp' ? 9 : 6; const geo = new THREE.PlaneGeometry(e.kind === 'lamp' ? 1.7 : 1.4, len); geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: streakTex, color: e.color.clone().multiplyScalar(1.1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.renderOrder = 2; scene.add(m); streaks.push({ m, e, len }); e._s = true; } }
  const tmp = new THREE.Vector3();
  function update(t, dt, focus, wetness, player) {
    coneU.uTime.value = t; coneU.uRain.value = wetness; const night = 1 - dayU.value;
    for (const c of shafts) { c.rotation.y = Math.atan2(camera.position.x - c.position.x, camera.position.z - c.position.z); c.visible = night > 0.3 && c.userData.on !== false; }
    for (const p of pools) p.visible = night > 0.3 && p.userData.on !== false;
    for (const f of animated) f(t);
    ad.update(t, camera);
    // cars: brake for the player
    for (const c of cars) {
      const ang = c.a, px = Math.cos(ang) * c.R, pz = Math.sin(ang) * c.R, tx = -Math.sin(ang) * c.dir, tz = Math.cos(ang) * c.dir;
      const ahead = (player.x - px) * tx + (player.z - pz) * tz, side = Math.abs((player.x - px) * -tz + (player.z - pz) * tx);
      const target = ahead > 1 && ahead < 11 && side < 1.6 ? 0 : c.speed; c.v += (target - c.v) * Math.min(1, dt * (target ? 0.8 : 4));
      c.a += c.dir * c.v * dt / c.R;
      c.car.position.set(px, ground(px, pz), pz); c.car.rotation.y = Math.atan2(-tz, tx);
      c.em.pos.set(px + tx * 2.6, c.car.position.y + 0.7, pz + tz * 2.6);
    }
    // nearest emitters get real lights
    for (const e of emitters) e._d = e.pos.distanceToSquared(focus) / (e.power / 25);
    const sorted = emitters.slice().sort((a, b) => a._d - b._d);
    pool.forEach((l, i) => { const e = sorted[i]; if (!e) { l.intensity = 0; return; } const d = Math.sqrt(e.pos.distanceToSquared(focus)); l.position.copy(e.pos); l.color.copy(e.color); l.intensity = (0.12 + 0.88 * night) * e.power * (e.mult ?? 1) * THREE.MathUtils.smoothstep(46 - d, 0, 18); });
    for (const s of streaks) {
      const e = s.e; tmp.set(camera.position.x - e.pos.x, 0, camera.position.z - e.pos.z); const dist = tmp.length(); tmp.normalize();
      const off = Math.min(s.len / 2, dist * 0.5); s.m.position.set(e.pos.x + tmp.x * off, ground(e.pos.x + tmp.x * off, e.pos.z + tmp.z * off) + 0.03, e.pos.z + tmp.z * off);
      s.m.rotation.y = Math.atan2(tmp.x, tmp.z); s.m.visible = night > 0.3 && dist < 70 && (e.mult ?? 1) > 0.2; s.m.material.opacity = 0.25 + 0.4 * wetness;
    }
  }
  return { emitters, update, addStreaks, lamps };
}

function radialTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeStreakTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'); const im = g.createImageData(64, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) { const v = y / 255, wob = Math.sin(y * 0.35) * 4 + Math.sin(y * 0.9) * 2; const a = Math.exp(-Math.pow((x - 32 - wob) / 9, 2)) * Math.pow(Math.sin(Math.PI * v), 0.8) * (0.7 + 0.3 * Math.sin(y * 0.5)); const i = (y * 64 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = a * 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// rotating city adverts (only true facts about the portfolio)
function makeAdTexture() {
  const W = 640, H = 384, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const ads = [
    ['ABHIRAM.EXE', 'Not just a portfolio. A world you can explore.', '#27e1ff'],
    ['NEUROQUEUE', 'AI brain-MRI triage · 98.67% test accuracy', '#27e1ff'],
    ['CEH CERTIFIED', 'Cybersecurity · Cloud · AI · Software', '#39ff88'],
    ['CRYPTOPEGION', 'Notes that burn after reading · AES-256-GCM', '#39ff88'],
    ['BOLO', 'Speak any Indian language. Get it done.', '#ff8a1f'],
    ['VIRUS // VOICE SOC', 'Voice assistant meets security operations', '#ff3b3b'],
    ['#DeployWithEmbarko', 'Live on embarko.app', '#ff2bd6'],
  ];
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  let last = -1;
  return { tex, update(t) {
    const i = Math.floor(t / 4) % ads.length, ph = (t % 4) / 4; if (Math.floor(t * 12) === last) return; last = Math.floor(t * 12);
    const [h, s, col] = ads[i];
    const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#07091a'); gr.addColorStop(1, '#1a0a24'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.strokeStyle = col; g.globalAlpha = 0.25; for (let y = (t * 40) % 24; y < H; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } g.globalAlpha = 1;
    g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 24; g.font = '800 64px Space Grotesk, Inter, sans-serif'; g.fillText(h, 40, 170, W - 80);
    g.shadowBlur = 0; g.fillStyle = '#e8edf3'; g.font = '500 28px Inter, sans-serif'; g.fillText(s, 42, 230, W - 84);
    g.fillStyle = col; g.fillRect(40, 300, (W - 80) * ph, 4);
    tex.needsUpdate = true;
  } };
}
