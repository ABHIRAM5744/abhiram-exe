// Procedural terrain: heightfield generation, splat-blended PBR material, sampling API for physics/vegetation.
// Approach modelled on Terrain3D (heightmap + control/splat blending) rebuilt for WebGL.
import * as THREE from 'three';
import { makeNoise, smooth, lerp } from './noise.js';
import { L, SLOTS, pathMask, segDist, CITY_R, ROADS, nearestRoad } from '../game/layout.js';

const N = 769;                         // heightmap resolution (2.67 m cells over 2 km)
const HALF = L.SIZE / 2, CELL = L.SIZE / (N - 1);

// Natural relief before any town, road or city shaping: hills around the city, ridges, the outer mountain ring,
// and the sea falling away past the south-east coast line.
function naturalHeight(nz, x, z) {
  const r = Math.hypot(x, z);
  const coast = (x + z - L.SEA_LINE) / Math.SQRT2;                          // metres past the coast line
  const inland = 1 - smooth(-300, -40, coast);                                // mountains fade out towards the sea
  let h = L.BASE;
  h += (nz.fbm(x * 0.0042, z * 0.0042, 5) * 0.5 + 0.5) * 34 * smooth(CITY_R + 5, 300, r);
  h += nz.ridged(x * 0.0035 + 7.3, z * 0.0035 - 2.1, 4) * 70 * smooth(300, 560, r) * (0.35 + 0.65 * inland);
  h += nz.ridged(x * 0.0021 - 3.7, z * 0.0021 + 9.1, 5) * 250 * smooth(640, 980, r) * inland;
  h = Math.min(h, 3 + Math.max(0, -coast - 20) * 0.55);                     // coastal plain: no berm between the land and the sea
  h = lerp(h, -14 + nz.fbm(x * 0.01, z * 0.01, 2) * 2, smooth(-15, 110, coast));
  return h;
}
const regionW = (R, x, z, pad = 60) => 1 - smooth(R.r, R.r + pad, Math.hypot(x - R.x, z - R.z));

// Road profiles: sample the terrain along each highway, smooth it, pin the ends (city level / town level) and
// limit the grade, so the carved road is drivable everywhere.
function roadProfiles(nz) {
  for (const r of ROADS) {
    const S = r.samples, n = S.length, raw = S.map(p => naturalHeight(nz, p.x, p.z));
    const endH = p => { for (const R of [L.FARM, L.VILLAGE, L.HARBOUR]) if (Math.hypot(p.x - R.x, p.z - R.z) < R.r + 40) return R.h; return null; };
    const sm = raw.map((_, i) => { let a = 0, c = 0; for (let k = -14; k <= 14; k++) { const j = Math.min(n - 1, Math.max(0, i + k)); a += raw[j]; c++; } return a / c; });
    const h0 = Math.hypot(S[0].x, S[0].z) < CITY_R + 10 ? L.BASE : (endH(S[0]) ?? sm[0]), h1 = endH(S[n - 1]) ?? sm[n - 1];
    sm[0] = h0; sm[n - 1] = h1;
    const G = 0.09;                                                            // max 9 % grade
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 1; i < n; i++) { const d = S[i].s - S[i - 1].s; sm[i] = Math.min(Math.max(sm[i], sm[i - 1] - G * d), sm[i - 1] + G * d); }
      sm[n - 1] = h1; for (let i = n - 2; i >= 0; i--) { const d = S[i + 1].s - S[i].s; sm[i] = Math.min(Math.max(sm[i], sm[i + 1] - G * d), sm[i + 1] + G * d); }
      sm[0] = h0;
    }
    S.forEach((p, i) => { p.h = Math.max(sm[i], 0.6); });
  }
}

