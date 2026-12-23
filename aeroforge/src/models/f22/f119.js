// The Pratt & Whitney F119-PW-100, module by module, in its own frame: x is the aircraft's x (stations through
// EM), y and z from the engine's axis. Public description: twin-spool, counter-rotating; three-stage fan and
// six-stage compressor of integrally bladed rotors (blades linear-friction welded to their discs), annular
// Floatwall combustor of panels hung on a cooled shell, single-stage high- and low-pressure turbines, augmentor
// fuelled through thick curved vanes. Blade counts and internal proportions are representative.
//
// Both engines use the same geometry: each builder's result is cached and cloned.

import * as THREE from 'three';
import { Kit, turned, turnedArc, ring, airfoil, around, drum, tubeXYZ, bolt } from '../../engine/kit.js';
import { F } from './materials.js';
import * as FR from './frame.js';

const { X, EM, lerp } = FR;
const E = FR.F119;
const q = (s) => X(EM(s));                       // aircraft x of a station in the engine's own (old) numbering
const cache = new Map();
const module = (key, fn) => () => {
  if (!cache.has(key)) { const k = new Kit(F); fn(k); cache.set(key, k.meshes()); }
  return cache.get(key).map((m) => m.clone());
};
const TAU = Math.PI * 2;

/** Blade from hub to tip: chords, staggers (deg from the axis), camber and thickness blended over n sections. */
const blade = ({ r0, r1, c0, c1, a0, a1, m0 = 0.09, m1 = 0.03, t0 = 0.09, t1 = 0.035, n = 4, nc = 8, dir = 1, sweep = 0 }) => airfoil(
  Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return { r: lerp(r0, r1, u), chord: lerp(c0, c1, u), stagger: Math.PI - dir * lerp(a0, a1, u) * FR.DEG, camber: dir * lerp(m0, m1, u), thick: lerp(t0, t1, u), dx: sweep * u * u }; }), nc);

/** Rotor disc: bore, thin web and rim, from x − w/2 to x + w/2 at the rim. */
const disc = (x, rBore, rRim, w, web = 0.012) => turned([[x - w * 0.4, rBore], [x - w * 0.4, rBore + 0.022], [x - web / 2, rBore + 0.045], [x - web / 2, rRim - 0.03], [x - w / 2, rRim - 0.012], [x - w / 2, rRim], [x + w / 2, rRim], [x + w / 2, rRim - 0.012], [x + web / 2, rRim - 0.03], [x + web / 2, rBore + 0.045], [x + w * 0.4, rBore + 0.022], [x + w * 0.4, rBore], [x - w * 0.4, rBore]], 72);

/** Stator row: vanes between an inner shroud ring and an outer shroud on the case. */
function stators(k, key, { x, count, r0, r1, chord, a = 18, dir = -1, band = 0.045, camber = 0.08, thick = 0.08, nc = 6 }) {
  k.add(key, around(blade({ r0, r1, c0: chord, c1: chord, a0: a, a1: a + 6, m0: camber, m1: camber, t0: thick, t1: thick, n: 2, nc, dir }), count, x));
  k.add(key, ring(r0 + 0.002, r0 - 0.007, band * 0.8, 72), [x, 0, 0]);
  k.add('tiDull', turned([[-band / 2, r1 - 0.002], [-band / 2, r1 + 0.012], [-band / 2 + 0.006, r1 + 0.012], [-band / 2 + 0.006, r1 + 0.006], [band / 2 - 0.006, r1 + 0.006], [band / 2 - 0.006, r1 + 0.012], [band / 2, r1 + 0.012], [band / 2, r1 - 0.002], [-band / 2, r1 - 0.002]], 96), [x, 0, 0]);
}

