// Post-processing: bloom (glow) → tone map → contrast/grade, chromatic aberration, film grain, vignette, ASCII blocks.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

export function createPost(renderer, scene, camera, quality) {
  const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: quality.samples });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  // v14: ground-truth ambient occlusion (contact darkening under cars, in corners, under trees) on the High tier only.
  // The adaptive ladder turns it off first if the frame rate drops.
  let ao = null;
  if (quality.ao) {
    try {
      const s0 = renderer.getSize(new THREE.Vector2());
      ao = new GTAOPass(scene, camera, s0.x, s0.y);
      ao.output = GTAOPass.OUTPUT.Default; ao.blendIntensity = 0.85;
      ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 12 });
      ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
      composer.addPass(ao);
    } catch (e) { console.warn('AO unavailable', e); ao = null; }
  }
  // guard: clamp HDR spikes / NaN so bloom can never spread a black hole
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    // NaN/Inf test on the raw bits: Direct3D's compiler strips isnan()/isinf() (warning X3577), integer ops survive.
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      bool bad(float x){ return (floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u; }
      void main(){ vec4 c = texture2D(tDiffuse, vUv);
        if (bad(c.r) || bad(c.g) || bad(c.b)) c.rgb = vec3(0.);
        gl_FragColor = vec4(clamp(c.rgb, vec3(0.), vec3(6.)), 1.); }`,
  }));
  const size = renderer.getSize(new THREE.Vector2());
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.55, 0.45, 0.82);
  bloom.enabled = quality.bloom; composer.addPass(bloom);   // Low tier: no bloom (5 blur passes saved)
  composer.addPass(new OutputPass());

  const final = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2() },
      uGrain: { value: 0.035 }, uContrast: { value: 1.08 }, uFlash: { value: 0 }, uHit: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTime, uGrain, uContrast, uFlash, uHit; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      vec3 grade(vec3 c){
        c = (c-.5)*uContrast+.5;                                   // contrast
        float l = dot(c, vec3(.299,.587,.114));
        c = mix(vec3(l), c, 1.06);                                  // saturation
        c += vec3(-.006,.0,.012)*(1.-l) + vec3(.012,.006,-.008)*l;  // gentle split tone
        return clamp(c,0.,1.);
      }
      void main(){
        vec2 uv = vUv; vec2 cd = uv-.5; float r2 = dot(cd,cd);
        // chromatic aberration grows to the edges
        float ca = (.0006 + .006*uHit) * r2 * 4.;
        vec3 col = vec3(texture2D(tDiffuse, uv + cd*ca).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - cd*ca).b);
        col = grade(col);
        col += vec3(.7,.78,1.)*uFlash*.12;
        col *= 1. - smoothstep(.2,.9, r2*1.6)*.42;                   // vignette
        col += vec3(.35,.75,1.)*uHit*uHit*.35;                           // fast-travel flash (no darkening)
        float gr = hash(uv*uRes + fract(uTime)*97.) - .5;              // film grain
        col += gr*uGrain;
        col = mix(col, vec3(1.,.15,.25), uHit*.15*smoothstep(.1,.5,r2));
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  composer.addPass(final);

  function resize(w, h, dpr) {
    const W = Math.floor(w * dpr), H = Math.floor(h * dpr);
    composer.setPixelRatio(1); composer.setSize(W, H);
    final.uniforms.uRes.value.set(W, H);
  }
  return { composer, bloom, final, resize, get ao() { return ao; } };
}
