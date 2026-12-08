// GPU grass that follows the player, instanced wind-blown trees and rocks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeNoise, smooth } from './noise.js';
import { L, CITY_R } from '../game/layout.js';

export function createGrass(fieldTex, quality, sun) {
  const R = quality.mid ? 22 : 28, COUNT = Math.max(1, quality.grass);
  // one blade: 4 segments, tapered
  const segs = 4, pos = [], idx = [];
  for (let s = 0; s <= segs; s++) { const t = s / segs, w = 0.04 * (1 - t * 0.9); pos.push(-w, t, 0, w, t, 0); }
  for (let s = 0; s < segs; s++) { const a = s * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const blade = new THREE.InstancedBufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); blade.setIndex(idx);
  const off = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) { off[i * 4] = Math.random(); off[i * 4 + 1] = Math.random(); off[i * 4 + 2] = Math.random(); off[i * 4 + 3] = Math.random(); }
  blade.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
  blade.instanceCount = COUNT;
  const U = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
    tField: { value: fieldTex }, uCam: { value: new THREE.Vector3() }, uPlayer: { value: new THREE.Vector3() }, uTime: { value: 0 },
    uR: { value: R }, uSun: { value: new THREE.Vector3(0.5, 0.6, 0.3) }, uSunCol: { value: new THREE.Color(1, 0.9, 0.75) }, uSky: { value: new THREE.Color(0.45, 0.55, 0.7) },
  }]);
  U.tField.value = fieldTex;
  const mat = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.DoubleSide, fog: true,
    vertexShader: `
      #include <fog_pars_vertex>
      attribute vec4 aOff; uniform sampler2D tField; uniform vec3 uCam, uPlayer; uniform float uTime, uR;
      varying float vT; varying float vRand; varying vec3 vN; varying float vFlower;
      void main(){
        float D = uR*2.;
        vec2 w = uCam.xz + mod(aOff.xy*D - uCam.xz, D) - uR;
        vec4 f = texture2D(tField, (w + ${L.SIZE / 2}.0) / ${L.SIZE}.0);
        float d = length(w - uCam.xz);
        float keep = step(aOff.z, f.g) * smoothstep(uR, uR*.72, d);
        float hgt = (.16 + aOff.w*.3) * keep * (.7 + .45*f.g);
        float ang = aOff.w*31.4;
        vec3 p = position; vT = p.y; vRand = aOff.w;
        vFlower = step(.975, fract(aOff.z*97.3)) * step(.45, f.g);
        p.y *= hgt; p.x *= (.8 + aOff.z*.6);
        // wind gusts + bend
        float gust = sin(uTime*1.3 + w.x*.08 + w.y*.05)*.5 + sin(uTime*2.7 + w.x*.31)*.25 + .35;
        vec2 bend = vec2(cos(.6), sin(.6)) * gust * .35;
        // push away from the player's feet
        vec2 away = w - uPlayer.xz; float pd = length(away); bend += normalize(away + 1e-4) * smoothstep(1.1, .2, pd) * .9;
        float k = vT*vT;
        float ca = cos(ang), sa = sin(ang);
        vec3 wp = vec3(w.x + p.x*ca, f.r + p.y, w.y + p.x*sa);
        wp.xz += bend * k * hgt * 1.6; wp.y -= length(bend)*k*hgt*.35;
        vN = normalize(vec3(-sa*.4 + bend.x*.6, 1., ca*.4 + bend.y*.6));
        vec4 mvPosition = viewMatrix * vec4(wp, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      uniform vec3 uSun, uSunCol, uSky; varying float vT; varying float vRand; varying vec3 vN; varying float vFlower;
      void main(){
        vec3 base = mix(vec3(.035,.07,.015), vec3(.06,.11,.03), vRand);
        vec3 tip = mix(vec3(.2,.34,.07), vec3(.36,.42,.12), vRand*vRand);
        vec3 c = mix(base, tip, smoothstep(0., 1., vT));
        if (vFlower > .5 && vT > .82) c = mix(vec3(.95,.92,.85), vec3(.95,.75,.2), step(.5, fract(vRand*13.)));
        float diff = max(dot(normalize(vN), normalize(uSun)), 0.)*.75 + .25;
        vec3 col = c * (uSunCol*diff*1.15 + uSky*.55);
        col += c * uSunCol * pow(vT, 3.)*.35;           // light through the tips
        col *= .55 + .45*vT;                            // self-shadow near the ground
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(blade, mat); mesh.frustumCulled = false;
  return { mesh, U, update(t, cam, player) { mesh.visible = quality.grass > 0 && Math.hypot(player.x, player.z) > CITY_R - R - 6; U.uTime.value = t; U.uCam.value.copy(player); U.uPlayer.value.copy(player); } };
}

// ── trees ──
function barkTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#4a3a2c'; g.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${20 + Math.random() * 40},${15 + Math.random() * 25},10,${0.3 + Math.random() * 0.4})`; g.fillRect(Math.random() * 128, Math.random() * 512, 2 + Math.random() * 4, 20 + Math.random() * 90); }
  for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(120,110,95,${Math.random() * 0.25})`; g.fillRect(Math.random() * 128, Math.random() * 512, 1 + Math.random() * 3, 10 + Math.random() * 40); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function leafTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#3d5a22'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2200; i++) {
    const v = Math.random(); g.fillStyle = `rgba(${40 + v * 70},${70 + v * 80},${20 + v * 30},.85)`;
    g.save(); g.translate(Math.random() * 256, Math.random() * 256); g.rotate(Math.random() * 6.3); g.beginPath(); g.ellipse(0, 0, 3 + Math.random() * 3, 1.5 + Math.random(), 0, 0, 7); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
function lumpy(geo, nz, amt, freq) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = nz.fbm(v.x * freq + 3, v.y * freq + v.z * freq, 3); v.multiplyScalar(1 + n * amt); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals(); return geo;
}
function windify(mat, strength) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = windU.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 ip = vec3(instanceMatrix[3][0], 0., instanceMatrix[3][2]);
        float sway = (sin(uTime*1.1 + ip.x*.2 + ip.z*.13) + .5*sin(uTime*2.3 + ip.z*.4)) * ${strength.toFixed(3)} * max(position.y - 1.5, 0.);
        transformed.x += sway; transformed.z += sway*.6;`);
  };
  return mat;
}
const windU = { uTime: { value: 0 } };

