import type { Landscape, Prop } from '../ui/map'
import { type Brush, blend, bone, ink, iron, rust, sides } from '../render/paint'
import {
  PI,
  TAU,
  V,
  abs,
  atan2,
  clamp,
  cos,
  floor,
  hash,
  hypot,
  max,
  min,
  mix,
  noise,
  seeded,
  sin,
  smooth,
  sqrt,
} from '../game/math'

// The cave: a low tor of bedded stone with turf on its back, hollow inside. The land is a height field and cannot be
// dug under, so the whole of it stands on the ground. One set of outlines, in the prop's own axes (u across, v out
// through the mouth, y up from its base), makes both the rock that is drawn and the blocks that hold a scavenger up.
//   BEDS     three beds of rock, one on the other, each stepped in from the one under it: outline and top
//   WAY      the way through, wall to wall: the mouth, the winding passage, the hall, and the narrow way out behind
//   HOLE     where the hall's roof has fallen in
//   LEDGES   flat rock along the hall's wall, each a jump above the last, up to the shelf
//   STEPS    fallen blocks outside, a way up on to the top

type P2 = readonly [number, number]
const BEDS: { top: number; line: P2[] }[] = [
  {
    top: 2.7,
    line: [
      [-19, -6],
      [-17.5, -11],
      [-12, -14.2],
      [-5, -15],
      [3, -14.6],
      [10, -15.2],
      [16.5, -13],
      [19.5, -7.5],
      [20, -1],
      [18.5, 6],
      [16.4, 11.5],
      [14.6, 15],
      [8, 15.6],
      [2.6, 15.4],
      [-4, 13.5],
      [-11, 13],
      [-16.5, 9],
      [-19.2, 2],
    ],
  },
  {
    top: 5.5,
    line: [
      [-16.6, -5],
      [-14.6, -9.8],
      [-10, -12.4],
      [-4, -13.2],
      [4, -13.4],
      [10, -13.6],
      [14.9, -12],
      [16.8, -7],
      [17, 0],
      [15.6, 6.5],
      [14.9, 12.6],
      [9, 13.8],
      [3, 13.2],
      [-2, 10.5],
      [-9, 10],
      [-14, 7],
      [-16.5, 2],
    ],
  },
  {
    top: 8.2,
    line: [
      [-14.6, -4.5],
      [-12.6, -9],
      [-8, -11.6],
      [-2, -11],
      [3, -8.6],
      [9, -6],
      [12.5, -2],
      [11.5, 4],
      [6.5, 8],
      [0, 7.4],
      [-7, 7.6],
      [-12, 5],
      [-14.7, 0.5],
    ],
  },
]
const WAY: P2[] = [
  // In at the mouth along its far wall, and round the bend.
  [13, 24],
  [12.6, 14],
  [12.2, 9.5],
  [10.4, 5.2],
  [6.5, 1.2],
  [2.2, -1.8],
  // The hall's near side, to the narrow way.
  [1.2, -5],
  [-0.8, -7.6],
  [1.2, -9.2],
  [4.5, -9.4],
  [8, -8.4],
  [12.2, -9.6],
  [13.6, -12.5],
  [13.8, -24],
  // Back along its other wall.
  [10.8, -24],
  [10.8, -13.4],
  [9.6, -11.7],
  [7.6, -11.1],
  [4.6, -12],
  [0, -12],
  [-3, -10.2],
  // Round the hall, and out.
  [-6.4, -10],
  [-10.4, -8.4],
  [-13, -4.6],
  [-13.2, -0.2],
  [-11, 3.4],
  [-7.2, 5],
  [-3.6, 4.4],
  [-1.2, 3.1],
  [2.5, 5.2],
  [5.2, 8.2],
  [5.6, 12],
  [5.2, 16],
  [4.5, 24],
]
const HOLE: P2[] = [
  [-8, -3.4],
  [-6.8, -5.2],
  [-4.4, -5.3],
  [-2.9, -3.6],
  [-3.1, -1.4],
  [-4.9, -0.4],
  [-7.2, -1],
]
/** The pool under the hole. */
const POOL = { u: -5.4, v: -2.9, r: 2.7 }
// How high the roof is along the way: [u, v, height].
const ROOF = [
  [9, 15, 4.7],
  [8.5, 8, 4.1],
  [4, 3, 4.4],
  [-6, -2.5, 6.6],
  [-11, 0, 6.5],
  [-1.4, -9.8, 3.4],
  [5, -10.6, 3],
  [11, -12, 3],
  [12.3, -16, 3.1],
] as const
// [across, along, width, depth, top, turn, bottom]
type Slab = readonly [number, number, number, number, number, number, number?]
const LEDGES: Slab[] = [
  [-5, 3.6, 3.4, 2.8, 1.25, -0.1],
  [-8.9, 3.1, 3.2, 3.4, 2.45, 0.35],
  [-11.9, -1.4, 3.6, 5, 3.65, 0],
]
const STEPS: Slab[] = [
  [20.7, -4.2, 3, 3.2, 1.35, 0.12],
  [17.7, -1, 2.4, 2.8, 4.1, -0.1],
  [13.3, -0.6, 2.6, 2.6, 6.85, 0.2],
]
// Blocks the frost has split off and shifted: along the top, as a brow over the mouth, and against its foot.
const CRAGS: Slab[] = [
  [-10.2, 2.6, 5.4, 4.6, 9.4, 0.3, 7],
  [8.6, 3.8, 4.6, 4.4, 9.05, -0.4, 6],
  [3.8, -4.6, 5.6, 3, 8.95, 0.3, 6],
  [-9.6, -7.4, 4, 3.4, 9, 0.6, 7],
  [8.4, 11.8, 8.4, 4.4, 6.5, 0.07, 5.05],
  [-14, 5.4, 4.6, 4.2, 6.6, 0.7, 2.5],
  [14.2, -8.6, 4, 4.6, 6.5, 0.3, 2.5],
  [-6.4, 9.2, 5, 3, 6.3, -0.2, 5],
  [-18.4, -2, 3.4, 5, 3.8, 0.15, -1],
  [-8.4, 12.2, 6.4, 3.4, 3.9, -0.15, -1],
  [17.2, 8.8, 3.8, 4.8, 3.9, 0.5, -1],
  [-14.6, 11.6, 4, 3.4, 1.7, 0.5, -1],
  [0.4, 14.4, 4.2, 3.2, 3.7, 0.25, -1],
  [17.2, 13.4, 3.2, 3.8, 1.8, -0.4, -1],
  [-11.6, -13.6, 5, 3, 3.8, 0.3, -1],
  [0.6, -14.6, 5.2, 2.6, 3.6, -0.1, -1],
]
// Stone grown up from the floor thick enough to stop a scavenger: [across, along, width, height].
const COLUMNS = [
  [-0.7, -5.2, 0.9, 2.1],
  [-8.9, -7.3, 1, 2.6],
  [-2.2, 1.1, 0.7, 1.4],
  [6.2, 11.6, 0.8, 1.5],
  [9.6, 5.3, 0.7, 1.3],
] as const
/** What glows on the walls: [across, along, up, how much, which way it faces]. */
const FUNGUS = [
  [12.15, 10.2, 1.7, 1, -1.5],
  [7.6, 2.4, 2.2, 1, -0.8],
  [-1.6, 3.2, 2.5, 0.8, 2.6],
  [-13, -3.4, 5, 1.1, 1.5],
  [-6.9, 4.8, 3.6, 1.1, 3],
  [-7.6, -9.4, 1.9, 1.2, 0.2],
  [0.9, -5.4, 2.2, 1, -1.2],
  [3.6, -9.5, 1.9, 0.8, 3.1],
  [9.4, -11.6, 1.7, 0.8, 0.5],
  [5.4, 9.7, 2.6, 0.8, 1.5],
] as const
const LAMP = [-10.5, 0.62, -6.4] as const
export const CAVE = { w: 40, h: 8.2, d: 30, shelf: 3.65, ledges: LEDGES, steps: STEPS }

