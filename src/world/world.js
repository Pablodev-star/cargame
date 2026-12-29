// Escena completa de un circuito: suelo, pista, decoración, cielo y luz.
import * as THREE from 'three';
import { Rng } from '../core/rng.js';
import { skyAt } from './daycycle.js';
import { Particles, Skids, Streaks, Weather } from './fx.js';
import { Kit, MAT, WIND, groundShade } from './kit.js';
import { DECOR, MOVER, PLANTING, PROP } from './models.js';
import { Terrain } from './terrain.js';
import { buildTrack } from './trackmesh.js';

const s0 = (q) => [12, 22, 34][q];
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();

// Lo que se mece con el viento.
const LEAFY = new Set(['tree', 'birch', 'bush', 'flowers', 'pine', 'palm', 'jungletree', 'fern', 'cloudtree', 'neontree', 'charred', 'umbrella']);

export function pickWeather(L) {
  return new Rng(L.spec.seed).fork('clima').weighted(L.biome.weather);
}

export class World {
  constructor(L, hour, quality, weather = pickWeather(L)) {
    this.L = L;
    this.quality = quality;
    this.scene = new THREE.Scene();
    this.sky = skyAt(hour, L.biome);
    this.weatherType = weather;
    this.lights();
    this.dome();
    this.terrain = new Terrain(L);
    this.scene.add(this.terrain.mesh());
    this.scene.add(buildTrack(L, this.terrain));
    this.liquid();
    this.backdrop();
    this.plant();
    this.clouds();
    this.props();
    this.puffs = new Particles(this.scene, quality ? 420 : 200, false);
    this.sparks = new Particles(this.scene, quality ? 360 : 160, true);
    this.skids = new Skids(this.scene, 900, L.biome.id === 'snow' ? 0x5f74a8 : 0x2b2440);
    this.weather = new Weather(this.scene, weather, quality);
    this.streaks = new Streaks(this.scene, s0(quality));
    this.signal();
    this.t = 0;
  }

