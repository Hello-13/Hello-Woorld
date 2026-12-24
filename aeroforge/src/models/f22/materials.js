// F-22A–specific materials (shared ones come from engine/materials.js).

import * as THREE from 'three';
import { M, SKIN } from '../../engine/materials.js';
import { decalTexture } from '../../engine/surface.js';
import { raptorSkin } from './finish.js';

const cache = new Map();
const once = (k, make) => { if (!cache.has(k)) cache.set(k, make()); return cache.get(k); };
const std = (k, p) => once(k, () => new THREE.MeshStandardMaterial(p));

/** Cap the mirror image of the studio's lamps on a polished shell, so it stays a glint and doesn't flood the frame with bloom. */
function glint(m, max) {
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight = max( outgoingLight, vec3( 0.0 ) );\noutgoingLight /= 1.0 + outgoingLight / ${max.toFixed(2)};\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => `glint${max}`;
  return m;
}
/** Perforated hot-section panel, 0.5 m tile. */
function hotPanel(key, base, light, dark, slant) {
  const tex = decalTexture(`f22.hot.${key}`, 1024, 1024, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    // streaks along the gas flow (x), soft and tileable
    for (let i = 0; i < 26; i++) { const y = ((i * 0.618) % 1) * h, t = h * (0.012 + 0.03 * ((i * 0.37) % 1)); c.globalAlpha = 0.05; c.fillStyle = i % 2 ? light : dark; c.fillRect(0, y - t / 2, w, t); }
    c.globalAlpha = 1; c.fillStyle = 'rgba(34,29,26,0.75)';
    const n = 40, p = w / n;                                     // 12.5 mm pitch, 3 mm holes
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = (i + (slant ? (j % 8) / 8 : (j % 2) / 2)) * p, y = (j + 0.5) * p; for (const o of [0, -w]) { c.beginPath(); c.arc(x + o, y, p * 0.12, 0, Math.PI * 2); c.fill(); } }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2); tex.anisotropy = 16;
  return new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 0.6, roughness: 0.66, metalness: 0.35, side: THREE.DoubleSide });
}

