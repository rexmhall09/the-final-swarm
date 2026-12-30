import * as T from 'three'
import type { Lighting } from '../render/light'
import { TAU, V, abs, clamp, cos, hash, max, min, mix, noise, seeded, sin, smooth } from '../game/math'
import { type Brush, blend, rgb } from '../render/paint'

// The coast at the end, life size: a moor sloping from the camera down to a cliff and the sea,
// a headland running out on the left, the island far off on the right. A ruined cottage, a
// dry-stone wall and a hawthorn hung with rags stand on the slope. The wind comes from the
// south-west, as it does all through the game, and combs everything one way.
export const WIND = new V(0.8, 0, -0.6)
export const ISLAND = new V(420, 0, -1560)

const exp = Math.exp
// Height of the land in metres; below 0 is under the sea.
export function height(x: number, z: number) {
  const d = -z
  const coast = 262 + 0.16 * max(0, x) + 0.05 * max(0, -x) + 60 * (noise(x * 0.007 + 7, 1.3) - 0.5)
  let h = 4 + 32 * (1 - smooth(-110, coast, d))
  h +=
    3.4 * (noise(x * 0.016, z * 0.016) - 0.5) +
    1.2 * (noise(x * 0.06 + 3, z * 0.06) - 0.5) +
    0.4 * (noise(x * 0.25, z * 0.25 + 9) - 0.5)
  // The cliff, broken into steps.
  h -= 15 * smooth(coast - 22, coast + 10, d) + 3 * smooth(coast - 4, coast + 2, d) * noise(x * 0.05, 4)
  // The headland: a long ridge running out to sea on the left, highest at its seaward end.
  const ridge = x + 240 + 0.12 * d + 30 * (noise(d * 0.006, 11) - 0.5)
  h +=
    (34 + 58 * smooth(150, 950, d)) *
    exp(-((ridge / (110 - 0.03 * d)) ** 2)) *
    smooth(-40, 260, d) *
    (1 - smooth(1000, 1120, d))
  // The island and a few stacks off the cliff.
  const ix = x - ISLAND.x,
    iz = z - ISLAND.z
  h += 78 * exp(-(ix * ix + iz * iz) / (2 * 82 * 82)) + 22 * exp(-((ix + 90) ** 2 + (iz - 40) ** 2) / (2 * 60 * 60))
  return h
}
// The turf where nobody has walked: grass, rush, dry bent and heather.
function turf(x: number, z: number, y: number) {
  const broad = noise(x * 0.05, z * 0.05),
    fine = noise(x * 0.4 + 5, z * 0.4)
  let c = blend(0x3f5a36, 0x76873c, broad * 0.7 + fine * 0.3)
  c = blend(c, 0x8e7d45, smooth(0.55, 0.85, noise(x * 0.02 + 9, z * 0.02)) * 0.6)
  c = blend(c, 0x4b3d44, smooth(0.5, 0.8, noise(x * 0.11 + 2, z * 0.11 + 7)) * 0.5)
  if (y < 2) c = blend(c, 0x5d5a52, smooth(2, 0, y))
  return c
}

class Painter {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  flutter: number[] = []
  mark: number[] = []
  shore: number[] = []
  private c = new T.Color()
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: number, mark: number, wind = 0) {
    this.pos.push(x, y, z)
    this.nor.push(nx, ny, nz)
    rgb(c, this.c)
    this.col.push(this.c.r, this.c.g, this.c.b)
    this.flutter.push(wind)
    this.mark.push(mark)
    this.shore.push(y < 2.5 && mark < 1 ? y : 99, 1)
  }
  geometry(index?: number[]) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3))
    g.setAttribute('flutter', new T.Float32BufferAttribute(this.flutter, 1))
    g.setAttribute('mark', new T.Float32BufferAttribute(this.mark, 1))
    g.setAttribute('shore', new T.Float32BufferAttribute(this.shore, 2))
    if (index) g.setIndex(index)
    return g
  }
}

