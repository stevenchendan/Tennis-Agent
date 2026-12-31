import * as T from "three";

type Point = [number, number, number];
const { smoothstep, lerp } = T.MathUtils;
const { sin, cos, PI, abs } = Math;

// Author the head in millimetres, with the eyes at y=0 and +z facing forward.
// Each surface shares one draw call, including all the locks of hair.
class Surface {
  positions: number[] = [];
  uv: number[] = [];
  accents: number[] = [];
  indices: number[] = [];

  grid(cols: number, rows: number, point: (u: number, v: number) => void) {
    const start = this.accents.length;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        point(i / cols, j / rows);
        if (!i || !j) continue;
        const d = start + j * (cols + 1) + i,
          b = d - cols - 1;
        this.indices.push(b - 1, b, d, b - 1, d, d - 1);
      }
    }
  }

  add(x: number, y: number, z: number, accent: number, u = 0, v = 0) {
    this.positions.push(x / 1000, y / 1000, z / 1000);
    this.accents.push(accent);
    this.uv.push(u, v);
  }

  mesh(name: string, map: T.Texture | null = null) {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute("accent", new T.Float32BufferAttribute(this.accents, 1));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ name, map, side: T.DoubleSide }));
    mesh.castShadow = true;
    return mesh;
  }
}

// Horizontal sections from chin to crown. The fourth coordinate follows
// the underside of the jaw to the nape, then the back of the skull.
const sections = [
  // y, half width, front, back
  [-109, 0, 72, 72],
  [-107, 14, 79, 55],
  [-101, 26, 83, 31],
  [-92, 37, 82, 7],
  [-80, 49, 81, -16],
  [-73, 55, 83, -30],
  [-67, 59, 86, -43],
  [-63, 61, 85, -52],
  [-60, 62, 86, -59],
  [-53, 65, 84, -70],
  [-47, 67, 83, -77],
  [-40, 69, 84, -84],
  [-30, 73, 86, -91],
  [-18, 76, 87, -97],
  [0, 76, 86, -103],
  [14, 77, 90, -105],
  [32, 78, 91, -103],
  [55, 76, 87, -97],
  [75, 71, 76, -86],
  [94, 59, 58, -68],
  [109, 37, 36, -43],
  [117, 0, 0, 0],
];
const bell = (x: number) => Math.exp(-x * x);
function features() {
  const skin = new Surface();
  skin.grid(112, (sections.length - 1) * 3, (u, v) => {
    const t = v * (sections.length - 1);
    const j = Math.min(Math.floor(t), sections.length - 2);
    const [y, width, front, back] = sections[j].map((n, k) => lerp(n, sections[j + 1][k], t - j));
    const a = (2 * u - 1) * PI,
      c = cos(a);
    const x = width * sin(a),
      side = abs(x);
    const cheek = smoothstep(y, -95, -48) * (1 - smoothstep(y, 22, 78));
    // Flatten the cheek plane and recess the orbits. The nose, philtrum
    // and lower lip have a silhouette even in a pure profile view.
    let z = (front + back + (front - back) * c) / 2;
    if (c > 0) {
      z += 24 * cheek * c * (1 - c * c);
      z -= 3.9 * bell((side - 32) / 17) * bell(y / 10);
      z +=
        11 * bell(x / 8.6) * bell((y + 25) / 27) +
        10 * bell(x / 10.3) * bell((y + 39) / 8.4) +
        4 * bell((side - 10) / 5) * bell((y + 43) / 5);
      z += 2.7 * bell(x / 20) * bell((y + 66) / 8);
    }
    // Fade the frontal artwork into the skin before the temples and jaw.
    const coverage = smoothstep(c, 0.43, 0.71) * smoothstep(y, -99, -84) * (1 - smoothstep(y, 52, 63));
    const tx = x * (5.3 + 0.56 * bell(y / 26));
    skin.add(x, y, z, coverage, (629 + tx) / 1254, 1 - (561 - y * 6.15) / 1254);
  });
  for (const sign of [-1, 1]) {
    skin.grid(32, 20, (u, v) => {
      const a = u * 2 * PI,
        b = (v - 0.5) * PI;
      const x = sin(a) * cos(b),
        y = sin(b),
        z = cos(a) * cos(b);
      skin.add(
        sign * (75 + 13 * x + 3 * y + 6 * z),
        -15 + 27 * y,
        1 - 9 * x + 8 * z - 5 * y,
        smoothstep(z, -0.14, 0.38),
        (627 + sign * (463 + 46 * x + 23 * y)) / 1254,
        1 - (622 - 108 * y) / 1254,
      );
    });
  }
  return skin;
}

