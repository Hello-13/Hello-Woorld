// What the F-22A's boxed equipment really looks like: a recipe per unit, drawn inside the envelope each unit
// already occupies (engine/kit.js refit), so nothing moves and nothing new collides. Shapes follow the class of
// hardware (liquid-cooled card racks, plate-fin exchangers, contactor boxes, cast gearcases); fine layout is
// representative.

import { rotary } from './fittings.js';
import { refit, rightSideOut, turned, bottle, bolt, screw } from '../../engine/kit.js';
import * as THREE from 'three';
import { F } from './materials.js';
import { servo, reservoir, gasBottle } from './hardware.js';

const HP = Math.PI / 2;
/** Run fn with the unit's connector face turned toward dir and its size expressed in the turned frame. */
const facing = (k, dir, l, h, w, fn) => {
  if (dir === 'x') return fn(l, h, w);
  if (dir === '-x') return k.at(0, 0, 0, [0, Math.PI, 0], () => fn(l, h, w));
  if (dir === 'z') return k.at(0, 0, 0, [0, -HP, 0], () => fn(w, h, l));
  if (dir === '-z') return k.at(0, 0, 0, [0, HP, 0], () => fn(w, h, l));
  if (dir === 'y') return k.at(0, 0, 0, [0, 0, HP], () => fn(h, l, w));
  return k.at(0, 0, 0, [0, 0, -HP], () => fn(h, l, w));                                  // '-y'
};
/** Avionics unit whose connectors and handles stay inside the envelope. */
const unit = (dir, o = {}) => (k, l, h, w) => facing(k, dir, l, h, w, (L, H, W) => {
  const r = o.r || Math.min(0.013, H * 0.12, W * 0.09), out = Math.min(L * 0.3, r * 2.9 + 0.012);
  k.at(-out / 2, 0, 0, () => k.lru(L - out, H * 0.96, W * 0.94, { cable: 0.01, r, ...o }));
});

/** Rack of plug-in modules on edge (standard electronic modules): two banks of cards with ejector levers. */
const cardRack = (k, l, h, w) => {
  if (h < 0.1) return;                                                                  // (the old card tops: drawn below with their modules)
  const t = 0.006, top = h / 2;
  k.box('anodised', l, t, w, [0, -h / 2 + t / 2, 0], null, 0.002);
  for (const s of [1, -1]) k.box('anodised', l, h - 0.02, t, [0, -0.01, s * (w / 2 - t / 2)], null, 0.002);
  for (const s of [1, 0, -1]) k.box('anodised', t, h - 0.02, w, [s * (l / 2 - t / 2), -0.01, 0], null, 0.002);
  // 66 module slots in four banks; the spare ones are blanked
  const bank = l / 2 - 1.5 * t, zw = (w - 2 * t - 0.01) / 2; let c = 0;
  k.box('anodised', l - 2 * t, h - 0.03, 0.004, [0, -0.012, 0], null, 0.001);
  for (const s of [1, -1]) for (const q of [1, -1]) { const n = s > 0 ? 17 : 16; for (let i = 0; i < n; i++, c++) {
    const x = s * (t / 2) + (s * bank * (i + 0.5)) / n, z = q * (zw / 2 + 0.004), blank = (c * 19 + 5) % 66 < 19;
    k.box(blank ? 'black' : 'machined', 0.0105, h - 0.045, zw - 0.003, [x, -0.006, z], null, 0.0008);
    if (!blank) { for (const e of [1, -1]) k.box('gold', 0.007, 0.007, 0.018, [x, top - 0.0245, z + e * (zw / 2 - 0.015)], null, 0.0015); k.box('label', 0.0085, 0.0008, zw * 0.35, [x, top - 0.0282, z], null, 0.0002); }
  } }
  // coolant in and out at one end, dry-break couplings
  for (const z of [0.05, -0.05]) { k.add('pao', turned([[0, 0.013], [0.012, 0.013], [0.012, 0.017], [0.02, 0.017], [0.022, 0.011], [0.022, 0]]), [-l / 2 - 0.001, -h * 0.3, z], [0, Math.PI, 0]); }
  for (let i = 0; i < 4; i++) k.connector([l / 2 - 0.004, h * (0.28 - 0.16 * i), w * 0.28], 0.009, { cable: 0.004 });
};

