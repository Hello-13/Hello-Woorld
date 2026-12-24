// Fine structure for parts whose first shapes were only envelopes: the welded tail booms, the engine's mounts, the
// APU's air ducts, the canopy's actuator and jettison motors, accumulators, and the nozzle's cold structure. Each is
// drawn in place, in aircraft coordinates, inside the space its envelope had. Layout and class of hardware follow the
// public descriptions quoted in each part's text; rib pitches, bolt counts and fittings are representative.

import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { mesh } from '../../engine/assembly.js';
import { turned, bolt, screw, plateYZ } from '../../engine/kit.js';
import { kitGroup, along, lug, clevis, pin, union, plateXY, jackBarrel, rodEnd } from './hardware.js';
import * as FR from './layout.js';

const HP = Math.PI / 2, TAU = Math.PI * 2;
const X = FR.X, lerp = FR.lerp;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** A mesh the envelope refit (refits.js) leaves alone. */
export const raw = (geo, mat) => { const m = mesh(geo, mat); m.userData.kit = true; return m; };

/** Loose quads and triangles, each turned to face `out`; flat-shaded unless creased. */
class Faces {
  constructor() { this.p = []; }
  tri(a, b, c, out) {
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    if (n.lengthSq() < 1e-16) return;
    for (const q of out && n.dot(out) < 0 ? [a, c, b] : [a, b, c]) this.p.push(q.x, q.y, q.z);
  }
  quad(a, b, c, d, out) { this.tri(a, b, c, out); this.tri(a, c, d, out); }
  /** A square-edged bar from a to b standing on a face of normal n: w wide, from `base` below to `h` above. */
  bar(a, b, n, w, h, base = 0) {
    const d = b.clone().sub(a).normalize(), s = d.clone().cross(n).normalize(), q = (p, u, v) => p.clone().addScaledVector(s, u).addScaledVector(n, v), i = s.clone().negate();
    this.quad(q(a, -w / 2, h), q(a, w / 2, h), q(b, w / 2, h), q(b, -w / 2, h), n);
    this.quad(q(a, w / 2, h), q(a, w / 2, -base), q(b, w / 2, -base), q(b, w / 2, h), s);
    this.quad(q(a, -w / 2, h), q(a, -w / 2, -base), q(b, -w / 2, -base), q(b, -w / 2, h), i);
    this.quad(q(a, -w / 2, h), q(a, w / 2, h), q(a, w / 2, -base), q(a, -w / 2, -base), d.clone().negate());
    this.quad(q(b, -w / 2, h), q(b, w / 2, h), q(b, w / 2, -base), q(b, -w / 2, -base), d);
  }
  geo(crease = 0) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.computeVertexNormals();
    return crease ? toCreasedNormals(g, crease) : g;
  }
}
/** Join rings of points (closed loops) into a surface; `out(p, centre)` tells which way it faces. */
function rings(F, R, inward = false) {
  for (let i = 0; i < R.length - 1; i++) {
    const c = R[i].reduce((s, p) => s.add(p), V(0, 0, 0)).multiplyScalar(1 / R[i].length), n = R[i].length;
    for (let j = 0; j < n; j++) {
      const a = R[i][j], b = R[i][(j + 1) % n], e = R[i + 1][(j + 1) % n], f = R[i + 1][j], out = a.clone().add(b).multiplyScalar(0.5).sub(c);
      F.quad(a, b, e, f, inward ? out.negate() : out);
    }
  }
}

// ------------------------------------------------------------------ stabilator pivot
/** Radius of the pivot shaft in its bearings: a 10 in cylinder (Machine Design, 26 Feb 1999). */
export const PIVOT_R = 0.127;
const CRANK = [0.06, -0.156];                                    // the crank's eye from the shaft's axis (x, y)
/**
 * The stabilator's fibre-placed composite pivot shaft: a 10 in cylinder in the boom's bearings that blends, outside the
 * boom, into a rectangular spar about 4 in wide running out inside the stabilator. half(z): half the depth it has there.
 * Returned with its bearing journals, its inboard retaining cap and the actuator's crank, clamped on between the bearings.
 */
export function pivotShaft(side, { zIn = 1.418, zCyl = 1.695, zBox = 1.9, zEnd = 3.15, half }) {
  const F0 = new Faces(), ox = X(FR.STAB.pivotS), oy = FR.STAB.y, n = 64;
  const row = (z, wall = 0) => {
    const t = FR.smooth(zCyl, zBox, z), a = lerp(PIVOT_R, 0.051, t) - wall, b = lerp(PIVOT_R, Math.min(PIVOT_R, half(Math.max(z, zBox))), t) - wall, m = 2 / lerp(2, 7, t);
    return [...Array(n).keys()].map((i) => { const w = (i / n) * TAU, c = Math.cos(w), s = Math.sin(w); return V(ox - 0.035 * t + a * Math.sign(c) * Math.abs(c) ** m, oy + b * Math.sign(s) * Math.abs(s) ** m, side * z); });
  };
  const zs = [zIn, 1.5, 1.6, ...[...Array(17).keys()].map((i) => lerp(zCyl, zBox, i / 16)), 2.1, 2.3, 2.5, 2.7, 2.9, zEnd];
  rings(F0, zs.map((z) => row(z)));
  const inner = [zIn, zCyl].map((z) => row(z, 0.03)); rings(F0, inner, true);
  for (const [a, b, o] of [[row(zIn), inner[0], -side], [row(zEnd), row(zEnd, 0.02), side]]) for (let i = 0; i < n; i++) { const j = (i + 1) % n; F0.quad(a[i], a[j], b[j], b[i], V(0, 0, o)); }
  { const e = row(zEnd, 0.02), c = V(ox - 0.035, oy, side * zEnd); for (let i = 0; i < n; i++) F0.tri(c, e[i], e[(i + 1) % n], V(0, 0, side)); }
  // where the shaft crosses the gap between the body's edge and the tail it wears a sleeve in the skin's own coating
  const S0 = new Faces(); rings(S0, [1.8, 1.83, 1.86, 1.88, 1.9, 1.92, 1.955].map((z) => row(z, -0.0012)));
  const kit = kitGroup((k) => {
    // in the shaft's frame: x along its axis, outboard
    const ax = (z, fn) => k.at(ox, oy, side * z, [0, -side * HP, 0], fn), r = PIVOT_R;
    for (const z of [1.45, 1.65]) ax(z, () => k.add('chrome', turned([[-0.024, r - 0.001], [-0.024, r + 0.0008], [0.024, r + 0.0008], [0.024, r - 0.001]], 72)));      // metal sleeves the bearings run on
    ax(zIn, () => { k.add('machined', turned([[-0.006, 0.05], [-0.006, r - 0.012], [-0.002, r - 0.004], [0.004, r - 0.004], [0.004, 0.05], [-0.006, 0.05]], 64)); k.boltRing('steel', 16, r - 0.02, -0.006, 0.0038, -1); });
    // the crank: a split clamp round the shaft with an arm down to the actuator's rod end
    const [cx, cy] = CRANK, L = Math.hypot(cx, cy), th = Math.atan2(cy, cx);
    k.at(ox, oy, side * 1.55, () => {
      const ring = (a, m, f, g) => [...Array(m + 1).keys()].map((i) => { const w = f + ((g - f) * i) / m; return [a * Math.cos(w), a * Math.sin(w)]; });
      k.add('machined', plateXY([...ring(r + 0.013, 60, th + 0.42, th + TAU - 0.42), [cx + 0.024 * Math.cos(th - 0.9), cy + 0.024 * Math.sin(th - 0.9)], [cx + 0.024 * Math.cos(th), cy + 0.024 * Math.sin(th)], [cx + 0.024 * Math.cos(th + 0.9), cy + 0.024 * Math.sin(th + 0.9)]], [ring(r + 0.0005, 60, 0, TAU).slice(0, -1).reverse()], 0.02, 0.0015), [0, 0, 0.021]);
      k.add('machined', plateXY([...ring(r + 0.013, 60, th + 0.42, th + TAU - 0.42), [cx + 0.024 * Math.cos(th - 0.9), cy + 0.024 * Math.sin(th - 0.9)], [cx + 0.024 * Math.cos(th), cy + 0.024 * Math.sin(th)], [cx + 0.024 * Math.cos(th + 0.9), cy + 0.024 * Math.sin(th + 0.9)]], [ring(r + 0.0005, 60, 0, TAU).slice(0, -1).reverse()], 0.02, 0.0015), [0, 0, -0.021]);
      pin(k, cx, cy, 0.07, 0.009);
      for (let i = 0; i < 10; i++) { const w = th + 0.75 + (i / 9) * (TAU - 1.5); k.add('steel', new THREE.CylinderGeometry(0.0035, 0.0035, 0.066, 10).rotateX(HP), [(r + 0.0065) * Math.cos(w), (r + 0.0065) * Math.sin(w), 0]); }
    });
  });
  return { shaft: F0.geo(0.6), sleeve: S0.geo(0.6), kit };
}
/** The stabilator's actuator, lying forward inside the boom from the crank: a tandem ram with its servo-valve manifold. */
export function stabActuator(side, s0 = 15.68) {
  return kitGroup((k) => {
    const z = side * 1.55, a = V(X(s0), -0.115, z), b = V(X(FR.STAB.pivotS) + CRANK[0], FR.STAB.y + CRANK[1], z), T = a.distanceTo(b), R = 0.047, rr = 0.019, L = 0.5;
    along(k, a, b, V(0, 1, 0), () => {
      jackBarrel(k, L, R, rr);
      // centre gland between the two pistons, the rod and its bearing eye
      k.add('machined', turned([[L * 0.5 - 0.026, R * 0.8], [L * 0.5 - 0.026, R * 1.06], [L * 0.5 + 0.026, R * 1.06], [L * 0.5 + 0.026, R * 0.8]], 48)); k.boltRing('steel', 12, R * 0.96, L * 0.5 + 0.026, 0.0024);
      k.add('chrome', turned([[L - 0.03, 0], [L - 0.03, rr], [T - 0.05, rr], [T - 0.05, 0]], 40));
      k.at(T, 0, 0, [0, Math.PI, 0], () => rodEnd(k, 0.0125));
      // servo-valve manifold on the barrel's side: valves, position sensor and one connector per channel of the triplex controls
      k.box('castMg', 0.2, 0.05, 0.03, [L * 0.56, 0.012, -side * (R + 0.008)], null, 0.004);
      for (const [x, y] of [[0.05, 0.0], [0.0, 0.0], [-0.05, 0.0]]) { k.at(L * 0.56 + x, 0.037 + y, -side * (R + 0.008), [0, 0, HP], () => { k.add('steel', turned([[0, 0.011], [0.016, 0.011], [0.018, 0.009], [0.018, 0]], 24)); }); k.connector([L * 0.56 + x, 0.012, -side * (R + 0.024)], 0.007, { rot: [0, side * HP, 0], cable: 0.008 }); }
      k.bolts('steel', [[L * 0.56 + 0.09, 0.037, -side * (R + 0.008)], [L * 0.56 - 0.09, 0.037, -side * (R + 0.008)]], 0.003, 'y');
      k.add('machined', turned([[L * 0.2, 0], [L * 0.2, 0.008], [T - 0.14, 0.008], [T - 0.14, 0.004], [T - 0.08, 0.004], [T - 0.08, 0]], 20), [0, R + 0.016, side * 0.02]);          // position transducer
      k.box('machined', 0.012, 0.05, 0.02, [T - 0.085, R * 0.5, side * 0.018], null, 0.002);
    });
    // its anchor: a clevis on the boom's frame
    k.at(a.x + 0.05, a.y, z, [0, Math.PI, 0], () => { k.box('machined', 0.014, 0.13, 0.12, null, null, 0.003); k.bolts('steel', [1, -1].flatMap((u) => [1, -1].map((v) => [0.007, u * 0.05, v * 0.046])), 0.0045, 'x'); k.at(0, 0, 0, () => clevis(k, 'machined', 0.05, 0.02, 0.03, 0.042, 0.012)); });
  });
}

