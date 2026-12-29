// Retos: tres objetivos a la vez que dan monedas al competir.
import { save } from './save.js';

const TYPES = {
  races: { n: [3, 4], pay: 70, text: (n) => `Termina ${n} carreras` },
  podium: { n: [2, 3], pay: 110, text: (n) => `Sube ${n} veces al podio` },
  win: { n: [1, 2], pay: 160, text: (n) => (n > 1 ? `Gana ${n} carreras` : 'Gana una carrera') },
  drift: { n: [40, 60, 80], pay: 90, text: (n) => `Derrapa ${n} segundos en total` },
  smash: { n: [20, 30, 40], pay: 70, text: (n) => `Tira ${n} obstáculos` },
  clean: { n: [2, 3], pay: 120, text: (n) => `Haz ${n} vueltas limpias` },
  air: { n: [6, 10], pay: 80, text: (n) => `Da ${n} buenos saltos` },
  cut: { n: [1, 2], pay: 90, text: (n) => (n > 1 ? `Descubre ${n} atajos` : 'Descubre un atajo') },
};
const pick = (a) => a[(Math.random() * a.length) | 0];

/** Completa la lista hasta tres retos sin repetir tipo. */
export function goals() {
  save.goals = (save.goals || []).filter((g) => TYPES[g.t] && g.p < g.n);
  while (save.goals.length < 3) {
    const t = pick(Object.keys(TYPES).filter((k) => !save.goals.some((g) => g.t === k) && k !== save.lastGoal));
    const lv = (Math.random() * TYPES[t].n.length) | 0;
    save.goals.push({ t, n: TYPES[t].n[lv], p: 0, r: TYPES[t].pay + lv * 40 });
  }
  return save.goals;
}
export const goalText = (g) => TYPES[g.t].text(g.n);

/** Suma progreso y devuelve los retos recién cumplidos (el pago lo hace la carrera). */
export function progress(stats) {
  const done = [];
  for (const g of save.goals || []) {
    if (g.p >= g.n || !stats[g.t]) continue;
    g.p = Math.min(g.n, g.p + stats[g.t]);
    if (g.p >= g.n) {
      save.lastGoal = g.t;
      done.push(g);
    }
  }
  return done;
}
