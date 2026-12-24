// Render stage: renderer, HDR/MSAA post-processing chain (GTAO → outline → NaN guard → bloom → AgX → grade),
// environment sets, camera rig, quality presets and the frame loop.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { Environment } from './environment.js';
import { installShading } from './shading.js';

installShading();   // specular antialiasing and the highlight clamp, before any material compiles

// dpr: render at the screen's native pixel density up to this cap; minPixels: never draw fewer
// pixels than this (the 4K preset supersamples a 3840 × 2160 frame onto smaller screens);
// aoMax: the ambient-occlusion pass's pixel cap (default AO_MAX_PIXELS; 4K and Ultra run it at the
// frame's own resolution, so it lays no coarser stair-steps over the edges); smaa: morphological
// antialiasing of the finished, tone-mapped frame (MSAA resolves in linear HDR, which leaves bright
// edges stepped);
// showroom.reflect: mirror-floor resolution (fraction of the canvas, 0 = off);
// showroom.contact: contact-shadow map size; contactEvery: refresh every n frames
// dof: depth-of-field pass available, with its depth render at this fraction of the frame (0 = never;
// 1 = full resolution, so the in-focus plane and its edges stay pixel-sharp at 4K)
export const UHD = 3840 * 2160;
export const QUALITY = {
  '4k': { label: '4K', dpr: 4, minPixels: UHD, msaa: 2, ao: 1, aoMax: 8.4e6, smaa: true, shadow: 8192, dof: 1, showroom: { reflect: 0.5, contact: 1024, contactEvery: 1 } },
  ultra: { label: 'Ultra', dpr: 3, msaa: 4, ao: 1, aoMax: 8.4e6, smaa: true, shadow: 4096, dof: 1, showroom: { reflect: 0.5, contact: 1024, contactEvery: 1 } },
  high: { label: 'High', dpr: 2, msaa: 4, ao: 0.5, smaa: true, shadow: 2048, dof: 1, showroom: { reflect: 0.38, contact: 512, contactEvery: 1 } },
  balanced: { label: 'Balanced', dpr: 1.5, msaa: 4, ao: 0, shadow: 2048, dof: 0, showroom: { reflect: 0, contact: 512, contactEvery: 2 } },
  performance: { label: 'Performance', dpr: 1, msaa: 0, ao: 0, shadow: 1024, dof: 0, showroom: { reflect: 0, contact: 256, contactEvery: 3 } },
};
const ORDER = ['4k', 'ultra', 'high', 'balanced', 'performance'];

// Cinematic extras, each with an off switch. URL flags win (?film=0 ?dof=0 ?grade=0 ?sweep=0
// ?drift=0 ?studio=classic ?sky=classic), then the saved settings (aeroforge.fx), then these defaults. Off,
// each falls back to the behaviour before it existed: no DoF pass in the chain, the one fixed
// grade, the fixed-blur showroom floor, no light sweep, no camera drift.
// studio (depth-blurred floor) and tourDof change the everyday view, so they are opt-in from the Film menu
export const FX = { film: true, dof: true, grade: true, sweep: true, drift: true, studio: false, tourDof: false, sky: true, aa: true, crisp: true };
(function readFlags() {
  try {
    const saved = JSON.parse(localStorage.getItem('aeroforge.fx') || '{}');
    for (const k of ['dof', 'sweep', 'drift', 'studio', 'tourDof', 'sky', 'crisp', 'aa']) if (typeof saved[k] === 'boolean') FX[k] = saved[k];
  } catch { /* storage blocked or malformed */ }
  try {
    const q = new URLSearchParams(location.search);
    for (const k of ['film', 'dof', 'grade', 'sweep', 'drift', 'tourDof', 'aa', 'crisp']) if (q.has(k)) FX[k] = !/^(0|off|false|no)$/i.test(q.get(k));
    if (q.has('studio')) FX.studio = !/^(classic|0|off)$/i.test(q.get('studio'));
    if (q.has('sky')) FX.sky = !/^(classic|0|off)$/i.test(q.get('sky'));
  } catch { /* no location */ }
})();

/** Persist a user-settable effect switch (dof, sweep, drift). */
export function setEffect(name, on) {
  FX[name] = !!on;
  try {
    const saved = JSON.parse(localStorage.getItem('aeroforge.fx') || '{}');
    saved[name] = !!on;
    localStorage.setItem('aeroforge.fx', JSON.stringify(saved));
  } catch { /* storage blocked */ }
}

// Effects that are smooth by nature stop gaining from resolution well before 4K: ambient
// occlusion is computed at no more than ~2.4 MP and bloom from no more than a 1440p frame,
// then upsampled. Above this frame rate (a 120 Hz+ display keeping up), the shadow map,
// contact shadow and floor reflection refresh every other frame.
const AO_MAX_PIXELS = 2.4e6;
const BLOOM_MAX_PIXELS = 2560 * 1440;
const HIGH_RATE = 90;

/** World-space bounds of the solid (non-effect, visible) meshes under an object. */
export function solidBounds(root) {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || o.userData.fx || !o.geometry) return;
    let vis = true;
    for (let p = o; p; p = p.parent) if (!p.visible) { vis = false; break; }
    if (!vis) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    box.union(tmp);
  });
  return box;
}