// ------------------------------------------------------------------ aft booms
/**
 * One welded titanium boom (right side at side = 1): isogrid panels between corner chords, machined frames with their
 * weld beads, fin attach pads on top, the stabilator's bearing housing, end bulkheads. top(s), bot(s) bound its depth.
 */
export function aftBoom(side, { s0, s1, z, w, top, bot }) {
  const D = 0.011, face = [                                                             // [point on the face, outward normal]; v runs 0 … 1 across it
    { at: (s, v) => V(X(s), lerp(bot(s), top(s), v), side * (z + w / 2)), n: V(0, 0, side), k: 'out' },
    { at: (s, v) => V(X(s), lerp(bot(s), top(s), v), side * (z - w / 2)), n: V(0, 0, -side), k: 'in' },
    { at: (s, v) => V(X(s), top(s), side * (z + (v - 0.5) * w)), n: V(0, 1, 0), k: 'top' },
    { at: (s, v) => V(X(s), bot(s), side * (z + (v - 0.5) * w)), n: V(0, -1, 0), k: 'bot' },
  ];
  const frames = [s0 + 0.03, 12.9, 13.75, 14.6, 15.45, 16.2, 16.8, s1 - 0.03], sheet = new Faces(), rib = new Faces(), frame = new Faces(), weld = new Faces();
  const covers = { out: [12.5, 14.18, 15.03], in: [], top: [], bot: [13.32, 15.82] }, P = [], G = [];
  const N = 44;
  for (const f of face) {
    const on = (s, v, h = 0) => f.at(s, v).addScaledVector(f.n, h);
    // (the side walls are bored for the pivot shaft: the sheet runs from the hole out to a rectangle of whole segments round it)
    const bored = f.n.z !== 0, h0 = Math.floor(((FR.STAB.pivotS - PIVOT_R - 0.03 - s0) / (s1 - s0)) * N), h1 = Math.ceil(((FR.STAB.pivotS + PIVOT_R + 0.03 - s0) / (s1 - s0)) * N);
    if (bored) {
      const sa = lerp(s0, s1, h0 / N), sb = lerp(s0, s1, h1 / N), m = 72, sp = FR.STAB.pivotS, yp = FR.STAB.y, zf = f.at(sp, 0.5).z - f.n.z * D, P0 = [], P1 = [];
      const corner = [[sa, 0.98], [sa, 0.02], [sb, 0.02], [sb, 0.98]].map(([s, v]) => Math.atan2(on(s, v).y - yp, s - sp));
      const angles = [...[...Array(m).keys()].map((i) => (i / m) * TAU - Math.PI), ...corner].sort((a, b) => a - b);
      for (const w of angles) {
        const c = Math.cos(w), q = Math.sin(w); let lo = 0, hi = 1;
        for (let i = 0; i < 26; i++) { const t = (lo + hi) / 2, s = sp + t * c, y = yp + t * q; if (s > sa && s < sb && y > on(s, 0.02).y && y < on(s, 0.98).y) lo = t; else hi = t; }
        P0.push(V(X(sp + (PIVOT_R + 0.012) * c), yp + (PIVOT_R + 0.012) * q, zf)); P1.push(V(X(sp + Math.max(lo, PIVOT_R + 0.0125) * c), yp + Math.max(lo, PIVOT_R + 0.0125) * q, zf));
      }
      for (let i = 0; i < angles.length; i++) { const j = (i + 1) % angles.length; sheet.quad(P0[i], P0[j], P1[j], P1[i], f.n); }
    }
    for (let i = 0; i < N; i++) { if (bored && i >= h0 && i < h1) continue; const a = lerp(s0, s1, i / N), b = lerp(s0, s1, (i + 1) / N); sheet.quad(on(a, 0.02, -D), on(b, 0.02, -D), on(b, 0.98, -D), on(a, 0.98, -D), f.n); }
    // corner chords: a flange along both edges of every face
    for (let i = 0; i < N; i++) { const a = lerp(s0, s1, i / N), b = lerp(s0, s1, (i + 1) / N); for (const v of [0, 1]) { const H = f.at(a, 1).distanceTo(f.at(a, 0)), q = 0.02 / H, u = v ? 1 - q : q; frame.quad(on(a, v), on(b, v), on(b, u), on(a, u), f.n); frame.quad(on(a, u), on(b, u), on(b, u, -D), on(a, u, -D), f.at(a, 0.5).sub(f.at(a, v))); } }
    // machined frames: a land round the box, a weld bead along each side of it where the panels meet it
    for (const s of frames) {
      frame.bar(on(s, 0), on(s, 1), f.n, 0.05, 0.003, D);
      for (const d of [-0.031, 0.031]) weld.bar(on(s + d, 0.03), on(s + d, 0.97), f.n, 0.007, 0.0008, D);
      P.push(...[...Array(4).keys()].map((i) => [on(s, 0.14 + 0.24 * i, 0.003), f.n]));
    }
    // isogrid: equilateral cells between frames
    for (let i = 0; i < frames.length - 1; i++) {
      const a = frames[i] + 0.036, b = frames[i + 1] - 0.036, H = f.at(a, 1).distanceTo(f.at(a, 0)) - 0.04, rows = Math.max(1, Math.round(H / 0.1)), cols = Math.max(2, Math.round((b - a) / ((H / rows) * 1.155)));
      const v = (j, s) => { const h = f.at(s, 1).distanceTo(f.at(s, 0)), q = 0.02 / h; return lerp(q, 1 - q, j / rows); };
      const cv = covers[f.k].find((c) => c > a && c < b), bore = f.n.z !== 0 && FR.STAB.pivotS > a && FR.STAB.pivotS < b, shut = (p) => { if (bore) return Math.hypot(p.x - X(FR.STAB.pivotS), p.y - FR.STAB.y) < PIVOT_R + 0.022; if (cv === undefined) return false; const o = f.at(cv, 0.5), q = p.clone().sub(o); return Math.hypot(q.x / 0.102, (f.n.y ? q.z : q.y) / (Math.min(0.075, H * 0.4) + 0.005)) < 1; };
      const put = (sa, ja, sb, jb) => {
        sa = Math.min(b, Math.max(a, sa)); sb = Math.min(b, Math.max(a, sb));
        const pa = on(sa, v(ja, sa), -D), pb = on(sb, v(jb, sb), -D);
        if (pa.distanceTo(pb) < 0.012) return;
        // (ribs run up to the cover's doubler and stop there)
        const n = cv === undefined && !bore ? 1 : 24, q = (i) => pa.clone().lerp(pb, i / n);
        for (let i = 0, from = -1; i <= n; i++) { const ok = i < n && !shut(q(i + 0.5)); if (ok && from < 0) from = i; if (!ok && from >= 0) { rib.bar(q(from), q(i), f.n, 0.0035, D - 0.001); from = -1; } }
      };
      const step = (b - a) / cols;
      for (let j = 0; j < rows; j++) for (let c = 0; c <= cols; c++) { const o = a + (c + (j % 2) / 2) * step; put(o, j, o + step / 2, j + 1); put(o, j, o - step / 2, j + 1); }
      for (let j = 1; j < rows; j++) for (let c = 0; c < cols; c++) put(a + c * step, j, a + (c + 1) * step, j);
      if (cv !== undefined) G.push([on(cv, 0.5, 0), f.n, H]);
    }
  }
  const kit = kitGroup((k) => {
    for (const [p, n] of P) k.at(p.x, p.y, p.z, [n.z ? n.z * HP : n.y < 0 ? Math.PI : 0, 0, 0], () => k.add('steel', bolt(0.0036)));
    // access covers: a doubler round an oval cover on its ring of screws
    for (const [p, n, H] of G) k.at(p.x, p.y, p.z, [n.z ? n.z * HP : n.y < 0 ? Math.PI : 0, 0, 0], () => {
      const b = Math.min(0.075, H * 0.4), oval = (a, c, m = 28) => [...Array(m).keys()].map((i) => { const t = (i / m) * TAU; return [a * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.8, c * Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** 0.8]; });
      k.add('tiDull', plateXY(oval(0.098, b), [oval(0.076, b - 0.022)], 0.009, 0.001).rotateX(HP), [0, -0.0055, 0]);
      k.add('machined', plateXY(oval(0.082, b - 0.016), [], 0.004, 0.0008).rotateX(HP), [0, 0.001, 0]);
      for (const [x, z] of oval(0.076, b - 0.022, 16)) k.add('steel', screw(0.0035), [x, 0.003, z]);
    });
    // fin attach pads on the top chord: a machined pad with its pair of shear lugs, over a frame
    for (const s of [12.9, 13.75, 14.6, 15.45]) k.at(X(s), top(s) + 0.003, side * (z - 0.035), () => {
      k.box('machined', 0.12, 0.012, 0.1, [0, 0.004, 0], null, 0.003);
      for (const q of [0.013, -0.013]) k.at(0, 0.008, q, [0, 0, HP], () => lug(k, 'machined', 0.013, 0.013, 0.024, 0.009, { hole: 0.45 }));
      k.bolts('steel', [[0.048, 0.01, 0.034], [0.048, 0.01, -0.034], [-0.048, 0.01, 0.034], [-0.048, 0.01, -0.034]], 0.0045, 'y');
    });
    // stabilator spindle bearings: a bolted housing on each side wall
    const sp = FR.STAB.pivotS, yp = FR.STAB.y;
    for (const q of [1, -1]) k.at(X(sp), yp, side * (z + (q * w) / 2), [0, -q * side * HP, 0], () => {
      const r = PIVOT_R;
      k.add('machined', turned([[-0.02, r + 0.006], [-0.02, r + 0.024], [0.004, r + 0.024], [0.006, r + 0.022], [0.006, r + 0.012], [0.013, r + 0.01], [0.013, r + 0.006], [-0.02, r + 0.006]], 72));
      k.add('chrome', turned([[-0.018, r + 0.001], [0.011, r + 0.001], [0.011, r + 0.006], [-0.018, r + 0.006], [-0.018, r + 0.001]], 72));
      k.boltRing('steel', 24, r + 0.0172, 0.0055, 0.0026);
    });
    // end bulkheads: pocketed webs with a lightening hole
    for (const [s, d] of [[s0, 1], [s1, -1]]) {
      const h = top(s) - bot(s), c = (top(s) + bot(s)) / 2, a = w / 2 - 0.016, b = h / 2 - 0.016, R = Math.min(a, b) * 0.62, hole = (cy) => [...Array(24).keys()].map((i) => [R * Math.cos((i / 24) * TAU), cy + R * Math.sin((i / 24) * TAU)]);
      k.add('machined', plateYZ([[-a, -b], [a, -b], [a, b], [-a, b]], h > 0.28 ? [hole(h * 0.22), hole(-h * 0.22)] : [hole(0)], 0.01, 0.001), [X(s) - d * 0.012, c, side * z]);
    }
  });
  return { sheet: sheet.geo(), rib: rib.geo(), frame: frame.geo(), weld: weld.geo(), kit };
}

