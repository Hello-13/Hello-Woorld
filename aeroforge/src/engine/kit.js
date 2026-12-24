// Detail kit: the hardware vocabulary the insides of every vehicle are built from — chamfered housings,
// circular connectors, captive screws, cooling fins, handles, pocketed machined plates, bladed disks —
// so a unit seen on its own in the exploded view reads as the machined, bolted, wired thing it is.
//
// `new Kit(materials)` collects geometry per material under a transform stack and returns one merged mesh
// per material (`meshes()`), so detail costs triangles, not draw calls. Units are metres; a housing's own
// axes are l along x, h along y, w along z, its connector face toward +x unless turned.

import * as THREE from 'three';
import { mergeGeometries, roundSegments } from './geometry.js';

const V2 = (x, y) => new THREE.Vector2(x, y);

// ------------------------------------------------------------------------------- shapes
/** Box with flat 45° chamfers of size c on every edge (44 triangles; edges catch the light as on a machined part). */
export function chamferBox(l, h, w, c = 0.004) {
  c = Math.min(c, l * 0.45, h * 0.45, w * 0.45);
  const X = l / 2, Y = h / 2, Z = w / 2, pos = [];
  const tri = (a, b, d) => pos.push(...a, ...b, ...d);
  const quad = (a, b, d, e, n) => {              // wound so the face looks along n
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const dot = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2];
    if (dot > 0) { tri(a, b, d); tri(a, d, e); } else { tri(a, d, b); tri(a, e, d); }
  };
  for (const s of [1, -1]) {
    quad([s * X, -Y + c, -Z + c], [s * X, Y - c, -Z + c], [s * X, Y - c, Z - c], [s * X, -Y + c, Z - c], [s, 0, 0]);
    quad([-X + c, s * Y, -Z + c], [X - c, s * Y, -Z + c], [X - c, s * Y, Z - c], [-X + c, s * Y, Z - c], [0, s, 0]);
    quad([-X + c, -Y + c, s * Z], [X - c, -Y + c, s * Z], [X - c, Y - c, s * Z], [-X + c, Y - c, s * Z], [0, 0, s]);
    for (const t of [1, -1]) {
      quad([-X + c, s * Y, t * (Z - c)], [X - c, s * Y, t * (Z - c)], [X - c, s * (Y - c), t * Z], [-X + c, s * (Y - c), t * Z], [0, s, t]);
      quad([s * X, -Y + c, t * (Z - c)], [s * X, Y - c, t * (Z - c)], [s * (X - c), Y - c, t * Z], [s * (X - c), -Y + c, t * Z], [s, 0, t]);
      quad([s * X, t * (Y - c), -Z + c], [s * X, t * (Y - c), Z - c], [s * (X - c), t * Y, Z - c], [s * (X - c), t * Y, -Z + c], [s, t, 0]);
      for (const q of [1, -1]) {
        const a = [s * X, t * (Y - c), q * (Z - c)], b = [s * (X - c), t * Y, q * (Z - c)], d = [s * (X - c), t * (Y - c), q * Z];
        if (s * t * q > 0) tri(a, b, d); else tri(a, d, b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Solid of revolution about x from [x, r] pairs in order; creases sharper than ~30° stay crisp (each profile
 * segment keeps its own normals where the slope turns). Closed at the ends if r reaches 0.
 */
export function turned(profile, seg = null) {
  const rmax = Math.max(...profile.map((p) => p[1]));
  const n = seg || roundSegments(rmax, { tol: 0.0004, min: 12, max: 96 });
  const m = profile.length - 1, pos = [], nor = [], uv = [];
  // outward normal of each segment (profile runs with increasing x: outside is +r)
  const sn = [];
  for (let i = 0; i < m; i++) { const dx = profile[i + 1][0] - profile[i][0], dr = profile[i + 1][1] - profile[i][1], L = Math.hypot(dx, dr) || 1; sn.push([-dr / L, dx / L]); }
  const at = (i, k) => {                          // normal of segment i at its end k (0 start, 1 end), smoothed over gentle turns
    const j = k ? i + 1 : i - 1;
    if (j < 0 || j >= m || sn[i][0] * sn[j][0] + sn[i][1] * sn[j][1] < 0.86) return sn[i];
    const a = sn[i][0] + sn[j][0], b = sn[i][1] + sn[j][1], L = Math.hypot(a, b);
    return [a / L, b / L];
  };
  for (let i = 0; i < m; i++) {
    const [x0, r0] = profile[i], [x1, r1] = profile[i + 1];
    if (x0 === x1 && r0 === r1) continue;
    const n0 = at(i, 0), n1 = at(i, 1);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const v = (x, r, c, s, N, u, w) => { pos.push(x, r * c, r * s); nor.push(N[0], N[1] * c, N[1] * s); uv.push(u, w); };
      if (r0 > 1e-6) { v(x0, r0, ca, sa, n0, k / n, i / m); v(x1, r1, cb, sb, n1, (k + 1) / n, (i + 1) / m); v(x0, r0, cb, sb, n0, (k + 1) / n, i / m); }
      if (r1 > 1e-6) { v(x0, r0, ca, sa, n0, k / n, i / m); v(x1, r1, ca, sa, n1, k / n, (i + 1) / m); v(x1, r1, cb, sb, n1, (k + 1) / n, (i + 1) / m); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // the profile may run either way along x: make the first quad face out
  return fixWinding(g);
}
/** Flip triangles whose winding disagrees with their stored normals. */
export function fixWinding(g) {
  const P = g.attributes.position.array, N = g.attributes.normal.array;
  const swap = (arr, n, a, b) => { for (let k = 0; k < n; k++) { const t = arr[a * n + k]; arr[a * n + k] = arr[b * n + k]; arr[b * n + k] = t; } };
  for (let i = 0; i < P.length; i += 9) {
    const ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2];
    const nx = N[i] + N[i + 3] + N[i + 6], ny = N[i + 1] + N[i + 4] + N[i + 7], nz = N[i + 2] + N[i + 5] + N[i + 8];
    if ((uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz < 0) {
      const a = i / 3 + 1;
      swap(P, 3, a, a + 1); swap(N, 3, a, a + 1);
      if (g.attributes.uv) swap(g.attributes.uv.array, 2, a, a + 1);
    }
  }
  return g;
}

/** Cylinder along x, centred, with chamfered rims. */
export const drum = (r, l, c = Math.min(r, l) * 0.12, seg = null) => turned([[-l / 2, 0], [-l / 2, r - c], [-l / 2 + c, r], [l / 2 - c, r], [l / 2, r - c], [l / 2, 0]], seg);
/** Hollow ring along x: outer ro, inner ri, length l. */
export const ring = (ro, ri, l, seg = null) => turned([[-l / 2, ri], [-l / 2, ro], [l / 2, ro], [l / 2, ri], [-l / 2, ri]], seg);
/** Pressure bottle along x with ellipsoidal ends. */
export function bottle(r, l, k = 0.7) {
  const p = [], e = r * k;
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; p.push([-l / 2 + e - e * Math.cos(a), r * Math.sin(a)]); }
  for (let i = 8; i >= 0; i--) { const a = (i / 8) * Math.PI / 2; p.push([l / 2 - e + e * Math.cos(a), r * Math.sin(a)]); }
  return turned(p);
}
/** Hex-head bolt with washer, standing on y = 0. r is the shank radius. */
export function bolt(r = 0.003) {
  const g = [new THREE.CylinderGeometry(r * 2.1, r * 2.1, r * 0.35, 12).translate(0, r * 0.17, 0), new THREE.CylinderGeometry(r * 1.65, r * 1.75, r * 1.2, 6).translate(0, r * 0.95, 0)];
  return mergeFlat(g);
}
/** Quarter-turn / captive screw: a domed slotted head on y = 0. */
export const screw = (r = 0.004) => mergeFlat([new THREE.CylinderGeometry(r * 0.8, r, r * 0.45, 10).translate(0, r * 0.22, 0), new THREE.BoxGeometry(r * 1.5, r * 0.12, r * 0.25).translate(0, r * 0.48, 0)]);

/** Round tube through points [[x, y, z], …], bends rounded. */
export function tubeXYZ(points, r = 0.006, seg = 10, tension = 0.25) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', tension);
  return new THREE.TubeGeometry(c, Math.max(6, points.length * 7), r, seg, false);
}

/** Flat plate in the y–z plane (thickness t along x, centred) from an outline [[z, y], …] with holes. */
export function plateYZ(outline, holes = [], t = 0.01, bevel = 0) {
  const s = new THREE.Shape(outline.map(([z, y]) => V2(z, y)));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([z, y]) => V2(z, y))));
  const g = new THREE.ExtrudeGeometry(s, { depth: t - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 12 });
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i), w = p.getZ(i); p.setXYZ(i, t / 2 - bevel - w, v, u); }
  g.computeVertexNormals();
  return g;
}

