// Adaptive graphics: pick a tier from the real device (GPU string, memory, cores, phone or not, screen) and turn
// it into concrete budgets every system reads. The in-game ladder in main.js keeps adjusting resolution/shadows
// from measured fps on top of this.
const PRESETS = {
  low: { samples: 0, shadow: 0, shadowRate: 0, bloom: false, grass: 0, rain: 900, lights: 4, far: 650, fog: 1.7, water: 'simple', trees: 900, effects: false, aniso: 2, dprCap: 1.0, renderScale: 0.85, cars: 4, terrainMin: 1, texScale: 0.5 },
  mid: { samples: 2, shadow: 1024, shadowRate: 2, bloom: true, grass: 36000, rain: 3200, lights: 8, far: 1400, fog: 1.15, water: 'simple', trees: 2200, effects: true, aniso: 4, dprCap: 1.25, renderScale: 1, cars: 8, terrainMin: 0, texScale: 1 },
  high: { samples: 4, shadow: 2048, shadowRate: 1, bloom: true, grass: 110000, rain: 7000, lights: 12, far: 2600, fog: 1, water: 'reflect', trees: 4200, effects: true, aniso: 8, dprCap: 1.6, renderScale: 1, cars: 12, terrainMin: 0, texScale: 1, ao: true },
};

export function gpuInfo() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return { renderer: 'none', webgl2: false };
    const d = gl.getExtension('WEBGL_debug_renderer_info');
    const r = d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const out = { renderer: String(r || 'unknown'), webgl2: !!c.getContext('webgl2'), maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE) };
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return out;
  } catch { return { renderer: 'unknown', webgl2: false }; }
}

export function detectTier() {
  const ua = navigator.userAgent, g = gpuInfo(), r = g.renderer;
  const phone = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 820);
  const mem = navigator.deviceMemory || (phone ? 3 : 8), cores = navigator.hardwareConcurrency || 4;
  const software = /SwiftShader|llvmpipe|Software|Microsoft Basic/i.test(r);
  const discrete = /RTX|GTX|Radeon RX|Radeon Pro|Arc A|Quadro|Apple M[1-9] (Pro|Max|Ultra)/i.test(r);
  const strongPhone = /Apple GPU|Adreno \(TM\) (7[3-9]\d|8\d\d)|Mali-G7[1-9]|Mali-G[89]\d|Immortalis/i.test(r) && mem >= 6;
  let tier;
  if (software || !g.webgl2) tier = 'low';
  else if (phone) tier = strongPhone ? 'mid' : 'low';
  else if (discrete) tier = 'high';
  else tier = mem <= 4 || cores <= 4 ? 'low' : 'mid';                        // integrated laptop GPUs
  return { tier, phone, mem, cores, gpu: r, software };
}

export function makeQuality(setting, qp) {
  const det = detectTier();
  const map = { low: 'low', medium: 'mid', ultra: 'high' };
  let tier = qp.has('low') ? 'low' : qp.has('mid') ? 'mid' : qp.has('hq') ? 'high' : map[setting] || det.tier;
  const p = PRESETS[tier];
  const dpr = Math.max(0.6, Math.min(devicePixelRatio || 1, p.dprCap) * p.renderScale);
  return { ...p, tier, low: tier === 'low', mid: tier === 'mid', high: tier === 'high', dpr, phone: det.phone, gpu: det.gpu, detected: det.tier };
}
