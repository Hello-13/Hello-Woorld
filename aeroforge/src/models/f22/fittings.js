// F-22A fittings drawn part by part with the detail kit: wheels and brakes, uplocks, panels of guarded switches, the
// refuelling receptacle, arresting hook, nozzle-flap backs, gear handle. Positions come from the builders; fine layout
// is representative of the class of hardware.

import * as THREE from 'three';
import { turned, screw, bolt } from '../../engine/kit.js';
import { along, kitGroup, lug, plateXY, pin, union } from './hardware.js';

const HP = Math.PI / 2, V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Half section of a radial tyre from the bead to the tread's edge: [half-width / W, radius / R]. */
export const TYRE = [[0.37, 0.5], [0.43, 0.555], [0.482, 0.65], [0.5, 0.73], [0.472, 0.82], [0.413, 0.892], [0.335, 0.944], [0.24, 0.977]];
/** Radial tyre about x: bead to bead, bulged sidewalls, rounded shoulders and four tread grooves. */
export function tyreGeo(R, W) {
  const half = TYRE;
  const c = new THREE.CatmullRomCurve3(half.map(([x, r]) => V(x, r, 0)), false, 'centripetal').getPoints(22).map((p) => [p.x, p.y]);
  const crown = (x) => 1 - 0.18 * x * x, tread = [];
  for (const x of [0.21, 0.07, -0.07, -0.21]) tread.push([x + 0.014, crown(x + 0.014)], [x + 0.011, crown(x) - 0.02], [x - 0.011, crown(x) - 0.02], [x - 0.014, crown(x - 0.014)]);
  const P = [...c, ...tread, ...c.slice().reverse().map(([x, r]) => [-x, r]), [0.37, 0.5]].map(([x, r]) => [x * W, r * R]);
  return turned(P, 96);
}
/** Forged split wheel about x, outboard at +x, with the carbon brake stack and its piston housing inboard. */
export function wheelKit(k, R, W, brake) {
  const w = brake ? 0.2 : 0.0, disc = (r, n) => [...Array(n).keys()].map((i) => { const a = (i / n) * 2 * Math.PI; return [r * Math.cos(a), r * Math.sin(a)]; });
  k.add('wheel', turned([[-0.47, 0.468], [-0.47, 0.53], [-0.445, 0.548], [-0.42, 0.535], [-0.395, 0.492], [0.395, 0.492], [0.42, 0.535], [0.445, 0.548], [0.47, 0.53], [0.47, 0.468], [0.38, 0.446], [-0.38, 0.446], [-0.47, 0.468]].map(([x, r]) => [x * W, r * R]), 96));
  // web with its ring of round lightening holes, drawn as a bevelled forging
  const nH = brake ? 10 : 8, hr = R * (brake ? 0.052 : 0.055), rh = R * 0.322, holes = [];
  for (let i = 0; i < nH; i++) { const a = ((i + 0.5) / nH) * 2 * Math.PI; holes.push(disc(hr, 28).map(([x, y]) => [x + rh * Math.cos(a), y + rh * Math.sin(a)])); }
  k.add('wheel', plateXY(disc(R * 0.452, 96), holes, W * 0.1, Math.min(0.006, W * 0.03)), [w * W, 0, 0], [0, HP, 0]);
  for (const s of brake ? [1] : [1, -1]) k.at(w * W, 0, 0, s > 0 ? null : [0, Math.PI, 0], () => {
    k.add('wheel', turned([[0.05, 0.445], [0.09, 0.44], [0.09, 0.4], [0.05, 0.388]].map(([x, r]) => [x * W, r * R]), 96));
    k.add('wheel', turned([[0.05, 0.25], [0.085, 0.225], [0.12, 0.17], [0.2, 0.15], [0.2, 0.1], [0.05, 0.1]].map(([x, r]) => [x * W, r * R]), 72));
    k.boltRing('steel', brake ? 16 : 10, R * 0.42, W * 0.09, R * 0.0095);                                   // the bolts that join the wheel's halves
    k.add('steel', turned([[0.2, 0.128], [0.24, 0.124], [0.26, 0.105], [0.262, 0]].map(([x, r]) => [x * W, r * R]), 48));   // hub cap
    k.boltRing('machined', 6, R * 0.137, W * 0.2, R * 0.007);
    k.at(W * 0.05, R * 0.4 * Math.cos(0.2), R * 0.4 * Math.sin(0.2), () => k.add('gold', turned([[0, 0.006], [0.022, 0.006], [0.024, 0.0045], [0.034, 0.0045], [0.034, 0]])));  // inflation valve
    for (let i = 0; i < 3; i++) { const a = 0.9 + (i / 3) * 2 * Math.PI; k.add('orange', turned([[0, 0.008], [0.006, 0.008], [0.006, 0]], 6), [W * 0.05, R * 0.245 * Math.cos(a), R * 0.245 * Math.sin(a)]); }  // fuse plugs
  });
  if (!brake) return;
  // heat pack: carbon rotors keyed to the wheel, stators to the torque tube, then the pressure plate and piston housing
  for (let i = 0; i < 9; i++) { const x = (0.11 - i * 0.042) * W, rot = i % 2 === 0; k.add('brake', turned([[x, R * (rot ? 0.24 : 0.2)], [x, R * (rot ? 0.43 : 0.405)], [x - 0.034 * W, R * (rot ? 0.43 : 0.405)], [x - 0.034 * W, R * (rot ? 0.24 : 0.2)], [x, R * (rot ? 0.24 : 0.2)]], 72)); }
  k.add('machined', turned([[0.12 * W, R * 0.19], [-0.27 * W, R * 0.19]]));
  k.add('machined', turned([[-0.275, 0.15], [-0.275, 0.4], [-0.3, 0.41], [-0.325, 0.4], [-0.335, 0.36], [-0.335, 0.24], [-0.36, 0.22], [-0.36, 0.14]].map(([x, r]) => [x * W, r * R]), 72));
  for (let i = 0; i < 7; i++) { const a = (i / 7) * 2 * Math.PI, y = R * 0.315 * Math.cos(a), z = R * 0.315 * Math.sin(a); k.add('anodised', turned([[-0.33 * W, R * 0.05], [-0.385 * W, R * 0.05], [-0.395 * W, R * 0.042], [-0.395 * W, 0]]), [0, y, z]); k.bolts('steel', [[-0.395 * W, y, z]], 0.004, '-x'); }
  k.tube('pipe', [...Array(20).keys()].map((i) => { const a = 0.3 + (i / 19) * 5.4; return [-0.35 * W, R * 0.385 * Math.cos(a), R * 0.385 * Math.sin(a)]; }), 0.004, 8);
}