const FAN = [
  { s: 13.5, n: 20, hub: 0.186, tip: 0.468, c0: 0.15, c1: 0.185, a0: 20, a1: 58 },
  { s: 13.72, n: 28, hub: 0.206, tip: 0.446, c0: 0.105, c1: 0.125, a0: 24, a1: 55 },
  { s: 13.92, n: 36, hub: 0.222, tip: 0.424, c0: 0.085, c1: 0.1, a0: 26, a1: 52 },
];
export const fan = module('fan', (k) => {
  for (const f of FAN) {
    k.add('blade', around(blade({ r0: f.hub - 0.004, r1: f.tip, c0: f.c0, c1: f.c1, a0: f.a0, a1: f.a1, n: 6, nc: 10, m0: 0.1, m1: 0.015, sweep: -0.012 }), f.n, q(f.s)));
    k.add('blade', disc(q(f.s), 0.085, f.hub, f.c0 * 0.96, 0.016));
  }
  // drum arms join the discs; a bolted ring carries the spool to the shaft
  for (const [a, b] of [[0, 1], [1, 2]]) { const A = FAN[a], B = FAN[b], xa = q(A.s) - A.c0 * 0.47, xb = q(B.s) + B.c0 * 0.47, r = Math.min(A.hub, B.hub) - 0.012; k.add('tiDull', turned([[xb, r - 0.008], [xb, r], [xa, r], [xa, r - 0.008], [xb, r - 0.008]], 72)); for (const u of [0.35, 0.5, 0.65]) k.add('tiDull', ring(r + 0.006, r - 0.002, 0.004, 72), [lerp(xa, xb, u), 0, 0]); }
  k.boltRing('steel', 16, 0.11, q(13.5) + 0.05, 0.005);
  // spinner cone, ahead of the first rotor
  k.add('tiDull', turned([[q(13.45), 0.176], [q(13.4), 0.17], [q(13.32), 0.15], [q(13.24), 0.112], [q(13.17), 0.066], [q(13.13), 0.026], [q(13.12), 0]], 72));
  stators(k, 'blade', { x: q(13.625), count: 38, r0: 0.2, r1: 0.466, chord: 0.062 });
  stators(k, 'blade', { x: q(13.825), count: 44, r0: 0.217, r1: 0.444, chord: 0.056 });
  stators(k, 'blade', { x: q(14.02), count: 50, r0: 0.228, r1: 0.422, chord: 0.06, a: 10 });
});

export const igv = module('igv', (k) => {
  const x = q(13.36), n = 22, R = 0.482;
  k.add('blade', around(blade({ r0: 0.165, r1: R - 0.004, c0: 0.06, c1: 0.078, a0: 4, a1: 4, m0: 0.03, m1: 0.05, t0: 0.12, t1: 0.1, n: 3, nc: 8 }), n, x));
  k.add('tiDull', turned([[x - 0.055, R - 0.003], [x - 0.055, R + 0.012], [x + 0.055, R + 0.012], [x + 0.055, R - 0.003], [x - 0.055, R - 0.003]], 96));
  k.add('tiDull', ring(0.168, 0.158, 0.09, 72), [x, 0, 0]);
  // each vane's spindle, lever arm and pin, all turned together by the unison ring
  const spin = new Kit(F);
  spin.drum('steel', 0.009, 0.036, [0, R + 0.024, 0], [0, 0, Math.PI / 2]);
  spin.box('steel', 0.055, 0.004, 0.011, [-0.024, R + 0.044, 0.004], [0, 0.18, 0], 0.001);
  spin.add('steel', bolt(0.0035), [0, R + 0.045, 0]);
  spin.drum('steel', 0.004, 0.02, [-0.048, R + 0.042, 0.009], [0, 0, Math.PI / 2]);
  for (const m of spin.meshes()) k.add('steel', around(m.geometry, n, x));
  k.add('machined', ring(R + 0.046, R + 0.032, 0.014, 96), [x - 0.05, 0, 0]);
  // hydraulic actuator and bellcrank under the case
  k.at(q(13.5), -0.545, 0.12, () => { k.drum('machined', 0.024, 0.15); k.drum('steel', 0.009, 0.1, [0.11, 0, 0]); k.box('machined', 0.03, 0.04, 0.034, [-0.075, 0, 0], null, 0.005); k.connector([-0.09, 0, 0], 0.008, { rot: [0, Math.PI, 0], cable: 0.01 }); });
});