export function generateHeightfield(seed = 5744) {
  const nz = makeNoise(seed);
  roadProfiles(nz);
  const H = new Float32Array(N * N), P = new Float32Array(N * N), Z = new Float32Array(N * N * 2); // Z: farm, town
  const look = L.LOOK, lake = L.LAKE;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -HALF + i * CELL, z = -HALF + j * CELL, r = Math.hypot(x, z);
    let h = naturalHeight(nz, x, z);
    // towns: farmland gently rolling around 10 m, a plateau for Pine Ridge, the harbour just above the sea
    const wf = regionW(L.FARM, x, z, 90), wv = regionW(L.VILLAGE, x, z, 70), wh = regionW(L.HARBOUR, x, z, 70);
    if (wf > 0) h = lerp(h, L.FARM.h + nz.fbm(x * 0.006, z * 0.006, 3) * 4, wf);
    if (wv > 0) h = lerp(h, L.VILLAGE.h + nz.fbm(x * 0.02, z * 0.02, 2) * 0.8, wv);
    if (wh > 0) h = lerp(h, L.HARBOUR.h + nz.fbm(x * 0.03, z * 0.03, 2) * 0.4, wh * smooth(60, 20, (x + z - L.SEA_LINE) / Math.SQRT2 + 40));
    Z[(j * N + i) * 2] = wf * smooth(0.6, 1, wf); Z[(j * N + i) * 2 + 1] = Math.max(regionW({ ...L.VILLAGE, r: L.VILLAGE.r * 0.55 }, x, z, 20), regionW({ ...L.HARBOUR, r: L.HARBOUR.r * 0.5 }, x, z, 20));
    // lake basin
    const dl = Math.hypot(x - lake.x, z - lake.z);
    h = lerp(h, -4.2 + nz.fbm(x * 0.05, z * 0.05, 2) * 0.6, smooth(lake.r + 22, lake.r - 10, dl));
    // overlook hill with a flat top
    const dk = Math.hypot(x - look.x, z - look.z);
    if (dk < look.r + 120) {
      const hill = look.h + nz.fbm(x * 0.03, z * 0.03, 2) * 1.5 * smooth(look.r, look.r + 20, dk);
      h = lerp(h, Math.max(h, hill - Math.pow(Math.max(0, dk - look.r) / 34, 1.6) * look.h), smooth(look.r + 70, look.r + 25, dk));
      if (dk < look.r + 2) h = lerp(h, look.h, smooth(look.r + 2, look.r - 3, dk));
    }
    // ramp path up the overlook
    const s = segDist(x, z, -L.RING_R - 4, 0, look.x + look.r * 0.6, look.z);
    if (s.d < 12) h = lerp(h, lerp(L.BASE, look.h, smooth(0.02, 0.98, s.t)), 1 - smooth(3.5, 9, s.d));
    // flat park: plaza, walkways, pavilion pads
    const pm = r < CITY_R + 6 ? Math.max(pathMask(x, z), s.d < 3 ? 1 : 0) : 0;
    if (r < L.PAV_R + 20) for (const sl of SLOTS) { const d = Math.hypot(x - sl.x, z - sl.z); if (d < 18) h = lerp(h, L.BASE, 1 - smooth(10, 16, d)); }
    // sports arena: flat pad + a ramp road from the city edge
    const ar = L.ARENA, da = Math.hypot(x - ar.x, z - ar.z);
    if (da < ar.r + 60 || (Math.abs(x - ar.x) < 20 && z > CITY_R - 10 && z < ar.z)) {
      const ramp = segDist(x, z, ar.x, CITY_R - 4, ar.x, ar.z - ar.r + 2);
      if (ramp.d < 14) h = lerp(h, lerp(L.BASE, ar.h, smooth(0, 1, ramp.t)), 1 - smooth(5, 12, ramp.d));
      if (da < ar.r + 30) h = lerp(h, ar.h, 1 - smooth(ar.r + 2, ar.r + 26, da));
    }
    // highways: carve the smoothed road profile into the terrain (outside the city, which has its own streets)
    let pr = pm;
    if (r > CITY_R - 8) {
      const nr = nearestRoad(x, z, 26);
      if (nr) { h = lerp(h, nr.p.h, 1 - smooth(6, 22, nr.d)); pr = Math.max(pr, 1 - smooth(5.5, 7.5, nr.d)); }
    }
    H[j * N + i] = h; P[j * N + i] = pr;
  }
  return makeField(H, P, Z);
}

