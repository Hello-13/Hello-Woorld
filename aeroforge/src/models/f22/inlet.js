// The inlet's air passage as it is seen: one smooth liner from the lip to the fan face, lofted through layout.js's duct
// rings, with true corners at the mouth that fade as the section turns round, and its finish (joints, fastener rows,
// porous bleed patches) drawn on one map. In photographs the duct is the same matt grey as the skin.
import * as THREE from 'three';
import * as FR from './frame.js';
import { decalTexture } from '../../engine/surface.js';

const V_SUB = 3, U_SUB = 2;                       // grid lines added between rings / between points
const SHARE = [0.27, 0.25, 0.23, 0.25];           // of the map's width: top, outer, bottom, inner wall
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
const crP = (a, b, c, d, t) => [0, 1, 2].map((k) => cr(a[k], b[k], c[k], d[k], t));
/** The same with centripetal spacing: points bunched at a corner beside long spans must not make the curve double back. */
const crC = (a, b, c, d, t) => {
  const w = (p, q) => Math.sqrt(Math.hypot(...[0, 1, 2].map((k) => p[k] - q[k]))), h1 = w(b, c), h0 = w(a, b), h2 = w(c, d), e = 1e-4;
  if (h1 < e) return b.map((v, k) => v + (c[k] - v) * t);
  return [0, 1, 2].map((k) => {
    const v = c[k] - b[k], m1 = h0 < e ? v : h1 * ((b[k] - a[k]) / h0 - (c[k] - a[k]) / (h0 + h1)) + v, m2 = h2 < e ? v : v + h1 * ((d[k] - c[k]) / h2 - (d[k] - b[k]) / (h1 + h2));
    return b[k] + t * (m1 + t * (3 * v - 2 * m1 - m2 + t * (m1 + m2 - 2 * v)));
  });
};
const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

let gridCache = null;
/** Dense grid of the right-hand duct: rows from lip to fan, columns by wall (corner columns doubled). */
function liner() {
  if (gridCache) return gridCache;
  const D = FR.ductRings(), n = D.rings[0].length;
  // the four walls: split where neighbouring points coincide
  const cut = [0]; for (let j = 1; j < n; j++) if (Math.hypot(...[0, 1, 2].map((k) => D.lip[j][k] - D.lip[j - 1][k])) < 1e-6) cut.push(j);
  cut.push(n);
  const rows = [], R = D.rings;
  for (let i = 0; i < R.length; i++) for (let q = 0; q < (i === R.length - 1 ? 1 : V_SUB); q++) {
    const t = q / V_SUB, a = R[Math.max(0, i - 1)], b = R[i], c = R[Math.min(R.length - 1, i + 1)], d = R[Math.min(R.length - 1, i + 2)];
    rows.push({ base: t === 0 ? b : b.map((p, j) => crC(a[j], p, c[j], d[j], t)), ring: i + t });
  }
  const walls = SHARE.length, cols = [];
  for (const row of rows) {
    const line = [], us = [], P = row.base; let u0 = 0;
    for (let w = 0; w < walls; w++) {
      const j0 = cut[w], m = cut[w + 1] - j0, pts = [];
      const wrap = (j) => P[(j + n) % n];
      for (let j = 0; j < m; j++) {
        pts.push(P[j0 + j]);
        if (j < m - 1) for (let q = 1; q < U_SUB; q++) pts.push(crC(j ? P[j0 + j - 1] : wrap(j0 - 2), P[j0 + j], P[j0 + j + 1], j < m - 2 ? P[j0 + j + 2] : wrap(j0 + m + 1), q / U_SUB));
      }
      let L = 0; const at = pts.map((p, i) => (L += i ? Math.hypot(...[0, 1, 2].map((k) => p[k] - pts[i - 1][k])) : 0));
      pts.forEach((p, i) => { line.push(p); us.push(u0 + (SHARE[w] * at[i]) / L); });
      u0 += SHARE[w];
    }
    cols.push({ line, us, ring: row.ring });
  }
  // mean distance from the lip along the duct
  let d = 0; cols.forEach((c, i) => { if (i) d += c.line.reduce((s, p, j) => s + Math.hypot(...[0, 1, 2].map((k) => p[k] - cols[i - 1].line[j][k])), 0) / c.line.length; c.d = d; });
  gridCache = { cols, length: d };
  return gridCache;
}