function hair() {
  const strands = new Surface();
  // Underlayer, cut higher above the ears and along the forehead.
  strands.grid(84, 26, (u, v) => {
    const a = (2 * u - 1) * PI,
      c = cos(a);
    const start = -1.13 + 0.93 * smoothstep(c, -0.66, 0.06) + 0.75 * smoothstep(c, 0.2, 0.99);
    const b = lerp(start, PI / 2, v);
    strands.add(86 * sin(a) * cos(b), 19 + 114 * sin(b), -10 + 114 * c * cos(b), 0.46);
  });

  // Sweep a lenticular cross-section along each spline. Pigment follows
  // the ridge of the lock so the highlights stay put during an orbit.
  function lock(points: Point[], width: number, depth: number, value: number) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    let axis: T.Vector3, wide: T.Vector3, out: T.Vector3;
    strands.grid(24, 18, (u, t) => {
      if (u === 0) {
        axis = path.getPoint(t);
        const tangent = path.getTangent(t);
        const normal = axis
          .clone()
          .sub(new T.Vector3(0, 10, -8))
          .normalize();
        wide = new T.Vector3().crossVectors(tangent, normal).normalize();
        out = new T.Vector3().crossVectors(wide, tangent);
      }
      const a = 2 * PI * u;
      const size = (0.78 + 0.7 * sin(PI * t)) * Math.pow(1 - t, 0.79);
      const p = axis
        .clone()
        .addScaledVector(wide, width * size * sin(a))
        .addScaledVector(out, depth * size * cos(a) * (0.83 + 0.038 * cos(10 * a)));
      const sheen = bell((t - 0.54 + sin(a) * 0.046) / 0.115) * Math.max(0, cos(a));
      strands.add(
        p.x,
        p.y,
        p.z,
        value * (0.5 + 0.39 * cos(a) + 0.45 * sheen + 0.12 * sin(a * 9) + 0.12 * sin(a * 4)),
      );
    });
  }
  // Broken side part. Alternate broad masses and fine flyaways, with
  // different lengths on either side of the brow.
  lock(
    [
      [21, 96, 33],
      [3, 113, 76],
      [-38, 91, 101],
      [-58, 50, 85],
      [-46, 7, 87],
    ],
    32,
    15,
    1.08,
  );
  lock(
    [
      [16, 99, 42],
      [0, 97, 88],
      [-22, 78, 111],
      [-37, 43, 108],
      [-27, 18, 99],
    ],
    24,
    12,
    1.22,
  );
  lock(
    [
      [12, 92, 56],
      [4, 86, 94],
      [-9, 62, 114],
      [-11, 35, 106],
      [-4, 19, 98],
    ],
    13,
    7,
    0.84,
  );
  lock(
    [
      [-9, 101, 30],
      [-43, 107, 69],
      [-70, 76, 81],
      [-77, 43, 60],
      [-64, -3, 57],
    ],
    29,
    16,
    1.04,
  );
  lock(
    [
      [-37, 99, 19],
      [-66, 100, 46],
      [-84, 64, 48],
      [-80, 29, 27],
      [-75, -20, 28],
    ],
    21,
    12,
    0.91,
  );
  lock(
    [
      [15, 97, 51],
      [33, 108, 79],
      [57, 85, 95],
      [67, 48, 76],
      [59, 10, 71],
    ],
    26,
    12,
    1.1,
  );
  lock(
    [
      [18, 89, 66],
      [24, 82, 97],
      [43, 63, 104],
      [54, 38, 96],
      [48, 19, 86],
    ],
    15,
    8,
    1.24,
  );
  lock(
    [
      [18, 80, 78],
      [17, 66, 101],
      [28, 47, 107],
      [32, 30, 96],
    ],
    7,
    4,
    0.97,
  );
  lock(
    [
      [34, 92, 23],
      [65, 97, 56],
      [81, 61, 60],
      [78, 28, 33],
      [73, -17, 36],
    ],
    24,
    12,
    0.87,
  );
  lock(
    [
      [-31, 106, 47],
      [-44, 96, 87],
      [-68, 74, 101],
      [-74, 42, 89],
    ],
    6,
    4,
    1.21,
  );
  lock(
    [
      [26, 109, 39],
      [53, 104, 70],
      [74, 69, 81],
      [70, 42, 75],
    ],
    9,
    5,
    1.17,
  );
  lock(
    [
      [9, 94, 71],
      [11, 85, 104],
      [4, 58, 116],
      [5, 22, 105],
    ],
    7,
    4,
    1.04,
  );
  lock(
    [
      [-7, 105, 69],
      [-29, 89, 105],
      [-47, 47, 108],
      [-38, 11, 98],
    ],
    8,
    5,
    1.1,
  );
  lock(
    [
      [-21, 96, 88],
      [-48, 72, 100],
      [-64, 49, 92],
      [-63, 22, 77],
    ],
    11,
    5,
    0.94,
  );
  lock(
    [
      [24, 99, 74],
      [43, 86, 100],
      [61, 60, 99],
      [66, 26, 78],
    ],
    8,
    4,
    1.12,
  );
  lock(
    [
      [6, 115, 34],
      [-38, 125, 58],
      [-76, 95, 61],
      [-94, 52, 31],
    ],
    10,
    5,
    0.94,
  );
  lock(
    [
      [24, 110, 45],
      [56, 122, 53],
      [85, 79, 57],
      [87, 58, 47],
    ],
    9,
    4,
    1.02,
  );
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const a = 1.19 + 0.25 * i;
      const p = (angle: number, y: number, radius: number): Point => [
        s * radius * 87 * sin(angle),
        y,
        -8 + radius * 112 * cos(angle),
      ];
      const end = 8 - 67 * smoothstep(i, 0, 3) + 10 * sin(3.6 * i + s);
      lock(
        [
          p(a - 0.69, 98, 0.29),
          p(a - 0.48, 111 + 5 * sin(i), 0.68),
          p(a - 0.22, 73, 1.01),
          p(a + 0.14, 31, 1.044),
          p(a + 0.58, end, 0.76 + 0.035 * cos(i)),
        ],
        26,
        10,
        0.81 + 0.16 * sin(9 * i + s),
      );
    }
    lock(
      [
        [s * 67, 72, 26],
        [s * 85, 48, 35],
        [s * 82, 20, 28],
        [s * 74, -25, 26],
      ],
      20,
      8,
      0.82,
    );
    lock(
      [
        [s * 64, 80, -36],
        [s * 81, 48, -54],
        [s * 85, 22, -61],
        [s * 89, 9, -66],
      ],
      10,
      6,
      0.94,
    );
    lock(
      [
        [s * 60, 28, -46],
        [s * 76, -9, -40],
        [s * 64, -49, -39],
        [s * 68, -59, -46],
      ],
      19,
      10,
      0.68,
    );
  }
  // Fine wisps break up the silhouette at the part and temples.
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const o = 7 * i,
        curl = 6 * sin(4 * i + sign);
      lock(
        [
          [14, 99, 43],
          [sign * (48 + o / 3), 116 + curl, 61 - o],
          [sign * (83 + o / 3), 79 + curl, 55 - o],
          [sign * (89 + curl), 41 + o / 3, 32 - o],
          [sign * (83 + curl), 12 + curl + o / 2, 27 - o],
        ],
        2.25 + i * 0.29,
        1.5,
        0.92,
      );
    }
    lock(
      [
        [11, 107, 62],
        [sign * 28, 93, 103],
        [sign * 48, 71, 111],
        [sign * 45, 41, 103],
        [sign * 37, 13, 96],
      ],
      3,
      2,
      0.91,
    );
    lock(
      [
        [sign * 33, 92, 76],
        [sign * 60, 72, 92],
        [sign * 70, 43, 86],
        [sign * 59, 4, 71],
      ],
      2,
      1.4,
      1.26,
    );
  }
  return strands;
}

export function portrait(head: T.Object3D, texture: T.Texture | null) {
  const face = new T.Group();
  face.position.set(0, 1.565, 0.031);
  const cut = hair().mesh("Locks");
  cut.userData.dye = "hair";
  face.add(features().mesh("Face", texture), cut);
  face.updateMatrixWorld(true);
  head.attach(face);
  return face;
}
