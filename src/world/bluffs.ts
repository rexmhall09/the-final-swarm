import { blend } from '../render/paint'
import { hash, hypot, max, min, noise } from '../game/math'

// Steep ground is rock, and rock is broken. The land falls as one smooth slope of two-metre triangles; wherever it is
// too steep for turf each triangle is cut along beds that run through the hill, and the beds are stepped: a ledge,
// then a face steeper than the slope, then the next ledge. Every cut is worked out from the edge it lies on and
// nothing else, so neighbouring triangles and tiles always meet. The steps lie half over and half under the slope the
// scavenger is stopped by, and die away where the rock gives out into turf.

/** A corner of the ground: where it is, its place among the beds, and how bare the rock is there, 0 to 1. */
export interface Corner {
  x: number
  y: number
  z: number
  bed: number
  bare: number
  turf: number
  nx: number
  ny: number
  nz: number
}
type Put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, color: number, bare: number) => void

const stone = [0x6b6a64, 0x7b776b, 0x5c605f, 0x857b6a, 0x54575a, 0x6f7264]
const DEEPEST = -60
// The cuts, from the bottom up: each bed starts at an even one, and its face at the odd one after it. `rise` is how far
// the ground is moved at each: up at the foot of a ledge, down at the back of it.
const cuts: number[] = [],
  rise: number[] = []
for (let y = DEEPEST, k = 0; y < 130; k++) {
  const tall = 1.4 + 2.6 * hash(k, 7) ** 1.4
  cuts.push(y, y + tall * (0.4 + 0.2 * hash(k, 11)))
  rise.push(0.2 * tall, -0.2 * tall)
  y += tall
}
const first = (v: number) => {
  let a = 0,
    b = cuts.length - 1
  while (a < b) {
    const c = (a + b + 1) >> 1
    if (cuts[c] <= v) a = c
    else b = c - 1
  }
  return a
}

/** The bed a point of the hill lies in: its height, with the beds dipping, faulted a little from place to place and
 *  ragged along their edges. */
export function strata(x: number, y: number, z: number) {
  return y + 0.09 * x - 0.05 * z + 5 * noise(x * 0.03 + 9, z * 0.03) + 1.6 * (noise(x * 0.21 + 3, z * 0.21) - 0.5)
}

const shift = (p: Corner) => {
  const i = first(p.bed),
    t = (p.bed - cuts[i]) / (cuts[i + 1] - cuts[i])
  return rise[i] + (rise[i + 1] - rise[i]) * t
}
/** Where a point of the slope stands once the rock is broken. */
function broken(p: Corner): [number, number, number] {
  const r = p.bare
  if (r <= 0) return [p.x, p.y, p.z]
  // Buttresses and gullies: the face stands out and falls back in broad upright swells.
  const out = r * 1.5 * (noise(p.x * 0.3 + p.y * 0.04, p.z * 0.3 + 5) - 0.5)
  return [p.x + out * p.nx, p.y + r * shift(p), p.z + out * p.nz]
}
const between = (a: Corner, b: Corner, cut: number): Corner => {
  // Always worked from the same end, so both triangles on an edge get the same point.
  if (b.x < a.x || (b.x === a.x && b.z < a.z)) [a, b] = [b, a]
  const t = (cut - a.bed) / (b.bed - a.bed),
    at = (u: number, v: number) => u + (v - u) * t
  return {
    x: at(a.x, b.x),
    y: at(a.y, b.y),
    z: at(a.z, b.z),
    bed: cut,
    bare: at(a.bare, b.bare),
    turf: blend(a.turf, b.turf, t),
    nx: at(a.nx, b.nx),
    ny: at(a.ny, b.ny),
    nz: at(a.nz, b.nz),
  }
}

/** One triangle of steep ground, broken into its beds. */
export function bluff(a: Corner, b: Corner, c: Corner, put: Put) {
  const corners = [a, b, c],
    low = min(a.bed, b.bed, c.bed),
    high = max(a.bed, b.bed, c.bed)
  for (let i = first(low); i + 1 < cuts.length && cuts[i] < high; i++) {
    const from = cuts[i],
      to = cuts[i + 1],
      band: Corner[] = []
    for (let e = 0; e < 3; e++) {
      const p = corners[e],
        q = corners[(e + 1) % 3]
      if (p.bed >= from && p.bed <= to) band.push(p)
      const cross = [from, to].filter((v) => (p.bed < v && q.bed > v) || (p.bed > v && q.bed < v))
      if (q.bed < p.bed) cross.reverse()
      for (const v of cross) band.push(between(p, q, v))
    }
    if (band.length < 3) continue
    const spots = band.map(broken),
      ledge = i % 2 === 0,
      // Each bed is one stone the whole way round the hill.
      tone = stone[Math.floor(hash(i >> 1, 4) * 6)]
    for (let k = 1; k + 1 < band.length; k++) {
      const [p, q, r] = [spots[0], spots[k], spots[k + 1]]
      const area = hypot(
        (q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]),
        (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]),
        (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]),
      )
      if (area < 1e-6) continue
      const three = [band[0], band[k], band[k + 1]]
      three.forEach((c, j) => {
        // The light rolls over the hill as one form, and breaks only at the beds: a ledge looks up, a face looks out.
        const v = [p, q, r][j],
          up = c.ny + c.bare * (ledge ? 0.45 : -0.3),
          l = hypot(c.nx, up, c.nz) || 1
        // Turf creeps out along the ledges near the top, and thins to moss further down.
        const color = blend(c.turf, tone, c.bare * (ledge ? 0.72 : 1))
        put(v[0], v[1], v[2], c.nx / l, up / l, c.nz / l, color, c.bare)
      })
    }
  }
}
