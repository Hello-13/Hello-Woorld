// F-22A landing gear, broken into the components a maintainer would name: for the steerable nose
// gear and each main gear, the oleo shock strut, torque links, folding drag (or side) brace with its
// downlock, retraction actuator, uplock, wheel / tyre / carbon brake and doors with their actuators,
// plus the arresting hook. The kinematics are solved in layout.js (FR.GEAR, gearRotation): each leg
// turns about its trunnion axis, the nose oleo shortens as it swings forward and the main wheel's stub
// axle turns on a knuckle at the foot so the wheel lies almost flat in the wing root. Every brace and
// actuator is a live linkage: its airframe end stays on its fitting while the leg swings, the brace
// folds at its knee and the actuator telescopes. Retraction geometry is estimated from photographs,
// the T.O. 00-105E-9 drawings and the NAWDC views; it is not published.

import * as THREE from 'three';
import { mesh } from '../../engine/assembly.js';
import { roundSegments } from '../../engine/geometry.js';
import { F } from './materials.js';
import * as FR from './frame.js';
import { merge, slab, hinge, toothedGrid, platePoly, ribbedPlate } from './util.js';
import { turned } from '../../engine/kit.js';
import { wheelKit, tyreGeo, uplock, proxSensor, switchPanel, arrestingHook, driveAdapter } from './fittings.js';
import { along, kitGroup, plateXY, lug, clevis, pin, forging, union, torqueLink, braceLink, jackBarrel, rodEnd } from './hardware.js';

const { X, lerp, smooth } = FR;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
/** Station point [s, y, z] → model Vector3 (z times side). */
const S3 = (p, side = 1) => V(X(p[0]), p[1], side * p[2]);
/** Station direction → model direction (s runs opposite to x). */
const D3 = (d, side = 1) => V(-d[0], d[1], side * d[2]).normalize();

/** A round cylinder (as THREE.CylinderGeometry) with as many segments as its radius needs to look round up close. */
const cylR = (rTop, rBottom, h) => new THREE.CylinderGeometry(rTop, rBottom, h, roundSegments(Math.max(rTop, rBottom)));

/** Wheel about the local z axis, its outboard face toward `out` (±1): radial tyre, forged split wheel, carbon brake. */
function wheelMeshes(R, W, brake, out = 1) {
  const g = kitGroup((k) => k.at(0, 0, 0, [0, -out * Math.PI / 2, 0], () => wheelKit(k, R, W, brake)));
  g.add(mesh(tyreGeo(R, W).rotateY(-Math.PI / 2), F.tyre()));
  return g;
}

/** Cylinder between two Vector3 points (at least `seg` segments round, more where its radius needs them). */
function rodV(a, b, r, seg = 10) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r, r, len, Math.max(seg, roundSegments(r)));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5);
  return g.translate(m.x, m.y, m.z);
}

/** Box centred at c with its edges along the (orthonormal) axes ex, ey, ez and sizes sx, sy, sz. */
function boxAlong(c, ex, ey, ez, sx, sy, sz) {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  // (a left-handed basis would mirror the box and turn its faces inside out, so the near faces were culled and the
  // part showed its dark inner side; the box is symmetric, so the third axis can simply be reversed)
  const m = new THREE.Matrix4().makeBasis(ex, ey, ez);
  if (m.determinant() < 0) m.makeBasis(ex, ey, ez.clone().negate());
  g.applyMatrix4(m);
  return g.translate(c.x, c.y, c.z);
}

/** A unit-length rod mesh (along +y, centred) that `place` stretches between two points. */
function unitRod(r, mat, seg = 10) { return mesh(new THREE.CylinderGeometry(r, r, 1, Math.max(seg, roundSegments(r))), mat); }
const tmpD = new THREE.Vector3(), tmpM = new THREE.Vector3();
function place(m, a, b, len = null) {
  tmpD.subVectors(b, a);
  const L = Math.max(1e-4, tmpD.length());
  tmpD.multiplyScalar(1 / L);
  const l = len ?? L;
  m.position.copy(tmpM.copy(a).addScaledVector(tmpD, l / 2));
  m.quaternion.setFromUnitVectors(UP, tmpD);
  m.scale.set(1, l, 1);
}

/** Knee of a two-link brace from F to A (links l1, l2), broken toward `bend`. */
const kU = new THREE.Vector3(), kB = new THREE.Vector3();
function knee(Fp, A, l1, l2, bend, out) {
  kU.subVectors(A, Fp);
  const d = Math.max(1e-4, kU.length());
  kU.multiplyScalar(1 / d);
  const along = Math.min(l1, (l1 * l1 - l2 * l2 + d * d) / (2 * d));
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  kB.copy(bend).addScaledVector(kU, -bend.dot(kU)).normalize();
  return out.copy(Fp).addScaledVector(kU, along).addScaledVector(kB, h);
}

/** Pivot group for a moving assembly: the group sits at p, its contents are given in model coordinates. */
function pivotAt(p) {
  const pivot = new THREE.Group();
  pivot.position.copy(p);
  const inner = new THREE.Group();
  inner.position.copy(p).negate();
  pivot.add(inner);
  return { pivot, inner };
}

/** Put an object drawn along +x (pins along z) at a, pointing at b, its pins along lat. */
const aX = new THREE.Vector3(), aY = new THREE.Vector3(), aZ = new THREE.Vector3(), aM = new THREE.Matrix4();
function aim(o, a, b, lat) {
  aX.subVectors(b, a).normalize();
  aZ.copy(lat).addScaledVector(aX, -lat.dot(aX));
  if (aZ.lengthSq() < 1e-6) aZ.set(0, 1, 0).addScaledVector(aX, -aX.y);
  aZ.normalize(); aY.crossVectors(aZ, aX);
  o.position.copy(a); o.quaternion.setFromRotationMatrix(aM.makeBasis(aX, aY, aZ));
}
const LAT = V(0, 0, 1);
/** Telescoping jack: barrel from its fitting, chromed rod with its bearing eye at the moving end. */
function jackMeshes(rBarrel, rRod, barLen) { return { bar: kitGroup((k) => jackBarrel(k, barLen, rBarrel, rRod)), rod: unitRod(rRod, F.chrome(), 24), eye: kitGroup((k) => rodEnd(k, rRod)), rRod }; }
function placeJack(j, Fp, A, barLen, rodStart = 0.06) {
  aim(j.bar, Fp, A, LAT); aim(j.eye, A, Fp, LAT);
  tmpM.subVectors(A, Fp).normalize();
  const n = tmpM.clone();
  place(j.rod, n.clone().multiplyScalar(rodStart).add(Fp), n.multiplyScalar(-j.rRod * 2.4).add(A));
}

/** Over-centre downlock at a brace's knee, painted yellow: two rocker plates, lock spring and its release cylinder. */
function downlock(k, r) {
  for (const s of [1, -1]) k.add('yellow', plateXY([[-r * 1.5, -r * 0.5], [-r * 1.5, r * 0.5], [0, r * 1.05], [r * 1.5, r * 0.5], [r * 1.5, -r * 0.5], [0, -r * 0.85]], [], r * 0.2, r * 0.05), [0, 0, s * r * 1.75]);
  k.add('yellow', turned([[-r * 1.7, 0], [-r * 1.7, r * 0.26], [r * 1.7, r * 0.26], [r * 1.7, 0]]), [r * 1.1, r * 0.1, 0], [0, -Math.PI / 2, 0]);
  const pts = []; for (let i = 0; i <= 90; i++) { const a = (i / 90) * Math.PI * 18; pts.push(V(r * (0.2 + (i / 90) * 2.4), r * 1.45 + Math.cos(a) * r * 0.26, Math.sin(a) * r * 0.26)); }
  k.add('steel', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 260, r * 0.055, 6));
  k.add('steel', turned([[r * 0.05, 0], [r * 0.05, r * 0.13], [r * 3.0, r * 0.13], [r * 3.0, 0]]), [0, r * 1.45, 0]);
  k.bolts('steel', [[-r * 1.0, 0, r * 1.86], [r * 1.0, 0, r * 1.86]], r * 0.11, 'z');
}