/** How far inside an outline a point is; below nought it is outside. */
function within(line: P2[], u: number, v: number) {
  let near = Infinity,
    odd = false,
    [c, d] = line[line.length - 1]
  for (let i = 0; i < line.length; i++) {
    const a = line[i][0],
      b = line[i][1],
      x = c - a,
      z = d - b,
      along = ((u - a) * x + (v - b) * z) / (x * x + z * z),
      t = along < 0 ? 0 : along > 1 ? 1 : along,
      e = u - a - x * t,
      f = v - b - z * t,
      far = e * e + f * f
    if (far < near) near = far
    if (b > v !== d > v && u < (x * (v - b)) / z + a) odd = !odd
    c = a
    d = b
  }
  return odd ? sqrt(near) : -sqrt(near)
}
/** The height of the roof `d` metres in from the wall: the walls stand up straight, then lean over to meet. */
function vault(u: number, v: number, d: number) {
  let sum = 0,
    h = 0
  for (const [a, b, y] of ROOF) {
    const w = 1 / ((u - a) ** 2 + (v - b) ** 2 + 0.6) ** 2
    sum += w
    h += w * y
  }
  return (h / sum) * (0.64 + 0.36 * sqrt(1 - (1 - clamp(d / 2.2)) ** 2))
}
const topAt = (u: number, v: number, inset = 0) => BEDS.reduce((y, b) => (within(b.line, u, v) > inset ? b.top : y), 0)

