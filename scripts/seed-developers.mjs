// Builds src/data/sample-developers.json: real public developers whose towers are placed in the city.
// Run:  npm run seed          (uses GitHub's public contribution calendars, no token needed)
// Add or remove logins in LOGINS below. Be polite: it waits between requests.
import { rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { parseCalendar } from '../api/_github.js';

const LOGINS = [
  'torvalds', 'gaearon', 'sindresorhus', 'yyx990803', 'tj', 'addyosmani', 'paulirish', 'kentcdodds', 'mrdoob', 'antirez',
  'defunkt', 'mojombo', 'JakeWharton', 'jessfraz', 'bradfitz', 'rich-harris', 'sebmarkbage', 'dhh', 'fabpot', 'taylorotwell',
  'evanw', 'mitchellh', 'tpope', 'junegunn', 'BurntSushi', 'dtolnay', 'gvanrossum', 'jashkenas', 'getify', 'karpathy',
  'ggerganov', 'wesbos', 'bvaughn', 'ThomasCrevoisier', 'egoist', 'developit', 'lukeed', 'nzakas', 'feross', 'substack',
];

async function total(login) {
  const res = await fetch(`https://github.com/users/${login}/contributions`, {
    headers: { 'User-Agent': 'gitropolis-seed' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`${login}: HTTP ${res.status}`);
  const days = parseCalendar(await res.text());
  // GitHub returns a year, sometimes with extra days to align the first week.
  if (days.length < 365 || days.length > 372 ||
      days.some(d => !Number.isSafeInteger(d.count) || d.count < 0)) {
    throw new Error(`${login}: invalid or incomplete calendar`);
  }
  const sum = days.reduce((n, d) => n + d.count, 0);
  if (!Number.isSafeInteger(sum)) throw new Error(`${login}: invalid total`);
  return sum;
}

async function refresh() {
  if (!LOGINS.length || new Set(LOGINS.map(x => x.toLowerCase())).size !== LOGINS.length) {
    throw new Error('Empty or duplicate developer list');
  }
  const developers = [];
  for (const login of LOGINS) {
    if (developers.length) await new Promise(resolve => setTimeout(resolve, 700));
    const count = await total(login);
    developers.push({ login, total: count });
    console.log(login.padEnd(18), count);
  }
  if (!developers.some(d => d.total > 0)) throw new Error('All totals are zero');
  const file = new URL('../src/data/sample-developers.json', import.meta.url);
  const temp = new URL(`./.developers-${randomUUID()}.tmp`, file);
  const data = { updated: new Date().toISOString().slice(0, 10), developers };
  try {
    await writeFile(temp, JSON.stringify(data, null, 1) + '\n', { flag: 'wx' });
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }
  console.log(`Wrote ${developers.length} developers`);
}

refresh().catch(error => {
  console.error('Developer refresh failed. Previous dataset preserved.', error.message);
  process.exitCode = 1;
});
