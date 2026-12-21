import { it, expect } from 'vitest';
import { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

it.each(['offline', 'partial', 'malformed', 'zero', 'valid'])('refresh safety with %s data', scenario => {
  const dir = mkdtempSync(join(tmpdir(), 'gitropolis-test-'));
  try {
    for (const name of ['scripts', 'api', 'src/data']) mkdirSync(join(dir, name), {recursive: true});
    for (const file of ['scripts/seed-developers.mjs', 'api/_github.js', 'package.json']) {
      copyFileSync(new URL('../' + file, import.meta.url), join(dir, file));
    }
    const target = join(dir, 'src/data/sample-developers.json');
    const original = '{"developers":[{"login":"previous","total":50}]}';
    writeFileSync(target, original);
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
      globalThis.setTimeout = fn => fn();
      const mode = process.env.SCENARIO;
      let requests = 0;
      globalThis.fetch = async () => {
        requests++;
        if (mode === 'offline') throw Error('Offline');
        if (mode === 'partial' && requests === 2) return {ok:false, status:429};
        const html = Array.from({length: mode === 'malformed' ? 1 : 365}, (_,i) => {
          const date = new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10);
          const id = 'contribution-day-component-0-' + i;
          const count = mode === 'zero' || i ? 'No' : '1,234';
          return '<td data-date="' + date + '" id="' + id + '" data-level="0"></td><tool-tip for="' + id + '">' + count + ' contributions on ' + date + '</tool-tip>';
        }).join('');
        return {ok:true, text:async()=>html};
      };
      await import('./scripts/seed-developers.mjs');
    `], {cwd:dir, env:{...process.env, SCENARIO:scenario}, encoding:'utf8'});
    const after = readFileSync(target,'utf8');
    if (scenario === 'valid') {
      expect(result.status, result.stderr).toBe(0);
      const rows = JSON.parse(after).developers;
      expect(rows.length).toBeGreaterThan(1);
      expect(rows.every(row => row.total === 1234)).toBe(true);
    } else {
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('Previous dataset preserved');
      expect(after).toBe(original);
    }
  } finally {
    rmSync(dir, {recursive:true, force:true});
  }
});