  lights() {
    const s = this.sky, sc = this.scene;
    const hemi = new THREE.HemisphereLight(s.hemiSky, s.hemiGround, s.hemiI);
    const sun = new THREE.DirectionalLight(s.sun, s.sunI);
    const e = (s.elev * Math.PI) / 180;
    this.sunDir = new THREE.Vector3(Math.cos(e) * Math.sin(s.azim), Math.sin(e), Math.cos(e) * Math.cos(s.azim));
    // Con el sol muy bajo las sombras serían infinitas: se limita el ángulo de luz.
    const le = Math.max(e, 0.42);
    this.lightDir = new THREE.Vector3(Math.cos(le) * Math.sin(s.azim), Math.sin(le), Math.cos(le) * Math.cos(s.azim));
    if (this.quality > 0) {
      sun.castShadow = true;
      const r = 62, z = this.quality > 1 ? 2048 : 1024;
      sun.shadow.mapSize.set(z, z);
      Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 260 });
      sun.shadow.bias = -0.0008;
      sun.shadow.normalBias = 0.06;
    }
    this.sun = sun;
    this.hemi = hemi;
    sc.add(hemi, sun, sun.target);
    this.fogBase = this.L.biome.floating ? [120, 620] : [90, 430];
    sc.fog = new THREE.Fog(s.low.clone().lerp(s.mid, 0.35), ...this.fogBase);
    this.fogColor = sc.fog.color.clone();
  }

  dome() {
    this.skyMesh = skyDome(this.sky, this.sunDir);
    this.scene.add(this.skyMesh);
  }

  /** Semáforo colgado del arco de salida: tres luces rojas y luego verde. */
  signal() {
    const m = this.L.main, k = new Kit(0.02);
    k.box(5.6, 1.7, 0.5, 0x232a45, 0, 0, 0);
    k.box(0.14, 1.4, 0.14, 0x232a45, -2, 1.4, 0);
    k.box(0.14, 1.4, 0.14, 0x232a45, 2, 1.4, 0);
    const g = k.mesh(false), p = m.at(m.length - 0.7);
    g.position.set(p.x, p.y + 5.5, p.z);
    g.rotation.y = Math.atan2(-p.tx, -p.tz);
    const geo = new THREE.CylinderGeometry(0.56, 0.56, 0.2, 12).rotateX(Math.PI / 2);
    this.lampsOn = [1.65, 0, -1.65].map((x) => {
      const q = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x4a2430 }));
      q.position.set(-x, 0, 0.3);
      g.add(q);
      return q;
    });
    this.scene.add(g);
  }
  setSignal(n, go = false) {
    this.lampsOn.forEach((l, i) => l.material.color.setHex(go ? 0x3dff9a : i < n ? 0xff3b3b : 0x4a2430));
  }

  liquidMaterial(lava) {
    const p = this.L.biome.pal;
    return (this.liqMat ||= new THREE.ShaderMaterial({
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        t: { value: 0 }, a: { value: new THREE.Color(p.liquid) }, b: { value: new THREE.Color(p.liquid2) },
        light: { value: lava ? 1 : 0.42 + this.sky.sunI * 0.19 }, amp: { value: lava ? 0.35 : 0.3 },
      }]),
      vertexShader: `uniform float t, amp; varying vec3 w; 
        #include <fog_pars_vertex>
        void main(){ vec4 q = modelMatrix * vec4(position, 1.);
          q.y += (sin(q.x*.19 + t*1.1) + cos(q.z*.23 - t*.9) + sin((q.x+q.z)*.11 + t*.7)) * amp;
          w = q.xyz; vec4 mvPosition = viewMatrix * q; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform vec3 a, b; uniform float light, t; varying vec3 w;
        #include <fog_pars_fragment>
        void main(){ vec3 n = normalize(cross(dFdx(w), dFdy(w)));
          float k = dot(n, normalize(vec3(.5,.8,.3)));
          float v = sin(w.x*.12 + t*.5 + sin(w.z*.16 - t*.3)*2.) * sin(w.z*.1 - t*.4);
          vec3 c = mix(a, b, smoothstep(.55, .95, abs(k)) * .35 + step(.55, v) * .5);
          gl_FragColor = vec4(c * light, 1.);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }));
  }

  liquid() {
    const b = this.L.biome, t = this.terrain, lava = b.id === 'volcano' || b.id === 'moon';
    if (b.liquidLevel != null) {
      const g = new THREE.PlaneGeometry(1500, 1500, 110, 110).rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, this.liquidMaterial(lava));
      m.position.set(t.cx, b.liquidLevel, t.cz);
      this.scene.add(m);
    } else if (!b.floating) {
      // Charca al fondo de cada salto
      for (const gap of this.L.gaps) {
        const c = this.L.main.at((gap.s0 + gap.s1) / 2);
        const g = new THREE.PlaneGeometry(64, gap.s1 - gap.s0 + 26, 12, 8).rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(g, this.liquidMaterial(lava));
        m.position.set(c.x, c.y - 6.5, c.z);
        m.rotation.y = Math.atan2(c.tx, c.tz);
        this.scene.add(m);
      }
    }
  }

  backdrop() {
    const b = this.L.biome, t = this.terrain, k = new Kit(0.05), rng = new Rng(this.L.spec.seed).fork('fondo');
    if (!b.floating) {
      const R = t.radius + 175;
      const col = new THREE.Color(b.pal.mount);
      for (let i = 0; i < 44; i++) {
        const a = (i / 44) * 6.2832 + rng.range(-0.05, 0.05), r = R + rng.range(-15, 75);
        const x = t.cx + Math.cos(a) * r, z = t.cz + Math.sin(a) * r;
        const c = col.clone().multiplyScalar(rng.range(0.9, 1.1)).getHex();
        if (b.id === 'city') {
          const w = rng.range(16, 34), h = rng.range(24, 92);
          k.box(w, h, w, c, x, h / 2 - 4, z, { ry: rng.range(0, 1.5) });
          if (rng.chance(0.6)) k.box(w * 0.55, h * 0.3, w * 0.55, c, x, h * 1.1 - 4, z);
        } else if (b.id === 'coast') {
          if (i % 3 === 0) k.ico([rng.range(24, 60), rng.range(14, 34), rng.range(24, 50)], c, x * 1.12, -2, z * 1.12, { ry: a, d: 1 });
        } else if (b.id === 'desert') {
          const w = rng.range(18, 44), h = rng.range(22, 56);
          k.cyl(w * 0.72, w, h, 7, c, x, h / 2 - 5, z, { ry: a });
          k.cyl(w * 0.6, w * 0.66, h * 0.32, 7, b.pal.high, x, h * 1.12 - 5, z, { ry: a });
        } else {
          const w = rng.range(34, 70), h = rng.range(34, 92) * (b.id === 'moon' ? 0.45 : 1);
          k.cone(w, h, 6, c, x, h / 2 - 8, z, { ry: rng.range(0, 3) });
          if (b.id === 'snow' && h > 45) k.cone(w * 0.42, h * 0.42, 6, 0xffffff, x, h * 0.795 - 7, z, { ry: 1 });
        }
      }
      if (b.id === 'volcano') {
        const x = t.cx + R * 0.95, z = t.cz - R * 0.3;
        k.cyl(26, 120, 130, 9, 0x4a2f3f, x, 56, z);
        k.cyl(24, 24, 3, 9, 0xffa53d, x, 120, z, { glow: true });
        this.vent = [x, 124, z];
      }
      // Faldón que une el terreno con el horizonte
      if (b.liquidLevel == null) k.cyl(R + 330, R + 330, 1, 24, b.pal.ground[0], t.cx, -7, t.cz);
    } else {
      for (let i = 0; i < 24; i++) {
        const a = rng.range(0, 6.28), r = t.radius + rng.range(110, 260), y = rng.range(-50, 40), s = rng.range(7, 20);
        const x = t.cx + Math.cos(a) * r, z = t.cz + Math.sin(a) * r;
        k.cyl(s, s * 0.8, s * 0.3, 8, b.pal.ground[i % 3], x, y, z);
        k.cone(s * 0.9, s * 1.7, 8, b.pal.rock, x, y - s, z, { rx: Math.PI });
        k.ico(s * 0.32, 0xffffff, x + s * 0.3, y + s * 0.4, z, { d: 1 });
      }
    }
    if (b.space) {
      k.ico(46, 0x6fc3ff, t.cx - 250, 165, t.cz - 240, { d: 1, glow: true, jit: 0.1 });
      k.torus(76, 5, 0xffc7e6, t.cx - 250, 165, t.cz - 240, { rx: 1.2, ry: 0.4, a: 3, b: 26, glow: true });
    }
    const g = k.mesh(false);
    g.traverse((o) => {
      if (o.isMesh && b.space && o.material === MAT.glow) o.material = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    });
    this.scene.add(g);
  }

  /** Dibuja muchas copias de un modelo con una sola llamada por material. */
  instances(kit, list, shadow = true, mat = MAT.solid) {
    const out = [];
    const add = (geo, mat, cast) => {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((o, i) => im.setMatrixAt(i, M.compose(P.set(o.x, o.y, o.z), Q.setFromEuler(E.set(0, o.ry, 0)), S.setScalar(o.s))));
      im.castShadow = cast;
      im.receiveShadow = !!cast;
      im.computeBoundingSphere();
      this.scene.add(im);
      out.push(im);
    };
    if (kit.p.length) add(groundShade(kit.solid()), mat, shadow);
    const g = kit.glow();
    if (g) add(g, MAT.glow, false);
    return out;
  }

  plant() {
    const { L, terrain: t } = this, b = L.biome, m = L.main;
    const rng = new Rng(L.spec.seed).fork('plantas');
    const taken = [];
    const fits = (x, z, r) => {
      for (const q of taken) if (Math.hypot(q[0] - x, q[1] - z) < r + q[2]) return false;
      return true;
    };
    const dens = [0.5, 0.8, 1][this.quality];
    // Grada junto a la meta
    const st = m.at(m.length - 20, -(m.lim + 5));
    const stand = new Kit();
    DECOR.stand(stand, b.pal);
    this.instances(stand, [{ x: st.x, y: st.y - 0.2, z: st.z, ry: Math.atan2(-st.tz, st.tx), s: 1 }]);
    taken.push([st.x, st.z, 11]);
    for (const [name, count, gap, s0, s1] of PLANTING[b.id]) {
      const kit = new Kit(0.05);
      DECOR[name](kit, b.pal);
      const list = [], want = Math.round(count * dens);
      const big = gap >= 5;
      for (let tries = 0; tries < want * 9 && list.length < want; tries++) {
        // Más cosas cerca de la pista, que es lo que se ve.
        const i = rng.int(0, m.n - 1), sg = rng.sign(), s = rng.range(s0, s1);
        const off = m.lim + gap * Math.max(1, s * 0.8) + Math.pow(rng.next(), 2.1) * 74;
        const p = m.at(i * m.ds, sg * off);
        const d = t.dist(p.x, p.z);
        if (d < gap * Math.max(1, s * 0.8) - 0.5) continue;
        const x = p.x, z = p.z;
        if (b.floating && d > t.edge(x, z) - 6) continue;
        const y = t.at(x, z);
        const wet = b.liquidLevel != null && y < b.liquidLevel + 0.9;
        if (name === 'sailboat' ? !wet : wet) continue;
        if (big && !fits(x, z, gap * 0.8 * s)) continue;
        if (!big && !fits(x, z, 1)) continue;
        if (big) taken.push([x, z, gap * 0.8 * s]);
        // Las casas miran a la pista; lo demás, a cualquier lado.
        const ry = big ? Math.atan2(p.tz * sg, -p.tx * sg) : rng.range(0, 6.28);
        list.push({ x, y: name === 'sailboat' ? b.liquidLevel : y - 0.25 * s, z, ry, s });
      }
      if (list.length) this.instances(kit, list, this.quality > 0, LEAFY.has(name) ? MAT.windy : MAT.solid);
    }
    // Farolas: solo de noche iluminan, pero siempre dan ritmo a las rectas.
    if (b.id === 'city' || this.sky.night) this.lamps();
  }

  lamps() {
    const { L } = this, m = L.main, list = [], pools = [];
    for (let i = 6; i < m.n; i += 13) {
      if (L.under[i] || L.bridge[i] || L.taken(i - 1, i + 1) && L.gaps.some((g) => Math.abs(g.s0 - i * m.ds) < 24)) continue;
      const sg = (i / 13) & 1 ? 1 : -1, p = m.at(i * m.ds, sg * (m.lim + 1.3));
      if (L.shortcuts.some((sc) => Math.abs(i - sc.i) < 24 || Math.abs(i - sc.j) < 24)) continue;
      list.push({ x: p.x, y: p.y, z: p.z, ry: Math.atan2(p.tz * sg, -p.tx * sg), s: 1 });
      const q = m.at(i * m.ds, sg * (m.lim - 3.2));
      pools.push(q);
    }
    if (!list.length) return;
    const k = new Kit();
    DECOR.lamp(k);
    this.instances(k, list, false);
    if (!this.sky.night) return;
    const g = new THREE.CircleGeometry(8.5, 14).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: glowTexture(), color: this.L.biome.id === 'city' ? 0xffb0e0 : 0xffd58a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const im = new THREE.InstancedMesh(g, mat, pools.length);
    pools.forEach((p, i) => {
      const sl = m.at(p.i * m.ds + 3), pitch = Math.atan2(sl.y - p.y, 3);
      im.setMatrixAt(i, M.compose(P.set(p.x, p.y + 0.12, p.z), Q.setFromEuler(E.set(-pitch, Math.atan2(p.tx, p.tz), 0, 'YXZ')), S.setScalar(1)));
    });
    E.order = 'XYZ';
    this.scene.add(im);
  }

  clouds() {
    if (this.L.biome.space) return;
    const k = new Kit(0.02), rng = new Rng(3);
    for (const [x, y, z, r] of [[0, 0, 0, 9], [9, -1, 2, 6.5], [-9, -1.4, -1, 6], [3, 3.4, 0, 6.5], [15, -2.5, 0, 4]]) k.ico([r, r * 0.6, r * 0.75], 0xffffff, x, y, z, { d: 1 });
    const list = [], t = this.terrain, low = this.L.biome.floating;
    for (let i = 0; i < (low ? 42 : 20); i++) {
      const a = rng.range(0, 6.28), r = rng.range(low ? 20 : 90, t.radius + 210);
      list.push({ x: t.cx + Math.cos(a) * r, y: low && i % 3 ? rng.range(-75, -38) : rng.range(82, 135), z: t.cz + Math.sin(a) * r, ry: rng.range(0, 6), s: rng.range(0.8, 2.4) });
    }
    const s = this.sky, tint = s.low.clone().lerp(new THREE.Color(0xffffff), s.night ? 0.05 : 0.45);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, color: tint, emissive: s.low.clone().lerp(new THREE.Color(0xffffff), s.night ? 0 : 0.4), emissiveIntensity: s.night ? 0.3 : 0.5, fog: false });
    const im = new THREE.InstancedMesh(k.solid(), mat, list.length);
    list.forEach((o, i) => im.setMatrixAt(i, M.compose(P.set(o.x, o.y, o.z), Q.setFromEuler(E.set(0, o.ry, 0)), S.setScalar(o.s))));
    im.computeBoundingSphere();
    this.cloudMesh = im;
    this.scene.add(im);
  }

  props() {
    const by = new Map();
    this.L.items.forEach((it) => {
      if (!by.has(it.type)) by.set(it.type, []);
      by.get(it.type).push(it.id);
    });
    this.itemAt = [];
    for (const [type, ids] of by) {
      const k = new Kit(0.04);
      PROP[type](k, this.L.biome.pal);
      const ims = this.instances(k, ids.map((id) => {
        const it = this.L.items[id];
        return { x: it.x, y: it.y, z: it.z, ry: it.rot, s: 1 };
      }), this.quality > 0);
      ims.forEach((im) => (im.frustumCulled = false));
      ids.forEach((id, i) => (this.itemAt[id] = [ims, i]));
    }
    this.moverMesh = this.L.movers.map((m) => {
      const k = new Kit(0.05);
      MOVER[m.type](k, this.L.biome.pal);
      const g = k.mesh(this.quality > 0);
      this.scene.add(g);
      if (m.def.geyser) {
        const j = new Kit(0.12), c = this.L.biome.pal;
        j.cyl(0.55, 1.15, 7, 7, c.liquid, 0, 3.5, 0, { glow: true });
        j.ico([1.8, 1.1, 1.8], c.liquid2, 0, 7, 0, { glow: true });
        g.jet = j.mesh(false);
        g.add(g.jet);
      }
      return g;
    });
  }

  syncProps(props) {
    for (const it of props.dirty) {
      const [ims, i] = this.itemAt[it.id];
      const c = it.down && !it.still ? 0.8 : 0;
      // Giran sobre su centro, no sobre la base.
      Q.setFromEuler(E.set(it.rx, it.rot, it.rz));
      P.set(0, -c, 0).applyQuaternion(Q);
      M.compose(P.set(it.x + P.x, it.y + P.y + c + (it.still ? 0.45 : 0), it.z + P.z), Q, S.setScalar(it.scale));
      for (const im of ims) {
        im.setMatrixAt(i, M);
        im.instanceMatrix.needsUpdate = true;
      }
    }
    props.dirty.clear();
    props.movers.forEach((o, i) => {
      const g = this.moverMesh[i], t = props.time;
      g.position.set(o.x, o.y, o.z);
      if (o.def.geyser) {
        g.jet.scale.set(0.5 + o.power * 0.6, Math.max(0.001, o.power), 0.5 + o.power * 0.6);
        g.jet.visible = o.power > 0.02;
        const w = 1 + o.warn * 0.12 * Math.sin(t * 30);
        g.scale.set(w, 1, w);
        if (o.warn > 0 && Math.random() < 0.3) this.sparks.add(o.x + Math.random() - 0.5, o.y + 0.4, o.z + Math.random() - 0.5, { vy: 5, c: this.L.biome.pal.liquid2, s: 0.22, life: 0.5, g: 6 });
      } else {
        g.rotation.y = o.rot;
        const roll = o.type === 'roller' || o.type === 'tumbleweed';
        if (roll) {
          const R = o.type === 'roller' ? 1.75 : 1.3;
          g.children.forEach((c) => {
            const a = (o.clat / R) * Math.sign(o.dir);
            c.rotation.x = a;
            c.position.set(0, R - Math.cos(a) * R, -Math.sin(a) * R);
          });
          if (o.type === 'tumbleweed') g.position.y += Math.abs(Math.sin(t * 5)) * 0.6;
        } else if (o.type !== 'gate') g.position.y += Math.abs(Math.sin(t * 7 + i)) * 0.24;
        else g.rotation.y = Math.atan2(this.L.main.tx[o.i], this.L.main.tz[o.i]);
      }
    });
  }

  update(dt, focus, cam) {
    this.t += dt;
    WIND.value = this.t;
    if (this.liqMat) this.liqMat.uniforms.t.value = this.t;
    this.sun.position.copy(focus).addScaledVector(this.lightDir, 130);
    this.sun.target.position.copy(focus);
    this.skyMesh.position.copy(cam.position);
    if (this.cloudMesh) this.cloudMesh.position.x = Math.sin(this.t * 0.01) * 40;
    this.weather.update(dt, cam.position);
    const w = this.weather.power(), d = this.weather.def;
    if (d?.fog) {
      const f = this.scene.fog, k = 1 + (d.fog - 1) * w, tint = new THREE.Color(d.tint);
      if (this.sky.night) tint.multiplyScalar(0.32);
      f.near = this.fogBase[0] * k * k * 0.6;
      f.far = this.fogBase[1] * k;
      f.color.copy(this.fogColor).lerp(tint, w * 0.8);
      this.skyMesh.material.uniforms.haze.value.copy(f.color);
      this.skyMesh.material.uniforms.hazeAmt.value = w * (d.fog < 0.6 ? 0.95 : 0.5);
    }
    if (this.vent && Math.random() < dt * 14) {
      const [x, y, z] = this.vent;
      this.sparks.add(x + (Math.random() - 0.5) * 20, y, z + (Math.random() - 0.5) * 20, { vx: (Math.random() - 0.5) * 24, vy: 30 + Math.random() * 22, vz: (Math.random() - 0.5) * 24, g: 20, s: 2.4, life: 3.4, c: 0xffa53d });
    }
    this.puffs.update(dt, cam.position);
    this.sparks.update(dt, cam.position);
  }

  dispose() {
    const keep = new Set(Object.values(MAT));
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
      if (o.material && !keep.has(o.material)) o.material.dispose();
    });
    this.sun.shadow?.map?.dispose();
  }
}

/** Cúpula del cielo: degradado, sol o luna y estrellas. */
export function skyDome(s, sunDir) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: s.top }, mid: { value: s.mid }, low: { value: s.low }, sun: { value: s.sun },
      dir: { value: sunDir }, stars: { value: s.stars ? 1 : s.night ? 0.85 : 0 }, moon: { value: s.night || s.stars ? 1 : 0 },
      haze: { value: new THREE.Color(0xffffff) }, hazeAmt: { value: 0 },
    },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.); gl_Position.z = gl_Position.w*.99999; }',
    fragmentShader: `
      uniform vec3 top, mid, low, sun, dir, haze; uniform float stars, moon, hazeAmt; varying vec3 d;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(12.99,78.23,37.71))) * 43758.55); }
      void main(){
        vec3 n = normalize(d);
        float y = max(n.y, 0.);
        vec3 c = mix(low, mid, smoothstep(0., .2, y));
        c = mix(c, top, smoothstep(.14, .72, y));
        float a = dot(n, normalize(dir));
        c += sun * (pow(max(a, 0.), 8.) * .22 + pow(max(a, 0.), 60.) * .3) * (1. - moon * .75);
        float disc = smoothstep(moon > .5 ? .9975 : .9965, moon > .5 ? .9979 : .9972, a);
        c = mix(c, moon > .5 ? vec3(1.,.97,.86) : mix(vec3(1.), sun, .25) * 1.15, disc);
        if (stars > 0.) {
          vec3 q = floor(n * 95.); vec3 f = fract(n * 95.) - .5;
          float r = h3(q);
          c += step(.985, r) * smoothstep(.34, .0, length(f)) * stars * smoothstep(.02, .3, n.y);
        }
        c = mix(c, haze, hazeAmt * (1. - .45 * y));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

let _glow;
export function glowTexture() {
  if (_glow) return _glow;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  _glow = new THREE.CanvasTexture(c);
  return _glow;
}
