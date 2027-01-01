import { Bot, Up } from './ids'
import { expect, test } from 'bun:test'
import { bots, firstExclusive } from './catalog'
import { chamber } from '../world/chamber'
import { mind } from './elite'
import { halls } from '../world/facility'
import { island } from '../world/island'
import { Lesson } from './lesson'
import type { Landscape } from '../ui/map'
import { buy, take, visit } from './market'
import { V } from './math'
import { type Beside, keep, restore } from './save'
import old from './moorOfThree.json'
import { idle, Run, TOUGH } from './session'
import { ship } from '../world/ship'
import { moor, village } from './surface'
import { STARVED } from './blight'
import { siteState } from './survey'
import { tick } from './tick'

const maps: (() => Landscape)[] = [village, moor, island, halls, chamber, ship]
const plain: Beside = { seen: [], taught: false }
const back = (g: Run, beside = plain) => restore(keep(g, beside) ?? null, maps)
const play = (g: Run, n: number) => {
  for (let i = 0; i < n; i++) tick(g, idle(g.yaw))
}

test('every area is gone back to where it was left, with what the run owns', () => {
  for (const [area, make] of maps.entries()) {
    const g = new Run(make(), 5)
    g.u[Up.MoreDroneSlots] = 2
    g.u[Up.MaxHealth] = 1
    g.hp = 77
    g.scrap = 41
    g.cells = 9
    for (const type of [0, 3, 6, firstExclusive]) g.companion(type, g.p)
    g.companion(Bot.Salvage, g.p)
    g.companion(Bot.Seeker, g.p)
    play(g, 90)
    g.fleet[1].hp = 21
    const r = back(g)
    expect(r).toBeDefined()
    const n = r!.g
    expect(n.area).toBe(area)
    expect(n.p.distanceTo(g.p)).toBeLessThan(0.01)
    expect([n.scrap, n.cells, n.u, n.cap, n.maxHP]).toEqual([g.scrap, g.cells, g.u, g.cap, g.maxHP])
    expect(n.hp).toBeCloseTo(g.hp, 2)
    expect(n.t).toBeCloseTo(g.t, 2)
    expect(n.fleet.map((d) => d.type)).toEqual(g.fleet.map((d) => d.type))
    expect(n.hold.map((d) => d.type)).toEqual(g.hold.map((d) => d.type))
    expect(n.fleet[1].hp).toBeCloseTo(21, 2)
    expect(n.counts).toEqual(g.counts)
    expect(n.stock.length).toBe(g.stock.length)
    expect(n.camps).toEqual(g.camps.map((c) => n.map.camps[g.map.camps.indexOf(c)]))
    expect(n.foes.map((e) => e.type)).toEqual(g.foes.map((e) => e.type))
    expect(n.guardian?.type).toBe(g.guardian?.type)
    // It plays on, and can be kept again.
    play(n, 120)
    expect(n.death).toBe(0)
    expect(back(n)).toBeDefined()
  }
})

test('foes killed and finds taken stay gone, and a guardian keeps the damage done to it', () => {
  const g = new Run(moor(), 5)
  play(g, 5)
  g.stock.splice(0, 2)
  g.camps.splice(1, 3)
  g.guardian!.life *= 0.4
  g.guardian!.alert = true
  g.guardian!.phase = 1
  const n = back(g)!.g
  expect(n.stock.length).toBe(g.stock.length)
  expect(n.camps.length).toBe(g.camps.length)
  expect(n.guardian!.life).toBeCloseTo(g.guardian!.life, 2)
  expect(n.guardian!.max).toBeCloseTo(g.guardian!.max, 2)
  expect(n.guardian!.phase).toBe(1)
  expect(n.guardian!.action).toBe('none')
  expect(n.boss).toBe(n.guardian)
})

test('a cleared area stays cleared, its gate open', () => {
  const g = new Run(moor(), 5)
  play(g, 5)
  g.foes = []
  g.clear = true
  const n = back(g)!.g
  expect(n.clear).toBe(true)
  expect(n.guardian).toBeUndefined()
  expect(n.foes.length).toBe(0)
  n.p.copy(n.map.goal)
  play(n, 60)
  expect(n.transition).toBe(true)
})

