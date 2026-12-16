import './style.css';
import 'locomotive-scroll/dist/locomotive-scroll.css';
import LocomotiveScroll from 'locomotive-scroll';
import barba from '@barba/core';
import { animate, stagger } from 'animejs';
import { animate as mAnimate, scroll as mScroll } from 'motion';
import { parseUsername, isValidUsername, fetchDeveloper, summarize, demoContributions, GhError } from './github.js';
import { heightFor } from './scene/config.js';
import sample from './data/sample-developers.json';

const $ = (s, r = document) => r.querySelector(s);
const body = document.body;
const root = document.documentElement;
root.classList.add('js');

const DEBUG = location.search.includes('debug'); // ?debug exposes window.__city in the console
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lowPower = innerWidth < 760 || matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory && navigator.deviceMemory <= 2);
const fmt = (n) => (n === null || n === undefined ? 'n/a' : Number(n).toLocaleString('en-US'));
const fmtDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

let city = null;
let page = body.dataset.page || 'home';
let exploring = false;
let busy = false;
let current = null; // { profile, stats, days, demo }
let censusMsg = 'Building the city';
let towerHeight = 0;
let altShown = '';
let minimap = null;
let stopScrollFx = [];
let pendingFly = false;

/* ------------------------------------------------------------ scroll (Locomotive) */
const scroller = new LocomotiveScroll({
  lenisOptions: { lerp: 0.085, smoothWheel: !reduced, anchors: true },
  scrollCallback: (l) => {
    const p = l.limit > 0 ? l.scroll / l.limit : 0;
    city?.setScroll(p);
    // Once the reader moves past the hero, get the card and altitude readout out of the way of the text.
    // (Only the landing page has text panels; on the city view scrolling just turns the camera, so nothing moves aside.)
    const past = page === 'home' && l.scroll > innerHeight * 0.5;
    body.classList.toggle('scrolled', past);
    if (past && body.classList.contains('arrived')) setCardOpen(false);
  },
});
const toTop = () => { scroller.scrollTo(0, { immediate: true }); window.scrollTo(0, 0); };

/* ------------------------------------------------------------ small UI helpers */
function setStatus(msg, { error = false, demo = null } = {}) {
  const el = $('#form-status');
  if (!el) { if (msg) toast(msg); return; }
  el.textContent = msg;
  el.classList.toggle('err', error);
  if (demo) {
    el.append(' ');
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Fly with demo data instead';
    b.addEventListener('click', demo);
    el.append(b);
  }
}

let toastTimer = 0;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

function setCardOpen(open) {
  $('#tower-card').dataset.open = String(open);
  if (open) requestAnimationFrame(() => { const sc = $('.heat-scroll'); if (sc) sc.scrollLeft = sc.scrollWidth; });
  const t = $('#card-toggle');
  t.setAttribute('aria-expanded', String(open));
  t.setAttribute('aria-label', open ? 'Collapse details' : 'Expand details');
  $('#card-body').hidden = !open;
}

/* ------------------------------------------------------------ 3D scene (Babylon.js) */
function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

let cityPromise = null;
function loadCity() {
  if (cityPromise) return cityPromise;
  cityPromise = (async () => {
    if (!hasWebGL()) throw new Error('no webgl');
    const { createCity } = await import('./scene/city.js');
    city = createCity($('#city'), { lowPower, reducedMotion: reduced });
    body.classList.add('city-on');
    city.intro();
    city.onFrame = onCityFrame;
    city.onPick = onPick;
    if (DEBUG) window.__city = city;
    const s = city.stats;
    censusMsg = `${fmt(s.residents)} towers · ${s.sampleDevelopers} real developers · tallest ${s.tallestHeight} m`;
    if ($('#census-text')) $('#census-text').textContent = censusMsg;
    city.setRoam(page === 'home');
    applyPageView();
    initMinimap();
    return city;
  })().catch((err) => {
    console.warn('3D city unavailable:', err);
    body.classList.add('no-webgl');
    censusMsg = '3D view is unavailable on this device, but you can still look up your stats.';
    if ($('#census-text')) $('#census-text').textContent = censusMsg;
    return null;
  });
  return cityPromise;
}

