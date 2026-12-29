// Lo visual de cada coche (inclinación, ruedas, humo, estelas) y la cámara.
import * as THREE from 'three';
import { buildCar, disposeCar } from '../cars/models.js';
import { CAR } from '../cars/catalog.js';
import { clamp, lerp, wrapAngle } from '../core/rng.js';
import { Trail } from '../world/fx.js';
import { glowTexture } from '../world/world.js';

const PUFF = {
  bubble: { set: 0, c: [0xd8f6ff, 0xffffff, 0xbfeaff], rate: 20, s: 0.2, grow: 0.15, vy: 2.2, life: 1 },
  seed: { set: 0, c: [0x33264a, 0xff5f6d], rate: 14, s: 0.13, vy: 3, g: 12, life: 0.7 },
  steam: { set: 0, c: [0xffffff, 0xf0f4ff], rate: 18, s: 0.2, grow: 0.5, vy: 3.2, life: 0.8, top: 1.9, front: 1.7 },
  flame: { set: 1, c: [0xffb03d, 0xff6a2e], rate: 26, s: 0.24, vy: 0.5, life: 0.28 },
  fire: { set: 1, c: [0xffe27a, 0xffa53d, 0xff5a1f], rate: 44, s: 0.36, vy: 0.8, life: 0.38 },
  spark: { set: 1, c: [0x7df0e0, 0xff8fd8, 0xb58cff], rate: 22, s: 0.12, vy: 3, g: 10, life: 0.6 },
  ember: { set: 1, c: [0xffb52e, 0xff5a1f], rate: 30, s: 0.15, vy: 3.4, g: 3, life: 0.8 },
  frost: { set: 0, c: [0xffffff, 0xcdf1ff], rate: 26, s: 0.15, grow: 0.1, vy: 1.4, life: 0.8 },
  gold: { set: 1, c: [0xfff3b0, 0xffcf3d], rate: 24, s: 0.12, vy: 2.6, g: 6, life: 0.8 },
};
const DUST = { meadow: 0xf2ead8, desert: 0xeec38e, volcano: 0x8d7480, snow: 0xffffff, coast: 0xfff0cf, jungle: 0xc7ad85, city: 0xd9d4f5, sky: 0xffffff, moon: 0xf5e6a8 };
const SMASH = { cone: [0xff8a3c, 0xffffff], tire: [0x4a4666, 0xf4f0ea], barrel: [0x35b6c9, 0xfff3dc], crate: [0xd9a05f, 0xb97b42], hay: [0xf4cf62, 0xffe38f], pot: [0xe07b4c, 0xf2a65e], snowball: [0xffffff], snowman: [0xffffff, 0xff7fa5], buoy: [0xff6f6f, 0xffffff], log: [0x8a5d3a, 0xe6bd86], balloon: [0xff8fc0, 0xffe08a], cheese: [0xffcf57, 0xffe27a], barrier: [0xff4fa3, 0xffffff] };