// ------------------------------------------------------------------ engine mounts
/** Mount set of one engine: forward trunnions into the boom and the keel, and the swinging link at the augmentor. */
export function engineMounts(side, { sF, sA, y, zc, rCase, boomZ, keelZ, aft0, aft1 }) {
  return kitGroup((k) => {
    // outboard: pad on the fan case → tapered trunnion → spherical bearing in a split housing on the boom
    const a = V(X(sF), y, side * (Math.abs(zc) + rCase + 0.004)), b = V(X(sF), y, side * boomZ), L = a.distanceTo(b);
    along(k, a, b, V(0, 1, 0), () => {
      k.box('machined', 0.014, 0.15, 0.07, [0.007, 0, 0], null, 0.003);
      for (const s of [1, -1]) k.add('machined', plateXY([[0.013, s * 0.026], [0.05, s * 0.026], [0.05, s * 0.032], [0.02, s * 0.07], [0.013, s * 0.07]], [], 0.009, 0.0012));      // webs from the pad to the trunnion
      k.bolts('steel', [1, -1].flatMap((u) => [1, -1].map((v) => [0.014, u * 0.063, v * 0.022])), 0.0055, 'x');
      k.add('steel', turned([[0.012, 0], [0.012, 0.043], [0.022, 0.04], [0.034, 0.031], [L - 0.075, 0.027], [L - 0.07, 0.023], [L - 0.012, 0.023], [L - 0.01, 0.021], [L - 0.01, 0]], 40));
      k.add('chrome', turned([[L - 0.066, 0.023], [L - 0.062, 0.031], [L - 0.05, 0.0355], [L - 0.04, 0.0365], [L - 0.03, 0.0355], [L - 0.018, 0.031], [L - 0.014, 0.023]], 40));          // spherical ball
      k.add('machined', turned([[L - 0.058, 0.0365], [L - 0.06, 0.041], [L - 0.06, 0.05], [L - 0.02, 0.05], [L - 0.02, 0.041], [L - 0.022, 0.0365]], 40));                      // race and housing bore
      for (const s of [1, -1]) {
        k.box('machined', 0.044, 0.03, 0.066, [L - 0.04, s * 0.055, 0], null, 0.004);
        k.bolts('steel', [[L - 0.04, s * 0.07, 0.022], [L - 0.04, s * 0.07, -0.022]], 0.005, s > 0 ? 'y' : '-y');
      }
      k.box('machined', 0.014, 0.17, 0.07, [L - 0.007, 0, 0], null, 0.003);
      k.bolts('steel', [1, -1].flatMap((u) => [1, -1].map((v) => [L - 0.014, u * 0.076, v * 0.024])), 0.005, '-x');
      k.box('label', 0.03, 0.0008, 0.014, [L * 0.42, 0.0296, 0], null, 0.0002);
    });
    // inboard: a short trunnion straight into the keel web's bearing plate
    const c = V(X(sF), y, side * (Math.abs(zc) - rCase - 0.002)), d = V(X(sF), y, side * keelZ), M = c.distanceTo(d);
    along(k, c, d, V(0, 1, 0), () => {
      k.box('machined', 0.01, 0.13, 0.07, [0.002, 0, 0], null, 0.002);
      k.add('steel', turned([[0, 0], [0, 0.036], [M * 0.5, 0.03], [M + 0.004, 0.028], [M + 0.004, 0]], 36));
      k.box('machined', 0.01, 0.15, 0.07, [M - 0.004, 0, 0], null, 0.002);
      k.bolts('steel', [1, -1].flatMap((u) => [1, -1].map((v) => [M - 0.008, u * 0.066, v * 0.022])), 0.0045, '-x');
    });
    // aft: a link pinned at both ends, free to swing as the engine grows
    const A = aft0, B = aft1, l = A.distanceTo(B), r = 0.017;
    along(k, A, B, V(1, 0, 0), () => {
      k.box('machined', 0.012, 0.07, 0.1, [0.0, 0, 0], null, 0.003);
      k.bolts('steel', [1, -1].flatMap((u) => [1, -1].map((v) => [0.006, u * 0.024, v * 0.04])), 0.004, 'x');
      clevis(k, 'machined', 0.024, r, r * 1.3, 0.017, 0.01);
      k.at(0.024, 0, 0, () => { const e = l - 0.048; k.at(e * 0.25, 0, 0, [0, Math.PI, 0], () => lug(k, 'steel', e * 0.25, r * 0.95, 0.011, 0.015)); k.at(e * 0.75, 0, 0, () => lug(k, 'steel', e * 0.25, r * 0.95, 0.011, 0.015)); k.add('steel', turned([[e * 0.2, 0], [e * 0.2, 0.0125], [e * 0.8, 0.0125], [e * 0.8, 0]], 24)); });
      k.at(l, 0, 0, [0, Math.PI, 0], () => {
        k.box('machined', 0.012, 0.08, 0.12, [0, 0, 0], null, 0.003);
        k.bolts('steel', [1, -1].flatMap((u) => [1, -1].map((v) => [0.006, u * 0.028, v * 0.048])), 0.0045, 'x');
        clevis(k, 'machined', 0.024, r, r * 1.3, 0.017, 0.01);
      });
    });
  });
}

// ------------------------------------------------------------------ APU air ducts
/** Superellipse of half-sizes a (along U), b (along W) about c. */
const loop = (c, U, W, a, b, p, n) => [...Array(n).keys()].map((i) => { const t = (i / n) * TAU, x = Math.cos(t), y = Math.sin(t); return c.clone().addScaledVector(U, Math.sign(x) * Math.abs(x) ** (2 / p) * a).addScaledVector(W, Math.sign(y) * Math.abs(y) ** (2 / p) * b); });
/**
 * Thin-walled duct along points: secs = [[u, a, b, p], …] half-sizes and squareness along it. Returns its shell and a
 * band(u0, u1, h) maker for flanges, beads and clamps standing h outside it.
 */
export function thinDuct(points, secs, { up = V(0, 0, 1), t = 0.003, n = 40, m = 40, tension = 0.5 } = {}) {
  const c = new THREE.CatmullRomCurve3(points, false, 'catmullrom', tension);
  const sec = (u) => { let i = 0; while (i < secs.length - 2 && u > secs[i + 1][0]) i++; const [u0, ...A] = secs[i], [u1, ...B] = secs[i + 1], f = FR.smooth(0, 1, (u - u0) / (u1 - u0)); return A.map((q, j) => lerp(q, B[j], f)); };
  const at = (u, off) => { const p = c.getPointAt(u), T = c.getTangentAt(u), W = T.clone().cross(up).normalize(), U = W.clone().cross(T).normalize(), [a, b, q] = sec(u); return loop(p, U, W, a + off, b + off, q, n); };
  const S = new Faces(), us = [...Array(m + 1).keys()].map((i) => i / m);
  rings(S, us.map((u) => at(u, 0))); rings(S, us.map((u) => at(u, -t)), true);
  for (const [u, d] of [[0, -1], [1, 1]]) { const o = at(u, 0), i = at(u, -t), T = c.getTangentAt(u).multiplyScalar(d); for (let j = 0; j < n; j++) S.quad(o[j], o[(j + 1) % n], i[(j + 1) % n], i[j], T); }
  const len = c.getLength();
  const band = (u, w, h, Fc) => {
    const d = w / 2 / len, u0 = Math.max(0, u - d), u1 = Math.min(1, u + d), T = c.getTangentAt(u), A = at(u0, -t * 0.5), B = at(u0, h), C = at(u1, h), E = at(u1, -t * 0.5);
    rings(Fc, [B, C]);
    for (let j = 0; j < n; j++) { const k = (j + 1) % n; Fc.quad(A[j], A[k], B[k], B[j], T.clone().negate()); Fc.quad(E[j], E[k], C[k], C[j], T); }
  };
  return { geo: S.geo(0.7), band, at, curve: c, len };
}

/**
 * The APU's inlet scoop, exhaust elbow and the turbine power module's duct. A = FR.APU; top(s, z) the skin above.
 * Inlet: a ramp under the flush door falls to a throat with a screen, then turns down into the APU's scroll.
 */