const schedule = (fn) => ('requestIdleCallback' in window ? requestIdleCallback(fn, { timeout: 1800 }) : setTimeout(fn, 400));
if (navigator.connection?.saveData) {
  censusMsg = 'Data saver is on. The 3D city loads when you start typing.';
  document.addEventListener('focusin', (e) => { if (e.target.id === 'username') loadCity(); }, { once: true });
} else if (document.readyState === 'complete') schedule(loadCity);
else addEventListener('load', () => schedule(loadCity), { once: true });

addEventListener('pointermove', (e) => city?.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1), { passive: true });
let lastW = innerWidth;
let lastH = innerHeight;
let rz = 0;
addEventListener('resize', () => {
  clearTimeout(rz);
  rz = setTimeout(() => {
    // Ignore the small height changes caused by mobile browser bars.
    if (innerWidth !== lastW || Math.abs(innerHeight - lastH) > 140) { lastW = innerWidth; lastH = innerHeight; city?.resize(); }
  }, 120);
});

async function initMinimap() {
  if (minimap || !city) return;
  const host = $('#minimap');
  host.hidden = false;
  try {
    const { createMinimap } = await import('./ui/minimap.js');
    host.tabIndex = 0;
    host.setAttribute('role', 'application');
    host.setAttribute('aria-label', 'Minimap. Use the arrow keys to move the view around the city.');
    host.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!step) return;
      e.preventDefault();
      if (!exploring) startExplore();
      const { cam } = city.getMapState();
      if (exploring) city.focusAt(cam.x + step[0] * 90, cam.z + step[1] * 90);
    });
    minimap = await createMinimap(host, city, {
      onSelect: (x, z) => { if (!exploring) startExplore(); if (exploring) city.focusAt(x, z); },
    });
  } catch (err) {
    console.warn('Minimap unavailable:', err);
    host.hidden = true;
  }
}

/** Motion (the vanilla "motion" library): panels and the route rail are driven by the scroll position. */
function initScrollFx() {
  stopScrollFx.forEach((stop) => stop());
  stopScrollFx = [];
  if (reduced || page !== 'home') return;
  document.querySelectorAll('.stage .panel').forEach((panel) => {
    const anim = mAnimate(panel,
      { opacity: [0, 1, 1, 0], transform: ['translateY(56px)', 'translateY(0px)', 'translateY(0px)', 'translateY(-56px)'] },
      { ease: 'linear', times: [0, 0.2, 0.8, 1] });
    stopScrollFx.push(mScroll(anim, { target: panel, offset: ['start end', 'end start'] }));
  });
  const fill = $('#route i');
  if (fill) stopScrollFx.push(mScroll(mAnimate(fill, { transform: ['scaleY(0)', 'scaleY(1)'] }, { ease: 'linear' })));
}

/** Sit the city beside the headline on the home page, centred everywhere else. */
function applyPageView() {
  if (!city) return;
  const target = page === 'home' && !exploring && city.mode === 'idle' ? 1 : 0;
  animate(city.view, { shift: target, duration: reduced ? 10 : 900, ease: 'inOutCubic' });
}

function onCityFrame(t) {
  // Altitude readout: the plane's height during the flight, then the tower's height once landed.
  const show = !exploring && (t.mode === 'flying' || t.mode === 'arrived');
  const altEl = $('#alt');
  if (altEl.hidden === show) altEl.hidden = !show;
  if (show) {
    const label = t.mode === 'flying' ? 'Altitude' : 'Tower height';
    const val = `${fmt(Math.round(t.mode === 'flying' ? t.alt : towerHeight))} m`;
    if (label !== $('#alt-label').textContent) $('#alt-label').textContent = label;
    if (val !== altShown) { altShown = val; $('#alt-val').textContent = val; }
  }
  const tag = $('#tower-tag');
  if (t.visible && !exploring) {
    tag.hidden = false;
    tag.style.transform = `translate(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px)`;
  } else tag.hidden = true;
}

/* ------------------------------------------------------------ recent chips */
const RECENT_KEY = 'gitropolis:recent';
function readRecent() {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter(isValidUsername).slice(0, 3); } catch { return []; }
}
function remember(login) {
  try {
    const list = [login, ...readRecent().filter((u) => u.toLowerCase() !== login.toLowerCase())].slice(0, 3);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch { /* storage may be blocked */ }
  renderRecent();
}
function renderRecent() {
  const holder = $('#recent');
  if (!holder) return;
  holder.replaceChildren();
  const list = readRecent();
  if (!list.length) return;
  const lab = document.createElement('span');
  lab.className = 'recent-label';
  lab.textContent = 'Recent';
  holder.append(lab);
  for (const u of list) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.user = u; b.textContent = u;
    holder.append(b);
  }
}

