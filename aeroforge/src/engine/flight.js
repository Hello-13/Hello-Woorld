// The camera's flight while the exploded view plays: one planned move from where the camera is to where it will end,
// instead of re-fitting the frame to the parts on every step (whichever part is outermost changes as they go, and each
// change kicked the picture).

const clamp01 = (x) => Math.min(1, Math.max(0, x));
/** Quintic ease: speed and acceleration are zero at both ends. */
export const smoother = (x) => { const t = clamp01(x); return t * t * t * (t * (t * 6 - 15) + 10); };

/** The sequence's clock: an even pace that runs up and down over the first and last `r` of the time. */
export function clock(p, r = 0.12) {
  const t = clamp01(p), v = 1 / (1 - r);
  const ramp = (q) => { const u = q / r; return v * r * (u * u * u - (u * u * u * u) / 2); };       // ∫ smoothstep
  return t < r ? ramp(t) : t > 1 - r ? 1 - ramp(1 - t) : v * (t - r / 2);
}

/** Least distance from `target`, looking back along unit `dir`, that keeps every corner of the boxes in frame. */
export function reach(boxes, target, dir, tanH, tanV) {
  const h = Math.hypot(dir.x, dir.z) || 1e-6, rx = dir.z / h, rz = -dir.x / h;                      // right = up × dir
  const ux = dir.y * rz, uy = dir.z * rx - dir.x * rz, uz = -dir.y * rx;                             // up = dir × right
  let d = 0;
  for (const { min, max } of boxes) for (let i = 0; i < 8; i++) {
    const x = (i & 1 ? max.x : min.x) - target.x, y = (i & 2 ? max.y : min.y) - target.y, z = (i & 4 ? max.z : min.z) - target.z;
    d = Math.max(d, x * dir.x + y * dir.y + z * dir.z + Math.max(Math.abs(x * rx + z * rz) / tanH, Math.abs(x * ux + y * uy + z * uz) / tanV));
  }
  return d;
}

const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) });

/**
 * from / to: { target, az, el, dist } — target {x, y, z}, azimuth atan2(x, z) and elevation of the view direction.
 * `lead` (0 … 0.6): the part of the time by which the re-centring and zoom finish early (opening) or start late (closing).
 * Returns pose(p) for p in 0 … 1.
 */
export function planFlight(from, to, { opening = true, lead = 0 } = {}) {
  let da = to.az - from.az; da = Math.atan2(Math.sin(da), Math.cos(da));
  const w = 1 - lead;
  return (p) => {
    const e = smoother(p), z = smoother(opening ? p / w : (p - lead) / w);
    const az = from.az + da * e, el = lerp(from.el, to.el, e), c = Math.cos(el);
    return { target: lerp3(from.target, to.target, z), dist: from.dist * (to.dist / from.dist) ** z, dir: { x: Math.sin(az) * c, y: Math.sin(el), z: Math.cos(az) * c }, az, el, ease: z };
  };
}

/** The gentlest flight that keeps the parts in frame all the way: the smallest lead that does. boxesAt(p) → boxes. */
export function planClear(from, to, opening, boxesAt, tanH, tanV, slack = 1.05) {
  const at = [...Array(13).keys()].map((i) => (i + 1) / 14).map((p) => [p, boxesAt(p)]);
  let best = null, least = Infinity;
  for (const lead of [0, 0.1, 0.2, 0.3, 0.4, 0.5]) {
    const pose = planFlight(from, to, { opening, lead });
    let over = 0;
    for (const [p, b] of at) { const q = pose(p); over = Math.max(over, reach(b, q.target, q.dir, tanH, tanV) / q.dist); }
    if (over <= slack) return pose;
    if (over < least - 0.01) { least = over; best = pose; }
  }
  return best;
}
