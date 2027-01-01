import { expect, test } from 'bun:test'
import { Bot, Up } from './ids'
import { bots, exclusive, guardianDrone, rarity, relic, standing } from './catalog'
import { halls } from '../world/facility'
import { chamber } from '../world/chamber'
import { island } from '../world/island'
import { moor } from '../world/moor'
import { ship } from '../world/ship'
import { village } from '../world/village'
import type { Landscape } from '../ui/map'
import { distance, V } from './math'
import { combine, raise } from './levels'
import { keep, restore } from './save'
import { astray, PACE } from './retriever'
import { fleet } from './scavenger'
import { sent } from './orders'
import { type Drone, idle, Run } from './session'
import { tick } from './tick'

const STEP = 1 / 60,
  land = moor(),
  works = halls()
function quiet(m: Landscape, level = 1) {
  const g = new Run(m, 5)
  g.foes = []
  g.camps = []
  g.stock = []
  g.guardian = undefined
  g.scrap = 0
  const d = g.companion(Bot.Retriever, g.chest)
  d.level = level
  return { g, d }
}
const scrap = (g: Run, x: number, north: number, up?: number) => {
  g.lay([x, north, 'Scrap', 0, up])
  return g.stock[g.stock.length - 1]
}
const probe = new V()
/** Whether a drone is inside anything: cover, a wall, a roof or the ground. */
function buried(g: Run, d: Drone) {
  probe.set(d.p.x, d.p.y - 0.15, d.p.z)
  const top = g.map.resolve(probe, 0.15, 0.3, 0)
  return probe.x !== d.p.x || probe.z !== d.p.z || top > d.p.y - 0.14
}
/** Steps the swarm until `done` and says how many seconds it took, checking the way it flies. */
function fly(g: Run, d: Drone, done: () => boolean, limit = 240) {
  const was = new V()
  let n = 0
  for (; n < limit * 60 && !done(); n++) {
    g.t += STEP
    was.copy(d.p)
    g.collect(idle(), STEP)
    fleet(g, STEP)
    if (!d.trip) continue
    if (was.distanceTo(d.p) > 0.35) throw new Error(`It jumped ${was.distanceTo(d.p)} m`)
    if (buried(g, d)) throw new Error(`It went through something at ${d.p.toArray()}`)
  }
  return n / 60
}
const back = (g: Run, d: Drone) => !d.trip && !d.fetch && d.p.distanceTo(g.p) < 6

test('a Retriever goes over the moor for scrap nobody could see from here, the nearest first, and comes back', () => {
  const { g, d } = quiet(land)
  // Inside a croft, out on the open bog, and on top of a lookout.
  const far = scrap(g, -54, 157, 3),
    near = scrap(g, 42, -64, 3),
    high = scrap(g, -34, 20, 7)
  const order: unknown[] = []
  let out = 0
  const took = fly(g, d, () => {
    out = Math.max(out, d.p.distanceTo(g.p))
    for (const l of [far, near, high]) if (!g.stock.includes(l) && !order.includes(l)) order.push(l)
    return !g.stock.length && back(g, d)
  })
  expect(g.stock.length).toBe(0)
  expect(order[2]).toBe(far)
  expect(out).toBeGreaterThan(200)
  expect(g.scrap).toBe(3)
  // At level 1 it takes its time, but not for ever.
  expect(took).toBeGreaterThan(50)
  expect(took).toBeLessThan(150)
  expect(back(g, d)).toBe(true)
})

test('indoors it goes round the walls and through the doors, up a tower and back', () => {
  const { g, d } = quiet(works, 5)
  scrap(g, 66, 82, 10.9)
  scrap(g, -34, 137)
  scrap(g, 26, -61)
  fly(g, d, () => !g.stock.length && back(g, d), 120)
  expect(g.stock.length).toBe(0)
  expect(back(g, d)).toBe(true)
})

test('it reaches what is laid out or dropped in every area, and is never in anything on the way', () => {
  for (const make of [island, chamber, ship]) {
    const { g, d } = quiet(make(), 5)
    const m = g.map
    g.clear = true
    if (m.seal) m.seal.top = m.seal.bottom - 1
    // A share of them, from all over.
    for (const [i, [x, s, , , up]] of m.stock.entries()) if (i % 5 === 0) scrap(g, x, s, up)
    for (const [i, [x, s]] of m.camps.entries()) if (i % 5 === 0) scrap(g, x, s)
    const n = g.stock.length
    fly(g, d, () => !g.stock.length && back(g, d), 200)
    expect([m.area, n > 6, g.stock.length, back(g, d)]).toEqual([m.area, true, 0, true])
  }
}, 120_000)

test('each level makes it faster and does nothing else', () => {
  const trip = (level: number) => {
    const { g, d } = quiet(land, level)
    const l = scrap(g, -60, 34)
    const t = fly(g, d, () => !g.stock.includes(l))
    return { t, scrap: g.scrap }
  }
  const runs = [1, 2, 3, 4, 5].map(trip)
  for (let i = 1; i < 5; i++) expect(runs[i].t).toBeLessThan(runs[i - 1].t * 0.95)
  expect(runs.map((r) => r.scrap)).toEqual([1, 1, 1, 1, 1])
  expect(PACE.map((v) => v / PACE[0])).toEqual([1, 1.5, 2, 2.5, 3])
})

test('two of them never go for the same piece, nor for one a Salvage drone has gone for', () => {
  const { g, d } = quiet(land)
  g.u[Up.MoreDroneSlots] = 4
  const other = g.companion(Bot.Retriever, g.chest),
    truck = g.companion(Bot.Salvage, g.chest)
  for (let i = 0; i < 6; i++) scrap(g, g.p.x + 8 + i * 3, -g.p.z + 6)
  let both = 0
  fly(g, d, () => {
    const after = [d, other, truck].map((o) => o.fetch).filter(Boolean)
    if (after.length > 1) both++
    expect(new Set(after).size).toBe(after.length)
    return !g.stock.length
  })
  expect(both).toBeGreaterThan(30)
  expect(g.stock.length).toBe(0)
})

