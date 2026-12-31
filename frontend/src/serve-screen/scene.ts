import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createAthlete } from "../lib/tennis-motion/athlete";
import { serve } from "../lib/drills/recorded-motion.json";
import { stages, type Target, type Grade } from "./assessment";
import { placeMarkers, gradeColor } from "./markers";
import { fitPlayer } from "./player";
import { court } from "./court";
import { flight } from "./flight";
import { environment } from "./light";
import { ink } from "./ink";

declare const ATHLETE_GLB: string, RACKET_GLB: string, FACE_MAP: string;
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
  close?: boolean;
  portrait?: { yaw: number; pitch: number };
  look?: number;
  checks?: { target: Target; grade?: Grade }[];
  selected?: number;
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

async function loadModel(data: string) {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  return (await new GLTFLoader().parseAsync(bytes.buffer, "")).scene;
}
async function studio(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "high-performance" });
  if (!gl) return;
  const [body, racket, texture] = await Promise.all([
    loadModel(ATHLETE_GLB),
    loadModel(RACKET_GLB),
    new T.TextureLoader().loadAsync(FACE_MAP),
  ]);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const rig = createAthlete(body, racket, "#ecf6ff");
  const { face, trackToss } = fitPlayer(rig, texture);
  rig.racket.traverse((part) => {
    if (part instanceof T.Mesh && ["Graphite frame", "Bumper guard"].includes(part.material.name)) {
      part.material.color.set("#c5f76b");
      part.material.emissive.set("#384a1a");
    }
  });
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const { panorama, look: skyLook } = await environment();
  const { shadow, backdrop, invalidate } = court(panorama);
  const colorPlayer = ink(rig.group, rig.racket);
  const skeletons = new Set<T.Skeleton>();
  rig.group.traverse((part) => {
    if (part instanceof T.SkinnedMesh) skeletons.add(part.skeleton);
  });
  let style = -1;
  const paths = flight(swing, duration, ballAt, release, contact);
  const key = new T.DirectionalLight("#fff1da", 2.72);
  key.position.set(3.5, 5, -2.7);
  key.target.position.set(0, 1.15, 0);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -2, right: 2, bottom: -2, top: 2, near: 0.1, far: 14 });
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 4;
  const rim = new T.DirectionalLight("#a0dfff", 3.55);
  rim.position.set(-3, 2, 3);
  scene.add(
    shadow,
    paths.group,
    rig.group,
    key,
    key.target,
    rim,
    new T.HemisphereLight("#f3f8ff", "#b3c6e8", 1.6),
  );
  let posedAt = -1;
  canvas.addEventListener("webglcontextrestored", () => {
    invalidate();
    posedAt = -1;
  });
  return {
    render(
      camera: T.PerspectiveCamera,
      time: number,
      w: number,
      h: number,
      thumb: boolean,
      ball: T.Vector3,
      trace: boolean,
      wide: boolean,
      look: number,
      portrait?: View["portrait"],
    ) {
      if (style !== look) {
        skyLook.value = look;
        colorPlayer(look);
        if (look === 1) key.position.set(-0.48, 4.6, 4.1);
        else key.position.set(3.5, 5, -2.7);
        shadow.material.opacity = [0.36, 0.48, 0.52][look];
        renderer.shadowMap.needsUpdate = true;
        style = look;
      }
      renderer.shadowMap.enabled = !thumb;
      if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
      if (time !== posedAt) {
        renderer.shadowMap.needsUpdate = true;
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
        // The previous shadow pass can share the next thumbnail's WebGL
        // frame counter. Keep cloth and rigid attachments on the same pose.
        rig.group.updateMatrixWorld(true);
        skeletons.forEach((skeleton) => skeleton.update());
        posedAt = time;
      }
      if (portrait) {
        // Orbit the posed head in local space without changing the capture.
        const rotation = face.getWorldQuaternion(new T.Quaternion());
        const target = face.localToWorld(new T.Vector3(0, -0.046, 0));
        // Approach from the other cheek as the racket passes the face.
        const impact =
          T.MathUtils.smoothstep(time, 1.13, 1.25) * (1 - T.MathUtils.smoothstep(time, 1.28, 1.41));
        // As the camera passes behind the head, lift its orbit above the
        // shoulders. Keep a low angle in front without looking up the torso.
        const yaw = portrait.yaw + 0.94 * impact;
        const rear = 1 - T.MathUtils.smoothstep(Math.cos(yaw), -0.78, 0.84);
        const pitch = T.MathUtils.lerp(portrait.pitch - 0.085, 0.49 + portrait.pitch * 0.34, rear);
        const distance = Math.min(1.24, target.y - 0.16);
        camera.position
          .setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw)
          .applyQuaternion(rotation)
          .add(target);
        camera.up
          .set(0, 1, 0)
          .applyQuaternion(rotation)
          .lerp(new T.Vector3(0, 1, 0), 0.32)
          .normalize();
        camera.lookAt(target);
        camera.up.set(0, 1, 0);
        camera.zoom = distance * 1.09;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
      }
      shadow.visible = !thumb;
      const blur = portrait ? 14 : 1;
      scene.background = thumb ? null : backdrop(renderer, camera, w / blur, h / blur, look);
      paths.update(time, ball, trace && !thumb, wide);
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
    const unit = (height / 3.6) * camera.zoom;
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
  function pin(
    point: T.Vector3,
    label: string,
    pose: ReturnType<typeof sample>,
    ball: T.Vector3,
    color: string,
  ) {
    const [x, y] = xy(point);
    if (x < 0 || y < 0 || x > width || y > height) return;
    ctx.font = "bold 13px 'Microsoft YaHei',sans-serif";
    const box = ctx.measureText(label).width + 24;
    const side = (x < width * 0.46 && x > box + 54) || x + box + 54 > width ? -1 : 1;
    const end =
      side === 1 ? Math.min(width - box - 12, x + width * 0.17) : Math.max(box + 12, x - width * 0.17);
    const left = end - (side === 1 ? 0 : box);
    const head = pose.joints[3].clone().lerp(pose.joints[2], -0.85);
    const [hx, hy] = xy(head);
    const [rx, ry] = xy(pose.racket);
    const [bx, by] = xy(ball);
    const radius = (height * camera.zoom * 0.16) / (0.536 * camera.position.distanceTo(head));
    const clamp = (t: number) => T.MathUtils.clamp(t, 68, height - 58);
    const clear = (top: number) => {
      const covers = (px: number, py: number, r: number) =>
        px > left - r && px < left + box + r && Math.abs(py - top) < r + 14;
      return (
        !covers(hx, hy, radius) &&
        !covers(rx, ry, 12) &&
        !covers(bx, by, Math.max(10, radius * 0.3)) &&
        !covers(x, y, 14)
      );
    };
    const initial = clamp(y + (y < 105 ? 32 : -48));
    const top =
      [initial, hy - radius - 18, y + 44, hy + radius + 18, y - 92, y + 92].map(clamp).find(clear) ?? initial;
    ctx.save();
    ctx.shadowColor = "#061629c9";
    ctx.shadowBlur = 3;
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + side * 13, y);
    ctx.lineTo(x + side * 23, y);
    ctx.lineTo(end, top);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(left, top - 14, box, 28, 6);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#132036";
    ctx.textBaseline = "middle";
    ctx.fillText(label, left + 12, top + 1);
    return { left, top, box };
  }
  function draw(view: View, thumb = false) {
    const { time, target, label, left, yaw, pitch, trace, playing } = view;
    width = thumb ? 280 : canvas.clientWidth;
    height = thumb ? 320 : canvas.clientHeight;
    if (!width || !height) return;
    const ratio = thumb
      ? 1
      : Math.min(
          playing ? 1.5 : 2,
          Math.max(playing || !webgl ? 1 : 1.5, window.devicePixelRatio || 1),
          Math.sqrt((playing ? 1600000 : 3200000) / (width * height)),
        );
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
    const ball = ballAt(time);
    const focus = target === "racket" ? pose.racket : target === "ball" ? ball : pose.joints[target];
    const close = view.close && !thumb && !playing;
    camera.zoom = close ? 2.1 : 1;
    if (close) center.lerp(focus, 0.76);
    camera.aspect = width / height;
    // Reserve space for the racket at maximum extension in a narrow side view.
    const distance = thumb
      ? (middle * 2 + 0.4) / 0.536
      : T.MathUtils.lerp(Math.max(6.65, 6.14 / camera.aspect), Math.max(8.15, 6.14 / camera.aspect), framing);
    // In a footwork close-up the orbit centre is already near the ground.
    // The floor is a one-sided plane. Keep the lens above it at any aspect.
    const elevation = Math.max(pitch, Math.asin((0.16 - center.y) / distance));
    camera.position.setFromSphericalCoords(distance, Math.PI / 2 - elevation, yaw).add(center);
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // Mirror the projection, leaving text readable and the pose rig unchanged.
    mirror = left;
    if (webgl) {
      canvas.style.transform = left ? "scaleX(-1)" : "";
      webgl.render(camera, time, w, h, thumb, ball, trace, framing > 0.5, view.look ?? 0, view.portrait);
    } else fallback(pose);
    if (!webgl && trace && !thumb) {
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
        const start = T.MathUtils.lerp(release, 0.86, T.MathUtils.smoothstep(time, 0.9, 1.12));
        const path = Array.from({ length: 48 }, (_, i) => ballAt(start + ((contact - start) * i) / 47)).filter(
          (_, i) => framing > 0.5 || (time < 0.5 ? i < 11 : i > 41),
        );
        line(path, "#e7ff998c", 1.5);
      } else if (time > contact && time < contact + 0.12)
        line([impact, ballAt(Math.min(time, contact + 0.085))], "#e7ff99b3", 1.5);
      ctx.setLineDash([]);
    }
    if (!webgl && time <= contact + 0.1) {
      ctx.shadowBlur = 16;
      ctx.shadowColor = "#d6ff41";
      disc(ball, Math.max(4, height * 0.014 * camera.zoom), "#e3ff40");
      ctx.shadowBlur = 0;
    }
    if (!thumb && !playing && label) {
      const index = view.selected ?? 0;
      const color = gradeColor(view.checks?.[index].grade) ?? "#cbff73";
      const box = pin(focus, label, pose, ball, color);
      if (box && view.checks && !close) {
        const head = xy(pose.joints[3].clone().lerp(pose.joints[2], -0.85));
        return placeMarkers(
          ctx,
          width,
          height,
          view.checks,
          index,
          (t) => xy(t === "ball" ? ball : t === "racket" ? pose.racket : pose.joints[t]),
          head,
          box,
        );
      }
    }
    return [];
  }

  const thumbnails: string[][] = [];
  const imagesFor = (look: number) =>
    (thumbnails[look] ??= stages.map((stage, i) => {
      const yaw = recommended[i];
      draw(
        {
          time: stage.time,
          target: 0,
          label: "",
          left: false,
          yaw,
          pitch: 0.055,
          trace: false,
          playing: false,
          look,
        },
        true,
      );
      const image = document.createElement("canvas");
      image.width = width;
      image.height = height;
      const c = image.getContext("2d")!;
      if (webgl) c.drawImage(canvas, 0, 0);
      c.drawImage(overlay, 0, 0);
      return image.toDataURL();
    }));
  return { draw, project: xy, imagesFor, fallback: !webgl };
}
