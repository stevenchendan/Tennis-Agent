// Regression conditions for the supplied animation only. These tolerances
// describe timing and geometry of this rendering, not norms for students.
import assert from "node:assert/strict";
import { load, root } from "./load-tennis-source.mjs";
const { stages } = load(root + "src/serve-screen/assessment");
const { sample, ballAt, contact, duration } = load(root + "src/serve-screen/scene");
const dt = 0.02;
const [start, release, loadTime, drop, drive, hit, follow, finish] = stages.map((s) => s.time);
const frames = Array.from({ length: Math.round(duration / dt) + 1 }, (_, i) => i * dt);
assert(stages.every((s, i) => !i || s.time > stages[i - 1].time));
assert.equal(hit, contact);
assert.equal(finish, duration);
const bend = (t, i, j, k) => {
  const a = sample(t).joints;
  return 180 - (a[i].sub(a[j]).angleTo(a[k].sub(a[j])) * 180) / Math.PI;
};
const frontKnee = (t) => bend(t, 10, 11, 12),
  backKnee = (t) => bend(t, 13, 14, 15),
  elbow = (t) => bend(t, 7, 8, 9);
const peak = (fn, lo, hi) => frames.filter((t) => lo <= t && t <= hi).reduce((t, x) => (fn(x) > fn(t) ? x : t));
const shoulderSlope = (t) => sample(t).joints[7].y - sample(t).joints[4].y;
const directed = (t, i, j) => {
  const a = sample(t).joints;
  const v = a[j].sub(a[i]);
  return Math.atan2(v.z, v.x);
};
const hip = (t) => directed(t, 10, 13),
  shoulder = (t) => directed(t, 4, 7);
const speed = (t) => sample(t + dt).racket.distanceTo(sample(t - dt).racket) / (2 * dt);
assert(ballAt(release).y > ballAt(start).y);
const apex = peak((t) => ballAt(t).y, release, hit);
assert(release < apex && apex < hit && ballAt(apex).y > ballAt(hit).y);
const bent = peak(frontKnee, release, drop);
assert(Math.abs(bent - loadTime) <= 4 * dt);
assert(frontKnee(loadTime) > frontKnee(drop) && frontKnee(drop) > frontKnee(hit));
assert(backKnee(loadTime) > backKnee(drop) && backKnee(drop) > backKnee(hit));
assert(sample(hit).joints[0].y > sample(loadTime).joints[0].y);
assert(hip(loadTime) > hip(hit) && shoulder(loadTime) > shoulder(hit));
assert(shoulderSlope(loadTime) < 0 && shoulderSlope(hit) > 0);
const low = peak((t) => -sample(t).tip.y, loadTime, drive);
assert(Math.abs(low - drop) < dt * 1.5 && sample(drop).tip.y < sample(drop).joints[9].y);
assert(elbow(drop) > elbow(drive) && elbow(drive) > elbow(hit));
assert(speed(drop) < speed(drive) && speed(drive) < speed(hit) && speed(hit) > speed(follow));
assert(sample(hit).racket.distanceTo(ballAt(hit)) < 0.001);
assert(Math.abs(peak((t) => sample(t).racket.y, drop, follow) - hit) < dt * 1.5);
assert(sample(follow).tip.y < sample(hit).tip.y);
assert(frontKnee(finish) > frontKnee(1.46));
assert(sample(finish).joints[12].z < -0.09 && sample(finish).joints[12].y < sample(finish).joints[15].y);
// The visible exit is truncated. Extrapolate only to test the intended direction.
const exit = Array.from({ length: 1000 }, (_, i) => ballAt(hit + i / 1000));
const net = exit.find((v) => v.z <= -11.975),
  bounce = exit.find((v) => v.y <= 0.033);
assert(net && net.y > 0.914 + 0.033);
assert(bounce && bounce.x < -1.5 && bounce.x > -5.615 && bounce.z < -11.975 && bounce.z > -18.375);
console.log({
  bent,
  apex,
  low,
  hit,
  contactAnkleHeight: sample(hit).joints[12].y,
  finishKnee: frontKnee(finish),
  net,
  bounce,
});
console.log("Kinematic consistency checks passed for this particular rendered clip.");
