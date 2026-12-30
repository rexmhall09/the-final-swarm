import { Bot } from '../game/ids'
import { expect, setDefaultTimeout, test } from 'bun:test'
import { ARENA } from '../game/arena'
import { upgrades } from '../game/catalog'
import { chamber } from '../world/chamber'
import { halls } from '../world/facility'
import { GANTRY } from './guardians'
import { lift } from '../game/ordnance'
import { island } from '../world/island'
import type { Kind, Landscape } from '../ui/map'
import { PI, V, arc, bearing, clamp, distance, hypot } from '../game/math'
import { type Attack, type Enemy, type Intent, Run, idle } from '../game/session'
import { ship } from '../world/ship'
import { moor } from '../game/surface'
import { tick } from '../game/tick'

// Whole fights are stepped through here, which a small computer takes a while over.
setDefaultTimeout(60000)

// Each guardian's fight, run in the sim with the scavenger alone on its ground and never firing back.

type Make = () => Landscape
const fights: [Kind, Make][] = [
  ['Bog', moor],
  ['Mast', island],
  ['Halls', halls],
  ['Remnant', chamber],
  ['Core', ship],
]
const flat = (g: Run, e: Enemy) => hypot(g.p.x - e.home.x, g.p.z - e.home.z)
function alone(make: Make, r: number, seed = 5) {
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
  // Room for the Lift drones some of these give them.
  g.u[upgrades.indexOf('More drone slots')] = 20
  g.hit(e, 1, g.p, true)
  return { g, e }
}
// Round the guardian's home at about r, jumping now and then: a scavenger keeping on the move.
function circling(g: Run, e: Enemy, r: number, k: number): Intent {
  const a = bearing(e.home, g.p)
  const yaw = a + PI / 2 + clamp((flat(g, e) - r) * 0.12, -0.9, 0.9)
  return { ...idle(yaw), forward: 1, jump: k % 97 === 0 }
}
// The phases, worst last: a slice of the fight at each, the scavenger kept alive and the guardian kept at that health.
function fight(g: Run, e: Enemy, secs: number, how: (k: number) => Intent, each = () => {}) {
  for (const share of [0.9, 0.5, 0.2]) {
    e.life = e.max * share
    for (let k = 0; k < 60 * secs; k++) {
      // What it called is cleared away now and then, or it would have no reason to call again.
      if (k % 240 === 0) g.foes = [e]
      g.hp = g.maxHP
      e.life = e.max * share
      tick(g, how(k))
      each()
    }
  }
}

test('each guardian uses its own attacks, three or more, with more of them as it weakens', () => {
  const seen: Record<string, Set<string>> = {}
  for (const [kind, make] of fights) {
    const { g, e } = alone(make, 16)
    expect(e.type).toBe(kind)
    const used = new Set<string>(),
      byPhase: Set<Attack>[] = [new Set(), new Set(), new Set()]
    let last: Attack = 'none'
    fight(
      g,
      e,
      30,
      (k) => circling(g, e, 15, k),
      () => {
        if (e.action !== last && e.action !== 'none') {
          byPhase[e.phase].add(e.action)
          used.add(e.action)
          for (const h of g.hazards) used.add('hazard:' + h.kind)
        }
        for (const h of g.hazards) used.add('hazard:' + h.kind)
        for (const p of g.projectiles) used.add('shot:' + p.style)
        last = e.action
      },
    )
    const attacks = [...used].filter((s) => !s.includes(':'))
    expect(attacks.length).toBeGreaterThanOrEqual(4)
    // The last phase draws on at least as many moves as the first.
    // The Remnant picks its by how far off the scavenger is, so it is asked for one it did not have at the start.
    if (kind === 'Remnant') expect([...byPhase[1], ...byPhase[2]].some((a) => !byPhase[0].has(a))).toBe(true)
    else expect(byPhase[2].size).toBeGreaterThanOrEqual(byPhase[0].size)
    seen[kind] = used
  }
  // No two guardians fight alike: each has attacks or kinds of fire the others never use.
  const kinds = Object.keys(seen)
  for (const a of kinds)
    for (const b of kinds) {
      if (a === b) continue
      const own = [...seen[a]].filter((s) => !seen[b].has(s) || !s.includes(':'))
      const same = [...seen[a]].every((s) => seen[b].has(s)) && [...seen[b]].every((s) => seen[a].has(s))
      expect(same).toBe(false)
      expect(own.length).toBeGreaterThan(0)
    }
  // Their signature moves, by what they leave behind.
  expect(seen.Bog.has('burrow') && seen.Bog.has('hazard:blast') && seen.Bog.has('shot:acid')).toBe(true)
  expect(seen.Mast.has('turret') && seen.Mast.has('hazard:sweep') && seen.Mast.has('spit')).toBe(true)
  expect(seen.Halls.has('close') && seen.Halls.has('hazard:wall') && seen.Halls.has('hazard:ray')).toBe(true)
  expect(seen.Remnant.has('blades') && seen.Remnant.has('rush')).toBe(true)
  expect(seen.Core.has('nova') && seen.Core.has('hazard:sweep') && seen.Core.has('shot:shard')).toBe(true)
})

