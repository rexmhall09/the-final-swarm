import type { Painter } from './crowns'
import type { Prop } from '../ui/map'
import { V, TAU, abs, clamp, cos, mix, sin } from '../game/math'
import { blend } from '../render/paint'
import type { Limb } from './thorns'

interface Knot {
  p: V
  n: V
  color: number
}

// Carry one ring along the whole curve of a limb. The bark and the lit edge run cleanly
// through each bend, and only the tip and the foot need a cap.
export function timber(out: Painter, tree: Pick<Prop, 'p' | 'seed' | 'h'>, limbs: Limb[], fine: boolean) {
  const old = 0x3b2f30,
    bark = tree.seed % 4 === 2 ? 0x6c6557 : 0x584139
  const put = ({ p, n, color }: Knot) => out.vertex(p.x, p.y, p.z, n.x, n.y, n.z, color, 6)
  const tri = (a: Knot, b: Knot, c: Knot) => {
    put(a)
    put(b)
    put(c)
  }
  for (const { points, start, end, kind } of limbs) {
    const sides = (fine ? [14, 9, 6, 9] : [10, 7, 5, 7])[kind],
      girth = kind === 0 || kind === 3 ? 0.575 : 0.65,
      last = points.length - 1
    const axis = new V(),
      across = new V(),
      up = new V()
    let previous: Knot[] = []
    for (let i = 0; i <= last; i++) {
      const center = new V().fromArray(points[i]).add(tree.p)
      const from = points[i - 1] ?? points[i],
        to = points[i + 1] ?? points[i]
      axis.set(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize()
      // Project the last ring's first spoke onto the next cross-section to avoid a twist at upright bends.
      if (!i) across.set(1, 0, 0)
      if (abs(axis.dot(across)) > 0.99) across.set(0, 1, 0)
      across.addScaledVector(axis, -axis.dot(across)).normalize()
      up.crossVectors(axis, across)
      const foot = kind === 0 || kind === 3 ? clamp(1 - points[i][1] / (tree.h * 0.13)) : 0,
        width = mix(start, end, i / last) * girth * (1 + 0.25 * foot),
        wood = kind === 3 ? old : blend(old, bark, clamp(points[i][1] / (tree.h * 0.3))),
        color = blend(blend(wood, 0x877d69, kind === 2 ? 0.3 : kind === 1 ? 0.15 : 0), 0x64643b, foot * 0.56)
      const row: Knot[] = []
      for (let j = 0; j < sides; j++) {
        const angle = (j * TAU) / sides,
          n = across.clone().multiplyScalar(cos(angle)).addScaledVector(up, sin(angle)),
          groove = 0.5 + 0.5 * sin(angle * 5 + i * 0.14 + tree.seed)
        row.push({
          p: center.clone().addScaledVector(n, width * (1 + (groove - 0.5) * (0.08 + foot * 0.34))),
          n,
          color: blend(color, 0x2d2023, groove * 0.32),
        })
      }
      if (i)
        for (let j = 0; j < sides; j++) {
          const k = (j + 1) % sides
          tri(previous[j], previous[k], row[j])
          tri(previous[k], row[k], row[j])
        }
      if (!i || i === last) {
        const n = axis.clone().multiplyScalar(i ? 1 : -1),
          tip = { p: center.addScaledVector(n, width * 0.55), n, color }
        for (let j = 0; j < sides; j++) {
          const k = (j + 1) % sides
          if (i) tri(row[j], row[k], tip)
          else tri(row[k], row[j], tip)
        }
      }
      previous = row
    }
  }
}