/** Uplock on a roller of radius r at the origin (its axis along z), mechanism above it (+y). */
export function uplock(k, r) {
  const arc = (R, a0, a1, n = 20) => [...Array(n + 1).keys()].map((i) => { const a = a0 + ((a1 - a0) * i) / n; return [R * Math.cos(a), R * Math.sin(a)]; });
  k.add('steel', plateXY([[r * 0.6, r * 4.2], [-r * 0.9, r * 4.2], [-r * 1.6, r * 2.6], ...arc(r * 2.0, 2.4, 5.7), ...arc(r * 1.12, 5.7, 2.0), [r * 0.5, r * 2.2]], [arc(r * 0.35, 0, 2 * Math.PI, 16).map(([x, y]) => [x - r * 0.1, y + r * 3.4])], r * 0.7, r * 0.05));
  for (const s of [1, -1]) k.add('machined', plateXY([[-r * 2.6, r * 2.4], [-r * 2.6, r * 5.2], [r * 2.6, r * 5.2], [r * 2.6, r * 3.0], [r * 1.4, r * 2.0], [-r * 1.6, r * 1.7]], [], r * 0.22, r * 0.04), [0, 0, s * r * 0.62]);
  k.at(-r * 0.1, r * 3.4, 0, () => pin(k, 0, 0, r * 1.5, r * 0.32));
  k.at(r * 1.7, r * 3.9, 0, () => pin(k, 0, 0, r * 1.5, r * 0.24));
  // release cylinder with its two pressure lines
  k.at(-r * 2.4, r * 4.4, 0, [0, Math.PI, 0], () => { k.add('hyd', turned([[0, 0], [0, r * 0.5], [r * 0.3, r * 0.6], [r * 2.2, r * 0.6], [r * 2.3, r * 0.5], [r * 2.3, 0]])); union(k, [r * 0.6, r * 0.55, 0], r * 0.16); union(k, [r * 1.8, r * 0.55, 0], r * 0.16); });
}

/** Proximity-sensor unit filling a box l × h × w: bracket, sensor barrel, target plate and its cable. */
export function proxSensor(k, l, h, w) {
  k.box('machined', l, h * 0.16, w, [0, h * 0.42, 0], null, 0.002);
  k.box('machined', l * 0.14, h * 0.9, w * 0.9, [-l * 0.42, 0, 0], null, 0.002);
  k.add('anodised', turned([[-l * 0.5, 0], [-l * 0.5, h * 0.2], [l * 0.3, h * 0.2], [l * 0.32, h * 0.17], [l * 0.32, 0]]));
  for (const x of [-0.32, -0.12]) k.add('steel', turned([[0, h * 0.2], [0, h * 0.31], [l * 0.09, h * 0.31], [l * 0.09, h * 0.2]], 6), [l * x, 0, 0]);
  k.box('yellow', l * 0.08, h * 0.6, w * 0.8, [l * 0.46, -h * 0.05, 0], null, 0.0015);
  k.bolts('steel', [[-l * 0.3, h * 0.5, w * 0.3], [l * 0.3, h * 0.5, w * 0.3], [-l * 0.3, h * 0.5, -w * 0.3], [l * 0.3, h * 0.5, -w * 0.3]], 0.0025, 'y');
}

