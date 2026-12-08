// The open world beyond Neon City, dressed with the Blender town assets (assets/models/town):
//   Green Valley  — two farmyards (farmhouse, barn, silos, tractor, fences), hay bales in the fields, windmills
//   Pine Ridge    — a mountain village of log cabins around a chapel square on a plateau
//   Harbour Town  — rows of coloured cottages, a promenade, wooden docks, fishing boats and a lighthouse
// Everything is instanced in spatial chunks; buildings get physics boxes; lamps feed the pooled real lights.
import * as THREE from 'three';
import { instanceAsset } from '../engine/materials.js';
import { L, nearestRoad } from './layout.js';
import { makeNoise } from '../engine/noise.js';

// local footprints (three.js space, front of every asset faces +Z): half-width x, half-depth z, height, z offset
const FOOT = {
  farmhouse: [5.2, 4.2, 9, 0], barn: [7.2, 5.2, 11, 0], tractor: [1.7, 1.0, 3.4, 0], cabin: [3.8, 3.2, 5.6, 0], chapel: [3.6, 7.8, 14, 1.4],
  cottage_blue: [3.1, 3.6, 6, 0], cottage_yellow: [3.1, 3.6, 6, 0], cottage_white: [3.1, 3.6, 6, 0], fence: [2.1, 0.12, 1.3, 0],
};
const ROUND = { silo: 2.7, windmill: 3.1, lighthouse: 4.6, haybale: 0.8 };

