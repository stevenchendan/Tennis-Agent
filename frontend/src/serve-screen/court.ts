import * as T from "three";

// Bake the fixed club lighting into two small, reusable maps. Only the
// player, racket and ball need the dynamic shadow pass.
type Paint = CanvasRenderingContext2D;
function texture(w: number, h: number, paint: (c: Paint) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext("2d")!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function wall(c: Paint) {
  const sky = c.createLinearGradient(0, 0, 0, 768);
  for (const [y, color] of [
    [0, "#07182c"],
    [0.48, "#173756"],
    [0.63, "#37738c"],
    [0.645, "#081727"],
    [0.68, "#10425b"],
    [0.78, "#0c2c48"],
    [0.96, "#112e4a"],
    [1, "#091b32"],
  ] as const)
    sky.addColorStop(y, color);
  c.fillStyle = sky;
  c.fillRect(0, 0, 1024, 768);
  // Clerestory, supports and indirect strip lights.
  for (let x = 0; x < 1024; x += 128) {
    c.fillStyle = "#07182c95";
    c.fillRect(x, 0, 9, 491);
    c.fillStyle = "#8bcfdd36";
    c.fillRect(x + 9, 0, 2, 491);
    for (let y = 0; y < 490; y += 12) {
      c.fillStyle = "#09192e42";
      c.fillRect(x + 11, y, 117, 3);
    }
  }
  c.fillStyle = "#08182b";
  c.fillRect(0, 484, 1024, 16);
  c.fillRect(0, 753, 1024, 15);
  c.fillStyle = "#69cfe4";
  c.fillRect(0, 500, 1024, 3);
  c.fillStyle = "#42849e";
  c.fillRect(0, 750, 1024, 3);
  for (let x = 0; x < 1024; x += 256) {
    c.fillStyle = "#071a2d7a";
    c.fillRect(x, 504, 3, 246);
  }
  c.save();
  c.transform(1, 0, -0.49, 1, 305, 0);
  for (let x = 0; x < 8; x++) {
    c.fillStyle = "rgba(90,183,206," + (0.025 + x * 0.013) + ")";
    c.fillRect(90 + x * 29, 505, 18, 244);
  }
  c.restore();
  // A symmetric court graphic also works with mirrored left-handed playback.
  c.beginPath();
  c.arc(638, 626, 42, 0, 2 * Math.PI);
  c.fillStyle = "#7db6c984";
  c.fill();
  c.clip();
  c.strokeStyle = "#102e48";
  c.lineWidth = 6;
  for (const sign of [-1, 1]) {
    c.beginPath();
    c.arc(638 + sign * 43, 626 - sign * 43, 47, 0, 2 * Math.PI);
    c.stroke();
  }
}

function surface(c: Paint, look: number) {
  // Half court, with the baseline 8.1 metres from the back wall.
  c.fillStyle = ["#278781", "#343361", "#103359"][look];
  c.fillRect(0, 0, 1024, 1024);
  c.save();
  c.scale(1024 / 21.6, 1024 / 20);
  c.translate(10.8, 0);
  c.fillStyle = ["#237aa5", "#45518a", "#20599b"][look];
  c.fillRect(-5.485, 0, 10.97, 11.885);
  c.strokeStyle = "#def2fb";
  c.lineWidth = 0.05;
  c.strokeRect(-5.485, -1, 10.97, 12.885);
  c.strokeRect(-4.115, -1, 8.23, 12.885);
  c.beginPath();
  c.moveTo(-4.115, 6.4);
  c.lineTo(4.115, 6.4);
  c.moveTo(0, 0);
  c.lineTo(0, 6.4);
  c.moveTo(0, 11.885);
  c.lineTo(0, 11.77);
  c.stroke();
  c.restore();
  const wash = c.createRadialGradient(512, 570, 60, 512, 570, 545);
  wash.addColorStop(0, ["#b6ffe638", "#f687cd30", "#65c7e423"][look]);
  wash.addColorStop(0.48, "#0b2d5d32");
  wash.addColorStop(1, look === 0 ? "#0d3a5566" : "#04162cb8");
  c.fillStyle = wash;
  c.fillRect(0, 0, 1024, 1024);
  // Broad pools of window light, kept clear of the contact area.
  c.transform(1, 0, 0.6, 1, -400, 0);
  for (let x = -480; x < 1440; x += 165) {
    const beam = c.createLinearGradient(0, 745, 0, 1024);
    beam.addColorStop(0, "#56baff00");
    beam.addColorStop(0.68, "#56baff20");
    beam.addColorStop(1, "#56baff00");
    c.fillStyle = beam;
    c.fillRect(x, 745, 142, 280);
  }
  const image = c.getImageData(0, 0, 1024, 1024);
  let state = 99;
  for (let i = 0; i < image.data.length; i += 4) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const grain = (state >>> 28) - 7;
    for (let k = 0; k < 3; k++) image.data[i + k] += grain;
  }
  c.putImageData(image, 0, 0);
}

function railing(c: Paint) {
  c.fillStyle = "#10243a66";
  for (let i = 0; i < 1024; i += 12) c.fillRect(i, 0, 1, 256);
  for (let i = 0; i < 256; i += 12) c.fillRect(0, i, 1024, 1);
  c.fillStyle = "#122d42";
  for (let i = 0; i < 1024; i += 256) c.fillRect(i, 0, 6, 256);
  c.fillRect(0, 0, 1024, 6);
  c.fillRect(0, 194, 1024, 62);
  c.fillStyle = "#75aeb1";
  c.fillRect(0, 194, 1024, 3);
  c.fillRect(0, 0, 1024, 2);
}