type Block = [number, number, number, number, number, number, number]
let worked: Block[] | undefined
/** The blocks that stand for it: [across, along, width, depth, bottom, top, turn]. */
export const caveBlocks = () => (worked ??= blocksOf())
function blocksOf() {
  const out: Block[] = []
  // A wall along each side of an outline, `deep` metres into the rock. `span` says from what height to what height it
  // stands at a point, or nothing where there is no rock.
  const edge = (line: P2[], deep: number, span: (at: (into: number) => P2) => string) => {
    line.forEach(([a, b], i) => {
      const [c, d] = line[(i + 1) % line.length],
        len = hypot(c - a, d - b),
        x = (c - a) / len,
        z = (d - b) / len,
        way = (within(line, (a + c) / 2 - z * 0.05, (b + d) / 2 + x * 0.05) > 0 ? 1 : -1) * Math.sign(deep),
        n = Math.ceil(len / 0.5)
      let from = 0,
        last = ''
      for (let k = 0; k <= n; k++) {
        const t = ((k + 0.5) / n) * len,
          now = k < n ? span((into) => [a + x * t - z * way * into, b + z * t + x * way * into]) : ''
        if (now === last) continue
        if (last) {
          const [lo, hi] = last.split(',').map(Number),
            t0 = (from / n) * len,
            t1 = (k / n) * len,
            m = (t0 + t1) / 2,
            half = abs(deep) / 2
          if (hi - lo > 0.2)
            out.push([
              a + x * m - z * way * half,
              b + z * m + x * way * half,
              t1 - t0 + 0.04,
              abs(deep),
              lo,
              hi,
              atan2(z, x),
            ])
        }
        last = now
        from = k
      }
    })
  }
  BEDS.forEach((bed, i) =>
    edge(bed.line, 1.2, (at) => {
      let lo = -1
      for (const into of [0.1, 0.6, 1.1]) {
        const [u, v] = at(into),
          d = within(WAY, u, v)
        if (d > -0.15) lo = max(lo, floor(2 * vault(u, v, max(d, 0.8))) / 2)
        if (i === 2 && within(HOLE, u, v) > 0) return ''
      }
      return `${lo},${bed.top}`
    }),
  )
  edge(WAY, -0.95, (at) => {
    let hi = 9
    for (const into of [0.1, 0.5, 0.9]) hi = min(hi, topAt(...at(into)))
    return hi ? `-1,${hi}` : ''
  })
  edge(HOLE, -0.8, () => `6,${BEDS[2].top}`)
  // The rest of the rock, in the fewest slabs that lie a metre to a square.
  const cells = new Map<string, string>()
  for (let i = -20; i < 21; i++)
    for (let j = -16; j < 16; j++) {
      const u = i + 0.5,
        v = j + 0.5,
        top = topAt(u, v, 0.62),
        d = within(WAY, u, v)
      if (!top || within(HOLE, u, v) > -0.6) continue
      const lo = d > -0.65 ? floor(2 * vault(u, v, max(d, 0.6))) / 2 : -1
      if (top - lo > 0.2) cells.set(`${i},${j}`, `${lo},${top}`)
    }
  for (const [key, kind] of [...cells]) {
    if (cells.get(key) !== kind) continue
    const [i, j] = key.split(',').map(Number)
    let w = 0,
      d = 0
    while (cells.get(`${i},${j + d}`) === kind) d++
    const whole = (a: number) =>
      Array.from({ length: d }, (_, k) => cells.get(`${a},${j + k}`)).every((k) => k === kind)
    while (whole(i + w)) w++
    for (let a = 0; a < w; a++) for (let k = 0; k < d; k++) cells.delete(`${i + a},${j + k}`)
    const [lo, hi] = kind.split(',').map(Number)
    // A hair over the seam, so nothing falls between two of them.
    out.push([i + w / 2, j + d / 2, w + 0.06, d + 0.06, lo, hi, 0])
  }
  for (const [u, v, w, d, top, turn, foot = -0.5] of [...LEDGES, ...STEPS, ...CRAGS])
    out.push([u, v, w, d, foot, top, turn])
  for (const [u, v, w, h] of COLUMNS) out.push([u, v, w * 0.8, w * 0.8, -0.5, h * 0.9, 0.4])
  return out
}

