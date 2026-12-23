// The AN/APG-77's fixed array: an elliptical face of 1,956 radiating elements, each fed by its own
// transmit/receive module (module count: published figure), on the half-wavelength triangular grid X-band needs
// (≈ 16 mm), over liquid-cooled module slats, with its mount ring and coolant manifold. Built in the array's own
// frame: x forward out of the face, y up the face, z to the right.

import * as THREE from 'three';
import { Kit, turned, mergeFlat } from '../../engine/kit.js';
import { F } from './materials.js';

export const ELEMENTS = 1956;
const A = 0.45, B = 0.31;                       // half-width, half-height of the face (m)

/** The element grid: the ELEMENTS points of a triangular lattice nearest the centre of the ellipse. */
export function elementGrid() {
  const cell = (Math.PI * A * B * 0.955) / ELEMENTS, p = Math.sqrt((cell * 2) / Math.sqrt(3)), dy = (p * Math.sqrt(3)) / 2, pts = [];
  const ny = Math.ceil(B / dy) + 1, nz = Math.ceil(A / p) + 1;
  for (let i = -ny; i <= ny; i++) for (let j = -nz; j <= nz; j++) { const y = i * dy, z = (j + (i & 1 ? 0.5 : 0)) * p; pts.push([y, z, (y / B) ** 2 + (z / A) ** 2]); }
  pts.sort((a, b) => a[2] - b[2]);
  return { pts: pts.slice(0, ELEMENTS), pitch: p };
}
const ellipse = (k, n = 96) => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return [B * k * Math.sin(t), A * k * Math.cos(t)]; });
/** Elliptical drum between x0 and x1 (squashed solid of revolution), scale k of the face. */
const slug = (x0, x1, k0, k1, c = 0.004) => { const g = turned([[x0, 0], [x0, k0], [x0 + c, k0 + c], [x1 - c, k1 + c], [x1, k1], [x1, 0]], 96); g.scale(1, B, A); g.computeVertexNormals(); return g; };

export function radarArray() {
  const k = new Kit(F), { pts, pitch } = elementGrid();
  k.add('array', slug(-0.03, 0.0, 1, 1));
  // radiators: a flared notch each, seen as a small raised tile with a slot; open at the back, where nobody looks
  const w = pitch * 0.78, h = pitch * 0.66, d = 0.004, P = [], S = [];
  const face = (out, x, y, z, a, b) => out.push(x, y - a, z - b, x, y + a, z - b, x, y + a, z + b, x, y - a, z - b, x, y + a, z + b, x, y - a, z + b);
  for (const [y, z] of pts) {
    const a = h / 2, b = w / 2;
    face(P, d, y, z, a, b);
    P.push(0, y + a, z - b, 0, y + a, z + b, d, y + a, z + b, 0, y + a, z - b, d, y + a, z + b, d, y + a, z - b);
    P.push(0, y - a, z + b, 0, y - a, z - b, d, y - a, z - b, 0, y - a, z + b, d, y - a, z - b, d, y - a, z + b);
    P.push(0, y + a, z + b, 0, y - a, z + b, d, y - a, z + b, 0, y + a, z + b, d, y - a, z + b, d, y + a, z + b);
    P.push(0, y - a, z - b, 0, y + a, z - b, d, y + a, z - b, 0, y - a, z - b, d, y + a, z - b, d, y - a, z - b);
    face(S, d + 0.0003, y, z, a * 0.16, b * 0.72);
  }
  const geo = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); return g; };
  k.add('tile', geo(P)); k.add('black', geo(S));
  // edge treatment: absorber skirt round the face
  const rim = [];
  const E = ellipse(1), O = ellipse(1.055);
  for (let i = 0; i < E.length; i++) { const j = (i + 1) % E.length, a = [0.003, ...E[i]], b = [0.003, ...E[j]], c = [-0.012, ...O[i]], e = [-0.012, ...O[j]]; rim.push(...a, ...b, ...c, ...b, ...e, ...c); const f = [-0.035, ...O[i]], g = [-0.035, ...O[j]]; rim.push(...c, ...e, ...f, ...e, ...g, ...f); }
  k.add('black', geo(rim));
  // behind the face: module slats on edge, each a cold plate with its row of T/R modules, and the feed connectors
  const n = 19;
  for (let i = 0; i < n; i++) {
    const y = -B * 0.93 + (2 * B * 0.93 * i) / (n - 1), half = A * 0.96 * Math.sqrt(Math.max(0.02, 1 - (y / B) ** 2));
    k.box('machined', 0.11, 0.0055, half * 2, [-0.088, y, 0], null, 0.001);
    const m = Math.floor((half * 2) / 0.033);
    for (let j = 0; j < m; j++) { const z = -half + (half * 2 * (j + 0.5)) / m; k.box('gold', 0.075, 0.0075, 0.027, [-0.082, y + 0.0065, z], null, 0.0008); }
    for (const s of [1, -1]) k.add('pao', turned([[0, 0.006], [0.012, 0.006], [0.012, 0.004], [0.02, 0.004]], 10), [-0.143, y, s * half * 0.9], [0, Math.PI, 0]);
  }
  return k.meshes();
}

