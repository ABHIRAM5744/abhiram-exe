// Highways between Neon City and the towns: an asphalt ribbon that follows the carved road profile, a crisp
// canvas texture (edge lines, dashed centre line, mipmapped + anisotropic), street lights every 60 m feeding the
// pooled real lights, and direction signs at each city exit.
import * as THREE from 'three';
import { ROADS } from './layout.js';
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
  for (const r of ROADS) {
    const S = r.samples, pos = [], uv = [], idx = [];
    S.forEach((p, i) => {
      const px = -p.dz, pz = p.dx;
      for (const side of [-1, 1]) { const x = p.x + px * HALF * side, z = p.z + pz * HALF * side; pos.push(x, Math.max(field.height(x, z), p.h) + 0.06, z); uv.push(side < 0 ? 0 : 1, p.s / 12); }
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      if (i % 15 === 7) { const side = (i / 15) % 2 < 1 ? 1 : -1; lamps.push({ pos: new THREE.Vector3(p.x + px * (HALF + 1.2) * side, field.height(p.x + px * (HALF + 1.2) * side, p.z + pz * (HALF + 1.2) * side), p.z + pz * (HALF + 1.2) * side), ry: Math.atan2(-px * side, -pz * side) }); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = 'road:' + r.id; scene.add(m);
  }
  if (city.streetlight) {
    instanceAsset(city.streetlight, lamps, lib, scene, { chunk: 160 });
    for (const l of lamps) { physics.circles.push({ x: l.pos.x, z: l.pos.z, r: 0.2 }); emitters.push({ pos: l.pos.clone().add(new THREE.Vector3(Math.sin(l.ry) * 1.4, 5.4, Math.cos(l.ry) * 1.4)), color: new THREE.Color('#ffb066'), power: 34, streak: true, kind: 'lamp' }); }
  }
  // direction signs just outside the city at each highway start
  const post = new THREE.MeshStandardMaterial({ color: '#5a6066', metalness: 0.6, roughness: 0.4 });
  for (const r of ROADS.filter(r => r.id !== 'link')) {
    const p = r.samples[6], px = -p.dz, pz = p.dx, x = p.x + px * (HALF + 2.5), z = p.z + pz * (HALF + 2.5), h = field.height(x, z);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), new THREE.MeshBasicMaterial({ map: signTexture([[r.to, `${Math.round(r.length / 10) * 10} m`], [r.name, '→']]), color: new THREE.Color(0.85, 0.85, 0.85), toneMapped: false, side: THREE.DoubleSide }));
    board.position.set(x, h + 4.2, z); board.rotation.y = Math.atan2(-p.dx, -p.dz); scene.add(board);
    for (const s of [-1.8, 1.8]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 5.3, 8), post); c.position.set(x + Math.cos(board.rotation.y) * s, h + 2.65, z - Math.sin(board.rotation.y) * s); scene.add(c); physics.circles.push({ x: c.position.x, z: c.position.z, r: 0.12 }); }
  }
  return { emitters };
}
