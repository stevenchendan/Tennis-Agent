import * as T from "three";

declare const LAKE_MAP: string;

const world = `
  varying vec3 worldPoint;
  uniform sampler2D lake;
  vec3 sky(vec3 rd, float lod) {
    // The painting stops above the treetops. Continue into a sky dome
    // before the last texel, with no azimuth dependence at the pole.
    float height=smoothstep(.14,.56,rd.y);
    vec3 zenith=mix(vec3(.018,.233,.72),vec3(.008,.103,.44),height);
    if(rd.y>=.294) return zenith;
    float u=.5-(atan(rd.x,rd.z)+.382)*5./6.2831853;
    float v=.35+rd.y*3.15-1.3*max(0.,rd.y-.052);
    if(v<.18) v=.012+.168*exp((v-.18)/.168);
    // Overlap the outer strips, keeping tree trunks out of the join.
    float x=fract(u+.04);
    float start=.18+.1*smoothstep(.48,.88,v);
    float span=(.835-start)/1.08;
    vec2 uv=vec2(start+span*x,v);
    vec3 color=textureLod(lake,uv,lod).rgb;
    if(x<.08) color=mix(textureLod(lake,uv+vec2(span,0.),lod).rgb,color,smoothstep(0.,.08,x));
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
  const lake = await new T.TextureLoader().loadAsync(LAKE_MAP);
  lake.colorSpace = T.SRGBColorSpace;
  const panorama = new T.Mesh(
    new T.SphereGeometry(65, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { lake: { value: lake } },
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
  return panorama;
}