/* ------------------------------------------------------------ fetch and fly */
async function run(login, demo) {
  if (busy) return;
  if (!login) { setStatus('Enter a GitHub username to start.', { error: true }); $('#username')?.focus(); return; }
  if (!isValidUsername(login)) { setStatus('That does not look like a GitHub username. Use letters, numbers and single hyphens.', { error: true }); $('#username')?.focus(); return; }
  busy = true;
  const btn = $('#fly-btn');
  if (btn) { btn.disabled = true; $('.btn-label', btn).textContent = 'Scanning…'; }
  setStatus(`Looking up @${login}…`);
  try {
    const { profile, days, source } = demo
      ? { profile: { login, name: login, avatar: '', url: `https://github.com/${login}`, followers: null, following: null, repos: null }, days: demoContributions(login) }
      : await fetchDeveloper(login);
    if (source === 'direct') toast('Server unavailable: read from GitHub directly');
    const stats = summarize(days);
    current = { profile, stats, days, demo };
    setStatus('');
    if (page === 'home') {
      // The landing page carries the guide. The flight happens on the city view, which shows only the city.
      pendingFly = true;
      await barba.go(`/city/?u=${encodeURIComponent(profile.login)}`);
    } else {
      await takeOff();
    }
  } catch (err) {
    const code = err instanceof GhError ? err.code : 'network';
    const msg = err instanceof GhError ? err.message : 'Something went wrong while contacting GitHub.';
    setStatus(msg, { error: true, demo: code === 'network' || code === 'rate-limit' ? () => run(login, true) : null });
  } finally {
    busy = false;
    const b = $('#fly-btn');
    if (b) { b.disabled = false; $('.btn-label', b).textContent = 'Fetch and fly'; }
  }
}

async function takeOff() {
  const { profile, stats, demo } = current;
  if (exploring) stopExplore();
  remember(profile.login);
  if (page === 'city') history.replaceState(null, '', `/city/?u=${encodeURIComponent(profile.login)}`);
  document.title = `@${profile.login}'s GitHub tower – Gitropolis`;
  $('#tag-text').textContent = `@${profile.login} · ${fmt(stats.total)}`;
  const c = await loadCity();
  body.classList.add('flying');
  scroller.stop();
  if (c) {
    animate(c.view, { shift: 0, duration: reduced ? 10 : 1800, ease: 'inOutCubic' });
    await c.flyTo({ login: profile.login, total: stats.total, weeks: stats.weeks });
  }
  body.classList.replace('flying', 'arrived');
  scroller.start();
  showCard(profile, stats, demo, c);
}

/* ------------------------------------------------------------ profile panel */
/** A GitHub-style contribution graph: one column per week (Sunday first), one row per weekday. */
function buildHeat(days) {
  const heat = $('#heat');
  const months = $('#heat-months');
  heat.replaceChildren();
  months.replaceChildren();
  if (!days.length) return { cols: 0 };
  const offset = new Date(`${days[0].date}T00:00:00`).getDay();
  const max = Math.max(1, ...days.map((d) => d.count));
  const cols = Math.ceil((days.length + offset) / 7);
  $('#tower-card').style.setProperty('--cols', cols);
  for (let i = 0; i < offset; i++) { const b = document.createElement('i'); b.className = 'blank'; heat.append(b); }
  let peakIdx = -1;
  days.forEach((d, n) => {
    const cell = document.createElement('i');
    const level = d.count === 0 ? 0 : Math.min(4, 1 + Math.floor((3.99 * d.count) / max));
    cell.dataset.l = level;
    cell.title = `${d.count} contribution${d.count === 1 ? '' : 's'} on ${fmtDate(d.date)}`;
    if (d.count === max && peakIdx < 0 && max > 1) { cell.classList.add('peak'); peakIdx = n; }
    heat.append(cell);
  });
  // Month labels over the first week that starts in each month.
  let lastMonth = -1;
  let lastCol = -10;
  for (let c = 0; c < cols; c++) {
    const idx = Math.max(0, c * 7 - offset);
    const d = new Date(`${days[Math.min(idx, days.length - 1)].date}T00:00:00`);
    if (d.getMonth() !== lastMonth && c - lastCol >= 3 && c <= cols - 3) {
      const span = document.createElement('span');
      span.textContent = d.toLocaleDateString('en-US', { month: 'short' });
      span.style.gridColumnStart = c + 1;
      months.append(span);
      lastCol = c;
    }
    lastMonth = d.getMonth();
  }
  heat.setAttribute('aria-label', `Contribution graph: ${fmt(days.reduce((a, d) => a + d.count, 0))} contributions over ${cols} weeks, busiest day ${fmt(max)}`);
  return { cols };
}

