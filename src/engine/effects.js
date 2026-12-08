// Effekseer (WebGL runtime) integration: looping ring markers at terminals + one-shot bursts.
export function createEffects(renderer) {
  const api = { ready: false, loops: [], addLoop() {}, burst() {}, update() {}, draw() {} };
  const E = window.effekseer;
  if (!E || location.search.includes('noefx')) return api;
  let ctx = null, ring = null, burst = null;
  E.initRuntime('assets/effekseer/effekseer.wasm', () => {
    try {
      ctx = E.createContext(); ctx.init(renderer.getContext()); ctx.setRestorationOfStatesFlag(false);
      ring = ctx.loadEffect('assets/effekseer/Simple_Ring_Shape1.efk', 0.6, () => { api.ready = true; });
      burst = ctx.loadEffect('assets/effekseer/Simple_Sprite_FixedYAxis.efk', 1.0);
    } catch (e) { console.warn('Effekseer unavailable', e); ctx = null; }
  }, () => console.warn('Effekseer runtime failed to load'));
  const loops = []; // {x,y,z,handle,next}
  const fail = () => { api.ready = false; ctx = null; };
  api.addLoop = (x, y, z) => loops.push({ x, y, z, h: null, t: 0 });
  api.burst = (x, y, z) => { if (ctx && burst) ctx.play(burst, x, y, z); };
  api.update = (dt, camPos) => {
    if (!ctx || !api.ready) return;
    for (const l of loops) {
      const near = (l.x - camPos.x) ** 2 + (l.z - camPos.z) ** 2 < 9 * 9;
      l.t -= dt;
      if (near && (l.t <= 0)) { try { l.h = ctx.play(ring, l.x, l.y, l.z); } catch (e) { console.log('efk play', e); fail(); return; } l.t = 2.2; }
    }
    try { ctx.update(dt * 60); } catch (e) { console.log('efk update', e); fail(); }
  };
  api.draw = (camera) => {
    if (!ctx || !api.ready) return;
    ctx.setProjectionMatrix(camera.projectionMatrix.elements);
    ctx.setCameraMatrix(camera.matrixWorldInverse.elements);
    try { ctx.draw(); } catch (e) { console.log('efk draw', e); fail(); }
    renderer.resetState();
  };
  return api;
}