test('closed in the shop, the wares and what was bought are as they were', () => {
  const g = new Run(village(), 5)
  play(g, 5)
  const v = visit(g, () => 0.3)
  take(g, v, v.choice[0])
  expect(buy(g, v, v.shelf[1])).toBe(true)
  const r = back(g, { seen: [0], visit: v, taught: true })!
  expect(r.visit).toEqual(v)
  expect(r.seen).toEqual([0])
  expect(r.taught).toBe(true)
  expect(r.g.cells).toBe(g.cells)
  expect(r.g.claimed).toEqual([0])
  // The free drone is not to be had twice.
  expect(take(r.g, r.visit!, v.choice[1])).toBeUndefined()
})

test('the counter and highlighted drone come back without skipping or repeating a free choice', () => {
  const g = new Run(village(), 5)
  play(g, 5)
  const v = visit(g, () => 0.3)
  const read = (page: 'bay' | 'drone') => back(g, { ...plain, seen: [0], visit: { ...v, page, want: 2 } })!.visit!
  expect(read('drone')).toEqual({ ...v, page: 'drone', want: 2 })
  expect(read('bay').page).toBeUndefined()
  take(g, v, v.choice[2])
  expect(read('drone').page).toBeUndefined()
  expect(read('bay')).toEqual({ ...v, page: 'bay' })
})

test('a jump and a look at the drones before a save still count', () => {
  const g = new Run(village(), 5)
  const first = new Lesson(g)
  g.p.z -= 6
  first.update(g)
  tick(g, { ...idle(g.yaw), jump: true })
  first.update(g)
  first.sawDrones()
  const r = back(g, { ...plain, lesson: first.at, practice: first.practice })!
  const next = new Lesson(r.g)
  next.resume(r.g, r.lesson!, r.practice)
  expect(next.got).toEqual([true, false])
  for (const kind of ['Repair', 'Build']) r.g.acquire(r.g.stock.find((s) => s.kind === kind)!)
  next.update(r.g)
  expect(next.step?.title).toBe('Post them, then call them back')
})

test('older saves without the additional fields and drones without a rescue clock can be resumed', () => {
  const g = new Run(village(), 5)
  g.companion(Bot.Fixer, g.p)
  play(g, 10)
  const data = JSON.parse(keep(g, plain)!)
  data.fleet[0].length = 6
  for (const k of [
    'spare',
    'stamina',
    'heat',
    'dodgeCd',
    'shieldDelay',
    'chill',
    'jam',
    'reach',
    'pitch',
    'tired',
    'hot',
    'trod',
    'met',
  ])
    delete data[k]
  const n = restore(JSON.stringify(data), maps)!.g
  expect([n.fleet[0].type, n.stamina, n.reach, n.spare]).toEqual([4, 1, 5.07, 0])
  play(n, 10)
  expect(back(n)?.g).toBeDefined()
})

test('off the ground, the run goes on from the last ground stood on', () => {
  const g = new Run(moor(), 5)
  play(g, 30)
  const stood = g.safe.clone()
  g.p.y += 9
  g.grounded = false
  expect(back(g)!.g.p.distanceTo(stood)).toBeLessThan(0.01)
})

test('a run that is over, or has not begun, is not kept', () => {
  const g = new Run(moor(), 5)
  expect(keep(g, plain)).toBeUndefined()
  play(g, 5)
  expect(keep(g, plain)).toBeDefined()
  g.ending = 1
  expect(keep(g, plain)).toBeUndefined()
  g.ending = 0
  g.hp = 1
  g.damage(50, new V(1, 0, 0))
  expect(keep(g, plain)).toBeUndefined()
})

