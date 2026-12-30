import { expect, test } from 'bun:test'
import { motion, Skin } from '../enemies/beasts'
import { awake, frenzy } from './encounters'
import { halls } from '../world/facility'
import { chamber } from '../world/chamber'
import { island } from '../world/island'
import type { Landscape } from '../ui/map'
import { V } from './math'
import { ARRIVAL, arrive, dread } from './ordnance'
import { idle, Run } from './session'
import { ship } from '../world/ship'
import { moor } from './surface'
import { tick } from './tick'

const places: (() => Landscape)[] = [moor, island, halls, chamber, ship]

test('what is sent against the scavenger arrives before it acts: walkers out of the ground, flyers from above', () => {
  for (const kind of ['Crawler', 'Soldier', 'Hunter'] as const) {
    const g = new Run(moor(), 4)
    g.camps = []
    g.fleet = []
    const e = g.spawn(kind, new V(g.p.x, g.map.ground(g.p.x, g.p.z - 9), g.p.z - 9))
    g.foes = [e]
    e.alert = true
    e.cd = 0
    arrive(g, e)
    const heights: number[] = []
    const skin = new Skin((_, m) => heights.push(m.elements[13]))
    const top = () => {
      heights.length = 0
      skin.frame(e, motion(e, g.t, g.map)).box(0, 0, 0, 0, 1, 1, 1)
      return heights[0]
    }
    const first = top(),
      at = e.p.clone()
    for (let k = 0; k < ARRIVAL * 60 - 2; k++) {
      tick(g, idle())
      expect(e.action).toBe('none')
      expect(e.p.x).toBeCloseTo(at.x, 5)
    }
    for (let k = 0; k < 4; k++) tick(g, idle())
    expect(e.arriving).toBe(0)
    if (e.flying) expect(first).toBeGreaterThan(top() + 4)
    else expect(first).toBeLessThan(top() - 0.8)
  }
})

test('every guardian is harder than the one before: more life, longer to wear down, harder hits', () => {
  let life = 0,
    slow = 0,
    bite = 0
  for (const make of places) {
    const g = new Run(make(), 4),
      e = g.guardian!
    // How long its plating lasts against more than it can shed.
    e.alert = true
    e.guard = 0
    g.p.copy(e.p)
    awake(g, e, 0.1)
    const lasts = (e.max / e.guard) * 0.1
    expect(e.max).toBeGreaterThan(life)
    expect(lasts).toBeGreaterThan(slow + 3)
    expect(dread(g)).toBeGreaterThan(bite)
    life = e.max
    slow = lasts
    bite = dread(g)
  }
})

// Attacks begun in a minute by a guardian held at a share of its life, and how much of that minute it was reeling.
function attacks(make: () => Landscape, share: number) {
  const g = new Run(make(), 4),
    e = g.guardian!
  g.fleet = []
  g.foes = [e]
  e.alert = true
  e.max = 60000
  let n = 0,
    was = 0,
    up = 0
  for (let k = 0; k < 60 * 60; k++) {
    e.life = e.max * share
    e.phase = 2
    g.hp = 100
    g.immune = 9
    g.wave = 99
    g.p.set(e.home.x + 14, g.map.ground(e.home.x + 14, e.home.z), e.home.z)
    tick(g, idle())
    if (e.cycle !== was) n++
    was = e.cycle
    if (e.stun <= 0) up++
    g.sounds.length = 0
    expect(g.foes.length).toBeLessThan(30)
  }
  return (n / up) * 3600
}

test('a guardian rages at two thirds of its life, and in its last third attacks three times as fast, the core five', () => {
  for (const make of places) {
    const calm = attacks(make, 0.7),
      core = make === ship
    const angry = attacks(make, 0.6) / calm,
      last = attacks(make, 0.33) / calm
    expect(angry).toBeGreaterThan(1.3)
    expect(angry).toBeLessThan(1.7)
    // The Remnant's crouch before its blades is nearly as short as one may be from the start, so it gains less.
    expect(last).toBeGreaterThan(core ? 4.2 : make === chamber ? 1.9 : 2.2)
    expect(last).toBeLessThan(core ? 5.8 : 3.4)
  }
  const g = new Run(moor(), 4),
    e = g.guardian!
  e.alert = true
  const calm = dread(g)
  e.life = e.max * 0.6
  expect(dread(g)).toBeCloseTo(calm * 1.5, 5)
  // Only guardians rage.
  const c = g.spawn('Crawler', g.p)
  c.life = 1
  expect(frenzy(c)).toBe(1)
}, 240000)

test('what keeps a raging guardian beatable: no hit takes more than 45 in 100, and each new stage gives health back', () => {
  const g = new Run(moor(), 4),
    e = g.guardian!
  e.alert = true
  e.life = e.max * 0.6
  g.damage(1e6, e.p)
  expect(g.hp).toBeCloseTo(g.maxHP * 0.55, 3)
  g.damage(1e6, e.p)
  expect(g.hp).toBeCloseTo(g.maxHP * 0.55, 3)
  g.hp = 10
  g.fleet = []
  g.foes = [e]
  g.p.set(e.p.x + 20, g.map.ground(e.p.x + 20, e.p.z), e.p.z)
  g.immune = 9
  tick(g, idle())
  expect(e.phase).toBe(1)
  expect(g.hp).toBeCloseTo(10 + g.maxHP * 0.25, 0)
})

test('nothing hits a dashing scavenger, from the first step of the dash to just after its last', () => {
  const g = new Run(moor(), 4)
  g.camps = []
  tick(g, { ...idle(), dodge: true, forward: 1 })
  let steps = 0
  for (; g.dash > 0; steps++) {
    expect(g.damage(50, new V())).toBe(false)
    tick(g, { ...idle(), forward: 1 })
  }
  expect(steps).toBeGreaterThan(10)
  expect(g.damage(50, new V())).toBe(false)
  for (let k = 0; k < 12; k++) tick(g, idle())
  expect(g.damage(50, new V())).toBe(true)
})
