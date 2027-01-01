import './style.css';
import { showCityMetadata } from './seo.js';
import {
  createIcons,
  BookOpen,
  GitCompareArrows,
  Box,
  CodeXml,
  ArrowUpRight,
  Settings2,
  Menu,
  ArrowRight,
  Play,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  Layers,
  Plane,
  Download,
  Share2,
  X,
  Camera,
  Search,
  ChevronDown,
} from 'lucide';
import { themePicker } from './ui/themes.js';
import { themeId } from './themes.js';
import { drawSky } from './skyline.js';
import { snapshot, names, sample } from './studio.js';
import { fetchDeveloper } from './github.js';
import { dashboard, poster, download } from './ui/dashboard.js';
import { flightNav } from './ui/flight-nav.js';
import { minimap } from './ui/minimap.js';

const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];

const mobile = matchMedia('(max-width:799px), (pointer:coarse)');
const opts = {
  quality: 'auto',
  palette: 'midnight',
  auto: !navigator.connection?.saveData,
  motion: matchMedia('(prefers-reduced-motion:reduce)').matches,
};
try {
  Object.assign(opts, JSON.parse(localStorage.getItem('gitropolis:v2') || '{}'));
} catch {}
opts.palette = themeId(opts.palette);
function persist() {
  try {
    localStorage.setItem('gitropolis:v2', JSON.stringify(opts));
  } catch {}
}
document.body.classList.toggle('reduce', opts.motion);
let people = [],
  panel,
  city,
  mode = 'flat',
  cam = 'Orbit',
  flying = false,
  lookup = 0,
  renderId = 0,
  notice,
  resizeTimer,
  activeSearch;
const card = $('#dashboard'),
  quick = $('#city-search'),
  query = $('#next-user');
const scene = $('#world'),
  sky = $('#sky'),
  note = $('#stage-note');
function toast(message) {
  clearTimeout(notice);
  $('#status').textContent = message;
  $('#status').hidden = false;
  notice = setTimeout(() => ($('#status').hidden = true), 4400);
}
let homeSkyKey;
function draw(items = people) {
  cancelAnimationFrame(renderId);
  renderId = requestAnimationFrame(() => {
    if (!people.length) {
      if (!$('.scene').classList.contains('ready')) {
        // ResizeObserver also fires on initial layout. Reuse the current bitmap.
        const key = [sky.clientWidth, sky.clientHeight, devicePixelRatio, opts.palette].join(':');
        if (key !== homeSkyKey) {
          drawSky(sky, { home: true, theme: opts.palette });
          homeSkyKey = key;
        }
      }
      city?.resize();
      city?.sky(opts.palette);
    } else if (mode === 'flat') drawSky($('#flat'), { people: items, theme: opts.palette });
    else city?.resize();
  });
}
const observer = new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => draw(panel?.current()), 100);
});
observer.observe($('.scene'));
observer.observe($('#stage'));
const picker = themePicker(opts.palette, (id) => {
  opts.palette = id;
  persist();
  if (people.length) city?.sky(id);
  draw(panel?.current());
});
for (const modal of all('dialog')) {
  const close = document.createElement('button');
  close.className = 'close';
  close.setAttribute('aria-label', 'Close');
  close.innerHTML = '<i data-lucide="x"></i>';
  close.onclick = () => modal.close();
  modal.append(close);
  modal.addEventListener('click', (e) => {
    if (e.target === modal && e.clientX !== 0) {
      const r = modal.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        modal.close();
    }
  });
}
createIcons({
  icons: {
    BookOpen,
    GitCompareArrows,
    Box,
    CodeXml,
    ArrowUpRight,
    Settings2,
    Menu,
    ArrowRight,
    Play,
    LayoutGrid,
    ChevronLeft,
    ChevronRight,
    Layers,
    Plane,
    Download,
    Share2,
    X,
    Camera,
    Search,
    ChevronDown,
  },
});
for (const b of all('[data-open]'))
  b.onclick = () => {
    $('#menu').close();
    const id = b.dataset.open;
    if (id === 'settings') {
      picker.edit();
      $('#quality').value = opts.quality;
      for (const key of ['motion', 'auto']) $('#' + key).checked = opts[key];
    }
    if (id === 'compare') {
      $('#pair').first.value = people[0]?.demo ? '' : people[0]?.profile.login || $('#username').value;
      $('#pair').second.value = people[1] && !people[1].demo ? people[1].profile.login : '';
      $('#pair .error').textContent = '';
    }
    $('#' + id).showModal();
  };
