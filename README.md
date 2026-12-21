# Gitropolis

**Fly through a 3D city to the tower your GitHub activity built.**

[Open Gitropolis](https://gitropoliss.vercel.app/) · [Try the demo](https://gitropoliss.vercel.app/city/?demo=solo) · [Compare two sample profiles](https://gitropoliss.vercel.app/city/?demo=pair) · [Explore in VR](https://gitropoliss.vercel.app/vr/)

[![Gitropolis in Midnight mode with a green contribution tower rising above the city](public/og-image.jpg)](https://gitropoliss.vercel.app/)

Gitropolis turns a year of GitHub contributions into a skyscraper. The total determines its height, each floor represents a week, and brighter floors mark busier weeks. Enter a public GitHub username, an `@handle` or a profile URL to find your tower. You can also explore a sample city without a GitHub account.

[Getting started](#getting-started) · [Controls](#controls) · [How it works](#how-it-works) · [Development](#development) · [Deployment](#deployment) · [Troubleshooting](#troubleshooting)

## Explore the city

1. **Choose a theme.** Preview the skyline on the homepage, then select **Change theme** to see all eight options.
2. **Find a tower.** Enter a username or choose **Explore demo**. With automatic 3D flights enabled, the homepage slides away, the doors of Hangar 01 open and the aircraft takes off.
3. **Follow the search.** The plane scans three districts and circles the destination. The map shows your aircraft in white, the target in green and scanned districts in blue. The dashed line marks the planned route. The solid line traces the flight.
4. **Inspect the profile.** The dashboard appears on arrival. Choose **Skip flight** or press `Esc` to go straight there. Use the header search to visit another developer without returning home.

### Read the dashboard

| View | What to explore |
| --- | --- |
| **Activity** | Hover over or tap a heatmap cell for the date and count. Check active days, streaks, peak activity, public repositories and milestones. |
| **Repositories** | Select a building to see its repository, stars, primary language, forks and GitHub link. The chart covers up to eight recently pushed public repositories owned by the account. |
| **Timeline** | Move the slider to see how the tower grew through the year. Return to Activity to restore the full period. |
| **Compare profiles** | Enter two different usernames to see both towers on the same height scale in the 2D skyline. |

**Save or share.** Download a 1500 × 1000 PNG poster of the selected period, or use the camera button to capture the 3D view. A shared link looks up the same profile or pair when opened. Camera position and timeline selection stay local.

### City themes

| Midnight | Sunset | Polar | Neon |
| :---: | :---: | :---: | :---: |
| ![Midnight skyline](public/themes/midnight.webp) | ![Sunset skyline](public/themes/sunset.webp) | ![Polar skyline](public/themes/polar.webp) | ![Neon skyline](public/themes/neon.webp) |
| **Golden Hour** | **Rose** | **Aurora** | **Moonlight** |
| ![Golden Hour skyline](public/themes/golden.webp) | ![Rose skyline](public/themes/rose.webp) | ![Aurora skyline](public/themes/aurora.webp) | ![Moonlight skyline](public/themes/moonlight.webp) |

Your browser remembers the selected theme. Switch themes in **Display settings** to update the city, skyline and exported posters. The separate VR experience has its own lighting and flight path.

## Getting started

### Run a packaged release

Download `Gitropolis.zip` from [Releases](https://github.com/MokshSharma2006/Gitropolis/releases) when available. Extract it, install Node.js and open a terminal in the folder containing `start.mjs` and `dist/`.

```sh
node start.mjs
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). The included build runs without installing npm dependencies. Press `Ctrl+C` to stop the server. If your download has no `dist/` folder, follow the source instructions below.

### Run from source

Install Git, Node.js and npm. Node.js 24 is a tested choice. The first installation needs access to the npm registry and GitHub.

```sh
git clone https://github.com/MokshSharma2006/Gitropolis.git
cd Gitropolis
npm ci
npm run dev
```

If you already extracted the source, start with `npm ci` in the directory containing `package.json`. Open the local URL printed by Vite. The development server also serves the GitHub lookup endpoints.

### Test on a phone

With a production build available, run `node start.mjs --lan`. Connect the phone and computer to the same trusted Wi-Fi network. On Windows, run `ipconfig` and find the Wi-Fi adapter's IPv4 address. For example, if the address is `192.168.1.42`, open `http://192.168.1.42:4173` on the phone. Stop the server when finished.

## Controls

| Action | Desktop and touch controls |
| --- | --- |
| Find another profile | Use the city header search. Press `/` to focus it on desktop. |
| Skip a flight | Select **Skip flight** or press `Esc`. |
| Orbit | Drag horizontally or use the mouse wheel to rotate around the tower. |
| Drone and Satellite | Use the movement buttons, arrow keys or minimap. Use `+` and `-` to zoom. |
| Street | Move the travel slider to follow the street route. |
| Return to orbit | Select **Orbit** or press `Esc` after the flight. |
| Inspect a building | Select a tower while exploring to see its contribution total and data source. |
| Make more room | Collapse the profile card with its chevron. |
| VR | Open `/vr/`, enter a username and select **Fetch and fly**. Drag to look around or use **Enter VR** on a compatible headset. |

Choose **Auto**, **Low**, **High** or **2D only** in **Display settings**. You can also disable automatic flights or enable reduced motion. The 2D skyline works without WebGL. The 3D city needs WebGL 2, and immersive headset mode requires a compatible WebXR browser and a secure connection.

## How it works

### From calendar to skyline

Gitropolis groups daily counts into weeks starting on Sunday. Read the tower from the oldest week at the bottom to the most recent week at the top. Brightness shows activity relative to that profile's busiest week.

The [height function](src/scene/config.js) gives every tower a minimum height of 9 metres. Growth slows above 160 metres and approaches 200 metres. This keeps quieter profiles visible while fitting highly active accounts into the same city. The repository chart uses a separate logarithmic star scale for each account.

A profile with steady contributions and one with a few intense weeks can have equally tall towers. Their floor patterns reveal the difference. Contributions include more than commits, and totals alone cannot tell you the quality of someone's work.

### What the data represents

| Part of the city | Data source |
| --- | --- |
| Your tower | The selected account's GitHub contribution calendar for roughly the last year |
| White-roofed buildings | A dated [snapshot of public developer totals](src/data/sample-developers.json) |
| Other buildings, streets and traffic | A procedurally generated city |
| Nova and Orion | Synthetic demo profiles that work without a live GitHub lookup |

The username determines a city lot and shapes the route. The planner checks nearby roof heights, then the aircraft follows a smooth curve into orbit. The flight and minimap use the same coordinates. The district search is a visual simulation and uses no geographic location data.

### Routes and API

| Path | Purpose |
| --- | --- |
| `/` | Homepage, theme gallery and profile search |
| `/city/?u=MokshSharma2006` | Open a developer's city |
| `/city/?u=octocat&vs=torvalds` | Compare two public profiles |
| `/city/?demo=solo` or `/city/?demo=pair` | Explore sample data |
| `/vr/` | Open the A-Frame and WebXR experience |
| `GET /api/github?u=octocat` | Retrieve profile details, daily counts and the data source |
| `GET /api/repos?u=octocat` | Retrieve recent public repositories and their statistics |

The server reads GitHub's public calendar and REST API by default. An optional server-side token enables GraphQL for profile and calendar lookups. The repository endpoint uses public requests independently. Successful responses allow shared caching for an hour, so recent activity may take time to appear.

## Development

The interface uses JavaScript modules, HTML, CSS, Lucide icons and Anime.js. Babylon.js renders the city and aircraft. Canvas draws the skyline, maps and posters. A-Frame handles VR. Vite builds the frontend, Node.js serves the local build, and Vitest runs the tests.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install the dependencies pinned in the lockfile |
| `npm run dev` | Start Vite with the local API handlers |
| `npm test` | Run tests for profile data, dashboard logic, flights, themes and metadata |
| `npm run build` | Synchronize the pages and build the app into `dist/` |
| `npm start` | Serve the compiled app and API using Node.js |
| `npm run preview` | Preview the compiled app with Vite |
| `npm run seed` | Refresh all sample profiles from GitHub. Any failed or incomplete lookup aborts the refresh and keeps the previous file. Review the changes before committing. |

### Project map

| Area | Files |
| --- | --- |
| App navigation, search and controls | [src/main.js](src/main.js), [src/style.css](src/style.css) |
| Calendar processing and profile statistics | [src/github.js](src/github.js), [src/studio.js](src/studio.js) |
| 3D scene, city layout and lighting | [src/scene/](src/scene/), [src/themes.js](src/themes.js) |
| Airport, flight path and aircraft | [airport.js](src/scene/airport.js), [route.js](src/scene/route.js), [flight.js](src/scene/flight.js) |
| Dashboard, flight map and themes | [src/ui/](src/ui/) |
| 2D renderer and VR experience | [src/skyline.js](src/skyline.js), [src/vr/](src/vr/) |
| Server handlers and local server | [api/](api/), [start.mjs](start.mjs) |
| Build scripts and tests | [scripts/](scripts/), [tests/](tests/) |

Edit [index.html](index.html) for the shared homepage and city interface. Before development and production builds, [sync-page.mjs](scripts/sync-page.mjs) regenerates `city/index.html` and updates the marked metadata blocks. Keep custom tags outside those blocks. The VR page has its own body in [vr/index.html](vr/index.html).

## Deployment

The [Vercel configuration](vercel.json) builds with `npm run build` and serves `dist/`. Use the repository root as the project directory so the deployment includes the [API functions](api/). A static-only host needs separate handling for those routes.

| Optional setting | Use |
| --- | --- |
| `GITHUB_TOKEN` | Server-side GitHub GraphQL access. Public lookups work without a token. Keep credentials out of client code and Git. |
| `SITE_URL` | Public site origin used at build time for canonical links, social cards, robots and sitemap URLs. Set this for a different domain. |
| `PORT` | Local server port. Defaults to `4173`. |

Before deploying, run `npm test` and `npm run build`. Start the compiled app with `npm start` and try a username, a second search, the comparison demo and a poster download.

### Search and sharing

The homepage and VR page are listed in the sitemap. City URLs use `noindex, follow` and share a canonical path at `/city/`. Open Graph and X cards use the [1200 × 630 preview](public/og-image.jpg). Titles, descriptions, keywords and structured data are managed in [scripts/sync-page.mjs](scripts/sync-page.mjs) and [src/seo.js](src/seo.js).

### Privacy

Gitropolis stores display preferences in the browser. Profile names appear in URLs, page titles and browser history. If the app's API is unavailable, the browser may request data directly from GitHub and `github-contributions-api.jogruber.de`. Those services can receive the requested handle and the visitor's IP address.

Google Tag Manager is optional. In Vercel, set `GTM_CONTAINER_ID` (for example, `GTM-ABC1234`) for Production only and redeploy. Only builds with `VERCEL_ENV=production` and a valid ID include the loader and noscript iframe. Development, ordinary local builds and preview deployments omit both. To disable tracking, remove the variable and redeploy. Tags may receive profile URLs and page titles. Review your consent settings before enabling them.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The page is blank after opening the HTML file | Start a local server and use the URL it prints. |
| The server cannot find the built files | Run `npm ci` and `npm run build` from the project root, then `npm start`. |
| The flight is skipped | Check reduced motion, automatic 3D, graphics quality and browser WebGL support. Comparisons always use the 2D skyline. |
| The city runs slowly | Try **Low** graphics quality or **2D only**. |
| A profile or repository list fails to load | Check the handle and connection. Upstream rate limits can affect each request separately. Try the demo to check local rendering. |
| The headset option is missing | Check WebXR support and use HTTPS or localhost. |

## Credits and license

Built by [Moksh Sharma](https://github.com/MokshSharma2006). Gitropolis is an independent project and is unaffiliated with GitHub.

The project code is available under the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.txt) for dependency licenses.

The [FIRE BUG AIRCRAFT](https://sketchfab.com/3d-models/fire-bug-aircraft-d9ddaa4f215145adb1d8b018801c9e6e) model by [VertaScan](https://sketchfab.com/VertaScan) is licensed separately under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The model was simplified and compressed for the web, and its baked animation was removed. Retain this attribution when redistributing the model.