/** Mount ring, coolant supply and return manifolds, harness; struts go back to the bulkhead at x = −back. */
export function radarMount(struts) {
  const k = new Kit(F);
  const ring = [];
  const n = 72, r0 = 0.9, r1 = 1.0, x0 = -0.2, x1 = -0.165;
  const pt = (x, r, i) => { const t = (i / n) * Math.PI * 2; return [x, B * r * Math.sin(t), A * r * Math.cos(t)]; };
  const quad = (a, b, c, d) => ring.push(...a, ...c, ...b, ...a, ...d, ...c);
  for (let i = 0; i < n; i++) {
    quad(pt(x1, r0, i), pt(x1, r1, i), pt(x1, r1, i + 1), pt(x1, r0, i + 1)); quad(pt(x0, r1, i), pt(x0, r0, i), pt(x0, r0, i + 1), pt(x0, r1, i + 1));
    quad(pt(x1, r1, i), pt(x0, r1, i), pt(x0, r1, i + 1), pt(x1, r1, i + 1)); quad(pt(x0, r0, i), pt(x1, r0, i), pt(x1, r0, i + 1), pt(x0, r0, i + 1));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3)); g.computeVertexNormals();
  k.add('machined', g);
  const pts = [];
  for (let i = 0; i < 24; i++) { const t = ((i + 0.5) / 24) * Math.PI * 2; pts.push([x1, B * 0.95 * Math.sin(t), A * 0.95 * Math.cos(t)]); }
  k.bolts('steel', pts, 0.005, 'x');
  for (const s of [1, -1]) {
    const arc = []; for (let i = 0; i <= 16; i++) { const t = -1.15 + (2.3 * i) / 16; arc.push([-0.178, B * 0.8 * Math.sin(t), s * A * 0.84 * Math.cos(t)]); }
    k.tube('pao', arc, 0.012, 12);
    k.tube('pao', [[-0.178, -B * 0.73, s * A * 0.34], [-0.21, -B * 0.85, s * A * 0.3], [-0.27, -B * 0.88, s * A * 0.28]], 0.012, 12);
  }
  k.tube('harness', [[-0.16, 0.1, 0.05], [-0.22, 0.13, 0.08], [-0.27, 0.12, 0.1]], 0.012, 10); k.tube('harness', [[-0.16, 0.02, -0.06], [-0.22, 0.03, -0.1], [-0.27, 0.02, -0.12]], 0.012, 10);
  for (const [a, b] of struts) k.add('machined', strut(a, b));
  return k.meshes();
}
function strut(a, b) {
  const A3 = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A3), L = D.length();
  const g = mergeFlat([turned([[0, 0.022], [0.012, 0.022], [0.02, 0.013], [L - 0.02, 0.013], [L - 0.012, 0.022], [L, 0.022]], 20)]);
  return g.applyMatrix4(new THREE.Matrix4().compose(A3, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), D.normalize()), new THREE.Vector3(1, 1, 1)));
}
