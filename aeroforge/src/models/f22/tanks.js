// Structure for the integral fuel cells. An integral tank has no bag or can of its own: it is a sealed bay of the
// airframe, closed by machined frames and stiffened panels, its joints filleted with sealant and its fasteners sealed.
// Given a cell's closed outline (systems.js), tankBody() draws that: panels set in behind the rib flanges and
// stringers, a sealant bead along every corner, a fastener row on every flange, and bolted access covers. Everything
// stays inside the given outline, so the cell still fits its bay. Rib and cover positions are representative.
import * as THREE from 'three';
import { mesh } from '../../engine/assembly.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { F } from './materials.js';
import { SN, ductDepth } from './layout.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const AX = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)];

/** Merge a mesh's coincident vertices: { P: points, N: mean normals, T: [[i, j, k], …], fn: face normals }. */
function weld(g, closed = true) {
  const p = g.attributes.position, I = g.index, n = I ? I.count : p.count, id = new Map(), P = [], T = [], fn = [], src = [];
  const key = (i) => { const k = `${Math.round(p.getX(i) * 5000)},${Math.round(p.getY(i) * 5000)},${Math.round(p.getZ(i) * 5000)}`; let v = id.get(k); if (v === undefined) { id.set(k, v = P.length); P.push(V(p.getX(i), p.getY(i), p.getZ(i))); } return v; };
  for (let k = 0; k < n; k += 3) {
    const t = [0, 1, 2].map((j) => key(I ? I.getX(k + j) : k + j));
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
    const c = P[t[1]].clone().sub(P[t[0]]).cross(P[t[2]].clone().sub(P[t[0]]));
    if (c.length() < 1e-9) continue;
    T.push(t); fn.push(c.normalize()); src.push(k);
  }
  if (closed) {
    // some lofts' end caps are wound the wrong way: walk each shell face to face, turning neighbours to match, then
    // turn the shell whole if it encloses a negative volume
    const E = new Map(), done = new Uint8Array(T.length);
    T.forEach((t, k) => { for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3], q = a < b ? a * 1e6 + b : b * 1e6 + a; const e = E.get(q); if (e) e.push(k); else E.set(q, [k]); } });
    const flip = (k) => { const t = T[k]; T[k] = [t[0], t[2], t[1]]; fn[k].negate(); };
    for (let s = 0; s < T.length; s++) {
      if (done[s]) continue;
      const shell = [s]; done[s] = 1;
      for (let h = 0; h < shell.length; h++) { const k = shell[h], t = T[k]; for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3], e = E.get(a < b ? a * 1e6 + b : b * 1e6 + a); if (e.length !== 2) continue; const o = e[0] === k ? e[1] : e[0]; if (done[o]) continue; const u = T[o]; for (let i = 0; i < 3; i++) if (u[i] === a && u[(i + 1) % 3] === b) { flip(o); break; } done[o] = 1; shell.push(o); } }
      let vol = 0; const o = P[T[s][0]]; for (const k of shell) { const [a, b, c] = T[k]; vol += P[a].clone().sub(o).dot(P[b].clone().sub(o).cross(P[c].clone().sub(o))); }
      if (vol < 0) shell.forEach(flip);
    }
  }
  // (each vertex takes every distinct face direction once, so a corner is set in evenly from all its faces)
  const N = P.map(() => V(0, 0, 0)), seen = P.map(() => []);
  T.forEach((t, k) => t.forEach((i) => { if (seen[i].every((m) => m.dot(fn[k]) < 0.985)) { seen[i].push(fn[k]); N[i].add(fn[k]); } }));
  N.forEach((v, i) => { v.normalize(); let c = 1; for (const m of seen[i]) c = Math.min(c, v.dot(m)); v.userK = 1 / Math.max(0.45, c); });
  return { P, N, T, fn, src };
}

