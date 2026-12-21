// Regenerate all static heads during predev and prebuild. The home and city views
// share markup. The VR page keeps its own A-Frame body and styles.
import { readFile, writeFile } from 'node:fs/promises';
import { cityMeta, citySchema } from '../src/seo.js';
const root = new URL('../', import.meta.url);
const read = (file) => readFile(new URL(file, root), 'utf8');
const write = async (file, html) => {
  const current = await read(file).catch((e) => {
    if (e.code !== 'ENOENT') throw e;
  });
  if (current !== html) await writeFile(new URL(file, root), html);
};
const site = '%SITE_URL%/';
const image = site + 'og-image.jpg';
const imageAlt =
  'Gitropolis in Midnight mode, with a green contribution tower above the 3D skyline and a GitHub username field.';
const author = { '@type': 'Person', name: 'Moksh Sharma', url: 'https://github.com/MokshSharma2006' };
const home = {
  title: 'Gitropolis – 3D GitHub Contribution Visualizer',
  description:
    'Turn your GitHub contribution graph into a 3D city. Fly from the runway to your tower, explore weekly activity, compare profiles and save your skyline.',
  keywords:
    'Gitropolis, GitHub contribution visualizer, GitHub contributions 3D, GitHub commit visualizer, GitHub profile visualizer, GitHub contribution graph 3D city, 3D city of GitHub contributions, GitHub tower, WebGL city, Babylon.js, developer portfolio tool, GitHub stats, GitHub skyline generator, GitHub profile comparison',
  robots: 'index, follow, max-image-preview:large, max-snippet:-1',
};
const vr = {
  title: 'Gitropolis VR – Fly Through Your GitHub City in WebXR',
  description:
    'Fly through a 3D city to your GitHub contribution tower. Look around on desktop or mobile, or explore in a WebXR headset with Gitropolis VR.',
  keywords:
    'Gitropolis VR, GitHub VR visualizer, WebXR city, A-Frame WebXR, GitHub contributions VR, VR flight through a city, WebXR demo, Quest browser',
  robots: home.robots,
};
const siteSchema = {
  '@type': 'WebSite',
  '@id': site + '#website',
  name: 'Gitropolis',
  url: site,
  inLanguage: 'en',
  author,
  description: home.description,
};
function schema(meta, url) {
  if (meta === cityMeta) return citySchema(url);
  const isVR = meta === vr;
  const app = {
    '@type': 'WebApplication',
    '@id': url + '#app',
    url,
    name: isVR ? 'Gitropolis VR' : 'Gitropolis',
    description: meta.description,
    image,
    inLanguage: 'en',
    author,
    isAccessibleForFree: true,
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Any',
    browserRequirements: isVR
      ? 'JavaScript and WebGL 2. WebXR is optional.'
      : 'JavaScript. WebGL 2 is required for 3D.',
    isPartOf: { '@id': site + '#website' },
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    sameAs: ['https://github.com/MokshSharma2006/Gitropolis'],
  };
  const graph = [siteSchema, app];
  if (isVR)
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Gitropolis', item: site },
        { '@type': 'ListItem', position: 2, name: 'VR mode', item: url },
      ],
    });
  return { '@context': 'https://schema.org', '@graph': graph };
}
const loader = await read('public/gtm-init.js');
const container = loader.match(/'dataLayer', '(GTM-[A-Z0-9]+)'/)[1];
const escape = (value) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const tags = (group, attr = 'name') =>
  Object.entries(group)
    .map(([k, v]) => '    <meta ' + attr + '="' + k + '" content="' + escape(v) + '" />')
    .join('\n');

function page(meta, path, source) {
  const url = site + path;
  const { title, description, keywords, robots } = meta;
  const lines = [
    '<!-- Gitropolis SEO start -->',
    '    <meta charset="utf-8" />',
    '    <script async src="/gtm-init.js"></script>',
    '    <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />',
    '    <title>' + escape(title) + '</title>',
    tags({
      description,
      keywords,
      author: author.name,
      language: 'English',
      robots,
      'theme-color': '#060a14',
      'color-scheme': 'dark',
    }),
    '    <link rel="canonical" href="' + url + '" />',
    ...['en', 'x-default'].map(
      (lang) => '    <link rel="alternate" hreflang="' + lang + '" href="' + url + '" />',
    ),
    tags(
      {
        'og:type': 'website',
        'og:site_name': 'Gitropolis',
        'og:locale': 'en_US',
        'og:title': title,
        'og:description': description,
        'og:url': url,
        'og:image': image,
        'og:image:type': 'image/jpeg',
        'og:image:width': '1200',
        'og:image:height': '630',
        'og:image:alt': imageAlt,
      },
      'property',
    ),
    tags({
      'twitter:card': 'summary_large_image',
      'twitter:title': title,
      'twitter:description': description,
      'twitter:image': image,
      'twitter:image:alt': imageAlt,
    }),
    '    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />',
    '    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
    '    <link rel="manifest" href="/site.webmanifest" />',
    '    <script id="page-schema" type="application/ld+json">',
    JSON.stringify(schema(meta, url), null, 2).replaceAll('<', '\\u003c').replace(/^/gm, '      '),
    '    </script>',
    '    <!-- Gitropolis SEO end -->',
  ];
  const block = /<!-- Gitropolis SEO start -->[\s\S]*?<!-- Gitropolis SEO end -->/;
  const fallback = /<!-- Google Tag Manager -->\s*<noscript>[\s\S]*?<\/noscript>/;
  if (!block.test(source) || !fallback.test(source)) throw new Error('Missing metadata markers for ' + url);
  const iframe =
    '<!-- Google Tag Manager -->\n    <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=' +
    container +
    '" height="0" width="0" style="display:none;visibility:hidden" title="Google Tag Manager"></iframe></noscript>';
  return source.replace(block, () => lines.join('\n')).replace(fallback, () => iframe);
}
const landing = await read('index.html');
const headset = await read('vr/index.html');
await write('index.html', page(home, '', landing));
await write('city/index.html', page(cityMeta, 'city/', landing));
await write('vr/index.html', page(vr, 'vr/', headset));
