import { expect, test } from 'bun:test'
import * as T from 'three'
import { island } from './island'
import { Brush } from '../render/paint'
import { relics } from './relics'
import type { Landscape, Prop } from '../ui/map'

// The island's huts, gateways and stairs are drawn by hand from loose stones, so each stone is checked against
// the ground the island actually has under it: nothing may hang over a slope, and the parts that hold others up
// have to meet them.
const m = island() as Landscape

type Part = { form: string; c: number; mat: T.Matrix4 }
function parts(p: Prop, near: boolean): Part[] {
  const out: Part[] = []
  const b = new Brush((form, mat, c) => out.push({ form, c, mat: mat.clone() }))
  relics(m, p, b, near)
  return out
}
// The highest point of a box's underside above the ground beneath it, sampled over the underside. Zero or less
// means the box is on the ground everywhere it touches, with any part of it below the ground being hidden.
function hang(mat: T.Matrix4) {
  let worst = -Infinity
  for (let u = 0; u <= 2; u++)
    for (let v = 0; v <= 2; v++) {
      const q = new T.Vector3(-0.5 + u * 0.5, -0.5, -0.5 + v * 0.5).applyMatrix4(mat)
      worst = Math.max(worst, q.y - m.ground(q.x, q.z))
    }
  return worst
}
// The lowest point of a box, and whether that point is one the box rests on (a piece of the ground-level base).
function lowest(mat: T.Matrix4) {
  let y = Infinity
  for (const x of [-0.5, 0.5])
    for (const yy of [-0.5, 0.5])
      for (const z of [-0.5, 0.5]) y = Math.min(y, new T.Vector3(x, yy, z).applyMatrix4(mat).y)
  return y
}
// Height of a box's underside at a world point, from the box's own frame (the underside is a plane).
function undersideAt(mat: T.Matrix4, x: number, z: number) {
  const inv = mat.clone().invert()
  const f = (y: number) => new T.Vector3(x, y, z).applyMatrix4(inv).y + 0.5
  const a = f(0),
    b = f(1) - a
  return -a / b
}

test('every stone that stands on the ground reaches the ground under it, on every island variant', () => {
  for (const p of m.props) {
    if (p.kind !== 'hut' && p.kind !== 'arch') continue
    for (const near of [true, false])
      for (const q of parts(p, near)) {
        if (q.form !== 'box' || lowest(q.mat) - p.p.y > 0.3) continue
        expect(hang(q.mat)).toBeLessThan(0.05)
      }
  }
})

test('the rendered island stairs reach the ground under every tread', () => {
  const steps = m.props.filter((p) => p.kind === 'steps')
  expect(steps.length).toBeGreaterThan(100)
  for (const p of steps) {
    for (const q of parts(p, true)) {
      if (q.form !== 'box' || lowest(q.mat) - p.p.y > 0.3) continue
      expect(hang(q.mat)).toBeLessThan(0.05)
    }
  }
})

test('a stair tread keeps its top at the stand height the island collision uses', () => {
  for (const p of m.props.filter((q) => q.kind === 'steps').slice(0, 40)) {
    const out = parts(p, true)
    // The first box drawn is the tread itself; its top centre is at (0, +half height, 0) in its own frame.
    const top = new T.Vector3(0, 0.5, 0).applyMatrix4(out[0].mat)
    expect(Math.abs(top.y - (p.p.y + p.h))).toBeLessThan(0.02)
  }
})

test('the dropped lintel of a gateway is held on its prop: each steel prop meets the underside', () => {
  let checked = 0
  for (const p of m.props) {
    if (p.kind !== 'arch' || p.seed % 4 === 0) continue
    const all = parts(p, true)
    // The dropped length is the lintel box with the second colour, drawn on the second lintel line.
    const lintel = all.find(
      (q) =>
        q.form === 'box' &&
        q.c === 0x737163 &&
        Math.hypot(q.mat.elements[12] - p.p.x, q.mat.elements[14] - p.p.z) > 0.5,
    )
    expect(lintel).toBeDefined()
    for (const q of all) {
      if (q.form !== 'cylinder' || q.c !== 0x536470) continue
      // A rod's +Y end is its mid point plus half its column-Y.
      const e = q.mat.elements,
        midX = e[12],
        midY = e[13],
        midZ = e[14],
        topX = midX + e[4] / 2,
        topY = midY + e[5] / 2,
        topZ = midZ + e[6] / 2
      // Only the props under the dropped length (the one at x = w*0.14) are checked against its underside.
      const under = undersideAt(lintel!.mat, topX, topZ)
      expect(Math.abs(topY - under)).toBeLessThan(0.06)
      checked++
    }
  }
  expect(checked).toBeGreaterThan(0)
})