/** Merge any mix of indexed / non-indexed geometry into one non-indexed buffer with position, normal, uv. */
export function mergeFlat(list) {
  const flat = list.filter(Boolean).map((g) => {
    const f = g.index ? g.toNonIndexed() : g;
    if (!f.attributes.normal) f.computeVertexNormals();
    if (!f.attributes.uv) f.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(f.attributes.position.count * 2), 2));
    for (const k of Object.keys(f.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') f.deleteAttribute(k);
    return f;
  });
  return mergeGeometries(flat);
}

/**
 * One airfoil blade / vane as a closed solid: n sections from hub to tip, each { r, chord, stagger (rad from the
 * axis), camber (fraction of chord), thick (fraction), dx, dt } lofted; r along +y, axis x. Smooth-shaded sides.
 */
export function airfoil(sections, nc = 9) {
  const rings = sections.map((q) => {
    const up = [], lo = [], cs = Math.cos(q.stagger), sn = Math.sin(q.stagger);
    for (let i = 0; i <= nc; i++) {
      const f = 0.5 - 0.5 * Math.cos((Math.PI * i) / nc);                              // crowded at both edges
      const cam = 4 * q.camber * f * (1 - f), th = q.thick * 2.6 * (0.2969 * Math.sqrt(f) - 0.126 * f - 0.3516 * f * f + 0.2843 * f ** 3 - 0.1015 * f ** 4) + 0.0025;
      const put = (o) => { const a = (f - 0.5) * q.chord, b = o * q.chord; return [a * cs - b * sn + (q.dx || 0), q.r, a * sn + b * cs + (q.dt || 0)]; };
      up.push(put(cam + th)); lo.push(put(cam - th));
    }
    return [...up, ...lo.reverse()];
  });
  const m = rings[0].length, pos = [], idx = [];
  for (const R of rings) for (const p of R) pos.push(...p);
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + ((j + 1) % m), c = a + m, d = b + m; idx.push(a, c, b, b, c, d); }
  const cap = (o, flip) => { for (let j = 0; j < nc; j++) { const a = o + j, b = o + j + 1, c = o + m - 1 - j, d = o + m - 2 - j; if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); } };
  cap(0, false); cap((rings.length - 1) * m, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // outward check on the first side quad
  const c = new THREE.Vector3(), nrm = g.attributes.normal;
  for (let j = 0; j < m; j++) c.add(new THREE.Vector3(...rings[0][j]));
  c.multiplyScalar(1 / m);
  let s = 0;
  for (let j = 0; j < m; j++) s += (rings[0][j][0] - c.x) * nrm.getX(j) + (rings[0][j][2] - c.z) * nrm.getZ(j);
  if (s < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}
/** `count` copies of a geometry round the x axis (its radial direction +y), offset to x; one non-indexed buffer. */
export function around(geo, count, x = 0, phase = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position.array, N = g.attributes.normal.array, n = P.length;
  const pos = new Float32Array(n * count), nor = new Float32Array(n * count);
  for (let i = 0; i < count; i++) {
    const a = phase + (i / count) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), o = i * n;
    for (let k = 0; k < n; k += 3) {
      pos[o + k] = P[k] + x; pos[o + k + 1] = c * P[k + 1] - s * P[k + 2]; pos[o + k + 2] = s * P[k + 1] + c * P[k + 2];
      nor[o + k] = N[k]; nor[o + k + 1] = c * N[k + 1] - s * N[k + 2]; nor[o + k + 2] = s * N[k + 1] + c * N[k + 2];
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// ------------------------------------------------------------------------------- the collector
export class Kit {
  /** mats: { key: () => material } (e.g. the vehicle's material library). */
  constructor(mats) { this.mats = mats; this.sets = new Map(); this.stack = [new THREE.Matrix4()]; }
  get m() { return this.stack[this.stack.length - 1]; }
  /** Run fn with the frame moved to (x, y, z) and turned by rot = [rx, ry, rz] (applied z, then y, then x). */
  at(x, y, z, rot, fn) {
    if (typeof rot === 'function') { fn = rot; rot = null; }
    const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(rot || [0, 0, 0]), 'YZX')).setPosition(x, y, z);
    this.stack.push(this.m.clone().multiply(M));
    fn(this); this.stack.pop();
    return this;
  }
  /** Add geometry under material key, placed by an optional [x, y, z] and rotation in the current frame. */
  add(key, geo, pos, rot) {
    if (!this.sets.has(key)) this.sets.set(key, []);
    let g = geo.clone();
    if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot, 'YZX')));
    if (pos) g.translate(...pos);
    g.applyMatrix4(this.m);
    this.sets.get(key).push(g);
    return this;
  }
  box(key, l, h, w, pos, rot, c) { return this.add(key, chamferBox(l, h, w, c), pos, rot); }
  drum(key, r, l, pos, rot, c) { return this.add(key, drum(r, l, c), pos, rot); }
  tube(key, pts, r, seg, ten) { return this.add(key, tubeXYZ(pts, r, seg, ten)); }

  /** Bolts at points [[x, y, z], …], heads along `axis` ('x', '-x', 'y', '-y', 'z', '-z'). */
  bolts(key, pts, r = 0.003, axis = 'y', type = bolt) {
    const R = { y: null, '-y': [Math.PI, 0, 0], x: [0, 0, -Math.PI / 2], '-x': [0, 0, Math.PI / 2], z: [Math.PI / 2, 0, 0], '-z': [-Math.PI / 2, 0, 0] }[axis];
    const g = type(r);
    for (const p of pts) this.add(key, g, p, R);
    return this;
  }
  /** Bolt circle of n round the x axis at radius R, heads toward ±x. */
  boltRing(key, n, R, x, r = 0.003, dir = 1) {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; pts.push([x, R * Math.cos(a), R * Math.sin(a)]); }
    return this.bolts(key, pts, r, dir > 0 ? 'x' : '-x');
  }
  /** Circular (MIL-DTL-38999 style) connector standing off +x at pos: square flange, coupling ring, backshell, cable stub. */
  connector(pos, r = 0.012, { cable = 0.03, body = 'connector', wire = 'black', rot = null, flange = true } = {}) {
    this.at(...pos, rot, () => {
      if (flange) this.box(body, 0.003, r * 2.7, r * 2.7, [0.0015, 0, 0], null, 0.001);
      this.add(body, turned([[0.003, 0], [0.003, r], [r * 0.5, r], [r * 0.5, r * 1.16], [r * 0.75, r * 1.2], [r * 1.35, r * 1.2], [r * 1.6, r * 1.1], [r * 1.6, r * 0.86], [r * 2.4, r * 0.8], [r * 2.9, r * 0.5], [r * 2.9, 0]], 16));
      if (cable) this.add(wire, turned([[r * 2.8, r * 0.44], [r * 2.8 + cable, r * 0.44], [r * 2.8 + cable, 0]], 10));
    });
    return this;
  }
  /** Row of straight fins filling a w-wide, l-long patch on the current y = 0, rising h. */
  fins(key, l, h, w, n, pos, rot, t = 0.0022) {
    return this.at(...(pos || [0, 0, 0]), rot, () => {
      for (let i = 0; i < n; i++) this.add(key, new THREE.BoxGeometry(l, h, t), [0, h / 2, -w / 2 + t / 2 + ((w - t) * i) / (n - 1)]);
    });
  }
  /** Carrying handle on a +x face: spans w along z (or y), stands off d. */
  handle(key, w, d, pos, vertical = false, r = 0.0035) {
    const k = r * 2.2, p = [[0, 0, -w / 2], [d - k, 0, -w / 2], [d, 0, -w / 2 + k], [d, 0, w / 2 - k], [d - k, 0, w / 2], [0, 0, w / 2]].map(([a, b, c]) => (vertical ? [a, c, b] : [a, b, c]));
    return this.at(...pos, () => this.add(key, tubeXYZ(p, r, 8, 0.05)));
  }
  /**
   * Line-replaceable avionics unit centred here: chamfered chassis, proud front panel (+x) with captive screws,
   * handles, a row of connectors, side cooling fins and a data plate.
   */
  lru(l, h, w, { body = 'box', face = 'boxLight', conns = 4, r = null, handles = 1, fins = 'sides', plate = true, cable = 0.03 } = {}) {
    const f = 0.006;
    this.box(body, l - f, h, w, [-f / 2, 0, 0], null, 0.003);
    this.box(face, f, h * 1.02, w * 1.04, [l / 2 - f / 2, 0, 0], null, 0.0015);
    const sx = l / 2, sy = h / 2 - 0.012, sz = w / 2 - 0.012;
    this.bolts('steel', [[sx, sy, sz], [sx, sy, -sz], [sx, -sy, sz], [sx, -sy, -sz]], 0.0045, 'x', screw);
    if (conns) {
      const R = r || Math.min(0.015, h * 0.13, (w * 0.8) / conns / 2.9);
      for (let i = 0; i < conns; i++) this.connector([sx, -h * 0.18, conns > 1 ? -w * 0.36 + (w * 0.72 * i) / (conns - 1) : 0], i % 3 === 1 ? R * 0.78 : R, { cable, wire: i % 2 ? 'harness' : 'black' });
    }
    if (handles) this.handle('steel', Math.min(w * 0.5, 0.13), 0.028, [sx, h * 0.3, 0]);
    if (fins === 'sides') for (const s of [1, -1]) this.fins(body, l * 0.86, 0.006, h * 0.8, Math.max(4, Math.round(h / 0.016)), [-f, 0, s * w / 2], [s * Math.PI / 2, 0, 0], 0.002);
    if (fins === 'top') this.fins(body, l * 0.86, 0.009, w * 0.86, Math.max(5, Math.round(w / 0.014)), [-f, h / 2, 0], null, 0.002);
    if (plate) this.box('label', l * 0.3, 0.0012, w * 0.4, [-l * 0.1, h / 2 + (fins === 'top' ? 0.0095 : 0.0004), 0], null, 0.0004);
    // hold-down feet along the bottom edges
    for (const s of [1, -1]) for (const e of [-0.32, 0.32]) this.box('steel', 0.022, 0.008, 0.014, [l * e, -h / 2 + 0.004, s * (w / 2 + 0.006)], null, 0.0015);
    return this;
  }
  /** One THREE.Mesh per material used. */
  meshes({ cast = true, receive = true } = {}) {
    const out = [];
    for (const [key, list] of this.sets) {
      const mat = this.mats[key];
      if (!mat) throw new Error(`Kit: no material '${key}'`);
      const m = new THREE.Mesh(mergeFlat(list), mat());
      m.castShadow = cast; m.receiveShadow = receive;
      m.userData.kit = true;                    // already detailed: refit() leaves it alone
      out.push(m);
    }
    return out;
  }
}