test('a save that is broken, altered or from another version is passed over', () => {
  const g = new Run(moor(), 5)
  g.companion(Bot.RapidGunner, g.p)
  play(g, 5)
  const text = keep(g, plain)!
  for (const bad of [null, '', '{', 'null', '[]', '7', text.slice(0, -9)]) expect(restore(bad, maps)).toBeUndefined()
  const data = JSON.parse(text)
  const ruin: Record<string, unknown> = {
    version: 0,
    area: 9,
    hp: 0,
    t: 'x',
    scrap: null,
    u: [1.5],
    fleet: [[bots.length, 1, 0, 0, 0]],
    hold: 4,
    p: [1, 2],
    foes: [{ type: 'toString' }],
    camps: [1e6],
    stock: [['Gold', 1, [0, 0, 0], 0, 0]],
    beside: null,
  }
  for (const [k, v] of Object.entries(ruin)) expect(restore(JSON.stringify({ ...data, [k]: v }), maps)).toBeUndefined()
  // Without its guardian an area could never be left.
  expect(restore(JSON.stringify({ ...data, foes: [] }), maps)).toBeUndefined()
})

test('a place rebuilt by an update starts again from its beginning, with everything the run owns', () => {
  const g = new Run(moor(), 5)
  g.companion(Bot.RapidGunner, g.p)
  play(g, 5)
  g.p.z -= 60
  const n = restore(JSON.stringify({ ...JSON.parse(keep(g, plain)!), sign: 'older' }), maps)!.g
  expect(n.p.distanceTo(n.map.start)).toBeLessThan(0.01)
  expect(n.fleet.length).toBe(1)
  expect(n.guardian).toBeDefined()
})

test('the tutorial goes on from its step, even in the middle of its fight', () => {
  const g = new Run(village(), 5)
  play(g, 5)
  const first = new Lesson(g)
  first.resume(g, 10)
  for (const x of [-1, 1]) g.spawn('Hunter', new V(x, 0, -30)).alert = true
  const r = back(g, { ...plain, lesson: 10 })!
  const next = new Lesson(r.g)
  next.resume(r.g, r.lesson!)
  expect(next.target(r.g)).toBeDefined()
  next.update(r.g)
  expect(next.at).toBe(10)
  for (const e of r.g.foes) e.life = 0
  next.update(r.g)
  expect(next.at).toBe(11)
})

test('Continue keeps ready heavy shots, weapon heat, camera and the ground already explored', () => {
  const g = new Run(moor(), 3)
  play(g, 5)
  g.u[Up.TwoHeavyShots] = 2
  Object.assign(g, {
    spare: 2,
    lanceCd: 1.5,
    heat: 0.91,
    hot: true,
    stamina: 0.2,
    tired: true,
    shieldDelay: 2,
    dodgeCd: 0.71,
    reach: 0,
    pitch: 0.36,
  })
  g.met.add('armoured').add('Stone')
  const n = back(g)!.g
  for (const key of [
    'spare',
    'lanceCd',
    'heat',
    'hot',
    'stamina',
    'tired',
    'shieldDelay',
    'dodgeCd',
    'reach',
    'pitch',
  ] as const)
    expect([key, n[key]]).toEqual([key, g[key]])
  expect(n.met).toEqual(g.met)
  expect(n.trod).toEqual(g.trod)
  // Standing still after a reload shouldn't charge for the same new ground twice.
  play(n, 1)
  expect(n.wave).toBeCloseTo(g.wave - 0.45 / 60, 2)
})

test('returning mid-chase, a false crate still owes the scrap it stole', () => {
  const g = new Run(island(), 3)
  play(g, 1)
  const thief = g.spawn('Crate', g.p)
  Object.assign(thief, { alert: true, hidden: false, loot: 12, fled: 10.5 })
  const n = back(g)!.g
  const found = n.foes.find((e) => e.type === 'Crate')!
  expect(found.fled).toBe(10.5)
  n.hit(found, 1e6, n.p)
  expect(n.scrap).toBe(g.scrap + 24)
})

