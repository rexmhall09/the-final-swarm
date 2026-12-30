import { expect, test } from 'bun:test'
import { Matrix4, Vector3 } from 'three'
import { bare, local } from './bare'
import { village } from '../game/surface'

test('a point is read in a prop’s own axes the way a brush places it', () => {
  const p = { kind: 'well', p: new Vector3(3, 0, -7), yaw: 0.4, w: 3, h: 1.1, d: 3, seed: 1 } as const
  const placed = new Matrix4().makeRotationY(-p.yaw).setPosition(p.p)
  const q = new Vector3(0.7, 0, 2.3).applyMatrix4(placed)
  const [u, v] = local({ ...p }, q.x, q.z)
  expect(u).toBeCloseTo(0.7, 6)
  expect(v).toBeCloseTo(2.3, 6)
})

test('no grass grows in the well’s puddle or rim, in a house or under a cart, but it does beside them', () => {
  const m = village()
  const at = (kind: string, x: number, z: number, i = 0) => {
    const p = m.props.filter((q) => q.kind === kind)[i]
    const placed = new Matrix4().makeRotationY(-p.yaw).setPosition(p.p)
    const q = new Vector3(x, 0, z).applyMatrix4(placed)
    return bare(m.props, q.x, q.z)
  }
  const well = m.props.find((p) => p.kind === 'well')!
  const r = well.w / 2
  // The puddle at the foot of the well, from its middle to near its edge, and the rim.
  for (const [x, z] of [
    [0, r * 1.55],
    [0.8, r * 1.55],
    [-0.8, r * 1.55],
    [0, r * 1.55 + 0.6],
    [0, 0],
    [r, 0],
    [0, -r],
  ])
    expect(at('well', x, z)).toBe(true)
  expect(at('well', 0, r * 1.55 + 1.6)).toBe(false)
  expect(at('well', -r - 1.5, 0)).toBe(false)
  for (const kind of ['cottage', 'gutted'])
    for (const [k, h] of m.props.filter((p) => p.kind === kind).entries()) {
      expect(at(kind, 0, 0, k)).toBe(true)
      expect(at(kind, h.w / 2 + 0.1, 0, k)).toBe(true)
      expect(at(kind, 0, h.d / 2 + 1.2, k)).toBe(true)
      expect(at(kind, h.w / 2 + 1.5, 0, k)).toBe(false)
    }
  expect(at('cart', 0, 0)).toBe(true)
  expect(at('cart', 0, 0, 1)).toBe(true)
})
