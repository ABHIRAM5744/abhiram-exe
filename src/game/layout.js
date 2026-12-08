// World layout shared by terrain, physics and placement.
export const L = {
  SIZE: 640,            // terrain size in metres (-320..320)
  BASE: 2,              // height of the central park
  PLAZA_R: 15,
  RING_R: 56,           // centre line of the ring walkway
  PAV_R: 67,            // pavilion centres
  WATER: 0,             // lake water level
  LAKE: { x: 128, z: 12, r: 46 },
  LOOK: { x: -142, z: 0, r: 13, h: 24 },   // overlook hill top (contact + identity terminal)
  SPAWN: { x: 0, z: 34 },
  ARENA: { x: 0, z: 236, r: 54, h: 6 },          // sports arena pad south of the city
  BEACH: { r0: 2, r1: 20 },                       // sand band on the harbour shore (lake.r - r0 .. lake.r + r1)
};
// 13 pavilion slots (HQ + 12 projects); two slots near the overlook path are left open
export const SLOTS = [];
for (let k = 0; k < 15; k++) {
  const deg = 12 + k * 24;
  if (deg === 168 || deg === 192) continue;
  const a = deg * Math.PI / 180;
  SLOTS.push({ a, x: Math.cos(a) * L.PAV_R, z: Math.sin(a) * L.PAV_R });
}
// order slots so the walk starts near the spawn (south, +z) and goes round
SLOTS.sort((p, q) => ((Math.atan2(p.z, p.x) - Math.PI / 2 + Math.PI * 4) % (Math.PI * 2)) - ((Math.atan2(q.z, q.x) - Math.PI / 2 + Math.PI * 4) % (Math.PI * 2)));
export const SPOKES = [0, 90, 180, 270].map(d => d * Math.PI / 180);
export const AVENUES = [45, 135, 225, 315].map(d => d * Math.PI / 180);
export const CITY_R = 178, OUTER_R = 100;

// distance from point to segment
export function segDist(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az, wx = px - ax, wz = pz - az;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / (vx * vx + vz * vz)));
  const dx = px - (ax + vx * t), dz = pz - (az + vz * t);
  return { d: Math.hypot(dx, dz), t };
}
// path mask 0..1 (1 = on a walkway) for texture splat, grass removal and flattening
export function pathMask(x, z) {
  const r = Math.hypot(x, z);
  let m = 0;
  m = Math.max(m, 1 - smoothstep(4.0, 4.8, Math.abs(r - L.RING_R)));
  m = Math.max(m, 1 - smoothstep(4.4, 5.2, Math.abs(r - OUTER_R)));
  if (r > L.RING_R && r < CITY_R) for (const a of AVENUES) { const s = segDist(x, z, Math.cos(a) * L.RING_R, Math.sin(a) * L.RING_R, Math.cos(a) * CITY_R, Math.sin(a) * CITY_R); m = Math.max(m, 1 - smoothstep(3.8, 4.6, s.d)); }
  if (r < L.RING_R + 1 && r > L.PLAZA_R - 1) for (const a of SPOKES) {
    const s = segDist(x, z, 0, 0, Math.cos(a) * L.RING_R, Math.sin(a) * L.RING_R); m = Math.max(m, 1 - smoothstep(2.6, 3.4, s.d));
  }
  const o = segDist(x, z, -L.RING_R, 0, L.LOOK.x + L.LOOK.r * 0.6, L.LOOK.z); m = Math.max(m, 1 - smoothstep(1.6, 2.8, o.d));
  // short paths from ring into each pavilion
  for (const s of SLOTS) { const q = segDist(x, z, s.x * 0.84, s.z * 0.84, s.x * 0.93, s.z * 0.93); m = Math.max(m, 1 - smoothstep(2.4, 3.4, q.d)); }
  return m;
}
export function smoothstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
