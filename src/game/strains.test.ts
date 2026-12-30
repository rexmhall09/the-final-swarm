import { expect, test } from 'bun:test'
import { chamber } from '../world/chamber'
import { halls } from '../world/facility'
import { island } from '../world/island'
import { plus } from './math'
import { keep, restore } from './save'
import { idle, Run } from './session'
import { chosen, crack, named, type Strain, strains, temper } from './strains'
import { moor, village } from './surface'
import { tick } from './tick'

const maps = [village, moor, island, halls, chamber]
const field = (area = 1, kind: 'Crawler' | 'Hunter' = 'Crawler') => {
  const g = new Run(maps[area](), 5)
  g.camps.length = g.foes.length = g.stock.length = 0
  g.guardian = undefined
  g.wave = Infinity
  const e = g.spawn(kind, plus(g.p, 0, 0, -9))
  e.alert = true
  return { g, e }
}
const as = (s: Strain, kind?: 'Crawler' | 'Hunter') => {
  const f = field(2, kind)
  temper(f.e, s)
  return f
}

test('armour holds off ordinary shots and a heavy shot takes it off', () => {
  const { g, e } = as('armoured')
  const life = e.life
  g.hit(e, 30, g.p, true)
  expect(e.life).toBe(life)
  expect(e.shell).toBeLessThan(life)
  crack(e)
  g.hit(e, 30, g.p, true)
  expect(e.shell).toBe(0)
  expect(e.life).toBeLessThan(life)
  expect(e.stun).toBeGreaterThan(1)
})

test('a splitting one leaves two of itself, and they leave nothing more', () => {
  const { g, e } = as('splitting')
  g.hit(e, 1e6, g.p)
  const halves = g.foes.filter((o) => o.half)
  expect(halves.length).toBe(2)
  expect(g.stock.length).toBeGreaterThan(2)
  const left = g.stock.length
  // On their way out nothing touches them, so what finished the whole one never finishes both halves with it.
  for (const o of halves) g.hit(o, 1e6, g.p)
  expect(halves.every((o) => o.life > 0)).toBe(true)
  g.t += 1
  for (const o of halves) g.hit(o, 1e6, g.p)
  expect(g.foes.filter((o) => o.life > 0).length).toBe(0)
  expect(g.stock.length).toBe(left)
})

test('the halves of a hunter or a crawler are thrown apart, then fight as two', () => {
  for (const kind of ['Crawler', 'Hunter'] as const) {
    const { g, e } = as('splitting', kind)
    g.hit(e, 1e6, g.p)
    for (let n = 0; n < 36; n++) tick(g, idle(), 1 / 60)
    const [a, b] = g.foes.filter((o) => o.half && o.life > 0)
    expect(a.p.distanceTo(b.p)).toBeGreaterThan(3)
    // Each takes more than one shot of the gun.
    expect(Math.min(a.max, b.max)).toBeGreaterThan(60)
    const from = a.p.clone(),
      hp = g.hp
    g.immune = 0
    let hurt = false
    for (let n = 0; n < 60 * 14 && !hurt; n++) (tick(g, idle(), 1 / 60), (hurt = g.hp < hp))
    expect(hurt).toBe(true)
    expect(a.p.distanceTo(from)).toBeGreaterThan(0.5)
  }
})

test('halves thrown up a slope go over the ground, never into it', () => {
  const { g } = field(2)
  for (let k = 0; k < 8; k++) {
    g.foes.length = 0
    const e = g.spawn('Crawler', g.p)
    e.alert = true
    temper(e, 'splitting')
    // The hillside climbs nearly two metres in a throw's length here, to the east.
    e.p.set(-40, g.map.ground(-40, -318) + e.height, -318)
    g.p.copy(e.p).add({ x: 6 * Math.sin(k * 0.785), y: 0, z: 6 * Math.cos(k * 0.785) } as typeof g.p)
    g.p.y = g.map.ground(g.p.x, g.p.z)
    g.hit(e, 1e6, g.p)
    for (let n = 0; n < 28; n++) {
      tick(g, idle(), 1 / 60)
      for (const o of g.foes.filter((f) => f.half))
        expect(o.p.y - o.height - g.map.floorBelow(o.p.x, o.p.y, o.p.z)).toBeGreaterThan(-0.05)
    }
  }
})

test('a burning one marks the ground before it bursts', () => {
  for (const kind of ['Crawler', 'Hunter'] as const) {
    const { g, e } = as('burning', kind)
    g.hit(e, 1e6, g.p)
    expect(g.hazards.length).toBe(1)
    expect(g.hazards[0].warn).toBeGreaterThan(0.8)
    expect(g.hazards[0].from.y - g.map.ground(e.p.x, e.p.z)).toBeLessThan(0.5)
  }
})

test('a healing one mends the others, never itself', () => {
  const { g, e } = as('healing')
  const o = g.spawn('Crawler', plus(g.p, 3, 0, -9))
  o.alert = true
  o.life = o.max * 0.3
  e.life = e.max * 0.5
  g.immune = 1e9
  for (let i = 0; i < 60; i++) tick(g, idle(g.yaw))
  expect(o.life).toBeGreaterThan(o.max * 0.38)
  expect(e.life).toBe(e.max * 0.5)
})

test('the cold slows whoever stands close', () => {
  const { g, e } = as('freezing')
  e.p.copy(plus(g.p, 0, e.height, -4))
  g.immune = 1e9
  tick(g, idle(g.yaw))
  expect(g.chill).toBeGreaterThan(0)
})

test('none come in the village, a healer never comes alone, and each says its name', () => {
  const quiet = field(0)
  for (let i = 0; i < 200; i++) chosen(quiet.g, quiet.e, 3)
  expect(quiet.e.strain).toBeUndefined()
  for (let i = 0; i < 300; i++) {
    const { g, e } = i ? field(3) : field(4)
    g.rnd = Math.random
    chosen(g, e, 1)
    expect(e.strain).not.toBe('healing')
    if (e.strain) expect(named(e)).toBe(`${strains[e.strain].name} crawler`)
    if (i > 40) break
  }
})

test('a stronger one is the same one after the tab is closed', () => {
  const { g, e } = as('armoured')
  g.t = g.wave = 5
  g.clear = true
  g.guardian = undefined
  const n = restore(keep(g, { seen: [], taught: false }) ?? null, maps)!.g.foes[0]
  expect([n.strain, n.size]).toEqual([e.strain, e.size])
  expect(n.shell).toBeCloseTo(e.shell!, 1)
})