const stone = 0x908a8e,
  pale = 0xaea6a8,
  deep = 0x4d485e,
  glow = 0x7df0dc,
  turf = 0x5f7a3c

export interface Skin {
  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: number, mark: number): void
}
const cut = new Map<number, number[]>()
/** Cuts the rock, once: half a second's work on a slow machine, so it is done while the moor loads, not on the way to it. */
export function quarry(fine: boolean) {
  const step = fine ? 0.6 : 0.8
  let all = cut.get(step)
  if (!all) cut.set(step, (all = carve(step)))
  return all
}
/** The rock itself, inside and out, as one closed skin drawn round the solid (surface nets), laid in the field's tile. */
export function tor(p: Prop, out: Skin, fine: boolean) {
  const all = quarry(fine)
  const c = cos(p.yaw),
    s = sin(p.yaw)
  for (let i = 0; i < all.length; i += 7) {
    const u = all[i],
      v = all[i + 2],
      nu = all[i + 3],
      nv = all[i + 5]
    out.vertex(
      p.p.x + u * c - v * s,
      p.p.y + all[i + 1],
      p.p.z + u * s + v * c,
      nu * c - nv * s,
      all[i + 4],
      nu * s + nv * c,
      all[i + 6],
      4,
    )
  }
}
function carve(step: number) {
  const rise = step * 0.8,
    nu = Math.ceil(46 / step),
    nv = Math.ceil(37 / step),
    ny = Math.ceil(11.4 / rise),
    [u0, y0, v0] = [-21.5, -0.75, -18],
    solid = new Float32Array(nu * nv * ny),
    // How far inside the way each upright of the lattice stands, and how high the roof is there.
    ways = new Float32Array(nu * nv),
    roofs = new Float32Array(nu * nv),
    id = (i: number, k: number, j: number) => (j * nu + i) * ny + k
  const slab = ([a, b, w, d, top, turn, foot = -9]: Slab, u: number, y: number, v: number) => {
    const x = (u - a) * cos(turn) + (v - b) * sin(turn),
      z = (v - b) * cos(turn) - (u - a) * sin(turn)
    // Broken off square, a little wider at the foot.
    return min(top - y, y - foot, w / 2 + 0.05 + 0.06 * (top - y) - abs(x), d / 2 + 0.05 + 0.06 * (top - y) - abs(z))
  }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const u = u0 + i * step,
        v = v0 + j * step,
        beds = BEDS.map((b) => within(b.line, u, v)),
        way = within(WAY, u, v),
        roof = vault(u, v, max(way, 0)),
        hole = within(HOLE, u, v),
        lie = noise(u * 0.35 + 7, v * 0.35 + 3),
        // Which upright joint of the rock this is in, going round it, and how near the crack beside it.
        turn = (atan2(v * 1.35, u) / TAU + 1) * 23 + 0.5 * noise(u * 0.3, v * 0.3),
        joint = floor(turn),
        crack = 0.3 * smooth(0.16, 0, min(turn - joint, joint + 1 - turn)),
        slabs = [...LEDGES, ...STEPS, ...CRAGS].filter(
          ([a, b, w, d]) => max(abs(u - a), abs(v - b)) < (w + d) / 2 + 1.5,
        )
      ways[j * nu + i] = way
      roofs[j * nu + i] = roof
      for (let k = 0; k < ny; k++) {
        const y = y0 + k * rise
        let r = -9
        for (let n = 0; n < 3; n++) {
          const foot = n ? BEDS[n - 1].top : 0,
            // Two courses to a bed, broken into blocks that have each settled a little in or out of the face.
            up = y > foot + 1.5 ? 1 : 0,
            course = 0.62 * hash(joint * 3 + n, up + 11) - 0.36 + 0.12 * up - crack
          r = max(r, min(beds[n] + course - 0.06 * (y - foot), BEDS[n].top + (n === 2 ? 0.3 * (lie - 0.5) : 0) - y))
        }
        const air = min(way + 0.02, roof - y, y - 0.05)
        r = min(r, -air, -min(hole + 0.12 * (y - 6), y - 5))
        for (const l of slabs) r = max(r, slab(l, u, y, v))
        solid[id(i, k, j)] = r
      }
    }
  // One corner of the skin in every cell the surface goes through, where its crossings lie on average.
  const spot = new Map<number, number[]>()
  for (let j = 0; j < nv - 1; j++)
    for (let i = 0; i < nu - 1; i++)
      for (let k = 0; k < ny - 1; k++) {
        const at = (n: number) => solid[id(i + (n & 1), k + ((n >> 1) & 1), j + (n >> 2))]
        let mask = 0
        for (let n = 0; n < 8; n++) if (at(n) > 0) mask |= 1 << n
        if (!mask || mask === 255) continue
        let x = 0,
          y = 0,
          z = 0,
          n = 0
        for (let a = 0; a < 8; a++)
          for (const bit of [1, 2, 4]) {
            const b = a | bit
            if (b === a || at(a) > 0 === at(b) > 0) continue
            const t = at(a) / (at(a) - at(b))
            x += (a & 1) + (bit === 1 ? t : 0)
            y += ((a >> 1) & 1) + (bit === 2 ? t : 0)
            z += (a >> 2) + (bit === 4 ? t : 0)
            n++
          }
        const g = [0, 0, 0]
        for (let a = 0; a < 8; a++) for (let q = 0; q < 3; q++) g[q] -= at(a) * (a & (1 << q) ? 1 : -1)
        const l = hypot(g[0], g[1] / 0.8, g[2]) || 1,
          u = u0 + (i + x / n) * step,
          h = y0 + (k + y / n) * rise,
          v = v0 + (j + z / n) * step,
          up = g[1] / 0.8 / l,
          c = j * nu + i,
          lie = (of: Float32Array) => mix(mix(of[c], of[c + 1], x / n), mix(of[c + nu], of[c + nu + 1], x / n), z / n)
        spot.set(id(i, k, j), [u, h, v, g[0] / l, up, g[2] / l, paint(u, h, v, up, lie(ways), lie(roofs))])
      }
  const out: number[] = []
  const quad = (a: number, b: number, c: number, d: number) => {
    const q = [a, b, c, d].map((n) => spot.get(n)!)
    if (q.some((n) => !n)) return
    for (const n of [0, 1, 2, 0, 2, 3]) for (let e = 0; e < 7; e++) out.push(q[n][e])
  }
  for (let j = 1; j < nv - 1; j++)
    for (let i = 1; i < nu - 1; i++)
      for (let k = 1; k < ny - 1; k++) {
        const here = solid[id(i, k, j)] > 0
        if (here !== solid[id(i + 1, k, j)] > 0)
          quad(id(i, k, j), id(i, k - 1, j), id(i, k - 1, j - 1), id(i, k, j - 1))
        if (here !== solid[id(i, k + 1, j)] > 0)
          quad(id(i, k, j), id(i - 1, k, j), id(i - 1, k, j - 1), id(i, k, j - 1))
        if (here !== solid[id(i, k, j + 1)] > 0)
          quad(id(i, k, j), id(i - 1, k, j), id(i - 1, k - 1, j), id(i, k - 1, j))
      }
  return out
}
// Grey-violet stone in beds, turf on whatever faces the sky, and inside, the dark, washed with what light there is.
function paint(u: number, y: number, v: number, up: number, d: number, roof: number) {
  const bed = hash(floor(y / 0.9 + 0.3 * noise(u * 0.2, v * 0.2)), 5),
    inside = smooth(-0.5, 0.1, d) * smooth(13.6, 9, v) * smooth(-14.6, -12, v) * (y < roof + 0.5 ? 1 : 0)
  let c = blend(stone, bed > 0.5 ? pale : 0x6a6473, abs(bed - 0.5))
  if (inside < 0.5 && up > 0.55 && y > 1) return blend(turf, 0x7d8a45, noise(u * 0.4, v * 0.4))
  if (inside < 0.5) c = blend(c, 0x4c5a44, smooth(1.2, 0, y) * 0.4)
  c = blend(c, deep, inside * 0.75)
  // The daylight that comes down the hole.
  const sky =
    smooth(4.6, 1.5, hypot(u - POOL.u, v - POOL.v)) * smooth(0.2, 0.7, up) +
    smooth(5.4, 7.4, y) * smooth(3.4, 2.4, hypot(u + 5.4, v + 2.9))
  c = blend(c, 0xb7bfc6, inside * min(1, sky) * 0.5)
  let near = 0
  for (const [a, b, h, k] of FUNGUS) near = max(near, k * smooth(3.4, 0.3, hypot(u - a, y - h, v - b)))
  c = blend(c, glow, near * 0.42)
  return blend(c, 0xffb866, smooth(3.8, 0.4, hypot(u - LAMP[0], y - LAMP[1], v - LAMP[2])) * 0.5)
}