function showCard(profile, stats, demo, c) {
  const card = $('#tower-card');
  const H = Math.round(heightFor(stats.total));
  towerHeight = H;
  const named = profile.name && profile.name !== profile.login;
  $('#card-name').textContent = named ? profile.name : `@${profile.login}`;
  $('#card-sub').textContent = named ? `@${profile.login} · your tower` : 'Your tower';
  const img = $('#card-avatar');
  if (profile.avatar) { img.src = profile.avatar; img.alt = `${profile.login}'s GitHub avatar`; img.hidden = false; } else { img.hidden = true; img.removeAttribute('src'); }
  $('#stat-height').textContent = `${fmt(H)} m`;
  $('#stat-repos').textContent = fmt(profile.repos);
  $('#stat-followers').textContent = fmt(profile.followers);
  $('#stat-following').textContent = fmt(profile.following);
  $('#stat-active').textContent = `${fmt(stats.active)} of ${fmt(stats.dayCount)}`;
  $('#stat-streak').textContent = `${fmt(stats.bestStreak)} ${stats.bestStreak === 1 ? 'day' : 'days'}`;
  const days = current.days;
  $('#stat-period').textContent = days.length ? `${fmtDate(days[0].date)} to ${fmtDate(days[days.length - 1].date)}` : 'n/a';
  $('#stat-peak').textContent = stats.peak.count ? `${fmt(stats.peak.count)} on ${fmtDate(stats.peak.date)}` : 'None yet';
  $('#stat-link').href = profile.url || `https://github.com/${encodeURIComponent(profile.login)}`;
  const rank = $('#stat-rank');
  if (c && stats.total > 0) {
    const pct = Math.round(c.percentileFor(stats.total) * 100);
    rank.textContent = `Taller than ${pct}% of the simulated skyline (${fmt(c.stats.residents)} towers).`;
  } else if (stats.total === 0) rank.textContent = 'No public contributions in the last 12 months yet, so the tower is just breaking ground.';
  else rank.textContent = '';
  $('#demo-flag').hidden = !demo;
  $('#btn-share').hidden = !!demo;

  const { cols } = buildHeat(current.days);
  requestAnimationFrame(() => { const sc = $('.heat-scroll'); if (sc) sc.scrollLeft = sc.scrollWidth; });

  // Phones start with the card collapsed so the tower stays visible.
  const compact = innerWidth < 900;
  setCardOpen(!compact);
  if (compact) $('#card-sub').textContent = `@${profile.login} · ${fmt(stats.total)} contributions`;

  card.hidden = false;
  const total = { v: 0 };
  const totalEl = $('#stat-total');
  totalEl.textContent = '0';
  if (reduced) { totalEl.textContent = fmt(stats.total); return; }
  animate(card, { opacity: [0, 1], translateY: [36, 0], duration: 900, ease: 'outExpo' });
  animate(total, { v: stats.total, duration: 1900, ease: 'outExpo', onUpdate: () => { totalEl.textContent = fmt(Math.round(total.v)); } });
  animate('#heat i:not(.blank)', { opacity: [0, 1], scale: [0.3, 1], delay: stagger(5, { grid: [cols, 7], from: 'first', axis: 'x', start: 300 }), duration: 500, ease: 'outBack' });
}

/* ------------------------------------------------------------ explore and inspect */
function startExplore() {
  if (!city || exploring || busy || city.mode === 'flying') { if (!city) toast('The city is still loading'); return; }
  exploring = true;
  body.classList.add('exploring');
  scroller.stop();
  toTop();
  city.enterExplore();
  animate(city.view, { shift: 0, duration: reduced ? 10 : 600, ease: 'inOutCubic' });
  $('#explore-bar').hidden = false;
  $('#tower-tag').hidden = true;
  $('#alt').hidden = true;
}

