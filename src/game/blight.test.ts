import { expect, test } from 'bun:test'
import { front, RIGS, STARVED } from './blight'
import { chamber } from '../world/chamber'
import { director } from './encounters'
import { halls } from '../world/facility'
import { island } from '../world/island'
import { plus } from './math'
import { keep, restore } from './save'
import { idle, Run } from './session'
import { ship } from '../world/ship'
import { moor, village } from './surface'
import { siteState } from './survey'
import { tick } from './tick'

const maps = [village, moor, island]
const rigged = (area = 1) => {
  const g = new Run(maps[area](), 5)
  g.camps.length = g.foes.length = g.stock.length = 0
  g.guardian = undefined
  for (const r of g.rigs) g.spawn('Harvester', plus(g.map.at(r.x, -r.z), 0, 0))
  return g
}

test('every harvester has its place in the ground shader: six on the moor, four on the island, none anywhere else', () => {
  const held = [village, moor, island, halls, chamber, ship].map((make) => new Run(make(), 5).rigs.length)
  expect(held).toEqual([0, 6, 4, 0, 0, 0])
  // The shader takes the first RIGS of them: any more would drain their land unseen.
  expect(Math.max(...held)).toBeLessThanOrEqual(RIGS)
})

test('each harvester on the moor comes up where it is marked, and the last of the six pays out and leaves the guardian weakest', () => {
  const g = new Run(moor(), 5),
    sites = g.rigs.map((r) => g.survey.sites.find((s) => s.kind === 'rig' && s.p.x === r.x && s.p.z === r.z)!)
  g.stock.length = 0
  expect(sites.length).toBe(6)
  const { x, z } = g.p
  // None is anywhere it could reach the arrival from.
  director(g, 0)
  for (const e of g.foes) if (e.type === 'Harvester') expect(Math.hypot(e.p.x - x, e.p.z - z)).toBeGreaterThan(50)
  for (const [i, r] of g.rigs.entries()) {
    g.p.copy(g.map.at(r.x + 12, -r.z))
    director(g, 0)
    const here = g.foes.filter((e) => e.type === 'Harvester' && Math.hypot(e.home.x - r.x, e.home.z - r.z) < 0.5)
    expect(here.length).toBe(1)
    expect(siteState(g, sites[i])).toBe('Draining land')
    expect(g.stock.some((l) => l.kind === 'Upgrade')).toBe(false)
    const scrap = g.stock.length
    g.hit(here[0], 1e6, g.p)
    expect(g.stock.length).toBeGreaterThan(scrap)
    expect(g.rigs.map((r) => r.freed >= 0)).toEqual(g.rigs.map((_, j) => j <= i))
    expect(siteState(g, sites[i])).toBe('Freed')
    if (i < 5) expect(g.notice).toContain(`${i + 1} of 6`)
  }
  expect(g.camps.some((c) => c[2] === 'Harvester')).toBe(false)
  expect(g.stock.filter((l) => l.kind === 'Upgrade' && l.placed).length).toBe(1)
  const whole = g.guardian!.max
  g.rouse(g.guardian!)
  expect(g.guardian!.max / whole).toBeCloseTo(1 - STARVED)
  // The next area starts with its own, none of them freed.
  g.enter(island())
  expect(g.rigs.map((r) => r.freed)).toEqual([-1, -1, -1, -1])
})

test('a run saved half way through the moor keeps which are freed, which still work and which are yet to be met', () => {
  const g = new Run(moor(), 5)
  g.immune = 1e9
  for (const i of [3, 0]) {
    const r = g.rigs[i]
    g.p.copy(g.map.at(r.x + 12, -r.z))
    tick(g, idle(g.yaw))
    g.hit(g.foes.find((e) => e.type === 'Harvester' && Math.hypot(e.home.x - r.x, e.home.z - r.z) < 1)!, 1e6, g.p)
  }
  // Met and left standing, far behind.
  g.p.copy(g.map.at(g.rigs[4].x - 12, -g.rigs[4].z))
  tick(g, idle(g.yaw))
  const n = restore(keep(g, { seen: [], taught: false }) ?? null, maps)!.g
  expect(n.rigs.map((r) => r.freed >= 0)).toEqual([true, false, false, true, false, false])
  expect(n.p.distanceTo(g.p)).toBeLessThan(0.1)
  const left = n.foes.filter((e) => e.type === 'Harvester').length + n.camps.filter((c) => c[2] === 'Harvester').length
  expect(left).toBe(4)
})

