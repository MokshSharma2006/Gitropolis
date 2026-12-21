import { previewPath, themes, themeIds, stepTheme } from '../themes.js';

// Each preview is a frame of the same Babylon scene. No extra WebGL contexts.
function themeGrid(container, onSelect) {
  const buttons = themeIds.map((id) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'theme-tile';
    button.dataset.theme = id;
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    const caption = document.createElement('span');
    caption.textContent = themes[id].name;
    const check = document.createElement('i');
    check.className = 'theme-check';
    check.setAttribute('aria-hidden', 'true');
    button.append(img, caption, check);
    button.onclick = () => onSelect(id);
    container.append(button);
    return button;
  });
  function select(id) {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.theme === id));
    }
  }
  function show(id) {
    for (const button of buttons) {
      const img = button.querySelector('img');
      if (!img.hasAttribute('src')) img.src = previewPath(button.dataset.theme);
    }
    select(id);
  }
  return { show, select };
}

export function themePicker(initial, apply) {
  const root = document.querySelector('.switcher');
  const trigger = document.querySelector('#theme-toggle');
  const action = document.querySelector('#theme-action-label');
  const panel = document.querySelector('#theme-panel');
  const thumb = document.querySelector('#theme-thumb');
  const label = document.querySelector('#skyname');
  let current = initial,
    draft = initial;
  const gallery = themeGrid(document.querySelector('#theme-grid'), (id) => {
    commit(id);
    close(true);
  });
  const settings = themeGrid(document.querySelector('#palette'), (id) => {
    draft = id;
    settings.select(id);
  });
  function refresh() {
    label.textContent = themes[current].name;
    thumb.src = previewPath(current);
    gallery.select(current);
  }
  function commit(id) {
    current = id;
    refresh();
    apply(id);
  }
  function close(restoreFocus = false) {
    panel.hidden = true;
    action.textContent = 'Change theme';
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }
  function open() {
    gallery.show(current);
    panel.hidden = false;
    action.textContent = 'Close themes';
    trigger.setAttribute('aria-expanded', 'true');
    const active = panel.querySelector('[aria-pressed="true"]');
    active.focus({ preventScroll: true });
    active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  trigger.onclick = () => (panel.hidden ? open() : close());
  document.querySelector('#dismiss-themes').onclick = () => close(true);
  document.querySelector('#prev').onclick = () => commit(stepTheme(current, -1));
  document.querySelector('#next').onclick = () => commit(stepTheme(current, 1));
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      event.preventDefault();
      close(true);
    }
  });
  function outside(event) {
    if (!panel.hidden && !root.contains(event.target)) close();
  }
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
  refresh();
  return {
    edit() {
      close();
      draft = current;
      settings.show(draft);
    },
    save() {
      commit(draft);
    },
    close,
  };
}
