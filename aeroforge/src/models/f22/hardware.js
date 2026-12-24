// Forged and hydraulic hardware for the F-22A: landing-gear legs, scissor links, folding braces, jacks and the
// flight-control actuators. Everything is drawn along local +x, with pins along z, through the detail kit
// (engine/kit.js). Forms follow the class of hardware seen on the real jet's gear (lugs, clevises, gland nuts, tie
// bolts, servo-valve manifolds); fine layout is representative.

import * as THREE from 'three';
import { Kit, turned, bolt, screw } from '../../engine/kit.js';
import { F } from './materials.js';

const HP = Math.PI / 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Run fn in the frame whose +x runs from a toward b and whose +y leans toward `up` (z completes it). */
export function along(k, a, b, up, fn) {
  const ex = b.clone().sub(a).normalize(), ey = up.clone().addScaledVector(ex, -up.dot(ex)).normalize(), ez = ex.clone().cross(ey);
  k.stack.push(k.m.clone().multiply(new THREE.Matrix4().makeBasis(ex, ey, ez).setPosition(a)));
  fn(k); k.stack.pop();
  return k;
}
/** A group of kit meshes drawn by fn. */
export function kitGroup(fn) {
  const k = new Kit(F), g = new THREE.Group();
  fn(k);
  for (const m of k.meshes()) g.add(m);
  return g;
}

/** Plate in the x–y plane from an outline [[x, y], …] with holes, thickness t along z (centred), bevelled edges. */
export function plateXY(outline, holes = [], t = 0.012, bevel = 0.0015) {
  const path = (P, C) => new C(P.map(([x, y]) => new THREE.Vector2(x, y)));
  const s = path(outline, THREE.Shape);
  for (const h of holes) s.holes.push(path(h, THREE.Path));
  return new THREE.ExtrudeGeometry(s, { depth: t - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2 }).translate(0, 0, bevel - t / 2);
}
/** The same plate lying in the x–z plane (outline [[x, z], …]), thickness along y. */
export const plateXZ = (outline, holes, t, bevel) => plateXY(outline, holes, t, bevel).rotateX(HP);
const circle = (cx, cy, r, n = 24) => [...Array(n).keys()].map((i) => { const a = (i / n) * 2 * Math.PI; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
/** Lug outline: from a base of half-width b at x = 0 to an eye of radius r at x = d. */
const lugOutline = (d, r, b, n = 16) => {
  const t = Math.asin(Math.max(-0.9, Math.min(0.9, (b - r) / Math.max(d, 1e-3)))), out = [[0, -b]];
  for (let i = 0; i <= n; i++) { const a = -HP + t + ((Math.PI - 2 * t) * i) / n; out.push([d + r * Math.cos(a), r * Math.sin(a)]); }
  return [...out, [0, b]];
};
/** One lug standing along +x, its eye at x = d, with a pressed bush. */
export function lug(k, key, d, r, b, t, { hole = 0.5, z = 0 } = {}) {
  k.add(key, plateXY(lugOutline(d, r, b), [circle(d, 0, r * hole)], t, Math.min(0.002, t * 0.2)), [0, 0, z]);
  k.add('steel', turned([[-t * 0.56, r * hole * 0.74], [-t * 0.56, r * hole * 1.16], [t * 0.56, r * hole * 1.16], [t * 0.56, r * hole * 0.74], [-t * 0.56, r * hole * 0.74]]), [d, 0, z], [0, HP, 0]);
}
/** Clevis pin across z at x: head, shank, castellated nut and washer. */
export function pin(k, x, y, w, r) {
  k.add('steel', turned([[-w / 2 - r * 0.7, 0], [-w / 2 - r * 0.7, r * 1.5], [-w / 2, r * 1.6], [-w / 2, r], [w / 2, r], [w / 2, 0]]), [x, y, 0], [0, -HP, 0]);
  k.add('steel', turned([[0, 0], [0, r * 1.7], [r * 0.25, r * 1.7], [r * 0.25, 0]]), [x, y, w / 2], [0, -HP, 0]);
  k.add('machined', turned([[0, 0], [0, r * 1.55], [r * 0.9, r * 1.55], [r * 1.1, r * 1.3], [r * 1.1, 0]], 6), [x, y, w / 2 + r * 0.25], [0, -HP, 0]);
}
/** Two-eared clevis at the end of a member: the pin at x = d, a gap for the mating lug. */
export function clevis(k, key, d, r, b, gap, t) {
  for (const s of [1, -1]) lug(k, key, d, r, b, t, { z: s * (gap + t) / 2 });
  pin(k, d, 0, gap + 2 * t, r * 0.46);
}

/** Forged member: superelliptic sections swept along a path [[x, z, halfInPlane, halfY], …] in the x–z plane. */
export function forging(path, { y = 0, n = 28, m = 40, pow = 2.8 } = {}) {
  const c = new THREE.CatmullRomCurve3(path.map(([x, z]) => V(x, 0, z)), false, 'centripetal'), pos = [], idx = [];
  const prof = new THREE.CatmullRomCurve3(path.map(([, , a, b]) => V(a, b, 0)), false, 'centripetal');
  for (let i = 0; i <= m; i++) {
    const t = i / m, p = c.getPoint(t), d = c.getTangent(t), w = prof.getPoint(t), nx = d.z, nz = -d.x;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a), u = Math.sign(ca) * Math.abs(ca) ** (2 / pow) * w.x, v = Math.sign(sa) * Math.abs(sa) ** (2 / pow) * w.y;
      pos.push(p.x + nx * u, y + v, p.z + nz * u);
    }
  }
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n), e = a + n, f = b + n; idx.push(a, b, e, b, f, e); }
  for (const [r, flip] of [[0, false], [m, true]]) { const q = c.getPoint(r / m), o = pos.length / 3; pos.push(q.x, y, q.z); for (let j = 0; j < n; j++) { const a = r * n + j, b = r * n + ((j + 1) % n); if (flip) idx.push(o, a, b); else idx.push(o, b, a); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  // (outside out, whichever way the path runs)
  let vol = 0; const A = V(0, 0, 0), B = V(0, 0, 0), C = V(0, 0, 0);
  for (let i = 0; i < idx.length; i += 3) { A.fromArray(pos, idx[i] * 3); B.fromArray(pos, idx[i + 1] * 3); C.fromArray(pos, idx[i + 2] * 3); vol += A.dot(B.cross(C)); }
  if (vol < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); }
  g.computeVertexNormals();
  return g;
}