/** Panel facing +x, h tall and w wide: rim screws, rows of guarded toggles with legends, a lamp each. */
export function switchPanel(k, t, h, w, rows, cols, gauge = false) {
  k.box('boxLight', t, h, w, null, null, 0.004);
  k.box('panelFace', 0.002, h * 0.92, w * 0.92, [t / 2, 0, 0], null, 0.0008);
  // back: a terminal cover on screws, one connector and the clamped harness into it
  k.box('box', 0.006, h * 0.72, w * 0.8, [-t / 2 - 0.001, 0, 0], null, 0.002);
  k.bolts('steel', [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0]].map(([a, b]) => [-t / 2 - 0.0035, a * h * 0.31, b * w * 0.35]), 0.0026, '-x', screw);
  for (const y of [0.16, 0, -0.16]) k.box('box', 0.003, h * 0.05, w * 0.42, [-t / 2 - 0.004, y * h, w * 0.08], null, 0.0012);
  k.connector([-t * 0.1, -h / 2 + 0.001, -w * 0.24], 0.007, { rot: [0, 0, -HP], cable: 0.012, wire: 'harness' });
  k.bolts('steel', [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [t / 2 + 0.001, a * h * 0.43, b * w * 0.43]), 0.003, 'x');
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const y = h * (0.26 - (rows > 1 ? (0.5 * r) / (rows - 1) : 0.2)), z = w * (cols > 1 ? -0.3 + (0.6 * c) / (cols - 1) : 0), x = t / 2 + 0.001;
    if (gauge && c === 0) { k.add('black', turned([[x, h * 0.13], [x + 0.006, h * 0.13], [x + 0.006, h * 0.112], [x + 0.003, h * 0.11], [x + 0.003, 0]]), [0, y, z]); k.box('label', 0.0006, 0.002, h * 0.09, [x + 0.0036, y, z + h * 0.03], [0.6, 0, 0], 0.0001); continue; }
    k.add('steel', turned([[x, 0.0062], [x + 0.003, 0.0062], [x + 0.003, 0.0035], [x + 0.005, 0.0035], [x + 0.005, 0]], 6), [0, y, z]);
    k.at(x + 0.004, y, z, [0, 0, 0.35], () => k.add('chrome', turned([[0, 0.0016], [0.012, 0.0024], [0.0145, 0.0018], [0.015, 0]])));
    for (const s of [1, -1]) k.box('red', 0.018, 0.024, 0.0014, [x + 0.009, y, z + s * 0.0085], null, 0.0004);                      // switch guard
    k.box('red', 0.0014, 0.024, 0.0185, [x + 0.0185, y + 0.002, z], [0, 0, 0.25], 0.0004);
    k.box('label', 0.0005, 0.004, 0.022, [x, y - 0.018, z], null, 0.0001); k.add('lampGreen', turned([[x, 0.0025], [x + 0.002, 0.002], [x + 0.0025, 0]]), [0, y + 0.018, z]);
  }
}

/** Air-refuelling receptacle in the slipway trough, seen from above: frame at the aft end, x forward, y up; w half-width, L length, d depth. */
export function receptacle(k, L, w, d) {
  // slipway: sloped floor and side walls with stiffeners outside, a land with its screws round the opening
  k.box('alu', L * 0.74, 0.004, 2 * w - 0.05, [L * 0.62, -d * 0.62, 0], [0, 0, Math.atan2(d * 0.6, L * 0.74)], 0.001);
  for (const s of [1, -1]) {
    k.add('alu', plateXY([[0, -d], [0, 0], [L, 0], [L, -0.03], [L * 0.25, -d]], [], 0.004, 0.0005), [0, 0, s * (w - 0.012)], [s * 0.08, 0, 0]);
    k.box('alu', L, 0.004, 0.022, [L / 2, -0.002, s * (w - 0.011)], null, 0.001);
    const pts = []; for (let i = 0; i < 16; i++) pts.push([L * (0.03 + (0.94 * i) / 15), 0, s * (w - 0.01)]); k.bolts('steel', pts, 0.0026, 'y');
    for (let i = 0; i < 6; i++) { const x = L * (0.08 + i * 0.155), h = d * Math.min(1, 1.25 - x / L) * 0.8; k.box('alu', 0.004, h, 0.012, [x, -h / 2 - 0.01, s * (w - 0.002)], null, 0.0008); }
    k.at(L * 0.45, -d * 0.35, s * (w - 0.022), [0, s * HP, 0], () => { k.add('boxLight', turned([[0, 0.017], [0.008, 0.017], [0.008, 0.013], [0.004, 0.012], [0.004, 0]])); });                                  // slipway lamp
    for (const x of [0.36, 0.56, 0.76]) k.add('steel', turned([[-0.035, 0], [-0.035, 0.008], [0.035, 0.008], [0.035, 0]]), [L * x, -d * (1.18 - x * 1.05), s * w * 0.34], [0, HP, 0]);                     // guide rollers
  }
  // the socket the boom's nozzle seats in, tilted to meet it, with its sliding valve, latch toggles and their actuator
  k.at(L * 0.2, -d * 0.62, 0, [0, 0, 0.52], () => {
    k.add('machined', turned([[-0.12, 0.052], [-0.12, 0.066], [-0.02, 0.066], [-0.015, 0.078], [0.012, 0.078], [0.03, 0.07], [0.03, 0.058], [-0.01, 0.05], [-0.12, 0.05]], 64));
    k.boltRing('steel', 12, 0.0725, 0.012, 0.0032);
    k.add('black', turned([[-0.075, 0.05], [-0.075, 0.03], [-0.055, 0.014], [-0.05, 0]], 48));
    k.add('red', turned([[-0.0745, 0.048], [-0.0745, 0.042]]));
    for (const s of [1, -1]) { k.box('steel', 0.034, 0.022, 0.018, [-0.004, 0, s * 0.056], [0, s * 0.3, 0], 0.003); k.add('hyd', turned([[-0.11, 0], [-0.11, 0.014], [-0.03, 0.014], [-0.03, 0]]), [0, 0, s * 0.082]); union(k, [-0.09, 0, s * 0.095], 0.004, [0, -s * HP, 0]); }
    k.add('pipe', turned([[-0.2, 0.034], [-0.12, 0.034]])); k.add('machined', turned([[-0.125, 0.034], [-0.125, 0.056], [-0.115, 0.056], [-0.115, 0.034]])); k.boltRing('steel', 8, 0.047, -0.125, 0.003, -1);
  });
}

