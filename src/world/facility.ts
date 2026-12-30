import { Landscape } from '../ui/map'
import { PI, cos, sin } from '../game/math'
import { build } from './indoor'
import { hallsPlan } from './hallsPlan'

// The server halls, built from their hand-drawn plan (hallsPlan.ts).
export function halls() {
  return build(hallsPlan)
}

// A row of racks for the mothership's server rooms (ship.ts), which lays its own banks out along its decks.
export function bank(m: Landscape, x: number, s: number, n: number, yaw = 0, mimic = -1) {
  for (let i = 0; i < n; i++) {
    const d = (i - (n - 1) / 2) * 2.59
    const a = x + d * cos(yaw),
      b = s - d * sin(yaw)
    if (i === mimic) m.camp([a, b, 'Mimic', 1, yaw + PI])
    else m.prop('rack', a, b, 2.52, 4.25, 1.74, yaw, true, 0)
  }
}
