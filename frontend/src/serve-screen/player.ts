import * as T from "three";
import { serve } from "../lib/drills/recorded-motion.json";
import grip from "../lib/tennis-motion/racket-grip.json";
import type { createAthlete } from "../lib/tennis-motion/athlete";

type Rig = ReturnType<typeof createAthlete>;
const skin = "#d38b60",
  navy = "#152237",
  teal = "#0a554e";

function oval(parent: T.Object3D, color: string, at: number[], size: number[]) {
  const mesh = new T.Mesh(new T.SphereGeometry(1, 24, 16), new T.MeshStandardMaterial({ color, roughness: 0.9 }));
  mesh.position.fromArray(at);
  mesh.scale.fromArray(size);
  mesh.castShadow = true;
  mesh.userData.dye = color === skin ? "skin" : color === teal ? "trim" : color === navy ? "hair" : undefined;
  parent.add(mesh);
  return mesh;
}

// Facial features are painted on a tapered head. Keeping the highlights and
// eye shapes on the curved surface avoids detached eyeballs in profile.
function facePaint() {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#fff";
  c.fillRect(0, 0, 1024, 512);
  c.translate(256, 256);
  function spot(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fill();
  }
  function curve(
    x: number,
    y: number,
    cx: number,
    cy: number,
    ex: number,
    ey: number,
    width: number,
    color: string,
  ) {
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(cx, cy, ex, ey);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = "round";
    c.stroke();
  }
  for (const sign of [-1, 1]) {
    c.save();
    c.scale(sign, 1);
    spot(76, 47, 26, 10, "#ffbda2");
    spot(60, 12, 24, 15, "#fffdf5");
    spot(56, 11, 13, 16, "#30223d");
    spot(56, 18, 8, 5, "#9d6d51");
    spot(52, 4, 4, 5, "#ffffff");
    curve(36, 9, 53, -10, 86, 2, 6, "#201d2b");
    curve(33, -14, 61, -33, 90, -21, 7, "#443040");
    curve(44, 28, 60, 31, 72, 24, 2, "#a5655a");
    c.restore();
  }
  curve(-5, 48, -6, 52, 4, 52, 3, "#b57a70");
  curve(-17, 78, -2, 83, 18, 75, 4, "#672e36");
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}
function portrait(head: T.Object3D) {
  const face = new T.Group();
  face.position.set(0, 1.566, 0.038);
  const skull = oval(face, skin, [0, 0, 0.009], [0.103, 0.134, 0.113]);
  skull.geometry = new T.SphereGeometry(1, 48, 32);
  const pos = skull.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const taper = T.MathUtils.smoothstep(-y, 0.14, 1);
    pos.setX(i, pos.getX(i) * (1 - 0.27 * taper));
    pos.setZ(i, pos.getZ(i) + 0.28 * taper);
  }
  skull.geometry.computeVertexNormals();
  skull.material.map = facePaint();
  oval(face, skin, [0, -0.034, 0.12], [0.008, 0.013, 0.009]);
  for (const s of [-1, 1]) {
    oval(face, skin, [s * 0.098, -0.018, 0.006], [0.014, 0.026, 0.017]);
    oval(face, "#c0705d", [s * 0.108, -0.018, 0.011], [0.005, 0.014, 0.009]);
  }
  oval(face, navy, [0, 0.047, -0.021], [0.115, 0.126, 0.124]);
  // Swept hair locks with a curved midrib and pointed tips.
  const lock = (start: number[], middle: number[], end: number[], width: number) => {
    const arc = new T.QuadraticBezierCurve3(
      ...([start, middle, end].map((p) => new T.Vector3().fromArray(p)) as [T.Vector3, T.Vector3, T.Vector3]),
    );
    const geo = new T.TubeGeometry(arc, 9, width, 7, false);
    const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const t = Math.floor(k / 8) / 9;
      const axis = arc.getPointAt(t);
      const pos = new T.Vector3()
        .fromBufferAttribute(p, k)
        .sub(axis)
        .multiplyScalar(Math.pow(1 - t, 0.64));
      pos.z *= 0.7;
      pos.add(axis);
      p.setXYZ(k, pos.x, pos.y, pos.z);
    }
    geo.computeVertexNormals();
    const hair = new T.Mesh(geo, new T.MeshStandardMaterial({ color: navy }));
    hair.userData.dye = "hair";
    hair.castShadow = true;
    face.add(hair);
  };
  for (let k = -4; k <= 4; k++) {
    const x = k * 0.022,
      z = Math.sqrt(0.115 ** 2 - x * x);
    lock(
      [x * 0.65, 0.092, 0.029],
      [x - 0.026, 0.117, z + 0.013],
      [x + 0.031, 0.032 + 0.025 * Math.cos(k * 2), z + 0.005],
      0.041,
    );
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++)
      lock(
        [s * 0.067, 0.072, 0.018 - i * 0.024],
        [s * 0.133, 0.05, 0.071 - i * 0.045],
        [s * (0.092 + i * 0.006), -0.027 - i * 0.008, 0.055 - i * 0.052],
        0.037,
      );
    lock([s * 0.007, 0.095, 0], [s * 0.02, 0.174, -0.015], [s * 0.09, 0.156, -0.056], 0.04);
  }
  const band = new T.Mesh(
    new T.CylinderGeometry(0.119, 0.118, 0.032, 48, 1, true),
    new T.MeshStandardMaterial({ color: teal }),
  );
  band.scale.z = 1.19;
  band.position.y = 0.055;
  band.rotation.x = -0.067;
  band.userData.dye = "trim";
  face.add(band);
  face.updateMatrixWorld(true);
  head.attach(face);
  return face;
}

