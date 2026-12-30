import { Area } from '../game/ids'
import type { Painter } from './crowns'
import type { Landscape } from '../ui/map'
import { cos, hash, min, sin } from '../game/math'
import { blend } from '../render/paint'

// Flagstones showing through the mud. A broken course at the brow of the
// hill, then the two wheel ruts and a few chips by the first thorn.
// East, north, length, breadth and turn. All sit below the height of a boot sole.
const flags = [
  [3.97, -23.53, 0.55, 0.34, -0.41],
  [3.53, -23.28, 0.32, 0.17, 0.23],
  [4.6, -23.21, 0.75, 0.52, -0.14],
  [4.33, -22.85, 0.19, 0.13, 1.27],
  [4.91, -22.65, 0.39, 0.29, 0.74],
  [5.32, -22.53, 0.25, 0.15, -0.46],
  [2.1, -22.59, 0.59, 0.4, -0.23],
  [1.63, -22.52, 0.31, 0.33, 0.14],
  [1.24, -22.3, 0.53, 0.34, 0.56],
  [1.92, -21.93, 0.21, 0.17, 0.8],
  [1.45, -21.47, 0.84, 0.39, 0.34],
  [4.64, -20.95, 0.59, 0.27, 1.1],
  [4.09, -20.92, 0.25, 0.21, 0.1],
  [4.43, -20.23, 0.78, 0.47, -0.11],
  [3.8, -20.22, 0.41, 0.35, -0.12],
  [3.45, -20.13, 0.18, 0.12, 0.83],
  [4.29, -19.68, 0.37, 0.21, 0.92],
  [1.11, -18.6, 0.62, 0.41, 0.28],
  [0.61, -18.09, 0.65, 0.35, -0.26],
  [1.49, -17.9, 0.28, 0.14, -0.4],
  [1.12, -17.2, 0.37, 0.25, 1.09],
  [2.9, -15.52, 0.51, 0.28, 0.15],
  [3.52, -15.48, 0.57, 0.38, 0.23],
  [4.18, -15.38, 0.59, 0.4, -0.12],
  [3.49, -14.98, 0.63, 0.33, 0.1],
  [3.73, -14.37, 0.38, 0.2, 1.03],
  [-0.46, -11.66, 0.81, 0.59, 0.16],
  [0.25, -11.46, 0.58, 0.33, 0.08],
  [-0.45, -10.93, 0.75, 0.6, 0.39],
  [0.02, -10.36, 0.47, 0.35, -0.65],
  [2.97, -7.94, 0.61, 0.38, 0.12],
  [2.96, -7.57, 0.3, 0.22, 0.21],
  [3.52, -7.26, 0.75, 0.44, 0.31],
  [2.64, -1.18, 0.61, 0.49, -0.3],
  [2.08, -1.12, 0.41, 0.31, 0.52],
  [2.36, -0.69, 0.59, 0.25, -0.34],
  [1.74, -0.34, 0.52, 0.46, -0.03],
]

const cut = [
  [-0.51, 0.27],
  [-0.42, -0.46],
  [0.27, -0.48],
  [0.51, -0.15],
  [0.47, 0.43],
  [-0.26, 0.5],
]
type Point = [x: number, y: number, z: number, colour: number]

export function paving(m: Landscape, out: Painter, left: number, back: number, size: number) {
  if (m.area !== Area.Village) return
  const put = ([x, y, z, c]: Point) => out.vertex(x, y, z, 0, 1, 0, c, 4)
  for (const [i, [x, north, w, d, turn]] of flags.entries()) {
    const z = -north
    if (x < left || x >= left + size || z < back || z >= back + size) continue
    const c = cos(turn),
      s = sin(turn)
    const base = blend(0x605757, 0x9a9180, hash(i, 21))
    const lip = min(0.05, d * 0.15)
    const top: Point[] = [],
      foot: Point[] = []
    for (const [j, [a, b]] of cut.entries()) {
      const u = w * (a + 0.15 * (hash(i, j) - 0.5))
      const v = d * (b + 0.16 * (hash(j + 8, i) - 0.5))
      const dx = c * u - s * v,
        dz = s * u + c * v
      const tx = x + dx * 0.82,
        tz = z + dz * 0.82
      top.push([tx, m.ground(tx, tz) + lip * (0.52 + 0.46 * hash(j, i)), tz, base])
      foot.push([x + dx, m.ground(x + dx, z + dz) - 0.025, z + dz, 0x38353a])
    }
    // No underside. Each broken edge vanishes into the actual terrain,
    // even across the diagonal of a sloping ground tile.
    const centre: Point = [x, m.ground(x, z) + lip, z, blend(base, 0xd9c49f, 0.13)]
    for (let j = 0; j < cut.length; j++) {
      const k = (j + 1) % cut.length
      put(centre)
      put(top[k])
      put(top[j])
      put(top[j])
      put(top[k])
      put(foot[k])
      put(top[j])
      put(foot[k])
      put(foot[j])
    }
  }
}
