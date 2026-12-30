import * as T from 'three'

const screenVertex = /* glsl */ `
varying vec2 uv_;
void main(){
  uv_=uv;
  gl_Position=vec4(position.xy,0.,1.);
}
`
// Glowing parts mark themselves in the scene's alpha. Very bright pixels bloom too.
const brightFragment = /* glsl */ `
varying vec2 uv_;
uniform sampler2D source;
uniform vec2 texel;
vec3 pick(vec2 at){
  vec4 s=texture2D(source,at);
  float l=max(s.r,max(s.g,s.b));
  // A soft shoulder as well, like light spreading in film: pale sky and lit haze bleed a little.
  return s.rgb*(smoothstep(.8,1.05,l)*.42+smoothstep(.55,.95,l)*.06+clamp(s.a-.07,0.,1.)*1.1);
}
void main(){
  vec3 c=pick(uv_+texel*vec2(-1.,-1.))+pick(uv_+texel*vec2(1.,-1.))
    +pick(uv_+texel*vec2(-1.,1.))+pick(uv_+texel*vec2(1.,1.));
  gl_FragColor=vec4(c*.25,1.);
}
`
const downFragment = /* glsl */ `
varying vec2 uv_;
uniform sampler2D source;
uniform vec2 texel;
void main(){
  vec3 c=texture2D(source,uv_).rgb*4.;
  c+=texture2D(source,uv_+texel*vec2(-1.,-1.)).rgb+texture2D(source,uv_+texel*vec2(1.,-1.)).rgb
    +texture2D(source,uv_+texel*vec2(-1.,1.)).rgb+texture2D(source,uv_+texel*vec2(1.,1.)).rgb;
  gl_FragColor=vec4(c*.125,1.);
}
`
const upFragment = /* glsl */ `
varying vec2 uv_;
uniform sampler2D source;
uniform sampler2D wide;
uniform vec2 texel;
void main(){
  vec3 c=texture2D(wide,uv_+texel*vec2(-1.,0.)).rgb+texture2D(wide,uv_+texel*vec2(1.,0.)).rgb
    +texture2D(wide,uv_+texel*vec2(0.,-1.)).rgb+texture2D(wide,uv_+texel*vec2(0.,1.)).rgb;
  c=c*.166+(texture2D(wide,uv_+texel*vec2(-.7,-.7)).rgb+texture2D(wide,uv_+texel*vec2(.7,-.7)).rgb
    +texture2D(wide,uv_+texel*vec2(-.7,.7)).rgb+texture2D(wide,uv_+texel*vec2(.7,.7)).rgb)*.083;
  gl_FragColor=vec4(texture2D(source,uv_).rgb+c,1.);
}
`
// Ink, glow and the grade. The ink follows steps in depth (outlines) and folds in
// the surface (creases), thins with distance and stays off the grass and the sky.
const inkFragment = /* glsl */ `
varying vec2 uv_;
uniform sampler2D source;
uniform sampler2D depth;
uniform sampler2D glow;
uniform vec2 texel;
uniform vec2 range;
uniform vec4 lens;
uniform float strength;
uniform float ink;
uniform float grey;
uniform float fade;
uniform vec3 wash;
uniform float washAmount;
uniform vec3 lows;
uniform vec3 highs;
uniform float curve;
float far(vec2 at){
  float z=texture2D(depth,at).r*2.-1.;
  return 2.*range.x*range.y/(range.y+range.x-z*(range.y-range.x));
}
vec3 place(vec2 at,float d){
  return vec3((at*2.-1.)*lens.xy*d,-d);
}
void main(){
  vec4 scene=texture2D(source,uv_);
  vec3 c=scene.rgb;
  float d=far(uv_);
  float line=0.;
  vec2 o=texel*lens.z;
  vec4 s0=texture2D(source,uv_+o*vec2(1.,1.)),s1=texture2D(source,uv_+o*vec2(-1.,-1.)),
    s2=texture2D(source,uv_+o*vec2(1.,-1.)),s3=texture2D(source,uv_+o*vec2(-1.,1.));
  // Far off, the picture softens as it would through air and a lens, so distant grass,
  // water and edges stop shimmering. The four taps are the ones the ink reads anyway.
  float air=smoothstep(30.,120.,d)*step(d,range.y*.93);
  c=mix(c,(s0.rgb+s1.rgb+s2.rgb+s3.rgb)*.25,air*.55);
  // Grass is left unlined, and so is whatever shows between its blades.
  vec4 turf=vec4(s0.a,s1.a,s2.a,s3.a);
  // A single covered sample out of four can resolve to just 2/255, and
  // filtering a diagonal tap can halve it again. Ink here flickers as the tips move.
  const float blade=0.003;
  vec4 blades=step(blade,turf)*step(turf,vec4(.05));
  float lawn=max(max(blades.x,blades.y),max(blades.z,blades.w));
  if(d<range.y*.93 && lawn<.5 && (scene.a<blade || scene.a>.05)){
    float a=far(uv_+o*vec2(1.,1.)),b=far(uv_+o*vec2(-1.,-1.));
    float e=far(uv_+o*vec2(1.,-1.)),f=far(uv_+o*vec2(-1.,1.));
    // A surface seen edge-on has a steady slope, so only the change of slope counts.
    float step=(abs(a+b-2.*d)+abs(e+f-2.*d))/d;
    float nearest=min(d,min(min(a,b),min(e,f)));
    // Only real steps in depth, the outline of a thing against what lies behind it.
    float edge=smoothstep(.025,.08,step);
    vec3 p=place(uv_,d);
    vec3 n0=normalize(cross(place(uv_+o*vec2(1.,0.),far(uv_+o*vec2(1.,0.)))-p,place(uv_+o*vec2(0.,1.),far(uv_+o*vec2(0.,1.)))-p));
    vec3 n1=normalize(cross(p-place(uv_-o*vec2(1.,0.),far(uv_-o*vec2(1.,0.))),p-place(uv_-o*vec2(0.,1.),far(uv_-o*vec2(0.,1.)))));
    // Creases inside a shape only close up, and faintly.
    float fold=smoothstep(.55,.95,1.-dot(n0,n1))*(1.-smoothstep(4.,13.,d))*.3*(1.-edge);
    // The ink thins into the air: full near, gone by the middle distance.
    line=max(edge,fold)*(1.-smoothstep(9.,52.,nearest))*ink;
  }
  // A deep, cool shade of the colour underneath, never flat black.
  c=mix(c,c*vec3(.3,.29,.38)+vec3(.008,.008,.02),line*.9);
  c+=texture2D(glow,uv_).rgb*strength;
  c=1.-exp(-c*1.2);
  c=mix(c,c*c*(3.-2.*c),curve);
  float l=dot(c,vec3(.299,.587,.114));
  // Dull colours gain the most, so the saturated rooms are not pushed further.
  float chroma=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
  c=mix(vec3(l),c,(1.06+.24*(1.-smoothstep(.0,.42,chroma)))*(1.-grey));
  // Each room splits its shadows and its lights a little apart in hue.
  c*=mix(lows,highs,smoothstep(.04,.7,l));
  // Film: blacks sit on a cool floor instead of clipping, and the brightest parts roll off warm.
  c=c*.955+vec3(.012,.016,.026)*(1.-l);
  c=mix(c,c*vec3(1.02,1.,.96),smoothstep(.6,1.,l));
  vec2 v=uv_-.5;
  float corner=dot(v,v);
  c*=1.-.5*smoothstep(.14,.66,corner);
  c=mix(c,wash,washAmount);
  c*=1.-fade;
  gl_FragColor=vec4(c,dot(c,vec3(.299,.587,.114)));
}
`
// Smooth the stair-steps left on edges, using the brightness stored in alpha.
const smoothFragment = /* glsl */ `
varying vec2 uv_;
uniform sampler2D source;
uniform vec2 texel;
float hash12(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
void main(){
  vec4 m=texture2D(source,uv_);
  float nw=texture2D(source,uv_+texel*vec2(-1.,-1.)).a,ne=texture2D(source,uv_+texel*vec2(1.,-1.)).a;
  float sw=texture2D(source,uv_+texel*vec2(-1.,1.)).a,se=texture2D(source,uv_+texel*vec2(1.,1.)).a;
  float lo=min(m.a,min(min(nw,ne),min(sw,se))),hi=max(m.a,max(max(nw,ne),max(sw,se)));
  vec2 dir=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se));
  float reduce=max((nw+ne+sw+se)*.03125,.0078);
  dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+reduce),-8.,8.)*texel;
  vec4 a=.5*(texture2D(source,uv_+dir*(1./3.-.5))+texture2D(source,uv_+dir*(2./3.-.5)));
  vec4 b=a*.5+.25*(texture2D(source,uv_-dir*.5)+texture2D(source,uv_+dir*.5));
  vec3 c=(b.a<lo || b.a>hi)?a.rgb:b.rgb;
  gl_FragColor=vec4(c+(hash12(gl_FragCoord.xy)-.5)*.009,1.);
}
`
// Cool shadows against the village sunrise, slate on the moor, sea green by
// the causeway. The three rooms each have their own pools of coloured light.
const looks: Record<number, [number[], number[], number]> = {
  0: [[0.9, 1.01, 1.095], [1.06, 1.005, 0.93], 0.34],
  1: [[0.89, 0.985, 1.09], [1.04, 1.015, 0.965], 0.33],
  2: [[0.86, 1.015, 1.08], [1.045, 1.01, 0.975], 0.32],
  3: [[0.9, 0.99, 1.08], [1.03, 1, 0.97], 0.34],
  4: [[1, 0.92, 1.05], [1.04, 1, 0.94], 0.34],
  5: [[0.92, 0.95, 1.09], [1.05, 1.01, 0.92], 0.32],
}
const plain: [number[], number[], number] = [[1, 1, 1], [1, 1, 1], 0.28]

