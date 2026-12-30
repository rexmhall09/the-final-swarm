import * as T from 'three'
import { crown } from './crowns'
import { Mesh } from './field'
import { GARDEN, LEVELS, bearing, down, foxgloveSpots, isBroken, land, outAt, stream, thornAt, wet } from './garden'
import type { Lighting } from '../render/light'
import type { Landscape, Prop } from '../ui/map'
import { PI, TAU, V, cos, distance, hash, hypot, max, noise, sin, smooth } from '../game/math'
import { blend } from '../render/paint'
import { thornFrame } from './thorns'

// What grows and what shines in the glass garden (garden.ts): turf, grass, flowers, fern and leaf painted as they are
// out on the land, the stream, and the glass over it all, which can be seen through.
const vertex = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
varying vec2 vU;
void main(){
  vP=(modelMatrix*vec4(position,1.)).xyz;
  vN=normal;
  vU=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`
const tools = /* glsl */ `
varying vec3 vP;
varying vec3 vN;
varying vec2 vU;
uniform float clock;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float grain(vec2 p){vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);return mix(mix(h(a),h(a+vec2(1,0)),b.x),mix(h(a+vec2(0,1)),h(a+vec2(1,1)),b.x),b.y);}
`
// It blends over the scene and leaves alone the alpha that marks glow and grass.
const clear = {
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
  vertexShader: vertex,
  blending: T.CustomBlending,
  blendSrc: T.SrcAlphaFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneFactor,
} as const

type Out = (
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number,
  c: number,
  mark: number,
  wind?: number,
) => void

const lit = [0x6f9f3e, 0x86a942, 0x5c9446],
  deep = 0x3f6b36
function height(x: number, z: number) {
  return land(x, z) - 0.24 * smooth(1.3, 0.75, wet(x, z))
}
// The bed, in rings from its middle.
function turf(out: Out) {
  const rings = 34,
    round = 132,
    e = 0.08
  const at = (i: number, j: number) => {
    const r = (i / rings) * GARDEN.bed,
      a = (j / round) * TAU,
      x = sin(a) * r,
      z = cos(a) * r,
      y = height(x, z)
    const dx = (height(x + e, z) - height(x - e, z)) / (2 * e),
      dz = (height(x, z + e) - height(x, z - e)) / (2 * e),
      len = hypot(dx, 1, dz),
      patch = noise(x * 0.45 + 9, z * 0.45),
      damp = smooth(2.6, 1.1, wet(x, z))
    let c = blend(blend(lit[0], lit[1], noise(x * 0.8, z * 0.8 + 5)), lit[2], patch)
    c = blend(c, deep, 0.45 * damp + 0.3 * smooth(3.2, 0.6, hypot(x - GARDEN.thorn.x, z - GARDEN.thorn.z)))
    return { x, y, z, n: [-dx / len, 1 / len, -dz / len], c }
  }
  const all = Array.from({ length: rings + 1 }, (_, i) => Array.from({ length: round }, (_, j) => at(i, j)))
  const face = (...three: ReturnType<typeof at>[]) => {
    const x = (three[0].x + three[1].x + three[2].x) / 3,
      z = (three[0].z + three[1].z + three[2].z) / 3,
      bed = wet(x, z) < 1
    for (const q of three) out(q.x, q.y, q.z, q.n[0], q.n[1], q.n[2], bed ? 0x6a6252 : q.c, bed ? 4 : 0)
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < round; j++) {
      const k = (j + 1) % round
      if (i) face(all[i][j], all[i + 1][j], all[i][k])
      face(all[i][k], all[i + 1][j], all[i + 1][k])
    }
}
/** How far a point is from the stone wall, along the ground. */
function byWall(x: number, z: number) {
  const [x0, z0] = GARDEN.wall.from,
    [x1, z1] = GARDEN.wall.to,
    t = Math.min(1, max(0, ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / ((x1 - x0) ** 2 + (z1 - z0) ** 2)))
  return hypot(x - x0 - (x1 - x0) * t, z - z0 - (z1 - z0) * t)
}
const petals = [0xf6f2e4, 0xf7cf4c, 0xf6f2e4, 0xe888ac, 0x8f95e6]
function grown(out: Out) {
  const v = (x: number, y: number, z: number, c: number, wind = 0) => out(x, y, z, 0, 1, 0, c, 2, wind)
  // Set out along a spiral, so none crowd. Grass is tall by the kerb, the wall and the water, and cropped where it is walked on.
  const n = 2700
  for (let i = 4; i < n; i++) {
    const a = i * 2.39996,
      r = (GARDEN.bed - 0.12) * Math.sqrt(i / n),
      x = sin(a) * r + (hash(i, 1) - 0.5) * 0.12,
      z = cos(a) * r + (hash(i, 2) - 0.5) * 0.12,
      w = wet(x, z),
      stones = byWall(x, z)
    if (w < 1.15 || stones < 0.36 || hypot(x, z) > GARDEN.bed - 0.1) continue
    const rank = max(
        smooth(5.4, 7.3, hypot(x, z)),
        smooth(1, 0.4, stones),
        0.75 * smooth(2.1, 1.3, w),
        smooth(1.4, 0.4, hypot(x - GARDEN.thorn.x, z - GARDEN.thorn.z)),
      ),
      drift = noise(x * 0.6 + 3, z * 0.6 + 7)
    if (hash(i, 5) > 0.34 + 0.6 * rank + 0.4 * drift) continue
    const y = land(x, z) - 0.02,
      h = (0.13 + 0.12 * hash(i, 3)) * (1 + 1.7 * rank),
      root = blend(0x3c6432, 0x4c7a38, hash(i, 6)),
      tip = blend(0x8fb84c, i % 5 ? 0xb9cc62 : 0xd8c878, hash(i, 7) * 0.8)
    for (let k = 0; k < 3; k++) {
      const b = a + k * 2.1,
        t = h * (1 - 0.18 * k),
        wx = 0.03 * cos(b + 1.57),
        wz = 0.03 * sin(b + 1.57),
        mx = x + cos(b) * t * 0.14,
        mz = z + sin(b) * t * 0.14
      v(x - wx, y, z - wz, root)
      v(x + wx, y, z + wz, root)
      v(mx - wx * 0.7, y + t * 0.6, mz - wz * 0.7, blend(root, tip, 0.55), t * 0.15)
      v(x + wx, y, z + wz, root)
      v(mx + wx * 0.7, y + t * 0.6, mz + wz * 0.7, blend(root, tip, 0.55), t * 0.15)
      v(mx - wx * 0.7, y + t * 0.6, mz - wz * 0.7, blend(root, tip, 0.55), t * 0.15)
      v(mx - wx * 0.7, y + t * 0.6, mz - wz * 0.7, blend(root, tip, 0.55), t * 0.15)
      v(mx + wx * 0.7, y + t * 0.6, mz + wz * 0.7, blend(root, tip, 0.55), t * 0.15)
      v(x + cos(b) * t * 0.42, y + t, z + sin(b) * t * 0.42, tip, t * 0.4)
    }
  }
  // Wild flowers in drifts, each drift mostly of one kind.
  for (let i = 3; i < 520; i++) {
    const a = i * 2.39996 + 1,
      r = (GARDEN.bed - 0.35) * Math.sqrt(i / 520),
      x = sin(a) * r + (hash(i, 11) - 0.5) * 0.3,
      z = cos(a) * r + (hash(i, 12) - 0.5) * 0.3
    if (wet(x, z) < 1.5 || byWall(x, z) < 0.5 || noise(x * 0.5 + 20, z * 0.5) < 0.44) continue
    const y = land(x, z),
      tall = 0.17 + 0.24 * hash(i, 13),
      c = hash(i, 15) < 0.2 ? petals[i % 5] : petals[Math.floor(noise(x * 0.33 + 40, z * 0.33) * 11) % 5],
      w = 0.075 + 0.035 * hash(i, 14),
      lx = x + 0.05 * cos(a),
      lz = z + 0.05 * sin(a)
    v(x - 0.014, y, z, 0x3d6b34)
    v(x + 0.014, y, z, 0x3d6b34)
    v(lx, y + tall, lz, 0x6d9a44, 0.08)
    for (let j = 0; j < 5; j++) {
      const b = (j * TAU) / 5 + i
      v(lx, y + tall, lz, blend(c, 0xd99a2b, 0.8), 0.08)
      v(lx + cos(b) * w, y + tall + 0.03, lz + sin(b) * w, c, 0.08)
      v(lx + cos(b + 0.72) * w, y + tall + 0.03, lz + sin(b + 0.72) * w, c, 0.08)
    }
  }
  // Ferns, in the shade of the spring and behind the wall: fronds arching out of a crown, leaflets down both sides.
  for (const [x, z, s] of [
    [-1.9, -4.5, 1],
    [0.4, -4.4, 1.15],
    [1.7, -3.6, 0.8],
    [-3.7, -2.1, 0.85],
    [-5.6, 2.9, 1.05],
    [-5.9, -1.4, 0.95],
    [4.3, 1.2, 0.8],
    [3.6, -4.9, 1],
    [-2.7, 5.4, 0.85],
    [5.8, 0.9, 0.9],
  ]) {
    const y = land(x, z)
    for (let k = 0; k < 10; k++) {
      const a = k * 0.628 + x + 0.25 * hash(k, x),
        long = s * (0.85 + 0.35 * hash(k, z)),
        cx = cos(a),
        cz = sin(a),
        // Out along the frond: it rises, bows over and hangs.
        on = (t: number): [number, number, number] => [
          x + cx * long * t,
          y + long * (1.15 * t - 0.95 * t * t),
          z + cz * long * t,
        ]
      for (let j = 0; j < 9; j++) {
        const t = (j + 0.6) / 9.6,
          [px, py, pz] = on(t),
          [qx, qy, qz] = on(t + 0.1),
          leaf = long * 0.27 * sin(PI * (0.12 + 0.86 * t)),
          c = blend(0x3f7a38, 0x93bf52, 0.2 + 0.7 * t),
          wind = 0.12 * t
        for (const side of [-1, 1]) {
          v(px, py, pz, blend(c, deep, 0.45), wind)
          v(qx, qy, qz, c, wind)
          v(
            (px + qx) / 2 - cz * leaf * side + cx * leaf * 0.35,
            (py + qy) / 2 - leaf * 0.16,
            (pz + qz) / 2 + cx * leaf * side + cz * leaf * 0.35,
            c,
            wind,
          )
        }
      }
    }
  }
  // Broad leaves round the feet of the foxgloves.
  for (const [i, [x, z]] of foxgloveSpots.entries())
    for (let k = 0; k < 5; k++) {
      const a = k * 1.257 + i,
        y = land(x, z)
      v(x - 0.07 * sin(a), y + 0.02, z + 0.07 * cos(a), 0x47713a)
      v(x + 0.07 * sin(a), y + 0.02, z - 0.07 * cos(a), 0x47713a)
      v(x + 0.42 * cos(a), y + 0.24, z + 0.42 * sin(a), 0x82ad54, 0.03)
    }
}
// May blossom over the top of the hawthorn, in the world, as the crown is.
function blossom(out: Mesh, t: ReturnType<typeof thornAt>) {
  for (const [n, l] of thornFrame(t).pads.entries())
    for (let k = 0; k < 34; k++) {
      const up = 0.96 - (k / 34) * 0.95,
        a = k * 2.39996 + n,
        ring = Math.sqrt(1 - up * up),
        x = t.p.x + l.x + cos(a) * ring * l.rx * 1.03,
        y = t.p.y + l.y + up * l.ry * 1.1,
        z = t.p.z + l.z + sin(a) * ring * l.rz * 1.03
      if (hash(k, n) < 0.35) continue
      // Three small stars to a spray, each open to the way out of the leaf.
      const o = new V(cos(a) * ring, up * 0.9 + 0.25, sin(a) * ring).normalize(),
        t1 = new V(-sin(a), 0, cos(a)),
        t2 = new V().crossVectors(o, t1)
      for (let j = 0; j < 3; j++) {
        const s = 0.085 + 0.05 * hash(k, j),
          c = blend(0xfffaf0, 0xf6cfd6, hash(j, k) * 0.6),
          b = j * 2.1 + k,
          petal = (r: number, q: number, lift: number) => {
            const e = cos(b) * 0.1 + cos(q) * r,
              f = sin(b) * 0.1 + sin(q) * r
            out.vertex(
              x + t1.x * e + t2.x * f + o.x * lift,
              y + t2.y * f + o.y * lift,
              z + t1.z * e + t2.z * f + o.z * lift,
              o.x * 0.4,
              0.9,
              o.z * 0.4,
              c,
              3,
              0.25,
            )
          }
        for (let u = 0; u < 4; u++) {
          petal(0, 0, 0.1)
          petal(s, u * 1.571 + b, 0.13)
          petal(s, u * 1.571 + b + 1.1, 0.13)
        }
      }
    }
}

// Triangles with a normal and a place on their own pane or stream.
class Sheet {
  private at: number[] = []
  private out: number[] = []
  private uv: number[] = []
  put(p: V, n: V, u: number, v: number) {
    this.at.push(p.x, p.y, p.z)
    this.out.push(n.x, n.y, n.z)
    this.uv.push(u, v)
  }
  mesh(material: T.ShaderMaterial, order: number) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.at, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.out, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    const m = new T.Mesh(g, material)
    m.renderOrder = order
    return m
  }
}
function water(place: (x: number, y: number, z: number) => V) {
  const s = new Sheet(),
    up = new V(0, 1, 0)
  let run = 0
  const rows = stream.map((q, i) => {
    const a = stream[max(0, i - 1)],
      b = stream[Math.min(stream.length - 1, i + 1)],
      l = hypot(b.x - a.x, b.z - a.z),
      nx = -(b.z - a.z) / l,
      nz = (b.x - a.x) / l
    if (i) run += hypot(q.x - a.x, q.z - a.z)
    const y = land(q.x, q.z) - 0.075
    return [-1, 1].map((k) => ({ p: place(q.x + nx * k * q.w * 1.22, y, q.z + nz * k * q.w * 1.22), u: k, v: run }))
  })
  for (let i = 0; i + 1 < rows.length; i++) {
    const [a, b] = rows[i],
      [c, d] = rows[i + 1]
    for (const q of [a, b, c, b, d, c]) s.put(q.p, up, q.u, q.v)
  }
  return s
}
// Every pane, two to a bay below the beam, bowed between the hoops above it. Broken ones keep the teeth in their corners.
function panes(place: (x: number, y: number, z: number) => V, turned: (n: V) => V) {
  const s = new Sheet(),
    half = PI / GARDEN.bays
  let id = 0
  for (let i = 0; i < GARDEN.bays; i++)
    for (let k = 0; k + 1 < LEVELS.length; k++) {
      if (!i && !k) continue
      const a = bearing(i),
        y0 = LEVELS[k],
        y1 = LEVELS[k + 1],
        r0 = outAt(y0) - 0.02,
        r1 = outAt(y1) - 0.02,
        corner = (r: number, y: number, w: number) => new V(sin(a + w * half) * r, y, cos(a + w * half) * r),
        [A, B, C, D] = [corner(r0, y0, -1), corner(r0, y0, 1), corner(r1, y1, 1), corner(r1, y1, -1)]
      const n = new V().crossVectors(B.clone().sub(A), D.clone().sub(A)).normalize(),
        wide = A.distanceTo(B),
        tall = A.distanceTo(D)
      id++
      const point = (u: number, v: number) => {
        const q = A.clone().lerp(B, u).lerp(D.clone().lerp(C, u), v)
        s.put(place(q.x, q.y, q.z), turned(n.clone()), id * 7 + (u * wide) / 4.5, (v * tall) / 4.5)
      }
      const tri = (...q: number[]) => {
        for (let j = 0; j < 6; j += 2) point(q[j], q[j + 1])
      }
      if (!isBroken(i, k)) {
        tri(0, 0, 1, 0, 1, 1)
        tri(0, 0, 1, 1, 0, 1)
        continue
      }
      const low = k ? 0.3 : 0.12
      tri(0, 0, 0.3, 0, 0, low * 2)
      tri(0.3, 0, 0.44, 0, 0.36, low * 0.7)
      tri(1, 0, 1, 0.42, 0.86, 0)
      tri(0, 1, 0, 0.55, 0.24, 1)
      tri(0.24, 1, 0.16, 0.7, 0.42, 1)
      tri(1, 1, 0.62, 1, 1, 0.68)
      tri(0.62, 1, 0.52, 1, 0.68, 0.86)
      // What fell out of it, on the deck below.
      for (let j = 0; j < 9; j++) {
        const r = r0 - 0.9 - 1.6 * hash(j, id),
          b = a + (hash(id, j) - 0.5) * 0.36,
          x = sin(b) * r,
          z = cos(b) * r,
          y = (k && r > GARDEN.beam.inner && !down(i) ? GARDEN.beam.y : 0) + 0.03
        if (r < GARDEN.bed + 0.4) continue
        for (let q = 0; q < 3; q++) {
          const e = q * 2.1 + j,
            size = 0.1 + 0.2 * hash(j, q + id)
          s.put(place(x + cos(e) * size, y, z + sin(e) * size), new V(0, 1, 0), j * 0.13, 0.5)
        }
      }
    }
  // Paint it from both sides.
  return s
}

export class GardenLand {
  private group = new T.Group()
  private fine = new T.Group()
  private centre?: V
  private glass: T.ShaderMaterial
  private brook: T.ShaderMaterial
  constructor(
    scene: T.Scene,
    private light: Lighting,
  ) {
    scene.add(this.group)
    const { clock, fogColor } = light.params
    this.glass = new T.ShaderMaterial({
      ...clear,
      uniforms: { clock, fogColor },
      fragmentShader: `${tools}
