// Teclado (WASD o flechas) y cuatro teclas táctiles con multitoque.
import { h, icon } from './dom.js';
import { save } from '../core/save.js';

const keys = new Set();
const MAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
export const touch = { up: 0, down: 0, left: 0, right: 0 };

const typing = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range';
addEventListener('keydown', (e) => {
  if (typing(e)) return;
  if (MAP[e.code]) {
    keys.add(MAP[e.code] + e.code);
    if (e.code.startsWith('Arrow') && e.target.tagName !== 'INPUT') e.preventDefault();
  }
});
addEventListener('keyup', (e) => MAP[e.code] && keys.delete(MAP[e.code] + e.code));
addEventListener('blur', () => keys.clear());

const held = (d) => (touch[d] || [...keys].some((k) => k.startsWith(d)) ? 1 : 0);

export function readInput(inp) {
  inp.steer = held('right') - held('left');
  inp.gas = held('up');
  inp.brake = held('down');
}

export const wantsTouch = () => {
  const c = save.settings.controls;
  return c === 'on' || (c === 'auto' && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1));
};

const NAMES = { left: 'Izquierda', right: 'Derecha', down: 'Frenar y marcha atrás', up: 'Acelerar' };

/** Dos grupos de teclas; se puede deslizar el dedo de una a otra sin levantar. */
export function touchPads() {
  const clear = () => Object.keys(touch).forEach((k) => (touch[k] = 0));
  clear();
  const group = (side, dirs) => {
    const els = dirs.map((d) => h('div.key', { 'aria-label': NAMES[d], role: 'button' }, icon(d)));
    const pad = h('div.pad.' + side, { style: { '--k': save.settings.touch } }, els);
    const at = new Map();
    const sync = () => dirs.forEach((d, i) => {
      touch[d] = [...at.values()].includes(d) ? 1 : 0;
      els[i].classList.toggle('on', !!touch[d]);
    });
    const pick = (e) => {
      const r = pad.getBoundingClientRect();
      at.set(e.pointerId, dirs[e.clientX < r.left + r.width / 2 ? 0 : 1]);
      sync();
    };
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      pad.setPointerCapture(e.pointerId);
      pick(e);
    });
    pad.addEventListener('pointermove', (e) => at.has(e.pointerId) && pick(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, (e) => {
      at.delete(e.pointerId);
      sync();
    });
    pad.addEventListener('contextmenu', (e) => e.preventDefault());
    return pad;
  };
  const s = save.settings.swap;
  return [group(s ? 'right' : 'left', ['left', 'right']), group(s ? 'left' : 'right', ['down', 'up'])];
}
