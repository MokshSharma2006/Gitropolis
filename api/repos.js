import { isValidUsername } from '../src/github.js';
export default async function handler(req, res) {
  const login = String(req.query?.u ?? '')
    .trim()
    .toLowerCase();
  if (!['GET', 'HEAD'].includes(req.method)) return res.status(405).json({ error: 'method' });
  if (!isValidUsername(login)) return res.status(400).json({ error: 'invalid' });
  try {
    const r = await fetch(
      'https://api.github.com/users/' + login + '/repos?type=owner&sort=pushed&per_page=8',
      {
        headers: { 'User-Agent': 'Gitropolis' },
        signal: AbortSignal.timeout(7000),
      },
    );
    if (!r.ok) throw new Error();
    const repos = (await r.json())
      .filter((x) => !x.private)
      .map((x) => ({
        name: x.name,
        language: x.language,
        stars: x.stargazers_count,
        forks: x.forks_count,
      }));
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.status(200).json({ repos });
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'repositories unavailable' });
  }
}
