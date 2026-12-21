import { summarize, demoContributions, isValidUsername, parseUsername } from './github.js';
import { heightFor } from './scene/config.js';
export function names(raw) {
  const out = raw.map(parseUsername);
  if (!out.every(isValidUsername)) throw new Error('Enter a GitHub username, @handle or profile URL.');
  if (out.length === 2 && out[0].toLowerCase() === out[1].toLowerCase())
    throw new Error('Choose two different profiles.');
  return out;
}
export function sample(login) {
  const days = demoContributions(login);
  if (login === 'Orion') for (const day of days) day.count = Math.floor(day.count * 0.45);
  return { profile: { login, name: login, repos: 5 }, days, demo: true, source: 'sample' };
}
export function snapshot(person, n = person.days.length) {
  const days = person.days.slice(0, n),
    stats = summarize(days);
  const fullHeight =
    person.fullHeight ?? heightFor(n === person.days.length ? stats.total : summarize(person.days).total);
  return { ...person, ...stats, days, fullHeight, height: Math.round(heightFor(stats.total)) };
}
export function levels(days) {
  const nonZero = days
    .map((d) => d.count)
    .filter(Boolean)
    .sort((a, b) => a - b);
  const limits = [0.25, 0.5, 0.75].map((q) => nonZero[Math.floor((nonZero.length - 1) * q)]);
  return days.map((d) => (d.count ? 1 + limits.filter((x) => d.count > x).length : 0));
}
export function milestones(s) {
  return [
    s.active >= 100 ? '100 active days' : '',
    s.bestStreak >= 7 ? 'Week streak' : '',
    s.total >= 1000 ? '1K contributions' : '',
  ].filter(Boolean);
}
