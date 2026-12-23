// Two hand-built machines: the M61A2 cannon and the G250 auxiliary power unit, each in its own frame with x along
// the aircraft's x and the origin on its axis.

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
  k.drum('machined', 0.03, 0.05, [a + 0.02, 0.045, 0.02]); k.drum('machined', 0.024, 0.04, [a + 0.016, -0.05, -0.01]);
  k.box('boxLight', 0.12, 0.03, 0.09, [-a + 0.27, -0.15, 0.02], null, 0.004); k.connector([-a + 0.33, -0.15, 0.03], 0.008, { cable: 0.01 });
  for (const s of [1, -1]) k.add('machined', turnedArc([[-0.01, 0.137], [0.01, 0.137], [0.01, 0.146], [-0.01, 0.146]], s * 1.1, s * 2.2, 14), [a - 0.2, 0, 0]);
  k.tube('pipe', [[a - 0.05, -0.1, 0.09], [0, -0.13, 0.1], [-a + 0.2, -0.12, 0.125]], 0.006, 8); k.tube('harness', [[a - 0.05, -0.08, -0.1], [0, -0.12, -0.09], [-a + 0.33, -0.15, -0.02]], 0.006, 8);
  return k.meshes();
}
