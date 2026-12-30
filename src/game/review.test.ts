import { Bot } from './ids'
import { expect, test } from 'bun:test'
import { stow } from './loadout'
import { V } from './math'
import { idle, Run } from './session'
import { halls } from '../world/facility'
import { island } from '../world/island'
import { haul } from './encounters'
import { aimed } from '../enemies/guardians'
import { rounds } from './ordnance'
import { village } from './surface'
import { tick } from './tick'

const at = (make: () => ReturnType<typeof island>, s: number) => {
  const g = new Run(make(), 5)
  g.enter(make())
  g.camps = []
  g.foes.length = 0
  g.immune = 1e9
  g.p.copy(g.map.along(s))
  return g
}

test('a drone stowed out of the sea monster’s grip is not drowned in the hold', () => {
  const g = at(island, 60)
  g.companion(Bot.Shield, g.chest)
  const d = g.fleet[0]
  stow(g, d)
  g.damageBot(d, 1e4)
  expect(d.hp).toBeGreaterThan(0)
  expect(g.counts[Bot.Shield]).toBe(0)
})

test('a shield given on top of what the Shield drones hold stays until it is spent', () => {
  const g = at(halls, 20)
  g.shield = 14
  for (let i = 0; i < 60; i++) tick(g, idle(g.yaw))
  expect(g.shield).toBe(14)
})

test('what a place holds is still there after a long fight; what was dropped fades', () => {
  const g = at(island, 10)
  const placed = g.stock.filter((l) => l.placed && l.kind === 'Cell' && l.p.distanceTo(g.p) > 90)
  expect(placed.length).toBeGreaterThan(0)
  g.drop(placed[0].p, 'Cell')
  const dropped = g.stock[g.stock.length - 1]
  for (const l of g.stock) l.age = 200
  tick(g, idle(g.yaw))
  for (const l of placed) expect(g.stock).toContain(l)
  expect(g.stock).not.toContain(dropped)
})

test('nothing on foot is dragged out over the water', () => {
  const g = at(island, 60),
    e = g.spawn('Crawler', g.p.clone())
  haul(g, e, e.p.clone().add(new V(40, 0, 0)), 1)
  expect(g.map.ground(e.p.x, e.p.z)).toBeGreaterThan(-4.9)
})

test('a scavenger who keeps strafing is missed by the mast’s flak and the Remnant’s volley, one who stands still is not', () => {
  for (const [make, action, phase] of [
    [island, 'turret', 0],
    [island, 'turret', 1],
    [island, 'volley', 0],
    [island, 'volley', 1],
    [island, 'volley', 2],
  ] as const) {
    const hits = (speed: number) => {
      const g = at(make, 10),
        e = g.guardian!,
        r = 20
      // On open ground: among its own shelves there is seldom a line twenty metres long.
      if (action === 'volley') e.type = 'Remnant'
      let a = 0.4,
        n = 0
      g.fleet = []
      const put = () => {
        const x = e.p.x + Math.cos(a) * r,
          z = e.p.z + Math.sin(a) * r
        g.p.set(x, g.map.ground(x, z), z)
        g.velocity.set(-Math.sin(a) * speed, 0, Math.cos(a) * speed)
      }
      e.yaw = 0
      for (let k = 0; k < 60; k++) {
        a += speed / r / 60
        put()
        if (k % 12 === 0 && k < 48) aimed(g, e, action, phase)
        g.immune = 0
        const hp = (g.hp = 100)
        g.shield = 0
        rounds(g, 1 / 60)
        if (g.hp < hp) n++
      }
      return n
    }
    const said = `${action} ${phase}`
    expect(`${said} strafing ${hits(6.4)}`).toBe(`${said} strafing 0`)
    if (phase !== 1 || action === 'turret') expect(hits(0)).toBeGreaterThan(0)
  }
})

test('a pack closes in to bite without standing inside the scavenger or one another', () => {
  const g = new Run(village())
  g.enter(island())
  const at = g.map.along(260, 0)
  g.foes.length = g.fleet.length = 0
  const pack = (['Crawler', 'Crawler', 'Crawler', 'Soldier', 'Guard'] as const).map((type, i) => {
    const x = at.x + 9 * Math.cos(i),
      z = at.z + 9 * Math.sin(i)
    const e = g.spawn(type, at.clone().set(x, g.map.ground(x, z), z))
    e.alert = true
    return e
  })
  let bites = 0
  for (let k = 0; k < 600; k++) {
    g.p.copy(at)
    g.wave = 99
    g.immune = 9
    tick(g, idle(0))
    for (const a of pack) {
      if (a.action === 'bite') bites++
      expect(Math.hypot(a.p.x - at.x, a.p.z - at.z)).toBeGreaterThan(1.3)
      for (const b of pack)
        if (b.uid > a.uid) expect(Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z)).toBeGreaterThan((a.size + b.size) * 0.7)
    }
  }
  expect(bites).toBeGreaterThan(0)
})

test('off the causeway the sea monster keeps shooting for as far as it is seen, and lets go of what it holds', () => {
  const g = at(island, 0)
  g.fleet = []
  const e = g.foes.find((f) => f.type === 'Sea') ?? g.spawn('Sea', new V(11, -1.8, -71))
  g.foes = [e]
  g.camps = []
  e.alert = true
  // Rounds that left it in ten seconds: each is counted once, however many land meanwhile.
  const shots = (north: number) => {
    const all = new Set<object>()
    g.projectiles.length = 0
    for (let k = 0; k < 600; k++) {
      g.wave = 99
      g.immune = 9
      g.hp = 100
      g.p.set(0, g.map.ground(0, -north), -north)
      tick(g, idle(0))
      for (const r of g.projectiles) all.add(r)
    }
    return all.size
  }
  g.anchor = e
  // Back where the causeway starts, then along it, and off it onto the island behind.
  expect(shots(0)).toBeGreaterThan(3)
  expect(g.anchor === undefined).toBe(true)
  shots(80)
  shots(130)
  expect(shots(169)).toBeGreaterThan(5)
})