/** One half of the outer case (sgn +1 upper, −1 lower), split on the horizontal joint, with the compressor's. */
export const caseHalf = (sgn) => module(`case${sgn}`, (k) => {
  const a = sgn > 0 ? -Math.PI / 2 : Math.PI / 2, b = a + Math.PI, seg = 48, C = E.rCase;
  const shell = (key, x0, x1, r0, r1, t) => k.add(key, turnedArc([[x0, r0], [x0, r0 - t], [x1, r1 - t], [x1, r1]], a, b, seg));
  shell('tiDull', q(14.15), q(13.38), C, C, 0.005);
  shell('tiDull', q(15.62), q(14.15), C - 0.01, C, 0.005);
  // machined ribs, bolted flanges, and the axial split flange with its own bolts
  for (const [s, h, w, bolts] of [[13.385, 0.022, 0.014, 40], [14.15, 0.024, 0.018, 44], [14.17, 0.024, 0.01, 0], [15.61, 0.024, 0.016, 44], [13.6, 0.009, 0.006, 0], [13.78, 0.009, 0.006, 0], [13.96, 0.009, 0.006, 0], [14.5, 0.009, 0.006, 0], [14.85, 0.009, 0.006, 0], [15.2, 0.012, 0.008, 0]]) {
    const x = q(s), r = s > 14.2 ? C - 0.004 : C;
    k.add('tiDull', turnedArc([[x - w / 2, r - 0.003], [x + w / 2, r - 0.003], [x + w / 2, r + h], [x - w / 2, r + h]], a, b, seg));
    if (bolts) { const pts = []; for (let i = 0; i < bolts / 2; i++) { const t = a + (Math.PI * (i + 0.5)) / (bolts / 2); pts.push([x + w / 2, (r + h * 0.55) * Math.cos(t), (r + h * 0.55) * Math.sin(t)]); } k.bolts('steel', pts, 0.0038, 'x'); }
  }
  for (const s of [1, -1]) {
    for (const [s0, s1] of [[13.42, 14.12], [14.2, 15.58]]) {
      const L = q(s0) - q(s1), xm = (q(s0) + q(s1)) / 2;
      k.box('tiDull', L, 0.009, 0.026, [xm, sgn * 0.0047, s * (C + 0.01)], null, 0.001);
      const n = Math.round(L / 0.055), pts = [];
      for (let i = 0; i < n; i++) pts.push([xm - L / 2 + (L * (i + 0.5)) / n, sgn * 0.009, s * (C + 0.013)]);
      k.bolts('steel', pts, 0.0035, sgn > 0 ? 'y' : '-y');
    }
  }
  // borescope and bleed bosses
  const boss = (s, t, r = 0.02) => { const x = q(s), R = C - 0.004; k.at(x, R * Math.cos(t), R * Math.sin(t), [t, 0, 0], () => { k.drum('machined', r, 0.022, [0, 0.006, 0], [0, 0, Math.PI / 2]); k.bolts('steel', [[r * 0.6, 0.016, 0], [-r * 0.6, 0.016, 0], [0, 0.016, r * 0.6], [0, 0.016, -r * 0.6]], 0.0022); }); };
  for (const [s, t] of [[13.68, 0.5], [13.88, 0.75], [14.35, 0.55], [14.7, 0.9], [15.05, 0.4], [15.3, 1.1]]) for (const m of [1, -1]) boss(s, sgn > 0 ? m * t : Math.PI + m * t);
  // compressor case half with its stiffened skin, and the inner wall of the bypass duct behind it
  const cc = [[14.13, 0.324], [14.3, 0.318], [14.5, 0.303], [14.66, 0.289], [14.84, 0.276]];
  for (let i = 0; i < cc.length - 1; i++) shell('tiDull', q(cc[i + 1][0]), q(cc[i][0]), cc[i + 1][1], cc[i][1], 0.005);
  for (const [s, r] of cc) { const x = q(s); k.add('tiDull', turnedArc([[x - 0.005, r - 0.004], [x + 0.005, r - 0.004], [x + 0.005, r + 0.014], [x - 0.005, r + 0.014]], a, b, seg)); }
  shell('hot', q(15.62), q(14.86), 0.402, 0.372, 0.004);
  for (const s of [14.95, 15.1, 15.25, 15.4, 15.55]) { const x = q(s), r = lerp(0.373, 0.4, (s - 14.86) / 0.76); k.add('hot', turnedArc([[x - 0.004, r - 0.002], [x + 0.004, r - 0.002], [x + 0.004, r + 0.007], [x - 0.004, r + 0.007]], a, b, seg)); }
  // fan-frame struts across the bypass stream
  for (let i = 0; i < 4; i++) { const t = a + (Math.PI * (i + 0.5)) / 4; k.add('tiDull', blade({ r0: 0.32, r1: C - 0.004, c0: 0.13, c1: 0.13, a0: 0, a1: 0, m0: 0, m1: 0, t0: 0.16, t1: 0.16, n: 2 }), [q(14.19), 0, 0], [t, 0, 0]); }
  if (sgn < 0) {
    // the F119 keeps its plumbing on the underside, one layer deep, so any unit comes off without moving another
    const run = (t, r, s0, s1, key, jog = 0) => { const p = []; for (let i = 0; i <= 6; i++) { const u = i / 6, tt = Math.PI + t + jog * Math.sin(u * Math.PI * 2) * 0.04, R = C + 0.022 + r; p.push([lerp(q(s0), q(s1), u), R * Math.cos(tt), R * Math.sin(tt)]); } k.tube(key, p, r, 10); };
    run(0.34, 0.012, 13.6, 15.5, 'pipe', 1); run(0.42, 0.008, 13.6, 15.5, 'pipe', 1); run(0.49, 0.008, 13.9, 15.2, 'steel', -1); run(-0.36, 0.014, 13.7, 15.55, 'pipe', 1); run(-0.45, 0.007, 13.5, 15.4, 'copper'); run(-0.51, 0.007, 13.5, 15.4, 'pipe'); run(0.7, 0.009, 13.45, 15.5, 'harness'); run(-0.72, 0.01, 13.45, 15.5, 'harness');
    for (const s of [13.72, 14.0, 14.34, 14.68, 15.02, 15.36]) for (const m of [1, -1]) k.at(q(s), 0, 0, [Math.PI + m * 0.43, 0, 0], () => { k.box('machined', 0.014, 0.004, 0.2, [0, C + 0.012, 0], null, 0.001); k.bolts('steel', [[0, C + 0.014, 0.085], [0, C + 0.014, -0.085]], 0.003); });
  }
});

