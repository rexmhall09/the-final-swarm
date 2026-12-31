import { expect, test } from 'bun:test'
import { outcome } from '../app/flow'
import { chamber } from '../world/chamber'
import { halls } from '../world/facility'
import { island } from '../world/island'
import { ship } from '../world/ship'
import { V } from './math'
import { idle, Run, type Stuff } from './session'
import { ENTRANCE, remains, tempo } from './showdown'
import { moor } from './surface'
import { deathLength, finale, step, tick } from './tick'

const ready = (make: () => ReturnType<typeof moor>) => {
  const g = new Run(make(), 5),
    e = g.guardian!
  g.foes = [e]
  g.wave = Infinity
  g.immune = 1e9
  g.p.set(e.p.x + 14, g.map.ground(e.p.x + 14, e.p.z), e.p.z)
  return { g, e }
}

test('a guardian does nothing while it wakes, and then it does', () => {
  for (const make of [moor, island, halls]) {
    const { g, e } = ready(make)
    g.rouse(e)
    expect(g.entrance).toBe(ENTRANCE)
    let t = 0
    for (; t < 12 && e.action === 'none'; t += 1 / 60) tick(g, idle())
    expect(t).toBeGreaterThan(ENTRANCE - 0.1)
    expect(t).toBeLessThan(ENTRANCE + 3)
  }
}, 240000)

test('each guardian falls its own way, and only the machine of the halls goes up in fire', () => {
  const ways = new Map<string, string>()
  for (const make of [moor, island, halls, chamber]) {
    const { g, e } = ready(make)
    g.rouse(e)
    e.life = 1
    e.guard = 1e9
    g.hit(e, 9, g.p, true)
    expect(e.life).toBeLessThanOrEqual(0)
    expect(tempo(g)).toBeLessThan(0.3)
    const of = new Set<Stuff>()
    let bolts = 0
    for (let t = 0; t < 7; t += 1 / 60) {
      tick(g, idle())
      bolts += g.beams.length
      for (const b of g.booms) of.add(b.of)
      g.booms.length = g.sounds.length = g.bursts.length = 0
    }
    expect(of.size).toBeGreaterThan(0)
    expect(of.has('fire')).toBe(e.type === 'Halls')
    expect(g.foes.includes(e)).toBe(false)
    expect(tempo(g)).toBe(1)
    ways.set(e.type, [...of].sort().join() + (bolts > 0))
  }
  expect(new Set(ways.values()).size).toBe(4)
}, 240000)

// Fells the guardian, then steps as the page does (main.ts) and gives the seconds that pass on the clock.
const falls = (make: () => ReturnType<typeof moor>, then: (g: Run) => void = () => {}) => {
  const { g, e } = ready(make)
  g.rouse(e)
  e.life = 1
  e.guard = 1e9
  g.hit(e, 9, g.p, true)
  then(g)
  let slow = 0,
    steps = 0
  for (; !outcome('play', g) && steps < 120 / step; steps++) {
    if (tempo(g) < 1) slow++
    tick(g, idle(), step * tempo(g))
  }
  return { g, slow: slow * step, took: steps * step }
}

test('time drags for a breath as the last guardian falls, and the ending then runs at its own speed', () => {
  const { g, slow, took } = falls(ship)
  expect(g.ending).toBeGreaterThanOrEqual(finale)
  expect(slow).toBeGreaterThan(0.5)
  expect(slow).toBeLessThan(2)
  expect(took).toBeGreaterThan(17)
  expect(took).toBeLessThan(19)
})

test('dying just after a guardian falls does not leave time slow', () => {
  const { g, slow, took } = falls(moor, (g) => {
    g.immune = 0
    g.hp = 1
    expect(g.damage(40, new V(1, 0, 0))).toBe(true)
  })
  expect(g.death).toBeGreaterThanOrEqual(deathLength)
  expect(slow).toBeGreaterThan(0.5)
  expect(slow).toBeLessThan(2)
  expect(took).toBeLessThan(deathLength + 1.5)
})

test('the white of the last hit fades off a body as it falls', () => {
  const { g, e } = ready(moor)
  e.life = 1
  e.guard = 1e9
  g.rouse(e)
  g.hit(e, 9, g.p, true)
  expect(e.hurt).toBe(1)
  for (let t = 0; t < 1.5; t += 1 / 60) tick(g, idle())
  expect(e.died).toBeLessThan(0.5)
  expect(e.hurt).toBe(0)
})

test('living things leave no fire', () => {
  const { g } = ready(moor)
  for (const kind of ['Crawler', 'Peat', 'Nester', 'Wall', 'Dweller', 'Sea'] as const)
    expect(remains(g.spawn(kind, g.p.clone()))).not.toBe('fire')
  for (const kind of ['Hunter', 'Harvester', 'Golem'] as const) expect(remains(g.spawn(kind, g.p.clone()))).toBe('fire')
})