function stopExplore() {
  if (!exploring) return;
  exploring = false;
  body.classList.remove('exploring');
  city?.exitExplore();
  scroller.start();
  $('#explore-bar').hidden = true;
  $('#inspect').hidden = true;
  applyPageView();
}

function onPick(r) {
  const panel = $('#inspect');
  if (!r) { panel.hidden = true; return; }
  const h = Math.round(r.H);
  const login = r.login;
  $('#inspect-title').textContent = r.kind === 'sim' ? 'Simulated resident' : r.kind === 'hero' ? `@${login} (your tower)` : `@${login}`;
  $('#inspect-sub').textContent = r.kind === 'sim' ? 'Not a real account' : r.kind === 'hero' ? 'Searched developer' : 'Real sample developer';
  const av = $('#inspect-avatar');
  if (login) { av.src = `https://github.com/${encodeURIComponent(login)}.png?size=96`; av.alt = `${login}'s GitHub avatar`; av.hidden = false; } else { av.hidden = true; av.removeAttribute('src'); }
  $('#inspect-total').textContent = fmt(r.total);
  $('#inspect-height').textContent = `${fmt(h)} m`;
  const note = $('#inspect-note');
  if (r.kind === 'sim') note.textContent = `Taller than ${Math.round((r.percentile ?? 0) * 100)}% of the simulated skyline. This tower is made up to fill out the city.`;
  else if (r.kind === 'dev') note.textContent = `Cached total from ${sample.updated}. Fly there to load live data.`;
  else note.textContent = '';
  const fly = $('#inspect-fly');
  fly.hidden = r.kind !== 'dev';
  fly.dataset.login = login || '';
  fly.textContent = login ? `Fly to @${login}` : 'Fly';
  const link = $('#inspect-link');
  link.hidden = !login;
  if (login) link.href = `https://github.com/${encodeURIComponent(login)}`;
  panel.hidden = false;
}

addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && body.classList.contains('flying')) { city?.skipFlight(); return; }
  if (!exploring) return;
  const k = e.key;
  if (k === 'Escape') stopExplore();
  else if (k === 'ArrowLeft') city.nudge(0.18, 0, 1);
  else if (k === 'ArrowRight') city.nudge(-0.18, 0, 1);
  else if (k === 'ArrowUp') city.nudge(0, -0.1, 1);
  else if (k === 'ArrowDown') city.nudge(0, 0.1, 1);
  else if (k === '+' || k === '=') city.nudge(0, 0, 0.85);
  else if (k === '-' || k === '_') city.nudge(0, 0, 1.18);
  else return;
  e.preventDefault();
});

/* ------------------------------------------------------------ delegated events (the page body is swapped by Barba) */
document.addEventListener('submit', (e) => {
  if (!e.target.closest?.('#fly-form')) return;
  e.preventDefault();
  run(parseUsername($('#username').value), false);
});

document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
  if (a.hasAttribute('data-top')) { e.preventDefault(); scroller.scrollTo(0); return; }
  if (a.hash && a.pathname === location.pathname && page === 'home') {
    const el = document.querySelector(a.hash);
    if (el) { e.preventDefault(); scroller.scrollTo(el); }
  }
});

document.addEventListener('click', async (e) => {
  const t = e.target;
  if (t.closest?.('#skip-flight')) { city?.skipFlight(); return; }
  const chip = t.closest?.('.chip');
  if (chip) { $('#username').value = chip.dataset.user; $('#fly-form').requestSubmit(); return; }
  if (t.closest?.('#explore-btn, #btn-explore')) { startExplore(); return; }
  if (t.closest?.('#explore-done')) { stopExplore(); return; }
  if (t.closest?.('#inspect-close')) { $('#inspect').hidden = true; return; }
  const fly = t.closest?.('#inspect-fly');
  if (fly) { const login = fly.dataset.login; stopExplore(); if ($('#username')) $('#username').value = login; run(login, false); return; }
  if (t.closest?.('#card-toggle')) { setCardOpen($('#card-toggle').getAttribute('aria-expanded') !== 'true'); return; }
  if (t.closest?.('#btn-again')) { flyAnother(); return; }
  if (t.closest?.('#btn-share')) { share(); }
});

