import { expect, test } from 'bun:test'
import { ARENA, SLACK, hold, sealed } from './arena'
import { bots } from './catalog'
import { chamber } from '../world/chamber'
import { halls } from '../world/facility'
import { REACH, guardian } from '../enemies/guardians'
import { island } from '../world/island'
import { Landscape } from '../ui/map'
import { V, bearing, distance, hypot } from './math'
import { awake } from './encounters'
import { type Enemy, GROUND, type Intent, Run, idle } from './session'
import { ship } from '../world/ship'
import { moor } from './surface'
import { tick } from './tick'

type Make = () => Landscape
const flat = (g: Run, e: Enemy) => hypot(g.p.x - e.home.x, g.p.z - e.home.z)
// A run alone with its guardian, the scavenger on the way up to it, about r from its home.
function alone(make: Make, r: number, seed = 3) {
  const g = new Run(make(), seed),
    e = g.guardian!
  g.foes = [e]
  g.camps.length = 0
  g.wave = 1e9
  for (let s = 0; s < g.map.length; s += 1) {
    const q = g.map.along(s)
    if (Math.abs(distance(q, e.home) - r) < 1.5) {
      g.p.set(q.x, g.map.ground(q.x, q.z), q.z)
      break
    }
  }
  g.safe.copy(g.p)
  expect(Math.abs(flat(g, e) - r)).toBeLessThan(3)
  return { g, e }
}
// Run back down the route, the way the scavenger came, as hard as they can; once it no longer leads away from the
// guardian, straight away from its home.
function flee(g: Run, e: Enemy, secs: number, how: Partial<Intent> = {}, watch = () => {}) {
  for (let k = 0; k < 60 * secs; k++) {
    g.hp = g.maxHP
    const back = g.map.along(g.map.route(g.p.x, g.p.z).along - 12),
      yaw = hypot(back.x - e.home.x, back.z - e.home.z) > flat(g, e) ? bearing(g.p, back) : bearing(e.home, g.p)
    tick(g, { ...idle(yaw), forward: 1, ...how, dodge: !!how.dodge && k % 40 === 0 })
    watch()
  }
}

test('once a guardian wakes its ground closes: no walk, sprint, dash or Lift leaves it until it falls', () => {
  const lift = bots.indexOf('Lift')
  for (const make of [moor, island, halls, chamber, ship])
    for (const how of [{}, { sprint: true }, { sprint: true, dodge: true }, { jump: true, hover: true }]) {
      const { g, e } = alone(make, 40)
      for (let i = 0; i < 3; i++) g.companion(lift, g.chest)
      // The walk up wakes it; from then on the scavenger stays on its ground, and it stays awake.
      tick(g, idle())
      expect(e.alert).toBe(true)
      expect(sealed(g)).toBe(e)
      let furthest = 0
      flee(g, e, 9, how, () => (furthest = Math.max(furthest, flat(g, e))))
      // They reached the edge, and it held them.
      expect(furthest).toBeGreaterThan(ARENA - 1)
      expect(furthest).toBeLessThanOrEqual(ARENA + 1e-6)
      expect(e.alert).toBe(true)
      expect(g.boss).toBe(e)
    }
  // Brought down, it opens its ground again.
  const { g, e } = alone(moor, 40)
  tick(g, idle())
  e.guard = Infinity
  g.hit(e, e.max * 2, g.p)
  expect(g.clear).toBe(true)
  expect(sealed(g)).toBeUndefined()
  flee(g, e, 12, { sprint: true })
  expect(flat(g, e)).toBeGreaterThan(ARENA + 5)
})

test('pressing on the closed edge is told and seen, and hurts nothing', () => {
  const { g, e } = alone(moor, 40)
  tick(g, idle())
  const hp = g.hp
  flee(g, e, 6, { sprint: true })
  expect(g.walled).toBeGreaterThan(0)
  expect(g.sounds.some((s) => s.kind === 'block')).toBe(true)
  expect(g.rings.length + g.bursts.length).toBeGreaterThan(0)
  // Off the edge, the line goes in a moment.
  g.p.lerp(e.home, 0.2)
  for (let k = 0; k < 70; k++) hold(g, g.p.clone(), 1 / 60)
  expect(g.walled).toBe(0)
  // Nothing the barrier did cost health; whatever did was the guardian's.
  expect(g.hp).toBeLessThanOrEqual(hp)
})

test('before it wakes the ground is open, and a shot from outside it glances off and wakes nothing', () => {
  const { g, e } = alone(moor, GROUND + 6)
  const life = e.life
  flee(g, e, 3)
  expect(flat(g, e)).toBeGreaterThan(GROUND + 10)
  g.p.copy(e.home).x += GROUND + 3
  for (let i = 0; i < 20; i++) {
    g.t += 0.5
    g.hit(e, 1e6, g.p, true)
  }
  expect(e.alert).toBe(false)
  expect(e.life).toBe(life)
  expect(sealed(g)).toBeUndefined()
  // It is seen to glance off, not to be ignored.
  expect(g.sounds.filter((s) => s.kind === 'armor').length).toBeGreaterThan(5)
  expect(g.bursts.length).toBeGreaterThan(5)
})