class Soup {
  constructor() { this.p = []; }
  tri(a, b, c) { this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((this.p.length / 3) * 2), 2)); g.computeVertexNormals(); return g; }
}
/** Flat-headed fastener at p, axis n: a six-sided button, 18 triangles. */
function button(S, p, n, r, h) {
  const u = Math.abs(n.y) < 0.9 ? V(0, 1, 0).cross(n).normalize() : V(1, 0, 0).cross(n).normalize(), v = n.clone().cross(u), at = (a, R, z) => p.clone().addScaledVector(u, Math.cos(a) * R).addScaledVector(v, Math.sin(a) * R).addScaledVector(n, z), top = p.clone().addScaledVector(n, h);
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, b = a + Math.PI / 3; S.tri(top, at(a, r * 0.8, h), at(b, r * 0.8, h)); S.quad(at(a, r, 0), at(b, r, 0), at(b, r * 0.8, h), at(a, r * 0.8, h)); }
}

const COMP = ['x', 'y', 'z'];
/** Raise a bar w wide where the plane {axis ax = c} cuts surface W: its top h outside the surface, its sides `base` deep.
 *  free(i, j): whether an edge is the panel's rim; a bar stops 1.6 cm short of it, closed at the end. */
function bars({ P, T, fn }, ax, c, { w, h, base, S, bolt = null, pitch = 0.05, r = 0.0036, keep = null, free = null, clear = null }) {
  const K = COMP[ax], memo = new Map(), at = (i, j) => { const k = i < j ? i * 1e6 + j : j * 1e6 + i; if (!memo.has(k)) memo.set(k, P[i].clone().lerp(P[j], (c - P[i][K]) / (P[j][K] - P[i][K]))); return memo.get(k); };
  let run = pitch * 0.4;
  T.forEach((t, k) => {
    const n = fn[k]; if (Math.abs(n.getComponent(ax)) > 0.8) return;
    const q = [], rim = []; for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3], da = P[a][K] - c, db = P[b][K] - c; if ((da < 0) !== (db < 0)) { q.push(at(a, b)); rim.push(!!free && free(a, b)); } }
    if (q.length !== 2 || (keep && !keep(q[0], n, q[1]))) return;
    const d = q[1].clone().sub(q[0]); let L = d.length(); if (L < 1e-4) return; d.normalize();
    if (clear) {                                                                          // (stop short of the rim, whichever way it runs)
      rim[0] = rim[1] = false; let a = 0, b = L;
      while (a < b && !clear(q[0].clone().addScaledVector(d, a))) { a += 0.002; rim[0] = true; }
      while (b > a && !clear(q[0].clone().addScaledVector(d, b))) { b -= 0.002; rim[1] = true; }
      if (b - a < 0.003) return; q[1] = q[0].clone().addScaledVector(d, b); q[0] = q[0].clone().addScaledVector(d, a); L = b - a;
    } else if (rim[0] || rim[1]) { const cut = 0.016; if (L < cut * (rim[0] + rim[1]) + 0.004) return; if (rim[0]) q[0] = q[0].clone().addScaledVector(d, cut); if (rim[1]) q[1] = q[1].clone().addScaledVector(d, -cut); L = q[0].distanceTo(q[1]); }
    const s = n.clone().cross(d); if (s.dot(AX[ax]) < 0) { q.reverse(); rim.reverse(); d.negate(); s.negate(); }
    const off = n.clone().multiplyScalar(h), dn = n.clone().multiplyScalar(-base), pt = (i, k2) => q[i].clone().add(off).addScaledVector(s, k2 * w), a0 = pt(0, -0.5), b0 = pt(1, -0.5), a1 = pt(0, 0.5), b1 = pt(1, 0.5);
    // (n = d × s… so a0, b0, b1, a1 is counter-clockwise seen from outside when s = n × d)
    S.quad(a0, b0, b1, a1); S.quad(a1, b1, b1.clone().add(dn), a1.clone().add(dn)); S.quad(b0, a0, a0.clone().add(dn), b0.clone().add(dn));
    if (rim[0]) S.quad(a0, a1, a1.clone().add(dn), a0.clone().add(dn)); if (rim[1]) S.quad(b1, b0, b0.clone().add(dn), b1.clone().add(dn));
    if (bolt) { for (; run < L; run += pitch) for (const e of [-0.27, 0.27]) button(bolt, q[0].clone().add(off).addScaledVector(d, run).addScaledVector(s, w * e), n, r, r * 0.55); run -= L; }
  });
}