test('a scavenger hanging in the air under Lift drones is still attacked, and knocked down', () => {
  for (const [kind, make] of fights) {
    const { g, e } = alone(make, 16)
    for (let i = 0; i < 8; i++) g.companion(Bot.Lift, g.chest)
    let hits = 0,
      dropped = 0,
      high = 0
    for (let k = 0; k < 60 * 30; k++) {
      g.hp = g.maxHP
      g.immune = 0
      e.life = e.max * 0.5
      const up = lift(g) > 2.6
      const held = g.fleet.filter((d) => d.type === Bot.Lift && d.spent).length
      tick(g, { ...idle(bearing(g.p, e.home) + PI / 2), jump: g.grounded && k % 20 === 0, hover: true })
      if (up) {
        high++
        if (g.hp < g.maxHP) hits++
        if (g.fleet.filter((d) => d.type === Bot.Lift && d.spent).length > held + 1) dropped++
      }
    }
    // They were up there most of the time they could be, and it found them there.
    expect(high).toBeGreaterThan(60 * 5)
    expect(hits + dropped).toBeGreaterThanOrEqual(2)
    if (kind === 'Mast' || kind === 'Core') expect(dropped).toBeGreaterThan(0)
  }
})

test('the sea monster at the crossing grabs a scavenger out of the air, and spouts and slams on the causeway', () => {
  const g = new Run(island(), 7)
  g.camps.length = 0
  g.foes = []
  g.wave = 1e9
  g.u[upgrades.indexOf('More drone slots')] = 20
  const q = g.map.along(g.map.route(0, -60).along)
  g.p.set(q.x, g.map.ground(q.x, q.z), q.z)
  const e = g.spawn('Sea', new V(11, -1.8, q.z - 7))
  e.alert = true
  const used = new Set<string>()
  for (let k = 0; k < 60 * 40; k++) {
    g.hp = g.maxHP
    g.immune = 0
    g.p.set(q.x, g.p.y, q.z)
    tick(g, idle(bearing(g.p, e.p)))
    if (e.action !== 'none') used.add(e.action)
  }
  expect([...used].sort()).toEqual(['grip', 'spit', 'stomp'])
  // Up in the air it reaches for them, and its grip drops them.
  const h = new Run(island(), 8)
  h.camps.length = 0
  h.foes = []
  h.wave = 1e9
  h.u[upgrades.indexOf('More drone slots')] = 20
  h.p.set(q.x, h.map.ground(q.x, q.z), q.z)
  for (let i = 0; i < 6; i++) h.companion(Bot.Lift, h.chest)
  const s = h.spawn('Sea', new V(11, -1.8, q.z - 7))
  s.alert = true
  let caught = 0
  for (let k = 0; k < 60 * 30; k++) {
    h.hp = h.maxHP
    h.p.x = q.x
    tick(h, { ...idle(0), jump: h.grounded && k % 20 === 0, hover: true })
    if (h.anchor === s && lift(h) > 2) caught++
  }
  expect(caught).toBeGreaterThan(0)
})

test('standing far off, the scavenger is still attacked by every guardian', () => {
  for (const [, make] of fights) {
    const { g, e } = alone(make, 46)
    let hits = 0
    for (let k = 0; k < 60 * 25; k++) {
      g.hp = g.maxHP
      g.immune = 0
      e.life = e.max * 0.5
      tick(g, idle(bearing(g.p, e.home)))
      if (g.hp < g.maxHP) hits++
    }
    expect(hits).toBeGreaterThanOrEqual(2)
  }
})