export const hpc = module('hpc', (k) => {
  for (let i = 0; i < 6; i++) {
    const s = 14.2 + i * 0.1, x = q(s), u = i / 5, tip = lerp(0.303, 0.25, u), hub = lerp(0.2, 0.216, u);
    k.add(i < 3 ? 'blade' : 'bladeHot', around(blade({ r0: hub - 0.003, r1: tip, c0: 0.052, c1: 0.054, a0: 30, a1: 54, m0: 0.07, m1: 0.03, t0: 0.08, t1: 0.045, n: 3, nc: 6, dir: -1 }), 34 + i * 6, x));
    k.add(i < 3 ? 'blade' : 'bladeHot', disc(x, 0.13, hub, 0.05, 0.008));
    if (i < 5) k.add('tiDull', turned([[x - 0.077, hub - 0.012], [x - 0.077, hub - 0.004], [x - 0.023, hub - 0.004], [x - 0.023, hub - 0.012], [x - 0.077, hub - 0.012]], 72));
    if (i < 5) stators(k, 'blade', { x: x - 0.05, count: 44 + i * 8, r0: hub + 0.006, r1: tip - 0.004, chord: 0.03, a: 24, dir: 1, band: 0.034, nc: 4 });
  }
  k.boltRing('steel', 20, 0.15, q(14.2) + 0.022, 0.004);
  // exit guide vanes into the diffuser
  stators(k, 'bladeHot', { x: q(14.77), count: 70, r0: 0.22, r1: 0.246, chord: 0.036, a: 6, dir: 1, nc: 4 });
});