test('a swallowed drone stays with its snapper across a save, and a Fixer really frees it', () => {
  const g = new Run(village(), 3)
  play(g, 1)
  const dead = g.companion(Bot.Gunner, g.p)
  g.damageBot(dead, 999)
  const d = g.companion(Bot.Healer, g.p),
    fixer = g.companion(Bot.Fixer, g.p)
  fixer.level = 3
  d.snared = true
  d.hp = 1
  const e = g.spawn('Snapper', g.p.clone().setZ(g.p.z - 10))
  e.alert = true
  e.belly = [d]
  const n = back(g)!.g,
    caught = n.fleet[0],
    beast = n.foes[0]
  expect(beast.belly?.[0]).toBe(caught)
  expect(caught.snared).toBe(true)
  play(n, 2)
  expect(caught.hp).toBeGreaterThan(1)
  expect(caught.snared).toBe(false)
  expect(beast.belly).toEqual([])
  const again = back(n)!.g
  expect(mind(again.fleet[1]).left).toBeCloseTo(mind(n.fleet[1]).left, 2)
  again.damageBot(again.fleet[0], 999)
  expect(again.fleet[0].hp).toBeLessThanOrEqual(0)
})

test('a sliver of life never rounds down to an unreadable save or a dead drone', () => {
  const g = new Run(moor(), 5)
  play(g, 1)
  g.hp = g.companion(Bot.Gunner, g.p).hp = g.guardian!.life = 0.0001
  const n = back(g)!.g
  expect(n.hp).toBeGreaterThan(0)
  expect(n.guardian!.life).toBeGreaterThan(0)
  expect(n.fleet[0].hp).toBeGreaterThan(0)
})

// moorOfThree.json is what the game itself wrote at c081621, the last version whose moor had three harvesters: one run
// with the first of them freed, one with all three, both with the second pinned on the map.
type Old = typeof old.partway | typeof old.freed
// One moor for all of these: it takes a while to lay out, and a run does not change it.
const land = moor(),
  same = maps.map((make) => (make === moor ? () => land : make))
const carried = (s: Old, change: Partial<Record<keyof Old, unknown>> = {}) =>
  restore(JSON.stringify({ ...s, ...change }), same)!.g
const rigCamps = (g: Run) => g.camps.filter((c) => c[2] === 'Harvester').length

test('a run on the moor of three harvesters goes on where it was, with the three new ones still to come', () => {
  const s = old.partway,
    n = carried(s)
  // Raise this with GREW in save.ts if the moor is changed again, or the runs it carries begin again.
  expect(JSON.parse(keep(n, plain)!).sign).toBe('615.234,46,47,743')
  expect<number[]>(n.p.toArray()).toEqual(s.p)
  expect([n.scrap, n.cells, n.u[Up.FasterFire], n.t]).toEqual([77, s.cells, 3, s.t])
  expect(n.fleet.map((d) => d.type)).toEqual([0, 3, 8])
  // Everything that lay there, and the Retriever's wreck, which was not there yet.
  expect(n.stock.pop()).toMatchObject({ kind: 'Repair', n: Bot.Retriever, placed: true })
  expect(n.stock.map((l) => [l.kind, l.n, ...l.p.toArray()])).toEqual(
    s.stock.map(([kind, n, p]) => [kind, n, ...(p as number[])]) as never,
  )
  expect(n.foes.map((e) => [e.type, ...e.p.toArray()])).toEqual(s.foes.map((e) => [e.type, ...e.p]) as never)
  expect(n.foes.map((e) => e.alert)).toEqual(s.foes.map((e) => e.alert))
  expect([...n.trod]).toEqual(s.trod)
  expect([...n.survey.seen]).toContain('rig1')
  expect(n.survey.trail.length).toBeGreaterThanOrEqual(s.survey.trail.length)
  // The pin is on the same harvester, whatever number it goes by now.
  expect([n.survey.pin!.key, n.survey.pin!.p.x, -n.survey.pin!.p.z]).toEqual(['rig2', 4, 286])
  expect(n.camps.map((c) => n.map.camps.indexOf(c))).toEqual([...s.camps, 44, 45, 46])
  expect(n.rigs.map((r) => r.freed >= 0)).toEqual([true, false, false, false, false, false])
  // Kept again it is an ordinary run of the new moor, and none of them is added twice.
  play(n, 30)
  const again = carried(JSON.parse(keep(n, plain)!))
  expect(rigCamps(again) + again.foes.filter((e) => e.type === 'Harvester').length).toBe(5)
  expect(again.rigs.map((r) => r.freed >= 0)).toEqual([true, false, false, false, false, false])
})

