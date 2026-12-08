// Animated hologram screens: one tiny canvas per storefront, redrawn only when near.
import * as THREE from 'three';

export function makeHolo(kind, color, label) {
  const S = 256, C = document.createElement('canvas'); C.width = C.height = S * 2;
  const g = C.getContext('2d');
  const tex = new THREE.CanvasTexture(C); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const seedPts = Array.from({ length: 900 }, () => [Math.random(), Math.random(), Math.random()]);
  const lines = ['$ ssh abhiram@5744', '> whoami', 'veera siva abhiram', '> ls projects/', 'neuroqueue  cipherpulse', 'virus  cryptopegion  bolo', '> cat skills.txt', 'python  pytorch  react', 'ceh  fastapi  three.js', '> ./hire_me.sh', '[ OK ] available'];
  const P = (x) => x * S;

  function frame() {
    g.strokeStyle = color; g.globalAlpha = 0.9; g.lineWidth = 2; g.strokeRect(4, 4, S - 8, S - 8);
    g.globalAlpha = 0.6; g.fillStyle = color;
    // fit the whole label inside the frame: shrink the font first, cut with an ellipsis only as a last resort
    let txt = label.toUpperCase(), fs = 13; g.font = `700 ${fs}px JetBrains Mono, monospace`;
    while (fs > 8 && g.measureText(txt).width > S - 24) { fs -= 0.5; g.font = `700 ${fs}px JetBrains Mono, monospace`; }
    while (txt.length > 4 && g.measureText(txt).width > S - 24) txt = txt.slice(0, -2) + '…';
    g.fillText(txt, 12, S - 12); g.globalAlpha = 1;
  }
  function scan(t) {
    g.fillStyle = 'rgba(255,255,255,.025)';
    for (let y = 0; y < S; y += 3) g.fillRect(0, y, S, 1);
    g.fillStyle = color; g.globalAlpha = 0.12; g.fillRect(0, ((t * 60) % S), S, 10); g.globalAlpha = 1;
  }

  const draw = {
    brain(t) { // rotating MRI slice + triage queue
      g.save(); g.translate(P(.5), P(.42)); g.strokeStyle = color; g.lineWidth = 1.6;
      for (let i = 0; i < 9; i++) { const k = 1 - i * 0.09; g.globalAlpha = 0.25 + 0.75 * Math.abs(Math.sin(t * 2 + i));
        g.beginPath(); g.ellipse(0, 0, 80 * k, 64 * k * (0.9 + 0.1 * Math.sin(t + i)), 0, 0, 7); g.stroke(); }
      g.globalAlpha = 1; g.beginPath(); g.moveTo(0, -64); for (let y = -64; y < 64; y += 6) g.lineTo(Math.sin(y * 0.3 + t * 3) * 6, y); g.stroke();
      const a = t * 1.6; g.fillStyle = '#ff3b6b'; g.beginPath(); g.arc(Math.cos(a) * 30, Math.sin(a * 1.3) * 22, 7 + 2 * Math.sin(t * 6), 0, 7); g.fill();
      g.restore();
      ['P1 URGENT', 'P2 REVIEW', 'P3 ROUTINE'].forEach((s, i) => { g.fillStyle = i ? color : '#ff3b6b'; g.font = '700 11px JetBrains Mono'; g.fillText(s + '  ' + (98.67 - i * 0.4).toFixed(2) + '%', 14, 24 + i * 14); });
    },
    pulse(t) {
      g.strokeStyle = color; g.lineWidth = 3; g.beginPath();
      for (let x = 0; x < S; x += 2) { const p = (x / S * 3 + t * 0.8) % 1; let y = 0;
        if (p > .4 && p < .45) y = -60 * Math.sin((p - .4) / .05 * Math.PI); else if (p > .45 && p < .5) y = 30 * Math.sin((p - .45) / .05 * Math.PI); y += Math.sin(x * 0.1) * 2;
        x ? g.lineTo(x, P(.45) + y) : g.moveTo(x, P(.45) + y); }
      g.stroke(); g.font = '800 30px JetBrains Mono'; g.fillStyle = '#fff'; g.fillText((64 + Math.round(Math.sin(t) * 3)) + ' BPM', 18, 46);
      g.font = '700 12px JetBrains Mono'; g.fillStyle = color; g.fillText('SpO2 98%   36.6°C   VAULT: SEALED', 14, P(.72));
      if (Math.sin(t * 0.7) > 0.8) { g.fillStyle = '#ff3b3b'; g.fillText('⚠ PACKET FORGERY BLOCKED', 14, P(.8)); }
    },
    radar(t) {
      g.save(); g.translate(P(.5), P(.47)); g.strokeStyle = color; g.lineWidth = 1.5;
      for (let r = 25; r <= 100; r += 25) { g.globalAlpha = .5; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
      g.beginPath(); g.moveTo(-100, 0); g.lineTo(100, 0); g.moveTo(0, -100); g.lineTo(0, 100); g.stroke(); g.globalAlpha = 1;
      const a = t * 2; const gr = g.createConicGradient ? g.createConicGradient(a, 0, 0) : null;
      if (gr) { gr.addColorStop(0, color + 'aa'); gr.addColorStop(0.15, color + '00'); gr.addColorStop(1, color + '00'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.fill(); }
      for (let i = 0; i < 14; i++) { const p = seedPts[i], ang = p[0] * 7, rr = 20 + p[1] * 78; const d = ((a - ang) % 6.283 + 6.283) % 6.283;
        g.globalAlpha = Math.max(0, 1 - d / 3); g.fillStyle = p[2] > .7 ? '#fff' : color; g.beginPath(); g.arc(Math.cos(ang) * rr, Math.sin(ang) * rr, 3, 0, 7); g.fill(); }
      g.restore(); g.globalAlpha = 1; g.fillStyle = color; g.font = '700 11px JetBrains Mono'; g.fillText('"hi Abhiram" · THREATS: ' + (3 + Math.floor(t) % 5), 12, 22);
    },
    lock(t) {
      g.font = '700 10px JetBrains Mono'; g.fillStyle = color; g.globalAlpha = .35;
      for (let y = 14; y < S; y += 12) { let s = ''; for (let i = 0; i < 28; i++) s += '0123456789abcdef'[(Math.floor(t * 8 + y + i * 7.3) * 2654435761 >>> 0) % 16]; g.fillText(s, 6, y); }
      g.globalAlpha = 1; g.save(); g.translate(P(.5), P(.5)); const k = Math.sin(t * 2) > 0 ? -12 : 0;
      g.fillStyle = '#05070d'; g.fillRect(-48, -14, 96, 78); g.strokeStyle = color; g.lineWidth = 6; g.strokeRect(-48, -14, 96, 78);
      g.beginPath(); g.arc(0, -14 + k, 32, Math.PI, 0); g.stroke(); g.fillStyle = color; g.beginPath(); g.arc(0, 18, 9, 0, 7); g.fill(); g.fillRect(-3, 18, 6, 22);
      g.restore(); g.fillStyle = '#fff'; g.font = '800 13px JetBrains Mono'; g.fillText('AES-256-GCM · BURN AFTER READ', 12, 22);
    },
    wave(t) {
      g.lineWidth = 4; for (let k = 0; k < 3; k++) { g.strokeStyle = k ? color + '66' : color; g.beginPath();
        for (let x = 0; x <= S; x += 3) { const env = Math.sin(x / S * Math.PI); const y = P(.48) + Math.sin(x * 0.07 + t * (5 + k) + k) * 50 * env * (0.5 + 0.5 * Math.sin(t * 1.7 + k)); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      const words = ['बोलो', 'చెప్పు', 'பேசு', 'বলো', 'BOLO', 'ಹೇಳು'];
      g.fillStyle = '#fff'; g.font = '800 30px Unbounded, sans-serif'; g.fillText(words[Math.floor(t * 0.8) % words.length], 16, 44);
    },
    eagle(t) {
      g.save(); g.translate(P(.5), P(.45)); const f = Math.sin(t * 3) * 0.35; g.fillStyle = color;
      [-1, 1].forEach(s => { g.save(); g.scale(s, 1); g.rotate(f); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(60, -50, 110, -20); g.lineTo(80, -6); g.lineTo(96, 4); g.lineTo(60, 8); g.lineTo(70, 18); g.quadraticCurveTo(30, 16, 0, 12); g.fill(); g.restore(); });
      g.beginPath(); g.ellipse(0, 10, 12, 26, 0, 0, 7); g.fill(); g.restore();
      g.fillStyle = '#fff'; g.font = '800 14px Unbounded, sans-serif'; g.fillText('RED SEA EAGLE', 14, 26); g.font = '700 11px JetBrains Mono'; g.fillStyle = color; g.fillText('MEP · ABU DHABI · LIVE', 14, P(.78));
    },
    search(t) {
      const items = ['Verify Numerical', 'OPQ32 Personality', 'Java 8 Coding', 'Situational Judgement', 'Verbal Reasoning', 'Graduate Scenarios'];
      g.font = '700 12px JetBrains Mono'; items.forEach((s, i) => { const sc = (0.98 - i * 0.07 - 0.03 * Math.sin(t + i)); g.fillStyle = color; g.globalAlpha = .25; g.fillRect(12, 40 + i * 30, (S - 24) * sc, 20); g.globalAlpha = 1; g.fillStyle = '#fff'; g.fillText(s, 18, 54 + i * 30); });
      g.fillStyle = color; g.font = '800 13px JetBrains Mono'; g.fillText('> senior data analyst_' + (Math.floor(t * 2) % 2 ? '█' : ''), 12, 26);
    },
    ascii(t) {
      g.font = '700 12px JetBrains Mono'; g.fillStyle = color; const n = Math.floor(t * 1.5) % (lines.length + 4);
      lines.slice(0, Math.min(n, lines.length)).forEach((s, i) => g.fillText(s, 12, 22 + i * 16));
      if (Math.floor(t * 3) % 2) g.fillRect(12, 22 + Math.min(n, lines.length) * 16 - 10, 8, 12);
    },
    galaxy(t) {
      g.save(); g.translate(P(.5), P(.47));
      for (let i = 0; i < 700; i++) { const p = seedPts[i]; const arm = Math.floor(p[2] * 3); const rr = p[0] * 105; const a = rr * 0.05 + arm * 2.094 + t * 0.5 * (1.2 - p[0]) + (p[1] - .5) * .5;
        g.fillStyle = p[0] < .25 ? '#fff' : color; g.globalAlpha = 1 - p[0] * .6; g.fillRect(Math.cos(a) * rr, Math.sin(a) * rr * .6, 2, 2); }
      g.restore(); g.globalAlpha = 1;
    },
    desk(t) {
      ['TODO', 'DOING', 'DONE'].forEach((h, c) => { const x = 10 + c * 82; g.fillStyle = color; g.font = '800 11px JetBrains Mono'; g.fillText(h, x, 24);
        for (let i = 0; i < 4 - c; i++) { g.globalAlpha = .3; g.fillRect(x, 34 + i * 34, 74, 28); g.globalAlpha = 1; } });
      const p = (t * 0.4) % 1; g.fillStyle = '#fff'; g.fillRect(10 + p * 164, 34 + 34 * 2 * (1 - p), 74, 28);
    },
    records(t) {
      g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); g.arc(60, 70, 34, 0, 7); g.stroke(); g.beginPath(); g.arc(60, 60, 12, 0, 7); g.stroke(); g.beginPath(); g.arc(60, 100, 22, Math.PI, 0); g.stroke();
      g.font = '700 12px JetBrains Mono'; g.fillStyle = '#fff'; ['REPO  patient-', '      profile-', '      viewer', 'LANG  TS'].forEach((s, i) => g.fillText(s, 112, 50 + i * 18));
      g.fillStyle = color; for (let i = 0; i < 8; i++) { const h = 20 + 40 * Math.abs(Math.sin(t + i)); g.fillRect(16 + i * 28, P(.85) - h, 18, h); }
    },
    archive(t) {
      g.font = '700 11px JetBrains Mono'; g.fillStyle = color; const repos = ['2023 lighting_font', '2023 Abhi5744_terminal', '2024 onlinexamination', '2024 hospitalmanagement', '2024 MyResume', '2025 Advance_portfolio', '2025 projectdesk', '2026 NeuroQueue', '2026 bolo'];
      const o = (t * 12) % 16; repos.forEach((s, i) => { g.globalAlpha = .4 + .6 * (i === Math.floor(t) % repos.length); g.fillText('▸ ' + s, 12, 24 + i * 22 - o + 8); }); g.globalAlpha = 1;
    },
    profile(t) {
      g.fillStyle = color; g.font = '900 34px Unbounded, sans-serif'; g.fillText('P1', 14, 48);
      g.font = '700 12px JetBrains Mono'; g.fillStyle = '#fff'; ['SIVA ABHIRAM VEERA', 'CYBER · CLOUD · AI', 'CEH · EC-COUNCIL', 'B.TECH CSE · KLU', 'GITHUB ABHIRAM5744'].forEach((s, i) => g.fillText(s, 14, 80 + i * 20));
      g.fillStyle = color; g.fillText('PRESS E TO VIEW STATS', 14, P(.92) - 6 + (Math.floor(t * 2) % 2) * 0);
    },
  };
  const fn = draw[kind] || draw.ascii;
  return {
    tex,
    update(t) {
      g.setTransform(2, 0, 0, 2, 0, 0); g.globalAlpha = 1; g.fillStyle = '#060a12'; g.fillRect(0, 0, S, S);
      fn(t); scan(t); frame(); tex.needsUpdate = true;
    },
  };
}
