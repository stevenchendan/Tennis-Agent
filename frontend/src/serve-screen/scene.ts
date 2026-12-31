import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createAthlete } from "../lib/tennis-motion/athlete";
import { serve } from "../lib/drills/recorded-motion.json";
import { stages, type Target } from "./assessment";
import { fitPlayer } from "./player";

declare const ATHLETE_GLB: string, RACKET_GLB: string;
export const duration = stages[7].time;
export const contact = serve.contact;
export const recommended = [1.28, 1.65, 1.48, 0.75, 1.95, 2.76, 3.36, 2.05];
export const cameras = { 正面: Math.PI, 侧面: Math.PI / 2, 背面: 0 };
export type View = {
  time: number;
  target: Target;
  label: string;
  left: boolean;
  yaw: number;
  pitch: number;
  trace: boolean;
  playing: boolean;
};
const v = (p: number[]) => new T.Vector3().fromArray(p);
// Metres above the court, sampled at the lowest deformed sole during
// planted portions of this clip. Keep the jump and contact unchanged.
const planted = [
  [0, 0.011],
  [0.24, 0.017],
  [0.52, 0.005],
  [0.64, 0],
  [1.3, 0],
  [1.46, 0.054],
  [1.52, 0.059],
  [1.6, 0.064],
  [1.68, 0.066],
  [1.7, 0.065],
];
export function floorOffset(t: number) {
  const i = planted.findIndex(([at]) => at >= t);
  if (i <= 0) return planted[i === 0 ? 0 : planted.length - 1][1];
  const [a, y0] = planted[i - 1],
    [b, y1] = planted[i];
  return T.MathUtils.lerp(y0, y1, (t - a) / (b - a));
}
export function sample(time: number) {
  const index = time / serve.dt,
    i = Math.floor(index),
    f = index - i;
  const a = serve.poses[i],
    b = serve.poses[i + 1];
  const joints = a.j.map((p, j) => v(p).lerp(v(b.j[j]), f));
  const racket = v(a.r).lerp(v(b.r), f);
  const offset = floorOffset(time);
  for (const point of [...joints, racket]) point.y -= offset;
  const q = new T.Quaternion().fromArray(a.q).slerp(new T.Quaternion().fromArray(b.q), f);
  const tip = racket.clone().add(new T.Vector3(0, 0.198484, 0).applyQuaternion(q));
  return { joints, racket, tip };
}
const release = stages[1].time;
// Keep the ball one radius outside the skinned palm while the hand turns.
// This bind rotation and chain are specific to match-athlete.glb.
function tossPalm(t: number) {
  const index = t / serve.dt,
    i = Math.floor(index);
  const orientation = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -Math.PI / 2);
  for (const bone of [0, 1, 2, 3, 7, 8, 9, 10]) {
    const a = new T.Quaternion().fromArray(serve.poses[i].b[bone]);
    const b = new T.Quaternion().fromArray(serve.poses[i + 1].b[bone]);
    orientation.multiply(a.slerp(b, index - i));
  }
  return sample(t).joints[6].add(new T.Vector3(0, 0.09, 0.061).applyQuaternion(orientation));
}
const origin = tossPalm(release);
const impact = sample(contact).racket;
// The recordings do not track the ball. Fit an illustrative parabola to the
// tossing palm and annotated string-bed contact, then show only the exit.
export function ballAt(t: number) {
  if (t < release) return tossPalm(t);
  const dt = t - contact;
  if (dt > 0) return impact.clone().add(new T.Vector3(-8 * dt, -2.2 * dt - 4.9 * dt * dt, -34 * dt));
  const ball = origin.clone().lerp(impact, (t - release) / (contact - release));
  ball.y += 4.9 * (t - release) * (contact - t);
  return ball;
}
const swing = new T.CatmullRomCurve3(serve.poses.slice(0, 86).map((_, i) => sample(i * serve.dt).tip));

function court() {
  const floor = new T.Group();
  const plane = (x: number, z: number, w: number, h: number, color: string, y = 0) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ color, roughness: 1 }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    floor.add(mesh);
  };
  plane(0, 0, 120, 120, "#235474");
  plane(-1.5, -11.975, 10.97, 23.77, "#266599", 0.001);
  const chalk = "#b4d9ed";
  plane(-1.5, -0.09, 10.97, 0.055, chalk, 0.003);
  plane(-1.5, -0.02, 0.045, 0.14, chalk, 0.003);
  for (const x of [-6.985, -5.615, 2.615, 3.985]) plane(x, -11.975, 0.04, 23.77, chalk, 0.003);
  plane(-1.5, -5.5, 8.23, 0.04, chalk, 0.003);
  plane(-1.5, -11.895, 0.04, 12.8, chalk, 0.003);
  const grid = new T.GridHelper(40, 80, "#a3dfff", "#a3dfff");
  grid.material.transparent = true;
  grid.material.opacity = 0.135;
  grid.position.y = 0.002;
  floor.add(grid);
  return floor;
}