/** Stiffened back of a nozzle flap: L long (+x), w wide; ribs on y = 0, hinge knuckles at `hinges` ends. */
export function flapBack(k, key, L, w, h, { nl = 8, nx = 4, hinge = [1], r = 0.016, taper = 1 } = {}) {
  for (let i = 0; i <= nl; i++) { const z = -w * 0.48 + (w * 0.96 * i) / nl, e = 1 - Math.abs(z / (w / 2)) * (1 - taper); k.box(key, L * 0.95 * e, h, 0.005, [L * 0.5 - (L * 0.95 * (1 - e)) / 2, h / 2, z], null, 0.001); }
  for (let i = 0; i <= nx; i++) { const f = 0.03 + (0.94 * i) / nx, e = Math.min(1, (1 - f) / Math.max(1e-3, 1 - taper) + 0.02); if (e < 0.12) continue; k.box(key, 0.005, h, w * 0.96 * e, [L * f, h / 2, 0], null, 0.001); }
  for (const f of hinge) for (let i = 0; i < 9; i++) { const z = -w * 0.44 + (w * 0.88 * i) / 8; k.add(i % 2 ? 'steel' : key, turned([[-w * 0.05, r * 0.5], [-w * 0.05, r], [w * 0.05, r], [w * 0.05, r * 0.5]]), [L * f, 0, z], [0, HP, 0]); }
}

/** Arresting hook along x from its pivot to the point at L; y up. */
export function arrestingHook(k, L) {
  k.add('steel', turned([[-0.1, 0], [-0.1, 0.028], [0.1, 0.028], [0.1, 0]]), null, [0, HP, 0]);
  for (const s of [1, -1]) { k.add('machined', turned([[-0.012, 0.028], [-0.012, 0.05], [0.012, 0.05], [0.012, 0.028]]), [0, 0, s * 0.075], [0, HP, 0]); }
  k.add('steel', turned([[0.02, 0], [0.02, 0.045], [0.08, 0.042], [0.2, 0.032], [L - 0.35, 0.027], [L - 0.14, 0.03], [L - 0.1, 0.034], [L - 0.1, 0]]));
  for (const x of [0.3, 0.6, 0.9, 1.2, 1.5, 1.8]) if (x < L - 0.3) k.add('black', turned([[-0.028, 0.026], [-0.028, 0.036], [0.028, 0.036], [0.028, 0.026]]), [x, 0, 0]);
  // hook point: a forged shoe whose throat opens downward and forward to take the cable, with its hard-faced toe
  k.add('steel', plateXY([[-0.13, 0.036], [-0.02, 0.04], [0.045, 0.02], [0.06, -0.03], [0.03, -0.068], [-0.035, -0.072], [-0.055, -0.058], [-0.012, -0.046], [0.012, -0.024], [0.0, -0.006], [-0.05, -0.012], [-0.13, -0.034]], [], 0.11, 0.008), [L - 0.03, 0.0, 0]);
  k.add('machined', turned([[-0.057, 0], [-0.057, 0.014], [-0.045, 0.014], [-0.045, 0]], 6), [L - 0.1, 0, 0], [0, HP, 0]);
}

/** Landing-gear handle: x out of the panel toward the pilot, knob at L. */
export function gearHandle(k, L) {
  k.box('panelFace', 0.012, 0.1, 0.052, [0.006, 0, 0], null, 0.002);
  k.box('black', 0.002, 0.07, 0.012, [0.0125, 0, 0], null, 0.0004);
  k.bolts('steel', [[0.012, 0.043, 0.02], [0.012, 0.043, -0.02], [0.012, -0.043, 0.02], [0.012, -0.043, -0.02]], 0.0022, 'x');
  for (const [y, z] of [[0.03, 0.0165], [0.016, 0.0165], [0.002, 0.0165]]) k.add('lampGreen', turned([[0.012, 0.0042], [0.0145, 0.0038], [0.0155, 0]]), [0, y, z]);
  k.box('label', 0.0006, 0.005, 0.014, [0.0123, 0.038, 0], null, 0.0001); k.box('label', 0.0006, 0.005, 0.014, [0.0123, -0.038, 0], null, 0.0001);
  k.add('machined', turned([[0.01, 0], [0.01, 0.007], [0.03, 0.0055], [L - 0.018, 0.0055], [L - 0.018, 0]]));
  // wheel-shaped knob, its axis across the lever, with the red warning lamp in its hub
  k.at(L, 0, 0, [0, HP, 0], () => {
    k.add('black', turned([[-0.0125, 0.013], [-0.0135, 0.018], [-0.0115, 0.0235], [-0.006, 0.026], [0.006, 0.026], [0.0115, 0.0235], [0.0135, 0.018], [0.0125, 0.013]], 48));
    k.add('boxLight', turned([[-0.0125, 0.013], [-0.0095, 0.0115], [-0.0095, 0.006]], 48)); k.add('boxLight', turned([[0.0095, 0.006], [0.0095, 0.0115], [0.0125, 0.013]], 48));
    k.add('red', turned([[-0.0115, 0], [-0.0105, 0.006], [0.0105, 0.006], [0.0115, 0]]));
  });
}
export { kitGroup, along };

/** Dual-channel engine control, l × h × w about its centre, cooling face toward +z, connectors on the ends. */
export function engineControl(k, l, h, w) {
  k.box('boxLight', l, h, w * 0.8, null, null, 0.006);
  for (const s of [1, -1]) {                                                       // one channel each side of the split line
    k.box('machined', l * 0.44, h * 0.86, w * 0.1, [s * l * 0.235, 0, w * 0.42], null, 0.002);
    for (let i = 0; i < 9; i++) k.box('boxLight', l * 0.4, 0.0035, w * 0.16, [s * l * 0.235, h * (-0.32 + i * 0.08), w * 0.5], null, 0.0008);
    k.box('label', l * 0.12, h * 0.1, 0.0008, [s * l * 0.235, -h * 0.4, w * 0.475], null, 0.0002);
    for (const [y, r] of [[h * 0.28, 0.015], [0, 0.017], [-h * 0.28, 0.015]]) k.connector([s * l * 0.5, y, 0], r, { rot: s > 0 ? null : [0, Math.PI, 0], cable: 0.03 });
    for (const y of [1, -1]) k.at(s * l * 0.4, y * h * 0.54, -w * 0.28, () => { k.box('machined', 0.045, 0.02, 0.008, null, null, 0.002); k.bolts('steel', [[0, 0.002, 0.004]], 0.005, 'z'); k.add('black', turned([[-0.004, 0], [-0.004, 0.011], [0.004, 0.011], [0.004, 0]]), [0, 0.002, 0.007], [0, HP, 0]); });
  }
  k.bolts('steel', [...Array(14).keys()].flatMap((i) => { const x = l * (-0.47 + (0.94 * i) / 13); return [[x, h * 0.47, w * 0.4], [x, -h * 0.47, w * 0.4]]; }), 0.0024, 'z');
  // fuel cooling lines in and out
  for (const s of [1, -1]) union(k, [s * l * 0.1, h * 0.5, 0], 0.009);
}

