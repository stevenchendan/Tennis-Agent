import * as T from "three";

declare const SKY_ATLAS: string;

// Both the backdrop and its reflection use the same world-space azimuth.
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

// One reflected ray per court fragment. Intersect moving capsule proxies in
// metres rather than tracing the full triangle mesh of the skinned athlete.
const reflection =
  world +
  `
  uniform vec4 startPoint[16];
  uniform vec3 endPoint[16];
  uniform sampler2D athlete;
  uniform vec2 size;
  float sphereHit(vec3 offset, vec3 dir, float r) {
    float p=dot(offset,dir), q=p*p-dot(offset,offset)+r*r;
    if(q<0.) return 100.;
    float t=-p-sqrt(q);
    return t>.001?t:100.;
  }
  float hit(vec3 ro,vec3 rd,vec4 a,vec3 b){
    vec3 pa=ro-a.xyz, ab=b-a.xyz;
    float l=dot(ab,ab);
    if(l<.000001) return sphereHit(pa,rd,a.w);
    float dr=dot(ab,rd), dp=dot(ab,pa);
    float u=l-dr*dr, v=l*dot(pa,rd)-dp*dr;
    float discr=v*v-u*(l*(dot(pa,pa)-a.w*a.w)-dp*dp);
    if(discr<0. || u<.0000001) return 100.;
    float t=(-v-sqrt(discr))/u, y=dp+t*dr;
    if(y>0. && y<l) return t>.001?t:100.;
    return sphereHit(y<=0.?pa:ro-b,rd,a.w);
  }
  float hash(vec2 p){ return fract(52.982*fract(dot(p,vec2(.06711,.00584)))); }
  vec3 studioLight(vec3 ro,vec3 rd) {
    vec3 wall=vec3(rd.x>0.?9.3:-12.3,0.,rd.z>0.?8.025:-31.975);
    vec2 distances=(wall.xz-ro.xz)/(rd.xz+vec2(.000001));
    vec3 p=ro+rd*min(distances.x,distances.y);
    float strip=exp(-abs(p.y-2.78)*4.)+.28*exp(-p.y*6.);
    float vertical=pow(abs(cos((p.x+p.z)*1.52)),18.);
    return vec3(.011,.035,.11)+vec3(.02,.54,.92)*strip+vec3(.27,.12,.65)*vertical*.15;
  }
  void main(){
    vec3 ro=worldPoint;
    vec3 ray=normalize(ro-cameraPosition);
    vec3 rd=reflect(ray,vec3(0.,1.,0.));
    float grain=hash(gl_FragCoord.xy)-.5;
    rd=normalize(rd+vec3(grain*.012,grain*.022,0.));
    vec3 tint=look==2?studioLight(ro,rd):sky(rd,3.35);
    float fresnel=pow(1.-abs(ray.y),3.);
    float alpha=(look==0?.065:look==1?.19:.28)+fresnel*.20;
    if(look==1) tint+=pow(max(0.,dot(rd,normalize(vec3(-.049,.18,1.)))),220.)*vec3(1.,.48,.20);
    vec3 delta=ro-vec3(0.,1.35,0.);
    float nearLine=length(cross(delta,rd));
    if(nearLine<2.35) {
      float best=100.;
      for(int i=0;i<16;i++) {
        float t=hit(ro,rd,startPoint[i],endPoint[i]);
        best=min(best,t);
      }
      // Use the deformed silhouette for coverage and colour, and the traced
      // hit distance to soften geometry farther from the reflecting surface.
      vec2 uv=gl_FragCoord.xy/size;
      uv.y=1.-uv.y;
      float fade=best<99.?exp(-.42*best):.4;
      vec2 jitter=vec2(grain,hash(gl_FragCoord.yx)-.5)*(.007-.005*fade);
      vec4 image=texture2D(athlete,uv+jitter);
      tint=mix(tint,image.rgb*.62,image.a*(.4+.6*fade));
      alpha+=image.a*(.07+.31*fade);
    }
    gl_FragColor=vec4(tint,alpha);
    #include <colorspace_fragment>
  }`;

export async function environment() {
  const atlas = await new T.TextureLoader().loadAsync(SKY_ATLAS);
  atlas.colorSpace = T.SRGBColorSpace;
  const look = { value: 0 };
  const common = { atlas: { value: atlas }, look };
  const panorama = new T.Mesh(
    new T.SphereGeometry(65, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: common,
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
  const a = Array.from({ length: 16 }, () => new T.Vector4());
  const b = Array.from({ length: 16 }, () => new T.Vector3());
  const target = new T.WebGLRenderTarget(1, 1);
  const mirror = new T.PerspectiveCamera();
  const size = new T.Vector2();
  const gloss = new T.Mesh(
    new T.PlaneGeometry(21.6, 40),
    new T.ShaderMaterial({
      uniforms: {
        ...common,
        startPoint: { value: a },
        endPoint: { value: b },
        athlete: { value: target.texture },
        size: { value: size },
      },
      vertexShader,
      fragmentShader: reflection,
      transparent: true,
      depthWrite: false,
    }),
  );
  gloss.rotation.x = -Math.PI / 2;
  gloss.position.set(-1.5, 0, -11.975);
  gloss.renderOrder = -2;
  const connect = (i: number, start: T.Vector3, end: T.Vector3, r: number) => {
    a[i].set(start.x, start.y, start.z, r);
    b[i].copy(end);
  };
  function update(index: number, j: T.Vector3[], tip: T.Vector3, ball: T.Vector3) {
    look.value = index;
    panorama.visible = index !== 2;
    connect(0, j[0], j[1], 0.185);
    connect(1, j[10], j[13], 0.138);
    connect(2, j[3], j[3], 0.124);
    connect(3, j[2], j[3], 0.071);
    for (const side of [0, 1]) {
      const arm = 4 + 3 * side,
        leg = 10 + 3 * side;
      connect(4 + side, j[arm], j[arm + 1], 0.061);
      connect(6 + side, j[arm + 1], j[arm + 2], 0.044);
      connect(8 + side, j[leg], j[leg + 1], 0.084);
      connect(10 + side, j[leg + 1], j[leg + 2], 0.058);
      connect(12 + side, j[leg + 2], j[leg + 2].clone().add(new T.Vector3(0, -0.033, -0.107)), 0.065);
    }
    connect(14, j[9], tip, 0.025);
    connect(15, ball, ball, 0.034);
  }
  // Reflect the camera across the ground plane. Rasterize only the live
  // player and equipment at reduced resolution, without annotations.
  function capture(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera, w: number, h: number) {
    const scale = Math.min(0.65, Math.sqrt(280000 / (w * h)));
    size.set(w, h);
    target.setSize(Math.round(w * scale), Math.round(h * scale));
    mirror.copy(camera);
    mirror.position.y *= -1;
    mirror.quaternion.x *= -1;
    mirror.quaternion.z *= -1;
    mirror.updateMatrixWorld();
    renderer.setRenderTarget(target);
    renderer.render(scene, mirror);
    renderer.setRenderTarget(null);
  }
  return { panorama, gloss, update, capture };
}

export const kits = [
  { shirt: "#fff5db", shorts: "#144455", trim: "#d84a32", hair: "#433038", skin: "#f5b77e" },
  { shirt: "#28559f", shorts: "#151c4b", trim: "#ffb858", hair: "#211c40", skin: "#f2ad85" },
  { shirt: "#fb5146", shorts: "#171932", trim: "#efffff", hair: "#111932", skin: "#ffc59c" },
];