test('put outside a closed ground by a fall, the scavenger can only come back in, and keeps the fall\'s grace', () => {
  const { g, e } = alone(moor, 40)
  tick(g, idle())
  expect(sealed(g)).toBe(e)
  // As a fall's way back might, on ground walked before the fight: just outside the ring.
  const out = e.home.clone().addScaledVector(new V(g.p.x - e.home.x, 0, g.p.z - e.home.z).normalize(), ARENA + 6)
  g.p.set(out.x, g.map.ground(out.x, out.z), out.z)
  g.immune = 1
  const from = g.p.clone()
  g.p.x += (g.p.x - e.home.x) * 0.05
  g.p.z += (g.p.z - e.home.z) * 0.05
  hold(g, from, 1 / 60)
  expect(g.immune).toBe(1)
  expect(flat(g, e)).toBeLessThanOrEqual(ARENA + 6 + SLACK + 1e-6)
  let furthest = 0
  flee(g, e, 4, {}, () => (furthest = Math.max(furthest, flat(g, e))))
  expect(furthest).toBeLessThanOrEqual(ARENA + 6 + SLACK + 1e-6)
  // Walking back in is never held, and once in, the ring holds them as before.
  for (let k = 0; k < 60 * 8 && flat(g, e) > ARENA - 2; k++) {
    g.hp = g.maxHP
    tick(g, { ...idle(bearing(g.p, e.home)), forward: 1 })
  }
  expect(flat(g, e)).toBeLessThan(ARENA)
  expect(g.outer).toBe(ARENA)
})

test('a fall off the edge of a closed ground puts the scavenger back on the ground they walked, not on the ring over the drop', () => {
  // The mothership's east deck lies outside the core's ring and the bridge runs in from it over the drop. Woken from
  // the bridge, the scavenger walks off its side inside the ring; the way back is the deck they crossed. Measured
  // from the edge they went over, the ring used to pull them straight back onto it, over the drop, and they fell
  // again and again until they died.
  const g = new Run(ship(), 4),
    e = g.guardian!
  g.foes = [e]
  g.camps.length = 0
  g.wave = 1e9
  g.trail = [69.7, 70.9, 72.2].map((x) => ({ x, y: 0, z: -394.6 - (x - 69.7) * 0.4 }))
  g.safe.set(55.5, 0, -386)
  g.p.set(55.5, -5.8, -391.6)
  g.velocity.set(0, -9, 0)
  g.grounded = false
  e.alert = true
  expect(sealed(g)).toBe(e)
  const hp = g.hp
  tick(g, idle())
  expect(g.hp).toBeLessThan(hp)
  expect(g.map.ground(g.p.x, g.p.z)).toBeGreaterThan(-5)
  expect(flat(g, e)).toBeGreaterThan(ARENA)
  // Standing there, and walking on to the bridge from it, they never fall again.
  const fell = g.hp
  for (let k = 0; k < 60 * 6; k++) tick(g, { ...idle(bearing(g.p, new V(60, 0, -380))), forward: 1 })
  expect(g.hp).toBeGreaterThanOrEqual(fell)
  expect(g.map.ground(g.p.x, g.p.z)).toBeGreaterThan(-5)
})

test('a woken guardian never gives up the fight, wherever the scavenger is', () => {
  for (const make of [moor, island, halls, chamber, ship]) {
    const { g, e } = alone(make, 30)
    g.hit(e, 1, g.p, true)
    expect(e.alert).toBe(true)
    const life = e.life
    g.p.copy(e.home).x += GROUND + 40
    for (let i = 0; i < 600; i++) {
      awake(g, e, 1 / 60)
      guardian(g, e, 1 / 60)
      // Nor is it hurt from out there.
      g.hit(e, 1e6, g.p, true)
    }
    expect(e.alert).toBe(true)
    expect(e.life).toBe(life)
    expect(g.boss).toBe(e)
  }
})

test('a guardian that cannot walk throws its ground at a scavenger who keeps away; one that walks runs them down', () => {
  for (const make of [island, halls, ship]) {
    const { g, e } = alone(make, 50)
    expect(e.mobile).toBe(false)
    g.hit(e, 1, g.p, true)
    let marked = 0
    for (let k = 0; k < 60 * 12; k++) {
      g.hp = g.maxHP
      tick(g, idle())
      for (const h of g.hazards)
        if (h.kind === 'blast' && h.age === 1 / 60 && distance(h.from, g.p) < 4 && h.warn > 1) marked++
    }
    // A marked strike lands where they stand every few seconds, each with a moment's warning.
    expect(marked).toBeGreaterThanOrEqual(3)
    // It may ride a few metres along its gantry, and no nearer.
    expect(distance(e.p, g.p)).toBeGreaterThan(REACH - 5)
  }
  for (const make of [moor, chamber]) {
    const { g, e } = alone(make, 45)
    expect(e.mobile).toBe(true)
    g.hit(e, 1, g.p, true)
    let nearest = Infinity
    for (let k = 0; k < 60 * 20; k++) {
      g.hp = g.maxHP
      tick(g, idle())
      nearest = Math.min(nearest, distance(e.p, g.p))
    }
    expect(nearest).toBeLessThan(12)
  }
})

test('death, a new area and a new run leave no ground closed', () => {
  const { g, e } = alone(moor, 40)
  tick(g, idle())
  flee(g, e, 4, { sprint: true })
  expect(sealed(g)).toBe(e)
  g.death = 0.5
  expect(sealed(g)).toBeUndefined()
  g.death = 0
  g.enter(island())
  expect(g.walled).toBe(0)
  expect(g.outer).toBe(Infinity)
  expect(sealed(g)).toBeUndefined()
  const fresh = new Run(moor(), 3)
  expect(sealed(fresh)).toBeUndefined()
  expect(fresh.walled).toBe(0)
})
