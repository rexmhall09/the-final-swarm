import type { Matrix4 } from 'three'
import { V, max, min } from '../game/math'
import { geometry } from './paint'
import type { Form } from '../game/rig'

// For the checks: which parts of a model touch nothing else of it. Every part is taken as the hull of its own
// vertices, and two parts touch when their hulls come within `gap`.
export interface Piece {
  form: Form
  color: number
  pts: V[]
  lo: V
  hi: V
}
export function piece(form: Form, m: Matrix4, color: number): Piece {
  const at = geometry[form].getAttribute('position'),
    seen = new Set<string>(),
    pts: V[] = [],
    lo = new V(1e9, 1e9, 1e9),
    hi = new V(-1e9, -1e9, -1e9)
  for (let i = 0; i < at.count; i++) {
    const key = `${at.getX(i).toFixed(3)},${at.getY(i).toFixed(3)},${at.getZ(i).toFixed(3)}`
    if (seen.has(key)) continue
    seen.add(key)
    const p = new V(at.getX(i), at.getY(i), at.getZ(i)).applyMatrix4(m)
    pts.push(p)
    lo.min(p)
    hi.max(p)
  }
  return { form, color, pts, lo, hi }
}
function support(a: Piece, d: V, sign: number) {
  let best = a.pts[0],
    far = -Infinity
  for (const p of a.pts) {
    const k = p.dot(d) * sign
    if (k > far) {
      far = k
      best = p
    }
  }
  return best
}
// The point nearest the origin in the flat through `q`, as weights that sum to one (undefined if `q` is degenerate).
function flat(q: V[]) {
  const n = q.length,
    m = q.map((a, i) => [...q.map((b, j) => a.dot(b) + 1 + (i === j ? 1e-12 : 0)), 1])
  for (let i = 0; i < n; i++) {
    let k = i
    for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[k][i])) k = r
    if (Math.abs(m[k][i]) < 1e-14) return
    ;[m[i], m[k]] = [m[k], m[i]]
    for (let r = 0; r < n; r++) {
      if (r === i) continue
      const f = m[r][i] / m[i][i]
      for (let j = i; j <= n; j++) m[r][j] -= f * m[i][j]
    }
  }
  const w = m.map((r, i) => r[n] / r[i]),
    sum = w.reduce((x, y) => x + y, 0)
  return w.map((x) => x / sum)
}
// How far apart two hulls are: Wolfe's nearest point to the origin of the hull of their differences.
export function apart(a: Piece, b: Piece, gap: number) {
  const box = max(a.lo.x - b.hi.x, b.lo.x - a.hi.x, a.lo.y - b.hi.y, b.lo.y - a.hi.y, a.lo.z - b.hi.z, b.lo.z - a.hi.z)
  if (box > 0.6) return box
  let q = [a.pts[0].clone().sub(b.pts[0])],
    w = [1]
  const v = q[0].clone()
  for (let i = 0; i < 60; i++) {
    const len = v.length()
    if (len < gap) return 0
    const s = support(a, v, -1)
      .clone()
      .sub(support(b, v, 1))
    if (len * len - s.dot(v) < 1e-4 * len + 1e-9) return len
    q.push(s)
    w.push(0)
    for (let turn = 0; turn < 6; turn++) {
      const to = flat(q)
      if (!to) return len
      if (to.every((x) => x > 1e-9)) {
        w = to
        break
      }
      // Step towards it until a weight runs out, and leave that point behind.
      let t = 1
      to.forEach((x, j) => {
        if (x <= 1e-9 && w[j] - x > 1e-15) t = min(t, w[j] / (w[j] - x))
      })
      w = w.map((x, j) => x + t * (to[j] - x))
      const keep = w.map((x) => x > 1e-9)
      q = q.filter((_, j) => keep[j])
      w = w.filter((_, j) => keep[j])
    }
    v.set(0, 0, 0)
    q.forEach((p, j) => v.addScaledVector(p, w[j]))
  }
  return v.length()
}
// The groups of parts that touch neither the ground (`held`) nor the biggest group.
export function loose(all: Piece[], held: (p: Piece) => boolean = () => false, gap = 0.035) {
  const root = all.map((_, i) => i),
    find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])))
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++)
      if (find(i) !== find(j) && apart(all[i], all[j], gap) === 0) root[find(i)] = find(j)
  const groups = new Map<number, Piece[]>()
  all.forEach((p, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), p]))
  const list = [...groups.values()].sort((a, b) => b.length - a.length),
    any = list.some((g) => g.some(held))
  return list.filter((g, i) => (any ? !g.some(held) : i > 0))
}