function resetTower() {
  current = null;
  $('#tower-card').hidden = true;
  city?.leaveTower();
  body.classList.remove('arrived', 'flying');
  if (city) animate(city.view, { shift: page === 'home' ? 1 : 0, duration: reduced ? 10 : 1200, ease: 'inOutCubic' });
}

function flyAnother() {
  resetTower();
  document.title = document.querySelector('meta[property="og:title"]')?.content || 'Gitropolis';
  if (page === 'city') history.replaceState(null, '', '/city/');
  scroller.scrollTo(0, { duration: reduced ? 0 : 1.2 });
  $('#username')?.select();
  setTimeout(() => $('#username')?.focus({ preventScroll: true }), 400);
}

async function share() {
  if (!current) return;
  const url = `${location.origin}/city/?u=${encodeURIComponent(current.profile.login)}`;
  const text = `Fly to @${current.profile.login}'s GitHub tower in Gitropolis`;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'Gitropolis', text, url }); return; }
    await navigator.clipboard.writeText(url);
    toast('Link copied');
  } catch (err) {
    if (err?.name !== 'AbortError') toast(url);
  }
}

/* ------------------------------------------------------------ page transitions (Barba.js) */
function updateHead(htmlString) {
  const doc = new DOMParser().parseFromString(htmlString, 'text/html');
  document.title = doc.title;
  for (const sel of ['meta[name="description"]', 'meta[name="robots"]', 'link[rel="canonical"]', 'meta[property="og:title"]', 'meta[property="og:description"]', 'meta[property="og:url"]', 'meta[name="twitter:title"]', 'meta[name="twitter:description"]']) {
    const n = doc.querySelector(sel);
    const c = document.querySelector(sel);
    if (n && c) { const attr = n.hasAttribute('href') ? 'href' : 'content'; c.setAttribute(attr, n.getAttribute(attr)); }
  }
  document.querySelectorAll('script[type="application/ld+json"]').forEach((el) => el.remove());
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((el) => {
    const s = document.createElement('script');
    s.type = 'application/ld+json';
    s.textContent = el.textContent;
    document.head.append(s);
  });
}

function onPage(ns) {
  page = ns;
  body.dataset.page = ns;
  if (ns === 'home') {
    renderRecent();
    if ($('#census-text')) $('#census-text').textContent = censusMsg;
    if (city && city.mode !== 'idle') resetTower(); // coming back to the landing page: the guide is for a fresh start
  }
  city?.setRoam(ns === 'home');
  initScrollFx();
  applyPageView();
  if (ns === 'home' && location.hash) setTimeout(() => { const el = document.querySelector(location.hash); if (el) scroller.scrollTo(el); }, 150);
  if (ns === 'city') {
    const login = parseUsername(new URLSearchParams(location.search).get('u') || '');
    if (pendingFly) { pendingFly = false; busy = true; takeOff().finally(() => { busy = false; }); }
    else if (login && isValidUsername(login) && !busy && (!city || city.mode === 'idle')) { const inp = $('#username'); if (inp) inp.value = login; run(login, false); }
  }
}

barba.init({
  prevent: ({ el }) => el.hasAttribute('data-barba-prevent') || el.hasAttribute('data-top') || el.target === '_blank' || /^(#|mailto:|tel:)/.test(el.getAttribute('href') || '') || (!!el.hash && el.pathname === location.pathname),
  timeout: 8000,
  transitions: [{
    name: 'page',
    async leave({ current: cur }) {
      if (exploring) stopExplore();
      stopScrollFx.forEach((stop) => stop());
      stopScrollFx = [];
      await animate(cur.container, { opacity: [1, 0], translateY: [0, -12], duration: reduced ? 1 : 240, ease: 'inQuad' });
    },
    beforeEnter({ next }) {
      next.container.style.opacity = '0';
      toTop();
    },
    async enter({ next }) {
      await animate(next.container, { opacity: [0, 1], translateY: [14, 0], duration: reduced ? 1 : 420, ease: 'outQuart' });
      next.container.style.opacity = '';
      next.container.style.transform = '';
    },
    afterEnter({ next }) {
      updateHead(next.html);
      onPage(next.namespace);
    },
  }],
});
// Barba only runs its enter hooks on navigation, so set up the first page ourselves.
onPage(page);

/* ------------------------------------------------------------ old share links */
// Links like /?u=torvalds now open the city view, which has no guide in the way.
if (page === 'home' && new URLSearchParams(location.search).get('u')) location.replace(`/city/${location.search}`);
