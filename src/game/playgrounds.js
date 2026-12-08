// Playgrounds outside the neon core: a sports arena (pitch, running track, climbable stands, floodlights, goals and
// a kickable ball) and a harbour beach (sand shore, pier, boats, umbrellas, loungers, volleyball net, lifeguard tower).
// All geometry is merged per material; colliders feed the custom physics; floodlights join the city light pool.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { L, CITY_R } from './layout.js';

class Kit {
  constructor() { this.b = new Map(); }
  add(geo, mat, m) { if (m) geo.applyMatrix4(m); if (!this.b.has(mat)) this.b.set(mat, []); this.b.get(mat).push(geo.index ? geo.toNonIndexed() : geo); }
  box(mat, w, h, d, x, y, z, ry = 0) { this.add(new THREE.BoxGeometry(w, h, d), mat, mtx(x, y, z, ry)); }
  cyl(mat, rt, rb, h, x, y, z, seg = 10, rx = 0, rz = 0) { this.add(new THREE.CylinderGeometry(rt, rb, h, seg), mat, mtx(x, y, z, 0, rx, rz)); }
  build(scene, shadow = true) {
    for (const [mat, list] of this.b) {
      list.forEach(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); });
      const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = shadow; m.receiveShadow = true; scene.add(m);
    }
  }
}
function mtx(x, y, z, ry = 0, rx = 0, rz = 0) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)); }
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; }
// stadium outline (two straights + two semicircles) as a THREE.Shape in XZ (shape Y = world Z)
function stadium(hs, R, seg = 32) {
  const s = new THREE.Shape(); s.moveTo(-hs, -R); s.lineTo(hs, -R); s.absarc(hs, 0, R, -Math.PI / 2, Math.PI / 2, false); s.lineTo(-hs, R); s.absarc(-hs, 0, R, Math.PI / 2, Math.PI * 1.5, false); return s;
}
function ringShape(hs, r0, r1) { const s = stadium(hs, r1); s.holes.push(stadium(hs, r0)); return s; }
const flat = geo => { geo.rotateX(-Math.PI / 2); return geo; }; // shape lies in XY → XZ (y up)

