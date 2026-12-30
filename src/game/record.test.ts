import { expect, test } from 'bun:test'
import { type Best, keptBest, reckon, route } from './record'
import { Run } from './session'
import { moor } from './surface'

const run = (area: number, kills: number, t: number) => {
  const g = new Run(moor(), 3)
  Object.assign(g, { area, kills, t })
  return g
}

test('the best run is the furthest, then the most destroyed, and a win beats them all', () => {
  const old: Best = { area: 2, kills: 40, time: 900, won: false }
  expect(reckon(run(3, 5, 100), false, old).best.area).toBe(3)
  expect(reckon(run(2, 39, 100), false, old).best).toBe(old)
  expect(reckon(run(2, 41, 100), false, old).best.kills).toBe(41)
  expect(reckon(run(5, 1, 100), true, old).best.won).toBe(true)
  const won: Best = { area: 5, kills: 600, time: 3000, won: true }
  expect(reckon(run(5, 900, 100), false, won).best).toBe(won)
  expect(reckon(run(5, 1, 2999), true, won).best.time).toBe(2999)
  // The first run of all has nothing to be measured against.
  expect(reckon(run(1, 5, 60), false).results.best).toBe('')
})

test('what is kept is read back, and anything else is ignored', () => {
  const b: Best = { area: 4, kills: 7, time: 80, won: false }
  expect(keptBest(JSON.stringify(b))).toEqual(b)
  for (const text of [null, '', '{', '{"area":9,"kills":1,"time":1}', '{"area":-1,"kills":1,"time":1}', '7'])
    expect(keptBest(text)).toBeUndefined()
  expect(route.length).toBe(6)
})

test('a run says what ended it', () => {
  const g = run(1, 0, 10)
  g.foes = [g.spawn('Hunter', g.p.clone().setX(g.p.x + 4))]
  g.immune = 0
  g.hp = 1
  g.damage(50, g.foes[0].p)
  expect(g.death).toBeGreaterThan(0)
  expect(reckon(g, false).results.by).toBe('Hunter')
  const f = run(1, 0, 10)
  f.hp = 1
  f.immune = 0
  f.damage(50, f.p, false, 'A fall')
  expect(reckon(f, false).results.by).toBe('A fall')
  expect(reckon(f, true).results.by).toBe('')
})

test('a run lost to a guardian says how near it was', () => {
  const g = run(1, 0, 10)
  const boss = g.guardian!
  expect(reckon(g, false).results.left).toBeUndefined()
  boss.alert = true
  boss.life = boss.max * 0.137
  expect(reckon(g, false).results.left).toBe(14)
  boss.life = 0.01
  expect(reckon(g, false).results.left).toBe(1)
  expect(reckon(g, true).results.left).toBeUndefined()
})
