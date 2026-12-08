// The park: plaza + monument, 13 project pavilions on a ring walkway, overlook with identity terminal and links.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { L, SLOTS, SPOKES } from './layout.js';
import { PROJECTS, PROFILE } from './data.js';
import { makeHolo } from './holo.js';
import { makeNoise } from '../engine/noise.js';
import { instanceAsset } from '../engine/materials.js';
import { themeOf } from './city.js';

class Kit { // merges static parts per material
  constructor() { this.b = new Map(); }
  add(geo, mat, m) { geo.applyMatrix4(m); if (!this.b.has(mat)) this.b.set(mat, []); this.b.get(mat).push(geo.index ? geo.toNonIndexed() : geo); }
  box(mat, w, h, d, x, y, z, ry = 0, rx = 0) { this.add(new THREE.BoxGeometry(w, h, d), mat, mtx(x, y, z, rx, ry)); }
  cyl(mat, r1, r2, h, x, y, z, seg = 16) { this.add(new THREE.CylinderGeometry(r1, r2, h, seg), mat, mtx(x, y, z)); }
  build(parent, shadow = true) {
    for (const [mat, list] of this.b) { const mesh = new THREE.Mesh(mergeGeometries(list), mat); mesh.castShadow = shadow; mesh.receiveShadow = true; parent.add(mesh); }
    this.b.clear();
  }
}
const mtx = (x, y, z, rx = 0, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0)), new THREE.Vector3(1, 1, 1));

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t;
}
function concreteTex(seed, base = [178, 176, 170]) {
  const nz = makeNoise(seed);
  return canvasTex(512, 512, (g, w, h) => {
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = x / w * 6.283, b = y / h * 6.283;
      const n = nz.fbm(Math.cos(a) * 2 + Math.cos(b) * 1.3, Math.sin(a) * 2 + Math.sin(b) * 1.3, 5) * 0.08 + nz.n2(x * 0.9, y * 0.9) * 0.025;
      const k = (y * w + x) * 4; for (let c = 0; c < 3; c++) im.data[k + c] = base[c] * (1 + n); im.data[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    g.strokeStyle = 'rgba(60,58,55,.35)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); // formwork joints
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(50,48,45,.5)'; g.beginPath(); g.arc(64 + (i % 3) * 192, 128 + Math.floor(i / 3) * 256, 4, 0, 7); g.fill(); } // tie holes
    const sg = g.createLinearGradient(0, 0, 0, h); sg.addColorStop(0, 'rgba(70,66,60,0)'); sg.addColorStop(1, 'rgba(70,66,60,.18)'); g.fillStyle = sg; g.fillRect(0, 0, w, h);
  }, true);
}
function paversTex() {
  const nz = makeNoise(21);
  return canvasTex(1024, 1024, (g, w) => {
    g.fillStyle = '#6f6a63'; g.fillRect(0, 0, w, w);
    const s = 128;
    for (let y = 0; y < w; y += s / 2) for (let x = 0; x < w; x += s) {
      const off = (y / (s / 2)) % 2 ? s / 2 : 0, v = 150 + nz.n2(x * 0.1, y * 0.1) * 18 + Math.random() * 14;
      g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.fillRect(x + off + 2, y + 2, s - 4, s / 2 - 4);
      for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; g.fillRect(x + off + Math.random() * s, y + Math.random() * s / 2, 3, 3); }
    }
  }, true);
}
// Sign faces are drawn at 2048 px wide with the name auto-sized to fit (never squashed), white text on a dark face.
// The material keeps the face below the bloom threshold so the letters stay crisp; only the colour bar glows.
function fitFont(g, text, weight, max, min, width, family) {
  let size = max; for (; size > min; size -= 4) { g.font = `${weight} ${size}px ${family}`; if (g.measureText(text).width <= width) break; }
  return size;
}
function signTex(text, sub, color, compact = false) {
  const t = canvasTex(2048, compact ? 640 : 512, (g, w, h) => {
    const fam = '"Space Grotesk", Inter, "Segoe UI", Arial, sans-serif';
    g.fillStyle = '#04060a'; g.fillRect(0, 0, w, h);
    g.fillStyle = color; g.fillRect(0, h - 14, w, 14); g.fillRect(0, 0, 14, h - 14);
    g.textBaseline = 'middle';
    fitFont(g, text, 800, compact ? 230 : 200, 70, w - 140, fam);
    g.shadowColor = color; g.shadowBlur = 14; g.fillStyle = '#ffffff'; g.fillText(text, 72, h * (compact ? 0.36 : 0.40));
    g.shadowBlur = 0;
    fitFont(g, sub, 600, compact ? 92 : 78, 34, w - 150, 'Inter, "Segoe UI", Arial, sans-serif');
    g.fillStyle = '#c9d2dc'; g.fillText(sub, 76, h * (compact ? 0.76 : 0.80));
  });
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 16;
  return t;
}

