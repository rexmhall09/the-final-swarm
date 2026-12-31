import { Bot } from './ids'
import { expect, test } from 'bun:test'
import { bots, upgrades } from './catalog'
import { Landscape } from '../ui/map'
import { idle, type Intent, Run } from './session'
import { LEAP, STINT, fleet, move } from './scavenger'

// Flat room, plus true elevated, solid cover in the individual cases. Use the
// same 60 Hz step as main.ts, and send a Jump edge for each separate press.
const dt = 1 / 60
const run = { forward: 1, sprint: true }
function course() {
  const m = new Landscape(
    3,
    [
      [0, 0, 0, 12],
      [0, 82, 0, 12],
    ],
    [0, 68],
  )
  m.room(0, 31, 60, 96)
  const g = new Run(m.finish(), 194)
  g.foes.length = 0
  return g
}
function steer(g: Run, input: Partial<Intent> = {}, frames = 1) {
  const i = { ...idle(), ...input }
  for (let k = 0; k < frames; k++) move(g, i, dt)
}
function land(g: Run, input: Partial<Intent> = {}) {
  for (let t = 0; t < 180 && !g.grounded; t++) steer(g, input)
  expect(g.grounded).toBe(true)
}

test('moving and jumping on the same frame commits the chosen speed immediately', () => {
  const g = course()
  steer(g, { ...run, jump: true })
  expect(-g.velocity.z).toBeGreaterThan(6.4)
  land(g, run)
  // A sprinting jump is thrown forward at LEAP, faster than the sprint, so it clears about ten metres.
  expect(-g.p.z).toBeGreaterThan(9.6)
  expect(-g.p.z).toBeLessThan(10.6)
  // A fractional stick should still be fractional.
  const h = course()
  steer(h, { forward: 0.4, jump: true })
  land(h, { forward: 0.4 })
  expect(-h.p.z).toBeGreaterThan(1.8)
  expect(-h.p.z).toBeLessThan(2.15)
})

test('releasing sprint in the air keeps takeoff speed, a brief thumb regrip keeps momentum', () => {
  const g = course()
  steer(g, run, 26)
  steer(g, { ...run, jump: true })
  steer(g, { forward: 1 }, 12)
  expect(-g.velocity.z).toBeGreaterThan(10)
  steer(g, {}, 5)
  expect(-g.velocity.z).toBeGreaterThan(7.6)
  steer(g, { x: -1 }, 8)
  expect(g.velocity.x).toBeLessThan(-7.7)
  expect(Math.hypot(g.velocity.x, g.velocity.z)).toBeLessThanOrEqual(LEAP + 0.001)
  land(g)
  steer(g, {}, 14)
  expect(g.velocity.length()).toBeLessThan(0.1)
})

test('Double jump is an upgrade, not a drone, and adds one fresh press per stack', () => {
  const n = upgrades.indexOf('Double jump')
  expect(n).toBeGreaterThanOrEqual(0)
  expect(bots.includes('Double jump')).toBe(false)
  const g = course()
  g.u[n] = 1
  expect(g.fleet.length).toBe(0)
  steer(g, { jump: true, hover: true, ...run })
  steer(g, { hover: true, ...run }, 24)
  expect(g.jumps).toBe(0)
  expect(g.velocity.y).toBeLessThan(0)
  steer(g, { jump: true, x: 1 })
  expect(g.jumps).toBe(1)
  expect(g.velocity.y).toBeGreaterThan(7)
  expect(g.velocity.x).toBeGreaterThan(5)
  steer(g, { x: 1 }, 17)
  steer(g, { jump: true, x: 1 })
  expect(g.velocity.y).toBeLessThan(3)
  expect(g.p.y).toBeGreaterThan(2.8)
  g.u[n]++
  steer(g, { jump: true })
  expect(g.jumps).toBe(2)
  land(g)
  expect(g.jumps).toBe(0)
})

