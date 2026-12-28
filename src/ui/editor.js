// Editor de mapas: se dibuja el circuito con el dedo, se ajustan puntos y
// alturas, se colocan objetos y se prueba. Avisa de lo que no funcionaría.
import { audio } from '../audio/audio.js';
import { randomSeed } from '../core/rng.js';
import { save, store } from '../core/save.js';
import { stage } from '../game/stage.js';
import { BIOMES, BIOME_IDS, ITEMS, MOVERS, PATCHES } from '../track/biomes.js';
import { makeLayout } from '../track/layout.js';
import { Ribbon } from '../track/ribbon.js';
import { validateMap } from '../track/validate.js';
import { HOURS, HOUR_LIST, phaseOf } from '../world/daycycle.js';
import { button, confirmSheet, h, icon, seg, sheet, toast, ui, wipe } from './dom.js';
import { bgOf, gallery } from './gallery.js';
import { shapeOf } from './minimap.js';

const EMOJI = { cone: '🔶', tire: '🛞', barrel: '🛢️', crate: '📦', hay: '🌾', pot: '🏺', snowball: '⚪', snowman: '⛄', buoy: '🛟', log: '🪵', balloon: '🎈', cheese: '🧀', barrier: '🚧', rock: '🪨', ramp: '⏫', gap: '🕳️', sheep: '🐑', tumbleweed: '🌀', roller: '🔴', crab: '🦀', gate: '🚧', geyser: '⛲', quicksand: '🟠', mud: '🟤', ice: '🧊', puddle: '💧', lava: '🔥', cloud: '☁️', dust: '🟡' };
const nameOf = (t) => (t === 'ramp' ? 'Rampa' : t === 'gap' ? 'Salto' : t.startsWith('patch:') ? PATCHES[t.slice(6)].name : t.startsWith('mover:') ? MOVERS[t.slice(6)].name : ITEMS[t].name);
const emojiOf = (t) => EMOJI[t.replace(/^\w+:/, '')] || '❔';
const hex = (c) => '#' + c.toString(16).padStart(6, '0');

/** Convierte un mapa por seed en uno editable. */
function toEditable(m) {
  const L = makeLayout({ biome: m.biome, seed: m.seed });
  const r = L.main, nodes = [], step = 9;
  for (let i = 0; i < r.n - step / 2; i += step) nodes.push({ x: Math.round(r.x[i]), z: Math.round(r.z[i]), h: Math.round(r.y[i] - 6) });
  const put = (type, s, lat) => {
    const p = r.at(s, lat);
    return { type, x: p.x, z: p.z };
  };
  return {
    name: 'Copia de ' + BIOMES[m.biome].name, biome: m.biome, seed: m.seed, hour: m.hour, nodes, flips: [], cuts: L.shortcuts.length,
    start: { x: r.x[0], z: r.z[0] },
    items: [
      ...L.items.filter((i) => i.path < 0).map((i) => put(i.type, i.s, i.lat)),
      ...L.gaps.map((g) => put('gap', g.s0, 0)),
      ...L.ramps.filter((q) => !q.full).map((q) => put('ramp', q.s0, (q.lat0 + q.lat1) / 2)),
      ...L.patches.map((q) => put('patch:' + q.type, q.s0, q.lat)),
      ...L.movers.map((q) => put('mover:' + q.type, q.s, q.lat)),
    ],
  };
}

