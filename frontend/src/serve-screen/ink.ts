import * as T from "three";

const kit = { shirt: "#fcf8ee", shorts: "#122c40", hair: "#27212c", skin: "#f8c6a9" };

const paint = `
  uniform vec3 trim;
  uniform int cloth;
  varying vec3 rest;
  varying float pigment;
`;

// The jersey bands use undeformed coordinates so the design stays attached
// through shoulder rotation.
const shade = `
  vec3 base=diffuseColor.rgb;
  vec3 p=rest;
  if(cloth==1){
    float side=abs(p.x);
    float seam=length(vec2(p.x,p.z*1.07));
    if(p.y>1.365 && seam<.103) base=trim;
    if(p.y>1.39 && seam<.070) base=trim*.63;
    if(p.y>1.35 && seam>.108 && seam<.114) base=trim;
    if(p.y>1.25 && ((side>.327 && side<.342)||(side>.314 && side<.318))) base=trim;
    if(abs(p.x)<.004 && p.z>.072 && p.y>1.328 && p.y<1.412) base=trim;
    if(abs(p.x)<.007 && p.z>.078 && p.y>1.365 && p.y<1.388) base=vec3(.75,.69,.51);
  }
  if(cloth==2 && (abs(p.x)>.161 || (p.y>.636 && p.y<.645))) base=trim;
  vec3 n=normalize(normal);
  vec3 eye=normalize(vViewPosition);
  vec3 sun=normalize((viewMatrix*vec4(.64,.95,-.48,0.)).xyz);
  float light=dot(n,sun);
  float facing=clamp(dot(n,eye),0.,1.);
  float rim=pow(1.-facing,2.);
  vec3 shadowColor=base*vec3(.55,.58,.71)+vec3(.009,.019,.026);
  float level=.62*smoothstep(-.08,.03,light)+.38*smoothstep(-.15,.9,light);
  vec3 col=mix(shadowColor,base*vec3(1.19,1.08,.97),level);
  col+=rim*vec3(.18,.13,.06)*smoothstep(0.,.8,light);
  col*=mix(.45,1.,smoothstep(.025,.17,facing));
  if(cloth==1){
    // A diffuse fabric ramp keeps the mid-torso free of a hard shadow band.
    float softness=smoothstep(.99,1.16,p.y)*(1.-smoothstep(1.36,1.41,p.y));
    softness*=1.-smoothstep(.14,.23,abs(p.x));
    float diffuseLevel=smoothstep(-.72,.84,light);
    vec3 fabric=base*mix(vec3(.66,.68,.78),vec3(1.12,1.04,.98),diffuseLevel);
    col=mix(col,fabric,.82*softness*smoothstep(.08,.42,facing));
  }
  if(cloth==3 || cloth==5 || cloth==6){
    if(cloth==3) base=mix(vec3(.94,.562,.406),base,pigment);
    float t=.8*smoothstep(-.43,.87,light)+.2*smoothstep(-.2,.25,light);
    vec3 dark=vec3(.75,.58,.59), bright=vec3(1.04,1.006,.97);
    col=base*mix(dark,bright,t);
    if(cloth==3){
      float chin = 1.-smoothstep(1.463,1.511,p.y+0.39*(p.z-.107));
      col*=mix(vec3(1.),vec3(.72,.54,.5),chin);
    }
    if(cloth==5){
      float shade=smoothstep(1.426,1.51,p.y);
      col*=mix(vec3(.98,.94,.92),vec3(.64,.44,.42),shade);
      col*=.85+.15*smoothstep(.007,.029,abs(p.x)-.36*(p.y-1.46));
    }
    col+=rim*vec3(.55,.29,.14)*smoothstep(.0,.75,light);
    col*=mix(.37,1.,smoothstep(.015,.19,facing));
  }
  if(cloth==4){
    float value=max(.1,pigment);
    col=base*(.16+value*(.41+.88*smoothstep(-.3,.94,light)));
    col+=vec3(.073,.069,.089)*max(0.,value-.76)*(.25+.75*smoothstep(-.4,.75,light));
    col+=rim*vec3(.26,.19,.16)*smoothstep(.03,.83,light);
  }
  outgoingLight=col;
  #include <opaque_fragment>
`;

export function ink(root: T.Group, racket: T.Group) {
  const trim = { value: new T.Color("#165e58") };
  root.updateMatrixWorld(true);
  root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh) || !mesh.visible) return;
    if (racket.children.includes(mesh)) return;
    const source = mesh.material;
    const name = source.name;
    const cloth = ["", "Jersey", "Shorts", "Face", "Locks", "Neck", "Skin"].indexOf(name);
    const pigment: keyof typeof kit | undefined =
      cloth === 1 ? "shirt" : cloth === 2 ? "shorts" : name === "Skin" ? "skin" : mesh.userData.dye;
    const material = new T.MeshToonMaterial({ name, color: source.color, map: source.map, side: source.side });
    mesh.material = material;
    if (pigment) material.color.set(kit[pigment]);
    const bind = mesh.matrixWorld.clone();
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { trim, cloth: { value: cloth }, before: { value: bind } });
      shader.vertexShader =
        "uniform mat4 before; varying vec3 rest; attribute float accent; varying float pigment;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nrest=(before*vec4(position,1.)).xyz; pigment=accent;",
        );
      shader.fragmentShader = paint + shader.fragmentShader.replace("#include <opaque_fragment>", shade);
    };
    if (!(mesh instanceof T.SkinnedMesh)) return;
    const edge = new T.MeshBasicMaterial({ side: T.BackSide, color: "#312539" });
    edge.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { before: { value: bind }, cloth: { value: cloth } });
      shader.vertexShader =
        "uniform int cloth; uniform mat4 before;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `
        #include <project_vertex>
        vec3 vn=normalize(normalMatrix*objectNormal);
        float width=.004;
        if(cloth==1){
          // Keep the reverse shell inside the tight folds under the sleeves.
          vec3 p=(before*vec4(position,1.)).xyz;
          float side=abs(p.x);
          float crease=smoothstep(.11,.17,side)*(1.-smoothstep(.28,.34,side))*(1.-smoothstep(1.32,1.39,p.y));
          width*=1.-.85*crease;
          mvPosition.z-=.003+.009*crease;
          gl_Position=projectionMatrix*mvPosition;
        }
        gl_Position.xy+=vn.xy*width*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
      `,
        );
    };
    const shell = new T.SkinnedMesh(mesh.geometry, edge);
    shell.frustumCulled = false;
    shell.bind(mesh.skeleton, mesh.bindMatrix);
    shell.matrix.copy(mesh.matrix);
    shell.matrixAutoUpdate = false;
    mesh.parent!.add(shell);
  });
}