export const F = {
  // the low-observable coating: two greys, treated edges and every seam come from one atlas (f22/finish.js)
  skin: () => once('f22.skin', () => raptorSkin()),
  wing: () => once('f22.wing', () => raptorSkin()),
  fin: () => once('f22.fin', () => raptorSkin({ fin: true })),
  /**
   * One-piece canopy: polycarbonate with a gold-tinted indium-tin-oxide film. Roughness is held
   * above ~0.1 on both lobes so the large curved bubble carries broad, steady highlights.
   */
  canopy: () => once('f22.canopy', () => glint(new THREE.MeshPhysicalMaterial({
    // seen through, the film dims the cockpit to a warm smoke; by reflection it is a weak gold mirror that turns to
    // plain glass at the edges. The reflection is added at full strength over the dimmed view (not scaled by opacity).
    color: 0x6e4f1f, metalness: 1, roughness: 0.085, clearcoat: 0.3, clearcoatRoughness: 0.05,
    transparent: true, opacity: 0.5, envMapIntensity: 1.15, side: THREE.FrontSide, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }), 1.1)),
  // flush apertures: radio-transparent covers left in their own tan finish, as they show in photographs
  aperture: () => std('f22.aperture', { color: 0x7d7568, roughness: 0.6, metalness: 0.05 }),
  /** Nozzle flap inner faces: heat-stained ceramic-coated panels with slanting rows of cooling holes (metric UVs). */
  nozzleHot: () => once('f22.nozzleHot', () => hotPanel('hot', '#6d655d', '#80766a', '#514a44', 25)),
  /** Nozzle side walls: paler panels with close, level rows of cooling holes. */
  nozzleWall: () => once('f22.nozzleWall', () => hotPanel('wall', '#8f8a82', '#9c968d', '#77716a', 0)),

  canopyFrame: () => std('f22.canopyFrame', { color: 0x3c4147, roughness: 0.55, metalness: 0.35 }),
  duct: () => std('f22.duct', { color: 0x3a3f45, roughness: 0.8, metalness: 0.15, side: THREE.DoubleSide }),
  ductDark: () => std('f22.ductDark', { color: 0x15181b, roughness: 0.9, metalness: 0.1, side: THREE.DoubleSide }),
  // weapons bays and wheel wells: clean gloss white (as in photographs of the open bays)
  bay: () => std('f22.bay', { color: 0xe2e5e8, roughness: 0.38, metalness: 0.05, side: THREE.DoubleSide }),
  doorPan: () => std('f22.doorPan', { color: 0xdfe2e4, roughness: 0.42, metalness: 0.04 }),
  doorSeal: () => std('f22.doorSeal', { color: 0x07080a, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  doorRib: () => std('f22.doorRib', { color: 0xd0d4d7, roughness: 0.45, metalness: 0.1 }),
  doorBolt: () => std('f22.doorBolt', { color: 0x767d84, roughness: 0.35, metalness: 0.95 }),
  doorInner: () => std('f22.doorInner', { color: 0xb8bdc2, roughness: 0.6, metalness: 0.15 }),
  ti: () => M.titanium(),
  tiDull: () => std('f22.tiDull', { color: 0x9aa1a7, roughness: 0.45, metalness: 0.9 , side: THREE.DoubleSide }),
  alu: () => std('f22.alu', { color: 0xb4bbc2, roughness: 0.42, metalness: 0.85 , side: THREE.DoubleSide }),
  primer: () => std('f22.primer', { color: 0x9da88f, roughness: 0.6, metalness: 0.2 , side: THREE.DoubleSide }),
  coated: () => std('f22.coated', { color: 0x6b7278, roughness: 0.62, metalness: 0.12 }),                                 // small exposed structure in the skin's grey
  composite: () => std('f22.composite', { color: 0x34383d, roughness: 0.55, metalness: 0.15 , side: THREE.DoubleSide }),
  bmi: () => std('f22.bmi', { color: 0x5a4b3c, roughness: 0.5, metalness: 0.2 , side: THREE.DoubleSide }),
  steel: () => std('f22.steel', { color: 0x8e959c, roughness: 0.35, metalness: 0.95 }),
  chrome: () => std('f22.chrome', { color: 0xd9dee3, roughness: 0.16, metalness: 1 }),
  gear: () => std('f22.gear', { color: 0xd6d9dc, roughness: 0.45, metalness: 0.2 }),
  tyre: () => std('f22.tyre', { color: 0x151515, roughness: 0.88, metalness: 0 }),
  wheel: () => std('f22.wheel', { color: 0xc3c7cb, roughness: 0.42, metalness: 0.35 }),       // light grey painted hubs
  wheelDark: () => std('f22.wheelDark', { color: 0x1d2024, roughness: 0.7, metalness: 0.2 }),   // shadowed openings between the spokes
  brake: () => std('f22.brake', { color: 0x24262a, roughness: 0.7, metalness: 0.3 }),
  // integral tanks: epoxy fuel-tank primer on the panels, bare machined flanges, brown polysulphide sealant on the joints
  tank: () => std('f22.tank', { color: 0x8f9660, roughness: 0.62, metalness: 0.05 }),
  tankRib: () => std('f22.tankRib', { color: 0x9a9ea1, roughness: 0.58, metalness: 0.6 }),
  sealant: () => std('f22.sealant', { color: 0x5b3a22, roughness: 0.55, metalness: 0 }),
  // the inside of a composite skin: bare carbon / bismaleimide laminate, and the stiffeners cured onto it
  laminate: () => std('f22.laminate', { color: 0x26292c, roughness: 0.5, metalness: 0.1 }),
  laminateRib: () => std('f22.laminateRib', { color: 0x3d4246, roughness: 0.45, metalness: 0.12 }),
  /** JP-8 as a body of liquid: clear straw. */
  fuel: () => once('f22.fuel', () => new THREE.MeshPhysicalMaterial({ color: 0xc98a1e, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.62 })),
  sealant: () => std('f22.sealant', { color: 0x5d7c5a, roughness: 0.6, metalness: 0.1 }),
  pipe: () => std('f22.pipe', { color: 0xa8aeb3, roughness: 0.35, metalness: 0.9 }),
  hyd: () => std('f22.hyd', { color: 0x8a9a9c, roughness: 0.35, metalness: 0.85 }),
  box: () => std('f22.box', { color: 0x2f3337, roughness: 0.55, metalness: 0.4 }),
  // detail-kit hardware: cadmium-olive connector shells, data plates, machined and anodised housings, primer
  connector: () => std('f22.connector', { color: 0x7d7a55, roughness: 0.38, metalness: 0.8 }),
  label: () => std('f22.label', { color: 0xc9ccc8, roughness: 0.5, metalness: 0.25 }),
  nozzleRib: () => std('f22.nozzleRib', { color: 0x6f6a66, roughness: 0.48, metalness: 0.9 }),
  machined: () => std('f22.machined', { color: 0x8f959a, roughness: 0.5, metalness: 0.85 }),
  anodised: () => std('f22.anodised', { color: 0x4d5a63, roughness: 0.42, metalness: 0.75 }),
  castMg: () => std('f22.castMg', { color: 0x8a8f7c, roughness: 0.62, metalness: 0.45 }),
  primer: () => std('f22.primer', { color: 0x6f7656, roughness: 0.75, metalness: 0.1 }),
  pcb: () => std('f22.pcb', { color: 0x1f5a3c, roughness: 0.55, metalness: 0.2 }),
  gold: () => std('f22.gold', { color: 0xd8a94a, roughness: 0.28, metalness: 1 }),
  panelFace: () => std('f22.panelFace', { color: 0x2b2f33, roughness: 0.6, metalness: 0.15 }),
  lampGreen: () => std('f22.lampGreen', { color: 0x06120a, emissive: 0x3fbf6a, emissiveIntensity: 0.6, roughness: 0.35, metalness: 0 }),
  blanket: () => std('f22.blanket', { color: 0x5d625f, roughness: 0.85, metalness: 0.15 }),
  missileRack: () => std('f22.missileRack', { color: 0xc4c9cc, roughness: 0.45, metalness: 0.5 }),
  hotDS: () => std('f22.hotDS', { color: 0x5a4f4a, roughness: 0.45, metalness: 0.9, side: THREE.DoubleSide }),
  linerDS: () => std('f22.linerDS', { color: 0x8a7a68, roughness: 0.6, metalness: 0.6, side: THREE.DoubleSide }),
  webbing: () => std('f22.webbing', { color: 0x6a6f5a, roughness: 0.95, metalness: 0 }),
  leather: () => std('f22.leather', { color: 0x23262a, roughness: 0.85, metalness: 0 }),
  boxLight: () => std('f22.boxLight', { color: 0x6c737a, roughness: 0.5, metalness: 0.45 }),
  rubber: () => std('f22.rubber', { color: 0x4b5049, roughness: 0.75, metalness: 0 }),
  black: () => std('f22.black', { color: 0x0f1113, roughness: 0.7, metalness: 0.2 }),
  hot: () => std('f22.hot', { color: 0x5a4f4a, roughness: 0.45, metalness: 0.9 }),
  inconel: () => M.inconel(),
  heat: () => M.heatTint(),
  blade: () => std('f22.blade', { color: 0x858c92, roughness: 0.44, metalness: 0.95 }),
  bladeHot: () => std('f22.bladeHot', { color: 0x6e5d57, roughness: 0.35, metalness: 1 }),
  ceramic: () => std('f22.ceramic', { color: 0xc9c2b4, roughness: 0.7, metalness: 0.05 }),
  liner: () => SKIN.liner(),
  array: () => std('f22.array', { color: 0x2c4a42, roughness: 0.45, metalness: 0.55 }),
  tile: () => std('f22.tile', { color: 0xc9a65a, roughness: 0.35, metalness: 0.9 }),
  seat: () => std('f22.seat', { color: 0x2a2d30, roughness: 0.7, metalness: 0.15 }),
  cushion: () => std('f22.cushion', { color: 0x3c4a3a, roughness: 0.9, metalness: 0 }),
  vest: () => std('f22.vest', { color: 0x3f4638, roughness: 0.88, metalness: 0 }),
  glove: () => std('f22.glove', { color: 0x4d5445, roughness: 0.8, metalness: 0 }),
  boot: () => std('f22.boot', { color: 0x1d1c1a, roughness: 0.55, metalness: 0 }),
  /** Aramid cloth: a fine weave under soft, crossing wrinkles. */
  suit: () => once('f22.suit', () => {
    const bump = decalTexture('f22.cloth', 1024, 1024, (c, w, h) => {
      c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
      let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
      c.lineCap = 'round';
      for (let i = 0; i < 70; i++) { const x = rnd() * w, y = rnd() * h, a = (rnd() - 0.5) * 1.5 + Math.PI / 2, l = 90 + rnd() * 260, b = (rnd() - 0.5) * 90, up = rnd() > 0.5; for (const o of [0, w, -w]) for (const q of [0, h, -h]) for (let k = 5; k >= 1; k--) { c.globalAlpha = 0.07; c.strokeStyle = up ? '#fff' : '#000'; c.lineWidth = k * 7; c.beginPath(); c.moveTo(x + o, y + q); c.quadraticCurveTo(x + o + Math.cos(a) * l / 2 + b, y + q + Math.sin(a) * l / 2, x + o + Math.cos(a) * l, y + q + Math.sin(a) * l); c.stroke(); } }
      c.globalAlpha = 0.03; c.fillStyle = '#000'; for (let i = 0; i < w; i += 4) { c.fillRect(i, 0, 2, h); c.fillRect(0, i, w, 2); }
      c.globalAlpha = 1;
    });
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(1.4, 3); bump.anisotropy = 16; bump.colorSpace = THREE.NoColorSpace;
    return new THREE.MeshStandardMaterial({ color: 0x4f5844, roughness: 0.9, metalness: 0, bumpMap: bump, bumpScale: 5 });
  }),
  pilotPad: () => std('f22.pilotPad', { color: 0x363d30, roughness: 0.82, metalness: 0 }),
  maskShell: () => std('f22.maskShell', { color: 0x343a38, roughness: 0.6, metalness: 0 }),
  helmetTape: () => std('f22.helmetTape', { color: 0xb9bdba, roughness: 0.55, metalness: 0 }),
  skinTone: () => std('f22.skinTone', { color: 0x9c7258, roughness: 0.62, metalness: 0 }),
  helmet: () => std('f22.helmet', { color: 0x7d8385, roughness: 0.5, metalness: 0.02 }),
  visor: () => std('f22.visor', { color: 0x0c0d0f, roughness: 0.08, metalness: 0.35 }),
  panel: () => std('f22.panel', { color: 0x1c1f22, roughness: 0.75, metalness: 0.1 }),
  display: () => std('f22.display', { color: 0x061008, emissive: 0x2a8a50, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0 }),
  displayAmber: () => std('f22.displayAmber', { color: 0x100a02, emissive: 0xd08a2a, emissiveIntensity: 0.7, roughness: 0.3, metalness: 0 }),
  hud: () => std('f22.hud', { color: 0x8fc7a4, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false }),
  /** HUD symbology (representative): waterline, pitch ladder, flight-path marker, airspeed and altitude scales, heading. */
  hudSymbols: () => once('f22.hudSymbols', () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x6dff9c, map: decalTexture('f22.hudSymbols', 512, 512, (c, w, h) => {
    c.strokeStyle = c.fillStyle = '#ffffff'; c.lineWidth = 2.6; c.font = '600 19px monospace'; c.textBaseline = 'middle';
    const L = (...p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
    c.beginPath(); c.arc(256, 268, 9, 0, 7); c.stroke(); L([265, 268], [284, 268]); L([247, 268], [228, 268]); L([256, 259], [256, 246]);
    L([226, 196], [240, 196], [248, 208], [256, 196], [264, 208], [272, 196], [286, 196]);
    for (const [p, y] of [[10, 130], [5, 200], [0, 270], [-5, 340]]) { const g = p ? 34 : 44, e = p ? 92 : 150; c.setLineDash(p < 0 ? [8, 6] : []); L([256 - g, y], [256 - e, y]); L([256 + g, y], [256 + e, y]); c.setLineDash([]); if (p) { const t = p > 0 ? 9 : -9; L([256 - e, y], [256 - e, y + t]); L([256 + e, y], [256 + e, y + t]); c.textAlign = 'left'; c.fillText(Math.abs(p), 256 + e + 6, y); } }
    for (let i = 0; i < 9; i++) { const y = 170 + i * 25, l = i % 2 ? 7 : 13; L([84, y], [84 - l, y]); L([428, y], [428 + l, y]); }
    c.strokeRect(20, 256, 56, 28); c.strokeRect(436, 256, 68, 28); c.textAlign = 'center'; c.fillText('420', 48, 271); c.fillText('25000', 470, 271);
    for (let i = 0; i < 9; i++) L([156 + i * 25, 440], [156 + i * 25, i % 2 ? 447 : 453]); L([256, 456], [248, 468], [264, 468], [256, 456]); c.fillText('09', 206, 428); c.fillText('10', 256, 428); c.fillText('11', 306, 428);
  }) })),
  missile: () => M.missile(),
  seeker: () => M.seeker(),
  missileBand: () => std('f22.missileBand', { color: 0xb08a2e, roughness: 0.5, metalness: 0.2 }),
  gun: () => std('f22.gun', { color: 0x30343a, roughness: 0.38, metalness: 0.85 }),
  brass: () => std('f22.brass', { color: 0xa88a3a, roughness: 0.35, metalness: 0.95 }),
  copper: () => M.copper(),
  yellow: () => std('f22.yellow', { color: 0xc9a227, roughness: 0.5, metalness: 0.2 }),
  orange: () => std('f22.orange', { color: 0xd06a28, roughness: 0.5, metalness: 0.2 }),
  red: () => std('f22.red', { color: 0xa8241c, roughness: 0.5, metalness: 0.2 }),
  lens: () => std('f22.lens', { color: 0x1a1d20, roughness: 0.12, metalness: 0.3 }),
  probe: () => std('f22.probe', { color: 0x9aa0a6, roughness: 0.3, metalness: 0.95 }),
  // air-data probes: painted the skin's grey, a little more sheen than the coating
  adProbe: () => std('f22.adProbe', { color: 0x737b82, roughness: 0.5, metalness: 0.3 }),
  nozzle: () => std('f22.nozzle', { color: 0x4b4744, roughness: 0.5, metalness: 0.7 }),
  nozzleIn: () => std('f22.nozzleIn', { color: 0x3a302c, roughness: 0.5, metalness: 0.85, side: THREE.DoubleSide }),
  // flush doors and panels sit a couple of millimetres proud of the skin they cover: a small polygon
  // offset keeps their saw-tooth edges from flickering against it
  door: () => once('f22.door', () => raptorSkin({ offset: 2 })),
  // isogrid: integrally machined triangular stiffening on the aft-boom panels (≈ 0.1 m pockets, estimate)
  isogrid: () => once('f22.isogrid', () => {
    const tex = decalTexture('f22.isogrid', 256, 222, (c, w, h) => {
      c.fillStyle = '#8f969c'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#c3c9ce'; c.lineWidth = 9; c.lineCap = 'square';
      const a = w / 2, hh = h / 2;
      // horizontal ribs every half tile, and 60° diagonals through the tile corners: a seamless repeat
      c.beginPath();
      for (const y of [0, hh, h]) { c.moveTo(0, y); c.lineTo(w, y); }
      for (let k = -3; k <= 3; k++) {
        const x0 = k * a;
        c.moveTo(x0, h); c.lineTo(x0 + a, 0);
        c.moveTo(x0, 0); c.lineTo(x0 + a, h);
      }
      c.stroke();
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 5.77);
    return new THREE.MeshStandardMaterial({ color: 0xc8ced3, map: tex, bumpMap: tex, bumpScale: 1.5, roughness: 0.45, metalness: 0.85, side: THREE.DoubleSide });
  }),
  // inlet bleed: perforated compression-surface panels (dot pattern, ≈ 1.5 cm pitch on a 1 m tile)
  perforated: () => once('f22.perforated', () => {
    const tex = decalTexture('f22.perf', 256, 256, (c, w, h) => {
      c.fillStyle = '#4a5056'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#2c3034';
      for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { c.beginPath(); c.arc((i + 0.5 + (j % 2) * 0.5) * 16, (j + 0.5) * 16, 3, 0, Math.PI * 2); c.fill(); }
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    // (low contrast: at viewing distance the holes average out to a slightly darker panel, as on the real duct)
    return new THREE.MeshStandardMaterial({ color: 0xc8ccd0, map: tex, roughness: 0.8, metalness: 0.2, side: THREE.DoubleSide });
  }),
  // wiring: braided harness jackets, colour-coded on the engines
  harness: () => std('f22.harness', { color: 0x30322f, roughness: 0.85, metalness: 0.05 }),
  fbw: () => std('f22.fbw', { color: 0x4a3f6b, roughness: 0.8, metalness: 0.05 }),
  fibre: () => std('f22.fibre', { color: 0xc8742c, roughness: 0.7, metalness: 0.05 }),
  wireBlue: () => std('f22.wireBlue', { color: 0x2f5fa8, roughness: 0.75, metalness: 0.05 }),
  wireGreen: () => std('f22.wireGreen', { color: 0x3f8a46, roughness: 0.75, metalness: 0.05 }),
  wireOrange: () => std('f22.wireOrange', { color: 0xd0702a, roughness: 0.75, metalness: 0.05 }),
  wireWhite: () => std('f22.wireWhite', { color: 0xd9dcd6, roughness: 0.75, metalness: 0.05 }),
  oxygen: () => std('f22.oxygen', { color: 0x2f6b3a, roughness: 0.45, metalness: 0.3 }),
  pao: () => std('f22.pao', { color: 0x2a5a78, roughness: 0.4, metalness: 0.7 }),
};