/** Frames, stringers, harnesses, lines and lamps of a weapons bay. prof(s) → [[x, y, z], …] from wall to wall. */
export function bayStructure(k, prof, s0, s1, X) {
  const n = 17, seg = (a, b, key, dx, d) => { const A = V(...a), B = V(...b), m = A.clone().add(B).multiplyScalar(0.5); k.box(key, dx, A.distanceTo(B), d, [m.x, m.y, m.z], [Math.atan2(b[2] - a[2], b[1] - a[1]), 0, 0], 0.001); };
  for (let i = 0; i <= n; i++) { const s = s0 + 0.03 + ((s1 - s0 - 0.06) * i) / n, p = prof(s); p[0][1] += 0.008; p[p.length - 1][1] += 0.008; for (let j = 0; j + 1 < p.length; j++) { seg(p[j], p[j + 1], 'alu', 0.005, 0.03); } }
  // stringers along walls and ceiling, following the bay's section
  const at = (s, j, t) => { const p = prof(s); return V(...p[j]).lerp(V(...p[j + 1]), t); };
  const m = prof(s0).length - 1;
  for (let j = 0; j < m; j++) for (const t of j === 0 || j === m - 1 ? [0.25, 0.5, 0.75] : j === 3 ? [0.1, 0.3, 0.7, 0.9] : [0.5]) {
    for (let i = 0; i < 6; i++) { const a = at(s0 + ((s1 - s0) * i) / 6, j, t), b = at(s0 + ((s1 - s0) * (i + 1)) / 6, j, t), c = a.clone().add(b).multiplyScalar(0.5); k.box('alu', a.distanceTo(b), 0.016, 0.016, c.toArray(), [0, 0, Math.atan2(b.y - a.y, b.x - a.x) + Math.PI], 0.002); }
  }
  // each side: a harness with its clamps, two hydraulic lines with unions, junction boxes and bay lamps under the ceiling edge
  for (const [j, t, sg] of [[0, 0.86, 1], [m - 1, 0.14, -1]]) {
    const run = (dy, dz) => [...Array(13).keys()].map((i) => { const p = at(s0 + 0.08 + ((s1 - s0 - 0.16) * i) / 12, j, t); return [p.x, p.y + dy, p.z - sg * dz]; });
    k.tube('black', run(0, 0.026), 0.009, 12); k.tube('orange', run(-0.024, 0.022), 0.005, 10); k.tube('pipe', run(-0.045, 0.022), 0.005, 12); k.tube('pipe', run(-0.062, 0.022), 0.004, 12);
    for (const p of run(-0.026, 0.02)) { k.box('machined', 0.01, 0.085, 0.004, [p[0] + 0.03, p[1], p[2] + sg * 0.004], null, 0.001); }
    for (const f of [0.12, 0.44, 0.76]) { const p = at(s0 + (s1 - s0) * f, j, 0.62 * (j ? 0.5 : 1) + (j ? 0.1 : 0)); k.at(p.x, p.y, p.z - sg * 0.022, [0, sg * HP, 0], () => { k.box('boxLight', 0.03, 0.09, 0.13, null, null, 0.004); k.bolts('steel', [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [0.015, a * 0.037, b * 0.056]), 0.003, 'x'); k.connector([0, 0.045, 0.03], 0.009, { rot: [0, 0, HP], cable: 0.02 }); k.connector([0, 0.045, -0.03], 0.009, { rot: [0, 0, HP], cable: 0.02 }); }); }
  }
}

/** Stiffener posts on both faces of a spar web at chord fraction f, every `pitch` metres of span. */
export function sparPosts(secs, f, { pitch = 0.18, d = 0.018, thick = 0.014, scale = 0.9, naca }) {
  const out = [];
  for (let i = 0; i + 1 < secs.length; i++) {
    const a = secs[i], b = secs[i + 1], L = b.le[2] - a.le[2], n = Math.max(1, Math.round(L / pitch));
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n, m = (u, v) => u + (v - u) * t, ch = m(a.chord, b.chord), h = m(naca(f, a.t) * a.chord, naca(f, b.t) * b.chord) * scale - 0.008;
      if (h < 0.012) continue;
      for (const s of [1, -1]) out.push(new THREE.BoxGeometry(d, h * 2, 0.005).translate(m(a.le[0], b.le[0]) - f * ch + s * (thick / 2 + d / 2 - 0.001), m(a.le[1], b.le[1]), m(a.le[2], b.le[2])));
    }
  }
  return out;
}
/** Flanges along the top and bottom of a rib and posts on both faces between chord fractions f0 and f1. */
export function ribEdges(sec, f0, f1, { w = 0.034, scale = 0.88, naca, posts = 9, thick = 0.012 }) {
  const out = [], n = 12, y = (f) => naca(f, sec.t) * sec.chord * scale;
  for (let i = 0; i < n; i++) for (const s of [1, -1]) {
    const a = f0 + ((f1 - f0) * i) / n, b = f0 + ((f1 - f0) * (i + 1)) / n, ya = y(a), yb = y(b), l = Math.hypot((b - a) * sec.chord, yb - ya);
    out.push(new THREE.BoxGeometry(l * 1.01, 0.004, w).rotateZ(-s * Math.atan2(yb - ya, (b - a) * sec.chord)).translate(sec.le[0] - ((a + b) / 2) * sec.chord, sec.le[1] + s * ((ya + yb) / 2 - 0.002), sec.le[2]));
  }
  for (let i = 1; i < posts; i++) { const f = f0 + ((f1 - f0) * i) / posts, h = y(f) - 0.006; if (h > 0.012) for (const s of [1, -1]) out.push(new THREE.BoxGeometry(0.004, h * 2, 0.012).translate(sec.le[0] - f * sec.chord, sec.le[1], sec.le[2] + s * (thick / 2 + 0.006))); }
  return out;
}

