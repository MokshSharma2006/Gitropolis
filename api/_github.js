// Server-side GitHub lookup shared by the Vercel function and the Vite dev server.
// With GITHUB_TOKEN set (Vercel -> Settings -> Environment Variables) it uses the GraphQL API.
// Without a token it falls back to public endpoints, so the site still works.

const GQL = `query($login:String!){ user(login:$login){
  login name avatarUrl url
  followers{ totalCount } following{ totalCount } repositories(privacy:PUBLIC){ totalCount }
  contributionsCollection{ contributionCalendar{ weeks{ contributionDays{ date contributionCount contributionLevel } } } }
} }`;

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

export class UpstreamError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

async function viaGraphQL(login, token) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'gitropolis' },
    body: JSON.stringify({ query: GQL, variables: { login } }),
  });
  if (res.status === 401) throw new UpstreamError(502, 'bad-token', 'The server GitHub token is not valid.');
  if (!res.ok) throw new UpstreamError(502, 'upstream', 'GitHub did not answer.');
  const { data, errors } = await res.json();
  if (!data?.user) {
    if (errors?.some((e) => e.type === 'NOT_FOUND') || !errors) throw new UpstreamError(404, 'not-found', `No GitHub user called @${login}.`);
    throw new UpstreamError(502, 'upstream', 'GitHub returned an error.');
  }
  const u = data.user;
  const days = u.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays).map((d) => ({
    date: d.date, count: d.contributionCount, level: LEVELS[d.contributionLevel] ?? 0,
  }));
  return {
    profile: { login: u.login, name: u.name || u.login, avatar: `${u.avatarUrl}${u.avatarUrl.includes('?') ? '&' : '?'}s=120`, url: u.url, followers: u.followers.totalCount, following: u.following.totalCount, repos: u.repositories.totalCount },
    days,
    source: 'graphql',
  };
}

/** Parse the public contribution calendar fragment that github.com serves for every profile. */
export function parseCalendar(html) {
  const text = html.replace(/&amp;/g, '&');
  const counts = new Map();
  for (const m of text.matchAll(/for="(contribution-day-component-\d+-\d+)"[^>]*>\s*(No|\d+) contributions? on/g)) {
    counts.set(m[1], m[2] === 'No' ? 0 : Number(m[2]));
  }
  const days = [];
  for (const m of text.matchAll(/data-date="([^"]+)"\s+id="(contribution-day-component-\d+-\d+)"\s+data-level="(\d)"/g)) {
    days.push({ date: m[1], count: counts.get(m[2]) ?? 0, level: Number(m[3]) });
  }
  days.sort((a, b) => (a.date < b.date ? -1 : 1));
  return days;
}

async function viaPublic(login) {
  const [cal, rest] = await Promise.all([
    fetch(`https://github.com/users/${encodeURIComponent(login)}/contributions`, { headers: { 'User-Agent': 'gitropolis' } }),
    fetch(`https://api.github.com/users/${encodeURIComponent(login)}`, { headers: { 'User-Agent': 'gitropolis', Accept: 'application/vnd.github+json' } }),
  ]);
  if (cal.status === 404 || rest.status === 404) throw new UpstreamError(404, 'not-found', `No GitHub user called @${login}.`);
  if (!cal.ok) throw new UpstreamError(502, 'upstream', 'GitHub did not answer.');
  const days = parseCalendar(await cal.text());
  if (!days.length) throw new UpstreamError(502, 'upstream', 'Could not read the contribution calendar.');
  let profile = { login, name: login, avatar: `https://github.com/${login}.png?size=120`, url: `https://github.com/${login}`, followers: null, following: null, repos: null };
  if (rest.ok) {
    const j = await rest.json();
    profile = { login: j.login, name: j.name || j.login, avatar: `${j.avatar_url}${j.avatar_url.includes('?') ? '&' : '?'}s=120`, url: j.html_url, followers: j.followers, following: j.following, repos: j.public_repos };
  }
  return { profile, days, source: 'public' };
}

export async function fetchUser(login, token) {
  return token ? viaGraphQL(login, token) : viaPublic(login);
}
