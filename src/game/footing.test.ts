import { Area } from './ids'
import { expect, test } from 'bun:test'
import { chamber } from '../world/chamber'
import { DROP, RUNWAY, margin, refuge, runway } from './footing'
import { island } from '../world/island'
import { Landscape } from '../ui/map'
import { V, hypot } from './math'
import { move, weapon } from './scavenger'
import { type Intent, Run, idle } from './session'
import { ship } from '../world/ship'
import { moor } from './surface'

const dt = 1 / 60
// Walk a held input for `secs` and report each fall: where the scavenger stood when it put them back.
function walk(g: Run, secs: number, input: (t: number) => Partial<Intent>) {
  const falls: { t: number; at: V; back: V }[] = []
  const cue = g.cue.bind(g)
  g.cue = (k: never, ...rest: never[]) => {
    if (k === ('fall' as never)) falls.push({ t: g.local, at: g.p.clone(), back: new V() })
    return cue(k, ...rest)
  }
  let was = 0
  for (let t = 0; t < secs; t += dt) {
    g.local += dt
    g.t += dt
    g.immune = Math.max(0, g.immune - dt)
    move(g, { ...idle(), ...input(t) }, dt)
    if (falls.length > was) falls[was++].back.copy(g.p)
  }
  return falls
}
// A deck 20 wide and 60 long hanging over a drop, like the ship's.
function deck() {
  const m = new Landscape(
    5,
    [
      [0, 0, 0, 9],
      [0, 60, 0, 9],
    ],
    [0, 30],
  )
  m.room(0, 30, 20, 60)
  return m.finish()
}
function standing(m: Landscape, x: number, z: number) {
  const g = new Run(m, 3)
  g.area = m.area
  g.hp = 1e9
  g.p.set(x, m.ground(x, z), z)
  g.safe.copy(g.p)
  g.trail = []
  g.grounded = true
  // Nothing else in the way: a guardian standing in the deck would count as somebody on it.
  g.foes = []
  g.guardian = undefined
  return g
}
const east = Math.PI / 2
// The drop is never closer than this from a respawn, and the way the scavenger went has this much floor.
const room = (m: Landscape, q: V, ux: number, uz: number) => [margin(m, q.x, q.z), runway(m, q.x, q.z, ux, uz)]