/** What lies and grows in it. The rock is `tor`. */
export function cave(b: Brush, p: Prop, near: boolean) {
  const rnd = seeded(p.seed * 53 + 11)
  // What glows: caps growing out of the wall one over another, the biggest in the middle.
  for (const [u, v, y, k, face] of FUNGUS) {
    const n = near ? 7 : 3
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        out = i ? 0.24 + i * 0.075 : 0,
        s = (i ? 0.62 - i * 0.055 : 0.8) * k,
        x = u + cos(face) * sin(a) * out,
        z = v - sin(face) * sin(a) * out,
        h = y + cos(a) * out * 0.9
      b.part('dome', blend(0x4ea99c, 0x2f8f8a, rnd() * 0.6), x, h, z, s, s * 0.34, s, 0, 0, 0, true)
      b.part('dome', 0x2f6f72, x, h - s * 0.2, z, s * 0.9, s * 0.16, s * 0.9, 0, PI)
    }
  }
  // The pool: black water with the sky in the middle of it, in a rim of worn stones.
  const { u, v, r } = POOL
  b.part('cylinder', 0x0c1720, u, 0.06, v, r * 2, 0.1, r * 2)
  for (const [x, z, w, d, c] of [
    [0.5, 0.3, 2.9, 1.5, 0x142a34],
    [-0.5, -0.5, 2.2, 0.9, 0x142a34],
    [0.9, 0.35, 1.5, 0.5, 0x34525c],
    [-0.1, 0.05, 0.9, 0.22, 0x6f8f96],
    [-0.9, -0.62, 0.8, 0.16, 0x34525c],
  ] as const)
    b.part('cylinder', c, u + x, 0.062 + 0.012 * (c >> 20) + 0.004 * (x + 1), v + z, w, 0.1, d, 0.35)
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * TAU + rnd() * 0.12,
      s = 0.8 + rnd() * 0.5
    b.part(
      'hex',
      blend(deep, stone, 0.25 + rnd() * 0.5),
      u + cos(a) * (r + 0.12),
      0.04,
      v + sin(a) * (r + 0.12),
      s,
      0.24 + rnd() * 0.12,
      s * 0.75,
      rnd() * 3,
      (rnd() - 0.5) * 0.2,
    )
  }
  // Stone grown up from the floor, and down from the roof over it.
  const drip = (x: number, z: number, y: number, h: number, w: number, way: number) => {
    const c = blend(deep, pale, 0.25 + rnd() * 0.3)
    // A long point out of a low, wide foot.
    b.part('cone', c, x, y + way * h * 0.5, z, w, h, w * 0.86, rnd() * 3, way < 0 ? PI : 0)
    b.part('cone', c, x, y + way * h * 0.13, z, w * 1.7, h * 0.26, w * 1.5, rnd() * 3, way < 0 ? PI : 0)
  }
  for (const [x, z, w, h] of COLUMNS) {
    drip(x, z, -0.05, h, w, 1)
    drip(x + 0.5, z + 0.35, -0.05, h * 0.4, w * 0.6, 1)
  }
  const hang = near ? 46 : 14
  for (let i = 0, put = 0; i < 400 && put < hang; i++) {
    const x = -13 + rnd() * 26,
      z = -12 + rnd() * 23,
      d = within(WAY, x, z)
    if (d < 0.5 || within(HOLE, x, z) > -0.35) continue
    const y = vault(x, z, d),
      long = min(y - 2.7, (0.4 + rnd() * rnd() * 2.2) * (y > 5 ? 1.2 : 0.6))
    if (long < 0.25) continue
    drip(x, z, y + 0.3, long + 0.3, 0.22 + long * 0.2, -1)
    put++
  }
  // Rock at the mouth, come down off the brow.
  for (const [x, z, s, h] of [
    [3.6, 17, 1.3, 0.5],
    [14.9, 16.6, 1.6, 0.6],
    [15.4, -15.7, 1.4, 0.5],
    [9.4, -16, 1.2, 0.5],
  ]) {
    b.part('hex', stone, x, h * 0.35, z, s, h * 1.1, s * 0.8, rnd() * 3, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4)
    b.part(
      'hex',
      blend(stone, pale, 0.4),
      x + s * 0.1,
      h * 0.45,
      z,
      s * 0.7,
      h * 1.2,
      s * 0.7,
      rnd() * 3,
      (rnd() - 0.5) * 0.5,
      (rnd() - 0.5) * 0.3,
    )
  }
  if (!near) return
  camp(b, rnd)
}
// Where a turf-cutter sat out the weather, and did not come back: a box for a seat, a lamp still lit, the slane and
// the creel, a ring of ash. What came in after them left bones.
function camp(b: Brush, rnd: () => number) {
  const wood = 0x614a39,
    [x, y, z] = LAMP
  b.box(wood, x, 0.3, z, 0.8, 0.5, 0.6, 0.3)
  b.box(blend(wood, bone, 0.25), x, 0.57, z, 0.9, 0.07, 0.68, 0.3)
  b.part('cylinder', iron, x, y + 0.04, z, 0.3, 0.08, 0.3)
  b.part('cylinder', 0xffc66e, x, y + 0.22, z, 0.2, 0.28, 0.2, 0, 0, 0, true)
  for (let i = 0; i < 4; i++)
    b.rod(
      iron,
      x + 0.12 * cos(i * 1.57),
      y + 0.06,
      z + 0.12 * sin(i * 1.57),
      x + 0.1 * cos(i * 1.57),
      y + 0.4,
      z + 0.1 * sin(i * 1.57),
      0.025,
    )
  b.part('cone', rust, x, y + 0.47, z, 0.34, 0.16, 0.34)
  b.part('ring', iron, x, y + 0.6, z, 0.2, 0.2, 0.5)
  // The slane, a spade with a wing to its blade, leaned on the wall.
  b.rod(blend(wood, bone, 0.3), -11.2, 0.45, -5.9, -12.5, 2.1, -5.7, 0.075)
  b.rod(blend(wood, bone, 0.3), -12.45, 2.05, -5.95, -12.45, 2.05, -5.45, 0.075)
  b.box(iron, -11.02, 0.22, -5.92, 0.05, 0.5, 0.26, 0, 0.66)
  b.box(iron, -10.95, 0.18, -5.75, 0.3, 0.36, 0.05, 0, 0.66)
  // The creel, on its side, turf spilled from it.
  b.part('taper', 0x7d6a4c, -9.2, 0.38, -5, 0.72, 0.8, 0.72, 0.6, PI / 2)
  for (const k of [-0.28, 0, 0.28])
    b.part(
      'ring',
      0x5f4f3a,
      -9.2 + k * cos(0.6),
      0.38,
      -5 + k * sin(0.6),
      0.86 + k * 0.3,
      0.86 + k * 0.3,
      0.6,
      0.6 + PI / 2,
    )
  for (let i = 0; i < 5; i++)
    b.box(blend(0x3a2a24, 0x54402f, rnd()), -8.6 + rnd() * 0.9, 0.12, -5.3 + rnd() * 1, 0.42, 0.18, 0.2, rnd() * 3)
  // Ash, and the stones round it.
  b.part('cylinder', 0x2a272c, -10.6, 0.06, -4.2, 1, 0.06, 1)
  for (let i = 0; i < 8; i++)
    b.part(
      'hex',
      blend(deep, stone, rnd()),
      -10.6 + cos(i * 0.785) * 0.55,
      0.1,
      -4.2 + sin(i * 0.785) * 0.55,
      0.32,
      0.22,
      0.28,
      i,
    )
  // Bones by the narrow way: ribs, a long skull with its horns, a few that were carried off.
  const old = blend(bone, 0x6b6a5c, 0.2)
  for (let i = 0; i < 5; i++)
    b.part(
      'arc',
      old,
      -4.6 + i * 0.26,
      0.08,
      -8.7 + i * 0.05,
      0.9 - i * 0.08,
      0.95 - i * 0.1,
      0.8,
      PI / 2 - 0.2,
      0,
      (rnd() - 0.5) * 0.3,
    )
  b.rod(old, -4.8, 0.14, -8.75, -3.1, 0.12, -8.4, 0.1)
  b.part('oct', old, -5.3, 0.22, -8.6, 0.3, 0.3, 0.62, 1.2)
  for (const k of sides)
    b.part('horn', blend(old, ink, 0.25), -5.05, 0.42, -8.68 + k * 0.24, 0.3, 0.42, 0.5, k > 0 ? 0 : PI, 0, 0.5)
  for (let i = 0; i < 6; i++) {
    const u = -3.4 + rnd() * 3,
      v = -9.6 + rnd() * 1.6,
      a = rnd() * PI
    b.rod(old, u, 0.1, v, u + cos(a) * 0.5, 0.1, v + sin(a) * 0.5, 0.07)
  }
}