// ------------------------------------------------------------------------------- refit
/** Split a merged geometry into its connected pieces: [{ geo (non-indexed), box: Box3, corners }]. */
export function pieces(geometry) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, P = g.attributes.position.array, nT = P.length / 9;
  const ids = new Map(), vid = new Int32Array(nT * 3);
  for (let i = 0; i < nT * 3; i++) {
    const key = `${Math.round(P[i * 3] * 2e4)},${Math.round(P[i * 3 + 1] * 2e4)},${Math.round(P[i * 3 + 2] * 2e4)}`;
    let id = ids.get(key);
    if (id === undefined) { id = ids.size; ids.set(key, id); }
    vid[i] = id;
  }
  // joined across shared edges, not points: two drums end to end touch only at the middle of their caps
  const tp = Int32Array.from({ length: nT }, (_, i) => i), edge = new Map(), root = (a) => { while (tp[a] !== a) { tp[a] = tp[tp[a]]; a = tp[a]; } return a; };
  for (let t = 0; t < nT; t++) for (let j = 0; j < 3; j++) { const a = vid[t * 3 + j], b = vid[t * 3 + ((j + 1) % 3)], key = a < b ? a * 4194304 + b : b * 4194304 + a, o = edge.get(key); if (o === undefined) edge.set(key, t); else tp[root(t)] = root(o); }
  const sets = new Map();
  for (let t = 0; t < nT; t++) { const r = root(t); if (!sets.has(r)) sets.set(r, []); sets.get(r).push(t); }
  const out = [];
  for (const tris of sets.values()) {
    const geo = new THREE.BufferGeometry(), corners = new Set(), box = new THREE.Box3(), v = new THREE.Vector3();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const n = attr.itemSize, src = attr.array, dst = new Float32Array(tris.length * 3 * n);
      tris.forEach((t, k) => dst.set(src.subarray(t * 3 * n, (t + 1) * 3 * n), k * 3 * n));
      geo.setAttribute(name, new THREE.BufferAttribute(dst, n));
    }
    for (const t of tris) for (let j = 0; j < 3; j++) { corners.add(vid[t * 3 + j]); box.expandByPoint(v.fromArray(P, (t * 3 + j) * 3)); }
    out.push({ geo, box, corners: corners.size, tris: tris.length });
  }
  return out;
}
/** True for a piece that is a plain axis-aligned box. */
export function isBlock({ geo, box, corners, tris }) {
  if (corners !== 8 || tris !== 12) return false;
  const p = geo.attributes.position, e = 1e-4;
  for (let i = 0; i < p.count; i++) {
    const on = (v, a, b) => Math.abs(v - a) < e || Math.abs(v - b) < e;
    if (!on(p.getX(i), box.min.x, box.max.x) || !on(p.getY(i), box.min.y, box.max.y) || !on(p.getZ(i), box.min.z, box.max.z)) return false;
  }
  return true;
}
/** A piece that is a plain cylinder or frustum along x, y or z: { axis, r0, r1, l, c } (r0 at the low end), else null. */
export function asDrum({ geo, box, tris, corners }) {
  if (tris < 16 || tris > 400 || corners < 12) return null;
  const P = geo.attributes.position, c = box.getCenter(new THREE.Vector3()), lo = box.min.toArray(), hi = box.max.toArray(), C = c.toArray(), v = [0, 0, 0];
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, d = (a + 2) % 3, e = 2e-4, l = hi[a] - lo[a];
    if (l < 0.01 || Math.abs(hi[b] - lo[b] - (hi[d] - lo[d])) > (hi[b] - lo[b]) * 0.08) continue;
    let r0 = 0, r1 = 0, ok = true;
    for (let i = 0; i < P.count && ok; i++) { v[0] = P.getX(i); v[1] = P.getY(i); v[2] = P.getZ(i); const R = Math.hypot(v[b] - C[b], v[d] - C[d]); if (Math.abs(v[a] - lo[a]) < e) r0 = Math.max(r0, R); else if (Math.abs(v[a] - hi[a]) < e) r1 = Math.max(r1, R); else ok = false; }
    if (!ok) continue;
    for (let i = 0; i < P.count && ok; i++) { v[0] = P.getX(i); v[1] = P.getY(i); v[2] = P.getZ(i); const R = Math.hypot(v[b] - C[b], v[d] - C[d]), q = Math.abs(v[a] - lo[a]) < e ? r0 : r1; if (R > 1e-3 && Math.abs(R - q) > q * 0.02 + 1e-4) ok = false; }
    if (ok && r0 > 0 && r1 > 0) return { axis: a, r0, r1, l, c };
  }
  return null;
}
/** A plain cylinder or frustum at any angle: { dir, r0, r1, l, c } (r1 at the end dir points to), else null. */
export function tiltedDrum({ geo, tris, corners }) {
  if (tris < 16 || tris > 400 || corners < 12 || corners > 200) return null;
  const P = geo.attributes.position, seen = new Map(), v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = `${Math.round(v.x * 2e4)},${Math.round(v.y * 2e4)},${Math.round(v.z * 2e4)}`; if (!seen.has(k)) seen.set(k, v.clone()); }
  const pts = [...seen.values()], c = new THREE.Vector3(), mid = new THREE.Vector3();
  for (const p of pts) c.add(p); c.multiplyScalar(1 / pts.length);
  // the middle of a cap is the one corner whose direction from the centre splits all the others into two flat ends
  for (const q of pts) {
    const dir = q.clone().sub(c), h = dir.length(); if (h < 0.004) continue; dir.multiplyScalar(1 / h);
    const t = pts.map((p) => v.subVectors(p, c).dot(dir)), hi = Math.max(...t), lo = Math.min(...t);
    if (hi - h > 2e-4 || !t.every((x) => hi - x < 2e-4 || x - lo < 2e-4)) continue;
    let r0 = 0, r1 = 0; const R = pts.map((p, i) => v.subVectors(p, c).addScaledVector(dir, -t[i]).length());
    R.forEach((r, i) => { if (hi - t[i] < 2e-4) r1 = Math.max(r1, r); else r0 = Math.max(r0, r); });
    if (!(r0 > 0 && r1 > 0) || !R.every((r, i) => { const m = hi - t[i] < 2e-4 ? r1 : r0; return r < 1e-3 || Math.abs(r - m) < m * 0.06; })) continue;
    return { dir, r0, r1, l: hi - lo, c: mid.copy(c).addScaledVector(dir, (hi + lo) / 2).clone() };
  }
  return null;
}
/**
 * Rebuild the plain blocks inside a part as real units, each inside the block's own envelope:
 * build(kit, l, h, w, i, block) draws unit i centred on the frame. Everything else in the part is kept.
 */
