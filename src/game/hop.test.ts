import { expect, setDefaultTimeout, test } from 'bun:test'
import { hazardLine } from './ordnance'
import { V, abs, arc, bearing, distance, hypot } from './math'
import { type Hazard, Run, idle } from './session'
import { tick } from './tick'
import { island } from '../world/island'
import { ship } from '../world/ship'

setDefaultTimeout(60000)

// How many low sweeps pass over the scavenger's place, and how many of those hurt, in a stretch of a guardian's fight.
function swept(make: () => ReturnType<typeof island>, jumps: boolean, share: number) {
  const g = new Run(make(), 5),
    e = g.guardian!
  g.camps.length = 0
  g.wave = 1e9
  const spot = new V()
  for (let s = 0; s < g.map.length; s++) {
    const q = g.map.along(s)
    if (abs(distance(q, e.home) - 16) < 1.5) {
      spot.set(q.x, g.map.ground(q.x, q.z), q.z)
      break
    }
  }
  g.p.copy(spot)
  g.safe.copy(spot)
  g.hit(e, 1, g.p, true)
  const passed = new Set<Hazard>(),
    hurt = new Set<Hazard>()
  // How long before a sweep is on them, in seconds: below nothing once it has gone by.
  const due = (h: Hazard) => {
    const [from, to] = hazardLine(h, g.map)
    return h.age < h.warn ? Infinity : (arc(bearing(from, to), bearing(from, g.p)) / h.angle) * h.duration
  }
  for (let k = 0; k < 60 * 45; k++) {
    // Nothing but the sweeps: the rest of its attacks aren't asked about here.
    g.foes = [e]
    g.projectiles.length = 0
    g.hazards = g.hazards.filter((h) => h.low)
    g.hp = g.maxHP
    g.immune = 0
    e.life = e.max * share
    if (g.grounded) {
      g.p.x = spot.x
      g.p.z = spot.z
    }
    const soon = g.hazards.some((h) => abs(due(h)) < 0.3 && due(h) > 0)
    tick(g, { ...idle(bearing(g.p, e.home)), jump: jumps && soon && g.grounded })
    for (const h of g.hazards) {
      if (h.low && abs(due(h)) < 0.03 && hypot(g.p.x - spot.x, g.p.z - spot.z) < 2) passed.add(h)
      if (h.low && h.hit) hurt.add(h)
    }
  }
  return { passed: passed.size, hurt: hurt.size }
}

test('one jump clears a low sweep of the mast and of the core, and standing in it does not', () => {
  for (const make of [island, ship])
    for (const share of [0.5, 0.2]) {
      const still = swept(make, false, share),
        over = swept(make, true, share)
      expect(still.hurt).toBeGreaterThan(1)
      expect(over.passed).toBeGreaterThan(1)
      expect(over.hurt).toBe(0)
    }
})