export class CarView {
  constructor(world, id, paint, { shadow = true, player = false, ghost = false } = {}) {
    this.world = world;
    this.g = buildCar(id, paint, shadow);
    this.def = CAR[id] || CAR.pipo;
    this.player = player;
    world.scene.add(this.g);
    this.roll = this.pitch = this.squash = this.squashV = 0;
    this.spin = 0;
    this.acc = 0;
    this.trails = [];
    const fx = this.def.fx;
    if (fx && !ghost) {
      if (fx.trail) this.trails.push([new Trail(world.scene, fx.trail, { width: fx.width, y: fx.low ? 0.12 : 0.75 }), 0]);
      if (fx.twin) for (const s of [-1, 1]) this.trails.push([new Trail(world.scene, fx.twin, { width: 0.13, y: 0.7, len: 28 }), s * 0.85]);
    }
    if (world.sky.night || fx?.glow) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(), color: fx?.glow ?? 0xffe9b0, transparent: true, opacity: fx?.glow ? 0.55 : 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.scale.set(5, 1, 7.5);
      m.position.set(0, 0.12, fx?.glow ? 0 : 5);
      this.under = m;
      this.g.add(m);
    }
    if (player && world.sky.night) {
      const l = new THREE.SpotLight(0xfff0c8, 260, 52, 0.52, 0.7, 1.5);
      l.position.set(0, 1.9, 1.6);
      l.target.position.set(0, 0, 18);
      this.g.add(l, l.target);
    }
    if (ghost) {
      this.g.traverse((o) => {
        if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.32, depthWrite: false });
      });
    }
    if (world.quality === 0 && !ghost) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 5.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x1c1638, transparent: true, opacity: 0.55, depthWrite: false }));
      m.position.y = 0.09;
      this.g.add(m);
    }
  }

  /** a, b: estados anterior y actual; f: fracción entre ambos. */
  update(car, prev, f, dt) {
    const g = this.g;
    const x = lerp(prev.x, car.x, f), y = lerp(prev.y, car.y, f), z = lerp(prev.z, car.z, f);
    const th = prev.th + wrapAngle(car.th - prev.th) * f;
    g.position.set(x, y, z);
    const sp = car.speed || 0;
    // Cabeceo según la pendiente real, suavizado.
    const slope = car.grounded === false ? clamp(car.vy / 60, -0.32, 0.3) : clamp(Math.atan2(car.vy || 0, Math.max(9, sp)), -0.4, 0.4);
    const acc = (sp - (this.sp ?? sp)) / Math.max(dt, 1e-3);
    this.sp = sp;
    this.acc += (clamp(acc, -80, 60) - this.acc) * (1 - Math.exp(-9 * dt));
    this.pitch += (slope - this.pitch) * (1 - Math.exp(-14 * dt));
    const lean = clamp((car.om || 0) * sp * 0.0022 + (car.slip || 0) * 0.1, -0.2, 0.2);
    this.roll += (lean - this.roll) * (1 - Math.exp(-10 * dt));
    // Muelle de aplastamiento al aterrizar.
    this.squashV += (-this.squash * 260 - this.squashV * 14) * dt;
    this.squash = clamp(this.squash + this.squashV * dt, -0.35, 0.35);
    g.rotation.set(-this.pitch, th, 0, 'YXZ');
    g.body.rotation.z = this.roll;
    g.body.rotation.x = -this.acc * 0.0012;
    const bump = car.grounded && sp > 5 ? Math.sin(performance.now() * 0.045) * 0.012 : 0;
    g.body.scale.set(1 - this.squash * 0.45, 1 + this.squash, 1 - this.squash * 0.45);
    g.body.position.y = bump + this.squash * 0.2;
    this.spin += ((car.vf ?? sp) * dt) / 0.5;
    for (const w of g.wheels) {
      w.spin.rotation.x = this.spin;
      if (w.front) w.pivot.rotation.y = -(car.st || 0) * 0.42;
    }
    g.brakeMat.color.setHex(car.input?.brake ? 0xff5a5a : 0x9c2a3c);
    if (g.orbit) g.orbit.rotation.y += dt * 2.2;
    const rx = -Math.cos(th), rz = Math.sin(th);
    for (const [t, off] of this.trails) t.push(x - Math.sin(th) * 1.9 + rx * off, y, z - Math.cos(th) * 1.9 + rz * off, rx, rz, sp > 9);
    this.pos = g.position;
    this.th = th;
    return g.position;
  }

  /** Humo, polvo, marcas y escape. `near` evita gastar en coches lejanos. */
  effects(car, dt, near) {
    const w = this.world, sp = car.speed;
    const fx = Math.sin(car.th), fz = Math.cos(car.th), rx = -fz, rz = fx;
    const sliding = car.grounded && Math.abs(car.slip) > 0.2 && sp > 13;
    if (!near) return;
    for (const s of [-1, 1]) {
      const key = car.id * 2 + (s > 0 ? 1 : 0);
      const x = car.x - fx * 1.3 + rx * s * 1.0, z = car.z - fz * 1.3 + rz * s * 1.0;
      if (sliding && !car.patch && car.onCut < 0) w.skids.mark(key, x, car.y, z, rx, rz, 0.2);
      else w.skids.stop(key);
      if (sliding && Math.random() < dt * 42 * clamp(Math.abs(car.slip) * 1.9, 0.3, 1)) {
        w.puffs.add(x, car.y + 0.3, z, { vx: car.vx * 0.16 + (Math.random() - 0.5) * 2, vy: 1.1 + Math.random() * 0.8, vz: car.vz * 0.16 + (Math.random() - 0.5) * 2, s: 0.2, grow: 0.42, life: 0.5, c: DUST[w.L.biome.id], drag: 1 });
      }
    }
    // Chispas de adorno en los derrapes largos: tres colores según lo que aguantas.
    if (this.tier && sliding && Math.random() < dt * 46) {
      const sg = Math.random() < 0.5 ? -1 : 1;
      w.sparks.add(car.x - fx * 1.4 + rx * sg, car.y + 0.25, car.z - fz * 1.4 + rz * sg, { vx: car.vx * 0.25 + (Math.random() - 0.5) * 7, vy: 2 + Math.random() * 4, vz: car.vz * 0.25 + (Math.random() - 0.5) * 7, g: 15, s: 0.13 + this.tier * 0.03, life: 0.4, c: [0, 0x5ad1ff, 0xffb52e, 0xff4fa3][this.tier] });
    }
    if (car.patch && sp > 5 && Math.random() < dt * 45) {
      const c = { quicksand: 0xe0a85a, mud: 0x6e4e30, ice: 0xeafaff, puddle: 0x9be3f7, lava: 0xffb52e, cloud: 0xffffff, dust: 0xe3cc7a }[car.patch];
      (car.patch === 'lava' ? w.sparks : w.puffs).add(car.x - fx + (Math.random() - 0.5) * 2, car.y + 0.2, car.z - fz + (Math.random() - 0.5) * 2, { vx: (Math.random() - 0.5) * 7 + car.vx * 0.3, vy: 4 + Math.random() * 4, vz: (Math.random() - 0.5) * 7 + car.vz * 0.3, g: 18, s: 0.24, life: 0.6, c });
    }
    if (car.grounded && sp > 12 && Math.abs(car.lat) > w.L.main.hw && Math.random() < dt * 24) {
      w.puffs.add(car.x - fx * 1.6, car.y + 0.2, car.z - fz * 1.6, { vx: (Math.random() - 0.5) * 4, vy: 2.5, vz: (Math.random() - 0.5) * 4, g: 5, s: 0.24, grow: 0.3, life: 0.5, c: DUST[w.L.biome.id] });
    }
    const p = PUFF[this.def.fx?.puff];
    if (p && (car.input.gas || sp > 10) && Math.random() < dt * p.rate) {
      const back = p.front ? -p.front : 2.1;
      (p.set ? w.sparks : w.puffs).add(car.x - fx * back + (Math.random() - 0.5) * 0.5, car.y + (p.top || 0.75), car.z - fz * back + (Math.random() - 0.5) * 0.5, {
        vx: car.vx * 0.35 + (Math.random() - 0.5) * 1.8, vy: p.vy * (0.6 + Math.random() * 0.8), vz: car.vz * 0.35 + (Math.random() - 0.5) * 1.8,
        g: p.g || 0, s: p.s * (0.7 + Math.random() * 0.6), grow: p.grow || 0, life: p.life, c: p.c[(Math.random() * p.c.length) | 0],
      });
    }
  }

  react(e, car) {
    const w = this.world;
    const burst = (set, n, cs, x, y, z, v, o = {}) => {
      for (let i = 0; i < n; i++) set.add(x, y, z, { vx: (Math.random() - 0.5) * v + car.vx * 0.3, vy: Math.random() * v * 0.7 + 2, vz: (Math.random() - 0.5) * v + car.vz * 0.3, g: 16, s: 0.16 + Math.random() * 0.2, life: 0.5 + Math.random() * 0.4, c: cs[i % cs.length], ...o });
    };
    if (e.type === 'smash') {
      burst(w.puffs, 13, SMASH[e.item] || [0xffffff], e.x, e.y + 0.8, e.z, 13);
      burst(w.sparks, 5, [0xfff3a8], e.x, e.y + 0.8, e.z, 15, { s: 0.12 });
      this.squashV -= 1.6 * e.power;
    } else if (e.type === 'bump') {
      burst(w.sparks, 9, [0xfff3a8, 0xffffff], e.x, e.y + 0.9, e.z, 12, { s: 0.13 });
      this.squashV -= 3 * e.power;
    } else if (e.type === 'wall') {
      burst(w.sparks, Math.round(4 + e.power * 10), [0xffe27a, 0xffffff], car.x + e.nx * 1.3, car.y + 0.6, car.z + e.nz * 1.3, 11, { s: 0.11, life: 0.4 });
    } else if (e.type === 'land') {
      this.squashV -= 2 + e.power * 4.5;
      burst(w.puffs, 11, [DUST[w.L.biome.id]], car.x, car.y + 0.2, car.z, 11, { g: 3, s: 0.3, grow: 0.5, life: 0.55 });
    } else if (e.type === 'geyser') {
      burst(w.sparks, 16, [w.L.biome.pal.liquid, w.L.biome.pal.liquid2], car.x, car.y, car.z, 16);
    } else if (e.type === 'respawn') {
      burst(w.sparks, 16, [0xffffff, 0xfff3a8, 0xa8e6ff], car.x, car.y + 0.6, car.z, 10, { g: 2 });
    } else if (e.type === 'fall') {
      const L = w.L.biome;
      if (!L.floating) setTimeout(() => burst(w.sparks, 22, [L.pal.liquid, L.pal.liquid2], car.x, car.y, car.z, 18), 330);
    }
  }

  dispose() {
    this.world.scene.remove(this.g);
    for (const [t] of this.trails) t.dispose();
    disposeCar(this.g);
  }
}