test('bringing a harvester down frees its land, heals who stands there, and the last one brings up a crate', () => {
  const g = rigged()
  g.immune = 1e9
  g.clear = true
  const crates = () => g.stock.filter((l) => l.kind === 'Upgrade').length
  for (const [i, e] of g.foes.slice().entries()) {
    g.p.copy(g.map.at(g.rigs[i].x + 5, -g.rigs[i].z))
    g.hp = 20
    expect(front(g.rigs[i])).toBe(0)
    g.hit(e, 1e6, g.p)
    expect(g.rigs[i].freed).toBe(0)
    expect(g.hp).toBeGreaterThan(50)
    expect(crates()).toBe(i === g.rigs.length - 1 ? 1 : 0)
  }
  for (let i = 0; i < 60; i++) tick(g, idle(g.yaw))
  expect(front(g.rigs[0])).toBeGreaterThan(5)
})

test('the sound of the ship coming apart is kept for the ending', () => {
  const g = rigged()
  for (const e of [...g.foes]) g.hit(e, 1e6, g.p)
  expect(g.rigs.every((r) => r.freed >= 0)).toBe(true)
  const heard = g.sounds.map((s) => s.kind)
  expect(heard).toContain('collapse')
  expect(heard).not.toContain('breach')
})

test('a harvester left far behind keeps working, and what was freed is still free after the tab is closed', () => {
  const g = rigged()
  g.immune = 1e9
  g.clear = true
  for (let i = 0; i < 30; i++) tick(g, idle(g.yaw))
  expect(g.foes.length).toBe(g.rigs.length)
  g.hit(g.foes[1], 1e6, g.p)
  for (let i = 0; i < 90; i++) tick(g, idle(g.yaw))
  const n = restore(keep(g, { seen: [], taught: false }) ?? null, maps)!.g
  expect(n.rigs.map((r) => r.freed >= 0)).toEqual(g.rigs.map((r) => r.freed >= 0))
  expect(n.rigs.filter((r) => r.freed >= 0).length).toBe(1)
})

test('a guardian whose land has been freed is weaker', () => {
  const life = (freed: number) => {
    const g = new Run(moor(), 5)
    for (const r of g.rigs.slice(0, freed)) r.freed = 1
    g.rouse(g.guardian!)
    return g.guardian!.max
  }
  const all = new Run(moor(), 5).rigs.length
  expect(life(all) / life(0)).toBeCloseTo(1 - STARVED)
  expect(life(1)).toBeLessThan(life(0))
  expect(life(1)).toBeGreaterThan(life(all))
})

test('land freed during the guardian’s fight weakens it there and then, and nothing is said of one already down', () => {
  const g = new Run(moor(), 5),
    b = g.guardian!
  g.rouse(b)
  b.life = b.max / 2
  const whole = b.max,
    rig = () =>
      g.spawn('Harvester', plus(g.map.at(g.rigs.find((r) => r.freed < 0)!.x, -g.rigs.find((r) => r.freed < 0)!.z)))
  g.hit(rig(), 1e6, g.p)
  expect(b.max / whole).toBeCloseTo(1 - STARVED / 6)
  expect(b.life / b.max).toBeCloseTo(0.5)
  expect(g.notice).toContain('weaker')
  // Woken again it is measured the same, not weakened twice.
  g.rouse(b)
  expect(b.max / whole).toBeCloseTo(1 - STARVED / 6)
  b.life = 0
  g.clear = true
  while (g.rigs.some((r) => r.freed < 0)) {
    g.hit(rig(), 1e6, g.p)
    expect(g.notice).toContain('free')
    expect(g.notice).not.toContain('weaker')
  }
})
