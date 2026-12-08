// Night sky with city glow + lightning, moonlight, neon image-based lighting (for wet reflections), fog, harbour water.
import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { L } from '../game/layout.js';

// 0 = night look, 1 = daylight; shared with materials, city lights and post so everything switches together
export const dayU = { value: 0 };
export const TIMES = {
  day: { fog: '#b7cbe0', fogD: 0.0022, moon: '#fff1d6', moonI: 2.6, hemiSky: '#cfe2ff', hemiGround: '#6d6150', hemiI: 1.05, exp: 0.82, rain: 0, glow: [0.30, 0.10, 0.18], day: 1, envI: 0.9 },
  storm: { fog: '#0a1220', fogD: 0.0105, moon: '#7d9cff', moonI: 0.25, hemiSky: '#2a3d66', hemiGround: '#08090c', hemiI: 0.32, exp: 1.0, rain: 1, glow: [0.30, 0.10, 0.18] },
  night: { fog: '#0c1526', fogD: 0.0075, moon: '#9fb4ff', moonI: 0.38, hemiSky: '#334a7a', hemiGround: '#0a0b10', hemiI: 0.4, exp: 1.05, rain: 0.35, glow: [0.26, 0.12, 0.22] },
  dusk: { fog: '#2a2236', fogD: 0.006, moon: '#ffb48a', moonI: 0.6, hemiSky: '#5a4a7a', hemiGround: '#120d10', hemiI: 0.55, exp: 0.95, rain: 0, glow: [0.45, 0.2, 0.25] },
};