export function apuDucts(A, top) {
  const [i0, i1] = A.inlet, zc = A.z, sI = A.s0 + 0.095, yI = A.y + 0.15, sE = sI + 0.052;
  const skin = new Faces(), rib = new Faces(), lip = new Faces(), T = 0.004;
  const hw = (s) => lerp(0.118, 0.075, FR.smooth(i0 + 0.1, sI - 0.06, s)), roof = (s, z) => top(s, Math.abs(z)) - 0.03, floor = (s) => lerp(top(i0, 1.7) - 0.052, yI, FR.smooth(i0 - 0.02, i1 + 0.04, s));
  const st = [...Array(25).keys()].map((i) => lerp(i0 + 0.02, sE, i / 24)), up = V(0, 1, 0), dn = V(0, -1, 0);
  for (let i = 0; i < 24; i++) {
    const a = st[i], b = st[i + 1], P = (s, y, z) => V(X(s), y, z);
    for (const q of [1, -1]) {
      const za = zc + q * hw(a), zb = zc + q * hw(b), o = V(0, 0, q);
      skin.quad(P(a, floor(a), za), P(b, floor(b), zb), P(b, roof(b, zb), zb), P(a, roof(a, za), za), o);
      skin.quad(P(a, floor(a), za - q * T), P(b, floor(b), zb - q * T), P(b, roof(b, zb), zb - q * T), P(a, roof(a, za), za - q * T), o.clone().negate());
      // flange along the mouth, against the underside of the skin
      if (b <= i1 + 0.01) { const f = 0.022; lip.quad(P(a, roof(a, za) + 0.002, za - q * T), P(b, roof(b, zb) + 0.002, zb - q * T), P(b, roof(b, zb + q * f) + 0.002, zb + q * f), P(a, roof(a, za + q * f) + 0.002, za + q * f), up); lip.quad(P(a, roof(a, za) - 0.002, za), P(b, roof(b, zb) - 0.002, zb), P(b, roof(b, zb + q * f) - 0.002, zb + q * f), P(a, roof(a, za + q * f) - 0.002, za + q * f), dn); }
    }
    const f0 = (y, s, d) => P(s, y - d, 0);
    if (b < sI - 0.055) for (const d of [0, T]) skin.quad(f0(floor(a), a, d).setZ(zc - hw(a)), f0(floor(b), b, d).setZ(zc - hw(b)), f0(floor(b), b, d).setZ(zc + hw(b)), f0(floor(a), a, d).setZ(zc + hw(a)), d ? dn : up);
    if (a >= i1 - 0.012) for (const d of [0, T]) { const r = (s, z) => V(X(s), roof(s, z) - d, z); for (let j = 0; j < 4; j++) { const u = (s, j2) => zc + lerp(-hw(s), hw(s), j2 / 4); skin.quad(r(a, u(a, j)), r(a, u(a, j + 1)), r(b, u(b, j + 1)), r(b, u(b, j)), d ? dn : up); } }
  }
  { const z0 = zc - hw(sE), z1 = zc + hw(sE); for (const d of [0, T]) skin.quad(V(X(sE - d), yI, z0), V(X(sE - d), yI, z1), V(X(sE - d), roof(sE, z1), z1), V(X(sE - d), roof(sE, z0), z0), V(d ? 1 : -1, 0, 0)); }
  { const s = i0 + 0.02, z0 = zc - hw(s), z1 = zc + hw(s); for (const d of [0, T]) skin.quad(V(X(s + d), floor(s), z0), V(X(s + d), floor(s), z1), V(X(s + d), roof(s, z1), z1), V(X(s + d), roof(s, z0), z0), V(d ? -1 : 1, 0, 0));
    // the flange turns the corners and runs across the front of the mouth, so the scoop hangs from the skin on three sides
    const f = 0.022, n = 6, za = z0 - f, zb = z1 + f; for (let j = 0; j < n; j++) { const u = lerp(za, zb, j / n), v = lerp(za, zb, (j + 1) / n); for (const [d, o] of [[0.002, up], [-0.002, dn]]) lip.quad(V(X(s - f), roof(s - f, u) + d, u), V(X(s - f), roof(s - f, v) + d, v), V(X(s + T), roof(s + T, v) + d, v), V(X(s + T), roof(s + T, u) + d, u), o); } }
  // hat stiffeners round the scoop
  for (const s of [9.96, 10.045, 10.13, 10.21, 10.29]) {
    const y0 = floor(s) - T, z0 = zc - hw(s), z1 = zc + hw(s);
    rib.bar(V(X(s), y0, z0), V(X(s), y0, z1), dn, 0.016, 0.009);
    for (const [z, q] of [[z0, -1], [z1, 1]]) rib.bar(V(X(s), y0 - 0.008, z), V(X(s), Math.min(roof(s, z), roof(s, z + q * 0.012), roof(s, z + q * 0.024)) - 0.022, z), V(0, 0, q), 0.016, 0.009);
  }
  // exhaust: a collector cone off the turbine, a lobster-back elbow, then a flattened outlet rising to the diamond door
  const pts = [V(X(10.905), A.y, zc), V(X(10.945), A.y + 0.004, zc), V(X(10.992), A.y + 0.035, zc + 0.004), V(X(11.0), A.y + 0.09, zc + 0.012), V(X(10.955), A.y + 0.148, zc + 0.03), V(X(10.86), A.y + 0.178, zc + 0.06), V(X(10.75), A.y + 0.208, zc + 0.09)];
  const ex = thinDuct(pts, [[0, 0.098, 0.098, 2], [0.12, 0.066, 0.066, 2], [0.55, 0.06, 0.06, 2.2], [1, 0.085, 0.03, 4]], { m: 48, n: 48 });
  const seg = new Faces(), clampF = new Faces();
  for (const u of [0.24, 0.33, 0.42, 0.51, 0.6]) ex.band(u, 0.006, 0.0022, seg);
  ex.band(0.012, 0.012, 0.008, clampF); ex.band(0.17, 0.012, 0.007, clampF); ex.band(0.7, 0.012, 0.007, clampF); ex.band(0.985, 0.008, 0.012, clampF);
  const kit = kitGroup((k) => {
    // debris screen across the throat, screws round the mouth flange, seal bellows onto the scroll
    const sT = i1 + 0.012, yT = floor(sT), h = roof(sT, zc) - yT, w = hw(sT);
    for (let i = 0; i <= 12; i++) k.add('steel', new THREE.CylinderGeometry(0.0011, 0.0011, h, 6), [X(sT), yT + h / 2, zc + lerp(-w, w, i / 12)]);
    for (let i = 1; i < 7; i++) k.add('steel', new THREE.CylinderGeometry(0.0011, 0.0011, 2 * w, 6), [X(sT), yT + (h * i) / 7 - 0.002, zc], [HP, 0, 0]);
    for (let i = 0; i < 9; i++) for (const q of [1, -1]) { const s = lerp(i0 + 0.05, i1 - 0.01, i / 8), z = zc + q * (hw(s) + 0.012); k.at(X(s), roof(s, z) - 0.002, z, [Math.PI, 0, 0], () => k.add('steel', screw(0.0032))); }
    for (let i = 0; i < 4; i++) k.box('rubber', 0.1 + (i % 2) * 0.008, 0.006, 0.146 + (i % 2) * 0.008, [X(sI), yI - 0.002 - i * 0.006, zc], null, 0.002);
    // V-band clamps' T-bolts on the exhaust, and its hot-section blanket with lacing studs
    for (const u of [0.012, 0.17, 0.7]) { const p = ex.at(u, 0.012)[6]; k.at(p.x, p.y, p.z, () => { k.box('steel', 0.012, 0.012, 0.012, null, null, 0.002); k.add('steel', turned([[-0.018, 0], [-0.018, 0.0024], [0.018, 0.0024], [0.018, 0]], 8)); k.add('machined', turned([[0.01, 0.0045], [0.017, 0.0045], [0.017, 0]], 6)); }); }
    // the turbine power module's exhaust: a steel line in clamped sections with a slip joint, to its port in the lower skin
    const S = A.SESX, L = [[A.s0 + 0.03, A.y + 0.1, zc + 0.12], [A.s0 + 0.12, A.y - 0.08, zc - 0.12], [S[0] - 0.05, S[1] + 0.05, S[2] + 0.06], S].map(([s, y, z]) => V(X(s), y, z)), c = new THREE.CatmullRomCurve3(L, false, 'catmullrom', 0.5);
    k.add('hotDS', new THREE.TubeGeometry(c, 60, 0.0235, 20)); k.add('hotDS', new THREE.TubeGeometry(c, 60, 0.0215, 20).scale(1, 1, 1));
    const cuff = (u, r, l, key, n = 28) => { const p = c.getPointAt(u), q = p.clone().add(c.getTangentAt(u)); along(k, p, q, V(0, 1, 0.01), () => k.add(key, turned([[-l / 2, 0.022], [-l / 2, r * 0.94], [-l / 2 + 0.002, r], [l / 2 - 0.002, r], [l / 2, r * 0.94], [l / 2, 0.022]], n))); };
    for (const u of [0.02, 0.34, 0.68]) { cuff(u, 0.0285, 0.012, 'steel'); }
    for (let i = 0; i < 7; i++) cuff(0.42 + i * 0.014, i % 2 ? 0.0245 : 0.0285, 0.0075, 'tiDull');
    cuff(0.985, 0.034, 0.008, 'machined');
  });
  return { scoop: skin.geo(), lip: lip.geo(), rib: rib.geo(), exhaust: ex.geo, seg: seg.geo(0.7), clamp: clampF.geo(0.7), kit };
}

/** Hinges and latches inside a flush upper-deck door: gooseneck arms along one edge, latches along the other. */
export function doorFittings(k, hingePts, latchPts, r = 0.006, lower = false) {
  const turn = lower ? [Math.PI, 0, 0] : [0, 0, 0];
  for (const p of hingePts) k.at(p.x, p.y, p.z, turn, () => {
    k.box('machined', 0.03, 0.005, 0.022, [0, -0.003, 0], null, 0.001);
    k.bolts('steel', [[0.01, -0.005, 0.006], [-0.01, -0.005, -0.006]], 0.002, '-y');
    k.at(0, -0.005, 0, [0, 0, -HP], () => { for (const s of [1, -1]) lug(k, 'machined', 0.014, r, r * 1.3, 0.005, { z: s * 0.006 }); pin(k, 0.014, 0, 0.018, r * 0.4); });
  });
  for (const p of latchPts) k.at(p.x, p.y, p.z, turn, () => {
    k.box('anodised', 0.028, 0.012, 0.018, [0, -0.007, 0], null, 0.002);
    k.add('steel', turned([[-0.004, 0], [-0.004, 0.0045], [0.02, 0.0045], [0.022, 0.003], [0.022, 0]], 12), [0.01, -0.008, 0]);
  });
}

// ------------------------------------------------------------------ canopy actuator, hinge and jettison motors
export function canopyActuator(foot, head, beam) {
  return kitGroup((k) => {
    const L = foot.distanceTo(head), R = 0.029, ro = 0.013;
    along(k, foot, head, V(-1, 0, 0), () => {
      // base clevis, gearbox, screw-jack barrel, ram and rod end
      k.at(0.0, 0, 0, [0, Math.PI, 0], () => lug(k, 'machined', 0.002, 0.02, 0.018, 0.022));
      k.box('castMg', 0.062, 0.06, 0.066, [0.046, 0, 0], null, 0.008);
      k.box('castMg', 0.05, 0.07, 0.05, [0.046, 0.045, 0], null, 0.01);
      k.bolts('steel', [1, -1].flatMap((u) => [1, -1].map((v) => [0.077, u * 0.022, v * 0.025])), 0.0032, 'x');
      const B = L * 0.6;
      k.add('anodised', turned([[0.076, 0.022], [0.076, R], [0.088, R], [0.09, R * 0.9], [B - 0.03, R * 0.9], [B - 0.028, R], [B - 0.004, R], [B, R * 0.8], [B, ro]], 36));
      for (const x of [0.4, 0.62]) k.add('steel', turned([[-0.004, R * 0.9], [-0.004, R * 0.98], [0.004, R * 0.98], [0.004, R * 0.9]], 36), [B * x + 0.05, 0, 0]);
      k.add('chrome', turned([[B - 0.002, ro], [L - 0.05, ro], [L - 0.05, 0]], 24));
      k.add('steel', turned([[L - 0.056, ro], [L - 0.056, ro * 1.5], [L - 0.04, ro * 1.5], [L - 0.04, 0]], 6));
      k.at(L - 0.042, 0, 0, () => lug(k, 'steel', 0.042, 0.018, 0.012, 0.018));
      // electric motor beside the barrel, brake at its end, thermal-cutout connector and leads
      k.add('machined', turned([[0.072, 0.02], [0.072, 0.026], [0.082, 0.026], [0.082, 0.023], [0.18, 0.023], [0.18, 0.026], [0.186, 0.026], [0.19, 0.02], [0.215, 0.02], [0.218, 0.017], [0.218, 0]], 32), [0, 0.056, 0]);
      for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; k.at(0.131, 0.056 + 0.0245 * Math.cos(a), 0.0245 * Math.sin(a), [a, 0, 0], () => k.box('machined', 0.09, 0.004, 0.0016, null, null, 0.0003)); }
      k.connector([0.046, 0.05, 0.026], 0.009, { rot: [0, -HP, 0], cable: 0.012, wire: 'harness' });
      k.tube('harness', [[0.046, 0.05, 0.062], [0.09, 0.058, 0.055], [0.16, 0.06, 0.036], [0.205, 0.058, 0.022]], 0.0045, 8);
      k.box('label', 0.034, 0.0008, 0.018, [B * 0.5 + 0.05, -R * 0.9, 0], null, 0.0002);
    });
    // aft hinge: a torque tube in two bearing blocks, a crank to the actuator and the canopy frame's two gooseneck arms
    const { x, y, w } = beam;
    k.add('steel', turned([[-w / 2, 0.009], [-w / 2, 0.016], [w / 2, 0.016], [w / 2, 0.009]], 32), [x, y, 0], [0, HP, 0]);
    for (const s of [1, -1]) {
      k.at(x, y, s * w * 0.46, [0, HP, 0], () => { k.add('machined', turned([[-0.013, 0.016], [-0.013, 0.027], [0.013, 0.027], [0.013, 0.016]], 32)); });
      k.box('machined', 0.056, 0.02, 0.028, [x, y - 0.03, s * w * 0.46], null, 0.003);
      k.bolts('steel', [[x + 0.021, y - 0.02, s * w * 0.46], [x - 0.021, y - 0.02, s * w * 0.46]], 0.0035, 'y');
      k.add('machined', plateXY([[-0.02, -0.02], [0.02, -0.02], [0.05, 0.004], [0.115, 0.008], [0.115, 0.024], [0.04, 0.024], [0.0, 0.02], [-0.02, 0.012]], [[[0.045, 0.01], [0.09, 0.0125], [0.09, 0.0195], [0.045, 0.0195]]], 0.014, 0.0015), [x, y, s * w * 0.3]);
      k.bolts('steel', [[x + 0.1, y + 0.024, s * w * 0.3], [x + 0.06, y + 0.024, s * w * 0.3]], 0.0032, 'y');
    }
    for (const s of [1, -1]) k.add('machined', plateXY([[-0.018, -0.02], [0.018, -0.02], [0.012, 0.016], [-0.012, 0.016]], [], 0.007, 0.001), [x, y - 0.002, s * 0.014]);
  });
}
/** Canopy jettison rocket motor: a filament-wound case, bell nozzle, igniter and its line, on two strap brackets. */
export function jettisonMotor(k, L, R) {
  k.add('gun', turned([[-L / 2, 0], [-L / 2, R * 0.72], [-L / 2 + R * 0.3, R * 0.95], [-L / 2 + R * 0.5, R], [L / 2 - R * 0.9, R], [L / 2 - R * 0.6, R * 0.9], [L / 2 - R * 0.2, R * 0.42], [L / 2, R * 0.38]], 36));
  k.add('hotDS', turned([[L / 2 - 0.004, R * 0.36], [L / 2 + R * 0.2, R * 0.42], [L / 2 + R * 0.7, R * 0.66], [L / 2 + R * 1.15, R * 0.8], [L / 2 + R * 1.15, R * 0.75], [L / 2 + R * 0.6, R * 0.58], [L / 2, R * 0.3]], 32));
  k.add('missileBand', turned([[-L * 0.3, R * 1.0], [-L * 0.3, R * 1.012], [-L * 0.24, R * 1.012], [-L * 0.24, R * 1.0]], 36));
  k.box('label', L * 0.22, 0.0006, R * 0.7, [L * 0.02, R * 1.002, 0], null, 0.0002);
  for (const x of [-0.12, 0.2]) {
    k.add('steel', turned([[-0.006, R], [-0.006, R * 1.09], [0.006, R * 1.09], [0.006, R]], 36), [x * L, 0, 0]);
    k.box('machined', 0.02, R * 0.5, R * 2.1, [x * L, -R * 1.12, 0], null, 0.002);
    for (const s of [1, -1]) k.bolts('steel', [[x * L, -R * 0.87, s * R * 0.86]], 0.0026, 'y');
  }
  k.add('machined', turned([[-L / 2 - 0.018, 0], [-L / 2 - 0.018, R * 0.4], [-L / 2, R * 0.46], [-L / 2, 0]], 6));
  k.tube('pipe', [[-L / 2 - 0.016, 0, 0], [-L / 2 - 0.03, 0.004, 0.0], [-L / 2 - 0.034, -R, R * 0.4], [-L * 0.3, -R * 1.2, R * 1.15], [L * 0.3, -R * 1.2, R * 1.15]], 0.0032, 8);
}