export class ChaseCam {
  constructor() {
    this.cam = new THREE.PerspectiveCamera(64, 1, 0.3, 1100);
    this.shake = 0;
    this.shakeOn = true;
    this.dist = 1;
    this.th = 0;
    this.fov = 64;
    this.look = new THREE.Vector3();
  }
  snap(car) {
    this.th = car.th;
    this.y = car.y;
  }
  kick(p) {
    if (this.shakeOn) this.shake = Math.min(1, this.shake + p);
  }
  follow(pos, th, car, dt, aspect) {
    const sp = car.speed || 0;
    this.th = wrapAngle(this.th + wrapAngle(th - this.th) * (1 - Math.exp(-6.2 * dt)));
    // En vertical se sigue con calma: los saltos se sienten más altos.
    const want = pos.y;
    this.y ??= want;
    this.y += (want - this.y) * (1 - Math.exp(-(car.grounded ? 11 : 5) * dt));
    const tall = aspect < 1 ? 1.35 : 1;
    const d = (8.3 + sp * 0.022) * this.dist * tall, h = (4.0 + (aspect < 1 ? 1.6 : 0)) * (0.6 + 0.4 * this.dist);
    const sx = Math.sin(this.th), sz = Math.cos(this.th);
    let cy = this.y + h;
    if (car.L && car.onCut < 0) {
      const back = car.L.main.at(car.s - d);
      cy = Math.max(cy, back.y + 2.3);
    }
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const q = this.shake * this.shake * 0.85, t = performance.now() * 0.05;
    this.cam.position.set(pos.x - sx * d + Math.sin(t * 1.7) * q, cy + Math.sin(t * 2.3) * q, pos.z - sz * d + Math.cos(t * 1.9) * q);
    this.look.set(pos.x + sx * 5.5, this.y + 1.35, pos.z + sz * 5.5);
    this.cam.lookAt(this.look);
    this.cam.rotateZ(clamp((car.om || 0) * 0.011, -0.03, 0.03));
    const f = (aspect < 1 ? 76 : 61) + clamp(sp / 41, 0, 1.1) * 11;
    this.fov += (f - this.fov) * (1 - Math.exp(-5 * dt));
    this.set(this.fov, aspect);
  }
  set(fov, aspect) {
    this.cam.fov = fov;
    this.cam.aspect = aspect;
    this.cam.updateProjectionMatrix();
  }
}
