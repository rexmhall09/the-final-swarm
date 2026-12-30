import * as T from 'three'
import { V, clamp } from '../game/math'
import { rgb } from '../render/paint'

// The ending's air: billboards for light (added) and for smoke, cloud and ash (laid over),
// and a sky of its own whose cloud can be lit from several places at once and torn open.

const noise = /* glsl */ `
float h12(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float vn(vec2 p){
  vec2 a=floor(p),b=fract(p);
  b=b*b*(3.-2.*b);
  return mix(mix(h12(a),h12(a+vec2(1,0)),b.x),mix(h12(a+vec2(0,1)),h12(a+vec2(1,1)),b.x),b.y);
}
`
const spriteVertex = /* glsl */ `
attribute vec3 at;
attribute vec4 size;
attribute vec4 tint;
attribute vec4 heat;
varying vec2 vUv;
varying vec4 vTint;
varying vec4 vHeat;
varying float vSeed;
void main(){
  vUv=position.xy*2.;
  vTint=tint;
  vHeat=heat;
  vSeed=size.w;
  float c=cos(size.z),s=sin(size.z);
  vec2 q=position.xy*size.xy;
  vec4 p=viewMatrix*vec4(at,1.);
  p.xy+=vec2(c*q.x-s*q.y,s*q.x+c*q.y);
  gl_Position=projectionMatrix*p;
}`
// Light: a soft round glow (shape 0), a thin ring (1), a hot point with a long soft skirt (2),
// a streak with a bright core (3). Alpha is what the bloom reads.
const glowFragment =
  noise +
  /* glsl */ `
varying vec2 vUv;
varying vec4 vTint;
varying vec4 vHeat;
varying float vSeed;
void main(){
  float r=length(vUv),a;
  float shape=floor(vSeed);
  if(shape<.5){a=smoothstep(1.,0.,r);a*=a;}
  else if(shape<1.5){
    float n=vn(vec2(atan(vUv.y,vUv.x)*5.,fract(vSeed)*40.));
    a=exp(-pow((r-.8)*(7.+6.*n),2.))*smoothstep(1.,.92,r)*(.55+.6*n);
  }
  else if(shape<2.5){a=smoothstep(1.,0.,r);a=a*a*a*a*.7+pow(max(0.,1.-r*3.),2.)*.9;}
  else{a=smoothstep(1.,0.,r);a*=a*(1.-abs(vUv.x)*.4);}
  gl_FragColor=vec4(vTint.rgb,a*vTint.a);
}`
// Smoke and cloud: a broken puff shaded lighter toward `up` in the picture, glowing from inside where
// it is hot. It is laid over in premultiplied colour and dims whatever glow lies behind it.
const smokeFragment =
  noise +
  /* glsl */ `
varying vec2 vUv;
varying vec4 vTint;
varying vec4 vHeat;
varying float vSeed;
uniform float clock;
void main(){
  float s=vSeed*17.31;
  vec2 q=vUv;
  float n=vn(q*1.6+vec2(s,s*.7)+clock*.05)*.62+vn(q*3.7-vec2(s*1.3,s)-clock*.08)*.38;
  float r=length(q)+(n-.5)*.7;
  float a=smoothstep(1.,.3,r)*vTint.a;
  if(a<.004)discard;
  float lit=.78+.3*q.y+.34*(n-.5);
  vec3 c=vTint.rgb*lit;
  c=mix(c,vHeat.rgb,vHeat.a*smoothstep(.95,.05,r+(.5-n)*.4));
  gl_FragColor=vec4(c*a,a);
}`