async function loadModel(data: string) {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  return (await new GLTFLoader().parseAsync(bytes.buffer, "")).scene;
}
async function studio(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!gl) return;
  const [body, racket] = await Promise.all([loadModel(ATHLETE_GLB), loadModel(RACKET_GLB)]);
  const rig = createAthlete(body, racket, "#ecf6ff");
  const trackToss = fitPlayer(rig);
  rig.racket.traverse((part) => {
    if (part instanceof T.Mesh && ["Graphite frame", "Bumper guard"].includes(part.material.name)) {
      part.material.color.set("#c5f76b");
      part.material.emissive.set("#384a1a");
    }
  });
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const floor = court();
  const key = new T.DirectionalLight("#ffecd3", 2.4);
  key.position.set(3, 5, -3);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -2, right: 2, bottom: -2, top: 2, near: 0.1, far: 14 });
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 3;
  const rim = new T.DirectionalLight("#97cdff", 3.1);
  rim.position.set(-3, 4, 2);
  scene.add(floor, rig.group, key, rim, new T.HemisphereLight("#e6f4ff", "#8097b7", 1.52));
  scene.fog = new T.FogExp2("#102644", 0.043);
  return {
    render(camera: T.Camera, time: number, w: number, h: number, thumb: boolean) {
      floor.visible = !thumb;
      renderer.shadowMap.enabled = !thumb;
      if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
      rig.pose({
        x: 0,
        z: 0,
        yaw: 0,
        vx: 0,
        vz: 0,
        distance: 0,
        stroke: "serve",
        relativeTime: time - contact,
        split: 0,
        clipOnly: true,
      });
      rig.group.position.y = -floorOffset(time);
      trackToss(time);
      renderer.render(scene, camera);
    },
  };
}

