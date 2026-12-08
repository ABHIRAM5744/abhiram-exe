// World layout shared by terrain, physics and placement.
export const L = {
  SIZE: 2048,           // terrain size in metres (-1024..1024)
  BASE: 2,              // height of the central park
  PLAZA_R: 15,
  RING_R: 56,           // centre line of the ring walkway
  PAV_R: 67,            // pavilion centres
  WATER: 0,             // lake water level
  LAKE: { x: 128, z: 12, r: 46 },
  LOOK: { x: -142, z: 0, r: 13, h: 24 },   // overlook hill top (contact + identity terminal)
  SPAWN: { x: 0, z: 34 },
  ARENA: { x: 0, z: 236, r: 54, h: 6 },          // sports arena pad south of the city
  BEACH: { r0: 2, r1: 20 },
  // open world beyond Neon City
  FARM: { x: 600, z: -120, r: 230, h: 10 },       // Green Valley: rolling farmland
  VILLAGE: { x: -560, z: -430, r: 120, h: 74 },   // Pine Ridge: mountain village on a plateau
  HARBOUR: { x: 470, z: 590, r: 150, h: 3 },      // Harbour Town on the sea coast
  SEA_LINE: 1180,                                  // x + z beyond this falls to the sea (south-east coast)                       // sand band on the harbour shore (lake.r - r0 .. lake.r + r1)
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

// ── highways: control points from the city's avenue exits to each town (sampled as smooth Catmull-Rom curves) ──
const A = d => [Math.cos(d * Math.PI / 180) * (CITY_R - 2), Math.sin(d * Math.PI / 180) * (CITY_R - 2)];
export const ROAD_DEFS = [
  { id: 'east', name: 'Valley Highway', to: 'Green Valley', pts: [A(315), [240, -170], [380, -150], [470, -125], [560, -120]] },
  { id: 'south', name: 'Coast Road', to: 'Harbour Town', pts: [A(45), [210, 230], [300, 380], [390, 500], [455, 575]] },
  { id: 'north', name: 'Ridge Pass', to: 'Pine Ridge', pts: [A(225), [-220, -210], [-320, -260], [-420, -330], [-500, -400], [-545, -425]] },
  { id: 'link', name: 'Farm Lane', to: 'Harbour Town', pts: [[600, -40], [640, 120], [600, 300], [540, 450], [490, 560]] },
];
const catmull = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return [0, 1].map(i => 0.5 * ((2 * p1[i]) + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3)); };
// every road sampled every ~4 m: [{x, z, s (distance along), dx, dz (unit tangent)}]
export const ROADS = ROAD_DEFS.map(r => {
  const P = r.pts, out = []; let s = 0, prev = null;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(2, Math.ceil(len / 4));
    for (let k = 0; k < n; k++) { const [x, z] = catmull(p0, p1, p2, p3, k / n); if (prev) s += Math.hypot(x - prev[0], z - prev[1]); out.push({ x, z, s }); prev = [x, z]; }
  }
  const last = P[P.length - 1]; s += Math.hypot(last[0] - prev[0], last[1] - prev[1]); out.push({ x: last[0], z: last[1], s });
  for (let i = 0; i < out.length; i++) { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; out[i].dx = (b.x - a.x) / l; out[i].dz = (b.z - a.z) / l; }
  return { ...r, samples: out, length: s };
});
// spatial hash of road samples for fast nearest-road queries
const RG = 32, roadGrid = new Map();
for (const r of ROADS) r.samples.forEach((p, i) => { const k = Math.floor(p.x / RG) + ',' + Math.floor(p.z / RG); if (!roadGrid.has(k)) roadGrid.set(k, []); roadGrid.get(k).push([r, i]); });
export function nearestRoad(x, z, maxD = 40) {
  const cx = Math.floor(x / RG), cz = Math.floor(z / RG), span = Math.ceil(maxD / RG); let best = null, bd = maxD * maxD;
  for (let i = -span; i <= span; i++) for (let j = -span; j <= span; j++) {
    const list = roadGrid.get((cx + i) + ',' + (cz + j)); if (!list) continue;
    for (const [r, k] of list) { const p = r.samples[k], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = { road: r, i: k, p, d: Math.sqrt(d) }; } }
  }
  return best;
}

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
