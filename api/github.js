// GET /api/github?u=<username>  ->  { profile, days, source }
// The token (if any) only ever lives in this function's environment, never in the browser.
import { fetchUser, UpstreamError } from './_github.js';

const USERNAME_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export default async function handler(req, res) {
  const login = String(req.query?.u ?? '').trim();
  if (!USERNAME_RE.test(login)) {
    res.status(400).json({ error: 'invalid', message: 'That does not look like a GitHub username.' });
    return;
  }
  try {
    const data = await fetchUser(login, process.env.GITHUB_TOKEN);
    // Cache at Vercel's edge: repeat lookups of the same user do not touch GitHub.
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.status(200).json(data);
  } catch (err) {
    const status = err instanceof UpstreamError ? err.status : 502;
    res.setHeader('Cache-Control', 'no-store');
    res.status(status).json({ error: err.code || 'upstream', message: err.message || 'GitHub did not answer.' });
  }
}
