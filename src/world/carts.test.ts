import { expect, test } from 'bun:test'
import { island } from './island'
import { apart, piece } from '../render/loose'
import type { Landscape, Prop } from '../ui/map'
import { Brush } from '../render/paint'
import { ruins } from './ruins'
import { moor, village } from '../game/surface'

type Piece = ReturnType<typeof piece>
const places = [
  ['village', village()],
  ['moor', moor()],
  ['island', island()],
] as const
const carts = places.flatMap(([place, m]) =>
  m.props.filter((p) => p.kind === 'cart').map((p) => ({ name: `${place} ${p.p.x}, ${-p.p.z}`, m, p })),
)

const drawn = (m: Landscape, p: Prop, near = true) => {
  const all: Piece[] = []
  ruins(m, p, new Brush((form, matrix, color) => all.push(piece(form, matrix, color))), near)
  return all
}
/** How far the lowest and highest corners of a part stand over the ground straight under each. */
const over = (m: Landscape, parts: Piece[]) => {
  const h = parts.flatMap((q) => q.pts.map((v) => v.y - m.ground(v.x, v.z)))
  return [Math.min(...h), Math.max(...h)]
}
/** The wheel still on and the one that came off, which lies further from the middle of the cart. */
const wheels = (p: Prop, all: Piece[]) => {
  const off = (q: Piece) => Math.hypot((q.lo.x + q.hi.x) / 2 - p.p.x, (q.lo.z + q.hi.z) / 2 - p.p.z)
  return all.filter((q) => q.form === 'ring').sort((a, b) => off(a) - off(b))
}

test('every cart stands on its wheel and its shafts, with its bed clear of the ground', () => {
  const issues: string[] = []
  for (const { name, m, p } of carts) {
    // The moor's drowned cart is let down into the bed of its pool.
    const sunk = m.ground(p.p.x, p.p.z) - p.p.y,
      all = drawn(m, p),
      [on] = wheels(p, all)
    const foot = over(m, [on])[0] + sunk
    if (Math.abs(foot) > 0.1) issues.push(`${name}: the wheel is ${foot.toFixed(2)} m off the ground`)
    // The bed is the first part drawn. None of it, nor of what it carries, may run into a bank.
    const bed = over(m, [all[0]])[0] + sunk
    if (bed < 0.03) issues.push(`${name}: the bed is ${(-bed).toFixed(2)} m into the ground`)
    const shafts = all.filter((q) => q.form === 'cylinder' && q.color === all[0].color)
    if (shafts.length !== 2) issues.push(`${name}: ${shafts.length} shafts`)
    for (const s of shafts) {
      const tip = over(m, [s])[0] + sunk
      if (tip < -0.25 || tip > 0.2) issues.push(`${name}: a shaft ends ${tip.toFixed(2)} m off the ground`)
    }
    // The piles of stones under the side with no wheel go from in the ground up to the bed.
    const piles = all.slice(all.lastIndexOf(wheels(p, all)[1]) - 4).slice(0, 4)
    for (const i of [0, 2]) {
      if (over(m, [piles[i]])[0] > 0) issues.push(`${name}: a pile of stones is off the ground`)
      if (apart(piles[i], piles[i + 1], 0.001) > 0.01 || apart(piles[i + 1], all[0], 0.001) > 0.02)
        issues.push(`${name}: a pile of stones does not reach the bed`)
    }
  }
  expect(carts.length).toBeGreaterThan(14)
  expect(issues).toEqual([])
})

test('the wheel that came off lies flat on the ground beside its cart, level enough to have stayed there', () => {
  const issues: string[] = []
  for (const { name, m, p } of carts) {
    const [, loose] = wheels(p, drawn(m, p)),
      [low, high] = over(m, [loose])
    if (low < -0.08 || low > 0.1 || high > 0.35)
      issues.push(`${name}: from ${low.toFixed(2)} to ${high.toFixed(2)} m over the ground`)
    if (loose.hi.y - loose.lo.y > 0.6) issues.push(`${name}: it lies on a slope`)
    if (Math.abs((loose.hi.y + loose.lo.y) / 2 - p.p.y) > 0.6) issues.push(`${name}: it is not on the cart's level`)
  }
  expect(issues).toEqual([])
})

test('a cart has both its wheels and its tarpaulin from far off, where they were', () => {
  for (const { m, p } of carts) {
    const near = drawn(m, p),
      far = drawn(m, p, false)
    for (const q of far)
      expect(
        near.some(
          (n) =>
            n.form === q.form && n.color === q.color && n.lo.distanceTo(q.lo) < 1e-6 && n.hi.distanceTo(q.hi) < 1e-6,
        ),
      ).toBe(true)
    expect(far.filter((q) => q.form === 'ring').length).toBe(2)
    expect(far.some((q) => q.color === 0x4b5a63)).toBe(true)
  }
})

test('the harbour’s cart and boat stand wholly on the shelf, clear of each other and of the walk to the landing stage', () => {
  const m = places[0][1],
    cart = m.props.find((p) => p.kind === 'cart' && -p.p.z < -15)!,
    boat = m.props.find((p) => p.kind === 'boat')!
  const spots = (p: Prop, grow = 0) => {
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw),
      out: [number, number][] = []
    for (let a = -1; a <= 1; a += 0.25)
      for (let b = -1; b <= 1; b += 0.125) {
        const u = a * (p.w / 2 + grow),
          v = b * (p.d / 2 + grow)
        out.push([p.p.x + u * c - v * s, p.p.z + u * s + v * c])
      }
    return out
  }
  for (const p of [cart, boat])
    for (const [x, z] of spots(p)) expect(Math.abs(m.ground(x, z) - p.p.y)).toBeLessThan(0.45)
  // Straight down the slip and out to the stage, wide enough for the scavenger.
  const way = [
    [28, -17],
    [30.5, -25],
    [34, -29],
    [38, -29],
  ]
  const solids = [...spots(cart), ...spots(boat)]
  for (let i = 1; i < way.length; i++)
    for (let t = 0; t <= 1; t += 0.05) {
      const x = way[i - 1][0] + (way[i][0] - way[i - 1][0]) * t,
        z = -(way[i - 1][1] + (way[i][1] - way[i - 1][1]) * t)
      for (const [a, b] of solids) expect(Math.hypot(a - x, b - z)).toBeGreaterThan(0.9)
    }
  for (const [a, b] of spots(cart, 0.1))
    for (const [x, z] of spots(boat, 0.1)) expect(Math.hypot(a - x, b - z)).toBeGreaterThan(0.2)
})
