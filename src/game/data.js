// ─────────────────────────────────────────────────────────────
//  ABHIRAM.EXE — all editable text lives in this one file.
//  Change names, descriptions, links or colours here.
// ─────────────────────────────────────────────────────────────

export const PROFILE = {
  name: 'SIVA ABHIRAM VEERA',
  display: 'ABHIRAM',
  handle: 'ABHIRAM5744',
  title: 'Cybersecurity | Cloud Security | AI | Software Development',
  tagline: 'I build AI products that see, listen and defend.',
  stats: [
    ['CLASS', 'B.Tech CSE · KL University · 2026'],
    ['CGPA', '8.77 / 10'],
    ['CERT', 'CEH — EC-Council'],
    ['XP', 'Cyber Security & IT Specialist · Abu Dhabi'],
    ['XP', 'Intern · Tech Mahindra'],
    ['GUILD', 'Founder · Abhi Developers'],
  ],
  links: {
    github: 'https://github.com/ABHIRAM5744',
    linkedin: 'https://www.linkedin.com/in/veera-siva-abhiram-666529255/',
    instagram: 'https://www.instagram.com/abhir7846/',
    email: 'mailto:veerasivaabhiram5744@gmail.com',
  },
};

// Skills shown as power-ups in the inventory
export const POWERUPS = [
  { icon: '🐍', name: 'Python', lvl: 95 },
  { icon: '⚛', name: 'React / Next.js', lvl: 88 },
  { icon: '🧠', name: 'PyTorch · Deep Learning', lvl: 85 },
  { icon: '🛡', name: 'Cyber Security · CEH', lvl: 90 },
  { icon: '🎙', name: 'Voice AI agents', lvl: 86 },
  { icon: '⚡', name: 'FastAPI · Node', lvl: 84 },
  { icon: '🔐', name: 'Cryptography', lvl: 80 },
  { icon: '🧊', name: 'Three.js · Blender', lvl: 78 },
  { icon: '🐳', name: 'Docker · Cloud deploy', lvl: 80 },
];

