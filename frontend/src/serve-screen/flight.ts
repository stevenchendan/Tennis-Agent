import * as T from "three";

// A fixed strip stores the path, its tangent and the time of every sample.
// The GPU expands it in view space. The depth test hides it behind the player.
function ribbon(points: T.Vector3[], start: number, end: number, dotted: boolean) {
  const position = [],
    tangent = [],
    uv = [],
    indices = [];
  let distance = 0;
  const direction = new T.Vector3();
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    if (i > 0) distance += point.distanceTo(points[i - 1]);
    direction.subVectors(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]);
    for (const side of [-1, 1]) {
      position.push(...point.toArray());
      tangent.push(...direction.toArray());
      uv.push(side, dotted ? distance : T.MathUtils.lerp(start, end, i / (points.length - 1)));
    }
    const j = 2 * i;
    if (i > 0) indices.push(j - 2, j - 1, j, j, j - 1, j + 1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute("direction", new T.Float32BufferAttribute(tangent, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const now = { value: 0 };
  const material = new T.ShaderMaterial({
    uniforms: { now, dotted: { value: dotted } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      attribute vec3 direction;
      uniform float now;
      uniform bool dotted;
      varying vec2 data;
      varying float power;
      void main(){
        vec4 p = modelViewMatrix * vec4(position,1.);
        vec3 v = mat3(modelViewMatrix) * direction;
        vec2 axis = v.xy * p.z - p.xy * v.z;
        vec2 normal = vec2(-axis.y, axis.x) / max(length(axis), .000001);
        power = dotted ? 1. : clamp(1. - (now-uv.y) / .34, 0., 1.);
        p.xy += normal * uv.x * (dotted ? .017 : mix(.011, .036, power));
        data = uv;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform bool dotted;
      varying vec2 data;
      varying float power;
      void main(){
        float edge = abs(data.x);
        if(dotted){
          float d = length(vec2(edge, (fract(data.y / .062) - .5)*3.7));
          vec3 colour=mix(vec3(.94,1.,.48),vec3(.03,.19,.25),smoothstep(.42,.67,d));
          gl_FragColor = vec4(colour, .98*(1.-smoothstep(.76,1.,d)));
        } else {
          float core = 1. - smoothstep(.08,.53,edge);
          float glow = 1. - smoothstep(.0,1.,edge);
          gl_FragColor = vec4(mix(vec3(.02,.23,.36),vec3(.4,.97,1.),core), power*(.52*core+.63*glow));
        }
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  function reveal(time: number, from: number, to: number) {
    now.value = time;
    const step = (points.length - 1) / (end - start);
    const first = Math.max(0, Math.round((from - start) * step));
    const last = Math.min(points.length - 1, Math.round((to - start) * step));
    geometry.setDrawRange(6 * first, 6 * Math.max(0, last - first));
  }
  return { mesh, reveal };
}

export function flight(
  swing: T.Curve<T.Vector3>,
  duration: number,
  ballAt: (t: number) => T.Vector3,
  release: number,
  contact: number,
) {
  const group = new T.Group();
  const trail = ribbon(swing.getPoints(850), 0, duration, false);
  const toss = ribbon(
    Array.from({ length: 257 }, (_, i) => ballAt(release + ((contact - release) * i) / 256)),
    release,
    contact,
    true,
  );
  const exit = ribbon(
    Array.from({ length: 86 }, (_, i) => ballAt(contact + i * 0.001)),
    contact,
    contact + 0.085,
    true,
  );
  const ball = new T.Mesh(
    new T.SphereGeometry(0.034, 32, 24),
    new T.MeshStandardMaterial({
      color: "#dfff14",
      emissive: "#849307",
      roughness: 1,
    }),
  );
  ball.castShadow = true;
  const edge = new T.Mesh(
    new T.SphereGeometry(0.041, 24, 16),
    new T.MeshBasicMaterial({ color: "#123447", side: T.BackSide, depthWrite: false }),
  );
  edge.renderOrder = 1;
  ball.add(edge);
  // One continuous, curved felt seam.
  const seam = Array.from({ length: 80 }, (_, i) => {
    const t = (i * Math.PI) / 40;
    const a = 0.76 * Math.cos(2 * t);
    return new T.Vector3(Math.cos(t) * Math.cos(a), Math.sin(a), Math.sin(t) * Math.cos(a)).multiplyScalar(0.034);
  });
  ball.add(
    new T.Mesh(
      new T.TubeGeometry(new T.CatmullRomCurve3(seam, true), 96, 0.0014, 5, true),
      new T.MeshBasicMaterial({ color: "#fcffe4" }),
    ),
  );
  ball.rotation.set(0.18, 0.62, 0.65);
  // A faint, depth-tested halo makes a regulation-sized ball legible on phones.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const c = canvas.getContext("2d")!;
  const glow = c.createRadialGradient(32, 32, 7, 32, 32, 32);
  glow.addColorStop(0, "#dfff1570");
  glow.addColorStop(0.34, "#dfff1527");
  glow.addColorStop(1, "#dfff1500");
  c.fillStyle = glow;
  c.fillRect(0, 0, 64, 64);
  const halo = new T.Sprite(
    new T.SpriteMaterial({
      map: new T.CanvasTexture(canvas),
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halo.scale.setScalar(0.235);
  ball.add(halo);
  group.add(trail.mesh, toss.mesh, exit.mesh, ball);
  function update(time: number, position: T.Vector3, trace: boolean, wide: boolean) {
    ball.visible = time <= contact + 0.1;
    ball.position.copy(position);
    trail.mesh.visible = trace && time > 0;
    toss.mesh.visible = trace && time >= release && time <= contact;
    exit.mesh.visible = trace && time > contact && time < contact + 0.12;
    trail.reveal(time, time - 0.34, time);
    // Clear the ascent after the apex so its dots don't cross the face
    // during racket drop and acceleration in the side view.
    const ascent = T.MathUtils.lerp(release, 0.86, T.MathUtils.smoothstep(time, 0.9, 1.12));
    toss.reveal(
      time,
      wide ? ascent : time < 0.5 ? release : contact - 0.13,
      wide || time >= 0.5 ? contact : release + 0.23,
    );
    exit.reveal(time, contact, time);
  }
  return { group, update };
}
