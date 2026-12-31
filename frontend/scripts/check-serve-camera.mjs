import { load, root } from "./load-tennis-source.mjs";
import assert from "node:assert/strict";
const { stages, colors, grades } = load(root + "src/serve-screen/assessment");
const { createScene, recommended, sample, ballAt, contact } = load(root + "src/serve-screen/scene");
// Capture the 2D annotations in the real fallback renderer without a GPU.
const marks = [],
  labels = [];
const ctx = new Proxy(
  {
    arc: (x, y, r) => marks.push({ x, y, r }),
    roundRect: (x, y, w, h) => labels.push({ x, y, w, h }),
    measureText: (t) => ({ width: 13 * t.length }),
  },
  { get: (o, k) => o[k] ?? (() => {}) },
);
const surface = {
  clientWidth: 364,
  clientHeight: 354,
  getContext: (kind) => (kind === "2d" ? ctx : undefined),
  toDataURL: () => "",
};
globalThis.document = { createElement: () => surface };
globalThis.window = { devicePixelRatio: 2 };
const scene = await createScene(surface, surface);
let checked = 0,
  markers = 0,
  labelsOff = 0,
  centerError = 0;
const clips = new Set(),
  covered = new Set(),
  headBlocked = new Set(),
  racketBlocked = new Set();
const near = (p, b, m = 0) => p.x >= b.x - m && p.x <= b.x + b.w + m && p.y >= b.y - m && p.y <= b.y + b.h + m;
for (const [w, h, mobile] of [
  [299, 310, true],
  [299, 354, true],
  [340, 400, true],
  [350, 340, true],
  [365, 354, true],
  [402, 385, true],
  [432, 412, false],
  [500, 420, false],
  [835, 470, false],
]) {
  const controls =
    w <= 585
      ? { x: 0, y: -43, w, h: 38 }
      : mobile
        ? { x: w - 170, y: 10, w: 160, h: 35 }
        : { x: w - 228, y: 18, w: 208, h: 38 };
  surface.clientWidth = w;
  surface.clientHeight = h;
  // At the lowest drag angle, the far side of the court must still
  // project above the near side, even when the centre follows a foot.
  for (const time of [0, stages.at(-1).time]) {
    for (const target of [12, 15]) {
      scene.draw({
        time, target, label: "", trace: false, left: false, playing: false,
        yaw: 0, pitch: -0.06, close: true,
      });
      const ground = sample(time).joints[target].setY(0);
      const nearY = scene.project(ground)[1];
      ground.z -= 2;
      assert(scene.project(ground)[1] < nearY, "Footwork camera below court at " + w + "×" + h);
    }
  }
  for (const left of [false, true]) {
    for (let i = 0; i <= 170; i++) {
      const time = i / 100;
      scene.draw({
        time,
        left,
        label: "",
        target: 0,
        trace: false,
        playing: false,
        yaw: Math.PI / 2,
        pitch: 0.115,
      });
      const [x, y] = scene.project(sample(time).tip);
      assert(Math.min(x, w - x, y, h - y) >= 6, `Racket clipped at ${time}s, ${w}×${h}, left=${left}`);
    }
  }
  for (let s = 0; s < 8; s++) {
    const stage = stages[s];
    for (let k = 0; k < stage.checks.length; k++) {
      const item = stage.checks[k];
      for (const yaw of [recommended[s], Math.PI, Math.PI / 2, 0]) {
        let before;
        for (const left of [false, true]) {
          marks.length = 0;
          labels.length = 0;
          const view = {
            time: stage.time,
            left,
            label: item.label,
            target: item.target,
            trace: true,
            playing: false,
            yaw,
            pitch: 0.115,
          };
          const checks = stage.checks.map((item, i) => ({ target: item.target, grade: grades[i % 3] }));
          const dots = scene.draw({ ...view, selected: k, checks });
          const { joints: j, tip, racket } = sample(stage.time);
          const proj = (p) => {
            const [x, y] = scene.project(p);
            return { x, y };
          };
          const key = [w, left ? "L" : "R", s + 1, k + 1, yaw === recommended[s] ? "default" : yaw].join("/");
          if (!labels.length) {
            clips.add(key + " / no pin");
            continue;
          }
          const pin = marks.find((p) => p.r === 13),
            label = labels[0];
          assert.equal(dots.length, checks.length - 1, key);
          for (const dot of dots) {
            assert(dot.index !== k && dot.color === colors[dot.index % 3], key);
            assert(
              !dots.some(
                (other) => other !== dot && Math.abs(other.x - dot.x) < 34 && Math.abs(other.y - dot.y) < 34,
              ),
              key,
            );
            assert(!near(dot, label, 12), key);
            markers++;
          }
          if (left)
            centerError = Math.max(centerError, Math.abs(before.x + pin.x - w), Math.abs(before.y - pin.y));
          before = pin;
          if (label.x < 0 || label.x + label.w > w || label.y < 0 || label.y + label.h > h) labelsOff++;
          const isDefault = yaw === recommended[s];
          if (isDefault) {
            const head = proj(j[3].clone().lerp(j[2], -0.85));
            if (near(head, label, 6)) headBlocked.add(key);
            if (near(proj(racket), label, 5)) racketBlocked.add(key);
            for (const [name, p] of [
              ["head", head],
              ["wrist", proj(j[9])],
              ["tip", proj(tip)],
              ["racket", proj(racket)],
              ...(view.time <= contact ? [["ball", proj(ballAt(view.time))]] : []),
            ]) {
              if (p.x < 0 || p.x > w || p.y < 0 || p.y > h) clips.add([w, s + 1, name].join("-"));
              if (near(p, controls, 1)) covered.add([w, left, s + 1, name].join("-"));
            }
          }
          marks.length = labels.length = 0;
          scene.draw({ ...view, close: true });
          const detail = labels[0];
          const point = marks.at(-1);
          assert(detail && point && point.r === 13, key);
          assert(!near(point, detail, 13) && !near(point, controls, 13), key);
          if (view.time <= contact) assert(!near(proj(ballAt(view.time)), detail, 6), key);
          if (isDefault) {
            assert(!near(proj(j[3].clone().lerp(j[2], -0.85)), detail, 16), key);
            assert(!near(proj(racket), detail, 5), key);
          }
          assert(detail.x >= 0 && detail.y >= 0 && detail.x + detail.w <= w && detail.y + detail.h <= h, key);
          checked++;
        }
      }
    }
  }
}
console.log({
  checked,
  markers,
  labelsOff,
  centerError,
  clips: [...clips].slice(0, 20),
  covered: [...covered],
  heads: [...headBlocked],
  rackets: [...racketBlocked],
});
assert(
  centerError < 1e-6 &&
    labelsOff === 0 &&
    covered.size === 0 &&
    clips.size === 0 &&
    headBlocked.size === 0 &&
    racketBlocked.size === 0,
);
