// F-22A finish: one paint-and-seam atlas for the whole airframe, laid out from photographs of the jet (USAF and
// Wikimedia Commons overhead and tail views) and from the model's own doors, instead of a repeating skin tile.
//
// The atlas has four charts, all to one scale: the plan view from above and from below (station s along, |z| across:
// the jet is drawn symmetric), the side view (s, y) and the fin (its own frame). A fragment picks its chart from the
// surface normal, so the charts need no UVs and a door always lines up with the skin round it. Two textures share the
// layout:
//   seams  R: nearness to the centre line of the nearest seam, G: to the centre of the nearest fastener (1 on it, 0 at
//          4 texels or more). Magnified, the shader rebuilds a hard-edged line from the distance; reduced, the mean
//          nearness of a pixel gives the share of it the line covers. So lines stay 4 mm wide at any zoom.
//   tone   R: dark-grey camouflage (soft edge), G: sealant and edge-treatment bands (0.5 = none), B: bare or
//          differently finished patches (0.5 = none, up: tan primer, down: dark)
// The two greys follow the jet's published scheme (FS 36176 over FS 36251); patch outlines are by eye.

import * as THREE from 'three';
import * as FR from './frame.js';
import { crispOn, microDetail, textureDetail } from '../../engine/surface.js';

const { lerp } = FR;
const SPAN = 19.32;                    // metres covered by the atlas, both ways
const CHART = { top: 0.02, bot: 6.88, side: 13.74, fin: 16.0 };       // each chart's first row (m)
const SIDE_Y0 = -1.12, FIN_X0 = -0.06;
const R4 = 4;                          // texels over which the nearness runs out

// ------------------------------------------------------------------------------- shader
const U = { rapSeam: { value: null }, rapTone: { value: null }, rapMicro: { value: null }, rapSize: { value: 4096 }, rapOn: { value: 0 } };

const PARS = /* glsl */`
uniform sampler2D rapSeam, rapTone, rapMicro;
uniform float rapSize, rapOn, rapFin;
varying vec3 vRapP, vRapN, vRapX, vRapY, vRapZ;
vec3 rapBump = vec3( 0.0 );
float rapRough = 0.0;
`;
const BODY = /* glsl */`
	if ( rapOn > 0.5 ) {
		vec3 rn = normalize( vRapN );
		vec3 dx = dFdx( vRapP ), dy = dFdy( vRapP );
		vec2 p, gx, gy; vec3 axis; float row;
		if ( rapFin > 0.5 ) {
			p = vec2( -vRapP.x - ( ${FIN_X0.toFixed(3)} ), vRapP.z ); gx = vec2( -dx.x, dx.z ); gy = vec2( -dy.x, dy.z ); axis = vRapZ; row = ${CHART.fin.toFixed(3)};
		} else if ( abs( rn.z ) > abs( rn.y ) ) {
			p = vec2( ${FR.SN.toFixed(3)} - vRapP.x, vRapP.y - ( ${SIDE_Y0.toFixed(3)} ) ); gx = vec2( -dx.x, dx.y ); gy = vec2( -dy.x, dy.y ); axis = vRapY; row = ${CHART.side.toFixed(3)};
		} else {
			float sg = vRapP.z < 0.0 ? -1.0 : 1.0;
			p = vec2( ${FR.SN.toFixed(3)} - vRapP.x, sg * vRapP.z ); gx = vec2( -dx.x, sg * dx.z ); gy = vec2( -dy.x, sg * dy.z ); axis = vRapZ * sg; row = rn.y > 0.0 ? ${CHART.top.toFixed(3)} : ${CHART.bot.toFixed(3)};
		}
		const float K = 1.0 / ${SPAN.toFixed(3)};
		vec2 uv = ( p + vec2( 0.0, row ) ) * K; gx *= K; gy *= K;
		vec4 t = textureGrad( rapTone, uv, gx, gy );
		// the camouflage is laid out in plan, so it runs on down the steep upper sides instead of ending where the chart changes
		vec2 cq = p, cuv = uv, cx = gx, cy = gy;
		if ( rapFin < 0.5 && rn.y > 0.0 && abs( rn.z ) > abs( rn.y ) ) {
			float sg = vRapP.z < 0.0 ? -1.0 : 1.0;
			cq = vec2( p.x, sg * vRapP.z ); cuv = ( cq + vec2( 0.0, ${CHART.top.toFixed(3)} ) ) * K; cx = vec2( -dx.x, sg * dx.z ) * K; cy = vec2( -dy.x, sg * dy.z ) * K;
			t.r = textureGrad( rapTone, cuv, cx, cy ).r;
		}
		// (the camouflage is sprayed by hand to a common pattern, so the two sides of a jet never quite match)
		if ( vRapP.z < 0.0 ) t.r = textureGrad( rapTone, cuv + K * vec2( 0.16 * sin( cq.y * 1.7 + 0.6 ), 0.13 * sin( cq.x * 1.1 ) ), cx, cy ).r;
		vec2 l = textureGrad( rapSeam, uv, gx, gy ).rg;
		float mPerT = ${SPAN.toFixed(3)} / rapSize;                                              // metres per texel
		float tpp = max( sqrt( length( gx ) * length( gy ) ) * rapSize, 1e-3 );                   // texels per pixel
		float hw = 0.0022 / mPerT, rf = 0.0040 / mPerT, small = smoothstep( 0.6, 1.8, tpp );
		vec2 d = ( 1.0 - l ) * ${R4.toFixed(1)};
		float seam = mix( clamp( ( hw - d.x ) / tpp + 0.5, 0.0, 1.0 ) * min( 1.0, 2.0 * hw / tpp ), min( 1.0, l.x * hw * 0.5 ), small );
		float head = mix( clamp( ( rf - d.y ) / tpp + 0.5, 0.0, 1.0 ), min( 1.0, l.y * rf * rf * 0.188 ), small );
		// the two greys, the lighter sealant and edge-treatment bands, tan and dark patches
		vec3 c = mix( vec3( 0.196, 0.214, 0.228 ), vec3( 0.112, 0.124, 0.135 ), 0.92 * smoothstep( 0.12, 0.88, t.r ) );
		float band = ( t.g - 0.5 ) * 2.0;
		c = band > 0.0 ? mix( c, vec3( 0.300, 0.316, 0.316 ), band ) : c * ( 1.0 + 0.55 * band );
		float pat = ( t.b - 0.5 ) * 2.0;
		c = pat > 0.0 ? mix( c, vec3( 0.275, 0.205, 0.140 ), pat ) : mix( c, vec3( 0.030, 0.031, 0.032 ), -pat );
		c *= 1.0 - 0.72 * seam;
		c *= 1.0 - 0.17 * head;
		diffuseColor.rgb *= c;
		rapRough = 0.10 * max( band, 0.0 ) + 0.18 * seam - 0.05 * smoothstep( 0.22, 0.78, t.r );
		if ( tpp < 1.6 ) {
			vec2 e = vec2( 1.0 / rapSize, 0.0 );
			vec2 gu = textureGrad( rapSeam, uv + e.xy, gx, gy ).rg - textureGrad( rapSeam, uv - e.xy, gx, gy ).rg;
			vec2 gv = textureGrad( rapSeam, uv + e.yx, gx, gy ).rg - textureGrad( rapSeam, uv - e.yx, gx, gy ).rg;
			float w = 1.0 - smoothstep( 0.8, 1.6, tpp );
			float inS = clamp( ( hw + 0.7 - d.x ) / tpp + 0.5, 0.0, 1.0 ), rim = clamp( ( rf + 0.5 - d.y ) / tpp + 0.5, 0.0, 1.0 ) * ( 1.0 - clamp( ( rf - 0.6 - d.y ) / tpp + 0.5, 0.0, 1.0 ) );
			vec2 g = w * ( 0.55 * inS * vec2( gu.x, gv.x ) + 0.10 * rim * vec2( gu.y, gv.y ) );
			rapBump += g.x * vRapX + g.y * axis;
		}
		#ifdef RAP_MICRO
			// orange peel of the sprayed coat, close up only
			vec2 mu = p * 4.0, mx = gx * ${(SPAN * 4).toFixed(2)}, my = gy * ${(SPAN * 4).toFixed(2)};
			float wm = 1.0 - smoothstep( 1.0, 4.0, max( length( mx ), length( my ) ) * 1024.0 );
			vec4 m = textureGrad( rapMicro, mu, mx, my );
			vec2 mn = ( m.rg * 2.0 - 1.0 ) * 0.028 * wm;
			rapBump += mn.x * vRapX + mn.y * axis;
			rapRough += ( m.b - 0.5 ) * 0.10 * wm;
			diffuseColor.rgb *= 1.0 + ( m.a - 0.5 ) * 0.04 * wm;
		#endif
	}
`;