// kind decides the animated hologram above each storefront:
// brain | pulse | radar | lock | wave | eagle | search | ascii | galaxy | desk | records | archive
export const PROJECTS = [
  {
    id: 'neuroqueue', name: 'NeuroQueue', level: 1, color: '#27e1ff', kind: 'brain',
    tagline: 'AI brain-MRI triage & reporting',
    desc: 'A trained model sorts the MRI reading queue by urgency, a doctor reviews and signs every scan, and the patient gets a clear report. 98.67% test accuracy.',
    tech: ['Next.js', 'React', 'PyTorch', 'Deep learning', 'Healthcare'],
    live: 'https://neuroqueue-one.vercel.app/',
    repo: 'https://github.com/ABHIRAM5744/NeuroQueue',
  },
  {
    id: 'cipherpulse', name: 'CipherPulse', level: 2, color: '#ff2bd6', kind: 'pulse',
    tagline: 'Secure wearable-vitals mission console',
    desc: 'Live body scan and real-time vitals from wearables, an encrypted vault, and AI agents (Claude, Groq, Gemini) that tell a real health event from an attack like packet forgery. Voice commands included.',
    tech: ['Python', 'Multi-agent AI', 'Encryption', 'IoT security'],
    live: 'https://cipherpulse.onrender.com/',
    repo: 'https://github.com/ABHIRAM5744/CipherPulse',
  },
  {
    id: 'virus', name: 'VIRUS // Voice SOC', level: 3, color: '#ff3b3b', kind: 'radar', ascii: true,
    tagline: 'JARVIS-style voice assistant + security ops center',
    desc: 'A real-time voice assistant fused with a SOC: 3D tactical map with live satellites, aircraft, USGS earthquakes and global security events, plus an IP-intel, DNS and WHOIS toolbox.',
    tech: ['Python', 'Voice AI', 'Threat intel', '3D map'],
    live: 'https://virus-voice-soc.onrender.com/',
    repo: 'https://github.com/ABHIRAM5744/Virus',
  },
  {
    id: 'cryptopegion', name: 'CryptoPegion', level: 4, color: '#39ff88', kind: 'lock',
    tagline: 'Self-destructing encrypted notes',
    desc: 'Send notes and files that burn after reading. AES-256-GCM encryption happens only in your browser, so the server stores nothing but ciphertext. View limits, timers and team plans.',
    tech: ['Python', 'AES-256-GCM', 'Zero-knowledge', 'Docker'],
    live: 'https://cryptopegion.onrender.com/',
    repo: 'https://github.com/ABHIRAM5744/cryptopegion',
  },
  {
    id: 'bolo', name: 'BOLO', level: 5, color: '#ff8a1f', kind: 'wave',
    tagline: 'Speak any Indian language. Get it done.',
    desc: 'A voice-first assistant for India: book hospital visits, file civic complaints, track expenses and kirana billing just by speaking. Local Whisper speech, WhatsApp reminders, runs on Windows, Mac, Android and iOS.',
    tech: ['TypeScript', 'Python', 'Whisper', 'Voice agents'],
    repo: 'https://github.com/ABHIRAM5744/bolo',
  },
  {
    id: 'rse', name: 'Red Sea Eagle', level: 6, color: '#ffc23b', kind: 'eagle',
    tagline: 'Client website · Abu Dhabi MEP contractor',
    desc: 'Designed, built and maintain the corporate website for Red Sea Eagle Electromechanical Contracting, plus their IT security: audits, backups, malware removal and a pentest of the old site.',
    tech: ['Web design', 'SEO', 'IT security', 'Client work'],
    live: 'https://rse-preview.onrender.com/',
  },
  {
    id: 'shl', name: 'SHL Recommender', level: 7, color: '#8a7dff', kind: 'search',
    tagline: 'Semantic assessment recommendation engine',
    desc: 'Paste a job description or URL and get the top 10 matching SHL assessments, using Sentence-Transformer semantic search with optional Gemini re-ranking, served by FastAPI.',
    tech: ['FastAPI', 'Sentence Transformers', 'Gemini', 'RAG'],
    repo: 'https://github.com/ABHIRAM5744/shl-assessment-recommender',
  },
  {
    id: 'terminal', name: 'Abhi5744 Terminal', level: 8, color: '#00ff66', kind: 'ascii', ascii: true,
    tagline: 'A portfolio you type into',
    desc: 'My hacker-style terminal portfolio: commands instead of menus. This alley renders in pure ASCII as a tribute.',
    tech: ['HTML', 'CSS', 'JavaScript'],
    repo: 'https://github.com/ABHIRAM5744/Abhi5744_terminal',
  },
  {
    id: 'patient', name: 'Patient Profile Viewer', level: 9, color: '#4dd2ff', kind: 'records',
    tagline: 'TypeScript · healthcare UI repository',
    desc: 'A TypeScript repository on my GitHub. Open the source to see the code; no description has been published for it yet.',
    tech: ['TypeScript'],
    repo: 'https://github.com/ABHIRAM5744/patient-profile-viewer',
  },
  {
    id: 'galaxy', name: 'Particle Galaxy', level: 10, color: '#c86bff', kind: 'galaxy',
    tagline: 'Creative-coding experiment',
    desc: 'A creative-coding experiment uploaded as a project archive on my GitHub. Open the source to explore it.',
    tech: ['Creative coding'],
    repo: 'https://github.com/ABHIRAM5744/Particalgalaxycontrol',
  },
  {
    id: 'projectdesk', name: 'ProjectDesk', level: 11, color: '#ff5f8f', kind: 'desk',
    tagline: 'TypeScript repository',
    desc: 'A TypeScript repository on my GitHub. Open the source to see the code; no description has been published for it yet.',
    tech: ['TypeScript'],
    repo: 'https://github.com/ABHIRAM5744/projectdesk',
  },
  {
    id: 'archive', name: 'The Archive', level: 12, color: '#e8e8e8', kind: 'archive',
    tagline: 'Where it all started',
    desc: 'Early builds: hospital management, online examination, my first portfolios, résumé site, lighting font and icon experiments, and Java labs.',
    tech: ['HTML', 'CSS', 'JavaScript', 'Java'],
    repo: 'https://github.com/ABHIRAM5744?tab=repositories',
    extra: [
      ['Advance_portfolio', 'https://github.com/ABHIRAM5744/Advance_portfolio'],
      ['Hospital-Management-System', 'https://github.com/ABHIRAM5744/Hospital-Management-System'],
      ['onlinexamination', 'https://github.com/ABHIRAM5744/onlinexamination'],
      ['MySelfpro', 'https://github.com/ABHIRAM5744/MySelfpro'],
      ['MyResume', 'https://github.com/ABHIRAM5744/MyResume'],
      ['lighting_font', 'https://github.com/ABHIRAM5744/lighting_font'],
    ],
  },
];
