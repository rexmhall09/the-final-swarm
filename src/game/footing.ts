import type { Landscape } from '../ui/map'
import { V, cos, distance, hypot, min, sin, TAU } from './math'
import type { Run } from './session'

// Where the scavenger is put back after a fall, and what holds them there until they have seen it.
//
// A fall costs health and returns the scavenger to ground they walked on. The old spot was the last place they
// stood, so often the very lip they stepped off: a held key, or a dash, took them over it again before they could
// look, a fall every second or so. Now the spot is chosen from the last stretch of ground they walked, for room on
// every side and room ahead along the way they went off, and movement held through the fall waits until it is let
// go or steered. A fall someone walks into on purpose still costs what it did.

// Below this the ground is a drop, not a slope: the same line a spot has always had to stay clear of.
export const DROP = -4.8
// What a respawn wants round it, and along the way the scavenger was going, metres. A dash covers 5.7 m.
export const ROOM = 2.4
export const RUNWAY = 6.6
// How the trail of ground walked is kept: a spot every STEP metres of travel, about 25 m of it in all.
const STEP = 1.3
const KEPT = 20
// A held direction turned by more than this is a new decision, not the one the fall interrupted.
const STEERED = 0.7

export interface Spot {
  x: number
  y: number
  z: number
}

/** The nearest drop to a point, up to `reach` metres, found ring by ring so a narrow neck reads as narrow. */
export function margin(m: Landscape, x: number, z: number, reach = 3.2) {
  for (let r = 0.4; r <= reach + 0.001; r += 0.4)
    for (let i = 0; i < 16; i++) {
      const a = (i * TAU) / 16
      if (m.ground(x + cos(a) * r, z + sin(a) * r) <= DROP) return r - 0.4
    }
  return reach
}

/** How far a line can be walked from a point before the ground falls away, up to `reach` metres. A wall in the way
 * ends the walk without a fall, so it counts as all the room there is. */
export function runway(m: Landscape, x: number, z: number, ux: number, uz: number, reach = 8) {
  const y = m.ground(x, z)
  for (let d = 0.4; d <= reach + 0.001; d += 0.4) {
    const qx = x + ux * d,
      qz = z + uz * d
    if (m.ground(qx, qz) <= DROP) {
      const wall = m.trace(new V(x, y + 0.6, z), new V(qx, y + 0.6, qz), 0.3, false)
      return wall < 1 ? reach : d - 0.4
    }
  }
  return reach
}

/** Remember ground the scavenger stood on, a step further along than the last. */
export function remember(g: Run, p: V) {
  g.safe.copy(p)
  const last = g.trail[g.trail.length - 1]
  if (last && hypot(last.x - p.x, last.z - p.z) < STEP) return
  g.trail.push({ x: p.x, y: p.y, z: p.z })
  if (g.trail.length > KEPT) g.trail.shift()
}

// Somewhere that is still floor and still free: not inside a block, not under or over what the ground has become,
// and not on top of something alive.
function free(g: Run, c: Spot) {
  const q = new V(c.x, c.y, c.z)
  const floor = g.map.resolve(q, 0.43, 1.92, 0.33)
  if (hypot(q.x - c.x, q.z - c.z) > 0.03 || floor < c.y - 0.35 || floor > c.y + 0.35) return false
  for (const e of g.foes)
    if (e.life > 0 && !e.hidden && !e.flying && distance(e.p, q) < 0.44 + e.size * 0.68 + 0.6) return false
  return true
}

/** Where to put the scavenger back: the latest ground they walked with room round it and room ahead along
 * (ux, uz), the way they went off. When the walk had no such place, the roomiest of it. */
export function refuge(g: Run, ux: number, uz: number): Spot {
  const along = hypot(ux, uz)
  if (along > 0.001) {
    ux /= along
    uz /= along
  }
  const here = new V().copy(g.safe)
  const walked: Spot[] = [...g.trail, here]
  let best: Spot | undefined,
    most = -1
  for (let i = walked.length - 1; i >= 0; i--) {
    const c = walked[i]
    if (!free(g, c)) continue
    const room = min(1, margin(g.map, c.x, c.z) / ROOM),
      ahead = along > 0.001 ? min(1, runway(g.map, c.x, c.z, ux, uz) / RUNWAY) : 1
    // Both matter: a wide floor with its edge a step ahead is no better than a narrow one.
    const score = min(room, ahead) + 0.25 * (room + ahead)
    if (room >= 1 && ahead >= 1) return c
    if (score > most + 0.0001) {
      most = score
      best = c
    }
  }
  return best ?? here
}

/** Whether movement held through a fall is still to be ignored. It ends when the stick or keys are let go, or when
 * what is held is turned away from the way it was held. */
export function steady(g: Run, wish: V) {
  if (!g.held) return false
  if (wish.length() < 0.1 || g.held.angleTo(wish) > STEERED) {
    g.held = undefined
    return false
  }
  return true
}