/** Canopy and emergency-jettison panel, l × w on y = 0: guarded canopy switch, ringed jettison button, lamps, placards. */
export function canopyPanel(k, l, w) {
  k.box('boxLight', l, 0.016, w, [0, -0.008, 0], null, 0.002); k.box('panelFace', l - 0.006, 0.004, w - 0.006, [0, 0.0015, 0], null, 0.001);
  k.bolts('steel', [1, -1].flatMap((a) => [1, -1].map((b) => [a * (l / 2 - 0.009), 0.0035, b * (w / 2 - 0.009)])), 0.0032, 'y', screw);
  // canopy open / hold / close: a lever-lock toggle between guard rails
  k.at(l * 0.24, 0.0035, 0, () => {
    k.add('steel', turned([[0, 0.0075], [0.004, 0.0075], [0.004, 0.005], [0.008, 0.005], [0.008, 0]], 6).rotateZ(HP));
    k.add('chrome', turned([[0.006, 0.0022], [0.026, 0.0034], [0.03, 0.0026], [0.031, 0]], 16).rotateZ(HP + 0.3));
    for (const s of [1, -1]) k.add('panelFace', plateXY([[-0.022, 0], [0.022, 0], [0.016, 0.022], [-0.016, 0.022]], [], 0.003, 0.0008), [0, 0, s * 0.017]);
    for (const x of [0.03, -0.03]) k.box('label', 0.004, 0.0004, 0.026, [x, 0.0002, 0], null, 0.0001);
  });
  // emergency stores jettison: a recessed button in a striped ring
  k.at(-l * 0.22, 0.0035, 0.012, () => {
    k.add('yellow', turned([[0, 0.022], [0.003, 0.022], [0.0035, 0.0205], [0.0035, 0.0145], [0, 0.0145]], 36).rotateZ(HP));
    for (let i = 0; i < 8; i++) k.at(0, 0.0036, 0, [0, (i / 8) * TAU, 0], () => k.box('black', 0.0055, 0.0005, 0.0045, [0.0176, 0, 0], [0, 0.5, 0], 0.0001));
    k.add('steel', turned([[0, 0.0145], [0.007, 0.0145], [0.007, 0.012], [0.001, 0.012]], 30).rotateZ(HP)); k.add('red', turned([[0, 0.0112], [0.0045, 0.0112], [0.0055, 0.0095], [0.0055, 0]], 30).rotateZ(HP));
  });
  for (const [x, c] of [[-0.012, 'lampGreen'], [0.004, 'displayAmber']]) { k.box('black', 0.012, 0.004, 0.016, [x, 0.0052, -0.032], null, 0.001); k.box(c, 0.009, 0.0012, 0.0125, [x, 0.0075, -0.032], null, 0.0003); }
  k.box('label', 0.05, 0.0004, 0.005, [-l * 0.22, 0.0037, -0.02], null, 0.0001);
}
/** Canopy jettison T-handle standing off +x: a striped grip on its shaft, collar with safety-pin hole, cable gland. */
export function jettisonHandle(k) {
  k.box('boxLight', 0.012, 0.062, 0.05, [0.006, 0, 0], null, 0.003); k.bolts('steel', [1, -1].flatMap((a) => [1, -1].map((b) => [0.012, a * 0.024, b * 0.018])), 0.003, 'x', screw);
  k.add('machined', turned([[0.011, 0.014], [0.026, 0.013], [0.028, 0.011], [0.028, 0]], 28)); k.add('chrome', turned([[0.026, 0.005], [0.046, 0.005]], 16));
  k.at(0.05, 0, 0, () => {
    const g = 0.034;
    k.add('yellow', turned([[-g, 0], [-g, 0.007], [-g + 0.003, 0.009], [-0.006, 0.0082], [0, 0.0095], [0.006, 0.0082], [g - 0.003, 0.009], [g, 0.007], [g, 0]], 24), null, [0, HP, 0]);
    for (const z of [-0.026, -0.016, 0.016, 0.026]) k.add('black', turned([[-0.0025, 0.0086], [-0.0025, 0.0092], [0.0025, 0.0092], [0.0025, 0.0086]], 24), [0, 0, z], [0, HP, 0]);
  });
  k.add('steel', turned([[-0.016, 0.0014], [0.016, 0.0014]], 8), [0.02, 0.0, 0], [0, HP, 0]); k.add('red', new THREE.TorusGeometry(0.008, 0.0011, 8, 24), [0.02, 0.0, 0.024]);
}

// ------------------------------------------------------------------ pressure vessels and small valves
/** Spherical nitrogen-charged accumulator, ports along x: girth weld and clamp, oil port, charging valve with gauge. */
export function sphereAccumulator(k, R) {
  const r = R * 0.94, P = []; for (let i = 0; i <= 26; i++) { const a = (i / 26) * Math.PI; P.push([-r * Math.cos(a), r * Math.sin(a)]); }
  k.add('anodised', turned(P, 48));
  k.add('steel', turned([[-0.0065, r * 0.98], [-0.0065, R], [-0.0045, R * 1.012], [0.0045, R * 1.012], [0.0065, R], [0.0065, r * 0.98]], 48));
  k.at(0, R * 1.0, 0, () => { k.box('steel', 0.014, 0.014, 0.01, null, null, 0.002); k.add('machined', turned([[-0.013, 0.0045], [-0.008, 0.0045], [-0.008, 0], [-0.013, 0]], 6)); });
  k.add('steel', turned([[r * 0.9, R * 0.34], [r * 1.02, R * 0.34], [r * 1.06, R * 0.24], [r * 1.2, R * 0.24], [r * 1.2, 0]], 6));
  k.at(-r * 0.97, 0, 0, [0, Math.PI, 0], () => {
    k.add('machined', turned([[-0.004, R * 0.26], [0.004, R * 0.26], [0.006, R * 0.16], [0.016, R * 0.16], [0.016, 0]], 6));
    k.add('black', turned([[0.0, R * 0.21], [0.0, R * 0.23], [0.011, R * 0.23], [0.012, R * 0.2], [0.012, 0]], 28), [0.011, R * 0.2, 0], [0, 0, HP * 0.5]);
  });
  k.box('label', R * 0.03, R * 0.32, R * 0.46, [0, 0, 0], null, 0.0004);
  k.at(0, 0, 0, [0, 0.62, 0.5], () => k.box('label', 0.0012, R * 0.36, R * 0.55, [r * 0.985, 0, 0], null, 0.0003));
}
/**
 * High-pressure gas or suppressant bottle, L long about x over its domes and R in radius: drawn shell with its girth
 * weld, two padded strap clamps on saddles, and at +x the neck with its valve head, gauge and burst disc.
 * eye: an optical flash detector on the valve head (dry-bay canisters).
 */