uniform vec3 fogColor;
void main(){
  vec3 to=cameraPosition-vP;
  float d=length(to),rim=pow(1.-abs(dot(normalize(vN),to/d)),3.);
  // A few broad strokes of light laid slantwise over each pane, which slide a little as they are walked past.
  float slant=vU.x+vU.y*.62+dot(to/d,vec3(.35,.5,.35))*.25;
  float k=fract(slant*1.35);
  float stroke=smoothstep(.1,.13,k)*smoothstep(.3,.27,k)+.6*smoothstep(.36,.38,k)*smoothstep(.43,.41,k);
  stroke*=.35+.65*smoothstep(.35,.7,grain(vU*vec2(2.1,3.)));
  float bloom=smoothstep(.45,.9,grain(vP.xz*.5+vP.y*.4));
  float a=.05+.3*rim+.13*stroke+.05*bloom;
  a*=smoothstep(.4,2.2,d)*exp(-d*.012);
  gl_FragColor=vec4(mix(vec3(.62,.86,.84),vec3(.96,1.,.9),stroke),a);
}`,
    })
    this.brook = new T.ShaderMaterial({
      ...clear,
      uniforms: { clock, fogColor },
      fragmentShader: `${tools}
uniform vec3 fogColor;
void main(){
  vec3 to=cameraPosition-vP;
  float d=length(to),flat_=max(0.,normalize(to).y);
  float side=abs(vU.x);
  // It runs quickest in the middle, in long bright threads, and curls white where a stone stands in it.
  float t=clock*(1.1-.35*side);
  float thread=grain(vec2(vU.x*4.5+grain(vP.xz*1.5)*1.5,vU.y*1.6-t*1.5))*.6+grain(vec2(vU.x*9.,vU.y*4.-t*3.))*.4;
  float light=smoothstep(.56,.66,thread),lip=smoothstep(.72,.98,side)*smoothstep(.35,.6,grain(vec2(vU.x*3.,vU.y*5.-t)));
  vec3 c=mix(vec3(.16,.42,.42),vec3(.42,.72,.68),pow(1.-flat_,2.));
  c=mix(c,vec3(.93,1.,.95),max(light*.8,lip*.8));
  float a=max(mix(.34,.75,pow(1.-flat_,2.)),max(light*.7,lip*.75));
  gl_FragColor=vec4(mix(c,fogColor,1.-exp(-d*.012)),a);
}`,
    })
  }
  room(m: Landscape) {
    for (const g of [this.group, this.fine]) {
      for (const o of g.children) if (o instanceof T.Mesh) o.geometry.dispose()
      g.clear()
    }
    this.centre = undefined
    const p = m.props.find((p) => p.kind === 'garden')
    if (!p) return
    this.centre = p.p
    this.build(m, p)
  }
  private build(m: Landscape, p: Prop) {
    const c = cos(p.yaw),
      s = sin(p.yaw),
      place = (x: number, y: number, z: number) => new V(p.p.x + x * c - z * s, p.p.y + y, p.p.z + x * s + z * c),
      turned = (n: V) => n.set(n.x * c - n.z * s, n.y, n.x * s + n.z * c)
    const into =
      (mesh: Mesh): Out =>
      (x, y, z, nx, ny, nz, col, mark, wind = 0) => {
        const q = place(x, y, z),
          n = turned(new V(nx, ny, nz))
        mesh.vertex(q.x, q.y, q.z, n.x, n.y, n.z, col, mark, wind)
      }
    const bed = new Mesh(),
      leaf = new Mesh(),
      small = new Mesh()
    turf(into(bed))
    grown(into(small))
    const t = thornAt(p),
      tree = { ...p, ...t, kind: 'tree', d: t.w, yaw: 0 } as Prop
    crown(m, tree, leaf, true)
    blossom(leaf, t)
    const ground = bed.finish(this.light, true)
    // Its triangles are laid either way up; the paint shows both sides.
    this.fine.add(small.finish(this.light, false))
    this.group.add(
      ground,
      leaf.finish(this.light, true),
      water(place).mesh(this.brook, 3),
      panes(place, turned).mesh(this.glass, 30),
      this.fine,
    )
  }
  /** Drawn only from where it can be seen, and its grass only from close by. */
  see(from: V) {
    const far = this.centre ? distance(this.centre, from) : Infinity
    this.group.visible = far < 122
    this.fine.visible = far < 48
  }
}