// The ground as one sheet, fine near the camera and coarse out to the island.
export function ground(L: Lighting) {
  const cols = 190,
    rows = 210,
    out = new Painter(),
    xs: number[] = [],
    zs: number[] = []
  for (let j = 0; j <= cols; j++) {
    const w = (j / cols) * 2 - 1
    xs.push(70 * w + 1630 * w * w * w)
  }
  for (let i = 0; i <= rows; i++) {
    const u = -0.14 + (1.14 * i) / rows
    zs.push(-(70 * u + 1730 * u * u * u))
  }
  const y = (i: number, j: number) => height(xs[j], zs[i])
  const n = new V(),
    a = new V(),
    b = new V()
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++) {
      const i0 = max(0, i - 1),
        i1 = min(rows, i + 1),
        j0 = max(0, j - 1),
        j1 = min(cols, j + 1)
      a.set(xs[j1] - xs[j0], y(i, j1) - y(i, j0), 0)
      b.set(0, y(i1, j) - y(i0, j), zs[i1] - zs[i0])
      n.crossVectors(b, a).normalize()
      if (n.y < 0) n.negate()
      const h = y(i, j)
      out.v(xs[j], h, zs[i], n.x, n.y, n.z, turf(xs[j], zs[i], h), 0)
    }
  const index: number[] = []
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const k = i * (cols + 1) + j
      index.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2)
    }
  const mesh = new T.Mesh(out.geometry(index), L.field)
  mesh.frustumCulled = false
  mesh.layers.enable(1)
  return mesh
}

// Height, half-width, lean east and north, turn, root and tip, as the game's own blades.
const strokes: [number, number, number, number, number, number, number][] = [
  [0.22, 0.045, -0.11, 0.02, -0.27, 0x374c34, 0x899747],
  [0.31, 0.042, 0.04, 0.07, 0.12, 0x385238, 0xb5b761],
  [0.38, 0.047, 0.19, 0.08, -0.66, 0x405832, 0xb9af53],
  [0.43, 0.048, -0.1, 0.1, 0.7, 0x384b30, 0x93a855],
  [0.57, 0.037, 0.2, 0.18, -0.45, 0x62512d, 0xd6ba72],
  [0.49, 0.065, -0.18, 0.13, 0.23, 0x33462f, 0x7d9454],
  [0.68, 0.036, 0.14, 0.05, 0.62, 0x404b39, 0xb3a360],
  [0.85, 0.039, -0.09, 0.04, -0.24, 0x495532, 0xab9759],
  [0.95, 0.031, 0.06, 0.09, -1, 0x3d4632, 0xe5cd90],
  [0.36, 0.05, -0.07, 0.15, 0.4, 0x4d4143, 0xd68d94],
]
// Grass blade by blade around the places the camera looks from, thinning and coarsening away
// from them. `clear` keeps it off the floor of the cottage and the foot of the wall.
export function grass(
  L: Lighting,
  around: V[],
  count: number,
  clear: (x: number, z: number) => boolean,
  short: (x: number, z: number) => number,
) {
  const out = new Painter(),
    rnd = seeded(907)
  for (let k = 0; k < count; k++) {
    const c = around[k % around.length],
      r = 42 * rnd() ** 1.7,
      a = rnd() * TAU,
      x = c.x + r * cos(a),
      z = c.z + r * sin(a)
    if (clear(x, z)) continue
    const s = strokes[Math.floor(rnd() * strokes.length)],
      tuft = 0.75 + 0.6 * noise(x * 0.7, z * 0.7),
      grow = (1 + r / 60) * tuft * 0.72,
      [h0, w0, dx0, dn0, yaw0, base, tip] = s
    const h = h0 * grow * (0.8 + 0.4 * rnd()) * short(x, z),
      width = w0 * (1 + r / 30),
      yaw = yaw0 + rnd() * 3,
      // Every blade leans a little downwind.
      dx = dx0 * grow + 0.12 * h * WIND.x,
      dn = dn0 * grow - 0.12 * h * WIND.z
    const y = height(x, z),
      wx = cos(yaw) * width,
      wz = sin(yaw) * width,
      mx = x + dx * 0.28,
      mz = z - dn * 0.28,
      my = y + h * 0.56,
      mid = blend(blend(base, tip, 0.55), 0x3c4a2e, 0.3),
      top = blend(tip, 0x56603a, 0.6)
    const v = (px: number, py: number, pz: number, col: number, wt: number) => out.v(px, py, pz, 0, 1, 0, col, 2, wt)
    v(x - wx, y - 0.02, z - wz, base, 0)
    v(x + wx, y - 0.02, z + wz, base, 0)
    v(mx + wx * 0.68, my, mz + wz * 0.68, mid, h * 0.21)
    v(x - wx, y - 0.02, z - wz, base, 0)
    v(mx + wx * 0.68, my, mz + wz * 0.68, mid, h * 0.21)
    v(mx - wx * 0.68, my, mz - wz * 0.68, mid, h * 0.21)
    v(mx - wx * 0.68, my, mz - wz * 0.68, mid, h * 0.21)
    v(mx + wx * 0.68, my, mz + wz * 0.68, mid, h * 0.21)
    v(x + dx, y + h, z - dn, top, h * 0.72)
  }
  const mesh = new T.Mesh(out.geometry(), L.field)
  mesh.frustumCulled = false
  mesh.layers.enable(1)
  return mesh
}

