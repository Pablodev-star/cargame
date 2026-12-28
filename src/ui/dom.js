// Ayudas mínimas para construir la interfaz.
import { audio } from '../audio/audio.js';

export const ui = document.getElementById('ui');

/** h('div.clase', {props}, ...hijos) */
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.');
  const e = document.createElement(name || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'html') e.innerHTML = v;
    else if (k === 'style') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? e.style.setProperty(a, b) : (e.style[a] = b);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false));
  return e;
}

export function button(label, cls, fn, props = {}) {
  return h('button.btn' + (cls ? '.' + cls : ''), {
    ...props,
    onclick: (ev) => {
      audio.unlock();
      audio.fx(cls?.includes('back') ? 'back' : 'click');
      fn(ev);
    },
  }, ...(Array.isArray(label) ? label : [label]));
}

const P = {
  play: 'M7 4.5v15l13-7.5z', back: 'M14.5 4 6.5 12l8 8 2.3-2.3L11 12l5.8-5.7z', pause: 'M6 4.5h4.5v15H6zM13.5 4.5H18v15h-4.5z',
  up: 'M12 3.5 21 16.5l-9-3.6-9 3.6z', down: 'M12 20.5 3 7.5l9 3.6 9-3.6z', left: 'M3.5 12 16.5 3l-3.6 9 3.6 9z', right: 'M20.5 12 7.5 21l3.6-9-3.6-9z',
  pen: 'M4 20l1-5L15.5 4.5l4 4L9 19zM3 21h18v1.6H3z', dots: 'M5 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm14-6a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm0 12a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM7 11l10-5M7 13l10 5',
  cone: 'M10.5 3h3l5 15H21v3H3v-3h2.5z', undo: 'M9 4 3.5 9.5 9 15v-3.6h5a3.3 3.3 0 0 1 0 6.6H8v3h6a6.3 6.3 0 0 0 0-12.6H9z', gear: 'M10 2h4l.6 3 2.2 1.2 2.8-1 2 3.5L19.300 11v2l2.300 2.300-2 3.500-2.800-1L14.600 19l-.6 3h-4l-.6-3-2.200-1.200-2.800 1-2-3.500L4.700 13v-2L2.400 8.700l2-3.500 2.800 1L9.400 5zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z',
  plus: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z', minus: 'M4 10h16v4H4z', flag: 'M5 3h2v18H5zM8 4h12l-3 4 3 4H8z', full: 'M4 4h6v3H7v3H4zM14 4h6v6h-3V7h-3zM4 14h3v3h3v3H4zM17 14h3v6h-6v-3h3z',
};
export const icon = (n) => h('span', { style: { display: 'contents' }, html: `<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true">${n === 'dots' ? `<path d="${P[n]}" stroke="currentColor" stroke-width="1.6"/>` : `<path d="${P[n]}"/>`}</svg>` });

export function seg(options, value, fn) {
  const box = h('div.seg');
  const draw = (v) => box.replaceChildren(...options.map(([id, label]) => h('button', {
    className: id === v ? 'on' : '', 'aria-pressed': String(id === v),
    onclick: () => {
      audio.fx('click');
      draw(id);
      fn(id);
    },
  }, label)));
  draw(value);
  return box;
}

export function sheet(title, body, foot, onclose) {
  const close = () => {
    veil.remove();
    onclose?.();
  };
  const veil = h('div.veil', { onclick: (e) => e.target === veil && close() },
    h('div.panel.sheet', { role: 'dialog', 'aria-label': title }, h('h2', null, title), h('div.scroll', null, body), h('div.foot', null, foot(close))));
  ui.append(veil);
  return close;
}

export function confirmSheet(title, text, yes, fn) {
  sheet(title, h('p', null, text), (close) => [button('Cancelar', 'back', close), button(yes, 'bad', () => {
    close();
    fn();
  })]);
}

export function toast(text) {
  ui.querySelector('.toast')?.remove();
  const t = h('div.toast', { role: 'status' }, text);
  ui.append(t);
  setTimeout(() => t.remove(), 2600);
}

export const coins = (n) => h('div.coins', null, h('i.coin'), h('span', null, String(n)));

export function fmt(t) {
  if (t == null || !isFinite(t)) return '–';
  const c = Math.round(t * 100), m = Math.floor(c / 6000), s = Math.floor(c / 100) % 60;
  return `${m}:${String(s).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Cortinilla circular entre escenas. */
export async function wipe(fn) {
  const w = document.getElementById('wipe');
  w.classList.add('on');
  audio.fx('whoosh');
  await wait(380);
  await fn();
  await wait(60);
  w.classList.remove('on');
}
