// Procedural terrain: heightfield generation, splat-blended PBR material, sampling API for physics/vegetation.
// Approach modelled on Terrain3D (heightmap + control/splat blending) rebuilt for WebGL.
import * as THREE from 'three';
import { makeNoise, smooth, lerp } from './noise.js';
import { L, SLOTS, pathMask, segDist, CITY_R } from '../game/layout.js';

const N = 513;                         // heightmap resolution
const HALF = L.SIZE / 2, CELL = L.SIZE / (N - 1);

export function generateHeightfield(seed = 5744) {
  const nz = makeNoise(seed);
  const H = new Float32Array(N * N), P = new Float32Array(N * N);
  const look = L.LOOK, lake = L.LAKE;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -HALF + i * CELL, z = -HALF + j * CELL, r = Math.hypot(x, z);
    let h = L.BASE;
    h += (nz.fbm(x * 0.0045, z * 0.0045, 5) * 0.5 + 0.5) * 30 * smooth(CITY_R + 5, 250, r);
    h += nz.ridged(x * 0.0042 + 7.3, z * 0.0042 - 2.1, 5) * 95 * smooth(220, 310, r);
    // lake basin
    const dl = Math.hypot(x - lake.x, z - lake.z);
    h = lerp(h, -4.2 + nz.fbm(x * 0.05, z * 0.05, 2) * 0.6, smooth(lake.r + 22, lake.r - 10, dl));
    // overlook hill with a flat top
    const dk = Math.hypot(x - look.x, z - look.z);
    const hill = look.h + nz.fbm(x * 0.03, z * 0.03, 2) * 1.5 * smooth(look.r, look.r + 20, dk);
    h = lerp(h, Math.max(h, hill - Math.pow(Math.max(0, dk - look.r) / 34, 1.6) * look.h), smooth(look.r + 70, look.r + 25, dk));
    if (dk < look.r + 2) h = lerp(h, look.h, smooth(look.r + 2, look.r - 3, dk));
    // ramp path up the overlook
    const s = segDist(x, z, -L.RING_R - 4, 0, look.x + look.r * 0.6, look.z);
    const target = lerp(L.BASE, look.h, smooth(0.02, 0.98, s.t));
    h = lerp(h, target, 1 - smooth(3.5, 9, s.d));
    // flat park: plaza, walkways, pavilion pads
    const pm = r < CITY_R + 6 ? Math.max(pathMask(x, z), s.d < 3 ? 1 : 0) : 0;
    for (const sl of SLOTS) { const d = Math.hypot(x - sl.x, z - sl.z); if (d < 18) h = lerp(h, L.BASE, 1 - smooth(10, 16, d)); }
    // sports arena: flat pad + a ramp road from the city edge
    const ar = L.ARENA, da = Math.hypot(x - ar.x, z - ar.z);
    const ramp = segDist(x, z, ar.x, CITY_R - 4, ar.x, ar.z - ar.r + 2);
    if (ramp.d < 14) h = lerp(h, lerp(L.BASE, ar.h, smooth(0, 1, ramp.t)), 1 - smooth(5, 12, ramp.d));
    if (da < ar.r + 30) h = lerp(h, ar.h, 1 - smooth(ar.r + 2, ar.r + 26, da));
    H[j * N + i] = h; P[j * N + i] = pm;
  }
  return makeField(H, P);
}

function makeField(H, P) {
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
  return { H, P, N, CELL, HALF, height, path, normal };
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
export function buildTerrainMesh(field, grassTex, quality) {
  const seg = quality.low ? 192 : 320;
  const geo = new THREE.PlaneGeometry(L.SIZE, L.SIZE, seg, seg); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), n = new THREE.Vector3();
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k), h = field.height(x, z); pos.setY(k, h);
    field.normal(x, z, n);
    const rock = smooth(0.86, 0.68, n.y) + smooth(40, 70, h) * 0.6;
    const sand = smooth(1.4, 0.2, h) * smooth(L.LAKE.r + 30, L.LAKE.r - 5, Math.hypot(x - L.LAKE.x, z - L.LAKE.z));
    const path = field.path(x, z);
    col[k * 3] = Math.min(1, rock); col[k * 3 + 1] = path; col[k * 3 + 2] = Math.min(1, sand);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const rockT = procTex('rock', 11), gravelT = procTex('gravel', 12), sandT = procTex('sand', 13), paveT = procTex('pavers', 14), aspT = procTex('asphalt', 15);
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping; grassTex.colorSpace = THREE.SRGBColorSpace; grassTex.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92, metalness: 0, vertexColors: false, envMapIntensity: 1.2 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tRock: { value: rockT }, tGravel: { value: gravelT }, tSand: { value: sandT }, tPave: { value: paveT }, tAsphalt: { value: aspT }, uWet: wetU });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 color; varying vec3 vSplat; varying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = color; vWP = (modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tRock, tGravel, tSand, tPave, tAsphalt; uniform float uWet; varying vec3 vSplat; varying vec3 vWP; float vPud = 0., vRoad = 0.;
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
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.name = 'terrain';
  return mesh;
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
    if (Math.hypot(x - L.ARENA.x, z - L.ARENA.z) < L.ARENA.r + 4 || (Math.abs(x - L.ARENA.x) < 8 && z > CITY_R - 6 && z < L.ARENA.z)) dens = 0;
    for (const sl of SLOTS) if (Math.hypot(x - sl.x, z - sl.z) < 8.5) { dens = 0; break; }
    data[k * 2] = toHalf(h); data[k * 2 + 1] = toHalf(dens);
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
