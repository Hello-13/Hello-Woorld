// The ACES II ejection seat as fitted to the F-22A, component by component: side beams and pocketed back, contoured
// bucket sides, cushions and harness, the headbox with the parachute, drogue and flip-up pitots, the CKU-5 rocket
// catapult behind the back, the STAPAC pitch rocket under the pan, sequencer, survival kit and handle.
//
// Built in the seat's own frame: origin at the foot of the seat back, x forward, y up the back (which leans 17°
// aft on the aircraft), z to the right. Proportions from published photographs of the seat; internals simplified.

import * as THREE from 'three';
import { Kit, plateYZ, turned, chamferBox, tubeXYZ, drum, screw } from '../../engine/kit.js';
import { F } from './materials.js';

export const TILT = 0.3;
const HALF_PI = Math.PI / 2;
/** A flat plate in the seat's x–y plane at z, from an outline [[x, y], …] with holes. */
const side = (outline, holes, t) => plateYZ(outline, holes, t, 0.0012).rotateY(HALF_PI);
const circle = (cx, cy, r, n = 20) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * Math.PI * 2), cy + r * Math.sin((i / n) * Math.PI * 2)]);
const slot = (x0, y0, x1, y1, c = 0.012) => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];

/**
 * place(k): runs its callback with the kit's frame on the seat (see cockpit.js); P registers a part.
 */
