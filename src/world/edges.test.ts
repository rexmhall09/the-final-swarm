import { expect, test } from 'bun:test'
import { bots } from '../game/catalog'
import { chamber } from './chamber'
import { halls } from './facility'
import { island } from './island'
import type { Landscape } from '../ui/map'
import { distance, hypot, V } from '../game/math'
import { idle, Run } from '../game/session'
import { ship } from './ship'
import { moor, village } from '../game/surface'
import { tick } from '../game/tick'

const makers: (() => Landscape)[] = [village, moor, island, halls, chamber, ship]
const R = 0.43,
  H = 1.92
const at = (v: V) => `(${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)})`

test('going on to the next place, every drone comes along by the scavenger, after nothing it was out after', () => {
  const g = new Run(moor(), 6)
  for (const name of ['Salvage', 'Salvage', 'Gunner', 'Harpoon']) g.companion(bots.indexOf(name), g.chest)
  // Out after scrap and an enemy of the place being left.
  g.drop(g.p.clone().setX(g.p.x + 9), 'Scrap')
  const scrap = g.stock[g.stock.length - 1]
  for (const d of g.fleet) {
    d.fetch = scrap
    d.fetching = 2
    d.left = scrap
    d.target = g.foes[0]
  }
  g.enter(island())
  for (const d of g.fleet) {
    expect(distance(d.p, g.p)).toBeLessThan(4)
    expect(d.target).toBeUndefined()
    expect(d.fetch).toBeUndefined()
    expect(d.left).toBeUndefined()
    expect(d.fetching ?? 0).toBe(0)
  }
})

// Off every edge of every place: walked off the way to either side, again and again, the scavenger is put back on
// open ground, never left under it, inside a solid or falling for good.
test('walking off the way anywhere, on any map, always ends back on sound ground', () => {
  const bad: string[] = []
  let falls = 0
  for (const make of makers) {
    const g = new Run(make(), 17)
    g.foes = []
    g.camps.length = 0
    g.wave = 1e9
    const m = g.map
    for (let k = 1; k < 12; k++)
      for (const side of [-1, 1]) {
        const q = m.along((m.length * k) / 12)
        g.p.set(q.x, m.resolve(q.clone(), R, H, 0.33), q.z)
        g.velocity.setScalar(0)
        g.grounded = true
        g.held = undefined
        g.hp = g.maxHP
        const yaw = m.route(q.x, q.z).yaw + (side * Math.PI) / 2
        let air = 0
        for (let t = 0; t < 60 * 6 && g.active; t++) {
          // Pressed again after each fall, so the walk goes on over the edge, as a player who means it would.
          g.held = undefined
          g.immune = 1
          g.hp = g.maxHP
          tick(g, { ...idle(yaw), forward: 1, sprint: true, jump: t % 90 === 0 })
          const fell = g.sounds.some((c) => c.kind === 'fall')
          if (fell) falls++
          g.sounds.length = g.bursts.length = 0
          air = g.grounded ? 0 : air + 1
          const where = `area ${m.area} at ${at(g.p)}`
          const q = g.p.clone()
          m.resolve(q, R, H, 0.33)
          if (!Number.isFinite(g.p.x + g.p.y + g.p.z)) bad.push(`${where}: not a number`)
          else if (g.p.y < m.ground(g.p.x, g.p.z) - 0.08)
            bad.push(
              `${where}: under the ground by ${(m.ground(g.p.x, g.p.z) - g.p.y).toFixed(2)}, grounded ${g.grounded}, vy ${g.velocity.y.toFixed(2)}`,
            )
          else if (air > 60 * 4) bad.push(`${where}: falling for four seconds`)
          else if (fell && (hypot(q.x - g.p.x, q.z - g.p.z) > 0.05 || m.ground(g.p.x, g.p.z) < -4.8 || !g.grounded))
            bad.push(`${where}: put back somewhere unsound`)
          if (bad.length > 20) break
        }
      }
  }
  expect([...new Set(bad)].slice(0, 20)).toEqual([])
  // It did go over edges, on more than one map.
  expect(falls).toBeGreaterThan(10)
}, 240000)