export function gasBottle(k, L, R, metal, { eye = false } = {}) {
  const h = L / 2 - R, d = [...Array(15).keys()].map((i) => (i / 14) * HP);
  k.add(metal, turned([...d.map((a) => [-h - R * Math.cos(a), R * Math.sin(a)]), ...d.slice().reverse().map((a) => [h + R * Math.cos(a), R * Math.sin(a)])], 56));
  for (const x of [-h, h]) k.add('steel', turned([[x - 0.0018, R * 0.99], [x - 0.0006, R * 1.012], [x + 0.0006, R * 1.012], [x + 0.0018, R * 0.99]], 56));              // girth welds
  for (const x of [-0.58 * h, 0.58 * h]) k.at(x, 0, 0, () => {
    const w = R * 0.2;
    k.add('black', turned([[-w * 1.2, R * 0.99], [-w * 1.2, R * 1.025], [w * 1.2, R * 1.025], [w * 1.2, R * 0.99]], 56)); k.add('steel', turned([[-w, R * 1.02], [-w, R * 1.05], [w, R * 1.05], [w, R * 1.02]], 56));
    k.box('machined', w * 2.6, R * 0.3, R * 1.1, [0, -R * 1.02, 0], null, R * 0.04);
    for (const q of [1, -1]) { k.box('steel', w * 1.6, R * 0.12, R * 0.26, [0, q * R * 0.1, R * 1.12], null, 0.0008); k.bolts('steel', [[w * 0.8, -R * 0.9, q * R * 0.44], [-w * 0.8, -R * 0.9, q * R * 0.44]], R * 0.05, 'y'); }
    k.add('steel', new THREE.CylinderGeometry(R * 0.045, R * 0.045, R * 0.42, 12), [0, 0, R * 1.14]);
  });
  k.at(h + R, 0, 0, () => {
    k.add('machined', turned([[-R * 0.12, R * 0.42], [R * 0.02, R * 0.4], [R * 0.06, R * 0.3], [R * 0.2, R * 0.3], [R * 0.2, 0]], 40));
    k.box('machined', R * 0.55, R * 0.62, R * 0.55, [R * 0.44, 0, 0], null, R * 0.06);
    union(k, [R * 0.44, R * 0.3, 0], R * 0.13); k.add('steel', turned([[R * 0.7, R * 0.2], [R * 0.86, R * 0.2], [R * 0.88, R * 0.12], [R * 0.88, 0]], 6));
    if (eye) k.at(R * 0.44, 0, R * 0.26, [0, -HP, 0], () => { k.add('anodised', turned([[0, R * 0.3], [R * 0.3, R * 0.3], [R * 0.36, R * 0.26], [R * 0.36, R * 0.2]], 36)); k.add('gold', turned([[R * 0.3, R * 0.2], [R * 0.36, R * 0.1], [R * 0.37, 0]], 30)); });
    else k.at(R * 0.44, 0, R * 0.26, [0, -HP, 0], () => { k.add('steel', turned([[0, R * 0.25], [R * 0.16, R * 0.27], [R * 0.2, R * 0.25], [R * 0.2, R * 0.21], [R * 0.17, R * 0.2]], 40)); k.add('label', turned([[R * 0.172, R * 0.21], [R * 0.172, 0]], 36)); k.box('black', R * 0.02, R * 0.2, R * 0.025, [R * 0.18, R * 0.06, 0], [0.6, 0, 0], 0.0002); });
    k.connector([R * 0.44, -R * 0.02, -R * 0.27], R * 0.11, { rot: [0, HP, 0], cable: 0 });
  });
  k.at(0, 0, 0, [0.9, 0, 0], () => k.box('label', h * 0.55, 0.0012, R * 0.6, [0, R * 0.995, 0], null, 0.0003));
}
/** Spherical fire bottle of radius R: welded halves, two cartridge-fired discharge heads, fill valve and gauge, mount lugs on the seam. side: which way (±z) its first discharge head points; the second points down. */
export function fireBottle(k, R, side = 1) {
  const P = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI; P.push([-R * Math.cos(a), R * Math.sin(a)]); }
  k.at(0, 0, 0, [0, 0, HP], () => { k.add('red', turned(P, 64)); k.add('steel', turned([[-0.004, R * 0.98], [-0.004, R * 1.03], [0.004, R * 1.03], [0.004, R * 0.98]], 64)); });
  for (let i = 0; i < 3; i++) k.at(0, 0, 0, [0, (i / 3) * TAU + side * HP, 0], () => { k.box('machined', R * 0.3, R * 0.11, R * 0.42, [R * 1.1, 0, 0], null, R * 0.03); k.bolts('steel', [[R * 1.14, R * 0.055, R * 0.12], [R * 1.14, R * 0.055, -R * 0.12]], R * 0.05, 'y'); });
  for (const rot of [[0, -side * HP, 0], [0, 0, -HP]]) k.at(0, 0, 0, rot, () => {                                                                       // discharge heads, each with its cartridge and lead
    k.add('machined', turned([[R * 0.95, R * 0.3], [R * 1.04, R * 0.3], [R * 1.06, R * 0.22], [R * 1.3, R * 0.22], [R * 1.32, R * 0.18], [R * 1.44, R * 0.18], [R * 1.44, R * 0.13], [R * 1.36, R * 0.12]], 36)); k.boltRing('steel', 6, R * 0.255, R * 1.04, R * 0.03);
    k.add('brass', new THREE.CylinderGeometry(R * 0.08, R * 0.08, R * 0.32, 6).rotateX(HP), [R * 1.17, 0, R * 0.3]); k.connector([R * 1.17, 0, R * 0.45], R * 0.08, { rot: [0, -HP, 0], cable: R * 0.12 });
  });
  k.at(0, 0, 0, [0, 0, HP - 0.5], () => { k.add('steel', turned([[R * 0.97, R * 0.16], [R * 1.1, R * 0.16], [R * 1.12, R * 0.27], [R * 1.22, R * 0.27], [R * 1.24, R * 0.24], [R * 1.22, R * 0.22]], 36)); k.add('label', turned([[R * 1.222, R * 0.23], [R * 1.222, 0]], 32)); k.box('black', R * 0.02, R * 0.2, R * 0.025, [R * 1.23, R * 0.05, 0], [0.6, 0, 0], 0.0002); });
  k.at(0, 0, 0, [0, 0, HP + 0.45], () => { k.add('machined', turned([[R * 0.97, R * 0.13], [R * 1.12, R * 0.13], [R * 1.14, R * 0.08], [R * 1.26, R * 0.08], [R * 1.26, 0]], 6)); });
  k.add('label', new THREE.SphereGeometry(R * 1.004, 16, 10, Math.PI - 0.92, 0.62, HP - 0.55, 0.4));
}
/** Cylindrical piston accumulator along x: barrel between bolted end caps, gas valve and gauge, saddle clamps. */
export function pistonAccumulator(k, L, R) {
  const e = L / 2;
  k.add('anodised', turned([[-e + 0.03, R * 0.9], [e - 0.03, R * 0.9]], 44));
  for (const s of [1, -1]) k.at(0, 0, 0, s > 0 ? null : [0, Math.PI, 0], () => {
    k.add('machined', turned([[e - 0.036, R * 0.88], [e - 0.036, R], [e - 0.012, R], [e - 0.008, R * 0.93], [e - 0.008, R * 0.5], [e, R * 0.44], [e, 0]], 44));
    k.boltRing('steel', 8, R * 0.76, e - 0.008, 0.0034);
  });
  for (const x of [-0.2, 0.2]) { k.add('steel', turned([[-0.008, R * 0.9], [-0.008, R * 0.97], [0.008, R * 0.97], [0.008, R * 0.9]], 44), [x * L, 0, 0]); k.box('steel', 0.016, 0.018, 0.012, [x * L, 0, R * 1.0], null, 0.002); }
  union(k, [e - 0.002, 0, 0], R * 0.13, [0, 0, 0]);
  k.at(-e, 0, 0, [0, Math.PI, 0], () => {
    k.add('machined', turned([[-0.002, R * 0.2], [0.012, R * 0.2], [0.012, 0]], 6));
    k.at(0.008, R * 0.42, 0, () => { k.add('black', turned([[0, R * 0.32], [0.011, R * 0.32], [0.012, R * 0.29], [0.009, R * 0.28], [0.009, 0]], 32)); k.add('label', turned([[0.0088, R * 0.27], [0.0093, 0]], 32)); k.box('red', 0.0006, R * 0.22, 0.0012, [0.0098, R * 0.06, 0], [0.7, 0, 0], 0.0001); });
  });
  k.box('label', L * 0.24, 0.0008, R * 0.8, [0, R * 0.9, 0], null, 0.0002);
}
/** Cabin-pressure outflow valve on a bulkhead, +x into the cockpit: mounting ring, screened poppet, control head. */
export function outflowValve(k, R) {
  k.add('machined', turned([[-0.004, R * 0.62], [-0.004, R], [0.006, R], [0.008, R * 0.94], [0.008, R * 0.8], [0.026, R * 0.76], [0.028, R * 0.72], [0.028, R * 0.64], [-0.004, R * 0.62]], 48));
  k.boltRing('steel', 10, R * 0.9, 0.0072, 0.0032);
  k.add('steel', turned([[0.012, 0], [0.012, R * 0.6], [0.016, R * 0.62], [0.02, R * 0.5], [0.024, R * 0.2], [0.024, 0]], 40));                          // the poppet on its seat
  for (let i = -5; i <= 5; i++) { const z = (i / 5.5) * R * 0.66, h = 2 * Math.sqrt(Math.max(0, (R * 0.68) ** 2 - z * z)); k.add('steel', new THREE.CylinderGeometry(0.0008, 0.0008, h, 6), [0.027, 0, z]); k.add('steel', new THREE.CylinderGeometry(0.0008, 0.0008, h, 6), [0.0275, z, 0], [HP, 0, 0]); }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; k.at(0, 0, 0, [a, 0, 0], () => k.box('machined', 0.036, 0.007, 0.01, [0.026, R * 0.7, 0], [0, 0, -0.35], 0.0015)); }
  k.add('castMg', turned([[0.034, 0], [0.034, R * 0.46], [0.038, R * 0.5], [0.044, R * 0.5], [0.046, R * 0.44], [0.058, R * 0.4], [0.06, R * 0.3], [0.06, 0]], 40));
  k.boltRing('steel', 8, R * 0.46, 0.0438, 0.002);
  union(k, [0.05, R * 0.4, 0], 0.005);
  k.connector([0.059, 0, 0], 0.006, { cable: 0.006 });
}
/** Centrifugal augmentor pump along x from its drive pad at −L/2: pad flange, volute with outlet, inlet eye. */
export function centrifugalPump(k, L, R) {
  const h = L / 2;
  k.add('machined', turned([[-h, 0], [-h, R], [-h + 0.012, R], [-h + 0.014, R * 0.74], [-h + 0.05, R * 0.66], [-h + 0.056, R * 0.8], [-h + 0.064, R * 0.8]], 44));
  k.boltRing('steel', 8, R * 0.87, -h + 0.012, 0.0038); k.boltRing('steel', 8, R * 0.87, -h, 0.0034, -1);
  k.add('machined', turned([[-h - 0.004, R * 0.5], [-h - 0.004, R * 0.62], [-h, R * 0.62]], 40)); spline(k, -h, R * 0.17, -0.018);
  k.add('castMg', turned([[-h + 0.06, R * 0.6], [-h + 0.062, R * 0.96], [-h + 0.074, R * 1.0], [-h + 0.1, R * 1.0], [-h + 0.114, R * 0.94], [-h + 0.12, R * 0.62]], 44));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.at(-h + 0.087, 0, 0, [a, 0, 0], () => k.box('castMg', 0.05, 0.006, 0.006, [0, R * 1.0, 0], null, 0.001)); }
  k.boltRing('steel', 12, R * 0.86, -h + 0.117, 0.003);
  k.add('machined', turned([[-h + 0.118, R * 0.6], [-h + 0.15, R * 0.5], [-h + 0.17, R * 0.44], [h - 0.012, R * 0.44], [h - 0.012, R * 0.58], [h, R * 0.58], [h, 0]], 40));
  k.boltRing('steel', 6, R * 0.51, h - 0.012, 0.0028, -1);
  k.at(-h + 0.087, R * 0.94, 0, [0, 0, HP], () => k.add('castMg', turned([[-0.01, 0.017], [0.012, 0.015], [0.012, 0.022], [0.017, 0.022], [0.017, 0.011], [0.004, 0.0105], [0.004, 0]], 24))); k.at(-h + 0.087, R * 0.94, 0, [0, 0, HP], () => k.boltRing('steel', 4, 0.0165, 0.0165, 0.0022));
  k.box('castMg', 0.05, 0.03, R * 1.1, [-h + 0.145, -R * 0.6, 0], null, 0.005); k.connector([-h + 0.17, -R * 0.62, 0], 0.007, { cable: 0.008 });
}
/** The APU's turbine power module, 12 cm long about x: air scroll, small combustor, turbine case and exhaust stub. */
export function powerModule(k) {
  k.add('castMg', turned([[-0.06, 0], [-0.06, 0.034], [-0.054, 0.038], [-0.04, 0.038], [-0.036, 0.046], [-0.026, 0.052], [-0.008, 0.052], [0.002, 0.045], [0.004, 0.038], [0.004, 0]], 56));
  k.boltRing('steel', 8, 0.028, -0.06, 0.003, -1); k.boltRing('steel', 12, 0.0465, -0.0305, 0.0022, -1);
  k.add('inconel', turned([[0.002, 0.034], [0.006, 0.042], [0.012, 0.042], [0.014, 0.037], [0.034, 0.035], [0.036, 0.041], [0.041, 0.041], [0.043, 0.033], [0.058, 0.026]], 56));
  k.add('hotDS', turned([[0.05, 0.025], [0.062, 0.022], [0.082, 0.022], [0.084, 0.0245]], 48)); k.boltRing('steel', 12, 0.0385, 0.041, 0.002);
  // tangential air inlet with its union, fuel injector and igniter, the bracket that carries it on the gearbox
  k.at(-0.017, 0.034, 0.028, [HP, 0, 0], () => { k.add('castMg', new THREE.CylinderGeometry(0.0145, 0.0165, 0.05, 28), [0, 0.018, 0]); k.add('machined', new THREE.CylinderGeometry(0.0195, 0.0195, 0.007, 32), [0, 0.045, 0]); });
  for (const w of [0.6, 2.2, 3.9]) k.at(0.024, 0.036 * Math.cos(w), 0.036 * Math.sin(w), [w, 0, 0], () => k.add('brass', turned([[0, 0.0045], [0.012, 0.0045], [0.013, 0.0025], [0.02, 0.0025], [0.02, 0]], 12).rotateZ(HP)));
  k.tube('pipe', [[0.024, 0.05, 0.034], [0.0, 0.066, 0.03], [-0.04, 0.05, 0.01], [-0.066, 0.02, -0.02]], 0.0032, 8);
  k.box('machined', 0.018, 0.05, 0.03, [-0.02, -0.058, -0.012], null, 0.003); k.box('machined', 0.03, 0.008, 0.06, [-0.02, -0.084, -0.02], null, 0.002);
}
/** Splined drive shaft of radius r standing l off a face, along x. */
function spline(k, x, r, l) {
  const d = Math.sign(l);
  k.add('machined', turned([[x, r * 1.9], [x + d * 0.003, r * 1.8], [x + d * 0.003, r * 1.1]], 32));
  k.add('chrome', turned([[x, 0], [x, r * 0.9], [x + l * 0.92, r * 0.9], [x + l, r * 0.75], [x + l, 0]], 28));
  for (let i = 0; i < 16; i++) k.at(0, 0, 0, [(i / 16) * TAU, 0, 0], () => k.box('steel', Math.abs(l) * 0.75, r * 0.2, r * 0.18, [x + l * 0.5, r * 0.92, 0], null, 0.0003));
}
/** Outline round circles [[z, y, r], …] grown by g: their convex hull. */
function hull(C, g = 0) {
  const P = C.flatMap(([z, y, r]) => [...Array(48).keys()].map((i) => { const a = (i / 48) * TAU; return [z + (r + g) * Math.cos(a), y + (r + g) * Math.sin(a)]; })).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (Q) => { const H = []; for (const p of Q) { while (H.length > 1 && (H.at(-1)[0] - H.at(-2)[0]) * (p[1] - H.at(-2)[1]) - (H.at(-1)[1] - H.at(-2)[1]) * (p[0] - H.at(-2)[0]) <= 1e-9) H.pop(); H.push(p); } return H.slice(0, -1); };
  return [...half(P), ...half([...P].reverse())];
}
/** Points a pitch p apart round a closed outline. */
const roundIt = (O, p) => { const L = O.map((a, i) => Math.hypot(O[(i + 1) % O.length][0] - a[0], O[(i + 1) % O.length][1] - a[1])), T = L.reduce((a, b) => a + b), n = Math.round(T / p), out = []; let i = 0, at = 0; for (let k = 0; k < n; k++) { const d = (k * T) / n; while (at + L[i] < d) at += L[i++]; const f = (d - at) / L[i], a = O[i], b = O[(i + 1) % O.length]; out.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]); } return out; };
/**
 * Airframe-mounted accessory drive, L long about x (forward), centred on the generator's axis: an aft gear case across the
 * starter, the power take-off and the two pumps (zs: their offsets outboard), split on a bolted flange, and the
 * step-up case ahead of it to the generator's pad, with its own oil system.
 */