function makeField(H, P, Z) {
  const idx = (x, z) => { const fx = (x + HALF) / CELL, fz = (z + HALF) / CELL; return [fx, fz]; };
  function bil(A, x, z) {
    let [fx, fz] = idx(x, z); fx = Math.min(N - 1.001, Math.max(0, fx)); fz = Math.min(N - 1.001, Math.max(0, fz));
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * N + i;
    return (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + N] * (1 - u) + A[k + N + 1] * u) * v;
  }
  const height = (x, z) => bil(H, x, z);
  const path = (x, z) => bil(P, x, z);
  const normal = (x, z, out = new THREE.Vector3()) => {
    const e = CELL; return out.set(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize();
  };
  const zone = (x, z) => { let [fx, fz] = idx(x, z); const i = Math.max(0, Math.min(N - 1, Math.round(fx))), j = Math.max(0, Math.min(N - 1, Math.round(fz))); const k = (j * N + i) * 2; return [Z[k], Z[k + 1]]; };
  return { H, P, Z, N, CELL, HALF, height, path, normal, zone };
}

// ── procedural detail textures (rock, gravel path, sand) ──
function procTex(kind, seed) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const nz = makeNoise(seed); const im = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    // tileable noise via torus mapping
    const a = x / S * Math.PI * 2, b = y / S * Math.PI * 2;
    const tx = Math.cos(a) * 1.3, ty = Math.sin(a) * 1.3, tz = Math.cos(b) * 1.3, tw = Math.sin(b) * 1.3;
    const n1 = nz.fbm(tx * 3 + tz * 1.7, ty * 3 + tw * 1.7, 5), n2 = nz.fbm(tz * 9 + tx, tw * 9 + ty, 3);
    let r, gg, bb;
    if (kind === 'rock') {
      const cr = Math.pow(1 - Math.abs(nz.n2(tx * 6 + tz * 5, ty * 6 + tw * 5)), 14);
      const v = 0.42 + n1 * 0.22 + n2 * 0.08 - cr * 0.25;
      r = v * 0.98; gg = v * 0.94; bb = v * 0.88;
    } else if (kind === 'gravel') {
      const cell = Math.abs(nz.n2(tx * 22 + tz * 20, ty * 22 + tw * 20));
      const v = 0.5 + n2 * 0.12 + (cell > 0.55 ? 0.1 : -0.04) + n1 * 0.08;
      r = v * 0.86; gg = v * 0.8; bb = v * 0.7;
    } else if (kind === 'asphalt') {
      const grit = nz.n2(tx * 60 + tz * 55, ty * 60 + tw * 55) * 0.06 + nz.n2(tx * 140 + tz * 120, ty * 140 + tw * 120) * 0.05;
      const crack = Math.pow(1 - Math.abs(nz.n2(tx * 4 + tz * 3, ty * 4 + tw * 3)), 40) * 0.3;
      const v = 0.36 + n1 * 0.08 + grit - crack;
      r = v; gg = v; bb = v * 1.04;
    } else if (kind === 'pavers') {
      const px = x % 64, py = y % 128, joint = (px < 2 || py < 2) ? 0.55 : 1;
      const tile = nz.n2(Math.floor(x / 64) * 3.1, Math.floor(y / 128) * 1.7) * 0.06;
      const v = (0.58 + n1 * 0.08 + n2 * 0.04 + tile) * joint;
      r = v; gg = v * 0.99; bb = v * 0.97;
    } else { // sand / wet mud
      const v = 0.62 + n1 * 0.08 + n2 * 0.05;
      r = v * 0.86; gg = v * 0.76; bb = v * 0.58;
    }
    const k = (y * S + x) * 4; im.data[k] = r * 255; im.data[k + 1] = gg * 255; im.data[k + 2] = bb * 255; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export const wetU = { value: 1 };
