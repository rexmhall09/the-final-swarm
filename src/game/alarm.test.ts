import { Area } from './ids'
import { expect, test } from 'bun:test'
import { alarmStatus, handful, PACKS, pools, siege, underway } from './alarm'
import { chamber } from '../world/chamber'
import { director } from './encounters'
import { halls } from '../world/facility'
import { island } from '../world/island'
import { distance, V } from './math'
import { offer } from './offer'
import { keep, restore } from './save'
import { idle, Run } from './session'
import { ship } from '../world/ship'
import { moor, village } from './surface'

const areas = [moor, island, halls, chamber, ship]
// A run standing at its area's first alarm post.
const at = (build: (typeof areas)[number], seed = 5) => {
  const g = new Run(build(), seed)
  const l = g.stock.find((l) => l.kind === 'Alarm')!
  g.p.set(l.p.x + 2, g.map.ground(l.p.x + 2, l.p.z), l.p.z)
  g.camps = []
  g.guardian = undefined
  g.foes = []
  return { g, l }
}
const down = (g: Run) => {
  for (const e of g.foes) e.life = 0
  g.foes = []
}

test('every area but the village has an alarm post well off the way through', () => {
  expect(village().stock.some((l) => l[2] === 'Alarm')).toBe(false)
  for (const build of areas) {
    const m = build(),
      posts = m.stock.filter((l) => l[2] === 'Alarm')
    expect(posts.length).toBeGreaterThan(0)
    for (const [x, s] of posts)
      expect(m.route(x, -s).dist).toBeGreaterThan(m.area < Area.Halls ? 25 : m.area < Area.Ship ? 18 : 6)
  }
})

for (const build of areas)
  test(`ringing the one in ${build.name} brings ${PACKS} packs, then a choice of three`, () => {
    const { g, l } = at(build)
    g.acquire(l)
    expect(l.kind).toBe('Siege')
    for (let k = 0; k < PACKS; k++) {
      l.age = 9
      director(g, 0.02)
      expect(g.foes.length).toBeGreaterThan(1)
      // Nothing more comes while they stand.
      const n = g.foes.length
      l.age = 9
      director(g, 0.02)
      expect(g.foes.length).toBe(n)
      for (const e of g.foes) expect(distance(e.p, l.p)).toBeLessThan(40)
      down(g)
    }
    l.age = 9
    director(g, 0.02)
    const picks = g.stock.filter((l) => l.kind === 'Pick')
    expect(picks.length).toBe(3)
    // The sound of the ship coming apart is kept for the ending.
    expect(g.sounds.some((s) => s.kind === 'breach')).toBe(false)
    expect(new Set(picks.map((l) => l.n)).size).toBe(3)
    // Each can be reached, and stands clear of the others.
    for (const p of picks) for (const q of picks) if (p !== q) expect(distance(p.p, q.p)).toBeGreaterThan(1.5)
    const had = g.u[picks[1].n]
    g.acquire(picks[1])
    expect(g.u[picks[1].n]).toBe(had + handful(picks[1].n))
    expect(g.stock.some((l) => l.kind === 'Pick' || l.kind === 'Siege')).toBe(false)
  })

test('a fight walked away from waits, and brings nothing', () => {
  const { g, l } = at(moor)
  g.acquire(l)
  l.age = 9
  g.p.add(new V(90, 0, 0))
  expect(
    siege(g, () => {
      throw new Error('called')
    }),
  ).toBe(false)
  expect(l.n).toBe(PACKS)
})

test('two ringing posts take turns, with a separate clock and count of nearby machines', () => {
  for (const build of [moor, island]) {
    const { g, l: first } = at(build)
    const second = g.stock.filter((o) => o.kind === 'Alarm')[1]
    g.acquire(first)
    first.age = 1
    g.p.copy(second.p)
    g.acquire(second)
    expect(underway(g)).toBe(second)
    expect(alarmStatus(g, second)).toBe('Incoming')
    for (let i = 0; i < 180; i++) {
      director(g, 1 / 60)
      g.collect(idle(), 1 / 60)
    }
    expect(second.n).toBe(PACKS - 1)
    expect(alarmStatus(g, second)).toBe(`${g.foes.length} machines left`)
    expect(first.age).toBe(1)
    expect(first.n).toBe(PACKS)
    down(g)
    g.p.copy(first.p)
    director(g, 2)
    expect(underway(g)).toBe(first)
    expect(first.n).toBe(PACKS - 1)
    expect(second.n).toBe(PACKS - 1)
  }
})

test('a fight half won is still half won after a saved run is picked up', () => {
  const g = new Run(moor(), 5),
    l = g.stock.find((l) => l.kind === 'Alarm')!
  g.p.copy(l.p)
  g.t = 60
  g.acquire(l)
  l.age = 9
  director(g, 0.02)
  const n = restore(keep(g, { seen: [], taught: false }) ?? null, [village, ...areas])!.g
  const kept = n.stock.find((l) => l.kind === 'Siege')!
  expect(kept.n).toBe(PACKS - 1)
  expect(distance(kept.p, l.p)).toBeLessThan(0.1)
})

test('what a post says before it is rung, and what a pick gives', () => {
  const { g } = at(moor)
  expect(offer({ kind: 'Alarm', n: 0 }, g, 0)).toMatchObject({ text: 'Ring the alarm', currency: 'none', short: false })
  expect(offer({ kind: 'Pick', n: 0 }, g, 0)).toMatchObject({
    text: 'Faster fire',
    gain: 'Fire rate 0% → +35%',
    free: true,
  })
  // A slot is worth two of anything else.
  expect(handful(11)).toBe(1)
  expect(new Set(pools.flat()).size).toBe(pools.flat().length)
})

test('a pack that keeps attacking holds the fight up, and one that hangs back does so for only so long', () => {
  for (const attacks of [true, false]) {
    const { g, l } = at(moor)
    g.t = 60
    g.acquire(l)
    l.age = 9
    director(g, 0.02)
    expect(l.n).toBe(PACKS - 1)
    for (let i = 0; i < 60; i++) {
      for (const e of g.foes) e.action = attacks && i % 5 === 0 ? 'volley' : 'none'
      siege(g, () => {}, 1)
    }
    expect(l.n).toBe(attacks ? PACKS - 1 : 0)
  }
})