/** GTAO that ignores effects (plumes, sky, stars, Earth backdrop) and can run at reduced resolution. */
class SceneAOPass extends GTAOPass {
  constructor(scene, camera, w, h) {
    super(scene, camera, w, h);
    this.resScale = 0.5;
    this.maxPixels = AO_MAX_PIXELS;
  }
  overrideVisibility() {
    super.overrideVisibility();
    this.scene.traverse((o) => {
      const m = o.material;
      if (o.userData.noAO || (m && !Array.isArray(m) && m.blending === THREE.AdditiveBlending)) o.visible = false;
    });
  }
  /** Without the scene's background: a cube-map sky is drawn as a box round the camera, which the double-sided
   *  override would turn into a wall in front of everything. */
  renderOverride(...args) {
    const bg = this.scene.background;
    this.scene.background = null;
    super.renderOverride(...args);
    this.scene.background = bg;
  }
  setSize(w, h) {
    const k = Math.min(this.resScale, Math.sqrt(this.maxPixels / Math.max(1, w * h)));
    super.setSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
  }
}

/** Bloom from a frame of at most BLOOM_MAX_PIXELS, so its glow keeps the same size on screen at 4K. */
class SoftBloomPass extends UnrealBloomPass {
  setSize(w, h) {
    const k = Math.min(1, Math.sqrt(BLOOM_MAX_PIXELS / Math.max(1, w * h)));
    super.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)));
  }
}

// The 41-tap kernel of three's BokehShader, as offsets scaled by the pixel's blur (outer ring 0.4).
const BOKEH_TAPS = (() => {
  const ring = [[0, 0.4], [0.15, 0.37], [0.29, 0.29], [-0.37, 0.15], [0.4, 0], [0.37, -0.15], [0.29, -0.29], [-0.15, -0.37],
    [0, -0.4], [-0.15, 0.37], [-0.29, 0.29], [0.37, 0.15], [-0.4, 0], [-0.37, -0.15], [-0.29, -0.29], [0.15, -0.37]];
  const r9 = [[0.15, 0.37], [-0.37, 0.15], [0.37, -0.15], [-0.15, -0.37], [-0.15, 0.37], [0.37, 0.15], [-0.37, -0.15], [0.15, -0.37]].map(([x, y]) => [x * 0.9, y * 0.9]);
  const r7 = [[0.29, 0.29], [0.4, 0], [0.29, -0.29], [0, -0.4], [-0.29, 0.29], [-0.4, 0], [-0.29, -0.29], [0, 0.4]].map(([x, y]) => [x * 0.7, y * 0.7]);
  const r4 = r7.map(([x, y]) => [(x / 0.7) * 0.4, (y / 0.7) * 0.4]);
  return [...ring, ...r9, ...r7, ...r4].map(([x, y]) => `vec2(${x.toFixed(4)}, ${y.toFixed(4)})`).join(', ');
})();

/** Depth of field: three's BokehPass in the normal composer order, with two changes to its
 *  shader only. (1) Each tap is weighted by whether the sampled pixel's own blur disc reaches this
 *  pixel (scatter-as-gather), so a sharp subject never bleeds a halo into the defocused background
 *  and a pixel in focus is an exact copy of the beauty frame. (2) The scene-depth render can run at
 *  a fraction of the frame (resScale; 1 on the presets that carry the pass). */
class LensPass extends BokehPass {
  constructor(scene, camera, params, resScale = 1) {
    super(scene, camera, params);
    this.resScale = resScale;
    this.materialBokeh.fragmentShader = /* glsl */`
      #include <common>
      varying vec2 vUv;
      uniform sampler2D tColor; uniform sampler2D tDepth;
      uniform float maxblur, aperture, nearClip, farClip, focus, aspect;
      #include <packing>
      const vec2 TAPS[40] = vec2[](${BOKEH_TAPS});
      // blur of the pixel at uv, with a dead zone: a disc under ~half a pixel is no blur at all, so
      // everything near the focal plane is an exact, unfiltered copy (px = one pixel in uv height)
      float blurAt(vec2 uv, float px) {
        float z = perspectiveDepthToViewZ(unpackRGBAToDepth(texture2D(tDepth, uv)), nearClip, farClip);
        float b = clamp((focus + z) * aperture, -maxblur, maxblur);
        return b * smoothstep(0.5, 1.5, abs(b) * 0.4 / px);
      }
      void main() {
        vec2 aspectcorrect = vec2(1.0, aspect);
        float px = max(fwidth(vUv.y), 1e-6);
        float dofblur = blurAt(vUv, px);
        vec4 col = texture2D(tColor, vUv);
        float wsum = 1.0;
        if (abs(dofblur) > 1e-6) {
          for (int i = 0; i < 40; i++) {
            vec2 o = TAPS[i] * aspectcorrect * dofblur;
            vec2 uv = vUv + o;
            float reach = abs(blurAt(uv, px)) * 0.4;             // the tap's own disc radius, in uv
            float w = smoothstep(length(o) * 0.85, length(o) * 1.05, reach + 1e-5);
            col += texture2D(tColor, uv) * w;
            wsum += w;
          }
        }
        gl_FragColor = col / wsum;
        gl_FragColor.a = 1.0;
      }`;
    this.materialBokeh.needsUpdate = true;
  }
  setSize(w, h) {
    const k = this.resScale;
    this.materialBokeh.uniforms.aspect.value = w / h;
    this.renderTargetDepth.setSize(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
  }
}

/** The scene render, multisampled in a target of its own and resolved once into the composer's
 *  single-sample buffers, so the passes after it never pay for multisampled storage and resolves. */
class BeautyPass extends Pass {
  constructor(scene, camera) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.needsSwap = false;
    this.samples = 0;
    this.rt = null;
    this.size = [2, 2];
    this.copy = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms),
      vertexShader: CopyShader.vertexShader, fragmentShader: CopyShader.fragmentShader,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.copy);
  }
  setSamples(n) {
    if (n === this.samples) return;
    this.samples = n;
    this.rt?.dispose();
    this.rt = n ? new THREE.WebGLRenderTarget(this.size[0], this.size[1], { type: THREE.HalfFloatType, samples: n }) : null;
  }
  setSize(w, h) { this.size = [w, h]; this.rt?.setSize(w, h); }
  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(this.rt || readBuffer);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    if (!this.rt) return;
    this.copy.uniforms.tDiffuse.value = this.rt.texture;
    renderer.setRenderTarget(readBuffer);
    this.quad.render(renderer);
  }
  dispose() { this.rt?.dispose(); this.copy.dispose(); this.quad.dispose(); }
}