export const shafts = module('shafts', (k) => {
  const axial = (p) => turned(p.map(([s, r]) => [q(s), r]).reverse(), 48);
  // low-pressure shaft, fan hub to turbine, splined at both ends
  k.add('steel', axial([[13.45, 0], [13.45, 0.062], [13.62, 0.062], [13.66, 0.05], [15.35, 0.05], [15.4, 0.066], [15.6, 0.066], [15.6, 0]]));
  for (const s of [13.53, 15.5]) for (let i = 0; i < 30; i++) { const t = (i / 30) * TAU, r = s < 14 ? 0.064 : 0.068; k.add('steel', new THREE.BoxGeometry(0.11, 0.006, 0.005), [q(s), r * Math.cos(t), r * Math.sin(t)], [t, 0, 0]); }
  // high-pressure shaft: stub ahead of the compressor, cone and drum back to the turbine disc
  k.add('gun', axial([[14.14, 0.085], [14.14, 0.1], [14.22, 0.1], [14.26, 0.128], [14.3, 0.128], [14.3, 0.116], [14.24, 0.085], [14.14, 0.085]]));
  k.add('gun', axial([[14.72, 0.125], [14.72, 0.14], [14.78, 0.14], [14.84, 0.118], [15.22, 0.118], [15.27, 0.14], [15.3, 0.14], [15.3, 0.108], [14.82, 0.108], [14.76, 0.125], [14.72, 0.125]]));
  // five bearings: thrust balls take the spools' axial load, rollers let them grow
  for (const [s, r, ball, n] of [[13.5, 0.082, 1, 16], [14.13, 0.088, 0, 20], [14.18, 0.118, 1, 20], [15.36, 0.106, 0, 24], [15.57, 0.086, 0, 20]]) {
    const x = q(s), b = 0.0115;
    k.add('machined', ring(r - b * 0.45, r - b * 1.5, 0.034, 48), [x, 0, 0]);
    k.add('machined', ring(r + b * 1.7, r + b * 0.55, 0.034, 48), [x, 0, 0]);
    for (let i = 0; i < n; i++) { const t = (i / n) * TAU, p = [x, r * Math.cos(t), r * Math.sin(t)]; k.add('steel', ball ? new THREE.SphereGeometry(b, 12, 8) : drum(b * 0.8, 0.024), p); }
    for (const e of [1, -1]) k.add('brass', ring(r + b * 0.35, r - b * 0.35, 0.003, 48), [x + e * 0.0135, 0, 0]);
    k.add('castMg', turned([[-0.028, r + b * 1.7], [-0.028, r + b * 1.7 + 0.03], [-0.02, r + b * 1.7 + 0.03], [-0.014, r + b * 1.7 + 0.008], [0.022, r + b * 1.7 + 0.008], [0.022, r + b * 1.7], [-0.028, r + b * 1.7]], 48), [x, 0, 0]);
    k.boltRing('steel', 12, r + b * 1.7 + 0.02, x - 0.02, 0.0028);
    // oil supply jet and scavenge line
    k.tube('pipe', [[x, -(r + 0.03), 0.01], [x + 0.004, -(r + 0.07), 0.014], [x + 0.03, -(r + 0.09), 0.02]], 0.004, 8);
  }
});

export const combustor = module('combustor', (k) => {
  const xF = q(14.86), xA = q(15.2);
  // shells, and the Floatwall panels hung inside them, each free to grow on its own studs
  const wall = (key, r0, r1, t) => k.add(key, turned([[xA, r1 - t], [xA, r1], [xF - 0.03, r0], [xF - 0.03, r0 - t], [xA, r1 - t]], 96));
  wall('inconel', 0.334, 0.34, 0.003); wall('inconel', 0.215, 0.209, 0.003);
  const rows = 5, n = 24;
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (r % 2 ? TAU / n / 2 : 0) + 0.006, b = a + TAU / n - 0.012, x0 = lerp(xF - 0.034, xA + 0.002, r / rows) - 0.002, x1 = lerp(xF - 0.034, xA + 0.002, (r + 1) / rows) + 0.002;
    k.add('ceramic', turnedArc([[x1, 0.3275], [x0, 0.3275], [x0, 0.3215], [x1, 0.3215]], a, b, 3));
    k.add('ceramic', turnedArc([[x1, 0.2235], [x0, 0.2235], [x0, 0.2175], [x1, 0.2175]], a, b, 3));
    if (r % 2 === 0) { const t = (a + b) / 2, x = (x0 + x1) / 2; for (const [R, up] of [[0.3385, 1], [0.2105, -1]]) k.at(x, R * Math.cos(t), R * Math.sin(t), [t, 0, 0], () => { k.add('steel', new THREE.CylinderGeometry(0.003, 0.003, 0.009, 6), [0.014, up * 0.004, 0]); k.add('black', new THREE.CylinderGeometry(0.0062, 0.0062, 0.004, 12), [-0.012, up * 0.0012, 0]); }); }
  }
  // dome with its swirlers
  k.add('inconel', turned([[xF - 0.03, 0.216], [xF, 0.232], [xF + 0.004, 0.275], [xF, 0.318], [xF - 0.03, 0.334], [xF - 0.033, 0.334], [xF - 0.004, 0.316], [xF, 0.275], [xF - 0.004, 0.234], [xF - 0.033, 0.216], [xF - 0.03, 0.216]].reverse(), 96));
  const N = 20;
  for (let i = 0; i < N; i++) k.at(0, 0, 0, [(i / N) * TAU, 0, 0], () => {
    k.add('hot', turned([[-0.012, 0.02], [-0.004, 0.027], [0.016, 0.027], [0.016, 0.021], [0.0, 0.017], [-0.012, 0.02]], 20), [xF, 0.275, 0]);
    for (let j = 0; j < 8; j++) k.add('hot', new THREE.BoxGeometry(0.012, 0.011, 0.002), [xF + 0.006, 0.275 + 0.016 * Math.cos((j / 8) * TAU), 0.016 * Math.sin((j / 8) * TAU)], [(j / 8) * TAU + 0.6, 0, 0]);
    // fuel nozzle: stem in from the case, bent to feed the swirler from the front
    k.add('brass', tubeXYZ([[xF + 0.012, 0.275, 0], [xF + 0.042, 0.279, 0], [xF + 0.052, 0.3, 0], [xF + 0.052, 0.352, 0]], 0.007, 10, 0.1));
    k.box('machined', 0.03, 0.009, 0.03, [xF + 0.052, 0.352, 0], null, 0.002);
    k.bolts('steel', [[xF + 0.062, 0.3565, 0.01], [xF + 0.042, 0.3565, -0.01]], 0.0022);
    k.add('pipe', tubeXYZ([[xF + 0.052, 0.356, 0], [xF + 0.052, 0.366, 0.004], [xF + 0.052, 0.3685, 0.02]], 0.004, 8));
  });
  k.add('pipe', new THREE.TorusGeometry(0.3685, 0.0065, 10, 96).rotateY(Math.PI / 2), [xF + 0.052, 0, 0]);
});