export function accessoryDrive(k, side, L, zs) {
  const a = L / 2, C = [[-0.15, -0.01, 0.082], [0, 0, 0.1], [zs[0], 0.005, 0.068], [zs[1], 0.005, 0.064]].map(([z, y, r]) => [z * side, y, r]);
  // aft gear case in two castings either side of the split flange
  k.add('castMg', plateYZ(hull(C), [], 0.05, 0.006), [-a + 0.025, 0, 0]); k.add('castMg', plateYZ(hull(C, -0.004), [], 0.045, 0.01), [-a + 0.079, 0, 0]);
  k.add('machined', plateYZ(hull(C, 0.013), [], 0.013, 0.0015), [-a + 0.052, 0, 0]);
  for (const [z, y] of roundIt(hull(C, 0.0065), 0.046)) for (const d of [1, -1]) k.at(-a + 0.052 + d * 0.0065, y, z, [0, 0, -d * HP], () => k.add('steel', bolt(0.0031)));
  // bearing covers on the forward face, a boss and its bolts over each shaft; the power take-off's oil seal aft
  for (const i of [0, 2, 3]) { const [z, y, r] = C[i]; k.at(-a + 0.101, y, z, () => { k.add('machined', turned([[0, r * 0.62], [0.008, r * 0.62], [0.01, r * 0.58], [0.01, r * 0.3], [0.006, r * 0.26], [0.006, 0]], 48)); k.boltRing('steel', 8, r * 0.49, 0.01, 0.0026); }); }
  k.at(-a, -0.01, 0, [0, Math.PI, 0], () => { k.add('machined', turned([[-0.001, 0.056], [0.006, 0.056], [0.008, 0.053], [0.008, 0.03], [0.002, 0.028]], 56)); k.boltRing('steel', 10, 0.0475, 0.008, 0.0026); });
  k.at(-a, -0.01, -0.15 * side, [0, Math.PI, 0], () => { k.add('machined', turned([[-0.001, 0.076], [0.005, 0.076], [0.007, 0.073], [0.007, 0.04], [0.001, 0.04]], 56)); });
  // step-up case to the generator: a round-shouldered barrel with ribs, its joint ring and the generator's mounting flange
  k.add('castMg', turned([[-a + 0.09, 0.098], [-a + 0.12, 0.094], [-a + 0.15, 0.084], [a - 0.12, 0.08], [a - 0.06, 0.088], [a - 0.03, 0.1], [a - 0.016, 0.1]], 72));
  k.add('machined', turned([[a - 0.017, 0.06], [a - 0.017, 0.106], [a - 0.004, 0.106], [a - 0.001, 0.103], [a - 0.001, 0.074], [a - 0.009, 0.071], [a - 0.009, 0]], 72));
  k.add('steel', turned([[a - 0.01, 0.034], [a - 0.004, 0.034], [a - 0.002, 0.032], [a - 0.002, 0.021], [a - 0.009, 0.02]], 48)); spline(k, a - 0.009, 0.016, 0.018); k.boltRing('steel', 12, 0.062, a - 0.009, 0.0026);
  for (let i = 0; i < 16; i++) k.at(a - 0.017, 0.0985 * Math.cos((i / 16) * TAU), 0.0985 * Math.sin((i / 16) * TAU), [0, 0, HP], () => k.add('steel', bolt(0.0028)));
  for (let i = 0; i < 10; i++) { const w = ((i + 0.5) / 10) * TAU; k.at(0, 0, 0, [w, 0, 0], () => k.add('castMg', plateXY([[-a + 0.1, 0.07], [a - 0.02, 0.07], [a - 0.02, 0.099], [a - 0.05, 0.095], [a - 0.12, 0.09], [-a + 0.15, 0.093], [-a + 0.1, 0.1]], [], 0.005, 0.001))); }
  k.add('machined', turned([[-0.006, 0.078], [-0.006, 0.096], [0.006, 0.096], [0.006, 0.078]], 72), [0.03, 0, 0]); for (let i = 0; i < 20; i++) { const w = (i / 20) * TAU; k.at(0.036, 0.0905 * Math.cos(w), 0.0905 * Math.sin(w), [0, 0, -HP], () => k.add('steel', bolt(0.0022))); }
  // sump and oil system: filter bowl, level glass, chip detector, filler with its chained cap, lines to the cooler
  k.box('castMg', 0.13, 0.03, 0.1, [-0.05, -0.083, 0], null, 0.007); k.add('steel', turned([[0, 0.012], [0.008, 0.012], [0.008, 0]], 6), [-0.02, -0.098, 0.02], [0, 0, -HP]);
  k.at(-0.07, -0.02, side * 0.083, () => { k.box('machined', 0.052, 0.038, 0.04, [0, 0.012, 0], null, 0.004); k.at(0, -0.006, side * 0.004, [0, 0, -HP], () => { k.add('anodised', turned([[0, 0.02], [0.05, 0.02], [0.056, 0.016], [0.058, 0.009], [0.058, 0]], 40)); k.add('steel', turned([[0.056, 0.0085], [0.066, 0.0085], [0.066, 0]], 6)); }); });
  k.at(0.075, 0.0, side * 0.082, [0, -side * HP, 0], () => { k.add('machined', turned([[-0.004, 0.017], [0.007, 0.017], [0.009, 0.015], [0.009, 0.0095], [0.005, 0.0095]], 36)); k.add('brass', turned([[0.0052, 0.0095], [0.006, 0.006], [0.006, 0]], 24)); });
  k.at(-0.055, 0.082, 0.02 * side, [0, 0, HP], () => { k.add('castMg', turned([[-0.01, 0.026], [0.018, 0.022], [0.026, 0.022]], 40)); k.add('orange', turned([[0.026, 0.0245], [0.036, 0.0245], [0.039, 0.021], [0.039, 0]], 14)); });
  k.tube('steel', [[-0.055, 0.11, side * 0.042], [-0.035, 0.098, side * 0.052], [-0.02, 0.084, side * 0.05]], 0.0012, 6);
  for (const [x, y] of [[-0.018, 0.045], [-0.018, -0.045]]) k.tube('pipe', [[x, y, -side * 0.07], [x, y, -side * 0.1], [x + 0.06, y * 0.9, -side * 0.112], [a - 0.05, y * 0.9, -side * 0.112]], 0.0065, 10);
  // mounts to the frames: a trunnion lug on each shoulder and the aft steady lug, all on the airframe side
  for (const z of [0.05, -0.05]) k.at(0.1, 0.07, z, () => { k.box('castMg', 0.05, 0.03, 0.026, [0, 0.0, 0], null, 0.004); k.at(0, 0.012, 0, [0, 0, HP], () => lug(k, 'machined', 0.024, 0.016, 0.034, 0.016, { hole: 0.45 })); });
  k.at(-a + 0.079, 0.09, 0, () => { k.box('castMg', 0.034, 0.03, 0.05, null, null, 0.004); k.at(0, 0.012, 0, [0, 0, HP], () => lug(k, 'machined', 0.022, 0.015, 0.032, 0.016, { hole: 0.45 })); });
  // low-oil-pressure and temperature senders, data plate
  k.connector([0.02, -0.072, side * 0.055], 0.008, { rot: [0, -side * HP, 0], cable: 0 }); k.connector([0.06, -0.066, side * 0.056], 0.008, { rot: [0, -side * HP, 0], cable: 0 });
  k.box('label', 0.05, 0.026, 0.0012, [0.12, 0.012, side * 0.0835], null, 0.0003);
}
/**
 * Butterfly valve in a bleed-air duct: body of bore r and length l about x with a V-band coupling at each end, its shaft
 * boss carrying a pneumatic diaphragm actuator and, inboard, the position switch; a regulator (reg) senses its own outlet.
 */