export class Sprites {
  mesh: T.Mesh
  private geo = new T.InstancedBufferGeometry()
  private at: T.InstancedBufferAttribute
  private size: T.InstancedBufferAttribute
  private tint: T.InstancedBufferAttribute
  private heat: T.InstancedBufferAttribute
  private n = 0
  private colour = new T.Color()
  private hot = new T.Color()
  // Smoke is drawn back to front, so it is gathered first and written in order.
  private queue: number[] = []
  private order: number[] = []
  material: T.ShaderMaterial
  constructor(
    private cap: number,
    private add: boolean,
  ) {
    const plane = new T.PlaneGeometry()
    this.geo.index = plane.index
    this.geo.setAttribute('position', plane.getAttribute('position'))
    const attr = (n: number) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(cap * n), n)
      a.setUsage(T.DynamicDrawUsage)
      return a
    }
    this.at = attr(3)
    this.size = attr(4)
    this.tint = attr(4)
    this.heat = attr(4)
    this.geo.setAttribute('at', this.at)
    this.geo.setAttribute('size', this.size)
    this.geo.setAttribute('tint', this.tint)
    this.geo.setAttribute('heat', this.heat)
    this.material = new T.ShaderMaterial({
      vertexShader: spriteVertex,
      fragmentShader: add ? glowFragment : smokeFragment,
      uniforms: { clock: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: add ? T.AdditiveBlending : T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneMinusSrcAlphaFactor,
    })
    this.mesh = new T.Mesh(this.geo, this.material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = add ? 3 : 2
  }
  get count() {
    return this.add ? this.n : this.queue.length / 15
  }
  clear() {
    this.n = 0
    this.queue.length = 0
  }
  // A billboard at (x, y, z), w by h, turned `turn` in the picture. `shape` is the whole part of `seed`.
  put(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    c: number,
    alpha: number,
    seed = 0,
    turn = 0,
    hot = 0,
    heat = 0,
  ) {
    if (alpha <= 0.003 || w <= 0) return
    if (this.add) {
      const i = this.n
      if (i >= this.cap) return
      this.n++
      rgb(c, this.colour)
      this.at.setXYZ(i, x, y, z)
      this.size.setXYZW(i, w, h, turn, seed)
      this.tint.setXYZW(i, this.colour.r, this.colour.g, this.colour.b, alpha)
      return
    }
    if (this.queue.length / 15 >= this.cap) return
    rgb(c, this.colour)
    rgb(hot, this.hot)
    this.queue.push(
      x,
      y,
      z,
      w,
      h,
      turn,
      seed,
      this.colour.r,
      this.colour.g,
      this.colour.b,
      clamp(alpha),
      this.hot.r,
      this.hot.g,
      this.hot.b,
      heat,
    )
  }
  flush(camera: T.Camera, clock: number) {
    this.material.uniforms.clock.value = clock
    if (!this.add) {
      const q = this.queue,
        n = q.length / 15,
        o = this.order,
        e = camera.position
      o.length = n
      for (let i = 0; i < n; i++) o[i] = i
      const far = (i: number) => (q[i * 15] - e.x) ** 2 + (q[i * 15 + 1] - e.y) ** 2 + (q[i * 15 + 2] - e.z) ** 2
      const d = o.map(far)
      o.sort((a, b) => d[b] - d[a])
      for (let k = 0; k < n; k++) {
        const j = o[k] * 15
        this.at.setXYZ(k, q[j], q[j + 1], q[j + 2])
        this.size.setXYZW(k, q[j + 3], q[j + 4], q[j + 5], q[j + 6])
        this.tint.setXYZW(k, q[j + 7], q[j + 8], q[j + 9], q[j + 10])
        this.heat.setXYZW(k, q[j + 11], q[j + 12], q[j + 13], q[j + 14])
      }
      this.n = n
    }
    this.geo.instanceCount = this.n
    for (const a of [this.at, this.size, this.tint, this.heat]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, this.n * a.itemSize)
      a.needsUpdate = true
    }
    this.mesh.visible = this.n > 0
  }
  dispose() {
    this.mesh.parent?.remove(this.mesh)
    this.geo.dispose()
    this.material.dispose()
  }
}

