import { Bot, Up } from './ids'
import { expect, test } from 'bun:test'
import { bots, exclusive, exclusives, given, relic, relics, roles, upgrades } from './catalog'
import { chamber } from '../world/chamber'
import { halls } from '../world/facility'
import { island } from '../world/island'
import {
  alive,
  buy,
  choose,
  claim,
  crossings,
  exchange,
  group,
  own,
  SLOT_STEP,
  rewards,
  SCRAP_FOR_CELL,
  SCRAP_PER_CELL,
  shelf,
  slotSize,
  state,
  take,
  tunePrice,
  tuneText,
  visit,
} from './market'
import { plus, seeded } from './math'
import { Run } from './session'
import { ship } from '../world/ship'
import { stackText } from './stacks'
import { moor, village } from './surface'

const fresh = () => upgrades.map(() => 0)
const seeds = Array.from({ length: 300 }, (_, i) => i * 7919 + 13)
// One run built once: each test works on a copy of its purse, so the tests stay quick.
const base = new Run(village(), 5)
function run(area = 0) {
  const g = Object.create(Object.getPrototypeOf(base)) as Run
  Object.assign(g, base)
  g.u = fresh()
  g.counts = bots.map(() => 0)
  g.fleet = []
  g.hold = []
  g.offered = []
  g.claimed = []
  g.hp = 110
  g.ward = 0
  g.area = area
  return g
}

test('ten drones only the shop has, each with its own name and one short line', () => {
  expect(exclusives.length).toBe(10)
  for (const n of exclusives) {
    expect(bots[n]).toBeTruthy()
    expect(roles[n].length).toBeGreaterThan(10)
    expect(roles[n].length).toBeLessThanOrEqual(56)
    // Kept like a guardian's drone, but never one of the guardians'.
    expect(relic(n)).toBe(true)
    expect(relics).not.toContain(n)
  }
  expect(new Set(exclusives.map((n) => roles[n])).size).toBe(10)
})

test('every crossing offers three different shop drones, none already in the fleet', () => {
  for (let at = 0; at < crossings; at++)
    for (const s of seeds) {
      const g = run(at)
      const v = visit(g, seeded(s))
      expect(v.choice.length).toBe(3)
      expect(new Set(v.choice).size).toBe(3)
      for (const n of v.choice) expect(exclusive(n)).toBe(true)
    }
  // Across runs every one of the ten turns up, and the first three differ from run to run.
  const seen = new Set<number>(),
    firsts = new Set<string>()
  for (const s of seeds) {
    const v = visit(run(), seeded(s))
    v.choice.forEach((n) => seen.add(n))
    firsts.add([...v.choice].sort().join())
  }
  expect(seen.size).toBe(10)
  expect(firsts.size).toBeGreaterThan(30)
})

test('within a run each visit shows drones not offered before while there are any, and never one already taken', () => {
  for (const s of seeds.slice(0, 80)) {
    const g = run(),
      rnd = seeded(s)
    const shown: number[][] = []
    for (let at = 0; at < crossings; at++) {
      g.area = at
      const v = visit(g, rnd)
      for (const n of v.choice) expect(g.counts[n]).toBe(0)
      shown.push(v.choice)
      take(g, v, v.choice[at % 3])
    }
    // Ten drones, three a visit: the first three visits never repeat one.
    expect(new Set(shown.slice(0, 3).flat()).size).toBe(9)
    // The fourth shows the one left unseen.
    const unseen = exclusives.find((n) => !shown.slice(0, 3).flat().includes(n))!
    expect(shown[3]).toContain(unseen)
    expect(new Set(shown.flat()).size).toBe(10)
  }
  // A fleet that somehow holds all ten is offered nothing rather than a repeat.
  const counts = bots.map((_, n) => (exclusive(n) ? 1 : 0))
  expect(choose(counts, [], seeded(1))).toEqual([])
})