/** Hydraulic union standing on y = 0: a hex body, B-nut and the start of its line. */
export function union(k, pos, r, rot = [0, 0, HP]) {
  k.add('steel', turned([[0, r * 1.5], [r * 0.9, r * 1.5], [r * 1.1, r * 1.2], [r * 1.1, r], [r * 1.5, r], [r * 1.5, 0]], 6), pos, rot);
  k.add('machined', turned([[r * 1.4, r * 1.3], [r * 2.6, r * 1.3], [r * 2.8, r * 0.8], [r * 3.2, r * 0.7], [r * 3.2, 0]], 6), pos, rot);
}

/**
 * Half of a scissor (torque) link, drawn from its wide end at the origin to its knee at x = L: a forged A-frame with
 * two bosses on the wide end and one (or a fork) at the knee, webs either side of a lightening hole.
 */
export function torqueLink(k, L, w, t, r, fork = false) {
  const e = r * 1.1, a = w / 2, b = fork ? r * 1.9 : r * 1.0, x0 = r * 0.4, x1 = L - r * 0.4;
  k.add('steel', plateXZ([[x0, -a], [x1, -b], [x1, b], [x0, a], [x0, a - e * 1.5], [L * 0.24, a * 0.42], [L * 0.24, -a * 0.42], [x0, -a + e * 1.5]], [[[L * 0.36, -a * 0.42], [L * 0.36, a * 0.42], [L * 0.68, b * 0.5], [L * 0.68, -b * 0.5]]], t * 0.55, 0.0015));
  for (const s of [1, -1]) {                                                             // raised flanges along both legs
    const dx = x1 - x0, dz = b - a, len = Math.hypot(dx, dz);
    k.box('steel', len, t, r * 0.55, [(x0 + x1) / 2, 0, s * ((a + b) / 2 - r * 0.28)], [0, -s * Math.atan2(dz, dx), 0], 0.0018);
    k.add('steel', turned([[-e, r * 0.5], [-e, r], [e, r], [e, r * 0.5], [-e, r * 0.5]]), [0, 0, s * (a - e)], [0, HP, 0]);
  }
  for (const z of fork ? [r * 1.45, -r * 1.45] : [0]) k.add('steel', turned([[-r * 0.65, r * 0.5], [-r * 0.65, r], [r * 0.65, r], [r * 0.65, r * 0.5], [-r * 0.65, r * 0.5]]), [L, 0, z], [0, HP, 0]);
}