function patch(shader) {
  Object.assign(shader.uniforms, U, { rapFin: { value: this.userData.fin ? 1 : 0 } });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 aBody;\nvarying vec3 vRapP, vRapN, vRapX, vRapY, vRapZ;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvRapP = aBody; vRapN = normal; vRapX = normalMatrix * vec3( -1.0, 0.0, 0.0 ); vRapY = normalMatrix * vec3( 0.0, 1.0, 0.0 ); vRapZ = normalMatrix * vec3( 0.0, 0.0, 1.0 );');
  shader.fragmentShader = (crispOn() && textureDetail() >= 2 ? '#define RAP_MICRO\n' : '') + shader.fragmentShader
    .replace('#include <common>', '#include <common>\n' + PARS)
    .replace('#include <map_fragment>', '#include <map_fragment>\n' + BODY)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = clamp( roughnessFactor + rapRough, 0.05, 1.0 );')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n\tnormal = normalize( normal + rapBump * ( gl_FrontFacing ? 1.0 : -1.0 ) );')
    // the back of a skin, where it shows past its stiffened inside at an edge, is bare dark laminate
    .replace('#include <lights_physical_fragment>', 'if ( ! gl_FrontFacing ) { diffuseColor.rgb = vec3( 0.022, 0.024, 0.026 ); metalnessFactor = 0.0; roughnessFactor = 0.75; }\n#include <lights_physical_fragment>');
}

