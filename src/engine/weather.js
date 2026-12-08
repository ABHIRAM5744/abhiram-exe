// GPU rain: streaks around the camera, crown splashes + ripple rings on the real ground height (sampled from the
// terrain texture), drips from roof edges, footstep splashes, lightning scheduling.
import * as THREE from 'three';
import { L } from '../game/layout.js';

const ROOF = `
uniform vec4 uRoof[16]; uniform float uRoofY[16];
float underRoof(vec3 p){ for (int i = 0; i < 16; i++) { vec2 d = p.xz - uRoof[i].xy; vec2 l = vec2(d.x*uRoof[i].z - d.y*uRoof[i].w, d.x*uRoof[i].w + d.y*uRoof[i].z);
  if (abs(l.x) < 6.9 && abs(l.y - .2) < 5.5 && p.y < uRoofY[i]) return 1.; } return 0.; }
`;
const HASH = `
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
vec2 h21(float p){ vec3 p3=fract(vec3(p)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
uniform sampler2D tField;
float groundH(vec2 xz){ return texture2D(tField, (xz + ${L.SIZE / 2}.0) / ${L.SIZE}.0).r; }
` + ROOF;
const ROOF_ONLY = ROOF;

export function createWeather(scene, quality, fieldTex, physics) {
  const U = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uRain: { value: 1 }, uFlash: { value: 0 }, tField: { value: fieldTex }, uPx: { value: quality.dpr },
    uRoof: { value: Array.from({ length: 16 }, () => new THREE.Vector4(1e5, 1e5, 1, 0)) }, uRoofY: { value: new Array(16).fill(-1e5) } };

  // ── streaks ──
  const N = quality.low ? 2600 : 7000;
  const seeds = new Float32Array(N * 2 * 4), ends = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { const s = [Math.random(), Math.random(), Math.random(), Math.random()]; for (let k = 0; k < 2; k++) { seeds.set(s, (i * 2 + k) * 4); ends[i * 2 + k] = k; } }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
  rg.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4)); rg.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
  const rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: ROOF_ONLY + `attribute vec4 aSeed; attribute float aEnd; uniform float uTime, uRain; uniform vec3 uCam; varying float vA; varying float vE;
      void main(){
        vec3 B = vec3(34., 26., 34.); float sp = 18. + aSeed.w*8.;
        vec3 p; p.x = uCam.x + mod(aSeed.x*B.x - uCam.x, B.x) - B.x*.5; p.z = uCam.z + mod(aSeed.y*B.z - uCam.z, B.z) - B.z*.5;
        p.y = uCam.y - 8. + mod(aSeed.z*B.y - uTime*sp, B.y);
        vec3 vel = normalize(vec3(.1, -1., .06)); p -= vel * aEnd * (.4 + aSeed.w*.45);
        vA = step(aSeed.w, uRain) * (.3 + .4*aSeed.x) * (1. - underRoof(p)); vE = aEnd;
        vec4 mv = modelViewMatrix * vec4(p,1.); vA *= smoothstep(.8,3.,-mv.z) * (1. - smoothstep(20.,32.,-mv.z));
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vA; varying float vE; uniform float uFlash;
      void main(){ float a = vA*(1.-vE*.85); gl_FragColor = vec4(vec3(.6,.72,.95)*(a*.5 + uFlash*a), 1.); }`,
  }));
  rain.frustumCulled = false; scene.add(rain);

  // ── ripple rings ──
  const RN = quality.low ? 300 : 800;
  const rip = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: HASH + `uniform float uTime, uRain; uniform vec3 uCam; varying vec2 vUv; varying float vP; varying float vOn;
      void main(){ float id = float(gl_InstanceID); float cyc = uTime*(.9 + h11(id*3.7)*.6) + h11(id*1.3); float k = floor(cyc); vP = fract(cyc);
        vec2 r = h21(id*17.1 + k*1.7); float ang = r.x*6.2831, rad = sqrt(r.y)*18.;
        vec2 xz = uCam.xz + vec2(cos(ang), sin(ang))*rad;
        float g = groundH(xz); vOn = step(h11(id+k*7.), uRain) * step(.5, g) * step(length(xz), ${200}.0) * (1. - underRoof(vec3(xz.x, g, xz.y)));
        float s = .1 + vP*.6; vec3 p = position*s; p.xz += xz; p.y = g + .03;
        vUv = uv; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec2 vUv; varying float vP; varying float vOn; uniform float uFlash;
      void main(){ float d = length(vUv-.5)*2.; float ring = smoothstep(.08,0.,abs(d-.85)) + .5*smoothstep(.06,0.,abs(d-.5));
        float a = ring*(1.-vP)*vOn*.3; gl_FragColor = vec4(vec3(.6,.75,1.)*a*(1.+uFlash*3.),1.); }`,
  }), RN);
  rip.frustumCulled = false; scene.add(rip);

  // ── crown splashes ──
  const SN = quality.low ? 240 : 600;
  const sg = new THREE.BufferGeometry(); const ids = new Float32Array(SN); for (let i = 0; i < SN; i++) ids[i] = i;
  sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SN * 3), 3)); sg.setAttribute('aId', new THREE.BufferAttribute(ids, 1));
  const splash = new THREE.Points(sg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: HASH + `attribute float aId; uniform float uTime, uRain, uPx; uniform vec3 uCam; varying float vP; varying float vOn; varying float vFar;
      void main(){ float cyc = uTime*(1.8+h11(aId)*.8) + h11(aId*9.1); float k = floor(cyc); vP = fract(cyc);
        vec2 r = h21(aId*5.3+k*3.1); float ang = r.x*6.2831, rad = sqrt(r.y)*14.; vec2 xz = uCam.xz + vec2(cos(ang), sin(ang))*rad;
        float g = groundH(xz); vOn = step(h11(aId*2.+k), uRain) * step(.5, g) * (1. - underRoof(vec3(xz.x, g, xz.y)));
        vec3 p = vec3(xz.x, g + .05 + vP*.06, xz.y); vec4 mv = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; vFar = smoothstep(5., 13., -mv.z);
        gl_PointSize = (14. + vP*26.) * uPx / max(1., -mv.z) * 3.; }`,
    fragmentShader: `varying float vP; varying float vOn; varying float vFar;
      void main(){ vec2 c = gl_PointCoord-.5; c.y = -c.y; float a = 0.;
        for(int i=0;i<6;i++){ float an = float(i)/6.*3.1416 + .26; vec2 d = vec2(cos(an), sin(an))*(.12+vP*.32); d.y -= vP*vP*.35; a += smoothstep(.05,.0,length(c-d)); }
        a *= (1.-vP)*vOn*(1.-vFar*.85); if(a<.01) discard; gl_FragColor = vec4(vec3(.7,.82,1.)*a*.5,1.); }`,
  }));
  splash.frustumCulled = false; scene.add(splash);

  // ── roof-edge drips: short falling streaks under registered edges ──
  const drips = [];
  let dripMesh = null;
  function addDripLine(a, b, y0, y1, n = 10) { for (let i = 0; i < n; i++) { const t = (i + Math.random() * 0.6) / n; drips.push([a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, y0, y1, Math.random()]); } }
  function buildDrips() {
    if (!drips.length) return;
    const g = new THREE.BufferGeometry(), M = drips.length;
    const d = new Float32Array(M * 2 * 4), y1 = new Float32Array(M * 2), e = new Float32Array(M * 2);
    drips.forEach((p, i) => { for (let k = 0; k < 2; k++) { d.set([p[0], p[1], p[2], p[4]], (i * 2 + k) * 4); y1[i * 2 + k] = p[3]; e[i * 2 + k] = k; } });
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * 6), 3)); g.setAttribute('aD', new THREE.BufferAttribute(d, 4)); g.setAttribute('aY1', new THREE.BufferAttribute(y1, 1)); g.setAttribute('aEnd', new THREE.BufferAttribute(e, 1));
    dripMesh = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
      vertexShader: `attribute vec4 aD; attribute float aY1; attribute float aEnd; uniform float uTime, uRain; varying float vA;
        void main(){ float ph = fract(uTime*.9 + aD.w*7.); float fall = ph*ph*(aD.z - aY1); vec3 p = vec3(aD.x, aD.z - fall - aEnd*.18, aD.y);
          vA = uRain * step(.15, ph) * (1.-aEnd*.7); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vec3(.7,.82,1.)*vA*.7,1.); }` }));
    dripMesh.frustumCulled = false; scene.add(dripMesh);
  }

  // ── footstep splashes (pooled rings) ──
  const rings = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.19, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.85, 1.2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); m.userData.t = 9; scene.add(m); return m; });
  let ri = 0;
  function splashAt(x, y, z, big = 1) { if (underRoofJS(x, y, z)) return; for (let k = 0; k < (big > 1 ? 3 : 1); k++) { const m = rings[ri++ % rings.length]; m.position.set(x + (Math.random() - 0.5) * 0.25 * k, y + 0.03, z + (Math.random() - 0.5) * 0.25 * k); m.userData.t = -k * 0.07; m.userData.big = big; } }

  // ── weather cycle + lightning ──
  let base = 1, nextBolt = 6, bolts = [];
  const cycle = [[0, 1], [50, 1], [58, 0.45], [75, 0.45], [82, 1]];
  const rainAt = t => { const T = t % 82; for (let i = 0; i < cycle.length - 1; i++) { const [a, va] = cycle[i], [b, vb] = cycle[i + 1]; if (T >= a && T <= b) { const k = (T - a) / (b - a); return va + (vb - va) * k * k * (3 - 2 * k); } } return 1; };
  function update(t, dt, cam, onThunder) {
    const r = base * (base >= 1 ? rainAt(t) : 1);
    U.uTime.value = t; U.uCam.value.copy(cam.position); U.uRain.value = r;
    if (r > 0.6 && t > nextBolt) { bolts = [0, 0.11, 0.28].map(d => t + d); nextBolt = t + 13 + Math.random() * 18; onThunder && onThunder(0.6 + Math.random() * 2.2); }
    let f = 0; for (const b of bolts) { const d = t - b; if (d > 0 && d < 0.17) f = Math.max(f, 1 - d / 0.17); }
    U.uFlash.value = f;
    for (const m of rings) { m.userData.t += dt; const k = m.userData.t / 0.6; if (k < 0 || k > 1) { m.material.opacity = 0; continue; } const s = (0.6 + k * 2.4) * (m.userData.big || 1) * 0.8; m.scale.set(s, 1, s); m.material.opacity = (1 - k) * 0.6 * Math.max(0.3, r); }
    return { rain: r, flash: f };
  }
  let roofList = [];
  const underRoofJS = (x, y, z) => roofList.some(r => { const dx = x - r.x, dz = z - r.z, c = Math.cos(r.rot), sn = Math.sin(r.rot); return Math.abs(dx * c - dz * sn) < 6.9 && Math.abs(dx * sn + dz * c - 0.2) < 5.5 && y < r.y; });
  function setRoofs(list) { roofList = list; list.slice(0, 16).forEach((r, i) => { U.uRoof.value[i].set(r.x, r.z, Math.cos(r.rot), Math.sin(r.rot)); U.uRoofY.value[i] = r.y; }); }
  return { update, setRoofs, underRoof: underRoofJS, splashAt, addDripLine, buildDrips, setIntensity(v) { base = v; }, U };
}
