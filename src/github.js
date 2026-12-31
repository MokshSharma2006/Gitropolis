// GitHub data layer.
//  1. Preferred: our own /api/github function (Vercel). It keeps the GitHub token on the server and caches results.
//  2. Fallback, if that function is unreachable (for example plain `vite` dev): the browser asks GitHub directly.
//     - Profile:   https://api.github.com/users/:login
//     - Calendar:  https://github-contributions-api.jogruber.de/v4/:login?y=last

const USERNAME_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export class GhError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // 'invalid' | 'not-found' | 'rate-limit' | 'network'
  }
}

/** Accepts "torvalds", "@torvalds" or "https://github.com/torvalds" and returns "torvalds". */
export function parseUsername(raw) {
  let value = String(raw || '').trim();

  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);

      if (!['github.com', 'www.github.com']
        .includes(url.hostname)) return '';

      const parts = url.pathname.split('/').filter(Boolean);

      if (parts.length !== 1) return '';

      value = parts[0];
    } catch {
      return '';
    }
  } else {
    value = value.replace(/^@/, '');
  }

  return isValidUsername(value) ? value : '';
}

export const isValidUsername = (v) => USERNAME_RE.test(v);

async function getJson(url, signal) {
  let res;
  try {
    res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new GhError('network', 'Could not reach GitHub. Check your connection and try again.');
  }
  return res;
}

export async function fetchProfile(login, signal) {
  const res = await getJson(`https://api.github.com/users/${encodeURIComponent(login)}`, signal);
  if (res.status === 404) throw new GhError('not-found', `No GitHub user called @${login}.`);
  if (res.status === 403 || res.status === 429) {
    // Unauthenticated API limit reached. The tower can still be built without the avatar.
    return {
      login,
      name: login,
      avatar: `https://github.com/${login}.png?size=120`,
      url: `https://github.com/${login}`,
      followers: null,
      following: null,
      repos: null,
    };
  }
  if (!res.ok) throw new GhError('network', 'GitHub did not answer. Try again in a moment.');
  const j = await res.json();
  return {
    login: j.login,
    name: j.name || j.login,
    avatar: j.avatar_url ? `${j.avatar_url}${j.avatar_url.includes('?') ? '&' : '?'}s=120` : '',
    url: j.html_url || `https://github.com/${j.login}`,
    followers: j.followers ?? null,
    following: j.following ?? null,
    repos: j.public_repos ?? null,
  };
}

export async function fetchContributions(login, signal) {
  const res = await getJson(
    `https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(login)}?y=last`,
    signal,
  );
  if (res.status === 404) throw new GhError('not-found', `No contribution data for @${login}.`);
  if (!res.ok) throw new GhError('network', 'The contribution service is busy. Try again in a moment.');
  const j = await res.json();
  const days = (j.contributions || [])
    .slice()
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({ date: d.date, count: d.count | 0, level: d.level | 0 }));
  if (!days.length) throw new GhError('not-found', `No public contributions found for @${login}.`);
  return days;
}

/** Look up a developer: server function first, direct browser calls as a fallback. */
export async function fetchDeveloper(login, signal) {
  signal ??= AbortSignal.timeout(18000);
  try {
    const res = await fetch(`/api/github?u=${encodeURIComponent(login)}`, {
      signal,
      headers: { Accept: 'application/json' },
    });
    const type = res.headers.get('content-type') || '';
    if (type.includes('application/json')) {
      const j = await res.json();
      if (res.ok && j.profile && Array.isArray(j.days) && j.days.length)
        return { profile: j.profile, days: j.days, source: j.source || 'server' };
      if (res.status === 404)
        throw new GhError('not-found', j.message || `No GitHub user called @${login}.`);
      if (res.status === 400)
        throw new GhError('invalid', j.message || 'That does not look like a GitHub username.');
    }
  } catch (err) {
    if (err instanceof GhError || err?.name === 'AbortError') throw err;
    // Network trouble or no function available: fall through to the direct calls.
  }
  const [profile, days] = await Promise.all([
    fetchProfile(login, signal),
    fetchContributions(login, signal),
  ]);
  return { profile, days, source: 'direct' };
}

/** Deterministic, clearly-labelled sample data, used only if the visitor chooses "demo data". */
export function demoContributions(login) {
  let s = 0;
  for (const c of login) s = (Math.imul(s, 31) + c.charCodeAt(0)) >>> 0;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  const days = [];
  const end = new Date();
  for (let i = 364; i >= 0; i--) {
    const d = new Date(end);
    d.setUTCDate(end.getUTCDate() - i);
    const wd = d.getUTCDay();
    const base = wd === 0 || wd === 6 ? 0.25 : 0.7;
    const count = rnd() < base ? Math.floor(rnd() * rnd() * 22) : 0;
    days.push({ date: d.toISOString().slice(0, 10), count, level: 0 });
  }
  return days;
}

/** Turn a day list into the numbers the city and the HUD need. */
export function summarize(days) {
  let total = 0;
  let active = 0;
  let best = 0;
  let run = 0;
  let peak = { date: '', count: 0 };
  for (const d of days) {
    total += d.count;
    if (d.count > 0) {
      active++;
      run++;
      if (run > best) best = run;
    } else run = 0;
    if (d.count > peak.count) peak = { date: d.date, count: d.count };
  }
  // Current streak counts back from the most recent day (today may still be empty).
  let current = 0;
  let k = days.length - 1;
  const today = new Date().toISOString().slice(0, 10);

  if (
    k >= 0 &&
    days[k].date === today &&
    days[k].count === 0
  ) {
    k--;
  }
  for (; k >= 0 && days[k].count > 0; k--) current++;

  // Same Sunday-start weeks as the heatmap, so floors and graph columns line up.
  const offset = days.length ? new Date(`${days[0].date}T00:00:00`).getDay() : 0;
  const weeks = Array(Math.ceil((days.length + offset) / 7)).fill(0);
  days.forEach((d, i) => {
    weeks[Math.floor((i + offset) / 7)] += d.count;
  });
  return { total, active, bestStreak: best, currentStreak: current, peak, weeks, dayCount: days.length };
}