// Chunked terrain with 4 levels of detail: 16×16 chunks of 128 m; each chunk builds the level it needs lazily
// (a few per frame) and keeps a skirt so neighbouring levels never show cracks. Weaker tiers skip the finest level.
const CHUNK = 128, NC = L.SIZE / CHUNK, LOD_SEG = [48, 24, 12, 6];
export function buildTerrainMesh(field, grassTex, quality) {
  const n = new THREE.Vector3();
  const sandW = (x, z, h) => Math.max(smooth(1.4, 0.2, h) * smooth(L.LAKE.r + 30, L.LAKE.r - 5, Math.hypot(x - L.LAKE.x, z - L.LAKE.z)),
    smooth(2.6, 0.6, h) * smooth(-120, -20, (x + z - L.SEA_LINE) / Math.SQRT2));
  const indexCache = {};
  function indexFor(seg) {
    if (indexCache[seg]) return indexCache[seg];
    const W = seg + 1, idx = [];
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); }
    // skirt: a ring of vertices after the grid, dropped 4 m, stitched to the border
    const ring = []; for (let i = 0; i < seg; i++) ring.push(i); for (let j = 0; j < seg; j++) ring.push(j * W + seg); for (let i = seg; i > 0; i--) ring.push(seg * W + i); for (let j = seg; j > 0; j--) ring.push(j * W);
    const base = W * W;
    for (let k = 0; k < ring.length; k++) { const a = ring[k], b = ring[(k + 1) % ring.length], sa = base + k, sb = base + (k + 1) % ring.length; idx.push(a, sa, b, b, sa, sb); }
    indexCache[seg] = { idx: (seg + 1) ** 2 + ring.length < 65536 ? new THREE.Uint16BufferAttribute(idx, 1) : new THREE.Uint32BufferAttribute(idx, 1), ring };
    return indexCache[seg];
  }
  function chunkGeometry(ci, cj, seg) {
    const W = seg + 1, x0 = -L.SIZE / 2 + ci * CHUNK, z0 = -L.SIZE / 2 + cj * CHUNK, st = CHUNK / seg;
    const { idx, ring } = indexFor(seg), count = W * W + ring.length;
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3), zon = new Float32Array(count * 2);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i, x = x0 + i * st, z = z0 + j * st;
      // tuck the terrain mesh a little under highway ribbons so coarse LOD triangles never poke through the asphalt
      const nr = nearestRoad(x, z, 6.5), h = field.height(x, z) - (nr ? 0.45 * smooth(6.5, 4.2, nr.d) : 0);
      pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
      field.normal(x, z, n); nor[k * 3] = n.x; nor[k * 3 + 1] = n.y; nor[k * 3 + 2] = n.z;
      col[k * 3] = Math.min(1, smooth(0.86, 0.68, n.y) + smooth(60, 110, h) * 0.6); col[k * 3 + 1] = field.path(x, z); col[k * 3 + 2] = Math.min(1, sandW(x, z, h));
      const zz = field.zone(x, z); zon[k * 2] = zz[0]; zon[k * 2 + 1] = zz[1];
    }
    ring.forEach((v, r) => { const k = W * W + r; for (let c = 0; c < 3; c++) { pos[k * 3 + c] = pos[v * 3 + c]; nor[k * 3 + c] = nor[v * 3 + c]; col[k * 3 + c] = col[v * 3 + c]; } pos[k * 3 + 1] -= 4; zon[k * 2] = zon[v * 2]; zon[k * 2 + 1] = zon[v * 2 + 1]; });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aZone', new THREE.BufferAttribute(zon, 2)); g.setIndex(idx);
    g.computeBoundingSphere(); return g;
  }
  const rockT = procTex('rock', 11), gravelT = procTex('gravel', 12), sandT = procTex('sand', 13), paveT = procTex('pavers', 14), aspT = procTex('asphalt', 15);
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; grassTex.colorSpace = THREE.SRGBColorSpace; grassTex.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92, metalness: 0, vertexColors: false, envMapIntensity: 1.2, side: THREE.DoubleSide }); // double-sided so chunk skirts hide seams from any angle
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tRock: { value: rockT }, tGravel: { value: gravelT }, tSand: { value: sandT }, tPave: { value: paveT }, tAsphalt: { value: aspT }, uWet: wetU });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 color; attribute vec2 aZone; varying vec3 vSplat; varying vec3 vWP; varying vec2 vZone;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = color; vZone = aZone; vWP = (modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tRock, tGravel, tSand, tPave, tAsphalt; uniform float uWet; varying vec3 vSplat; varying vec3 vWP; varying vec2 vZone; float vPud = 0., vRoad = 0.;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+1.),f.x), f.y); }
      // two scales + rotation hide tiling
      vec3 tex2(sampler2D t, vec2 uv){ vec3 a = texture2D(t, uv).rgb; vec3 b = texture2D(t, mat2(.8,-.6,.6,.8)*uv*.37 + .5).rgb; return mix(a, b, .5); }`)
      .replace('#include <map_fragment>', `
      vec2 uvW = vWP.xz;
      float macro = vn(uvW*.012)*.6 + vn(uvW*.05)*.4;
      vec3 grass = tex2(map, uvW/9.) * mix(vec3(.82,.9,.72), vec3(1.08,1.04,.86), macro);
      grass = mix(grass, grass*vec3(1.1,1.0,.75), smoothstep(.55,.8,vn(uvW*.03))); // dry patches
      vec3 rock = tex2(tRock, uvW/14. + vWP.y*.03);
      vec3 grav = tex2(tGravel, uvW/3.2);
      vec3 sand = tex2(tSand, uvW/6.);
      float wr = smoothstep(.35,.65, vSplat.r + (macro-.5)*.25);
      float wp = smoothstep(.45,.6, vSplat.g + (vn(uvW*.6)-.5)*.25);
      float ws = smoothstep(.3,.7, vSplat.b);
      vec3 c = grass*.55; c = mix(c, sand, ws); c = mix(c, rock, wr);
      // Green Valley fields: rotated plots of wheat, green rows or ploughed soil with grass verges between them
      if (vZone.x > .01) {
        vec2 fp = mat2(.94,-.34,.34,.94) * uvW, fs = vec2(46.,30.); vec2 cell = floor(fp/fs), fl = fract(fp/fs);
        float ty = h21(cell + 3.7), rows = .5 + .5*sin(fp.y*3.1 + ty*6.);
        vec3 wheat = mix(vec3(.55,.45,.18), vec3(.74,.62,.27), rows) * (.9 + .2*macro);
        vec3 green = mix(vec3(.16,.28,.07), vec3(.28,.42,.11), rows);
        vec3 soil = mix(vec3(.22,.15,.09), vec3(.32,.23,.14), rows);
        vec3 crop = ty < .42 ? wheat : ty < .78 ? green : soil;
        float verge = smoothstep(0.,.025,fl.x)*smoothstep(1.,.975,fl.x)*smoothstep(0.,.04,fl.y)*smoothstep(1.,.96,fl.y);
        c = mix(c, mix(grass*.5, crop, verge), vZone.x * (1. - wr) * (1. - wp));
      }
      // town squares: worn stone pavers
      c = mix(c, tex2(tPave, uvW/3.) * vec3(.78,.72,.64), smoothstep(.2,.7,vZone.y) * (1. - wr));
      // ── city: pavers + asphalt roads, wet with puddles ──
      float rr = length(vWP.xz);
      float city = 1. - smoothstep(${CITY_R - 2}.0, ${CITY_R + 8}.0, rr);
      float dLake = length(vWP.xz - vec2(${L.LAKE.x}.0, ${L.LAKE.z}.0));
      float beach = 1. - smoothstep(${L.LAKE.r + L.BEACH.r1 - 4}.0, ${L.LAKE.r + L.BEACH.r1 + 2}.0, dLake);
      city *= 1. - beach;
      c = mix(c, sand * vec3(1.08, 1.0, .86), beach);
      vec3 pav = tex2(tPave, uvW/4.) * vec3(.62,.64,.68);
      vec3 asp = tex2(tAsphalt, uvW/7.) * vec3(.5,.52,.56);
      float road = smoothstep(.45,.6, vSplat.g);
      vec3 cc = mix(pav, asp, road);
      // lane markings on the two ring roads
      float ang = atan(vWP.z, vWP.x);
      for (int i = 0; i < 2; i++) {
        float R = i == 0 ? ${L.RING_R}.0 : 100.0; float d = abs(rr - R);
        float dash = step(.5, fract(ang * R / 6.));
        cc = mix(cc, vec3(.75,.7,.5), (1. - smoothstep(.08,.14, d)) * dash * road);
        cc = mix(cc, vec3(.7), (1. - smoothstep(.06,.12, abs(d - 3.6))) * road);
      }
      // kerb line between road and sidewalk
      cc *= 1. - .35*smoothstep(.35,.45,vSplat.g)*(1.-smoothstep(.45,.55,vSplat.g));
      float pud = smoothstep(.55,.72, vn(uvW*.18) * .7 + vn(uvW*.9)*.3);
      cc *= 1. - pud*.45;
      c = mix(c, cc, city);
      vPud = pud * city; vRoad = road * city;
      diffuseColor.rgb *= c;
      float wetEdge = smoothstep(.6, -.2, vWP.y);
      diffuseColor.rgb *= 1. - wetEdge*.35;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;
        float cityR = 1. - smoothstep(${CITY_R - 2}.0, ${CITY_R + 8}.0, length(vWP.xz));
        cityR *= smoothstep(${L.LAKE.r + L.BEACH.r1 - 4}.0, ${L.LAKE.r + L.BEACH.r1 + 2}.0, length(vWP.xz - vec2(${L.LAKE.x}.0, ${L.LAKE.z}.0)));
        roughnessFactor = mix(roughnessFactor, mix(.62, .38, vRoad), cityR);
        roughnessFactor = mix(roughnessFactor, roughnessFactor * .45, uWet * cityR);
        roughnessFactor = mix(roughnessFactor, .14, vPud * uWet);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, .15, vPud*uWet);');
  };
  const group = new THREE.Group(); group.name = 'terrain';
  const minLevel = quality.tier === 'low' ? 1 : 0;
  const chunks = [];
  for (let cj = 0; cj < NC; cj++) for (let ci = 0; ci < NC; ci++) {
    const m = new THREE.Mesh(undefined, mat); m.receiveShadow = true; m.name = 'terrain';
    chunks.push({ ci, cj, m, cx: -L.SIZE / 2 + (ci + 0.5) * CHUNK, cz: -L.SIZE / 2 + (cj + 0.5) * CHUNK, level: -1, geos: [] });
  }
  const levelFor = d => Math.max(minLevel, d < 190 ? 0 : d < 440 ? 1 : d < 820 ? 2 : 3);
  function setLevel(c, lv) {
    if (!c.geos[lv]) c.geos[lv] = chunkGeometry(c.ci, c.cj, LOD_SEG[lv]);
    c.m.geometry = c.geos[lv]; c.level = lv; if (!c.m.parent) group.add(c.m);
    // free fine geometry that is far away again (GPU memory)
    for (let k = 0; k < 2; k++) if (k < lv - 1 && c.geos[k]) { c.geos[k].dispose(); c.geos[k] = null; }
  }
  // start: everything at the coarsest level, so the whole world is visible immediately
  for (const c of chunks) setLevel(c, 3);
  let budget = 0;
  function update(cam, force = false) {
    budget = force ? 999 : 3;                                    // build at most 3 chunk levels per frame
    const want = chunks.map(c => ({ c, d: Math.max(0, Math.hypot(c.cx - cam.x, c.cz - cam.z) - CHUNK * 0.7) })).sort((a, b) => a.d - b.d);
    for (const { c, d } of want) { const lv = levelFor(d); if (lv !== c.level && (c.geos[lv] || budget-- > 0)) setLevel(c, lv); }
  }
  return { mesh: group, group, update, material: mat, chunks };
}