test('with all three freed the old moor is finished: no more work, no second crate, the guardian as weak as it was', () => {
  const s = old.freed,
    n = carried(s)
  expect<number[]>(n.p.toArray()).toEqual(s.p)
  expect(n.rigs.every((r) => r.freed >= 0)).toBe(true)
  expect(rigCamps(n)).toBe(0)
  expect(n.survey.sites.filter((p) => p.kind === 'rig').map((p) => siteState(n, p))).toEqual(Array(6).fill('Freed'))
  expect(n.stock.length).toBe(s.stock.length + 1)
  const boss = n.guardian!,
    fresh = boss.max / boss.swarm
  n.fleet.length = 0
  n.rouse(boss)
  expect(boss.max / fresh).toBeCloseTo(1 - STARVED, 3)
  // Walked past, the new sites stay empty and pay nothing.
  const crates = n.stock.filter((l) => l.kind === 'Upgrade').length
  n.immune = 1e9
  n.guardian!.alert = false
  for (const r of n.rigs.slice(3)) {
    n.p.copy(n.map.at(r.x + 9, -r.z))
    n.wave = 60
    play(n, 5)
  }
  expect(n.foes.some((e) => e.type === 'Harvester')).toBe(false)
  expect(n.stock.filter((l) => l.kind === 'Upgrade').length).toBe(crates)
  expect(carried(JSON.parse(keep(n, plain)!)).rigs.every((r) => r.freed >= 0)).toBe(true)
})

test('with the guardian already down the gate stays open, and what was not freed can still be', () => {
  const n = carried(old.partway, { clear: true, foes: [] })
  expect([n.clear, n.guardian, n.foes.length]).toEqual([true, undefined, 0])
  expect<number[]>(n.p.toArray()).toEqual(old.partway.p)
  expect(rigCamps(n)).toBe(5)
})

test('nobody left where a new stack or harvester now stands comes back inside it, and a find there can be reached', () => {
  const m = land,
    stacks = m.props.filter((p) => p.kind === 'turf').slice(-7),
    rigs = m.camps.slice(44)
  expect(rigs.map((c) => c[2])).toEqual(['Harvester', 'Harvester', 'Harvester'])
  for (const s of [old.partway, old.freed]) {
    const spots = [
      ...stacks.map((p) => [p.p.x, p.p.z]),
      ...stacks.map((p) => [p.p.x + 0.8, p.p.z - 0.5]),
      ...rigs.map(([x, n]) => [x, -n]),
      ...rigs.map(([x, n]) => [x + 3, -n]),
    ]
    for (const [x, z] of spots) {
      const at = [x, m.ground(x, z), z],
        n = carried(s, { p: at, stock: [['Upgrade', Up.FasterFire, [x, at[1] + 0.58, z], 1, 0]] }),
        q = n.p.clone(),
        top = m.resolve(q, 0.43, 1.92, 0.33)
      expect(Math.hypot(q.x - n.p.x, q.z - n.p.z)).toBeLessThan(0.02)
      expect(Math.abs(top - n.p.y)).toBeLessThan(0.34)
      expect(Math.hypot(n.p.x - x, n.p.z - z)).toBeLessThan(7)
      expect(n.safe.distanceTo(n.p)).toBe(0)
      if (s === old.partway) for (const [a, b] of rigs) expect(Math.hypot(n.p.x - a, n.p.z + b)).toBeGreaterThan(6)
      expect(n.stock[0].p.y).toBeGreaterThanOrEqual(m.floorBelow(x, at[1] + 3, z) + 0.5)
      play(n, 3)
      expect(n.death).toBe(0)
    }
  }
  // A few steps clear of everything new, nothing is moved: not even in a jump's reach of a stack.
  for (const [x, s] of [
    [60, 214],
    [-8, -10],
    [-103, 309],
  ]) {
    const at = [x, m.ground(x, -s), -s]
    expect(carried(old.partway, { p: at }).p.toArray()).toEqual(at as never)
  }
})

