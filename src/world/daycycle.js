// Ciclo de día simplificado: cada carrera se corre entera a una hora fija.
// Entre carreras el reloj avanza un paso variable, así que a veces toca un
// amanecer o un atardecer y otras se salta directamente a la siguiente fase.
import * as THREE from 'three';
import { clamp, lerp } from '../core/rng.js';

export const HOURS = { dawn: 6.2, morning: 9.5, noon: 13, evening: 17, sunset: 19.7, night: 23.5 };
/** [id, nombre]; el icono se llama igual que el id. */
export const HOUR_LIST = [['dawn', 'Amanecer'], ['morning', 'Mañana'], ['noon', 'Mediodía'], ['evening', 'Tarde'], ['sunset', 'Atardecer'], ['night', 'Noche']];

export function phaseOf(h) {
  if (h >= 5.4 && h < 7.2) return 'dawn';
  if (h >= 7.2 && h < 11.5) return 'morning';
  if (h >= 11.5 && h < 15) return 'noon';
  if (h >= 15 && h < 18.8) return 'evening';
  if (h >= 18.8 && h < 20.6) return 'sunset';
  return 'night';
}
export const phaseName = (h) => HOUR_LIST.find((p) => p[0] === phaseOf(h));
export const isNight = (h) => phaseOf(h) === 'night';

/** Un día dura 4-5 carreras y una noche unas 3. */
export function nextHour(h, rand = Math.random) {
  return (h + 2.1 + rand() * 1.5) % 24;
}

// hora: [cielo alto, cielo medio, horizonte, sol, intensidad, luz cielo, luz suelo, intensidad ambiente, elevación]
const KEYS = [
  [0, 0x1a1f5c, 0x34398a, 0x5a5cae, 0x9fb4ff, 1.35, 0x7f8cf0, 0x4a4488, 1.95, 48],
  [4.8, 0x20266b, 0x46469a, 0x8a6cb4, 0xa9b4ff, 1.25, 0x8a90f0, 0x4a4488, 1.85, 26],
  [6.2, 0x5b7fd8, 0xf2a7b8, 0xffd9a0, 0xffb27a, 2.5, 0xb7b8ff, 0x8a6a8c, 1.45, 13],
  [8, 0x4fa8f0, 0xa6dcff, 0xfff0cf, 0xffe6b8, 2.9, 0xcfe4ff, 0x9a8f86, 1.6, 33],
  [13, 0x3b9df2, 0x8ed6ff, 0xdff6ff, 0xfff6e0, 3.1, 0xd9ecff, 0xa39a8c, 1.65, 60],
  [17, 0x4a9ce8, 0xaad8f5, 0xffe7bd, 0xffe0a8, 2.95, 0xd6e0ff, 0xa08c84, 1.55, 34],
  [19.7, 0x5a56b8, 0xf0798c, 0xffb15e, 0xff8f4f, 2.6, 0xc0a6f0, 0x8a5c7a, 1.45, 11],
  [21.2, 0x262a78, 0x5a4a9c, 0x9a68a8, 0xa0a8ff, 1.3, 0x8c8cf0, 0x4a4488, 1.85, 28],
  [24, 0x1a1f5c, 0x34398a, 0x5a5cae, 0x9fb4ff, 1.35, 0x7f8cf0, 0x4a4488, 1.95, 48],
];

export function skyAt(hour, biome) {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
  const col = (k) => new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), t);
  const tint = new THREE.Color(biome?.tint ?? 0xffffff);
  const s = {
    hour: h, night: isNight(h), phase: phaseOf(h),
    top: col(1), mid: col(2).multiply(tint), low: col(3).multiply(tint), sun: col(4), sunI: lerp(a[5], b[5], t),
    hemiSky: col(6), hemiGround: col(7), hemiI: lerp(a[8], b[8], t), elev: lerp(a[9], b[9], t),
    azim: 0.7 + h * 0.21, fog: 1,
  };
  if (biome?.space) {
    // En la luna el cielo siempre es negro violáceo; cambia la luz.
    s.top.lerp(new THREE.Color(0x120d38), 0.82);
    s.mid.lerp(new THREE.Color(0x2c1f66), 0.78);
    s.low.lerp(new THREE.Color(0x5a3f9c), 0.7);
    s.stars = true;
  }
  if (biome?.id === 'volcano') {
    s.top.lerp(new THREE.Color(0x3a2348), 0.5);
    s.mid.lerp(new THREE.Color(0xa24a4a), 0.45);
    s.low.lerp(new THREE.Color(0xff8a4a), 0.45);
    s.hemiGround.lerp(new THREE.Color(0xff6a2a), 0.4);
  }
  if (biome?.id === 'city' && s.night) s.low.lerp(new THREE.Color(0xb04a9c), 0.4);
  return s;
}