/** Plate-fin heat exchanger: core of fin layers between side bars, tanks at the ends, flanged ports. */
const heatExchanger = (metal, port = 'pipe') => (k, l, h, w) => {
  const tank = l * 0.13, core = l - 2 * tank, n = Math.max(6, Math.round(h / 0.011));
  k.box('black', core, h * 0.93, w * 0.86, [0, 0, 0], null, 0.001);
  for (let i = 0; i <= n; i++) k.box(metal, core, 0.0022, w * 0.97, [0, -h * 0.47 + (h * 0.94 * i) / n, 0], null, 0.0005);
  const m = Math.round(core / 0.0085);
  for (let i = 0; i < m; i++) k.add(metal, new THREE.BoxGeometry(0.0012, h * 0.93, w * 0.945), [-core / 2 + (core * (i + 0.5)) / m, 0, 0]);
  for (const s of [1, -1]) {
    k.box(metal, tank, h, w, [s * (l / 2 - tank / 2), 0, 0], null, tank * 0.35);
    k.at(s * (l / 2 - tank * 0.5), h * 0.5 - 0.002, s * w * 0.18, [0, 0, HP], () => { const r = Math.min(tank * 0.42, 0.018); k.add(port, turned([[-0.004, r], [0.004, r], [0.004, r * 1.45], [0.009, r * 1.45], [0.009, r * 0.9], [0.0, r * 0.9]])); });
  }
  for (const s of [1, -1]) k.box('machined', core * 0.96, 0.012, 0.004, [0, s * h * 0.47, w / 2 - 0.002], null, 0.001);
};

/** Contactor / distribution box: gasketed lid on many screws, heavy feeders on studs, rows of connectors. */
const powerCentre = (dir) => (k, l, h, w) => facing(k, dir, l, h, w, (L, H, W) => {
  const out = 0.05, b = L - out;
  k.at(-out / 2, 0, 0, () => {
    k.box('boxLight', b, H * 0.97, W * 0.97, [0, 0, 0], null, 0.005);
    k.box('box', 0.005, H * 0.9, W * 0.9, [b / 2 + 0.001, 0, 0], null, 0.001);
    const pts = [], ny = Math.max(2, Math.round(H / 0.05)), nz = Math.max(2, Math.round(W / 0.05));
    for (let i = 0; i <= nz; i++) for (const s of [1, -1]) pts.push([b / 2 + 0.003, s * H * 0.42, -W * 0.42 + (W * 0.84 * i) / nz]);
    for (let i = 1; i < ny; i++) for (const s of [1, -1]) pts.push([b / 2 + 0.003, -H * 0.42 + (H * 0.84 * i) / ny, s * W * 0.42]);
    k.bolts('steel', pts, 0.0032, 'x', screw);
    const n = Math.max(2, Math.floor(W / 0.06)), r = Math.min(0.014, H * 0.13);
    for (let i = 0; i < n; i++) { const z = -W * 0.34 + (W * 0.68 * i) / (n - 1); k.connector([b / 2 + 0.003, -H * 0.2, z], i % 2 ? r * 0.75 : r, { cable: 0.004, wire: 'wireOrange' }); }
    for (let i = 0; i < 3; i++) { const z = -W * 0.22 + i * W * 0.22; k.box('black', 0.02, 0.026, 0.02, [b / 2 + 0.012, H * 0.2, z], null, 0.003); k.bolts('copper', [[b / 2 + 0.022, H * 0.2, z]], 0.0045, 'x', bolt); }
    // back: a beaded panel on rivets, and its four shock mounts
    k.box('boxLight', 0.004, H * 0.8, W * 0.84, [-b / 2 - 0.001, 0, 0], null, 0.0015); for (const y of [0.24, 0, -0.24]) k.box('boxLight', 0.004, H * 0.07, W * 0.72, [-b / 2 - 0.004, y * H, 0], null, 0.0019);
    for (const u of [1, -1]) for (const v of [1, -1]) { k.add('rubber', turned([[-b / 2 - 0.006, 0], [-b / 2 - 0.006, 0.008], [-b / 2, 0.01], [-b / 2, 0]], 20), [0, u * H * 0.42, v * W * 0.45]); k.bolts('steel', [[-b / 2 - 0.0055, u * H * 0.42, v * W * 0.45]], 0.0024, '-x'); }
    k.box('yellow', 0.0012, 0.018, W * 0.3, [b / 2 + 0.0042, H * 0.36, 0], null, 0.0003);                                      // high-voltage warning plate
  });
});

