// The camera's flight during the exploded view (src/engine/flight.js): one smooth move, with every part in frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { smoother, clock, reach, planFlight, planClear } from '../src/engine/flight.js';

const B = (x, y, z, r) => ({ min: { x: x - r, y: y - r, z: z - r }, max: { x: x + r, y: y + r, z: z + r } });
const from = { target: { x: 0, y: 1.5, z: 0 }, az: 0.8, el: 0.3, dist: 22 }, to = { target: { x: 0.1, y: 4.1, z: -0.8 }, az: 0.46, el: 0.39, dist: 21 };

test('the clock runs from 0 to 1, never backwards, and starts and stops at rest', () => {
  assert.equal(clock(0), 0); assert.ok(Math.abs(clock(1) - 1) < 1e-12);
  let last = 0, v0 = 0;
  for (let i = 1; i <= 1000; i++) { const x = clock(i / 1000), v = x - last; assert.ok(v >= 0); assert.ok(Math.abs(v - v0) < 3e-5, `the pace jumps at ${i / 1000}`); last = x; v0 = v; }
  assert.ok(clock(0.001) < 1e-6 && 1 - clock(0.999) < 1e-6);
});

test('the flight joins its two views without a kick, whichever way it goes', () => {
  for (const opening of [true, false]) for (const lead of [0, 0.3, 0.5]) {
    const pose = planFlight(from, to, { opening, lead }), at = (p) => { const q = pose(p); return [q.target.x + q.dir.x * q.dist, q.target.y + q.dir.y * q.dist, q.target.z + q.dir.z * q.dist]; };
    const a = pose(0), b = pose(1);
    assert.ok(Math.abs(a.dist - from.dist) < 1e-9 && Math.abs(b.dist - to.dist) < 1e-9 && Math.abs(a.az - from.az) < 1e-9 && Math.abs(b.az - to.az) < 1e-9);
    const n = 420, P = [...Array(n + 1).keys()].map((i) => at(i / n));
    for (let i = 1; i < n; i++) { const k = Math.hypot(...[0, 1, 2].map((c) => P[i + 1][c] - 2 * P[i][c] + P[i - 1][c])); assert.ok(k < 0.003, `a kick of ${k.toFixed(4)} m per frame² at ${i / n}`); }
  }
});

test('the short way round is taken across the ±180° seam', () => {
  const pose = planFlight({ ...from, az: 3.0 }, { ...to, az: -3.0 });
  assert.ok(Math.abs(pose(1).az - 3.0) < 0.3);
});

test('parts that run ahead of the camera stay in frame', () => {
  const T = 0.4, far = { ...to, dist: 40 }, boxes = (p) => { const k = smoother(Math.min(1, p * 1.7)); return [B(0, 1.5, 0, 1), B(13 * k, 1.5 + 2 * k, 0, 0.5), B(-13 * k, 1.5, 0, 0.5)]; };
  const pose = planClear(from, far, true, boxes, T, T);
  for (let i = 0; i <= 40; i++) { const q = pose(i / 40); assert.ok(reach(boxes(i / 40), q.target, q.dir, T, T) <= q.dist * 1.08, `out of frame at ${i / 40}`); }
});
