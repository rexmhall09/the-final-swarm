import { expect, test } from 'bun:test'
import { Landscape } from '../ui/map'
import { V, bearing, distance } from './math'
import { type Enemy, Run, idle } from './session'
import { halls } from '../world/facility'
import { moor } from './surface'
import { tick } from './tick'
import { awake, regular } from './encounters'
import { course } from './nav'

function box() {
  const m = new Landscape(
    3,
    [
      [0, 0, 0, 21],
      [0, 70, 0, 33],
      [0, 126, 0, 24],
    ],
    [0, 98],
  )
  m.room(0, 55, 100, 177)
  const g = new Run(m.finish(), 36)
  g.camps = []
  g.wave = 1e9
  return g
}
// Run the whole game with the scavenger standing still at the origin until the walker is on them or
// in sight of them, and say how long it took. The walker is never inside cover or over a gap on the way.
function chase(g: Run, e: Enemy, secs: number, near: (g: Run, e: Enemy) => boolean) {
  e.alert = true
  for (let k = 0; k < 60 * secs; k++) {
    g.hp = 1e9
    tick(g, idle())
    g.p.set(0, g.p.y, 0)
    for (const b of g.map.blocks) expect(g.map.inside(b, e.p.x, e.p.z)).toBe(false)
    expect(g.map.ground(e.p.x, e.p.z)).toBeGreaterThan(-4.9)
    if (near(g, e)) return k / 60
  }
  return Infinity
}
const close = (g: Run, e: Enemy) => distance(e.p, g.p) < 3.2 || e.action !== 'none'
const seen = (g: Run, e: Enemy) => g.map.trace(e.p, g.chest) > 0.98

test('a walker shut in a U of cover comes out of the open end and round to the scavenger', () => {
  for (const [kind, near] of [
    ['Crawler', close],
    ['Soldier', seen],
    ['Guard', seen],
    ['Golem', close],
  ] as const) {
    const g = box()
    // The U's closed end faces the scavenger, 12 m north of them; it opens away from them.
    g.map.block(0, 12, 14, 3, 0.6, 0, 0)
    g.map.block(-7, 19, 0.6, 3, 14, 0, 0)
    g.map.block(7, 19, 0.6, 3, 14, 0, 0)
    const e = g.spawn(kind, new V(0, 0, -17))
    expect(chase(g, e, 30, near)).toBeLessThan(15)
  }
})

test('a walker goes round a chasm to the scavenger and never steps over the edge', () => {
  for (const kind of ['Crawler', 'Golem'] as const) {
    const g = box()
    // A trench 34 m across lies between them, with floor round both ends.
    g.map.holes.push(g.map.rect(0, 8, 34, 1, 5, 0, -59))
    const e = g.spawn(kind, new V(3, 0, -16))
    expect(chase(g, e, 30, close)).toBeLessThan(14)
  }
})

test('a walker with an open line to the scavenger still charges straight at them', () => {
  const g = box()
  g.map.block(9, 8, 0.6, 3, 8, 0, 0)
  const e = g.spawn('Crawler', new V(0, 0, -16))
  e.alert = true
  for (let k = 0; k < 30; k++) {
    awake(g, e, 1 / 60)
    const a = bearing(e.p, g.p)
    expect(course(g, e, a)).toBe(a)
  }
})

// Two of the places on the real maps where a walker used to stand at cover for good: a guard behind the
// server racks in the halls, and a peat stalker behind the open end of the march dyke on the moor.
test('walkers on the real maps find their way round racks and walls to a scavenger standing still', () => {
  for (const [map, kind, from, to] of [
    [halls, 'Guard', [-14, -54.1], [-4.4, -51.5]],
    [moor, 'Peat', [6, -347], [10, -330]],
  ] as const) {
    const m = map()
    const g = new Run(m, 5)
    g.area = m.area
    g.p.set(to[0], m.ground(to[0], to[1]), to[1])
    const e = g.spawn(kind, new V(from[0], m.ground(from[0], from[1]), from[1]))
    e.alert = true
    e.hidden = false
    let t = 0
    for (; t < 30 && !close(g, e); t += 1 / 60) {
      g.t += 1 / 60
      g.hp = 1e9
      g.projectiles.length = 0
      if (awake(g, e, 1 / 60)) regular(g, e, 1 / 60)
    }
    expect(t).toBeLessThan(12)
  }
})