test('taking one is free: it flies if a slot is free and waits in the hold if not, and the other two are gone', () => {
  const g = run(1)
  g.scrap = 3
  g.cells = 1
  const cap = g.cap
  const v = visit(g, seeded(9))
  const scrap = g.scrap,
    cells = g.cells
  const n = v.choice[1]
  const d = take(g, v, n)!
  expect(d.type).toBe(n)
  expect(g.fleet).toContain(d)
  expect(g.counts[n]).toBe(1)
  expect(g.cap).toBe(cap)
  expect(alive(g)).toBe(1)
  expect(g.scrap).toBe(scrap)
  expect(g.cells).toBe(cells)
  expect(v.taken).toBe(n)
  // The choice is closed.
  expect(take(g, v, v.choice[0])).toBeUndefined()
  expect(take(g, v, v.choice[2])).toBeUndefined()
  expect(take(g, v, n)).toBeUndefined()
  expect(g.fleet.length).toBe(1)
  // With every slot flying it goes to the hold, to be swapped in for another.
  const h = run(2)
  while (alive(h) < h.cap) h.companion(Bot.Gunner, h.p)
  const w = visit(h, seeded(4))
  const full = h.cap,
    waits = take(h, w, w.choice[0])!
  expect(h.hold).toContain(waits)
  expect(h.cap).toBe(full)
  expect(alive(h)).toBe(full)
  // Never one that was not on offer.
  const k = run(3)
  const x = visit(k, seeded(5))
  expect(take(k, x, exclusives.find((n) => !x.choice.includes(n))!)).toBeUndefined()
  expect(take(k, x, 0)).toBeUndefined()
})

test('a shop drone is kept: it cannot be broken, and swarm packs never hunt it', () => {
  const g = new Run(moor(), 3)
  for (const n of exclusives) {
    const d = g.companion(n, g.chest)
    g.damageBot(d, 1e6)
    expect(d.hp).toBeGreaterThan(0)
  }
})

test('the shop’s drones are offered nowhere else: no find, build, trade, hack, wreck or guardian gives one', () => {
  const drones = ['Buy', 'Build', 'Trade', 'Hack', 'Repair']
  for (const make of [village, moor, island, halls, chamber, ship]) {
    const m = make()
    for (const [, , kind, n = 0] of m.stock) if (drones.includes(kind)) expect(exclusive(n)).toBe(false)
  }
  for (const n of relics) expect(exclusive(n)).toBe(false)
  // Hunters' hackable wrecks are always one of the first three gunners.
  const g = new Run(moor(), 7)
  g.foes.length = 0
  g.stock.length = 0
  for (let i = 0; i < 300; i++) {
    const e = g.spawn('Hunter', plus(g.p, 4, 0, -6))
    e.alert = true
    g.hit(e, 1e6, g.p)
  }
  const hacks = g.stock.filter((l) => l.kind === 'Hack')
  expect(hacks.length).toBeGreaterThan(20)
  for (const l of hacks) expect(l.n).toBeLessThan(3)
  // Crates are upgrades, never drones.
  for (const l of g.stock) if (!['Scrap', 'Cell', 'Hack'].includes(l.kind)) expect(l.kind).toBe('Upgrade')
})

test('each area cleared pays once, as its shop opens, and never enough for the whole shelf', () => {
  for (let at = 0; at < crossings; at++) {
    const g = run(at)
    g.scrap = g.cells = 0
    const v = visit(g, seeded(at))
    expect(v.paid).toEqual(rewards[at])
    expect([g.scrap, g.cells]).toEqual(rewards[at])
    // A second opening for the same crossing pays nothing.
    expect(claim(g, at)).toBeUndefined()
    expect(visit(g, seeded(at)).paid).toEqual([0, 0])
    expect([g.scrap, g.cells]).toEqual(rewards[at])
    expect(g.claimed).toEqual([at])
  }
  // Each crossing pays more than the one before.
  for (let at = 2; at < crossings; at++) {
    expect(rewards[at][0]).toBeGreaterThan(rewards[at - 1][0])
    expect(rewards[at][1]).toBeGreaterThan(rewards[at - 1][1])
  }
  // The village pays for two or three of its six: one side of the shelf at most, never both.
  expect(Math.floor(rewards[0][1] / tunePrice[0])).toBe(2)
  for (let at = 0; at < crossings; at++) expect(rewards[at][1]).toBeLessThan(3 * tunePrice[at])
})

