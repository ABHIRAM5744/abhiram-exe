// Material library for Blender-exported assets. Blender material names map to game PBR materials:
// world-space (triplanar) grime textures give a consistent texel density across every model.
import * as THREE from 'three';
import { makeNoise } from './noise.js';
import { dayU } from './environment.js';

function noiseTex(seed, base, opts = {}) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const nz = makeNoise(seed), im = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = x / S * 6.283, b = y / S * 6.283;
    const tx = Math.cos(a), ty = Math.sin(a), tz = Math.cos(b), tw = Math.sin(b);
    let n = nz.fbm(tx * 2 + tz * 1.3, ty * 2 + tw * 1.3, 5) * (opts.amp ?? 0.18) + nz.n2(tx * 40 + tz * 33, ty * 40 + tw * 33) * 0.04;
    if (opts.panels) { const px = (x % 128), py = (y % 128); if (px < 2 || py < 2) n -= 0.25; }
    if (opts.streaks) n -= Math.max(0, nz.n2(x * 0.05, 3.1) - 0.2) * 0.35 * (y / S);
    if (opts.rust) n += Math.max(0, nz.fbm(tx * 5 + tz * 4, ty * 5 + tw * 4, 3) - 0.25) * 0.8;
    const k = (y * S + x) * 4;
    for (let ch = 0; ch < 3; ch++) {
      let v = base[ch] * (1 + n);
      if (opts.rust) v = v * (1 - Math.max(0, n - 0.1)) + [110, 55, 25][ch] * Math.max(0, n - 0.1);
      im.data[k + ch] = Math.max(0, Math.min(255, v));
    }
    im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// triplanar projection in world space so textures never stretch and match scale across assets
function triplanar(mat, scale = 0.25, extra = '') {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTriScale = { value: scale };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTriP; varying vec3 vTriN;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 triW = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          triW = instanceMatrix * triW;
        #endif
        triW = modelMatrix * triW; vTriP = triW.xyz;
        vec3 triNo = objectNormal;
        #ifdef USE_INSTANCING
          triNo = mat3(instanceMatrix) * triNo;
        #endif
        vTriN = normalize(mat3(modelMatrix) * triNo);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uTriScale; varying vec3 vTriP; varying vec3 vTriN;
        float triH(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
        vec4 triSample(sampler2D t){ vec3 w = pow(abs(vTriN), vec3(4.)); w /= (w.x+w.y+w.z);
          vec3 p = vTriP*uTriScale; return texture2D(t, p.zy)*w.x + texture2D(t, p.xz)*w.y + texture2D(t, p.xy)*w.z; }`)
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          diffuseColor *= triSample(map);
        #endif
        ${extra}`);
  };
  mat.customProgramCacheKey = () => 'tri' + scale + extra.length;
  return mat;
}