/** Machined valve / actuator body: ports with hex fittings, plugs, bolted cover, data plate. */
const hydBlock = (metal = 'machined') => (k, l, h, w, i) => {
  const c = Math.min(l, h, w), a = 0.8;
  k.box(metal, l, h * a, w * a, [0, 0, 0], null, c * 0.12);
  k.box(metal, l * 0.62, h, w * 0.6, [0, 0, 0], null, c * 0.1);
  k.box(metal, l * 0.5, h * 0.6, w, [0, 0, 0], null, c * 0.1);
  const r = c * 0.13, hex = turned([[0, r * 1.5], [r * 1.1, r * 1.5], [r * 1.3, r * 1.2], [r * 1.3, r], [r * 2, r], [r * 2, 0]], 6);
  const at = (p, rot) => k.add('steel', hex, p, rot);
  at([l * 0.18, h * 0.5 - r * 1.6, 0], [0, 0, HP]); at([-l * 0.18, h * 0.5 - r * 1.6, 0], [0, 0, HP]);
  at([0, 0, w * 0.5 - r * 1.6], [0, -HP, 0]); at([0, 0, -w * 0.5 + r * 1.6], [0, HP, 0]);
  k.bolts('steel', [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([p, q]) => [p * l * 0.42, h * a * 0.5 - 0.0005, q * w * a * 0.38]), Math.max(0.0018, c * 0.045), 'y');
  if (c > 0.05) k.box('label', l * 0.26, h * 0.16, 0.001, [l * 0.1, -h * 0.12, w * 0.5], null, 0.0002);
  void i;
};

/** Cast gearcase: ribbed housing in two halves on a bolted split line, bearing covers, drain plug. */
const gearcase = (k, l, h, w) => {
  const c = Math.min(h, w) * 0.16;
  k.box('castMg', l * 0.97, h * 0.96, w * 0.86, [0, 0, 0], null, c);
  k.box('castMg', l, h * 0.93, 0.014, [0, 0, 0], null, 0.003);
  const pts = [], n = Math.max(4, Math.round(l / 0.06));
  for (let i = 0; i < n; i++) for (const s of [1, -1]) pts.push([-l * 0.46 + (l * 0.92 * i) / (n - 1), s * h * 0.44, 0.007]);
  k.bolts('steel', pts, 0.0035, 'z');
  for (let i = 0; i < n; i++) for (const s of [1, -1]) k.box('castMg', 0.006, h * 0.94 - 2 * c, w * 0.09, [-l * 0.42 + (l * 0.84 * i) / (n - 1), 0, s * w * 0.455], null, 0.002);
  const m = Math.max(2, Math.round(l / 0.17)), R = Math.min(h * 0.4, (l / m) * 0.36);
  for (let i = 0; i < m; i++) for (const s of [1, -1]) k.at(-l / 2 + (l * (i + 0.5)) / m, 0, s * w * 0.43, [0, -s * HP, 0], () => {
    k.add('castMg', turned([[-0.01, R], [w * 0.05, R], [w * 0.07, R * 0.9], [w * 0.07, R * 0.34], [w * 0.05, R * 0.3], [w * 0.05, 0]]));
    k.boltRing('steel', 8, R * 0.8, w * 0.069, 0.003);
  });
  k.add('steel', turned([[0, 0.012], [0.01, 0.012], [0.01, 0]], 6), [l * 0.3, -h * 0.47, 0.03], [0, 0, -HP]);
};

