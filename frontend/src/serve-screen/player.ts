import * as T from "three";
import { portrait } from "./portrait";
import { serve } from "../lib/drills/recorded-motion.json";
import grip from "../lib/tennis-motion/racket-grip.json";
import type { createAthlete } from "../lib/tennis-motion/athlete";

type Rig = ReturnType<typeof createAthlete>;
const skin = "#d38b60",
  navy = "#152237";

function oval(parent: T.Object3D, color: string, at: number[], size: number[]) {
  const mesh = new T.Mesh(
    new T.SphereGeometry(1, 24, 16),
    new T.MeshStandardMaterial({ color, roughness: 0.9 }),
  );
  mesh.position.fromArray(at);
  mesh.scale.fromArray(size);
  mesh.castShadow = true;
  mesh.userData.dye = "skin";
  parent.add(mesh);
  return mesh;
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

// Tailor only the local copy of the skinned kit. Tuck the hidden waistband
// inside the shirt so it cannot break through as the torso extends.
function fitKit(mesh: T.SkinnedMesh, shirt: boolean) {
  const geo = mesh.geometry.clone();
  const p = geo.attributes.position,
    point = new T.Vector3();
  const inverse = mesh.matrixWorld.clone().invert();
  for (let i = 0; i < p.count; i++) {
    point.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    const { y } = point;
    const taper = T.MathUtils.smoothstep(y, 0.76, 1.08) * (1 - T.MathUtils.smoothstep(y, 1.09, 1.31));
    const tuck = shirt ? 0 : T.MathUtils.smoothstep(y, 0.78, 0.885);
    point.x *= 1 - 0.065 * taper - 0.14 * tuck;
    point.z = 0.053 + (point.z - 0.053) * (1 - 0.16 * taper - 0.48 * tuck);
    if (shirt) {
      // Redistribute the excess depth of this source jersey in bind space.
      // Blend out before the sleeves, neckline and hem. All poses keep the
      // original weights and attachment points on the motion rig.
      const body = 1 - T.MathUtils.smoothstep(Math.abs(point.x), 0.154, 0.25);
      const upper = T.MathUtils.smoothstep(y, 0.895, 1.175) * (1 - T.MathUtils.smoothstep(y, 1.335, 1.423));
      const chest = Math.exp(-(((y - 1.304) / 0.078) ** 2));
      const depth = (0.045 + 0.044 * chest) * T.MathUtils.smoothstep(point.z, -0.015, 0.222);
      // Round the front panel into each armhole instead of leaving a shelf
      // where the upper arm folds against the ribs during follow-through.
      const side = T.MathUtils.smoothstep(Math.abs(point.x), 0.067, 0.17);
      const armhole = side * T.MathUtils.smoothstep(point.z, 0.012, 0.15);
      point.z -= body * upper * (depth + 0.041 * armhole);
      // Straighten the upturned front hem of the original outfit.
      const front = T.MathUtils.smoothstep(point.z, 0.085, 0.16);
      const fold = Math.exp(-((point.x / 0.057) ** 2)) * front * (1 - T.MathUtils.smoothstep(y, 0.97, 1.11));
      point.y -= 0.09 * fold;
      point.z -= 0.027 * fold;
      const collar =
        T.MathUtils.smoothstep(y, 1.38, 1.42) * (1 - T.MathUtils.smoothstep(Math.abs(point.x), 0.08, 0.16));
      point.x *= 1 - 0.14 * collar;
    }
    point.applyMatrix4(inverse);
    p.setXYZ(i, point.x, point.y, point.z);
  }
  geo.computeVertexNormals();
  mesh.geometry = geo;
}

export function fitPlayer(rig: Rig, texture: T.Texture | null = null) {
  rig.group.updateMatrixWorld(true);
  rig.group.traverse((part) => {
    if (!(part instanceof T.SkinnedMesh)) return;
    const material = part.material.clone() as T.MeshStandardMaterial;
    part.material = material;
    if (material.name === "Eyes" || material.name === "Hair") part.visible = false;
    if (material.name === "Skin") trimSkin(part);
    if (material.name === "Jersey" || material.name === "Shorts") fitKit(part, material.name === "Jersey");
    if (material.name === "Court shoes") material.color.multiplyScalar(1.55);
    const kit: Record<string, string> = { Jersey: "#ff692d", Skin: skin, Shorts: navy };
    if (kit[material.name]) {
      material.map = null;
      material.color.set(kit[material.name]);
      material.roughness = 1;
    }
  });
  const neck = rig.group.getObjectByName("Neck")!;
  // Carry the taper of the neck into the collar and under the jaw.
  const profile = [
    [78, 1360],
    [94, 1400],
    [99, 1417],
    [91, 1427],
    [72, 1437],
    [55, 1455],
    [51, 1482],
    [56, 1515],
    [49, 1542],
    [0, 1552],
  ];
  const throat = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r / 1000, y / 1000)),
    48,
  );
  const p = throat.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = T.MathUtils.smoothstep(p.getY(i), 1.41, 1.54);
    p.setZ(i, p.getZ(i) * (0.62 + 0.38 * t) + 0.009);
  }
  throat.computeVertexNormals();
  const collar = new T.Mesh(throat, new T.MeshStandardMaterial({ color: skin, name: "Neck" }));
  collar.userData.dye = "skin";
  collar.castShadow = true;
  neck.attach(collar);
  const face = portrait(rig.group.getObjectByName("Head")!, texture);
  const neutral = face.quaternion.clone();
  closedHand(rig.racket);
  // Ease the illustrated head toward the toss as the chest turns through
  // contact. This does not change the neck, shoulder or racket transforms.
  const trackToss = (time: number) => {
    const tracking = T.MathUtils.smoothstep(time, 0.9, 1.26) * (1 - T.MathUtils.smoothstep(time, 1.26, 1.48));
    face.quaternion.copy(neutral);
    face.rotateY(-0.79 * tracking);
    face.rotateX(0.32 * (1 - T.MathUtils.smoothstep(time, 0.17, 0.41)) - 0.17 * tracking);
  };
  return { face, trackToss };
}
