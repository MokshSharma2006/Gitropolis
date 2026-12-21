import { readFileSync } from 'node:fs';
import { it, expect } from 'vitest';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const loader = read('public/gtm-init.js');
const container = loader.match(/GTM-[A-Z0-9]+/)[0];

it.each(['', 'city/', 'vr/'])(
  'publishes one loader, matching fallback and route metadata for /%s',
  (path) => {
    const html = read(path + 'index.html');
    expect(html.match(/src="\/gtm-init.js"/g)).toHaveLength(1);
    expect(html.match(/www\.googletagmanager\.com\/ns\.html/g)).toHaveLength(1);
    expect(html).toContain('ns.html?id=' + container + '"');
    const base = '%SITE_URL%/' + path;
    expect(html).toContain('rel="canonical" href="' + base + '"');
    expect(html).toContain('property="og:url" content="' + base + '"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    for (const name of ['keywords', 'description', 'robots']) {
      expect(html.split('name="' + name + '" content="')).toHaveLength(2);
    }
    expect(html.includes('name="robots" content="noindex, follow"')).toBe(path === 'city/');
    const json = JSON.parse(html.match(/type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const nodes = json['@graph'] || [json];
    expect(nodes.some((node) => node.url === base)).toBe(true);
  },
);

it('allows the GTM script and iframe while keeping executable inline scripts disabled', () => {
  const policy = JSON.parse(read('vercel.json')).headers[0].headers.find(
    (h) => h.key === 'Content-Security-Policy',
  ).value;
  const directives = policy.split(';').map((r) => r.trim());
  for (const name of ['script-src', 'frame-src']) {
    const directive = directives.find((line) => line.startsWith(name + ' '));
    expect(directive).toContain('https://www.googletagmanager.com');
    expect(directive).not.toContain('unsafe-inline');
  }
});
