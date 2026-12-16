# Gitropolis

**Fly into a 3D night city built from GitHub contributions.**

Type a GitHub username and a VTOL aircraft flies you across thousands of towers to the one built from that developer's real contribution graph. More contributions, taller tower. One floor per week of activity.

**Live demo:** https://gitropoliss.vercel.app/

<!-- Add a short flight GIF or screenshot here, for example: ![Gitropolis](docs/flight.gif) -->

## Features

- **One real tower.** Your tower is built from the public contribution calendar for the last 12 months. Height follows one rule for every tower in the city.
- **Cinematic flight.** A 3D aircraft with spinning lift fans and exhaust trails, a chase camera, a beacon and ring pulses, then the tower grows floor by floor.
- **A living city.** A 3 x 3 street grid with lane markings, crosswalks, kerbs, parks, street lamps, traffic signals on a 30 second cycle, about 1,000 cars that follow each other and stop at red lights, and pedestrians on the pavements.
- **Profile card.** Avatar, name, contributions, repositories, followers, following, and a GitHub-style contribution graph (53 weeks, a tooltip on every day, busiest day highlighted).
- **Explore mode.** Drag to rotate, scroll or pinch to zoom, arrow keys to move, click any tower to inspect it, fly to the real sample developers.
- **Minimap.** A PixiJS map of roads, parks, buildings, your camera, the plane and your tower. Click it to jump there.
- **Scroll-driven landing page.** Scrolling moves the camera from the skyline down onto an avenue and along it.
- **VR page.** `/vr/` renders the same city with A-Frame, for a headset or a phone/desktop magic window.
- **Shareable links.** `/city/?u=torvalds` flies straight to that user.

## What is real and what is simulated

| Thing | Real or simulated |
| --- | --- |
| The searched user's tower | Real: the public contribution calendar |
| White-roofed towers | Real developers whose totals are cached in `src/data/sample-developers.json` (36 at the last `npm run seed`) |
| Every other tower, cars, people | Simulated: seeded, sized like typical GitHub activity |

The card shows how your tower compares to the *simulated* skyline. That is a fun comparison, not a ranking of real developers.

To remove a sample developer, delete their login in `scripts/seed-developers.mjs` and run `npm run seed`.

### Tower height

`height = 2.5 + 1.25 × contributions^0.56`, with a 9 m minimum. Above 160 m it flattens toward a 200 m ceiling but keeps rising. Towers close to yours are capped so yours stands out and the plane has room to fly.

| Contributions | About |
| --- | --- |
| 0 to 10 | 9 m (minimum) |
| 100 | 19 m |
| 1,000 | 62 m |
| 5,000 | 150 m |

The number counts what a GitHub profile shows: commits, pull requests, issues and reviews. Private contributions appear only if the user shows them on their profile. Heavy automation raises the total, so treat height as activity, not skill.

## Pages

| Route | What it is |
| --- | --- |
| `/` | Landing page: the story, how to read the skyline, how it works, FAQ. Panels scroll over the live city. |
| `/city/` | The city view after **Fetch and fly** (Barba.js keeps the 3D canvas running). Search box, profile card and minimap only. |
| `/vr/` | A-Frame and WebXR version. |

Old `/?u=<username>` links redirect to `/city/?u=<username>`.

## Tech stack

| Area | Tools |
| --- | --- |
| Build | Vite |
| 3D city | Babylon.js |
| VR | A-Frame (WebXR) |
| Motion | anime.js 5 (flight, tower growth, UI), Motion (scroll-driven panels) |
| Smooth scroll | Locomotive Scroll 5 |
| Page transitions | Barba.js |
| Minimap | PixiJS 8 |
| Backend | Vercel Function (`api/github.js`) |
| Tests | Vitest |
| Fonts | Geist and Geist Mono, self-hosted |

## Getting started

Requires **Node.js 20.19+** (or 22.12+).

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # outputs dist/
npm run preview    # serve the production build locally
npm test           # run the unit tests
```

`npm run dev` and `npm run preview` also serve `/api/github` locally, using the same code Vercel runs.

Add `?debug` to any URL to expose `window.__city` in the browser console. It exposes nothing the page does not already hold.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build into `dist/` (runs `npm run pages` first) |
| `npm run preview` | Preview the production build |
| `npm test` | Run Vitest |
| `npm run seed` | Refresh the cached sample developers |
| `npm run pages` | Regenerate the HTML pages from `scripts/make-pages.mjs` |

## Deploy to Vercel

1. Push this repository to GitHub.
2. On [vercel.com](https://vercel.com), choose **Add New, Project** and import the repo. Vercel detects Vite and `vercel.json` sets the build command and output folder.
3. Add environment variables under Settings, Environment Variables:

| Variable | Purpose |
| --- | --- |
| `GITHUB_TOKEN` | **Recommended in production.** A GitHub token with no scopes (public data only). It switches the function to the GraphQL API and avoids the rate limits of the public path. It stays on the server. |
| `SITE_URL` | Your real domain, used for canonical URLs, Open Graph tags, `sitemap.xml`, `robots.txt` and `llms.txt`. Without it the build uses Vercel's production URL. |

4. Turn on a rate-limit rule for `/api/github` in the Vercel Firewall (Project, Firewall, Rate limiting). Caching alone does not stop someone from requesting many different usernames.
5. After deploying, submit `https://<your-domain>/sitemap.xml` to Google Search Console and Bing Webmaster Tools.

`vercel.json` also sets security headers (CSP, HSTS, X-Frame-Options and others) and long-lived caching for `/assets/`.

## How the data works