test('a piece it cannot get to is given up for the next one, and it still comes back', () => {
  const m = village(),
    { g, d } = quiet(m, 3),
    [x, s] = [g.p.x + 6, -g.p.z + 8]
  const shut = scrap(g, x, s),
    free = scrap(g, x - 14, s + 6)
  // Under a slab of rock too thick to reach into.
  m.block(x, s, 7, 6, 7)
  fly(g, d, () => !g.stock.includes(free) && back(g, d), 40)
  expect(g.stock).toEqual([shut])
  expect(back(g, d)).toBe(true)
  // It does not sit there trying: for the next half minute it stays beside the scavenger.
  let away = 0
  for (let i = 0; i < 1800; i++) {
    g.t += STEP
    fleet(g, STEP)
    if (d.trip) away++
  }
  expect(away).toBe(0)
})

test('it catches up with a scavenger who has gone on, and one who keeps going', () => {
  const { g, d } = quiet(land)
  const l = scrap(g, 30, 20)
  fly(g, d, () => !g.stock.includes(l))
  g.p.copy(land.along(200))
  let on = 200
  const t = fly(g, d, () => {
    // At a run, for the first half of the way.
    if (on < 320) g.p.copy(land.along((on += 7 * STEP)))
    return back(g, d)
  })
  expect(back(g, d)).toBe(true)
  expect(t).toBeLessThan(60)
})

test('far scrap lies as long as there is a Retriever to fetch it, and fades without one', () => {
  for (const has of [true, false]) {
    const { g, d } = quiet(land)
    if (!has) {
      g.fleet = []
      g.counts.fill(0)
    }
    g.drop(land.at(-54, 157), 'Scrap')
    g.drop(land.at(-54, 160), 'Cell')
    for (const l of g.stock) l.age = 136
    d.snared = true
    g.collect(idle(), STEP)
    expect(g.stock.map((l) => l.kind)).toEqual(has ? ['Scrap'] : [])
  }
})

test('out on its own nothing hunts it, hits it or wakes for it; at the scavenger’s side it can be broken', () => {
  const { g, d } = quiet(land)
  const at = land.at(-54, 157)
  scrap(g, -54, 157, 3)
  const pack = ['Hunter', 'Crawler', 'Hunter'].map((k, i) => g.spawn(k as 'Hunter', land.at(-50 + i * 3, 150)))
  g.immune = 1e9
  const hp = d.hp
  let over = Infinity
  for (let i = 0; i < 60 * 60 && g.stock.some((l) => l.kind === 'Scrap'); i++) {
    tick(g, idle())
    over = Math.min(over, distance(d.p, at))
    if (astray(g, d)) g.damageBot(d, 50)
  }
  expect(over).toBeLessThan(6)
  expect(pack.every((e) => !e.alert)).toBe(true)
  expect(d.hp).toBe(hp)
  g.foes = []
  fly(g, d, () => back(g, d))
  expect(astray(g, d)).toBe(false)
  g.damageBot(d, 1000)
  expect(d.hp).toBeLessThanOrEqual(0)
})

test('it is an ordinary drone, but Rare: found as a wreck in two places off the way, and never in the shop', () => {
  const n = Bot.Retriever
  expect([bots[n], rarity(n), standing(n)]).toEqual(['Retriever', 'rare', 'Rare salvage'])
  expect([exclusive(n), guardianDrone(n), relic(n)]).toEqual([false, false, false])
  const found = [village(), land, island(), works, chamber(), ship()].flatMap((m) =>
    m.stock
      .filter(([, , kind, k]) => k === n && ['Repair', 'Build', 'Trade', 'Hack'].includes(kind))
      .map((l) => [m, l] as const),
  )
  expect(found.map(([m, l]) => [m.area, l[2]])).toEqual([
    [1, 'Repair'],
    [3, 'Repair'],
  ])
  for (const [m, [x, s]] of found) expect(m.route(x, -s).dist).toBeGreaterThan(40)
  const { g, d } = quiet(land)
  expect(sent(d)).toBe(false)
  g.companion(n, g.chest)
  expect(combine(g, d)?.length).toBe(1)
  expect(d.level).toBe(2)
  g.scrap = 50
  expect(raise(g, d)).toBe(true)
  expect(g.scrap).toBe(0)
})

test('a run left before its wreck was there goes on where it was, with the wreck still to be found', () => {
  const maps = [village, moor, island, halls, chamber, ship]
  for (const [m, was] of [
    [land, '615.234,45,47,743'],
    [works, '413.312,31,20,365'],
  ] as const) {
    const g = new Run(m, 5)
    g.p.copy(m.along(60))
    for (let i = 0; i < 30; i++) tick(g, idle())
    g.stock = g.stock.filter((l) => l.n !== Bot.Retriever || l.kind !== 'Repair')
    const text = keep(g, { seen: [], taught: true })!
    const n = restore(JSON.stringify({ ...JSON.parse(text), sign: was }), maps)!.g
    expect(distance(n.p, g.p)).toBeLessThan(0.01)
    expect(n.stock.length).toBe(g.stock.length + 1)
    const wreck = n.stock[n.stock.length - 1]
    expect([wreck.kind, wreck.n, wreck.placed]).toEqual(['Repair', Bot.Retriever, true])
    // Kept again, it is there once.
    const again = restore(keep(n, { seen: [], taught: true })!, maps)!.g
    expect(again.stock.length).toBe(n.stock.length)
  }
})