export function createMaterialLibrary(quality, wetness) {
  const W = wetness; // shared uniform 0..1, rain makes surfaces darker and glossier
  const wet = `
    float wetK = uWet * smoothstep(.2, .9, vTriN.y*.5+.5);
    diffuseColor.rgb *= 1. - wetK*.35;`;
  const wetRough = `roughnessFactor = mix(roughnessFactor, roughnessFactor*.35, uWet*smoothstep(.1,.9,vTriN.y*.5+.5));`;
  function wetify(mat) {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = sh => {
      prev(sh); sh.uniforms.uWet = W;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + wetRough);
    };
    return mat;
  }
  const facadeTex = noiseTex(1, [92, 96, 104], { panels: true, streaks: true, amp: 0.22 });
  const concTex = noiseTex(2, [120, 118, 112], { amp: 0.2, streaks: true });
  const metalTex = noiseTex(3, [60, 64, 70], { amp: 0.25 });
  const paintTex = noiseTex(4, [70, 78, 88], { amp: 0.16, rust: true });
  const rustTex = noiseTex(5, [96, 60, 40], { amp: 0.3, rust: true });
  const L = {
    FACADE: wetify(triplanar(new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.82, metalness: 0.1 }), 0.25, wet)),
    CONCRETE: wetify(triplanar(new THREE.MeshStandardMaterial({ map: concTex, roughness: 0.9 }), 0.35, wet)),
    METAL_DARK: wetify(triplanar(new THREE.MeshStandardMaterial({ map: metalTex, roughness: 0.42, metalness: 0.85 }), 0.8, wet)),
    METAL_PAINT: wetify(triplanar(new THREE.MeshStandardMaterial({ map: paintTex, roughness: 0.5, metalness: 0.55 }), 0.6, wet)),
    RUST: wetify(triplanar(new THREE.MeshStandardMaterial({ map: rustTex, roughness: 0.8, metalness: 0.4 }), 0.6, wet)),
    GLASS: new THREE.MeshPhysicalMaterial({ color: '#0b1418', roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.55, envMapIntensity: 1.6, side: THREE.DoubleSide }),
    RUBBER: new THREE.MeshStandardMaterial({ color: '#0c0c0d', roughness: 0.92 }),
    PLASTIC: triplanar(new THREE.MeshStandardMaterial({ map: concTex, color: '#c4c6c8', roughness: 0.45 }), 1.0),
    BARK: new THREE.MeshStandardMaterial({ color: '#3b2a1c', roughness: 0.95 }),
    LEAF: new THREE.MeshStandardMaterial({ color: '#2f4a1f', roughness: 0.75 }),
    SOIL: new THREE.MeshStandardMaterial({ color: '#1a130d', roughness: 1 }),
    WIN: windowMaterial(),
  };
  // open-world town materials (names match blender/scripts/build_town_assets.py)
  const town = { WOOD: ['#8a6440', 0.8, metalTex], WOOD_RED: ['#8c1d14', 0.75, concTex], WOOD_DARK: ['#3a2716', 0.85, metalTex], ROOF: ['#8c3a22', 0.7, concTex],
    ROOF_METAL: ['#4a5056', 0.45, metalTex], WHITEWASH: ['#e6e1d4', 0.85, concTex], STONE: ['#8c877e', 0.92, concTex], HAY: ['#c9a44c', 0.95, concTex],
    PAINT_WHITE: ['#eeeeea', 0.5, concTex], PAINT_RED: ['#b8160f', 0.5, concTex], PAINT_BLUE: ['#3a6aa6', 0.6, concTex], PAINT_YELLOW: ['#e0b448', 0.6, concTex], PAINT_GREEN: ['#2d7a33', 0.45, concTex] };
  for (const [k, [c, r, t]] of Object.entries(town)) L[k] = wetify(triplanar(new THREE.MeshStandardMaterial({ map: t, color: c, roughness: r }), 0.5, wet));
  const EMIT = { EMIT_WARM: '#ffb066', EMIT_CYAN: '#27e1ff', EMIT_MAGENTA: '#ff2bd6', EMIT_RED: '#ff2020', EMIT_AMBER: '#ffaa10', EMIT_GREEN: '#39ff88', EMIT_WHITE: '#eef4ff', EMIT_PURPLE: '#9a5bff' };
  for (const [k, c] of Object.entries(EMIT)) L[k] = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k === 'EMIT_WHITE' ? 3 : 2.6) });
  L.SCREEN = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.3, 1.3) }); // map assigned per use (ads/terminals)
  // realistic car materials (blender/scripts/build_cars.py): clear-coated paint on capable GPUs, chrome, black trim, plates
  L.CAR_CHROME = new THREE.MeshStandardMaterial({ color: '#d6d9de', metalness: 1, roughness: 0.14, envMapIntensity: 1.3 });
  L.CAR_PLASTIC = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.62, metalness: 0.05 });
  L.CAR_PLATE = new THREE.MeshStandardMaterial({ color: '#e9e8e0', roughness: 0.5 });
  L.CAR_GLASS = new THREE.MeshPhysicalMaterial({ color: '#060a0d', roughness: 0.03, metalness: 0.2, transparent: true, opacity: 0.9, envMapIntensity: 2.0 });
  // soft contact shadow under every car (all tiers: grounds the cars even where real shadows are off)
  { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const geo = new THREE.PlaneGeometry(5.0, 2.5); geo.rotateX(-Math.PI / 2);
    L.carShadow = () => { const m = new THREE.Mesh(geo, mat); m.position.y = 0.04; m.renderOrder = 1; return m; }; }
  const paints = new Map();
  L.carPaint = color => {
    const key = new THREE.Color(color).getHexString();
    if (!paints.has(key)) paints.set(key, quality.high
      ? new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.25 })
      : new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.32, envMapIntensity: 1.2 }));
    return paints.get(key);
  };
  return L;
}