/**
 * The inside of a skin panel (an open surface): the laminate's own dark inner face, its rim, co-cured hat stiffeners
 * lengthwise and around, and primed frame lands with their fastener rows. Returned in the geometry's own frame.
 */
export function skinBacking(geo, { ribs = 0.46, stringers = 0.19, t = 0.004, hat = 0.014, thin = false, room = null } = {}) {
  const W = weld(geo, false), { P, N, T } = W, inner = new Soup(), hats = new Soup(), land = new Soup(), bolt = new Soup();
  const Q = P.map((p, i) => p.clone().addScaledVector(N[i], -(room ? Math.max(2e-4, Math.min(t, room(p) - 0.003)) : t))), E = new Map();
  for (const [a, b, c] of T) {
    inner.tri(Q[a], Q[c], Q[b]);
    for (const [i, j] of [[a, b], [b, c], [c, a]]) { const k = i < j ? i * 1e6 + j : j * 1e6 + i; const e = E.get(k); if (e) e.n++; else E.set(k, { i, j, n: 1 }); }
  }
  for (const { i, j, n } of E.values()) if (n === 1) inner.quad(P[j], P[i], Q[i], Q[j]);           // the cut edge shows the laminate's thickness
  const I = { P: Q, T: T.map(([a, b, c]) => [a, c, b]), fn: W.fn.map((n) => n.clone().negate()) };
  const box = new THREE.Box3().setFromPoints(P), lo = box.min.toArray(), hi = box.max.toArray();
  const grid = (ax, pitch) => { const n = Math.max(1, Math.round((hi[ax] - lo[ax]) / pitch)); return [...Array(Math.max(0, n - 1)).keys()].map((i) => lo[ax] + ((hi[ax] - lo[ax]) * (i + 1)) / n + 1.3e-4); };
  const free = (i, j) => E.get(i < j ? i * 1e6 + j : j * 1e6 + i).n === 1;
  // a wing or fin closes to a sharp edge all round: no stiffeners where the two skins come within 9 cm of each other
  let keep = room && ((p) => room(p) > 0.028);
  if (thin) {
    const d = [0, 1, 2].sort((a, b) => hi[a] - lo[a] - hi[b] + lo[b]), [n, u, v] = d.map((k) => COMP[k]), bin = new Map(), key = (p, i = 0, j = 0) => `${Math.floor(p[u] / 0.12) + i},${Math.floor(p[v] / 0.12) + j}`;
    const put = (p) => { const e = bin.get(key(p)); if (e) { e[0] = Math.min(e[0], p[n]); e[1] = Math.max(e[1], p[n]); } else bin.set(key(p), [p[n], p[n]]); };
    for (const [a, b, c] of T) { const m = Math.min(24, Math.ceil(Math.max(P[a].distanceTo(P[b]), P[b].distanceTo(P[c]), P[c].distanceTo(P[a])) / 0.08)); for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) put(P[a].clone().multiplyScalar(1 - (i + j) / m).addScaledVector(P[b], i / m).addScaledVector(P[c], j / m)); }
    keep = (p) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const e = bin.get(key(p, i, j)); if (!e || e[1] - e[0] < 0.09) return false; } return true; };
  }
  if (!thin && !room) {                                                                  // elsewhere they stop where the opposite skin comes within 5 cm (the body's side edges)
    const D = 0.05, cell = new Map(), id = (x, y, z) => (Math.floor(x / D) + 512) * 1048576 + (Math.floor(y / D) + 512) * 1024 + Math.floor(z / D) + 512, p = V(0, 0, 0);
    T.forEach(([a, b, c], k) => {
      const m = Math.ceil(Math.max(P[a].distanceTo(P[b]), P[b].distanceTo(P[c]), P[c].distanceTo(P[a])) / 0.03);
      for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) { p.copy(P[a]).multiplyScalar(1 - (i + j) / m).addScaledVector(P[b], i / m).addScaledVector(P[c], j / m); const h = id(p.x, p.y, p.z), e = cell.get(h); if (!e) cell.set(h, [k, p.x, p.y, p.z]); else e.push(k, p.x, p.y, p.z); }
    });
    // (n points inward, so a facing skin's outward normal lies along it; on the narrow strip that closes a thin edge
    // it is the two skins either side of it that face away from each other)
    const open = (q, n) => {
      const near = [];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) {
        const e = cell.get(id(q.x + i * D, q.y + j * D, q.z + l * D)); if (!e) continue;
        for (let u = 0; u < e.length; u += 4) {
          if ((e[u + 1] - q.x) ** 2 + (e[u + 2] - q.y) ** 2 + (e[u + 3] - q.z) ** 2 > D * D) continue;
          const m = W.fn[e[u]]; if (m.dot(n) > 0.3 || near.some((o) => o.dot(m) < -0.3)) return false;
          if (near.every((o) => o.dot(m) < 0.98)) near.push(m);
        }
      }
      return true;
    };
    keep = (q, n, q1) => open(q, n) && open(q1, n);
  }
  for (const ax of thin ? [2, 0] : [2, 1]) for (const c of grid(ax, thin && ax === 0 ? 0.6 : stringers)) bars(I, ax, c, { w: 0.02, h: hat, base: hat, S: hats, keep, free });
  if (!thin) for (const c of grid(0, ribs)) bars(I, 0, c, { w: 0.055, h: hat + 0.002, base: hat + 0.002, S: land, bolt, r: 0.0042, keep });
  const out = [mesh(toCreasedNormals(inner.geo(), 0.35), F.laminate()), mesh(hats.geo(), F.laminateRib())];
  if (land.p.length) out.push(mesh(land.geo(), F.tank()));
  if (bolt.p.length) out.push(mesh(bolt.geo(), F.steel()));
  return out;
}
/** Room (m) between a point of the cowl and the inlet duct: its lining and stiffeners must fit in it. */
const offDuct = (p) => -ductDepth(SN - p.x, p.y, p.z);
/** Give every fuselage and wing skin its inside. The backs are flagged `inner`: not drawn while the jet is whole. */
export function backSkins(parts, names) {
  for (const p of parts) {
    if (!names.test(p.name)) continue;
    const skins = []; p.traverse((o) => { if (o.isMesh && o.material.userData?.raptor && !o.userData.inner) skins.push(o); });
    for (const o of skins) for (const m of skinBacking(o.geometry, { thin: /^(Wing|Vertical)/.test(p.name), room: /^Caret/.test(p.name) ? offDuct : null })) { m.userData.inner = true; m.userData.noSeams = true; o.add(m); }
  }
}

