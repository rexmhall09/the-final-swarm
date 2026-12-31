import { type V, hypot, max, min, plus } from './math'
import { type Enemy, GROUND, type Run } from './session'

// A guardian's ground is a ring round its home, marked by a circle of dark pylons. When the guardian wakes the
// pylons light and a barrier runs between them: the ground is closed until the guardian falls. The scavenger, on
// foot, dashing, thrown or carried by a Lift drone, cannot leave it, so a fight once begun is fought to the end.
// Before it wakes the ground is open, and a shot from outside it does nothing (see `hit` in session.ts).
export const ARENA = GROUND
// Pressing on the barrier is told for this long.
export const WALLED = 1.1
// Put outside the ring while it is closed (a fall's way back can land on ground walked before the fight), the
// scavenger may only come in: never further out than they have been since, or than the way in still leads, plus this
// much to step round things.
export const SLACK = 3

/** The guardian whose ground is closed: woken, alive, and the run still being played. */
export function sealed(g: Run): Enemy | undefined {
  const e = g.guardian
  return e && e.alert && e.life > 0 && !g.clear && g.active ? e : undefined
}

/** How far from `home` the way on from `p` still leads before it comes in: the ship's ring goes out as well as in. */
function wayIn(g: Run, p: V, home: V) {
  const { along } = g.map.route(p.x, p.z)
  let far = 0
  for (const l of g.map.path) {
    if (l.start + l.len <= along) continue
    const d = hypot(l.x + l.dx - home.x, l.z + l.dz - home.z)
    if (d <= ARENA) break
    far = max(far, d)
  }
  return far
}

/** Keep the scavenger inside a closed ground. `from` is where they stood before this step's movement. */
export function hold(g: Run, from: V, dt: number) {
  g.walled = max(0, g.walled - dt)
  const e = sealed(g)
  if (!e) {
    g.outer = Infinity
    return
  }
  const h = e.home,
    dx = g.p.x - h.x,
    dz = g.p.z - h.z,
    d = hypot(dx, dz),
    was = hypot(from.x - h.x, from.z - h.z)
  if (d <= ARENA) {
    g.outer = ARENA
    return
  }
  // Outside already: the limit closes in behind them as they come back.
  if (was > ARENA) g.outer = max(ARENA, min(g.outer, max(was, wayIn(g, from, h)) + SLACK))
  else g.outer = ARENA
  if (d <= g.outer) return
  const k = g.outer / d
  g.p.x = h.x + dx * k
  g.p.z = h.z + dz * k
  // Where something solid stands on the ring the barrier never pushes them into it: they stay where they stood.
  const q = g.p.clone()
  g.map.resolve(q, 0.43, 1.92, g.grounded ? 0.33 : 0.001)
  if (hypot(q.x - g.p.x, q.z - g.p.z) > 1e-3 && hypot(from.x - h.x, from.z - h.z) <= g.outer) {
    g.p.x = from.x
    g.p.z = from.z
  }
  // Whatever threw them outwards is spent on the barrier.
  const ux = dx / d,
    uz = dz / d,
    out = g.kick.x * ux + g.kick.z * uz
  if (out > 0) {
    g.kick.x -= out * ux
    g.kick.z -= out * uz
  }
  if (g.walled <= WALLED - 0.35) {
    const at = plus(g.p, ux * 0.7, 1.1, uz * 0.7)
    g.sparks(at, 0xff7a4a, 9, 3.6)
    g.ring(at, 0xff7a4a, 1.5, 0.3)
    g.cue('block', at, 0.8)
  }
  g.walled = WALLED
}