test('only that one moor is carried over: any other rebuilt place still begins again, and a damaged one is passed over', () => {
  const start = land.start
  for (const sign of ['615.234,45,44,735', '615.234,44,44,736', '600,45,44,736', '', undefined]) {
    const n = carried(old.partway, { sign })
    expect(n.p.distanceTo(start)).toBeLessThan(0.1)
    expect([n.scrap, n.fleet.length, rigCamps(n)]).toEqual([77, 3, 6])
    expect(n.rigs.some((r) => r.freed >= 0)).toBe(false)
  }
  // The same mark on another area is not the moor's.
  const isle = new Run(island(), 5)
  play(isle, 5)
  isle.p.z -= 60
  const n = restore(JSON.stringify({ ...JSON.parse(keep(isle, plain)!), sign: old.partway.sign }), maps)!.g
  expect(n.p.distanceTo(n.map.start)).toBeLessThan(0.1)
  // A camp that moor never had.
  expect(restore(JSON.stringify({ ...old.partway, camps: [44] }), same)).toBeUndefined()
})

test('a run left before the machines were made tougher goes on against the tougher ones, as hurt as they were', () => {
  const g = new Run(moor(), 5)
  g.spawn('Hunter', new V(g.p.x, g.p.y, g.p.z - 30))
  play(g, 5)
  g.guardian!.life *= 0.5
  const now = JSON.parse(keep(g, plain)!)
  const { tough: _, ...before } = now
  const same = restore(JSON.stringify(now), maps)!.g,
    n = restore(JSON.stringify(before), maps)!.g
  expect(same.noticeLeft).toBe(0)
  expect(n.notice).toBe('The machines are tougher now')
  expect([n.hp, n.scrap, n.area]).toEqual([same.hp, same.scrap, same.area])
  expect(n.p.toArray()).toEqual(same.p.toArray())
  for (const [i, e] of n.foes.entries()) {
    expect(e.max).toBeCloseTo(same.foes[i].max * TOUGH, 2)
    expect(e.life / e.max).toBeCloseTo(same.foes[i].life / same.foes[i].max, 5)
  }
  // Kept again, it is not toughened twice.
  expect(back(n)!.g.guardian!.max).toBeCloseTo(n.guardian!.max, 2)
})
test('dragged out over the sea, the run goes on from the causeway, not from the water', () => {
  const g = new Run(island(), 5)
  play(g, 30)
  const ashore = g.safe.clone()
  // The sea monster moves the scavenger after the step has worked out what they stand on.
  g.p.set(ashore.x + 5, ashore.y, -80)
  g.grounded = true
  expect(g.map.floorBelow(g.p.x, g.p.y + 0.4, g.p.z)).toBeLessThan(-4)
  const n = back(g)!.g
  expect(n.p.distanceTo(ashore)).toBeLessThan(0.05)
})

test('a guardian saved in the middle of a leap is back on its feet', () => {
  for (const make of [moor, chamber]) {
    const g = new Run(make(), 5)
    play(g, 5)
    const e = g.guardian!,
      floor = e.p.y
    e.p.y += 6
    const n = back(g)!.g.guardian!
    expect(n.p.y).toBeCloseTo(floor, 0)
    expect(n.from.y).toBeCloseTo(n.p.y)
  }
})

test('a find that gives nothing the game knows is an unreadable save', () => {
  const g = new Run(village(), 5)
  play(g, 5)
  for (const n of [-1, 999, 0.5]) {
    const s = JSON.parse(keep(g, plain)!)
    const find = s.stock.find(([kind]: [string]) => kind === 'Upgrade')
    expect(find).toBeDefined()
    find[1] = n
    expect(restore(JSON.stringify(s), maps)).toBeUndefined()
  }
  expect(back(g)).toBeDefined()
})