// One NaN/Inf pixel in the HDR buffer is enough for bloom's blur chain to smear it into a black
// block across the frame. Zero such pixels (from the scene, AO or outline) before bloom runs.
const SanitizeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // the comparison is false for NaN and for +/-Inf, so it catches both
      bool ok = all(lessThan(abs(c), vec4(60000.0))) && !any(isnan(c)) && !any(isinf(c));
      gl_FragColor = ok ? vec4(max(c.rgb, 0.0), c.a) : vec4(0.0, 0.0, 0.0, 1.0);
    }`,
};

// Final grade in display space (after AgX, which it leaves alone): a touch of lateral chromatic
// aberration toward the corners, a gentle S-curve, a soft highlight shoulder, lift (shadows are
// only ever raised, never crushed, except for the orbit look's toe), split toning, saturation,
// vignette and a per-pixel dither (grain held at about one 8-bit step, so gradients never band
// and it never reads as grain). The per-look values live in GRADES and are eased between looks.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, time: { value: 0 }, vignette: { value: 0.3 }, grain: { value: 0.008 },
    aberration: { value: 0.0008 }, contrast: { value: 0.14 }, split: { value: 0.035 },
    shadowTint: { value: new THREE.Vector3(-0.35, 0.05, 0.6) }, highTint: { value: new THREE.Vector3(0.5, 0.18, -0.4) },
    lift: { value: new THREE.Vector3(0, 0, 0) }, saturation: { value: 1 }, shoulder: { value: 0 }, toe: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float time; uniform float vignette; uniform float grain;
    uniform float aberration; uniform float contrast; uniform float split; varying vec2 vUv;
    uniform vec3 shadowTint, highTint, lift; uniform float saturation, shoulder, toe;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 d = vUv - 0.5;
      vec2 off = d * dot(d, d) * aberration * 4.0;
      vec4 c = texture2D(tDiffuse, vUv);
      c.r = texture2D(tDiffuse, vUv - off).r;
      c.b = texture2D(tDiffuse, vUv + off).b;
      vec3 x = clamp(c.rgb, 0.0, 1.0);
      c.rgb = mix(c.rgb, x * x * (3.0 - 2.0 * x), contrast);
      // highlight shoulder: compresses the top of the range toward white without clipping hue
      c.rgb = c.rgb * (1.0 + shoulder) / (1.0 + shoulder * max(c.rgb, vec3(0.0)));
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      // lift raises the shadows only (fades out by mid-grey); toe rolls the deepest 3 % to true black
      c.rgb += lift * (1.0 - smoothstep(0.0, 0.5, l));
      c.rgb *= 1.0 - toe * (1.0 - smoothstep(0.0, 0.03, l));
      c.rgb += shadowTint * (1.0 - smoothstep(0.0, 0.45, l)) * split * 0.5;
      c.rgb += highTint * smoothstep(0.55, 1.0, l) * split;
      l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saturation);
      float v = smoothstep(0.95, 0.25, length(d * vec2(1.15, 1.0)));
      c.rgb *= mix(1.0 - vignette, 1.0, v);
      c.rgb += (hash(mod(gl_FragCoord.xy, 1024.0) + fract(time) * 37.0) - 0.5) * grain;   // per pixel at any resolution
      gl_FragColor = c;
    }`,
};

