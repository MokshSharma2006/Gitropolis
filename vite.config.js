import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Resolve the public URL used for canonical tags, Open Graph, sitemap and robots.txt.
// Priority: SITE_URL (set it in Vercel -> Settings -> Environment Variables for a custom domain),
// then Vercel's production URL, then a placeholder you can search and replace.
const siteUrl = (
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'https://www.gitropolis.me')
).replace(/\/$/, '');

// Serves /api/github in `npm run dev` and `npm run preview`, using the same code Vercel runs.
const devApi = () => {
  // Note: the hook must not return anything, or Vite treats the return value as a post-middleware callback.
  const mount = (server) => {
    for (const route of ['github', 'repos'])
      server.middlewares.use('/api/' + route, async (req, res) => {
        try {
          const { default: handler } =
            route === 'github' ? await import('./api/github.js') : await import('./api/repos.js');
          const url = new URL(req.url, 'http://localhost');
          await handler(
            { method: req.method, query: Object.fromEntries(url.searchParams) },
            {
              setHeader: (k, v) => res.setHeader(k, v),
              status(code) {
                res.statusCode = code;
                return this;
              },
              json(obj) {
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(obj));
              },
            },
          );
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'server', message: String(err.message || err) }));
        }
      });
  };
  return { name: 'gitropolis-dev-api', configureServer: mount, configurePreviewServer: mount };
};

// Inject analytics only into the built HTML, never into checked-in templates.
function productionTags() {
  return {
    name: 'gitropolis-production-tags',
    apply: 'build',
    transformIndexHtml() {
      const id = process.env.GTM_CONTAINER_ID?.trim();
      if (process.env.VERCEL_ENV !== 'production' || !id) return [];
      if (!/^GTM-[A-Z0-9]+$/.test(id)) {
        console.warn('Invalid GTM_CONTAINER_ID. Analytics disabled.');
        return [];
      }
      return [
        { tag: 'script', attrs: { async: true, src: '/gtm-init.js', 'data-gtm-id': id }, injectTo: 'head' },
        {
          tag: 'noscript',
          children: [{
            tag: 'iframe', attrs: {
              src: 'https://www.googletagmanager.com/ns.html?id=' + id,
              height: '0', width: '0', style: 'display:none;visibility:hidden', title: 'Google Tag Manager',
            }
          }],
          injectTo: 'body-prepend',
        },
      ];
    },
  };
}

const seoFiles = () => ({
  name: 'gitropolis-seo',
  transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%SITE_URL%', siteUrl) },
  generateBundle() {
    const today = new Date().toISOString().slice(0, 10);
    this.emitFile({
      type: 'asset',
      fileName: 'sitemap.xml',
      source: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${siteUrl}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
  <url><loc>${siteUrl}/vr/</loc><lastmod>${today}</lastmod><priority>0.6</priority></url>
</urlset>
`,
    });
    this.emitFile({
      type: 'asset',
      fileName: 'robots.txt',
      source: `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${siteUrl}/sitemap.xml\n`,
    });
    this.emitFile({
      type: 'asset',
      fileName: 'llms.txt',
      source: `# Gitropolis

> Gitropolis is an interactive 3D GitHub contribution visualization platform that transforms developer activity into a virtual city.

## Main Pages

- [Homepage](${siteUrl}/): Search for a GitHub developer.
- [City Explorer](${siteUrl}/city/): Explore developer skylines and contribution analytics.
- [Virtual Reality](${siteUrl}/vr/): Experience the city using WebXR.

## Features

- Interactive 3D developer towers.
- Cinematic aircraft navigation.
- GitHub contribution analytics.
- Developer profile comparison.
- Customizable city themes.
- Contribution heatmaps and activity timelines.

## Documentation

- [GitHub Repository](https://github.com/MokshSharma2006/Gitropolis): Source code and documentation.
- [Sitemap](${siteUrl}/sitemap.xml): Public website pages.
- [Robots](${siteUrl}/robots.txt): Crawler directives.

## Usage

Enter a public GitHub username to visualize contribution activity.
No installation or authentication is required.

Gitropolis is an independent project and is not affiliated with GitHub, Inc.
`,
    });
  },
});

export default defineConfig({

    export default defineConfig({
      plugins: [devApi(), seoFiles(), productionTags()],
      build: {
        target: 'es2022',
        sourcemap: false,
        chunkSizeWarningLimit: 700,
        rollupOptions: {
          input: {
            main: resolve(import.meta.dirname, 'index.html'),
            city: resolve(import.meta.dirname, 'city/index.html'),
            vr: resolve(import.meta.dirname, 'vr/index.html'),
          },
        },
      },
    });