/** Liner between duct rings i0 and i1 (null = the end), facing the air; side −1 mirrors it. keep(points) drops a facet. */
export function ductLiner(side, i0, i1 = null, keep = null) {
  const { cols, length } = liner(), C = cols.filter((c) => c.ring >= i0 - 1e-6 && (i1 === null || c.ring <= i1 + 1e-6)), n = C[0].line.length;
  const pos = [], uv = [], idx = [];
  for (const c of C) for (let j = 0; j < n; j++) { const p = c.line[j]; pos.push(p[0], p[1], p[2] * side); uv.push(c.us[j], c.d / length); }
  for (let i = 0; i < C.length - 1; i++) for (let j = 0; j < n; j++) {
    const k = (j + 1) % n, a = i * n + j, b = i * n + k, c = a + n, d = b + n;
    if (k === 0) continue;                                              // (the last and first columns coincide)
    if (keep && !keep([C[i].line[j], C[i].line[k], C[i + 1].line[j], C[i + 1].line[k]])) continue;
    if (side > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  // corner columns: keep a true corner sharp, smooth it away as the walls turn into one curve
  const N = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < C.length; i++) for (let j = 0; j < n; j++) {
    const k = (j + 1) % n, p = C[i].line[j], q = C[i].line[k]; if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-5) continue;
    a.fromBufferAttribute(N, i * n + j); b.fromBufferAttribute(N, i * n + k);
    const w = sm(0.72, 0.93, a.dot(b)); m.copy(a).add(b).normalize();
    a.lerp(m, w).normalize(); b.lerp(m, w).normalize(); N.setXYZ(i * n + j, a.x, a.y, a.z); N.setXYZ(i * n + k, b.x, b.y, b.z);
  }
  return g;
}

/** The lip's nose: from the cowl's leading edge round into the liner. */
export function lipNose(side) {
  const { band } = FR.ductRings(), rings = side > 0 ? band : band.map((r) => r.map((p) => [p[0], p[1], -p[2]]));
  const g = FR.gridSurface(rings, { closed: true, uv: 'n' });
  if (side > 0) { const I = g.index; for (let i = 0; i < I.count; i += 3) { const t = I.getX(i + 1); I.setX(i + 1, I.getX(i + 2)); I.setX(i + 2, t); } g.computeVertexNormals(); }
  return g;
}