// Height + grass-density texture for GPU vegetation
export function fieldTexture(field) {
  const data = new Uint16Array(N * N * 2);
  const toHalf = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = -HALF + i * CELL, z = -HALF + j * CELL, h = field.H[k];
    const n = field.normal(x, z);
    let dens = (1 - field.P[k]) * smooth(0.72, 0.9, n.y) * smooth(0.6, 1.6, h) * (1 - smooth(45, 75, h)) * smooth(CITY_R + 4, CITY_R + 14, Math.hypot(x, z));
    if (Math.hypot(x, z) < L.PLAZA_R + 2 || Math.hypot(x - L.LOOK.x, z - L.LOOK.z) < L.LOOK.r) dens = 0;
    if (Math.hypot(x - L.LAKE.x, z - L.LAKE.z) < L.LAKE.r + L.BEACH.r1 + 2) dens = 0;
    dens *= (1 - field.Z[k * 2]) * (1 - field.Z[k * 2 + 1]) * smooth(0.4, 1.6, h);
    if (Math.hypot(x - L.ARENA.x, z - L.ARENA.z) < L.ARENA.r + 4 || (Math.abs(x - L.ARENA.x) < 8 && z > CITY_R - 6 && z < L.ARENA.z)) dens = 0;
    for (const sl of SLOTS) if (Math.hypot(x - sl.x, z - sl.z) < 8.5) { dens = 0; break; }
    data[k * 2] = toHalf(h); data[k * 2 + 1] = toHalf(dens);
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
