import { expect, test } from 'bun:test'
import { halls } from '../world/facility'
import { chamber } from '../world/chamber'
import { ship } from '../world/ship'
import { bake, fixtures } from './pools'

const rooms = [halls(), chamber(), ship()]

test('each indoor room bakes a floor plan of its lamps that fits a phone', () => {
  for (const m of rooms) {
    const p = bake(m)!
    expect(p).toBeDefined()
    expect(p.w).toBeLessThanOrEqual(512)
    expect(p.h).toBeLessThanOrEqual(512)
    expect(p.data.length).toBe(p.w * p.h * 4)
    // Pools and darkness between them: some floor lit, most of it not blown out.
    let floor = 0,
      lit = 0,
      white = 0
    for (let j = 0; j < p.h; j++)
      for (let i = 0; i < p.w; i++) {
        const x = p.x + (i + 0.5) * p.cell,
          z = p.z + (j + 0.5) * p.cell
        if (m.ground(x, z) < -1) continue
        floor++
        const k = (j * p.w + i) * 4,
          v = Math.max(p.data[k], p.data[k + 1], p.data[k + 2])
        if (v > 40) lit++
        if (v > 250) white++
      }
    expect(lit / floor).toBeGreaterThan(0.1)
    expect(lit / floor).toBeLessThan(0.9)
    expect(white / floor).toBeLessThan(0.01)
  }
})

test('the halls hang their lamps over open floor, clear of gantries, columns and growth', () => {
  const m = rooms[0]
  const all = [...fixtures(m).values()].flat()
  expect(all.length).toBeGreaterThan(60)
  for (const l of all) {
    expect(m.ground(l.x, l.z)).toBeGreaterThan(-1)
    expect(l.y).toBeGreaterThan(4)
    for (const p of m.props) {
      if (p.kind !== 'column' && p.kind !== 'vein') continue
      expect(Math.hypot(p.p.x - l.x, p.p.z - l.z)).toBeGreaterThan(p.w / 2)
    }
  }
  // Mostly lit, with some failed, some old amber and some taken by the growth.
  const states = [0, 0, 0, 0]
  for (const l of all) states[l.state]++
  expect(states[0]).toBeGreaterThan(all.length / 2)
  for (const n of states) expect(n).toBeGreaterThan(0)
})
