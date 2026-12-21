// GET /api/github?u=<username>  ->  { profile, days, source }
// The token (if any) only ever lives in this function's environment, never in the browser.
import { fetchUser, UpstreamError } from './_github.js';

const USERNAME_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.status(405).json({ error: 'method', message: 'Use GET.' });
    return;
  }
  // Lower-case so Torvalds and torvalds share one cache entry (GitHub names are case-insensitive).
  const login = String(req.query?.u ?? '')
    .trim()
    .toLowerCase();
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
    const known = err instanceof UpstreamError;
    if (!known) console.error(err); // details stay in the server log
    // Cache "no such user" briefly so repeated typos do not each cost a GitHub call.
    res.setHeader('Cache-Control', known && err.status === 404 ? 'public, s-maxage=300' : 'no-store');
    res
      .status(known ? err.status : 502)
      .json({
        error: known ? err.code : 'upstream',
        message: known ? err.message : 'GitHub did not answer.',
      });
  }
}