// Blue / warm lit windows chosen per floor and bay in world space, with occasional flicker and blinds
function windowMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#05080b', roughness: 0.06, metalness: 0.5, envMapIntensity: 1.4 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = winTime; sh.uniforms.uDay = dayU;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWinP; varying vec3 vWinN;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vec4 wp4 = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
        #endif
        wp4 = modelMatrix * wp4; vWinP = wp4.xyz;
        vec3 wno = objectNormal;
        #ifdef USE_INSTANCING
          wno = mat3(instanceMatrix) * wno;
        #endif
        vWinN = normalize(mat3(modelMatrix) * wno);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uTime, uDay; varying vec3 vWinP; varying vec3 vWinN;
        float wh(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float along = abs(vWinN.x) > .5 ? vWinP.z : vWinP.x;
        vec3 cell = vec3(floor(along/2.4), floor(vWinP.y/3.6), floor((abs(vWinN.x)>.5? vWinP.x : vWinP.z)/30.));
        float r = wh(cell), lit = step(.52, r);
        vec3 warm = vec3(1., .72, .42), cool = vec3(.35, .62, 1.), teal = vec3(.3, 1., .9);
        vec3 wc = r > .86 ? teal : (fract(r*7.3) > .5 ? cool : warm);
        float fl = (r > .97) ? step(.3, fract(sin(uTime*7. + r*40.)*43.)) : 1.;
        float blinds = .75 + .25*step(.5, fract(fract(vWinP.y/3.6)*9.));
        float mullion = step(.06, fract(along/2.4)) * step(.06, 1.-fract(along/2.4));
        totalEmissiveRadiance += wc * lit * fl * blinds * mullion * (.35 + r*.55) * (1. - .8*uDay);`);
  };
  m.customProgramCacheKey = () => 'win';
  return m;
}
export const winTime = { value: 0 };

// Turn a loaded Blender GLB into InstancedMeshes (one per primitive) sharing library materials
// Instanced placement of a Blender asset: one InstancedMesh per material, optionally split into spatial cells
// (chunk metres) so whole cells are frustum-culled. Unknown material names fall back to CONCRETE.
export function instanceAsset(gltf, placements, lib, scene, { shadow = false, screenMap = null, chunk = 0 } = {}) {
  const meshes = [];
  if (!placements.length) return meshes;
  const groups = new Map();
  for (const p of placements) { const k = chunk ? Math.floor(p.pos.x / chunk) + ',' + Math.floor(p.pos.z / chunk) : '0'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
  gltf.scene.updateMatrixWorld(true);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const name = (o.material.name || '').toUpperCase();
    let mat = lib[name] || lib.CONCRETE;
    if (name === 'SCREEN' && screenMap) { mat = mat.clone(); mat.map = screenMap; }
    for (const list of groups.values()) {
      const im = new THREE.InstancedMesh(o.geometry, mat, list.length);
      list.forEach((p, i) => { m4.compose(p.pos, q.setFromEuler(e.set(0, p.ry || 0, 0)), sc.setScalar(p.s || 1)).multiply(o.matrixWorld); im.setMatrixAt(i, m4); });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
      im.castShadow = shadow && !name.startsWith('EMIT'); im.receiveShadow = !name.startsWith('EMIT');
      scene.add(im); meshes.push(im);
    }
  });
  return meshes;
}
