import { expect, test } from 'bun:test'
import { chamber } from './chamber'
import { halls } from './facility'
import { island } from './island'
import type { Landscape, Rect } from '../ui/map'
import { V, cos, sin } from '../game/math'
import { ship } from './ship'
import { moor, village } from '../game/surface'

// The Lift drones carry the scavenger about seven metres up, so whatever solid has its top within reach of the ground
// round it can be landed on. Set down on such a top, a scavenger must stay there: not fall through it, not be pushed
// off it, and not stand in the air above it.
const makers: [string, () => Landscape][] = [
  ['village', village],
  ['moor', moor],
  ['island', island],
  ['halls', halls],
  ['assembly', chamber],
  ['ship', ship],
]
const REACH = 8.5,
  RADIUS = 0.43,
  TALL = 1.92

// The lowest ground just round a block, where a scavenger would take off from.
function below(m: Landscape, b: Rect) {
  let low = Infinity
  for (let a = 0; a < 6.28; a += 0.785) {
    const r = Math.max(b.w, b.d) + 1.2
    low = Math.min(low, m.ground(b.x + cos(a) * r, b.z + sin(a) * r))
  }
  return low
}
// The top of a block at its middle, as its own faces cut it.
function crown(b: Rect) {
  let top = b.top
  for (const f of b.faces ?? []) if (f.rise) top = Math.min(top, b.bottom + f.edge / f.rise)
  return top
}

test('every solid top within Lift reach holds a scavenger set down on its middle', () => {
  const bad: string[] = []
  for (const [name, make] of makers) {
    const m = make()
    for (const b of m.blocks) {
      if (b.top <= b.bottom || b.w < RADIUS || b.d < RADIUS) continue
      const top = crown(b),
        base = below(m, b)
      if (top - base > REACH || top < base + 0.5) continue
      // Its middle and, a foot's width in, its four corners.
      const iw = Math.max(0, b.w - 0.5),
        id = Math.max(0, b.d - 0.5)
      for (const [u, v] of [
        [0, 0],
        [iw, id],
        [-iw, id],
        [iw, -id],
        [-iw, -id],
      ]) {
        const x = b.x + u * b.c - v * b.s,
          z = b.z + u * b.s + v * b.c
        // A spot with something else over it (a roof on a house's walls, a lintel on a pylon, the next step of a
        // claw) or cut away by the top's own slopes is not a perch: what is over it is, and is tested itself.
        const p = new V(x, top + 0.02, z)
        if (m.floorBelow(x, top + 40, z) !== m.floorBelow(x, top + 0.04, z)) continue
        const here = m.floorBelow(x, top + 0.04, z)
        if (here < top - 0.06 || m.headroom(p, RADIUS, TALL) < top - 0.01) continue
        p.y = here + 0.02
        const q = p.clone(),
          support = m.resolve(q, RADIUS, TALL, 0.33)
        const moved = Math.hypot(q.x - p.x, q.z - p.z)
        // A step off a taller neighbour's side (or two, in a corner) is fine, and so is standing a little higher
        // on the edge of a neighbouring top within a foot's reach; being thrown off, or sinking in, is not.
        if (moved > RADIUS * Math.SQRT2 + 0.05 || support < here - 0.06 || support > here + 0.35)
          bad.push(
            `${name}: block at (${b.x.toFixed(1)}, ${(-b.z).toFixed(1)}) top ${top.toFixed(2)}, spot ${u.toFixed(1)},${v.toFixed(1)}: ` +
              `moved ${moved.toFixed(2)}, stood at ${support.toFixed(2)}`,
          )
      }
    }
  }
  if (bad.length) console.log(bad.join('\n'))
  expect(bad).toEqual([])
})

// The ruined houses have no roof: lifted over one and let down, the scavenger lands on the floor inside, and can walk
// in through the door, while the walls still stand to their heads.
test('a roofless ruin is open inside: a scavenger lands on its floor and walks in at its door', () => {
  for (const make of [village, moor]) {
    const m = make()
    for (const p of m.props.filter((p) => p.kind === 'gutted')) {
      const c = cos(p.yaw),
        s = sin(p.yaw)
      const at = (u: number, v: number, y: number) => new V(p.p.x + u * c - v * s, y, p.p.z + u * s + v * c)
      // Dropped into the middle of the room from over the wall heads.
      const mid = at(0, 0, p.p.y + p.h + 2)
      const floor = m.floorBelow(mid.x, mid.y, mid.z)
      expect(floor).toBeLessThan(p.p.y + 0.6)
      expect(m.resolve(mid.clone().setY(floor + 0.01), RADIUS, TALL, 0.33)).toBeCloseTo(floor, 2)
      // The wall heads are still solid all round.
      for (const [u, v] of [
        [p.w / 2 - 0.25, 0],
        [-p.w / 2 + 0.25, 0],
        [0, -p.d / 2 + 0.25],
        [p.w / 2 - 1, p.d / 2 - 0.25],
      ]) {
        const q = at(u, v, p.p.y + p.h + 1)
        expect(m.floorBelow(q.x, q.y, q.z)).toBeCloseTo(p.p.y + p.h, 2)
      }
      // In through the door from the steps, a walk at step height: never pushed back out.
      const g = new V()
      for (let v = p.d / 2 + 1.4; v > 0; v -= 0.1) {
        const q = at(0, v, 0)
        q.y = Math.max(g.y, m.ground(q.x, q.z))
        const y = m.resolve(q, RADIUS, TALL, 0.33)
        expect(Math.hypot(q.x - at(0, v, 0).x, q.z - at(0, v, 0).z)).toBeLessThan(0.02)
        g.y = y
      }
      expect(g.y).toBeCloseTo(p.p.y + 0.425, 2)
    }
  }
})