`GET /api/github?u=<username>` returns `{ profile, days, source }`. The name is lower-cased, so `Torvalds` and `torvalds` share one cache entry.

- **With `GITHUB_TOKEN`:** uses the GitHub GraphQL API.
- **Without a token:** reads the public contribution calendar and the public profile. GitHub can rate-limit this path, and the function logs a warning in production. A calendar that cannot be read in full is rejected rather than drawn as zeros.
- **If the function is unreachable:** the browser asks `api.github.com` and a public contribution-graph mirror (`github-contributions-api.jogruber.de`) directly, and shows a notice.
- **Demo data** is used only after the visitor clicks "Fly with demo data instead". It is labelled on the card and cannot be shared.

There is no database. The edge cache is the cache.

### API contract

`GET` and `HEAD` only; other methods get 405.

| Status | Body | Cached |
| --- | --- | --- |
| 200 | `{ profile: { login, name, avatar, url, followers, following, repos }, days: [{ date, count, level }], source: 'graphql' or 'public' }` | 1 hour at the edge, then stale-while-revalidate for a day |
| 400 | `{ error: 'invalid', message }` | No |
| 404 | `{ error: 'not-found', message }` | 5 minutes |
| 502, 504 | `{ error: 'upstream' or 'timeout' or 'bad-token', message }` (fixed text, details go to the server log) | No |

GitHub calls time out after 8 seconds.

## Privacy

- No login, no account, no analytics, and the visitor never needs a token.
- Normally the username goes only to this site's function.
- In the fallback case, the visitor's IP address and the username go to GitHub and to the contribution-graph mirror. The FAQ says so.
- Share links contain the username (`/city/?u=name`). The referrer policy is `strict-origin-when-cross-origin`.

## Project structure

```
api/            Vercel Function (github.js) and its helper (_github.js)
city/           /city/ page
vr/             /vr/ page
public/         Favicon, icons, social image, web manifest
scripts/        make-pages.mjs (shared page shell), seed-developers.mjs
tests/          Vitest unit tests
src/
  main.js       App entry, search, profile card, contribution graph
  github.js     Browser-side data loading and fallbacks
  scene/        City, flight, traffic simulation, pedestrians, shaders, config
  ui/           Minimap
  vr/           A-Frame page and city component
  data/         Cached sample developers
  assets/       aircraft.glb
index.html      Landing page (generated by scripts/make-pages.mjs)
vite.config.js  Build config, dev API, sitemap, robots.txt and llms.txt generation
vercel.json     Vercel config, headers and caching
```

`index.html`, `city/index.html` and `vr/index.html` are generated from the shared shell in `scripts/make-pages.mjs`. Edit the script, not the HTML, then run `npm run pages` (it also runs before every build).

## Customising

| What | Where |
| --- | --- |
| Tower height formula | `heightFor` in `src/scene/config.js` |
| City size, palette, bloom | `N` and the palette in `src/scene/city.js` |
| Building, ground, traffic and sky shaders | `src/scene/shaders.js` |
| Flight path and timing | `buildCurve` and the timeline in `src/scene/flight.js` |
| Profile card layout | `.card` in `src/style.css` and `buildHeat()` in `src/main.js` |
| VR info panel | `makePanel()` in `src/vr/main.js` |
| Interface colours and type | Tokens at the top of `src/style.css` |
| Shared page shell and FAQ text | `scripts/make-pages.mjs` |

To use a different aircraft, replace `src/assets/aircraft.glb`. The model should face +z with +y up. Then update `FANS` (names of the nodes to spin), `MODEL_SCALE` and the centring offset in `src/scene/flight.js`.

## Tests and CI

`npm test` runs Vitest on the pure logic: username parsing, the height formula, weekly grouping, the public calendar parser and the traffic simulation. GitHub Actions (`.github/workflows/ci.yml`) runs the tests, the build and `npm audit` on every push.

## Performance

Measured at the last build (gzipped): landing page script 60 KB, 3D city 360 KB (loaded after the page is interactive) plus the 1.4 MB aircraft model. The minimap and VR load only where used. Phones get about 1,300 towers instead of about 2,600, and the city lowers its quality automatically if the frame rate drops.

## Known limitations

- The rate limit for `/api/github` is a Vercel Firewall setting, not code in this repo.
- The fallback path (browser to GitHub and the mirror) depends on a third-party service and GitHub's unauthenticated limit of 60 requests per hour per IP.
- `style-src 'unsafe-inline'` stays in the CSP because A-Frame and a few inline styles need it.
- Every shared link uses the same social preview image.
- Locomotive Scroll replaces native scrolling on the landing page.
- Organisation accounts show as "No GitHub user".

## Roadmap

Not built yet: a database for searched users (a shared, growing city), per-user social images, compare-two-users, leaderboards, language districts, a manual graphics toggle, a light theme, live updates and multiplayer.

## Credits

- Aircraft model: **"FIRE BUG AIRCRAFT"** by [VertaScan](https://sketchfab.com/VertaScan), licensed under [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), from [Sketchfab](https://sketchfab.com/3d-models/fire-bug-aircraft-d9ddaa4f215145adb1d8b018801c9e6e). Modified: the baked animation was removed, geometry simplified and textures reduced (14 MB to 1.4 MB). Keep the credit lines in the site footer and in the tower card.
- Contribution data comes from GitHub's public profile data. Gitropolis is independent and not affiliated with or endorsed by GitHub, Inc.

## License

The code is MIT licensed, see [LICENSE](LICENSE). The aircraft model (`src/assets/aircraft.glb`) is **not** covered by that licence: it is CC BY 4.0 by VertaScan, see Credits.
