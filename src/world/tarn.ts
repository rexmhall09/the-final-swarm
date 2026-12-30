import type { Landscape } from '../ui/map'
import { blend } from '../render/paint'
import { cos, hypot, max, min, noise, sin, smooth } from '../game/math'

// A pool's outline and its bank. The ground is a grid of two-metre triangles, so where it dips under a pool's level
// the edge comes out in straight cuts and corners. The water is drawn instead to a smooth outline just inside that
// edge, and a low bank of turf, dark with wet peat at the water, runs round it and covers the grid's own edge.

const spokes = 120
const turn = Math.PI * 2

export interface Tarn {
  /** Points round the water's edge: x, z, and the way out from the water. */
  rim: { x: number; z: number; ox: number; oz: number }[]
  /** How far out the ground itself comes up through the water, at each point. */
  far: number[]
  /** The surface, as rings of `spokes` points from the middle out, with the depth to draw at each. */
  pos: number[]
  deep: number[]
  index: number[]
}

export function tarn(m: Landscape, [x, s, w, d, y]: number[]): Tarn {
  // Where the ground first stands above the water along each spoke, as a part of the pool's own size.
  const edge: number[] = []
  for (let j = 0; j < spokes; j++) {
    const a = (j / spokes) * turn,
      c = cos(a) * w,
      e = sin(a) * d
    let r = 0.35
    while (r < 1.5 && m.ground(x + c * r, -s + e * r) < y - 0.03) r += 0.01
    edge.push(r)
  }
  // The smooth outline stays inside that edge everywhere: the least of each point's neighbours, then their average.
  const around = (list: number[], j: number) => list[(j + spokes) % spokes]
  const reach = 6,
    span = Array.from({ length: reach * 2 + 1 }, (_, i) => i - reach)
  const least = edge.map((_, j) => Math.min(...span.map((k) => around(edge, j + k))))
  // Small bays and points of turf keep it from being an oval.
  const line = least.map((_, j) => {
    const a = (j / spokes) * turn,
      bay = 0.5 + 0.28 * sin(a * 3 + x) + 0.22 * sin(a * 5 - s * 1.7)
    return (span.reduce((v, k) => v + around(least, j + k), 0) / span.length) * (1 - 0.13 * bay)
  })
  const at = (j: number, r: number) => {
    const a = (j / spokes) * turn
    return [x + cos(a) * w * r, -s + sin(a) * d * r]
  }
  const rim = line.map((r, j) => {
    const [px, pz] = at(j, r),
      [ax, az] = at(j - 1, around(line, j - 1)),
      [bx, bz] = at(j + 1, around(line, j + 1)),
      l = hypot(bx - ax, bz - az) || 1
    return { x: px, z: pz, ox: (bz - az) / l, oz: -(bx - ax) / l }
  })
  const far = edge.map((r, j) => {
    const [px, pz] = at(j, r)
    return hypot(px - rim[j].x, pz - rim[j].z)
  })
  const pos: number[] = [],
    deep: number[] = [],
    index: number[] = [],
    rings = 14
  for (let i = 0; i <= rings; i++)
    for (let j = 0; j < spokes; j++) {
      const u = i / rings,
        [px, pz] = at(j, line[j] * u)
      pos.push(px, y, pz)
      deep.push(1 - u * u)
      if (i === rings) continue
      const a = i * spokes + j,
        b = i * spokes + ((j + 1) % spokes)
      index.push(a, b, a + spokes, b, b + spokes, a + spokes)
    }
  return { rim, far, pos, deep, index }
}

type Put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, color: number) => void

/** The bank: from under the water over a low lip of wet peat and turf and down into the ground. */
export function bank(
  m: Landscape,
  pool: number[],
  t: Tarn,
  turf: (x: number, z: number, y: number) => number,
  put: Put,
) {
  const y = pool[4],
    n = t.rim.length
  // Out from the water's edge, height over the water, how far it leans out, and how much of it is bare peat.
  const rows = [
    [-0.18, -0.3, 0.3, 1],
    [0, 0.025, 0.3, 0.7],
    [0.16, 0.06, 0.2, 0.22],
    [0.4, 0.09, 0.08, 0],
    [0.8, 0.09, 0, 0],
    [1.4, 0.06, 0, 0],
    [2.1, -0.12, 0, 0],
  ]
  const points = rows.map(([out, up, lean, peat], i) =>
    t.rim.map((p, j) => {
      // Past the lip the bank is as wide as it has to be to pass the ground's own edge.
      const wide = i < 3 ? out : 0.16 + (out - 0.16) * max(0.8, (t.far[j] + 0.7) / 1.2),
        lump = i > 1 && i < 6 ? 0.05 * (noise(p.x * 1.3, p.z * 1.3) - 0.4) : 0,
        x = p.x + p.ox * wide,
        z = p.z + p.oz * wide,
        ground = m.ground(x, z)
      const h = i < 2 ? y + up + lump : i === 6 ? ground - 0.12 : max(y + up + lump, ground + min(0.05, up))
      const nx = -p.ox * lean,
        nz = -p.oz * lean,
        l = hypot(nx, 1, nz)
      return {
        x,
        y: h,
        z,
        nx: nx / l,
        ny: 1 / l,
        nz: nz / l,
        c: blend(turf(x, z, h), 0x2c3426, peat * smooth(1.2, 0.2, h - y)),
      }
    }),
  )
  for (let i = 0; i + 1 < rows.length; i++)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n
      for (const v of [points[i][j], points[i][k], points[i + 1][j], points[i][k], points[i + 1][k], points[i + 1][j]])
        put(v.x, v.y, v.z, v.nx, v.ny, v.nz, v.c)
    }
}
