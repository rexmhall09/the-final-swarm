import { expect, test } from 'bun:test'
import { director, pursue } from '../game/encounters'
import { island } from './island'
import type { Kind, Landscape } from '../ui/map'
import { V, bearing, cos, sin } from '../game/math'
import { moor } from './moor'
import { type Enemy, Run, idle } from '../game/session'
import { tick } from '../game/tick'

// The island's western slope rises steeply from the shore: a place where anything that walks or flies at the
// scavenger has to keep to a fast-changing ground.
function slope() {
  const g = new Run(island(), 8)
  g.foes = []
  g.camps = []
  g.wave = 1e9
  const m = g.map,
    from = new V(-8.8, 0, -161.4)
  // The scavenger stands uphill, the steepest way up within a dozen metres.
  let best = new V(),
    top = -Infinity
  for (let a = 0; a < 6.28; a += 0.1) {
    const x = from.x + cos(a) * 12,
      z = from.z + sin(a) * 12
    if (m.ground(x, z) > top) {
      top = m.ground(x, z)
      best = new V(x, top, z)
    }
  }
  g.p.copy(best)
  return { g, from, rise: top - m.ground(from.x, from.z) }
}

test('a flyer circling up a steep slope stays above it, never sinking into the hillside', () => {
  const { g, from, rise } = slope()
  expect(rise).toBeGreaterThan(4)
  // The scavenger is down on the shore; the Hunter's circle round them takes it up the slope.
  const up = bearing(from, g.p)
  g.p.set(from.x, g.map.ground(from.x, from.z), from.z)
  const e = g.spawn('Hunter', new V(from.x, g.map.ground(from.x, from.z), from.z))
  expect(e.flying).toBe(true)
  e.alert = true
  e.hidden = false
  let lowest = Infinity
  for (let k = 0; k < 90; k++) {
    pursue(g, e, 1 / 60, 6.76, up, 2.84)
    lowest = Math.min(lowest, e.p.y - g.map.ground(e.p.x, e.p.z))
  }
  expect(lowest).toBeGreaterThan(0.3)
})

test('walkers shouldered aside by each other on a slope stand on the ground they are moved to', () => {
  const { g, from } = slope()
  const m = g.map
  // A pack bunched up on the slope, all making for the scavenger.
  const pack = [0, 1, 2, 3, 4].map((i) => {
    const x = from.x + 0.3 * cos(i * 2.4),
      z = from.z + 0.3 * sin(i * 2.4)
    return g.spawn('Dweller', new V(x, m.ground(x, z), z))
  })
  let lowest = Infinity
  for (let k = 0; k < 240; k++)
    for (const e of pack) {
      e.alert = true
      e.hidden = false
      pursue(g, e, 1 / 60, 4.52, bearing(e.p, g.p))
      lowest = Math.min(lowest, e.p.y - e.height - m.ground(e.p.x, e.p.z))
    }
  // Their feet stay on the ground, give or take a toe on the steepest of it.
  expect(lowest).toBeGreaterThan(-0.3)
})

// How far a flyer's body (a ball of its hit radius round its centre) clears the ground under it and round it:
// the lowest of its underside over the ground under its centre, and of its sides over a hillside beside it.
// The game keeps 0.35 m by its own samples of the ground; these are taken between them, so allow a little less.
function clearance(m: Landscape, e: Enemy) {
  let low = Infinity
  for (const s of [0, 0.35, 0.7, 0.9, 1])
    for (let i = 0; i < 12; i++) {
      const a = i * 0.52 + 0.1,
        x = e.p.x + cos(a) * s * e.size,
        z = e.p.z + sin(a) * s * e.size
      low = Math.min(low, e.p.y - Math.sqrt(1 - s * s) * e.size - m.ground(x, z))
    }
  return low
}

// The foot of the steepest bank beside a map's way (within 18 m of it, over a stretch of it): where the ground
// rises fastest within two metres. The scavenger waits on the way beside it.
function bank(m: Landscape, d0: number, d1: number) {
  let best = new V(),
    on = new V(),
    rise = -Infinity
  for (let d = d0; d <= d1; d += 2)
    for (let dx = -18; dx <= 18; dx += 1.5) {
      const q = m.along(d, dx),
        here = m.ground(q.x, q.z)
      if (here < -4) continue
      for (let a = 0; a < 6.28; a += 0.8) {
        const up = m.ground(q.x + cos(a) * 1.6, q.z + sin(a) * 1.6) - here
        if (up > rise) {
          rise = up
          best = new V(q.x, here, q.z)
          on = m.along(d, 0)
        }
      }
    }
  return { at: best, on, rise }
}

