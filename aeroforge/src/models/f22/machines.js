// Two hand-built machines: the M61A2 cannon and the G250 auxiliary power unit, each in its own frame with x along
// the aircraft's x and the origin on its axis.

import * as THREE from 'three';
import { Kit, turned, turnedArc, ring, around, drum, chamferBox } from '../../engine/kit.js';
import { F } from './materials.js';

const TAU = Math.PI * 2;

/**
 * M61A2: six rifled 20 mm barrels (thinner-walled than the M61A1's) locked into a rotor by interrupted threads and
 * held by a mid and a muzzle clamp; the rotor carries six bolts in tracks round the fixed housing, whose elliptical
 * cam drives each bolt through feed, fire and extract once a turn. xs: aircraft x of the muzzle, clamps, breech.
 */
export function cannon({ muzzle, clampF, clampM, front, breech }) {
  const k = new Kit(F), R = 0.0605;
  const b = turned([[front - 0.03, 0], [front - 0.03, 0.026], [front + 0.06, 0.026], [front + 0.075, 0.0232], [clampM - 0.05, 0.0225], [clampM + 0.05, 0.0205], [muzzle - 0.012, 0.0165], [muzzle - 0.008, 0.0178], [muzzle, 0.0172], [muzzle, 0.0102], [muzzle - 0.12, 0.0100], [muzzle - 0.12, 0]], 24);
  for (let i = 0; i < 6; i++) { const t = (i / 6) * TAU; k.add('gun', b, [0, R * Math.cos(t), R * Math.sin(t)]); }
  // clamps: scalloped rings that lock the barrels together
  for (const [x, w] of [[clampF, 0.045], [clampM, 0.035]]) {
    k.add('gun', ring(0.089, 0.0815, w, 48), [x, 0, 0]); k.add('gun', drum(0.034, w * 0.8), [x, 0, 0]);
    for (let i = 0; i < 6; i++) { const t = ((i + 0.5) / 6) * TAU; k.box('gun', w * 0.8, 0.05, 0.016, [x, 0.06 * Math.cos(t), 0.06 * Math.sin(t)], [t, 0, 0], 0.003); k.drum('steel', 0.005, w * 1.15, [x, 0.079 * Math.cos(t), 0.079 * Math.sin(t)]); }
  }
  // stub rotor with its bolt tracks, showing ahead of the housing
  k.add('gun', turned([[front - 0.04, 0], [front - 0.04, 0.092], [front + 0.012, 0.092], [front + 0.024, 0.086], [front + 0.024, 0]], 48));
  k.add('gun', around(chamferBox(0.03, 0.014, 0.02, 0.003).translate(front + 0.03, 0.092, 0), 6, 0));
  // housing: front ring, main body with the cam bulge and weight-saving pockets, rear cover on its bolts
  const m = (front + breech) / 2, L = front - breech;
  k.add('box', turned([[breech, 0], [breech, 0.072], [breech + 0.03, 0.082], [breech + 0.05, 0.098], [m - L * 0.12, 0.106], [m + L * 0.14, 0.106], [front - 0.09, 0.099], [front - 0.07, 0.108], [front - 0.045, 0.108], [front - 0.045, 0.094]], 64));
  for (const x of [breech + 0.055, m, front - 0.1]) k.add('box', ring(0.111, 0.1, 0.012, 64), [x, 0, 0]);
  for (let i = 0; i < 9; i++) { const t = (i / 9) * TAU; k.box('box', L * 0.62, 0.008, 0.011, [m, 0.107 * Math.cos(t), 0.107 * Math.sin(t)], [t, 0, 0], 0.002); }
  k.boltRing('steel', 12, 0.066, breech + 0.0005, 0.0036, -1); k.boltRing('steel', 18, 0.102, front - 0.045, 0.0034);
  // recoil adapters either side, and the drive input gear housing on the back
  for (const s of [1, -1]) { k.drum('machined', 0.019, 0.15, [front - 0.16, 0.02, s * 0.118]); k.drum('steel', 0.011, 0.21, [front - 0.15, 0.02, s * 0.118]); k.box('machined', 0.04, 0.05, 0.02, [front - 0.16, 0.02, s * 0.106], null, 0.004); }
  k.add('machined', drum(0.036, 0.05), [breech - 0.02, -0.03, 0]);
  return k.meshes();
}