const skyVertex = /* glsl */ `
varying vec3 ray;
void main(){
  ray=position;
  vec4 p=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);
  gl_Position=p.xyww;
}`
// A sky of layered cloud. Each of four lights brightens the air and the cloud around its bearing;
// a tear opens the cloud around `dawnDir` onto the colour of the morning behind it.
const skyFragment =
  noise +
  /* glsl */ `
varying vec3 ray;
uniform vec3 top;
uniform vec3 horizon;
uniform vec3 cloudDark;
uniform vec3 cloudLight;
uniform vec3 dawnCol;
uniform vec3 dawnDir;
uniform float tear;
uniform float cover;
uniform float clock;
uniform vec4 glowDir[4];
uniform vec3 glowCol[4];
float fbm(vec2 p){
  return vn(p)*.5+vn(p*2.1+3.1)*.27+vn(p*4.3-1.7)*.15+vn(p*9.1+.6)*.08;
}
void main(){
  vec3 r=normalize(ray);
  float h=r.y;
  vec3 c=mix(horizon,top,smoothstep(-.03,.55,h));
  float dd=max(0.,dot(r,dawnDir));
  vec3 morning=dawnCol*(pow(dd,2.)*.55+pow(dd,10.)*.9)*(1.-smoothstep(-.05,.5,h)*.7);
  vec2 uv=r.xz/max(h+.14,.05);
  float n=fbm(uv*.55+vec2(clock*.006,clock*.002));
  float fine=fbm(uv*1.9-vec2(clock*.01,0.));
  float deck=smoothstep(.36,.62,n+cover-.5)*smoothstep(-.04,.16,h);
  float hole=tear*smoothstep(.5,.86,dd+(fine-.5)*.5+(n-.5)*.3);
  float edge=deck*smoothstep(.0,.35,hole)*(1.-smoothstep(.35,.9,hole));
  deck*=1.-smoothstep(.25,.85,hole);
  vec3 lights=vec3(0.);
  float mark=0.;
  for(int i=0;i<4;i++){
    float g=max(0.,dot(r,glowDir[i].xyz));
    float k=pow(g,glowDir[i].w);
    lights+=glowCol[i]*k;
  }
  vec3 air=c+morning*(.35+.65*tear)+lights*.55;
  vec3 cloud=mix(cloudDark,cloudLight,smoothstep(.3,.8,fine)*.7+.15)*(1.+.25*(n-.5));
  cloud+=lights*(.8+.9*fine)+morning*.35*tear+dawnCol*edge*1.3*tear;
  c=mix(air,cloud,deck);
  mark=clamp(dot(lights,vec3(.3,.5,.2))-.25,0.,1.)*.6+edge*tear*.25;
  gl_FragColor=vec4(c+(h12(gl_FragCoord.xy)-.5)*.012,mark);
}`

export class Sky {
  mesh: T.Mesh
  u = {
    top: { value: new T.Color() },
    horizon: { value: new T.Color() },
    cloudDark: { value: new T.Color() },
    cloudLight: { value: new T.Color() },
    dawnCol: { value: new T.Color() },
    dawnDir: { value: new V(1, 0.05, -1).normalize() },
    tear: { value: 0 },
    cover: { value: 0.5 },
    clock: { value: 0 },
    glowDir: { value: Array.from({ length: 4 }, () => new T.Vector4(0, 1, 0, 8)) },
    glowCol: { value: Array.from({ length: 4 }, () => new T.Color(0, 0, 0)) },
  }
  private lights = 0
  constructor() {
    this.mesh = new T.Mesh(
      new T.SphereGeometry(4, 32, 20),
      new T.ShaderMaterial({
        uniforms: this.u,
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        depthWrite: false,
        side: T.BackSide,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 100
  }
  paint(top: number, horizon: number, dark: number, light: number, dawn: number, cover: number, tear: number) {
    const u = this.u
    rgb(top, u.top.value)
    rgb(horizon, u.horizon.value)
    rgb(dark, u.cloudDark.value)
    rgb(light, u.cloudLight.value)
    rgb(dawn, u.dawnCol.value)
    u.cover.value = cover
    u.tear.value = tear
    this.lights = 0
    for (const c of u.glowCol.value) c.setRGB(0, 0, 0)
  }
  // A light seen from `eye` at `p`: `tight` is how closely it hugs its bearing (higher is smaller).
  glow(eye: V, p: V, c: number, power: number, tight: number) {
    if (this.lights >= 4 || power <= 0) return
    const i = this.lights++
    const d = this.u.glowDir.value[i]
    const x = p.x - eye.x,
      y = p.y - eye.y,
      z = p.z - eye.z,
      l = Math.hypot(x, y, z) || 1
    d.set(x / l, y / l, z / l, tight)
    rgb(c, this.u.glowCol.value[i]).multiplyScalar(power)
  }
  dispose() {
    this.mesh.parent?.remove(this.mesh)
    this.mesh.geometry.dispose()
    ;(this.mesh.material as T.Material).dispose()
  }
}