/** The coated outer skin: a matte topcoat with a fine metallic pigment, so it goes from dull to silvery with the angle. */
export function raptorSkin({ fin = false, offset = 0 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.32, clearcoat: 0.06, clearcoatRoughness: 0.55, specularIntensity: 0.8, envMapIntensity: 1.0, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  m.userData.fin = fin;
  m.userData.raptor = true;
  if (offset) { m.polygonOffset = true; m.polygonOffsetFactor = -offset; m.polygonOffsetUnits = -offset; }
  m.onBeforeCompile = patch;
  m.customProgramCacheKey = () => 'f22-finish';
  return m;
}

// ------------------------------------------------------------------------------- painting
const MASK = 4096;                                        // panel mask, 4.7 mm a cell
/** Seam atlas under construction: metric drawing on a chart, stored as nearness bytes. */
class Seams {
  constructor(size) { this.n = size; this.k = size / SPAN; this.px = new Uint8Array(size * size * 2); this.solid = new Uint8Array(MASK * MASK); }
  /** Mark a chart triangle or convex polygon as a panel in its own right: seams and fastener rows drawn later stop at its edge. */
  cover(chart, P) {
    const k = MASK / SPAN, Q = P.map(([x, y]) => [x * k, (y + CHART[chart]) * k]), n = Q.length;
    let A = 0; Q.forEach((p, i) => { const q = Q[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; }); if (Math.abs(A) < 1e-9) return;
    const s = Math.sign(A), xs = Q.map((p) => p[0]), ys = Q.map((p) => p[1]);
    for (let y = Math.max(0, Math.floor(Math.min(...ys) - 1)), ye = Math.min(MASK - 1, Math.ceil(Math.max(...ys) + 1)); y <= ye; y++) for (let x = Math.max(0, Math.floor(Math.min(...xs) - 1)), xe = Math.min(MASK - 1, Math.ceil(Math.max(...xs) + 1)); x <= xe; x++) {
      let ok = true;
      for (let i = 0; i < n && ok; i++) { const p = Q[i], q = Q[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1]; ok = s * (dx * (y + 0.5 - p[1]) - dy * (x + 0.5 - p[0])) > -0.35 * Math.hypot(dx, dy); }
      if (ok) this.solid[y * MASK + x] = 1;
    }
  }
  covered(chart, x, y) { const k = MASK / SPAN, i = Math.floor(x * k), j = Math.floor((y + CHART[chart]) * k); return i >= 0 && j >= 0 && i < MASK && j < MASK && this.solid[j * MASK + i] === 1; }
  /** A seam that stops at the panels already covered. */
  clip(chart, a, b) {
    const N = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.008)), at = (i) => [lerp(a[0], b[0], i / N), lerp(a[1], b[1], i / N)];
    let from = -1;
    for (let i = 0; i <= N; i++) {
      const p = at(i), out = !this.covered(chart, p[0], p[1]);
      if (out && from < 0) from = i;
      if (from >= 0 && (!out || i === N)) { const p0 = at(from), p1 = at(out ? i : Math.max(from, i - 1)); if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 0.02 || N < 4) this.seg(chart, p0[0], p0[1], p1[0], p1[1]); from = -1; }
    }
  }
  row(chart) { return CHART[chart]; }
  /** A seam between two chart points (m). ch: 0 seam, 1 fastener (a point). */
  seg(chart, x0, y0, x1, y1, ch = 0) {
    const { n, k, px } = this, oy = CHART[chart];
    x0 *= k; x1 *= k; y0 = (y0 + oy) * k; y1 = (y1 + oy) * k;
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy, il = L2 > 1e-9 ? 1 / L2 : 0;
    const ya = Math.max(0, Math.ceil(Math.min(y0, y1) - R4 - 0.5)), yb = Math.min(n - 1, Math.floor(Math.max(y0, y1) + R4 - 0.5));
    for (let y = ya; y <= yb; y++) {
      const cy = y + 0.5;
      // the stretch of this row within reach of the segment
      let a = Math.min(x0, x1), b = Math.max(x0, x1);
      if (Math.abs(dy) > 1e-6) { const m = (R4 * Math.sqrt(L2)) / Math.abs(dy), xc = x0 + ((cy - y0) / dy) * dx; a = Math.max(a, xc - m); b = Math.min(b, xc + m); if (a > b) { const q = Math.min(Math.max(xc, Math.min(x0, x1)), Math.max(x0, x1)); a = b = q; } }
      for (let x = Math.max(0, Math.ceil(a - R4 - 0.5)), xe = Math.min(n - 1, Math.floor(b + R4 - 0.5)); x <= xe; x++) {
        const cx = x + 0.5;
        let t = ((cx - x0) * dx + (cy - y0) * dy) * il;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const q = Math.hypot(x0 + t * dx - cx, y0 + t * dy - cy);
        if (q >= R4) continue;
        const v = ((1 - q / R4) * 255 + 0.5) | 0, i = (y * n + x) * 2 + ch;
        if (v > px[i]) px[i] = v;
      }
    }
  }
  line(chart, pts, closed = false) { for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) { this.clip(chart, pts[i], pts[(i + 1) % pts.length]); } }
  /** A panel laid in the skin: its outline, and nothing drawn later crosses it. */
  panel(chart, P) { this.line(chart, P, true); for (let i = 1; i + 1 < P.length; i++) this.cover(chart, [P[0], P[i], P[i + 1]]); }
  /** Fasteners along a polyline at `pitch`, set `inset` to its left. */
  dots(chart, pts, { pitch = 0.05, inset = 0, closed = false } = {}) {
    let carry = pitch / 2;
    for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      if (L < 1e-6) continue;
      const nx = (-dy / L) * inset, ny = (dx / L) * inset;
      let t = carry;
      for (; t < L; t += pitch) { const x = a[0] + (dx * t) / L + nx, y = a[1] + (dy * t) / L + ny; if (!this.covered(chart, x, y)) this.seg(chart, x, y, x, y, 1); }
      carry = t - L;
    }
  }
}