/** Turbine stage: cooled vanes between their end walls, disc with fir-tree rim, bladed ring with platforms. */
function turbine(k, { vane, rotor, dir }) {
  const V = vane, R = rotor;
  k.add('bladeHot', around(blade({ r0: V.r0, r1: V.r1, c0: V.c, c1: V.c * 1.08, a0: 32, a1: 34, m0: 0.16, m1: 0.15, t0: 0.17, t1: 0.15, n: 3, nc: 9, dir: -dir }), V.n, V.x));
  k.add('bladeHot', ring(V.r0 + 0.002, V.r0 - 0.008, V.w, 96), [V.x, 0, 0]); k.add('bladeHot', ring(V.r1 + 0.008, V.r1 - 0.002, V.w, 96), [V.x, 0, 0]);
  for (let i = 0; i < V.n; i += 2) { const t = ((i + 0.5) / V.n) * TAU; k.add('black', new THREE.CylinderGeometry(0.0022, 0.0022, 0.004, 8), [V.x + 0.012, (V.r1 + 0.0075) * Math.cos(t), (V.r1 + 0.0075) * Math.sin(t)], [t, 0, 0]); }
  k.add('bladeHot', around(blade({ r0: R.r0, r1: R.r1, c0: R.c, c1: R.c * 0.92, a0: 8, a1: 44, m0: 0.19, m1: 0.09, t0: 0.15, t1: 0.08, n: 4, nc: 9, dir }), R.n, R.x));
  const g = new Kit(F);
  g.box('hot', R.c * 1.02, 0.006, (TAU * R.r0) / R.n - 0.0012, [0, R.r0 - 0.002, 0], null, 0.001);          // platform
  for (const [y, w] of [[0.011, 0.0135], [0.017, 0.0095], [0.023, 0.0115], [0.029, 0.007]]) g.box('hot', R.c * 0.9, 0.0058, w, [0, R.r0 - y, 0], null, 0.0012);   // shank and fir tree
  for (const m of g.meshes()) k.add('hot', around(m.geometry, R.n, R.x));
  k.add('hot', disc(R.x, R.bore, R.r0 - 0.014, R.c * 0.86, 0.013));
  k.add('machined', turned([[R.x + R.c * 0.46, R.bore + 0.05], [R.x + R.c * 0.52, R.r0 - 0.022], [R.x + R.c * 0.56, R.r0 - 0.022], [R.x + R.c * 0.5, R.bore + 0.05], [R.x + R.c * 0.46, R.bore + 0.05]], 72));
  k.boltRing('steel', 24, R.bore + 0.062, R.x + R.c * 0.5, 0.0034);
  // blade outer air seal: honeycomb-lined segments
  for (let i = 0; i < 24; i++) k.add('ceramic', turnedArc([[R.x + 0.026, R.r1 + 0.014], [R.x - 0.026, R.r1 + 0.014], [R.x - 0.026, R.r1 + 0.004], [R.x + 0.026, R.r1 + 0.004]], (i / 24) * TAU + 0.004, ((i + 1) / 24) * TAU - 0.004, 4));
}
export const hpt = module('hpt', (k) => turbine(k, { dir: -1, vane: { x: q(15.24), n: 36, r0: 0.224, r1: 0.33, c: 0.056, w: 0.05 }, rotor: { x: q(15.32), n: 56, r0: 0.232, r1: 0.33, c: 0.045, bore: 0.12 } }));
export const lpt = module('lpt', (k) => turbine(k, { dir: 1, vane: { x: q(15.42), n: 40, r0: 0.23, r1: 0.366, c: 0.055, w: 0.05 }, rotor: { x: q(15.51), n: 60, r0: 0.238, r1: 0.366, c: 0.045, bore: 0.075 } }));

