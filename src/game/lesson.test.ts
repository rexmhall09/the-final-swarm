import { expect, test } from 'bun:test'
import { bots } from './catalog'
import { Lesson, lessons } from './lesson'
import { command } from './orders'
import { idle, Run } from './session'
import { moor, village } from './surface'
import { tick } from './tick'

const begin = () => {
  const g = new Run(village(), 21)
  return { g, l: new Lesson(g) }
}
const use = (g: Run, kind: string) => g.acquire(g.stock.find((s) => s.kind === kind)!)

test('the village teaches in order, and what it asks for can be paid with what a run starts with', () => {
  const { g, l } = begin()
  const seen: string[] = []
  const note = () => (l.update(g), l.step && seen.at(-1) !== l.step.title && seen.push(l.step.title))
  note()
  expect(l.target(g)).toBeDefined()
  g.p.z -= 6
  note()
  // Jump and dash, each its own tick on the prompt.
  tick(g, { ...idle(g.yaw), jump: true, reach: 5 })
  note()
  expect(l.got).toEqual([true, false])
  g.dash = 0.1
  note()
  g.dash = 0
  // A scout, then an armoured one.
  for (const strain of [undefined, 'armoured'] as const) {
    const e = g.foes.find((e) => e.life > 0)!
    expect([e.tame, e.strain]).toEqual([true, strain])
    expect(l.target(g)).toBe(e.p)
    g.hit(e, 9999, g.p)
    g.hit(e, 9999, g.p)
    note()
  }
  g.foes = []
  expect(use(g, 'Repair')).toBe(true)
  note()
  expect(use(g, 'Build')).toBe(true)
  note()
  expect(g.fleet.map((d) => bots[d.type])).toEqual(['Gunner', 'Healer'])
  l.sawDrones()
  note()
  command(g, 'hold')
  note()
  expect(l.got).toEqual([true, false])
  command(g, 'follow')
  note()
  expect(use(g, 'Upgrade')).toBe(true)
  note()
  const foes = g.foes.filter((e) => e.type === 'Hunter')
  expect(foes.length).toBe(2)
  expect(foes).toContain(g.foes.find((e) => e.p === l.target(g))!)
  g.order = 'attack'
  g.prey = foes[0]
  note()
  for (const e of foes) g.hit(e, 9999, g.p)
  note()
  expect(l.target(g)).toBeUndefined()
  // Before the gate, a warning that time counts.
  expect(g.notice).toContain('every 5 minutes')
  g.crossing = 0.01
  note()
  expect(l.over).toBe(true)
  expect(seen.length).toBe(lessons)
})

test('it holds nobody up: what is done early is skipped, and the next place ends it', () => {
  const { g, l } = begin()
  use(g, 'Upgrade')
  use(g, 'Repair')
  l.sawDrones()
  g.p.z -= 6
  l.update(g)
  expect(l.step!.title).toBe('Build a Healer')
  g.enter(moor())
  l.update(g)
  expect(l.over).toBe(true)
})

test('the first fight comes to the scavenger wherever they are, and is slow to start', () => {
  for (const s of [8, 40, 62, 90]) {
    const { g, l } = begin()
    for (const kind of ['Repair', 'Build', 'Upgrade']) use(g, kind)
    l.sawDrones()
    command(g, 'hold')
    l.update(g)
    command(g, 'follow')
    g.p.copy(g.map.along(s))
    l.update(g)
    expect(g.foes.length).toBe(2)
    for (const e of g.foes) expect(e.p.distanceTo(g.p)).toBeGreaterThan(8)
    const hp = g.hp
    for (let i = 0; i < 90; i++) tick(g, idle(g.yaw))
    expect(g.hp).toBe(hp)
  }
})

test('what there is to practise on never fights, and is gone once the wreck is mended', () => {
  const { g, l } = begin()
  g.p.z -= 6
  l.update(g)
  Object.assign(l, { leapt: true, dashed: true })
  l.update(g)
  const e = g.foes[0]
  expect(e.tame).toBe(true)
  const hp = g.hp
  for (let i = 0; i < 900; i++) tick(g, idle(g.yaw))
  expect(g.hp).toBe(hp)
  expect(e.p.distanceTo(e.home)).toBeLessThan(4)
  use(g, 'Repair')
  l.update(g)
  expect(l.step!.title).toBe('Build a Healer')
  expect(g.foes.some((e) => e.life > 0)).toBe(false)
})

test('the tutorial never substitutes a later crate when the first was taken before a save', () => {
  const { g } = begin()
  use(g, 'Upgrade')
  g.p.copy(g.map.along(70))
  const resumed = new Lesson(g)
  resumed.resume(g, 8)
  resumed.update(g)
  expect(resumed.at).toBeGreaterThan(8)
})

test('a lesson gone back to from the main menu keeps the scout that was hanging there', () => {
  const { g, l } = begin()
  g.p.z -= 6
  l.update(g)
  l.resume(g, 2)
  l.update(g)
  const scouts = () => g.foes.filter((e) => e.tame && e.life > 0)
  expect(scouts().length).toBe(1)
  const back = new Lesson(g)
  back.resume(g, l.at, l.practice)
  back.update(g)
  expect(scouts().length).toBe(1)
  expect(back.target(g)).toBe(scouts()[0].p)
})
