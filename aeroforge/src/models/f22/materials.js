// F-22A–specific materials (shared ones come from engine/materials.js).

import * as THREE from 'three';
import { M, SKIN } from '../../engine/materials.js';
import { decalTexture, fbm } from '../../engine/surface.js';

const cache = new Map();
const once = (k, make) => { if (!cache.has(k)) cache.set(k, make()); return cache.get(k); };
const std = (k, p) => once(k, () => new THREE.MeshStandardMaterial(p));

/** Faint paint maps (shared by the fuselage and wing materials): albedo tone within ±2.5 % and roughness 0.55–0.66
 *  over metre-scale patches, so broad surfaces are not perfectly uniform; no seams, fasteners or mottling. */
const raptorPaint = () => once('f22.paintMaps', () => {
  const N = 256;
  const toCanvas = (f, fn) => {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(N, N);
    for (let i = 0; i < f.length; i++) {
      const v = Math.max(0, Math.min(255, fn(f[i]) * 255));
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  };
  const tex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const tone = fbm(N, { seed: 71, octaves: 3, base: 2, gain: 0.45 });
  const sheen = fbm(N, { seed: 83, octaves: 3, base: 3, gain: 0.5 });
  return { map: tex(toCanvas(tone, (v) => 0.95 + 0.05 * v), true), roughnessMap: tex(toCanvas(sheen, (v) => 0.55 + 0.11 * v), false) };
});
/** The coating: matte, a little metallic sheen from the paint's pigment, no clearcoat. */
const paint = (color, repeat) => {
  const set = raptorPaint();
  const map = set.map.clone(), roughnessMap = set.roughnessMap.clone();
  for (const t of [map, roughnessMap]) { t.repeat.set(repeat, repeat); t.needsUpdate = true; }
  return new THREE.MeshPhysicalMaterial({ color, map, roughnessMap, roughness: 1, metalness: 0.14, clearcoat: 0, specularIntensity: 0.55, envMapIntensity: 1.0 });
};

export const F = {
  // F-22 low-observable coating: medium "haze" grey (FS 36170 class), low-gloss matte. The jet's own map set
  // (raptorPaint below) carries only a faint large-scale tone and sheen variation: the coating is taped and sealed
  // smooth, so the panels that show are the modelled doors and panels themselves, not a generic repeating tile.
  // panel lines, fasteners and tone from the shared stealth skin maps, in the lighter haze grey
  skin: () => once('f22.skin', () => { const m = SKIN.stealth().clone(); m.color.set(0x6e767d); m.metalness = 0.18; m.clearcoat = 0.12; m.clearcoatRoughness = 0.45; return m; }),
  // the wing: the same paint, tiled on its own (its skins are a few large composite panels; the hinge lines of the
  // leading-edge flap, flaperon and aileron and the saw-tooth access doors are modelled)
  wing: () => once('f22.wing', () => {
    const m = SKIN.stealth().clone();
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'aoMap']) {
      if (!m[k]) continue;
      const t = m[k].clone();
      t.repeat.set(1 / 2.2, 1 / 2.2);
      t.needsUpdate = true;
      m[k] = t;
    }
    m.normalScale.set(0.5, 0.5); m.color.set(0x6b737a); m.metalness = 0.18; m.clearcoat = 0.12; m.clearcoatRoughness = 0.45;
    return m;
  }),
  /**
   * One-piece canopy: polycarbonate with a gold-tinted indium-tin-oxide film. Roughness is held
   * above ~0.1 on both lobes so the large curved bubble carries broad, steady highlights.
   */
  canopy: () => once('f22.canopy', () => new THREE.MeshPhysicalMaterial({
    color: 0x9a7a3e, metalness: 0.45, roughness: 0.12,
    clearcoat: 1, clearcoatRoughness: 0.1,
    specularIntensity: 0.9, specularColor: new THREE.Color(0xffe2a8),
    transparent: true, opacity: 0.82, envMapIntensity: 1.0, side: THREE.FrontSide,
  })),
  canopyFrame: () => std('f22.canopyFrame', { color: 0x3c4147, roughness: 0.55, metalness: 0.35 }),
  duct: () => std('f22.duct', { color: 0x3a3f45, roughness: 0.8, metalness: 0.15, side: THREE.DoubleSide }),
  ductDark: () => std('f22.ductDark', { color: 0x15181b, roughness: 0.9, metalness: 0.1, side: THREE.DoubleSide }),
  // weapons bays and wheel wells: clean gloss white (as in photographs of the open bays)
  bay: () => std('f22.bay', { color: 0xe2e5e8, roughness: 0.38, metalness: 0.05, side: THREE.DoubleSide }),
  doorInner: () => std('f22.doorInner', { color: 0xb8bdc2, roughness: 0.6, metalness: 0.15 }),
  ti: () => M.titanium(),
  tiDull: () => std('f22.tiDull', { color: 0x9aa1a7, roughness: 0.45, metalness: 0.9 , side: THREE.DoubleSide }),
  alu: () => std('f22.alu', { color: 0xb4bbc2, roughness: 0.42, metalness: 0.85 , side: THREE.DoubleSide }),
  primer: () => std('f22.primer', { color: 0x9da88f, roughness: 0.6, metalness: 0.2 , side: THREE.DoubleSide }),
  composite: () => std('f22.composite', { color: 0x34383d, roughness: 0.55, metalness: 0.15 , side: THREE.DoubleSide }),
  bmi: () => std('f22.bmi', { color: 0x5a4b3c, roughness: 0.5, metalness: 0.2 , side: THREE.DoubleSide }),
  steel: () => std('f22.steel', { color: 0x8e959c, roughness: 0.35, metalness: 0.95 }),
  chrome: () => std('f22.chrome', { color: 0xd9dee3, roughness: 0.16, metalness: 1 }),
  gear: () => std('f22.gear', { color: 0xd6d9dc, roughness: 0.45, metalness: 0.2 }),
  tyre: () => std('f22.tyre', { color: 0x151515, roughness: 0.88, metalness: 0 }),
  wheel: () => std('f22.wheel', { color: 0xc3c7cb, roughness: 0.42, metalness: 0.35 }),       // light grey painted hubs
  wheelDark: () => std('f22.wheelDark', { color: 0x1d2024, roughness: 0.7, metalness: 0.2 }),   // shadowed openings between the spokes
  brake: () => std('f22.brake', { color: 0x24262a, roughness: 0.7, metalness: 0.3 }),
  tank: () => std('f22.tank', { color: 0x6f8aa3, roughness: 0.55, metalness: 0.25 }),
  sealant: () => std('f22.sealant', { color: 0x5d7c5a, roughness: 0.6, metalness: 0.1 }),
  pipe: () => std('f22.pipe', { color: 0xa8aeb3, roughness: 0.35, metalness: 0.9 }),
  hyd: () => std('f22.hyd', { color: 0x8a9a9c, roughness: 0.35, metalness: 0.85 }),
  box: () => std('f22.box', { color: 0x2f3337, roughness: 0.55, metalness: 0.4 }),
  // detail-kit hardware: cadmium-olive connector shells, data plates, machined and anodised housings, primer
  connector: () => std('f22.connector', { color: 0x7d7a55, roughness: 0.38, metalness: 0.8 }),
  label: () => std('f22.label', { color: 0xc9ccc8, roughness: 0.5, metalness: 0.25 }),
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
  suit: () => std('f22.suit', { color: 0x5c6650, roughness: 0.9, metalness: 0 }),
  helmet: () => std('f22.helmet', { color: 0x4a5048, roughness: 0.45, metalness: 0.1 }),
  visor: () => std('f22.visor', { color: 0x2a2416, roughness: 0.2, metalness: 0.7 }),
  panel: () => std('f22.panel', { color: 0x1c1f22, roughness: 0.75, metalness: 0.1 }),
  display: () => std('f22.display', { color: 0x061008, emissive: 0x2a8a50, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0 }),
  displayAmber: () => std('f22.displayAmber', { color: 0x100a02, emissive: 0xd08a2a, emissiveIntensity: 0.7, roughness: 0.3, metalness: 0 }),
  hud: () => std('f22.hud', { color: 0x102018, emissive: 0x40ff80, emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.45 }),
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
  // (a shade lighter than the surrounding skin: the doors' sealed, re-coated edges give the real jet its faint panel
  // pattern, so the panel tone follows real doors rather than a generic tile)
  door: () => once('f22.door', () => { const m = F.skin().clone(); m.color.set(0x71797f); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; return m; }),
  doorWing: () => once('f22.doorWing', () => { const m = F.wing().clone(); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; return m; }),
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