test('a tap while falling without Double jump does not turn into a Lift ride, holding still does', () => {
  const g = course()
  g.companion(Bot.Lift, g.p)
  steer(g, { jump: true })
  steer(g, {}, 26)
  const descending = g.velocity.y
  steer(g, { jump: true, hover: true })
  expect(g.flying).toBe(false)
  expect(g.velocity.y).toBeLessThan(descending)
  steer(g, { hover: true }, 13)
  expect(g.flying).toBe(true)
  expect(g.velocity.y).toBeGreaterThan(0)
  expect(g.jumps).toBe(0)
})

test('an overhead beam arrests a rising jump without throwing the runner sideways', () => {
  const g = course()
  g.map.block(0, 2, 10, 0.18, 12, 0.36, 2.65)
  steer(g, { jump: true, forward: 1 })
  let peak = g.p.y
  for (let i = 0; i < 40; i++) {
    steer(g, { forward: 1 })
    peak = Math.max(peak, g.p.y)
    expect(Math.abs(g.p.x)).toBeLessThan(0.001)
  }
  expect(peak).toBeCloseTo(2.65 - 1.92, 3)
  expect(g.grounded).toBe(true)
  expect(-g.p.z).toBeGreaterThan(4)
})

test('a fast descent lands on the top of a thin raised platform and can run off it', () => {
  const g = course()
  const deck = g.map.block(0, 0, 6, 0.12, 4, 0.62, 6.25)
  g.grounded = false
  g.p.y = deck.top + 1.6
  g.velocity.y = -100
  steer(g)
  expect(g.p.y).toBeCloseTo(deck.top, 5)
  expect(g.grounded).toBe(true)
  steer(g, run, 28)
  expect(g.grounded).toBe(false)
  land(g, run)
  expect(g.p.y).toBe(0)
})

test('a jump just after the edge and a tap just before landing each start one new arc', () => {
  const g = course()
  g.map.block(0, 0, 5, 1.2, 5, 0, 0)
  g.p.y = 1.2
  for (let n = 0; g.grounded && n < 40; n++) steer(g, run)
  expect(g.grounded).toBe(false)
  steer(g, run, 3)
  steer(g, { ...run, jump: true })
  expect(g.velocity.y).toBeGreaterThan(7)
  for (let n = 0; g.p.y > 0.55 && n < 90; n++) steer(g, run)
  steer(g, { jump: true, ...run })
  steer(g, run, 5)
  expect(g.velocity.y).toBeGreaterThan(6)
})

test('Lift drones take turns: a second one takes over when the first is spent, or is shot down while carrying', () => {
  const ride = (lifts: number, lose = false) => {
    const g = course()
    for (let k = 0; k < lifts; k++) g.companion(Bot.Lift, g.p)
    steer(g, { jump: true })
    let t = 0,
      swaps = 0,
      sag = 0
    for (; t < 40 * 60; t++) {
      const before = g.lifter
      move(g, { ...idle(), hover: true }, dt)
      fleet(g, dt)
      if (g.lifter !== before && g.flying) swaps++
      if (t > 30 && g.flying) sag = Math.min(sag, g.velocity.y)
      if (lose && t === 90) for (const d of g.fleet) if (d.type === Bot.Lift && d.p.distanceTo(g.p) < 3) d.hp = 0
      if (t > 30 && !g.flying) break
    }
    return { time: t / 60, swaps, sag }
  }
  const one = ride(1),
    two = ride(2)
  expect(one.swaps).toBe(0)
  expect(one.time).toBeGreaterThan(STINT - 0.3)
  expect(one.time).toBeLessThan(STINT + 0.6)
  expect(two.swaps).toBe(1)
  expect(two.time).toBeGreaterThan(2 * STINT - 0.3)
  // The weight dips as it changes hands, and is caught: never a fall.
  expect(two.sag).toBeLessThan(0.5)
  expect(two.sag).toBeGreaterThan(-2.5)
  // Losing the one that is carrying leaves the ride to the other, with what is left of its own stint.
  const lost = ride(2, true)
  expect(lost.time).toBeGreaterThan(1.6)
  expect(lost.time).toBeLessThan(STINT + 0.6)
  expect(ride(1, true).time).toBeLessThan(1.7)
})