$('#apply').onclick = () => {
  const reset = opts.quality !== $('#quality').value || opts.motion !== $('#motion').checked;
  opts.quality = $('#quality').value;
  for (const key of ['motion', 'auto']) opts[key] = $('#' + key).checked;
  picker.save();
  $('#settings').close();
  if (reset) {
    location.reload();
    return;
  }
  document.body.classList.toggle('reduce', opts.motion);
  if (people.length === 1) $('#switch').hidden = noGL || opts.quality === 'flat';
};
function collapsed(value) {
  $('#details').hidden = value;
  $('#collapse').setAttribute('aria-expanded', String(!value));
  draw(panel?.current());
}
$('#collapse').onclick = () => collapsed(!$('#details').hidden);
for (const b of all('[data-tab]'))
  b.onclick = () => {
    if (b.dataset.tab === 'history') flatMode();
    $('#details').scrollTop = 0;
    panel.show(b.dataset.tab);
  };
function controls() {
  const busy = flying || mode === 'preparing';
  card.hidden = !people.length || busy;
  $('#photo').hidden = busy;
  $('#studio').classList.toggle('in-flight', busy);
  const live = mode === 'world';
  scene.hidden = !live;
  $('#flat').hidden = live;
  $('#controls').hidden = !live;
  $('#skip').hidden = !flying;
  $('#flight-nav').hidden = !flying || opts.motion;
  $('#cams').hidden = flying;
  $('#map').hidden = !live || flying || cam === 'Street';
  $('#street').hidden = cam !== 'Street';
  $('#move').hidden = !['Satellite', 'Drone'].includes(cam);
  $('#inspect').hidden = true;
  $('#tag').hidden = true;
  for (const b of all('[data-mode]')) b.classList.toggle('active', b.dataset.mode === mode);
  for (const b of all('[data-cam]')) b.classList.toggle('active', b.dataset.cam === cam);
}
function flatMode() {
  flightId++;
  $('[data-mode=world]').disabled = false;
  city?.skipFlight();
  city?.pause(true);
  mode = 'flat';
  flying = false;
  controls();
  note.textContent = '';
  draw(panel?.current());
}
function camera(name) {
  if (mode !== 'world' || flying) return;
  cam = name;
  city.cameraMode(cam);
  $('#street').value = 40;
  controls();
}
for (const b of all('[data-cam]')) b.onclick = () => camera(b.dataset.cam);
for (const b of all('[data-pan]')) b.onclick = () => city.pan(...b.dataset.pan.split(',').map(Number));
$('#street').oninput = (e) => city.setScroll(e.target.value / 100);
$('#skip').onclick = () => city?.skipFlight();
$('#capture').onclick = () =>
  city.takePhoto((blob) =>
    blob ? download(blob, 'Gitropolis-photo') : toast('Could not save the frame.'),
  );
