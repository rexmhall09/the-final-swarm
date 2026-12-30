import { expect, test } from 'bun:test'
import { island } from './island'
import { Brush } from '../render/paint'
import { relics } from './relics'
import type { Landscape, Prop } from '../ui/map'

// The island's relics are drawn by hand from many small parts, so the cost has to be kept in view, and the
// causeway's middle lane has to stay clear of anything tall.
const m = island()
function draw(p: Prop, near: boolean) {
  const parts: { form: string; x: number; y: number; z: number }[] = []
  const b = new Brush((form, mat) =>
    parts.push({ form, x: mat.elements[12], y: mat.elements[13], z: mat.elements[14] }),
  )
  relics(m as Landscape, p, b, near)
  return parts
}

test('no relic is drawn from an unreasonable number of parts', () => {
  for (const p of m.props) {
    const n = draw(p, true).length
    expect(n).toBeLessThan(p.kind === 'bridge' ? 1600 : 700)
  }
})

test('the whole island at once stays within a budget a phone can hold', () => {
  const kinds = ['bridge', 'pier', 'hut', 'arch', 'steps', 'crash', 'mast']
  let total = 0
  for (const p of m.props) if (kinds.includes(p.kind)) total += draw(p, false).length
  expect(total).toBeLessThan(40000)
})

test('the causeway leaves its middle lane flat for the scavenger and the sea monster to be seen across', () => {
  for (const p of m.props.filter((q) => q.kind === 'bridge')) {
    // Parts are placed in the prop's own frame offset by its position; the lane is |x - prop x| < 1.5.
    for (const q of draw(p, true)) if (Math.abs(q.x - p.p.x) < 1.5) expect(q.y - p.p.y).toBeLessThan(0.15)
  }
})

test('what is drawn is the same every time', () => {
  const p = m.props.find((q) => q.kind === 'crash')!
  expect(draw(p, true).length).toBe(draw(p, true).length)
  expect(draw(p, true)).toEqual(draw(p, true))
})
