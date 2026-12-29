// Progreso guardado en el navegador. Si no se permite guardar, se juega igual en memoria.
const KEY = 'the-car-game/v1';
const START = () => ({
  coins: 60, cars: ['pipo', 'tacha', 'zumbi'], car: 'pipo', paint: {}, seen: [], hour: 9.5, races: 0, wins: 0,
  last: null, maps: [], mine: [], records: {}, ghosts: {}, goals: [],
  settings: { music: 0.7, sfx: 0.8, quality: null, cam: 1, touch: 1, swap: false, shake: true, controls: 'auto' },
});

let ok = true;
function read() {
  try {
    const raw = localStorage.getItem(KEY);
    localStorage.setItem(KEY + '/test', '1');
    localStorage.removeItem(KEY + '/test');
    return raw ? merge(JSON.parse(raw)) : START();
  } catch {
    ok = false;
    return START();
  }
}
const merge = (d) => {
  const s = START();
  return { ...s, ...d, settings: { ...s.settings, ...(d.settings || {}) } };
};

export const save = read();
export const canSave = () => ok;

export function store() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
    ok = true;
  } catch {
    // Sin espacio: los fantasmas son lo más pesado y lo menos importante.
    save.ghosts = {};
    try {
      localStorage.setItem(KEY, JSON.stringify(save));
    } catch {
      ok = false;
    }
  }
}

export function replaceSave(data) {
  for (const k of Object.keys(save)) delete save[k];
  Object.assign(save, data ? merge(data) : START());
  store();
}

export const exportCode = () => btoa(unescape(encodeURIComponent(JSON.stringify({ ...save, ghosts: {} }))));
export function importCode(code) {
  const d = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (!Array.isArray(d.cars) || typeof d.coins !== 'number') throw new Error('Código no válido');
  replaceSave(d);
}

/** Clave única de un mapa, para récords y fantasmas. */
export const mapKey = (m) => (m.id ? 'mio:' + m.id : `${m.biome}:${m.seed}`);

/** Todo lo que cambia el recorrido; el nombre y la hora no cuentan. */
export const trackKey = (m) => JSON.stringify([m.biome, m.seed, m.nodes, m.items, m.cuts || 0, m.start || null, m.flips || []]);
