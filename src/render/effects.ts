import { Area } from '../game/ids'
import { sheltered } from '../world/weather'
import * as T from 'three'
import { Brush, amber, blend, hot, ice, ink, iron, mint, rgb, rust, steel, yellow, sides } from './paint'
import {
  V,
  abs,
  bearing,
  clamp,
  cos,
  distance,
  hash,
  heading,
  max,
  min,
  PI,
  plus,
  seeded,
  sin,
  smooth,
  TAU,
} from '../game/math'
import { type Enemy, type Loot, Run, warning } from '../game/session'
import { hazardLine } from '../game/ordnance'
import { companion } from '../drones/crew'
import { BLAZE, blazes } from '../game/elite'

const alphaVertex = /* glsl */ `
varying vec2 tex;
varying vec4 tint;
varying float kind;
void main(){
  mat4 tr=instanceMatrix;
  float opacity=tr[3].w;
  tr[3].w=1.;
  kind=floor(instanceColor.r*.5);
  vec3 col=instanceColor-vec3(kind*2.,0.,0.);
  tex=uv*2.-1.;
  vec4 p=viewMatrix*tr*vec4(position,1.);
  tint=vec4(col,opacity*(1.-smoothstep(47.,102.,-p.z)));
  gl_Position=projectionMatrix*p;
}
`
const alphaFragment = /* glsl */ `
varying vec2 tex;
varying vec4 tint;
varying float kind;
void main(){
  float d=length(tex);
  float falloff=1.-smoothstep(0.,1.,d);
  if(kind<.5) falloff*=falloff;
  else if(kind<1.5) falloff=.13*(1.-smoothstep(.9,1.,d))+.84*smoothstep(.88,.97,d)*(1.-smoothstep(.975,1.,d));
  else if(kind<2.5) falloff=pow(max(0.,1.-abs(tex.x)),2.);
  else if(kind<3.5) falloff=1.-smoothstep(.8,1.,d);
  else if(kind<4.5) falloff=pow(max(0.,1.-abs(tex.x)),2.)*(1.-smoothstep(.3,1.,abs(tex.y)));
  else if(kind>5.5){
    // A breath of dust: three soft lumps, thinning to nothing before it reaches the ground it rose from.
    float a=1.-smoothstep(.1,1.,length((tex-vec2(-.3,-.12))/vec2(.62,.6)));
    float b=1.-smoothstep(.1,1.,length((tex-vec2(.34,-.2))/vec2(.6,.5)));
    float c=1.-smoothstep(.1,1.,length((tex-vec2(.05,.24))/vec2(.56,.62)));
    falloff=(1.-(1.-a*.7)*(1.-b*.7)*(1.-c*.7))*smoothstep(-.78,-.1,tex.y);
  }else {
    // A tongue of flame, licking upward: its clock is in green and its own shape in blue.
    float y=tex.y*.5+.5;
    float x=tex.x+y*(.3*sin(y*4.2-tint.g*5.+tint.b*9.)+.13*sin(y*11.-tint.g*9.+tint.b*31.));
    float wide=.72*pow(1.-y,.62)*smoothstep(-.12,.2,y);
    float f=1.-smoothstep(wide*.55,wide+.02,abs(x));
    float core=(1.-smoothstep(0.,wide*.8+.01,abs(x)))*(1.-smoothstep(.1,.75,y));
    vec3 c=mix(vec3(.93,.2,.06),vec3(1.,.55,.13),f*(1.-y*.7));
    gl_FragColor=vec4(mix(c,vec3(1.,.88,.5),core),tint.a*f*(1.-smoothstep(.72,1.,y)));
    return;
  }
  gl_FragColor=vec4(tint.rgb,tint.a*falloff);
}
`
const plane = new T.PlaneGeometry()
const flat = new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), -PI / 2)
class Sprites {
  private matrix = new T.Matrix4()
  private size = new V()
  private color = new T.Color()
  private mesh: T.InstancedMesh
  constructor(scene: T.Scene, add: boolean, n: number) {
    this.mesh = new T.InstancedMesh(
      plane,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
        // Haze and ground shadows dim the glow behind them and never add to it.
        blending: add ? T.AdditiveBlending : T.CustomBlending,
        blendSrc: T.SrcAlphaFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        blendSrcAlpha: T.ZeroFactor,
        blendDstAlpha: T.OneMinusSrcAlphaFactor,
        vertexShader: alphaVertex,
        fragmentShader: alphaFragment,
      }),
      n,
    )
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = add ? 4 : 3
    scene.add(this.mesh)
  }
  reset() {
    this.mesh.count = 0
  }
  put(p: V, q: T.Quaternion, w: number, h: number, c: number, opacity: number, style = 0) {
    const m = this.mesh
    if (opacity < 0.008 || m.count >= m.instanceMatrix.count) return
    this.matrix.compose(p, q, this.size.set(w, h, 1))
    this.matrix.elements[15] = opacity
    rgb(c, this.color)
    this.color.r += style * 2
    m.setMatrixAt(m.count, this.matrix)
    m.setColorAt(m.count++, this.color)
  }
  flame(p: V, q: T.Quaternion, w: number, h: number, clock: number, own: number, opacity: number) {
    const m = this.mesh
    if (opacity < 0.008 || m.count >= m.instanceMatrix.count) return
    this.matrix.compose(p, q, this.size.set(w, h, 1))
    this.matrix.elements[15] = opacity
    m.setMatrixAt(m.count, this.matrix)
    m.setColorAt(m.count++, this.color.setRGB(10, clock, own, T.LinearSRGBColorSpace))
  }
  render() {
    const m = this.mesh
    m.visible = m.count > 0
    if (!m.visible) return
    for (const attr of [m.instanceMatrix, m.instanceColor!]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, m.count * attr.itemSize)
      attr.needsUpdate = true
    }
  }
}
interface Particle {
  p: V
  v: V
  c: number
  age: number
  life: number
  size: number
}
// A shockwave with a body: a clear dome that grows out of the ground with the ring at its foot. Nearly nothing
// face on, brighter round its edge and brightest in the band along the ground, which is the part that hits.
const domeShape = new T.SphereGeometry(1, 48, 16, 0, TAU, 0, PI / 2)
class Domes {
  private used = 0
  private all: T.Mesh<T.SphereGeometry, T.ShaderMaterial>[] = []
  constructor(scene: T.Scene) {
    for (let i = 0; i < 6; i++) {
      const mesh = new T.Mesh(
        domeShape,
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          forceSinglePass: true,
          blending: T.AdditiveBlending,
          uniforms: { strength: { value: 1 }, size: { value: 1 } },
          vertexShader: `
            varying float rim;
            varying float up;
            uniform float size;
            void main(){
              vec4 v=modelViewMatrix*vec4(position,1.);
              rim=pow(1.-abs(dot(normalize(normalMatrix*normal),normalize(v.xyz))),3.);
              up=position.y*size;
              gl_Position=projectionMatrix*v;
            }`,
          fragmentShader: `
            varying float rim;
            varying float up;
            uniform float strength;
            void main(){
              float band=exp(-up*1.5);
              vec3 c=mix(vec3(1.,.42,.2),vec3(1.,.8,.5),band);
              gl_FragColor=vec4(c,strength*(.035+rim*.3+band*.5));
            }`,
        }),
      )
      mesh.frustumCulled = false
      mesh.visible = false
      scene.add(mesh)
      this.all.push(mesh)
    }
  }
  reset() {
    this.used = 0
    for (const d of this.all) d.visible = false
  }
  put(at: V, radius: number, strength: number) {
    const d = this.all[this.used++]
    if (!d) return
    d.visible = true
    d.position.copy(at)
    d.scale.setScalar(radius)
    d.material.uniforms.strength.value = strength
    d.material.uniforms.size.value = radius
  }
}
const root = new V()
const teal = 0x72fdd4
const swarmRed = 0xff703c // a data swarm biting a drone: a danger, not friendly fire
// The scavenger's own shot starts at the muzzle.
const own = (s: { a: V; duration: number }, muzzle: V) => s.a.distanceToSquared(muzzle) < 1 && s.duration < 0.12