export function refit(part, mats, build, { min = 0.03, round = null, minR = 0.02 } = {}) {
  const k = new Kit(mats);
  let n = 0;
  const drop = [];
  part.traverse((o) => {
    if (!o.isMesh || o.userData.fx || o.userData.kit || Array.isArray(o.material)) return;
    let q = o; while (q && !q.userData.part) q = q.parent;
    if (q !== part) return;
    const keep = [], ps = pieces(o.geometry), blocks = [], drums = [];
    for (const p of ps) { const s = p.box.getSize(new THREE.Vector3()); if (isBlock(p) && Math.max(s.x, s.y, s.z) >= min && build) { blocks.push([p, s]); continue; } const d = round && (asDrum(p) || tiltedDrum(p)); if (d && Math.max(d.r0, d.r1) >= minR) drums.push(d); else keep.push(p.geo); }
    if (!blocks.length && !drums.length) return;
    // a drum's own frame has +x along its axis, toward its high end
    for (const d of drums) {
      if (!d.dir) { k.at(d.c.x, d.c.y, d.c.z, [[0, 0, 0], [0, 0, Math.PI / 2], [0, -Math.PI / 2, 0]][d.axis], () => round(k, d.r0, d.r1, d.l, n++, d)); continue; }
      const up = Math.abs(d.dir.y) < 0.95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0), y = up.addScaledVector(d.dir, -up.dot(d.dir)).normalize();
      k.stack.push(k.m.clone().multiply(new THREE.Matrix4().makeBasis(d.dir, y, d.dir.clone().cross(y)).setPosition(d.c)));
      round(k, d.r0, d.r1, d.l, n++, d); k.stack.pop();
    }
    for (const [p, s] of blocks) { const c = p.box.getCenter(new THREE.Vector3()); k.at(c.x, c.y, c.z, () => build(k, s.x, s.y, s.z, n++, p.box)); }
    if (keep.length) o.geometry = mergeFlat(keep); else drop.push(o);
  });
  if (!n) return 0;
  const host = drop[0]?.parent || part;
  for (const m of k.meshes()) host.add(m);
  for (const o of drop) o.removeFromParent();
  return n;
}

