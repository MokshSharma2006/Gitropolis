import { describe, it, expect, vi, afterEach } from 'vitest';
import { names, sample, snapshot, levels, milestones } from '../src/studio.js';
import { parseCalendar } from '../api/_github.js';
import github from '../api/github.js';
import repos from '../api/repos.js';

describe('Comparison and history', () => {
  it('accepts two different handles and rejects duplicates and invalid input', () => {
    expect(names(['@Nova', 'https://github.com/Orion'])).toEqual(['Nova', 'Orion']);
    expect(() => names(['@Nova', 'nova'])).toThrow(/different/);
    expect(() => names(['bad name'])).toThrow();
  });
  it('keeps 365 unique demo dates, marks samples, and varies the two towers', () => {
    const a = snapshot(sample('Nova')),
      b = snapshot(sample('Orion'));
    expect(a.demo).toBe(true);
    expect(new Set(a.days.map((d) => d.date)).size).toBe(365);
    expect(a.total).toBeGreaterThan(b.total);
  });
  it('keeps the same scale as the timeline moves', () => {
    const all = snapshot(sample('Nova')),
      early = snapshot(all, 35);
    expect(early.dayCount).toBe(35);
    expect(early.fullHeight).toBe(all.fullHeight);
    expect(early.height).toBeLessThan(all.height);
    expect(all.days).toHaveLength(365);
  });
  it('handles empty activity and uses all four positive intensities', () => {
    expect(levels([{ count: 0 }])).toEqual([0]);
    expect(levels([0, 1, 2, 3, 4].map((count) => ({ count })))).toEqual([0, 1, 2, 3, 4]);
  });
  it('only awards milestones when the thresholds are reached', () => {
    expect(milestones({ active: 99, bestStreak: 6, total: 999 })).toEqual([]);
    expect(milestones({ active: 100, bestStreak: 7, total: 1000 })).toHaveLength(3);
  });
  it('rejects gapped calendars and reads comma-separated counts', () => {
    const day = (n) =>
      `<td data-date="2026-02-0${n}" id="contribution-day-component-0-${n}" data-level="4"></td><tool-tip for="contribution-day-component-0-${n}">1,050 contributions on February ${n}.</tool-tip>`;
    expect(parseCalendar(day(1) + day(3))).toEqual([]);
    expect(parseCalendar(day(2) + day(1))[0]).toEqual({ count: 1050, date: '2026-02-01', level: 4 });
  });
});

function response() {
  return {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(n) {
      this.code = n;
      return this;
    },
    json(data) {
      this.data = data;
    },
  };
}
describe('Public data routes', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('rejects invalid names and write requests before contacting GitHub', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    for (const route of [github, repos]) {
      const res = response();
      await route({ method: 'GET', query: { u: 'bad name' } }, res);
      expect(res.code).toBe(400);
      await route({ method: 'POST', query: { u: 'Nova' } }, res);
      expect(res.code).toBe(405);
    }
    expect(fetch).not.toHaveBeenCalled();
  });
  it('keeps only public repository fields', async () => {
    vi.stubGlobal('fetch', async () =>
      Response.json([
        { private: true, name: 'private' },
        { private: false, name: 'example', language: 'Go', stargazers_count: 3, forks_count: 1, owner: {} },
      ]),
    );
    const res = response();
    await repos({ method: 'GET', query: { u: 'Nova' } }, res);
    expect(res.data.repos).toEqual([{ name: 'example', language: 'Go', stars: 3, forks: 1 }]);
  });
  it('does not cache an upstream failure', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 429 }));
    const res = response();
    await repos({ method: 'GET', query: { u: 'Nova' } }, res);
    expect(res.code).toBe(502);
    expect(res.headers['Cache-Control']).toBe('no-store');
  });
});