export function buildPlaygrounds({ scene, field, physics, lib, textures, interact }) {
  const emitters = [], updates = [], zones = [];
  const A = L.ARENA, y0 = A.h, ax = A.x, az = A.z;
  const k = new Kit();
  const M = {
    track: new THREE.MeshStandardMaterial({ color: '#a8432e', roughness: 0.85 }),
    white: new THREE.MeshStandardMaterial({ color: '#f2f2ee', roughness: 0.6 }),
    seatA: new THREE.MeshStandardMaterial({ color: '#1f6fd1', roughness: 0.5 }),
    seatB: new THREE.MeshStandardMaterial({ color: '#e8e8e8', roughness: 0.5 }),
    net: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }),
    wood: new THREE.MeshStandardMaterial({ map: textures.wood, color: '#c9a27a', roughness: 0.85 }),
    sailA: new THREE.MeshStandardMaterial({ color: '#ff5a4f', roughness: 0.7, side: THREE.DoubleSide }),
    sailB: new THREE.MeshStandardMaterial({ color: '#ffd23d', roughness: 0.7, side: THREE.DoubleSide }),
    sailC: new THREE.MeshStandardMaterial({ color: '#27b3ff', roughness: 0.7, side: THREE.DoubleSide }),
    hull: new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.45 }),
    hullStripe: new THREE.MeshStandardMaterial({ color: '#1d3c6e', roughness: 0.45 }),
    towel: new THREE.MeshStandardMaterial({ color: '#2bb3a3', roughness: 0.9 }),
    red: new THREE.MeshStandardMaterial({ color: '#d9342b', roughness: 0.6 }),
  };

  // ── sports arena ──
  const HS = 26, RIN = 17, TW = 6.4;                 // track: straights ±26 m, inner radius 17 m, 6 lanes
  const pitchTex = canvasTex(1024, 640, (g, w, h) => {
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#3f8a3a' : '#469843'; g.fillRect(i * w / 12, 0, w / 12 + 1, h); }
    g.strokeStyle = '#f4f4f0'; g.lineWidth = 6; const m = 24;
    g.strokeRect(m, m, w - 2 * m, h - 2 * m); g.beginPath(); g.moveTo(w / 2, m); g.lineTo(w / 2, h - m); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, 70, 0, 7); g.stroke();
    for (const s of [0, 1]) { const x = s ? w - m : m, d = s ? -1 : 1; g.strokeRect(Math.min(x, x + d * 150), h / 2 - 170, 150, 340); g.strokeRect(Math.min(x, x + d * 55), h / 2 - 80, 55, 160); }
  });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(2 * HS + 6, 2 * RIN - 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: pitchTex, roughness: 0.9 }));
  pitch.position.set(ax, y0 + 0.02, az); pitch.receiveShadow = true; scene.add(pitch);
  // infield grass around the pitch (inside the track)
  const infield = new THREE.Mesh(flat(new THREE.ShapeGeometry(stadium(HS, RIN), 24)), new THREE.MeshStandardMaterial({ color: '#3b7f37', roughness: 0.95 }));
  infield.position.set(ax, y0 + 0.012, az); infield.receiveShadow = true; scene.add(infield);
  const track = new THREE.Mesh(flat(new THREE.ShapeGeometry(ringShape(HS, RIN, RIN + TW), 32)), M.track);
  track.position.set(ax, y0 + 0.015, az); track.receiveShadow = true; scene.add(track);
  for (let l = 0; l <= 6; l++) { const r = RIN + l * TW / 6; const g = flat(new THREE.ShapeGeometry(ringShape(HS, r - 0.04, r + 0.04), 32)); k.add(g, M.white, mtx(ax, y0 + 0.022, az)); }
  // apron around the track
  const apron = new THREE.Mesh(flat(new THREE.ShapeGeometry(ringShape(HS, RIN + TW, RIN + TW + 4), 32)), lib.CONCRETE);
  apron.position.set(ax, y0 + 0.01, az); apron.receiveShadow = true; scene.add(apron);
  // stands along both straights: steppable tiers (each tier is a floor box one step higher)
  const OUT = RIN + TW + 4;
  for (const side of [-1, 1]) {
    for (let t = 0; t < 7; t++) {
      const zc = az + side * (OUT + 0.6 + t * 0.9), top = 0.42 * (t + 1);
      k.box(lib.CONCRETE, 2 * HS + 4, top, 0.9, ax, y0 + top / 2, zc);
      k.box(t % 2 ? M.seatA : M.seatB, 2 * HS + 2, 0.12, 0.42, ax, y0 + top + 0.06, zc - side * 0.18);
      physics.boxes.push({ x: ax, z: zc, hw: HS + 2, hd: 0.45, rot: 0, top: y0 + top, bottom: y0 - 1, floor: true });
    }
    // back wall + roof canopy on the far stand
    const zb = az + side * (OUT + 0.6 + 7 * 0.9);
    k.box(lib.METAL_PAINT, 2 * HS + 4, 4.6, 0.3, ax, y0 + 2.3 + 0.4, zb);
    physics.boxes.push({ x: ax, z: zb, hw: HS + 2, hd: 0.2, rot: 0, top: y0 + 5, bottom: y0 - 1 });
    if (side > 0) { k.box(lib.METAL_DARK, 2 * HS + 6, 0.25, 7.5, ax, y0 + 6.2, zb - side * 3.4); for (let x = -HS; x <= HS; x += 13) k.cyl(lib.METAL_DARK, 0.12, 0.14, 6, ax + x, y0 + 3, zb, 8); }
  }
  // floodlight towers at the four corners (they join the pooled real lights)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = ax + sx * (HS + 14), z = az + sz * (OUT + 4);
    k.cyl(lib.METAL_PAINT, 0.22, 0.32, 18, x, y0 + 9, z, 10); physics.circles.push({ x, z, r: 0.4 });
    k.box(lib.METAL_DARK, 3.4, 1.8, 0.4, x, y0 + 18.4, z, Math.atan2(ax - x, az - z));
    k.box(lib.EMIT_WHITE, 3.0, 1.4, 0.1, x - sx * 0.18, y0 + 18.4, z - sz * 0.18, Math.atan2(ax - x, az - z));
    emitters.push({ pos: new THREE.Vector3(x - sx * 2, y0 + 17, z - sz * 2), color: new THREE.Color('#eef4ff'), power: 90, kind: 'flood' });
  }
  // goals (posts collide; nets are see-through)
  const GW = 7.32 / 2, GH = 2.44, GD = 2;
  const goalX = s => ax + s * (HS + 2.6);
  for (const s of [-1, 1]) {
    const gx = goalX(s);
    for (const dz of [-GW, GW]) { k.cyl(M.white, 0.06, 0.06, GH, gx, y0 + GH / 2, az + dz, 8); physics.circles.push({ x: gx, z: az + dz, r: 0.08 }); }
    k.cyl(M.white, 0.06, 0.06, 2 * GW, gx, y0 + GH, az, 8, Math.PI / 2);
    k.add(new THREE.PlaneGeometry(2 * GW, GH), M.net, mtx(gx + s * GD, y0 + GH / 2, az, Math.PI / 2));
    k.add(new THREE.PlaneGeometry(GD, GH), M.net, mtx(gx + s * GD / 2, y0 + GH / 2, az - GW));
    k.add(new THREE.PlaneGeometry(GD, GH), M.net, mtx(gx + s * GD / 2, y0 + GH / 2, az + GW));
    k.add(new THREE.PlaneGeometry(GD, 2 * GW).rotateX(-Math.PI / 2), M.net, mtx(gx + s * GD / 2, y0 + GH, az));
  }
  // scoreboard
  const sbTex = canvasTex(1024, 384, () => {});
  const sbCtx = sbTex.image.getContext('2d');
  const score = [0, 0];
  const drawScore = (msg = 'KICK-OFF') => { const g = sbCtx, w = 1024, h = 384; g.fillStyle = '#06080c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd23d'; g.font = '800 64px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.fillText('NEON ARENA', w / 2, 84); g.fillStyle = '#ffffff'; g.font = '800 170px Inter, Arial, sans-serif'; g.fillText(`${score[0]} – ${score[1]}`, w / 2, 260); g.fillStyle = '#27e1ff'; g.font = '700 48px Inter, Arial, sans-serif'; g.fillText(msg, w / 2, 344); sbTex.needsUpdate = true; };
  drawScore();
  const sb = new THREE.Mesh(new THREE.PlaneGeometry(9, 3.4), new THREE.MeshBasicMaterial({ map: sbTex, toneMapped: false, color: new THREE.Color(0.85, 0.85, 0.85) }));
  const sbz = az - (OUT + 0.6 + 7 * 0.9) - 0.4; sb.position.set(ax, y0 + 9, sbz); scene.add(sb);
  k.box(lib.METAL_DARK, 9.6, 4, 0.5, ax, y0 + 9, sbz - 0.3); k.cyl(lib.METAL_DARK, 0.2, 0.2, 7, ax - 3.5, y0 + 3.5, sbz - 0.3); k.cyl(lib.METAL_DARK, 0.2, 0.2, 7, ax + 3.5, y0 + 3.5, sbz - 0.3);
  physics.circles.push({ x: ax - 3.5, z: sbz - 0.3, r: 0.25 }, { x: ax + 3.5, z: sbz - 0.3, r: 0.25 });
  // entrance gate on the ramp road
  const gz = az - A.r + 2;
  for (const sx of [-1, 1]) { k.box(lib.METAL_PAINT, 1, 6, 1, ax + sx * 6, field.height(ax + sx * 6, gz) + 3, gz); physics.boxes.push({ x: ax + sx * 6, z: gz, hw: 0.5, hd: 0.5, rot: 0, top: y0 + 6, bottom: y0 - 3 }); }
  const gateTex = canvasTex(1024, 192, (g, w, h) => { g.fillStyle = '#06080c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd23d'; g.fillRect(0, h - 10, w, 10); g.fillStyle = '#fff'; g.font = '800 104px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('NEON ARENA', w / 2, h / 2 - 4); });
  const gate = new THREE.Mesh(new THREE.PlaneGeometry(12.4, 2.3), new THREE.MeshBasicMaterial({ map: gateTex, toneMapped: false, color: new THREE.Color(0.85, 0.85, 0.85), side: THREE.DoubleSide }));
  gate.position.set(ax, field.height(ax, gz) + 6.6, gz); scene.add(gate); k.box(lib.METAL_DARK, 12.8, 2.6, 0.3, ax, field.height(ax, gz) + 6.6, gz + 0.2);
  // road strip up the ramp that follows the terrain
  {
    const z0 = CITY_R - 4, z1 = az - OUT - 8, n = 40, pos = [], idx = [], uv = [];
    for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n; for (const x of [-4.5, 4.5]) { pos.push(ax + x, field.height(ax + x, z) + 0.05, z); uv.push(x > 0 ? 1 : 0, i); } }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const rm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#3a3d42', roughness: 0.8 })); rm.receiveShadow = true; scene.add(rm);
  }
  // the ball: kick it by running into it; goals update the scoreboard
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 2), new THREE.MeshStandardMaterial({ map: canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#fafafa'; g.fillRect(0, 0, w, h); g.fillStyle = '#111'; for (let i = 0; i < 10; i++) { g.beginPath(); g.arc((i * 53) % w, (i * 37) % h, 14, 0, 7); g.fill(); } }), roughness: 0.5 }));
  ball.castShadow = true; scene.add(ball);
  const bv = new THREE.Vector3(), home = new THREE.Vector3(ax, y0 + 0.22, az);
  ball.position.copy(home);
  let cooldown = 0, onGoal = null;
  updates.push((t, dt, player) => {
    if (!player) return;
    const p = player.root.position, pv = player.body.vel;
    const dx = ball.position.x - p.x, dz = ball.position.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.65 && Math.abs(p.y - y0) < 1.5) { const sp = Math.hypot(pv.x, pv.z); const kick = 1.4 + sp * 1.5; bv.x = dx / (d || 1) * kick + pv.x * 0.6; bv.z = dz / (d || 1) * kick + pv.z * 0.6; bv.y = Math.max(bv.y, sp > 4 ? 3.2 : 1.2); }
    bv.y -= 9.8 * dt; ball.position.addScaledVector(bv, dt);
    if (ball.position.y < y0 + 0.22) { ball.position.y = y0 + 0.22; bv.y = Math.abs(bv.y) > 1 ? -bv.y * 0.45 : 0; bv.x *= 1 - dt * 0.9; bv.z *= 1 - dt * 0.9; }
    // spin by travel
    ball.rotation.x += bv.z * dt / 0.22; ball.rotation.z -= bv.x * dt / 0.22;
    // keep inside the arena apron (bounce off)
    const lx = ball.position.x - ax, lz = ball.position.z - az;
    if (Math.abs(lz) > OUT - 0.4) { bv.z = -bv.z * 0.6; ball.position.z = az + Math.sign(lz) * (OUT - 0.4); }
    if (Math.abs(lx) > HS + RIN + TW) { bv.x = -bv.x * 0.6; ball.position.x = ax + Math.sign(lx) * (HS + RIN + TW); }
    // goal check: crossed the goal line between the posts, under the bar
    cooldown = Math.max(0, cooldown - dt);
    for (const s of [-1, 1]) {
      const gx = goalX(s);
      if (!cooldown && s * (ball.position.x - gx) > 0.2 && s * (ball.position.x - gx) < GD && Math.abs(ball.position.z - az) < GW && ball.position.y < y0 + GH) {
        score[s > 0 ? 0 : 1]++; drawScore('GOAL!'); cooldown = 3; onGoal && onGoal(score.slice());
        setTimeout(() => { ball.position.copy(home); bv.set(0, 0, 0); drawScore('KICK-OFF'); }, 1800);
      }
      // nets stop the ball
      if (s * (ball.position.x - gx) > GD) { ball.position.x = gx + s * GD; bv.x = -bv.x * 0.3; }
    }
  });
  zones.push({ id: 'arena', name: 'Neon Arena', blurb: 'Running track, stands, kick the ball into the goal', pos: new THREE.Vector3(ax, y0, az - OUT + 3), look: new THREE.Vector3(ax, y0, az) });

  // ── harbour beach (east shore of the lake, just outside the city) ──
  const lake = L.LAKE, bx = lake.x + lake.r + 10, bz = lake.z;
  const gH = (x, z) => field.height(x, z);
  // pier: planks on posts from the sand out over the water
  const p0 = lake.x + lake.r + 8, p1 = lake.x + lake.r - 22, py = Math.max(gH(p0, bz), 0) + 0.9;
  for (let x = p1; x < p0; x += 0.5) k.box(M.wood, 0.46, 0.08, 3, x, py, bz);
  for (let x = p1; x <= p0; x += 3) for (const s of [-1, 1]) { const h = py - Math.min(gH(x, bz + s * 1.3), -1.2); k.cyl(M.wood, 0.12, 0.14, h + 1, x, py - h / 2 + 0.4, bz + s * 1.3, 8); }
  for (const s of [-1, 1]) k.box(M.wood, p0 - p1, 0.08, 0.08, (p0 + p1) / 2, py + 0.9, bz + s * 1.45);
  physics.boxes.push({ x: (p0 + p1) / 2, z: bz, hw: (p0 - p1) / 2, hd: 1.5, rot: 0, top: py + 0.04, bottom: py - 3, floor: true });
  physics.boxes.push({ x: (p0 + p1) / 2, z: bz - 1.6, hw: (p0 - p1) / 2, hd: 0.08, rot: 0, top: py + 1, bottom: py - 0.2 });
  physics.boxes.push({ x: (p0 + p1) / 2, z: bz + 1.6, hw: (p0 - p1) / 2, hd: 0.08, rot: 0, top: py + 1, bottom: py - 0.2 });
  // boats bobbing beside the pier
  const boats = [];
  [[p1 + 6, bz - 5.5, 0.2, M.sailA], [p1 + 13, bz + 6, -0.3, M.sailC], [lake.x + 4, lake.z - 18, 1.1, M.sailB]].forEach(([x, z, ry, sail]) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.55, 5.2, 12, 1).rotateZ(Math.PI / 2).scale(1, 0.55, 1), M.hull); hull.position.y = 0.25; hull.castShadow = true; g.add(hull);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.6, 5.0, 12, 1, true).rotateZ(Math.PI / 2).scale(1, 0.18, 1.02), M.hullStripe); stripe.position.y = 0.45; g.add(stripe);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 6), lib.METAL_PAINT); mast.position.set(0.3, 3.3, 0); g.add(mast);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute([0.3, 0.9, 0, 0.3, 6, 0, 2.3, 0.9, 0], 3)); sg.computeVertexNormals();
    const s = new THREE.Mesh(sg, sail); s.castShadow = true; g.add(s);
    boats.push({ g, ph: x * 0.3 });
    physics.circles.push({ x, z, r: 1.1 });
  });
  updates.push(t => { for (const b of boats) { b.g.position.y = Math.sin(t * 1.1 + b.ph) * 0.08; b.g.rotation.z = Math.sin(t * 0.9 + b.ph) * 0.05; b.g.rotation.x = Math.sin(t * 0.7 + b.ph * 2) * 0.03; } });
  // umbrellas + loungers + towels along the sand
  const sails = [M.sailA, M.sailB, M.sailC];
  for (let i = 0; i < 9; i++) {
    const a = -0.9 + i * 0.22, r = lake.r + 9 + (i % 2) * 4, x = lake.x + Math.cos(a) * r, z = lake.z + Math.sin(a) * r, gy = gH(x, z);
    if (Math.abs(z - bz) < 3) continue;
    k.cyl(lib.METAL_PAINT, 0.04, 0.04, 2.4, x, gy + 1.2, z, 6);
    k.add(new THREE.ConeGeometry(1.4, 0.55, 12, 1, true), sails[i % 3], mtx(x, gy + 2.45, z));
    k.box(M.wood, 0.7, 0.12, 1.9, x + 1.1, gy + 0.35, z, a); k.box(M.wood, 0.7, 0.1, 0.7, x + 1.1 + Math.cos(a) * 0, gy + 0.55, z - 0.7, a, -0.6);
    k.box(M.towel, 0.8, 0.02, 1.7, x - 1.1, gy + 0.02, z + 0.3, a + 0.2);
    physics.circles.push({ x, z, r: 0.12 });
  }
  // beach volleyball net
  { const vx = lake.x + lake.r + 14, vz = lake.z + 14, gy = gH(vx, vz);
    for (const s of [-1, 1]) { k.cyl(lib.METAL_PAINT, 0.05, 0.05, 2.6, vx, gy + 1.3, vz + s * 4.5, 8); physics.circles.push({ x: vx, z: vz + s * 4.5, r: 0.1 }); }
    k.add(new THREE.PlaneGeometry(9, 0.9), M.net, mtx(vx, gy + 2.05, vz, Math.PI / 2));
    k.box(M.white, 0.04, 0.06, 9, vx, gy + 2.5, vz); }
  // lifeguard tower
  { const lx = lake.x + lake.r + 5, lz = lake.z - 12, gy = gH(lx, lz);
    for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) { k.cyl(M.wood, 0.07, 0.07, 2.4, lx + dx, gy + 1.2, lz + dz, 6); }
    k.box(M.red, 2, 0.12, 2, lx, gy + 2.45, lz); k.box(M.red, 2, 1.2, 0.08, lx, gy + 3.1, lz + 1); k.box(M.wood, 2.2, 0.1, 2.2, lx, gy + 3.9, lz);
    physics.circles.push({ x: lx, z: lz, r: 1.1 }); }
  zones.push({ id: 'beach', name: 'Harbour Beach', blurb: 'Sand, pier, boats, volleyball net', pos: new THREE.Vector3(p0 + 4, gH(p0 + 4, bz + 3), bz + 3), look: new THREE.Vector3(p1, 0, bz) });

  k.build(scene);
  return { emitters, zones, update(t, dt, player) { for (const f of updates) f(t, dt, player); }, set onGoal(f) { onGoal = f; } };
}
