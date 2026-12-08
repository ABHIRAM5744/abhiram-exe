// Procedural ambience: wind, birdsong, lake water, footsteps (grass / stone), UI. Optional music: set MUSIC_URL to an mp3 shipped in assets/audio/.
const MUSIC_URL = null; // no music file ships with the game; the soundscape is procedural
export function createAudio() {
  let eng = null, ctx = null, master, windG, waterG, rainG, cityG, buzz, muted = false, vol = 0.8, music = null, birdT = 2, carT = 3;
  const noise = (sec) => { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = (l + 0.02 * w) / 1.02; d[i] = w * 0.4 + l * 3; } return b; };
  function loop(buf, type, f, q, gain) {
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain; s.connect(fl).connect(g).connect(master); s.start(); return { g, fl };
  }
  function start() {
    if (ctx) { ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination);
    const nb = noise(4);
    const w = loop(nb, 'lowpass', 420, 0.4, 0.22); windG = w.g;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.08; const lg = ctx.createGain(); lg.gain.value = 260; lfo.connect(lg).connect(w.fl.frequency); lfo.start();
    const wa = loop(nb, 'bandpass', 900, 0.9, 0); waterG = wa.g;
    rainG = ctx.createGain(); rainG.gain.value = 0; rainG.connect(master);
    for (const [f, q, v] of [[2200, 0.5, 0.28], [700, 0.7, 0.2]]) { const s2 = ctx.createBufferSource(); s2.buffer = nb; s2.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const g2 = ctx.createGain(); g2.gain.value = v; s2.connect(bp).connect(g2).connect(rainG); s2.start(); }
    const c = loop(nb, 'lowpass', 160, 0.5, 0.12); cityG = c.g;                 // distant city / traffic rumble
    buzz = ctx.createGain(); buzz.gain.value = 0; buzz.connect(master);           // neon transformer hum
    for (const f of [100, 200, 300]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g3 = ctx.createGain(); g3.gain.value = 0.012 / (f / 100); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; o.connect(lp).connect(g3).connect(buzz); o.start(); }
    if (!MUSIC_URL) return;
    music = new Audio(MUSIC_URL); music.loop = true; music.volume = 0.35 * vol; music.play().catch(() => { music = null; });
  }
  function chirp() {
    const t = ctx.currentTime, n = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 2200, pan = ctx.createStereoPanner(); pan.pan.value = Math.random() * 2 - 1; pan.connect(master);
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), st = t + i * (0.09 + Math.random() * 0.06);
      o.frequency.setValueAtTime(base, st); o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.5), st + 0.05); o.frequency.exponentialRampToValueAtTime(base * 0.8, st + 0.09);
      g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.035, st + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.1);
      o.connect(g).connect(pan); o.start(st); o.stop(st + 0.12);
    }
  }
  function burst(dur, f0, f1, v, type = 'lowpass') {
    if (!ctx || muted) return; const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noise(Math.max(0.3, dur));
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.05);
  }
  return {
    start,
    update(dt, lakeDist, altitude) {
      if (!ctx) return;
      carT -= dt; if (carT < 0) { if (!muted) burst(2.2, 300, 1400, 0.05, 'bandpass'); carT = 4 + Math.random() * 8; } // passing cars on wet road
      waterG.gain.setTargetAtTime(Math.max(0, 1 - lakeDist / 60) * 0.25, ctx.currentTime, 0.5);
      windG.gain.setTargetAtTime(0.15 + Math.min(0.35, altitude / 60), ctx.currentTime, 0.8);
    },
    setRain(r) { if (rainG) rainG.gain.setTargetAtTime(muted ? 0 : 0.08 + r * 0.6, ctx.currentTime, 0.5); },
    setBuzz(v) { if (buzz) buzz.gain.setTargetAtTime(muted ? 0 : v, ctx.currentTime, 0.2); },
    thunder(delay) { if (!ctx || muted) return; setTimeout(() => { burst(0.3, 3000, 800, 0.35); burst(3.6, 380, 40, 0.8); }, delay * 1000); },
    step(surface) { burst(0.09, 2600, 900, 0.08, 'bandpass'); burst(0.05, 5000, 2500, 0.03, 'highpass'); },
    land() { burst(0.2, 900, 200, 0.18); },
    blip(f = 880) { if (!ctx || muted) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.08); g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); o.connect(g).connect(master); o.start(t); o.stop(t + 0.2); },
    warp() { burst(0.5, 300, 4000, 0.15, 'bandpass'); },
    // car engine: two detuned saws through a low-pass, pitch and brightness follow speed + throttle
    engine(speed, throttle, on) {
      if (!ctx) return;
      if (!eng && on) { const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o1.type = 'sawtooth'; o2.type = 'sawtooth'; o2.detune.value = 9; f.type = 'lowpass'; f.Q.value = 2; g.gain.value = 0; o1.connect(f); o2.connect(f); f.connect(g).connect(master); o1.start(); o2.start(); eng = { o1, o2, f, g }; }
      if (!eng) return;
      const gear = speed % 10 / 10, rpm = 38 + gear * 55 + Math.min(speed, 40) * 1.2 + throttle * 12, t = ctx.currentTime;
      eng.o1.frequency.setTargetAtTime(rpm, t, 0.06); eng.o2.frequency.setTargetAtTime(rpm * 0.5, t, 0.06); eng.f.frequency.setTargetAtTime(300 + throttle * 900 + speed * 15, t, 0.08);
      eng.g.gain.setTargetAtTime(on && !muted ? 0.05 + throttle * 0.06 : 0, t, 0.12);
    },
    setVolume(v) { vol = v; if (master && !muted) master.gain.setTargetAtTime(v, ctx.currentTime, 0.05); if (music) music.volume = 0.35 * v; },
    toggle() { muted = !muted; if (music) music.muted = muted; if (master) master.gain.setTargetAtTime(muted ? 0 : vol, ctx.currentTime, 0.05); return muted; },
  };
}
