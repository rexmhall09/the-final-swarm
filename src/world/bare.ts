import type { Prop } from '../ui/map'
import { stonesOf } from './boulders'
import { abs, cos, hypot, max, sin } from '../game/math'

// Where the turf does not grow: on and under the things that stand on the ground. A blade that rose inside a
// wall's footing, through the well's rim or its puddle, under a cart or through a boulder would poke out of
// it, so the meadow leaves those places bare. The shapes are each thing's own footprint, a little wider where a
// blade leaning in the wind would reach it, and no wider, so the grass still grows right up to them.

// A point in a prop's own axes (x along, z out), the inverse of how a brush or a boulder places it.
export function local(p: Prop, x: number, z: number): [number, number] {
  const dx = x - p.p.x,
    dz = z - p.p.z,
    c = cos(p.yaw),
    s = sin(p.yaw)
  return [dx * c + dz * s, -dx * s + dz * c]
}

// A boulder's stones, worked out once.
const rocks = new WeakMap<Prop, ReturnType<typeof stonesOf>>()
const stonesFor = (p: Prop) => {
  let s = rocks.get(p)
  if (!s) rocks.set(p, (s = stonesOf(p)))
  return s
}

const box = (u: number, v: number, a: number, b: number) => abs(u) < a && abs(v) < b
const oval = (u: number, v: number, a: number, b: number) => (u / a) ** 2 + (v / b) ** 2 < 1

export function bare(props: Prop[], x: number, z: number) {
  for (const p of props) {
    const reach = max(p.w, p.d) + 4
    if (abs(x - p.p.x) > reach || abs(z - p.p.z) > reach) continue
    const [u, v] = local(p, x, z),
      r = p.w / 2,
      f = p.d / 2
    switch (p.kind) {
      case 'cottage':
      case 'gutted':
        // The plinth, and the two steps out from the door in the front.
        if (box(u, v, r + 0.3, f + 0.3) || box(u, v - f - 0.75, 1.35, 0.95)) return true
        break
      case 'belfry':
        // The tower and its buttresses, which stand out past the corners.
        if (box(u, v, r + 0.8, f + 0.8)) return true
        break
      case 'hut':
        if (box(u, v, r + 0.25, f + 0.25)) return true
        break
      case 'well': {
        // The rim, the puddle at its foot, and the bucket lying on its side by it.
        if (hypot(u, v) < r + 0.6) return true
        if (oval(u, v - r * 1.55, 1.15, 0.9)) return true
        if (hypot(u - r - 1, v - 0.9) < 0.5) return true
        break
      }
      case 'cart': {
        // The bed, the shafts and the wheel lying in the grass beside it.
        const gone = p.seed % 2 ? 1 : -1
        if (box(u, v, r + 0.35, f + 0.3) || box(u, v - f - 0.7, r * 0.8, 0.75)) return true
        if (hypot(u - gone * (r * 1.1 + 1.2), v + 0.2) < 0.85) return true
        break
      }
      case 'dyke':
        if (box(u, v, r + 0.2, f)) return true
        break
      case 'rock':
      case 'slab':
        // Each stone, where it meets the ground: its slice there is a little narrower than its widest.
        for (const s of stonesFor(p)) {
          const a = u - s.x,
            b = v - s.z,
            c = cos(s.yaw),
            sn = sin(s.yaw)
          if (oval(a * c + b * sn, -a * sn + b * c, s.rx * 0.8, s.rz * 0.8)) return true
        }
        break
    }
  }
  return false
}
