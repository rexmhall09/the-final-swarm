import { Bot } from './ids'
import { expect, test } from 'bun:test'
import { ARENA } from './arena'
import { chamber } from '../world/chamber'
import { awake, regular } from './encounters'
import { Lesson } from './lesson'
import { plus } from './math'
import { fleet } from './scavenger'
import { Run } from './session'
import type { Kind } from '../ui/map'
import { moor, village } from './surface'
import { idle } from './session'
import { tick } from './tick'

// Small promises the fights make, each of them broken once.

const open = (seed = 5) => {
  const g = new Run(moor(), seed)
  g.foes.length = g.stock.length = g.camps.length = 0
  g.wave = g.pack = Infinity
  return g
}

test('with their back against the barrier the scavenger still hurts the guardian; from outside a sleeping one they do not', () => {
  const g = open()
  const e = g.foes[0] ?? g.spawn('Bog', plus(g.p, 0, 0, -20))
  e.boss = true
  e.home.copy(g.p).x += ARENA
  const life = e.life
  e.alert = false
  g.hit(e, 50, g.p, true)
  expect([e.life, e.alert]).toEqual([life, false])
  e.alert = true
  g.hit(e, 50, g.p, true)
  expect(e.life + e.guard).toBeLessThan(life + e.max * 0.05 + 1)
  const hurt = e.life + e.guard
  g.hit(e, 50, g.p, true)
  expect(e.life + e.guard).toBeLessThan(hurt)
})

test('a Lancer hits what is close below it', () => {
  let hits = 0
  for (let i = 0; i < 12; i++) {
    const g = open(i + 1)
    g.companion(Bot.Lancer, plus(g.p, 0.5, 2))
    const e = g.spawn('Crawler', plus(g.p, Math.sin(i) * 4, 0, -Math.cos(i) * 4))
    e.alert = true
    e.life = e.max = 1e6
    for (let k = 0; k < 300 && e.life === 1e6; k++) {
      g.t += 1 / 60
      g.fight = 3
      fleet(g, 1 / 60)
    }
    if (e.life < 1e6) hits++
  }
  expect(hits).toBe(12)
})

test('a crane or a leech that is stunned lets go of the drone it holds, and so does one that is shot', () => {
  for (const type of ['Claw', 'Leech'] as Kind[])
    for (const how of ['stun', 'shot']) {
      const g = open()
      const d = g.companion(Bot.Gunner, plus(g.p, 1, 2))
      const e = g.spawn(type, plus(g.p, 1, 3, -2))
      e.alert = true
      e.cd = 0
      for (let i = 0; i < 1200 && !e.locked; i++) {
        g.t += 1 / 60
        d.hp = 50
        if (awake(g, e, 1 / 60)) regular(g, e, 1 / 60)
      }
      expect([type, e.locked === d]).toEqual([type, true])
      if (how === 'stun') e.stun = 1
      else e.life -= e.max * 0.35
      for (let i = 0; i < 3; i++) if (awake(g, e, 1 / 60)) regular(g, e, 1 / 60)
      expect([type, how, e.locked, !!d.snared]).toEqual([type, how, undefined, false])
    }
})

test('the Remnant swings its blades no more often beside a shelf than in the open', () => {
  for (let i = 0; i < 40; i++) {
    const g = new Run(chamber(), i + 1)
    const e = g.foes.find((x) => x.boss) ?? g.guardian!
    if (!e) return
    g.immune = 1e9
    e.alert = true
    const a = i * 0.9
    g.p.set(e.p.x + Math.cos(a) * 4, g.p.y, e.p.z + Math.sin(a) * 4)
    let swings = 0
    e.action = 'blades'
    e.elapsed = e.offset = 0
    e.windup = 0.3
    e.duration = 0.91
    for (let k = 0; k < 120 && e.action === 'blades'; k++) {
      g.sounds.length = 0
      tick(g, idle(0))
      swings += g.sounds.filter((s) => s.kind === 'swing').length
    }
    expect(swings).toBeLessThanOrEqual(4)
  }
})

test('going on with the tutorial from its hunters brings no more of them', () => {
  const g = new Run(village(), 3)
  const l = new Lesson(g)
  l.resume(g, 9)
  g.companion(Bot.Gunner, plus(g.p, 1, 2))
  l.update(g)
  const hunters = () => g.foes.filter((e) => e.type === 'Hunter' && e.alert).length
  expect(hunters()).toBe(2)
  const again = new Lesson(g)
  again.resume(g, 9)
  again.update(g)
  expect(hunters()).toBe(2)
})
