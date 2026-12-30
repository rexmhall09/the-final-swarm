import type { Landscape } from '../ui/map'
import type { Painter } from './crowns'
import { blend } from '../render/paint'
import { cos, hash, sin, TAU } from '../game/math'

// A plan starts at the south-west corner. Every character except a space is
// one individual blade, 16cm east of the previous one, 18cm north per row.
// No brush stamps, filling empty cells or replanting when the camera moves.
export type GrassSheet = readonly (readonly [east: number, north: number, ...rows: string[]])[]

// Blade height, half-width, tip offset (east, north), turn, root and tip.
type Stroke = [number, number, number, number, number, number, number]
const pen: Record<string, Stroke> = {
  i: [0.16, 0.035, -0.04, 0.05, 0.55, 0x415433, 0x9ba851],
  j: [0.22, 0.045, -0.11, 0.02, -0.27, 0x374c34, 0x899747],
  l: [0.31, 0.042, 0.04, 0.07, 0.12, 0x385238, 0xb5b761],
  v: [0.26, 0.056, 0.14, -0.03, 1.05, 0x405832, 0x9da343],
  y: [0.38, 0.047, 0.19, 0.08, -0.66, 0x405832, 0xb9af53],
  r: [0.43, 0.048, -0.1, 0.1, 0.7, 0x384b30, 0x93a855],
  k: [0.34, 0.052, 0.08, -0.16, 1.42, 0x3b583e, 0x7d9f59],
  t: [0.57, 0.037, 0.2, 0.18, -0.45, 0x62512d, 0xd6ba72],
  w: [0.49, 0.065, -0.18, 0.13, 0.23, 0x33462f, 0x7d9454],
  f: [0.63, 0.045, 0.06, -0.14, -0.8, 0x3f4834, 0xc39175],
  a: [0.68, 0.036, 0.14, 0.05, 0.62, 0x404b39, 0xb3a360],
  b: [0.85, 0.039, -0.09, 0.04, -0.24, 0x495532, 0xab9759],
  c: [0.95, 0.031, 0.06, 0.09, -1, 0x3d4632, 0xe5cd90],
  d: [0.61, 0.057, 0.25, -0.04, 0.04, 0x464732, 0xa5894e],
  p: [0.36, 0.05, -0.07, 0.15, 0.4, 0x4d4143, 0xd68d94],
  o: [0.43, 0.024, -0.045, 0.11, 0.16, 0x304a36, 0x94a650],
  g: [0.3, 0.023, 0.09, 0.07, -0.21, 0x3a543b, 0xacc25e],
  s: [0.19, 0.041, 0.1, 0.02, -1.1, 0x424132, 0xabb164],
}

export interface Blade {
  x: number
  z: number
  stroke: Stroke
}
const plans = new WeakMap<GrassSheet, Blade[]>()
export function readGrass(sheet: GrassSheet) {
  const cached = plans.get(sheet)
  if (cached) return cached
  const blades: Blade[] = []
  for (const [east, north, ...rows] of sheet)
    for (const [j, row] of rows.entries())
      for (let i = 0; i < row.length; i++) {
        if (row[i] === ' ') continue
        const stroke = pen[row[i]]
        if (!stroke) throw new Error(`Unknown blade '${row[i]}' at ${east}, ${north}`)
        blades.push({ x: east + i * 0.16, z: -north - j * 0.18, stroke })
      }
  plans.set(sheet, blades)
  return blades
}

// The two edges of a blade meet the very triangles the player stands on.
// A folded middle catches side light. The wind only moves the curved tip.
export function paintBlade(m: Landscape, out: Painter, { x, z, stroke }: Blade, fine = true) {
  const [h, width, dx, dn, yaw, base, tip] = stroke
  const y = m.ground(x, z)
  const wx = Math.cos(yaw) * width,
    wz = Math.sin(yaw) * width
  const mx = x + dx * 0.28,
    mz = z - dn * 0.28,
    my = y + h * 0.56
  const mid = blend(base, tip, 0.6)
  const left = m.ground(x - wx, z - wz) - 0.013
  const right = m.ground(x + wx, z + wz) - 0.013
  const nx = ((left - right) * wx) / (2 * width * width)
  const nz = ((left - right) * wz) / (2 * width * width)
  const v = (a: number, b: number, c: number, color: number, weight: number) =>
    out.vertex(a, b, c, nx, 1, nz, color, 2, weight)
  v(x - wx, left, z - wz, base, 0)
  v(x + wx, right, z + wz, base, 0)
  v(mx + wx * 0.68, my, mz + wz * 0.68, mid, h * 0.21)
  v(x - wx, left, z - wz, base, 0)
  v(mx + wx * 0.68, my, mz + wz * 0.68, mid, h * 0.21)
  v(mx - wx * 0.68, my, mz - wz * 0.68, mid, h * 0.21)
  v(mx - wx * 0.68, my, mz - wz * 0.68, mid, h * 0.21)
  v(mx + wx * 0.68, my, mz + wz * 0.68, mid, h * 0.21)
  v(x + dx, y + h, z - dn, tip, h * 0.72)
  // Thrift at the cliff, buttercups and oxeyes on the verges, a few pale
  // cotton heads in the tall reeds. The blade's last point is the stem tip.
  if (stroke !== pen.p && stroke !== pen.o && stroke !== pen.g && stroke !== pen.b && stroke !== pen.f) return
  const turn = hash(x * 97, z * 89)
  const cotton = stroke === pen.b
  if (cotton && turn > 0.22) return
  const pink = stroke === pen.p || stroke === pen.f
  const petals = pink ? 0xff9ead : stroke === pen.g ? 0xffcf43 : 0xfff9db
  const eye = pink ? 0x9f4562 : cotton ? 0xe2bc83 : 0xe49829
  const count = fine ? 6 : 4
  const size = (cotton ? 0.059 : 0.094) * (0.74 + 0.49 * turn)
  const cx = x + dx,
    cy = y + h,
    cz = z - dn
  // Reuse the tip's wind weight at the edges of the cup, so the petals
  // stay with the stem when a gust passes.
  const petal = (a: number, up: number, radius: number) =>
    v(cx + cos(a) * radius, cy + size * (up + 0.2 * sin(a)), cz + sin(a) * radius, petals, h * 0.72)
  for (let i = 0; i < count; i++) {
    const a = (i / count + turn) * TAU
    const high = cotton ? 1.52 : pink ? 0.91 : 0.54
    v(cx, cy, cz, eye, h * 0.72)
    petal(a, high, size)
    petal(a + 4.8 / count, high * 0.72, size * 0.95)
  }
}