/** Accessory (pump, metering unit): turned body on a mounting flange with a machined valve block and lines. */
const accessory = (axis) => (k, l, h, w) => facing(k, axis, l, h, w, (L, H, W) => {
  const R = Math.min(H, W) * 0.46;
  k.add('machined', turned([[-L / 2, 0], [-L / 2, R * 0.92], [-L * 0.42, R * 0.92], [-L * 0.42, R * 0.72], [-L * 0.05, R * 0.72], [0, R * 0.82], [L * 0.25, R * 0.82], [L * 0.3, R * 0.6], [L * 0.46, R * 0.55], [L / 2, R * 0.4], [L / 2, 0]]));
  k.boltRing('steel', 8, R * 0.82, -L * 0.42, 0.003);
  k.box('anodised', L * 0.42, H * 0.34, W * 0.5, [L * 0.02, H * 0.32, 0], null, 0.005);
  k.connector([L * 0.1, H * 0.05, W * 0.38], Math.min(0.009, R * 0.2), { rot: [0, -HP, 0], cable: 0 });
  k.box('label', L * 0.2, 0.001, W * 0.25, [L * 0.02, H * 0.492, 0], null, 0.0002);
});

/** AVEL-style ejection launcher beam: channel section, twin pantograph arms folded inside, hooks and sway pads. */
const launcherBeam = (k, l, h, w) => {
  if (l < 1) return hydBlock('machined')(k, l, h, w);
  k.box('missileRack', l, 0.008, w, [0, h / 2 - 0.004, 0], null, 0.002);
  for (const s of [1, -1]) {
    k.box('missileRack', l, h * 0.94, 0.005, [0, 0, s * (w / 2 - 0.0025)], null, 0.001);
    k.box('missileRack', l, 0.006, 0.02, [0, -h / 2 + 0.003, s * (w / 2 - 0.01)], null, 0.001);
  }
  const n = Math.round(l / 0.16);
  for (let i = 0; i < n; i++) k.box('missileRack', 0.006, h * 0.86, w - 0.012, [-l / 2 + (l * (i + 0.5)) / n, 0, 0], null, 0.001);
  for (const s of [1, -1]) {                                                            // ejection arms, each a linked pair on heavy pins
    k.box('machined', l * 0.3, 0.02, 0.016, [s * l * 0.22, -h * 0.12, 0.018], [0, 0, s * 0.12], 0.003);
    k.box('machined', l * 0.3, 0.02, 0.016, [s * l * 0.22, -h * 0.12, -0.018], [0, 0, -s * 0.12], 0.003);
    for (const e of [0.08, 0.36]) k.add('steel', turned([[-w * 0.52, 0], [-w * 0.52, 0.009], [w * 0.52, 0.009], [w * 0.52, 0]]), [s * l * e, -h * 0.1, 0], [0, HP, 0]);
    k.drum('gun', 0.02, l * 0.13, [s * l * 0.42, h * 0.08, 0]);                          // gas / hydraulic accumulator
  }
  const pts = [];
  for (let i = 0; i < 14; i++) for (const s of [1, -1]) pts.push([-l * 0.48 + (l * 0.96 * i) / 13, h / 2, s * w * 0.36]);
  k.bolts('steel', pts, 0.003, 'y');
};

/** One 20 mm round (PGU-28 class, 168 mm overall) along x, nose +x. */
const round20 = () => turned([[-0.084, 0], [-0.084, 0.0148], [-0.0815, 0.0148], [-0.0805, 0.0132], [-0.079, 0.0146], [-0.002, 0.0142], [0.008, 0.0106], [0.018, 0.0104]], 9);
const slug20 = () => turned([[0.018, 0.01], [0.034, 0.0099], [0.06, 0.0072], [0.078, 0.0036], [0.084, 0]], 9);

/** Linear linkless magazine: layers of rounds lying fore and aft between partitions, conveyor strips either side. */
const magazine = (k, l, h, w) => {
  if (w < 1) { k.box('machined', l, h, w, null, null, 0.004); return; }
  const T = 0.004;
  for (const s of [1, -1]) k.box('machined', l, h, T, [0, 0, s * (w / 2 - T / 2)], null, 0.001);
  k.box('machined', l, T, w, [0, -h / 2 + T / 2, 0], null, 0.001);
  for (const s of [1, -1]) for (const y of [0.42, 0, -0.42]) k.box('machined', T, 0.016, w, [s * (l / 2 - T / 2), y * h, 0], null, 0.001);
  for (let i = 1; i < 6; i++) for (const s of [1, -1]) k.box('machined', 0.006, h, 0.012, [s * (l / 2 - 0.004), 0, -w / 2 + (w * i) / 6], null, 0.001);
  const p = 0.0355, rows = Math.floor((h - 0.02) / p), n = Math.floor((w - 0.02) / p), a = round20(), b = slug20();
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
    const pos = [0, -h / 2 + 0.024 + r * p, -((n - 1) * p) / 2 + i * p + (r % 2 ? 0.006 : -0.006)];
    k.add('brass', a, pos); k.add(r === rows - 1 && i % 5 === 0 ? 'red' : 'machined', b, pos);
  }
  for (const x of [0.07, -0.05]) for (let r = 0; r <= rows; r++) k.box('black', 0.012, 0.004, w - 0.02, [x, -h / 2 + 0.0065 + r * p, 0], null, 0.0008);
};