export function sea(L: Lighting) {
  const g = new T.PlaneGeometry(60000, 60000, 8, 8).rotateX(-Math.PI / 2)
  const mesh = new T.Mesh(g, L.sea)
  mesh.frustumCulled = false
  return mesh
}

// A dry-stone wall laid along a line of points: two faces of rough stones in courses, through-stones
// and a cope of stones set on edge along the top. Gaps where it has fallen.
export function wall(b: Brush, line: [number, number][], seed: number) {
  const rnd = seeded(seed)
  b.place(new V())
  for (let s = 0; s < line.length - 1; s++) {
    const [x0, z0] = line[s],
      [x1, z1] = line[s + 1],
      len = Math.hypot(x1 - x0, z1 - z0),
      yaw = Math.atan2(z1 - z0, x1 - x0)
    for (let d = 0; d < len; d += 0.34 + 0.16 * rnd()) {
      const k = d / len,
        x = mix(x0, x1, k),
        z = mix(z0, z1, k),
        g = height(x, z),
        fallen = noise(x * 0.15 + seed, z * 0.15) > 0.72
      const courses = fallen ? 1 : 3
      for (let c = 0; c < courses; c++) {
        const tone = rnd(),
          col = blend(blend(0x4e5257, 0x7d7a70, tone), 0x7a8456, rnd() < 0.2 ? 0.35 : 0),
          w = 0.36 + 0.22 * rnd(),
          h = 0.24 + 0.1 * rnd() - c * 0.03,
          side = (rnd() - 0.5) * 0.12
        // The foot course stands in the grass and is never seen whole: plain blocks will do.
        b.part(
          c ? 'ico' : 'box',
          col,
          x - sin(yaw) * side,
          g + 0.12 + c * 0.27 + 0.04 * rnd(),
          z + cos(yaw) * side,
          w,
          h,
          0.5 - c * 0.08,
          -yaw + (rnd() - 0.5) * 0.3,
          (rnd() - 0.5) * 0.3,
        )
      }
      if (!fallen && rnd() < 0.85)
        b.part(
          'box',
          blend(0x4a4e52, 0x6e6c64, rnd()),
          x,
          g + 0.92 + 0.05 * rnd(),
          z,
          0.1 + 0.06 * rnd(),
          0.26 + 0.1 * rnd(),
          0.34,
          -yaw + PI2,
          (rnd() - 0.5) * 0.5,
        )
      if (fallen && rnd() < 0.5)
        b.part('ico', 0x55595c, x + (rnd() - 0.5) * 1.4, g + 0.08, z + (rnd() - 0.5) * 1.4, 0.4, 0.22, 0.34, rnd() * 3)
    }
  }
}
const PI2 = Math.PI / 2