/** Saw-tooth line from (s, a) to (s, b) across the chart: teeth parallel to the 42° leading edge. */
const teeth = (s, a, b, pitch = 0.2) => {
  const n = Math.max(1, Math.round(Math.abs(b - a) / pitch)), amp = (FR.TOOTH_SLOPE * Math.abs(b - a)) / (2 * n), out = [];
  for (let i = 0; i <= 2 * n; i++) out.push([s + (i % 2 ? -amp : 0), lerp(a, b, i / (2 * n))]);
  return out;
};
const hexagon = (s0, s1, z0, z1) => { const zm = (z0 + z1) / 2, t = ((z1 - z0) / 2) * FR.TOOTH_SLOPE; return [[s0, zm], [s0 + t, z0], [s1 - t, z0], [s1, zm], [s1 - t, z1], [s0 + t, z1]]; };
/** Offset a closed polygon inward (any winding). */
const inset = (P, d) => {
  let A = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; });
  const s = A > 0 ? 1 : -1, n = P.length;
  const E = P.map((p, i) => { const q = P[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1; return { x: p[0] - (dy / L) * d * s, y: p[1] + (dx / L) * d * s, dx, dy }; });
  return P.map((_, i) => { const a = E[(i + n - 1) % n], b = E[i], D = a.dx * b.dy - a.dy * b.dx; if (Math.abs(D) < 1e-9) return [b.x, b.y]; const t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / D; return [a.x + a.dx * t, a.y + a.dy * t]; });
};

// planform outlines (s, z)
const wingS = (z, c) => FR.wingWarpS(FR.wingLE(z) + c * (FR.wingTEline(z) - FR.wingLE(z)), z);
const spanLine = (c, z0, z1, n = 8) => [...Array(n + 1).keys()].map((i) => { const z = lerp(z0, z1, i / n); return [wingS(z, c), z]; });
const stabOutline = () => { const S = FR.STAB; return [[FR.stabLE(S.rootZ), S.rootZ], [FR.stabLE(S.notchZ), S.notchZ], [FR.stabLE(S.tipZ), S.tipZ], [S.tipTE, S.tipZ], [S.vertexS, S.vertexZ], [FR.stabTE(S.rootZ), S.rootZ]]; };
const finPt = (c, e) => { const T = FR.FIN; return [T.span * e * Math.tan(T.sweep) + c * lerp(T.rootC, T.tipC, e) - FIN_X0, T.span * e]; };

