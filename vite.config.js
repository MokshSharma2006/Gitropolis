import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Resolve the public URL used for canonical tags, Open Graph, sitemap and robots.txt.
// Priority: SITE_URL (set it in Vercel -> Settings -> Environment Variables for a custom domain),
// then Vercel's production URL, then a placeholder you can search and replace.
const siteUrl = (
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : 'https://gitropoliss.vercel.app')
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
          children: [{ tag: 'iframe', attrs: {
            src: 'https://www.googletagmanager.com/ns.html?id=' + id,
            height: '0', width: '0', style: 'display:none;visibility:hidden', title: 'Google Tag Manager',
          } }],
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

> Gitropolis is a free web app that turns a GitHub contribution graph into a 3D night city. Enter a public GitHub username and a plane flies you between thousands of simulated developer towers to the tower built from that user's real contributions. More contributions make a taller tower.

## Key facts
- URL: ${siteUrl}/
- Input: a public GitHub username. No login, token or install.
- Data: public GitHub contribution calendar for the last 12 months, fetched through the server, with a public browser fallback.
- Tower height: grows with total contributions (commits, pull requests, issues, reviews). The tower has one floor per week.
- The surrounding skyline is a simulated city sized like typical GitHub activity. Searched users and cached samples use real data.
- Click any tower while exploring: white-roofed towers are real sample developers, the rest are simulated.
- Pages: / (landing page), /city/ (skyline and analytics) and /vr/ (A-Frame and WebXR version).
- Use the 2D skyline on desktop or mobile. 3D and VR require WebGL 2.
- Not affiliated with GitHub, Inc.
`,
    });
  },
});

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