test('a Lift drone lost after its stint is spent costs nothing: the one carrying keeps the scavenger up', () => {
  for (const how of ['shot', 'snared'] as const) {
    const g = course()
    for (let k = 0; k < 2; k++) g.companion(Bot.Lift, g.p)
    steer(g, { jump: true })
    let t = 0,
      lost = false,
      sag = 0
    for (; t < 30 * 60; t++) {
      const hands = g.lifter
      move(g, { ...idle(), hover: true }, dt)
      fleet(g, dt)
      if (hands !== g.lifter && lost) sag++
      // A second into the second stint, the first, spent drone is lost.
      if (!lost && g.hoverTime > STINT + 1) {
        const carrier = g.fleet.reduce((a, b) => (a.p.distanceTo(g.p) < b.p.distanceTo(g.p) ? a : b))
        const spent = g.fleet.find((d) => d !== carrier)!
        if (how === 'shot') g.damageBot(spent, 1e4)
        else spent.snared = true
        lost = true
      }
      if (t > 30 && !g.flying) break
    }
    expect(lost).toBe(true)
    expect(t / 60).toBeGreaterThan(2 * STINT - 0.3)
    // The same drone carries on: no change of hands.
    expect(sag).toBe(0)
  }
})

test('a Lift drone shot down while carrying hands over with a dip, and the run of turns goes on in order', () => {
  const g = course()
  for (let k = 0; k < 3; k++) g.companion(Bot.Lift, g.p)
  steer(g, { jump: true })
  let handed = 0,
    dip = 0,
    lost = false
  for (let t = 0; t < 30 * 60; t++) {
    const hands = g.lifter
    move(g, { ...idle(), hover: true }, dt)
    fleet(g, dt)
    if (hands !== g.lifter) handed++
    if (lost) dip = Math.min(dip, g.grip)
    if (!lost && g.hoverTime > 1.5) {
      const carrier = g.fleet.reduce((a, b) => (a.p.distanceTo(g.p) < b.p.distanceTo(g.p) ? a : b))
      g.damageBot(carrier, 1e4)
      lost = true
    }
    if (t > 30 && !g.flying) break
  }
  // Lost in the first stint, the next takes the rest of it, and the third the stint after.
  expect(handed).toBe(2)
  expect(dip).toBeLessThan(0.2)
  expect(g.hoverTime).toBeGreaterThan(2 * STINT - 0.3)
  expect(g.hoverTime).toBeLessThan(2 * STINT + 0.6)
})

test('sprint only comes back on the ground: time in the air is no rest', () => {
  const g = course()
  g.stamina = 0.3
  steer(g, { jump: true })
  steer(g)
  const up = g.stamina
  steer(g, {}, 20)
  expect(g.grounded).toBe(false)
  expect(g.stamina).toBeCloseTo(up, 5)
  land(g)
  steer(g, {}, 30)
  expect(g.stamina).toBeGreaterThan(0.35)
})

test('a change of direction is run round into, and letting go still stops at once', () => {
  const g = course()
  steer(g, { forward: 1 }, 40)
  expect(g.forth).toBeCloseTo(1, 2)
  // From forwards to sideways: the feet pass through the ways between, and the speed follows without a jump.
  const ways: number[] = []
  let last = g.velocity.clone()
  for (let k = 0; k < 24; k++) {
    steer(g, { x: 1 })
    ways.push(g.strafe)
    expect(g.velocity.distanceTo(last)).toBeLessThan(2)
    last = g.velocity.clone()
  }
  expect(ways.filter((x) => x > 0.15 && x < 0.85).length).toBeGreaterThan(5)
  expect(ways.at(-1)).toBeGreaterThan(0.95)
  expect(g.velocity.x).toBeGreaterThan(5)
  steer(g, {}, 12)
  expect(g.velocity.length()).toBeLessThan(0.15)
  // From a standstill the first step goes the right way at once.
  steer(g, {}, 40)
  steer(g, { x: -1 })
  expect(g.strafe).toBe(-1)
})