test('walking off a deck holding forward falls once, and is put back with room round it and room ahead', () => {
  const m = deck()
  for (const sprint of [false, true]) {
    const g = standing(m, 0, -30)
    const falls = walk(g, 10, () => ({ yaw: east, forward: 1, sprint }))
    expect(falls.length).toBe(1)
    const [around, ahead] = room(m, falls[0].back, 1, 0)
    expect(around).toBeGreaterThanOrEqual(2.4)
    expect(ahead).toBeGreaterThanOrEqual(RUNWAY)
    // Still put back on the deck, not somewhere new.
    expect(m.ground(falls[0].back.x, falls[0].back.z)).toBeGreaterThan(DROP)
  }
})
test('movement held through a fall waits: letting go and pressing again walks on, and falls again if it is meant', () => {
  const m = deck()
  const g = standing(m, 0, -30)
  const hp = g.hp
  const damage = () => hp - g.hp
  const falls = walk(g, 9, (t) => ({ yaw: east, forward: t < 4 ? 1 : t < 4.3 ? 0 : 1 }))
  // First fall, then held (ignored), then let go at 4.0 s and pressed again at 4.3 s into the same edge: a second.
  expect(falls.length).toBe(2)
  expect(falls[1].t).toBeGreaterThan(4.3)
  // Each deliberate fall costs what it always did: no free ones.
  expect(damage()).toBeCloseTo(2 * 27 * g.pressure, 0)
})
test('held through a fall, a strafe, a sprint and a walk back out are all the same wait', () => {
  const m = deck()
  const g = standing(m, 0, -30)
  const falls = walk(g, 8, (t) => ({ yaw: 0, x: t < 6 ? 1 : 0, sprint: true }))
  expect(falls.length).toBe(1)
  // The sprint bar was not spent standing there.
  expect(g.stamina).toBeGreaterThan(0.6)
})
test('turning to look back is steering: the held keys then carry on in the new direction', () => {
  const m = deck()
  const g = standing(m, 0, -30)
  const falls = walk(g, 4.5, (t) => ({ yaw: t < 3 ? east : -east, forward: 1 }))
  expect(falls.length).toBe(1)
  // After the turn it walked west, away from the east edge: it moved, and did not fall again.
  expect(g.p.x).toBeLessThan(falls[0].back.x - 1)
})
test('a dash or jump pressed just before the fall does not carry over to the respawn', () => {
  const m = deck()
  const g = standing(m, 0, -30)
  walk(g, 1.2, () => ({ yaw: east, forward: 1 }))
  g.dodgeHeld = 0.2
  g.buffered = 0.14
  g.p.y = -6
  g.grounded = false
  walk(g, dt, () => ({ yaw: east, forward: 1 }))
  expect(g.dodgeHeld).toBe(0)
  expect(g.buffered).toBe(0)
  expect(g.dash).toBe(0)
})
test('a dash from the respawn, along the way it fell, stays on the deck', () => {
  const m = deck()
  const g = standing(m, 0, -30)
  const falls = walk(g, 3, () => ({ yaw: east, forward: 1 }))
  expect(falls.length).toBe(1)
  const before = g.p.x
  walk(g, 0.5, (t) => ({ yaw: east, dodge: t < dt }))
  expect(g.p.x).toBeGreaterThan(before + 3)
  expect(g.p.y).toBeGreaterThan(-1)
})
test('a knock over the edge costs a fall, and the respawn is as roomy as any other', () => {
  const m = deck()
  const g = standing(m, 0, -30)
  walk(g, 1.35, () => ({ yaw: east, forward: 1 }))
  expect(g.p.x).toBeGreaterThan(7)
  g.kick.set(26, 0, 0)
  const falls = walk(g, 4, () => ({ yaw: 0 }))
  expect(falls.length).toBe(1)
  const [around, ahead] = room(m, falls[0].back, 1, 0)
  expect(around).toBeGreaterThanOrEqual(2.4)
  expect(ahead).toBeGreaterThanOrEqual(RUNWAY)
  expect(g.kick.length()).toBeLessThan(1)
})
test('a respawn is never inside cover or on a live enemy', () => {
  const m = deck()
  const g = standing(m, 0, -30)
  // Walk the deck from the west edge, then put a block where the roomiest ground was and a walker on the next.
  g.p.set(-6, 0, -30)
  g.safe.copy(g.p)
  walk(g, 1.5, () => ({ yaw: east, forward: 1 }))
  const open = refuge(g, 1, 0)
  expect(hypot(open.x - g.p.x, open.z - g.p.z)).toBeGreaterThan(0.1)
  m.block(open.x, -open.z, 3, 3, 3, 0, 0)
  const blocked = refuge(g, 1, 0)
  expect(hypot(blocked.x - open.x, blocked.z - open.z)).toBeGreaterThan(0.5)
  const q = new V(blocked.x, blocked.y, blocked.z)
  m.resolve(q, 0.43, 1.92, 0.33)
  expect(hypot(q.x - blocked.x, q.z - blocked.z)).toBeLessThan(0.05)
  const e = g.spawn('Crawler', new V(blocked.x, 0, blocked.z))
  e.hidden = false
  const clear = refuge(g, 1, 0)
  expect(hypot(clear.x - blocked.x, clear.z - blocked.z)).toBeGreaterThan(0.5)
})
test('the trail is kept to the area it was walked in', () => {
  const g = standing(deck(), 0, -30)
  walk(g, 1, () => ({ yaw: east, forward: 1 }))
  expect(g.trail.length).toBeGreaterThan(1)
  g.enter(deck())
  expect(g.trail.length).toBe(0)
  expect(g.held).toBeUndefined()
})

// The mothership's ring lane near (-80, -404): a nine metre lane over the drop, stepped off on its west side.
test('the ship lane that looped: stepping off its west lip holding forward is one fall, not a run of them', () => {
  const m = ship()
  for (const style of ['forward', 'strafe', 'sprint']) {
    const g = new Run(m, 3)
    g.area = Area.Ship
    g.t = 1800
    g.hp = 1e9
    g.p.set(-90, m.ground(-90, -380), -380)
    g.safe.copy(g.p)
    g.grounded = true
    // Along the lane to its middle, as the route runs, then off the west side.
    walk(g, 6, () => {
      const r = m.route(g.p.x, g.p.z),
        tgt = m.along(r.along + 5)
      if (g.p.z < -403 && g.p.x > -75)
        return {
          yaw: -east,
          forward: style === 'strafe' ? 0 : 1,
          x: style === 'strafe' ? -1 : 0,
          sprint: style === 'sprint',
        }
      return { yaw: Math.atan2(tgt.x - g.p.x, -(tgt.z - g.p.z)), forward: 1 }
    })
    const hp = g.hp
    const falls = walk(g, 10, () => ({
      yaw: -east,
      forward: style === 'strafe' ? 0 : 1,
      x: style === 'strafe' ? -1 : 0,
      sprint: style === 'sprint',
    }))
    expect(falls.length).toBeLessThanOrEqual(1)
    expect(hp - g.hp).toBeLessThanOrEqual(27 * g.pressure + 1)
    if (falls.length) {
      expect(margin(m, falls[0].back.x, falls[0].back.z)).toBeGreaterThanOrEqual(2.4)
      expect(runway(m, falls[0].back.x, falls[0].back.z, -1, 0)).toBeGreaterThanOrEqual(6)
    }
  }
})