export function createForest(field, quality, scene) {
  const nz = makeNoise(77);
  const bark = new THREE.MeshStandardMaterial({ map: barkTexture(), roughness: 0.95 });
  const leafMap = leafTexture();
  const leafMat = windify(new THREE.MeshStandardMaterial({ map: leafMap, roughness: 0.82, color: '#ffffff' }), 0.022);
  const pineMat = windify(new THREE.MeshStandardMaterial({ map: leafMap, roughness: 0.88, color: '#7f9a78' }), 0.016);

  // broadleaf: trunk + branches + 7 lumpy canopy clumps
  const trunk = new THREE.CylinderGeometry(0.16, 0.32, 5, 8, 4); trunk.translate(0, 2.5, 0);
  const br1 = new THREE.CylinderGeometry(0.06, 0.12, 2.4, 6); br1.rotateZ(0.8); br1.translate(0.8, 4.2, 0);
  const br2 = new THREE.CylinderGeometry(0.06, 0.12, 2.2, 6); br2.rotateZ(-0.7); br2.rotateY(2); br2.translate(-0.5, 4.4, 0.6);
  const trunkGeo = mergeGeometries([trunk, br1, br2]);
  const clumps = [];
  [[0, 6.2, 0, 2.3], [1.4, 5.4, 0.3, 1.7], [-1.3, 5.6, -0.4, 1.8], [0.3, 5.2, 1.4, 1.6], [-0.2, 5.3, -1.4, 1.6], [0.6, 7.3, -0.3, 1.5], [-0.8, 6.9, 0.7, 1.4]].forEach(([x, y, z, r], k) => {
    const g = lumpy(new THREE.IcosahedronGeometry(r, 2), makeNoise(k + 3), 0.22, 1.4); g.translate(x, y, z); clumps.push(g);
  });
  const canopy = mergeGeometries(clumps);
  // mid LOD canopy: same clumps at detail 1 (~4x fewer triangles)
  const canopyMid = mergeGeometries([[0, 6.2, 0, 2.3], [1.4, 5.4, 0.3, 1.7], [-1.3, 5.6, -0.4, 1.8], [0.3, 5.2, 1.4, 1.6], [-0.2, 5.3, -1.4, 1.6], [0.6, 7.3, -0.3, 1.5], [-0.8, 6.9, 0.7, 1.4]].map(([x, y, z, r], k) => { const g = lumpy(new THREE.IcosahedronGeometry(r, 1), makeNoise(k + 3), 0.22, 1.4); g.translate(x, y, z); return g; }));
  // pine: trunk + 6 stacked drooping cones
  const ptrunk = new THREE.CylinderGeometry(0.12, 0.26, 9, 7); ptrunk.translate(0, 4.5, 0);
  const cones = [];
  for (let k = 0; k < 6; k++) { const r = 2.4 - k * 0.34, y = 2.6 + k * 1.35; const g = lumpy(new THREE.ConeGeometry(r, 2.6, 12, 3, true), makeNoise(40 + k), 0.12, 1.8); g.translate(0, y, 0); cones.push(g); }
  const pine = mergeGeometries(cones);
  const pineMid = mergeGeometries([0, 1, 2, 3, 4, 5].map(k => { const g = new THREE.ConeGeometry(2.4 - k * 0.34, 2.6, 7, 1, true); g.translate(0, 2.6 + k * 1.35, 0); return g; }));

  // far-LOD trees: ~30 triangles each, vertex-coloured, no wind
  const tint = (g, c) => { const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const nonIdx = g => g.index ? g.toNonIndexed() : g;
  const farBroad = mergeGeometries([tint(nonIdx(new THREE.CylinderGeometry(0.2, 0.3, 5, 5).translate(0, 2.5, 0)), '#3b2a1c'), tint(nonIdx(new THREE.IcosahedronGeometry(2.9, 0).scale(1, 0.85, 1).translate(0, 6.1, 0)), '#3d5a22')]);
  const farPine = mergeGeometries([tint(nonIdx(new THREE.CylinderGeometry(0.15, 0.25, 4, 5).translate(0, 2, 0)), '#3b2a1c'), tint(nonIdx(new THREE.ConeGeometry(2.5, 8.5, 7).translate(0, 6.2, 0)), '#33472b')]);
  const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });

  // scatter across the whole world (not on roads, fields, towns, the sea, the city or the arena)
  const spots = [], colliders = [], n = new THREE.Vector3(), HALFW = L.SIZE / 2 - 30;
  const away = (x, z, R, pad) => Math.hypot(x - R.x, z - R.z) > R.r + pad;
  for (let i = 0; i < quality.trees * 6 && spots.length < quality.trees; i++) {
    const x = (nz.rand() * 2 - 1) * HALFW, z = (nz.rand() * 2 - 1) * HALFW, r = Math.hypot(x, z);
    if (r < CITY_R + 10) continue;
    const h = field.height(x, z); field.normal(x, z, n);
    if (h < 1.5 || h > 210 || n.y < 0.78 || field.path(x, z) > 0.03) continue;
    const [farm, town] = field.zone(x, z); if (farm > 0.05 || town > 0.05) continue;
    if (!away(x, z, L.LOOK, 4) || !away(x, z, L.ARENA, 16) || !away(x, z, L.VILLAGE, -30) || !away(x, z, L.HARBOUR, -20)) continue;
    if (Math.abs(x - L.ARENA.x) < 16 && z > CITY_R && z < L.ARENA.z) continue;
    const forest = nz.fbm(x * 0.006, z * 0.006, 3);
    if (forest < -0.08 && nz.rand() > 0.12) continue;                          // clearings and meadows
    const pine = h > 40 || (forest > 0.3 && nz.rand() < 0.7);
    const s = 0.75 + nz.rand() * 0.6;
    spots.push({ x, y: h - 0.15, z, s, ry: nz.rand() * 6.3, tint: nz.rand(), pine });
    colliders.push({ x, z, r: 0.45 * s });
  }
  // chunked instancing: one near set (full detail, shadows) and one far set (low detail) per 256 m cell
  const CH = 256, cells = new Map();
  for (const p of spots) { const k = Math.floor((p.x + L.SIZE / 2) / CH) + ',' + Math.floor((p.z + L.SIZE / 2) / CH); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  function inst(geo, mat, list, tintH, shadow) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((p, i) => { q.setFromAxisAngle(up, p.ry); m4.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.s, p.s, p.s)); im.setMatrixAt(i, m4); if (tintH) im.setColorAt(i, col.setHSL(tintH[0] + p.tint * tintH[1], tintH[2], tintH[3] + p.tint * 0.08)); });
    im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); return im;
  }
  const chunks = [];
  const sh = quality.shadow > 0;
  for (const list of cells.values()) {
    const broad = list.filter(p => !p.pine), pines = list.filter(p => p.pine);
    const cx = list.reduce((a, p) => a + p.x, 0) / list.length, cz = list.reduce((a, p) => a + p.z, 0) / list.length;
    const near = [], mid = [], far = [];
    if (broad.length) {
      if (!quality.low) near.push(inst(trunkGeo, bark, broad, null, sh), inst(canopy, leafMat, broad, [0.2, 0.08, 0.45, 0.42], sh));
      mid.push(inst(trunkGeo, bark, broad, null, false), inst(canopyMid, leafMat, broad, [0.2, 0.08, 0.45, 0.42], false));
      far.push(inst(farBroad, farMat, broad, null, false));
    }
    if (pines.length) {
      if (!quality.low) near.push(inst(ptrunk, bark, pines, null, sh), inst(pine, pineMat, pines, [0.3, 0.05, 0.35, 0.33], sh));
      mid.push(inst(ptrunk, bark, pines, null, false), inst(pineMid, pineMat, pines, [0.3, 0.05, 0.35, 0.33], false));
      far.push(inst(farPine, farMat, pines, null, false));
    }
    [...near, ...mid, ...far].forEach(m => { m.visible = false; });
    chunks.push({ cx, cz, near, mid, far, lvl: -1 });
  }
  // 3-level LOD per 256 m cell: full detail + shadows close by, light mid detail, ~30-triangle far trees
  const NEAR0 = quality.low ? 0 : quality.mid ? 150 : 210;
  const NEAR = quality.low ? 170 : quality.mid ? 280 : 400;
  function lod(cam) {
    for (const c of chunks) {
      const d = Math.hypot(c.cx - cam.x, c.cz - cam.z), lvl = d < NEAR0 && c.near.length ? 0 : d < NEAR ? 1 : 2;
      if (lvl === c.lvl) continue; c.lvl = lvl;
      c.near.forEach(m => { m.visible = lvl === 0; }); c.mid.forEach(m => { m.visible = lvl === 1; }); c.far.forEach(m => { m.visible = lvl === 2; });
    }
  }

  // rocks
  const rockMat = new THREE.MeshStandardMaterial({ color: '#8a8580', roughness: 0.9 });
  const rockGeo = lumpy(new THREE.IcosahedronGeometry(1, 2), makeNoise(9), 0.35, 0.9); rockGeo.scale(1, 0.6, 1);
  const rocks = [];
  for (let i = 0; i < (quality.low ? 150 : 420); i++) {
    const x = (nz.rand() * 2 - 1) * HALFW, z = (nz.rand() * 2 - 1) * HALFW; if (Math.hypot(x, z) < CITY_R + 8 || field.path(x, z) > 0.05 || !away(x, z, L.ARENA, 12)) continue;
    const [farm, town] = field.zone(x, z); if (farm > 0.1 || town > 0.1) continue;
    const h = field.height(x, z); if (h < 0.5) continue;
    const s = 0.4 + Math.pow(nz.rand(), 3) * 3.5; rocks.push({ x, y: h - s * 0.25, z, s, ry: nz.rand() * 6.3, tint: nz.rand() });
    if (s > 1) colliders.push({ x, z, r: s * 0.9 });
  }
  inst(rockGeo, rockMat, rocks, [0.08, 0.04, 0.06, 0.45], false);
  return { colliders, update(t, cam) { windU.uTime.value = t; if (cam) lod(cam); }, chunks };
}