export function buildGear(ctx) {
  const { P, anim } = ctx;
  anim.gearLinks = [];
  const legSet = [];                                   // (ku) → leg pivots and knuckles
  const setLeg = (pivot, key, side) => { const k = new THREE.Vector3(); return (ku) => { const r = FR.gearRotation(key, ku, side); k.set(-r.k[0], r.k[1], r.k[2]).normalize(); pivot.quaternion.setFromAxisAngle(k, -r.angle); }; };
  /** Leg-fixed point p (model coords, gear down) at retraction ku. */
  const legPt = (key, side) => { const q = new THREE.Quaternion(), k = new THREE.Vector3(); return (p, ku, out = new THREE.Vector3()) => { const r = FR.gearRotation(key, ku, side); const T = S3(r.T); k.set(-r.k[0], r.k[1], r.k[2]).normalize(); q.setFromAxisAngle(k, -r.angle); return out.copy(p).sub(T).applyQuaternion(q).add(T); }; };

  // ================================================================== nose gear (retracts forward under the cockpit floor)
  {
    const G = FR.GEAR.nose, NF = FR.NOSE_FIT, NW = FR.NOSE_WELL;
    const Ts = G.trunnion, T = S3(Ts), Rn = G.r, Wn = G.w;
    const axD = [G.axleS, FR.GROUND + Rn, 0];
    const u = D3([axD[0] - Ts[0], axD[1] - Ts[1], 0]);                 // down the leg (model)
    const aft = V(1, 0, 0).addScaledVector(u, -u.x).normalize().negate(); // perpendicular to the leg, toward +s (aft)
    const lat = V(0, 0, 1);
    const at = (t, a = 0, z = 0) => T.clone().addScaledVector(u, t).addScaledVector(aft, a).add(V(0, 0, z));
    const Lg = G.legLength;
    const lp = legPt('nose', 1);
    const pivots = [];
    const legGroup = () => { const g = pivotAt(T); pivots.push(g.pivot); return g; };
    const sliders = [];
    const slideGroup = (parent) => { const g = new THREE.Group(); parent.add(g); sliders.push(g); return g; };

    // shock strut: trunnion cross-tube in bearings on the well's side walls, outer cylinder, steering collar, chromed
    // piston and the fork (yoke) round the wheel, with the axle across it
    const s1 = legGroup();
    // (drawn down the leg: x from the trunnion to the axle, y forward, z to the right)
    const fwd = aft.clone().negate(), wall = NW.wall - 0.005;
    const leg = (fn) => kitGroup((k) => along(k, T, at(1), fwd, fn));
    s1.inner.add(leg((k) => {
      // trunnion cross-tube with its gusseted blend into the outer cylinder
      k.add('gear', turned([[-wall, 0], [-wall, 0.034], [-wall + 0.03, 0.034], [-wall + 0.034, 0.04], [-0.075, 0.042], [0.075, 0.042], [wall - 0.034, 0.04], [wall - 0.03, 0.034], [wall, 0.034], [wall, 0]]), null, [0, -Math.PI / 2, 0]);
      for (const y of [0.03, -0.03]) k.add('gear', plateXY([[-0.035, -0.17], [-0.035, 0.17], [0.015, 0.17], [0.17, 0.062], [0.17, -0.062], [0.015, -0.17]], [[[0.012, 0.125], [0.012, 0.072], [0.075, 0.072]], [[0.012, -0.125], [0.012, -0.072], [0.075, -0.072]]], 0.016, 0.002), [0, y, 0], [Math.PI / 2, 0, 0]);
      k.add('gear', turned([[-0.062, 0], [-0.062, 0.036], [-0.045, 0.058], [0.12, 0.063], [0.2, 0.058], [0.27, 0.058], [0.285, 0.068], [0.298, 0.068], [0.298, 0.055]]));
      k.add('steel', turned([[-0.066, 0], [-0.075, 0.012], [-0.092, 0.012], [-0.092, 0]], 6));                                   // nitrogen charging valve
      // steering collar: a split, bolted housing turning on the cylinder, and the gland nut under it
      k.add('machined', turned([[0.3, 0.06], [0.3, 0.082], [0.306, 0.086], [0.364, 0.086], [0.37, 0.082], [0.37, 0.06]]));
      for (const x of [0.312, 0.358]) k.add('steel', turned([[x - 0.004, 0.085], [x - 0.004, 0.0885], [x + 0.004, 0.0885], [x + 0.004, 0.085]]));
      for (const s of [1, -1]) { k.box('machined', 0.056, 0.02, 0.03, [0.335, 0, s * 0.092], null, 0.003); k.bolts('steel', [[0.32, 0.011, s * 0.096], [0.35, 0.011, s * 0.096]], 0.0042, 'y'); }
      k.add('steel', turned([[0.372, 0.048], [0.372, 0.066], [0.392, 0.066], [0.398, 0.06], [0.398, 0.0465]], 12));
      // drag-brace clevis (front) and the retraction jack's arm (right)
      k.at(NF.brace.at, 0.045, 0, [0, 0, Math.PI / 2], () => clevis(k, 'gear', 0.03, 0.026, 0.034, 0.03, 0.014));
      k.at(NF.jack.at - 0.0, 0, 0, [0, -Math.PI / 2, 0], () => { k.add('gear', turned([[0.04, 0.044], [0.075, 0.032], [NF.jack.z - 0.024, 0.026], [NF.jack.z - 0.024, 0]])); k.add('steel', turned([[NF.jack.z - 0.03, 0.013], [NF.jack.z + 0.026, 0.013], [NF.jack.z + 0.026, 0]])); k.add('machined', turned([[NF.jack.z + 0.018, 0], [NF.jack.z + 0.018, 0.021], [NF.jack.z + 0.03, 0.021], [NF.jack.z + 0.03, 0]], 6)); });
      // hydraulic lines and the harness clipped down the cylinder, data plate, torque-link lug (aft)
      for (const [z, r, m] of [[-0.03, 0.005, 'pipe'], [-0.015, 0.005, 'pipe'], [0.004, 0.0065, 'black']]) k.tube(m, [[-0.03, -0.05, z * 1.4], [0.03, -0.072, z], [0.15, -0.071, z], [0.27, -0.07, z], [0.3, -0.096, z]], r, 10);
      for (const x of [0.06, 0.16, 0.25]) k.box('steel', 0.01, 0.018, 0.055, [x, -0.071, -0.013], null, 0.0015);
      k.box('label', 0.05, 0.001, 0.03, [0.1, 0.0635, 0.0], null, 0.0003);
      for (const s of [1, -1]) k.box('machined', 0.04, 0.03, 0.008, [0.385, -0.068, s * 0.0045 * 1.0], null, 0.002);
    }));
    const sl1 = slideGroup(s1.inner);
    sl1.add(leg((k) => {
      k.add('chrome', turned([[0.36, 0], [0.36, 0.045], [0.6, 0.045], [0.6, 0]]));
      // forged fork: crown and two arms in one piece, boss for the piston, towing lugs, axle with its nuts
      k.add('gear', turned([[0.585, 0.047], [0.585, 0.058], [0.592, 0.062], [0.632, 0.066], [0.655, 0.05], [0.662, 0]]));
      for (const s of [1, -1]) {
        k.add('gear', forging([[0.628, 0, 0.034, 0.05], [0.632, s * 0.06, 0.03, 0.049], [0.66, s * 0.108, 0.022, 0.046], [0.72, s * 0.123, 0.0145, 0.042], [0.82, s * 0.123, 0.0125, 0.034], [Lg - 0.045, s * 0.123, 0.0135, 0.034]]));
        k.at(Lg, 0, s * 0.123, [0, -s * Math.PI / 2, 0], () => {
          k.add('gear', turned([[-0.015, 0.02], [-0.015, 0.046], [0.012, 0.046], [0.018, 0.04], [0.018, 0.02]]));
          k.add('machined', turned([[0.018, 0], [0.018, 0.031], [0.032, 0.031], [0.036, 0.026], [0.036, 0]], 6));
          k.bolts('steel', [[0.018, 0.036, 0]], 0.0035, 'x');
        });
        k.at(0.75, 0.04, s * 0.123, [0, 0, Math.PI / 2], () => lug(k, 'gear', 0.018, 0.015, 0.02, 0.016));                          // towing lug
      }
      k.add('steel', turned([[-0.11, 0], [-0.11, 0.028], [0.11, 0.028], [0.11, 0]]), [Lg, 0, 0], [0, -Math.PI / 2, 0]);
      k.add('steel', turned([[0.15, 0], [0.15, 0.013], [0.163, 0.013], [0.163, 0]]), [Lg, 0, 0], [0, Math.PI / 2, 0]);               // uplock roller on the left arm
      k.at(0.635, -0.048, 0, [0, 0, -Math.PI / 2], () => { for (const s of [1, -1]) lug(k, 'gear', 0.012, 0.014, 0.018, 0.008, { z: s * 0.0045 }); });
    }));
    P('Nose gear shock strut', {
      system: 'Landing gear', material: 'Steel oleo-pneumatic strut (AerMet 100 per GlobalSecurity), chromed piston, forged fork', mass: 85,
      explode: [0.4, -0.85, 0],
      desc: 'A single-wheel oleo-pneumatic strut: nitrogen and hydraulic oil inside it absorb the landing and taxi loads. A forged fork carries the wheel on an axle across its arms, as photographs show. The trunnion is at the aft end of the well, 0.2 m behind the axle, so the leg rakes forward; it retracts FORWARD into the well under the cockpit floor (T.O. 00-105E-9 side view, photographs), and the oleo is drawn 0.2 m shorter on the way up so the wheel fits the 1.6 m well (shortening estimated).',
    }, s1.pivot);

    // taxi / landing light on the fork's crown, facing forward
    {
      const g = legGroup(), sl = slideGroup(g.inner);
      const c = at(0.645, -0.095);
      const body = kitGroup((k) => k.at(c.x, c.y, c.z, () => {
        k.add('boxLight', turned([[-0.012, 0], [-0.012, 0.018], [0.0, 0.03], [0.022, 0.044], [0.03, 0.05], [0.058, 0.05], [0.062, 0.047], [0.062, 0.041], [0.05, 0.04]]));
        k.add('chrome', turned([[0.054, 0.04], [0.04, 0.034], [0.028, 0.022], [0.024, 0.008], [0.024, 0]]));                         // reflector
        for (let i = 0; i < 6; i++) k.add('boxLight', new THREE.BoxGeometry(0.02, 0.09, 0.0022), [0.008, 0, -0.03 + i * 0.012]);
        k.boltRing('steel', 6, 0.0455, 0.062, 0.0018);
        for (const s of [1, -1]) k.box('steel', 0.05, 0.014, 0.004, [-0.004, 0, s * 0.05], null, 0.001);
        k.tube('black', [[-0.012, 0.008, 0], [-0.03, 0.02, 0.01], [-0.03, 0.06, 0.03]], 0.004, 8);
      }));
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.041, 48).rotateY(Math.PI / 2).translate(c.x + 0.0555, c.y, c.z), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff2d8, emissiveIntensity: 0 }));
      lamp.userData.fx = true;
      sl.add(body, lamp);
      anim.taxiLight = lamp.material;
      P('Taxi / landing light', {
        system: 'Electrical', material: 'Sealed lamp on the nose strut, 28 V DC', mass: 2,
        explode: [1.1, -0.75, 0.3],
        desc: 'The jet\'s one forward-facing white light, on the nose leg\'s fork so it stows inside the well with the gear. Like the other lights it runs from the 28 V DC buses fed by the 270 → 28 V converter-regulators; it comes on only with the gear down.',
      }, g.pivot);
    }
    // weight-on-wheels switch on the front of the cylinder, above the fork and well clear of the tyre
    {
      const g = legGroup();
      const Wo = G.wow, c = S3(FR.wowCentre(G));
      g.inner.add(kitGroup((k) => { k.at(c.x, c.y, c.z, () => proxSensor(k, ...Wo.box)); const e = at(0.26, -0.06, Wo.dz * 0.6); k.tube('black', [[c.x - 0.02, c.y, c.z], [(c.x + e.x) / 2 - 0.008, (c.y + e.y) / 2, (c.z + e.z) / 2], [e.x, e.y, e.z]], 0.004, 8); }));
      P('Nose gear weight-on-wheels switch', {
        system: 'Landing gear', material: 'Proximity sensor on the strut, redundant channels', mass: 1,
        explode: [1.0, -1.3, 0.45],
        desc: 'Senses when the oleo compresses under load. Weight-on-wheels interlocks stop the gear retracting on the ground; in a 2018 mishap the jet sensed weight off wheels at 135 KCAS after rotating early, and the gear came up before it could fly.',
      }, g.pivot);
    }
    {
      const g = legGroup();
      // twin steering cylinders across the back of the collar, rack housing between them, servo valve and its lines
      g.inner.add(leg((k) => {
        k.box('machined', 0.06, 0.03, 0.07, [0.335, -0.1, 0.05], null, 0.005);
        for (const x of [0.317, 0.353]) k.at(x, -0.118, 0.05, [0, -Math.PI / 2, 0], () => {
          k.add('hyd', turned([[-0.055, 0], [-0.055, 0.0135], [-0.05, 0.0155], [0.05, 0.0155], [0.055, 0.0135], [0.055, 0]]));
          for (const e of [1, -1]) k.add('machined', turned([[e * 0.05, 0], [e * 0.05, 0.017], [e * 0.062, 0.017], [e * 0.062, 0]], 6));
        });
        k.box('anodised', 0.042, 0.022, 0.05, [0.335, -0.143, 0.05], null, 0.003);
        k.connector([0.335, -0.143, 0.075], 0.008, { rot: [0, -Math.PI / 2, 0], cable: 0.02 });
        k.bolts('steel', [[0.319, -0.154, 0.034], [0.351, -0.154, 0.034], [0.319, -0.154, 0.066], [0.351, -0.154, 0.066]], 0.0025, '-y');
        for (const x of [0.324, 0.346]) k.tube('pipe', [[x, -0.143, 0.026], [x, -0.14, 0.01], [x - 0.05, -0.11, -0.01], [0.25, -0.078, -0.02]], 0.0035, 8);
      }));
      P('Nose-wheel steering unit', {
        system: 'Landing gear', material: 'Hydraulic steering collar and actuator, electrically commanded', mass: 14,
        explode: [0.75, -0.6, 0.45],
        desc: 'A collar on the strut with a hydraulic actuator behind it turns the nose wheel on command from the rudder pedals through the vehicle-management system; it centres the wheel before the leg retracts.',
      }, g.pivot);
    }
    // torque links behind the strut: a scissor from the cylinder's lower collar to the fork, folding as the oleo shortens
    const tq = { g: legGroup(), up: kitGroup((k) => torqueLink(k, 0.135, 0.07, 0.018, 0.0125)), lo: kitGroup((k) => torqueLink(k, 0.135, 0.07, 0.018, 0.0125, true)), pin: kitGroup((k) => pin(k, 0, 0, 0.05, 0.006)) };
    tq.g.inner.add(tq.up, tq.lo, tq.pin);
    const tqA = at(0.385, 0.075), tqB0 = at(0.635, 0.06), tqL = 0.135, tqTmp = new THREE.Vector3(), tqK = new THREE.Vector3();
    P('Nose gear torque links', {
      system: 'Landing gear', material: 'Forged steel scissor links', mass: 5,
      explode: [0.95, -1.05, 0.2],
      desc: 'A scissor linkage between the cylinder and the fork lets the oleo compress (and shorten on retraction) while keeping the fork from turning on the piston, so steering commands reach the wheel.',
    }, tq.g.pivot);

    const gW = legGroup(), slW = slideGroup(gW.inner);
    const wheel = new THREE.Group(); wheel.position.copy(at(Lg));
    wheel.add(wheelMeshes(Rn, Wn, false));
    slW.add(wheel);
    P('Nose wheel & tyre', {
      system: 'Landing gear', material: 'Aluminium wheel, nitrogen-filled radial tyre (23.5 × 7.5 R10, 22-ply, 290 psi)', mass: 32,
      explode: [0.6, -1.1, 0],
      desc: `A single nose wheel on a 23.5 × 7.5 R10 radial tyre (Michelin's F-22 data: 22-ply, rated for 14,000 lb at 290 psi and 248 mph). Like all military jet tyres it is filled with dry nitrogen, which does not support combustion and keeps its pressure steady through big temperature swings.`,
    }, gW.pivot);
    legSet.push((ku) => {
      const r = FR.gearRotation('nose', ku), q = new THREE.Quaternion().setFromAxisAngle(V(-r.k[0], r.k[1], r.k[2]).normalize(), -r.angle);
      for (const p of pivots) p.quaternion.copy(q);
      const sh = FR.noseShrink(ku);
      for (const g of sliders) g.position.copy(u).multiplyScalar(-sh);
      const B = tqTmp.copy(tqB0).addScaledVector(u, -sh);
      knee(tqA, B, tqL, tqL, aft, tqK);
      aim(tq.up, tqA, tqK, LAT); aim(tq.lo, B, tqK, LAT); tq.pin.position.copy(tqK);
    });

    // drag brace ahead of the leg, from a fitting under the cockpit floor to the cylinder's front lug; locked straight
    // with the gear down, it breaks aft and up at the knee as the leg swings forward
    {
      const Fp = S3(NF.brace.fit), Ad = at(NF.brace.at, -0.075), dD = Fp.distanceTo(Ad), l1 = NF.brace.alpha * dD, l2 = dD - l1;
      const up = kitGroup((k) => braceLink(k, 'gear', l1, 0.024)), lo = kitGroup((k) => braceLink(k, 'gear', l2, 0.022)), lock = kitGroup((k) => downlock(k, 0.03));
      const fit = mesh(merge([new THREE.BoxGeometry(0.09, NW.roof - Fp.y + 0.02, 0.12).translate(Fp.x, (NW.roof + Fp.y) / 2, 0), cylR(0.02, 0.02, 0.14).rotateX(Math.PI / 2).translate(Fp.x, Fp.y, 0)]), F.tiDull());
      P('Nose gear drag brace & downlock', {
        system: 'Landing gear', material: 'Steel two-piece folding brace, spring-loaded downlock', mass: 18,
        explode: [0.6, -0.55, 0.55],
        desc: 'A folding brace from a fitting under the cockpit floor to the front of the strut holds the leg against drag loads. Locked straight with the gear down (the yellow downlock at the knee), it breaks at the knee — aft and upward — and folds as the leg swings up and forward (arrangement estimated).',
      }, [up, lo, lock, fit]);
      const bend = V(-1, 1, 0).normalize(), A = new THREE.Vector3(), K = new THREE.Vector3();
      anim.gearLinks.push((ku) => { lp(Ad, ku, A); knee(Fp, A, l1, l2, bend, K); aim(up, Fp, K, LAT); aim(lo, K, A, LAT); aim(lock, K, Fp, LAT); });
    }
    // retraction jack beside the wheel (right), from a fitting under the cockpit floor to the strut's side lug
    {
      const Fp = S3(NF.jack.fit), Ad = at(NF.jack.at, 0, NF.jack.z);
      const barLen = Math.min(Fp.distanceTo(Ad), Fp.distanceTo(lp(Ad, 1))) - 0.09, j = jackMeshes(0.04, 0.022, barLen);
      const fit = mesh(new THREE.BoxGeometry(0.1, NW.roof - Fp.y + 0.02, 0.08).translate(Fp.x, (NW.roof + Fp.y) / 2, Fp.z), F.tiDull());
      P('Nose gear retraction actuator', {
        system: 'Landing gear', material: 'Hydraulic jack, 4,000 psi', mass: 12,
        explode: [0.35, -0.3, -0.5],
        desc: 'A hydraulic jack beside the wheel, from a fitting under the forward cockpit floor to a lug on the side of the strut, pulls the leg up and forward into its well; hydraulic pressure also holds the gear down until the downlock engages.',
      }, [j.bar, j.rod, j.eye, fit]);
      const A = new THREE.Vector3();
      anim.gearLinks.push((ku) => { lp(Ad, ku, A); placeJack(j, Fp, A, barLen, 0.1); });
    }
    // uplock on a bracket from the well roof beside the stowed wheel (left), its hook round the fork's roller
    {
      const Rs = lp(at(Lg - FR.noseShrink(1), 0, -0.15), 1);
      const zU = NF.uplock.z, top = NW.roof, bot = Rs.y + 0.04;
      const hook = kitGroup((k) => {
        k.box('machined', 0.05, top - bot - 0.06, 0.012, [Rs.x, (top + bot) / 2 + 0.05, zU], null, 0.002);
        for (const dx of [-0.028, 0.028]) k.box('machined', 0.006, top - bot - 0.06, 0.036, [Rs.x + dx, (top + bot) / 2 + 0.05, zU], null, 0.0015);
        k.box('machined', 0.1, 0.012, 0.07, [Rs.x, top - 0.006, zU], null, 0.002);
        k.bolts('steel', [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([i, j]) => [Rs.x + i * 0.038, top - 0.012, zU + j * 0.025]), 0.004, '-y');
        k.at(Rs.x, Rs.y, -0.15, () => uplock(k, 0.022));
      });
      P('Nose gear uplock', {
        system: 'Landing gear', material: 'Steel hook with hydraulic release and manual (free-fall) release', mass: 3,
        explode: [0.0, 0.35, -0.35],
        desc: 'A hook on a bracket from the roof of the well, beside the stowed wheel, latches a roller on the fork so no hydraulic pressure is needed to hold the leg up; for emergency extension stored-energy-system air releases it (T.O. 00-105E-9) and the gear falls and locks under its own weight and the airflow (position estimated).',
      }, hook);
    }
    // external canopy switch and the canopy's manual drive adapter on the well's forward left side wall (T.O. 00-105E-9:
    // "located in the nose wheel well on the forward left sidewall"; the manual adapter takes a drill or hand tool)
    {
      const sC = NW.front + 0.08, zC = -(NW.wall - 0.015);
      P('External canopy switch & manual drive adapter', {
        system: 'Crew systems', material: 'Switch box and 3/8 in square-drive adapter in the nose-wheel well', mass: 1,
        explode: [0.9, -0.5, -0.6],
        desc: 'On the forward left side wall of the nose-wheel well: the external canopy up / hold / down switch and the adapter where a ground crew can drive the canopy actuator by hand or with a power drill (T.O. 00-105E-9 rescue information; positions approximate).',
      }, kitGroup((k) => {
        k.at(X(sC), -0.30, zC, [0, -Math.PI / 2, 0], () => switchPanel(k, 0.03, 0.1, 0.12, 1, 1));
        k.at(X(sC + 0.12), -0.30, zC, [0, -Math.PI / 2, 0], () => driveAdapter(k));
      }));
    }
    // trunnion fittings on the well's side walls
    P('Nose gear trunnion fittings', {
      system: 'Landing gear', material: 'Titanium bearing housings on the well side walls', mass: 6,
      explode: [0.1, -0.2, 0.6],
      desc: 'Bearing housings on both side walls of the well at its aft end carry the nose leg\'s trunnion cross-tube; the leg pivots here as it swings forward.',
    }, kitGroup((k) => { for (const sd of [1, -1]) k.at(T.x, T.y, sd * (NW.wall + 0.0075), [0, -sd * Math.PI / 2, 0], () => {
      k.add('tiDull', turned([[-0.0175, 0.037], [-0.0175, 0.056], [-0.004, 0.06], [-0.004, 0.036]]));
      k.box('tiDull', 0.012, 0.17, 0.17, [0.004, 0, 0], null, 0.003);
      k.add('steel', turned([[-0.0185, 0.0345], [-0.0185, 0.042], [0.01, 0.042], [0.01, 0.0345]]));
      k.bolts('steel', [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0]].map(([a, b]) => [-0.002, a * 0.068, b * 0.068]), 0.0055, '-x');
    }); }));
  }

  // ================================================================== main gears (swing outward and up into the wing roots)
  for (const side of [1, -1]) {
    const R = side > 0 ? 'right' : 'left';
    const G = FR.GEAR.main, MF = FR.MAIN_FIT, W = FR.MAIN_WELL;
    const Rm = G.r, Wm = G.w;
    const T = S3(G.trunnion, side), Fd = S3(G.foot, side);
    const u = Fd.clone().sub(T).normalize(), Lg = G.legLength;
    const kAx = D3(G.k, side);                                     // trunnion axis (model; for the left, mirrored)
    const aft = V(1, 0, 0).addScaledVector(u, -u.x).normalize().negate();   // perpendicular to the leg, aft
    const out = new THREE.Vector3().crossVectors(aft, u).multiplyScalar(side).normalize();    // perpendicular, outboard
    const at = (t, a = 0, o = 0) => T.clone().addScaledVector(u, t).addScaledVector(aft, a).addScaledVector(out, o);
    const kPerp = kAx.clone().addScaledVector(u, -kAx.dot(u)).normalize();
    const w3 = new THREE.Vector3().crossVectors(u, kPerp).normalize();
    const lp = legPt('main', side);
    const pivots = [];
    const legGroup = () => { const g = pivotAt(T); pivots.push(g.pivot); return g; };
    // knuckle at the foot: turns the stub axle (and the wheel) as the leg swings
    const qAx = D3(G.knuckleAxis, side), knuckles = [];
    const knuckleGroup = (parent) => { const g = pivotAt(Fd); parent.add(g.pivot); knuckles.push(g.pivot); return g.inner; };
    const stubDir = V(0, 0, side);

    // shock strut: trunnion tube along the trunnion axis (its ends in the bulkhead web's and the gear beam's
    // bearings), the yoke down to the outer cylinder, chromed piston, axle fork at the foot holding the knuckle pin
    const sA = legGroup();
    // lugs: side brace (toward its fitting), retraction jack (toward the gear beam)
    const braceFit = S3(MF.brace.fit, side), jackFit = S3(MF.jack.fit, side);
    // a lug points between the directions of its fitting as seen from the leg gear down and stowed, so the brace or
    // jack meets it from the lug's side in both
    const qUp = new THREE.Quaternion().setFromAxisAngle(V(-FR.gearRotation('main', 1, side).k[0], FR.gearRotation('main', 1, side).k[1], FR.gearRotation('main', 1, side).k[2]).normalize(), -FR.gearRotation('main', 1, side).angle);
    const lugDir = (Fp, t) => {
      const perp = (d) => d.addScaledVector(u, -d.dot(u)).normalize();
      const d0 = perp(Fp.clone().sub(at(t))), d1 = perp(Fp.clone().sub(T).applyQuaternion(qUp.clone().invert()).add(T).sub(at(t)));
      return d0.add(d1).normalize();
    };
    const bLug = at(MF.brace.at).addScaledVector(lugDir(braceFit, MF.brace.at), 0.11), jLug = at(MF.jack.at).addScaledVector(lugDir(jackFit, MF.jack.at), 0.11);
    const fwdM = aft.clone().negate(), leg = (fn) => kitGroup((k) => along(k, T, Fd, fwdM, fn)), HPI = Math.PI / 2;
    sA.inner.add(kitGroup((k) => {
      // trunnion tube, stepped down to its two bearing journals
      const b0 = MF.bearing[0] - 0.01, b1 = MF.bearing[1] + 0.02;
      along(k, T, T.clone().add(kAx), u, () => k.add('gear', turned([[b0, 0], [b0, 0.043], [b0 + 0.05, 0.043], [b0 + 0.056, 0.052], [b1 - 0.062, 0.052], [b1 - 0.056, 0.043], [b1, 0.043], [b1, 0]])));
      // yoke: two webs from the trunnion tube down to the outer cylinder, tied by a rim
      along(k, T, Fd, kPerp, () => {
        const o = [[-0.045, -0.05], [-0.045, 0.2], [0.02, 0.215], [0.2, 0.082], [0.25, 0.066], [0.25, -0.066], [0.02, -0.066]];
        for (const z of [0.036, -0.036]) k.add('gear', plateXY(o, [[[0.03, 0.165], [0.03, 0.086], [0.135, 0.086]]], 0.02, 0.003), [0, 0, z]);
        k.box('gear', 0.235, 0.02, 0.078, [0.106, 0.146, 0], [0, 0, -Math.atan2(0.133, 0.18)], 0.004);
        k.bolts('steel', [[0.02, 0.19, 0.047], [0.2, 0.05, 0.047], [0.225, -0.045, 0.047]], 0.005, 'z');
      });
      along(k, T, Fd, fwdM, () => {
        k.add('gear', turned([[-0.03, 0], [-0.03, 0.04], [0.0, 0.058], [0.18, 0.062], [0.205, 0.071], [0.225, 0.071], [0.232, 0.066], [0.3, 0.066], [0.307, 0.071], [0.325, 0.071], [0.332, 0.066], [0.43, 0.066], [0.437, 0.0745], [0.46, 0.0745], [0.46, 0.056]]));
        k.add('steel', turned([[0.46, 0.055], [0.46, 0.07], [0.476, 0.07], [0.482, 0.064], [0.482, 0.0565]], 12));                          // gland nut
        k.add('chrome', turned([[0.45, 0], [0.45, 0.055], [Lg - 0.1, 0.055], [Lg - 0.1, 0]]));
        k.add('gear', turned([[Lg - 0.125, 0.057], [Lg - 0.125, 0.066], [Lg - 0.115, 0.071], [Lg - 0.06, 0.071], [Lg - 0.03, 0.05]]));
        // brake and utility lines, harness, clips and data plate on the aft side
        for (const [z, r, m] of [[-0.02, 0.006, 'pipe'], [0.0, 0.006, 'pipe'], [0.02, 0.007, 'black']]) k.tube(m, [[0.02, -0.08, z], [0.18, -0.08, z], [0.42, -0.084, z], [0.5, -0.1, z * 1.6], [Lg - 0.16, -0.1, z * 1.6], [Lg - 0.1, -0.082, z]], r, 10);
        for (const x of [0.1, 0.25, 0.4]) k.box('steel', 0.012, 0.024, 0.06, [x, -0.078, 0], null, 0.002);
        k.box('label', 0.07, 0.0012, 0.04, [0.27, 0.0665, 0], null, 0.0003);
        for (const x of [0.44, 0.76]) k.at(x, -0.055, 0, [0, 0, -HPI], () => { for (const s of [1, -1]) lug(k, 'gear', x < 0.6 ? 0.035 : 0.015, 0.017, 0.022, 0.012, { z: s * 0.0065 }); });
      });
      for (const [t, L1, r] of [[MF.brace.at, bLug, 0.03], [MF.jack.at, jLug, 0.032]]) along(k, at(t), L1, u, () => { const d = at(t).distanceTo(L1); k.add('gear', turned([[0.05, r * 1.35], [0.075, r * 1.05], [d - r * 1.0, r * 0.9], [d - r * 1.0, 0]])); k.at(d - r * 1.05, 0, 0, () => clevis(k, 'gear', r * 1.05, r * 0.85, r * 0.8, r * 0.95, r * 0.4)); });
      // knuckle housing across the foot, with its bearing caps
      along(k, Fd, Fd.clone().add(qAx), u, () => {
        k.add('gear', turned([[-0.088, 0.04], [-0.088, 0.056], [-0.08, 0.062], [0.08, 0.062], [0.088, 0.056], [0.088, 0.04]]));
        for (const s of [1, -1]) { k.add('steel', turned([[s * 0.088, 0], [s * 0.088, 0.05], [s * 0.097, 0.05], [s * 0.097, 0]])); k.boltRing('machined', 6, 0.04, s * 0.097, 0.0045, s); }
      });
    }));
    const kn = knuckleGroup(sA.inner);
    kn.add(kitGroup((k) => along(k, Fd, Fd.clone().add(stubDir), u, () => {
      const e = G.stub + Wm * 0.5 + 0.005;
      k.add('gear', turned([[0, 0.03], [0.03, 0.05], [0.055, 0.056], [0.06, 0.085], [0.074, 0.085], [0.08, 0.056], [0.1, 0.05], [0.1, 0]]));
      k.boltRing('steel', 10, 0.073, 0.06, 0.0045, -1);
      k.add('steel', turned([[0.1, 0], [0.1, 0.045], [e - 0.02, 0.042], [e - 0.02, 0.034], [e, 0.034], [e, 0]]));
    })));
    kn.add(mesh(FR.pipe([[FR.SN - (Fd.x - 0.075), Fd.y + 0.05, Fd.z], [FR.SN - (Fd.x - 0.06), Fd.y + 0.09, Fd.z + side * 0.04], [FR.SN - (Fd.x - 0.03), Fd.y + 0.12, Fd.z + side * 0.07]], 0.011, 5, 6), F.hyd()));
    // uplock roller on the end of the stub axle
    kn.add(mesh(rodV(Fd.clone().addScaledVector(stubDir, G.stub + Wm * 0.5), Fd.clone().addScaledVector(stubDir, G.stub + Wm * 0.5 + 0.04), MF.uplock.roller, 10), F.steel()));
    P(`Main gear shock strut (${R})`, {
      system: 'Landing gear', material: 'Steel (AerMet 100 per GlobalSecurity), chromed oleo piston; Goodrich, Haltom City', mass: 200,
      explode: [0, -0.95, 0.45 * side], callout: side > 0, anchor: [X(11.45), -1.25, side * 1.4],
      desc: 'Oleo-pneumatic shock strut on a trunnion just behind the titanium bulkhead at the wing\'s 36 % spar, raked forward at the top about 15° and splayed out at the foot, as photographs and the T.O. 00-105E-9 drawings show. Its wheel rides on a stub axle outboard of the leg. To stow, the leg swings OUTWARD and up about a trunnion axis skewed in plan, out through the trunk side, while a knuckle at the foot turns the stub axle about 26°, so the wheel ends lying almost flat in the wing root between the 36 % and 49 % spars (GlobalSecurity: the main gear retracts outward; retraction geometry estimated). The model stands as the NAWDC side view and the T.O. side drawing are drawn, with the fin tips at the published 5.08 m; the T.O.\'s labelled heights for a fully serviced jet (canopy 10 ft 6 in, lower fuselage 3 ft 2 in, fin 16 ft 7 in) put it about 0.1 m lower and 1° nose-down, the oleos compressed further by a full fuel load. DLA procurement notices name Goodrich Corporation (CAGE 6K4C8, Haltom City, Texas; Menasco passed to Goodrich in 1999, and Goodrich is now part of Collins Aerospace) as the F-22 gear\'s maker. Only GlobalSecurity (now paywalled, not checked again here) says the legs are AerMet 100 steel, chosen for strength and corrosion protection, and that the main strut is a dual-piston design.',
    }, sA.pivot);
    // torque links on the aft side of the leg
    const sT = legGroup();
    { // two forged A-frames, pinned to the cylinder and the axle housing and to each other at the knee
      const A = at(0.44, 0.09), K = at(0.60, 0.19), B = at(0.76, 0.07), latT = out;
      const up = kitGroup((k) => torqueLink(k, A.distanceTo(K), 0.1, 0.024, 0.017)), lo = kitGroup((k) => torqueLink(k, B.distanceTo(K), 0.1, 0.024, 0.017, true)), pn = kitGroup((k) => pin(k, 0, 0, 0.07, 0.008));
      aim(up, A, K, latT); aim(lo, B, K, latT); aim(pn, K, A, latT);
      const pa = kitGroup((k) => pin(k, 0, 0, 0.1, 0.008)), pb = kitGroup((k) => pin(k, 0, 0, 0.1, 0.008)); aim(pa, A, K, latT); aim(pb, B, K, latT);
      sT.inner.add(up, lo, pn, pa, pb);
    }
    P(`Main gear torque links (${R})`, {
      system: 'Landing gear', material: 'Forged steel scissor links', mass: 8,
      explode: [0.55, -1.2, 0.5 * side],
      desc: 'Scissor links behind the leg join the cylinder to the sliding piston so the oleo can compress without letting the axle twist under braking.',
    }, sT.pivot);
    {
      // on the inboard side of the oleo cylinder, well away from the tyre
      const sW = legGroup();
      const Wo = G.wow, c = S3(FR.wowCentre(G), side);
      sW.inner.add(kitGroup((k) => { k.at(c.x, c.y, c.z, () => proxSensor(k, ...Wo.box)); const e = at(0.25, 0, -0.08); k.tube('black', [[c.x, c.y + 0.02, c.z], [(c.x + e.x) / 2 - 0.01, (c.y + e.y) / 2, (c.z + e.z) / 2], [e.x, e.y, e.z]], 0.004, 8); }));
      P(`Main gear weight-on-wheels switch (${R})`, {
        system: 'Landing gear', material: 'Proximity sensor on the oleo cylinder, redundant channels', mass: 1,
        explode: [0.75, -1.5, 0.75 * side],
        desc: 'Tells the flight controls, gear handle interlock and brakes whether the leg is carrying weight. The gear-retraction interlock relies on it, so a false weight-off-wheels signal at low speed can raise the gear too soon.',
      }, sW.pivot);
    }
    // strut door: fixed to the leg on its forward side (photographs), a saw-toothed panel that swings with it
    {
      const sD = legGroup();
      // (on the lower leg, below the side brace's lug and inboard of the tyre's inner face)
      const t0 = 0.47, t1 = 0.66, wIn = -0.10, wOut = 0.07, off = 0.11, th = 0.02;
      const pts = (t, wv) => at(t, -off, 0).addScaledVector(out, wv);
      const grid = toothedGrid((t, v) => pts(t, lerp(wIn, wOut, v)).toArray(), [t0, (t0 + t1) / 2, t1], { width: wOut - wIn, pitch: 0.08 });
      const door = slab(grid, () => aft.clone().multiplyScalar(th).toArray());
      const br = [rodV(at(0.5, -off + th), at(0.5, -0.05), 0.012, 6), rodV(at(0.62, -off + th), at(0.62, -0.05), 0.012, 6)];
      sD.inner.add(mesh(door, F.door()), mesh(merge(br), F.steel()));
      P(`Main gear strut door (${R})`, {
        system: 'Skin & fairings', skin: true, material: 'Composite door, saw-tooth edges', mass: 6,
        explode: [0.3, -1.45, 1.35 * side],
        desc: 'A small fairing door fixed to the forward side of the leg, as photographs show; it swings with the leg and, with the gear down, closes the front of the gap the leg stands in.',
      }, sD.pivot);
    }
    // wheel and brake on the stub axle (in the knuckle)
    {
      const sC = legGroup();
      const knC = knuckleGroup(sC.inner);
      const wheel = new THREE.Group(); wheel.position.copy(Fd.clone().addScaledVector(stubDir, G.stub));
      wheel.add(wheelMeshes(Rm, Wm, true, side));
      knC.add(wheel);
      P(`Main wheel & carbon brake (${R})`, {
        system: 'Landing gear', material: 'Aluminium wheel, carbon–carbon brake stack, nitrogen-filled radial tyre (37 × 11.5 R18, 28-ply, 275 psi)', mass: 120,
        explode: [0, -1.35, 0.95 * side],
        desc: 'A single wheel per main leg on a cantilevered stub axle, on a 37 × 11.5 R18 radial tyre (Michelin\'s F-22 data: 28-ply, rated for 36,000 lb at 275 psi and 248 mph), with a multi-disc carbon brake, which stays strong when red-hot and weighs far less than steel. Anti-skid control works through the brake-by-wire system.',
      }, sC.pivot);
    }
    legSet.push((ku) => {
      const r = FR.gearRotation('main', ku, side), q = new THREE.Quaternion().setFromAxisAngle(V(-r.k[0], r.k[1], r.k[2]).normalize(), -r.angle);
      for (const p of pivots) p.quaternion.copy(q);
      const kq = new THREE.Quaternion().setFromAxisAngle(qAx, -side * G.knuckle * smooth(G.knuckleRamp[0], G.knuckleRamp[1], ku));
      for (const k of knuckles) k.quaternion.copy(kq);
    });

    // well structure: the bulkhead's web across the front of the well with the forward trunnion bearing and the side
    // brace's fitting, the gear beam along the inboard wall with the aft bearing and the jack's fitting
    {
      const sw = MF.web.s, D0 = MF.web, wz = (y) => FR.wallZ(sw, y) - 0.03;
      const poly = [[0.95, D0.y0], [0.95, -0.78], [1.09, -0.62], [1.26, -0.45], [1.26, D0.y1], [wz(D0.y1), D0.y1], [wz(-0.6), -0.6], [wz(-0.8), -0.8], [wz(D0.y0), D0.y0]].map(([z, y]) => [side * z, y]);
      const web = ribbedPlate(sw + 0.025 - 0.0185, side > 0 ? poly : poly.slice().reverse(), { thick: 0.037, web: 0.009, pitch: 0.1, rim: 0.02, rib: 0.006, inset: 0 });
      const B = MF.beam;
      const parts = [web];
      const bF = T.clone().addScaledVector(kAx, MF.bearing[0]), bA = T.clone().addScaledVector(kAx, MF.bearing[1]);
      parts.push(rodV(bF.clone().addScaledVector(kAx, -0.025), bF.clone().addScaledVector(kAx, 0.025), 0.075, 16));
      parts.push(rodV(bA.clone().addScaledVector(kAx, -0.03), bA.clone().addScaledVector(kAx, 0.03), 0.075, 16));
      parts.push(new THREE.BoxGeometry(0.06, bA.y - B.y1 + 0.06, Math.abs(bA.z - side * B.z1) + 0.06).translate(bA.x, (bA.y + B.y1) / 2 - 0.01, (bA.z + side * B.z1) / 2));
      parts.push(new THREE.BoxGeometry(X(sw + 0.025) - braceFit.x + 0.04, 0.08, 0.1).translate((X(sw + 0.025) + braceFit.x - 0.04) / 2, braceFit.y, braceFit.z));
      // (the jack's fitting on a bracket out from the beam's outboard face)
      parts.push(new THREE.BoxGeometry(0.1, 0.07, Math.abs(jackFit.z) - B.z1 + 0.04).translate(jackFit.x, jackFit.y, side * (Math.abs(jackFit.z) + B.z1 - 0.04) / 2));
      P(`Main gear trunnion fittings & gear beam (${R})`, {
        system: 'Structure', material: 'Titanium web, machined bearing housings and gear beam', mass: 70,
        explode: [0.2, -0.5, 0.5 * side],
        desc: 'The main-gear loads come into the titanium bulkhead at the wing\'s 36 % spar: a web across the front of the wheel well carries the forward trunnion bearing and the side brace\'s fitting, and a beam along the well\'s inboard wall, from that bulkhead to the engine-bay frame at the 49 % spar, carries the aft bearing and the retraction jack (arrangement estimated).',
      }, [mesh(merge(parts), F.tiDull()), kitGroup((k) => {
        // the beam: caps, a pocketed web between its stiffeners, bolted end pads
        const L = B.s1 - B.s0, H = B.y1 - B.y0, W = B.z1 - B.z0, n = 8;
        k.at(X((B.s0 + B.s1) / 2), (B.y0 + B.y1) / 2, side * (B.z0 + B.z1) / 2, () => {
          for (const q of [1, -1]) {
            k.box('tiDull', L, 0.011, W, [0, q * (H / 2 - 0.0055), 0], null, 0.002);
            k.box('tiDull', 0.012, H, W, [q * (L / 2 - 0.006), 0, 0], null, 0.002);
            k.bolts('steel', [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [q * (L / 2 - 0.012), a * 0.026, b * 0.034]), 0.0045, q > 0 ? '-x' : 'x');
          }
          k.box('tiDull', L - 0.01, H - 0.01, 0.009, null, null, 0.001);
          for (let i = 1; i < n; i++) k.box('tiDull', 0.007, H - 0.012, W - 0.012, [-L / 2 + (L * i) / n, 0, 0], null, 0.001);
        });
        // trunnion bearings: a bolted retaining cap and the liner on both faces of each housing
        for (const [c, t] of [[bF, 0.025], [bA, 0.03]]) for (const q of [1, -1]) {
          const a = c.clone().addScaledVector(kAx, q * t), up = Math.abs(kAx.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
          along(k, a, a.clone().addScaledVector(kAx, q * 0.1), up, () => { k.add('machined', turned([[-0.001, 0.071], [0.006, 0.071], [0.008, 0.068], [0.008, 0.05], [0.002, 0.048]], 56)); k.add('chrome', turned([[0.0005, 0.05], [0.0055, 0.049], [0.0055, 0.046], [0.0005, 0.045]], 56)); k.boltRing('steel', 10, 0.0595, 0.008, 0.0036); });
        }
      })]);
    }
    // side brace from the web to the leg; locked straight with the gear down, breaking downward at the knee as the leg
    // swings out and up
    {
      const Fp = braceFit, dD = Fp.distanceTo(bLug), l1 = MF.brace.alpha * dD, l2 = dD - l1;
      const up = kitGroup((k) => braceLink(k, 'gear', l1, 0.034)), lo = kitGroup((k) => braceLink(k, 'gear', l2, 0.032)), lock = kitGroup((k) => downlock(k, 0.036)), hinge3 = new THREE.Vector3();
      P(`Main gear side brace & downlock (${R})`, {
        system: 'Landing gear', material: 'Steel / titanium two-piece folding brace, spring-loaded downlock link', mass: 40,
        explode: [0.5, -0.75, 0.15 * side],
        desc: 'A two-piece side brace from a fitting on a bracket off the bulkhead web at the front of the well to the strut takes the side loads (the trunnion\'s two bearings take the drag loads). With the gear down it is locked straight by the yellow downlock link at its knee; it breaks aft, down and out there and folds as the leg swings out and up (arrangement estimated).',
      }, [up, lo, lock]);
      const bend = D3(MF.brace.bend, side), A = new THREE.Vector3(), K = new THREE.Vector3();
      anim.gearLinks.push((ku) => { lp(bLug, ku, A); knee(Fp, A, l1, l2, bend, K); hinge3.crossVectors(kU, kB); aim(up, Fp, K, hinge3); aim(lo, K, A, hinge3); aim(lock, K, Fp, hinge3); });
    }
    // retraction jack from the gear beam to the strut's inboard lug
    {
      const Fp = jackFit, barLen = Math.min(Fp.distanceTo(jLug), Fp.distanceTo(lp(jLug, 1))) - 0.1, j = jackMeshes(0.05, 0.028, barLen);
      P(`Main gear retraction actuator (${R})`, {
        system: 'Landing gear', material: 'Hydraulic jack, 4,000 psi', mass: 28,
        explode: [0.85, -0.45, 0.35 * side],
        desc: 'A hydraulic jack from a fitting on the gear beam, low on the well\'s inboard wall, to a lug on the strut pushes the leg out and up in a few seconds; it is fed by the gear lines from the utility hydraulic manifold.',
      }, [j.bar, j.rod, j.eye]);
      const A = new THREE.Vector3();
      anim.gearLinks.push((ku) => { lp(jLug, ku, A); placeJack(j, Fp, A, barLen, 0.08); });
    }
    // uplock in the roof of the well over the stowed wheel, catching the roller on the end of the stub axle
    {
      const P1 = FR.mainWheelPose(1, side), c = P1.centre, n = P1.axle;
      const r = [c[0] + n[0] * (Wm * 0.5 + 0.02), c[1] + n[1] * (Wm * 0.5 + 0.02), c[2] + n[2] * (Wm * 0.5 + 0.02)];
      const Rp = S3(r), [bx, , bz] = MF.uplock.box, yTop = Math.min(0.16, FR.topAt(r[0], Math.abs(r[2])) - 0.025);
      const hook = kitGroup((k) => {
        // the unit hangs from a plate on the well's roof; where the wing root leaves less height it is drawn smaller
        const r = Math.min(0.022, (yTop - 0.014 - Rp.y) / 5.2), h = yTop - 0.012 - (Rp.y + r * 5.1);
        k.box('machined', bx * 0.95, 0.012, bz, [Rp.x, yTop - 0.006, Rp.z], null, 0.002);
        k.bolts('steel', [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([i, j]) => [Rp.x + i * bx * 0.4, yTop - 0.012, Rp.z + j * bz * 0.4]), 0.004, '-y');
        if (h > 0.002) for (const q of [1, -1]) k.box('machined', r * 4.8, h + 0.004, 0.005, [Rp.x, yTop - 0.012 - h / 2, Rp.z + q * r * 0.62], null, 0.001);
        k.at(Rp.x, Rp.y, Rp.z, () => uplock(k, r));
      });
      P(`Main gear uplock (${R})`, {
        system: 'Landing gear', material: 'Steel hook, hydraulic and free-fall release', mass: 6,
        explode: [-0.4, 0.45, 0.4 * side],
        desc: 'A hook in the roof of the well, over the stowed wheel, latches a roller on the end of the stub axle so the hydraulics can be unloaded in flight. For emergency extension, high-pressure air from the stored-energy system\'s bottles releases the gear (T.O. 00-105E-9) and the leg falls and locks down (position estimated).',
      }, hook);
    }

    // weapons-bay door safing panel in each well (T.O. 00-105E-9: "Door Safing Switches are located in the Main Landing
    // Gear Wheel Well on each respective side"; its picture shows guarded switches for the side-bay, main-bay and EW doors)
    {
      const pn = kitGroup((k) => k.at(X(W.s0 + 0.015), -0.40, side * 1.45, [0, Math.PI, 0], () => switchPanel(k, 0.03, 0.13, 0.17, 2, 3)));
      P(`Weapons-bay door safing panel (${R})`, {
        system: 'Weapons', material: 'Guarded safing switches on a panel in the wheel well', mass: 1,
        explode: [0.4, -0.6, 1.1 * side],
        desc: 'On the front wall of each main wheel well: guarded switches that safe the main-bay, side-bay and countermeasure (EW) doors on that side, so they cannot be driven while people work round the jet (T.O. 00-105E-9; switch layout approximate).',
      }, pn);
    }
    // service panel in the left well: APU shutdown switch, external battery switch and the portable maintenance aid's
    // ports, on the well's front wall by the door frame
    if (side < 0) {
      const pn = kitGroup((k) => k.at(X(W.s0 + 0.015), -0.56, -1.40, [0, Math.PI, 0], () => {
        switchPanel(k, 0.03, 0.16, 0.22, 1, 3);
        for (const dz of [-0.045, 0.045]) k.connector([0.016, -0.045, dz], 0.013, { cable: 0 });
      }));
      P('Left main-well service panel', {
        system: 'Electrical', material: 'Switch panel with guarded toggles and PMA connectors', mass: 2,
        explode: [0.4, -0.9, -1.0],
        desc: 'On the front wall of the left main wheel well, by the door frame: the APU shutdown switch and an external battery switch a ground crew can reach from outside the cockpit, above the portable-maintenance-aid (PMA) ports (T.O. 00-105E-9; panel layout approximate).',
      }, pn);
    }

    // ---------------------------------------------------------------- main door and inboard door
    // Both doors follow the outer mould line closed (3 mm proud), inside their saw-toothed outlines (FR.MAIN_DOORS), and
    // meet with a 1 mm seam on the crease. Columns run across a door from its hinge to the crease, rows from its fore edge
    // to its aft edge at each column's plan position.
    const junc = (s) => [W.zJunction, FR.junctionY(s)], crease = (s) => FR.wallB(s, FR.wallFractions(s)[5]);
    const lo = (s, z) => FR.wingSurfaces(s, z)[0];
    const nIn = (s, z) => { const e = 0.004, a = FR.wellSkin(s, z - e), b = FR.wellSkin(s, z + e), L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
    const doorGrid = (cols, rowsT) => {
      const pts = rowsT.map((t) => cols.map((c) => { const s = lerp(FR.doorFore(c.z), FR.doorAft(c.z), t), [zz, yy] = c.at(s); return [X(s), yy, side * zz]; }));
      const offs = rowsT.map((t) => cols.map((c) => { const s = lerp(FR.doorFore(c.z), FR.doorAft(c.z), t), [dz, dy] = c.off(s); return [0, dy, side * dz]; }));
      return slab(pts, (p, r, c) => offs[r][c]);
    };
    const TH = 0.02, PROUD = 0.003, TR = [0, 0.04, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 0.94, 1];
    // a bend column: the point moved PROUD outward along the bisector of the two faces' normals, the door's thickness kept
    const bend = (z, nA, nB) => ({ z, at: (s) => { const [zz, yy] = FR.wellSkin(s, z), a = nA(s), b = nB(s), n = [a[0] + b[0], a[1] + b[1]], L = Math.hypot(...n); return [zz - (n[0] / L) * PROUD, yy - (n[1] / L) * PROUD]; },
      off: (s) => { const a = nA(s), b = nB(s), n = [a[0] + b[0], a[1] + b[1]], L = Math.hypot(...n), c = (n[0] * a[0] + n[1] * a[1]) / L; return [(n[0] / L) * TH / c, (n[1] / L) * TH / c]; } });
    const facetN = (s) => { const J = junc(s), C = crease(s), L = Math.hypot(J[0] - C[0], J[1] - C[1]); return [-(J[1] - C[1]) / L, (J[0] - C[0]) / L]; };
    const lowerN = (s) => { const C = crease(s), k = FR.bWb(s), D = FR.bD(s), L = Math.hypot(C[0] - k, C[1] + D); return [-(C[1] + D) / L, (C[0] - k) / L]; };
    // the facet's points by fraction of the way from the junction to the crease (which moves a few mm along the trunk)
    const onFacet = (z, endGap = 0) => ({ z, at: (s) => { const J = junc(s), C = crease(s), f = Math.min(1 - endGap / Math.hypot(J[0] - C[0], J[1] - C[1]), (W.zJunction - z) / (W.zJunction - C[0])), n = facetN(s); return [lerp(J[0], C[0], f) - n[0] * PROUD, lerp(J[1], C[1], f) - n[1] * PROUD]; }, off: (s) => facetN(s).map((v) => v * TH) });
    const onLower = (z, endGap = 0, toCrease = false) => ({ z, at: (s) => { const C = crease(s), k = FR.bWb(s), D = FR.bD(s), L = Math.hypot(C[0] - k, C[1] + D), f = toCrease ? 1 - endGap / L : Math.min(1 - endGap / L, (z - k) / (C[0] - k)), n = lowerN(s); return [lerp(k, C[0], f) - n[0] * PROUD, lerp(-D, C[1], f) - n[1] * PROUD]; }, off: (s) => lowerN(s).map((v) => v * TH) });
    {
      // the main door: hinge 5 mm inside the outline's outer edge, the wing part to the junction (a bend there), the
      // bulged facet to the crease; three small teeth by the hinge on its forward edge, a large and a small one aft
      const hz = W.hingeZ - 0.005, D = FR.MAIN_DOORS.splitZ;
      const wingCols = [hz, 2.40, 2.33, 2.23, 2.1475, 2.065, 2.02, 1.9825].map((z) => ({ z, at: (s) => [z, lo(s, z) - PROUD], off: () => [0, TH] }));
      const cols = [...wingCols, bend(W.zJunction, () => [0, 1], facetN), ...[1.94, 1.90, 1.84, 1.77, 1.70, 1.62].map((z) => onFacet(z)), onFacet(D, 0.0005)];
      const door = doorGrid(cols, TR);
      const sh0 = FR.doorFore(W.hingeZ), sh1 = FR.doorAft(W.hingeZ);
      const p0 = V(X(sh0), lo(sh0, hz) + TH / 2 - PROUD, side * hz), p1 = V(X(sh1), lo(sh1, hz) + TH / 2 - PROUD, side * hz);
      const test = V(X(11.8), -0.45, side * 1.75);
      const h = hinge(mesh(door, F.door()), p0, p1, test, V(0, -1, 0));
      P(`Main gear door (${R})`, {
        system: 'Skin & fairings', skin: true, material: 'Composite door with saw-tooth edges', mass: 34,
        explode: [0, -1.65, 1.6 * side],
        desc: 'The large outer door over the main wheel well: one panel bent along the wing junction, over the wing root\'s underside and the bulged trunk side down to the crease where the inboard door meets it, about 1.05 m from its hinge far outboard on the wing to that edge and 1.37 m fore and aft over its saw teeth (0.71 m along the hinge; NAWDC bottom view and photographs of the open door). Open, it hangs about 11° off vertical outboard of the wheel, its lower edge about 0.1 m below the tyre top. Its edges run at 42°, parallel to the wing\'s leading edge.',
      }, h.pivot);
      anim.gearDoorsMain = anim.gearDoorsMain || [];
      anim.gearDoorsMain.push({ h, angle: FR.MAIN_DOORS.open.main * FR.DEG, transit: FR.MAIN_DOORS.open.transit * FR.DEG });
      // rotary actuator at the aft end of the hinge line, inside the wing, bracketed to the 49 % spar
      // (5 cm outboard of the hinge line, outside the well's wall, inside the wing)
      const ax = p1.clone().sub(p0).normalize(), a0 = p1.clone().addScaledVector(ax, 0.012).add(V(0, 0.045, side * 0.05)), a1 = a0.clone().addScaledVector(ax, 0.13);
      const sp = FR.wingLE(hz) + 0.49 * (FR.wingTEline(hz) - FR.wingLE(hz));
      const ra = [rodV(a0, a1, 0.035, 14), new THREE.BoxGeometry(Math.abs(X(sp) - a1.x) + 0.02, 0.05, 0.06).translate((X(sp) + a1.x) / 2, a1.y, a1.z), rodV(p1.clone(), a0, 0.012, 6)];
      P(`Main gear door actuator (${R})`, {
        system: 'Landing gear', material: 'Hydraulic rotary actuator', mass: 6,
        explode: [-0.3, -0.8, 1.2 * side],
        desc: 'A hydraulic rotary actuator at the aft end of the main door\'s hinge line, inside the wing root and bracketed to the 49 % spar, swings the door open ahead of the leg and closes it behind it; the sequence valve keeps door and leg from colliding (arrangement estimated).',
      }, mesh(merge(ra), F.hyd()));
    }
    // inboard door on the belly, hinged on its inboard edge: over the belly to the trunk's lower corner and up the lower
    // trunk side to the crease; open, it hangs almost straight down inboard of the leg
    {
      const D = FR.MAIN_DOORS.splitZ, zk = FR.bWb(11.6);
      const belly = (z) => ({ z, at: (s) => [z, -FR.bD(s) - PROUD], off: () => [0, TH] });
      const cols = [belly(W.zIn + 0.003), belly(1.15), belly(1.195), bend(zk, () => [0, 1], lowerN), ...[1.30, 1.38, 1.46].map((z) => onLower(z)), onLower(D, 0.0005, true)];
      const door = doorGrid(cols, TR);
      const sh0 = FR.doorFore(W.zIn), sh1 = FR.doorAft(W.zIn);
      const h = hinge(mesh(door, F.door()), V(X(sh0), -FR.bD(sh0) + TH / 2 - PROUD, side * W.zIn), V(X(sh1), -FR.bD(sh1) + TH / 2 - PROUD, side * W.zIn), V(X(11.6), -0.9, side * 1.35), V(0, -1, 0));
      P(`Main gear inboard door (${R})`, {
        system: 'Skin & fairings', skin: true, material: 'Composite door, saw-tooth edges', mass: 12,
        explode: [0.2, -1.6, 0.7 * side],
        desc: 'The inner door of the main wheel well, hinged on the belly about 1.1 m out from the centre line: it covers the belly out to the trunk\'s lower corner and the lower trunk side up to the crease, where the leg leaves the fuselage (the inner panel of the NAWDC outline; T.O. panel 8210 / 8211). It opens with the main door and stays open, hanging almost straight down inboard of the leg, while the gear is down.',
      }, h.pivot);
      anim.gearDoorsMain.push({ h, angle: FR.MAIN_DOORS.open.inboard * FR.DEG });
    }
  }

  // ------------------------------------------------------------------ nose gear doors and their actuators
  {
    const NW = FR.NOSE_WELL, NF = FR.NOSE_FIT;
    const st = ctx.sA.filter((s) => s >= NW.s0 - 1e-6 && s <= NW.s1 + 1e-6);
    const pivots = [], hs = [];
    const hs0 = NW.s0 + NW.tip0, hs1 = NW.s1 - NW.tip1;
    for (const side of [1, -1]) {
      // each door runs from the centre line, where the pair meet, out to its hinge; pointed fore and aft
      const grid = st.map((s) => [0, 0.25, 0.5, 0.75, 1].map((uu) => { const zz = side * uu * FR.noseDoorHalf(s); return [X(s), FR.bottomAt(s, Math.abs(zz)) - 0.002, zz]; }));
      const door = slab(grid, () => [0, 0.025, 0]);
      // the hinge edge follows the belly, which sags up to 4.3 cm below the straight line between its ends; the axis
      // (that straight line) sits 4.5 cm inboard of the edge, so the strip outboard of it swings up into the well
      // opening instead of into the skin beside it as the door opens
      const zA = NW.z - 0.045;
      const h = hinge(mesh(door, F.door()), V(X(hs0), FR.bottomAt(hs0, NW.z), side * zA), V(X(hs1), FR.bottomAt(hs1, NW.z), side * zA), V(X((NW.s0 + NW.s1) / 2), -0.95, side * 0.05), V(0, -1, 0));
      pivots.push(h.pivot);
      hs.push({ h, side });
    }
    anim.gearDoorsNose = hs.map(({ h }) => ({ h, angle: 1.55 }));
    P('Nose gear doors', {
      system: 'Skin & fairings', skin: true, material: 'Composite doors, pointed fore and aft', mass: 18,
      explode: [0.4, -1.4, 0],
      desc: 'Two 1.65 m doors hinged at their outer edges close the nose-gear well between the inlets; together they make the long hexagon, pointed at both ends, of the NAWDC bottom view. They open before the leg moves and close after it.',
    }, pivots);
    // door actuators: a small jack each, from a fitting under F-1A's stepped floor at the aft end of the well to a horn
    // on its door just inside the hinge
    const sJ = NF.doorJack.fit[0], jacks = [];
    for (const { h, side } of hs) {
      const Fp = V(X(sJ), NF.doorJack.fit[1], side * 0.17), horn = V(X(sJ), FR.bottomAt(sJ, NW.z - 0.04) + NF.doorJack.horn, side * (NW.z - 0.04));
      const barLen = Fp.distanceTo(horn) * 0.6, j = jackMeshes(0.018, 0.01, barLen);
      const fit = new THREE.BoxGeometry(0.06, NW.roofAft - Fp.y + 0.02, 0.05).translate(Fp.x, (NW.roofAft + Fp.y) / 2 - 0.005, Fp.z);
      const hornG = new THREE.BoxGeometry(0.03, NF.doorJack.horn + 0.02, 0.03).translate(horn.x, horn.y - NF.doorJack.horn / 2, horn.z);
      h.pivot.children[0].add(mesh(hornG, F.steel()));
      jacks.push({ h, j, Fp, horn, barLen, p0: h.pivot.position.clone(), fit });
    }
    P('Nose gear door actuators', {
      system: 'Landing gear', material: 'Hydraulic jacks, 4,000 psi', mass: 4,
      explode: [0.6, -0.95, 0.5],
      desc: 'A small hydraulic jack for each nose door, from a fitting under F-1A\'s stepped floor at the aft end of the well to a horn on the door just inside its hinge, opens the doors ahead of the leg and closes them behind it (arrangement estimated).',
    }, [...jacks.flatMap((k) => [k.j.bar, k.j.rod, k.j.eye].filter(Boolean)), mesh(merge(jacks.map((k) => k.fit)), F.tiDull())]);
    const hp = new THREE.Vector3();
    anim.gearLinks.push(() => {
      for (const k of jacks) { hp.subVectors(k.horn, k.p0).applyQuaternion(k.h.pivot.quaternion).add(k.p0); placeJack(k.j, k.Fp, hp, k.barLen, 0.03); }
    });
  }

  anim.gearSet = (ku, kd) => {
    for (const f of legSet) f(ku);
    // (the main door swings wider while the wheel passes it in mid-travel, FR.MAIN_DOORS.open.transit)
    const wide = smooth(FR.MAIN_DOORS.transitKu[0], FR.MAIN_DOORS.transitKu[1], ku) * (1 - smooth(FR.MAIN_DOORS.transitKu[2], FR.MAIN_DOORS.transitKu[3], ku));
    // (on closing the inboard door leads and the main door follows onto its edge at the crease: sqrt keeps the main
    // door further open over the last part of the travel)
    for (const d of anim.gearDoorsMain) d.h.set((d.angle + (d.transit || 0) * wide) * (d.transit ? Math.sqrt(kd) : kd));
    for (const d of anim.gearDoorsNose) d.h.set(d.angle * kd);
    for (const f of anim.gearLinks) f(ku, kd);
  };

  // ------------------------------------------------------------------ arresting hook and its door
  {
    // the shank rises a little aft to stay inside the stinger, whose underside climbs behind the engine bays
    const h0 = 14.0, h1 = 16.3, hy = -0.56, hy1 = Math.max(hy, -FR.bD(h1) + 0.1);
    const hk = kitGroup((k) => along(k, V(X(h0), hy, 0), V(X(h1), hy1, 0), UP, () => arrestingHook(k, V(X(h0), hy, 0).distanceTo(V(X(h1), hy1, 0)))));
    const a = [rodV(V(X(h0 + 0.2), hy + 0.05, 0), V(X(h0 + 0.7), hy + 0.1, 0), 0.035, 10), rodV(V(X(h0 - 0.08), hy + 0.08, 0), V(X(h0 + 0.2), hy + 0.05, 0), 0.02, 8)];
    P('Arresting hook', {
      system: 'Landing gear', material: 'Steel shank and hook point, hydraulic hold-down / damper', mass: 40,
      explode: [-0.6, -1.0, 0],
      desc: 'An emergency tail hook stowed on the centre line between the engines and in the stinger between the nozzles. A damper holds it up and, when released, drops it to catch a runway cable if brakes or steering fail (the T.O. calls it pneumatically extended and retracted).',
    }, [hk, mesh(merge(a), F.hyd())]);
    const yD = (s) => -FR.bD(s) - 0.002;
    const door = slab(toothedGrid((s, u) => [X(s), yD(s), lerp(-0.1, 0.1, u)], [h0 - 0.05, 14.7, 15.4, 16.0, h1 + 0.05], { width: 0.2 }), () => [0, 0.02, 0], V(0, -1, 0));
    P('Arresting hook door', {
      system: 'Skin & fairings', skin: true, material: 'Composite door, saw-tooth ends', mass: 5,
      explode: [-0.6, -1.5, 0],
      desc: 'A narrow flush door between the engine bays covers the hook so it adds nothing to the radar signature.',
    }, mesh(door, F.door()));
  }
}
