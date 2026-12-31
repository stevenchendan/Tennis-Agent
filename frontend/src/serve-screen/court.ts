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

function surface(c: Paint) {
  // Half court, with the baseline 8.1 metres from the back fence.
  c.fillStyle = "#278781";
  c.fillRect(0, 0, 1024, 1024);
  c.save();
  c.scale(1024 / 21.6, 1024 / 20);
  c.translate(10.8, 0);
  c.fillStyle = "#237aa5";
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
  wash.addColorStop(0, "#b6ffe638");
  wash.addColorStop(0.48, "#0b2d5d32");
  wash.addColorStop(1, "#0d3a5566");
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
  const floor = new T.MeshBasicMaterial({ map: texture(1024, 1024, surface) });
  const rail = texture(1024, 256, railing);
  rail.wrapS = T.RepeatWrapping;
  rail.repeat.x = 2;
  const fence = new T.MeshBasicMaterial({ map: rail, transparent: true });
  for (const side of [-1, 1]) {
    const half = plane(21.6, 20, floor, 0, 0, 10 * side);
    half.rotation.x = -Math.PI / 2;
    if (side === -1) half.rotateZ(Math.PI);
    const end = plane(21.6, 1.38, fence, 0, 0.69, 20 * side);
    end.rotation.y = side === 1 ? Math.PI : 0;
    const edge = plane(40, 1.38, fence, side * 10.8, 0.69, 0);
    edge.rotation.y = (-side * Math.PI) / 2;
    const post = new T.Mesh(
      new T.CylinderGeometry(0.044, 0.044, 1.1),
      new T.MeshBasicMaterial({ color: "#112235" }),
    );
    post.position.set(6.4 * side, 0.55, 0);
    club.add(post);
  }
  const shadow = new T.Mesh(new T.PlaneGeometry(7, 7), new T.ShadowMaterial({ opacity: 0.36 }));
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
  // Reuse the court across a fixed-camera replay. Net and fences are beyond
  // the entire visible ball flight. Keep the shadow receiver with the rig.
  const background = new T.Scene();
  background.add(club, panorama);
  background.background = new T.Color("#102644");
  background.fog = new T.Fog("#b6e1f1", 8, 42);
  const plate = new T.WebGLRenderTarget(1, 1, { colorSpace: T.SRGBColorSpace });
  const projection = new T.Matrix4();
  const transform = new T.Matrix4();
  function backdrop(renderer: T.WebGLRenderer, camera: T.Camera, w: number, h: number) {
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