test('a guardian that falls hands over its drone, scrap and cells at once, on a card, and leaves nothing on the ground', () => {
  for (const [make, area] of [
    [moor, 1],
    [island, 2],
  ] as const) {
    const g = new Run(make(), 9)
    g.stock.length = 0
    const boss = g.guardian!
    boss.alert = true
    boss.guard = Infinity
    g.p.copy(boss.home).x += 12
    const had = [g.scrap, g.cells]
    g.hit(boss, boss.life + 1, g.p)
    expect(g.fleet.some((d) => d.type === relics[area])).toBe(true)
    expect(g.stock.length).toBe(0)
    expect(g.scrap - had[0]).toBe(6 + 2 * area)
    expect(g.cells - had[1]).toBe(2 + area)
    expect(g.prize).toEqual({ type: relics[area], scrap: 6 + 2 * area, cells: 2 + area })
    expect(g.prizeLeft).toBeGreaterThan(3)
  }
})

test('the shelf has two sides at one price: three things for the scavenger and three for the drones', () => {
  for (let at = 0; at < crossings; at++)
    for (const s of seeds.slice(0, 100)) {
      const u = fresh()
      const list = shelf(at, u, seeded(s))
      expect(list.length).toBe(6)
      expect(new Set(list.map((t) => given(t.n, u))).size).toBe(6)
      expect(list.slice(0, 3).map((t) => group(t.n))).toEqual(['gun', 'power', 'body'])
      expect(list.slice(0, 3).every((t) => own(t.n))).toBe(true)
      expect(list[3]).toMatchObject({ n: Up.MoreDroneSlots, repeat: true })
      expect(list.slice(4).map((t) => group(t.n))).toEqual(['drones', 'drones'])
      // Neither side is the cheaper one.
      for (const t of list) expect(t.price).toBe(tunePrice[at])
    }
  // The first shelf holds the air jump.
  expect(shelf(0, fresh(), seeded(3)).map((t) => upgrades[t.n])).toContain('Double jump')
  // Later shelves ask more.
  for (let at = 1; at < crossings; at++) expect(tunePrice[at]).toBeGreaterThan(tunePrice[at - 1])
})

test('the power on the shelf is one not held yet, while there is one', () => {
  const powers = upgrades.map((_, n) => n).filter((n) => group(n) === 'power')
  expect(powers.length).toBe(5)
  const u = fresh()
  for (const s of seeds.slice(0, 5)) {
    const n = shelf(1, u, seeded(s))[1].n
    expect(u[n]).toBe(0)
    u[n]++
  }
  expect(powers.every((n) => u[n] === 1)).toBe(true)
  expect(powers).toContain(shelf(1, u, seeded(9))[1].n)
})

test('upgrades are bought with cells, as many as can be paid for: each stack once, slots again and again', () => {
  const g = run(2)
  g.cells = 200
  const v = visit(g, seeded(11))
  const cells = g.cells
  for (const t of v.shelf.filter((t) => !t.repeat)) {
    const n = given(t.n, g.u)
    expect(state(t, g)).toBe('ready')
    expect(buy(g, v, t)).toBe(true)
    expect(g.u[n]).toBe(1)
    expect(state(t, g)).toBe('taken')
    expect(buy(g, v, t)).toBe(false)
  }
  const slot = v.shelf.find((t) => t.repeat)!
  const cap = g.cap
  // Each slot is one more, and each costs SLOT_STEP more than the last.
  for (let i = 1; i <= 4; i++) {
    expect(slot.price).toBe(tunePrice[2] + (i - 1) * SLOT_STEP)
    expect(buy(g, v, slot)).toBe(true)
    expect(g.cap).toBe(cap + i * slotSize)
    expect(state(slot, g)).toBe('ready')
  }
  expect(slotSize).toBe(1)
  expect(g.cells).toBe(cells - 5 * tunePrice[2] - (4 * tunePrice[2] + 6 * SLOT_STEP))
  // Short of cells, nothing is bought and the purse is never overdrawn.
  const h = run(3)
  h.cells = tunePrice[3] - 1
  const w = visit(h, seeded(12))
  h.cells = tunePrice[3] - 1
  for (const t of w.shelf.filter((t) => !t.repeat)) {
    expect(state(t, h)).toBe('short')
    expect(buy(h, w, t)).toBe(false)
  }
  expect(h.cells).toBe(tunePrice[3] - 1)
  // A stack from another visit is never bought here.
  h.cells = 100
  expect(buy(h, w, visit(run(3), seeded(13)).shelf[0])).toBe(false)
})

