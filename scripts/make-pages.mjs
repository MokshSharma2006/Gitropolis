#!/usr/bin/env node
// Generates index.html (the landing page, with the guide) and city/index.html (the city view, no guide) from one shell.
// Runs automatically before every build (npm run build) and by hand with: npm run pages
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = '%SITE_URL%'; // replaced with the real domain by vite.config.js at build time

const FAQ = [
 [
  "What is Gitropolis?",
  "A free 3D GitHub contribution visualizer. It turns the last twelve months of a public contribution graph into a skyscraper and flies you to it through a night city."
 ],
 [
  "How is my tower's height calculated?",
  "Height grows with your total contributions over the last 12 months, using the same formula for every tower in the city. Your tower also has one lit floor per week, and brighter greens mark busier weeks. Height measures activity, not skill or code quality."
 ],
 [
  "Are the other buildings real GitHub users?",
  "Mostly no. About three dozen towers with bright white roofs are real public developers whose contribution totals are cached, and you can click them to inspect them. The rest of the skyline is simulated and sized like typical GitHub activity."
 ],
 [
  "Does it count commits or contributions?",
  "It uses the contribution total shown on a GitHub profile, which includes commits, pull requests, issues and code reviews. Private contributions appear only if the user shows them on their profile."
 ],
 [
  "Do I need to log in or share a token?",
  "No. Gitropolis reads public data. There is no account, no login and no access token on your side. The site's own GitHub token, if one is configured, stays on the server. Normally your browser only talks to this site. If its server function is unavailable, your browser may ask GitHub and a public contribution-graph mirror directly, and those services can then see your IP address and the username."
 ],
 [
  "Can I explore the city myself?",
  "Yes. Choose Explore the city, then drag to rotate, scroll or pinch to zoom, and click any tower to inspect it. Arrow keys and the plus and minus keys work too."
 ],
 [
  "Is there a VR mode?",
  "Yes. The VR page builds the same city with A-Frame and WebXR. Enter a username, then press the headset button to ride the flight in VR. It also works on phones and desktops without a headset."
 ],
 [
  "Is the city a real city?",
  "It is built like one: streets with lane markings and crosswalks, pavements with people walking, parks and trees, street lamps, traffic signals, and cars that follow each other and stop at red lights. The towers are the data layer, sized by GitHub contributions. It is not a map of any real place."
 ],
 [
  "Where does the data come from?",
  "A small server function reads the public contribution calendar and profile from GitHub and caches each lookup for an hour. If you add a GitHub token on the server it uses the GraphQL API instead. The username goes to this site's server. Only if that is unavailable does your browser ask GitHub, and a public contribution-graph mirror, directly."
 ],
 [
  "Can a sample developer be removed?",
  "Yes. Open an issue on the project's GitHub repository and the tower will be removed."
 ],
 [
  "Does it work on phones?",
  "Yes. Phones get a lighter city with fewer buildings and simpler effects, and the page honours the reduced motion setting on your device."
 ]
];

const faqHtml = () => FAQ.map(([q, a]) => `            <details><summary>${q}</summary><p>${a}</p></details>`).join('\n');
const jsonld = (graph) => '<script type="application/ld+json">\n  ' + JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2).replace(/\n/g, '\n  ') + '\n  </script>';