/** One link of a folding brace, eye to eye along x: a tapered forged tube blending into a lug at x = 0 and a clevis at x = L. */
export function braceLink(k, key, L, r) {
  const e = r * 1.15;
  k.add(key, turned([[e * 0.9, 0], [e * 0.9, r * 0.62], [e * 1.5, r * 0.78], [L * 0.32, r], [L * 0.68, r], [L - e * 2.2, r * 0.8], [L - e * 1.7, r * 0.8], [L - e * 1.7, 0]]));
  k.at(e * 1.1, 0, 0, [0, Math.PI, 0], () => lug(k, key, e * 1.1, e, r * 0.6, r * 0.9));
  k.at(L - e * 1.8, 0, 0, () => {
    k.box(key, e * 0.5, r * 1.5, r * 2.5, [0, 0, 0], null, r * 0.2);
    for (const s of [1, -1]) lug(k, key, e * 1.8, e, r * 0.62, r * 0.55, { z: s * r * 0.85 });
    pin(k, e * 1.8, 0, r * 2.3, e * 0.46);
  });
  for (const x of [0.34, 0.66]) k.add('steel', turned([[-0.004, r * 0.98], [-0.004, r * 1.05], [0.004, r * 1.05], [0.004, r * 0.98]]), [L * x, 0, 0]);
  k.box('label', Math.min(0.05, L * 0.14), 0.001, r * 0.7, [L * 0.5, r * 1.0, 0], null, 0.0003);
}

/** Barrel of a linear hydraulic jack from its eye at x = 0 to its gland at x = L. */
export function jackBarrel(k, L, R, rRod) {
  const e = R * 0.8;
  k.at(e * 1.1, 0, 0, [0, Math.PI, 0], () => lug(k, 'machined', e * 1.1, e, R * 0.7, R * 0.8));
  k.add('machined', turned([[e * 0.9, 0], [e * 0.9, R * 0.95], [e * 1.0, R], [e * 1.9, R], [e * 2.0, R * 0.95], [e * 2.0, R * 0.8]]));
  k.add('hyd', turned([[e * 1.9, R * 0.84], [L - R * 1.0, R * 0.84]]));
  k.add('machined', turned([[L - R * 1.15, R * 0.8], [L - R * 1.15, R * 0.97], [L - R * 0.45, R * 0.97], [L - R * 0.35, R * 0.9], [L - R * 0.35, R * 0.7], [L, R * 0.62], [L, rRod * 1.04]]));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * Math.PI; k.add('machined', new THREE.CylinderGeometry(R * 0.07, R * 0.07, R * 0.2, 10).rotateZ(HP), [L - R * 0.27, Math.cos(a) * R * 0.78, Math.sin(a) * R * 0.78]); }
  // ports at both ends and the extend line run along the barrel to a clip
  const p = R * 0.17;
  union(k, [e * 1.45, R * 0.98, 0], p); union(k, [L - R * 0.8, R * 0.95, 0], p);
  k.tube('pipe', [[L - R * 0.8, R * 0.95 + p * 3, 0], [L - R * 1.3, R * 1.5, R * 0.1], [L * 0.5, R * 1.2, R * 0.5], [e * 2.6, R * 1.15, R * 0.55]], p * 0.6, 8);
  k.box('steel', R * 0.22, R * 0.5, R * 0.14, [L * 0.5, R * 1.0, R * 0.5], null, 0.001);
  k.box('label', R * 0.9, R * 0.45, 0.001, [L * 0.42, 0, -R * 0.845], null, 0.0003);
}
/** Rod end: threaded shank, lock nut and spherical-bearing eye at the origin, the rod coming from +x. */
export function rodEnd(k, r) {
  const e = r * 1.7;
  lugEye(k, e, r * 1.2);
  k.add('machined', turned([[e * 0.8, 0], [e * 0.8, r * 0.8], [e * 1.3, r * 0.85], [e * 1.3, 0]]));
  k.add('steel', turned([[e * 1.3, 0], [e * 1.3, r * 1.35], [e * 1.7, r * 1.35], [e * 1.7, 0]], 6));
}
function lugEye(k, e, t) {
  k.add('machined', turned([[-t / 2, e * 0.62], [-t / 2, e * 0.94], [-t * 0.4, e], [t * 0.4, e], [t / 2, e * 0.94], [t / 2, e * 0.62]]), null, [0, HP, 0]);
  k.add('steel', turned([[-t * 0.5, e * 0.34], [-t * 0.4, e * 0.52], [0, e * 0.64], [t * 0.4, e * 0.52], [t * 0.5, e * 0.34], [-t * 0.5, e * 0.34]]), null, [0, HP, 0]);
}