function pass(fragmentShader: string, uniforms: Record<string, T.IUniform>) {
  return new T.ShaderMaterial({
    vertexShader: screenVertex,
    fragmentShader,
    uniforms,
    depthTest: false,
    depthWrite: false,
  })
}

// Scene to an offscreen target with its depth, a small pyramid of blurs for the
// glow, then ink and grade, then edge smoothing to the screen.
export class Post {
  private target: T.WebGLRenderTarget
  private graded: T.WebGLRenderTarget
  private mips: T.WebGLRenderTarget[] = []
  private ups: T.WebGLRenderTarget[] = []
  private quad = new T.Mesh(new T.PlaneGeometry(2, 2))
  private stage = new T.Scene()
  private eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private bright = pass(brightFragment, { source: { value: null }, texel: { value: new T.Vector2() } })
  private down = pass(downFragment, { source: { value: null }, texel: { value: new T.Vector2() } })
  private up = pass(upFragment, {
    source: { value: null },
    wide: { value: null },
    texel: { value: new T.Vector2() },
  })
  final = pass(inkFragment, {
    source: { value: null },
    depth: { value: null },
    glow: { value: null },
    texel: { value: new T.Vector2() },
    range: { value: new T.Vector2() },
    lens: { value: new T.Vector4() },
    strength: { value: 0.55 },
    ink: { value: 0.8 },
    grey: { value: 0 },
    fade: { value: 0 },
    wash: { value: new T.Color(1, 1, 1) },
    washAmount: { value: 0 },
    lows: { value: new T.Vector3(1, 1, 1) },
    highs: { value: new T.Vector3(1, 1, 1) },
    curve: { value: 0.34 },
  })
  private smooth = pass(smoothFragment, { source: { value: null }, texel: { value: new T.Vector2() } })
  private levels: number
  constructor(
    private renderer: T.WebGLRenderer,
    touch: boolean,
  ) {
    this.levels = touch ? 4 : 5
    this.quad.frustumCulled = false
    this.stage.add(this.quad)
    const float =
      renderer.extensions.has('EXT_color_buffer_float') ||
      renderer.extensions.has('EXT_color_buffer_half_float')
    const type = float && !touch ? T.HalfFloatType : T.UnsignedByteType
    // The scene is drawn multisampled, so silhouettes, thin branches and grass blades come out
    // smooth instead of stepped; the depth the ink reads is resolved from it as well.
    this.target = new T.WebGLRenderTarget(4, 4, { depthTexture: new T.DepthTexture(4, 4), samples: 4 })
    this.target.texture.minFilter = this.target.texture.magFilter = T.LinearFilter
    this.graded = new T.WebGLRenderTarget(4, 4, { depthBuffer: false })
    for (let i = 0; i < this.levels; i++) {
      this.mips.push(new T.WebGLRenderTarget(4, 4, { depthBuffer: false, type }))
      this.ups.push(new T.WebGLRenderTarget(4, 4, { depthBuffer: false, type }))
    }
  }
  resize() {
    const size = this.renderer.getDrawingBufferSize(new T.Vector2())
    this.target.setSize(size.x, size.y)
    this.graded.setSize(size.x, size.y)
    let w = size.x,
      h = size.y
    for (let i = 0; i < this.levels; i++) {
      w = Math.max(2, Math.round(w / 2))
      h = Math.max(2, Math.round(h / 2))
      this.mips[i].setSize(w, h)
      this.ups[i].setSize(w, h)
    }
  }
  private run(material: T.ShaderMaterial, to: T.WebGLRenderTarget | null) {
    this.quad.material = material
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.stage, this.eye)
  }
  /** Builds the shaders of everything in the scene, drawn yet or not, so none is built in the middle of a fight. */
  warm(scene: T.Scene, camera: T.PerspectiveCamera) {
    this.renderer.setRenderTarget(this.target)
    this.renderer.compile(scene, camera)
    this.renderer.setRenderTarget(null)
  }
  render(scene: T.Scene, camera: T.PerspectiveCamera, area = -1) {
    const r = this.renderer,
      t = this.target,
      [lows, highs, curve] = looks[area] ?? plain,
      u = this.final.uniforms
    u.lows.value.fromArray(lows)
    u.highs.value.fromArray(highs)
    u.curve.value = curve
    r.setRenderTarget(t)
    r.render(scene, camera)
    let from: T.WebGLRenderTarget = t
    for (let i = 0; i < this.levels; i++) {
      const m = i ? this.down : this.bright
      m.uniforms.source.value = from.texture
      m.uniforms.texel.value.set(0.5 / from.width, 0.5 / from.height).multiplyScalar(i ? 2 : 1)
      this.run(m, this.mips[i])
      from = this.mips[i]
    }
    let wide = this.mips[this.levels - 1]
    for (let i = this.levels - 2; i >= 0; i--) {
      const u = this.up.uniforms
      u.source.value = this.mips[i].texture
      u.wide.value = wide.texture
      u.texel.value.set(1 / wide.width, 1 / wide.height)
      this.run(this.up, this.ups[i])
      wide = this.ups[i]
    }
    const f = this.final.uniforms,
      tan = Math.tan((camera.fov * Math.PI) / 360)
    f.source.value = t.texture
    f.depth.value = t.depthTexture
    f.glow.value = wide.texture
    f.texel.value.set(1 / t.width, 1 / t.height)
    f.range.value.set(camera.near, camera.far)
    // Line weight follows the picture's height, so it reads the same on any screen.
    f.lens.value.set(tan * camera.aspect, tan, Math.max(1, t.height / 820), 0)
    this.run(this.final, this.graded)
    this.smooth.uniforms.source.value = this.graded.texture
    this.smooth.uniforms.texel.value.set(1 / t.width, 1 / t.height)
    this.present()
  }
  /** Present the last graded picture again without rerunning the scene or its effects. */
  present() {
    this.run(this.smooth, null)
  }
}