export function buildWorld({ scene, field, physics, textures, font, quality, effects, models, lib, weather }) {
  const emitters = [], props = {};
  const addProp = (k, p) => (props[k] = props[k] || []).push(p);
  const interact = [], screens = [];
  const T = textures;
  const M = {
    concrete: lib.CONCRETE,
    concreteDark: lib.FACADE,
    wood: new THREE.MeshStandardMaterial({ map: T.wood, color: '#b07a50', bumpMap: T.woodBump, bumpScale: 1.2, roughnessMap: T.woodRough, roughness: 1 }),
    brick: new THREE.MeshStandardMaterial({ map: T.brick, bumpMap: T.brickBump, bumpScale: 2, roughnessMap: T.brickRough, roughness: 1 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#0e1a20', roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.4, envMapIntensity: 1.8, side: THREE.DoubleSide, depthWrite: false }),
    steel: lib.METAL_DARK,
    alu: lib.METAL_PAINT,
    pave: new THREE.MeshStandardMaterial({ map: paversTex(), color: '#6d7078', roughness: 0.3, metalness: 0.1, envMapIntensity: 1.4 }),
    soil: new THREE.MeshStandardMaterial({ color: '#3b2e22', roughness: 1 }),
    bush: new THREE.MeshStandardMaterial({ color: '#3c5a26', roughness: 0.85 }),
    bezel: new THREE.MeshStandardMaterial({ color: '#0d0f12', metalness: 0.4, roughness: 0.35 }),
  };
  for (const t of [T.wood, T.woodBump, T.woodRough]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.rotation = Math.PI / 2; t.repeat.set(2, 3); }
  for (const t of [T.brick, T.brickBump, T.brickRough]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1.4); }
  M.pave.map.repeat.set(1, 1);

  // ── plaza ──
  const B = L.BASE;
  const plazaGeo = new THREE.CircleGeometry(L.PLAZA_R + 1.5, 64); plazaGeo.rotateX(-Math.PI / 2);
  const uv = plazaGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (plazaGeo.attributes.position.getX(i)) / 8, (plazaGeo.attributes.position.getZ(i)) / 8);
  const plaza = new THREE.Mesh(plazaGeo, M.pave); plaza.position.y = B + 0.06; plaza.receiveShadow = true; scene.add(plaza);
  const k = new Kit();
  // kerb ring
  const ring = new THREE.TorusGeometry(L.PLAZA_R + 1.6, 0.18, 6, 96); ring.rotateX(Math.PI / 2); ring.scale(1, 1, 1); k.add(ring, M.concrete, mtx(0, B + 0.08, 0));
  // monument plinth + 3D steel letters
  k.cyl(M.concreteDark, 4.6, 5, 0.5, 0, B + 0.3, 0, 48); k.cyl(M.concrete, 3.6, 3.9, 0.6, 0, B + 0.8, 0, 48);
  const ledRing = new THREE.TorusGeometry(4.62, 0.035, 6, 96); ledRing.rotateX(Math.PI / 2); k.add(ledRing, new THREE.MeshBasicMaterial({ color: new THREE.Color('#27e1ff').multiplyScalar(3) }), mtx(0, B + 0.56, 0));
  const ledRing2 = new THREE.TorusGeometry(L.PLAZA_R + 1.62, 0.03, 6, 128); ledRing2.rotateX(Math.PI / 2); k.add(ledRing2, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2bd6').multiplyScalar(2.2) }), mtx(0, B + 0.27, 0));
  physics.circles.push({ x: 0, z: 0, r: 4.9 });
  if (font) {
    const tg = new TextGeometry('ABHIRAM.EXE', { font, size: 1.15, depth: 0.32, curveSegments: 6, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.025, bevelSegments: 2 });
    tg.computeBoundingBox(); const bb = tg.boundingBox; tg.translate(-(bb.max.x + bb.min.x) / 2, 0, -bb.min.z); // letters span z 0..depth
    const letterMat = new THREE.MeshStandardMaterial({ color: '#0b1016', metalness: 0.9, roughness: 0.25, emissive: '#27e1ff', emissiveIntensity: 0.75 });
    const text = new THREE.Mesh(tg, letterMat); text.position.set(0, B + 1.15, 0.03); text.castShadow = true; scene.add(text);
    emitters.push({ pos: new THREE.Vector3(0, B + 2.4, 3.5), color: new THREE.Color('#27e1ff'), power: 12, streak: true, kind: 'monument' });
    emitters.push({ pos: new THREE.Vector3(0, B + 2, -2), color: new THREE.Color('#ff2bd6'), power: 20, streak: false, kind: 'monument' });
    const back = text.clone(); back.rotation.y = Math.PI; back.position.z = -0.03; scene.add(back); // back-to-back, no overlap
    // dark steel slab between the two faces so the mirrored copy never shows through the letter gaps
    const slabW = bb.max.x - bb.min.x + 0.7, slabH = bb.max.y - bb.min.y + 0.5;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(slabW, slabH, 0.05), new THREE.MeshStandardMaterial({ color: '#06090d', metalness: 0.8, roughness: 0.35 }));
    slab.position.set(0, B + 1.15 + (bb.max.y + bb.min.y) / 2, 0); slab.castShadow = true; scene.add(slab);
    const sg = new TextGeometry('A DIGITAL WORLD BUILT FROM CODE', { font, size: 0.22, depth: 0.03, curveSegments: 3 });
    sg.computeBoundingBox(); sg.translate(-(sg.boundingBox.max.x) / 2, 0, 0);
    const sub = new THREE.Mesh(sg, M.alu); sub.position.set(0, B + 0.62, 3.92); sub.rotation.x = -0.2; scene.add(sub);
  }
  // benches + lamp posts around the plaza
  for (let i = 0; i < 0; i++) {
    const a = i / 8 * Math.PI * 2 + Math.PI / 8, r = L.PLAZA_R - 1.6, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (i % 2) { k.box(M.wood, 2.2, 0.08, 0.5, x, B + 0.48, z, -a + Math.PI / 2); k.box(M.alu, 0.08, 0.45, 0.45, x + Math.cos(a + Math.PI / 2) * 0.9, B + 0.24, z + Math.sin(a + Math.PI / 2) * 0.9, -a + Math.PI / 2); k.box(M.alu, 0.08, 0.45, 0.45, x - Math.cos(a + Math.PI / 2) * 0.9, B + 0.24, z - Math.sin(a + Math.PI / 2) * 0.9, -a + Math.PI / 2); physics.circles.push({ x, z, r: 0.6 }); }
    else lamp(k, x, z);
  }
  // lamps along the ring walkway

  function lamp(kit, x, z) {
    const y = field.height(x, z);
    kit.cyl(M.alu, 0.07, 0.1, 4.2, x, y + 2.1, z, 10); kit.box(M.alu, 0.5, 0.12, 0.5, x, y + 4.25, z);
    kit.add(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 12), M.steel, mtx(x, y + 4.18, z));
    physics.circles.push({ x, z, r: 0.18 });
  }

  // ── pavilions ──
  const list = [{ id: 'hq', name: 'PLAYER 1 HQ', color: '#27a8ff', kind: 'profile', hq: true, tagline: PROFILE.title, level: 0 }, ...PROJECTS];
  const nz = makeNoise(31), roofs = [];
  list.forEach((p, i) => {
    const s = SLOTS[i]; if (!s) return;
    const g = new THREE.Group(); g.position.set(s.x, B, s.z);
    g.rotation.y = Math.atan2(-s.x, -s.z); // local +z faces the plaza
    scene.add(g); g.updateMatrixWorld(true);
    const pk = new Kit();
    const W = 12, D = 9, Hh = 4.4, col = new THREE.Color(p.color);
    const theme = themeOf(p.id);
    const wallMat = theme === 'sec' ? lib.METAL_DARK : theme === 'ai' ? lib.FACADE : theme === 'client' ? M.brick : lib.CONCRETE;
    const accent = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2.8) });
    // floor + step
    pk.box(M.concreteDark, W + 1, 0.4, D + 1, 0, 0.2, 0); pk.box(M.concreteDark, 5, 0.2, 1, 0, 0.1, D / 2 + 1);
    // back + side walls
    pk.box(wallMat, W, Hh, 0.4, 0, 0.4 + Hh / 2, -D / 2 + 0.2);
    pk.box(M.concrete, 0.4, Hh, D - 1.5, -W / 2 + 0.2, 0.4 + Hh / 2, -0.75);
    // glass wall with mullions on the other side
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.06, Hh - 0.1, D - 1.5), M.glass); glass.position.set(W / 2 - 0.2, 0.4 + Hh / 2, -0.75); g.add(glass);
    for (let m = -1; m <= 1; m++) pk.box(M.alu, 0.1, Hh, 0.08, W / 2 - 0.2, 0.4 + Hh / 2, -0.75 + m * (D - 1.5) / 2);
    // roof + fascia + columns
    pk.box(M.concrete, W + 1.6, 0.36, D + 1.8, 0, 0.4 + Hh + 0.18, 0.2);
    pk.box(M.alu, W + 1.62, 0.5, 0.08, 0, 0.4 + Hh + 0.1, D / 2 + 1.1);
    for (const sx of [-W / 2 + 0.4, W / 2 - 0.4]) pk.cyl(M.steel, 0.1, 0.1, Hh, sx, 0.4 + Hh / 2, D / 2 + 0.5, 12);
    // big screen on the back wall
    pk.box(M.bezel, 4.3, 4.3, 0.12, 0, 2.75, -D / 2 + 0.46);
    // kiosk
    pk.box(M.alu, 0.8, 1.05, 0.5, 0, 0.92, 0.6); pk.box(M.bezel, 0.86, 0.06, 0.62, 0, 1.47, 0.62, 0, -0.35);
    // planters with shrubs
    for (const sx of [-3.8, 3.8]) {
      pk.box(M.concrete, 1.4, 0.6, 1.4, sx, 0.7, D / 2 + 1.0); pk.box(M.soil, 1.2, 0.05, 1.2, sx, 1.0, D / 2 + 1.0);
      const shrub = new THREE.IcosahedronGeometry(0.7, 5); const pp = shrub.attributes.position; for (let q = 0; q < pp.count; q++) { const f = 1 + nz.n2(pp.getX(q) * 3 + sx, pp.getY(q) * 3 + i) * 0.25; pp.setXYZ(q, pp.getX(q) * f, pp.getY(q) * f * 0.8, pp.getZ(q) * f); } shrub.computeVertexNormals();
      pk.add(shrub, M.bush, mtx(sx, 1.45, D / 2 + 1.0));
    }
    // accent LED line
    pk.box(accent, W + 1.5, 0.05, 0.05, 0, 0.4 + Hh - 0.03, D / 2 + 1.05);
    pk.box(accent, 0.05, Hh, 0.05, -W / 2 - 0.5, 0.4 + Hh / 2, D / 2 + 1.05); pk.box(accent, 0.05, Hh, 0.05, W / 2 + 0.5, 0.4 + Hh / 2, D / 2 + 1.05);
    pk.box(accent, W - 0.6, 0.04, 0.04, 0, 0.42, -D / 2 + 0.45);
    pk.build(g);
    // screen content + name sign
    const holo = makeHolo(p.kind, p.color, p.tagline || p.name); holo.update(0);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ map: holo.tex, toneMapped: false })); scr.position.set(0, 2.75, -D / 2 + 0.53); g.add(scr);
    const label = p.hq ? 'PLAYER 1 HQ' : p.name;
    const subLine = p.hq ? 'Profile · skills · contact' : `Level ${String(p.level).padStart(2, '0')} · ${p.tagline}`;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.2), new THREE.MeshBasicMaterial({ map: signTex(label, subLine, p.color), color: new THREE.Color(0.78, 0.78, 0.78), toneMapped: false }));
    sign.position.set(0, 0.4 + Hh + 0.36 + 0.62, D / 2 + 0.7); sign.castShadow = true; g.add(sign);
    const signBack = new THREE.Mesh(new THREE.BoxGeometry(4.9, 1.3, 0.08), M.alu); signBack.position.set(0, 0.4 + Hh + 0.36 + 0.62, D / 2 + 0.64); g.add(signBack);
    const sign2 = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.47), new THREE.MeshBasicMaterial({ map: signTex(label, p.hq ? 'Profile' : `Level ${String(p.level).padStart(2, '0')}`, p.color, true), color: new THREE.Color(0.78, 0.78, 0.78), toneMapped: false })); sign2.position.set(0, 1.52, 0.9); sign2.rotation.x = -0.35; g.add(sign2);
    // physics (world space)
    const wp = (x, z) => g.localToWorld(new THREE.Vector3(x, 0, z));
    const rot = -g.rotation.y;
    const addBox = (x, z, hw, hd, top, floor = false) => { const c = wp(x, z); physics.boxes.push({ x: c.x, z: c.z, hw, hd, rot, top: B + top, bottom: B, floor }); };
    addBox(0, 0, (W + 1) / 2, (D + 1) / 2, 0.4, true);
    addBox(0, D / 2 + 1, 2.5, 0.5, 0.2, true);
    addBox(0, -D / 2 + 0.2, W / 2, 0.2, 6);
    addBox(-W / 2 + 0.2, -0.75, 0.2, (D - 1.5) / 2, 6);
    addBox(W / 2 - 0.2, -0.75, 0.15, (D - 1.5) / 2, 6);
    addBox(0, 0.6, 0.4, 0.25, 1.5);
    for (const sx of [-W / 2 + 0.4, W / 2 - 0.4]) { const c = wp(sx, D / 2 + 0.5); physics.circles.push({ x: c.x, z: c.z, r: 0.12 }); }
    for (const sx of [-3.8, 3.8]) { const c = wp(sx, D / 2 + 1); physics.circles.push({ x: c.x, z: c.z, r: 0.85 }); }
    { const rc = wp(0, 0); roofs.push({ x: rc.x, z: rc.z, rot: g.rotation.y, y: B + 0.4 + Hh }); }
    const front = wp(0, 1.8); front.y = B + 0.4;
    interact.push({ pos: front, radius: 3.4, type: p.hq ? 'profile' : 'project', data: p, color: p.color });
    screens.push({ holo, pos: wp(0, -D / 2), mesh: scr });
    effects.addLoop(front.x, front.y + 0.02, front.z);
    emitters.push({ pos: wp(0, D / 2 + 1.4).setY(B + 5.4), color: col.clone(), power: 18, streak: true, kind: 'sign' });
    emitters.push({ pos: wp(0, -D / 2 + 1.5).setY(B + 2.8), color: col.clone(), power: 9, streak: false, kind: 'screen' });
    weather && weather.addDripLine(wp(-W / 2 - 0.8, D / 2 + 1.1), wp(W / 2 + 0.8, D / 2 + 1.1), B + 0.4 + Hh, B + 0.4, 12);
    // themed tech props inside (Blender assets)
    const ry = g.rotation.y, at = (lx, lz, rot = 0) => ({ pos: wp(lx, lz).setY(B + 0.4), ry: ry + rot });
    if (theme === 'sec') { for (const z of [-2.6, -1.2, 0.2]) addProp('server_rack', at(-W / 2 + 0.9, z, Math.PI / 2)); addProp('control_panel', at(W / 2 - 1, -2.5, -Math.PI / 2)); }
    else if (theme === 'ai') { addProp('workstation', at(-3.6, -2.2)); addProp('monitor', at(3.4, -2.6)); addProp('monitor', at(4.4, -2.6)); }
    else if (theme === 'hq') { addProp('control_panel', at(-4, -3.8)); addProp('workstation', at(3.6, -2.2)); }
    else { addProp('workstation', at(-3.6, -2.2)); addProp('monitor', at(3.8, -2.6)); }
    addProp('security_camera', { pos: wp(W / 2 + 0.6, D / 2 + 1.0).setY(B + 0.4 + Hh - 0.25), ry: ry + 0.6 });
  });
  for (const [k2, list] of Object.entries(props)) if (models[k2]) instanceAsset(models[k2], list, lib, scene, { screenMap: screens[0] && screens[0].holo.tex });

  // ── overlook: identity terminal + link pedestals ──
  {
    const o = L.LOOK, y = o.h, ok = new Kit();
    const deck = new THREE.CylinderGeometry(o.r - 1, o.r - 1, 0.3, 48); const duv = deck.attributes.uv, dp = deck.attributes.position;
    for (let i = 0; i < duv.count; i++) duv.setXY(i, dp.getX(i) / 3, dp.getZ(i) / 1.2);
    const deckMat = M.wood; // warm timber deck over the forest view
    ok.add(deck, deckMat, mtx(o.x, y + 0.05, o.z));
    physics.boxes.push({ x: o.x, z: o.z, hw: o.r - 1.4, hd: o.r - 1.4, rot: 0, top: y + 0.2, bottom: y - 1, floor: true });
    for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.25) continue; // gap toward the path
      const x = o.x + Math.cos(a) * (o.r - 1.2), z = o.z + Math.sin(a) * (o.r - 1.2); ok.cyl(M.steel, 0.04, 0.04, 1.05, x, y + 0.7, z, 6); physics.circles.push({ x, z, r: 0.25 }); }
    const rail = new THREE.TorusGeometry(o.r - 1.2, 0.035, 6, 96, Math.PI * 2 - 0.5); rail.rotateX(Math.PI / 2); rail.rotateY(0.25); ok.add(rail, new THREE.MeshBasicMaterial({ color: new THREE.Color('#27e1ff').multiplyScalar(2.6) }), mtx(o.x, y + 1.22, o.z));
    emitters.push({ pos: new THREE.Vector3(o.x - 3, y + 3, o.z), color: new THREE.Color('#27a8ff'), power: 24, streak: false, kind: 'terminal' });
    emitters.push({ pos: new THREE.Vector3(o.x + 4, y + 2, o.z + 4), color: new THREE.Color('#ff2bd6'), power: 14, streak: false, kind: 'terminal' });
    for (const [dx, dz] of [[-7, -4], [-7.4, 3]]) instanceAsset(models.server_rack, [{ pos: new THREE.Vector3(o.x + dx, y + 0.2, o.z + dz), ry: Math.PI / 2 }], lib, scene);
    // identity monolith facing the path (east, +x)
    ok.box(M.concreteDark, 0.8, 5.5, 3.2, o.x - 4, y + 2.75, o.z);
    ok.box(M.bezel, 0.1, 3.1, 3.1, o.x - 3.56, y + 3.2, o.z);
    physics.boxes.push({ x: o.x - 4, z: o.z, hw: 0.45, hd: 1.65, rot: 0, top: y + 6, bottom: y });
    const holo = makeHolo('profile', '#27a8ff', 'IDENTITY TERMINAL'); holo.update(0);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.9), new THREE.MeshBasicMaterial({ map: holo.tex, toneMapped: false })); scr.position.set(o.x - 3.5, y + 3.2, o.z); scr.rotation.y = Math.PI / 2; scene.add(scr);
    screens.push({ holo, pos: scr.position.clone(), mesh: scr });
    interact.push({ pos: new THREE.Vector3(o.x - 1.8, y, o.z), radius: 2.6, type: 'profile', data: { name: 'PLAYER 1', color: '#27a8ff', id: 'identity' }, color: '#27a8ff' });
    effects.addLoop(o.x - 1.8, y + 0.22, o.z);
    const links = [['GITHUB', PROFILE.links.github, '#e8e8e8'], ['LINKEDIN', PROFILE.links.linkedin, '#2b8cff'], ['INSTAGRAM', PROFILE.links.instagram, '#ff4fa3'], ['EMAIL', PROFILE.links.email, '#39d98a']];
    links.forEach(([name, url, c], j) => {
      const a = Math.PI * (0.62 + j * 0.25), x = o.x + Math.cos(a) * 6.5, z = o.z + Math.sin(a) * 6.5;
      ok.box(M.alu, 0.7, 1.1, 0.5, x, y + 0.75, z, -a);
      const st = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshBasicMaterial({ map: signTex(name, 'Tap / press E to open', c), color: new THREE.Color(0.85, 0.85, 0.85), toneMapped: false }));
      st.position.set(x, y + 1.55, z); st.lookAt(o.x, y + 1.55, o.z); st.translateZ(0.27); scene.add(st);
      physics.circles.push({ x, z, r: 0.45 });
      interact.push({ pos: new THREE.Vector3(x + (o.x - x) * 0.22, y, z + (o.z - z) * 0.22), radius: 1.5, type: 'link', data: { name, url }, color: c });
    });
    // telescope + bench
    ok.cyl(M.alu, 0.05, 0.05, 1.2, o.x + 3, y + 0.75, o.z + 6.5, 8); ok.add(new THREE.CylinderGeometry(0.12, 0.09, 1.1, 14).rotateZ(1.2), M.steel, mtx(o.x + 3, y + 1.45, o.z + 6.5));
    physics.circles.push({ x: o.x + 3, z: o.z + 6.5, r: 0.3 });
    ok.build(scene);
  }
  k.build(scene);

  function update(t, cam) {
    for (const s of screens) if (s.pos.distanceToSquared(cam.position) < 34 * 34) s.holo.update(t);
  }
  if (weather && weather.setRoofs) weather.setRoofs(roofs);
  return { interact, update, list, emitters };
}