function paintSeams(S, meshes) {
  const W = FR.WING, HF = FR.SURF.hinge, bZ = W.bodyZ;
  for (const m of meshes) edgesOf(m, S);
  // ------------------------------------------------ fuselage, from above
  const top = 'top', RS = FR.M(2.55);
  // panels that sit across the general seams come first: the tracking bands and markings, then the skins' own joints
  for (const [a, b, z0, z1] of [[7.4, 7.66, 0.34, 1.08], [9.08, 9.36, 0.36, 1.06]]) { const A = teeth(a, z0, z1, 0.105), B = teeth(b, z0, z1, 0.105); S.line(top, A); S.line(top, B); for (const z of [0, A.length - 1]) S.line(top, [A[z], B[z]]); for (let i = 0; i + 1 < A.length; i++) S.cover(top, [A[i], A[i + 1], B[i + 1], B[i]]); }
  const patchC = [[8.86, 0], [8.86, 0.36], [9.4, 0.17], [9.4, 0]];
  S.line(top, patchC); S.cover(top, patchC);
  S.line(top, hexagon(11.86, 12.3, -0.17, 0.17).filter((p) => p[1] >= 0)); S.cover(top, [[11.86, 0], [12.01, 0.17], [12.15, 0.17], [12.3, 0]]);
  S.panel(top, [[6.42, 1.3], [6.5, 1.2], [6.96, 1.36], [6.88, 1.46]]);
  S.line(top, teeth(RS, 0, FR.aW(RS) + 0.1, 0.13)); S.line('bot', teeth(RS, 0, FR.aW(RS) + 0.1, 0.13));
  S.line(top, teeth(5.98, 0, 0.62)); S.line(top, [[5.98, 0.62], [6.9, 0.66], [7.0, 0.74], [9.4, 0.78]]);
  S.line(top, teeth(8.2, 0, 1.5, 0.25)); S.line(top, teeth(11.7, 0, 1.5, 0.25)); S.line(top, teeth(12.95, 0, 0.8)); S.line(top, teeth(14.95, 0.16, 1.18, 0.17));
  for (const z of [0.3, 1.18]) { const L = [[10.55, z], [11.6, z]]; S.line(top, L); S.dots(top, L, { inset: 0.02 }); }
  S.line(top, [[12.3, 0], [12.3, 0.3], [14.0, 0.27], [14.0, 0]]); S.dots(top, [[12.3, 0.3], [14.0, 0.27]], { inset: 0.022 }); S.line(top, teeth(15.36, 0.17, 1.17, 0.2));
  S.line(top, [[10.4, 1.36], [11.9, 1.42], [12.75, 1.42]]);
  // the wing-to-body joint: a long seam just outboard of the ducts, notched where the panels change, fastened both sides
  const root = [[7.72, 1.72], [7.95, 1.56], [9.95, 1.64], [10.06, 1.76], [12.28, 1.84], [12.4, 1.94], [14.3, 2.02], [15.35, 2.05]];
  S.line(top, root); S.dots(top, root, { inset: 0.024 }); S.dots(top, root, { inset: -0.024 });
  for (const [s, h] of [ [8.05, 0.11], [6.6, 0.09]]) S.line(top, [[s - h, 0], [s, h], [s + h, 0]]);
  // fuel-tank access doors in the lower wing skin, one to a rib bay (hexagonal; count and size by eye)
  for (const z of [3.55, 4.15, 4.75, 5.3]) for (const c of [0.3, 0.55]) { const s = wingS(z, c), H = hexagon(s - 0.24, s + 0.24, z - 0.14, z + 0.14); S.line('bot', H, true); S.dots('bot', inset(H, 0.022), { pitch: 0.042, closed: true }); for (let i = 1; i < 5; i++) S.cover('bot', [H[0], H[i], H[i + 1]]); }
  // ------------------------------------------------ wing, both faces
  for (const f of ['top', 'bot']) {
    S.line(f, spanLine(HF.lef, FR.SURF.lef[0], FR.SURF.lef[1]));
    S.line(f, [[W.apex + FR.SURF.lef[0] * Math.tan(W.le), FR.SURF.lef[0]], [wingS(FR.SURF.lef[0], HF.lef), FR.SURF.lef[0]]]);
    S.line(f, [[FR.wingLE(FR.SURF.lef[1]), FR.SURF.lef[1]], [wingS(FR.SURF.lef[1], HF.lef), FR.SURF.lef[1]]]);
    S.line(f, spanLine(0.112, bZ + 0.05, 6.35)); S.dots(f, spanLine(0.112, bZ + 0.05, 6.35), { inset: 0.022 }); S.dots(f, spanLine(0.112, bZ + 0.05, 6.35), { inset: -0.022 });
    S.line(f, spanLine(HF.flaperon, FR.SURF.flaperon[0], FR.SURF.flaperon[1])); S.line(f, spanLine(HF.aileron, FR.SURF.aileron[0], FR.SURF.aileron[1]));
    S.line(f, spanLine(HF.flaperon - 0.045, bZ, 4.5)); S.dots(f, spanLine(HF.flaperon - 0.045, bZ, 4.5), { inset: 0.022 });
    S.line(f, spanLine(HF.aileron - 0.045, 4.5, 5.95)); S.dots(f, spanLine(HF.aileron - 0.045, 4.5, 5.95), { inset: 0.022 });
    for (const z of [FR.SURF.flaperon[0], 4.49]) S.line(f, [[wingS(z, HF.flaperon), z], [FR.wingTE(z), z]]);
    S.line(f, [[wingS(4.49, HF.aileron), 4.49], [wingS(4.49, HF.flaperon), 4.49]]); S.line(f, [[wingS(5.86, HF.aileron), 5.86], [FR.wingTE(5.86), 5.86]]);
    // tip: the edge treatment's inner border, parallel to the clipped edge
    S.line(f, [[wingS(6.35, 0.112), 6.35], [wingS(6.42, 0.55), 6.42], [wingS(5.95, HF.aileron - 0.045), 5.95]]);
    // fasteners that hold the skins to the spars and ribs, faint under the coating
    for (const c of [0.23, 0.36, 0.49, 0.62]) S.dots(f, spanLine(c, bZ + 0.1, 6.2), { pitch: 0.06 });
    for (const z of [2.65, 3.25, 3.85, 4.45, 5.05, 5.55]) S.dots(f, [[wingS(z, 0.13), z], [wingS(z, z > 4.5 ? 0.72 : 0.79), z]], { pitch: 0.06 });
  }
  { const c = [wingS(5.35, 0.42), 5.35], r = 0.13; S.line(top, [[c[0] - r, c[1]], [c[0], c[1] - r], [c[0] + r, c[1]], [c[0], c[1] + r]], true); }
  // ------------------------------------------------ tails
  for (const f of ['top', 'bot']) { const o = stabOutline(), b = inset(o, 0.34); S.line(f, b, true); S.dots(f, inset(o, 0.365), { closed: true, pitch: 0.055 }); S.line(f, [b[0], [b[0][0] + 1.0, b[0][1]]]); }
  const F = 'fin', T = FR.FIN;
  S.line(F, [finPt(0.72, 0), finPt(0.72, 1)]); S.line(F, [finPt(0.72, 0.06), finPt(1, 0.06)]); S.line(F, [finPt(0.72, 0.66), finPt(1, 0.66)]);
  S.line(F, [finPt(0.675, 0.03), finPt(0.665, 0.9)]); S.dots(F, [finPt(0.675, 0.03), finPt(0.665, 0.9)], { inset: 0.022 }); S.dots(F, [finPt(0.675, 0.03), finPt(0.665, 0.9)], { inset: -0.022 });
  S.line(F, [finPt(0.13, 0), finPt(0.17, 0.9)]); S.dots(F, [finPt(0.13, 0), finPt(0.17, 0.9)], { inset: -0.022 });
  S.line(F, [finPt(0, 0.9), finPt(0.72, 0.9), finPt(1, 0.86)]); S.line(F, [finPt(0.0, 0.035), finPt(0.72, 0.035)]);
  S.dots(F, [finPt(0.02, 0.055), finPt(0.7, 0.055)]); for (const e of [0.33, 0.62]) S.dots(F, [finPt(0.16, e), finPt(0.66, e)], { pitch: 0.06 }); S.dots(F, [finPt(0.4, 0.06), finPt(0.41, 0.88)], { pitch: 0.06 });
  void T;
  // ------------------------------------------------ belly
  for (const [s, a, b] of [[6.2, 0, 0.9], [12.92, 0.2, 1.3], [14.93, 0.2, 1.3], [11.0, 0, 0.9]]) S.line('bot', teeth(s, a, b));
  for (const z of [0.16, 1.24]) { S.line('bot', [[11.0, z], [14.9, z]]); S.dots('bot', [[11.0, z], [14.9, z]], { inset: 0.022 }); }
  S.line('bot', [[6.25, 1.02], [6.8, 1.02]]); for (const z of [0.35, 0.7]) S.line('bot', [[5.4, z], [6.2, z]]);
  // ------------------------------------------------ sides
  const Y = (y) => y - SIDE_Y0;
  for (const s of [3.4, 4.2, 5.0]) S.line('side', teeth(s, Y(-0.55), Y(-0.02), 0.13));
  for (const s of [6.55, 10.52, 12.6, 14.0, 15.0]) S.line('side', teeth(s, Y(-1.0), Y(0.0), 0.2));
  S.line('side', [[6.6, Y(-0.18)], [10.5, Y(-0.2)]]); S.dots('side', [[6.6, Y(-0.18)], [10.5, Y(-0.2)]], { inset: 0.022 });
  S.line('side', [[12.6, Y(-0.3)], [15, Y(-0.3)]]); S.dots('side', [[12.6, Y(-0.3)], [15, Y(-0.3)]], { inset: 0.022 });
}