/**
 * Meshes of an integral fuel cell with outline `geo`. ribs / stringers: pitch (m) of the transverse frames and of the
 * lengthwise and upright stiffeners; depth: how far the panels are set in behind the flanges.
 */
export function tankBody(geo, { ribs = 0.4, stringers = 0.17, depth = 0.012, covers = true, frames = null } = {}) {
  const { P, N, T, fn } = weld(geo), panel = new Soup(), flange = new Soup(), bead = new Soup(), bolt = new Soup(), cover = new Soup();
  const In = P.map((p, i) => p.clone().addScaledVector(N[i], -depth * N[i].userK));
  // panels, set in
  for (const [a, b, c] of T) panel.tri(In[a], In[b], In[c]);
  // corners: a sealant fillet and a flange either side
  const E = new Map();
  T.forEach((t, k) => { for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3], key = a < b ? a * 1e6 + b : b * 1e6 + a; const e = E.get(key); if (e) e.f.push(k); else E.set(key, { a, b, f: [k] }); } });
  const sharp = [...E.values()].filter(({ f }) => f.length === 2 && fn[f[0]].dot(fn[f[1]]) <= 0.75), at = new Map();
  for (const e of sharp) for (const i of [e.a, e.b]) { const l = at.get(i); if (l) l.push(e); else at.set(i, [e]); }
  // (where a loft changes from one outline to another its triangles meet in a zig-zag: short edges that nothing carries on)
  const goesOn = (e, i) => { const d = P[e.a === i ? e.b : e.a].clone().sub(P[i]).normalize(); return at.get(i).some((o) => o !== e && P[o.a === i ? o.b : o.a].clone().sub(P[i]).normalize().dot(d) < -0.8); };
  for (const e of sharp) {
    const { a, b, f } = e;
    if (P[a].distanceTo(P[b]) < 0.16 && !goesOn(e, a) && !goesOn(e, b)) continue;
    const A = P[a], B = P[b], d = B.clone().sub(A), L = d.length(); d.normalize();
    // (a loft's slivers are not corners: both faces must be wide enough to carry a flange)
    if (f.some((k) => { const c = P[T[k].find((i) => i !== a && i !== b)].clone().sub(A); return c.addScaledVector(d, -c.dot(d)).length() < 0.013; })) continue;
    for (const k of f) {
      const n = fn[k], c = T[k].find((i) => i !== a && i !== b), s = n.clone().cross(d); if (s.dot(P[c].clone().sub(A)) < 0) s.negate();
      const w = Math.min(0.024, Math.abs(P[c].clone().sub(A).dot(s)) * 0.9), A1 = A.clone().addScaledVector(s, w), B1 = B.clone().addScaledVector(s, w), dn = n.clone().multiplyScalar(-depth * 1.1);
      const flip = d.clone().cross(s).dot(n) < 0, q = (p0, p1, p2, p3) => (flip ? flange.quad(p3, p2, p1, p0) : flange.quad(p0, p1, p2, p3));
      q(A, B, B1, A1); q(A1, B1, B1.clone().add(dn), A1.clone().add(dn));
      // the fillet lies in the angle between flange and panel
      const m = n.clone().multiplyScalar(0.35).add(s).normalize(), r = 0.007, F0 = A1.clone().add(dn), F1 = B1.clone().add(dn), up = n.clone().multiplyScalar(r), out = s.clone().multiplyScalar(r); void m;
      if (flip) bead.quad(F1.clone().add(up), F1.clone().add(out), F0.clone().add(out), F0.clone().add(up)); else bead.quad(F0.clone().add(up), F0.clone().add(out), F1.clone().add(out), F1.clone().add(up));
      if (w > 0.018) for (let t = 0.02; t < L - 0.005; t += 0.045) button(bolt, A.clone().addScaledVector(d, t).addScaledVector(s, w * 0.55), n, 0.0042, 0.0022);
    }
  }
  // flanges where the frames and stiffeners meet the panels: cut the outline with planes and raise a bar on each cut
  const box = new THREE.Box3().setFromPoints(P), lo = box.min.toArray(), hi = box.max.toArray();
  const cut = (ax, c, w, h, bolts) => bars({ P, T, fn }, ax, c, { w, h: h - depth, base: h * 1.15, S: flange, bolt: bolts ? bolt : null });
  const grid = (ax, pitch) => { const n = Math.max(1, Math.round((hi[ax] - lo[ax]) / pitch)); return [...Array(Math.max(0, n - 1)).keys()].map((i) => lo[ax] + ((hi[ax] - lo[ax]) * (i + 1)) / n + 1.3e-4); };
  const X0 = frames || grid(0, ribs);
  for (const c of X0) cut(0, c, 0.03, depth, true);
  if (stringers) { for (const c of grid(2, stringers)) cut(2, c, 0.007, depth * 0.72, false); for (const c of grid(1, stringers)) cut(1, c, 0.007, depth * 0.72, false); }
  // access covers: an oval plate with its bolt circle on the flattest, most open panel of each bay
  if (covers) {
    const cuts = [lo[0], ...X0, hi[0]], area = (k) => P[T[k][1]].clone().sub(P[T[k][0]]).cross(P[T[k][2]].clone().sub(P[T[k][0]])).length() / 2;
    const mids = T.map((t) => P[t[0]].clone().add(P[t[1]]).add(P[t[2]]).multiplyScalar(1 / 3)), ray = new THREE.Ray(), hit = V();
    const on = (o, n) => { ray.set(o.clone().addScaledVector(n, 0.05), n.clone().negate()); let d = 1e9; for (const t of T) if (ray.intersectTriangle(P[t[0]], P[t[1]], P[t[2]], true, hit)) d = Math.min(d, hit.distanceTo(ray.origin)); return d - 0.05; };
    for (let i = 0; i + 1 < cuts.length; i++) {
      const xm = (cuts[i] + cuts[i + 1]) / 2, best = [];
      T.forEach((t, k) => { if (Math.abs(fn[k].x) < 0.5 && area(k) > 1e-4) { const m = mids[k].clone(); m.x = xm; best.push([Math.abs(mids[k].x - xm) * 4 - fn[k].y * 0.5 - Math.abs(m.z) * 0.12, k, m]); } });
      best.sort((a, b) => a[0] - b[0]);
      const taken = [];
      for (const [, k, m] of best.slice(0, 60)) {
        if (taken.length >= 2) break;
        const n = fn[k], u = AX[0].clone().addScaledVector(n, -n.x).normalize(), v = n.clone().cross(u), o = m.clone(), h0 = on(o, n); if (h0 > 0.2) continue; o.addScaledVector(n, -h0);
        if (taken.some((q) => q.distanceTo(o) < 0.42)) continue;
        const ru = Math.min(0.13, (cuts[i + 1] - cuts[i]) * 0.36), rv = 0.085;
        let flat = true; for (let a = 0; a < 8 && flat; a++) flat = Math.abs(on(o.clone().addScaledVector(u, Math.cos((a * Math.PI) / 4) * ru).addScaledVector(v, Math.sin((a * Math.PI) / 4) * rv), n)) < 0.004;
        if (!flat) continue;
        taken.push(o);
        const M = 40, R = (a, f, z) => { const e = 0.72, c = Math.cos(a), s = Math.sin(a); return o.clone().addScaledVector(u, Math.sign(c) * Math.abs(c) ** e * ru * f).addScaledVector(v, Math.sign(s) * Math.abs(s) ** e * rv * f).addScaledVector(n, z); };
        for (let a = 0; a < M; a++) {
          const a0 = (a / M) * Math.PI * 2, a1 = ((a + 1) / M) * Math.PI * 2, z = 0.0005;
          for (const [f0, z0, f1, z1] of [[1, -depth, 1, z], [1, z, 0.8, z], [0.8, z, 0.76, z - 0.005], [0.76, z - 0.005, 0.3, z - 0.005], [0.3, z - 0.005, 0.27, z], [0.27, z, 0.001, z]]) cover.quad(R(a0, f0, z0), R(a1, f0, z0), R(a1, f1, z1), R(a0, f1, z1));
          bead.quad(R(a0, 1.1, -depth), R(a1, 1.1, -depth), R(a1, 1, -depth + 0.006), R(a0, 1, -depth + 0.006));
        }
        for (let a = 0; a < 20; a++) button(bolt, R(((a + 0.5) / 20) * Math.PI * 2, 0.9, 0.0005), n, 0.005, 0.003);
      }
    }
  }
  const out = [mesh(toCreasedNormals(panel.geo(), 0.3), F.tank()), mesh(flange.geo(), F.tankRib()), mesh(bead.geo(), F.sealant())];
  if (bolt.p.length) out.push(mesh(bolt.geo(), F.steel()));
  if (cover.p.length) out.push(mesh(cover.geo(), F.alu()));
  return out;
}