// Held input against real edges: a deterministic sample of each map's drops, walked into and sprinted into.
function edges(m: Landscape, every: number) {
  const found: { x: number; z: number; nx: number; nz: number }[] = []
  for (let z = m.start.z - 900; z < m.start.z + 900; z += 6)
    for (let x = m.start.x - 260; x < m.start.x + 260; x += 6) {
      if (m.ground(x, z) < -4.5) continue
      for (let a = 0; a < 8; a++) {
        const nx = Math.cos((a * Math.PI) / 4),
          nz = Math.sin((a * Math.PI) / 4)
        if (
          m.ground(x + nx * 2, z + nz * 2) < -5.5 &&
          m.ground(x + nx * 5, z + nz * 5) < -5.5 &&
          m.ground(x - nx * 5, z - nz * 5) > -4.5 &&
          m.ground(x - nx * 9, z - nz * 9) > -4.5
        ) {
          const sx = x - nx * 9,
            sz = z - nz * 9
          const q = new V(sx, m.ground(sx, sz), sz)
          m.resolve(q, 0.43, 1.92, 0.33)
          // Nor started on a lip of its own, on ground only that wide.
          if (hypot(q.x - sx, q.z - sz) < 0.02 && margin(m, sx, sz) >= 0.8) found.push({ x, z, nx, nz })
          break
        }
      }
    }
  return found.filter((_, i) => i % every === 0)
}
for (const [name, build, every] of [
  ['moor', moor, 12],
  ['island', island, 14],
  ['chamber', chamber, 16],
  ['ship', ship, 12],
] as const)
  test(`${name}: held forward into any edge is at most one fall in eight seconds, walking or sprinting`, () => {
    const m = build()
    const sample = edges(m, every)
    expect(sample.length).toBeGreaterThan(2)
    for (const sprint of [false, true])
      for (const e of sample) {
        const g = standing(m, e.x - e.nx * 9, e.z - e.nz * 9)
        const falls = walk(g, 8, () => ({ yaw: Math.atan2(e.nx, -e.nz), forward: 1, sprint }))
        expect(falls.length).toBeLessThanOrEqual(1)
        if (falls.length) expect(margin(m, falls[0].back.x, falls[0].back.z)).toBeGreaterThanOrEqual(0.8)
      }
  })

// Cover. A wall chest-high on the scavenger stops a shot in both directions, and one waist-high lets it over.
test('a wall that hides the scavenger from a soldier also stops the scavenger shooting at its middle, and a shot at what shows over it lands', () => {
  function shoot(h: number, back: number, beyond: number, up: number) {
    const m = new Landscape(
      3,
      [
        [0, 0, 0, 21],
        [0, 70, 0, 33],
        [0, 126, 0, 24],
      ],
      [0, 98],
    )
    m.room(0, 55, 100, 177)
    m.block(0, 3, 10, h, 1.41, 0, 0)
    const g = new Run(m.finish(), 36)
    g.stock = []
    g.p.set(0, 0, -2.3 + back)
    g.safe.copy(g.p)
    g.grounded = true
    const t = g.spawn('Soldier', new V(0, 0, -3.7 - beyond))
    t.hidden = false
    const i = { ...idle(), fire: true, reach: 0, yaw: 0 }
    move(g, i, dt)
    i.pitch = Math.atan2(t.p.y + up * t.size - g.eye.y, hypot(t.p.x - g.eye.x, t.p.z - g.eye.z))
    move(g, i, dt)
    g.fireCd = 0
    const life = t.life
    weapon(g, i, dt)
    return { hit: t.life < life, sees: m.trace(t.p, g.chest) > 0.98 }
  }
  // The island's dykes, 1.36 m: neither side can hit the middle of the other...
  for (const beyond of [4, 10, 20]) {
    const middle = shoot(1.36, 1.2, beyond, 0)
    expect(middle.hit).toBe(false)
    expect(middle.sees).toBe(false)
  }
  // ...and a crosshair on the head showing over the wall lands from a step back.
  for (const beyond of [4, 10, 20]) expect(shoot(1.36, 1.2, beyond, 0.8).hit).toBe(true)
  // A waist-high wall is fired over at the middle.
  for (const beyond of [4, 10, 20]) expect(shoot(1.1, 1.2, beyond, 0).hit).toBe(true)
})