/**
 * G250 APU: air in through a radial scroll, one centrifugal compressor, a reverse-flow combustor wrapped round a
 * radial turbine, exhaust straight aft; gearbox on the front with the starter-generator pad and the turbine power
 * module that starts it from stored air and fuel. Radii r (compressor end), length l; x forward.
 */
export function apu(l) {
  const k = new Kit(F), a = l / 2;
  k.add('castMg', turned([[a - 0.16, 0.05], [a - 0.16, 0.122], [a - 0.13, 0.132], [a - 0.06, 0.132], [a - 0.03, 0.118], [a - 0.03, 0.05]], 64));                 // inlet scroll
  k.box('castMg', 0.09, 0.085, 0.14, [a - 0.095, 0.105, 0.0], null, 0.016);                                                                                 // its air intake, up toward the door
  for (let i = 0; i < 6; i++) k.box('castMg', 0.1, 0.006, 0.142, [a - 0.095, 0.075 + i * 0.012, 0], null, 0.001);
  k.add('tiDull', turned([[a - 0.26, 0.125], [a - 0.26, 0.137], [a - 0.245, 0.137], [a - 0.24, 0.128], [a - 0.175, 0.124], [a - 0.17, 0.137], [a - 0.155, 0.137], [a - 0.155, 0.11]], 64));   // diffuser case
  k.boltRing('steel', 24, 0.131, a - 0.155, 0.0028);
  k.add('inconel', turned([[-a + 0.13, 0.085], [-a + 0.14, 0.12], [-a + 0.17, 0.136], [a - 0.29, 0.138], [a - 0.26, 0.13], [a - 0.26, 0.09]], 64));                // combustor case
  k.add('hot', around(chamferBox(0.022, 0.014, 0.022, 0.003).translate(0, 0.143, 0), 8, -a + 0.2)); k.add('brass', around(turned([[0, 0.0055], [0.026, 0.0055], [0.026, 0]], 6).rotateZ(Math.PI / 2).translate(0, 0.148, 0), 8, -a + 0.2));
  const M = []; for (let i = 0; i <= 28; i++) { const t = (i / 28) * TAU; M.push([-a + 0.2, 0.172 * Math.cos(t), 0.172 * Math.sin(t)]); } k.tube('pipe', M, 0.0045, 8);
  k.add('hotDS', turned([[-a, 0.098], [-a + 0.012, 0.094], [-a + 0.07, 0.088], [-a + 0.13, 0.09]], 48)); k.add('hot', ring(0.104, 0.094, 0.01, 48), [-a + 0.005, 0, 0]);                    // exhaust
  k.add('hot', turned([[-a + 0.02, 0], [-a + 0.05, 0.03], [-a + 0.13, 0.042], [-a + 0.13, 0]], 32));
  // front gearbox, accessories and controller
  k.add('castMg', turned([[a - 0.03, 0.095], [a - 0.02, 0.1], [a - 0.005, 0.1], [a, 0.085], [a, 0]], 48)); k.boltRing('steel', 10, 0.092, a - 0.004, 0.0032);
  k.at(a, 0.045, 0.02, () => {                                                                                                  // its own generator …
    k.add('yellow', turned([[0, 0.036], [0.006, 0.036], [0.008, 0.041], [0.084, 0.041], [0.09, 0.036], [0.096, 0.02], [0.096, 0]], 48)); for (let i = 0; i < 9; i++) k.add('machined', turned([[0.014 + i * 0.0075, 0.04], [0.014 + i * 0.0075, 0.0435], [0.0165 + i * 0.0075, 0.0435], [0.0165 + i * 0.0075, 0.04]], 40));
    k.boltRing('steel', 6, 0.028, 0.0935, 0.0026); k.box('boxLight', 0.04, 0.014, 0.03, [0.05, 0.047, 0], null, 0.002);
  });
  k.at(a, -0.048, -0.01, () => { k.add('hyd', turned([[0, 0.03], [0.006, 0.03], [0.008, 0.026], [0.05, 0.026], [0.056, 0.03], [0.068, 0.03], [0.072, 0.02], [0.072, 0]], 40)); k.boltRing('steel', 6, 0.0245, 0.068, 0.0024); });          // … and hydraulic pump
  k.box('boxLight', 0.12, 0.03, 0.09, [-a + 0.27, -0.15, 0.02], null, 0.004); k.connector([-a + 0.33, -0.15, 0.03], 0.008, { cable: 0.01 });
  for (const s of [1, -1]) k.add('machined', turnedArc([[-0.01, 0.137], [0.01, 0.137], [0.01, 0.146], [-0.01, 0.146]], s * 1.1, s * 2.2, 14), [a - 0.2, 0, 0]);
  k.tube('pipe', [[a - 0.05, -0.1, 0.09], [0, -0.13, 0.1], [-a + 0.2, -0.12, 0.125]], 0.006, 8); k.tube('harness', [[a - 0.05, -0.08, -0.1], [0, -0.12, -0.09], [-a + 0.33, -0.15, -0.02]], 0.006, 8);
  return k.meshes();
}