/**
 * The inside of a door (a closed slab in aircraft coordinates): the white pan, a raised land all round for the seal and
 * its fasteners, and co-cured ribs across and along. The inner face is found by walking out from the largest face that
 * looks into the airframe, over the door's bends but not its edges.
 */
function doorPan(geo, toward = (p) => [0, 0.9 - p.y, -0.7 * p.z]) {
  const { P, T, fn, src } = weld(geo), cut = new Set(), E = new Map(), seen = new Uint8Array(T.length), area = (k) => { const [a, b, c] = T[k]; return P[b].clone().sub(P[a]).cross(P[c].clone().sub(P[a])).length() / 2; };
  T.forEach((t, k) => { for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3], q = a < b ? a * 1e6 + b : b * 1e6 + a; const e = E.get(q); if (e) e.push(k); else E.set(q, [k]); } });
  const near = (k) => T[k].flatMap((a, j) => { const b = T[k][(j + 1) % 3]; return E.get(a < b ? a * 1e6 + b : b * 1e6 + a).filter((o) => o !== k); });
  const inward = (k) => { const p = P[T[k][0]]; return fn[k].dot(V(...toward(p)).normalize()); };
  const pan = new Soup(), edge = new Soup(), rib = new Soup(), bolt = new Soup();
  for (let s0 = 0; s0 < T.length; s0++) {
    if (seen[s0]) continue;
    const shell = [s0]; seen[s0] = 1;
    for (let h = 0; h < shell.length; h++) for (const o of near(shell[h])) if (!seen[o]) { seen[o] = 1; shell.push(o); }
    const seed = shell.filter((k) => inward(k) > 0.5).sort((a, b) => area(b) - area(a))[0];
    if (seed === undefined) continue;
    const face = new Set([seed]); for (const k of face) for (const o of near(k)) if (fn[o].dot(fn[k]) > 0.45 && inward(o) > 0) face.add(o);   // (a skewed edge turns at least 65°)
    const Q = P;
    for (const k of face) cut.add(src[k]);
    // the slab's edges carry the dark conductive seal (left in skin paint, the few mm that stand proud glint in the key light)
    const out = shell.filter((k) => !face.has(k) && inward(k) < -0.5).sort((a, b) => area(b) - area(a))[0];
    if (out !== undefined) {
      const skin = new Set([out]); for (const k of skin) for (const o of near(k)) if (!face.has(o) && fn[o].dot(fn[k]) > 0.45) skin.add(o);
      for (const k of shell) if (!face.has(k) && !skin.has(k)) { cut.add(src[k]); edge.tri(...T[k].map((i) => P[i])); }
    }
    const edges = []; for (const k of face) for (let j = 0; j < 3; j++) { const a = T[k][j], b = T[k][(j + 1) % 3]; if (E.get(a < b ? a * 1e6 + b : b * 1e6 + a).filter((o) => face.has(o)).length < 2) edges.push(new THREE.Line3(P[a], P[b])); }
    const foot = V(0, 0, 0), clear = (p) => edges.every((e) => e.closestPointToPoint(p, true, foot).distanceTo(p) > 0.022);
    const I = { P: Q, T: [...face].map((k) => T[k]), fn: [...face].map((k) => fn[k]) }, box = new THREE.Box3();
    for (const t of I.T) { pan.tri(Q[t[0]], Q[t[1]], Q[t[2]]); for (const i of t) box.expandByPoint(Q[i]); }
    const size = box.getSize(V(0, 0, 0)), across = size.y > size.z ? 1 : 2, w = size.getComponent(across), small = size.x < 0.6;
    if (w < 0.1) continue;
    for (const [ax, pitch] of [[0, small ? 0.14 : 0.24], [across, small ? 0.13 : 0.18]]) {
      const n = Math.max(2, Math.round(size.getComponent(ax) / pitch));
      for (let i = 1; i < n; i++) bars(I, ax, box.min.getComponent(ax) + (size.getComponent(ax) * i) / n + 1.7e-4, { w: ax ? 0.014 : 0.022, h: ax ? 0.006 : 0.009, base: ax ? 0.0065 : 0.0095, S: rib, clear });
    }
    // the land: along every free edge of the inner face
    // (mitred at every corner: `side` holds, per rim vertex, the inward directions of the two edges meeting there)
    const side = new Map(), rim = (a, b) => !E.get(a < b ? a * 1e6 + b : b * 1e6 + a).some((o) => face.has(o) && !(T[o].includes(a) && T[o].includes(b) && [0, 1, 2].some((j) => T[o][j] === a && T[o][(j + 1) % 3] === b)));
    for (const k of face) for (let j = 0; j < 3; j++) { const a = T[k][j], b = T[k][(j + 1) % 3]; if (!rim(a, b)) continue; const s = fn[k].clone().cross(Q[b].clone().sub(Q[a]).normalize()); for (const i of [a, b]) (side.get(i) || side.set(i, []).get(i)).push(s); }
    const mitre = (i, s) => { const v = side.get(i); if (!v || v.length !== 2) return s; const m = v[0].clone().add(v[1]).normalize(); return m.multiplyScalar(1 / Math.max(0.35, m.dot(s))); };
    let run = 0.02;
    for (const k of face) for (let j = 0; j < 3; j++) {
      const a = T[k][j], b = T[k][(j + 1) % 3]; if (E.get(a < b ? a * 1e6 + b : b * 1e6 + a).some((o) => o !== k && face.has(o))) continue;
      const n = fn[k], d = Q[b].clone().sub(Q[a]), L = d.length(); if (L < 1e-4) continue; d.normalize();
      const s = n.clone().cross(d), ma = mitre(a, s), mb = mitre(b, s), at = (p, u, h) => p.clone().addScaledVector(p === Q[a] ? ma : mb, u).addScaledVector(n, h), W = 0.024, H = 0.004;
      rib.quad(at(Q[a], 0.003, H), at(Q[b], 0.003, H), at(Q[b], W, H), at(Q[a], W, H));
      rib.quad(at(Q[a], W, H), at(Q[b], W, H), at(Q[b], W, -0.002), at(Q[a], W, -0.002));
      rib.quad(at(Q[b], 0.003, H), at(Q[a], 0.003, H), at(Q[a], 0.003, -0.002), at(Q[b], 0.003, -0.002));
      for (; run < L; run += 0.045) if (L > 0.03) button(bolt, Q[a].clone().addScaledVector(s, W * 0.55).addScaledVector(n, H).addScaledVector(d, Math.min(L - 0.014, Math.max(0.014, run))), n, 0.0034, 0.0016);
      run -= L;
    }
  }
  if (!pan.p.length) return [];
  // the pan takes the place of the slab's own inner face (two skins a hair apart would fight at a distance)
  const I = geo.index, n = I ? I.count : geo.attributes.position.count, keep = [];
  for (let k = 0; k < n; k += 3) if (!cut.has(k)) for (let j = 0; j < 3; j++) keep.push(I ? I.getX(k + j) : k + j);
  geo.setIndex(keep);
  return [mesh(toCreasedNormals(pan.geo(), 0.35), F.doorPan()), mesh(rib.geo(), F.doorRib()), mesh(bolt.geo(), F.doorBolt()), ...(edge.p.length ? [mesh(edge.geo(), F.doorSeal())] : [])];
}
/** Give every door its inner face (always drawn: gear and bay doors hang open on the ground). */
export function backDoors(parts, names, toward) {
  const skin = F.door();
  for (const p of parts) {
    if (!names.test(p.name)) continue;
    const doors = []; p.traverse((o) => { if (o.isMesh && o.material === skin) doors.push(o); });
    for (const o of doors) for (const m of doorPan(o.geometry, toward)) { m.userData.noSeams = true; m.userData.kit = true; o.add(m); }
  }
}
