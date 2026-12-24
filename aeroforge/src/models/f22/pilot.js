// The pilot: flight suit, g-suit, survival vest, flotation collar and parachute harness, gloves, boots, HGU-55-style
// helmet with its visor down, and an oxygen mask with a corrugated hose. Built in cockpit.js's block coordinates
// (x = SN − s, facing +x) around the seat reference station S. A 1.78 m man sitting with the seat's recline: eyes
// 0.79 m and shoulder joints 0.58 m above the cushion (mid-size male sitting heights); the equipment is generic.
import * as THREE from 'three';
import { mesh } from '../../engine/assembly.js';
import { F } from './materials.js';
import * as FR from './frame.js';
import { merge, slab } from './util.js';

const X = FR.X, TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Tapered limb along pts, radii interpolated along it; `fold(t, a)` scales the radius for cloth creases or hose rings.
 *  Both ends are closed with domes, so no limb ever shows an open tube (`cap: false` leaves them open). */
function limb(pts, radii, { rows = 40, cols = 28, fold = () => 1, cap = true } = {}) {
  const c = new THREE.CatmullRomCurve3(pts), { normals, binormals } = c.computeFrenetFrames(rows, false), rings = [];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, p = c.getPointAt(t), k = t * (radii.length - 1), j = Math.min(radii.length - 2, Math.floor(k)), r = lerp(radii[j], radii[j + 1], sm(0, 1, k - j));
    const ring = [];
    for (let q = 0; q < cols; q++) { const a = (q / cols) * TAU, R = r * fold(t, a), n = normals[i], b = binormals[i], ca = Math.cos(a) * R, sa = Math.sin(a) * R; ring.push([p.x + n.x * ca + b.x * sa, p.y + n.y * ca + b.y * sa, p.z + n.z * ca + b.z * sa]); }
    rings.push(ring);
  }
  if (cap) for (const end of [0, 1]) {
    const ring = end ? rings[rings.length - 1] : rings[0], o = c.getPointAt(end), d = c.getTangentAt(end).multiplyScalar(end ? 1 : -1), R = Math.hypot(ring[0][0] - o.x, ring[0][1] - o.y, ring[0][2] - o.z), dome = [];
    for (let i = 1; i <= 6; i++) { const th = (i / 6) * Math.PI / 2, k = Math.max(0.002, Math.cos(th)), h = R * 0.75 * Math.sin(th); dome.push(ring.map((p) => [o.x + (p[0] - o.x) * k + d.x * h, o.y + (p[1] - o.y) * k + d.y * h, o.z + (p[2] - o.z) * k + d.z * h])); }
    if (end) rings.push(...dome); else rings.unshift(...dome.reverse());
  }
  return outward(FR.gridSurface(rings, { closed: true, uv: 'n' }));
}
/** Turn a closed convex-ish shell the right way out (its enclosed volume must be positive). */
function outward(g) {
  const P = g.attributes.position, I = g.index, a = V(), b = V(), c = V(); let vol = 0;
  const n = I ? I.count : P.count, at = (i) => (I ? I.getX(i) : i);
  g.computeBoundingBox(); const m = g.boundingBox.getCenter(V());
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(P, at(i)).sub(m); b.fromBufferAttribute(P, at(i + 1)).sub(m); c.fromBufferAttribute(P, at(i + 2)).sub(m); vol += a.dot(b.cross(c)); }
  if (vol < 0) {
    if (I) for (let i = 0; i < n; i += 3) { const t = I.getX(i + 1); I.setX(i + 1, I.getX(i + 2)); I.setX(i + 2, t); }
    g.computeVertexNormals();
  }
  return g;
}

const gauss = (x, w) => Math.exp(-((x / w) ** 2));

