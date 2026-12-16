import { describe, it, expect } from 'vitest';
import { parseUsername, isValidUsername, summarize } from '../src/github.js';
import { heightFor } from '../src/scene/config.js';
import { parseCalendar } from '../api/_github.js';
import { createTraffic, signalState } from '../src/scene/traffic-sim.js';

describe('usernames', () => {
  it('accepts a name, an @name and a profile link', () => {
    expect(parseUsername('torvalds')).toBe('torvalds');
    expect(parseUsername(' @torvalds ')).toBe('torvalds');
    expect(parseUsername('https://github.com/torvalds?tab=repositories')).toBe('torvalds');
  });
  it('rejects names GitHub would not allow', () => {
    for (const bad of ['', '-a', 'a--b', 'a'.repeat(40), 'has space', 'a_b']) expect(isValidUsername(bad)).toBe(false);
    for (const ok of ['a', 'MokshSharma2006', 'a-b-c', 'a'.repeat(39)]) expect(isValidUsername(ok)).toBe(true);
  });
});

describe('tower height', () => {
  it('rises with every extra contribution, with no ties at the top', () => {
    let last = -1;
    for (const t of [0, 1, 10, 100, 1000, 5000, 7700, 8152, 21183, 100000]) {
      const h = heightFor(t);
      expect(h).toBeGreaterThanOrEqual(last);
      last = h;
    }
    expect(heightFor(8152)).toBeLessThan(heightFor(21183));
  });
  it('keeps the documented scale and stays within bounds', () => {
    expect(heightFor(0)).toBe(9);
    expect(Math.round(heightFor(100))).toBe(19);
    expect(Math.round(heightFor(1000))).toBe(62);
    expect(heightFor(1e9)).toBeLessThanOrEqual(200);
  });
});

describe('summarize', () => {
  const day = (date, count) => ({ date, count, level: 0 });
  it('groups days into Sunday-start weeks, like the heatmap', () => {
    // 2026-01-07 is a Wednesday: the first week has only four days (Wed to Sat).
    const days = ['07', '08', '09', '10', '11', '12', '13', '14'].map((d, i) => day(`2026-01-${d}`, i + 1));
    const s = summarize(days);
    expect(s.weeks).toEqual([1 + 2 + 3 + 4, 5 + 6 + 7 + 8]);
    expect(s.total).toBe(36);
  });
  it('counts streaks and the busiest day', () => {
    const s = summarize([day('2026-01-04', 0), day('2026-01-05', 2), day('2026-01-06', 5), day('2026-01-07', 0), day('2026-01-08', 1)]);
    expect(s.bestStreak).toBe(2);
    expect(s.peak).toEqual({ date: '2026-01-06', count: 5 });
    expect(s.active).toBe(3);
  });
});

describe('public calendar parser', () => {
  const cell = (n, date, count) => `<td data-date="${date}" id="contribution-day-component-0-${n}" data-level="1"></td><tool-tip for="contribution-day-component-0-${n}">${count} contributions on ${date}.</tool-tip>`;
  it('reads dates and counts', () => {
    const days = parseCalendar(cell(0, '2026-01-01', 3) + cell(1, '2026-01-02', 0).replace('0 contributions', 'No contributions'));
    expect(days.map((d) => d.count)).toEqual([3, 0]);
  });
  it('refuses a calendar it could not read properly instead of drawing zeros', () => {
    expect(parseCalendar('<td data-date="2026-01-01" id="contribution-day-component-0-0" data-level="0"></td>')).toEqual([]);
  });
});

describe('traffic', () => {
  it('keeps cars apart and obeys the signals', () => {
    const t = createTraffic(21, { perLane: 6 });
    for (let i = 0; i < 600; i++) t.step(1 / 30, 40 + i / 30);
    const lanes = new Map();
    for (const c of t.cars) (lanes.get(c.lane) ?? lanes.set(c.lane, []).get(c.lane)).push(c);
    for (const list of lanes.values()) {
      list.sort((a, b) => a.q - b.q);
      for (let i = 0; i < list.length - 1; i++) expect(list[i + 1].q - list[i].q - (list[i].len + list[i + 1].len) / 2).toBeGreaterThan(-0.5);
    }
    expect([0, 1, 2]).toContain(signalState(0, 5));
    expect(signalState(0, 5)).not.toBe(signalState(1, 5)); // never green both ways
  });
});
