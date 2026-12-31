import * as T from "three";

declare const SKY_ATLAS: string;

// The original panoramic paintings occupy two halves of a single atlas.
const world = `
  varying vec3 worldPoint;
  uniform sampler2D atlas;
  uniform int look;
  vec3 sky(vec3 rd, float lod) {
    float u=.5-(atan(rd.x,rd.z)+.382)*.95492966;
    float v=.35+rd.y*3.15;
    if(v<.18) v=.012+.168*exp((v-.18)/.168);
    if(v>.84) v=.988-.148*exp((.84-v)/.148);
    vec2 uv=vec2(1.-abs(mod(u,2.)-1.),(v+(look==0?1.:0.))*.5);
    return textureLod(atlas, uv, lod).rgb;
  }
`;

const vertexShader = `
  varying vec3 worldPoint;
  void main(){
    vec4 p = modelMatrix*vec4(position,1.);
    worldPoint = p.xyz;
    gl_Position = projectionMatrix*viewMatrix*p;
  }`;

export async function environment() {
  const atlas = await new T.TextureLoader().loadAsync(SKY_ATLAS);
  atlas.colorSpace = T.SRGBColorSpace;
  const look = { value: 0 };
  const panorama = new T.Mesh(
    new T.SphereGeometry(65, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { atlas: { value: atlas }, look },
      vertexShader,
      fragmentShader:
        world +
        `
    void main(){
      gl_FragColor=vec4(sky(normalize(worldPoint-cameraPosition),1.25),1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  panorama.renderOrder = -10;
  return { panorama, look };
}

export const kits = [
  { shirt: "#fcf8ee", shorts: "#122c40", trim: "#165e58", hair: "#27212c", skin: "#f8c6a9" },
  { shirt: "#28559f", shorts: "#151c4b", trim: "#ffb858", hair: "#211b32", skin: "#f6bda3" },
  { shirt: "#fb5146", shorts: "#171932", trim: "#efffff", hair: "#111932", skin: "#fbc5a2" },
];