// ---------------------------------------------------------------- recipes for the refit (radius r0 at −x, r1 at +x, length l)
/**
 * Electro-hydraulic servo-actuator inside a plain cylinder's envelope: tie-bolted end cap, barrel (two in tandem when
 * long), centre gland, servo-valve manifold with its connectors and unions, position-sensor housing, chromed rod.
 */
export const servo = (k, r0, r1, l) => {
  const R = Math.max(r0, r1), L = l / 2, tandem = l > R * 7;
  if (l < R * 2.2 || R < 0.012) { k.add('machined', turned([[-L, 0], [-L, r0 * 0.9], [-L * 0.8, r0], [L * 0.8, r1], [L, r1 * 0.9], [L, 0]])); if (R > 0.02) k.boltRing('steel', 6, R * 0.7, L, R * 0.06); return; }
  const rb = R * 0.7, xr = L - Math.min(R * 2.4, l * 0.22), c = Math.min(R * 0.5, l * 0.06);
  const cap = (x, w) => k.add('machined', turned([[x - w / 2, 0], [x - w / 2, R * 0.86], [x - w * 0.36, R * 0.94], [x + w * 0.36, R * 0.94], [x + w / 2, R * 0.86], [x + w / 2, 0]]));
  cap(-L + c / 2, c); cap(xr - c / 2, c);
  k.add('hyd', turned([[-L + c, rb], [xr - c, rb]]));
  const mid = (-L + xr) / 2;
  if (tandem) cap(mid, c * 1.1);
  for (let i = 0; i < 8; i++) {                                                            // tie bolts from cap to cap
    const a = ((i + 0.5) / 8) * 2 * Math.PI, y = Math.cos(a) * R * 0.8, z = Math.sin(a) * R * 0.8;
    k.add('steel', new THREE.CylinderGeometry(R * 0.045, R * 0.045, xr + L, 10).rotateZ(HP), [mid, y, z]);
    k.bolts('steel', [[xr, y, z]], R * 0.05, 'x');
  }
  k.add('machined', turned([[xr, R * 0.5], [xr + R * 0.25, R * 0.5], [xr + R * 0.35, R * 0.42], [xr + R * 0.35, 0]]));
  k.add('chrome', turned([[xr, R * 0.34], [L - R * 0.7, R * 0.34]]));
  k.at(L - R * 0.45, 0, 0, () => { lugEye(k, R * 0.45, R * 0.5); k.add('steel', turned([[-R * 0.75, 0], [-R * 0.75, R * 0.48], [-R * 0.45, R * 0.48], [-R * 0.45, 0]], 6)); });
  // servo-valve manifold along the top, a valve and connector per barrel, unions on the flanks
  const ml = Math.min((xr + L) * 0.6, R * 6), y0 = R * 0.78;
  k.box('anodised', ml, R * 0.42, R * 0.95, [mid, y0, 0], null, R * 0.06);
  for (const s of tandem ? [-1, 1] : [0]) {
    k.box('machined', R * 0.95, R * 0.22, R * 0.62, [mid + s * ml * 0.27, y0 + R * 0.3, 0], null, R * 0.05);
    k.connector([mid + s * ml * 0.27, y0, R * 0.46], R * 0.13, { rot: [0, -HP, 0], cable: 0.012 });
    union(k, [mid + s * ml * 0.27 - R * 0.6, y0, -R * 0.44], R * 0.1, [0, HP, 0]); union(k, [mid + s * ml * 0.27 + R * 0.6, y0, -R * 0.44], R * 0.1, [0, HP, 0]);
  }
  k.box('label', ml * 0.24, 0.001, R * 0.4, [mid, y0 + R * 0.212, 0], null, 0.0003);
};

