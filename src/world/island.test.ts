import { expect, test } from 'bun:test'
import { island } from './island'
import { GROUND, Run } from '../game/session'

// The island is laid out by hand. These hold it to what it was drawn for: a way on that can be walked, stairs
// that are level across, buildings and wrecks on level floors, nothing standing on the way, supplies one at a
// time, a guardian's ground that is land, pools that hold their water and ledges a Lift can reach.
const m = island()
const ground = (x: number, s: number) => m.ground(x, -s)

test('the way on climbs gently everywhere off the stairs, and the stair treads rise a step at a time', () => {
  for (let d = m.route(0, -152).along; d < m.length - 2; d += 1) {
    const a = m.along(d),
      b = m.along(d + 2)
    expect(Math.abs(b.y - a.y) / 2).toBeLessThan(0.3)
  }
  const treads = m.props.filter((p) => p.kind === 'steps')
  expect(treads.length).toBe(112)
  for (let i = 1; i < treads.length; i++) {
    const a = treads[i - 1],
      b = treads[i]
    if (Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z) > 1.5) continue
    expect(Math.abs(a.p.y - b.p.y)).toBeLessThan(0.26)
  }
  // Each tread is cut level across its width.
  for (const p of treads) {
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw)
    for (const k of [-1, 1]) {
      const x = p.p.x + k * 2.52 * c,
        z = p.p.z + k * 2.52 * s
      expect(Math.abs(m.ground(x, z) + 0.159 - (p.p.y + p.h))).toBeLessThan(0.05)
    }
  }
})

test('huts, wrecks and fallen masts stand on level floors', () => {
  for (const p of m.props) {
    if (p.kind === 'hut') {
      const r = p.w / 2
      for (let a = 0; a < 16; a++) {
        const y = m.ground(p.p.x + r * Math.cos((a * Math.PI) / 8), p.p.z + r * Math.sin((a * Math.PI) / 8))
        expect(Math.abs(y - p.p.y)).toBeLessThan(0.35)
      }
    }
    if (p.kind === 'crash' || p.kind === 'mast') {
      const c = Math.cos(p.yaw),
        s = Math.sin(p.yaw)
      for (let i = -1; i <= 1; i += 0.5)
        for (let j = -1; j <= 1; j += 0.5) {
          const u = (i * p.w) / 2,
            v = (j * p.d) / 2
          const y = m.ground(p.p.x + u * c - v * s, p.p.z + u * s + v * c)
          expect(Math.abs(y - p.p.y)).toBeLessThan(0.3)
        }
    }
  }
})

test('nothing solid stands on the way: the stairs, gateways and gates are the only things it passes through', () => {
  for (const p of m.props) {
    if (!['hut', 'crash', 'mast', 'rock', 'dyke', 'cairn', 'stones', 'fence'].includes(p.kind)) continue
    const r = m.route(p.p.x, p.p.z)
    expect(r.dist - Math.max(p.w, p.d) / 2).toBeGreaterThan(2.5)
  }
})

test('supplies are found one at a time, at least six metres apart', () => {
  expect(m.stock.length).toBeGreaterThanOrEqual(25)
  expect(m.stock.length).toBeLessThanOrEqual(62)
  for (const [x, s, kind] of m.stock) {
    expect(['Upgrade', 'Repair', 'Build', 'Scrap', 'Cell', 'Tune', 'Slot', 'Alarm']).toContain(kind)
    expect(ground(x, s)).toBeGreaterThan(-4)
  }
  for (let i = 0; i < m.stock.length; i++)
    for (let j = i + 1; j < m.stock.length; j++)
      expect(Math.hypot(m.stock[i][0] - m.stock[j][0], m.stock[i][1] - m.stock[j][1])).toBeGreaterThanOrEqual(6)
  // The first stretch of the causeway is clear.
  expect(m.stock.every(([, s]) => s > 40 || s < -20)).toBe(true)
})

test("the guardian's ground is land all the way round, and the way reaches it", () => {
  let land = 0
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI * 2) / 72
    if (m.ground(m.boss.x + Math.cos(a) * GROUND, m.boss.z + Math.sin(a) * GROUND) > -4.5) land++
  }
  expect(land).toBe(72)
  expect(m.route(m.boss.x, m.boss.z).dist).toBeLessThan(1)
  expect(m.goal.distanceTo(m.boss)).toBeLessThan(GROUND)
})

test('each pool holds water over most of its bed, its edge is buried in the bank, and the sea stacks stand in deep water', () => {
  for (const [x, s, rx, rz, y] of m.pools) {
    expect(ground(x, s)).toBeLessThan(y - 0.3)
    // The water is drawn out to 1.04 of its radii: there it must meet the bank, not hang over lower ground.
    for (let i = 0; i < 64; i++) {
      const a = (i * Math.PI) / 32
      expect(ground(x + Math.cos(a) * rx * 1.04, s + Math.sin(a) * rz * 1.04)).toBeGreaterThanOrEqual(y)
    }
    let wet = 0,
      n = 0
    for (let u = -1; u <= 1; u += 0.1)
      for (let v = -1; v <= 1; v += 0.1) {
        if (u * u + v * v > 1) continue
        n++
        if (ground(x + u * rx, s + v * rz) < y - 0.05) wet++
      }
    expect(wet / n).toBeGreaterThan(0.4)
  }
  for (const p of m.props.filter((q) => q.kind === 'skerry')) expect(m.ground(p.p.x, p.p.z)).toBeLessThan(-12)
})

test('each Lift ledge holds a supply above a face a Lift can rise up and that is too steep to walk straight up', () => {
  // [supply x, north, the ledge's lip x, north, the floor below the lip x, north]: the floor is where a Lift
  // takes off.
  for (const [x, s, lx, ls, fx, fs] of [
    [-46, 160, -46, 162, -46, 166],
    [-78, 224, -78, 226, -78, 230],
    [-110, 284, -108, 284, -104, 284],
  ]) {
    const here = ground(x, s),
      lip = ground(lx, ls),
      floor = ground(fx, fs)
    expect(m.stock.some(([u, v]) => u === x && v === s)).toBe(true)
    expect(Math.abs(lip - here)).toBeLessThan(0.1)
    expect(here - floor).toBeGreaterThan(4)
    expect(here - floor).toBeLessThan(6.9)
    // Straight up the face from the floor is too steep to walk.
    expect((lip - floor) / Math.hypot(lx - fx, ls - fs)).toBeGreaterThan(1.04)
  }
})

test('the sea monster’s spoils come down on the deck nearest where it died', () => {
  const g = new Run(island(), 5)
  for (const north of [30, 71, 130]) {
    g.stock.length = 0
    const e = g.spawn('Sea', g.map.at(11, north))
    e.p.y = -1.8
    e.life = 1
    g.hit(e, 999, e.p)
    expect(g.stock.length).toBeGreaterThan(0)
    for (const d of g.stock) {
      expect(Math.abs(d.p.x)).toBeLessThan(5)
      expect(Math.abs(-d.p.z - north)).toBeLessThan(6)
    }
  }
})
