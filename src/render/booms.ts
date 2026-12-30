import * as T from 'three'
import { V, cos, max, min, seeded, sin, smooth, TAU } from '../game/math'
import type { Run, Stuff } from '../game/session'
import type { Effects } from './effects'

// Bursts with a body. A machine goes up in fire: a fireball of rolling lumps that burns from white through orange to soot, comes apart in
// ragged holes and drifts off as thin smoke. Each lump is a card facing the lens, shaded in the shader as a ball with a
// broken edge, so it reads as painted and not as a soft glow. They are only a picture: what a blast hurts, and where, is
// decided in ordnance.ts and session.ts. Mud, dust, spray and the white flash of a short circuit are the same lumps in other
// colours, thrown up and falling instead of rising. All of them live in one fixed pool.

interface Puff {
  p: V
  v: V
  age: number
  wait: number
  life: number
  size: number
  seed: number
  heat: number
  of: Stuff
}
// How each is thrown: its place in the shader's colours, how fast, how much more up than out, its pull down, its life.
const kinds: Record<Stuff, { n: number; out: number; up: number; pull: number; life: number; drag: number }> = {
  fire: { n: 0, out: 2.4, up: 1, pull: -1.1, life: 1, drag: 4.2 },
  mud: { n: 1, out: 2.3, up: 2.7, pull: 15, life: 0.9, drag: 1.2 },
  dust: { n: 2, out: 2.8, up: 0.9, pull: -0.5, life: 1.9, drag: 3 },
  spray: { n: 3, out: 2.4, up: 4, pull: 15, life: 1, drag: 1.1 },
  arc: { n: 4, out: 3.2, up: 0.9, pull: 0, life: 0.6, drag: 5 },
}

const plane = new T.PlaneGeometry(2, 2)

