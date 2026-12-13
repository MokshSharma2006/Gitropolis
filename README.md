# Gitropolis

A 3D night city of GitHub contributions. Type a username, a plane flies you between thousands of towers to the one built from that user's contribution graph. More contributions, taller tower.

Stack: Vite, Babylon.js (3D city), anime.js 5 (flight, tower growth, transitions, UI motion), Locomotive Scroll 5 (smooth scroll and the scroll-driven camera), Barba.js (page transitions that keep the city alive), A-Frame (the `/vr/` WebXR page), a Vercel Function for GitHub data. Geist fonts, self-hosted.

## Pages
- `/` the landing page: the story, "How to read the skyline", "How it works" and the FAQ, as panels you scroll past while the camera roams the streets.
- `/city/` the city view you get after **Fetch and fly** (Barba.js transition, the 3D canvas keeps running). Only the city, a small search box, the profile card and the minimap. Scrolling turns the camera once around the city or your tower. No guide text. Share links look like `/city/?u=torvalds`; old `/?u=` links redirect there.
- `/vr/` the A-Frame and WebXR version. No guide text either.
- Edit the shared page shell in `scripts/make-pages.py`, then run `npm run pages`.

## Credits
- Aircraft model: **"FIRE BUG AIRCRAFT"** by [VertaScan](https://sketchfab.com/VertaScan), [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), from [Sketchfab](https://sketchfab.com/3d-models/fire-bug-aircraft-d9ddaa4f215145adb1d8b018801c9e6e). Modified: the baked animation was removed, geometry simplified and textures reduced (14 MB to 1.4 MB, `src/assets/aircraft.glb`). Keep the credit lines in the footer and in the tower card.
- To use a different model: replace `src/assets/aircraft.glb`. It should face +z with +y up. Update `FANS` (the names of the nodes to spin) and `MODEL_SCALE` and the centring offset in `src/scene/flight.js`.

## What changed in this version
- **Real aircraft:** the plane is now a 3D model (a red VTOL gunship) with four spinning lift fans and two exhaust trails. The old simple plane remains as a fallback shown if the model cannot load.
- **Tower card, redesigned:** a wide horizontal HUD panel (chamfered corners, neon edge, grid and scanlines) with a GitHub-style contribution graph: one square per day, 53 weeks, month and weekday labels, a legend, the busiest day outlined, and a tooltip on every square. Stats sit beside it. On phones it collapses to a bar and the graph scrolls sideways, opening on the latest weeks. Edit it in `src/style.css` (the `.card` block) and `buildHeat()` in `src/main.js`.
- **VR panel, redesigned:** the in-world panel is a cyberpunk HUD drawn on a canvas, with a glowing border, a soft pulsing halo, a scanner line and the same contribution graph (`makePanel()` in `src/vr/main.js`).
- **Pavements:** raised kerbed slabs with paving along every block, lamps standing on them, trees, traffic signals on the corners, and people walking the pavements (`src/scene/pedestrians.js`).
- **Real city, not cyberpunk:** a street grid of 3 x 3 blocks with lane markings, crosswalks, stop lines, kerbs, parks and trees. Street lamps light the kerbs, traffic signals run a 30 second cycle, and about 1,000 cars follow each other and stop at red lights (a small traffic simulation in `src/scene/traffic-sim.js`). Buildings are brick, concrete or glass with shop fronts, roofs and red aviation lights. Palette: slate night, with green for your tower.
- **Roam scroll:** on the landing page, scrolling drives the camera from the skyline down onto an avenue and along it, between the buildings. The guide sections are normal page panels over the live city, not part of the 3D scene. Panels and the route rail are driven by scroll with Motion.
- **Minimap (PixiJS):** top right. Shows roads, parks, every building, your camera and its view cone, the plane and your tower. Click it to jump the explore camera there.
- **VR page** uses the same streets, cars, lamps, signals and trees through A-Frame.

## What is in the MVP
- Username search with validation, **Fetch and fly** button, error and rate-limit handling, demo-data fallback.
- 2,500+ towers (about 1,300 on phones). Height comes from one metric: contributions in the last 12 months.
- 40 real sample developers are cached in `src/data/sample-developers.json` (white rooftops). Everyone else is simulated.
- Cinematic flight: plane, chase camera, trail, beacon, ring pulses, amber tower with one floor per week.
- Profile panel: avatar, name, contributions, activity period, repositories, followers, following, GitHub link.
- **Explore mode:** drag to rotate, scroll or pinch to zoom, arrow keys, click any tower to inspect it, fly to real sample developers.
- Pages with real URLs: `/`, `/city/` (Barba.js transition between them) and `/vr/` (A-Frame, WebXR headset or magic window).
- Not built yet (Phase 2 and 3 in your spec): leaderboards, language districts, comparison, live updates, multiplayer.

## Run locally
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # outputs dist/
```

## Deploy: GitHub then Vercel
1. Create a GitHub repo and push this folder (`git init && git add . && git commit -m "Gitropolis" && git remote add origin <url> && git push -u origin main`).
2. On vercel.com choose **Add New, Project**, import the repo. Vercel detects Vite; no settings to change.
3. Optional: add an environment variable `SITE_URL` (for example `https://gitropolis.yourdomain.com`) so canonical, Open Graph, sitemap and robots use your real domain. Without it the build uses Vercel's production URL automatically.
4. After deploy, submit `https://<your-domain>/sitemap.xml` in Google Search Console and Bing Webmaster Tools.

## Backend and the GitHub token
`api/github.js` is a Vercel Function: `GET /api/github?u=<username>` returns `{ profile, days }` and is cached at the edge for an hour.
- Set `GITHUB_TOKEN` in Vercel (Settings, Environment Variables) to use the GraphQL API. The token never reaches the browser.
- Without a token it still works: it reads the public contribution calendar and the public profile.
- `npm run dev` and `npm run preview` serve the same function locally. If the function is unreachable the browser falls back to calling GitHub directly.
- Refresh the cached sample developers with `npm run seed`.
- Not included: a database. Vercel's edge cache is the cache. Supabase is the natural next step if you want searched users to join the city permanently for everyone.

## How the data works (fallback path)
- Avatar and name: `api.github.com/users/:login` (public, rate limited to 60 per hour per visitor IP).
- Contribution calendar: `github-contributions-api.jogruber.de` (public mirror of the profile graph). If it is ever down, edit `src/github.js` to point at your own endpoint.
- The surrounding skyline is **simulated** (seeded, about 2,600 towers on desktop). Only the searched user's tower is real. To make real users appear for everyone, add a database (for example Vercel KV or Upstash Redis) behind a `/api` route and feed their totals into `lots` in `src/scene/city.js`.

## Tuning
- Height formula: `heightFor` in `src/scene/config.js`.
- City size and look: `N`, palette and bloom in `src/scene/city.js`; GLSL for buildings, ground, traffic and sky in `src/scene/shaders.js`.
- Interface colours and type: the tokens at the top of `src/style.css` (one graphite ramp, one amber accent).
- Open the site with `?debug` to expose `window.__city` in the console.
- Flight path and timing: `buildCurve` and the timeline in `src/scene/flight.js`.
- Share link format: `/?u=<username>` flies straight to that user.