export function court(panorama: T.Object3D) {
  const club = new T.Group();
  club.position.set(-1.5, 0, -11.975);
  function plane(w: number, h: number, material: T.Material, x: number, y: number, z: number) {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    club.add(mesh);
    return mesh;
  }
  const floors = [0, 1, 2].map((i) => texture(1024, 1024, (c) => surface(c, i)));
  const floor = new T.MeshBasicMaterial({ map: floors[0] });
  const panels = texture(1024, 768, wall);
  panels.wrapS = T.RepeatWrapping;
  panels.repeat.x = 2;
  const ends = new T.MeshBasicMaterial({ map: panels });
  const long = panels.clone();
  long.repeat.x = 4;
  const sides = new T.MeshBasicMaterial({ map: long });
  const rail = texture(1024, 256, railing);
  rail.wrapS = T.RepeatWrapping;
  rail.repeat.x = 2;
  const fence = new T.MeshBasicMaterial({ map: rail, transparent: true });
  const walls: T.Mesh[] = [],
    rails: T.Mesh[] = [];
  for (const side of [-1, 1]) {
    const half = plane(21.6, 20, floor, 0, 0, 10 * side);
    half.rotation.x = -Math.PI / 2;
    if (side === -1) half.rotateZ(Math.PI);
    for (const [set, height, endMat, sideMat] of [
      [walls, 8, ends, sides],
      [rails, 1.38, fence, fence],
    ] as const) {
      const end = plane(21.6, height, endMat, 0, height / 2, 20 * side);
      end.rotation.y = side === 1 ? Math.PI : 0;
      const edge = plane(40, height, sideMat, side * 10.8, height / 2, 0);
      edge.rotation.y = (-side * Math.PI) / 2;
      set.push(end, edge);
    }
    const post = new T.Mesh(
      new T.CylinderGeometry(0.044, 0.044, 1.1),
      new T.MeshBasicMaterial({ color: "#112235" }),
    );
    post.position.set(6.4 * side, 0.55, 0);
    club.add(post);
  }
  // Close the indoor court above the wall panels for upward views.
  const roof = texture(512, 1024, (c) => {
    c.fillStyle = "#0a1d34";
    c.fillRect(0, 0, 512, 1024);
    for (let y = 0; y < 1024; y += 128) {
      c.fillStyle = "#061629";
      c.fillRect(0, y, 512, 9);
      c.fillStyle = "#16324b";
      c.fillRect(0, y + 9, 512, 2);
      c.fillStyle = "#609ab8";
      for (const x of [56, 452]) c.fillRect(x, y + 30, 4, 80);
    }
  });
  const ceiling = plane(21.6, 40, new T.MeshBasicMaterial({ map: roof }), 0, 8, 0);
  ceiling.rotation.x = Math.PI / 2;
  walls.push(ceiling);
  const shadow = new T.Mesh(new T.PlaneGeometry(7, 7), new T.ShadowMaterial({ opacity: 0.44 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.receiveShadow = true;
  const mesh = texture(1024, 128, (c) => {
    c.fillStyle = "#08192cb0";
    for (let x = 0; x < 1024; x += 4) c.fillRect(x, 0, 1, 128);
    for (let y = 0; y < 128; y += 5) c.fillRect(0, y, 1024, 1);
    c.fillStyle = "#94bacd";
    c.fillRect(0, 0, 1024, 6);
    c.fillRect(510, 0, 4, 128);
  });
  const net = new T.PlaneGeometry(12.8, 1, 40, 1);
  const p = net.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, (p.getY(i) + 0.5) * (0.914 + 0.156 * (p.getX(i) / 6.4) ** 2));
  club.add(new T.Mesh(net, new T.MeshBasicMaterial({ map: mesh, transparent: true, side: T.DoubleSide })));
  club.updateMatrixWorld();
  club.traverse((object) => {
    object.matrixAutoUpdate = false;
  });
  // Reuse the court across a fixed-camera replay. Net and walls are beyond
  // the entire visible ball flight. Keep the shadow receiver with the rig.
  const background = new T.Scene();
  background.add(club, panorama);
  background.background = new T.Color("#102644");
  background.fog = new T.Fog("#102644", 8, 42);
  const plate = new T.WebGLRenderTarget(1, 1, { colorSpace: T.SRGBColorSpace });
  const projection = new T.Matrix4();
  const transform = new T.Matrix4();
  let style = -1;
  function backdrop(renderer: T.WebGLRenderer, camera: T.Camera, w: number, h: number, look: number) {
    if (look !== style) {
      panorama.visible = look !== 2;
      walls.forEach((m) => (m.visible = look === 2));
      rails.forEach((m) => (m.visible = look !== 2));
      floor.map = floors[look];
      background.fog!.color.set(["#b6e1f1", "#ffa89d", "#102644"][look]);
      style = look;
      projection.identity();
    }
    const scale = Math.min(1, Math.sqrt(1350000 / (w * h)));
    w = Math.round(w * scale);
    h = Math.round(h * scale);
    if (
      w !== plate.width ||
      h !== plate.height ||
      !projection.equals(camera.projectionMatrix) ||
      !transform.equals(camera.matrixWorld)
    ) {
      projection.copy(camera.projectionMatrix);
      transform.copy(camera.matrixWorld);
      plate.setSize(w, h);
      renderer.setRenderTarget(plate);
      renderer.render(background, camera);
      renderer.setRenderTarget(null);
    }
    return plate.texture;
  }
  return { shadow, backdrop, invalidate: () => projection.identity() };
}