export function createEnvironment({ scene, renderer, waterNormals, quality }) {
  const skyU = { uDay: dayU, uSunDir: { value: new THREE.Vector3(0.42, 0.78, 0.46).normalize() }, uFlash: { value: 0 }, uTime: { value: 0 }, uGlow: { value: new THREE.Color(0.3, 0.1, 0.18) }, uTop: { value: new THREE.Color(0.006, 0.01, 0.025) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vP; uniform float uFlash, uTime, uDay; uniform vec3 uGlow, uTop, uSunDir;
      float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){ float y = vP.y; vec3 hor = uGlow*.55;
        vec3 c = mix(hor, uTop, smoothstep(0.,.5,y)); c += uGlow * exp(-max(y,0.)*7.) * .6;
        vec2 q = vP.xz/max(y+.2,.05)*1.6; float cl = n(q+uTime*.015)*.6 + n(q*2.2-uTime*.02)*.4;
        c += uGlow*.6*smoothstep(.4,.9,cl)*smoothstep(-.02,.25,y);
        c += vec3(.55,.65,1.)*uFlash*(.25+cl);
        // daylight sky: blue gradient, warm horizon haze, sun disc + glow, soft white clouds
        vec3 d = mix(vec3(.74,.84,.95), vec3(.23,.47,.82), smoothstep(-.02,.55,y));
        float sd = max(dot(normalize(vP), uSunDir), 0.);
        d += vec3(1.,.9,.7)*pow(sd, 8.)*.35 + vec3(1.,.95,.85)*smoothstep(.9994,.9998,sd)*6.;
        float cd = smoothstep(.45,.85,cl)*smoothstep(-.02,.3,y);
        d = mix(d, vec3(.97,.98,1.)*(.86+.14*sd), cd*.85);
        d = mix(d, vec3(.66,.73,.8), (1.-smoothstep(-.05,.08,y))*.6);
        c = mix(c, d, uDay);
        gl_FragColor = vec4(max(c,0.),1.); }`,
  }));
  scene.add(sky);
  // neon reflection environment → PMREM, so wet surfaces have colour to reflect
  const envScene = new THREE.Scene(); envScene.background = new THREE.Color(0.012, 0.016, 0.03);
  const panel = (c, x, y, z, w, hh, k = 4) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m); };
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; panel(['#27e1ff', '#ff2bd6', '#ffb066', '#6f8cff', '#9a5bff'][i % 5], Math.cos(a) * 20, 2 + (i % 3) * 3, Math.sin(a) * 20, 3 + (i % 2) * 4, 1.2 + (i % 3), 3); }
  panel('#1b2a4a', 0, 30, 0, 60, 60, 1); panel('#ffb066', 0, 12, 0, 6, 6, 0.6);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const nightEnv = pmrem.fromScene(envScene, 0.02).texture;
  const dayScene = new THREE.Scene(); dayScene.background = new THREE.Color('#9fc2e8');
  const dsky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vP; void main(){ float y = vP.y; vec3 c = mix(vec3(.55,.5,.44), vec3(.78,.86,.95), smoothstep(-.3,.05,y)); c = mix(c, vec3(.3,.55,.9), smoothstep(.05,.8,y)); c += vec3(1.,.92,.75)*pow(max(dot(vP, normalize(vec3(.42,.78,.46))),0.),24.)*4.; gl_FragColor = vec4(c,1.); }` }));
  dayScene.add(dsky);
  const dayEnv = pmrem.fromScene(dayScene, 0.04).texture;
  scene.environment = nightEnv; scene.environmentIntensity = 0.55; pmrem.dispose();
  const hemi = new THREE.HemisphereLight('#2a3d66', '#08090c', 0.32); scene.add(hemi);
  const moon = new THREE.DirectionalLight('#7d9cff', 0.25); moon.castShadow = !quality.low;
  moon.shadow.mapSize.set(1024, 1024);
  const sc = moon.shadow.camera; sc.left = sc.bottom = -26; sc.right = sc.top = 26; sc.near = 1; sc.far = 200;
  moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.05;
  scene.add(moon); scene.add(moon.target);
  scene.fog = new THREE.FogExp2('#0a1220', 0.0105);
  const water = new Water(new THREE.CircleGeometry(L.LAKE.r + 24, 64), {
    textureWidth: quality.low ? 256 : 512, textureHeight: quality.low ? 256 : 512, waterNormals,
    sunDirection: new THREE.Vector3(-0.3, 0.6, -0.4).normalize(), sunColor: 0x334466, waterColor: 0x02070b, distortionScale: 3.2, fog: true, alpha: 0.98,
  });
  waterNormals.wrapS = waterNormals.wrapT = THREE.RepeatWrapping;
  water.rotation.x = -Math.PI / 2; water.position.set(L.LAKE.x, L.WATER, L.LAKE.z); water.material.uniforms.size.value = 4;
  scene.add(water);
  const moonDir = new THREE.Vector3(-0.35, 0.8, -0.45).normalize(), sunDir = new THREE.Vector3(0.42, 0.78, 0.46).normalize();
  let cur = 'storm', fogBase = new THREE.Color('#0a1220'), fogD = 0.0105;
  function setTime(name) {
    const t = TIMES[name] || TIMES.storm; cur = TIMES[name] ? name : 'storm';
    moon.color.set(t.moon); moon.intensity = t.moonI; hemi.color.set(t.hemiSky); hemi.groundColor.set(t.hemiGround);
    fogBase.set(t.fog); fogD = t.fogD; renderer.toneMappingExposure = t.exp; skyU.uGlow.value.setRGB(...t.glow);
    dayTarget = t.day ? 1 : 0; scene.environment = t.day ? dayEnv : nightEnv; scene.environmentIntensity = t.envI || 0.55;
    water.material.uniforms.sunColor.value.set(t.day ? 0xfff2d8 : 0x334466); water.material.uniforms.waterColor.value.set(t.day ? 0x1d5470 : 0x02070b);
    water.material.uniforms.sunDirection.value.copy(t.day ? skyU.uSunDir.value : new THREE.Vector3(-0.3, 0.6, -0.4).normalize());
  }
  let dayTarget = 0;
  setTime('storm');
  const flashCol = new THREE.Color('#5a6f9a');
  function update(t, dt, focus, lightning = 0, rain = 1) {
    dayU.value += (dayTarget - dayU.value) * Math.min(1, dt * 3);
    moon.position.copy(focus).addScaledVector(dayTarget ? sunDir : moonDir, 100); moon.target.position.copy(focus); moon.target.updateMatrixWorld();
    water.material.uniforms.time.value = t * 0.5;
    skyU.uTime.value = t; skyU.uFlash.value = lightning;
    hemi.intensity = (TIMES[cur]).hemiI + lightning * 3 * (1 - dayU.value);
    scene.fog.color.copy(fogBase).lerp(flashCol, lightning * 0.6);
    scene.fog.density = fogD * (0.75 + rain * 0.35);
  }
  return { sky, moon, hemi, water, setTime, update, get time() { return cur; }, get preset() { return TIMES[cur]; } };
}
