import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { themes, themeIds, themeId, stepTheme, previewPath } from '../src/themes.js';

describe('City themes', () => {
  it('keeps existing preferences and falls back for an unsupported palette', () => {
    for (const name of ['midnight', 'sunset', 'polar']) expect(themeId(name)).toBe(name);
    for (const invalid of [null, undefined, 'old', 'constructor'])
      expect(themeId(invalid)).toBe('midnight');
  });
  it('cycles through every theme in both directions, including wraparound', () => {
    for (const step of [-1, 1]) {
      let cursor = 'midnight';
      const seen = new Set();
      for (let i = 0; i < themeIds.length; i++) {
        seen.add(cursor);
        cursor = stepTheme(cursor, step);
      }
      expect(cursor).toBe('midnight');
      expect(seen).toEqual(new Set(themeIds));
    }
  });
  it('has complete colours and a different WebP city render for each option', () => {
    const previews = new Set();
    expect(themeIds).toHaveLength(8);
    for (const id of themeIds) {
      const p = themes[id];
      expect(p.name.length).toBeGreaterThan(0);
      for (const key of ['zenith', 'mid', 'edge', 'glow', 'windows'])
        expect(p[key]).toMatch(/^#[a-f0-9]{6}$/i);
      const file = readFileSync(new URL('../public' + previewPath(id), import.meta.url));
      expect(file.toString('ascii', 8, 12)).toBe('WEBP');
      previews.add(file.toString('base64'));
    }
    expect(previews.size).toBe(themeIds.length);
  });
});