/** Scroll round the x axis: a tube whose bore grows from r0 to r1 over one turn, then runs off along the tangent. */
function scroll(R, r0, r1, { dir = 1, phase = 0, run = 0.05, seg = 44, n = 14 } = {}) {
  const rows = [], put = (c, u, v, r) => rows.push([...Array(n + 1)].map((_, i) => { const a = (i / n) * Math.PI * 2; return c.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r); }));
  const ex = new THREE.Vector3(1, 0, 0), rad = (t) => new THREE.Vector3(0, Math.cos(t), Math.sin(t) * dir);
  for (let i = 0; i <= seg; i++) { const t = phase + (i / seg) * Math.PI * 1.94, r = r0 + ((r1 - r0) * i) / seg; put(rad(t).multiplyScalar(R + r), rad(t), ex, r); }
  const t1 = phase + Math.PI * 1.94, e = rad(t1), tan = new THREE.Vector3(0, -Math.sin(t1), Math.cos(t1) * dir), end = e.clone().multiplyScalar(R + r1).addScaledVector(tan, run);
  put(end, e, ex, r1);
  const pos = [], idx = [];
  rows.forEach((q) => q.forEach((p) => pos.push(p.x, p.y, p.z)));
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; if (dir < 0) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return { geo: g, end, tan };
}

/**
 * Bleed-air cycle machine, centred on its shaft (+x forward): bleed air from one exchanger enters the compressor's eye,
 * leaves its scroll for the other exchanger, returns to the turbine's scroll and expands forward through the diffuser
 * into the water separator. hx = [x, y, z] of the exchangers' inner faces relative to the machine (z mirrored).
 */