// Per-look grades: small tone curves and split tones over the same AgX output. `neutral` is the
// grade as it was before looks had their own (used with ?grade=0 and in the X-ray / Blueprint rooms).
export const GRADES = {
  neutral: { contrast: 0.14, split: 0.035, vignette: 0.3, shadowTint: [-0.35, 0.05, 0.6], highTint: [0.5, 0.18, -0.4], lift: [0, 0, 0], saturation: 1, shoulder: 0, toe: 0 },
  // studio: neutral colour, deep (not crushed) blacks, a soft shoulder keeping paint highlights in hand
  showroom: { contrast: 0.12, split: 0.03, vignette: 0.26, shadowTint: [-0.25, 0.02, 0.45], highTint: [0.35, 0.15, -0.25], lift: [0.006, 0.007, 0.009], saturation: 1.0, shoulder: 0.14, toe: 0 },
  studio: { contrast: 0.12, split: 0.03, vignette: 0.26, shadowTint: [-0.25, 0.02, 0.45], highTint: [0.35, 0.15, -0.25], lift: [0.006, 0.007, 0.009], saturation: 1.0, shoulder: 0.12, toe: 0 },
  // hangar: warm practical lights in the highlights, cool fluorescent shadows, a warm lift
  hangar: { contrast: 0.12, split: 0.045, vignette: 0.26, shadowTint: [-0.3, -0.05, 0.5], highTint: [0.6, 0.28, -0.3], lift: [0.012, 0.01, 0.008], saturation: 1.04, shoulder: 0.08, toe: 0 },
  // open sky: clean daylight; the atmosphere supplies the haze, so the grade adds none (a little
  // contrast, warm cloud highlights against the blue, a shoulder that keeps the cloud tops' detail)
  sky: { contrast: 0.16, split: 0.03, vignette: 0.2, shadowTint: [-0.15, 0.03, 0.35], highTint: [0.25, 0.14, -0.05], lift: [0.004, 0.005, 0.008], saturation: 1.06, shoulder: 0.1, toe: 0 },
  // the earlier sky dome (?sky=classic): cool, high-key, airy shadows
  skyClassic: { contrast: 0.08, split: 0.03, vignette: 0.18, shadowTint: [-0.15, 0.05, 0.4], highTint: [0.1, 0.15, 0.35], lift: [0.02, 0.025, 0.035], saturation: 0.95, shoulder: 0.05, toe: 0 },
  // launch pad at dawn: golden low sun, violet shadows
  pad: { contrast: 0.14, split: 0.06, vignette: 0.26, shadowTint: [-0.2, -0.05, 0.45], highTint: [0.7, 0.3, -0.35], lift: [0.012, 0.008, 0.012], saturation: 1.06, shoulder: 0.1, toe: 0 },
  // orbit: hard sun, true blacks (only the deepest tones, so shadowed MLI keeps its earthshine)
  orbit: { contrast: 0.2, split: 0.02, vignette: 0.22, shadowTint: [-0.1, 0.0, 0.15], highTint: [0.2, 0.1, -0.1], lift: [0, 0, 0], saturation: 0.98, shoulder: 0, toe: 0.35 },
};

export class Stage {
  constructor(container) {
    this.container = container;
    this.frameHooks = new Set();
    this.clock = new THREE.Clock();
    this.time = 0;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    this.autoQuality = true;
    this.fx = FX;                 // effect switches, read by the showroom (imported here, so no module cycle)

    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'gl';
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'label-layer';
    container.appendChild(this.labels.domElement);

    const scene = new THREE.Scene();
    this.scene = scene;

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 4000);
    this.camera.position.set(14, 7, 16);
    this.controls = new OrbitControls(this.camera, renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 220;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.autoRotateSpeed = 0.4;
    this.controls.target.set(0, 2.5, 0);

    this.env = new Environment(this);
    this.lights = this.env.lights;

    this.holder = new THREE.Group();
    scene.add(this.holder);

    this.tween = null;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 900;
    let saved = null;
    try { saved = localStorage.getItem('aeroforge.quality'); } catch { /* storage blocked */ }
    const cores = navigator.hardwareConcurrency || 4;
    this.quality = QUALITY[saved] ? saved : (coarse ? 'balanced' : cores >= 8 ? 'ultra' : 'high');
    if (saved) this.autoQuality = false;
    this.buildComposer();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    this.fps = 60;
    this.frameNo = 0;
    this.highRate = false;
    this._fpsAcc = 0; this._fpsN = 0;
    this._slow = 0;
    this.onQualityChange = null;
    // GPU time per frame, where the browser exposes timer queries (Chromium on desktop)
    this.gpuMs = null;
    this._timer = renderer.getContext().getExtension('EXT_disjoint_timer_query_webgl2');
    renderer.setAnimationLoop(() => this.frame());
  }

  /** Compatibility handles used by the labs. */
  get hangar() { return this.env.ground; }
  setHangarVisible(v) { this.env.ground.visible = v; }

  /** Pixel ratio for a preset: native density (capped), raised to reach minPixels if it has one. */
  pixelRatioFor(q) {
    let r = Math.min(window.devicePixelRatio || 1, q.dpr);
    if (q.minPixels) {
      const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
      r = Math.min(q.dpr, Math.max(r, Math.sqrt(q.minPixels / (w * h))));
    }
    return r;
  }

  /** Multisampling for a preset at the current frame size: none when the frame is supersampled
   *  (every edge is already averaged over several pixels), at most 2× above ~6 MP. */
  msaaFor(q) {
    if (this.renderer.getPixelRatio() / (window.devicePixelRatio || 1) >= 1.4) return 0;
    const { width, height } = this.renderSize;
    return width * height > 6e6 ? Math.min(q.msaa, 2) : q.msaa;
  }

  /** Size of the frame actually being drawn, in device pixels. */
  get renderSize() {
    const c = this.renderer.domElement;
    return { width: c.width, height: c.height };
  }