/** Seams the model already has: the outline of every door and panel, and the open edges of the fuselage skins. */
function edgesOf(m, S) {
  const g = m.geometry, B = g.attributes.aBody, I = g.index, n = I ? I.count : B.count, at = (k) => (I ? I.getX(k) : k);
  if (m.material.userData.fin || m.userData.noSeams) return;
  const door = !!m.material.polygonOffset, id = new Map(), key = (i) => { const k = `${Math.round(B.getX(i) * 2500)},${Math.round(B.getY(i) * 2500)},${Math.round(B.getZ(i) * 2500)}`; let v = id.get(k); if (v === undefined) id.set(k, (v = id.size)); return v; };
  if (!door && g.attributes.chord) return;            // the wing's and tails' seams are drawn from their planform
  const P = [], E = new Map(), F = [], up = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  for (let k = 0; k < n; k += 3) {
    const i = [at(k), at(k + 1), at(k + 2)], q = i.map(key);
    if (q[0] === q[1] || q[1] === q[2] || q[0] === q[2]) continue;
    a.fromBufferAttribute(B, i[0]); b.fromBufferAttribute(B, i[1]); c.fromBufferAttribute(B, i[2]);
    const N = u.subVectors(b, a).cross(v.subVectors(c, a)).normalize().clone();
    q.forEach((x, j) => { P[x] ||= [B.getX(i[j]), B.getY(i[j]), B.getZ(i[j])]; });
    for (let j = 0; j < 3; j++) { const x = q[j], y = q[(j + 1) % 3], kk = x < y ? x * 1e6 + y : y * 1e6 + x; const e = E.get(kk); if (e) { e.n.push(N); e.f.push(F.length); } else E.set(kk, { x, y, n: [N], f: [F.length] }); }
    up.push(F.length); F.push({ N, area: a.distanceTo(b) * 0.5 * c.distanceTo(a) * Math.sin(b.clone().sub(a).angleTo(c.clone().sub(a))), q });
  }
  // A door is a thin slab: only the outline of its outer face is a seam. Faces are grouped across smooth edges; the edge
  // walls (groups a few centimetres wide) and the inner face (which looks into the jet) draw nothing.
  const root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, skip = new Set();
  if (door) {
    for (const e of E.values()) if (e.n.length === 2 && e.n[0].dot(e.n[1]) > 0.75) up[root(e.f[0])] = root(e.f[1]);
    const G = new Map();
    F.forEach((f, i) => { const r = root(i); let o = G.get(r); if (!o) G.set(r, o = { area: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], n: new THREE.Vector3() }); o.area += f.area; o.n.addScaledVector(f.N, f.area); for (const k of f.q) for (let d = 0; d < 3; d++) { o.lo[d] = Math.min(o.lo[d], P[k][d]); o.hi[d] = Math.max(o.hi[d], P[k][d]); } });
    for (const [r, o] of G) {
      const s = FR.SN - (o.lo[0] + o.hi[0]) / 2, y = (o.lo[1] + o.hi[1]) / 2, z = Math.abs(o.lo[2] + o.hi[2]) / 2, long = Math.hypot(o.hi[0] - o.lo[0], o.hi[1] - o.lo[1], o.hi[2] - o.lo[2]);
      const mid = z > 2.3 ? FR.wingY(z) : (FR.topAt(s, z) + FR.bottomAt(s, z)) / 2, flat = Math.abs(o.n.y) > Math.abs(o.n.z);
      if (o.area / long < 0.045 || (flat && o.n.y * (y - mid) < 0)) skip.add(r);
    }
  }
  if (door) F.forEach((f, i) => {
    if (skip.has(root(i))) return;
    const T = f.q.map((k) => P[k]), N = f.N, my = (T[0][1] + T[1][1] + T[2][1]) / 3, mz = T[0][2] + T[1][2] + T[2][2];
    if (Math.abs(N.z) > Math.abs(N.y)) { if (N.z * mz > 0) S.cover('side', T.map((p) => [FR.SN - p[0], p[1] - SIDE_Y0])); }
    else if (Math.abs(N.y) > 0.3 && (N.y > 0 ? my > -0.25 : my < 0.2)) S.cover(N.y > 0 ? 'top' : 'bot', T.map((p) => [FR.SN - p[0], Math.abs(p[2])]));
  });
  for (const e of E.values()) {
    if (e.n.length > 1 && (!door || e.n[0].dot(e.n[1]) > 0.75)) continue;
    const p = P[e.x], q = P[e.y];
    if (!door && Math.abs(p[0] - q[0]) < 1e-4) continue;     // station joints between skins are drawn as saw-tooth lines
    for (let h = 0; h < e.n.length; h++) {
      const N = e.n[h]; if (door && skip.has(root(e.f[h]))) continue;
      const my = (p[1] + q[1]) / 2, mz = (p[2] + q[2]) / 2;
      if (Math.abs(N.z) > Math.abs(N.y)) { if (N.z * mz > 0) S.seg('side', FR.SN - p[0], p[1] - SIDE_Y0, FR.SN - q[0], q[1] - SIDE_Y0); }
      else if (Math.abs(N.y) > 0.3 && (N.y > 0 ? my > -0.25 : my < 0.2)) S.seg(N.y > 0 ? 'top' : 'bot', FR.SN - p[0], Math.abs(p[2]), FR.SN - q[0], Math.abs(q[2]));
    }
  }
}