const WEBSITE = {
 "@type": "WebSite",
 "@id": "%SITE_URL%/#website",
 "url": "%SITE_URL%/",
 "name": "Gitropolis",
 "description": "A 3D night city where every GitHub contribution builds a taller tower.",
 "inLanguage": "en",
 "author": { "@type": "Person", "name": "Moksh Sharma", "url": "https://github.com/MokshSharma2006", "sameAs": ["https://github.com/MokshSharma2006"] },
};
const WEBAPP = {
 "@type": "WebApplication",
 "@id": "%SITE_URL%/#app",
 "name": "Gitropolis",
 "url": "%SITE_URL%/",
 "applicationCategory": "DeveloperApplication",
 "operatingSystem": "Any (modern browser with WebGL)",
 "browserRequirements": "Requires WebGL and JavaScript",
 "isAccessibleForFree": true,
 "author": { "@type": "Person", "name": "Moksh Sharma", "url": "https://github.com/MokshSharma2006", "sameAs": ["https://github.com/MokshSharma2006"] },
 "inLanguage": "en",
 "image": "%SITE_URL%/og-image.jpg",
 "sameAs": ["https://github.com/MokshSharma2006/Gitropolis"],
 "offers": {
  "@type": "Offer",
  "price": "0",
  "priceCurrency": "USD"
 },
 "description": "Enter a public GitHub username and fly through a 3D city to the tower built from that user's contribution graph."
};
const FAQPAGE = { '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };

const PAGES = {
  home: { path: '/', file: 'index.html', robots: "index, follow, max-image-preview:large, max-snippet:-1",
    title: "Gitropolis – Fly Into Your 3D GitHub Contribution City",
    desc: "Enter a GitHub username and fly through a living 3D night city to your own tower. Every contribution makes it taller. Free GitHub commit visualizer.",
    ogDesc: "Type a GitHub username, fly between thousands of towers, and land on the one your contributions built.",
    keywords: "Gitropolis, GitHub contribution visualizer, GitHub contributions 3D, GitHub commit visualizer, GitHub profile visualizer, GitHub contribution graph 3D city, 3D city of GitHub contributions, GitHub tower, WebGL city, Babylon.js, developer portfolio tool, GitHub stats",
    graph: [WEBSITE, WEBAPP, FAQPAGE] },
  city: { path: '/city/', file: 'city/index.html', robots: "noindex, follow",
    title: "Your GitHub Tower – Gitropolis",
    desc: "Your GitHub contributions as a tower in a 3D city. Scroll to turn the camera around the city.",
    ogDesc: "Your GitHub contributions as a tower in a 3D city.",
    keywords: "Gitropolis, GitHub tower, GitHub contributions 3D city, GitHub contribution graph, WebGL city",
    graph: [WEBSITE] },
};

const HOME = `
      <section class="hero" id="top" aria-labelledby="h1">
        <div class="hero-copy" id="hero-copy">
          <h1 id="h1">Fly to the tower your GitHub contributions built</h1>
          <p class="lead">Gitropolis turns your last 12 months of GitHub contributions into a skyscraper in a living 3D city. Enter a username and a plane takes you to your tower. Then scroll to drive through the streets.</p>

          <form id="fly-form" class="fly" novalidate autocomplete="off">
            <label for="username" class="sr">GitHub username</label>
            <div class="field">
              <span class="at" aria-hidden="true">@</span>
              <input id="username" name="username" type="text" inputmode="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="60" placeholder="github-username" list="sample-devs" required aria-describedby="form-status" />
              <button id="fly-btn" type="submit"><span class="btn-label">Fetch and fly</span></button>
            </div>
            <p id="form-status" class="status" role="status" aria-live="polite"></p>
            <div class="chips" id="chips" aria-label="Try a username">
              <span class="chips-label">Try</span>
              <button type="button" class="chip" data-user="torvalds">torvalds</button>
              <button type="button" class="chip" data-user="sindresorhus">sindresorhus</button>
              <button type="button" class="chip" data-user="gaearon">gaearon</button>
              <span id="recent" class="recent"></span>
            </div>
          </form>

          <p class="census"><span id="census-text">Building the city</span></p>
          <p class="modes"><button type="button" class="link-btn" id="explore-btn">Explore the city</button><a class="link-btn" href="/vr/" data-barba-prevent>Open VR mode</a></p>
          <p class="scroll-cue" aria-hidden="true">Scroll to roam the streets</p>
          <noscript><p class="status">Gitropolis needs JavaScript and WebGL to draw the city. The explanations below work without it.</p></noscript>
        </div>
      </section>

      <section class="stage" id="read" aria-labelledby="read-h">
        <div class="panel panel-r">
          <h2 id="read-h">How to read the skyline</h2>
          <div class="rows">
            <article class="row">
              <h3>Height is contribution count</h3>
              <p>One rule sizes every tower, yours included. About 10 contributions stand near 9 m, 100 reach 19 m, 1,000 climb to 62 m and 5,000 pass 150 m. A taller tower always means more activity.</p>
              <ul class="scale" aria-label="Height by contributions">
                <li style="--h:9"><i></i><b>10</b></li>
                <li style="--h:19"><i></i><b>100</b></li>
                <li style="--h:62"><i></i><b>1,000</b></li>
                <li style="--h:150"><i></i><b>5,000</b></li>
              </ul>
            </article>
            <article class="row">
              <h3>The look follows the height</h3>
              <p>Low blocks are brick or concrete. Mid-rise towers add glass, and the tallest are dark glass with red aviation lights. A bright white roof marks a real sample developer. Green belongs to one tower only: yours.</p>
              <ul class="swatches" aria-label="What the colours mean">
                <li><i style="--c:#8a5a45"></i>Brick, under 20 m</li>
                <li><i style="--c:#8c929c"></i>Concrete</li>
                <li><i style="--c:#3f7aa3"></i>Glass, over 60 m</li>
                <li><i style="--c:#f2f6ff"></i>Sample developer</li>
                <li><i style="--c:#22c55e"></i>You</li>
              </ul>
            </article>
            <article class="row">
              <h3>One floor for every week</h3>
              <p>Your tower is stacked from about 53 floors, one per calendar week, oldest week at the base and this week at the crown. Brighter greens are your busier weeks, like the squares on your contribution graph.</p>
            </article>
            <article class="row">
              <h3>Streets, cars and people</h3>
              <p>The streets form a grid of three by three blocks. Cars follow each other and stop at red lights, people walk the pavements, and lamps light the kerbs. None of it is real data. It is there so the towers sit in a believable city.</p>
            </article>
          </div>
        </div>
      </section>

      <section class="stage" id="how" aria-labelledby="how-h">
        <div class="panel panel-l">
          <h2 id="how-h">How it works</h2>
          <ol class="steps">
            <li><h3>Enter a public username</h3><p>Paste <code>torvalds</code>, <code>@torvalds</code> or a profile link. No login and no token.</p></li>
            <li><h3>The server reads the calendar</h3><p>A small function fetches the profile and the last 12 months of the public contribution graph, and caches it for an hour.</p></li>
            <li><h3>The tower goes up</h3><p>Weeks become floors and the total becomes height. The blocks around it are lowered so it is easy to spot.</p></li>
            <li><h3>The plane flies you there</h3><p>You cruise down a road between the towers, bank around your building and land in orbit under a beacon. On the city view, scrolling turns the camera once around your tower, and you can explore, zoom and click any tower.</p></li>
          </ol>
          <p class="note">The minimap in the corner shows where your camera is. Click it to look at another part of the city.</p>
        </div>
      </section>

      <section class="stage" id="faq" aria-labelledby="faq-h">
        <div class="panel panel-r">
          <h2 id="faq-h">Questions</h2>
          <div class="qa">
{FAQ_HTML}
          </div>
        </div>
      </section>

      <section class="stage stage-end" aria-labelledby="end-h">
        <div class="panel panel-c">
          <h2 id="end-h">Find your tower</h2>
          <p>Head back to the top, enter your username and watch the plane take off.</p>
          <p><a class="btn-solid" href="#top" data-top>Back to the top</a></p>
        </div>
      </section>
`;

const CITY = `
      <section class="city-view" aria-labelledby="city-h">
        <h1 id="city-h" class="sr">Your GitHub tower</h1>
        <form id="fly-form" class="fly city-form" novalidate autocomplete="off">
          <label for="username" class="sr">GitHub username</label>
          <div class="field">
            <span class="at" aria-hidden="true">@</span>
            <input id="username" name="username" type="text" inputmode="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="60" placeholder="github-username" list="sample-devs" required aria-describedby="form-status" />
            <button id="fly-btn" type="submit"><span class="btn-label">Fetch and fly</span></button>
          </div>
          <p id="form-status" class="status" role="status" aria-live="polite"></p>
        </form>
        <p class="city-hint">Scroll to turn around the city. <button type="button" class="link-btn" id="explore-btn">Explore</button></p>
        <div class="orbit-space" aria-hidden="true"></div>
      </section>
`;

const TEMPLATE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>{title}</title>
  <meta name="description" content="{desc}" />
  <meta name="keywords" content="{keywords}" />
  <meta name="author" content="Moksh Sharma" />
  <meta name="language" content="English" />
  <meta http-equiv="content-language" content="en" />
  <link rel="canonical" href="{site}{path}" />
  <link rel="alternate" hreflang="en" href="{site}{path}" />
  <link rel="alternate" hreflang="x-default" href="{site}{path}" />
  <meta name="robots" content="{robots}" />
  <meta name="theme-color" content="#0b1220" />
  <meta name="color-scheme" content="dark" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Gitropolis" />
  <meta property="og:locale" content="en_US" />
  <meta property="og:title" content="{title}" />
  <meta property="og:description" content="{og_desc}" />
  <meta property="og:url" content="{site}{path}" />
  <meta property="og:image" content="{site}/og-image.jpg" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="A night city with lit streets and cars and a plane flying toward a glowing green tower." />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{title}" />
  <meta name="twitter:description" content="{og_desc}" />
  <meta name="twitter:image" content="{site}/og-image.jpg" />
  <meta name="twitter:image:alt" content="A night city with lit streets and cars and a plane flying toward a glowing green tower." />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/site.webmanifest" />
  <link rel="preconnect" href="https://api.github.com" crossorigin />
  {jsonld}
  <!-- Google Tag Manager (loaded from /gtm-init.js so the CSP can stay free of inline scripts) -->
  <script async src="/gtm-init.js"></script>
</head>
<body data-barba="wrapper" data-page="{ns}">
  <!-- Google Tag Manager (noscript) -->
  <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-P43WZL6B" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
  <a class="skip" href="#main">Skip to content</a>
  <canvas id="city" aria-hidden="true"></canvas>
  <div class="veil" aria-hidden="true"></div>

  <header class="bar">
    <a class="mark" href="/" aria-label="Gitropolis home">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M3 21V12h4v9zM9 21V6h4v15zM15 21V9h4v12zM9 3h4v1.5H9z"/></svg>
      <span>Gitropolis</span>
    </a>
    <nav aria-label="Main">
      <a href="/#read" class="guide-link">Reading the skyline</a>
      <a href="/#how" class="guide-link">How it works</a>
      <a href="/#faq" class="guide-link">FAQ</a>
      <a href="/vr/" data-barba-prevent>VR mode</a>
    </nav>
  </header>

  <datalist id="sample-devs">{datalist}</datalist>
  <button type="button" id="skip-flight" class="skip-flight">Skip flight</button>

  <div id="alt" class="alt" hidden aria-hidden="true"><span id="alt-label">Altitude</span><span id="alt-val">0 m</span></div>
  <div id="minimap" class="minimap" hidden role="img" aria-label="Minimap of the city. Click to look at a place."><span class="minimap-label">Map</span></div>
  <div id="route" class="route" aria-hidden="true"><i></i></div>

  <main id="main" data-barba="container" data-barba-namespace="{ns}">{body}  </main>

  <footer class="foot">
    <div class="wrap">
      <nav class="foot-nav" aria-label="Footer"><a href="/vr/" data-barba-prevent>VR mode</a></nav>
      <p>Gitropolis, a 3D GitHub contribution city</p>
      <p>GitHub is a trademark of GitHub, Inc. This project is independent and not endorsed by GitHub. <a href="https://github.com/MokshSharma2006/Gitropolis" target="_blank" rel="noopener noreferrer">Source code and issues</a>.</p>
      <p class="credit-line">Aircraft model <a href="https://sketchfab.com/3d-models/fire-bug-aircraft-d9ddaa4f215145adb1d8b018801c9e6e" target="_blank" rel="noopener noreferrer">"FIRE BUG AIRCRAFT"</a> by <a href="https://sketchfab.com/VertaScan" target="_blank" rel="noopener noreferrer">VertaScan</a>, licensed <a href="http://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. Simplified and compressed for the web.</p>
    </div>
  </footer>

  <aside id="tower-card" class="card" hidden aria-labelledby="card-name" data-open="true">
    <header class="card-head">
      <img id="card-avatar" alt="" width="48" height="48" decoding="async" referrerpolicy="no-referrer" />
      <div class="who">
        <p class="scan"><i></i>Tower scan</p>
        <h2 id="card-name">@user</h2>
        <p id="card-sub">Your tower</p>
      </div>
      <div class="card-actions">
        <a id="stat-link" class="btn-solid" href="https://github.com" target="_blank" rel="noopener noreferrer">View on GitHub</a>
        <button type="button" id="btn-explore" class="btn-ghost">Explore</button>
        <button type="button" id="btn-share" class="btn-ghost">Share link</button>
        <button type="button" id="btn-again" class="btn-ghost">Fly to another</button>
      </div>
      <button type="button" id="card-toggle" class="icon-btn" aria-expanded="true" aria-controls="card-body" aria-label="Collapse details"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    </header>
    <div id="card-body" class="card-body">
      <div class="col-total">
        <p class="big"><span id="stat-total">0</span><small id="stat-total-label">contributions in 12 months</small></p>
        <p class="rank" id="stat-rank"></p>
        <p class="demo-flag" id="demo-flag" hidden>Demo data, not this user's real activity</p>
      </div>
      <div class="col-graph">
        <p class="heat-caption"><span id="stat-period">n/a</span><span>Busiest day <b id="stat-peak">0</b></span></p>
        <div class="heat-scroll">
          <div class="heat-months" id="heat-months" aria-hidden="true"></div>
          <div class="heat-wrap">
            <div class="heat-days" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div>
            <div class="heat" id="heat" role="img" aria-label="Contribution graph"></div>
          </div>
        </div>
        <div class="heat-legend" aria-hidden="true"><span>Less</span><i data-l="0"></i><i data-l="1"></i><i data-l="2"></i><i data-l="3"></i><i data-l="4"></i><span>More</span></div>
      </div>
      <dl class="facts">
        <div><dt>Tower height</dt><dd id="stat-height">0 m</dd></div>
        <div><dt>Public repositories</dt><dd id="stat-repos">n/a</dd></div>
        <div><dt>Followers</dt><dd id="stat-followers">n/a</dd></div>
        <div><dt>Following</dt><dd id="stat-following">n/a</dd></div>
        <div><dt>Active days</dt><dd id="stat-active">0</dd></div>
        <div><dt>Longest streak</dt><dd id="stat-streak">0 days</dd></div>
      </dl>
      <p class="credit">Aircraft model <a href="https://sketchfab.com/3d-models/fire-bug-aircraft-d9ddaa4f215145adb1d8b018801c9e6e" target="_blank" rel="noopener noreferrer">"FIRE BUG AIRCRAFT"</a> by <a href="https://sketchfab.com/VertaScan" target="_blank" rel="noopener noreferrer">VertaScan</a>, licensed <a href="http://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>. Simplified and compressed for the web.</p>
    </div>
  </aside>

  <div id="explore-bar" class="explore-bar" hidden>
    <p>Drag to rotate. Scroll or pinch to zoom. Click a tower to inspect it.</p>
    <button type="button" id="explore-done" class="btn-ghost">Done</button>
  </div>
  <aside id="inspect" class="inspect" hidden aria-live="polite">
    <button type="button" id="inspect-close" class="icon-btn" aria-label="Close"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
    <div class="inspect-head"><img id="inspect-avatar" alt="" width="40" height="40" hidden referrerpolicy="no-referrer" /><div><h2 id="inspect-title">Tower</h2><p id="inspect-sub"></p></div></div>
    <dl class="facts"><div><dt>Contributions</dt><dd id="inspect-total">0</dd></div><div><dt>Height</dt><dd id="inspect-height">0 m</dd></div></dl>
    <p id="inspect-note" class="rank"></p>
    <div class="actions"><button type="button" id="inspect-fly" class="btn-solid" hidden>Fly to this developer</button><a id="inspect-link" class="btn-ghost" href="https://github.com" target="_blank" rel="noopener noreferrer" hidden>View on GitHub</a></div>
  </aside>

  <div id="tower-tag" class="tag" hidden><span id="tag-text"></span></div>
  <div id="toast" class="toast" role="status" aria-live="polite"></div>

  <script type="module" src="/src/main.js"></script>
</body>
</html>
`;

const fill = (template, vars) => template.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
const datalist = JSON.parse(readFileSync(join(ROOT, 'src/data/sample-developers.json'), 'utf8')).developers
  .map((d) => `<option value="${d.login}"></option>`).join('');

for (const [ns, p] of Object.entries(PAGES)) {
  const body = ns === 'home' ? HOME.replace('{FAQ_HTML}', faqHtml()) : CITY;
  const html = fill(TEMPLATE, { title: p.title, desc: p.desc, og_desc: p.ogDesc, keywords: p.keywords, robots: p.robots, site: SITE, path: p.path, jsonld: jsonld(p.graph), ns, body, datalist });
  const out = join(ROOT, p.file);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log('wrote', p.file);
}