  buildComposer() {
    const q = QUALITY[this.quality];
    this.renderer.setPixelRatio(this.pixelRatioFor(q));
    const key = this.lights.key;
    // the 8192 map only where the GPU is plainly a large one (its texture limit says so)
    const shadowSize = Math.min(q.shadow, this.renderer.capabilities.maxTextureSize >= 16384 ? 8192 : 4096);
    if (key.shadow.mapSize.x !== shadowSize) {
      key.shadow.mapSize.set(shadowSize, shadowSize);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    }
    if (this.composer) { for (const p of this.composer.passes) p.dispose?.(); this.composer.dispose(); }
    this.env.showroom.setQuality(q.showroom);
    this.env.setDetail(this.quality === '4k' || this.quality === 'ultra');
    this._grace = (this.time || 0) + 4;     // shader compiles after a rebuild are not a slow frame rate
    const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
    const composer = new EffectComposer(this.renderer, rt);
    this.composer = composer;
    this.beauty = new BeautyPass(this.scene, this.camera);
    composer.addPass(this.beauty);
    this.ao = null;
    if (q.ao) {
      const ao = new SceneAOPass(this.scene, this.camera, 2, 2);
      ao.resScale = q.ao;
      ao.maxPixels = q.aoMax || AO_MAX_PIXELS;
      ao.blendIntensity = 1.0;
      // the depth/normal pre-pass must see what the beauty pass draws: single-sided, it dropped the near wall of every
      // double-sided part (ducts, liners, thin skins) and shaded whatever lay behind onto it
      ao.normalMaterial.side = THREE.DoubleSide;
      ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.6, thickness: 1.2, scale: 1.0, samples: q.ao >= 1 ? 16 : 12, distanceFallOff: 1, screenSpaceRadius: false });
      ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
      composer.addPass(ao);
      this.ao = ao;
    }
    this.outline = new OutlinePass(new THREE.Vector2(2, 2), this.scene, this.camera);
    this.outline.edgeStrength = 4;
    this.outline.edgeGlow = 0.35;
    this.outline.edgeThickness = 1.2;
    this.outline.visibleEdgeColor.set(0x8cc4ff);
    this.outline.hiddenEdgeColor.set(0x24466e);
    if (this._outlined) this.outline.selectedObjects = this._outlined;
    composer.addPass(this.outline);
    composer.addPass(new ShaderPass(SanitizeShader));     // before bloom, the pass that spreads pixels
    // depth of field, in HDR before bloom so defocused highlights still glow; disabled unless a
    // focus is set (Film mode, tour close-ups), and never on the presets without it or with ?dof=0
    this.bokeh = null;
    if (FX.dof && q.dof) {
      this.bokeh = new LensPass(this.scene, this.camera, { focus: 10, aperture: 0, maxblur: 0.012 }, q.dof);
      this.bokeh.enabled = false;
      composer.addPass(this.bokeh);
    }
    this.bloom = new SoftBloomPass(new THREE.Vector2(2, 2), 0.38, 0.45, 1.9);
    composer.addPass(this.bloom);
    composer.addPass(new OutputPass());
    // display-space antialiasing, on the tone-mapped frame and before the grade's dither (?aa=0)
    this.smaa = null;
    if (FX.aa && q.smaa) { this.smaa = new SMAAPass(2, 2); composer.addPass(this.smaa); }
    this.grade = new ShaderPass(GradeShader);
    composer.addPass(this.grade);
    if (this.container) this.resize();
  }

  /** info is passed on to onQualityChange: { trial } for a 4K trial, { reverted, base, got } after one fails. */
  setQuality(name, { manual = true, info = {} } = {}) {
    if (!QUALITY[name] || name === this.quality) return;
    const up = ORDER.indexOf(name) < ORDER.indexOf(this.quality);
    this.quality = name;
    if (manual) {
      this.autoQuality = false;
      this._trial = null;
      try { localStorage.setItem('aeroforge.quality', name); } catch { /* storage blocked */ }
    }
    this.buildComposer();
    this.onQualityChange?.(name, manual, up, info);
  }

  /** Automatic quality, once per 0.5 s reading. Steps down after ~3 s below 26 fps. Steps Ultra up
   *  to 4K supersampling after ~4 s above 50 fps as a trial: if 4K costs more than 15 % of the
   *  frame rate (on a fast display, typically halving it from 240 to 120 Hz), it goes back. */
  autoStep() {
    const fps = this.fps;
    if (this._trial) {
      const tr = this._trial;
      tr.sum += fps;
      if (++tr.n < 3) return;
      this._trial = null;
      this._noUpgrade = true;
      const got = tr.sum / tr.n;
      if (got < tr.base * 0.85) this.setQuality(tr.from, { manual: false, info: { reverted: true, base: tr.base, got } });
      return;
    }
    this._slow = fps < 26 ? this._slow + 1 : 0;
    if (fps > 50) { this._fast = (this._fast || 0) + 1; this._fastSum = (this._fastSum || 0) + fps; }
    else { this._fast = 0; this._fastSum = 0; }
    if (this._slow >= 6) {
      const i = ORDER.indexOf(this.quality);
      if (i < ORDER.length - 1) this.setQuality(ORDER[i + 1], { manual: false });
      this._slow = 0;
      this._noUpgrade = true;
    } else if (this._fast >= 8 && !this._noUpgrade && this.quality === 'ultra') {
      const { width, height } = this.renderSize;
      if (width * height < UHD * 0.95) {
        const base = this._fastSum / this._fast;
        this.setQuality('4k', { manual: false, info: { trial: true, base } });
        this._trial = { from: 'ultra', base, sum: 0, n: 0 };
        this._grace = this.time + 1.5;   // the passes are cached programs; only targets reallocate
      } else this._noUpgrade = true;
      this._fast = 0; this._fastSum = 0;
    }
  }

  setOutlined(objects) {
    this._outlined = objects;
    this.outline.selectedObjects = objects;
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    // the 4K preset's supersampling factor depends on the window size
    const r = this.pixelRatioFor(QUALITY[this.quality]);
    if (Math.abs(r - this.renderer.getPixelRatio()) > 1e-3) {
      this.renderer.setPixelRatio(r);
      this.composer.setPixelRatio(r);
    }
    this.renderer.setSize(w, h, false);
    this.beauty.setSamples(this.msaaFor(QUALITY[this.quality]));
    this.composer.setSize(w, h);
    // chromatic aberration is a lens trait measured in pixels: never more than half a pixel at the corners
    this.grade.uniforms.aberration.value = Math.min(0.0008, 0.5 / Math.max(this.renderSize.width, 1));
    this.labels.setSize(w, h);
    this.env.showroom.resize();
    this.camera.aspect = w / h;
    this.applyViewShift();
  }

  /** Slide the projection centre (fractions of width / height) so a panel doesn't cover the subject;
   *  positive x moves the subject right, positive y moves it up. Eases there over ~0.5 s. */
  setViewShift(f, fy = 0, now = false) {
    this._shiftTarget = [f, fy];
    if (now || this.reducedMotion || this._shift === undefined) {
      this._shift = f;
      this._shiftY = fy;
      this.applyViewShift();
    }
  }

  /** Parts are on the move (`on`) somewhere inside `span` (a Box3, or null once the vehicle is whole again): shadows
   *  then update on every frame, their map covers the span from the start instead of growing step by step, and the
   *  automatic quality waits. */
  setMoving(on, span) {
    if (span !== this._span) { this._span = span; if (span) this.env.fitShadow(span); }
    if (on !== !!this.moving) { this.moving = on; this._fpsAcc = 0; this._fpsN = 0; this._slow = 0; }
  }

  /** Send a vehicle's hidden insides to the graphics card a little at a time once it has settled on the deck, so the
   *  first frame that shows them (the exploded view) does not stall on all of them together. */
  prewarm(root) { this._warm = { root, from: this.time + 1.5, list: null }; }

  stepWarm() {
    const w = this._warm;
    if (!w || this.tween || this.time < w.from) return;
    if (!w.root.parent) { this._warm = null; return; }                 // another vehicle has taken the deck
    if (!w.list) {
      const seen = new Set();
      w.root.traverse((o) => { if (o.isMesh && !o.userData.fx && !o.layers.test(this.camera.layers)) seen.add(o.geometry); });
      w.list = [...seen];
      w.scene = new THREE.Scene(); w.mat = new THREE.MeshBasicMaterial(); w.cam = new THREE.OrthographicCamera(); w.rt = new THREE.WebGLRenderTarget(1, 1);
      this.renderer.compileAsync(w.root, this.camera, this.scene).catch(() => { /* they compile when first drawn */ });
      return;
    }
    w.scene.clear();
    for (let n = 0; w.list.length && n < 120000;) { const g = w.list.pop(), m = new THREE.Mesh(g, w.mat); m.frustumCulled = false; w.scene.add(m); n += g.attributes.position?.count || 0; }
    const rt = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(w.rt); this.renderer.render(w.scene, w.cam); this.renderer.setRenderTarget(rt);
    if (!w.list.length) { w.rt.dispose(); w.mat.dispose(); this._warm = null; }
  }

  stepViewShift(dt) {
    const t = this._shiftTarget;
    this.shifting = false;
    if (!t) return;
    const k = 1 - Math.exp(-dt * 7);
    const dx = t[0] - (this._shift || 0), dy = t[1] - (this._shiftY || 0);
    if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) {
      if (dx || dy) { this._shift = t[0]; this._shiftY = t[1]; this.applyViewShift(); }
      return;
    }
    this.shifting = true;                  // the view is still easing (callouts re-lay out every frame)
    this._shift = (this._shift || 0) + dx * k;
    this._shiftY = (this._shiftY || 0) + dy * k;
    this.applyViewShift();
  }

  /** Half-angle tangents of the part of the frame the subject can use: frameCover / frameCoverY are
   *  the fractions of width / height hidden behind interface panels. */
  frameTan() {
    const t = Math.tan((this.camera.fov * Math.PI) / 360);
    return { tanV: t * (1 - (this.frameCoverY || 0)), tanH: t * this.camera.aspect * (1 - (this.frameCover || 0)) };
  }

  /** Distance from target, looking back along dir (unit), at which every corner of a box is inside the frame. */
  fitDistance(box, target, dir) {
    const { tanV, tanH } = this.frameTan();
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const up = new THREE.Vector3().crossVectors(dir, right).normalize(), c = new THREE.Vector3();
    let need = 0;
    for (let i = 0; i < 8; i++) {
      c.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(target);
      const z = c.dot(dir);
      need = Math.max(need, z + Math.abs(c.dot(right)) / tanH, z + Math.abs(c.dot(up)) / tanV);
    }
    return need;
  }

  /** Framing for a set of boxes seen from dir (unit, target → camera): the target that centres them and the distance
   *  at which all of them are inside the frame. */
  fitBoxes(boxes, dir) {
    const { tanV, tanH } = this.frameTan(), right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(), up = new THREE.Vector3().crossVectors(dir, right).normalize();
    const P = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], c = new THREE.Vector3();
    for (const b of boxes) for (let i = 0; i < 8; i++) {
      c.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
      const q = [c.dot(right), c.dot(up), c.dot(dir)];
      P.push(q); for (let k = 0; k < 3; k++) { if (q[k] < lo[k]) lo[k] = q[k]; if (q[k] > hi[k]) hi[k] = q[k]; }
    }
    // perspective makes the near side larger: slide the centre until both edges need the same distance
    const mid = lo.map((v, k) => (v + hi[k]) / 2);
    const need = (k, m, tan, s) => { let d = 0; for (const q of P) d = Math.max(d, q[2] - mid[2] + (s * (q[k] - m)) / tan); return d; };
    for (const [k, tan] of [[0, tanH], [1, tanV]]) for (let n = 0; n < 6; n++) mid[k] += ((need(k, mid[k], tan, 1) - need(k, mid[k], tan, -1)) * tan) / 2;
    const dist = Math.max(need(0, mid[0], tanH, 1), need(0, mid[0], tanH, -1), need(1, mid[1], tanV, 1), need(1, mid[1], tanV, -1), 0.1);
    return { target: new THREE.Vector3().addScaledVector(right, mid[0]).addScaledVector(up, mid[1]).addScaledVector(dir, mid[2]), dist: dist * 1.04 };
  }

  applyViewShift() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    const f = this._shift || 0, fy = this._shiftY || 0;
    if (f || fy) this.camera.setViewOffset(w, h, -w * f, h * fy, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  onFrame(fn) { this.frameHooks.add(fn); return () => this.frameHooks.delete(fn); }

  // ------------------------------------------------------------------ the lens
  /** Pull focus to a distance (world units) with an f-number; null relaxes to no depth of field.
   *  unitMetres converts the scene to metres so the blur follows a real 42 mm-equivalent lens. */
  setFocus(dist, fnumber = 2.8, { unitMetres = 1 } = {}) {
    if (dist == null || !(dist > 0)) { this._focusWant = null; return; }
    this._focusWant = { dist, fnumber, unitMetres };
    if (this._focus == null) this._focus = { dist, fnumber, unitMetres, amount: 0 };
  }

  /** Each frame: ease the focus pull (~0.35 s), fade the effect in and out, set the bokeh uniforms. */
  stepLens(dt) {
    const pass = this.bokeh;
    if (!pass) return;
    const want = this._focusWant;
    const f = this._focus;
    if (!f) { pass.enabled = false; return; }
    const k = 1 - Math.exp(-dt * 8);
    if (want) {
      f.dist += (want.dist - f.dist) * k;
      f.fnumber += (want.fnumber - f.fnumber) * k;
      f.unitMetres = want.unitMetres;
      f.amount = Math.min(1, f.amount + dt / 0.6);
    } else {
      f.amount -= dt / 0.5;
      if (f.amount <= 0) { this._focus = null; pass.enabled = false; return; }
    }
    // thin-lens circle of confusion: c(D) = (f²/N) · |D − S| / (D (S − f)), f = 41.8 mm (the 32° lens on a
    // 24 mm frame). The bokeh shader blurs linearly in |D − S|, so it is matched at D = 2S and capped
    // at the far-field limit c∞ = (f²/N) / (S − f), both in frame heights.
    const fl = 0.0418, frame = 0.024;
    const Sm = Math.max(fl * 1.5, f.dist * f.unitMetres);
    const cInf = Math.min(0.016, (fl * fl / f.fnumber) / ((Sm - fl) * frame)) * f.amount;
    const u = pass.uniforms;
    u.focus.value = f.dist;
    u.maxblur.value = cInf;
    u.aperture.value = cInf / (2 * f.dist);
    pass.enabled = cInf > 1e-5;
  }

  /** Ease the final grade toward the current look's preset (~0.4 s), or hold the neutral one. */
  stepGrade(dt) {
    const env = this.env;
    let name = !FX.grade ? 'neutral' : env?.overlay ? 'neutral' : env?.space ? 'orbit' : env?.look;
    if (name === 'sky' && !env.sky.isVolumetricSky) name = 'skyClassic';
    const target = GRADES[name] || GRADES.neutral;
    const u = this.grade.uniforms;
    const k = this._gradeInit ? 1 - Math.exp(-dt * 6) : 1;
    this._gradeInit = true;
    for (const key of ['contrast', 'split', 'vignette', 'saturation', 'shoulder', 'toe']) u[key].value += (target[key] - u[key].value) * k;
    for (const key of ['shadowTint', 'highTint', 'lift']) {
      const v = u[key].value, t = target[key];
      v.set(v.x + (t[0] - v.x) * k, v.y + (t[1] - v.y) * k, v.z + (t[2] - v.z) * k);
    }
  }

  frame() {
    const raw = this.clock.getDelta();
    const dt = Math.min(raw, 0.1);
    this.time += dt;
    this._fpsAcc += raw; this._fpsN++;
    if (this._fpsAcc > 0.5) {
      this.fps = this._fpsN / this._fpsAcc;
      this._fpsAcc = 0; this._fpsN = 0;
      this.highRate = this.fps > HIGH_RATE;
      if (this.autoQuality && !this.moving && document.visibilityState === 'visible' && this.time > this._grace) this.autoStep();
    }
    this.frameNo++;
    this.stepWarm();
    this.stepViewShift(dt);
    if (this.tween) this.stepTween(dt);
    for (const fn of this.frameHooks) fn(dt, this.time);
    this.controls.update(dt);   // with the frame time, so auto-rotate turns at the same speed at any frame rate
    // shadow maps render in the beauty pass only, not again in AO / outline sub-passes; at high
    // frame rates every other frame (the key light is fixed, so only moving parts lag, by ~4 ms)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = !this.highRate || this.moving || (this.frameNo & 1) === 0;
    // the shadow map covers the vehicle on the stage, not a fixed area (re-measured a few times a second)
    if (this.frameNo % 12 === 1) this.env.fitShadow(this._span && this.holder.visible ? this._span : this.holder.visible && this.holder.children.length ? solidBounds(this.holder) : null);
    const query = this.beginGpuTimer();
    try {
      this.env.update(dt, this.camera);
      this.grade.uniforms.time.value = this.time;
      this.stepGrade(dt);
      this.stepLens(dt);
      this.composer.render();
    } finally { this.endGpuTimer(query); }
    this.labels.render(this.scene, this.camera);
  }

  /** One timer query in flight at a time; its result is read a few frames later, never waited on. */
  beginGpuTimer() {
    const ext = this._timer;
    if (!ext) return null;
    const gl = this.renderer.getContext();
    if (this._query) {
      if (!gl.getQueryParameter(this._query, gl.QUERY_RESULT_AVAILABLE)) return null;
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        const ms = gl.getQueryParameter(this._query, gl.QUERY_RESULT) / 1e6;
        this.gpuMs = this.gpuMs == null ? ms : this.gpuMs * 0.85 + ms * 0.15;
      }
      gl.deleteQuery(this._query);
      this._query = null;
    }
    const q = gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    return q;
  }

  endGpuTimer(q) {
    if (!q) return;
    this.renderer.getContext().endQuery(this._timer.TIME_ELAPSED_EXT);
    this._query = q;
  }

  /** Mount a vehicle: scale to display size, seat it on the deck and frame the camera. */
  setVehicle(vehicle, { animate = true, reveal = false } = {}) {
    this.holder.clear();
    const root = vehicle.root;
    if (!vehicle._fitted) {
      root.scale.setScalar(1);
      root.position.set(0, 0, 0);
      const box = solidBounds(root);
      const size = box.getSize(new THREE.Vector3());
      const s = vehicle.displaySize / Math.max(size.x, size.y, size.z);
      root.scale.setScalar(s);
      const c = box.getCenter(new THREE.Vector3()).multiplyScalar(s);
      root.position.set(-c.x, -box.min.y * s + (vehicle.hover || 0), -c.z);
      vehicle._fitScale = s;
      vehicle._fitted = true;
      root.traverse((o) => {
        if (o.isMesh && !o.userData.fx) { o.castShadow = o.castShadow !== false; o.receiveShadow = true; }
      });
    }
    this.holder.add(root);
    this.frameVehicle(vehicle, animate, { reveal });
  }

  /** The hero framing of a vehicle (box: its world bounds when whole): { target, dist, dir }. */
  heroPose(vehicle, box = solidBounds(vehicle.root)) {
    const dir = new THREE.Vector3(...vehicle.view.dir).normalize();
    // in flight the camera sits lower, so the horizon and the sky are in the frame
    if (this.env?.sky?.visible) { dir.y = Math.min(dir.y, 0.12); dir.normalize(); }
    const target = box.getCenter(new THREE.Vector3());
    if (vehicle.view.targetY != null) target.y = vehicle.view.targetY;
    const need = this.fitDistance(box, target, dir);
    const dist = need * 1.06 * (vehicle.view.fill || 1);
    return { target, dist, dir };
  }

  /** Frame the camera on a vehicle. reveal: start low and close off the quarter and pull back
   *  into the hero framing, the way a product film opens. */
  frameVehicle(vehicle, animate = true, { reveal = false } = {}) {
    const { target, dist, dir } = this.heroPose(vehicle);
    const apart = vehicle.spread?.();              // boxes of its parts while the exploded view is open
    if (apart) { const f = this.fitBoxes(apart, dir); target.copy(f.target); this._apartDist = f.dist; }
    const pos = target.clone().addScaledVector(dir, Math.min(apart ? this._apartDist : dist, this.controls.maxDistance * 0.92));
    if (reveal && animate && !this.reducedMotion) {
      const start = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.75);
      start.y = Math.max(0.04, start.y * 0.35);
      start.normalize();
      this.camera.position.copy(target).addScaledVector(start, Math.min(dist, this.controls.maxDistance * 0.92) * 0.62);
      this.controls.target.copy(target);
      this.flyTo(pos, target, 3.2, 'out');
      return;
    }
    this.flyTo(pos, target, animate ? 1.4 : 0);
  }

  flyTo(position, target, duration = 1.2, ease = 'inOut') {
    if (duration <= 0 || this.reducedMotion) {
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.tween = null;
      return;
    }
    this.tween = {
      t: 0, d: duration,
      p0: this.camera.position.clone(), p1: position.clone(),
      t0: this.controls.target.clone(), t1: target.clone(), ease,
    };
  }

  /** Translate the camera, its orbit target and any running fly-to by a world-space offset. */
  shiftView(delta) {
    this.camera.position.add(delta);
    this.controls.target.add(delta);
    if (this.tween) for (const k of ['p0', 'p1', 't0', 't1']) this.tween[k].add(delta);
  }

  stepTween(dt) {
    const tw = this.tween;
    tw.t += dt;
    const k = Math.min(1, tw.t / tw.d);
    const e = tw.ease === 'out' ? 1 - Math.pow(1 - k, 4) : k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    this.camera.position.lerpVectors(tw.p0, tw.p1, e);
    this.controls.target.lerpVectors(tw.t0, tw.t1, e);
    if (k >= 1) this.tween = null;
  }
}
