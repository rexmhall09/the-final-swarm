import { expect, test } from 'bun:test'
import { Bot } from './ids'
import { chamber } from '../world/chamber'
import { halls } from '../world/facility'
import { hold } from './arena'
import { island } from '../world/island'
import type { Landscape } from '../ui/map'
import { V, bearing, hypot } from './math'
import { Run, idle } from './session'
import { ship } from '../world/ship'
import { tick } from './tick'

// Whether there is room to stand at a point on the floor.
function room(m: Landscape, x: number, z: number) {
  const q = new V(x, m.ground(x, z), z)
  m.resolve(q, 0.43, 1.92, 0.33)
  return hypot(q.x - x, q.z - z) < 0.02
}
// Whether something lying at a point can be picked up by someone standing near it on the floor.
function taken(m: Landscape, p: V) {
  for (let i = 0; i < 32; i++)
    for (let r = 0; r < 3; r += 0.4) {
      const x = p.x + Math.cos((i * Math.PI) / 16) * r,
        z = p.z + Math.sin((i * Math.PI) / 16) * r,
        y = m.ground(x, z)
      if (y > -5 && room(m, x, z) && m.trace(new V(x, y + 1.04, z), p) > 0.94) return true
    }
  return false
}

test('what a hunter or a harvester leaves behind never lies inside something solid', () => {
  for (const make of [island, halls, ship]) {
    const g = new Run(make(), 5),
      m = g.map
    let found = 0
    g.camps = []
    for (let i = 0; i < 160; i++) {
      const c = m.along(((i * 0.618) % 1) * m.length),
        p = new V(c.x + (((i * 0.755) % 1) - 0.5) * 40, 0, c.z + (((i * 0.57) % 1) - 0.5) * 40)
      p.y = m.ground(p.x, p.z)
      if (p.y < -4) continue
      g.stock = []
      g.foes = []
      g.rnd = () => 0.1
      g.hit(g.spawn('Hunter', p), 1e6, p)
      const shell = g.stock.find((l) => l.kind === 'Hack')!
      expect(taken(m, shell.p)).toBe(true)
      found++
    }
    expect(found).toBeGreaterThan(60)
  }
  // The crate for freeing all the land, when the harvester by the fallen mast is the last of them.
  const g = new Run(island(), 5),
    last = g.map.camps.find((c) => c[2] === 'Harvester' && c[0] === 76)!
  g.camps = []
  for (const r of g.rigs) r.freed = hypot(r.x - last[0], r.z + last[1]) < 1 ? -1 : 1
  g.stock = []
  const e = g.spawn('Harvester', g.map.at(last[0], last[1]))
  g.hit(e, 1e6, g.p)
  expect(taken(g.map, g.stock.find((l) => l.kind === 'Upgrade' && l.placed)!.p)).toBe(true)
})

test('nobody in a camp starts inside a rack, or a false crate inside the cargo', () => {
  const inside = (g: Run) =>
    g.foes.filter((e) => g.map.blocks.some((b) => b.bottom < e.p.y && b.top > e.p.y && g.map.inside(b, e.p.x, e.p.z)))
  for (const [make, x, s, kind] of [
    [halls, 90.5, 72, 'Hunter'],
    [island, -9, 468, 'Crate'],
  ] as const) {
    const g = new Run(make(), 7)
    g.camps = g.camps.filter((c) => c[2] === kind && hypot(c[0] - x, c[1] - s) < 8)
    const many = g.camps.reduce((n, c) => n + (c[3] ?? 1), 0)
    g.foes = []
    g.p.set(x, g.map.ground(x, -s) + 0.4, -s)
    g.wave = 1e9
    tick(g, idle())
    expect(g.foes.length).toBe(many)
    expect(inside(g)).toEqual([])
  }
})

test("no gap between the assembly's shelves is closed on every side", () => {
  const m = chamber(),
    step = 0.25,
    // The finishing floor, a quarter of a metre at a time.
    [w, d] = [352, 320],
    at = (i: number, j: number): [number, number] => [-44 + i * step, -112 - j * step],
    open = new Uint8Array(w * d),
    seen = new Uint8Array(w * d)
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) open[i * d + j] = room(m, ...at(i, j)) ? 1 : 0
  const start = m.along(m.route(0, -114).along),
    queue = [Math.round((start.x + 44) / step) * d + Math.max(0, Math.round((-112 - start.z) / step))]
  seen[queue[0]] = 1
  for (const k of queue)
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const i = Math.floor(k / d) + a,
        j = (k % d) + b,
        n = i * d + j
      if (i < 0 || j < 0 || i >= w || j >= d || !open[n] || seen[n]) continue
      seen[n] = 1
      queue.push(n)
    }
  const shut: string[] = []
  for (let k = 0; k < open.length; k++) {
    const [x, z] = at(Math.floor(k / d), k % d)
    // Between the shelves, not behind what stands along the walls.
    if (open[k] && !seen[k] && Math.abs(x) < 34 && z > -182) shut.push(`${x}, ${z}`)
  }
  expect(queue.length).toBeGreaterThan(5000)
  expect(shut).toEqual([])
})

test("put back on the ship's ring by a fall while the core is awake, the way round to it stays open", () => {
  // The ring's corners lie further from the core than the middles of its sides.
  for (const from of [606, 672, 732, 804]) {
    const g = new Run(ship(), 5),
      e = g.guardian!
    g.foes = [e]
    g.camps = []
    g.wave = 1e9
    e.alert = true
    g.companion(Bot.Lift, g.p)
    g.p.copy(g.map.along(from))
    g.safe.copy(g.p)
    hold(g, g.p.clone(), 1 / 60)
    const far = () => hypot(g.p.x - e.home.x, g.p.z - e.home.z)
    for (let s = from + 3, k = 0; s < g.map.length && far() > 56 && k < 60 * 90; k++) {
      const to = g.map.along(s)
      if (hypot(to.x - g.p.x, to.z - g.p.z) < 2) {
        s += 3
        continue
      }
      g.foes = [e]
      g.hp = g.maxHP
      g.projectiles.length = g.hazards.length = 0
      tick(g, { ...idle(bearing(g.p, to)), forward: 1, jump: k % 90 === 89 })
    }
    expect(far()).toBeLessThan(57)
  }
})