/** What sits behind a flush aperture l × w whose face is the plane y = 0 (outside is +y): cavity, frame, screws, feeds. */
export function apertureBack(k, l, w, d = 0.022, feeds = 1) {
  k.box('machined', l + 0.024, 0.003, w + 0.024, [0, -0.0055, 0], null, 0.001);
  k.box('anodised', l * 0.94, d, w * 0.9, [0, -0.007 - d / 2, 0], null, 0.003);
  const pts = [], n = Math.max(2, Math.round(l / 0.045)), m = Math.max(1, Math.round(w / 0.045));
  for (let i = 0; i <= n; i++) for (const s of [1, -1]) pts.push([-l / 2 + (l * i) / n, -0.007, s * (w / 2 + 0.007)]);
  for (let i = 1; i < m; i++) for (const s of [1, -1]) pts.push([s * (l / 2 + 0.007), -0.007, -w / 2 + (w * i) / m]);
  k.bolts('steel', pts, 0.0022, '-y');
  for (let i = 0; i < feeds; i++) k.connector([feeds > 1 ? l * (-0.25 + (0.5 * i) / (feeds - 1)) : 0, -0.007 - d, 0], 0.0065, { rot: [0, 0, -HP], cable: 0.02 });
}
/** Infrared warning sensor behind a round window at y = 0 looking along +y. */
export function eyeBack(k, r) {
  k.at(0, 0, 0, [0, 0, HP], () => {
    k.add('machined', turned([[-0.004, r * 1.02], [-0.004, r * 1.3], [-0.009, r * 1.3], [-0.009, r * 0.98], [-0.045, r * 0.9], [-0.05, r * 0.8], [-0.05, 0]]));
    k.boltRing('steel', 6, r * 1.17, -0.009, 0.0022, -1);
    for (const x of [-0.018, -0.026, -0.034]) k.add('machined', turned([[x, r * 0.9], [x, r * 1.06], [x - 0.0025, r * 1.06], [x - 0.0025, r * 0.9]]));
    k.connector([-0.05, 0, 0], 0.008, { rot: [0, Math.PI, 0], cable: 0.02 });
  });
}
/** Point k's frame at `at` with +y along the outward normal and +x as near forward as it goes. */
export function onSkin(k, at, normal, fn) {
  const n = normal.clone().normalize(), f = Math.abs(n.x) < 0.95 ? V(1, 0, 0) : V(0, 1, 0), x = f.addScaledVector(n, -f.dot(n)).normalize();
  return along(k, at, at.clone().add(x), n, fn);
}
/** Geared rotary actuator filling a drum of radius r and length l about x. */
export function rotary(k, r0, r1, l) {
  const r = Math.max(r0, r1), t = (a) => a * l;
  k.add('hyd', turned([[t(-0.5), 0], [t(-0.5), r * 0.62], [t(-0.44), r * 0.7], [t(-0.4), r * 0.9], [t(-0.36), r], [t(-0.3), r], [t(-0.3), r * 0.9], [t(0.3), r * 0.9], [t(0.3), r], [t(0.36), r], [t(0.4), r * 0.9], [t(0.44), r * 0.7], [t(0.5), r * 0.62], [t(0.5), 0]]));
  for (const x of [-0.2, -0.1, 0, 0.1, 0.2]) k.add('machined', turned([[t(x) - 0.002, r * 0.88], [t(x) - 0.002, r * 0.985], [t(x) + 0.002, r * 0.985], [t(x) + 0.002, r * 0.88]]));
  if (r > 0.018) { k.boltRing('steel', 8, r * 0.8, t(0.41), Math.min(0.003, r * 0.09)); k.boltRing('steel', 8, r * 0.8, t(-0.41), Math.min(0.003, r * 0.09), -1); }
  k.add('steel', turned([[t(0.5), r * 0.45], [t(0.5) + 0.002, r * 0.45], [t(0.5) + 0.002, 0]], 6));
}
/** Side frame of an avionics rack, L long about x and H high: a web machined through between its ribs, edge flanges and tie-down bolts; `out` is its outboard side. */
export function rackSide(k, L, H, out) {
  const n = 6, e = 0.022, r = 0.014, w = (L - e * (n + 1)) / n, hole = (cx, a, b) => {
    const P = []; for (const [sx, sy, f] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 5; i++) { const t = (f + i / 5) * HP; P.push([cx + sx * (a - r) + r * Math.cos(t), sy * (b - r) + r * Math.sin(t)]); }
    return P;
  };
  k.add('alu', plateXY([[-L / 2, -H / 2], [L / 2, -H / 2], [L / 2, H / 2], [-L / 2, H / 2]], [...Array(n).keys()].map((i) => hole(-L / 2 + e + w / 2 + i * (w + e), w / 2, H / 2 - e)), 0.005, 0.0008));
  for (const s of [1, -1]) k.box('alu', L, 0.005, 0.024, [0, s * (H / 2 - 0.0025), 0], null, 0.0008);
  for (let i = 0; i <= n; i++) k.box('alu', 0.004, H - 0.01, 0.02, [-L / 2 + e / 2 + i * (w + e), 0, 0], null, 0.0008);
  for (let i = 0; i < n; i++) k.at(-L / 2 + e + w / 2 + i * (w + e), -H / 2 + 0.005, out * 0.007, () => k.add('steel', bolt(0.0028)));
}
/** I-section post of height H between two shelves, on bolted feet. */
export function rackPost(k, H) {
  k.box('alu', 0.004, H, 0.03, null, null, 0.0006);
  for (const s of [1, -1]) {
    k.box('alu', 0.03, H, 0.004, [0, 0, s * 0.013], null, 0.0008);
    k.box('alu', 0.056, 0.006, 0.034, [0, s * (H / 2 - 0.003), 0], null, 0.001);
    for (const x of [1, -1]) k.at(x * 0.0215, s * (H / 2 - 0.006), 0, [s > 0 ? Math.PI : 0, 0, 0], () => k.add('steel', bolt(0.0026)));
  }
}
/** Hand-drive adapter for the canopy: a bolted housing with a 3/8 in square socket, its dust cap hanging on a wire. Face toward +x. */
export function driveAdapter(k) {
  k.box('castMg', 0.026, 0.078, 0.078, [0.001, 0, 0], null, 0.005); k.box('machined', 0.004, 0.07, 0.07, [0.0155, 0, 0], null, 0.0015);
  k.bolts('steel', [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [0.0175, a * 0.028, b * 0.028]), 0.0032, 'x');
  k.add('machined', turned([[0.0175, 0.02], [0.034, 0.02], [0.037, 0.018], [0.037, 0.0085], [0.022, 0.0085], [0.022, 0]], 40));
  for (let i = 0; i < 4; i++) k.at(0, 0, 0, [(i * Math.PI) / 2, 0, 0], () => k.box('steel', 0.013, 0.0032, 0.0126, [0.0292, 0.0064, 0], null, 0.0004));                  // the socket's four flats
  k.at(0.0215, -0.052, 0.016, [0, 0, 0], () => k.add('red', turned([[-0.005, 0], [-0.005, 0.022], [0.006, 0.022], [0.008, 0.019], [0.008, 0]], 32)));
  k.tube('steel', [[0.018, -0.028, 0.028], [0.026, -0.036, 0.034], [0.026, -0.046, 0.028], [0.0285, -0.052, 0.018]], 0.0008, 6);
  k.box('label', 0.0005, 0.008, 0.04, [0.0178, 0.029, 0], null, 0.0001);
}
/** Structure under an avionics shelf: edge flanges, cross ribs and the module hold-downs along its front edge. L along x, W across. */
export function shelfDetail(k, L, W, h = 0.02) {
  for (const s of [1, -1]) k.box('alu', L, 0.03, 0.006, [0, -h / 2 - 0.005, s * (W / 2 - 0.003)], null, 0.001);
  const n = Math.max(3, Math.round(L / 0.09)); for (let i = 0; i <= n; i++) k.box('alu', 0.004, 0.018, W - 0.02, [-L / 2 + 0.01 + ((L - 0.02) * i) / n, -h / 2 - 0.008, 0], null, 0.0008);
  for (let i = 1; i < 6; i++) k.box('alu', L - 0.02, 0.014, 0.004, [0, -h / 2 - 0.006, -W / 2 + (W * i) / 6], null, 0.0008);
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) k.at(s * (L / 2), 0, -W * 0.4 + (W * 0.8 * i) / 4, [0, s > 0 ? 0 : Math.PI, 0], () => { k.box('steel', 0.008, 0.016, 0.018, [0.004, 0, 0], null, 0.0015); k.add('machined', turned([[0.008, 0], [0.008, 0.005], [0.024, 0.005], [0.026, 0.004], [0.026, 0]])); k.add('black', turned([[0.016, 0.0051], [0.016, 0.0078], [0.024, 0.0078], [0.024, 0.0051]], 12)); });
}