export class Booms {
  private puffs: Puff[] = []
  private glows: { p: V; r: number; age: number; c: number }[] = []
  private rnd = seeded(97)
  private mesh: T.InstancedMesh
  private data: T.InstancedBufferAttribute
  private matrix = new T.Matrix4()
  private away = new V()
  private line = new V()
  private readonly cap: number
  constructor(scene: T.Scene, params: Record<string, T.IUniform>, touch: boolean) {
    this.cap = touch ? 72 : 150
    this.data = new T.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4)
    const shape = plane.clone()
    shape.setAttribute('burn', this.data)
    this.mesh = new T.InstancedMesh(
      shape,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        // A burning lump hides what glows behind it; its own glow is added as a light over it (effects.ts).
        blending: T.CustomBlending,
        blendSrc: T.SrcAlphaFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        blendSrcAlpha: T.ZeroFactor,
        blendDstAlpha: T.OneMinusSrcAlphaFactor,
        uniforms: { fogColor: params.fogColor, density: params.density, ambient: params.ambient, key: params.key },
        vertexShader: /* glsl */ `
          attribute vec4 burn;
          varying vec2 at;
          varying vec4 vB;
          varying float far;
          varying float near;
          void main(){
            at=position.xy;
            vB=burn;
            vec4 p=viewMatrix*vec4(instanceMatrix[3].xyz,1.);
            float r=length(instanceMatrix[0].xyz);
            p.xy+=position.xy*r;
            // Drawn at its front, not its middle, so the ground it stands on doesn't slice it in half.
            p.z+=min(r*.7,max(0.,-p.z-1.));
            far=-p.z;
            near=smoothstep(r*.5+.6,r+3.,length(cameraPosition-instanceMatrix[3].xyz));
            gl_Position=projectionMatrix*p;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 at;
          varying vec4 vB;
          varying float far;
          varying float near;
          uniform vec3 fogColor,ambient,key;
          uniform float density;
          float h(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
          float grain(vec3 p){
            vec3 i=floor(p),f=fract(p);
            f=f*f*(3.-2.*f);
            return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
              mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);
          }
          void main(){
            float d=length(at);
            if(d>1.)discard;
            float u=vB.x,seed=vB.y,hot=vB.z;
            vec3 ball=vec3(at,sqrt(max(0.,1.-d*d)));
            vec3 q=ball*1.9+vec3(seed*17.,seed*31.-u*1.1,seed*7.);
            float big=grain(q),small=grain(q*2.7+4.);
            float lump=big*.65+small*.35;
            // A ragged outline, and holes that open as it cools.
            float loose=vB.w>.5 && vB.w<1.5 || vB.w>2.5 && vB.w<3.5?1.5:.75;
            float body=smoothstep(1.02,.9,d+(lump-.45)*loose);
            float holes=smoothstep(.0,.07,lump-mix(-.1,.78,smoothstep(loose>1.?.1:.3,1.,u)));
            float a=body*holes;
            if(a<.01)discard;
            float heat=hot*(1.15-u*2.3)+(lump-.5)*1.5+.25*(1.-d);
            // Lit from above by the room, hollows darker: three flat tones, as a brush would.
            float light=smoothstep(-.5,.7,at.y*.8+(lump-.5)*1.6);
            vec3 soot=mix(vec3(.1,.09,.1),vec3(.46,.43,.42),light)*(ambient*.8+key*.5+.12);
            soot=mix(soot,fogColor*.9,smoothstep(.45,1.,u)*.5);
            vec3 c=mix(soot,vec3(.62,.12,.05),smoothstep(-.02,.1,heat));
            c=mix(c,vec3(.98,.4,.1),smoothstep(.2,.34,heat));
            c=mix(c,vec3(1.,.74,.3),smoothstep(.5,.62,heat));
            c=mix(c,vec3(1.,.95,.76),smoothstep(.86,1.02,heat));
            if(vB.w>.5){
              // Mud, dust and spray are lit lumps of one colour; a short circuit burns blue-white and leaves dark smoke.
              vec3 lo=vB.w<1.5?vec3(.13,.1,.075):vB.w<2.5?vec3(.42,.39,.35):vec3(.5,.62,.68);
              vec3 hi=vB.w<1.5?vec3(.4,.32,.22):vB.w<2.5?vec3(.78,.74,.66):vec3(.93,.98,1.);
              c=mix(mix(lo,hi,smoothstep(.25,.4,light)*.55),hi,smoothstep(.66,.8,light))*(ambient*.75+key*.45+.2);
              if(vB.w>3.5){
                c=mix(soot,vec3(.2,.5,.85),smoothstep(-.02,.1,heat));
                c=mix(c,vec3(.6,.9,1.),smoothstep(.25,.4,heat));
                c=mix(c,vec3(1.),smoothstep(.6,.75,heat));
              }else heat=0.;
            }
            float fog=1.-exp(-far*far*density*density*1.37);
            c=mix(c,fogColor,fog*(1.-.6*smoothstep(.2,.6,heat)));
            // One that covers the scavenger is thinned, so they can always be seen (veil below).
            a*=1.-.78*fract(vB.w+.001)/.4;
            gl_FragColor=vec4(c,a*near*(1.-smoothstep(.6,1.,u)*.75));
          }`,
      }),
      this.cap,
    )
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3.5
    scene.add(this.mesh)
  }
  clear() {
    this.puffs.length = this.glows.length = 0
  }
  private burst(p: V, r: number, of: Stuff) {
    const rnd = this.rnd,
      falls = kinds[of].pull > 0,
      n = min(12, Math.round((falls ? 6 : 4) + r * 2.2)),
      k = kinds[of]
    for (let i = 0; i < n; i++) {
      if (this.puffs.length >= this.cap) this.puffs.shift()
      const a = (i * TAU) / n + rnd() * 0.9,
        lift = rnd(),
        out = i ? 0.35 + 0.65 * rnd() : 0
      const v = new V(cos(a) * out, (0.15 + 0.85 * lift) * k.up, sin(a) * out).multiplyScalar(r * k.out)
      this.puffs.push({
        p: p.clone().addScaledVector(v, 0.1),
        v,
        age: 0,
        wait: i ? rnd() * 0.07 : 0,
        life: (0.5 + 0.45 * rnd()) * (0.75 + 0.25 * min(2, r)) * k.life,
        size: (falls ? 0.62 : 1) * r * (i ? 0.45 + 0.35 * rnd() : 0.85),
        seed: rnd(),
        heat: 0.8 + 0.4 * rnd(),
        of,
      })
    }
    if ((of === 'fire' || of === 'arc') && this.glows.length < 16)
      this.glows.push({ p: p.clone(), r, age: 0, c: of === 'arc' ? 0xa8e4ff : 0xffb060 })
  }
  /** How much a lump of this size stands between the lens and the scavenger, 0 to 1. */
  private veil(p: V, size: number, body: V, eye: V) {
    const line = this.line.copy(body).sub(eye),
      far = line.length()
    line.divideScalar(far)
    const out = this.away.copy(p).sub(eye),
      deep = out.dot(line)
    if (deep <= 0) return 0
    // How far off the line of sight it lies, brought to the scavenger's distance.
    const off = (Math.sqrt(max(0, out.lengthSq() - deep * deep)) - size) * (far / deep)
    return smooth(0.9, -0.1, off) * smooth(far + size + 0.6, far + size * 0.4, deep)
  }
  update(g: Run, dt: number, fx: Effects) {
    for (const b of g.booms) this.burst(b.p, b.r, b.of)
    g.booms.length = 0
    const eye = fx.camera.position
    let keep = 0
    for (const f of this.puffs) {
      f.wait -= dt
      if (f.wait <= 0) f.age += dt
      if (f.age >= f.life) continue
      this.puffs[keep++] = f
      const k = kinds[f.of]
      f.v.multiplyScalar(Math.exp(-dt * k.drag))
      f.v.y -= dt * k.pull
      f.p.addScaledVector(f.v, dt)
    }
    this.puffs.length = keep
    // Back to front, so nearer smoke lies over farther fire.
    this.puffs.sort((a, b) => b.p.distanceToSquared(eye) - a.p.distanceToSquared(eye))
    const m = this.mesh
    m.count = 0
    for (const f of this.puffs) {
      if (f.wait > 0) continue
      const u = f.age / f.life,
        s = f.size * (0.45 + 0.75 * smooth(0, 0.22, u) + 0.35 * u)
      this.matrix.makeScale(s, s, s).setPosition(f.p)
      m.setMatrixAt(m.count, this.matrix)
      this.data.setXYZW(m.count++, u, f.seed, f.heat, kinds[f.of].n + 0.4 * this.veil(f.p, s, g.chest, eye))
    }
    m.visible = m.count > 0
    m.instanceMatrix.needsUpdate = this.data.needsUpdate = m.visible
    keep = 0
    for (const l of this.glows) {
      l.age += dt
      const u = l.age / 0.3
      if (u >= 1) continue
      this.glows[keep++] = l
      const near = smooth(l.r, l.r * 2 + 3, this.away.copy(l.p).distanceTo(eye))
      fx.halo(
        l.p,
        l.c,
        l.r * (3 + 3 * u),
        0.75 * (1 - u) * (1 - u) * near * (1 - 0.6 * this.veil(l.p, l.r * 2, g.chest, eye)),
      )
    }
    this.glows.length = keep
  }
}
