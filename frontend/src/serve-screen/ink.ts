import * as T from "three";
import { kits } from "./light";

const paint = `
  uniform int styleId;
  uniform vec3 trim;
  uniform int cloth;
  varying vec3 rest;
`;

// The jersey bands use undeformed coordinates so the design stays attached
// through shoulder rotation. The three palettes have distinct light ramps.
const shade = `
  vec3 base=diffuseColor.rgb;
  vec3 p=rest;
  if(cloth==1){
    float seam=length(vec2(p.x,(p.y-1.462)*1.3));
    float side=abs(p.x);
    bool sleeve=side>.326 && side<.35 && p.y>1.25;
    if(sleeve || seam<.122) base=trim;
    if(styleId==0 && p.y>1.16 && p.y<1.18 && side<.23) base=trim;
    if(styleId==1 && (abs(p.y-.48*p.x-1.235)<.041 || abs(p.y-.48*p.x-1.17)<.007)) base=trim;
    if(styleId==2 && p.y>.96 && p.y<1.38 && side>.105 && side<.22) base=vec3(.016,.02,.049);
    if(side<.14 && p.z>.034 && abs(p.x-.084)<.025 && abs(p.y-1.298-.35*(p.x-.084))<.007)base=trim;
  }
  if(cloth==2 && (abs(p.x)>.161 || (p.y>.636 && p.y<.645))) base=trim;
  vec3 n=normalize(normal);
  vec3 eye=normalize(vViewPosition);
  vec3 sun=normalize((viewMatrix*vec4(styleId==1?vec3(-.6,.72,.99):vec3(.64,.95,-.48),0.)).xyz);
  float light=dot(n,sun);
  float facing=clamp(dot(n,eye),0.,1.);
  float rim=pow(1.-facing,2.);
  vec3 col;
  if(styleId==0) {
    vec3 dark=base*vec3(.55,.58,.71)+vec3(.009,.019,.026);
    float level=.62*smoothstep(-.08,.03,light)+.38*smoothstep(-.15,.9,light);
    col=mix(dark,base*vec3(1.19,1.08,.97),level);
    col+=rim*vec3(.18,.13,.06)*smoothstep(0.,.8,light);
    col*=mix(.45,1.,smoothstep(.025,.17,facing));
  } else if(styleId==1) {
    float level=.56*smoothstep(-.19,-.12,light)+.44*smoothstep(-.27,.75,light);
    col=base*mix(vec3(.55,.43,.67),vec3(1.39,.87,.63),level)+vec3(.012,.009,.037);
    col+=vec3(1.25,.53,.19)*rim*smoothstep(-.55,.28,light)+rim*vec3(.09,.02,.09);
  } else {
    float value=light+.04*sin(gl_FragCoord.x*2.)*sin(gl_FragCoord.y*2.);
    col=base*(.19+.54*step(-.12,value)+.42*step(.64,value));
    col+=vec3(.0,.67,1.)*smoothstep(.45,.58,rim)*step(.05,n.x);
    col=mix(vec3(.006,.007,.024),col,smoothstep(.10,.19,facing));
  }
  outgoingLight=col;
  #include <opaque_fragment>
`;

export function ink(root: T.Group, racket: T.Group) {
  const styleId = { value: 0 },
    trim = { value: new T.Color() };
  const palette: Array<[T.MeshToonMaterial, keyof (typeof kits)[number]]> = [];
  const outlines: T.SkinnedMesh[] = [];
  root.updateMatrixWorld(true);
  root.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh) || !mesh.visible) return;
    if (racket.children.includes(mesh)) return;
    const source = mesh.material;
    const name = source.name;
    const cloth = name === "Jersey" ? 1 : name === "Shorts" ? 2 : 0;
    const pigment = cloth === 1 ? "shirt" : cloth === 2 ? "shorts" : name === "Skin" ? "skin" : mesh.userData.dye;
    const material = new T.MeshToonMaterial({ name, color: source.color, map: source.map, side: source.side });
    mesh.material = material;
    if (pigment) palette.push([material, pigment]);
    const bind = mesh.matrixWorld.clone();
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { styleId, trim, cloth: { value: cloth }, before: { value: bind } });
      shader.vertexShader =
        "uniform mat4 before; varying vec3 rest;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nrest=(before*vec4(position,1.)).xyz;",
        );
      shader.fragmentShader = paint + shader.fragmentShader.replace("#include <opaque_fragment>", shade);
    };
    if (!(mesh instanceof T.SkinnedMesh)) return;
    const edge = new T.MeshBasicMaterial({ side: T.BackSide, color: "#16172e" });
    edge.onBeforeCompile = (shader) => {
      shader.uniforms.styleId = styleId;
      shader.vertexShader =
        "uniform int styleId;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `
        #include <project_vertex>
        vec3 vn=normalize(normalMatrix*objectNormal);
        gl_Position.xy+=vn.xy*(styleId==2?.012:styleId==1?.005:.0075)*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
      `,
        );
    };
    const shell = new T.SkinnedMesh(mesh.geometry, edge);
    shell.frustumCulled = false;
    shell.bind(mesh.skeleton, mesh.bindMatrix);
    shell.matrix.copy(mesh.matrix);
    shell.matrixAutoUpdate = false;
    mesh.parent!.add(shell);
    outlines.push(shell);
  });
  return (id: number) => {
    styleId.value = id;
    trim.value.set(kits[id].trim);
    for (const [m, key] of palette) m.color.set(kits[id][key]);
    for (const m of outlines) (m.material as T.MeshBasicMaterial).color.set(id === 2 ? "#090921" : "#312539");
  };
}