/** Closed [x, r] profile swept round the x axis from angle a0 to a1 (0 = up, +y, turning toward +z), ends capped. */
export function turnedArc(profile, a0, a1, seg = 24) {
  const m = profile.length, pos = [];
  let area = 0;
  for (let i = 0; i < m; i++) { const a = profile[i], b = profile[(i + 1) % m]; area += a[0] * b[1] - b[0] * a[1]; }
  const p = area > 0 ? [...profile].reverse() : profile;                                   // outside to the left going round
  const at = ([x, r], t) => [x, r * Math.cos(t), r * Math.sin(t)];
  for (let i = 0; i < m; i++) for (let k = 0; k < seg; k++) {
    const t0 = a0 + ((a1 - a0) * k) / seg, t1 = a0 + ((a1 - a0) * (k + 1)) / seg, A = at(p[i], t0), B = at(p[(i + 1) % m], t0), C = at(p[(i + 1) % m], t1), D = at(p[i], t1);
    pos.push(...A, ...C, ...B, ...A, ...D, ...C);
  }
  if (Math.abs(a1 - a0) < Math.PI * 2 - 1e-6) for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(p.map(([x, r]) => V2(x, r)), [])) {
    pos.push(...at(p[i], a0), ...at(p[j], a0), ...at(p[k], a0), ...at(p[i], a1), ...at(p[k], a1), ...at(p[j], a1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // radial normals on the curved walls (smooth round the axis), flat on the caps
  g.computeVertexNormals();
  const N = g.attributes.normal, P = g.attributes.position, wall = m * seg * 6;
  for (let i = 0; i < wall; i++) {
    const t = Math.atan2(P.getZ(i), P.getY(i)), f = Math.floor(i / 6) % seg, tm = a0 + ((a1 - a0) * (f + 0.5)) / seg;
    const nx = N.getX(i), nr = N.getY(i) * Math.cos(tm) + N.getZ(i) * Math.sin(tm);
    N.setXYZ(i, nx, nr * Math.cos(t), nr * Math.sin(t));
  }
  return g;
}

/** Turn every closed piece of a part's meshes that is inside out (negative volume) right side out. */
export function rightSideOut(part, { open = false } = {}) {
  let n = 0;
  part.traverse((o) => {
    if (!o.isMesh || o.userData.fx || o.material.side === THREE.DoubleSide) return;
    const list = pieces(o.geometry);
    let changed = false;
    for (const { geo, box } of list) {
      const P = geo.attributes.position.array, c = box.getCenter(new THREE.Vector3());
      let vol = 0, ax = 0, ay = 0, az = 0, area = 0;
      for (let i = 0; i < P.length; i += 9) {
        const x0 = P[i] - c.x, y0 = P[i + 1] - c.y, z0 = P[i + 2] - c.z, ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        vol += x0 * nx + y0 * ny + z0 * nz; ax += nx; ay += ny; az += nz; area += Math.hypot(nx, ny, nz);
      }
      if (vol >= 0 || (!open && Math.hypot(ax, ay, az) > area * 1e-3)) continue;      // fine, or an open surface
      for (const a of Object.values(geo.attributes)) { const w = a.itemSize, A = a.array; for (let v = 0; v < a.count; v += 3) for (let j = 0; j < w; j++) { const t = A[(v + 1) * w + j]; A[(v + 1) * w + j] = A[(v + 2) * w + j]; A[(v + 2) * w + j] = t; } }
      const N = geo.attributes.normal.array; for (let i = 0; i < N.length; i++) N[i] = -N[i];
      changed = true; n++;
    }
    if (changed) o.geometry = mergeFlat(list.map((q) => q.geo));
  });
  return n;
}