// The raw capture has a single finger chain for four digits. Fit the visible
// closed fingers to the handle itself, preserving the calibrated palm socket.
function closedHand(racket: T.Group) {
  const hand = new T.Group();
  racket.add(hand);
  const wrist = new T.Vector3()
    .fromArray(grip.palm)
    .negate()
    .applyQuaternion(new T.Quaternion().fromArray(serve.socket).invert());
  hand.position.y = -grip.centerFromPalm;
  hand.rotation.y = Math.atan2(wrist.x, wrist.z);
  oval(hand, skin, [0, -0.022, 0.029], [0.036, 0.061, 0.029]).rotation.x = -0.52;
  oval(hand, skin, [0, -0.055, 0.049], [0.035, 0.039, 0.034]);
  for (let i = 0; i < 4; i++) {
    const y = 0.036 - 0.021 * i;
    oval(hand, skin, [0.021, y, 0.002], [0.013, 0.012, 0.025]).rotation.y = 0.2;
    oval(hand, skin, [0.003, y, -0.018], [0.027, 0.011, 0.012]);
  }
  oval(hand, skin, [-0.024, 0.006, 0], [0.014, 0.038, 0.016]).rotation.x = -0.58;
}

function trimSkin(mesh: T.SkinnedMesh) {
  const geo = mesh.geometry.clone(),
    p = geo.attributes.position;
  const hidden = new Set<number>(),
    point = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    point.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    const { x, y } = point;
    if (x < -0.757 || y > 1.445 || (y > 1.08 && Math.abs(x) < 0.326)) hidden.add(i);
  }
  const index = geo.index!,
    visible: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!tri.some((n) => hidden.has(n))) visible.push(...tri);
  }
  geo.setIndex(visible);
  mesh.geometry = geo;
}

export function fitPlayer(rig: Rig) {
  rig.group.updateMatrixWorld(true);
  rig.group.traverse((part) => {
    if (!(part instanceof T.SkinnedMesh)) return;
    const material = part.material.clone() as T.MeshStandardMaterial;
    part.material = material;
    if (material.name === "Eyes" || material.name === "Hair") part.visible = false;
    if (material.name === "Skin") trimSkin(part);
    if (material.name === "Court shoes") material.color.multiplyScalar(1.55);
    const kit: Record<string, string> = { Jersey: "#ff692d", Skin: skin, Shorts: navy };
    if (kit[material.name]) {
      material.map = null;
      material.color.set(kit[material.name]);
      material.roughness = 1;
    }
  });
  const neck = rig.group.getObjectByName("Neck")!;
  const collar = oval(new T.Group(), skin, [0, 1.455, 0.012], [0.062, 0.109, 0.064]);
  neck.attach(collar);
  const face = portrait(rig.group.getObjectByName("Head")!);
  const neutral = face.quaternion.clone();
  closedHand(rig.racket);
  // Ease the illustrated head toward the toss as the chest turns through
  // contact. This does not change the neck, shoulder or racket transforms.
  return (time: number) => {
    const tracking = T.MathUtils.smoothstep(time, 0.9, 1.26) * (1 - T.MathUtils.smoothstep(time, 1.26, 1.48));
    face.quaternion.copy(neutral);
    face.rotateY(-0.54 * tracking);
    face.rotateX(-0.11 * tracking);
  };
}