const place = (p: Prop, u: number, y: number, v: number) =>
  new V(p.p.x + u * cos(p.yaw) - v * sin(p.yaw), p.p.y + y, p.p.z + u * sin(p.yaw) + v * cos(p.yaw))
const found = new WeakMap<Landscape, Prop | undefined>()
const caveOf = (m: Landscape) => {
  if (!found.has(m))
    found.set(
      m,
      m.props.find((p) => p.kind === 'cave'),
    )
  return found.get(m)
}
/** The light it gives off, for the few real lamps there are: the old lamp and the nearest of what grows there. */
export function caveLamps(m: Landscape, eye: V, lamp: (p: V, c: number, r: number, power: number) => void) {
  const p = caveOf(m)
  if (!p || hypot(p.p.x - eye.x, p.p.z - eye.z) > 30) return
  lamp(place(p, LAMP[0], 1.1, LAMP[2]), 0xffa850, 6.5, 0.9)
  for (const [u, v, y, k, face] of FUNGUS) {
    const at = place(p, u + sin(face) * 0.8, y, v + cos(face) * 0.8)
    if (at.distanceTo(eye) < 13) lamp(at, 0x4fe0cc, 6, 0.75 * k)
  }
}
/** The daylight that stands in the hall (shafts.ts). */
export function skylight(m: Landscape) {
  const p = caveOf(m)
  return p && { ...place(p, POOL.u, 7.2, POOL.v), yaw: p.yaw, w: 4.6, d: 4.2 }
}
/** How high the black water under the hole stands, where a point is in it. */
export function sump(m: Landscape, x: number, z: number) {
  const p = caveOf(m)
  if (!p) return
  const dx = x - p.p.x - POOL.u * cos(p.yaw) + POOL.v * sin(p.yaw),
    dz = z - p.p.z - POOL.u * sin(p.yaw) - POOL.v * cos(p.yaw)
  return hypot(dx, dz) < POOL.r ? p.p.y + 0.12 : undefined
}
/** Whether a drop of rain there would be under its roof. */
export function roofed(m: Landscape, x: number, y: number, z: number) {
  const p = caveOf(m)
  if (!p || abs(x - p.p.x) > 22 || abs(z - p.p.z) > 22 || y > p.p.y + 8) return false
  const u = (x - p.p.x) * cos(p.yaw) + (z - p.p.z) * sin(p.yaw),
    v = (z - p.p.z) * cos(p.yaw) - (x - p.p.x) * sin(p.yaw)
  return within(BEDS[1].line, u, v) > 0 && within(HOLE, u, v) < 0
}