function paintTone(size) {
  const mk = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
  const metric = (c, chart) => { const x = c.getContext('2d'), k = c.width / SPAN; x.setTransform(k, 0, 0, k, 0, CHART[chart] * k); return x; };
  const poly = (x, P) => { x.beginPath(); P.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.fill(); };
  const blob = (x, P) => { x.beginPath(); const n = P.length, mid = (i) => [(P[i % n][0] + P[(i + 1) % n][0]) / 2, (P[i % n][1] + P[(i + 1) % n][1]) / 2]; x.moveTo(...mid(0)); for (let i = 1; i <= n; i++) x.quadraticCurveTo(P[i % n][0], P[i % n][1], ...mid(i)); x.fill(); };
  // ---- camouflage: painted small, so enlarging it gives the sprayed edge its few centimetres of softness
  const camo = mk(512), cx = camo.getContext('2d'); cx.fillStyle = '#000'; cx.fillRect(0, 0, 512, 512);
  let x = metric(camo, 'top'); x.fillStyle = '#fff';
  const w = (z, c) => [wingS(z, c), z];
  blob(x, [w(2.5, 0.42), w(2.75, 0.24), w(3.3, 0.12), w(4.2, 0.13), w(5.2, 0.11), w(6.35, 0.1), w(6.6, 0.42), w(6.1, 0.8), w(5.2, 0.8), w(4.6, 0.72), w(4.1, 0.8), w(3.5, 0.66), w(3.1, 0.52), w(2.7, 0.6)]);
  blob(x, [[11.2, 1.3], [12.0, 0.9], [13.0, 0.8], [14.2, 1.1], [14.6, 1.9], [13.8, 2.5], [12.7, 2.2], [11.9, 2.3], [11.2, 1.9]]);
  blob(x, [[6.0, 0.9], [6.9, 0.5], [8.0, 0.72], [9.0, 0.5], [9.9, 1.0], [10.1, 1.7], [9.2, 2.1], [8.4, 1.75], [7.3, 1.75], [6.5, 1.4]]);
  blob(x, [[4.9, -0.7], [6.6, -0.7], [7.3, 0.0], [6.7, 0.5], [6.0, 0.85], [5.4, 0.9], [4.8, 0.7], [4.4, 0.4]]);
  blob(x, [[10.9, -0.6], [12.6, -0.6], [13.2, 0.1], [12.4, 0.55], [11.5, 0.4], [10.7, 0.6], [10.5, 0.1]]);
  blob(x, [[15.5, 2.4], [16.3, 2.15], [17.0, 2.35], [17.7, 2.2], [18.3, 2.7], [18.1, 3.3], [17.9, 4.1], [17.3, 3.95], [16.8, 3.6], [16.3, 3.2]]);
  x = metric(camo, 'fin'); x.fillStyle = '#fff';
  const f = (c, e) => finPt(c, e);
  blob(x, [f(0.24, 0.08), f(0.42, 0.05), f(0.6, 0.12), f(0.6, 0.3), f(0.52, 0.42), f(0.56, 0.6), f(0.4, 0.7), f(0.28, 0.56), f(0.32, 0.36), f(0.2, 0.24)]);
  // (shrunk, then doubled step by step: the outline comes back with an even, soft edge some 12 cm wide, as sprayed)
  let soft = mk(128); { const q = soft.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(camo, 0, 0, 128, 128); }
  for (let n = 256; n <= 1024; n *= 2) { const c = mk(n), q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(soft, 0, 0, n, n); soft = c; }
  // ---- bands, patches
  const band = mk(size), bx = band.getContext('2d'); bx.fillStyle = '#808080'; bx.fillRect(0, 0, size, size);
  const g = (v) => { const h = Math.round(v * 255); return `rgb(${h},${h},${h})`; };
  const ring = (c, chart, O, d, v) => { const q = metric(c, chart), P = inset(O, d); q.fillStyle = g(v); q.beginPath(); for (const L of [O, P]) { L.forEach((p, i) => (i ? q.lineTo(p[0], p[1]) : q.moveTo(p[0], p[1]))); q.closePath(); } q.fill('evenodd'); };
  for (const c of ['top', 'bot']) {
    const q = metric(band, c), HF = FR.SURF.hinge;
    // edge treatments: the leading-edge flap and the strip behind it, the clipped tip, the trailing edges
    q.fillStyle = g(0.72); poly(q, [...spanLine(-0.01, 2.2, 6.78), ...spanLine(HF.lef, 2.2, 6.78).reverse()]);
    q.fillStyle = g(0.82); poly(q, [...spanLine(HF.lef, 2.25, 6.35), ...spanLine(0.112, 2.25, 6.35).reverse()]);
    q.fillStyle = g(0.70); poly(q, [w(6.35, 0.112), w(6.42, 0.55), w(5.95, HF.aileron - 0.045), [FR.wingTE(5.95) + 0.03, 5.95], [FR.wingTE(6.8) + 0.03, 6.82], [FR.wingLE(6.8), 6.82]]);
    q.fillStyle = g(0.66); poly(q, [w(4.52, 0.9), w(5.84, 0.93), [FR.wingTE(5.84) + 0.03, 5.84], [FR.wingTE(4.52) + 0.03, 4.52]]); poly(q, [w(2.25, 0.945), w(4.47, 0.92), [FR.wingTE(4.47) + 0.03, 4.47], [FR.wingTE(2.25) + 0.03, 2.25]]);
    ring(band, c, stabOutline(), 0.34, 0.72);
    // sealant over the radome joint
    q.fillStyle = g(0.8); const RS = FR.M(2.55), t = teeth(RS, 0, 1.0, 0.13); poly(q, [...t.map(([s, z]) => [s - 0.045, z]), ...t.map(([s, z]) => [s + 0.045, z]).reverse()]);
    q.fillStyle = g(0.44); poly(q, [[0, 0], ...t.map(([s, z]) => [s - 0.045, z]), [0, 1.0]]);
  }
  let q = metric(band, 'top');
  q.fillStyle = g(0.72);
  for (const [a, b, z0, z1] of [[7.4, 7.66, 0.34, 1.08], [9.08, 9.36, 0.36, 1.06]]) poly(q, [...teeth(a, z0, z1, 0.105), ...teeth(b, z0, z1, 0.105).reverse()]);
  poly(q, [[10.38, 0], [10.72, 0.3], [10.72, 0]]);
  poly(q, [[8.86, 0], [8.86, 0.36], [9.4, 0.17], [9.4, 0]]);            // guide marking ahead of the refuelling receptacle
  q.fillStyle = g(0.72); poly(q, [[12.3, 0], [12.3, 0.3], [14.0, 0.27], [14.0, 0]]);
  // the canopy frame's painted band
  q.fillStyle = g(0.72); poly(q, FR.sillLoop(0.068).filter((p) => p[1] >= 0));
  q = metric(band, 'fin'); q.fillStyle = g(0.70); poly(q, [f(0, 0), f(0.13, 0), f(0.17, 0.9), f(0, 0.9)]); q.fillStyle = g(0.40); poly(q, [f(0, 0.9), f(0.72, 0.9), f(1, 0.86), f(1, 1.01), f(0, 1.01)]);
  q.fillStyle = g(0.66); poly(q, [f(0.9, 0.06), f(0.86, 0.66), f(1.02, 0.66), f(1.02, 0.06)]); poly(q, [f(0.665, 0.03), f(0.655, 0.9), f(0.72, 0.9), f(0.72, 0.03)]);
  const pat = mk(size), px = pat.getContext('2d'); px.fillStyle = '#808080'; px.fillRect(0, 0, size, size);
  q = metric(pat, 'top');
  q.fillStyle = g(0.04); poly(q, [[6.47, 1.3], [6.52, 1.235], [6.91, 1.37], [6.86, 1.43]]);
  poly(q, [[8.87, 0.24], [8.87, 0.345], [9.39, 0.165], [9.39, 0.12]]); for (const s of [8.95, 9.1, 9.24]) poly(q, [[s, -0.01], [s, 0.055], [s + 0.045, 0.055], [s + 0.045, -0.01]]);
  poly(q, hexagon(11.86, 12.3, -0.17, 0.17));                        // cooling-air exit on the spine
  // unpainted titanium behind the aft deck's saw-tooth joint, straw-coloured by the heat
  q.fillStyle = g(0.86); poly(q, [[15.0, 0.165], [15.0, 1.17], ...teeth(15.36, 0.17, 1.17, 0.2).reverse()]);
  q.fillStyle = g(0.9); poly(q, [[8.05 - 0.09, 0], [8.05, 0.09], [8.14, 0]]);
  // ---- pack the three into one texture's channels
  const out = mk(size), ox = out.getContext('2d');
  ox.globalCompositeOperation = 'lighter'; ox.imageSmoothingQuality = 'high';
  for (const [c, col] of [[soft, '#f00'], [band, '#0f0'], [pat, '#00f']]) {
    const t = mk(size), tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high';
    tx.drawImage(c, 0, 0, size, size); tx.globalCompositeOperation = 'multiply'; tx.fillStyle = col; tx.fillRect(0, 0, size, size);
    ox.drawImage(t, 0, 0);
  }
  return out;
}