const flyers: Kind[] = ['Hunter', 'Nester', 'Wraith', 'Swarm', 'Shrike', 'Claw', 'Leech']

for (const [name, map, area] of [
  ['moor', moor, [10, 400]],
  ['island', island, [10, 300]],
] as const)
  test(`on the ${name}'s steepest bank, every flyer keeps its whole body above the hillside, whatever it does`, () => {
    const g = new Run(map(), 8)
    g.foes = []
    g.camps = []
    g.wave = 1e9
    g.immune = 1e9
    const m = g.map
    const { at, on, rise } = bank(m, area[0], area[1])
    expect(rise).toBeGreaterThan(0.6)
    g.p.set(on.x, m.ground(on.x, on.z) + 0.4, on.z)
    const worst: string[] = []
    for (const kind of flyers) {
      g.foes = []
      const e = g.spawn(kind, at.clone())
      const check = (state: string) => {
        if (!g.foes.includes(e)) throw new Error(`${kind} ${state}: left the field`)
        const c = clearance(m, e)
        if (c < 0.1) worst.push(`${kind} ${state}: ${c.toFixed(2)} m`)
      }
      check('at spawn')
      for (let k = 0; k < 40; k++) {
        tick(g, idle())
        check('idle')
      }
      e.alert = true
      for (let k = 0; k < 120; k++) {
        tick(g, idle())
        check('chasing and attacking')
      }
      // Knocked down hard into the bank, and stunned there.
      e.p.set(at.x, at.y - 0.5, at.z)
      e.stun = 1
      tick(g, idle())
      check('knocked into the bank')
      for (let k = 0; k < 30; k++) {
        tick(g, idle())
        check('stunned')
      }
      // Shot down low over the bank.
      e.p.y = at.y + 0.2
      e.life = 0
      for (let k = 0; k < 30 && e.died < 1; k++) {
        tick(g, idle())
        check('dying')
      }
    }
    expect(worst).toEqual([])
  })

test('a flyer flown into solid cover is put out of it, as the scavenger would be', () => {
  const g = new Run(moor(), 8)
  g.foes = []
  g.camps = []
  g.wave = 1e9
  g.immune = 1e9
  const m = g.map
  // The tallest solid block on the moor, and a Hunter in the middle of it.
  const b = m.blocks.filter((b) => !b.faces && b.top - b.bottom > 2).sort((a, b) => b.w * b.d - a.w * a.d)[0]
  g.p.set(b.x + 20, m.ground(b.x + 20, b.z) + 0.4, b.z)
  const e = g.spawn('Hunter', new V(b.x, m.ground(b.x, b.z), b.z))
  e.p.set(b.x, (b.top + b.bottom) / 2, b.z)
  tick(g, idle())
  // Nothing of it is left inside: pushing its body out of cover again moves it no further.
  const feet = e.p.clone()
  feet.y -= e.size
  m.resolve(feet, e.size, e.size * 2, e.size * 0.6)
  expect(Math.hypot(feet.x - e.p.x, feet.z - e.p.z)).toBeLessThan(0.01)
  expect(clearance(m, e)).toBeGreaterThan(0.1)
})

test('every walker a map places stands on its own ground, out of solid cover', () => {
  const wrong: string[] = []
  for (const [name, map] of [
    ['moor', moor],
    ['island', island],
  ] as const) {
    const g = new Run(map(), 8)
    g.foes = []
    g.wave = 1e9
    const m = g.map
    for (const [x, s] of g.camps) {
      g.p.set(x, m.ground(x, -s), -s)
      director(g, 0)
    }
    for (const e of g.foes) {
      if (e.flying) {
        const c = clearance(m, e)
        if (c < 0.1)
          wrong.push(`${name} ${e.type} at ${e.p.x.toFixed(0)}, ${e.p.z.toFixed(0)}: ${c.toFixed(2)} m clear`)
        continue
      }
      const feet = e.p.y - e.height - m.ground(e.p.x, e.p.z)
      if (Math.abs(feet) > 0.05 && e.type !== 'Sea')
        wrong.push(
          `${name} ${e.type} at ${e.p.x.toFixed(0)}, ${e.p.z.toFixed(0)}: feet ${feet.toFixed(2)} m off the ground`,
        )
    }
  }
  expect(wrong).toEqual([])
})
