import { levels, milestones, snapshot } from '../studio.js';
import { drawSky } from '../skyline.js';
const $ = (s) => document.querySelector(s);
const fmt = (n) => (n == null ? '—' : n.toLocaleString('en-US'));
const tones = ['#54f2ad', '#87bdff'];
const el = (tag, cls, txt) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (txt !== undefined) node.textContent = txt;
  return node;
};
export function dashboard(people, redraw) {
  let tab = 'activity',
    version = 0;
  const profiles = $('#profiles'),
    data = $('#data');
  const full = people.map((p) => p.days.length);
  const period = people.map((p) => p.days.length);
  function current() {
    return people.map((p, i) => snapshot(p, period[i]));
  }
  function header(items) {
    profiles.replaceChildren();
    items.forEach((p, i) => {
      const row = el('div', 'who');
      row.style.setProperty('--tone', tones[i]);
      const { login, avatar } = p.profile;
      const initial = el('span', 'initial', login[0].toUpperCase());
      if (avatar) {
        const img = el('img');
        img.src = avatar;
        img.alt = '';
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => img.replaceWith(initial);
        row.append(img);
      } else row.append(initial);
      const id = el('div', 'identity'),
        name = el(p.demo ? 'strong' : 'a', null, '@' + login);
      if (!p.demo) {
        name.href = 'https://github.com/' + encodeURIComponent(login);
        name.target = '_blank';
        name.rel = 'noopener';
      }
      id.append(
        name,
        el(
          'small',
          null,
          (p.demo ? 'Demo data' : p.source === 'direct' ? 'Public mirror' : 'GitHub') +
            ' · ' +
            p.height +
            ' m',
        ),
      );
      const total = el('span', 'total', fmt(p.total));
      total.append(el('span', null, ' contributions'));
      row.append(id, total);
      profiles.append(row);
    });
  }
  function activity(p, wrap) {
    const metrics = el('div', 'metrics');
    for (const [label, n] of [
      ['Active days', p.active],
      ['Best streak', p.bestStreak + 'd'],
      ['Current streak', p.currentStreak + 'd'],
      ['Public repos', fmt(p.profile.repos)],
    ]) {
      const m = el('div', 'metric');
      m.append(el('small', null, label), el('b', null, n));
      metrics.append(m);
    }
    const card = el('div'),
      heat = el('div', 'heat'),
      intensity = levels(p.days);
    const offset = new Date(p.days[0].date + 'T00:00:00Z').getUTCDay();
    for (let i = 0; i < offset; i++) heat.append(el('span'));
    const caption = el('div', 'byline');
    const peak = p.peak.count ? 'Peak ' + fmt(p.peak.count) + ' on ' + p.peak.date : 'No activity yet';
    const info = p.days[0].date + ' – ' + p.days.at(-1).date + ' · ' + peak;
    caption.textContent = info;
    heat.role = 'img';
    heat.setAttribute('aria-label', info);
    p.days.forEach((d, i) => {
      const cell = el('i');
      cell.style.setProperty('--v', [0, 19, 42, 67, 100][intensity[i]] + '%');
      cell.title = d.date + ' · ' + fmt(d.count) + ' contributions';
      heat.append(cell);
    });
    heat.onpointerover = (e) => (caption.textContent = e.target.title || info);
    heat.onclick = heat.onpointerover;
    heat.onpointerleave = () => (caption.textContent = info);
    card.append(heat, caption);
    const earned = milestones(p);
    if (earned.length) card.append(el('div', 'byline', 'Milestones · ' + earned.join(' / ')));
    const { name, login, followers, following } = p.profile;
    if (followers != null)
      card.append(
        el(
          'div',
          'byline',
          [name !== login ? name : null, fmt(followers) + ' followers', fmt(following) + ' following']
            .filter(Boolean)
            .join(' · '),
        ),
      );
    wrap.append(metrics, card);
  }
  async function campus(p, wrap, i, v) {
    wrap.textContent = 'Loading public repositories…';
    try {
      let repos = people[i].repos;
      if (!repos) {
        if (p.demo)
          repos = ['Orbit', 'Fern', 'Seabird', 'Lumen', 'Vista'].map((name, j) => ({
            name,
            language: ['Python', 'Go', 'JavaScript', 'Rust', 'C++'][j],
            stars: [42, 7, 24, 62, 13][j],
            forks: j,
          }));
        else {
          const r = await fetch('/api/repos?u=' + encodeURIComponent(p.profile.login), {
            signal: AbortSignal.timeout(10000),
          });
          if (!r.ok) throw new Error();
          repos = (await r.json()).repos;
        }
        people[i].repos = repos;
      }
      if (v !== version) return;
      if (!repos.length) {
        wrap.textContent = 'No public repositories found.';
        return;
      }
      const bars = el('div', 'campus'),
        legend = el(
          'p',
          'byline',
          'Recent pushes · Height uses a logarithmic star scale. Select a repository for details.',
        );
      const max = Math.max(1, ...repos.map((x) => Math.log1p(x.stars)));
      for (const r of repos) {
        const bar = el('button', 'repo'),
          building = el('span');
        building.style.height = 18 + (100 * Math.log1p(r.stars)) / max + 'px';
        bar.append(el('small', null, '★ ' + fmt(r.stars)), building, el('b', null, r.name));
        bar.title = r.name + ' · ' + (r.language || 'Unspecified language');
        bar.onclick = () => {
          legend.textContent =
            r.name + ' · ' + (r.language || 'No primary language') + ' · ' + r.forks + ' forks ';
          if (!p.demo) {
            const a = el('a', null, 'View on GitHub ↗');
            a.href =
              'https://github.com/' +
              encodeURIComponent(p.profile.login) +
              '/' +
              encodeURIComponent(r.name);
            a.target = '_blank';
            a.rel = 'noopener';
            legend.append(a);
          }
        };
        bars.append(bar);
      }
      wrap.replaceChildren(bars, legend);
    } catch {
      wrap.textContent = 'Repository data is unavailable. Reopen this tab to retry.';
    }
  }
  function history(p, wrap, i) {
    const slider = el('input', 'timeline');
    slider.type = 'range';
    slider.min = 1;
    slider.max = full[i];
    slider.value = period[i];
    slider.setAttribute('aria-label', 'Days shown for ' + p.profile.login);
    const label = el('div', 'byline'),
      update = () => {
        period[i] = Number(slider.value);
        const view = current(),
          t = view[i];
        label.textContent =
          'Through ' + t.days.at(-1).date + ' · ' + fmt(t.total) + ' contributions · ' + t.height + ' m';
        header(view);
        redraw(view);
      };
    slider.oninput = update;
    wrap.append(el('div', null, '@' + p.profile.login + ' · Scrub through the last year'), slider, label);
    update();
  }
  function show(next) {
    version++;
    tab = next;
    document.querySelectorAll('[data-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
      b.setAttribute('aria-pressed', b.dataset.tab === tab);
    });
    full.forEach((n, i) => (period[i] = n));
    header(people);
    redraw(people);
    data.replaceChildren();
    people.forEach((p, i) => {
      const wrap = el('div', tab === 'campus' ? 'district' : tab);
      wrap.style.setProperty('--tone', tones[i]);
      if (people.length > 1 && tab !== 'history') wrap.append(el('div', 'byline', '@' + p.profile.login));
      data.append(wrap);
      if (tab === 'activity') activity(p, wrap);
      if (tab === 'campus') {
        const inner = el('div');
        wrap.append(inner);
        campus(p, inner, i, version);
      }
      if (tab === 'history') history(p, wrap, i);
    });
  }
  show('activity');
  return {
    show,
    current,
    get tab() {
      return tab;
    },
  };
}
export function download(blob, name) {
  if (!blob) return;
  const a = el('a');
  a.href = URL.createObjectURL(blob);
  a.download = name + '.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function poster(people, theme) {
  const c = el('canvas');
  c.width = 1500;
  c.height = 1000;
  drawSky(c, { poster: true, theme, people });
  const g = c.getContext('2d');
  g.fillStyle = '#050b18ed';
  g.fillRect(0, 785, 1500, 215);
  g.fillStyle = '#fff';
  g.font = 'bold 40px "Space Grotesk Variable", sans-serif';
  g.fillText('Gitropolis', 55, 75);
  g.font = '24px "Geist Mono Variable", monospace';
  g.fillText(people[0].demo ? 'SAMPLE DATA' : 'GITHUB ACTIVITY', 1170, 73);
  people.forEach((p, i) => {
    const x = people.length === 1 ? 750 : 470 + 560 * i;
    g.textAlign = 'center';
    g.fillStyle = tones[i];
    g.font = 'bold 43px "Space Grotesk Variable", sans-serif';
    g.fillText('@' + p.profile.login, x, 855, 540);
    g.fillStyle = 'white';
    g.font = '30px sans-serif';
    g.fillText(fmt(p.total) + ' contributions · ' + p.height + ' m', x, 907);
    g.fillStyle = '#bec9e4';
    g.font = '21px monospace';
    g.fillText(p.days[0].date + ' – ' + p.days.at(-1).date, x, 955);
  });
  c.toBlob((b) => download(b, 'Gitropolis-' + people.map((x) => x.profile.login).join('-')));
}
