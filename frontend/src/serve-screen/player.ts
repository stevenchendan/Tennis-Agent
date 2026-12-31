import * as T from "three";
import { serve } from "../lib/drills/recorded-motion.json";
import grip from "../lib/tennis-motion/racket-grip.json";
import type { createAthlete } from "../lib/tennis-motion/athlete";

type Rig = ReturnType<typeof createAthlete>;
const skin = "#d38b60",
  navy = "#152237",
  white = "#f5fbff",
  teal = "#0a554e";

function oval(parent: T.Object3D, color: string, at: number[], size: number[]) {
  const mesh = new T.Mesh(new T.SphereGeometry(1, 24, 16), new T.MeshStandardMaterial({ color, roughness: 0.9 }));
  mesh.position.fromArray(at);
  mesh.scale.fromArray(size);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

// Mount in the unposed MakeHuman bind coordinates (metres, facing +Z).
// The head and cap move with the original neck, with no photographic textures.
function portrait(head: T.Object3D) {
  const face = new T.Group();
  face.position.set(0, 1.566, 0.038);
  oval(face, skin, [0, 0, 0], [0.092, 0.12, 0.104]);
  oval(face, skin, [0, -0.044, 0.029], [0.08, 0.083, 0.079]);
  oval(face, navy, [0, 0.022, -0.029], [0.097, 0.108, 0.093]);
  for (const side of [-1, 1]) {
    oval(face, skin, [0.087 * side, -0.022, 0.004], [0.015, 0.025, 0.018]);
    oval(face, navy, [0.033 * side, -0.01, 0.098], [0.006, 0.009, 0.005]);
    oval(face, "#462c22", [0.034 * side, 0.008, 0.097], [0.018, 0.004, 0.005]).rotation.z = -side * 0.12;
  }
  oval(face, skin, [0, -0.035, 0.105], [0.012, 0.016, 0.013]);
  oval(face, "#83452d", [0, -0.065, 0.105], [0.019, 0.0028, 0.004]);
  const cap = new T.Group();
  face.add(cap);
  cap.position.set(0, 0.036, -0.006);
  cap.rotation.x = -0.08;
  const crown = new T.Mesh(
    new T.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new T.MeshStandardMaterial({ color: white, side: T.DoubleSide }),
  );
  crown.scale.set(0.106, 0.106, 0.129);
  cap.add(crown);
  oval(cap, teal, [0, 0.103, 0], [0.012, 0.008, 0.012]);
  oval(cap, teal, [0, 0, 0.122], [0.102, 0.008, 0.083]).rotation.x = 0.075;
  oval(cap, teal, [0, 0.041, 0.119], [0.019, 0.004, 0.004]).rotation.z = 0.46;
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
    // Avoid glossy highlights on tightly folded fabric in close-ups.
    if (material.name === "Jersey" || material.name === "Shorts") {
      part.material = new T.MeshLambertMaterial({
        name: material.name,
        color: material.color,
        side: material.side,
        emissive: material.name === "Jersey" ? "#421807" : "#080e1c",
      });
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