$('#save').onclick = () => poster(panel.current(), opts.palette);
quick.onsubmit = (e) => {
  e.preventDefault();
  run([query.value], false, quick);
};
query.onkeydown = (e) => {
  if (e.key === 'Escape') {
    query.blur();
    quick.querySelector('.error').textContent = '';
  }
};
query.oninput = () => {
  if (!quick.querySelector('button').disabled) quick.querySelector('.error').textContent = '';
};
window.addEventListener('keydown', (e) => {
  if (e.key === '/' && !quick.hidden && !$('dialog[open]') && !e.target.matches('input,select,textarea')) {
    e.preventDefault();
    query.focus();
    query.select();
  }
});
$('#share').onclick = async () => {
  try {
    if (navigator.share && mobile.matches)
      await navigator.share({ title: 'Gitropolis', url: location.href });
    else {
      await navigator.clipboard.writeText(location.href);
      toast('Link copied');
    }
  } catch (e) {
    if (e.name !== 'AbortError') window.prompt('Copy your skyline link', location.href);
  }
};
let rotation = 0;
scene.addEventListener(
  'wheel',
  (e) => {
    if (mode !== 'world' || cam !== 'Orbit' || flying) return;
    e.preventDefault();
    rotation = (rotation + 1 + e.deltaY / 2800) % 1;
    city.setScroll(rotation);
  },
  { passive: false },
);
let drag;
scene.onpointerdown = (e) => {
  if (mode === 'world' && cam === 'Orbit' && !flying) {
    drag = e.clientX;
    scene.setPointerCapture(e.pointerId);
  }
};
scene.onpointermove = (e) => {
  if (drag == null || cam !== 'Orbit') return;
  rotation = (rotation + 1 + (e.clientX - drag) / 900) % 1;
  drag = e.clientX;
  city.setScroll(rotation);
};
scene.onpointerup = scene.onpointercancel = () => (drag = null);
window.addEventListener('keydown', (e) => {
  if (mode !== 'world' || $('dialog[open]') || e.target.matches('input,select')) return;
  if (e.key === 'Escape') {
    if (flying) city.skipFlight();
    else camera('Orbit');
    return;
  }
  const move = {
    ArrowLeft: [0.2, 0],
    ArrowRight: [-0.2, 0],
    ArrowDown: [0, 0.1],
    ArrowUp: [0, -0.1],
    '+': [0, 0, 0.82],
    '-': [0, 0, 1.22],
  }[e.key];
  if (move && !flying) {
    e.preventDefault();
    if (!city.exploring) camera('Drone');
    city.nudge(...move);
  }
});
function connect() {
  const guide = flightNav($('#flight-nav'), city);
  const paint = minimap($('#map'), city, (x, z) => {
    if (!city.exploring) camera('Drone');
    city.focusAt(x, z);
  });
  const tag = $('#tag');
  city.onFrame = (t) => {
    if (mode !== 'world') return;
    if (flying) guide(people[0].profile.login);
    else paint();
    tag.hidden = !t.visible || cam !== 'Orbit' || flying || t.y < 108 || t.y > scene.clientHeight - 64;
    if (!tag.hidden) tag.style.transform = 'translate(-50%,-100%) translate(' + t.x + 'px,' + t.y + 'px)';
  };
  city.onPick = (r) => {
    const el = $('#inspect');
    el.hidden = !r;
    if (!r) return;
    el.textContent =
      (r.kind === 'sim' ? 'Simulated' : r.kind === 'dev' ? 'Cached @' + r.login : 'Your tower') +
      ' · ' +
      r.total.toLocaleString() +
      ' contributions' +
      (r.kind === 'dev' ? ' ↗' : ' ×');
    el.onclick = () => {
      el.hidden = true;
      if (r.kind === 'dev') run([r.login], false, quick);
    };
  };
  scene.addEventListener('webglcontextlost', () => {
    noGL = true;
    if (!people.length) {
      $('.scene').classList.remove('ready');
      scene.hidden = true;
      city?.pause(true);
      draw();
      return;
    }
    flatMode();
    $('#switch').hidden = true;
    toast('Graphics interrupted. Showing the 2D skyline.');
    $('[data-mode=world]').hidden = true;
  });
}
let flightId = 0;
let noGL = false,
  loader;
async function loadEngine() {
  if (noGL || !window.WebGL2RenderingContext) {
    noGL = true;
    throw new Error('WebGL 2 unavailable');
  }
  // Let Babylon create and validate the only context on the actual city canvas.
  return (loader ??= import('./scene/city.js'));
}
function mountCity(createCity, container) {
  container.prepend(scene);
  scene.hidden = false;
  if (!city) {
    const lowPower =
      opts.quality === 'low' ||
      (opts.quality === 'auto' && (mobile.matches || navigator.deviceMemory <= 4));
    try {
      city = createCity(scene, { lowPower, reducedMotion: opts.motion });
    } catch (error) {
      noGL = true;
      throw error;
    }
    city.sky(opts.palette);
    connect();
  } else {
    city.pause(false);
  }
}