/**
 * Hinge face of a control surface: the closing spar with its bolted caps and posts, and paired hinge lugs that reach into
 * the fixed structure. The depth at each end is read off the surface itself, so the fittings stay inside its thickness.
 * a, b: ends of the hinge line; body: a point in the surface; shift: offset of the lugs along the hinge, so that the two
 * sides of a hinge interleave.
 */
export function hingeFace(geo, a, b, body, shift = 0) {
  const ex = b.clone().sub(a), L = ex.length(); ex.normalize();
  const fwd = a.clone().sub(body); fwd.addScaledVector(ex, -fwd.dot(ex)).normalize();
  const up = ex.clone().cross(fwd), P = geo.attributes.position, p = V(0, 0, 0), edge = [];
  for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).sub(a); if (Math.abs(p.dot(fwd)) < 0.004) edge.push([p.dot(ex), p.dot(up)]); }
  // where the lower and the upper skin cross the hinge plane nearest each end (a, b lie midway between the skins)
  const near = (e, sg) => edge.filter(([, y]) => y * sg > 0).reduce((m, q) => (Math.abs(q[0] - e) < Math.abs(m[0] - e) ? q : m), [Infinity, 0])[1];
  const ends = [0, L].map((e) => [near(e, -1), near(e, 1)]);
  const at = (t, j) => ends[0][j] + ((ends[1][j] - ends[0][j]) * t) / L, m = 0.006;
  return kitGroup((k) => along(k, a, b, up, () => {
    // (x along the hinge, y through the thickness, −z out of the surface)
    k.add('alu', plateXY([[m, at(0, 0) + m], [L - m, at(L, 0) + m], [L - m, at(L, 1) - m], [m, at(0, 1) - m]], [], 0.004, 0.001), [0, 0, -0.002]);
    for (const j of [0, 1]) {
      const s = j ? -1 : 1, w = Math.min(0.016, (at(L, 1) - at(L, 0)) * 0.2);
      k.add('machined', plateXY([[m, at(0, j) + s * m], [L - m, at(L, j) + s * m], [L - m, at(L, j) + s * (m + w)], [m, at(0, j) + s * (m + w)]], [], 0.005, 0.001), [0, 0, -0.0062]);
      const n = Math.round(L / 0.055), pts = [];
      for (let i = 0; i < n; i++) { const t = m + ((L - 2 * m) * (i + 0.5)) / n; pts.push([t, at(t, j) + s * (m + w / 2), -0.0086]); }
      k.bolts('steel', pts, 0.0024, '-z');
    }
    const nl = Math.max(2, Math.round(L / 0.62)), np = Math.round(L / 0.12);
    const lugs = [...Array(nl).keys()].map((i) => L * (0.09 + (0.82 * i) / (nl - 1)) + shift);
    for (let i = 0; i < np; i++) { const t = (L * (i + 0.5)) / np; if (lugs.some((l) => Math.abs(l - t) < 0.045)) continue; const lo = at(t, 0) + 0.012, hi = at(t, 1) - 0.012; k.box('alu', 0.005, hi - lo, 0.012, [t, (lo + hi) / 2, -0.01], null, 0.0008); }
    for (const t of lugs) {
      const lo = at(t, 0), hi = at(t, 1), H = hi - lo, r = Math.min(0.017, H * 0.24), d = Math.min(0.045, H * 0.5);
      k.box('machined', 0.062, H * 0.74, 0.007, [t, (lo + hi) / 2, -0.0085], null, 0.0015);
      k.bolts('steel', [[t - 0.025, lo + H * 0.22, -0.012], [t + 0.025, lo + H * 0.22, -0.012], [t - 0.025, hi - H * 0.22, -0.012], [t + 0.025, hi - H * 0.22, -0.012]], 0.0028, '-z');
      k.at(t, (lo + hi) / 2, -0.01, [0, HP, 0], () => { for (const z of [-0.011, 0.011]) lug(k, 'machined', d, r, H * 0.32, 0.007, { z }); });
    }
  }));
}

