// Ayudas mínimas para construir la interfaz.
import { audio } from '../audio/audio.js';
import { ICONS } from './icons.js';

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

export const icon = (n) => h('span.ic', { html: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[n]}</svg>` });

/** Medalla: 1 bronce, 2 plata, 3 oro. */
export const medal = (n) => h('span.medal.m' + n, { role: 'img', 'aria-label': ['', 'Bronce', 'Plata', 'Oro'][n], html: '<svg viewBox="0 0 40 48"><path d="M8 2h10l5 16H13zM32 2H22l-5 16h10z" fill="#ff4a2e"/><path d="M18 2h4l3 9-5 7-5-7z" fill="#c9301a"/><circle cx="20" cy="31" r="15" class="a"/><circle cx="20" cy="31" r="10.500" class="b"/><path d="M20 23.500l2.300 4.700 5.100.700-3.700 3.600.900 5.100-4.600-2.400-4.600 2.400.9-5.100-3.700-3.600 5.100-.700z" class="a"/></svg>' });

export function seg(options, value, fn) {
  const box = h('div.seg');
  const draw = (v) => box.replaceChildren(...options.map(([id, label, ic]) => h('button', {
    className: id === v ? 'on' : '', 'aria-pressed': String(id === v),
    onclick: () => {
      audio.fx('click');
      draw(id);
      fn(id);
    },
  }, ic ? icon(ic) : null, label)));
  draw(value);
  return box;
}

export const field = (label, ...kids) => h('div.field', null, h('span.lb', null, label), ...kids);

export function sheet(title, body, foot, onclose) {
  const close = () => {
    removeEventListener('keydown', esc);
    veil.classList.add('out');
    setTimeout(() => veil.remove(), 160);
    onclose?.();
  };
  const esc = (e) => e.code === 'Escape' && veil.isConnected && close();
  const veil = h('div.veil', { onclick: (e) => e.target === veil && close() },
    h('div.sheet', { role: 'dialog', 'aria-label': title },
      h('div.head', null, h('h2', null, title), button(icon('close'), 'icon.ghost.back', close, { 'aria-label': 'Cerrar' })),
      h('div.scroll', null, body), h('div.foot', null, foot(close))));
  addEventListener('keydown', esc);
  ui.append(veil);
  return close;
}

export function confirmSheet(title, text, yes, fn) {
  sheet(title, h('p', null, text), (close) => [button('Cancelar', 'line.back', close), button(yes, 'bad', () => {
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

export const coins = (n) => h('div.coins', { 'aria-label': `${n} monedas` }, h('i.coin'), h('span', null, n.toLocaleString('es')));

export function fmt(t) {
  if (t == null || !isFinite(t)) return '–';
  const c = Math.round(t * 100), m = Math.floor(c / 6000), s = Math.floor(c / 100) % 60;
  return `${m}:${String(s).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
}
export const delta = (d) => (d < 0 ? '−' : '+') + Math.abs(d).toFixed(2).replace('.', ',');

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Cortinilla de franjas entre escenas. */
export async function wipe(fn) {
  const w = document.getElementById('wipe');
  if (!w.children.length) w.append(h('i'), h('i'), h('i'), h('i'));
  w.className = 'in';
  audio.fx('whoosh');
  await wait(430);
  try {
    await fn();
  } finally {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    w.className = 'out';
    setTimeout(() => w.className === 'out' && (w.className = ''), 520);
  }
}
