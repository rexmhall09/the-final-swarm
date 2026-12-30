import { expect, test } from 'bun:test'
import { Matrix4 } from 'three'
import { local } from './bare'
import { island } from './island'
import { apart, loose, piece } from '../render/loose'
import type { Landscape, Prop } from '../ui/map'
import { Brush, Tape } from '../render/paint'
import { ruins } from './ruins'
import { moor, village } from '../game/surface'

type Piece = ReturnType<typeof piece> & { m: Matrix4 }
const places = [
  ['village', village()],
  ['moor', moor()],
  ['island', island()],
] as const
const boats = places.flatMap(([place, m]) =>
  m.props.filter((p) => p.kind === 'boat').map((p) => ({ name: `${place} ${p.p.x}, ${-p.p.z}`, m, p })),
)
const levels = [
  ['near', true],
  ['far', false],
] as const

const drawn = (m: Landscape, p: Prop, near: boolean) => {
  const all: Piece[] = []
  ruins(m, p, new Brush((form, matrix, color) => all.push({ ...piece(form, matrix, color), m: matrix.clone() })), near)
  return all
}
/** Each strake's boards, by how thick they are, with where their middles lie across and along the boat. */
const planks = (p: Prop, all: Piece[]) =>
  all
    .filter((q) => q.form === 'box' && Math.abs(Math.hypot(...q.m.elements.slice(0, 3)) - 0.06) < 1e-6)
    .map((q) => {
      const [u, v] = local(p, q.m.elements[12], q.m.elements[14])
      const reach = q.pts.map((c) => local(p, c.x, c.z)[1])
      return { q, u, v, from: Math.min(...reach), to: Math.max(...reach) }
    })

test('nothing outdoors is drawn with a part that is not a number, near or far', () => {
  const issues: string[] = []
  for (const [place, m] of places)
    for (const p of m.props)
      for (const [level, near] of levels) {
        let parts = 0,
          bad = 0
        ruins(
          m,
          p,
          new Brush((_, matrix) => {
            parts++
            if (!matrix.elements.every(Number.isFinite)) bad++
          }),
          near,
        )
        if (bad) issues.push(`${place} ${p.kind} ${p.p.x}, ${-p.p.z} ${level}: ${bad} of ${parts}`)
      }
  expect(issues).toEqual([])
}, 240000)

test('every corner of a boat is a real place, and so are the bounds it is culled by', () => {
  expect(boats.length).toBe(3)
  for (const { m, p } of boats)
    for (const [, near] of levels) {
      for (const { pts, m: matrix } of drawn(m, p, near)) {
        expect(Math.abs(matrix.determinant())).toBeGreaterThan(1e-7)
        for (const v of pts) expect(v.toArray().every(Number.isFinite)).toBe(true)
      }
      const { bounds } = new Tape((draw) => ruins(m, p, new Brush(draw), near))
      expect([...bounds.min.toArray(), ...bounds.max.toArray()].every(Number.isFinite)).toBe(true)
      expect(bounds.distanceToPoint(p.p)).toBeLessThan(0.1)
      expect(bounds.max.distanceTo(bounds.min)).toBeLessThan(12)
    }
})

test('a boat is planked down both sides from stem to stern, near and far, but for the hole in the side turned up', () => {
  for (const { name, m, p } of boats)
    for (const [level, near] of levels) {
      const all = planks(p, drawn(m, p, near)),
        f = p.d / 2
      for (const side of [-1, 1])
        for (const end of [-1, 1])
          expect(`${name} ${level} ${all.filter((q) => q.u * side > 0 && q.v * end > 0).length > 12}`).toBe(
            `${name} ${level} true`,
          )
      // How many strakes there are at each station down a side: four, or the two under the hole.
      const at = (side: number, v: number) => all.filter((q) => q.u * side > 0 && q.from <= v && q.to >= v).length
      const stations = Array.from({ length: 19 }, (_, i) => (-0.9 + i * 0.1) * f)
      const holed = [-1, 1].filter((side) => stations.some((v) => at(side, v) < 4))
      expect(holed.length).toBe(1)
      for (const v of stations) {
        expect(at(-holed[0], v)).toBeGreaterThanOrEqual(4)
        expect(at(holed[0], v)).toBeGreaterThanOrEqual(v < 0 || v > f * 0.75 ? 4 : 2)
      }
      // Both ends close on their posts.
      expect(Math.min(...all.map((q) => q.from))).toBeLessThan(-0.93 * f)
      expect(Math.max(...all.map((q) => q.to))).toBeGreaterThan(0.93 * f)
    }
})