// Both the full renderer and the lightweight fallback use the same camera,
// recorded joints and annotations. A tablet without WebGL can still scrub and orbit.
export async function createScene(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement) {
  const webgl = await studio(canvas).catch(() => undefined);
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 100);
  const ctx = overlay.getContext("2d")!;
  let width = 1,
    height = 1;
  let mirror = false;
  const xy = (p: T.Vector3) => {
    const q = p.clone().project(camera);
    return [(((mirror ? -q.x : q.x) + 1) * width) / 2, ((1 - q.y) * height) / 2] as const;
  };
  function line(points: T.Vector3[], color: string, size: number) {
    ctx.beginPath();
    points.forEach((p, i) => (i ? ctx.lineTo(...xy(p)) : ctx.moveTo(...xy(p))));
    ctx.lineWidth = size;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function disc(point: T.Vector3, size: number, color: string) {
    ctx.beginPath();
    ctx.arc(...xy(point), size, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function fallback({ joints: j, racket, tip }: ReturnType<typeof sample>) {
    const unit = height / 3.6;
    ctx.lineCap = ctx.lineJoin = "round";
    for (const [a, b, c] of [
      [10, 11, 12],
      [13, 14, 15],
    ]) {
      line([j[a], j[b], j[c]], "#efb188", unit * 0.098);
      line([j[a], j[a].clone().lerp(j[b], 0.72)], "#8297bd", unit * 0.163);
      line([j[c], j[c].clone().add(new T.Vector3(0.04, -0.02, -0.13))], "#fff", unit * 0.085);
    }
    line([j[6], j[5], j[4], j[7], j[8], j[9]], "#ffc6a0", unit * 0.084);
    line([j[0], j[1]], "#e3eeff", unit * 0.3);
    line([j[4], j[7]], "#e3eeff", unit * 0.145);
    disc(j[3], unit * 0.112, "#ffcca8");
    line([j[9], racket], "#cbff7c", unit * 0.026);
    const [x, y] = xy(racket),
      [tx, ty] = xy(tip);
    ctx.beginPath();
    ctx.ellipse(x, y, unit * 0.18, unit * 0.118, Math.atan2(ty - y, tx - x), 0, 2 * Math.PI);
    ctx.stroke();
  }
  function pin(point: T.Vector3, label: string, racket: T.Vector3) {
    const [x, y] = xy(point);
    if (x < 0 || y < 0 || x > width || y > height) return;
    ctx.font = "bold 13px 'Microsoft YaHei',sans-serif";
    const box = ctx.measureText(label).width + 24;
    const side = (x < width * 0.46 && x > box + 54) || x + box + 54 > width ? -1 : 1;
    const end = side === 1 ? Math.min(width - box - 12, x + width * 0.17) : Math.max(box + 12, x - width * 0.17);
    const left = end - (side === 1 ? 0 : box);
    let top = Math.max(68, Math.min(height - 56, y + (y < 105 ? 32 : -48)));
    const [rx, ry] = xy(racket);
    if (rx > left - 12 && rx < left + box + 12 && Math.abs(ry - top) < 26) {
      top = Math.min(height - 56, y + 40);
    }
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = "#d1ff81";
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + side * 13, y);
    ctx.lineTo(x + side * 23, y);
    ctx.lineTo(end, top);
    ctx.stroke();
    ctx.fillStyle = "#cbff73";
    ctx.beginPath();
    ctx.roundRect(left, top - 14, box, 28, 6);
    ctx.fill();
    ctx.fillStyle = "#172518";
    ctx.textBaseline = "middle";
    ctx.fillText(label, left + 12, top + 1);
  }
  function draw(view: View, thumb = false) {
    const { time, target, label, left, yaw, pitch, trace, playing } = view;
    width = thumb ? 280 : canvas.clientWidth;
    height = thumb ? 320 : canvas.clientHeight;
    if (!width || !height) return;
    const ratio = thumb ? 1 : Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(width * ratio),
      h = Math.round(height * ratio);
    if (overlay.width !== w || overlay.height !== h) {
      overlay.width = w;
      overlay.height = h;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const pose = sample(time);
    const framing =
      playing && !thumb
        ? 1
        : T.MathUtils.smoothstep(time, 0.26, 0.62) * (1 - T.MathUtils.smoothstep(time, 1.12, 1.22));
    const middle = thumb ? Math.max(1.05, pose.tip.y / 2 + 0.04, pose.joints[6].y / 2) : 1.32 + 0.38 * framing;
    const center = new T.Vector3(-0.08, middle, thumb ? pose.joints[0].z : 0.1);
    camera.aspect = width / height;
    const distance = thumb ? (middle * 2 + 0.4) / 0.536 : Math.max(6.65 + framing * 1.5, 5.25 / camera.aspect);
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw).add(center);
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // Mirror the projection, leaving text readable and the pose rig unchanged.
    mirror = left;
    if (webgl) {
      canvas.style.transform = left ? "scaleX(-1)" : "";
      webgl.render(camera, time, w, h, thumb);
    } else fallback(pose);
    const ball = ballAt(time);
    if (trace && !thumb) {
      ctx.lineCap = "round";
      const tail = Math.max(0, time - 0.34);
      const trail = Array.from({ length: 105 }, (_, i) =>
        swing.getPoint((tail + ((time - tail) * i) / 104) / duration),
      );
      for (let i = 1; i < trail.length; i++) {
        ctx.globalAlpha = i / trail.length;
        line([trail[i - 1], trail[i]], "#54deff", 0.5 + i * 0.032);
      }
      ctx.globalAlpha = 1;
      ctx.setLineDash([3, 6]);
      if (time >= release && time <= contact) {
        const path = Array.from({ length: 48 }, (_, i) => ballAt(release + ((contact - release) * i) / 47)).filter(
          (_, i) => framing > 0.5 || (time < 0.5 ? i < 11 : i > 41),
        );
        line(path, "#e7ff998c", 1.5);
      } else if (time > contact && time < contact + 0.12)
        line([impact, ballAt(Math.min(time, contact + 0.085))], "#e7ff99b3", 1.5);
      ctx.setLineDash([]);
    }
    if (time <= contact + 0.1) {
      ctx.shadowBlur = 16;
      ctx.shadowColor = "#d6ff41";
      disc(ball, Math.max(4, height * 0.014), "#e3ff40");
      ctx.shadowBlur = 0;
    }
    if (!thumb && !playing && label)
      pin(target === "racket" ? pose.racket : target === "ball" ? ball : pose.joints[target], label, pose.racket);
  }

  const thumbnails = stages.map((stage, i) => {
    const yaw = recommended[i];
    draw(
      { time: stage.time, target: 0, label: "", left: false, yaw, pitch: 0.055, trace: false, playing: false },
      true,
    );
    const image = document.createElement("canvas");
    image.width = width;
    image.height = height;
    const c = image.getContext("2d")!;
    if (webgl) c.drawImage(canvas, 0, 0);
    c.drawImage(overlay, 0, 0);
    return image.toDataURL();
  });
  return { draw, project: xy, thumbnails, fallback: !webgl };
}