export function buildRegions({ scene, field, physics, lib, town, city, quality }) {
  const P = {}, emitters = [], updates = [], zones = [], nz = makeNoise(91);
  const ground = (x, z) => field.height(x, z);
  const place = (k, x, z, ry = 0, s = 1, y = null) => {
    if (!town[k] && !city[k]) return false;
    const h = y ?? ground(x, z); if (y == null && h < 0.4) return false;                              // never in the water
    (P[k] = P[k] || []).push({ pos: new THREE.Vector3(x, h - 0.05, z), ry, s });
    const f = FOOT[k];
    if (f) { const c = Math.cos(ry), sn = Math.sin(ry); physics.boxes.push({ x: x + sn * f[3], z: z + c * f[3], hw: f[0] * s, hd: f[1] * s, rot: -ry, top: h + f[2] * s, bottom: h - 2 }); }
    if (ROUND[k]) physics.circles.push({ x, z, r: ROUND[k] * s });
    return true;
  };
  const face = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
  const lamp = (x, z, color = '#ffb066', power = 30) => { const h = ground(x, z); if (place('streetlight', x, z, nz.rand() * 6.3)) { emitters.push({ pos: new THREE.Vector3(x, h + 5.6, z), color: new THREE.Color(color), power, streak: true, kind: 'lamp' }); physics.circles.push({ x, z, r: 0.18 }); } };
  const offRoad = (x, z, d = 9) => !nearestRoad(x, z, d);

  // ── Green Valley farms ──
  function farmyard(cx, cz, rot, big) {
    const R = (lx, lz) => [cx + lx * Math.cos(rot) + lz * Math.sin(rot), cz - lx * Math.sin(rot) + lz * Math.cos(rot)];
    const at = (k, lx, lz, dry = 0) => { const [x, z] = R(lx, lz); place(k, x, z, rot + dry); };
    at('farmhouse', -18, -8, 0); at('barn', 16, -14, 0); at('silo', 30, -6); if (big) at('silo', 30, 3); at('tractor', 4, 8, 0.6);
    if (big) at('windmill', -40, -30, 0.3);
    // fence ring with a gate toward the road (local +z)
    for (let a = 0; a < 36; a++) { const ang = a / 36 * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(ang - Math.PI / 2), Math.cos(ang - Math.PI / 2))) < 0.3) continue; const [x, z] = R(Math.cos(ang) * 46, Math.sin(ang) * 46); if (offRoad(x, z, 6)) place('fence', x, z, -ang + rot + Math.PI / 2); }
    const [lx, lz] = R(0, 0); lamp(lx, lz, '#ffd29a', 26);
  }
  farmyard(L.FARM.x + 15, L.FARM.z - 10, 0.35, true);
  farmyard(L.FARM.x + 110, L.FARM.z + 175, -0.4, false);
  for (const [x, z] of [[L.FARM.x - 90, L.FARM.z - 120], [L.FARM.x + 150, L.FARM.z - 40], [L.FARM.x + 40, L.FARM.z + 120]]) place('windmill', x, z, face(x, z, L.FARM.x, L.FARM.z));
  let bales = 0;
  for (let i = 0; i < 600 && bales < (quality.low ? 40 : 90); i++) {
    const x = L.FARM.x + (nz.rand() * 2 - 1) * L.FARM.r, z = L.FARM.z + (nz.rand() * 2 - 1) * L.FARM.r;
    if (field.zone(x, z)[0] < 0.8 || !offRoad(x, z, 10) || Math.hypot(x - L.FARM.x - 15, z - L.FARM.z + 10) < 55) continue;
    if (place('haybale', x, z, nz.rand() * 6.3)) bales++;
  }
  zones.push({ id: 'farm', name: 'Green Valley', blurb: 'Farmland, barns, silos and windmills', pos: new THREE.Vector3(L.FARM.x - 25, 0, L.FARM.z + 30), look: new THREE.Vector3(L.FARM.x + 15, 0, L.FARM.z - 10) });

  // ── Pine Ridge mountain village ──
  const V = L.VILLAGE;
  place('chapel', V.x - 12, V.z - 18, face(V.x - 12, V.z - 18, V.x, V.z));
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2 + 0.2, r = i % 2 ? 46 : 70, x = V.x + Math.cos(a) * r, z = V.z + Math.sin(a) * r;
    if (offRoad(x, z, 10)) place('cabin', x, z, face(x, z, V.x, V.z));
  }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, x = V.x + Math.cos(a) * 26, z = V.z + Math.sin(a) * 26; lamp(x, z, '#ffb066', 26); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; place('bench', V.x + Math.cos(a) * 14, V.z + Math.sin(a) * 14, -a); }
  zones.push({ id: 'village', name: 'Pine Ridge', blurb: 'Mountain village of log cabins, high above the valley', pos: new THREE.Vector3(V.x + 32, 0, V.z + 6), look: new THREE.Vector3(V.x - 12, 0, V.z - 18) });

  // ── Harbour Town ── (coast normal n points to the sea, u runs along the coast)
  const H = L.HARBOUR, n = [Math.SQRT1_2, Math.SQRT1_2], u = [Math.SQRT1_2, -Math.SQRT1_2];
  const HP = (a, b) => [H.x + u[0] * a + n[0] * b, H.z + u[1] * a + n[1] * b];
  const seaYaw = Math.atan2(n[0], n[1]);
  const walls = ['cottage_blue', 'cottage_yellow', 'cottage_white'];
  for (const [row, yaw] of [[-55, seaYaw], [-25, seaYaw + Math.PI], [10, seaYaw]]) for (let a = -100; a <= 100; a += 20) {
    const [x, z] = HP(a + (row === -25 ? 10 : 0), row); if (offRoad(x, z, 9)) place(walls[Math.abs(Math.round(a / 20) + row) % 3], x, z, yaw);
  }
  for (let a = -110; a <= 110; a += 27) { const [x, z] = HP(a, 40); lamp(x, z, '#ffc47a', 26); }
  // docks over the sea + moored boats
  const dock = new THREE.MeshStandardMaterial({ map: lib.WOOD.map, color: '#8a6440', roughness: 0.85 });
  for (const a of [-45, 25]) {
    const [x0, z0] = HP(a, 70), [x1, z1] = HP(a, 150), len = Math.hypot(x1 - x0, z1 - z0);
    const d = new THREE.Mesh(new THREE.BoxGeometry(4, 0.25, len), dock); d.position.set((x0 + x1) / 2, 2.95, (z0 + z1) / 2); d.rotation.y = seaYaw; d.castShadow = d.receiveShadow = true; scene.add(d);
    physics.boxes.push({ x: d.position.x, z: d.position.z, hw: 2, hd: len / 2, rot: -seaYaw, top: 3.07, bottom: -3, floor: true });
    for (const s of [-1, 1]) { const [bx, bz] = HP(a + s * 7, 128); place('fishing_boat', bx, bz, seaYaw + Math.PI / 2, 1, 0.15); }
  }
  { const [x, z] = HP(118, 62); if (place('lighthouse', x, z, 0)) emitters.push({ pos: new THREE.Vector3(x, ground(x, z) + 21.5, z), color: new THREE.Color('#ffcc80'), power: 120, streak: false, kind: 'lighthouse' }); }
  zones.push({ id: 'harbour', name: 'Harbour Town', blurb: 'Seaside cottages, docks, boats and a lighthouse', pos: new THREE.Vector3(HP(-5, 46)[0], 0, HP(-5, 46)[1]), look: new THREE.Vector3(HP(45, 92)[0], 0, HP(45, 92)[1]) });

  // instance everything, chunked so off-screen towns cost nothing
  const shadowKinds = /farmhouse|barn|silo|windmill|cabin|chapel|cottage|lighthouse|tractor/;
  for (const [k, list] of Object.entries(P)) instanceAsset(town[k] || city[k], list, lib, scene, { chunk: 128, shadow: quality.shadow > 0 && shadowKinds.test(k) });

  // turning windmill blades (individual meshes: only a handful)
  const blades = [];
  if (town.windmill_blades) for (const w of P.windmill || []) {
    const g = new THREE.Group(); town.windmill_blades.scene.traverse(o => { if (o.isMesh) { const m = new THREE.Mesh(o.geometry, lib[(o.material.name || '').toUpperCase()] || lib.WOOD); m.castShadow = quality.shadow > 0; m.applyMatrix4(o.matrixWorld); g.add(m); } });
    const c = Math.cos(w.ry), s = Math.sin(w.ry); g.position.set(w.pos.x + s * 3.25, w.pos.y + 13.2, w.pos.z + c * 3.25); g.rotation.set(0, w.ry, 0); scene.add(g);
    blades.push({ g, sp: 0.6 + nz.rand() * 0.5, ry: w.ry });
  }
  updates.push((t, dt) => { for (const b of blades) b.g.rotation.set(0, b.ry, t * b.sp); });
  return { emitters, zones, update(t, dt) { for (const f of updates) f(t, dt); } };
}
