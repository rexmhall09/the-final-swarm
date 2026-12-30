import { V, PI, TAU, clamp, cos, distance, hypot, plus, sin, smooth } from '../game/math'
import { type Brush, blend, hot, iron, ink, rust, sides, steel } from '../render/paint'
import type { Effects } from '../render/effects'
import type { Enemy, Run } from '../game/session'
import { ARENA, WALLED, sealed } from '../game/arena'

// The edge of a guardian's ground: a ring of short dark pylons round its home. When the guardian wakes they rise
// and light, and a barrier of light runs between neighbours, brightest where the scavenger is near it. When it
// falls they sink away. The ring is looked at every metre or so: pylons stand on open floor, one at least every few
// metres and one wherever the barrier meets a wall, so an aisle the ring crosses is closed across, and the barrier
// never runs through a wall.
const STEP = 1.3,
  EVERY = 4
// A pylon, and whether the barrier runs from it to the next one.
type Edge = { posts: V[]; joined: boolean[] }
const edges = new WeakMap<Enemy, Edge>()
const risen = new WeakMap<Enemy, number>()

function edge(g: Run, e: Enemy): Edge {
  let found = edges.get(e)
  if (found) return found
  const m = g.map,
    n = Math.ceil((TAU * ARENA) / STEP),
    floor: (V | undefined)[] = []
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n,
      p = new V(e.home.x + cos(a) * ARENA, 0, e.home.z + sin(a) * ARENA)
    p.y = m.ground(p.x, p.z)
    const q = p.clone()
    m.resolve(q, 0.3, 2.6, 0.3)
    floor.push(p.y > -4.5 && hypot(q.x - p.x, q.z - p.z) < 0.05 ? p : undefined)
  }
  const open = floor.map((p, i) => {
    const q = floor[(i + 1) % n]
    return !!p && !!q && Math.abs(p.y - q.y) < 1.2 && m.trace(plus(p, 0, 1.2), plus(q, 0, 1.2), 0.1) > 0.98
  })
  const posts: V[] = [],
    joined: boolean[] = []
  // Pylons at every few samples along an open run and at both of its ends; the barrier joins two pylons only when
  // every step between them is open.
  for (let i = 0; i < n; i++) {
    const p = floor[i]
    if (!p || !(i % EVERY === 0 || !open[i] || !open[(i - 1 + n) % n])) continue
    let through = open[i]
    for (let j = i + 1; through && j < n; j++) {
      if (floor[j] && (j % EVERY === 0 || !open[j])) break
      through = open[j]
    }
    posts.push(p)
    joined.push(through)
  }
  edges.set(e, (found = { posts, joined }))
  return found
}
export function arenaEdge(g: Run, b: Brush, fx: Effects, t: number, dt: number) {
  const e = g.guardian
  if (!e || distance(g.p, e.home) > ARENA + 80) return
  const closed = !!sealed(g)
  let rise = risen.get(e) ?? 0
  rise = clamp(rise + (closed ? dt * 1.6 : -dt * 0.7))
  risen.set(e, rise)
  // A fallen guardian's pylons are gone once they have sunk.
  if (g.clear && rise <= 0) return
  const { posts, joined } = edge(g, e),
    n = posts.length,
    lift = smooth(0, 1, rise),
    tall = 1.25 + 1.45 * lift,
    pressed = g.walled / WALLED
  for (let i = 0; i < n; i++) {
    const p = posts[i]
    if (!p) continue
    const near = distance(p, g.p)
    if (near > 75) continue
    const glow = blend(rust, hot, lift)
    b.place(p, (i * TAU) / n)
    // A pylon: a squat footing, a shaft with two fins, and an emitter head whose lamp wakes with the ring.
    b.part('hex', ink, 0, 0.08, 0, 0.66, 0.4, 0.66)
    b.box(steel, 0, 0.3, 0, 0.42, 0.08, 0.42)
    b.box(iron, 0, tall * 0.5 - 0.2, 0, 0.3, tall + 0.4, 0.3)
    for (const k of sides) b.part('wedge', 0x2b3846, k * 0.27, tall * 0.25, 0, 0.12, tall * 0.5, 0.26, (k * PI) / 2)
    b.box(steel, 0, tall - 0.1, 0, 0.42, 0.2, 0.42)
    b.box(ink, 0, tall - 0.22, 0, 0.36, 0.05, 0.36)
    b.light(glow, 0, tall + 0.05, 0, 0.34, 0.16 + 0.1 * lift, 0.34)
    b.part('oct', glow, 0, tall + 0.2 + 0.12 * lift, 0, 0.16, 0.16 + 0.14 * lift, 0.16, t * 1.5 + i, 0, 0, true)
    if (lift > 0.05) for (const z of sides) b.light(glow, 0, tall * 0.55, z * 0.16, 0.06, tall * 0.7, 0.04)
    // The barrier: two strands to the next pylon, brighter near the scavenger and flaring where they press it.
    if (!joined[i] || lift < 0.05 || near > 42) continue
    const q = posts[(i + 1) % n]!,
      close = 1 - smooth(3, 20, near),
      flick = 0.82 + 0.18 * sin(t * 23 + i * 1.7),
      alpha = lift * flick * (0.16 + 0.42 * close + 0.4 * pressed * close)
    for (const y of [0.55, tall - 0.15]) fx.line(plus(p, 0, y), plus(q, 0, y), hot, 0.09 + 0.06 * close, alpha)
  }
}