export const augmentor = module('augmentor', (k) => {
  // tail cone and the twelve thick, curved vanes that carry the fuel injectors and hide the turbine from behind
  const xs = (s) => q(s), prof = [[15.58, 0.215], [15.75, 0.202], [15.9, 0.165], [16.05, 0.1], [16.16, 0.04], [16.2, 0]];
  k.add('hot', turned(prof.map(([s, r]) => [xs(s), r]).reverse(), 72));
  for (const s of [15.66, 15.76, 15.86]) for (let i = 0; i < 24; i++) { const t = ((i + (s > 15.7 ? 0.5 : 0)) / 24) * TAU, r = FR.mono(prof, s) + 0.0008; k.add('black', new THREE.CylinderGeometry(0.0055, 0.0055, 0.002, 10), [xs(s), r * Math.cos(t), r * Math.sin(t)], [t, 0, 0]); }
  const vane = airfoil([[0.198, 0.24], [0.33, 0.25], [0.45, 0.255], [0.532, 0.255]].map(([r, c], i) => ({ r, chord: c, stagger: Math.PI - 0.12 - i * 0.05, camber: 0.17, thick: 0.2 })), 14);
  k.add('ceramic', around(vane, 12, xs(15.71)));
  for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j++) k.at(xs(15.71), 0, 0, [(i / 12) * TAU, 0, 0], () => k.add('black', new THREE.CylinderGeometry(0.004, 0.004, 0.012, 8), [-0.085, 0.24 + j * 0.041, 0.045], [Math.PI / 2 - 0.5, 0, 0]));      // injector orifices near the trailing edge
  // three fuel zones: manifolds round the case, a feed into every vane from each
  for (const s of [15.7, 15.735, 15.77]) { const R = E.rAug + 0.016; k.add('pipe', new THREE.TorusGeometry(R, 0.0075, 10, 96).rotateY(Math.PI / 2), [xs(s), 0, 0]); for (let i = 0; i < 12; i++) { const t = (i / 12) * TAU; k.box('machined', 0.022, 0.024, 0.022, [xs(s), (R - 0.006) * Math.cos(t), (R - 0.006) * Math.sin(t)], [t, 0, 0], 0.003); } }
  // screech / cooling liner: corrugated, perforated
  const L = [[15.64, 0.538], [16.0, 0.527], [16.5, 0.492], [16.9, 0.462], [17.25, 0.456]], pts = [], nW = 34;
  for (let i = 0; i <= nW * 2; i++) { const s = lerp(15.66, 17.23, i / (nW * 2)); pts.push([xs(s), FR.mono(L, s) + (i % 2 ? 0.0035 : -0.0035)]); }
  k.add('linerDS', turned([...pts].reverse(), 96));
  // duct, its stiffening bands and flanges
  const O = FR.F119_AUG.map(([r, s]) => [s, r]), sEnd = O[O.length - 1][0];
  const outer = []; for (let i = 0; i <= 20; i++) { const s = lerp(O[0][0], sEnd, i / 20); outer.push([X(s), FR.mono(O, s)]); }
  k.add('hotDS', turned([...outer].reverse(), 96));
  for (let i = 1; i < 8; i++) { const s = lerp(O[0][0], sEnd, i / 8), r = FR.mono(O, s); k.add('hot', ring(r + 0.008, r - 0.002, 0.012, 96), [X(s), 0, 0]); }
  for (const s of [O[0][0] + 0.012, sEnd - 0.012]) { const r = FR.mono(O, s); k.add('hot', ring(r + 0.02, r - 0.002, 0.016, 96), [X(s), 0, 0]); k.boltRing('steel', 40, r + 0.012, X(s) - 0.008, 0.0036, -1); }
});
