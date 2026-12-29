// El planeta del inicio: los nueve mundos en gajos y tu coche dando la vuelta.
// También hace de ruleta: gira, frena y se para en el mundo que toca.
import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { Rng, clamp, lerp } from '../core/rng.js';
import { save } from '../core/save.js';
import { stage } from '../game/stage.js';
import { CarView } from '../game/view.js';
import { BIOMES, BIOME_IDS } from '../track/biomes.js';
import { skyAt } from './daycycle.js';
import { Particles } from './fx.js';
import { Kit, MAT } from './kit.js';
import { DECOR, PLANTING } from './models.js';
import { skyDome } from './world.js';

export const R = 36;
const N = BIOME_IDS.length, SEC = (Math.PI * 2) / N, ROAD = 5.2;
const V = new THREE.Vector3(), UP = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

/** φ = vuelta al ecuador, a = ángulo hacia los polos. */
const dir = (phi, a) => [Math.sin(a), Math.cos(a) * Math.cos(phi), Math.cos(a) * Math.sin(phi)];
const bumps = (d) => Math.sin(d[0] * 9 + 1) * Math.cos(d[1] * 7) + Math.sin(d[2] * 8 + d[0] * 5) * 0.8;
const kits = {}, sectors = [];
/** Modelos de decoración, construidos una sola vez. */
export function decorKit(id, name) {
  const key = id + name;
  if (!kits[key]) DECOR[name]((kits[key] = new Kit(0.05)), BIOMES[id].pal);
  return kits[key];
}

function sector(id, i) {
  const b = BIOMES[id], P = b.pal, k = new Kit(0.03), rng = new Rng(77 + i * 13), mid = i * SEC;
  const wet = b.liquidLevel != null ? (id === 'coast' ? 0.42 : 0.66) : 9;
  const RINGS = [ROAD + 1, 9.5, 13, 17.5, 23, 29, 34.5].map((x) => Math.asin(Math.min(1, x / R)));
  RINGS.push(1.45, Math.PI / 2);
  const rad = (d, a) => (a > wet ? R - 0.9 : a < 0.2 ? R : R + bumps(d) * 0.75 * Math.min(1, (a - 0.2) * 5));
  const at = (phi, a, dy = 0) => {
    const d = dir(phi, a), r = rad(d, Math.abs(a)) + dy;
    return [d[0] * r, d[1] * r, d[2] * r];
  };
  const SL = 8;
  for (let q = 0; q < SL; q++) {
    const p0 = mid - SEC / 2 + (q / SL) * SEC, p1 = p0 + SEC / SL;
    // Carretera: asfalto, bordillos y arcén
    const lane = (x0, x1, color, dy = 0.02) => {
      const a0 = Math.asin(x0 / R), a1 = Math.asin(x1 / R), pm = (p0 + p1) / 2;
      for (const [s, e] of [[p0, pm], [pm, p1]]) k.quad(at(s, a0, dy), at(e, a0, dy), at(e, a1, dy), at(s, a1, dy), color, false, 0.02);
    };
    lane(-ROAD + 0.8, 0, P.road);
    lane(0, ROAD - 0.8, P.road);
    if (q % 2) lane(-0.13, 0.13, P.line, 0.06);
    for (const [j, pa] of [[0, p0], [1, (p0 + p1) / 2]]) {
      const pb = pa + SEC / SL / 2, c = j ? P.curbA : P.curbB;
      for (const s of [-1, 1]) {
        const a0 = Math.asin((s * (ROAD - 0.8)) / R), a1 = Math.asin((s * ROAD) / R), a2 = Math.asin((s * (ROAD + 1.3)) / R);
        const [l0, l1, l2] = s > 0 ? [a0, a1, a2] : [a1, a0, a1];
        k.quad(at(pa, l0, 0.05), at(pb, l0, 0.05), at(pb, l1, 0.05), at(pa, l1, 0.05), c);
        const [v0, v1] = s > 0 ? [l1, l2] : [a2, a1];
        k.quad(at(pa, v0), at(pb, v0), at(pb, v1), at(pa, v1), P.verge);
      }
    }
    for (const s of [-1, 1]) for (let r = 0; r < RINGS.length - 1; r++) {
      const a0 = RINGS[r] * s, a1 = RINGS[r + 1] * s, m = (RINGS[r] + RINGS[r + 1]) / 2;
      const c = m > wet ? ((q + r) % 3 ? P.liquid : P.liquid2) : r < 1 ? P.verge : P.ground[(q * 5 + r * 3) % 3];
      // El borde interior va un pelo por debajo del arcén para que no se vean rendijas.
      const dy = r ? 0 : -0.06, A = at(p0, a0, dy), B = at(p1, a0, dy), C = at(p1, a1), D = at(p0, a1);
      s > 0 ? k.quad(A, B, C, D, c) : k.quad(A, D, C, B, c);
    }
  }
  // Decoración: lo mismo que verás en las pistas de ese mundo
  const taken = [];
  for (const [name, count, gap, s0, s1] of PLANTING[id]) {
    const big = gap >= 5, want = clamp(Math.round(count / 13), 1, 15), src = decorKit(id, name);
    let tall = 0;
    for (let q = 1; q < src.p.length; q += 3) tall = Math.max(tall, src.p[q]);
    if (name === 'sailboat') continue;
    for (let t = 0, n = 0; t < want * 12 && n < want; t++) {
      const s = Math.min(rng.range(s0, s1), 1.4) * (big ? 0.62 : 0.86), g = Math.max(1.2, gap * s);
      const a = (Math.asin((ROAD + 1.6 + g * 0.8) / R) + Math.pow(rng.next(), 1.7) * 0.72) * rng.sign();
      if (Math.abs(a) > wet - 0.05) continue;
      // La cámara mira desde ese lado: cerca de la carretera, solo cosas bajas.
      if (a < 0 && tall * s > 2 && a > (id === 'coast' ? -9 : -0.6)) continue;
      const phi = mid + rng.range(-0.5, 0.5) * (SEC - (g * 1.7) / R);
      const p = at(phi, a);
      if (taken.some((o) => Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]) < g * 0.8 + o[3])) continue;
      taken.push([...p, g * 0.8]);
      UP.set(...dir(phi, a));
      Q.setFromUnitVectors(Y, UP).multiply(new THREE.Quaternion().setFromAxisAngle(Y, rng.range(0, 6.28)));
      k.stamp(src, M.compose(V.set(...p).addScaledVector(UP, -0.12 * s), Q, S.setScalar(s)));
      n++;
    }
  }
  return k;
}