export function buildSeat(P, place) {
  const K = (fn) => { const k = new Kit(F); place(k, () => fn(k)); return k.meshes(); };
  const D = -TILT;                                    // turns a piece back to the aircraft's level (the pan is level)

  // ---------------------------------------------------------------- structure, bucket, cushions, harness
  P('ACES II ejection seat', {
    system: 'Crew systems', material: 'Machined aluminium beams and bucket, foam cushions, polyester harness', mass: 45,
    explode: [0, 2.0, 0], callout: true, anchor: 'seat',
    desc: 'A third-generation zero-zero seat: it can save the pilot at zero height and zero airspeed. Two machined beams carry the back, the bucket and the headbox; pulling the handle between the pilot’s legs starts the sequence — canopy jettison, rocket catapult, drogue, main parachute. The F-22 kept the ACES II after a new seat was dropped during development, and gave it nets that catch the pilot’s arms before the windblast can throw them back.',
  }, K((k) => {
    // side beams: machined channels with lightening holes, three slipper blocks each running in the aircraft's rails
    const holes = [];
    for (let i = 0; i < 7; i++) holes.push(circle(-0.03, 0.12 + i * 0.12, 0.016));
    for (const s of [1, -1]) {
      k.add('machined', side([[-0.055, 0.0], [0.0, 0.0], [0.0, 0.93], [-0.02, 0.965], [-0.055, 0.965]], holes, 0.007), [0, 0, s * 0.212]);
      k.box('machined', 0.006, 0.93, 0.03, [-0.052, 0.48, s * 0.2], null, 0.001);
      k.box('machined', 0.006, 0.93, 0.03, [-0.003, 0.48, s * 0.2], null, 0.001);
      for (const y of [0.1, 0.47, 0.86]) { k.box('steel', 0.034, 0.075, 0.016, [-0.06, y, s * 0.226], null, 0.003); k.bolts('steel', [[-0.05, y + 0.024, s * 0.234], [-0.05, y - 0.024, s * 0.234]], 0.003, s > 0 ? 'z' : '-z'); }
    }
    // back: a pocketed web between the beams
    const pk = [];
    for (let r = 0; r < 4; r++) for (const c of [-1, 1]) pk.push(slot(c * 0.092 - 0.078, 0.1 + r * 0.17, c * 0.092 + 0.078, 0.235 + r * 0.17));
    k.add('seat', plateYZ([[-0.2, 0.05], [0.2, 0.05], [0.2, 0.8], [-0.2, 0.8]], pk, 0.012, 0.001), [-0.012, 0, 0]);
    k.box('seat', 0.003, 0.74, 0.39, [-0.02, 0.425, 0], null, 0.001);
    for (const y of [0.06, 0.79]) k.drum('steel', 0.012, 0.4, [-0.035, y, 0], [0, HALF_PI, 0]);
    // bucket: level pan with contoured sides, rolled edges and lightening holes
    k.at(0, 0.02, 0, [0, 0, D], () => {
      const rim = [[-0.06, 0.0], [0.42, 0.0], [0.452, 0.03], [0.452, 0.12], [0.41, 0.16], [0.24, 0.17], [0.13, 0.215], [0.06, 0.3], [-0.03, 0.31], [-0.06, 0.28]];
      for (const s of [1, -1]) {
        k.add('seat', side(rim, [circle(0.36, 0.08, 0.026), circle(0.27, 0.08, 0.026), circle(0.18, 0.09, 0.026), circle(0.045, 0.2, 0.034)], 0.004), [0, 0, s * 0.236]);
        k.tube('seat', rim.slice(2).map(([x, y]) => [x, y, s * 0.236]), 0.006, 8, 0.4);
        // arm-restraint net canister on the bucket's shoulder
        k.drum('anodised', 0.013, 0.15, [-0.03, 0.17, s * 0.251], [0, 0, HALF_PI]);
      }
      k.box('seat', 0.49, 0.008, 0.47, [0.2, 0.0, 0], null, 0.002);
      k.box('seat', 0.008, 0.12, 0.47, [0.448, 0.06, 0], null, 0.002);
      for (const z of [-0.14, 0, 0.14]) k.box('machined', 0.47, 0.018, 0.008, [0.2, -0.012, z], null, 0.001);
      // cushion: thigh bolsters either side of a centre pad, stitched into three
      for (let i = 0; i < 3; i++) k.box('cushion', 0.125, 0.05, 0.3, [0.09 + i * 0.132, 0.165, 0], null, 0.016);
      for (const s of [1, -1]) k.box('cushion', 0.34, 0.066, 0.075, [0.24, 0.166, s * 0.184], null, 0.02);
      // lap belt
      for (const s of [1, -1]) {
        k.add('webbing', chamferBox(0.045, 0.005, 0.2, 0.001), [0.13, 0.235, s * 0.115], [s * 0.35, 0, 0]);
        k.box('steel', 0.055, 0.008, 0.035, [0.13, 0.27, s * 0.03], [s * 0.2, 0, 0], 0.002);
      }
    });
    // back cushion: three pads with a lumbar roll
    for (const [y, h, x] of [[0.21, 0.13, 0.03], [0.36, 0.15, 0.024], [0.525, 0.16, 0.022], [0.68, 0.13, 0.022]]) k.box('cushion', 0.045, h, 0.34, [x, y, 0], null, 0.014);
    // shoulder harness from the inertia reel over the back, with its buckles
    k.drum('steel', 0.026, 0.16, [-0.045, 0.7, 0], [0, HALF_PI, 0]);
    for (const s of [1, -1]) {
      k.add('webbing', chamferBox(0.004, 0.42, 0.044, 0.001), [0.052, 0.55, s * 0.075], [0, 0, 0.02]);
      k.add('webbing', chamferBox(0.09, 0.004, 0.044, 0.001), [0.008, 0.765, s * 0.075]);
      k.box('steel', 0.012, 0.045, 0.058, [0.06, 0.37, s * 0.075], null, 0.003);
      k.box('red', 0.006, 0.02, 0.03, [0.068, 0.37, s * 0.075], null, 0.002);
    }
  }));

  P('Seat guide rails', {
    system: 'Crew systems', material: 'Steel C-section rails on the aft cockpit structure, slipper blocks on the seat', mass: 12,
    explode: [0, 2.0, 0.55],
    desc: 'Two rails fixed to the cockpit structure guide the seat straight up and out during the catapult stroke, so it leaves along a set line clear of the canopy sill. Three slipper blocks on each seat beam run in the rail’s slot.',
  }, K((k) => {
    for (const s of [1, -1]) {
      const z = s * 0.262;
      k.box('steel', 0.008, 1.0, 0.044, [-0.112, 0.46, z], null, 0.001);
      for (const e of [1, -1]) { k.box('steel', 0.05, 1.0, 0.006, [-0.088, 0.46, z + e * 0.02], null, 0.001); k.box('steel', 0.006, 1.0, 0.014, [-0.063, 0.46, z + e * 0.014], null, 0.001); }
      for (let i = 0; i < 6; i++) { k.box('machined', 0.03, 0.04, 0.07, [-0.13, 0.06 + i * 0.16, z], null, 0.003); k.bolts('steel', [[-0.146, 0.06 + i * 0.16, z + 0.022], [-0.146, 0.06 + i * 0.16, z - 0.022]], 0.0035, '-x'); }
    }
  }));

  // ---------------------------------------------------------------- headbox
  P('Seat headbox (drogue & main parachute)', {
    system: 'Crew systems', material: 'Aluminium headbox: main parachute and its mortar, drogue, flip-up pitot heads, headrest pad', mass: 14,
    explode: [0, 2.45, 0],
    desc: 'Behind the pilot’s head. The main parachute is packed in the box and thrown clear by a mortar; at high speed a hemisflo ribbon drogue, pulled out first, steadies and slows the seat. Two pitot heads flip out beside the headrest as the seat leaves, so the sequencer can measure the airspeed and choose which comes first.',
  }, K((k) => {
    k.at(0, 0.86, 0, () => {
      const prof = [[-0.12, -0.09], [0.035, -0.09], [0.035, 0.03], [0.0, 0.105], [-0.04, 0.125], [-0.1, 0.125], [-0.12, 0.105]];
      for (const s of [1, -1]) k.add('seat', side(prof, [], 0.005), [0, 0, s * 0.172]);
      k.box('seat', 0.005, 0.19, 0.345, [-0.118, 0.005, 0], null, 0.001);
      k.box('seat', 0.15, 0.005, 0.345, [-0.042, -0.088, 0], null, 0.001);
      k.box('cushion', 0.13, 0.17, 0.325, [-0.048, 0.012, 0], null, 0.03);                                  // the packed canopy in its quilted container
      for (const z of [-0.1, 0, 0.1]) k.box('webbing', 0.138, 0.176, 0.018, [-0.048, 0.012, z], null, 0.03);  // its closing straps
      k.box('leather', 0.03, 0.105, 0.21, [0.046, -0.03, 0], null, 0.012);                                  // headrest pad
      k.drum('gun', 0.028, 0.12, [-0.135, -0.03, 0.1], [0, 0, HALF_PI]);                                    // mortar
      k.drum('gun', 0.018, 0.14, [-0.135, -0.03, -0.12], [0, 0, HALF_PI]);                                  // drogue gun
      k.drum('orange', 0.034, 0.1, [-0.14, 0.0, -0.05], [0, 0, HALF_PI]);                                   // drogue container
      for (const s of [1, -1]) {                                                                          // pitot heads, folded back
        k.tube('steel', [[-0.05, 0.1, s * 0.185], [-0.02, 0.12, s * 0.2], [0.02, 0.125, s * 0.205]], 0.006, 10);
        k.add('steel', turned([[0, 0.011], [0.05, 0.011], [0.062, 0.007], [0.062, 0.004], [0.01, 0.004]]), [0.02, 0.125, s * 0.205]);
        k.box('anodised', 0.05, 0.03, 0.02, [-0.06, 0.09, s * 0.186], null, 0.004);
      }
      k.bolts('steel', [[0.02, -0.07, 0.175], [-0.1, -0.07, 0.175], [-0.1, 0.09, 0.175]], 0.003, 'z');
      k.bolts('steel', [[0.02, -0.07, -0.175], [-0.1, -0.07, -0.175], [-0.1, 0.09, -0.175]], 0.003, '-z');
    });
  }));

  P('Seat survival kit', {
    system: 'Crew systems', material: 'Rigid seat-pan container: survival radio, water, first aid, life raft', mass: 15,
    explode: [0.3, 1.55, 0],
    desc: 'The seat pan is a survival kit the pilot sits on; after ejection it hangs below on a lanyard and carries a radio, water, medical supplies and a life raft for a water landing.',
  }, K((k) => k.at(0.2, 0.075, 0, [0, 0, D], () => {
    k.box('yellow', 0.4, 0.075, 0.4, [0, 0.0, 0], null, 0.018);
    k.box('yellow', 0.41, 0.012, 0.41, [0, 0.012, 0], null, 0.004);
    for (const z of [-0.12, 0.12]) k.box('webbing', 0.404, 0.079, 0.03, [0, 0, z], null, 0.018);
    for (const z of [-0.12, 0.12]) k.box('steel', 0.01, 0.024, 0.042, [0.202, 0.012, z], null, 0.002);
    k.box('label', 0.1, 0.001, 0.14, [0, 0.0385, 0], null, 0.0003);
  })));

  // ---------------------------------------------------------------- propulsion
  P('Rocket catapult (CKU-5) & STAPAC pitch rocket', {
    system: 'Crew systems', material: 'CKU-5 two-stage rocket catapult; STAPAC vernier rocket on a gyro-steered mount', mass: 24,
    explode: [-0.35, 1.75, 0],
    desc: 'The CKU-5 is catapult and rocket in one tube behind the seat back: a powder charge telescopes it and pushes the seat up its rails, then the rocket motor inside lights and carries seat and pilot high enough for the parachute, even from the runway. Under the pan sits STAPAC, a small vernier rocket tilted by a pitch-rate gyro, which cancels any tumble before the drogue takes hold.',
  }, K((k) => {
    // catapult: outer tube, inner (motor) tube, clamp collars, igniter head, aft-raked nozzle at the foot
    k.add('gun', turned([[-0.46, 0], [-0.46, 0.036], [-0.44, 0.04], [0.16, 0.04], [0.16, 0.034], [0.42, 0.034], [0.43, 0.028], [0.43, 0]]), [-0.09, 0.46, 0], [0, 0, HALF_PI]);
    for (const y of [0.1, 0.38, 0.6]) k.add('machined', turned([[-0.012, 0.0405], [-0.012, 0.05], [0.012, 0.05], [0.012, 0.0405]]), [-0.09, y, 0], [0, 0, HALF_PI]);
    k.box('machined', 0.05, 0.05, 0.12, [-0.09, 0.9, 0], null, 0.006);
    k.box('machined', 0.06, 0.05, 0.12, [-0.09, 0.0, 0], null, 0.006);
    k.add('hot', turned([[0, 0.026], [0.02, 0.018], [0.055, 0.032], [0.055, 0.029], [0.02, 0.015], [0, 0.02]]), [-0.1, -0.02, 0], [0, 0, -HALF_PI - 0.5]);
    k.tube('pipe', [[-0.09, 0.88, 0.06], [-0.13, 0.8, 0.1], [-0.13, 0.5, 0.14], [-0.12, 0.3, 0.16]], 0.004, 8);
    // STAPAC: motor on its tilting cradle with the gyro beside it
    k.at(0.07, -0.05, 0, [0, 0, D], () => {
      k.drum('gun', 0.03, 0.15, [0, 0, 0.02], [0, HALF_PI, 0]);
      k.add('hot', turned([[0, 0.014], [0.012, 0.009], [0.035, 0.02], [0.035, 0.017], [0.012, 0.006]]), [-0.01, -0.026, 0.02], [0, 0, -HALF_PI - 0.35]);
      for (const z of [-0.07, 0.11]) k.add('machined', side([[-0.04, 0.045], [0.04, 0.045], [0.03, -0.03], [-0.03, -0.03]], [circle(0, 0, 0.012)], 0.006), [0, 0, z]);
      k.drum('anodised', 0.024, 0.045, [0, 0.0, -0.11], [0, HALF_PI, 0]);
      k.connector([0.024, 0, -0.11], 0.007, { cable: 0.01 });
    });
  }));

  P('Seat recovery sequencer', {
    system: 'Crew systems', material: 'Redundant digital electronic sequencer with thermal batteries', mass: 3,
    explode: [0, 1.9, -0.7],
    desc: 'A fully redundant digital sequencer reads the seat’s own pitot heads and static pressure, picks one of three recovery modes and fires each stage — drogue, main parachute, seat separation — at the right moment.',
  }, K((k) => k.at(-0.04, 0.42, -0.246, [0, HALF_PI, 0], () => {
    k.lru(0.05, 0.16, 0.1, { conns: 3, handles: 0, fins: null, cable: 0.012, r: 0.007 });
    k.tube('harness', [[0.045, -0.03, 0.02], [0.06, -0.1, 0.02], [0.03, -0.24, 0.0]], 0.005, 8);
  })));

  P('Ejection handle', {
    system: 'Crew systems', material: 'Yellow-and-black loop handle on the seat-pan front, wire-rope to the initiators', mass: 1,
    explode: [0.75, 1.75, 0],
    desc: 'The F-22 has a single ejection handle on the front of the seat between the pilot’s legs; one pull starts the whole sequence, and the canopy is blown clear before the seat moves.',
  }, K((k) => k.at(0.4, 0.02, 0, [0, 0, D], () => {
    const loop = [[0.055, 0.12, -0.055], [0.072, 0.2, -0.06], [0.082, 0.245, -0.03], [0.082, 0.245, 0.03], [0.072, 0.2, 0.06], [0.055, 0.12, 0.055]];
    k.add('yellow', tubeXYZ(loop, 0.0095, 12));
    for (let i = 0; i < 5; i++) { const f = (i - 2) * 0.018; k.add('black', new THREE.CylinderGeometry(0.0104, 0.0104, 0.007, 14).rotateX(HALF_PI), [0.082, 0.245, f]); }
    k.box('seat', 0.02, 0.035, 0.15, [0.062, 0.105, 0], null, 0.005);
    k.bolts('steel', [[0.072, 0.105, 0.06], [0.072, 0.105, -0.06]], 0.004, 'x', screw);
    k.add('steel', drum(0.004, 0.12), [0.0, 0.095, 0.05]); k.add('steel', drum(0.004, 0.12), [0.0, 0.095, -0.05]);
  })));
}
