// Builds src/data/sample-developers.json: real public developers whose towers are placed in the city.
// Run:  npm run seed          (uses GitHub's public contribution calendars, no token needed)
// Add or remove logins in LOGINS below. Be polite: it waits between requests.
import { writeFile } from 'node:fs/promises';

const LOGINS = [
  'torvalds', 'gaearon', 'sindresorhus', 'yyx990803', 'tj', 'addyosmani', 'paulirish', 'kentcdodds', 'mrdoob', 'antirez',
  'defunkt', 'mojombo', 'JakeWharton', 'jessfraz', 'bradfitz', 'rich-harris', 'sebmarkbage', 'dhh', 'fabpot', 'taylorotwell',
  'evanw', 'mitchellh', 'tpope', 'junegunn', 'BurntSushi', 'dtolnay', 'gvanrossum', 'jashkenas', 'getify', 'karpathy',
  'ggerganov', 'wesbos', 'bvaughn', 'ThomasCrevoisier', 'egoist', 'developit', 'lukeed', 'nzakas', 'feross', 'substack',
];

const decode = (s) => s.replace(/&amp;/g, '&');

async function total(login) {
  const res = await fetch(`https://github.com/users/${login}/contributions`, { headers: { 'User-Agent': 'gitropolis-seed' } });
  if (!res.ok) throw new Error(`${login}: HTTP ${res.status}`);
  const html = decode(await res.text());
  let sum = 0;
  let days = 0;
  for (const m of html.matchAll(/<tool-tip[^>]*>(\d+) contributions? on [^<]*<\/tool-tip>/g)) { sum += Number(m[1]); days++; }
  if (!days) throw new Error(`${login}: no calendar found`);
  return sum;
}

const out = [];
for (const login of LOGINS) {
  try {
    const t = await total(login);
    out.push({ login, total: t });
    console.log(login.padEnd(18), t);
  } catch (err) {
    console.warn('skip', err.message);
  }
  await new Promise((r) => setTimeout(r, 700));
}
await writeFile(new URL('../src/data/sample-developers.json', import.meta.url), JSON.stringify({ updated: new Date().toISOString().slice(0, 10), developers: out }, null, 1) + '\n');
console.log(`wrote ${out.length} developers`);
