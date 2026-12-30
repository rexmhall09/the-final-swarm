import { Up } from './ids'
import { expect, test } from 'bun:test'
import { outcome, steering } from '../app/flow'
import { V } from './math'
import { idle, Run } from './session'
import { moor, village } from './surface'
import { deathLength, finale, step, tick } from './tick'

const deaths = (g: Run) => g.sounds.filter((c) => c.kind === 'death').length

test('one death is one death, however many blows land while the scavenger falls', () => {
  const g = new Run(village(), 11)
  g.hp = 4
  tick(g, idle(g.yaw))
  expect(g.damage(40, new V(1, 0, 0))).toBe(true)
  expect(g.hp).toBe(0)
  expect(g.death).toBeGreaterThan(0)
  expect(deaths(g)).toBe(1)
  for (let i = 0; i < 30; i++) expect(g.damage(40, new V(1, 0, 0))).toBe(false)
  expect(deaths(g)).toBe(1)
  expect(g.hp).toBe(0)
})

test('while down nothing steers: a script or the controls are asked for no more steps, and one death settles', () => {
  const g = new Run(village(), 12)
  g.hp = 1
  tick(g, idle(g.yaw))
  g.damage(10, new V(1, 0, 0))
  let asked = 0,
    settled = 0,
    mode: 'play' | 'death' = 'play'
  for (let i = 0; i < 400; i++) {
    tick(g, steering(mode, g) ? (asked++, idle(g.yaw)) : idle(g.yaw))
    if (outcome(mode, g) === 'death') {
      settled++
      mode = 'death'
    }
  }
  expect(asked).toBe(0)
  expect(settled).toBe(1)
  expect(g.death).toBeGreaterThanOrEqual(deathLength)
  expect(deaths(g)).toBe(1)
  // Time stands still while the scavenger is down, so a log keyed by it would repeat itself.
  const t = g.t
  tick(g, idle(g.yaw))
  expect(g.t).toBe(t)
})

test('the end settles once, and only from play', () => {
  const g = new Run(village(), 13)
  expect(outcome('play', g)).toBeUndefined()
  g.ending = finale - step
  expect(outcome('play', g)).toBeUndefined()
  g.ending = finale
  expect(outcome('play', g)).toBe('end')
  expect(outcome('end', g)).toBeUndefined()
  expect(outcome('pause', g)).toBeUndefined()
  expect(steering('play', g)).toBe(false)
})

test('a new run carries nothing over from the one that died', () => {
  const old = new Run(moor(), 14)
  old.scrap = 400
  old.cells = 30
  old.u[Up.FasterFire] = 3
  old.u[Up.MoreDroneSlots] = 2
  old.hp = 2
  old.damage(30, new V(1, 0, 0))
  old.tell('Need more scrap')
  const g = new Run(village(), 15),
    pristine = new Run(village(), 16)
  expect(g.area).toBe(0)
  expect(g.death).toBe(0)
  expect(g.ending).toBe(0)
  expect(g.hp).toBe(g.maxHP)
  expect(g.scrap).toBe(pristine.scrap)
  expect(g.cells).toBe(pristine.cells)
  expect(g.u.every((n) => n === 0)).toBe(true)
  expect(g.fleet.length).toBe(0)
  expect(g.sounds.length).toBe(0)
  expect(g.noticeLeft).toBeLessThanOrEqual(0)
  expect(g.t).toBe(0)
  expect(steering('play', g)).toBe(true)
})