const fitting = (k, l, h, w) => {
  const c = Math.min(l, h, w);
  k.box('machined', l, h, w, null, null, c * 0.14);
  if (c > 0.025) { const ax = h <= Math.min(l, w) ? 'y' : w <= l ? 'z' : 'x'; const P = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => (ax === 'y' ? [a * l * 0.34, h / 2 - 0.0005, b * w * 0.34] : ax === 'z' ? [a * l * 0.34, b * h * 0.34, w / 2 - 0.0005] : [l / 2 - 0.0005, a * h * 0.34, b * w * 0.34])); k.bolts('steel', P, Math.min(0.006, c * 0.07), ax); }
};
const dispenser = (k, l, h, w) => facing(k, 'z', l, h, w, (L, H, W) => {
  k.box('boxLight', L, H, W, null, null, 0.004);
  const nx = 8, ny = 5;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (const s of [1, -1]) k.box('black', 0.002, (H * 0.86) / ny - 0.003, (W * 0.9) / nx - 0.003, [s * L / 2, -H * 0.43 + (H * 0.86 * (j + 0.5)) / ny, -W * 0.45 + (W * 0.9 * (i + 0.5)) / nx], null, 0.0006);
});

// ------------------------------------------------------------------ drums (low end r0, high end r1, length l along x)
/** Axial-piston pump: mounting flange, ribbed barrel, port block with two unions, compensator. */
const pump = (k, r0, r1, l) => {
  const R = Math.max(r0, r1), L = l / 2;
  k.add('machined', turned([[-L, 0], [-L, R], [-L + 0.012, R], [-L + 0.012, R * 0.8], [-L * 0.3, R * 0.8], [-L * 0.2, R * 0.94], [L * 0.45, R * 0.94], [L * 0.55, R * 0.78], [L, R * 0.7], [L, 0]]));
  k.boltRing('steel', 6, R * 0.88, -L + 0.012, R * 0.06);
  for (let i = 0; i < 5; i++) k.add('machined', turned([[-0.0025, R * 0.9], [-0.0025, R], [0.0025, R], [0.0025, R * 0.9]]), [-L * 0.1 + i * L * 0.11, 0, 0]);
  k.box('anodised', l * 0.3, R * 0.75, R * 1.05, [L * 0.72, R * 0.62, 0], null, R * 0.12);
  for (const z of [0.3, -0.3]) k.add('steel', turned([[0, R * 0.26], [R * 0.22, R * 0.26], [R * 0.26, R * 0.2], [R * 0.5, R * 0.2], [R * 0.5, 0]], 6), [L * 0.72, R * 0.98, z * R], [0, 0, HP]);
};
/** Oil-cooled generator: finned stator housing, end bells, terminal block under its cover, oil unions. */
const generator = (k, r0, r1, l) => {
  const R = Math.max(r0, r1), L = l / 2;
  k.add('castMg', turned([[-L, 0], [-L, R * 0.55], [-L * 0.9, R * 0.62], [-L * 0.72, R * 0.9], [-L * 0.62, R * 0.93], [L * 0.66, R * 0.93], [L * 0.76, R * 0.98], [L, R * 0.98], [L, 0]]));
  for (let i = 0; i < 11; i++) k.add('castMg', turned([[-0.0018, R * 0.9], [-0.0018, R], [0.0018, R], [0.0018, R * 0.9]]), [-L * 0.55 + (i * L * 1.12) / 10, 0, 0]);
  k.boltRing('steel', 12, R * 0.9, L * 0.76, 0.0032, -1); k.boltRing('steel', 6, R * 0.42, -L, 0.003, -1);
  k.box('black', l * 0.34, R * 0.42, R * 0.9, [-L * 0.1, R * 1.02, 0], null, 0.006);
  for (const z of [-0.26, 0, 0.26]) { k.bolts('copper', [[-L * 0.1, R * 1.23, z * R]], 0.0045, 'y'); k.tube('wireOrange', [[-L * 0.1, R * 1.25, z * R], [-L * 0.3, R * 1.32, z * R], [-L * 0.75, R * 1.24, z * R * 0.8]], 0.0065, 8); }
  for (const z of [1, -1]) k.connector([L * 0.35, -R * 0.55, z * R * 0.75], 0.007, { rot: [0, -z * HP, 0], cable: 0 });
  k.box('label', l * 0.22, 0.001, R * 0.6, [L * 0.42, R * 1.002, 0], null, 0.0002);
  // end bell: bearing cap, radial ribs, perimeter screws, oil-cooling ports
  k.at(L, 0, 0, () => {
    k.add('machined', turned([[-0.002, R * 0.3], [0.008, R * 0.3], [0.01, R * 0.26], [0.01, R * 0.1], [0.006, R * 0.08], [0.006, 0]])); k.boltRing('steel', 6, R * 0.22, 0.0095, 0.0026);
    for (let i = 0; i < 10; i++) k.at(0, 0, 0, [(i / 10) * Math.PI * 2, 0, 0], () => k.box('castMg', 0.01, R * 0.56, 0.005, [0.003, R * 0.58, 0], null, 0.001));
    k.add('castMg', turned([[-0.002, R * 0.86], [0.006, R * 0.86], [0.006, R * 0.97], [-0.002, R * 0.97]])); k.boltRing('steel', 14, R * 0.915, 0.0055, 0.0028);
    for (const z of [0.5, -0.5]) k.add('steel', turned([[0, R * 0.1], [0.012, R * 0.1], [0.012, R * 0.13], [0.022, R * 0.13], [0.022, 0]], 6), [0, -R * 0.42, z * R]);
  });
};
/** Accumulator / gas bottle: domed ends, girth weld, saddle clamps, charging valve and gauge. */
const bottleUnit = (metal) => (k, r0, r1, l) => {
  const R = Math.max(r0, r1);
  k.add(metal, bottle(R * 0.97, l, 0.62));
  for (const x of [-0.24, 0.24]) { k.add('machined', turned([[-0.007, R * 0.965], [-0.007, R], [0.007, R], [0.007, R * 0.965]]), [x * l, 0, 0]); k.box('machined', 0.016, R * 0.5, R * 0.36, [x * l, -R * 0.92, 0], null, 0.003); }
  k.add('machined', turned([[-0.0012, R * 0.96], [0, R * 0.985], [0.0012, R * 0.96]]));
  k.add('steel', turned([[0, R * 0.22], [R * 0.2, R * 0.22], [R * 0.24, R * 0.15], [R * 0.5, R * 0.15], [R * 0.5, 0]], 6), [l / 2 - R * 0.1, 0, 0]);
};
/** Air-cycle or cooling turbomachine: compressor and turbine volutes either side of a bearing housing. */
const turboMachine = (k, r0, r1, l) => {
  const R = Math.max(r0, r1), L = l / 2;
  if (l < R * 1.2) { k.drum('machined', R, l); k.boltRing('steel', 8, R * 0.8, L, 0.003); return; }
  for (const [x, a, dir] of [[-L * 0.55, R, -1], [L * 0.55, R * 0.94, 1]]) {
    k.add('castMg', turned([[-L * 0.2, 0.3 * a], [-L * 0.2, a * 0.78], [-L * 0.12, a * 0.94], [0, a], [L * 0.12, a * 0.94], [L * 0.2, a * 0.78], [L * 0.2, 0.3 * a]]), [x, 0, 0]);
    k.add('machined', turned(dir > 0 ? [[0, a * 0.5], [L * 0.24, a * 0.42], [L * 0.24, a * 0.36], [0, a * 0.3]] : [[-L * 0.24, a * 0.36], [-L * 0.24, a * 0.42], [0, a * 0.5]]), [x + dir * L * 0.2, 0, 0]);
    k.boltRing('steel', 12, a * 0.86, x - dir * L * 0.12, 0.0026, -dir);
    k.at(x, 0, 0, () => k.add('castMg', turned([[0, a * 0.3], [a * 0.75, a * 0.27], [a * 0.75, a * 0.34], [a * 0.85, a * 0.34], [a * 0.85, a * 0.22], [0, a * 0.22]]), [0, a * 0.2, a * 0.66], [0, 0, HP]));
  }
  k.add('machined', turned([[-L * 0.36, R * 0.42], [-L * 0.36, R * 0.55], [-L * 0.2, R * 0.46], [L * 0.2, R * 0.46], [L * 0.36, R * 0.55], [L * 0.36, R * 0.42]]));
  for (let i = 0; i < 4; i++) k.add('machined', turned([[-0.002, R * 0.44], [-0.002, R * 0.53], [0.002, R * 0.53], [0.002, R * 0.44]]), [-L * 0.12 + i * L * 0.08, 0, 0]);
  k.connector([0, R * 0.44, 0], 0.007, { rot: [0, 0, HP], cable: 0 });
};
/** Air-turbine starter: inlet scroll, containment ring, exhaust, quick-attach clamp. */
const starter = (k, r0, r1, l) => {
  const R = Math.max(r0, r1), L = l / 2;
  if (R < 0.045) { k.drum('machined', R, l); return; }
  k.add('machined', turned([[-L, 0], [-L, R * 0.8], [-L * 0.8, R * 0.8], [-L * 0.75, R * 0.62], [-L * 0.3, R * 0.7], [-L * 0.2, R], [L * 0.25, R], [L * 0.4, R * 0.85], [L, R * 0.8], [L, R * 0.66], [L * 0.6, R * 0.5], [L * 0.6, 0]]));
  k.boltRing('steel', 10, R * 0.72, -L * 0.8, 0.003);
  for (const x of [-0.1, 0.12]) k.add('steel', turned([[-0.004, R * 0.98], [-0.004, R * 1.04], [0.004, R * 1.04], [0.004, R * 0.98]]), [L * x, 0, 0]);
};
/** Accessory drive pad: machined ring with its studs. */
const pad = (k, r0, r1, l) => { const R = Math.max(r0, r1); k.add('machined', turned([[-l / 2, 0], [-l / 2, R], [l / 2, R], [l / 2, R * 0.55], [l * 0.3, R * 0.55], [l * 0.3, 0]])); k.boltRing('steel', 6, R * 0.78, l / 2, R * 0.05); k.boltRing('steel', 6, R * 0.78, -l / 2, R * 0.05, -1); };

