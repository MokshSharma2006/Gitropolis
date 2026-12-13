# Gitropolis

**Fly into a 3D night city built from GitHub contributions.**

Type a GitHub username and a VTOL aircraft flies you across thousands of towers to the one built from that developer's real contribution graph. More contributions, taller tower. One floor per week of activity.

**Live demo:** https://gitropolis-mokshsharma2006s-projects.vercel.app

---

## Features

- **Real data, one real tower.** Your tower is built from the public contribution calendar for the last 12 months. The skyline around it is simulated (seeded, roughly 2,600 towers on desktop, 1,300 on phones).
- **Cinematic flight.** A 3D aircraft model with spinning lift fans and exhaust trails, a chase camera, a beacon and ring pulses, then the tower grows floor by floor.
- **A living city.** A 3 x 3 street grid with lane markings, crosswalks, kerbs, parks, street lamps, traffic signals on a 30 second cycle, about 1,000 cars that follow each other and stop at red lights, and pedestrians on the pavements.
- **Profile HUD.** Avatar, name, contributions, repositories, followers and following, plus a GitHub-style contribution graph (53 weeks, tooltips on every day, busiest day highlighted).
- **Explore mode.** Drag to rotate, scroll or pinch to zoom, arrow keys to move, click any tower to inspect it. 40 real sample developers (white rooftops) are cached and can be flown to.
- **Minimap.** A PixiJS map of roads, parks, buildings, the camera view cone, the plane and your tower. Click it to jump there.
- **Scroll-driven landing page.** Scrolling moves the camera from the skyline down onto an avenue and along it, between the buildings.
- **WebXR page.** `/vr/` renders the same city with A-Frame, for a headset or a magic-window view.
- **Shareable links.** `/city/?u=torvalds` flies straight to that user.

## Pages

| Route | What it is |
| --- | --- |
| `/` | Landing page: the story, how to read the skyline, how it works, FAQ. Panels scroll over the live city. |
| `/city/` | The city view after **Fetch and fly**. Only the city, a search box, the profile card and the minimap. Barba.js keeps the 3D canvas running during the transition. |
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
| Fonts | Geist and Geist Mono, self-hosted |

## Getting started

Requires **Node.js 20.19+** (or 22.12+).

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # outputs dist/
npm run preview    # serve the production build locally
```

`npm run dev` and `npm run preview` also serve `/api/github` locally, using the same code Vercel runs.

Add `?debug` to any URL to expose `window.__city` in the browser console.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Preview the production build |
| `npm run seed` | Refresh the cached sample developers in `src/data/sample-developers.json` |
| `npm run pages` | Regenerate the HTML pages from the shared shell in `scripts/make-pages.py` |

## Deploy to Vercel

1. Push this repository to GitHub.
2. On [vercel.com](https://vercel.com), choose **Add New, Project** and import the repo. Vercel detects Vite and `vercel.json` already sets the build command and output folder.
3. Optional environment variables (Settings, Environment Variables):

   | Variable | Purpose |
   | --- | --- |
   | `GITHUB_TOKEN` | A no-scope GitHub token. Raises rate limits and uses the GraphQL API. It stays on the server and is never sent to the browser. |
   | `SITE_URL` | Your real domain, used for canonical URLs, Open Graph tags, `sitemap.xml` and `robots.txt`. Without it the build uses Vercel's production URL. |

4. After deploying, submit `https://<your-domain>/sitemap.xml` to Google Search Console and Bing Webmaster Tools.

`vercel.json` also sets security headers (CSP, HSTS, X-Frame-Options, and others) and long-lived caching for `/assets/`.

## How the data works

`GET /api/github?u=<username>` returns `{ profile, days, source }` and is cached at Vercel's edge for an hour.

- **With `GITHUB_TOKEN`:** uses the GitHub GraphQL API.
- **Without a token:** reads the public contribution calendar and the public profile.
- **If the function is unreachable:** the browser falls back to calling GitHub directly. The avatar and name come from `api.github.com/users/:login` (60 requests per hour per visitor IP), and the contribution calendar comes from the public mirror `github-contributions-api.jogruber.de`. To use a different source, edit `src/github.js`.
- **Demo data** is used if everything else fails.

There is no database. The edge cache is the cache. To make searched users appear in the city for everyone, add a store (Vercel KV, Upstash Redis or Supabase) behind an `/api` route and feed the totals into `lots` in `src/scene/city.js`.

## Project structure

```
api/            Vercel Function (github.js) and its helper (_github.js)
city/           /city/ page
vr/             /vr/ page
public/         Favicon, icons, social image, web manifest
scripts/        make-pages.py (page shell), seed-developers.mjs
src/
  main.js       App entry, search, profile card, contribution graph
  github.js     Browser-side data loading and fallbacks
  scene/        City, flight, traffic simulation, pedestrians, shaders, config
  ui/           Minimap
  vr/           A-Frame page and city component
  data/         Cached sample developers
  assets/       aircraft.glb
index.html      Landing page
vite.config.js  Build config, dev API, sitemap, robots.txt and llms.txt generation
vercel.json     Vercel config, headers and caching
```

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
| Shared page shell | `scripts/make-pages.py`, then `npm run pages` |

To use a different aircraft, replace `src/assets/aircraft.glb`. The model should face +z with +y up. Then update `FANS` (names of the nodes to spin), `MODEL_SCALE` and the centring offset in `src/scene/flight.js`.

## Roadmap

Leaderboards, language districts, user comparison, live updates and multiplayer are not built yet.

## Credits

- Aircraft model: **"FIRE BUG AIRCRAFT"** by [VertaScan](https://sketchfab.com/VertaScan), licensed under [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), from [Sketchfab](https://sketchfab.com/3d-models/fire-bug-aircraft-d9ddaa4f215145adb1d8b018801c9e6e). Modified: the baked animation was removed, geometry simplified and textures reduced (14 MB to 1.4 MB). Keep the credit lines in the site footer and in the tower card.
- Contribution data comes from GitHub's public profile data. Gitropolis is not affiliated with GitHub, Inc.
