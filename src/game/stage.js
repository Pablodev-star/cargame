// Motor de render compartido y ciclo principal. Cada pantalla 3D es una "escena"
// con update(dt), camera y scene.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { CAR_MAT } from '../cars/models.js';
import { save } from '../core/save.js';

// Último retoque de imagen: más color, un poco de contraste y viñeta suave.
const GRADE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 u;
    void main(){
      vec3 c = texture2D(tDiffuse, u).rgb;
      float l = dot(c, vec3(.299, .587, .114));
      c = mix(vec3(l), c, 1.12);
      c = mix(c, c * c * (3. - 2. * c), .16);
      vec2 q = u - .5;
      c *= 1. - smoothstep(.25, .95, dot(q, q) * 1.7) * .34;
      gl_FragColor = vec4(c, 1.);
    }`,
};

class Stage {
  init(canvas) {
    this.canvas = canvas;
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.pm = new THREE.PMREMGenerator(r);
    this.scale = 1;
    this.slow = 0;
    this.resize();
    addEventListener('resize', () => this.resize());
    this.last = performance.now();
    r.setAnimationLoop((t) => this.loop(t));
  }
  /** 0 baja, 1 media, 2 alta. Automática la primera vez según el dispositivo. */
  get quality() {
    const q = save.settings.quality;
    if (q != null) return q;
    const phone = matchMedia('(pointer: coarse)').matches;
    return phone ? 1 : (navigator.hardwareConcurrency || 4) >= 6 ? 2 : 1;
  }
  resize() {
    const cap = [1, 1.5, 2][this.quality];
    this.r.setPixelRatio(Math.min(devicePixelRatio || 1, cap) * this.scale);
    this.r.setSize(innerWidth, innerHeight, false);
    this.aspect = innerWidth / innerHeight;
    if (this.comp) {
      this.comp.setPixelRatio(this.r.getPixelRatio());
      this.comp.setSize(innerWidth, innerHeight);
    }
  }
  set(scene) {
    const old = this.cur;
    this.cur = null;
    old?.dispose?.();
    this.comp?.dispose();
    this.comp = null;
    this.cur = scene;
    this.r.shadowMap.enabled = this.quality > 0;
    if (!scene) return;
    // Reflejos suaves del cielo en la carrocería.
    if (scene.world) {
      const s = new THREE.Scene(), sky = scene.world.skyMesh;
      s.add(sky);
      this.env?.dispose();
      this.env = this.pm.fromScene(s, 0.02, 0.1, 1200);
      CAR_MAT.envMap = this.env.texture;
      CAR_MAT.needsUpdate = true;
      scene.world.scene.add(sky);
      const b = scene.world.L.biome;
      if (this.quality === 2) {
        const glow = scene.world.sky.night || b.space || b.id === 'volcano' || b.id === 'city';
        const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 });
        this.comp = new EffectComposer(this.r, rt);
        this.pass = new RenderPass(scene.scene, scene.camera);
        this.comp.addPass(this.pass);
        if (glow) this.comp.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.5, 0.72));
        this.comp.addPass(new OutputPass());
        this.comp.addPass(new ShaderPass(GRADE));
      }
    }
    this.resize();
    // Compila los materiales antes de enseñar la escena: evita tirones al empezar.
    this.r.compile(scene.scene, scene.camera);
  }
  loop(t) {
    const raw = (t - this.last) / 1000;
    this.last = t;
    const s = this.cur;
    if (!s) return;
    const dt = Math.min(0.1, Math.max(0.001, raw));
    s.update(dt, this.aspect);
    if (this.cur !== s) return;
    if (this.comp) this.comp.render();
    else this.r.render(s.scene, s.camera);
    // Si el móvil sufre, baja la resolución poco a poco.
    if (raw < 0.2) this.slow += raw > 0.024 ? 1 : raw < 0.019 ? -0.5 : 0;
    this.slow = Math.max(-200, this.slow);
    if (this.slow > 70 && this.scale > 0.6) {
      this.scale *= 0.85;
      this.slow = 0;
      this.resize();
    }
  }
}

export const stage = new Stage();