export class Effects {
  mist: Sprites
  flare: Sprites
  domes: Domes
  bits: Particle[] = []
  // The weather (weather.ts): how hard it rains, 0 to 1, and the colour of the haze.
  rain = 0
  air = 0xd0d9d0
  rng = seeded(73)
  private rotation = new T.Quaternion()
  private y = new V()
  private x = new V()
  private z = new V()
  private mat = new T.Matrix4()
  private mid = new V()
  private edge = new V()
  // Four hundred drops a frame share these, so a storm leaves nothing behind to be cleared away.
  private drop = new V()
  private above = new V()
  private spots = Array.from({ length: 24 }, () => new V())
  constructor(
    public camera: T.PerspectiveCamera,
    scene: T.Scene,
    public brush: Brush,
    private touch: boolean,
  ) {
    this.mist = new Sprites(scene, false, 512)
    this.flare = new Sprites(scene, true, 1000)
    this.domes = new Domes(scene)
  }
  clear() {
    this.mist.reset()
    this.flare.reset()
    this.domes.reset()
  }
  finish() {
    this.mist.render()
    this.flare.render()
  }
  // How near the segment a to b passes to the lens.
  gap(a: V, b: V) {
    const ab = this.edge.subVectors(b, a),
      cam = this.camera.position
    const len = ab.lengthSq()
    const t = len > 1e-6 ? clamp(((cam.x - a.x) * ab.x + (cam.y - a.y) * ab.y + (cam.z - a.z) * ab.z) / len) : 0
    return this.mid.copy(a).addScaledVector(ab, t).distanceTo(cam)
  }
  halo(p: V, color: number, w: number, strength = 0.55) {
    this.flare.put(p, this.camera.quaternion, w, w, color, strength)
  }
  line(a: V, b: V, color: number, w: number, alpha = 0.62, soft = false) {
    this.y.subVectors(b, a)
    const len = this.y.length()
    if (len < 0.0001) return
    this.y.divideScalar(len)
    this.z.subVectors(this.camera.position, a).normalize()
    this.x.crossVectors(this.y, this.z).normalize()
    this.z.crossVectors(this.x, this.y)
    this.rotation.setFromRotationMatrix(this.mat.makeBasis(this.x, this.y, this.z))
    this.flare.put(this.mid.lerpVectors(a, b, 0.5), this.rotation, w, len, color, alpha, soft ? 4 : 2)
  }
  shade(g: Run, p: V, r: number) {
    const q = p.clone()
    q.y = max(g.map.floorBelow(q.x, p.y + 0.12, q.z), g.map.water(q.x, q.z)) + 0.066
    const dist = max(0, p.y - q.y)
    this.mist.put(q, flat, r * 3.2, r * 2.7, 0x081221, 0.63 / (1 + dist * 0.26))
  }
  /** The tutorial's marker: a yellow arrowhead that nods over what is meant, and a ring at its foot. */
  guide(g: Run, p: V, t: number) {
    const b = this.brush,
      d = p.distanceTo(this.camera.position),
      k = clamp(d / 14, 0.75, 2.2),
      y = p.y + 1.5 + 0.5 * k + 0.16 * k * sin(t * 4)
    if (d < 2.5) return
    b.place(root)
    b.part('spike', 0xffb928, p.x, y, p.z, 0.72 * k, 0.95 * k, 0.72 * k, t * 1.6, 0, PI, true)
    this.halo(this.mid.set(p.x, y, p.z), 0xffc040, 1.7 * k, 0.18)
    const beat = (t * 0.7) % 1
    this.circle(
      g,
      plus(p, 0, g.map.floorBelow(p.x, p.y + 0.2, p.z) - p.y),
      0xffd468,
      0.7 + 1.1 * beat,
      0.5 * (1 - beat),
    )
  }
  /** The ground opening under a thing that sinks into it: wet, dark and spreading. */
  mire(g: Run, p: V, r: number, opacity: number) {
    const q = p.clone()
    q.y = g.map.ground(q.x, q.z) + 0.07
    this.mist.put(q, flat, r * 2.5, r * 2.3, 0x2a2118, opacity * 0.7)
    this.mist.put(q, flat, r * 1.9, r * 1.8, 0x1d1710, opacity, 3)
  }
  circle(g: Run, p: V, c: number, r: number, opacity: number, solid = false) {
    const q = plus(p, 0, 0.08)
    this.flare.put(q, flat, 2 * r, 2 * r, c, opacity, solid ? 3 : 1)
    if (!solid && r > 1.6 && g.area < Area.Halls && p.y <= g.map.ground(p.x, p.z) + 0.45) {
      const n = min(60, Math.ceil(r * 3) + 16)
      let last: V | undefined
      for (let j = 0; j <= n; j++) {
        const a = (j * TAU) / n,
          v = plus(p, cos(a) * r, 0, sin(a) * r)
        v.y = max(g.map.ground(v.x, v.z), g.map.water(v.x, v.z)) + 0.137
        if (last && abs(v.y - last.y) < 2.8) this.line(last, v, c, 0.18, opacity)
        last = v
      }
    }
  }
  particles(g: Run, dt: number) {
    const b = this.brush
    b.place(root)
    const rnd = this.rng
    for (const spawn of g.bursts) {
      for (let i = 0; i < spawn.n && this.bits.length < (this.touch ? 200 : 400); i++) {
        const v = heading(rnd() * TAU, rnd() * 2.26 - 0.78).multiplyScalar((0.23 + rnd()) * spawn.force)
        this.bits.push({
          p: spawn.p.clone(),
          v,
          c: spawn.c,
          age: 0,
          life: 0.24 + rnd() * 0.42,
          size: 0.045 + rnd() * 0.101,
        })
      }
    }
    g.bursts.length = 0
    let keep = 0
    for (const bit of this.bits) {
      bit.age += dt
      if (bit.age > bit.life) continue
      this.bits[keep++] = bit
      const { v, p, c } = bit
      v.y -= dt * 12.7
      p.addScaledVector(v, dt)
      const s = (1 - bit.age / bit.life) * bit.size
      b.part('oct', c, p.x, p.y, p.z, s, s * 1.54, s * 0.79, bit.age * 6, p.z, bit.age * 5, true)
      this.line(p, p.clone().addScaledVector(v, -0.046), c, s * 1.85, 0.77)
    }
    this.bits.length = keep
  }
  sky(g: Run, t: number) {
    const p = g.p,
      outside = g.area < Area.Halls,
      b = this.brush
    b.place(root)
    // The fog's horizontal drift is independent of the player and camera.
    if (outside)
      for (let j = 0; j < 30; j++) {
        const x = ((hash(j, 72) * 154 + t * 0.87 - p.x + 3072 * 154) % 154) - 77 + p.x
        const z = ((hash(j, 69) * 154 - t * 0.21 - p.z + 3072 * 154) % 154) - 77 + p.z
        const y = g.map.ground(x, z)
        const q = this.drop.set(x, max(-4.6, y) + 1.26 + hash(j) * 3.7, z)
        const a = smooth(9, 27, distance(p, q)) * 0.18
        this.mist.put(
          q,
          this.camera.quaternion,
          27 + hash(j) * 46,
          5 + hash(9, j) * 6,
          blend(this.air, 0xffffff, 0.35),
          a,
        )
      }
    const wet = outside
    const n = (wet ? 430 * this.rain : 100) * (this.touch ? 0.58 : 1)
    const spread = wet ? 37 : 48
    for (let j = 0; j < n; j++) {
      const size = wet ? 0.18 + 0.23 * hash(j, 28) : 0.049 + 0.037 * hash(j)
      const x = ((hash(j, 12) * spread + t * (wet ? 3.8 : 0.25) - p.x + 1024 * spread) % spread) - spread * 0.5 + p.x
      const y = ((hash(j, 7) * 17 - (wet ? t * 16.5 : t * 0.48) - p.y + 65536 * 17) % 17) - 4 + p.y
      const z = ((hash(70, j) * spread - p.z - t * 0.44 + 1024 * spread) % spread) - spread * 0.5 + p.z
      if (wet) {
        if (sheltered(g.map, x, y, z)) continue
        this.line(
          this.drop.set(x, y, z),
          this.above.set(x - size * 0.23, y + size, z + 0.03),
          0xd6eefe,
          0.024,
          0.39,
          true,
        )
      } else if (!outside) b.part('oct', j % 3 ? 0x98d3d5 : 0xffa875, x, y, z, size, size, size, 0, 0, 0, true)
    }
  }
  supplies(g: Run, l: Loot, t: number) {
    const { p, kind, n } = l,
      b = this.brush
    const raw = kind === 'Scrap' || kind === 'Cell',
      d = p.distanceTo(g.p)
    if (d > (raw ? 32 : 65) || p.distanceToSquared(this.camera.position) < (raw ? 0.57 : 7.2)) return
    const q = plus(p, 0, 0.084 * sin(t * 3.5 + l.uid), 0)
    // A slow breath shared by every lamp on a find, offset per find so a row of them does not pulse as one.
    const beat = 0.5 + 0.5 * sin(t * 2.6 + l.uid * 1.7)
    b.place(q, t * 1.53)
    if (raw) {
      const cell = kind === 'Cell',
        tint = cell ? mint : amber
      if (cell) {
        // A power cell: a glowing core in a ribbed sleeve, steel end caps and a terminal at the top.
        b.part('cylinder', blend(0x2f9c86, tint, 0.55 + 0.45 * beat), 0, 0.04, 0, 0.22, 0.4, 0.22, 0, 0.19, 0, true)
        for (const y of [-0.08, 0.04, 0.16]) b.part('cylinder', iron, 0.008 * y, y, 0, 0.255, 0.035, 0.255, 0, 0.19)
        for (const k of sides) {
          b.part('cylinder', steel, 0.04 * k, -k * 0.2, 0, 0.3, 0.11, 0.3, 0, 0.19)
          b.part('cylinder', iron, 0.05 * k, -k * 0.262, 0, 0.24, 0.03, 0.24, 0, 0.19)
        }
        b.part('cylinder', steel, -0.06, 0.3, 0, 0.09, 0.07, 0.09, 0, 0.19)
        b.part('cylinder', yellow, -0.068, 0.34, 0, 0.05, 0.02, 0.05, 0, 0.19, 0, true)
      } else {
        // A fist of salvage: a cog, a bent plate and a bolt round a hot amber core, one edge catching the light.
        b.part('oct', tint, 0, 0, 0, 0.2, 0.26, 0.2, 0, 0, 0, true)
        b.part('ring', rust, 0, 0.02, 0, 0.46, 0.46, 0.5, 0, 0, 0.34)
        for (let j = 0; j < 6; j++) {
          const a = (j * TAU) / 6
          b.part(
            'box',
            0x8a4a38,
            cos(a) * 0.205,
            0.02 + sin(a) * 0.205 * cos(0.34),
            sin(a) * 0.205 * sin(0.34),
            0.07,
            0.07,
            0.05,
            0,
            a,
            0.34,
          )
        }
        b.part('wedge', steel, 0.1, -0.08, 0.12, 0.3, 0.05, 0.22, 0.6, 0.4, -0.3)
        b.rod(0x9aa4a8, -0.16, -0.1, -0.06, -0.05, 0.12, -0.14, 0.05)
        b.part('hex', 0x9aa4a8, -0.05, 0.12, -0.14, 0.09, 0.04, 0.09, 0, 0.5, -0.4)
        const glint = Math.pow(max(0, sin(t * 1.9 + l.uid * 2.3)), 24)
        if (glint > 0.05)
          b.part('oct', 0xfff2c0, 0.13, 0.13, 0.1, 0.05 + 0.07 * glint, 0.12 + 0.2 * glint, 0.05, t * 3, 0, 0, true)
      }
      this.halo(q, tint, 1.26, 0.42 + 0.14 * beat)
      this.shade(g, q, 0.34)
      return
    }
    if (kind === 'Alarm' || kind === 'Siege') return this.siren(g, l, t)
    const box = kind === 'Upgrade',
      tune = kind === 'Tune' || kind === 'Slot' || kind === 'Pick',
      hack = kind === 'Hack',
      color = box || tune ? 0xffd468 : hack ? 0x8bdcff : mint
    const selected = g.near === l
    // Lamps on the find in reach brighten and beat faster.
    const lamp = blend(blend(color, iron, 0.55), color, selected ? 0.75 + 0.25 * sin(t * 7) : 0.45 + 0.4 * beat)
    b.place(p, l.uid * 2.4)
    this.shade(g, p, 1.16)
    if (box) {
      // A supply crate: a steel-cornered iron chest on skids, strapped, with a brass lid. The seam under the lid
      // glows, and the crate in reach has its lid lifted a crack, the light spilling out.
      const lift = selected ? 0.1 + 0.03 * sin(t * 5) : 0
      for (const z of [-0.42, 0.42]) b.box(ink, 0, -0.56, z, 1.5, 0.12, 0.2)
      b.box(iron, 0, -0.08, 0, 1.44, 0.88, 1.1)
      for (const z of [-0.555, 0.555]) b.box(0x2d3b48, 0, -0.1, z, 1.08, 0.56, 0.02)
      for (const x of [-0.7, 0.7]) for (const z of [-0.53, 0.53]) b.box(steel, x, -0.08, z, 0.16, 0.94, 0.16)
      b.light(lamp, 0, 0.39 + lift * 0.5, 0, 1.4, 0.06 + lift, 1.06)
      b.box(0xab7235, 0, 0.5 + lift, 0, 1.56, 0.18, 1.22)
      b.box(0x8d5a2b, 0, 0.6 + lift, 0, 1.18, 0.04, 0.84)
      for (const x of [-0.72, 0.72]) for (const z of [-0.555, 0.555]) b.box(steel, x, 0.5 + lift, z, 0.17, 0.21, 0.17)
      b.part('oct', lamp, 0, 0.62 + lift, 0, 0.34, 0.03, 0.34, PI / 4, 0, 0, true)
      for (const k of sides) {
        b.box(ink, k * 0.47, 0.02, 0, 0.12, 1.2, 1.26)
        b.box(ink, k * 0.47, 0.6 + lift, 0, 0.12, 0.05, 1.26)
        for (const z of [-0.24, 0.24]) b.box(steel, k * 0.75, 0.02, z, 0.09, 0.1, 0.07)
        b.rod(0x8b98a0, k * 0.8, 0.02, -0.27, k * 0.8, 0.02, 0.27, 0.06)
        b.box(steel, k * 0.38, 0.4, 0.6, 0.14, 0.17, 0.06)
        b.light(yellow, k * 0.38, 0.43, 0.635, 0.05, 0.05, 0.02)
      }
      const y = q.y - p.y + 1.21
      b.part('oct', color, 0, y, 0, 0.65, 0.91, 0.65, t, 0, 0, true)
      b.part('ring', 0x996638, 0, y, 0, 1.03, 1.03, 0.48, t * 0.85, 0.1, 0)
      this.halo(plus(q, 0, 1.21), color, 2.26, 0.55)
      if (selected) this.halo(plus(p, 0, 0.42), color, 2.4, 0.3 + 0.1 * sin(t * 5))
    } else if (tune) {
      // A depot plinth: the upgrade turns above it until it is paid for.
      b.part('hex', ink, 0, -0.58, 0, 1.5, 0.2, 1.5)
      b.part('hex', iron, 0, -0.2, 0, 1.25, 0.8, 1.25)
      for (let j = 0; j < 6; j++) {
        const a = (j * TAU) / 6 + PI / 6
        b.light(lamp, cos(a) * 0.545, -0.22, sin(a) * 0.545, 0.05, 0.42, 0.16, PI / 2 - a)
      }
      b.part('hex', 0xab7235, 0, 0.24, 0, 1.42, 0.12, 1.42)
      b.part('cylinder', lamp, 0, 0.31, 0, 1.02, 0.04, 1.02, 0, 0, 0, true)
      for (let j = 0; j < 3; j++) {
        const a = (j * TAU) / 3 + 0.5
        b.part('taper', steel, cos(a) * 0.62, 0.62, sin(a) * 0.62, 0.11, 0.7, 0.11)
        b.part('cylinder', iron, cos(a) * 0.62, 0.42, sin(a) * 0.62, 0.15, 0.06, 0.15)
        b.part('orb', lamp, cos(a) * 0.62, 1.02, sin(a) * 0.62, 0.13, 0.13, 0.13, 0, 0, 0, true)
      }
      const y = q.y - p.y + 1.18,
        tint = kind === 'Slot' ? mint : n <= 8 ? yellow : n <= 16 ? 0x8bdcff : n <= 24 ? 0xffd468 : amber
      b.part('oct', tint, 0, y, 0, 0.5, 0.74, 0.5, t, 0, 0, true)
      b.part('ring', 0x996638, 0, y, 0, 0.86, 0.86, 0.4, t * 0.85, 0.1, 0)
      this.halo(plus(q, 0, 1.18), tint, 1.9, 0.5)
    } else {
      const wreck = hack || kind === 'Repair'
      if (wreck) this.salvage(b, hack, lamp, t, l.uid)
      else this.station(b, kind, lamp, t)
      // A wreck rests on its pad; a station's drone floats over it.
      const at = wreck ? plus(p, 0, 0.29) : plus(q, 0, 1.01)
      companion(b.draw, {
        at,
        type: n,
        yaw: wreck ? l.uid * 1.3 : t * 0.67,
        pitch: 0,
        bank: 0,
        t,
        offline: wreck,
        hurt: 0,
        death: 0,
        pulse: 0,
      })
      this.halo(plus(q, 0, 0.33), color, 2.15, selected ? 0.5 : 0.39)
    }
    if (!hack) {
      this.line(plus(p, 0, 0.1), plus(p, 0, selected ? 4 : 5.3), color, 0.5, 0.46, true)
      this.line(plus(p, 0, 0.1), plus(p, 0, 4.16), color, 0.084, 0.83, true)
    }
    if (selected) this.flare.put(plus(p, 0, -0.46), flat, 3.54, 3.54, color, 0.77, 1)
  }
  // An alarm post: a braced pole on a slab, two horns and a lamp at its head, and a box with a pull handle at hand
  // height. Rung, the handle is down, the horns shake and the lamp sweeps the ground.
  private siren(g: Run, l: Loot, t: number) {
    const { p } = l,
      b = this.brush,
      on = l.kind === 'Siege',
      near = g.near === l,
      red = 0xff6a3a,
      shake = on ? 0.03 * sin(t * 60) : 0,
      lamp = blend(iron, red, on ? 0.7 + 0.3 * sin(t * 9) : near ? 0.75 + 0.25 * sin(t * 7) : 0.6)
    b.place(p, l.uid * 2.4)
    this.shade(g, p, 1.1)
    b.part('hex', 0x59636a, 0, -0.52, 0, 1.7, 0.16, 1.7)
    b.part('hex', iron, 0, -0.4, 0, 0.8, 0.12, 0.8)
    for (let k = 0; k < 4; k++) {
      const a = (k * TAU) / 4 + PI / 4
      b.rod(steel, cos(a) * 0.55, -0.42, sin(a) * 0.55, 0, 0.55, 0, 0.07)
    }
    b.rod(0xc9b27a, 0, -0.45, 0, 0, 3.1, 0, 0.17)
    for (const y of [0.2, 1.05, 1.9]) b.part('cylinder', red, 0, y, 0, 0.19, 0.24, 0.19)
    // The box, its handle and the plate behind it.
    b.box(iron, 0, 0.62, 0.17, 0.46, 0.6, 0.24)
    b.box(0xab7235, 0, 0.95, 0.17, 0.54, 0.08, 0.3)
    b.light(lamp, 0, 0.8, 0.295, 0.26, 0.06, 0.02)
    const y = on ? 0.42 : 0.7
    b.rod(steel, 0.27, 0.6, 0.2, 0.36, y, 0.36, 0.05)
    b.part('orb', yellow, 0.36, y, 0.38, 0.13)
    // The horns, back to back, and the lamp in its cage.
    b.box(iron, 0, 2.72, 0, 0.3, 0.3, 0.3)
    for (const k of sides) {
      b.rod(steel, k * 0.12, 2.72 + shake, 0, k * 0.42, 2.72 + shake, 0, 0.15)
      b.part('cone', 0xc9b27a, k * (0.62 + shake), 2.72 + shake, 0, 0.56, 0.5, 0.56, 0, (k * PI) / 2)
      b.part('cylinder', ink, k * (0.86 + shake), 2.72 + shake, 0, 0.44, 0.03, 0.44, 0, PI / 2)
    }
    b.part('cylinder', iron, 0, 3.12, 0, 0.36, 0.08, 0.36)
    b.part('orb', lamp, 0, 3.28, 0, 0.28, 0.32, 0.28, 0, 0, 0, true)
    b.part('cylinder', iron, 0, 3.48, 0, 0.3, 0.06, 0.3)
    const head = plus(p, 0, 3.28)
    this.halo(head, red, on ? 2.6 + 0.5 * sin(t * 9) : 1.6, on ? 0.7 : 0.45)
    if (on)
      for (const k of sides)
        this.line(head, plus(p, k * cos(t * 3.4) * 9, 1.2, k * sin(t * 3.4) * 9), red, 0.9, 0.32, true)
    else this.line(plus(p, 0, 3.4), plus(p, 0, 9), red, 0.16, 0.5, true)
    if (near) this.flare.put(plus(p, 0, -0.46), flat, 3.54, 3.54, red, 0.77, 1)
  }
  // A drone station: a stepped pad, its rim lit and its deck bolted down, and two leaning masts that hold the
  // drone on offer between them with a claw at each head. A build station has short masts and an arm that works
  // at the drone; a trade station tall ones joined overhead, and a hopper at the back that takes the scrap.
  private station(b: Brush, kind: string, lamp: number, t: number) {
    const build = kind === 'Build',
      trade = kind === 'Trade'
    b.part('cylinder', ink, 0, -0.68, 0, 2.12, 0.34, 2.12)
    b.part('cylinder', iron, 0, -0.36, 0, 1.89, 0.38, 1.89)
    b.part('cylinder', lamp, 0, -0.17, 0, 1.92, 0.05, 1.92, 0, 0, 0, true)
    b.part('cylinder', 0x2b3946, 0, -0.12, 0, 1.66, 0.06, 1.66)
    b.part('ring', steel, 0, -0.085, 0, 0.9, 0.9, 0.6, 0, 0, PI / 2)
    b.part('cylinder', lamp, 0, -0.08, 0, 0.5, 0.03, 0.5, 0, 0, 0, true)
    for (let j = 0; j < 8; j++) {
      const a = ((j + 0.5) * TAU) / 8
      b.part('cylinder', steel, cos(a) * 0.72, -0.085, sin(a) * 0.72, 0.07, 0.03, 0.07)
    }
    const h = build ? 1.19 : 1.88,
      lean = 0.18,
      ux = sin(lean),
      uy = cos(lean)
    for (const k of sides) {
      // The mast's axis, from its foot up, and a point on it `s` of the way up and `o` in toward the drone.
      const cx = k * 0.86,
        cy = h * 0.5 - 0.31
      const at = (s: number, o = 0): [number, number] => [
        cx + k * ux * h * (s - 0.5) - k * uy * o,
        cy + uy * h * (s - 0.5) + ux * o,
      ]
      b.box(iron, k * 0.8, -0.04, 0, 0.46, 0.28, 0.62)
      b.box(steel, cx, cy, 0, 0.24, h, 0.38, 0, -k * lean)
      b.box(ink, cx, cy, 0, 0.27, h * 0.86, 0.12, 0, -k * lean)
      b.light(lamp, k * 0.91, h * 0.5 - 0.24, 0.2, 0.08, h * 0.69, 0.061, 0, -k * lean)
      const [ix, iy] = at(0.55, 0.125)
      b.light(lamp, ix, iy, 0, 0.02, h * 0.5, 0.1, 0, -k * lean)
      const [tx, ty] = at(1)
      b.box(iron, tx, ty + 0.02, 0, 0.34, 0.12, 0.46, 0, -k * lean)
      b.light(lamp, tx, ty + 0.1, 0, 0.12, 0.05, 0.2, 0, -k * lean)
      // The claw at the head reaches in over the drone.
      const [cx0, cy0] = at(0.9, 0.1)
      b.rod(steel, cx0, cy0, 0, k * 0.5, cy0 - 0.08, 0, 0.08)
      b.part('orb', iron, k * 0.5, cy0 - 0.08, 0, 0.13)
      b.light(lamp, k * 0.44, cy0 - 0.1, 0, 0.06, 0.06, 0.06)
      // A brace from mid-mast back to the deck, and the old strut at its foot.
      const [bx, by] = at(0.55)
      b.rod(iron, bx, by, -0.12, k * 0.55, -0.1, -0.68, 0.09)
      b.rod(iron, k * 0.78, 0.04, 0, k * 0.49, 0.24, 0, 0.17)
    }
    if (build) {
      // A welding arm on a turret at the back of the deck: it dips toward the drone and works, its tip flickering.
      const sway = sin(t * 1.3) * 0.35,
        reach = 0.5 + 0.08 * sin(t * 2.1)
      const elbow = new V(sin(sway) * 0.3, 0.62, -0.6 + cos(sway) * 0.1),
        tip = new V(sin(sway) * reach * 0.5, 0.78, -0.2)
      b.part('cylinder', iron, 0, -0.02, -0.62, 0.34, 0.14, 0.34)
      b.part('cylinder', 0xd9a63a, 0, 0.07, -0.62, 0.26, 0.05, 0.26)
      b.rod(steel, 0, 0.08, -0.62, elbow.x, elbow.y, elbow.z, 0.1)
      b.part('orb', ink, elbow.x, elbow.y, elbow.z, 0.14)
      b.rod(steel, elbow.x, elbow.y, elbow.z, tip.x, tip.y, tip.z, 0.07)
      b.part('cone', ink, tip.x, tip.y - 0.04, tip.z, 0.08, 0.12, 0.08, 0, 0, 2.6)
      const flick = max(0, sin(t * 23) * sin(t * 7.3))
      if (flick > 0.2) {
        b.part('oct', 0xfff0b8, tip.x, tip.y - 0.1, tip.z + 0.05, 0.07 * flick + 0.03, 0.1, 0.07, t * 9, 0, 0, true)
        this.halo(this.brush.world(tip.x, tip.y - 0.1, tip.z + 0.05), 0xffd9a0, 0.7, 0.5 * flick)
      }
    }
    if (trade) {
      // The masts' heads are bridged by an arch, and a hopper with a glowing slot stands at the back.
      const [tx, ty] = [0.86 + ux * h * 0.5, h * 0.5 - 0.31 + uy * h * 0.5]
      b.part('arc', iron, 0, ty + 0.06, 0, tx / 0.425, 0.42 / 0.425, 1.6)
      b.part('arc', lamp, 0, ty + 0.06, 0, (tx - 0.16) / 0.425, 0.26 / 0.425, 0.8, 0, 0, 0, true)
      b.box(iron, 0, 0.08, -0.74, 0.56, 0.38, 0.36, 0, 0, -0.12)
      b.box(steel, 0, 0.3, -0.76, 0.62, 0.08, 0.42, 0, 0, -0.12)
      b.light(amber, 0, 0.345, -0.76, 0.38, 0.02, 0.09, 0, 0, -0.12)
    }
  }
  // A wreck on a salvage pad: a cracked deck, two clamps holding the drone, a torn cable that sparks and a
  // scatter of plating. The wreck to repair has its crack welded with light; the one to hack a jack and a screen.
  private salvage(b: Brush, hack: boolean, lamp: number, t: number, uid: number) {
    b.part('cylinder', ink, 0, -0.66, 0, 1.6, 0.3, 1.6)
    b.part('cylinder', iron, 0, -0.36, 0, 1.33, 0.4, 1.33)
    b.part('cylinder', lamp, 0, -0.175, 0, 1.36, 0.05, 1.36, 0, 0, 0, true)
    b.part('cylinder', 0x2b3946, 0, -0.145, 0, 1.14, 0.03, 1.14)
    for (const k of sides) {
      b.rod(steel, k * 0.5, -0.14, 0.05 * k, k * 0.44, 0.1, 0.05 * k, 0.07)
      b.part('orb', iron, k * 0.44, 0.1, 0.05 * k, 0.1)
      b.rod(steel, k * 0.44, 0.1, 0.05 * k, k * 0.32, 0.16, 0.05 * k, 0.055)
    }
    b.part('wedge', ink, -0.5, -0.08, 0.28, 0.34, 0.13, 0.44, 0.83, 0.2)
    b.box(rust, 0.36, -0.1, 0.42, 0.4, 0.05, 0.28, -0.87, 0.21)
    b.box(steel, -0.2, -0.115, -0.5, 0.28, 0.03, 0.18, 0.4, 0.1)
    // The torn cable, its loose end sparking now and then.
    const end = new V(0.46, -0.11, -0.3)
    b.wire(0x221e2a, new V(0.12, 0.08, -0.08), end, 0.08, 0.035, 4)
    const spark = Math.pow(max(0, sin(t * 3.1 + uid)), 30)
    if (spark > 0.1)
      b.part('oct', 0xfff0b8, end.x, end.y + 0.04, end.z, 0.05, 0.08 + 0.1 * spark, 0.05, t * 7, 0, 0, true)
    if (hack) {
      b.box(iron, -0.42, 0.08, -0.42, 0.16, 0.46, 0.16)
      b.box(steel, -0.42, 0.34, -0.42, 0.3, 0.22, 0.08, PI / 4, 0, 0.3)
      b.light(lamp, -0.405, 0.345, -0.4, 0.22, 0.14, 0.04, PI / 4, 0, 0.3)
      b.wire(0x221e2a, new V(-0.42, 0.2, -0.42), new V(-0.1, 0.1, -0.1), 0.12, 0.03, 4)
    } else {
      // A crack across the deck, welded with light.
      const crack: [number, number][] = [
        [-0.52, 0.1],
        [-0.3, -0.05],
        [-0.12, 0.08],
        [0.1, -0.1],
        [0.3, 0.02],
        [0.5, -0.12],
      ]
      for (let j = 1; j < crack.length; j++)
        b.rod(lamp, crack[j - 1][0], -0.125, crack[j - 1][1] + 0.3, crack[j][0], -0.125, crack[j][1] + 0.3, 0.035, true)
    }
  }
  warning(g: Run, e: Enemy) {
    const charge = warning(e),
      action = e.action
    if (e.stun > 0 || e.pin > 0) {
      const q = plus(e.p, 0, e.size * 1.34)
      // The shards tell it. The glow only sets them off, so it never hides the head it hangs over.
      this.halo(q, ice, 1.3, 0.2)
      for (let j = 0; j < 3; j++) {
        const a = j * 2.09 + g.t * 4
        this.brush.part('oct', ice, q.x + cos(a) * 0.44, q.y, q.z + sin(a) * 0.44, 0.161, 0.33, 0.14, 0, 0, 0, true)
      }
    }
    if (e.flash > 0.07) this.halo(e.p, hot, 2.34 * e.size, e.flash * 0.77)
    if (charge <= 0) return
    const color = e.type === 'Pipe' ? ice : blend(0xff4f37, 0xffb855, charge)
    const q = e.target.clone()
    const ground = max(g.map.floorBelow(q.x, q.y + 0.15, q.z), g.map.water(q.x, q.z))
    q.y = ground + 0.079
    if (action === 'rebuild') this.halo(e.p, mint, 6, 0.64)
    // Only what strikes a whole patch of ground is marked on it. A bite, a lunge, a dive, a charge or a shot is told by
    // the body making it.
    else if (action === 'leap' || action === 'crush') {
      const r = action === 'leap' ? 5.53 : 4.64
      this.circle(g, q, color, r, 0.39 + 0.49 * charge)
      this.circle(g, q, hot, r * charge, 0.21, true)
    } else if (['stomp', 'pulse', 'nova'].includes(action)) {
      const q = plus(e.p, 0, -e.height + 0.06)
      this.circle(g, q, color, 2 + charge * 4, 0.79)
    } else if (e.boss && action === 'rake') {
      // Only a beam swept across the ground shows its line. For a shot the only warning is the glow at the muzzle.
      this.line(e.p, e.target, color, 0.064 + charge * 0.16, 0.29 + charge * 0.45)
    }
    // The Power core has no muzzle: its heart does the glowing.
    if (e.type === 'Core') return
    this.halo(
      plus(e.p, sin(e.yaw) * e.size, 0, -cos(e.yaw) * e.size),
      color,
      (1.86 + charge) * e.size,
      0.49 + charge * 0.48,
    )
  }
  private bore = new V()
  private short = new V()
  private perp = new V()
  // Where the scavenger's own beam leaves the gun. The drawn muzzle, unless a wall or low cover stands between it and
  // the beam's end (a gun swung past a corner or a wall edge): then the muzzle the shot really left from, and
  // failing that the shoulder, so the beam never starts inside something it could not have come out of.
  private leaves(g: Run, muzzle: V, end: V) {
    const reach = muzzle.distanceTo(end)
    if (reach < 0.4) return muzzle
    const m = g.map
    this.short
      .subVectors(end, muzzle)
      .multiplyScalar(-0.12 / reach)
      .add(end)
    if (m.trace(muzzle, this.short, 0.03) > 0.99) return muzzle
    this.short
      .subVectors(end, g.muzzle)
      .multiplyScalar(-0.12 / max(0.2, g.muzzle.distanceTo(end)))
      .add(end)
    if (m.trace(g.muzzle, this.short, 0.03) > 0.99) return g.muzzle
    return this.bore.set(g.p.x, g.p.y + 1.34, g.p.z)
  }
  // What the drones have been told: a ring on the ground they hold, or four marks turning round what they are after.
  private ordered(g: Run) {
    if (g.order === 'hold' && g.post) {
      const at = g.post.clone()
      at.y = max(g.map.ground(at.x, at.z), at.y - 0.3)
      this.circle(g, at, teal, 1.5 + 0.08 * sin(g.t * 4), 0.75)
    } else if (g.order === 'attack' && g.prey) {
      const e = g.prey,
        r = e.size + 0.55
      for (let j = 0; j < 4; j++) {
        const a = (j * PI) / 2 + g.t * 1.6
        this.brush.part('oct', teal, e.p.x + cos(a) * r, e.p.y, e.p.z + sin(a) * r, 0.16, 0.42, 0.16, 0, 0, 0, true)
      }
    }
  }
  // A Kiln's fire: scorched ground with flames standing on it, tall in the middle and low at the edge. They catch
  // from the middle outwards, lick and lean, and die down one by one.
  private blaze(g: Run, at: V, left: number, wide = 1) {
    const b = this.brush,
      age = BLAZE - left,
      spread = smooth(0, 0.45, age),
      live = spread * smooth(0, 0.9, left),
      floor = new V(at.x, g.map.ground(at.x, at.z) + 0.05, at.z)
    b.place(new V())
    this.circle(g, floor, 0x1a0f0c, 4 * wide * spread, 0.55 * smooth(0, 0.6, left), true)
    this.circle(g, floor, 0xff6a24, 3.7 * wide * spread, 0.13 * live, true)
    // The tongues stand upright and turn to the camera, the far ones first so the near ones lie over them.
    const cam = this.camera.position,
      turned = new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), Math.atan2(cam.x - at.x, cam.z - at.z)),
      tongues: { p: V; w: number; h: number; i: number }[] = []
    const many = Math.round(24 * wide * wide)
    for (let i = 0; i < many; i++) {
      const u = Math.sqrt((i + 0.5) / many),
        a = i * 2.4 + at.x,
        r = 3.5 * wide * u * spread,
        x = at.x + cos(a) * r,
        z = at.z + sin(a) * r
      const h =
        (2.9 - 1.7 * u) *
        (0.75 + (0.25 * ((i * 7) % 5)) / 4) *
        (1 + 0.1 * sin(g.t * 7 + i * 1.9)) *
        smooth(0, 0.5 + 0.12 * (i % 5), left) *
        spread
      if (h > 0.1) tongues.push({ p: new V(x, g.map.ground(x, z) + h * 0.46, z), w: 1.5 - 0.5 * u, h, i })
    }
    tongues.sort((m, n) => n.p.distanceToSquared(cam) - m.p.distanceToSquared(cam))
    for (const f of tongues)
      this.mist.flame(f.p, turned, f.w, f.h, (g.t * (1 + 0.1 * (f.i % 4))) % 600, (f.i * 0.37) % 1, 0.92)
    // Embers going up off it.
    for (let i = 0; i < 9; i++) {
      const u = (g.t * (0.5 + 0.06 * (i % 4)) + i * 0.37) % 1,
        a = i * 2.4 + at.z,
        r = (2.6 * wide * ((i * 5) % 9)) / 9,
        s = 0.07 * (1 - u) * live
      if (s > 0.01)
        b.part(
          'oct',
          0xffb45a,
          floor.x + cos(a + u) * r,
          floor.y + 0.5 + 2.6 * u,
          floor.z + sin(a + u) * r,
          s,
          s,
          s,
          0,
          0,
          0,
          true,
        )
    }
    this.halo(plus(floor, 0, 0.9), 0xff7a2e, 5 * wide * spread, 0.12 * live * (0.9 + 0.1 * sin(g.t * 13)))
  }
  fire(g: Run, muzzle: V) {
    const b = this.brush
    b.place(root)
    this.ordered(g)
    for (const f of blazes(g)) this.blaze(g, f.at, f.left, f.reach / 4)
    for (const h of g.hazards) {
      const f = (h.age - h.warn) / h.duration
      const strength = f < 0 ? 0.29 + 0.55 * (h.age / h.warn) : 1
      const [a, z] = hazardLine(h, g.map)
      if (h.kind === 'wall') {
        if (f < 0) {
          const r = heading(bearing(h.from, h.to) + PI / 2)
          const from = plus(h.from, 0, -1.05),
            to = plus(h.to, 0, -1.05)
          for (const k of sides)
            this.line(
              from.clone().addScaledVector(r, h.radius * k),
              to.clone().addScaledVector(r, h.radius * k),
              hot,
              0.32,
              0.89,
            )
          for (let k = 0; k < 9; k++) {
            const p = from.clone().lerp(to, k / 9)
            this.line(
              p.clone().addScaledVector(r, -h.radius),
              p.clone().addScaledVector(r, h.radius),
              hot,
              0.26,
              strength,
            )
          }
        }
      } else if (h.kind === 'blast') {
        this.circle(g, a, hot, h.radius, strength)
        this.circle(g, a, hot, h.radius * (f < 0 ? h.age / h.warn : 1), strength * 0.29, true)
      } else if (h.kind === 'wave') {
        if (f >= 0) {
          this.circle(g, a, 0xff6a35, max(0.12, h.radius * f), 0.96)
          this.domes.put(a, max(0.12, h.radius * f), 1 - smooth(0.7, 1, f))
        }
      } else if (f >= 0 || !h.quiet) {
        // One to jump is drawn along the ground.
        if (h.low) {
          a.y -= 0.6
          z.y -= 0.6
        }
        this.line(a, z, hot, (f < 0 ? 0.38 : 2.12) * h.radius, strength)
        if (f >= 0) b.beam(a, z, 0xffc984, h.radius * 0.33)
      }
    }
    for (const r of g.rings) {
      const u = r.life / r.duration
      this.flare.put(r.p, flat, r.radius * (1 - u * u) * 2, r.radius * (1 - u * u) * 2, r.c, u * 0.83, 1)
    }
    for (const s of g.projectiles) {
      const color = s.style === 'ice' ? ice : s.style === 'shard' ? 0xff84a6 : hot
      const start = s.p.clone().addScaledVector(s.v, -0.077)
      // A bolt that passes right by the lens is drawn small, or its glow would fill the screen.
      const r = s.radius * (0.25 + 0.75 * smooth(0.6, 3.4, this.gap(s.p, start)))
      b.beam(s.p, start, color, r * 1.25, true, 'oct')
      b.part(
        'ico',
        s.style === 'ice' ? 0xe0fcff : 0xffd896,
        s.p.x,
        s.p.y,
        s.p.z,
        r * 1.47,
        r * 1.47,
        r * 1.47,
        0,
        0,
        0,
        true,
      )
      this.line(s.p, start, color, r * 3.5, 0.78)
      this.halo(s.p, color, r * 8, 0.78)
    }
    // Once more than a handful of the fleet's shots are in the air at once, they are drawn lighter,
    // most where they pass near the lens and where they land on a spot that is already glowing, so a big
    // fleet adds up to a bright cluster of beams and not a white screen. The scavenger's own shot is never thinned.
    let fleetShots = 0
    for (const s of g.beams) if (!own(s, muzzle)) fleetShots++
    const crowd = 1 / Math.sqrt(max(1, fleetShots / 5)),
      heavy = smooth(5, 14, fleetShots)
    let landed = 0
    for (const s of g.beams) {
      let start = s.a
      const mine = own(s, muzzle)
      if (start.distanceToSquared(g.muzzle) < 1 && s.duration < 0.12) start = this.leaves(g, muzzle, s.b)
      let thin = 1,
        glow = 1
      if (!mine && s.c !== swarmRed) {
        thin = 1 - heavy * (1 - crowd * (0.25 + 0.75 * smooth(0.8, 3.4, this.gap(start, s.b))))
        let seen = 0
        for (let j = 0; j < landed; j++) if (this.spots[j].distanceToSquared(s.b) < 2.25) seen++
        if (landed < this.spots.length) this.spots[landed++].copy(s.b)
        glow = thin / (1 + 0.6 * seen * heavy)
      }
      const tint = blend(s.c, 0xffffff, 0.49 - 0.2 * (1 - thin)),
        strength = s.life / s.duration
      // Seen from first person or close behind, the first metre of the scavenger's own beam is by the lens: its glow is
      // kept narrow there, so a shot is a bright line and not a veil across the screen. Anyone else's that passes by
      // the lens is drawn thinner still.
      const near = this.gap(start, s.b),
        lens = mine ? 0.3 + 0.7 * smooth(0.7, 3.6, near) : 0.5 + 0.5 * smooth(0.5, 2.6, near)
      // The heavy shot is as thick as a post. Once the gun has moved on from where it was fired, what still hangs in
      // the air is a thin line, so turning past it never fills the screen.
      const thick = s.width > 0.15 ? min(1, near * 0.28) * (1 - 0.88 * smooth(0.5, 1.8, s.a.distanceTo(muzzle))) : 1
      const w =
        s.width *
        thick *
        (0.43 + 0.65 * strength) *
        (0.6 + 0.4 * thin) *
        (mine ? 1 : 0.25 + 0.75 * smooth(0.6, 3.4, near))
      if (s.via) {
        const curve = new T.QuadraticBezierCurve3(start, s.via, s.b)
        for (let j = 1; j <= 6; j++) {
          const q = curve.getPoint(j / 6)
          b.beam(start, q, tint, w)
          this.line(start, q, s.c, w * 5, 0.61)
          start = q
        }
      } else {
        b.beam(start, s.b, tint, w)
        this.line(start, s.b, s.c, w * 6 * lens, 0.71 * thin * (0.6 + 0.4 * lens))
      }
      this.halo(s.b, s.c, (0.95 + 1.03 * strength) * (0.6 + 0.4 * glow), 0.69 * glow)
    }
    if (g.recoil > 0.12) {
      // A soft glow at the muzzle, a short jet along the aim and a streak across it, so a shot reads from any side.
      const k = min(g.recoil, 1.3)
      // in first person the muzzle is a metre from the lens, so the same flash would fill the screen
      const near = 0.35 + 0.65 * smooth(0.8, 4, muzzle.distanceTo(this.camera.position))
      this.halo(muzzle, yellow, (1.0 + 0.4 * k) * near, k * 0.9)
      // A heavy shot still charging only glows: the jet is kept for when it leaves.
      if (g.wind > 0) return
      this.perp
        .subVectors(this.camera.position, muzzle)
        .cross(g.aim)
        .normalize()
        .multiplyScalar(0.28 * k * near)
      this.line(this.short.copy(muzzle).sub(this.perp), this.bore.copy(muzzle).add(this.perp), yellow, 0.13, k * 0.9)
      this.line(muzzle, this.short.copy(muzzle).addScaledVector(g.aim, 0.9 * k), yellow, 0.2 * near, k * 0.8)
    }
  }
}