const ROUND = [
  [/^Generator/, generator],
  [/^Hydraulic pumps/, (k, a, b, l) => k.at(0, 0, 0, [0, Math.PI, 0], () => pump(k, a, b, l))],         // (their flange forward, on the AMAD)
  [/^PAO pump/, (k, a, b, l, i) => (l > Math.max(a, b) * 1.4 ? pump : pad)(k, a, b, l, i)],
  [/^(Hydraulic accumulators|Brake & emergency)/, bottleUnit('anodised')],
  [/^Automatic backup/, gasBottle('oxygen')],
  [/^Hydraulic reservoir/, reservoir],
  [/^(?!Nose gear|Main gear|Canopy|Nozzle).*actuators?( \(|$)/, servo],
  [/^M61A2 hydraulic/, pump],
  [/^(Leading-edge flap drive|Main gear door actuator)/, rotary],
  [/^(Stored-energy|Engine-bay fire ext)/, bottleUnit('orange')],
  [/^(Air-cycle|Vapour-cycle)/, turboMachine],
  [/^Airframe-mounted accessory/, starter],
  [/^(F119 accessory gearbox|Power take-off)/, pad],
  [/^(Fuel transfer pumps|Feed-tank boost|SES air)/, pump],
];

/** [part-name pattern, recipe] — first match wins; null leaves a part's blocks alone. */
const RECIPES = [
  [/(bulkhead|frames|longerons|spars|ribs|boom|torque box|centre divider)/, null],
  [/^(Radar bulkhead|Nose wheel|Main wheel|Main weapons bay|Head-up|AN\/ALR-94 EW|GPS antenna|TACAN|Formation|Taxi|Inlet bleed plenum)/, null],
  [/^Common integrated processor/, cardRack],
  [/^Forward avionics racks/, null],
  [/^CNI suite/, unit('x', { conns: 5, handles: 1, fins: 'top' })],
  [/^Intra-flight/, unit('x', { conns: 4 })],
  [/^Inertial navigation/, unit('-x', { conns: 3, fins: 'top' })],
  [/^AN\/ALR-94 receiver/, unit('-x', { conns: 5, handles: 0 })],
  [/^Vehicle management/, unit('x', { conns: 3 })],
  [/^APG-77 receiver/, unit('-x', { conns: 6, handles: 0, fins: 'sides' })],
  [/^(OBOGS|SES air)/, unit('x', { conns: 2, fins: 'top', body: 'boxLight' })],
  [/^Converter-regulators/, unit('x', { conns: 3, fins: 'top', body: 'boxLight', face: 'box' })],
  [/^(Aft|Forward) power distribution/, (k, l, h, w, i, b) => powerCentre(b.min.z > 0 ? '-z' : 'z')(k, l, h, w)],
  [/^Battery/, (k, l, h, w) => (h < 0.02 ? fitting(k, l, h, w) : unit('x', { conns: 2, fins: h > 0.14 ? null : 'top', body: h > 0.14 ? 'red' : 'boxLight', face: 'boxLight' })(k, l, h, w))],
  [/^(Generator|Stored-energy|Stores management|M61A2 hydraulic)/, (k, l, h, w, i) => (l > 0.25 ? unit('x', { conns: 6, fins: 'top' })(k, l, h, w) : hydBlock()(k, l, h, w, i))],
  [/^ECS heat/, heatExchanger('machined')],
  [/^Fuel–PAO heat/, heatExchanger('castMg', 'pao')],
  [/^Air-cooled fuel cooler/, (k, l, h, w) => (l > 0.2 ? heatExchanger('machined')(k, l, h, w) : k.box('machined', l, h, w, null, null, 0.001))],
  [/^Vapour-cycle/, (k, l, h, w) => (l > 0.25 ? heatExchanger('machined', 'copper')(k, l, h, w) : accessory('x')(k, l, h, w))],
  [/^(F119 accessory gearbox|Airframe-mounted accessory)/, (k, l, h, w) => (l > 0.2 ? gearcase(k, l, h, w) : fitting(k, l, h, w))],
  [/^Engine fuel pump/, accessory('x')],
  [/^(Oil tank|Ignition)/, unit('x', { conns: 2, handles: 0, fins: 'top', body: 'boxLight' })],
  [/^Auxiliary power unit/, gearcase],
  [/^Linear linkless/, magazine],
  [/^LAU-142/, launcherBeam],
  [/^LAU-141\/A trapeze launcher/, launcherBeam],
  [/^Countermeasure dispenser/, dispenser],
  [/(gear beam|root attach fittings|hardpoints|Engine mounts|safing panel|service panel|refuelling adapter|canopy switch|weight-on-wheels|drag brace|side brace|uplock|jettison)/, fitting],
  [/./, hydBlock()],
];

/** Parts some of whose lofts are wound inward (mirrored grids and sweeps that run aft). */
const INSIDE_OUT = /^(Pilot|Auxiliary power unit|Wing tank A-2|Engine mounts|Main gear (strut |inboard )?door|Nose gear doors|Air-refuelling lights|Air-data|Aft fuselage upper|F-1|Centre fuselage|A-[13])/;

/** Rebuild every boxed unit of the finished aircraft. Returns how many blocks were replaced. */
export function refitAll(parts) {
  let n = 0;
  for (const p of parts) {
    if (INSIDE_OUT.test(p.name)) rightSideOut(p, { open: /^(Wing tank|Auxiliary power)/.test(p.name) });
    if (p.userData.part.skin) continue;
    const r = RECIPES.find(([re]) => re.test(p.name));
    const d = ROUND.find(([re]) => re.test(p.name));
    if ((r && r[1]) || d) n += refit(p, F, r && r[1], { round: d && d[1] });
  }
  return n;
}
