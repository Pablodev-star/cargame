// Expositor giratorio para el garaje y la tienda.
import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { CARS, PAINTS } from '../cars/catalog.js';
import { CAR_MAT, buildCar, disposeCar } from '../cars/models.js';
import { save, store } from '../core/save.js';
import { stage } from '../game/stage.js';
import { CarView } from '../game/view.js';
import { Particles } from '../world/fx.js';
import { Kit } from '../world/kit.js';
import { button, coins, h, icon, toast, ui } from './dom.js';

class Room {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7a63d6);
    this.scene.fog = new THREE.Fog(0x7a63d6, 16, 42);
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 120);
    this.scene.add(new THREE.HemisphereLight(0xe9e2ff, 0x8a6ab0, 1.9));
    const d = new THREE.DirectionalLight(0xfff1d6, 2.9);
    d.position.set(4, 8, 6);
    d.castShadow = true;
    d.shadow.mapSize.set(1024, 1024);
    Object.assign(d.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
    d.shadow.normalBias = 0.04;
    this.scene.add(d);
    const k = new Kit(0.02);
    k.cyl(3.5, 3.8, 0.5, 20, 0xffd45e, 0, -0.26);
    k.cyl(3.1, 3.1, 0.06, 20, 0xfff3dc, 0, 0.0);
    for (let i = 0; i < 20; i++) k.box(0.5, 0.2, 0.12, i % 2 ? 0xff8f6b : 0xffffff, Math.sin(i * 0.314) * 3.72, -0.24, Math.cos(i * 0.314) * 3.72, { ry: i * 0.314 });
    this.plate = k.mesh(false);
    this.scene.add(this.plate);
    const f = new Kit(0.03);
    f.cyl(60, 60, 0.2, 24, 0x6a54c4, 0, -0.65);
    for (let i = 0; i < 30; i++) f.ico(0.5 + (i % 4) * 0.5, [0x8d78e6, 0x9f8cf0, 0x7460d0][i % 3], Math.sin(i * 2.4) * (8 + (i % 7) * 2.4), (i % 5) * 1.7 - 0.5, -6 - Math.abs(Math.cos(i * 2.4)) * 14);
    this.scene.add(f.mesh(false));
    // Mundo mínimo para reutilizar los efectos de carrera.
    this.fake = { scene: this.scene, sky: {}, quality: 2, L: { biome: { id: 'meadow', pal: {} }, main: { hw: 9 } } };
    this.fake.puffs = new Particles(this.scene, 160, false);
    this.fake.sparks = new Particles(this.scene, 160, true);
    this.fake.skids = { mark() {}, stop() {} };
    this.a = 0.6;
    this.pop = 0;
  }
  show(id, paint) {
    this.car?.dispose();
    this.car = new CarView(this.fake, id, paint);
    this.pop = 1;
  }
  update(dt, aspect) {
    this.a += dt * 0.55;
    this.pop = Math.max(0, this.pop - dt * 3.2);
    const v = this.car;
    if (v) {
      const s = 1 - this.pop * this.pop * 0.5, y = Math.abs(Math.sin(this.pop * 3.1)) * 0.7;
      const st = { x: 0, y: y + 0.03, z: 0, th: this.a, vx: 0, vz: 0, vy: 0, speed: 11, vf: 9, grounded: true, slip: 0, om: 0, st: Math.sin(this.a * 2) * 0.5, lat: 0, onCut: -1, input: { gas: 1 }, id: 0 };
      v.update(st, st, 1, dt);
      v.effects(st, dt, true);
      v.g.scale.setScalar(s);
    }
    this.plate.rotation.y = this.a;
    this.fake.puffs.update(dt);
    this.fake.sparks.update(dt);
    const tall = aspect < 1;
    const d = tall ? 17 : 13.5;
    this.camera.position.set(0, tall ? 4.6 : 3.7, d);
    this.camera.lookAt(0, 0.9, 0);
    this.camera.aspect = aspect;
    // Desplaza la imagen para que el coche quede en el hueco libre.
    const w = innerWidth, hh = innerHeight;
    tall ? this.camera.setViewOffset(w, hh, 0, hh * 0.17, w, hh) : this.camera.setViewOffset(w, hh, w * 0.2, hh * 0.05, w, hh);
    this.camera.updateProjectionMatrix();
  }
  dispose() {
    this.car?.dispose();
    this.scene.traverse((o) => o.geometry?.dispose());
  }
}