// The end of a roofless cottage: a gable with its chimney still standing, the side walls broken
// down, two purlins left across the gap and the door's dark mouth.
export function cottage(b: Brush, x: number, z: number, yaw: number) {
  const g = height(x, z) - 0.3
  b.place(new V(x, g, z), yaw)
  const wallC = 0x8f9184,
    stone = 0x5d6064
  // The gable end, facing the camera, with a small window.
  b.part('render', wallC, -1.85, 1.7, 0, 1.3, 3.4, 0.6)
  b.part('render', wallC, 1.85, 1.7, 0, 1.3, 3.4, 0.6)
  b.part('render', wallC, 0, 0.55, 0, 2.4, 1.1, 0.6)
  b.part('render', wallC, 0, 2.95, 0, 2.4, 0.9, 0.6)
  b.part('gable', wallC, -1.25, 4.55, 0, 0.6, 2.3, 2.5, -PI2)
  b.part('gable', wallC, 1.25, 4.55, 0, 0.6, 2.3, 2.5, PI2)
  b.part('box', 0x14161c, 0, 1.75, 0.05, 1.1, 1.3, 0.5)
  // Chimney.
  b.part('render', 0x868879, 0, 6.2, 0, 0.9, 1.8, 0.75)
  b.part('box', stone, 0, 7.15, 0, 1.05, 0.14, 0.9)
  b.part('cylinder', 0x6a5a4c, -0.18, 7.35, 0, 0.18, 0.3, 0.18)
  // Side walls, broken down towards the back.
  for (const k of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const top = mix(3.3, 0.8 + 0.9 * hash(i, k + 3), smooth(0, 5, i)) * (k > 0 ? 1 : 0.92)
      b.part('render', wallC, k * 2.2, top / 2, -0.8 - i * 1.15, 0.55, top, 1.2)
    }
    b.part('ico', stone, k * 2.6, 0.2, -4.6, 0.8, 0.4, 0.9, k)
  }
  // The back gable is gone to its sill.
  b.part('render', wallC, 0, 0.5, -7.4, 4.6, 1, 0.55)
  // Two purlins across, one fallen.
  b.rod(0x2b2521, -2.2, 3.35, -1.6, 2.2, 3.3, -1.7, 0.16, false, 'box')
  b.rod(0x2b2521, -2.1, 3.3, -3.4, 1.9, 0.6, -4.2, 0.15, false, 'box')
  for (let i = 0; i < 9; i++)
    b.part('slate', 0x39404a, -1.4 + 0.4 * i, 0.08, -2.5 - 0.6 * hash(i, 4), 0.32, 0.03, 0.5, i, 0.2, 0.1)
}