/**
 * Give every skin mesh its place on the jet (aBody: position in the assembled body frame, or in the fin's own frame) and
 * paint the atlas. Called once the model is built, before anything has moved.
 */
export function applyFinish(attitude, parts) {
  attitude.updateMatrixWorld(true);
  const inv = attitude.matrixWorld.clone().invert(), M = new THREE.Matrix4(), v = new THREE.Vector3(), done = new Set(), meshes = [];
  for (const part of parts) part.traverse((o) => {
    if (!o.isMesh || !o.material?.userData?.raptor) return;
    if (done.has(o.geometry)) o.geometry = o.geometry.clone();
    done.add(o.geometry);
    if (o.material.userData.fin) M.copy(part.matrixWorld).invert().multiply(o.matrixWorld); else M.multiplyMatrices(inv, o.matrixWorld);
    const P = o.geometry.attributes.position, A = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(A, i * 3);
    o.geometry.setAttribute('aBody', new THREE.BufferAttribute(A, 3));
    meshes.push(o);
  });
  if (typeof window === 'undefined' || typeof document === 'undefined' || U.rapOn.value) return meshes;
  const fine = textureDetail() >= 2, size = fine ? 8192 : 4096;
  const S = new Seams(size);
  paintSeams(S, meshes);
  const mip = (t, colour) => { t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 16; t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; void colour; return t; };
  U.rapSeam.value = mip(new THREE.DataTexture(S.px, size, size, THREE.RGFormat, THREE.UnsignedByteType));
  U.rapTone.value = mip(new THREE.CanvasTexture(paintTone(size / 2)));
  U.rapMicro.value = microDetail('paint');
  U.rapSize.value = size;
  U.rapOn.value = 1;
  return meshes;
}
