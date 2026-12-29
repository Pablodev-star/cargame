// Expositor: un cartel a todo color por coche, con su nombre enorme detrás.
import * as THREE from 'three';
import { audio } from '../audio/audio.js';
import { CAR, CARS, PAINTS } from '../cars/catalog.js';
import { save, store } from '../core/save.js';
import { stage } from '../game/stage.js';
import { CarView } from '../game/view.js';
import { Particles } from '../world/fx.js';
import { Kit } from '../world/kit.js';
import { button, coins, h, icon, toast, ui } from './dom.js';
import { carShot, lazyShot } from './shots.js';

/** Fondo de color plano con franjas diagonales, como un cartel de carreras. */
const backdrop = () => new THREE.Mesh(new THREE.SphereGeometry(80, 24, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { c: { value: new THREE.Color() } },
  vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform vec3 c; varying vec3 d;
    void main(){
      vec3 k = c * mix(.86, 1.1, smoothstep(-.5, .8, d.y));
      float x = d.x + d.y * .42;
      float a = step(-.44, x) * step(x, -.3) + step(-.27, x) * step(x, -.235) + step(.33, x) * step(x, .52);
      k = mix(k, k * 1.18 + .045, a * step(d.z, 0.));
      // Lo de detrás de la cámara es blanco: da brillo a la carrocería.
      k = mix(k, vec3(1.), smoothstep(.1, .9, d.z) * .8);
      gl_FragColor = vec4(k, 1.);
      #include <colorspace_fragment>
    }`,
}));

/** ¿Pide el fondo letras oscuras? */
const light = (c) => {
  const [r, g, b] = [16, 8, 0].map((s) => (((c >> s) & 255) / 255) ** 2.2);
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.42;
};

class Room {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9a94b0, 1.7));
    const d = new THREE.DirectionalLight(0xfff4e0, 2.7);
    d.position.set(4, 8, 6);
    d.castShadow = true;
    d.shadow.mapSize.set(1024, 1024);
    Object.assign(d.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 });
    d.shadow.normalBias = 0.04;
    this.scene.add(d);
    this.back = backdrop();
    this.scene.add(this.back);
    const k = new Kit(0.01);
    k.cyl(3.7, 3.7, 0.36, 40, 0xffffff, 0, -0.18);
    for (let i = 0; i < 24; i++) k.box(0.5, 0.37, 0.14, i % 2 ? 0x141b34 : 0xffffff, Math.sin(i * 0.2618) * 3.66, -0.18, Math.cos(i * 0.2618) * 3.66, { ry: i * 0.2618 });
    this.plate = k.mesh(false);
    this.plate.traverse((o) => (o.receiveShadow = true));
    this.scene.add(this.plate);
    this.cv = document.createElement('canvas');
    this.cv.width = 1400;
    this.cv.height = 300;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.word = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, toneMapped: false }));
    this.scene.add(this.word);
    // Mundo mínimo para reutilizar los efectos de carrera y los reflejos.
    this.world = { scene: this.scene, sky: {}, quality: Math.max(1, stage.quality), skyMesh: this.back, L: { biome: { id: 'meadow', pal: {} }, main: { hw: 9 } } };
    this.world.puffs = new Particles(this.scene, 220, false);
    this.world.sparks = new Particles(this.scene, 160, true);
    this.world.skids = { mark() {}, stop() {} };
    this.a = 0.6;
    this.v = 0.5;
    this.pop = 0;
    this.color = new THREE.Color(0x2fb7a6);
  }
  show(id, paint) {
    this.car?.dispose();
    this.car = new CarView(this.world, id, paint);
    this.pop = 1;
    this.color.setHex(CAR[id].bg);
    if (this.id !== id) this.write(CAR[id]);
    if (!this.id) this.back.material.uniforms.c.value.copy(this.color);
    this.id = id;
  }
  write({ name, color, bg }) {
    const x = this.cv.getContext('2d');
    x.clearRect(0, 0, 1400, 300);
    x.font = '270px "Bagel Fat One", sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = color === 0xffffff || light(bg) ? '#141b34' : '#fff';
    this.len = Math.min(1, (x.measureText(name).width + 30) / 1400);
    x.fillText(name, 700, 160, 1380);
    this.tex.needsUpdate = true;
    this.slide = 1;
  }
  confetti() {
    for (let i = 0; i < 90; i++) this.world.puffs.add(0, 1.6, 0, { vx: (Math.random() - 0.5) * 15, vy: 4 + Math.random() * 8, vz: (Math.random() - 0.5) * 13, g: 11, s: 0.13, life: 1.8, c: [0xffcc00, 0xff4a2e, 0xffffff, 0x2f8bff, 0x19c37d][i % 5] });
    this.pop = 1;
  }
  update(dt, aspect) {
    if (!this.held) this.v += (0.45 - this.v) * (1 - Math.exp(-1.6 * dt));
    this.a += dt * this.v;
    this.pop = Math.max(0, this.pop - dt * 3);
    this.slide = Math.max(0, this.slide - dt * 2.6);
    this.back.material.uniforms.c.value.lerp(this.color, 1 - Math.exp(-9 * dt));
    const v = this.car;
    if (v) {
      const y = Math.abs(Math.sin(this.pop * 3.1)) * 0.8;
      const st = { x: 0, y: y + 0.03, z: 0, th: this.a, vx: 0, vz: 0, vy: 0, speed: 11, vf: 9, grounded: true, slip: 0, om: 0, st: Math.sin(this.a * 2) * 0.5, lat: 0, onCut: -1, input: { gas: 1 }, id: 0 };
      v.update(st, st, 1, dt);
      v.effects(st, dt, true);
      v.g.scale.setScalar(1 - this.pop * this.pop * 0.4);
    }
    this.plate.rotation.y = this.a;
    this.world.puffs.update(dt, this.camera.position);
    this.world.sparks.update(dt, this.camera.position);
    const tall = aspect < 1, d = tall ? 27 : 15, cam = this.camera, w = innerWidth, hh = innerHeight;
    cam.position.set(0, tall ? 4.4 : 3.3, d);
    cam.lookAt(0, 1.3, 0);
    cam.aspect = aspect;
    // El nombre ocupa el ancho visible, por detrás del coche.
    const far = d + 5, vw = 2 * far * Math.tan((15 * Math.PI) / 180) * aspect, W = Math.min((vw * 0.88) / this.len, ((vw / aspect) * 0.4) / 0.184);
    const e = this.slide * this.slide * this.slide;
    this.word.scale.set(W, (W * 300) / 1400, 1);
    // Justo debajo de la barra superior, sea cual sea la pantalla.
    const vh = vw / aspect, up = tall ? 0.15 : 0.09, mid = (tall ? 0.2 : 74 / hh) + (W * 0.092) / vh;
    this.word.position.set(-e * vw, (0.5 - mid - up) * vh, -far).applyQuaternion(cam.quaternion).add(cam.position);
    this.word.quaternion.copy(cam.quaternion);
    cam.setViewOffset(w, hh, 0, hh * up, w, hh);
    cam.updateProjectionMatrix();
  }
  dispose() {
    this.car?.dispose();
    this.tex.dispose();
    this.word.material.dispose();
    this.back.material.dispose();
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      if (o.isLight) o.dispose();
    });
  }
}

export function showroom(shop, back) {
  const room = new Room();
  let sel = shop ? (CARS.find((c) => !save.cars.includes(c.id)) || CARS[0]).id : save.car;
  const money = h('div'), info = h('div.info'), film = h('div.film');
  const paintOf = (id) => save.paint[id] ?? null;
  const pick = (id) => {
    if (id === sel) return;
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
      return toast(`Te faltan ${c.price - save.coins} monedas. ¡A correr!`);
    }
    save.coins -= c.price;
    save.cars.push(c.id);
    save.car = c.id;
    store();
    audio.fx('buy');
    room.confetti();
    draw();
    toast(`¡${c.name} ya es tuyo!`);
  };
  const list = CARS.filter((q) => shop || save.cars.includes(q.id));
  const cards = list.map((q) => {
    const img = h('img', { alt: '', draggable: false });
    lazyShot(img, () => carShot(q.id));
    return h('button.card', { onclick: () => pick(q.id), style: { '--c': '#' + q.bg.toString(16).padStart(6, '0') } }, img, h('span', null, q.name), h('div.st'));
  });
  film.append(...cards);
  const draw = () => {
    money.replaceChildren(coins(save.coins));
    const c = CAR[sel], own = save.cars.includes(sel);
    el.classList.toggle('light', light(c.bg));
    info.replaceChildren(...[
      h('div.txt', null, h('h1', null, c.name), h('p', null, c.desc)),
      own ? h('div.paints', { role: 'group', 'aria-label': 'Pintura' }, PAINTS.map((p, i) => h('button' + (paintOf(sel) === p ? '.on' : ''), {
        style: { background: '#' + (p ?? c.color).toString(16).padStart(6, '0') },
        'aria-label': i ? 'Pintura ' + i : 'Color original', 'aria-pressed': String(paintOf(sel) === p),
        onclick: () => {
          save.paint[sel] = p;
          store();
          audio.fx('click');
          draw();
          room.show(sel, p);
        },
      }, i ? null : icon('undo')))) : null,
      own ? button(save.car === sel ? [icon('check'), 'En uso'] : 'Usar este', 'go', () => {
        save.car = sel;
        store();
        draw();
      }, { disabled: save.car === sel }) : button([h('i.coin'), c.price.toLocaleString('es'), h('span', null, 'Comprar')], save.coins >= c.price ? 'gold' : 'poor', () => buy(c)),
    ].filter(Boolean));
    cards.forEach((e, i) => {
      const q = list[i], has = save.cars.includes(q.id);
      e.classList.toggle('on', q.id === sel);
      e.classList.toggle('no', !has);
      e.lastChild.replaceChildren(...(save.car === q.id ? [icon('check')] : has ? [] : [h('i.coin.s'), String(q.price)]));
    });
    const on = cards[list.findIndex((q) => q.id === sel)];
    requestAnimationFrame(() => film.scrollTo({ left: on.offsetLeft - film.clientWidth / 2 + on.offsetWidth / 2, behavior: 'smooth' }));
  };
  const area = h('div.turn', { 'aria-hidden': 'true' });
  let px = null;
  area.addEventListener('pointerdown', (e) => {
    area.setPointerCapture(e.pointerId);
    px = e.clientX;
    room.held = true;
    room.v = 0;
  });
  area.addEventListener('pointermove', (e) => {
    if (px == null) return;
    room.a += (e.clientX - px) * 0.011;
    room.v = (e.clientX - px) * 0.35;
    px = e.clientX;
  });
  for (const t of ['pointerup', 'pointercancel']) area.addEventListener(t, () => {
    px = null;
    room.held = false;
  });
  const el = h('div.screen.show', null, area,
    h('div.bar', null, button(icon('back'), 'icon.back', back, { 'aria-label': 'Volver' }), h('h2', null, shop ? 'Tienda' : 'Garaje'), money),
    info, film);
  film.addEventListener('wheel', (e) => (film.scrollLeft += e.deltaY), { passive: true });
  ui.replaceChildren(el);
  draw();
  room.show(sel, paintOf(sel));
  stage.set(room);
}
