import { expect, test } from 'bun:test'
import { pieces, toneOf } from './cottages'

const area = (ps: { x0: number; x1: number; y0: number; y1: number }[]) =>
  ps.reduce((s, p) => s + (p.x1 - p.x0) * (p.y1 - p.y0), 0)

test('a wall with no openings is one piece', () => {
  expect(pieces(6, 2.6, [])).toEqual([{ x0: -3, x1: 3, y0: 0, y1: 2.6 }])
})

test('cutting a window leaves the wall around it and takes exactly its area away', () => {
  const win = { x0: -1, x1: 0, y0: 0.9, y1: 1.9 }
  const ps = pieces(6, 2.6, [win])
  expect(area(ps)).toBeCloseTo(6 * 2.6 - 1, 5)
  // nothing that is left overlaps the opening
  for (const p of ps) {
    const overlaps = p.x0 < win.x1 - 1e-6 && p.x1 > win.x0 + 1e-6 && p.y0 < win.y1 - 1e-6 && p.y1 > win.y0 + 1e-6
    expect(overlaps).toBe(false)
  }
})

test('a door that reaches the floor leaves no piece under it', () => {
  const door = { x0: -0.5, x1: 0.5, y0: 0, y1: 2 }
  const ps = pieces(4, 2.6, [door])
  expect(area(ps)).toBeCloseTo(4 * 2.6 - 2, 5)
})

test('a tone is never negative, so every palette lookup finds a colour', () => {
  const palette = [0x585959, 0x72726a, 0x66635d, 0x7f786d, 0x858777, 0x45494c, 0x525858]
  for (const seed of [0, 1, 2, 5, 9])
    for (const k of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const t = toneOf(seed + k + i)
        expect(t).toBeGreaterThanOrEqual(0)
        expect(palette[(i * 2 + 1 + t) % 7]).toBeDefined()
      }
})