test('the halls’ heart rides its gantry east, west, north and south, and turns to face the scavenger', () => {
  const { g, e } = alone(halls, 16)
  const home = e.home.clone()
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity,
    turned = 0,
    yaw = e.yaw,
    facing = 0,
    frames = 0
  fight(
    g,
    e,
    25,
    (k) => circling(g, e, 14, k),
    () => {
      x0 = Math.min(x0, e.p.x)
      x1 = Math.max(x1, e.p.x)
      z0 = Math.min(z0, e.p.z)
      z1 = Math.max(z1, e.p.z)
      turned += Math.abs(arc(yaw, e.yaw))
      yaw = e.yaw
      if (e.stun <= 0) {
        frames++
        if (Math.abs(arc(e.yaw, bearing(e.p, g.p))) < 0.5) facing++
      }
      // Always on its gantry, at its height, inside the hall.
      expect(e.p.x).toBeGreaterThanOrEqual(home.x - GANTRY.west - 1e-6)
      expect(e.p.x).toBeLessThanOrEqual(home.x + GANTRY.east + 1e-6)
      expect(e.p.z).toBeGreaterThanOrEqual(home.z - GANTRY.north - 1e-6)
      expect(e.p.z).toBeLessThanOrEqual(home.z + GANTRY.south + 1e-6)
      expect(e.p.y).toBeCloseTo(home.y, 5)
    },
  )
  expect(x1 - x0).toBeGreaterThan(10)
  expect(z1 - z0).toBeGreaterThan(10)
  expect(turned).toBeGreaterThan(2 * PI)
  expect(facing / frames).toBeGreaterThan(0.6)
  // The gantry's reach, with the heart's arms spread, is inside the Heart Hall's walls (hallsPlan.ts: x -96 to -28,
  // north 198 to 262) and its rails are under the roof.
  const arms = 9.5
  expect(home.x - GANTRY.west - arms).toBeGreaterThan(-96)
  expect(home.x + GANTRY.east + arms).toBeLessThan(-28)
  expect(-(home.z - GANTRY.north) + arms).toBeLessThan(262)
  expect(-(home.z + GANTRY.south) - arms).toBeGreaterThan(198)
  const rails = g.map.props.filter((p) => p.kind === 'rail')
  expect(rails.length).toBe(2)
  for (const r of rails) {
    expect(Math.abs(r.p.x - home.x)).toBeCloseTo(GANTRY.east + 10, 5)
    expect(r.h + 1.6).toBeLessThan(20)
  }
})

test('nothing a guardian does takes it off its ground or into the scenery', () => {
  for (const [kind, make] of fights) {
    const { g, e } = alone(make, 16)
    for (let i = 0; i < 6; i++) g.companion(Bot.Lift, g.chest)
    const m = g.map
    let burst = false
    fight(
      g,
      e,
      25,
      (k) => ({ ...circling(g, e, 18, k), hover: k % 600 > 300, jump: k % 600 === 301 || k % 97 === 0 }),
      () => {
        expect(hypot(e.p.x - e.home.x, e.p.z - e.home.z)).toBeLessThan(ARENA - 2)
        const ground = m.ground(e.p.x, e.p.z)
        expect(ground).toBeGreaterThan(-4)
        if (e.mobile) {
          // Never sunk into the ground, never inside cover, but for the Remnant bursting up through its shelves at a flier.
          expect(e.p.y).toBeGreaterThan(ground + e.height - 0.6)
          const foot = new V(e.p.x, e.p.y - Math.min(e.height, 0.96), e.p.z)
          const was = foot.clone()
          m.resolve(foot, e.size * 0.64, e.size * 1.4, 0.22)
          // The step its burst ends on is still part of it: it is put clear on the next.
          const bursting = e.type === 'Remnant' && e.action === 'rush' && !!e.special
          if (!bursting && !burst) expect(hypot(foot.x - was.x, foot.z - was.z)).toBeLessThan(0.6)
          burst = bursting
        }
      },
    )
    expect(e.life).toBeGreaterThan(0)
    expect(kind).toBe(e.type)
  }
})
