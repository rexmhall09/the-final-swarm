import { expect, test } from 'bun:test'
import { Debris } from './impact'
import { bake } from './pools'
import { halls } from '../world/facility'
import { ship } from '../world/ship'
import { island } from '../world/island'
import { V, PI } from '../game/math'
import { Run } from '../game/session'
import { moor } from '../game/surface'

test("a shot into the moor's own things strikes what they are made of", () => {
  const g = new Run(moor(), 4)
  g.foes = []
  const debris = new Debris(false) as unknown as { stuff(g: Run, p: V): string }
  const made: Record<string, string> = {
    stake: 'metal',
    boat: 'wood',
    hulk: 'metal',
    turf: 'earth',
    bones: 'stone',
  }
  const seen = new Set<string>()
  for (const o of g.map.props) {
    if (!(o.kind in made)) continue
    const p = new V(
      o.p.x,
      Math.max(o.p.y + o.h * 0.6, g.map.ground(o.p.x, o.p.z) + 0.5, g.map.water(o.p.x, o.p.z) + 0.5),
      o.p.z,
    )
    expect(`${o.kind}: ${debris.stuff(g, p)}`).toBe(`${o.kind}: ${made[o.kind]}`)
    seen.add(o.kind)
  }
  expect([...seen].sort()).toEqual(Object.keys(made).sort())
})

// A run standing still at a point, and what the boots there throw up: kinds and colours of every piece alive.
const PUFF = 0,
  SPARK = 2,
  DROP = 5,
  RIPPLE = 6
type Piece = { on: boolean; kind: number; a: number; c: number; p: V; v: V }
function boots(map: Run['map'], at: V, rain: number, act: (g: Run, watch: () => void) => void) {
  const g = new Run(map, 4),
    debris = new Debris(false)
  debris.plan = bake(map)
  g.p.copy(at)
  g.grounded = true
  g.pose = 1
  g.velocity.set(0, 0, 0)
  const watch = () => debris.motion(g, false, rain)
  watch()
  debris.clear()
  act(g, watch)
  const all = (debris as unknown as { bits: Piece[] }).bits.filter((b) => b.on)
  return { all, of: (kind: number) => all.filter((b) => b.kind === kind) }
}
const step = (g: Run, watch: () => void) => {
  g.run = 1
  g.stride += PI
  watch()
}
const land = (g: Run, watch: () => void) => {
  g.grounded = false
  watch()
  g.grounded = true
  g.landing = 0.8
  watch()
}
const jump = (g: Run, watch: () => void) => {
  g.run = 1
  g.grounded = false
  g.velocity.y = 8
  g.p.y += 0.4
  watch()
}
const dash = (g: Run, watch: () => void) => {
  g.dash = 0.224
  g.dodgeDir.set(1, 0, 0)
  watch()
}
const acts = { step, land, jump, dash }
const brown = (b: Piece) => ((b.c >> 16) & 255) > (b.c & 255) + 15
const land3 = { moor: moor(), island: island() }
// Off the trail on the moor, so no puddle is under foot.
const heath = land3.moor.at(0, 330)

test('boots raise dust in fair weather and none in a downpour', () => {
  for (const [name, act] of Object.entries(acts)) {
    const fair = boots(land3.moor, heath, 0, act)
    expect(fair.of(PUFF).filter(brown).length, name).toBeGreaterThan(0)
    expect(fair.of(DROP).length + fair.of(RIPPLE).length + fair.of(SPARK).length, name).toBe(0)
    const wet = boots(land3.moor, heath, 1, act)
    expect(wet.all.filter(brown).length, name).toBe(0)
    expect(wet.all.length, name).toBeGreaterThan(0)
    // the spray is lower and fainter than the dust it replaces
    for (const b of wet.of(PUFF)) {
      expect(b.a, name).toBeLessThan(0.25)
      expect(b.v.y, name).toBeLessThan(0.2)
    }
  }
})

test('boots splash at the top of the water they wade in, and under a jetty the water is out of reach', () => {
  const m = land3.moor,
    [x, s, , , level] = m.pools[0]
  for (const [name, act] of Object.entries(acts)) {
    const wading = boots(m, new V(x, m.ground(x, -s), -s), 0, act)
    expect(wading.of(DROP).length, name).toBeGreaterThan(1)
    expect(wading.of(RIPPLE).length, name).toBe(1)
    for (const b of wading.all) expect(b.p.y, name).toBeGreaterThan(level)
    expect(wading.all.some(brown), name).toBe(false)
  }
  // The broken causeway stands over the sea: stone, and dry in the dry.
  const causeway = boots(land3.island, new V(0, 0, -60), 0, land)
  expect(causeway.of(DROP).length + causeway.of(RIPPLE).length).toBe(0)
  expect(causeway.of(PUFF).length).toBeGreaterThan(0)
})

test('indoors a dash strikes sparks along dry plate, splashes in a puddle and only breathes on the polished ship', () => {
  const m = halls(),
    dry = m.start.clone()
  expect(boots(m, dry, 0, step).all).toHaveLength(0)
  const struck = boots(m, dry, 0, dash)
  expect(struck.of(SPARK)).toHaveLength(4)
  expect(struck.all).toHaveLength(4)
  for (const b of struck.all) {
    expect(b.v.x).toBeLessThan(0)
    // up and down again no higher than a boot
    expect(b.v.y ** 2 / 20).toBeLessThan(0.1)
  }
  const pool = new V(-32.5, 0, 56)
  const wet = boots(m, pool, 0, dash)
  expect(wet.of(SPARK)).toHaveLength(0)
  expect(wet.of(DROP).length).toBeGreaterThan(2)
  expect(wet.of(RIPPLE)).toHaveLength(1)
  const s = ship(),
    polished = boots(s, s.start, 0, dash)
  expect(polished.of(SPARK)).toHaveLength(0)
  expect(polished.of(PUFF)).toHaveLength(2)
})

test('the pool of pieces is fixed, however long the run through the rain', () => {
  const debris = new Debris(true),
    g = new Run(land3.moor, 4),
    bits = (debris as unknown as { bits: Piece[] }).bits,
    pieces = [...bits]
  g.p.copy(heath)
  g.pose = g.run = 1
  for (let i = 0; i < 200; i++) {
    g.stride += PI
    debris.motion(g, false, 1)
  }
  expect(bits).toHaveLength(56)
  expect(bits.every((b, i) => b === pieces[i])).toBe(true)
})
