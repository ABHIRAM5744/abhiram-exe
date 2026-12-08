// GitHub explorer data: live from the public GitHub API, with a snapshot fallback
// (snapshot taken from github.com/ABHIRAM5744 on 7 Dec 2026; only fields GitHub shows).
export const GH_USER = 'ABHIRAM5744';

const SNAPSHOT = [
  ['bolo', 'TypeScript', '2026-11-30', 0, ''],
  ['Virus', 'Python', '2026-11-30', 1, ''],
  ['CipherPulse', 'Python', '2026-11-18', 1, ''],
  ['NeuroQueue', 'HTML', '2026-10-07', 1, 'NeuroQueue: AI-assisted brain MRI triage and reporting. Our trained model sorts the queue, a doctor reviews and signs every scan, the patient gets a clear report. 98.67% test accuracy.', ['react', 'deep-learning', 'hackathon', 'nextjs', 'pytorch', 'healthcare', 'mri']],
  ['cryptopegion', 'Python', '2026-09-03', 1, ''],
  ['shl-assessment-recommender', 'Python', '2026-07-02', 1, ''],
  ['patient-profile-viewer', 'TypeScript', '2026-05-17', 1, ''],
  ['Particalgalaxycontrol', '', '2025-12-12', 1, ''],
  ['Advance_portfolio', 'JavaScript', '2025-05-28', 1, ''],
  ['Hospital-Management-System', '', '2025-05-28', 1, ''],
  ['projectdesk', 'TypeScript', '2025-05-18', 1, ''],
  ['MySelfpro', 'HTML', '2025-05-16', 1, ''],
  ['MyResume', '', '2024-12-16', 1, ''],
  ['2200031362javaprolab', 'Java', '2024-12-09', 0, ''],
  ['hospitalmanagement', 'HTML', '2024-12-08', 0, ''],
  ['happybirthday', '', '2024-10-19', 0, ''],
  ['task3', '', '2024-07-19', 0, ''], ['task5', '', '2024-07-15', 0, ''], ['task4', '', '2024-07-15', 0, ''],
  ['task1', '', '2024-07-14', 0, ''], ['task2', '', '2024-07-14', 0, ''],
  ['onlinexamination', 'HTML', '2024-03-28', 0, ''],
  ['lighting_icon', 'HTML', '2024-01-05', 0, ''], ['lighting_font', 'CSS', '2024-01-05', 0, ''],
  ['Myself', 'CSS', '2023-12-29', 0, ''],
  ['Abhi5744_terminal', 'HTML', '2023-12-29', 1, ''],
].map(([name, language, updated, stars, description, topics = []]) => ({ name, language, updated, stars, description, topics, url: `https://github.com/${GH_USER}/${name}`, homepage: '' }));

// Known live deployments (from the portfolio owner)
const HOMEPAGES = { NeuroQueue: 'https://neuroqueue-one.vercel.app/', CipherPulse: 'https://cipherpulse.onrender.com/', cryptopegion: 'https://cryptopegion.onrender.com/', Virus: 'https://virus-voice-soc.onrender.com/' };

// Grouping is an organising label for browsing, not a claim from GitHub
const GROUPS = {
  'Cybersecurity': ['Virus', 'CipherPulse', 'cryptopegion', 'Abhi5744_terminal'],
  'Artificial Intelligence': ['NeuroQueue', 'bolo', 'shl-assessment-recommender'],
  'Full Stack Development': ['patient-profile-viewer', 'projectdesk', 'Hospital-Management-System', 'hospitalmanagement', 'onlinexamination', 'Advance_portfolio', 'MySelfpro', 'MyResume', 'Myself'],
  'Experimental Projects': ['Particalgalaxycontrol', 'lighting_icon', 'lighting_font', 'happybirthday'],
  'Coursework': ['2200031362javaprolab', 'task1', 'task2', 'task3', 'task4', 'task5'],
};
export const CATEGORIES = Object.keys(GROUPS);
export function categoryOf(name) {
  for (const [k, list] of Object.entries(GROUPS)) if (list.some(n => n.toLowerCase() === name.toLowerCase())) return k;
  return 'Experimental Projects';
}

export async function loadRepos() {
  try {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(`https://api.github.com/users/${GH_USER}/repos?per_page=100&sort=updated`, { signal: ctl.signal });
    clearTimeout(to);
    if (!r.ok) throw new Error('GitHub ' + r.status);
    const data = await r.json();
    const list = data.filter(d => !d.fork).map(d => ({
      name: d.name, language: d.language || '', updated: (d.pushed_at || d.updated_at || '').slice(0, 10), stars: d.stargazers_count,
      description: d.description || '', topics: d.topics || [], url: d.html_url, homepage: d.homepage || HOMEPAGES[d.name] || '',
    }));
    return { list, live: true };
  } catch (e) {
    return { list: SNAPSHOT.map(r => ({ ...r, homepage: HOMEPAGES[r.name] || '' })), live: false };
  }
}