export function bleedValve(k, r, l, reg, side) {
  const h = l / 2;
  k.add('inconel', turned([[-h, r - 0.004], [-h, r + 0.007], [-h + 0.005, r + 0.007], [-h + 0.01, r], [-0.034, r + 0.001], [-0.028, r + 0.006], [0.028, r + 0.006], [0.034, r + 0.001], [h - 0.01, r], [h - 0.005, r + 0.007], [h, r + 0.007], [h, r - 0.004], [0, r - 0.004], [-h, r - 0.004]], 56));
  for (const q of [1, -1]) k.at(q * (h - 0.001), 0, 0, () => {                                                                       // V-band and its T-bolt
    k.add('steel', turned([[-0.009, r + 0.004], [-0.007, r + 0.011], [0.007, r + 0.011], [0.009, r + 0.004]], 56));
    k.box('steel', 0.013, 0.016, 0.008, [0, 0.3 * r, -side * (r + 0.013)], null, 0.001); k.box('steel', 0.013, 0.016, 0.008, [0, -0.1 * r, -side * (r + 0.013)], null, 0.001);
    k.add('steel', new THREE.CylinderGeometry(0.0022, 0.0022, 0.036, 10), [0, 0.1 * r, -side * (r + 0.013)]); k.add('steel', new THREE.CylinderGeometry(0.0045, 0.0045, 0.005, 6), [0, 0.1 * r + 0.018, -side * (r + 0.013)]);
  });
  k.add('hot', new THREE.CylinderGeometry(r - 0.005, r - 0.005, 0.003, 48).rotateZ(HP - (reg ? 0.55 : 1.45))); k.add('machined', new THREE.CylinderGeometry(0.005, 0.005, 2 * r - 0.004, 16));       // disc on its shaft
  k.at(0, r, 0, [0, 0, HP], () => { k.add('machined', turned([[-0.004, 0.02], [0.008, 0.017], [0.02, 0.015], [0.02, 0.022], [0.026, 0.022], [0.026, 0]], 36)); k.boltRing('steel', 6, 0.018, 0.026, 0.002); });
  // diaphragm actuator lying along the duct, its two dished halves bolted together, rod to the crank on the shaft
  k.at(0.012, r + 0.038, 0, () => {
    k.add('castMg', turned([[-0.052, 0], [-0.05, 0.01], [-0.042, 0.014], [-0.034, 0.027], [-0.0275, 0.03], [-0.0275, 0.037], [-0.0245, 0.037]], 48)); k.add('castMg', turned([[-0.0245, 0.037], [-0.0215, 0.037], [-0.0215, 0.03], [-0.014, 0.026], [-0.006, 0.013], [0.012, 0.011], [0.013, 0.008], [0.013, 0]], 48));
    k.boltRing('steel', 12, 0.0335, -0.0215, 0.0017); k.add('chrome', new THREE.CylinderGeometry(0.0032, 0.0032, 0.022, 14).rotateZ(HP), [0.022, 0, 0]); k.box('machined', 0.01, 0.012, 0.012, [0.035, -0.003, 0], null, 0.0015);
  });
  k.box('boxLight', 0.03, 0.024, 0.022, [-0.002, r + 0.012, side * 0.03], null, 0.002); k.connector([-0.002, r + 0.012, side * 0.041], 0.0055, { rot: [0, -side * HP, 0], cable: 0.01 });
  union(k, [-0.039, r + 0.038, 0], 0.0045, [0, 0, Math.PI]);
  if (reg) k.tube('pipe', [[h - 0.03, r - 0.002, side * -0.012], [h - 0.03, r + 0.016, side * -0.018], [0.01, r + 0.07, side * -0.03], [-0.03, r + 0.066, side * -0.012], [-0.033, r + 0.06, side * -0.004]], 0.0026, 8);
  k.box('label', 0.026, 0.0008, 0.012, [-0.004, -r - 0.0062, 0], null, 0.0002);
}
/** The tower shaft's housing standing H high on an engine gearbox: flanged top and bottom, ribbed, with its scavenge line. */
export function towerHousing(k, H) {
  k.at(0, 0, 0, [0, 0, HP], () => {
    k.add('castMg', turned([[-0.004, 0.056], [0.008, 0.056], [0.01, 0.053], [0.012, 0.044], [0.03, 0.036], [H - 0.03, 0.036], [H - 0.012, 0.044]], 56));
    k.add('machined', turned([[H - 0.012, 0.03], [H - 0.012, 0.052], [H, 0.052], [H, 0.03]], 56)); k.boltRing('steel', 10, 0.0495, 0.0095, 0.0024); k.boltRing('steel', 10, 0.047, H - 0.0125, 0.0022, -1);
    for (let i = 0; i < 6; i++) k.at(0, 0, 0, [(i / 6) * TAU, 0, 0], () => k.add('castMg', plateXY([[0.008, 0.03], [H - 0.012, 0.03], [H - 0.012, 0.044], [H - 0.035, 0.039], [0.035, 0.039], [0.008, 0.05]], [], 0.005, 0.0008)));
  });
  k.tube('pipe', [[0.03, 0.03, 0.02], [0.056, 0.036, 0.026], [0.062, H * 0.7, 0.026], [0.045, H - 0.02, 0.02]], 0.0045, 8);
}
/** Drive pad for the two hydraulic pumps: one machined adapter with a ring of studs round each pump, dz apart. */
export function twinPad(k, t, r, dz) {
  const pt = []; for (const [c, a0] of [[dz / 2, 0], [-dz / 2, Math.PI]]) for (let i = 0; i <= 14; i++) { const a = a0 - HP + (Math.PI * i) / 14; pt.push([c + r * Math.cos(a), r * Math.sin(a)]); }
  k.add('machined', plateYZ(pt, [], t, 0.003));
  for (const c of [1, -1]) k.at(0, 0, (c * dz) / 2, () => { k.add('steel', turned([[t / 2, r * 0.72], [t / 2 + 0.004, r * 0.72], [t / 2 + 0.004, r * 0.6], [t / 2 + 0.001, r * 0.56], [t / 2 + 0.001, 0]], 36)); spline(k, t / 2 + 0.001, r * 0.2, 0.016); k.at(0, 0, 0, [Math.PI / 6, 0, 0], () => { k.boltRing('steel', 6, r * 0.86, t / 2, 0.0036); k.boltRing('steel', 6, r * 0.86, -t / 2, 0.0036, -1); }); });
  k.bolts('steel', [[t / 2, r * 0.8, 0], [t / 2, -r * 0.8, 0]], 0.004, 'x');
}

// ------------------------------------------------------------------ nozzle cold structure
/** Hoops, stringers and the bolted front flange outside the round-to-rectangular duct. R: its rings of points. */
export function ductHoops(R, limit) {
  const F0 = new Faces(), P = R.map((r) => r.map((p) => V(...p))), n = P[0].length;
  const at = (u, j, h) => { const i = Math.min(P.length - 2, Math.floor(u)), f = u - i, a = P[i][j].clone().lerp(P[i + 1][j], f), b = P[i][(j + 1) % n].clone().lerp(P[i + 1][(j + 1) % n], f), c = P[i][(j + n - 1) % n].clone().lerp(P[i + 1][(j + n - 1) % n], f), t = b.sub(c), o = V(0, -t.z, t.y).normalize(), m = P[i].reduce((s, p) => s.add(p), V(0, 0, 0)).multiplyScalar(1 / n); if (o.dot(a.clone().sub(m).setX(0)) < 0) o.negate(); a.addScaledVector(o, h); a.y = Math.min(a.y, limit(a)); return a; };
  const hoop = (u, w, h) => { const d = w / 2 / P[0][0].distanceTo(P[1][0]); const a = Math.max(0, u - d), b = Math.min(P.length - 1.0001, u + d); for (let j = 0; j < n; j++) { const k = (j + 1) % n, o = at(u, j, 1).sub(at(u, j, 0)); F0.quad(at(a, j, h), at(a, k, h), at(b, k, h), at(b, j, h), o); F0.quad(at(a, j, h), at(a, k, h), at(a, k, 0), at(a, j, 0), V(1, 0, 0)); F0.quad(at(b, j, h), at(b, k, h), at(b, k, 0), at(b, j, 0), V(-1, 0, 0)); } };
  hoop(0.06, 0.012, 0.02); hoop(0.75, 0.006, 0.011); hoop(1.4, 0.006, 0.011); hoop(2.1, 0.006, 0.011); hoop(2.9, 0.014, 0.014);
  for (let j = 0; j < n; j += 2) for (let i = 0; i < 11; i++) { const a = at(0.12 + i * 0.25, j, 0), b = at(0.12 + (i + 1) * 0.25, j, 0), o = at(0.12 + i * 0.25, j, 1).sub(a).normalize(); F0.bar(a, b, o, 0.0035, 0.007); }
  return F0.geo();
}
/** Ribs, hinge bosses and bolts on the outer face of a nozzle side wall. grid[i][j]: its outer-face points; q = ±z out. */
export function wallRibs(grid, q) {
  const F0 = new Faces(), n = V(0, 0, q), at = (u, v) => { const i = Math.min(grid.length - 2, Math.floor(u * (grid.length - 1))), f = u * (grid.length - 1) - i, j = Math.min(grid[0].length - 2, Math.floor(v * (grid[0].length - 1))), g = v * (grid[0].length - 1) - j, p = (a, b) => V(...grid[a][b]); return p(i, j).lerp(p(i, j + 1), g).lerp(p(i + 1, j).lerp(p(i + 1, j + 1), g), f); };
  const U = 9, W = 6, m = 8;
  for (let i = 0; i <= U; i++) for (let j = 0; j < m; j++) F0.bar(at(0.012 + (0.976 * i) / U, 0.02 + (0.96 * j) / m), at(0.012 + (0.976 * i) / U, 0.02 + (0.96 * (j + 1)) / m), n, i % 9 ? 0.005 : 0.012, 0.011);
  for (let j = 0; j <= W; j++) for (let i = 0; i < 16; i++) F0.bar(at(0.012 + (0.976 * i) / 16, 0.02 + (0.96 * j) / W), at(0.012 + (0.976 * (i + 1)) / 16, 0.02 + (0.96 * j) / W), n, j % 6 ? 0.005 : 0.012, 0.011);
  return { geo: F0.geo(), at };
}