// A wind-bent hawthorn: a twisted trunk leaning downwind, limbs that fork three times into
// twigs, thorns along the young wood, a few clumps of leaf and haws at the ends.
export interface Seg {
  a: V
  b: V
  r0: number
  r1: number
  depth: number
}
export interface Tree {
  segs: Seg[]
  tips: { p: V; d: V }[]
}
export function hawthorn(base: V, seed: number): Tree {
  const rnd = seeded(seed),
    segs: Seg[] = [],
    tips: { p: V; d: V }[] = []
  let p = base.clone().setY(base.y - 0.25),
    dir = new V(0, 1, 0),
    r = 0.22
  for (let i = 0; i < 6; i++) {
    dir
      .addScaledVector(WIND, 0.26)
      .add(new V((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5))
      .normalize()
    const q = p.clone().addScaledVector(dir, i ? 0.34 : 0.5)
    segs.push({ a: p, b: q, r0: r, r1: r * 0.93, depth: 0 })
    p = q
    r *= 0.93
  }
  const grow = (from: V, d: V, len: number, r: number, depth: number) => {
    const to = from.clone().addScaledVector(d, len),
      mid = from
        .clone()
        .lerp(to, 0.5)
        .add(new V(rnd() - 0.5, (rnd() - 0.5) * 0.5, rnd() - 0.5).multiplyScalar(len * 0.22))
    segs.push({ a: from, b: mid, r0: r, r1: r * 0.84, depth }, { a: mid, b: to, r0: r * 0.84, r1: r * 0.7, depth })
    if (depth >= 5) return tips.push({ p: to, d })
    const n = depth === 1 ? 3 : rnd() < 0.45 ? 3 : 2,
      turn = rnd() * TAU
    for (let i = 0; i < n; i++) {
      const a = turn + (i * TAU) / n + (rnd() - 0.5) * 0.9
      const c = d
        .clone()
        .multiplyScalar(0.7)
        .add(new V(cos(a) * 0.95, 0.12 + 0.3 * rnd() - 0.08 * depth, sin(a) * 0.95))
        .addScaledVector(WIND, 0.45)
        .normalize()
      const short = c.dot(WIND) < -0.1 ? 0.5 : 1
      grow(to, c, len * (0.6 + 0.2 * rnd()) * short, max(0.016, r * 0.62), depth + 1)
    }
  }
  const turn = rnd() * TAU
  for (let i = 0; i < 4; i++) {
    const a = turn + (i * TAU) / 4 + (rnd() - 0.5) * 0.6
    const d = new V(cos(a) * 0.9, 0.7 + 0.2 * rnd(), sin(a) * 0.9).addScaledVector(WIND, 0.5).normalize()
    grow(p.clone().addScaledVector(dir, -0.25 * (i % 2)), d, 0.95 + 0.35 * rnd(), r * 0.7, 1)
  }
  return { segs, tips }
}
export function drawTree(b: Brush, tree: Tree, seed: number) {
  const rnd = seeded(seed + 1)
  b.place(new V())
  const bark = 0x4a3c38,
    old = 0x2f2729,
    lichen = 0x7d8579
  for (const s of tree.segs) {
    const c = s.depth === 0 ? blend(old, lichen, 0.18 * rnd()) : blend(bark, old, 0.35 - 0.07 * s.depth)
    // The old wood runs on as one shaft; only the twigs taper to their ends.
    if (s.depth <= 1) {
      b.rod(c, s.a.x, s.a.y, s.a.z, s.b.x, s.b.y, s.b.z, s.r0 + s.r1)
      b.part('orb', c, s.b.x, s.b.y, s.b.z, s.r1 * 2, s.r1 * 2, s.r1 * 2)
    } else b.rod(c, s.a.x, s.a.y, s.a.z, s.b.x, s.b.y, s.b.z, s.r0 * 2, false, 'taper')
    // Thorns along the young wood.
    if (s.depth >= 2) {
      const n = s.depth === 2 ? 1 : 3
      for (let k = 0; k < n; k++) {
        const t = (k + 0.3 + 0.4 * rnd()) / n,
          x = mix(s.a.x, s.b.x, t),
          y = mix(s.a.y, s.b.y, t),
          z = mix(s.a.z, s.b.z, t),
          a = rnd() * TAU,
          l = 0.05 + 0.04 * rnd()
        b.rod(old, x, y, z, x + cos(a) * l, y + (rnd() - 0.3) * l, z + sin(a) * l, 0.016, false, 'cone')
      }
    }
  }
  // The trunk's foot spreads into the turf.
  const root = tree.segs[0].a
  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5 + rnd()
    b.rod(
      old,
      root.x,
      root.y + 0.45,
      root.z,
      root.x + cos(a) * 0.55,
      root.y + 0.05,
      root.z + sin(a) * 0.55,
      0.18,
      false,
      'cone',
    )
  }
}
// Leaf and haws: small sparse leaf along the outer twigs, shivering in the wind, and haws.
export function drawLeaves(b: Brush, tree: Tree, t: number, gust: number) {
  b.place(new V())
  for (const [i, tip] of tree.tips.entries()) {
    if (hash(i, 5) < 0.3) continue
    const sway = (0.02 + 0.03 * gust) * sin(t * (2.1 + hash(i, 2)) + i)
    for (let k = 0; k < 5; k++) {
      const back = 0.05 + 0.3 * hash(i, k + 3),
        x = tip.p.x - tip.d.x * back + (hash(i, k + 11) - 0.5) * 0.2 + WIND.x * sway,
        y = tip.p.y - tip.d.y * back + (hash(i, k + 13) - 0.5) * 0.14 + 0.015 * sin(t * 3.1 + i + k),
        z = tip.p.z - tip.d.z * back + (hash(i, k + 17) - 0.5) * 0.2 + WIND.z * sway,
        s = 0.06 + 0.06 * hash(i, k + 7)
      b.part('oct', blend(0x26331f, 0x5a6a2c, hash(i, k) * 0.7), x, y, z, s * 1.5, s * 0.5, s, i + k, sway * 6 + k)
    }
    if (hash(i, 23) < 0.35)
      for (let k = 0; k < 3; k++)
        b.part(
          'orb',
          0x9a2c22,
          tip.p.x + (hash(i, k + 31) - 0.5) * 0.16,
          tip.p.y - 0.06 - 0.05 * k,
          tip.p.z + (hash(i, k + 37) - 0.5) * 0.16,
          0.045,
        )
  }
}

// Cloth, as strips of points held apart by sticks and pushed by the wind: the rags in the
// thorn and the scavenger's scarf. Each strip is `rows` long and `cols` across.
export interface Capsule {
  a: V
  b: V
  r: number
}
interface Strip {
  start: number
  rows: number
  cols: number
  // A strip that has not yet caught is let go of nothing; it catches on what it touches.
  free: boolean
  caught: number
}
const CELL = 0.4,
  key = (x: number, y: number, z: number) => ((x + 2048) * 4096 + (y + 2048)) * 4096 + (z + 2048)