test('a stack does what a crate would, and a full Aim assist gives Longer range under its own name', () => {
  const g = run(1)
  g.cells = 50
  const v = visit(g, seeded(8))
  v.shelf[0] = { ...v.shelf[0], n: 17 }
  const hp = g.hp
  expect(buy(g, v, v.shelf[0])).toBe(true)
  expect(g.hp).toBe(hp + 30)
  expect(g.maxHP).toBe(140)
  g.u[Up.AimAssist] = 5
  v.shelf[1] = { ...v.shelf[1], n: 8 }
  expect(tuneText(v.shelf[1], g).name).toBe('Longer range')
  expect(tuneText(v.shelf[1], g).line).toBe(stackText(6, 0))
  expect(buy(g, v, v.shelf[1])).toBe(true)
  expect(g.u[Up.AimAssist]).toBe(5)
  expect(g.u[Up.LongerRange]).toBe(1)
  expect(tuneText(v.shelf[1], g).name).toBe('Longer range')
  const slot = v.shelf.find((t) => t.repeat)!
  expect(tuneText(slot, g).line).toBe(`Slots ${g.cap} → ${g.cap + 1}`)
})

test('the exchange is a little lossy both ways and never makes scrap or cells out of nothing', () => {
  expect(SCRAP_PER_CELL).toBeGreaterThan(SCRAP_FOR_CELL)
  const p = { scrap: 13, cells: 0 }
  expect(exchange(p, 'cell')).toBe(true)
  expect(p).toEqual({ scrap: 13 - SCRAP_PER_CELL, cells: 1 })
  expect(exchange(p, 'scrap')).toBe(true)
  expect(p).toEqual({ scrap: 13 - SCRAP_PER_CELL + SCRAP_FOR_CELL, cells: 0 })
  expect(exchange(p, 'scrap')).toBe(false)
  // Any run of steps from any purse: neither scrap counted at the buying rate nor at the selling rate ever grows,
  // a round trip always ends with less, and neither counter goes below nothing.
  for (const s of seeds) {
    const rnd = seeded(s)
    const q = { scrap: Math.floor(rnd() * 60), cells: Math.floor(rnd() * 12) }
    let dear = q.scrap + q.cells * SCRAP_PER_CELL,
      cheap = q.scrap + q.cells * SCRAP_FOR_CELL
    for (let i = 0; i < 40; i++) {
      exchange(q, rnd() < 0.5 ? 'cell' : 'scrap')
      expect(q.scrap).toBeGreaterThanOrEqual(0)
      expect(q.cells).toBeGreaterThanOrEqual(0)
      const d = q.scrap + q.cells * SCRAP_PER_CELL,
        c = q.scrap + q.cells * SCRAP_FOR_CELL
      expect(d).toBeLessThanOrEqual(dear)
      expect(c).toBeLessThanOrEqual(cheap)
      dear = d
      cheap = c
    }
  }
  for (const start of [
    { scrap: 30, cells: 0 },
    { scrap: 0, cells: 5 },
  ]) {
    const q = { ...start }
    if (start.scrap) {
      exchange(q, 'cell')
      exchange(q, 'scrap')
      expect(q.scrap).toBeLessThan(start.scrap)
      expect(q.cells).toBe(0)
    } else {
      exchange(q, 'scrap')
      while (q.scrap >= SCRAP_PER_CELL) exchange(q, 'cell')
      expect(q.cells).toBeLessThan(start.cells)
    }
  }
})

test('the clearing alone pays for something at every crossing', () => {
  for (let at = 0; at < crossings; at++) expect(rewards[at][1]).toBeGreaterThanOrEqual(tunePrice[at])
})