// Un mundo sin descubrir es una maqueta sin pintar.
const clay = (r, g, b) => {
  const l = 0.52 + (r * 0.3 + g * 0.6 + b * 0.1) * 0.42;
  return [l * 0.93, l * 0.95, l * 1.02];
};

export class Planet {
  constructor() {
    const q = (this.quality = stage.quality), hour = save.hour;
    const scene = (this.scene = new THREE.Scene());
    const biome = { id: 'meadow', pal: BIOMES.meadow.pal };
    const sky = skyAt(hour, null);
    const e = (Math.max(24, sky.elev) * Math.PI) / 180, az = 2.45;
    const sunDir = new THREE.Vector3(Math.cos(e) * Math.sin(az), Math.sin(e), Math.cos(e) * Math.cos(az));
    scene.fog = new THREE.Fog(sky.mid.clone().lerp(sky.low, 0.5), 60, 210);
    const sun = new THREE.DirectionalLight(sky.sun, sky.sunI);
    // La luz llega desde el lado de la cámara para que el coche nunca quede a oscuras.
    sun.position.set(-26, 46, 34);
    if (q > 0) {
      sun.castShadow = true;
      sun.shadow.mapSize.setScalar(q > 1 ? 2048 : 1024);
      Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 30, bottom: -30, near: 1, far: 130 });
      sun.shadow.normalBias = 0.06;
      sun.shadow.bias = -0.0008;
    }
    scene.add(new THREE.HemisphereLight(sky.hemiSky, sky.hemiGround, sky.hemiI), sun);
    // Contrato que esperan los coches y el motor de render.
    sky.low.lerp(sky.mid, 0.62);
    this.world = { scene, sky, quality: q, L: { biome, main: { hw: 99 } }, skyMesh: skyDome(sky, sunDir) };
    this.world.skids = { mark() {}, stop() {} };
    this.world.puffs = new Particles(scene, 200, false);
    this.world.sparks = new Particles(scene, 200, true);
    scene.add(this.world.skyMesh);

    this.ball = new THREE.Group();
    this.ball.position.y = -R;
    scene.add(this.ball);
    this.parts = BIOME_IDS.map((id, i) => this.build(id, i));
    this.clouds(sky);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.3, 900);
    this.a = -(BIOME_IDS.indexOf(save.last?.biome || 'meadow') - 0.1) * SEC;
    this.v = 9;
    this.zoom = 0;
    this.t = 0;
    this.setCar(save.car, save.paint[save.car] ?? null);
    this.paint = [];
  }

  known(id) {
    return id === 'meadow' || save.seen.includes(id);
  }

  build(id, i) {
    const k = (sectors[i] ||= sector(id, i)), g = k.mesh(this.quality > 0);
    const part = { id, i, g, meshes: [], known: this.known(id) };
    g.traverse((o) => {
      if (!o.isMesh) return;
      const c = o.geometry.attributes.color;
      part.meshes.push([c, Float32Array.from(c.array), o.geometry.attributes.position]);
      if (o.material === MAT.glow && !part.known) o.visible = part.known;
    });
    this.ball.add(g);
    if (!part.known) this.tint(part, -1);
    return part;
  }
  /** Pinta el gajo desde la carretera hacia los polos (reach en metros). */
  tint(part, reach) {
    for (const [c, orig, pos] of part.meshes) {
      const out = c.array;
      for (let i = 0; i < orig.length; i += 3) {
        const k = reach < 0 ? 0 : clamp((reach - Math.abs(pos.array[i])) / 5, 0, 1);
        if (k >= 1) {
          out[i] = orig[i];
          out[i + 1] = orig[i + 1];
          out[i + 2] = orig[i + 2];
        } else {
          const w = clay(orig[i], orig[i + 1], orig[i + 2]);
          for (let q = 0; q < 3; q++) out[i + q] = lerp(w[q], orig[i + q], k);
        }
      }
      c.needsUpdate = true;
    }
  }

  clouds(sky) {
    const k = new Kit(0.02), rng = new Rng(5), g = (this.sky2 = new THREE.Group());
    for (let i = 0; i < 26; i++) {
      const phi = rng.range(0, 6.28), a = rng.range(0.42, 1.2) * rng.sign(), r = R + rng.range(9, 17), s = rng.range(0.7, 1.7), d = dir(phi, a);
      for (const [x, z, w] of [[0, 0, 2.6], [2.3, 0.4, 1.8], [-2.2, -0.3, 1.7]]) k.ico([w * s, w * 0.62 * s, w * 0.8 * s], 0xffffff, d[0] * r + x * s, d[1] * r, d[2] * r + z * s, { d: 1 });
    }
    const w = new THREE.Color(0xffffff), m = new THREE.Mesh(k.solid(), new THREE.MeshLambertMaterial({ vertexColors: true, color: sky.low.clone().lerp(w, 0.5), emissive: sky.low.clone().lerp(w, 0.3), emissiveIntensity: sky.night ? 0.25 : 0.42 }));
    g.add(m);
    g.position.y = -R;
    this.scene.add(g);
  }

  setCar(id, paint) {
    this.car?.dispose();
    this.car = new CarView(this.world, id, paint, { player: true, shadow: this.quality > 0 });
    this.st = { x: 0, y: 0.06, z: 0, th: 0, vx: 0, vz: 0, vy: 0, speed: 20, vf: 20, grounded: true, slip: 0, om: 0, st: 0, lat: 0, onCut: -1, input: { gas: 1 }, id: 0 };
  }

  /** Mundo que está ahora mismo bajo el coche. */
  get under() {
    return ((Math.round(-this.a / SEC) % N) + N) % N;
  }

  spin(biome, { onPass, hurry }) {
    const i = BIOME_IDS.indexOf(biome), from = this.a;
    let to = -i * SEC;
    while (to > from - Math.PI * 2 * 2.6) to -= Math.PI * 2;
    return new Promise((done) => (this.job = { t: 0, T: 3.4, from, to, onPass, hurry, done, last: this.under }));
  }
  reveal(biome) {
    const p = this.parts.find((q) => q.id === biome);
    if (p.known) return;
    p.known = true;
    p.g.traverse((o) => (o.visible = true));
    this.paint.push([p, 0]);
  }

  update(dt, aspect) {
    this.t += dt;
    const j = this.job, a0 = this.a;
    if (j) {
      j.t += dt * (j.hurry() ? 5 : 1);
      const k = Math.min(1, j.t / j.T);
      this.a = lerp(j.from, j.to, 1 - Math.pow(1 - Math.pow(k, 1.5), 3.4));
      if (this.under !== j.last) {
        j.last = this.under;
        audio.fx('tick', k);
        j.onPass(this.parts[j.last]);
      }
      if (k >= 1) {
        this.job = null;
        this.v = 0;
        j.done();
      }
    } else this.a -= (this.v * dt) / R;
    const move = (a0 - this.a) * R, sp = clamp(move / dt, 0, 90);
    this.ball.rotation.x = this.a;
    this.sky2.rotation.x = this.a * 0.35 + this.t * 0.004;
    for (const q of this.paint) this.tint(q[0], (q[1] += dt * 46));
    this.paint = this.paint.filter((q) => q[1] < 46);

    // El coche se queda arriba y serpentea con algún derrape.
    const c = this.st, busy = !!j, w = Math.sin(this.t * 0.7), sway = busy ? Math.sin(this.t * 5) * 0.4 : w;
    const before = { ...c };
    c.x = sway * (busy ? 0.8 : 1.7);
    c.th = Math.cos(this.t * 0.7) * (busy ? 0.05 : 0.2) + (busy ? Math.sin(this.t * 5) * 0.08 : 0);
    c.slip = busy ? 0.25 : Math.abs(w) > 0.8 ? 0.34 * Math.sign(w) : 0;
    c.st = busy ? 0 : Math.sin(this.t * 0.7) * 0.8;
    c.om = -c.st * 1.4;
    c.speed = c.vf = Math.max(sp, 0.1) * (busy ? 1 : 2);
    c.input.gas = this.v > 1 || busy ? 1 : 0;
    this.car.update(c, before, 1, dt);
    if (c.speed > 2) this.car.effects(c, dt, true);
    for (const [t] of this.car.trails) t.drift(0, -Math.min(move, 1.2), R);
    for (const set of [this.world.puffs, this.world.sparks]) {
      for (const p of set.list) p.z -= move * 0.7;
      set.update(dt, this.camera.position);
    }

    // Cámara: cerca y baja en el inicio, abierta mientras gira.
    this.zoom += ((busy ? 1 : this.dive ? -1 : 0) - this.zoom) * (1 - Math.exp(-(this.dive ? 3 : 2.4) * dt));
    const z = Math.max(0, this.zoom), d = Math.max(0, -this.zoom), tall = aspect < 1;
    const orb = 0.62 + Math.sin(this.t * 0.16) * 0.16 - z * 0.2;
    const dist = lerp(lerp(tall ? 29 : 23, tall ? 62 : 46, z), 8, d), hgt = lerp(lerp(tall ? 10 : 7.4, 15, z), 2.6, d);
    this.camera.position.set(-Math.sin(orb) * dist, hgt, Math.cos(orb) * dist);
    this.camera.lookAt(0, lerp(lerp(tall ? -1.2 : 0.5, -7, z), 1, d), 0);
    this.camera.fov = 38;
    this.camera.aspect = aspect;
    const W = innerWidth, H = innerHeight, f = (1 - z) * (1 - d);
    this.camera.setViewOffset(W, H, tall ? 0 : -W * 0.19 * f, tall ? -H * 0.05 * f : -H * 0.05 * f, W, H);
    this.camera.updateProjectionMatrix();
    this.world.skyMesh.position.copy(this.camera.position);
  }

  dispose() {
    this.car.dispose();
    const keep = new Set(Object.values(MAT));
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      if (o.isInstancedMesh || o.isLight) o.dispose();
      if (o.material && !keep.has(o.material)) o.material.dispose();
    });
  }
}