export function editor(app, src) {
  stage.set(null);
  const known = BIOME_IDS.filter((b) => b === 'meadow' || save.seen.includes(b));
  const original = src?.id ? src : null;
  let map = src ? structuredClone(src.nodes ? src : toEditable(src)) : { name: '', biome: known[0], seed: randomSeed(), hour: HOURS.noon, nodes: [], items: [], flips: [], cuts: 0 };
  delete map.report;
  let tool = map.nodes.length ? 'nodes' : 'draw', brush = 'cone', sel = -1, result = { problems: [] }, dirty = false, focus = null;
  const undo = [];
  const canvas = h('canvas'), x = canvas.getContext('2d');
  const view = { x: 0, z: 0, k: 1 };
  const issues = h('div.issues'), pal = h('div.pal'), tools = h('div.tools'), tip = h('div.tip');
  const name = h('input.name', { type: 'text', maxLength: 26, placeholder: 'Nombre del mapa', value: map.name, 'aria-label': 'Nombre del mapa', oninput: () => {
    map.name = name.value;
    dirty = true;
  } });
  const clean = () => {
    const { report, ...m } = map;
    return structuredClone(m);
  };
  const push = () => {
    undo.push(JSON.stringify(clean()));
    if (undo.length > 60) undo.shift();
    dirty = true;
  };

  // ── Vista ──
  const fit = () => {
    const p = map.nodes;
    const w = canvas.clientWidth || innerWidth, hh = canvas.clientHeight || innerHeight;
    if (p.length < 3) return Object.assign(view, { x: 0, z: 0, k: Math.min(w, hh) / 520 });
    const xs = p.map((q) => q.x), zs = p.map((q) => q.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    Object.assign(view, { x: (x0 + x1) / 2, z: (z0 + z1) / 2, k: Math.min((w * 0.62) / (x1 - x0 + 40), (hh * 0.6) / (z1 - z0 + 40)) });
  };
  const S = (px, pz) => [(px - view.x) * view.k + canvas.clientWidth / 2, (pz - view.z) * view.k + canvas.clientHeight / 2];
  const W = (sx, sy) => ({ x: (sx - canvas.clientWidth / 2) / view.k + view.x, z: (sy - canvas.clientHeight / 2) / view.k + view.z });

  let shapeTimer = 0;
  const rebuild = () => {
    result = validateMap(map);
    drawIssues();
    draw();
    clearTimeout(shapeTimer);
  };
  const soon = () => {
    if (!shapeTimer) shapeTimer = setTimeout(() => {
      shapeTimer = 0;
      result = validateMap(map);
      drawIssues();
      draw();
    }, 60);
  };

  function draw() {
    const d = Math.min(2, devicePixelRatio || 1), w = canvas.clientWidth, hh = canvas.clientHeight;
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(hh * d)) {
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(hh * d);
    }
    x.setTransform(d, 0, 0, d, 0, 0);
    x.clearRect(0, 0, w, hh);
    const b = BIOMES[map.biome], P = b.pal, k = view.k;
    // Cuadrícula de referencia
    x.strokeStyle = '#ffffff30';
    x.lineWidth = 1;
    const g = 50, a = W(0, 0), z = W(w, hh);
    x.beginPath();
    for (let q = Math.floor(a.x / g) * g; q < z.x; q += g) {
      const [sx] = S(q, 0);
      x.moveTo(sx, 0);
      x.lineTo(sx, hh);
    }
    for (let q = Math.floor(a.z / g) * g; q < z.z; q += g) {
      const [, sy] = S(0, q);
      x.moveTo(0, sy);
      x.lineTo(w, sy);
    }
    x.stroke();
    x.lineJoin = x.lineCap = 'round';
    const pts = result.shape?.points;
    if (pts) {
      const line = (from, to, col, width) => {
        x.beginPath();
        for (let i = from; i <= to; i++) {
          const q = pts[((i % pts.length) + pts.length) % pts.length];
          i === from ? x.moveTo(...S(q.x, q.z)) : x.lineTo(...S(q.x, q.z));
        }
        x.strokeStyle = col;
        x.lineWidth = width * k;
        x.stroke();
      };
      const lim = b.gen.hw + b.gen.verge;
      line(0, pts.length, '#2b235655', lim * 2 + 4);
      line(0, pts.length, hex(P.curbB), b.gen.hw * 2 + 1.5);
      line(0, pts.length, hex(P.road), b.gen.hw * 2 - 2);
      for (const sc of result.layout?.shortcuts || []) {
        x.beginPath();
        for (let i = 0; i < sc.ribbon.n; i++) x[i ? 'lineTo' : 'moveTo'](...S(sc.ribbon.x[i], sc.ribbon.z[i]));
        x.strokeStyle = hex(P.dirt);
        x.lineWidth = sc.ribbon.hw * 2 * k;
        x.stroke();
      }
      // El tramo de arriba se pinta encima en cada cruce
      for (const c of result.shape.crossings) {
        line(c.over - 7, c.over + 7, '#2b2356', lim * 2 + 5);
        line(c.over - 7, c.over + 7, hex(P.curbA), b.gen.hw * 2 + 1.5);
        line(c.over - 7, c.over + 7, hex(P.road), b.gen.hw * 2 - 2);
      }
      // Flechas de sentido y meta
      for (let i = 8; i < pts.length; i += 16) {
        const q = pts[i], n = pts[(i + 1) % pts.length], an = Math.atan2(n.z - q.z, n.x - q.x), [sx, sy] = S(q.x, q.z), r = Math.max(4, 3.6 * k);
        x.save();
        x.translate(sx, sy);
        x.rotate(an);
        x.fillStyle = '#ffffff99';
        x.beginPath();
        x.moveTo(r, 0);
        x.lineTo(-r * 0.7, -r * 0.8);
        x.lineTo(-r * 0.7, r * 0.8);
        x.fill();
        x.restore();
      }
      const q = pts[0], n = pts[1], [sx, sy] = S(q.x, q.z), an = Math.atan2(n.z - q.z, n.x - q.x), R = b.gen.hw * k;
      x.save();
      x.translate(sx, sy);
      x.rotate(an);
      for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) {
        x.fillStyle = (i + j) % 2 ? '#fff' : '#ef5b5b';
        x.fillRect((j - 1) * R * 0.25, -R + (i * R) / 4, R * 0.25, R / 4);
      }
      x.restore();
    }
    if (stroke) {
      x.beginPath();
      stroke.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](...S(q.x, q.z)));
      x.strokeStyle = '#fff';
      x.lineWidth = b.gen.hw * 2 * k;
      x.stroke();
      x.strokeStyle = b.pal.accent;
      x.lineWidth = 4;
      x.stroke();
    }
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    map.items.forEach((it, i) => {
      const [sx, sy] = S(it.x, it.z), on = tool === 'items' && i === sel, r = Math.max(9, 3.6 * k);
      x.beginPath();
      x.arc(sx, sy, r + (on ? 4 : 0), 0, 7);
      x.fillStyle = on ? b.pal.accent : '#fff8ea';
      x.fill();
      x.font = `${r * 1.25}px sans-serif`;
      x.fillStyle = '#2b2356';
      x.fillText(emojiOf(it.type), sx, sy + 1);
    });
    if (tool === 'nodes') map.nodes.forEach((q, i) => {
      const [sx, sy] = S(q.x, q.z);
      x.beginPath();
      x.arc(sx, sy, i === sel ? 13 : 8, 0, 7);
      x.fillStyle = i === sel ? b.pal.accent : '#fff';
      x.fill();
      x.lineWidth = 3;
      x.strokeStyle = '#2b2356';
      x.stroke();
      if (q.h) {
        x.font = '800 12px sans-serif';
        x.fillStyle = '#2b2356';
        x.fillText((q.h > 0 ? '+' : '') + q.h, sx, sy - 20);
      }
    });
    if (tool === 'nodes') for (const c of result.shape?.crossings || []) {
      const [sx, sy] = S(c.x, c.z);
      x.beginPath();
      x.arc(sx, sy, 16, 0, 7);
      x.fillStyle = '#ffc93d';
      x.fill();
      x.lineWidth = 3;
      x.strokeStyle = '#2b2356';
      x.stroke();
      x.font = '800 17px sans-serif';
      x.fillStyle = '#2b2356';
      x.fillText('⇅', sx, sy + 1);
    }
    for (const p of result.problems) if (p.x != null) {
      const [sx, sy] = S(p.x, p.z), r = p === focus ? 30 : 21;
      x.beginPath();
      x.arc(sx, sy, r, 0, 7);
      x.lineWidth = 5;
      x.strokeStyle = p.level === 'error' ? '#ef5b5b' : '#ffc93d';
      x.stroke();
    }
  }

  function drawIssues() {
    const p = result.problems;
    issues.replaceChildren(...(p.length ? p.slice(0, 4).map((q) => h('button' + (q.level === 'warn' ? '.warn' : ''), { onclick: () => {
      focus = q;
      if (q.x != null) Object.assign(view, { x: q.x, z: q.z, k: Math.max(view.k, 1.4) });
      draw();
    } }, q.text)) : map.nodes.length > 3 ? [h('button.ok', null, `Todo en orden · ${Math.round((result.shape?.points.length || 0) * 3)} m por vuelta`)] : []));
  }

  // ── Barra lateral y paleta ──
  const TIPS = { draw: 'Dibuja el circuito de un solo trazo', nodes: 'Arrastra los puntos · toca la pista para añadir uno', items: 'Elige un objeto y toca la pista', flag: 'Toca la pista donde quieras la meta' };
  function drawTools() {
    tools.replaceChildren(...[['draw', 'pen', 'Dibujar'], ['nodes', 'dots', 'Puntos y alturas'], ['items', 'cone', 'Objetos'], ['flag', 'flag', 'Meta']].map(([id, ic, t]) => button(icon(ic), 'icon' + (tool === id ? '.on' : ''), () => {
      tool = id;
      sel = -1;
      drawTools();
      draw();
    }, { title: t, 'aria-label': t })), button(icon('undo'), 'icon.back', () => {
      const u = undo.pop();
      if (!u) return toast('No hay nada que deshacer');
      map = JSON.parse(u);
      name.value = map.name;
      sel = -1;
      rebuild();
      drawPal();
    }, { title: 'Deshacer', 'aria-label': 'Deshacer' }));
    tip.textContent = TIPS[tool];
    drawPal();
  }
  function drawPal() {
    const b = BIOMES[map.biome];
    let kids = [];
    if (tool === 'items') {
      if (sel >= 0) kids = [h('span.pill', { style: { background: 'var(--ink)', color: '#fff', alignSelf: 'center' } }, nameOf(map.items[sel].type)), button('Quitar', 'bad.small', () => {
        push();
        map.items.splice(sel, 1);
        sel = -1;
        rebuild();
        drawPal();
      }), button('Listo', 'small', () => {
        sel = -1;
        drawPal();
        draw();
      })];
      else {
        const types = ['ramp', 'gap', ...new Set([...b.feats.items.map((i) => i[0]), 'cone', 'tire', 'crate', 'rock']), ...b.feats.patches.map((p) => 'patch:' + p[0]), ...b.feats.movers.map((m) => 'mover:' + m[0])];
        kids = types.map((t) => button(`${emojiOf(t)} ${nameOf(t)}`, 'small' + (brush === t ? '.on' : ''), () => {
          brush = t;
          drawPal();
        }));
      }
    } else if (tool === 'nodes' && sel >= 0) {
      const lift = (d) => () => {
        push();
        const n = map.nodes[sel];
        n.h = Math.max(-24, Math.min(36, (n.h || 0) + d));
        rebuild();
      };
      kids = [button([icon('up'), 'Subir'], 'small', lift(4)), button([icon('down'), 'Bajar'], 'small', lift(-4)), button('Quitar punto', 'bad.small', () => {
        if (map.nodes.length <= 4) return toast('Hacen falta al menos 4 puntos');
        push();
        map.nodes.splice(sel, 1);
        sel = -1;
        rebuild();
        drawPal();
      })];
    } else if (tool === 'nodes' && map.nodes.length) kids = [button('Invertir sentido', 'small', () => {
      push();
      map.nodes.reverse();
      rebuild();
    }), button('Suavizar alturas', 'small', () => {
      push();
      map.nodes.forEach((n) => (n.h = Math.round((n.h || 0) * 0.5)));
      rebuild();
    })];
    pal.replaceChildren(...kids);
    tip.style.display = kids.length && tool !== 'items' ? 'none' : '';
  }

  // ── Punteros ──
  let stroke = null, drag = null;
  const ptr = new Map();
  let pinch = null;
  const near = (list, sx, sy, r) => {
    let best = -1, bd = r;
    list.forEach((q, i) => {
      const [a, b] = S(q.x, q.z), d = Math.hypot(a - sx, b - sy);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  };
  const onTrack = (w) => {
    const pts = result.shape?.points;
    if (!pts) return null;
    const r = new Ribbon(pts, true, 1, 1), q = r.projectAll(w.x, w.z, {});
    return q.d < BIOMES[map.biome].gen.hw + 6 ? { i: q.i, x: r.at(q.s).x, z: r.at(q.s).z } : null;
  };
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    document.activeElement?.blur();
    canvas.setPointerCapture(e.pointerId);
    ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (ptr.size === 2) {
      stroke = drag = null;
      const [a, b] = [...ptr.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: view.k, w: W((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) };
      return draw();
    }
    const w = W(e.offsetX, e.offsetY);
    if (e.button > 0) return (drag = { pan: [e.offsetX, e.offsetY] });
    if (tool === 'draw') return (stroke = [w]);
    if (tool === 'flag') {
      const t = onTrack(w);
      if (t) {
        push();
        map.start = { x: t.x, z: t.z };
        audio.fx('click');
        rebuild();
      }
      return;
    }
    if (tool === 'nodes') {
      const c = (result.shape?.crossings || []).findIndex((q) => {
        const [a, b] = S(q.x, q.z);
        return Math.hypot(a - e.offsetX, b - e.offsetY) < 20;
      });
      if (c >= 0) {
        const q = result.shape.crossings[c];
        push();
        const i = (map.flips ||= []).findIndex((f) => Math.hypot(f.x - q.x, f.z - q.z) < 26);
        i >= 0 ? map.flips.splice(i, 1) : map.flips.push({ x: q.x, z: q.z });
        audio.fx('up');
        return rebuild();
      }
      let i = near(map.nodes, e.offsetX, e.offsetY, 24);
      if (i < 0) {
        const t = onTrack(w);
        if (t && map.nodes.length < 90) {
          // Nuevo punto entre los dos vecinos de ese tramo.
          let best = 0, bd = Infinity;
          map.nodes.forEach((n, q) => {
            const m = map.nodes[(q + 1) % map.nodes.length], dd = Math.hypot(n.x - w.x, n.z - w.z) + Math.hypot(m.x - w.x, m.z - w.z) - Math.hypot(n.x - m.x, n.z - m.z);
            if (dd < bd) {
              bd = dd;
              best = q;
            }
          });
          push();
          const n = map.nodes[best], m = map.nodes[(best + 1) % map.nodes.length];
          map.nodes.splice(best + 1, 0, { x: w.x, z: w.z, h: Math.round(((n.h || 0) + (m.h || 0)) / 2) });
          i = best + 1;
        }
      }
      sel = i;
      drag = i >= 0 ? { node: i, saved: false } : { pan: [e.offsetX, e.offsetY] };
      drawPal();
      return draw();
    }
    const i = near(map.items, e.offsetX, e.offsetY, 19);
    if (i >= 0) {
      sel = i;
      drag = { item: i, saved: false };
      drawPal();
      return draw();
    }
    if (sel >= 0) {
      sel = -1;
      drawPal();
      return draw();
    }
    if (!onTrack(w)) return (drag = { pan: [e.offsetX, e.offsetY] });
    if (map.items.length >= 220) return toast('Ya hay demasiados objetos');
    push();
    map.items.push({ type: brush, x: w.x, z: w.z });
    audio.fx('tick', 1);
    rebuild();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!ptr.has(e.pointerId)) return;
    ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (pinch && ptr.size === 2) {
      const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      view.k = Math.max(0.25, Math.min(6, (pinch.k * d) / pinch.d));
      const c = W((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      view.x += pinch.w.x - c.x;
      view.z += pinch.w.z - c.z;
      return draw();
    }
    const w = W(e.offsetX, e.offsetY);
    if (stroke) {
      const l = stroke[stroke.length - 1];
      if (Math.hypot(l.x - w.x, l.z - w.z) > 5) stroke.push(w);
      return draw();
    }
    if (!drag) return;
    if (drag.pan) {
      view.x -= (e.offsetX - drag.pan[0]) / view.k;
      view.z -= (e.offsetY - drag.pan[1]) / view.k;
      drag.pan = [e.offsetX, e.offsetY];
      return draw();
    }
    if (!drag.saved) {
      push();
      drag.saved = true;
    }
    Object.assign(drag.node != null ? map.nodes[drag.node] : map.items[drag.item], { x: w.x, z: w.z });
    draw();
    soon();
  });
  const up = (e) => {
    ptr.delete(e.pointerId);
    if (ptr.size < 2) pinch = null;
    if (stroke) {
      const s = stroke;
      stroke = null;
      fromStroke(s);
    }
    if (drag?.saved) rebuild();
    drag = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const a = W(e.offsetX, e.offsetY);
    view.k = Math.max(0.25, Math.min(6, view.k * Math.exp(-e.deltaY * 0.0014)));
    const b = W(e.offsetX, e.offsetY);
    view.x += a.x - b.x;
    view.z += a.z - b.z;
    draw();
  }, { passive: false });

  function fromStroke(s) {
    let len = 0;
    for (let i = 1; i < s.length; i++) len += Math.hypot(s[i].x - s[i - 1].x, s[i].z - s[i - 1].z);
    if (len < 160) {
      draw();
      return len > 25 ? toast('Trazo muy corto: dibuja un circuito más grande') : null;
    }
    const apply = () => {
      push();
      // Un punto cada ~34 m, cerrando el lazo.
      const nodes = [], close = Math.hypot(s[0].x - s[s.length - 1].x, s[0].z - s[s.length - 1].z);
      let acc = 34;
      for (let i = 1; i < s.length; i++) {
        acc += Math.hypot(s[i].x - s[i - 1].x, s[i].z - s[i - 1].z);
        if (acc >= 34) {
          acc = 0;
          nodes.push({ x: s[i].x, z: s[i].z, h: 0 });
        }
      }
      if (close < 22 && nodes.length > 5) nodes.pop();
      Object.assign(map, { nodes, items: [], flips: [], start: null });
      map.start = bestStart();
      tool = 'nodes';
      sel = -1;
      audio.fx('style');
      drawTools();
      rebuild();
    };
    map.items.length ? confirmSheet('¿Sustituir el circuito?', 'El trazado y los objetos actuales se borrarán (puedes deshacerlo).', 'Sustituir', apply) : apply();
  }
  /** Meta en el tramo más recto, lejos de los cruces. */
  function bestStart() {
    const r = validateMap({ ...map, start: null }).shape;
    if (!r) return null;
    const rb = new Ribbon(r.points, true, 1, 1);
    let best = 0, bs = Infinity;
    for (let i = 0; i < rb.n; i += 2) {
      let v = 0;
      for (let q = -15; q < 10; q++) v += Math.abs(rb.k[rb.idx(i + q)]);
      for (const c of r.crossings) for (const q of [0, 8, 16]) {
        const j = rb.idx(i - q);
        if (Math.hypot(c.x - rb.x[j], c.z - rb.z[j]) < 46) v += 9;
      }
      if (v < bs) {
        bs = v;
        best = i;
      }
    }
    return { x: rb.x[best], z: rb.z[best] };
  }

  // ── Acciones ──
  const blocked = () => {
    result = validateMap(map, true);
    drawIssues();
    draw();
    const e = result.problems.find((p) => p.level === 'error');
    if (e) {
      audio.fx('no');
      toast(e.text);
    }
    return !!e;
  };
  const keep = () => {
    if (!map.nodes.length) return toast('Primero dibuja un circuito'), false;
    map.name = name.value.trim() || 'Mi circuito ' + (save.mine.length + 1);
    name.value = map.name;
    const m = clean();
    m.id = original?.id || map.id || 'm' + Date.now().toString(36);
    map.id = m.id;
    m.shape = result.shape ? shapeOf({ main: new Ribbon(result.shape.points, true, 1, 1) }) : [];
    m.ok = !result.problems.some((p) => p.level === 'error');
    const i = save.mine.findIndex((q) => q.id === m.id);
    if (i >= 0) {
      // Si cambia el trazado, los récords viejos ya no valen.
      if (JSON.stringify([save.mine[i].nodes, save.mine[i].items]) !== JSON.stringify([m.nodes, m.items])) {
        delete save.records['mio:' + m.id];
        delete save.ghosts['mio:' + m.id];
      }
      save.mine[i] = m;
    } else save.mine.push(m);
    store();
    dirty = false;
    return true;
  };
  const test = () => {
    if (blocked()) return;
    const o = { bots: 7, difficulty: 'normal', laps: 1 };
    sheet('Probar el mapa', [
      h('div.field', null, h('span.lb', null, 'Rivales'), seg([[7, 'Con bots'], [0, 'Solo']], 7, (v) => (o.bots = v))),
      h('div.field', null, h('span.lb', null, 'Dificultad'), seg([['easy', 'Fácil'], ['normal', 'Normal'], ['hard', 'Difícil']], 'normal', (v) => (o.difficulty = v))),
      h('div.field', null, h('span.lb', null, 'Vueltas'), seg([[1, '1'], [3, '3']], 1, (v) => (o.laps = v))),
    ], (close) => [button('Cancelar', 'back', close), button([icon('play'), 'Probar'], 'go', () => {
      close();
      const m = clean(), was = dirty;
      wipe(() => app.launch({ layout: makeLayout({ biome: m.biome, seed: m.seed, custom: m }), map: m, hour: m.hour, mode: 'test', ...o, back: () => {
        ui.replaceChildren(el);
        audio.setMood('menu');
        dirty = was;
        requestAnimationFrame(draw);
      } }));
    })]);
  };
  const props = () => sheet('Ajustes del mapa', [
    h('div.field', null, h('span.lb', null, 'Mundo'), seg(known.map((b) => [b, `${BIOMES[b].icon} ${BIOMES[b].name}`]), map.biome, (v) => {
      push();
      map.biome = v;
      el.style.setProperty('--g', bgOf(v));
      // Lo que no existe en el mundo nuevo se convierte en su equivalente.
      const f = BIOMES[v].feats;
      map.items.forEach((i) => {
        if (i.type.startsWith('patch:')) i.type = 'patch:' + f.patches[0][0];
        if (i.type.startsWith('mover:')) i.type = 'mover:' + f.movers[0][0];
      });
      rebuild();
      drawPal();
    })),
    h('div.field', null, h('span.lb', null, 'Hora'), seg(HOUR_LIST.map(([id, n, i]) => [id, `${i} ${n}`]), phaseOf(map.hour), (v) => {
      map.hour = HOURS[v];
      dirty = true;
    })),
    h('div.field', null, h('span.lb', null, 'Atajos'), seg([[0, 'Ninguno'], [1, 'Hasta 1'], [2, 'Hasta 2'], [3, 'Hasta 3']], map.cuts || 0, (v) => {
      push();
      map.cuts = v;
      rebuild();
    })),
    h('div.field', null, h('span.lb', null, 'Objetos'), button('Rellenar al azar', 'small', () => {
      if (!result.shape) return toast('Primero dibuja un circuito');
      push();
      scatter();
      rebuild();
      toast('Objetos colocados');
    }), button('Quitar todos', 'small.bad', () => {
      push();
      map.items = [];
      rebuild();
    })),
  ], (close) => [button('Listo', 'go', close)]);

  function scatter() {
    const r = new Ribbon(result.shape.points, true, 1, 1), f = BIOMES[map.biome].feats, hw = BIOMES[map.biome].gen.hw;
    map.items = [];
    const put = (type, s, lat) => {
      const p = r.at(s, lat);
      map.items.push({ type, x: p.x, z: p.z });
    };
    const any = (l) => l[(Math.random() * l.length) | 0][0];
    for (let s = 48; s < r.length - 70; s += 24 + Math.random() * 34) {
      if (result.shape.crossings.some((c) => Math.hypot(c.x - r.at(s).x, c.z - r.at(s).z) < 42)) continue;
      const straight = Math.abs(r.at(s).i >= 0 ? r.k[r.at(s).i] : 0) < 1 / 70, side = Math.random() < 0.5 ? -1 : 1, q = Math.random();
      if (q < 0.18 && straight) put('ramp', s, side * hw * 0.4);
      else if (q < 0.36) put('patch:' + any(f.patches), s, side * hw * 0.5);
      else if (q < 0.45 && straight) put('mover:' + any(f.movers), s, 0);
      else {
        const t = any(f.items);
        for (let i = 0; i < (t === 'rock' ? 1 : 3); i++) put(t, s + i * 3, side * (hw - 1.2 - i * 0.8));
      }
    }
  }

  const leave = () => (dirty && map.nodes.length ? sheet('¿Guardar antes de salir?', h('p', null, 'Hay cambios sin guardar en este mapa.'), (close) => [
    button('Salir sin guardar', 'bad', () => {
      close();
      gallery(app, 'mine');
    }), button('Guardar y salir', 'go', () => {
      close();
      if (keep()) gallery(app, 'mine');
    })]) : gallery(app, original || save.mine.length ? 'mine' : 'seen'));
  const zoom = (f) => () => {
    view.k = Math.max(0.25, Math.min(6, view.k * f));
    draw();
  };
  const el = h('div.edit', { style: { '--g': bgOf(map.biome) } }, canvas,
    h('div.topbar', null, button(icon('back'), 'icon.back', leave, { 'aria-label': 'Volver' }), name, button(icon('gear'), 'icon', props, { 'aria-label': 'Ajustes del mapa' }), h('span', { style: { flex: 1, pointerEvents: 'none' } }),
      button('Guardar', 'gold', () => keep() && toast(result.problems.some((p) => p.level === 'error') ? 'Guardado como borrador: aún tiene errores' : 'Mapa guardado en tu galería')),
      button([icon('play'), 'Probar'], 'go', test)),
    tools, issues, tip, pal,
    h('div.zoom', null, button(icon('plus'), 'icon', zoom(1.3), { 'aria-label': 'Acercar' }), button(icon('minus'), 'icon', zoom(1 / 1.3), { 'aria-label': 'Alejar' })));
  ui.replaceChildren(el);
  addEventListener('resize', draw);
  drawTools();
  fit();
  rebuild();
}
