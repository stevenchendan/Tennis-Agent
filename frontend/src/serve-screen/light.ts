import * as T from "three";

declare const SKY_ATLAS: string;

// The original panoramic paintings occupy two halves of a single atlas.
const world = `
  varying vec3 worldPoint;
  uniform sampler2D atlas;
  uniform int look;
  vec3 sky(vec3 rd, float lod) {
    // The paintings stop above the treetops. Continue into a sky dome
    // before the last texel, with no azimuth dependence at the pole.
    float height=smoothstep(.14,.56,rd.y);
    vec3 blue=mix(vec3(.018,.233,.72),vec3(.008,.103,.44),height);
    vec3 dusk=mix(vec3(.076,.069,.24),vec3(.019,.026,.123),height);
    vec3 zenith=look==0 ? blue : dusk;
    if(rd.y>=.294) return zenith;
    float u=.5-(atan(rd.x,rd.z)+.382)*5./6.2831853;
    float v=.35+rd.y*3.15-1.3*max(0.,rd.y-.052);
    if(v<.18) v=.012+.168*exp((v-.18)/.168);
    // Overlap the outer strips, keeping tree trunks out of the join.
    float x=fract(u+.04);
    float start=look==0 ? .18+.1*smoothstep(.48,.88,v) : .09;
    float span=((look==0 ? .835 : .91)-start)/1.08;
    vec2 uv=vec2(start+span*x,(v+(look==0?1.:0.))*.5);
    vec3 color=textureLod(atlas,uv,lod).rgb;
    if(x<.08) color=mix(textureLod(atlas,uv+vec2(span,0.),lod).rgb,color,smoothstep(0.,.08,x));
    return mix(color,zenith,smoothstep(.125,.294,rd.y));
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
