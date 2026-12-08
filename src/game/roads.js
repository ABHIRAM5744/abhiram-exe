// Highways between Neon City and the towns: an asphalt ribbon that follows the carved road profile, a crisp
// canvas texture (edge lines, dashed centre line, mipmapped + anisotropic), street lights every 60 m feeding the
// pooled real lights, and direction signs at each city exit.
import * as THREE from 'three';
import { ROADS, CITY_R } from './layout.js';
import { instanceAsset } from '../engine/materials.js';

function roadTexture(aniso) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
  const im = g.createImageData(256, 512);
  for (let i = 0; i < im.data.length; i += 4) { const v = 58 + Math.random() * 22; im.data[i] = v; im.data[i + 1] = v; im.data[i + 2] = v + 3; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  g.fillStyle = '#e8e8e2'; g.fillRect(14, 0, 7, 512); g.fillRect(235, 0, 7, 512);           // edge lines
  g.fillStyle = '#e8c25a'; g.fillRect(124, 0, 8, 300);                                         // dashed centre line
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(60, 0, 22, 512); g.fillRect(174, 0, 22, 512);  // tyre wear
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
}
function signTexture(lines) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#0e5a33'; g.fillRect(0, 0, 1024, 512); g.strokeStyle = '#ffffff'; g.lineWidth = 14; g.strokeRect(18, 18, 988, 476);
  g.fillStyle = '#ffffff'; g.textBaseline = 'middle';
  lines.forEach(([a, b], i) => { const y = 140 + i * 170; g.font = '700 86px Inter, "Segoe UI", Arial, sans-serif'; g.fillText(a, 60, y, 640); g.font = '600 70px Inter, Arial, sans-serif'; g.textAlign = 'right'; g.fillText(b, 964, y); g.textAlign = 'left'; });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildRoads({ scene, field, physics, lib, city, quality }) {
  const mat = new THREE.MeshStandardMaterial({ map: roadTexture(quality.aniso), roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const HALF = 3.6, emitters = [], lamps = [];
  // v14 realism: concrete kerbs on both edges, steel guard rails (with posts you can't drive through) where the road
  // runs along an embankment. Everything merged into two meshes + one instanced post mesh.
  const kerb = { pos: [], idx: [] }, rail = { pos: [], idx: [] }, posts = [];
  const quad = (G, a, b, c, d) => { const n = G.pos.length / 3; G.pos.push(...a, ...b, ...c, ...d); G.idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  for (const r of ROADS) {
    const S = r.samples, pos = [], uv = [], idx = [];
    S.forEach((p, i) => {
      const px = -p.dz, pz = p.dx;
      for (const side of [-1, 1]) { const x = p.x + px * HALF * side, z = p.z + pz * HALF * side; pos.push(x, Math.max(field.height(x, z), p.h) + 0.06, z); uv.push(side < 0 ? 0 : 1, p.s / 12); }
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      if (i % 15 === 7) { const side = (i / 15) % 2 < 1 ? 1 : -1; lamps.push({ pos: new THREE.Vector3(p.x + px * (HALF + 1.2) * side, field.height(p.x + px * (HALF + 1.2) * side, p.z + pz * (HALF + 1.2) * side), p.z + pz * (HALF + 1.2) * side), ry: Math.atan2(-px * side, -pz * side) }); }
    });
    // kerbs and rails, per side
    for (const side of [-1, 1]) {
      let prev = null;
      S.forEach((p, i) => {
        const px = -p.dz * side, pz = p.dx * side, at = o => [p.x + px * o, p.z + pz * o];
        const [ix, iz] = at(HALF), [ox, oz] = at(HALF + 0.32), y0 = Math.max(field.height(ix, iz), p.h) + 0.06, y1 = y0 + 0.13;
        const [fx, fz] = at(HALF + 3.2), drop = y0 - field.height(fx, fz), [gx, gz] = at(HALF + 0.85);
        const cur = { inB: [ix, y0, iz], inT: [ix, y1, iz], outT: [ox, y1, oz], outB: [ox, Math.min(y1, field.height(ox, oz)) - 0.05, oz], rail: drop > 1.4 && Math.hypot(p.x, p.z) > CITY_R + 4, g: [gx, y0 + 0.5, gz], gt: [gx, y0 + 0.82, gz] };
        if (prev) {
          const fl = side < 0 ? (a, b, c, d) => quad(kerb, a, b, c, d) : (a, b, c, d) => quad(kerb, d, c, b, a);
          fl(prev.inB, cur.inB, cur.inT, prev.inT); fl(prev.inT, cur.inT, cur.outT, prev.outT); fl(prev.outT, cur.outT, cur.outB, prev.outB);
          if (cur.rail && prev.rail) {
            quad(rail, prev.g, cur.g, cur.gt, prev.gt);
            physics.circles.push({ x: (prev.g[0] + cur.g[0]) / 2, z: (prev.g[2] + cur.g[2]) / 2, r: 0.25 });
          }
        }
        if (cur.rail) { posts.push(new THREE.Vector3(gx, y0, gz)); physics.circles.push({ x: gx, z: gz, r: 0.25 }); }
        prev = cur;
      });
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = 'road:' + r.id; scene.add(m);
  }
  const mk = (G, m) => { if (!G.pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.pos, 3)); g.setIndex(G.idx); g.computeVertexNormals(); g.computeBoundingSphere(); const o = new THREE.Mesh(g, m); o.receiveShadow = true; scene.add(o); return o; };
  mk(kerb, new THREE.MeshStandardMaterial({ color: '#a7a59f', roughness: 0.9 }));
  const steel = new THREE.MeshStandardMaterial({ color: '#b9bec4', metalness: 0.75, roughness: 0.35, side: THREE.DoubleSide });
  const rm = mk(rail, steel); if (rm) rm.castShadow = quality.shadow > 0;
  if (posts.length) {
    const pg = new THREE.BoxGeometry(0.12, 0.85, 0.12); pg.translate(0, 0.42, 0);
    const im = new THREE.InstancedMesh(pg, steel, posts.length), mt = new THREE.Matrix4();
    posts.forEach((v, i) => im.setMatrixAt(i, mt.makeTranslation(v.x, v.y, v.z))); im.computeBoundingSphere(); scene.add(im);
  }
  if (city.streetlight) {
    instanceAsset(city.streetlight, lamps, lib, scene, { chunk: 160 });
    for (const l of lamps) { physics.circles.push({ x: l.pos.x, z: l.pos.z, r: 0.2 }); emitters.push({ pos: l.pos.clone().add(new THREE.Vector3(Math.sin(l.ry) * 1.4, 5.4, Math.cos(l.ry) * 1.4)), color: new THREE.Color('#ffb066'), power: 34, streak: true, kind: 'lamp' }); }
  }
  // direction signs just outside the city at each highway start
  const post = new THREE.MeshStandardMaterial({ color: '#5a6066', metalness: 0.6, roughness: 0.4 });
  for (const r of ROADS.filter(r => r.id !== 'link')) {
    const p = r.samples[6], px = -p.dz, pz = p.dx, x = p.x + px * (HALF + 2.5), z = p.z + pz * (HALF + 2.5), h = field.height(x, z);
    // front faces drivers leaving the city; the back (for drivers coming home) points to Neon City. Each side reads correctly.
    const face = (lines) => new THREE.MeshBasicMaterial({ map: signTexture(lines), color: new THREE.Color(0.85, 0.85, 0.85), toneMapped: false });
    const board = new THREE.Group(), geo = new THREE.PlaneGeometry(4.4, 2.2);
    const f = new THREE.Mesh(geo, face([[r.to, `${Math.round(r.length / 10) * 10} m`], [r.name, '→']])); f.position.z = 0.03;
    const b = new THREE.Mesh(geo, face([['Neon City', ''], [r.name, '←']])); b.rotation.y = Math.PI; b.position.z = -0.03;
    const back = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.3, 0.05), post);
    board.add(f, b, back); board.position.set(x, h + 4.2, z); board.rotation.y = Math.atan2(-p.dx, -p.dz); scene.add(board);
    for (const s of [-1.8, 1.8]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.3, 8), post); c.position.set(x + Math.cos(board.rotation.y) * s, h + 2.65, z - Math.sin(board.rotation.y) * s); scene.add(c); physics.circles.push({ x: c.position.x, z: c.position.z, r: 0.12 }); }
  }
  return { emitters };
}
