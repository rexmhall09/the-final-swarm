import { expect, test } from 'bun:test'
import { V } from '../game/math'
import { thornFrame } from './thorns'
import { timber } from './wood'
import { crown } from './crowns'
import { village } from '../game/surface'

test('each hawthorn limb has a closed surface and tapers along the same curve on both settings', () => {
  for (const seed of [0, 1, 2, 3, 4, 5]) {
    const tree = { p: new V(3, 1.5, -4), w: 0.55, h: 6, seed }
    const { limbs, segs } = thornFrame(tree)
    expect(limbs.reduce((sum, limb) => sum + limb.points.length - 1, 0)).toBe(segs.length)
    for (const fine of [false, true]) {
      let count = 0
      for (const limb of limbs) {
        const positions: V[] = [],
          normals: V[] = []
        timber(
          {
            vertex(x, y, z, a, b, c) {
              positions.push(new V(x, y, z))
              normals.push(new V(a, b, c))
            },
          },
          tree,
          [limb],
          fine,
        )
        const edges = new Map<string, number>()
        const edge = (from: V, to: V) => {
          const a = from.toArray().join(),
            b = to.toArray().join()
          const key = a < b ? a + '/' + b : b + '/' + a
          edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1))
        }
        expect(normals.every((n) => Math.abs(n.lengthSq() - 1) < 1e-6)).toBe(true)
        for (let i = 0; i < positions.length; i += 3) {
          const a = positions[i],
            b = positions[i + 1],
            c = positions[i + 2]
          const face = b.clone().sub(a).cross(c.clone().sub(a))
          expect(face.lengthSq()).toBeGreaterThan(1e-14)
          edge(a, b)
          edge(b, c)
          edge(c, a)
        }
        expect([...edges.values()].every((n) => n === 0)).toBe(true)
        expect(edges.size).toBe(positions.length / 2)
        const at = (i: number) => new V().fromArray(limb.points[i]).add(tree.p)
        const distanceToSkin = (center: V) => Math.min(...positions.map((v) => v.distanceTo(center)))
        expect(distanceToSkin(at(0))).toBeGreaterThan(distanceToSkin(at(limb.points.length - 1)))
        count += positions.length / 3
      }
      // A whole tree costs a fraction of the old hundred ball joints.
      expect(count).toBeLessThan(fine ? 2500 : 1900)
    }
  }
})

test('bare trees keep their wood, and only leaves take the wind', () => {
  const m = village()
  const p = m.props.find((p) => p.kind === 'tree')!
  for (const seed of [0, 2]) {
    let wood = 0,
      leaves = 0,
      movingWood = 0
    crown(
      m,
      { ...p, seed },
      {
        vertex(_x, _y, _z, _a, _b, _c, _color, mark, wind) {
          if (mark === 6) {
            wood++
            if (wind) movingWood++
          } else if (wind) leaves++
        },
      },
      true,
    )
    expect(wood).toBeGreaterThan(3000)
    expect(movingWood).toBe(0)
    expect(leaves > 0).toBe(seed === 0)
  }
})