test('a boat is all in one piece, its stone, its rope and its ring with it', () => {
  for (const { name, m, p } of boats)
    for (const [level, near] of levels) {
      const all = drawn(m, p, near)
      let worst = 0
      for (const group of loose(all)) {
        let gap = Infinity
        for (const a of group) for (const b of all) if (!group.includes(b)) gap = Math.min(gap, apart(a, b, 0.001))
        worst = Math.max(worst, gap)
      }
      expect(`${name} ${level} ${worst < 0.03}`).toBe(`${name} ${level} true`)
    }
}, 240000)

test('a boat lies on its keel and its stone, with its sides clear of the ground', () => {
  for (const { name, m, p } of boats) {
    const all = drawn(m, p, true),
      over = (q: Piece) => q.pts.map((v) => v.y - m.ground(v.x, v.z)),
      keel = all[0]
    // Both ends of the keel, and the lowest of it all told.
    for (const end of [-1, 1]) {
      const h = Math.min(
        ...keel.pts.filter((v) => local(p, v.x, v.z)[1] * end > 0).map((v) => v.y - m.ground(v.x, v.z)),
      )
      expect(`${name} ${h > -0.15 && h < 0.08}`).toBe(`${name} true`)
    }
    const stones = all.filter((q) => q.form === 'orb')
    expect(stones.length).toBe(1)
    const h = over(stones[0])
    expect(Math.min(...h)).toBeLessThan(0)
    expect(Math.max(...h)).toBeGreaterThan(0.1)
    expect(Math.min(...planks(p, all).map(({ q }) => apart(q, stones[0], 0.001)))).toBeLessThan(0.02)
    for (const { q } of planks(p, all)) expect(Math.min(...over(q))).toBeGreaterThan(-0.06)
    // It leans, and no further than its box.
    const top = Math.max(...planks(p, all).map(({ q }) => q.hi.y)) - p.p.y
    expect(top).toBeGreaterThan(p.h * 0.9)
    expect(top).toBeLessThan(p.h * 1.5)
  }
})

test('a boat far off is the same boat with its small things left out', () => {
  for (const { m, p } of boats) {
    const near = drawn(m, p, true),
      far = drawn(m, p, false)
    expect(near.length).toBeGreaterThan(far.length)
    for (const q of far)
      expect(
        near.some(
          (n) =>
            n.form === q.form &&
            n.color === q.color &&
            n.m.elements.every((e, i) => Math.abs(e - q.m.elements[i]) < 1e-6),
        ),
      ).toBe(true)
  }
})

test('the trawler’s winch stands on its deck, and a stag’s antlers on its skull', () => {
  for (const kind of ['trawler', 'bones'])
    for (const [, m] of places)
      for (const p of m.props.filter((q) => q.kind === kind)) {
        const all = drawn(m, p, true)
        const rods = all.filter((q) => q.form === 'cylinder')
        for (const group of loose(all)) {
          if (!group.some((q) => rods.some((r) => r === q))) continue
          const ground = Math.min(...group.flatMap((q) => q.pts.map((v) => v.y - m.ground(v.x, v.z))))
          let gap = Infinity
          for (const a of group) for (const b of all) if (!group.includes(b)) gap = Math.min(gap, apart(a, b, 0.001))
          expect(`${kind} ${Math.min(gap, Math.max(0, ground)) < 0.05}`).toBe(`${kind} true`)
        }
      }
}, 240000)