export function pilotMeshes(S) {
  const suit = [], gear = [], black = [], steel = [], hose = [], shell = [], boots = [], gloves = [], skin = [], web = [], pad = [], tape = [], mask = [];
  // ---------------------------------------------------------------- torso: rings along the reclined spine
  // [height along the spine, half-width, half-depth, forward shift]
  const T = [[0, 0.176, 0.108, 0], [0.08, 0.182, 0.12, 0.004], [0.2, 0.166, 0.118, 0.006], [0.32, 0.18, 0.128, 0.006], [0.43, 0.2, 0.134, 0.002], [0.51, 0.202, 0.124, -0.004], [0.56, 0.182, 0.108, -0.006], [0.595, 0.138, 0.092, -0.004], [0.625, 0.098, 0.08, 0.004], [0.65, 0.07, 0.068, 0.014]];
  const LEAN = 0.3, base = V(X(S - 0.01), 0.19, 0), up = V(-Math.sin(LEAN), Math.cos(LEAN), 0), fwd = V(Math.cos(LEAN), Math.sin(LEAN), 0);
  const at = (h) => { let i = 0; while (i < T.length - 2 && h > T[i + 1][0]) i++; const t = sm(0, 1, (h - T[i][0]) / (T[i + 1][0] - T[i][0])); return [1, 2, 3].map((k) => lerp(T[i][k], T[i + 1][k], t)); };
  /** Point on the torso `off` outside it: a = 0 at the breastbone, + toward the right arm (+z). */
  const body = (h, a, off = 0) => {
    const [w, d, x] = at(h), c = Math.cos(a), q = Math.sin(a), e = 0.78;             // a soft super-ellipse
    const f = Math.sign(c) * Math.abs(c) ** e * (d + off) + x, z = Math.sign(q) * Math.abs(q) ** e * (w + off);
    return [base.x + up.x * h + fwd.x * f, base.y + up.y * h + fwd.y * f, z];
  };
  // cloth gathers at the waist and pulls in soft diagonals from the arms across the ribs
  const crease = (h, a) => (0.0055 * (1 - Math.abs(Math.sin(h * 46 + 1.6 * Math.sin(a * 2) + 0.7 * Math.sin(a * 5 + h * 18))) * 1.7) * gauss(h - 0.17, 0.09)
    + 0.004 * Math.sin(h * 30 - Math.abs(a) * 5) * gauss(h - 0.4, 0.09) * sm(0.7, 1.4, Math.abs(a))) * sm(0.0, 0.05, h);
  { const r = []; for (let i = 0; i <= 120; i++) { const h = (i / 120) * 0.65, ring = []; for (let k = 0; k < 96; k++) { const a = (k / 96) * TAU; ring.push(body(h, a, crease(h, a))); } r.push(ring); } suit.push(outward(FR.gridSurface(r, { closed: true, uv: 'n' }))); }
  const inward = (t) => (p) => { const h = (p[0] - base.x) * up.x + (p[1] - base.y) * up.y, q = [base.x + up.x * h, base.y + up.y * h, 0], v = V(q[0] - p[0], q[1] - p[1], -p[2]).setLength(t); return [v.x, v.y, v.z]; };
  /** A patch laid on the torso: webbing, a pocket, a vest panel. a0, a1: angles, or a0(t) with a1 the width in radians.
   *  `puff` domes it, so a pocket looks filled. */
  const patch = (h0, h1, a0, a1, off, { n = 14, m = 8, t = 0.02, puff = 0 } = {}) => slab([...Array(n + 1).keys()].map((i) => { const u = i / n, h = lerp(h0, h1, u), f = typeof a0 === 'function'; return [...Array(m + 1).keys()].map((k) => { const v = k / m, a = f ? a0(u) + a1 * (v - 0.5) : lerp(a0, a1, v); return body(h, a, off + puff * (1 - (2 * u - 1) ** 6) * (1 - (2 * v - 1) ** 6)); }); }), inward(t), V(1, 0, 0));
  const slabBox = (w, h, d, p, o = 0) => new THREE.BoxGeometry(d, h, w).rotateZ(LEAN + o).translate(...p);
  for (const d of [1, -1]) {
    // survival vest: a panel each side of the zip, its pockets with flaps
    gear.push(patch(0.17, 0.5, d * 0.07, d * 1.7, 0.011, { n: 26, m: 22, t: 0.012 }));
    for (const [h0, h1, a0, a1] of [[0.185, 0.275, 0.26, 0.82], [0.185, 0.275, 0.9, 1.5], [0.3, 0.385, 0.72, 1.3]]) {
      pad.push(patch(h0, h1, d * a0, d * a1, 0.02, { n: 14, m: 14, puff: 0.018, t: 0.012 }));
      gear.push(patch(h1 - 0.028, h1 + 0.004, d * (a0 - 0.015), d * (a1 + 0.015), 0.036, { n: 6, m: 12, puff: 0.004, t: 0.012 }));
      const c = body(h1 - 0.014, d * (a0 + a1) / 2, 0.041); steel.push(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 14).rotateZ(Math.PI / 2 + LEAN).rotateY(-d * (a0 + a1) * 0.42).translate(...c));
    }
    // parachute harness: over the shoulder, down the chest, round the ribs and to the lap
    web.push(patch(0.06, 0.585, (t) => d * lerp(0.66, 0.4, sm(0, 0.75, t)), 0.26, 0.03, { n: 46, m: 4, t: 0.005 }));
    web.push(patch(0.29, 0.325, d * 0.5, d * 2.0, 0.026, { n: 3, m: 24, t: 0.005 }));
    // Koch fittings where the risers clip on
    { const c = body(0.475, d * 0.42, 0.04); steel.push(slabBox(0.046, 0.05, 0.01, c)); black.push(slabBox(0.034, 0.02, 0.012, body(0.482, d * 0.42, 0.046))); steel.push(slabBox(0.052, 0.01, 0.016, body(0.452, d * 0.42, 0.042))); }
    // flotation collar: a packed bolster from the ribs up over the shoulder to the nape
    { const c = [[0.36, 0.95, 0.036], [0.42, 0.86, 0.04], [0.49, 0.8, 0.034], [0.555, 0.86, 0.022], [0.6, 1.25, 0.014], [0.622, 1.9, 0.018], [0.62, 2.6, 0.02], [0.618, Math.PI, 0.02]].map(([h, a, o]) => V(...body(h, d * a, o)));
      pad.push(limb(c, [0.034, 0.037, 0.034, 0.03, 0.027, 0.026, 0.026, 0.026], { rows: 90, cols: 28, fold: (t, a) => 1 + 0.028 * Math.sin(t * TAU * 11) + 0.02 * Math.sin(a * 2 + t * 9) })); }
  }
  web.push(patch(0.335, 0.372, -0.56, 0.56, 0.033, { n: 3, m: 18, t: 0.005 }));                                                 // chest strap and its buckle
  steel.push(slabBox(0.05, 0.05, 0.01, body(0.353, 0, 0.038))); black.push(slabBox(0.022, 0.03, 0.012, body(0.353, 0, 0.041)));
  web.push(patch(0.045, 0.092, -1.5, 1.5, 0.016, { n: 3, m: 30, t: 0.005 }));                                                    // lap belt
  steel.push(slabBox(0.07, 0.054, 0.014, body(0.068, 0, 0.02)));
  // front zip on its placket, and blank name and unit patches of hook-and-loop
  suit.push(patch(0.1, 0.585, -0.09, 0.09, 0.004, { n: 40, m: 4, t: 0.006 }));
  for (let i = 0; i < 44; i++) steel.push(new THREE.BoxGeometry(0.0025, 0.004, 0.007).rotateZ(LEAN).translate(...body(0.13 + i * 0.0102, 0.0, 0.0052)));

  // ---------------------------------------------------------------- arms and legs
  // creases: folds that wander round the limb, sharp on the ridge, bunched at the joint (`at`), lighter elsewhere
  const cloth = (f, amp, at = 0.5, wide = 0.13) => (t, a) => {
    const w = t * f + 1.7 * Math.sin(a + t * 5) + 0.9 * Math.sin(2 * a - t * 11), ridge = 1 - Math.abs(Math.sin(w * 0.5)) * 1.7, fine = Math.sin(t * f * 1.9 + 3 * Math.sin(a * 2 + 1)), broad = Math.sin(t * f * 0.31 + 2 * a);
    return 1 + amp * ((ridge + 0.25 * fine) * (0.22 + 1.1 * gauss(t - at, wide)) + 0.55 * broad);
  };
  for (const d of [1, -1]) {
    const hand = V(X(S - 0.42), 0.4, d * 0.37);
    // sleeve: shoulder cap, upper arm hanging to the elbow, forearm out along the console
    suit.push(limb([V(X(S + 0.177), 0.685, d * 0.12), V(X(S + 0.165), 0.685, d * 0.19), V(X(S + 0.143), 0.642, d * 0.238), V(X(S + 0.096), 0.56, d * 0.268), V(X(S + 0.016), 0.474, d * 0.292), V(X(S - 0.085), 0.436, d * 0.312), V(X(S - 0.22), 0.415, d * 0.336), V(X(S - 0.345), 0.403, d * 0.355)],
      [0.086, 0.082, 0.075, 0.066, 0.061, 0.06, 0.053, 0.038], { rows: 190, cols: 48, fold: cloth(96, 0.036, 0.56) }));
    gloves.push(limb([V(X(S - 0.318), 0.406, d * 0.35), V(X(S - 0.365), 0.401, d * 0.357)], [0.042, 0.0385], { rows: 6, fold: (t, a) => 1 + 0.018 * Math.sin(a * 24) }));    // knitted cuff
    // glove: palm, four curled fingers and a thumb round the grip
    gloves.push(limb([V(hand.x - 0.055, hand.y, hand.z - d * 0.012), V(hand.x - 0.02, hand.y + 0.006, hand.z), V(hand.x + 0.03, hand.y + 0.006, hand.z + d * 0.004)], [0.032, 0.041, 0.03], { rows: 14, cols: 20 }));
    for (let k = 0; k < 4; k++) { const y = hand.y + 0.03 - k * 0.019, r = 0.0105 - 0.0006 * k; gloves.push(limb([V(hand.x + 0.01, y, hand.z + d * 0.024), V(hand.x + 0.048, y, hand.z + d * 0.018), V(hand.x + 0.066, y - 0.002, hand.z - d * 0.006), V(hand.x + 0.05, y - 0.004, hand.z - d * 0.026)], [r, r, r * 0.95, r * 0.8], { rows: 14, cols: 12 })); }
    gloves.push(limb([V(hand.x - 0.015, hand.y + 0.03, hand.z - d * 0.018), V(hand.x + 0.018, hand.y + 0.047, hand.z - d * 0.022), V(hand.x + 0.044, hand.y + 0.05, hand.z - d * 0.014)], [0.013, 0.012, 0.0095], { rows: 10, cols: 12 }));
    // leg: hip, knee, ankle ≈ 0.45 + 0.42 m
    const leg = [V(X(S + 0.02), 0.235, d * 0.105), V(X(S - 0.14), 0.275, d * 0.12), V(X(S - 0.38), 0.335, d * 0.142), V(X(S - 0.49), 0.33, d * 0.15), V(X(S - 0.6), 0.245, d * 0.157), V(X(S - 0.77), 0.105, d * 0.167)];
    suit.push(limb(leg, [0.09, 0.092, 0.078, 0.066, 0.06, 0.05], { rows: 190, cols: 48, fold: cloth(92, 0.03, 0.55) }));
    // g-suit over the thigh and calf, open at the knee: a zip down the inside, lacing down the outside
    const thigh = leg.slice(0, 3).map((p) => p.clone().lerp(leg[1], 0.2)), calf = leg.slice(4).map((p) => p.clone().lerp(leg[5], 0.1));
    const puffed = (n, k) => (t, a) => 1 + k * (1 - Math.abs(Math.sin(t * Math.PI * n))) * -1 + 0.012 * Math.sin(3 * a + t * 7);
    gear.push(limb(thigh, [0.099, 0.099, 0.09], { rows: 60, cols: 40, fold: puffed(3, 0.05) }), limb(calf, [0.067, 0.06], { rows: 40, cols: 32, fold: puffed(3, 0.05) }));
    { const c = new THREE.CatmullRomCurve3(thigh); for (let i = 0; i <= 22; i++) { const p = c.getPointAt(0.08 + (i / 22) * 0.84), r = 0.0985 - 0.007 * (i / 22), a = 0.12 * (i & 1 ? 1 : -1); black.push(new THREE.BoxGeometry(0.02, 0.0032, 0.0032).rotateZ(i & 1 ? 0.75 : -0.35).translate(p.x, p.y + Math.sin(a) * r + 0.02, p.z + d * r * 0.985)); } }
    const K = V(X(S - 0.27), 0.31, d * 0.133); black.push(new THREE.BoxGeometry(0.15, 0.007, 0.105).rotateZ(0.22).translate(K.x, K.y + 0.0935, K.z));       // kneeboard, on its strap
    black.push(new THREE.TorusGeometry(0.092, 0.004, 8, 40).scale(1, 1, 5).rotateY(Math.PI / 2).rotateZ(0.24).translate(K.x, K.y - 0.002, K.z));
    if (d < 0) { tape.push(new THREE.BoxGeometry(0.135, 0.002, 0.09).rotateZ(0.22).translate(K.x, K.y + 0.0985, K.z)); steel.push(new THREE.BoxGeometry(0.012, 0.006, 0.05).rotateZ(0.22).translate(K.x + 0.062, K.y + 0.114, K.z)); }
    // boot: shaft, foot on the pedal and a lugged sole
    const A = leg[5]; boots.push(limb([V(A.x - 0.035, A.y + 0.035, A.z), V(A.x + 0.012, A.y - 0.01, A.z), V(A.x + 0.03, A.y - 0.048, A.z)], [0.056, 0.055, 0.047], { rows: 16 }));
    boots.push(limb([V(A.x + 0.0, A.y - 0.05, A.z), V(A.x + 0.06, A.y - 0.04, A.z), V(A.x + 0.15, A.y - 0.005, A.z), V(A.x + 0.215, A.y + 0.024, A.z)], [0.036, 0.045, 0.042, 0.022], { rows: 24 }));
    black.push(new THREE.BoxGeometry(0.265, 0.018, 0.084).rotateZ(0.3).translate(A.x + 0.105, A.y - 0.066, A.z));
  }

  // ---------------------------------------------------------------- head and neck
  // H: the middle of the head. The chin is tucked in and the back of the helmet nearly touches the seat's headrest.
  const H = V(X(S + 0.112), 0.94, 0);
  const root = V(...body(0.6, 0)).lerp(V(...body(0.6, Math.PI)), 0.5), skull = V(H.x - 0.022, H.y - 0.03, 0);
  const nk = [root, V(lerp(root.x, skull.x, 0.3), lerp(root.y, skull.y, 0.36), 0), V(lerp(root.x, skull.x, 0.68), lerp(root.y, skull.y, 0.7), 0), skull];
  skin.push(limb(nk, [0.074, 0.066, 0.063, 0.064], { rows: 40, cols: 40 }));
  // face: cheeks and jaw show between the visor, the mask and the helmet's edge
  { const r = []; for (let i = 0; i <= 28; i++) { const el = lerp(-1.45, 1.2, i / 28), ring = []; for (let k = 0; k < 56; k++) { const a = (k / 56) * TAU, c = Math.cos(el) ** 0.8, jaw = el < 0 ? 1 - 0.2 * sm(0, 1.3, -el) : 1; ring.push([H.x + 0.004 + Math.cos(a) * c * 0.098 * jaw, H.y - 0.002 + Math.sin(el) * 0.118, Math.sin(a) * c * 0.077 * jaw]); } r.push(ring); } skin.push(outward(FR.gridSurface(r, { closed: true, uv: 'n' }))); }
  const nc = new THREE.CatmullRomCurve3(nk), ringAt = (t, r, open, n = 48) => { const o = nc.getPointAt(t), d = nc.getTangentAt(t), side = V(0, 0, 1), f = side.clone().cross(d).normalize().multiplyScalar(-1); if (f.x < 0) f.negate(); return [...Array(n + 1).keys()].map((k) => { const a = open + (TAU - 2 * open) * (k / n); return [o.x + f.x * Math.cos(a) * r, o.y + f.y * Math.cos(a) * r, o.z + Math.sin(a) * r]; }); };
  const sleeve = (rows, t) => slab(rows, (p) => { let best = null, bd = 9; for (let i = 0; i <= 20; i++) { const q = nc.getPointAt(i / 20), e = q.distanceTo(V(...p)); if (e < bd) { bd = e; best = q; } } const v = V(...p).sub(best).normalize(); return [-v.x * t, -v.y * t, -v.z * t]; }, V(-1, 0, 0));
  // black undershirt band, and the suit's collar standing up round it, open at the throat
  black.push(limb([nc.getPointAt(0.12), nc.getPointAt(0.46)], [0.0765, 0.0705], { rows: 6, cols: 40, cap: false }));
  suit.push(sleeve([[0.02, 0.092], [0.12, 0.087], [0.22, 0.084], [0.32, 0.084], [0.38, 0.0875]].map(([t, r]) => ringAt(t, r, 0.34)), 0.006));

  // ---------------------------------------------------------------- helmet, visor and mask, about the head's centre
  // The shell: 28 × 24 cm in plan. Above the brow it is an egg, fuller behind the crown than at the forehead; below it the
  // sides drop almost straight past the ears to the jaw, as a real one's do (a plain ellipsoid looks like a ball).
  // az = 0 straight ahead, el up from the horizon.
  const helm = (az, el, off = 0) => {
    const c = Math.cos(el), ce = el < 0 ? c ** 0.42 : c, back = Math.max(0, -Math.cos(az));
    const ear = 0.009 * gauss(Math.abs(az) - 1.68, 0.4) * gauss(el + 0.3, 0.42), nape = 0.02 * sm(2.2, 3.1, Math.abs(az)) * (1 - sm(-0.75, 0.0, el));
    const brow = 0.004 * gauss(el - 0.42, 0.2) * Math.max(0, Math.cos(az));
    return [H.x - 0.014 + Math.cos(az) * ce * ((back ? 0.146 : 0.137) + off - nape + brow), H.y + 0.004 + Math.sin(el) * (el > 0 ? 0.134 - 0.004 * back : 0.142) + off * Math.sin(el), Math.sin(az) * ce * (0.117 + off + ear)];
  };
  // lower edge: the brow across the face, then down in front of the ears to the jaw and round under the nape
  const rim = (az) => { const q = Math.abs(az); return lerp(0.3, -0.98, sm(0.82, 1.3, q)) + 0.3 * sm(1.95, 2.9, q); };
  const cap = (off, n = 30) => { const r = []; for (let i = 0; i <= n; i++) { const ring = []; for (let k = 0; k < 120; k++) { const az = (k / 120) * TAU - Math.PI; ring.push(helm(az, lerp(rim(az), Math.PI / 2 - 1e-3, i / n), off)); } r.push(ring); } return outward(FR.gridSurface(r, { closed: true, uv: 'n' })); };
  shell.push(cap(0));
  black.push(cap(-0.007), cap(-0.012));                                                                                           // energy-absorbing liner, inside the edge
  const loop = (off, d = 0) => { const e = []; for (let k = 0; k < 144; k++) { const az = (k / 144) * TAU - Math.PI; e.push(V(...helm(az, rim(az) + d, off))); } return new THREE.CatmullRomCurve3(e, true); };
  black.push(new THREE.TubeGeometry(loop(-0.003), 280, 0.0062, 10, true));                                                        // leather edge roll
  { const r = []; for (const e of [-0.02, 0.05, 0.12]) r.push([...Array(17).keys()].map((k) => { const az = Math.PI + lerp(-0.75, 0.75, k / 16); return helm(az, rim(az > Math.PI ? az - TAU : az) + e, 0.004); })); black.push(slab(r, () => [0.01, 0, 0], V(-1, 0, 0))); }   // nape pad
  // visor: a single dark lens wrapping from temple to temple, its lower edge arched over the nose and the mask
  const low = (az) => { const q = Math.abs(az); return lerp(-0.07, -0.4, sm(0.16, 0.7, q)) + 0.3 * sm(1.05, 1.36, q); };
  const top = (az) => 0.6 - 0.16 * sm(0.9, 1.36, Math.abs(az));
  const lens = (g, off) => [...Array(23).keys()].map((i) => [...Array(61).keys()].map((k) => { const az = lerp(-1.36, 1.36, k / 60); return helm(az, lerp(top(az), low(az), i / 22), off); }));
  const visor = slab(lens(0, 0.0085), (p) => { const v = V(H.x - p[0], H.y - p[1], -p[2]).setLength(0.0032); return [v.x, v.y, v.z]; }, V(1, 0, 0));
  { const e = [...Array(61).keys()].map((k) => { const az = lerp(-1.36, 1.36, k / 60); return V(...helm(az, top(az), 0.007)); }), f = [...Array(61).keys()].map((k) => { const az = lerp(1.36, -1.36, k / 60); return V(...helm(az, low(az), 0.007)); });
    black.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...e, ...f], true), 260, 0.0033, 8, true)); }                    // moulded edge right round the lens
  for (const d of [1, -1]) {
    // snap and strap that hold the lens each side, and the earcup's pivot below
    const a = V(...helm(d * 1.42, 0.2, 0.006)), n = V(0.12, 0.05, d).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n);
    black.push(new THREE.CylinderGeometry(0.013, 0.015, 0.009, 28).applyQuaternion(q).translate(a.x, a.y, a.z)); steel.push(new THREE.CylinderGeometry(0.0055, 0.0055, 0.012, 18).applyQuaternion(q).translate(a.x, a.y, a.z));
    const st = [...Array(49).keys()].map((k) => { const u = k / 48, az = d * lerp(1.45, Math.PI, u), el = lerp(0.2, 0.12, u); return [-1, -0.33, 0.33, 1].map((s2) => helm(az, el + s2 * 0.05, 0.0036)); }); black.push(slab(d > 0 ? st : st.map((r) => r.slice().reverse()), (p) => { const v = V(H.x - p[0], 0, -p[2]).setLength(0.002); return [v.x, v.y, v.z]; }, V(-1, 0, 0)));
  }
  { const r = [...Array(25).keys()].map((k) => { const el = lerp(0.72, Math.PI - 0.5, k / 24); return [-1, 0, 1].map((s2) => { const back = el > Math.PI / 2, p = helm(back ? Math.PI : 0, back ? Math.PI - el : el, 0.0012); return [p[0], p[1] - 0.0004 * s2 * s2, s2 * 0.011]; }); }); tape.push(slab(r, () => [0, -0.002, 0], V(0, 1, 0))); }   // reflective strip over the crown
  // mask: a moulded rubber face-piece spreading onto the cheeks, a hard shell over nose and mouth, valves below
  const mk = (f, y, w, hh, n = 44) => [...Array(n).keys()].map((k) => { const a = (k / n) * TAU, c = Math.cos(a), q = Math.sin(a), wide = q > 0 ? 1 - 0.5 * q ** 1.4 : 1 - 0.12 * q * q; return [H.x + f - 0.02 * Math.abs(c) ** 2 * (f < 0.1 ? 1 : 0.4), H.y + y + q * hh * (q > 0 ? 1.1 : 1), c * w * wide]; });
  hose.push(outward(FR.gridSurface([mk(0.07, -0.052, 0.066, 0.066), mk(0.092, -0.054, 0.064, 0.064), mk(0.104, -0.056, 0.058, 0.06), mk(0.112, -0.057, 0.052, 0.055)], { closed: true, uv: 'n' })));
  mask.push(outward(FR.gridSurface([mk(0.106, -0.057, 0.0545, 0.0575), mk(0.118, -0.058, 0.053, 0.056), mk(0.134, -0.062, 0.046, 0.049), mk(0.148, -0.068, 0.036, 0.039), mk(0.157, -0.073, 0.024, 0.027), mk(0.16, -0.075, 0.001, 0.001)], { closed: true, uv: 'n' })));
  black.push(new THREE.CylinderGeometry(0.0155, 0.0175, 0.02, 28).rotateZ(-Math.PI / 2 - 0.45).translate(H.x + 0.154, H.y - 0.058, 0), new THREE.CylinderGeometry(0.021, 0.0225, 0.03, 28).rotateZ(0.25).translate(H.x + 0.127, H.y - 0.113, 0));
  for (const d of [1, -1]) {
    // bayonet receivers on the helmet, and the two straps that pull the mask into them
    const p = V(...helm(d * 1.22, -0.36, 0.007)), q0 = V(H.x + 0.112, H.y - 0.045, d * 0.05), q1 = V(H.x + 0.108, H.y - 0.08, d * 0.05);
    steel.push(new THREE.BoxGeometry(0.036, 0.022, 0.008).rotateY(-d * 0.32).translate(p.x, p.y, p.z)); black.push(new THREE.BoxGeometry(0.018, 0.012, 0.01).rotateY(-d * 0.32).translate(p.x + 0.003, p.y, p.z + d * 0.001));
    for (const e of [q0, q1]) black.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p, p.clone().lerp(e, 0.55).add(V(0.004, 0, d * 0.009)), e]), 16, 0.0042, 8));
  }
  // chin strap under the jaw
  { const e = V(...helm(1.32, -0.86)), c = new THREE.CatmullRomCurve3([e, V(H.x + 0.02, H.y - 0.118, 0.045), V(H.x + 0.034, H.y - 0.13, 0), V(H.x + 0.02, H.y - 0.118, -0.045), V(e.x, e.y, -e.z)]); black.push(slab([...Array(33).keys()].map((i) => { const p = c.getPointAt(i / 32); return [-1, 0, 1].map((k) => [p.x + k * 0.008, p.y - k * 0.003, p.z]); }), () => [0, 0.003, 0], V(0, -1, 0))); }
  // corrugated hose from the mask to the connector on the harness, and the headset lead beside it
  const con = V(...body(0.4, 0.62, 0.062));
  hose.push(limb([V(H.x + 0.123, H.y - 0.125, 0), V(H.x + 0.13, H.y - 0.18, 0.006), V(H.x + 0.122, H.y - 0.245, 0.035), con.clone().add(V(0.03, 0.055, -0.008)), con], [0.0175, 0.0175, 0.0175, 0.0175, 0.0175], { rows: 240, cols: 22, cap: false, fold: (t) => 1 + 0.12 * Math.sin(t * TAU * 34) }));
  steel.push(new THREE.CylinderGeometry(0.021, 0.024, 0.045, 24).rotateZ(LEAN).translate(con.x, con.y - 0.012, con.z)); black.push(slabBox(0.06, 0.05, 0.022, [con.x - 0.01, con.y - 0.03, con.z]));
  { const e = V(...helm(-1.75, -0.92)); black.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([e, V(e.x + 0.01, e.y - 0.05, e.z - 0.006), V(...body(0.585, -0.62, 0.05)), V(...body(0.54, -0.5, 0.045)), V(...body(0.46, -0.46, 0.046)), V(...body(0.4, -0.5, 0.036))]), 80, 0.0042, 8)); }

  return [mesh(merge(suit), F.suit()), mesh(merge(skin), F.skinTone()), mesh(merge(gear), F.vest()), mesh(merge(pad), F.pilotPad()), mesh(merge(web), F.webbing()), mesh(merge(gloves), F.glove()), mesh(merge(boots), F.boot()), mesh(merge(shell), F.helmet()), mesh(merge(tape), F.helmetTape()), mesh(merge(black), F.leather()), mesh(merge(hose), F.rubber()), mesh(merge(mask), F.maskShell()), mesh(merge(steel), F.steel()), mesh(visor, F.visor())];
}