/** Bootstrap hydraulic reservoir: large low-pressure barrel, bolted girth flange, small high-pressure cylinder, level gauge. */
export const reservoir = (k, r0, r1, l) => {
  const R = Math.max(r0, r1), L = l / 2;
  if (l < R * 3) { k.add('machined', turned([[-L, R * 0.8], [-L * 0.2, R * 0.8], [-L * 0.2, R], [L * 0.6, R], [L * 0.6, 0]], 6)); k.add('steel', turned([[L * 0.6, 0], [L * 0.6, R * 0.5], [L, R * 0.5], [L, 0]])); return; }
  k.add('boxLight', turned([[-L, 0], [-L, R * 0.55], [-L * 0.95, R * 0.8], [-L * 0.86, R * 0.93], [L * 0.28, R * 0.93]]));
  k.add('machined', turned([[L * 0.24, R * 0.9], [L * 0.24, R], [L * 0.38, R], [L * 0.38, R * 0.62]]));
  k.boltRing('steel', 14, R * 0.86, L * 0.38, 0.0028); k.boltRing('steel', 14, R * 0.965, L * 0.24, 0.002, -1);
  k.add('hyd', turned([[L * 0.38, R * 0.58], [L * 0.88, R * 0.58]]));
  k.add('machined', turned([[L * 0.86, R * 0.55], [L * 0.86, R * 0.7], [L * 0.98, R * 0.7], [L, R * 0.6], [L, 0]]));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * Math.PI; k.add('steel', new THREE.CylinderGeometry(0.003, 0.003, L * 0.6, 8).rotateZ(HP), [L * 0.66, Math.cos(a) * R * 0.64, Math.sin(a) * R * 0.64]); }
  for (const x of [-0.72, -0.12]) { k.add('steel', turned([[-0.009, R * 0.92], [-0.009, R * 0.96], [0.009, R * 0.96], [0.009, R * 0.92]]), [x * L, 0, 0]); k.box('steel', 0.022, 0.016, 0.02, [x * L, R * 0.98, 0], null, 0.002); }
  k.box('black', L * 0.42, 0.004, 0.018, [-L * 0.42, R * 0.932, 0], null, 0.001); k.box('label', L * 0.38, 0.0045, 0.004, [-L * 0.42, R * 0.934, 0], null, 0.0003);        // level gauge
  k.box('label', L * 0.3, R * 0.42, 0.001, [-L * 0.42, R * 0.1, R * 0.931], null, 0.0003);
  for (const [x, s] of [[-0.55, 1], [-0.25, 1], [0.6, -1]]) union(k, [x * L, 0, s * R * (x > 0.3 ? 0.56 : 0.92)], 0.009, [0, -s * HP, 0]);
};

/** High-pressure bottle with its valve head and gauge at the +x end. */
export const gasBottle = (key) => (k, r0, r1, l) => {
  const R = Math.max(r0, r1), L = l / 2;
  if (l < R * 3) { k.add('machined', turned([[-L, 0], [-L, R], [L * 0.2, R], [L * 0.4, R * 0.8], [L, R * 0.8], [L, 0]], 6)); k.connector([0, R * 0.5, 0], R * 0.35, { rot: [0, 0, HP], cable: 0.01 }); return; }
  const p = [[-L, 0]];
  for (let i = 1; i <= 10; i++) { const a = (i / 10) * HP; p.push([-L + R * 0.62 * (1 - Math.cos(a)), R * 0.97 * Math.sin(a)]); }
  for (let i = 9; i >= 2; i--) { const a = (i / 10) * HP; p.push([L - R * 0.6 * Math.cos(a), R * 0.97 * Math.sin(a)]); }
  k.add(key, turned([...p, [L, R * 0.3], [L, 0]]));
  for (const x of [-0.45, 0.3]) { k.add('steel', turned([[-0.008, R * 0.96], [-0.008, R], [0.008, R], [0.008, R * 0.96]]), [x * L, 0, 0]); k.box('steel', 0.02, 0.012, 0.016, [x * L, R, 0], null, 0.002); }
  k.box('label', L * 0.45, R * 0.7, 0.0012, [-L * 0.08, 0, R * 0.965], null, 0.0003);
};

export { bolt, screw };