let mat = null;
export function ductFinish() {
  if (mat) return mat;
  const { length } = liner(), W = 2048, H = 4096, my = H / length, mx = W / 3.3;          // pixels per metre
  const x0 = (w) => SHARE.slice(0, w).reduce((a, b) => a + b, 0) * W, wide = (w) => SHARE[w] * W;
  const paint = (bump) => (c) => {
    c.save(); c.translate(0, H); c.scale(1, -1);                                          // v = 0 (the lip) at the bottom
    c.fillStyle = bump ? '#808080' : '#777b7d'; c.fillRect(0, 0, W, H);
    let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    if (!bump) {
      // the gentle patchiness of sprayed, hand-finished panels, and faint streaks along the flow
      for (let i = 0; i < 90; i++) { c.globalAlpha = 0.018; c.fillStyle = rnd() > 0.5 ? '#fff' : '#000'; const w = 120 + rnd() * 420, h = 160 + rnd() * 700; c.fillRect(rnd() * W - w / 2, rnd() * H - h / 2, w, h); }
      for (let i = 0; i < 260; i++) { c.globalAlpha = 0.03 + 0.03 * rnd(); c.fillStyle = rnd() > 0.35 ? '#2a2c2e' : '#c5c8ca'; c.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 2, 120 + rnd() * 700); }
      c.globalAlpha = 1;
    }
    const line = (x, y, w, h) => { c.fillStyle = bump ? '#303030' : '#54585a'; c.fillRect(x, y, w, h); if (!bump) { c.fillStyle = 'rgba(200,204,206,0.35)'; if (w > h) c.fillRect(x, y + h, w, 1); else c.fillRect(x + w, y, 1, h); } };
    const dots = (x, y, dx, dy, n) => { c.fillStyle = bump ? '#5a5a5a' : '#666a6c'; for (let i = 0; i < n; i++) { c.beginPath(); c.arc(x + dx * i, y + dy * i, 2.6, 0, 7); c.fill(); } };
    // treated edge band behind the lip, then the duct's joints with a fastener row each side
    line(0, 0.2 * my, W, 2);
    for (const d of [1.02, 1.95, 2.9, 3.8, 4.7, 5.5]) { if (d > length - 0.2) break; line(0, d * my, W, 3); for (const o of [-0.022, 0.022]) dots(10, (d + o) * my, 0.045 * mx, 0, Math.floor(W / (0.045 * mx))); }
    // lengthwise joints near the corners of the walls
    for (let w = 0; w < 4; w++) { const x = x0(w) + 0.075 * mx; line(x, 0.2 * my, 2, H); dots(x + 0.022 * mx, 0.24 * my, 0, 0.045 * my, Math.floor((length - 0.4) / 0.045)); }
    // porous bleed patches on the splitter and under the top wall, ahead of the throat: 3 mm holes, 10 mm apart
    for (const [w, a, b, d0, d1] of [[3, 0.2, 0.86, 1.1, 1.86], [0, 0.18, 0.84, 1.1, 1.86]]) {
      const xa = x0(w) + a * wide(w), xb = x0(w) + b * wide(w), p = 0.01 * mx, q = 0.0087 * my;
      if (!bump) { c.globalAlpha = 0.1; c.fillStyle = '#2b2d2f'; c.fillRect(xa, d0 * my, xb - xa, (d1 - d0) * my); c.globalAlpha = 1; }
      line(xa, d0 * my, xb - xa, 2); line(xa, d1 * my, xb - xa, 2); line(xa, d0 * my, 2, (d1 - d0) * my); line(xb, d0 * my, 2, (d1 - d0) * my);
      c.fillStyle = bump ? '#101010' : '#3b3e40';
      for (let y = d0 * my + 10, k = 0; y < d1 * my - 6; y += q, k++) for (let x = xa + 8 + (k % 2) * p * 0.5; x < xb - 6; x += p) { c.beginPath(); c.arc(x, y, 1.35, 0, 7); c.fill(); }
    }
    c.restore();
  };
  const map = decalTexture('f22.ductMap', W, H, paint(false)), bump = decalTexture('f22.ductBump', W, H, paint(true));
  bump.colorSpace = THREE.NoColorSpace;
  // how much of the sky reaches a point at each depth, with some light bounced off the pale walls
  const ao = new THREE.DataTexture(new Uint8Array([...Array(256)].flatMap((_, i) => { const d = (i / 255) * length, v = Math.round(255 * Math.min(1, 0.025 + 0.9 / (1 + (d / 0.75) ** 2))); return [v, v, v, 255]; })), 1, 256);
  ao.magFilter = ao.minFilter = THREE.LinearFilter; ao.needsUpdate = true;
  for (const t of [map, bump]) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 16; }
  mat = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.8, aoMap: ao, aoMapIntensity: 1, roughness: 0.72, metalness: 0.08, side: THREE.DoubleSide });
  // the studio's lamps cast no shadow into the duct either: dim their light with depth too, less steeply
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n float ductDim = sqrt( texture2D( aoMap, vAoMapUv ).r );\n reflectedLight.directDiffuse *= ductDim; reflectedLight.directSpecular *= ductDim * ductDim;'); };
  mat.customProgramCacheKey = () => 'f22duct';
  return mat;
}
