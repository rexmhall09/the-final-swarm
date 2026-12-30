import type { Landscape } from '../ui/map'
import { cos, PI, sin, TAU } from '../game/math'
import type { Brush } from '../render/paint'
import { brass, brassDark, CS, CX, gold, navy0, navy1, navy3 } from './shipPlan'
import { roundSolid } from '../game/solids'

// Both the mesh and the contacts use the radial frame of the six claws. A
// maintenance collar on the outside of each bend makes a foothold reachable
// from the deck on a single Lift. The tip can be reached from the collar.
const foot = 8.6
const tip = 7.4
const collar = { r: 9.24, y: 5.32, w: 2.08, h: 0.24 }

export function cradleContacts(m: Landscape) {
  roundSolid(m.block(CX, CS, 15.1, 0.15, 15.1, 0, 0))
  roundSolid(m.block(CX, CS, 8.6, 0.32, 8.6, 0, 0.09))
  roundSolid(m.block(CX, CS, 8.2, 0.37, 8.2, 0, 0.15))
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6
    const section = (r: number, y: number, h: number, w: number, d: number) =>
      m.block(CX + r * sin(a), CS + r * cos(a), w, h, d, a, y)
    roundSolid(section(foot, 0, 2.5, 3.1, 3.1), 2.5)
    // Follow the swept quarter turn of the horn in paint.ts. A bounding
    // column here would block shots through the empty space under the tip.
    for (let j = 1; j < 9; j++) {
      const u = (j + 0.5) / 9,
        theta = (u * PI) / 2
      const r = foot - 2.4 * (1 - cos(theta))
      const radius = 0.2 * (1 - u) ** 0.8 + 0.004
      const y0 = tip * sin((j * PI) / 18)
      const y1 = tip * sin(((j + 1) * PI) / 18)
      const side = 2.4 * (cos((j * PI) / 18) - cos(((j + 1) * PI) / 18))
      roundSolid(section(r, y0, y1 - y0, 8.8 * radius, 9.6 * radius + side))
    }
    roundSolid(section(collar.r, collar.y - collar.h, collar.h, collar.w, collar.w))
  }
}

export function claw(b: Brush, a: number) {
  const x = sin(a),
    z = -cos(a)
  b.part('horn', navy1, foot * x, tip / 2, foot * z, 4.4, tip, 4.8, a + PI)
  b.part('dome', navy0, foot * x, 1.25, foot * z, 3.1, 2.5, 3.1)
  b.part('orb', gold, foot * x * 0.9, 2.7, foot * z * 0.9, 0.9, 0.9, 0.9, 0, 0, 0, true)

  const { r, y, h, w } = collar
  b.part('cylinder', brassDark, x * r, y - h / 2, z * r, w, h, w, a)
  b.part('cylinder', brass, x * r, y - h * 0.35, z * r, w + 0.035, 0.08, w + 0.035, a)
  b.part('cylinder', navy3, x * r, y - 0.015, z * r, w - 0.14, 0.04, w - 0.14, a)
  for (const k of [-1, 1]) {
    const dx = k * 0.4 * z,
      dz = -k * 0.4 * x
    b.rod(navy3, 8.34 * x + dx, 3.72, 8.34 * z + dz, 9.76 * x + dx, y - 0.16, 9.76 * z + dz, 0.17)
    b.light(gold, x * 10.02 + dx * 0.6, y + 0.01, z * 10.02 + dz * 0.6, 0.14, 0.025, 0.074, a)
  }
}
