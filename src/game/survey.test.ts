import { Up } from './ids'
import { expect, test } from 'bun:test'
import { trace } from '../ui/atlasLand'
import { bind, keptSetup, plainSetup } from '../input/binds'
import { upgrades } from './catalog'
import { chamber } from '../world/chamber'
import { bounds, markers, Sheet } from '../ui/chart'
import { halls } from '../world/facility'
import { island } from '../world/island'
import { group } from './market'
import { keep, restore } from './save'
import { Run } from './session'
import { ship } from '../world/ship'
import { stackNow, stackText } from './stacks'
import { moor, village } from './surface'
import { siteState } from './survey'

const maps = [village, moor, island, halls, chamber, ship]

for (const make of maps)
  test(make.name + ' fits on both orientations of the map with all its posts and harvesters', () => {
    const g = new Run(make())
    const { sites } = g.survey
    expect(sites.filter((s) => s.kind === 'rig')).toHaveLength(g.rigs.length)
    expect(sites.filter((s) => s.kind === 'alarm')).toHaveLength(g.stock.filter((l) => l.kind === 'Alarm').length)
    expect(sites.filter((s) => s.kind === 'place').length).toBeGreaterThan(0)
    expect(new Set(sites.map((s) => s.key)).size).toBe(sites.length)
    for (const [w, h] of [
      [789, 345],
      [345, 472],
      [291, 161],
    ]) {
      const sheet = new Sheet(w, h, bounds(g))
      for (const pin of sites) {
        g.survey.pin = pin
        const points = markers(g, sheet)
        for (const [i, p] of points.entries()) {
          for (const q of points.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(23)
        }
      }
      for (const p of [g.p, g.map.goal, g.map.boss, ...sites.map((s) => s.p)]) {
        const { x, y } = sheet.project(p)
        expect(Math.min(x, w - x, y, h - y)).toBeGreaterThan(16)
      }
      const here = sheet.project(g.p)
      sheet.magnify(3, here.x, here.y)
      expect(sheet.project(g.p).x).toBeCloseTo(here.x)
      expect(sheet.project(g.p).y).toBeCloseTo(here.y)
      sheet.pan(-20, 11)
      sheet.magnify(1)
      expect(sheet.project(g.p)).toEqual(here)
    }
  })

test('a coast is drawn as whole loops, round an island with a point touching it at a corner, and its lake', () => {
  const rows = [
    '..........',
    '.#####....',
    '.#...#....',
    '.#...#....',
    '.#####....',
    '......##..',
    '......##..',
    '..........',
  ]
  const field = Float32Array.from(rows.join(''), (c) => (c === '#' ? 1 : -1))
  const runs = trace(field, 10, 0)
  for (const run of runs) expect(run[0]).toBe(run[run.length - 1])
  // Every place where the ground goes under between two points of the survey is passed exactly once.
  const seen = runs.flatMap((run) => run.slice(1).map((p) => p.join()))
  expect(new Set(seen).size).toBe(seen.length)
  let edges = 0
  field.forEach((v, k) => {
    if (k % 10 < 9 && v !== field[k + 1]) edges++
    if (k < 70 && v !== field[k + 10]) edges++
  })
  expect(seen).toHaveLength(edges)
  expect(runs).toHaveLength(2)
})

test('a pin survives Continue and clears on arrival without touching the director or the way forward', () => {
  const g = new Run(village())
  g.t = 4
  const goal = g.goal
  const place = g.survey.sites.find((s) => s.key === 'ringfort')!
  g.survey.pin = place
  expect(g.goal).toEqual(goal)
  expect(siteState(g, place)).toBe('Unexplored')
  g.p.copy(g.map.along(20))
  g.survey.walk(g.p)
  const save = keep(g, { seen: [], taught: false })!
  const next = restore(save, maps)!.g
  expect(next.survey.trail).toEqual(g.survey.trail)
  expect(next.survey.pin?.key).toBe('ringfort')
  next.survey.walk(place.p)
  expect(next.survey.pin).toBeUndefined()
  expect(siteState(next, place)).toBe('Visited')
  expect(next.trod.size).toBe(0)
  next.survey.pin = next.survey.sites[0]
  next.enter(moor())
  expect(next.survey.pin).toBeUndefined()
  expect(next.survey.trail).toHaveLength(1)
  expect(next.survey.seen.has('ringfort')).toBe(false)
})

test('objective labels follow an alarm through its reward and recognise land freed from a harvester', () => {
  const g = new Run(moor())
  const one = g.survey.sites.find((p) => p.kind === 'alarm')!
  const post = g.stock.find((l) => l.kind === 'Alarm')!
  expect(siteState(g, one)).toBe('Idle')
  post.kind = 'Siege'
  expect(siteState(g, one)).toBe('Ringing')
  post.kind = 'Pick'
  post.p.x += 4
  expect(siteState(g, one)).toBe('Claim reward')
  g.stock.splice(g.stock.indexOf(post), 1)
  expect(siteState(g, one)).toBe('Cleared')
  const rig = g.survey.sites.find((p) => p.kind === 'rig')!
  expect(siteState(g, rig)).toBe('Draining land')
  g.rigs.find((r) => r.x === rig.p.x && r.z === rig.p.z)!.freed = 1
  expect(siteState(g, rig)).toBe('Freed')
})

test('the moor numbers its harvesters from the arrival to the gate, under the keys saves already hold', () => {
  const g = new Run(moor())
  const rigs = g.survey.sites.filter((s) => s.kind === 'rig')
  expect(rigs.map((s) => s.name)).toEqual([1, 2, 3, 4, 5, 6].map((n) => 'Harvester ' + n))
  expect([rigs[0].p.x, rigs[0].p.z]).toEqual([-18, 14])
  const along = rigs.map((s) => g.map.route(s.p.x, s.p.z).along)
  expect(along).toEqual(along.slice().sort((a, b) => a - b))
  // Each key is still the harvester's place among the camps: the first three are the ones there before.
  for (const s of rigs) {
    const r = g.rigs[+s.key.slice(3) - 1]
    expect([r.x, r.z]).toEqual([s.p.x, s.p.z])
  }
  const at = (key: string) => rigs.find((s) => s.key === key)!.p
  expect([at('rig1'), at('rig2'), at('rig3')].map((p) => [p.x, -p.z])).toEqual([
    [28, 70],
    [4, 286],
    [-98, 146],
  ])
})

test('a long or damaged trail is bounded, and foreign destination names never enter the game', () => {
  const g = new Run(village())
  const { survey } = g
  survey.restore(
    { trail: [...Array(5000).fill([0, 0]), ['no', null], [1e30, 3]], pin: 'elsewhere', seen: ['not a site'] },
    g.p,
  )
  expect(survey.trail.length).toBeLessThanOrEqual(640)
  expect(survey.pin).toBeUndefined()
  expect(survey.seen.size).toBe(0)
  expect(survey.trail.every(([x, z]) => Number.isFinite(x + z) && Math.abs(x) < 1000)).toBe(true)
  survey.restore(undefined, g.p)
  expect(survey.trail).toHaveLength(1)
})

test('upgrades show the effect in force for every stack on the same scale as a shop preview', () => {
  for (const n of upgrades.keys()) {
    const effect = stackNow(n, 2)
    expect(effect.length).toBeGreaterThan(2)
    expect(stackText(n, 2).startsWith(effect + ' → ')).toBe(true)
  }
  expect(group(Up.MoreDroneSlots)).toBe('drones')
})

test('adding the map never steals M from an older custom layout', () => {
  const old = bind(plainSetup(), 'dash', 0, 'KeyM')
  const keys: Partial<typeof old.keys> = old.keys
  delete keys.map
  const next = keptSetup(JSON.stringify({ keys }))
  expect(next.keys.map[0]).toBeUndefined()
  expect(next.keys.dash[0]).toBe('KeyM')
  expect(keptSetup(null).keys.map[0]).toBe('KeyM')
})