// Yield between module evaluation and scene construction. A search reuses the
// same module immediately and takes priority over the background preview.
let lastTyping = -Infinity;
$('#username').addEventListener('input', () => (lastTyping = performance.now()));
function previewIdle() {
  return new Promise((resolve) => {
    function check() {
      if (people.length || noGL) return resolve();
      if (document.hidden) {
        document.addEventListener('visibilitychange', check, { once: true });
        return;
      }
      const delay = 350 - (performance.now() - lastTyping);
      if (delay > 0) return setTimeout(check, delay);
      resolve();
    }
    if (window.requestIdleCallback) window.requestIdleCallback(check, { timeout: 750 });
    else setTimeout(check, 32);
  });
}
async function preview() {
  if (people.length || opts.quality === 'flat' || navigator.connection?.saveData) return;
  try {
    await previewIdle();
    if (people.length || noGL) return;
    const { createCity } = await loadEngine();
    await previewIdle();
    if (people.length || noGL) return;
    mountCity(createCity, $('.scene'));
    city.preview();
    // Keep the illustrated city in place until the first rendered preview frame.
    const update = city.onFrame;
    city.onFrame = (t) => {
      city.onFrame = update;
      if (!people.length && !noGL) $('.scene').classList.add('ready');
      update(t);
    };
  } catch {
    if (!people.length) {
      scene.hidden = true;
      city?.pause(true);
      $('.scene').classList.remove('ready');
    }
  }
}
$('#hero').addEventListener('pointermove', (event) => {
  if (city && !people.length && !opts.motion && event.pointerType === 'mouse') {
    city.setPointer((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1);
  }
});
async function start3D() {
  if (mode !== 'flat' || people.length !== 1 || opts.quality === 'flat' || noGL) return;
  const token = ++flightId;
  mode = 'preparing';
  controls();
  if (panel.tab === 'history') panel.show('activity');
  const button = $('[data-mode=world]');
  button.disabled = true;
  note.textContent = 'Preparing the city…';
  try {
    const { createCity } = await loadEngine();
    if (token !== flightId) return;
    const cold = !city;
    mountCity(createCity, $('#stage'));
    city.setPointer(0, 0);
    if (cold) city.intro();
    mode = 'world';
    cam = 'Orbit';
    flying = true;
    controls();
    note.textContent = '';
    city.sky(opts.palette);
    city.setScroll(0);
    rotation = 0;
    city.cameraMode('Orbit');
    const p = people[0];
    $('#tag').textContent = '@' + p.profile.login + ' · ' + p.height + ' m';
    // The animation resolves after arrival, including Skip and reduced motion.
    await city.flyTo({ login: p.profile.login, total: p.total, weeks: p.weeks });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (token !== flightId || mode !== 'world') return;
    flying = false;
    controls();
  } catch (error) {
    if (token !== flightId) return;
    console.warn('3D view unavailable', error);
    flatMode();
    toast('3D is unavailable here. Your 2D skyline is ready.');
    button.hidden = true;
    $('#switch').hidden = true;
  } finally {
    if (token === flightId) button.disabled = false;
  }
}
$('[data-mode=world]').onclick = start3D;
$('[data-mode=flat]').onclick = () => {
  flatMode();
};
async function run(raw, demo = false, form = $('#search'), direct = false) {
  const err = form.querySelector('.error'),
    btn = form.querySelector('button');
  err.textContent = '';
  let ids;
  try {
    ids = names(raw);
  } catch (e) {
    err.textContent = e.message;
    return;
  }
  const serial = ++lookup;
  activeSearch?.abort();
  activeSearch = new AbortController();
  const signal = AbortSignal.any([activeSearch.signal, AbortSignal.timeout(19000)]);
  btn.disabled = true;
  if (!demo) err.textContent = 'Reading public contributions…';
  try {
    const results = await Promise.all(
      ids.map(async (id) => snapshot(demo ? sample(id) : await fetchDeveloper(id, signal))),
    );
    if (serial !== lookup) return;
    const slide =
      !people.length &&
      !direct &&
      !opts.motion &&
      ids.length === 1 &&
      opts.auto &&
      opts.quality !== 'flat' &&
      !noGL;
    const enter = () => {
      if (serial !== lookup) return;
      flatMode();
      picker.close();
      people = results;
      quick.hidden = false;
      query.value = '';
      query.blur();
      quick.querySelector('.error').textContent = '';
      card.scrollTop = 0;
      $('#details').scrollTop = 0;
      document.body.classList.add('browsing');
      $('#compare').close();
      $('#landing').hidden = true;
      $('#studio').hidden = false;
      $('#share').hidden = demo;
      $('#switch').hidden = ids.length > 1 || opts.quality === 'flat' || noGL;
      $('[data-mode=world]').hidden = opts.quality === 'flat';
      const params = demo
        ? new URLSearchParams({ demo: ids.length === 1 ? 'solo' : 'pair' })
        : new URLSearchParams({ u: ids[0] });
      if (!demo && ids.length === 2) params.set('vs', ids[1]);
      history[direct ? 'replaceState' : 'pushState'](null, '', '/city/?' + params.toString());
      showCityMetadata(ids);
      panel = dashboard(people, draw);
      collapsed(false);
      window.scrollTo(0, 0);
      if (ids.length === 1 && opts.auto && opts.quality !== 'flat' && !noGL) start3D();
      else controls();
    };
    if (slide && document.startViewTransition) {
      const transition = document.startViewTransition(enter);
      transition.ready.catch(() => {}); // The browser can skip the slide in a background tab.
      await transition.updateCallbackDone;
    } else if (slide && $('#landing').animate) {
      await $('#landing').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-100%)' }], {
        duration: 400,
        easing: 'ease-in',
      }).finished;
      enter();
      $('#studio').animate([{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], {
        duration: 450,
        easing: 'ease-out',
      });
    } else enter();
  } catch (e) {
    if (serial !== lookup) return;
    err.textContent =
      e.name === 'TimeoutError'
        ? 'The request timed out. Retry or explore the demo.'
        : e.message || 'Lookup failed. Try the demo.';
    if (form === $('#pair') && !$('#compare').open) $('#compare').showModal();
  } finally {
    btn.disabled = false;
    if (err.textContent === 'Reading public contributions…') err.textContent = '';
  }
}
$('#search').onsubmit = (e) => {
  e.preventDefault();
  run([$('#username').value]);
};
$('#compare').addEventListener('close', () => {
  if ($('#pair button').disabled) {
    lookup++;
    activeSearch?.abort();
  }
});
$('#pair').onsubmit = (e) => {
  e.preventDefault();
  run([e.target.first.value, e.target.second.value], false, e.target);
};
for (const b of all('[data-user]'))
  b.onclick = () => {
    $('#username').value = b.dataset.user;
    $('#search').requestSubmit();
  };
const demoNames = ['Nova', 'Orion'];
$('#demo').onclick = () => run(demoNames.slice(0, 1), true);
$('#pairDemo').onclick = () => run(demoNames, true, $('#pair'));
window.onpopstate = () => location.reload();
const q = new URLSearchParams(location.search);
draw();
if (q.has('demo')) run(demoNames.slice(0, q.get('demo') === 'pair' ? 2 : 1), true, $('#search'), true);
else if (q.get('u')) {
  $('#username').value = q.get('u');
  const ids = [q.get('u')];
  if (q.get('vs')) {
    ids.push(q.get('vs'));
    $('#pair').first.value = ids[0];
    $('#pair').second.value = ids[1];
    $('#compare').showModal();
  }
  run(ids, false, ids.length === 2 ? $('#pair') : $('#search'), true);
} else requestAnimationFrame(() => requestAnimationFrame(preview));
