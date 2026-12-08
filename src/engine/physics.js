// Custom character physics: capsule vs heightfield, static circles (trees/pillars) and boxes (walls/floors), gravity, jump, slopes, water.
import * as THREE from 'three';
import { L } from '../game/layout.js';

export function createPhysics(field) {
  const circles = [];   // {x,z,r}
  const boxes = [];     // oriented boxes in XZ: {x,z,hw,hd,rot,top,bottom}
  const RADIUS = 0.35, STEP = 0.45, MAX_SLOPE = 0.62; // normal.y below this is too steep to climb
  const n = new THREE.Vector3();

  function groundAt(x, z) {
    let g = field.height(x, z);
    for (const b of boxes) { // floors you can stand on
      const c = Math.cos(-b.rot), s = Math.sin(-b.rot), dx = x - b.x, dz = z - b.z;
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < b.hw && Math.abs(lz) < b.hd && b.floor) g = Math.max(g, b.top);
    }
    return g;
  }
  function resolve(p, feetY) {
    for (const c of circles) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + RADIUS;
      if (d < m && d > 1e-5) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
    }
    for (const b of boxes) {
      if (b.floor && feetY >= b.top - STEP) continue;          // can step onto floors
      if (feetY > b.top - 0.05 || feetY + 1.7 < b.bottom) continue;
      const c = Math.cos(-b.rot), s = Math.sin(-b.rot), dx = p.x - b.x, dz = p.z - b.z;
      let lx = dx * c - dz * s, lz = dx * s + dz * c;
      const qx = Math.max(-b.hw, Math.min(b.hw, lx)), qz = Math.max(-b.hd, Math.min(b.hd, lz));
      let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
      if (d < RADIUS) {
        if (d < 1e-5) { // centre inside: push out along the shallowest axis
          const px = b.hw - Math.abs(lx), pz = b.hd - Math.abs(lz);
          if (px < pz) lx = Math.sign(lx || 1) * (b.hw + RADIUS); else lz = Math.sign(lz || 1) * (b.hd + RADIUS);
        } else { lx = qx + ex / d * RADIUS; lz = qz + ez / d * RADIUS; }
        const c2 = Math.cos(b.rot), s2 = Math.sin(b.rot);
        p.x = b.x + lx * c2 - lz * s2; p.z = b.z + lx * s2 + lz * c2;
      }
    }
  }
  // move a body {pos, vel, grounded}
  function step(body, wish, dt) {
    const p = body.pos, old = p.clone();
    body.vel.x = wish.x; body.vel.z = wish.z;
    body.vel.y -= 18 * dt;
    p.x += body.vel.x * dt; p.z += body.vel.z * dt;
    // too steep or deep water: slide back
    field.normal(p.x, p.z, n);
    const gNew = groundAt(p.x, p.z), gOld = groundAt(old.x, old.z);
    if ((n.y < MAX_SLOPE && gNew > gOld + 0.02 && gNew > p.y - 0.1) || gNew < L.WATER - 0.9) { p.x = old.x; p.z = old.z; }
    resolve(p, p.y);
    // world edge
    const lim = L.SIZE / 2 - 20; p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-lim, Math.min(lim, p.z));
    p.y += body.vel.y * dt;
    const g = groundAt(p.x, p.z);
    if (p.y <= g + 0.02 || (body.grounded && p.y - g < STEP && body.vel.y <= 0)) { if (!body.grounded && body.vel.y < -6) body.landed = true; p.y = g; body.vel.y = 0; body.grounded = true; }
    else body.grounded = false;
    if (!isFinite(p.x) || p.y < -50) { p.set(L.SPAWN.x, field.height(L.SPAWN.x, L.SPAWN.z), L.SPAWN.z); body.vel.set(0, 0, 0); }
    body.inWater = field.height(p.x, p.z) < L.WATER - 0.1;
  }
  return { circles, boxes, step, groundAt, RADIUS };
}