const thumbs = {};
/** Retrato de cada coche, hecho una sola vez con el mismo renderizador. */
function thumb(id) {
  if (thumbs[id]) return thumbs[id];
  const r = stage.r, W = 220, H = 148;
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, colorSpace: THREE.SRGBColorSpace });
  const s = new THREE.Scene();
  s.add(new THREE.HemisphereLight(0xf2ecff, 0xb09ac0, 2));
  const d = new THREE.DirectionalLight(0xfff1d6, 2.8);
  d.position.set(3, 6, 5);
  s.add(d);
  const env = CAR_MAT.envMap;
  CAR_MAT.envMap = null;
  CAR_MAT.needsUpdate = true;
  const g = buildCar(id, null, false);
  g.rotation.y = 0.7;
  s.add(g);
  const c = new THREE.PerspectiveCamera(26, W / H, 0.1, 50);
  c.position.set(0, 3.3, 11.6);
  c.lookAt(0, 1.12, 0);
  const col = new THREE.Color(), al = r.getClearAlpha();
  r.getClearColor(col);
  r.setClearColor(0, 0);
  r.setRenderTarget(rt);
  r.clear();
  r.render(s, c);
  const px = new Uint8Array(W * H * 4);
  r.readRenderTargetPixels(rt, 0, 0, W, H, px);
  r.setRenderTarget(null);
  r.setClearColor(col, al);
  rt.dispose();
  disposeCar(g);
  CAR_MAT.envMap = env;
  CAR_MAT.needsUpdate = true;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const x = cv.getContext('2d'), im = x.createImageData(W, H);
  // El búfer sale del revés.
  for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) {
    const a = ((H - 1 - y) * W + q) * 4, b = (y * W + q) * 4;
    for (let i = 0; i < 3; i++) im.data[b + i] = px[a + i];
    im.data[b + 3] = px[a + 3];
  }
  x.putImageData(im, 0, 0);
  return (thumbs[id] = cv.toDataURL());
}

export function showroom(shop, back) {
  const room = new Room();
  let sel = shop ? (CARS.find((c) => !save.cars.includes(c.id)) || CARS[0]).id : save.car;
  const money = h('div');
  const info = h('div.info'), grid = h('div.grid.scroll');
  const paintOf = (id) => save.paint[id] ?? null;
  const pick = (id) => {
    sel = id;
    audio.fx('click');
    if (!shop) {
      save.car = id;
      store();
    }
    draw();
    room.show(id, paintOf(id));
  };
  const buy = (c) => {
    if (save.coins < c.price) {
      audio.fx('no');
      toast(`Te faltan ${c.price - save.coins} monedas. ¡A correr!`);
      return;
    }
    save.coins -= c.price;
    save.cars.push(c.id);
    save.car = c.id;
    store();
    audio.fx('buy');
    for (let i = 0; i < 46; i++) room.fake.sparks.add(0, 1.6, 0, { vx: (Math.random() - 0.5) * 13, vy: 3 + Math.random() * 7, vz: (Math.random() - 0.5) * 13, g: 12, s: 0.14, life: 1.2, c: [0xffd45e, 0xff8fb8, 0x7fb8ff, 0x7de0a5][i % 4] });
    room.pop = 1;
    draw();
    toast(`¡${c.name} ya es tuyo!`);
  };
  const draw = () => {
    money.replaceChildren(coins(save.coins));
    const c = CARS.find((q) => q.id === sel), own = save.cars.includes(sel);
    info.replaceChildren(...[
      h('h1', null, c.name), h('p', null, c.desc),
      own && !shop ? h('div.paints', null, PAINTS.map((p) => h('button' + (paintOf(sel) === p ? '.on' : ''), {
        style: { background: p == null ? `conic-gradient(#ff8f6b,#ffd45e,#7de0a5,#7fb8ff,#b48cff,#ff8f6b)` : '#' + p.toString(16).padStart(6, '0') },
        'aria-label': p == null ? 'Color original' : 'Pintura',
        onclick: () => {
          save.paint[sel] = p;
          store();
          audio.fx('click');
          draw();
          room.show(sel, p);
        },
      }))) : null,
      shop ? (own ? button(save.car === sel ? 'Lo llevas puesto' : 'Usar este coche', 'go', () => {
        save.car = sel;
        store();
        draw();
      }, { disabled: save.car === sel }) : button([h('i.coin'), String(c.price), ' Comprar'], save.coins >= c.price ? 'gold' : '', () => buy(c))) : null,
    ].filter(Boolean));
    grid.replaceChildren(...CARS.filter((q) => shop || save.cars.includes(q.id)).map((q) => {
      const has = save.cars.includes(q.id);
      return h('button.card' + (q.id === sel ? '.on' : ''), { onclick: () => pick(q.id) },
        h('img', { src: thumb(q.id), alt: '' }), h('span', null, q.name),
        shop && !has ? h('span.price', null, h('i.coin.s'), String(q.price)) : null,
        save.car === q.id ? h('span.tag', null, 'En uso') : shop && has ? h('span.tag', { style: { background: 'var(--ink2)' } }, 'Tuyo') : null);
    }));
  };
  const el = h('div.screen.show', null,
    h('div.bar', null, button(icon('back'), 'icon.back', back, { 'aria-label': 'Volver' }), h('h2', null, shop ? 'Tienda' : 'Garaje'), money),
    info, h('div.panel.side', null, grid));
  draw();
  ui.replaceChildren(el);
  stage.set(room);
  room.show(sel, paintOf(sel));
}