export function airCycle(hx) {
  const k = new Kit(F), P = Math.PI, xc = -0.1, xt = 0.055;
  // compressor scroll, its eye and backplate; turbine scroll and nozzle ring; bearing housing between with cooling fins
  const cs = scroll(0.052, 0.012, 0.026, { dir: -1, phase: -0.6, run: 0.03 }), ts = scroll(0.046, 0.011, 0.024, { dir: -1, phase: P - 0.6, run: 0.03 });
  k.add('castMg', cs.geo, [xc, 0, 0]); k.add('castMg', ts.geo, [xt, 0, 0]);
  k.add('castMg', turned([[-0.055, 0.031], [-0.055, 0.037], [-0.03, 0.037], [-0.022, 0.056], [0.018, 0.06], [0.024, 0.05], [0.024, 0.02]]), [xc, 0, 0]);
  k.add('machined', turned([[-0.055, 0.031], [-0.052, 0.045], [-0.046, 0.045], [-0.046, 0.034]]), [xc, 0, 0]);
  k.add('castMg', turned([[-0.024, 0.02], [-0.024, 0.048], [-0.018, 0.056], [0.018, 0.052], [0.024, 0.044], [0.04, 0.042]]), [xt, 0, 0]);
  k.boltRing('steel', 12, 0.053, xc + 0.0215, 0.0026); k.boltRing('steel', 12, 0.05, xt - 0.0225, 0.0026, -1);
  k.add('machined', turned([[xc + 0.02, 0.05], [xc + 0.027, 0.05], [xc + 0.03, 0.03], [xt - 0.034, 0.03], [xt - 0.03, 0.046], [xt - 0.022, 0.046]]));
  for (let i = 0; i < 6; i++) k.add('machined', ring(0.04, 0.028, 0.0025), [xc + 0.042 + i * 0.0115, 0, 0]);
  k.connector([(xc + xt) / 2, 0.03, 0], 0.006, { rot: [0, 0, P / 2], cable: 0.02 });       // speed pickup
  // turbine diffuser, V-band clamps and the water separator: domed shell, weld beads, drain bowl and its line
  k.add('pipe', turned([[xt + 0.038, 0.036], [xt + 0.038, 0.04], [xt + 0.085, 0.052], [xt + 0.085, 0.047]]));
  for (const [x, r] of [[xt + 0.04, 0.0425], [xt + 0.085, 0.054]]) { k.add('steel', turned([[x - 0.006, r - 0.003], [x - 0.004, r + 0.004], [x + 0.004, r + 0.004], [x + 0.006, r - 0.003]])); k.box('steel', 0.009, 0.014, 0.02, [x, r + 0.008, 0]); k.bolts('steel', [[x, r + 0.008, 0.01]], 0.0026, 'z'); }
  k.add('alu', turned([[0.14, 0.048], [0.148, 0.062], [0.158, 0.072], [0.17, 0.075], [0.262, 0.075], [0.276, 0.071], [0.287, 0.058], [0.293, 0.036], [0.295, 0]], 40));
  for (const x of [0.17, 0.262]) k.add('machined', turned([[x - 0.004, 0.0745], [x - 0.0015, 0.0768], [x + 0.0015, 0.0768], [x + 0.004, 0.0745]], 40));
  k.add('machined', turned([[-0.018, 0], [-0.018, 0.011], [-0.012, 0.018], [0.012, 0.02], [0.012, 0]]), [0.24, -0.08, 0], [0, 0, P / 2]);
  k.tube('pipe', [[0.24, -0.096, 0], [0.22, -0.103, 0.012], [0.17, -0.1, 0.03], [0.1, -0.09, 0.05]], 0.0045, 8);
  k.box('label', 0.05, 0.022, 0.0012, [0.216, 0.012, 0.0745]);
  // the two cold-air outlets that the conditioned-air ducts take up
  for (const z of [1, -1]) k.add('alu', turned([[0, 0], [0, 0.037], [0.02, 0.037], [0.02, 0]]), [0.28, 0.026, z * 0.046]);
  // ducts, insulated, with a flange at each end: exchanger → compressor eye; compressor → other exchanger; back → turbine
  const duct = (pts, r) => { k.tube('blanket', pts, r, 16, 0.4); for (const [a, b] of [[pts[0], pts[1]], [pts.at(-1), pts.at(-2)]]) { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize(), f = ring(r * 1.28, r * 0.8, 0.007); f.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d)); k.add('machined', f, a); } };
  const [hX, hY, hZ] = hx;
  duct([[hX - 0.1, hY, hZ], [hX - 0.1, hY - 0.005, hZ - 0.05], [hX - 0.095, 0, 0.045], [xc - 0.085, 0, 0.004], [xc - 0.053, 0, 0]], 0.027);
  for (const [s, r, x] of [[cs, 0.025, xc], [ts, 0.023, xt]]) {
    const e = [x, s.end.y, s.end.z], o = [x, s.end.y + s.tan.y * 0.02, s.end.z + s.tan.z * 0.02], h = [Math.min(x, hX + 0.12), hY + (x === xc ? 0.05 : -0.05), -hZ];
    duct([e, o, [(o[0] + h[0]) / 2, (o[1] + h[1]) / 2, -hZ + 0.03], h], r);
  }
  // mounting feet to the bay floor
  for (const [x, z] of [[xc + 0.045, 0.035], [xc + 0.045, -0.035], [0.216, 0.05], [0.216, -0.05]]) { k.box('machined', 0.018, 0.05, 0.008, [x, -0.055 - (x > 0 ? 0.03 : 0), z]); k.box('machined', 0.03, 0.006, 0.026, [x, -0.08 - (x > 0 ? 0.03 : 0), z]); k.bolts('steel', [[x, -0.077 - (x > 0 ? 0.03 : 0), z + 0.0085 * Math.sign(z)]], 0.003); }
  return k.meshes();
}