const ab = new V(),
  ap = new V(),
  q = new V(),
  wv = new V()
export class Cloth {
  p: Float32Array
  o: Float32Array
  pin: Float32Array
  pinned: Uint8Array
  links: number[] = []
  strips: Strip[] = []
  n = 0
  mesh: T.Mesh
  private colour: number[] = []
  private geo = new T.BufferGeometry()
  private nor: Float32Array
  constructor(
    L: Lighting,
    private cap: number,
  ) {
    this.p = new Float32Array(cap * 3)
    this.o = new Float32Array(cap * 3)
    this.pin = new Float32Array(cap * 3)
    this.pinned = new Uint8Array(cap)
    this.nor = new Float32Array(cap * 3)
    this.mesh = new T.Mesh(
      this.geo,
      new T.ShaderMaterial({
        defines: { ...L.solid.defines },
        uniforms: L.params,
        vertexShader: L.solid.vertexShader,
        fragmentShader: L.solid.fragmentShader,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.layers.enable(1)
  }
  // `at(i, j)` gives the resting place of the point `i` along and `j` across; `paint` its colour.
  add(
    rows: number,
    cols: number,
    at: (i: number, j: number) => V,
    paint: (i: number, j: number) => number,
    free = false,
  ) {
    const start = this.n
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        const k = this.n++,
          v = at(i, j)
        v.toArray(this.p, k * 3)
        v.toArray(this.o, k * 3)
        v.toArray(this.pin, k * 3)
        this.colour.push(paint(i, j))
      }
    const id = (i: number, j: number) => start + i * cols + j,
      link = (a: number, b: number) => {
        const d = Math.hypot(
          this.p[a * 3] - this.p[b * 3],
          this.p[a * 3 + 1] - this.p[b * 3 + 1],
          this.p[a * 3 + 2] - this.p[b * 3 + 2],
        )
        this.links.push(a, b, d)
      }
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < cols; j++) {
        if (i + 1 < rows) link(id(i, j), id(i + 1, j))
        if (j + 1 < cols) link(id(i, j), id(i, j + 1))
        if (i + 1 < rows && j + 1 < cols) {
          link(id(i, j), id(i + 1, j + 1))
          link(id(i, j + 1), id(i + 1, j))
        }
        if (i + 2 < rows) link(id(i, j), id(i + 2, j))
      }
    this.strips.push({ start, rows, cols, free, caught: -1 })
    return this.strips.length - 1
  }
  // A point a falling strip is drawn towards once it is close, so that it comes down on it.
  lure?: V
  hold(k: number, on = true) {
    this.pinned[k] = on ? 1 : 0
  }
  reset() {
    this.o.set(this.pin)
    this.p.set(this.pin)
    for (const s of this.strips) {
      s.caught = -1
      if (s.free) for (let k = s.start; k < s.start + s.rows * s.cols; k++) this.pinned[k] = 0
    }
  }
  // One step: gravity, a wind that pushes on the cloth's face, the sticks, then whatever it touches.
  step(
    dt: number,
    wind: (out: V, x: number, y: number, z: number) => V,
    things: Capsule[],
    floor: (x: number, z: number) => number,
  ) {
    const { p, o } = this
    this.normals()
    for (let k = 0; k < this.n; k++) {
      const j = k * 3
      if (this.pinned[k]) {
        p[j] = o[j] = this.pin[j]
        p[j + 1] = o[j + 1] = this.pin[j + 1]
        p[j + 2] = o[j + 2] = this.pin[j + 2]
        continue
      }
      const vx = (p[j] - o[j]) / dt,
        vy = (p[j + 1] - o[j + 1]) / dt,
        vz = (p[j + 2] - o[j + 2]) / dt
      wind(wv, p[j], p[j + 1], p[j + 2])
      const rx = wv.x - vx,
        ry = wv.y - vy,
        rz = wv.z - vz,
        nx = this.nor[j],
        ny = this.nor[j + 1],
        nz = this.nor[j + 2],
        push = (rx * nx + ry * ny + rz * nz) * 6.5
      const ax = nx * push + rx * 1.1,
        ay = ny * push + ry * 1.1 - 9.8,
        az = nz * push + rz * 1.1
      o[j] = p[j]
      o[j + 1] = p[j + 1]
      o[j + 2] = p[j + 2]
      p[j] += vx * dt * 0.995 + ax * dt * dt
      p[j + 1] += vy * dt * 0.995 + ay * dt * dt
      p[j + 2] += vz * dt * 0.995 + az * dt * dt
    }
    if (this.lure)
      for (const s of this.strips) {
        if (!s.free || s.caught >= 0) continue
        const row = s.start + Math.floor(s.rows / 2) * s.cols
        for (let k = row; k < row + s.cols; k++) {
          if (this.pinned[k]) continue
          const j = k * 3,
            dx = this.lure.x - p[j],
            dy = this.lure.y - p[j + 1],
            dz = this.lure.z - p[j + 2],
            d = Math.hypot(dx, dy, dz)
          if (d > 1.1 || d < 0.01) continue
          const f = 0.02 * (1 - d / 1.1)
          p[j] += dx * f
          p[j + 1] += dy * f * 0.3
          p[j + 2] += dz * f
        }
      }
    const l = this.links
    for (let it = 0; it < 6; it++) {
      for (let i = 0; i < l.length; i += 3) {
        const a = l[i] * 3,
          b = l[i + 1] * 3,
          dx = p[b] - p[a],
          dy = p[b + 1] - p[a + 1],
          dz = p[b + 2] - p[a + 2],
          d = Math.hypot(dx, dy, dz) || 1e-6,
          wa = this.pinned[l[i]] ? 0 : 1,
          wb = this.pinned[l[i + 1]] ? 0 : 1,
          w = wa + wb
        if (!w) continue
        const f = (d - l[i + 2]) / d / w
        p[a] += dx * f * wa
        p[a + 1] += dy * f * wa
        p[a + 2] += dz * f * wa
        p[b] -= dx * f * wb
        p[b + 1] -= dy * f * wb
        p[b + 2] -= dz * f * wb
      }
      if (it % 3 === 2) this.touch(things, floor)
    }
  }
  // The twigs filed by where they are, so each point only tries the few it could touch.
  private grid = new Map<number, Capsule[]>()
  private filed?: Capsule[]
  private file(things: Capsule[]) {
    this.filed = things
    this.grid.clear()
    for (const c of things) {
      const r = c.r + 0.05
      for (let x = Math.floor((min(c.a.x, c.b.x) - r) / CELL); x <= Math.floor((max(c.a.x, c.b.x) + r) / CELL); x++)
        for (let y = Math.floor((min(c.a.y, c.b.y) - r) / CELL); y <= Math.floor((max(c.a.y, c.b.y) + r) / CELL); y++)
          for (
            let z = Math.floor((min(c.a.z, c.b.z) - r) / CELL);
            z <= Math.floor((max(c.a.z, c.b.z) + r) / CELL);
            z++
          ) {
            const k = key(x, y, z),
              list = this.grid.get(k)
            if (list) list.push(c)
            else this.grid.set(k, [c])
          }
    }
  }
  private touch(all: Capsule[], floor: (x: number, z: number) => number) {
    const { p, o } = this
    if (this.filed !== all) this.file(all)
    for (const s of this.strips) {
      const end = s.start + s.rows * s.cols
      for (let k = s.start; k < end; k++) {
        if (this.pinned[k]) continue
        const j = k * 3
        q.set(p[j], p[j + 1], p[j + 2])
        const g = floor(q.x, q.z) + 0.03
        if (q.y < g) {
          p[j + 1] = g
          o[j] = mix(o[j], p[j], 0.6)
          o[j + 2] = mix(o[j + 2], p[j + 2], 0.6)
        }
        const things = this.grid.get(key(Math.floor(q.x / CELL), Math.floor(q.y / CELL), Math.floor(q.z / CELL)))
        if (!things) continue
        for (const c of things) {
          ab.subVectors(c.b, c.a)
          ap.subVectors(q, c.a)
          const t = clamp(ap.dot(ab) / ab.lengthSq()),
            cx = c.a.x + ab.x * t,
            cy = c.a.y + ab.y * t,
            cz = c.a.z + ab.z * t,
            dx = q.x - cx,
            dy = q.y - cy,
            dz = q.z - cz,
            d = Math.hypot(dx, dy, dz),
            r = c.r + 0.025
          if (d >= r || d < 1e-6) continue
          p[j] = cx + (dx / d) * r
          p[j + 1] = cy + (dy / d) * r
          p[j + 2] = cz + (dz / d) * r
          // Rough wood holds what touches it.
          o[j] = mix(o[j], p[j], 0.85)
          o[j + 1] = mix(o[j + 1], p[j + 1], 0.85)
          o[j + 2] = mix(o[j + 2], p[j + 2], 0.85)
          const row = Math.floor((k - s.start) / s.cols)
          if (s.free && s.caught < 0 && dy > 0 && row > s.rows * 0.2 && row < s.rows * 0.8) {
            // It has come down over a twig: from here it hangs from it.
            s.caught = row
            for (let jj = 0; jj < s.cols; jj++) {
              const m = s.start + row * s.cols + jj
              this.pinned[m] = 1
              this.pin[m * 3] = p[m * 3]
              this.pin[m * 3 + 1] = p[m * 3 + 1]
              this.pin[m * 3 + 2] = p[m * 3 + 2]
            }
          }
        }
      }
    }
  }
  private normals() {
    const { p, nor } = this
    for (const s of this.strips)
      for (let i = 0; i < s.rows; i++)
        for (let j = 0; j < s.cols; j++) {
          const k = s.start + i * s.cols + j,
            u0 = s.start + max(0, i - 1) * s.cols + j,
            u1 = s.start + min(s.rows - 1, i + 1) * s.cols + j,
            v0 = s.start + i * s.cols + max(0, j - 1),
            v1 = s.start + i * s.cols + min(s.cols - 1, j + 1)
          const ax = p[u1 * 3] - p[u0 * 3],
            ay = p[u1 * 3 + 1] - p[u0 * 3 + 1],
            az = p[u1 * 3 + 2] - p[u0 * 3 + 2],
            bx = p[v1 * 3] - p[v0 * 3],
            by = p[v1 * 3 + 1] - p[v0 * 3 + 1],
            bz = p[v1 * 3 + 2] - p[v0 * 3 + 2]
          let nx = ay * bz - az * by,
            ny = az * bx - ax * bz,
            nz = ax * by - ay * bx
          const l = Math.hypot(nx, ny, nz) || 1
          nx /= l
          ny /= l
          nz /= l
          nor[k * 3] = nx
          nor[k * 3 + 1] = ny
          nor[k * 3 + 2] = nz
        }
  }
  // Both faces of every strip, the back one wound the other way so each is lit from its own side.
  build() {
    const n = this.n,
      pos = new T.Float32BufferAttribute(new Float32Array(n * 6), 3),
      nor = new T.Float32BufferAttribute(new Float32Array(n * 6), 3),
      col = new Float32Array(n * 6),
      c = new T.Color(),
      index: number[] = []
    pos.setUsage(T.DynamicDrawUsage)
    nor.setUsage(T.DynamicDrawUsage)
    for (let k = 0; k < n; k++) {
      rgb(this.colour[k], c)
      col.set([c.r, c.g, c.b], k * 3)
      col.set([c.r * 0.82, c.g * 0.8, c.b * 0.8], (n + k) * 3)
    }
    for (const s of this.strips)
      for (let i = 0; i + 1 < s.rows; i++)
        for (let j = 0; j + 1 < s.cols; j++) {
          const a = s.start + i * s.cols + j,
            b = a + 1,
            d = a + s.cols,
            e = d + 1
          index.push(a, d, b, b, d, e)
          index.push(n + a, n + b, n + d, n + b, n + e, n + d)
        }
    this.geo.setAttribute('position', pos)
    this.geo.setAttribute('normal', nor)
    this.geo.setAttribute('color', new T.Float32BufferAttribute(col, 3))
    this.geo.setIndex(index)
  }
  write() {
    this.normals()
    const n = this.n,
      pos = this.geo.getAttribute('position') as T.BufferAttribute,
      nor = this.geo.getAttribute('normal') as T.BufferAttribute,
      P = pos.array as Float32Array,
      N = nor.array as Float32Array
    P.set(this.p.subarray(0, n * 3))
    P.set(this.p.subarray(0, n * 3), n * 3)
    for (let k = 0; k < n * 3; k++) {
      N[k] = this.nor[k]
      N[n * 3 + k] = -this.nor[k]
    }
    pos.needsUpdate = nor.needsUpdate = true
  }
  dispose() {
    this.mesh.parent?.remove(this.mesh)
    this.geo.dispose()
    ;(this.mesh.material as T.Material).dispose()
  }
}
