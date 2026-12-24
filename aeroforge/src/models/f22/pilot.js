// The pilot: flight suit, g-suit, harness and vest, gloves, boots, HGU-55-style helmet with its visor down, and an oxygen
// mask with a corrugated hose. Built in cockpit.js's block coordinates (x = SN − s, facing +x) around the seat
// reference station S. A 1.78 m figure reclined with the seat; the equipment is generic.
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

export function pilotMeshes(S) {
  const suit = [], gear = [], black = [], steel = [], hose = [], grey = [], boots = [], gloves = [], skin = [];
  // ---------------------------------------------------------------- torso: rings along the reclined spine
  // [height along the spine, half-width, half-depth]
  const T = [[0, 0.165, 0.1], [0.08, 0.172, 0.115], [0.2, 0.152, 0.108], [0.32, 0.168, 0.12], [0.44, 0.188, 0.125], [0.53, 0.18, 0.105], [0.575, 0.135, 0.09], [0.605, 0.09, 0.074], [0.625, 0.07, 0.064]];
  const base = V(X(S - 0.03), 0.19, 0), up = V(-Math.sin(0.23), Math.cos(0.23), 0), fwd = V(Math.cos(0.23), Math.sin(0.23), 0);
  const at = (h) => { let i = 0; while (i < T.length - 2 && h > T[i + 1][0]) i++; const t = sm(0, 1, (h - T[i][0]) / (T[i + 1][0] - T[i][0])); return [lerp(T[i][1], T[i + 1][1], t), lerp(T[i][2], T[i + 1][2], t)]; };
  /** Point on the torso `off` outside it: a = 0 at the breastbone, + toward the right arm (+z). */
  const body = (h, a, off = 0) => {
    const [w, d] = at(h), c = Math.cos(a), s = Math.sin(a), e = 0.8;                 // a soft super-ellipse
    const f = Math.sign(c) * Math.abs(c) ** e * (d + off), z = Math.sign(s) * Math.abs(s) ** e * (w + off);
    return [base.x + up.x * h + fwd.x * f, base.y + up.y * h + fwd.y * f, z];
  };
  const crease = (h, a) => 0.0035 * Math.sin(h * 74 + 2.2 * Math.sin(a * 2) + 0.9 * Math.sin(a * 5 + h * 20)) * sm(0.02, 0.1, h) * (1 - 0.8 * sm(0.28, 0.4, h));
  { const r = []; for (let i = 0; i <= 96; i++) { const h = (i / 96) * 0.625, ring = []; for (let k = 0; k < 72; k++) { const a = (k / 72) * TAU; ring.push(body(h, a, crease(h, a))); } r.push(ring); } suit.push(outward(FR.gridSurface(r, { closed: true, uv: 'n' }))); }
  /** A patch laid on the torso: a webbing strap or a pocket. */
  const patch = (h0, h1, a0, a1, t, n = 14, m = 6) => slab([...Array(n + 1).keys()].map((i) => { const h = lerp(h0, h1, i / n), a = typeof a0 === 'function' ? a0(i / n) : a0, w = typeof a0 === 'function' ? a1 : null; return [...Array(m + 1).keys()].map((k) => body(h, w === null ? lerp(a0, a1, k / m) : a + w * (k / m - 0.5), t)); }), (p) => { const h = (p[0] - base.x) * up.x + (p[1] - base.y) * up.y, q = [base.x + up.x * h, base.y + up.y * h, 0], v = V(q[0] - p[0], q[1] - p[1], q[2] - p[2]).setLength(t + 0.004); return [v.x, v.y, v.z]; }, fwd);
  // survival vest over the chest, its pockets, and the parachute harness webbing over both shoulders
  for (const d of [1, -1]) {
    gear.push(patch(0.2, 0.52, d > 0 ? 0.07 : -1.75, d > 0 ? 1.75 : -0.07, 0.009, 20, 16));
    gear.push(patch(0.22, 0.31, d > 0 ? 0.42 : -0.98, d > 0 ? 0.98 : -0.42, 0.032, 6, 8), patch(0.345, 0.43, d > 0 ? 0.55 : -1.0, d > 0 ? 1.0 : -0.55, 0.026, 6, 8));
    black.push(patch(0.1, 0.56, (t) => d * lerp(0.62, 0.36, t), 0.3, 0.016, 24, 4));
    const q = body(0.5, d * 0.4, 0.022); steel.push(new THREE.BoxGeometry(0.012, 0.045, 0.05).rotateZ(0.23).translate(...q));       // riser release fittings
  }
  black.push(patch(0.325, 0.35, -0.72, 0.72, 0.018, 3, 18));                                                                    // chest strap
  steel.push(new THREE.BoxGeometry(0.01, 0.036, 0.046).rotateZ(0.23).translate(...body(0.337, 0, 0.02)));
  black.push(patch(0.045, 0.09, -1.5, 1.5, 0.012, 3, 26));                                                                      // lap belt
  steel.push(new THREE.BoxGeometry(0.014, 0.05, 0.066).rotateZ(0.23).translate(...body(0.067, 0, 0.016)));
  for (let i = 0; i < 16; i++) steel.push(new THREE.BoxGeometry(0.003, 0.006, 0.008).translate(...body(0.35 + i * 0.011, 0.0, 0.003)));      // front zip

  // ---------------------------------------------------------------- arms and legs
// creases: rings that wander round the limb, sharp on the ridge, gathered at the joint (`at`) and light elsewhere
  const cloth = (f, amp, at = 0.5) => (t, a) => {
    const w = t * f + 1.9 * Math.sin(a + t * 5) + 0.8 * Math.sin(2 * a - t * 11), ridge = 1 - Math.abs(Math.sin(w * 0.5)) * 1.6, fine = Math.sin(t * f * 2.3 + 3 * Math.sin(a * 2 + 1));
    return 1 + amp * (ridge + 0.3 * fine) * (0.3 + 0.9 * Math.exp(-(((t - at) / 0.16) ** 2)));
  };
  for (const d of [1, -1]) {
    const hand = V(X(S - 0.42), 0.4, d * 0.37);
    suit.push(limb([V(X(S + 0.1), 0.69, d * 0.13), V(X(S + 0.08), 0.68, d * 0.215), V(X(S + 0.0), 0.55, d * 0.262), V(X(S - 0.1), 0.45, d * 0.29), V(X(S - 0.25), 0.415, d * 0.33), V(X(S - 0.35), 0.402, d * 0.353)],
      [0.07, 0.068, 0.054, 0.05, 0.044, 0.034], { rows: 150, cols: 40, fold: cloth(84, 0.026, 0.55) }));
    gloves.push(limb([V(X(S - 0.335), 0.404, d * 0.35), V(X(S - 0.36), 0.401, d * 0.355)], [0.038, 0.038], { rows: 3 }));                // knitted cuff
    // glove: palm, four curled fingers and a thumb round the grip
    gloves.push(limb([V(hand.x - 0.055, hand.y, hand.z - d * 0.012), V(hand.x - 0.02, hand.y + 0.006, hand.z), V(hand.x + 0.03, hand.y + 0.006, hand.z + d * 0.004)], [0.032, 0.041, 0.03], { rows: 14, cols: 20 }));
    for (let k = 0; k < 4; k++) { const y = hand.y + 0.03 - k * 0.019, r = 0.0105 - 0.0006 * k; gloves.push(limb([V(hand.x + 0.01, y, hand.z + d * 0.024), V(hand.x + 0.048, y, hand.z + d * 0.018), V(hand.x + 0.066, y - 0.002, hand.z - d * 0.006), V(hand.x + 0.05, y - 0.004, hand.z - d * 0.026)], [r, r, r * 0.95, r * 0.8], { rows: 14, cols: 12 })); }
    gloves.push(limb([V(hand.x - 0.015, hand.y + 0.03, hand.z - d * 0.018), V(hand.x + 0.018, hand.y + 0.047, hand.z - d * 0.022), V(hand.x + 0.044, hand.y + 0.05, hand.z - d * 0.014)], [0.013, 0.012, 0.0095], { rows: 10, cols: 12 }));
    // leg: hip, knee, ankle ≈ 0.45 + 0.42 m
    const leg = [V(X(S + 0.0), 0.235, d * 0.105), V(X(S - 0.14), 0.275, d * 0.12), V(X(S - 0.38), 0.335, d * 0.142), V(X(S - 0.49), 0.33, d * 0.15), V(X(S - 0.6), 0.245, d * 0.157), V(X(S - 0.77), 0.105, d * 0.167)];
    suit.push(limb(leg, [0.088, 0.09, 0.077, 0.064, 0.058, 0.047], { rows: 170, cols: 44, fold: cloth(80, 0.02, 0.55) }));
    // g-suit bladder panels over the thigh and calf, laced down the side
    gear.push(limb(leg.slice(0, 3).map((p) => p.clone().lerp(leg[1], 0.24)), [0.096, 0.096, 0.088], { rows: 24, cols: 32 }), limb(leg.slice(4).map((p) => p.clone().lerp(leg[5], 0.12)), [0.062, 0.056], { rows: 12, cols: 28 }));
    const K = V(X(S - 0.27), 0.31, d * 0.133); black.push(new THREE.BoxGeometry(0.15, 0.007, 0.105).rotateZ(0.22).translate(K.x, K.y + 0.091, K.z)); // kneeboard, on its strap
    black.push(new THREE.TorusGeometry(0.0885, 0.004, 8, 40).scale(1, 1, 5).rotateY(Math.PI / 2).rotateZ(0.24).translate(K.x, K.y - 0.002, K.z));
    if (d < 0) grey.push(new THREE.BoxGeometry(0.135, 0.002, 0.09).rotateZ(0.22).translate(K.x, K.y + 0.096, K.z));
    // boot: shaft, foot on the pedal and a lugged sole
    const A = leg[5]; boots.push(limb([V(A.x - 0.035, A.y + 0.035, A.z), V(A.x + 0.012, A.y - 0.01, A.z), V(A.x + 0.03, A.y - 0.048, A.z)], [0.053, 0.052, 0.046], { rows: 16 }));
    boots.push(limb([V(A.x + 0.0, A.y - 0.05, A.z), V(A.x + 0.06, A.y - 0.04, A.z), V(A.x + 0.15, A.y - 0.005, A.z), V(A.x + 0.215, A.y + 0.024, A.z)], [0.036, 0.045, 0.042, 0.022], { rows: 24 }));
    black.push(new THREE.BoxGeometry(0.265, 0.018, 0.084).rotateZ(0.3).translate(A.x + 0.105, A.y - 0.066, A.z));
  }

  // ---------------------------------------------------------------- head
  const H = V(X(S - 0.005), 0.985, 0);
  // ---------------------------------------------------------------- helmet, visor and mask, about the head's centre
  // the shell: an ellipsoid 30 × 25 cm that swells over the ear cups; az = 0 straight ahead, el up from the horizon
  const shell = (az, el, off = 0) => {
    const ce = Math.cos(el), n = V(Math.cos(az) * ce, Math.sin(el), Math.sin(az) * ce);
    const ear = 0.011 * Math.exp(-(((Math.abs(az) - 1.72) / 0.42) ** 2) - ((el + 0.32) / 0.36) ** 2);
    const nape = 0.012 * sm(2.2, 3.1, Math.abs(az)) * (1 - sm(-0.4, 0.3, el));
    return [H.x - 0.012 + n.x * (0.148 + off + ear - nape), H.y + n.y * (0.142 + off), n.z * (0.12 + off + ear)];
  };
  // the neck leaves the reclined shoulders and curves forward and up under the skull, ending well inside the helmet
  const root = V(...body(0.56, 0)).lerp(V(...body(0.56, Math.PI)), 0.52), skull = V(H.x - 0.03, H.y - 0.035, 0);
  const nk = [root, V(lerp(root.x, skull.x, 0.24), lerp(root.y, skull.y, 0.36), 0), V(lerp(root.x, skull.x, 0.62), lerp(root.y, skull.y, 0.7), 0), skull];
  skin.push(limb(nk, [0.075, 0.0625, 0.0595, 0.062], { rows: 40, cols: 40 }));
  // jaw and throat under the mask
  skin.push(new THREE.SphereGeometry(1, 32, 20).scale(0.078, 0.046, 0.054).rotateZ(-0.12).translate(H.x + 0.012, H.y - 0.074, 0));
  // undershirt band and the suit's stand-up collar, open at the throat
  const nc = new THREE.CatmullRomCurve3(nk), ringAt = (t, r, open, n = 48) => { const o = nc.getPointAt(t), d = nc.getTangentAt(t), side = V(0, 0, 1), f = side.clone().cross(d).normalize().multiplyScalar(-1); if (f.x < 0) f.negate(); return [...Array(n + 1).keys()].map((k) => { const a = open + (TAU - 2 * open) * (k / n); return [o.x + f.x * Math.cos(a) * r, o.y + f.y * Math.cos(a) * r, o.z + Math.sin(a) * r]; }); };
  const sleeve = (rows, t) => slab(rows, (p) => { let best = null, bd = 9; for (let i = 0; i <= 20; i++) { const q = nc.getPointAt(i / 20), e = q.distanceTo(V(...p)); if (e < bd) { bd = e; best = q; } } const v = V(...p).sub(best).normalize(); return [-v.x * t, -v.y * t, -v.z * t]; }, V(-1, 0, 0));
  black.push(limb([nc.getPointAt(0.2), nc.getPointAt(0.42)], [0.071, 0.0665], { rows: 6, cols: 40, cap: false }));
  gear.push(sleeve([[0.1, 0.079], [0.17, 0.078], [0.26, 0.0765], [0.35, 0.0765], [0.375, 0.0785]].map(([t, r]) => ringAt(t, r, 0.42)), 0.005));
  // chin strap, from the helmet's rim in front of each ear and under the jaw
  { const e = V(...shell(1.5, -0.62, 0.0)), q = [V(e.x, e.y, e.z), V(H.x + 0.03, H.y - 0.105, 0.05), V(H.x + 0.045, H.y - 0.124, 0), V(H.x + 0.03, H.y - 0.105, -0.05), V(e.x, e.y, -e.z)]; const c = new THREE.CatmullRomCurve3(q); black.push(slab([...Array(33).keys()].map((i) => { const p = c.getPointAt(i / 32); return [-1, 0, 1].map((k) => [p.x + k * 0.008, p.y - k * 0.003, p.z]); }), (p) => { const v = V(0, p[1] - H.y, p[2]).normalize(); return [0, v.y * 0.002, v.z * 0.002]; }, V(0, -1, 0))); }

  // lower rim: the brow across the face opening, then down in front of the ears and round the nape
  const rim = (az) => lerp(0.34, -0.86, sm(0.95, 1.42, Math.abs(az))) + 0.2 * sm(2.1, 3.1, Math.abs(az));
  { const r = []; for (let i = 0; i <= 26; i++) { const ring = []; for (let k = 0; k < 96; k++) { const az = (k / 96) * TAU - Math.PI; ring.push(shell(az, lerp(rim(az), Math.PI / 2 - 1e-3, i / 26))); } r.push(ring); } grey.push(outward(FR.gridSurface(r, { closed: true, uv: 'n' }))); }
  { const e = []; for (let k = 0; k <= 128; k++) { const az = (k / 128) * TAU - Math.PI; e.push(V(...shell(az, rim(az), -0.001))); } black.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(e.slice(0, -1), true), 200, 0.0055, 8, true)); }
  black.push(new THREE.SphereGeometry(1, 40, 28).scale(0.128, 0.128, 0.106).translate(H.x - 0.012, H.y - 0.004, 0));                         // liner and balaclava
  const visor = slab([...Array(15).keys()].map((i) => [...Array(41).keys()].map((k) => { const az = lerp(-1.36, 1.36, k / 40); return shell(az, lerp(0.62, -0.1 - 0.2 * (1 - sm(0.2, 0.75, Math.abs(az))) * -0.6, i / 14), 0.007); })), (p) => { const v = V(H.x - p[0], H.y - p[1], -p[2]).setLength(0.003); return [v.x, v.y, v.z]; }, V(1, 0, 0));
  black.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(25).keys()].map((k) => V(...shell(lerp(-1.42, 1.42, k / 24), 0.63, 0.005)))), 60, 0.0045, 8));   // edge roll along the visor's top
  // mask: a moulded cup over nose and mouth, a hard shell on it, inhalation and exhalation valves
  const mk = (f, y, w, h, n = 32) => [...Array(n).keys()].map((k) => { const a = (k / n) * TAU, c = Math.cos(a), s = Math.sin(a); return [H.x + f, H.y + y + s * h * (s > 0 ? 1.18 : 1), c * w * (s > 0 ? 1 - 0.42 * s : 1)]; });
  const cup = outward(FR.gridSurface([mk(0.07, -0.05, 0.056, 0.058), mk(0.1, -0.052, 0.055, 0.056), mk(0.128, -0.058, 0.048, 0.049), mk(0.148, -0.066, 0.037, 0.038), mk(0.158, -0.07, 0.022, 0.024), mk(0.16, -0.071, 0.001, 0.001)], { closed: true, uv: 'n' }));
  hose.push(cup);
  black.push(new THREE.CylinderGeometry(0.0165, 0.018, 0.02, 24).rotateZ(-Math.PI / 2 - 0.35).translate(H.x + 0.158, H.y - 0.06, 0), new THREE.CylinderGeometry(0.02, 0.021, 0.026, 24).translate(H.x + 0.13, H.y - 0.108, 0));
  for (const d of [1, -1]) {
    const p = V(...shell(d * 1.4, -0.28, 0.006)), q = V(H.x + 0.11, H.y - 0.055, d * 0.053);
    steel.push(new THREE.BoxGeometry(0.03, 0.02, 0.007).translate(p.x, p.y, p.z));                                                 // bayonet receiver
    black.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p, p.clone().lerp(q, 0.5).add(V(0.006, 0, d * 0.006)), q]), 14, 0.0052, 8));
  }
  // corrugated hose to the connector on the harness, and the chin / nape strap
  const con = V(...body(0.4, -0.5, 0.036));
  hose.push(limb([V(H.x + 0.13, H.y - 0.118, 0), V(H.x + 0.15, H.y - 0.19, -0.008), V(H.x + 0.13, H.y - 0.28, -0.03), con.clone().add(V(0.035, 0.05, 0)), con], [0.0155, 0.0155, 0.0155, 0.0155, 0.0155], { rows: 200, cols: 18, cap: false, fold: (t) => 1 + 0.12 * Math.sin(t * TAU * 38) }));
  steel.push(new THREE.CylinderGeometry(0.02, 0.022, 0.04, 20).translate(con.x, con.y, con.z));

  return [mesh(merge(suit), F.suit()), mesh(merge(skin), F.skinTone()), mesh(merge(gear), F.vest()), mesh(merge(gloves), F.glove()), mesh(merge(boots), F.boot()), mesh(merge(grey), F.helmet()), mesh(merge(black), F.black()), mesh(merge(hose), F.rubber()), mesh(merge(steel), F.steel()), mesh(visor, F.visor())];
}