/** Bleed plenum l × h × w centred here: a moulded box in a grid of ribs, the bolted flange on its duct side (toward +z·out),
 *  a removable cover on the other, drain boss and the flanged spigot its exit duct clamps to. */
export function bleedPlenum(k, l, h, w, out, exit) {
  const e = 0.005, L = l - 2 * e, H = h - 2 * e, W = w - 2 * e, zf = out * (w / 2 - 0.003);
  k.box('ductDark', L, H, W, [0, 0, 0], null, 0.012);
  const nx = Math.max(2, Math.round(l / 0.11)), ny = Math.max(1, Math.round(h / 0.13));
  for (let i = 1; i < nx; i++) k.box('laminateRib', 0.007, h, w * 0.98, [-l / 2 + (l * i) / nx, 0, 0], null, 0.002);
  for (let i = 1; i <= ny; i++) k.box('laminateRib', l, 0.006, w * 0.98, [0, -h / 2 + (h * i) / (ny + 1), 0], null, 0.002);
  // flange and its bolts all round, on the duct side
  const pts = [], n = Math.round(l / 0.045), m = Math.round(h / 0.045);
  for (const y of [1, -1]) { k.box('ductDark', l, 0.018, 0.006, [0, y * (h / 2 - 0.009), zf], null, 0.0015); for (let i = 0; i < n; i++) pts.push([-l / 2 + (l * (i + 0.5)) / n, y * (h / 2 - 0.009), zf - out * 0.003]); }
  for (const x of [1, -1]) { k.box('ductDark', 0.018, h - 0.036, 0.006, [x * (l / 2 - 0.009), 0, zf], null, 0.0015); for (let i = 1; i < m - 1; i++) pts.push([x * (l / 2 - 0.009), -h / 2 + (h * (i + 0.5)) / m, zf - out * 0.003]); }
  k.bolts('steel', pts, 0.0024, out > 0 ? '-z' : 'z');
  // cover with quarter-turn studs
  const cz = -out * (w / 2 - 0.002), cw = l * 0.34, ch = h * 0.5, c = [];
  k.box('alu', cw, ch, 0.004, [l * 0.18, 0, cz], null, 0.0012);
  for (const x of [-1, 0, 1]) for (const y of [-1, 1]) c.push([l * 0.18 + x * (cw / 2 - 0.012), y * (ch / 2 - 0.012), cz - out * 0.002]);
  k.bolts('steel', c, 0.0032, out > 0 ? '-z' : 'z');
  // exit spigot: collar, bolted ring, V-band clamp
  k.at(exit, h / 2 - 0.006, 0, [0, 0, HP], () => {
    k.add('ductDark', turned([[0, 0.044], [0.005, 0.044], [0.005, 0.034], [0.03, 0.034], [0.03, 0.029], [0, 0.029], [0, 0.044]], 40)); k.boltRing('steel', 8, 0.0385, 0.005, 0.002);
    k.add('steel', turned([[0.02, 0.034], [0.02, 0.0375], [0.031, 0.0375], [0.031, 0.034]], 40)); k.box('steel', 0.009, 0.012, 0.018, [0.0255, 0.041, 0], null, 0.002);
  });
}
