import type { Effects } from '../render/effects'
import type { Camp } from '../ui/map'
import { V, TAU, clamp, cos, distance, max, min, plus, sin, smooth } from './math'
import type { Brush } from '../render/paint'
import type { Enemy, Run } from './session'

// The stripping. A harvester at work drains the land round it: the turf goes grey and cracks, the grass lies flat, and
// what is drawn out of it goes up into the sky. Destroy it and the life sweeps back out from where it stood, greener than
// before. Every harvester an area holds is counted, and freeing the last of them brings up a crate.
export interface Rig {
  x: number
  z: number
  /** Seconds since it was destroyed; below nought while it works. */
  freed: number
}
/** How far round a harvester the land is drained, in metres, and how fast it comes back. */
export const DRAIN = 19
const SWEEP = 9
/** How much of their health the land gives a scavenger who stands on it as it comes back. */
const GIFT = 0.35
/** As many as the ground's shader reads (light.ts): the most any area holds. One more would drain its land unseen. */
export const RIGS = 6

export const rigsOf = (camps: Camp[]): Rig[] =>
  camps.filter((c) => c[2] === 'Harvester').map(([x, s]) => ({ x, z: -s, freed: -1 }))
const near = (r: Rig, p: { x: number; z: number }) => Math.hypot(r.x - p.x, r.z - p.z) < 6
/** How much weaker the guardian is with every harvester of its area gone, and what share of it stands so far. */
export const STARVED = 0.15
export const starved = (g: Run) =>
  g.rigs.length ? 1 - (STARVED * g.rigs.filter((r) => r.freed >= 0).length) / g.rigs.length : 1
/** Works out which are gone from what is left standing or still to come: a run picked up again holds no more than that. */
export function recall(g: Run) {
  for (const r of g.rigs) {
    const waits = g.camps.some(([x, s, kind]) => kind === 'Harvester' && near(r, { x, z: -s }))
    const works = g.foes.some((e) => e.type === 'Harvester' && e.life > 0 && near(r, e.home))
    r.freed = waits || works ? -1 : 1e3
  }
}
/** A harvester has fallen: its land comes back. */
export function free(g: Run, e: Enemy) {
  const r = g.rigs.find((r) => r.freed < 0 && near(r, e.home))
  if (!r) return
  const held = starved(g)
  r.freed = 0
  // One that is awake was measured with this land under it, and feels it go. It keeps the share of life it had.
  const b = g.boss,
    k = starved(g) / held
  if (b) {
    for (const key of ['life', 'max', 'guard', 'swarm'] as const) b[key] *= k
  }
  const left = g.rigs.filter((r) => r.freed < 0).length,
    at = new V(r.x, g.map.ground(r.x, r.z), r.z)
  g.ring(plus(at, 0, 0.3), 0xc8f58a, DRAIN, 1.7)
  g.cue('collapse', at, 0.5)
  if (distance(g.p, at) < DRAIN + 8) {
    g.hp = min(g.maxHP, g.hp + g.maxHP * GIFT)
    g.cue('heal', g.p, 1.1)
  }
  // With the guardian already down there is nobody to be weaker.
  if (left)
    return g.tell(
      `Land freed: ${g.rigs.length - left} of ${g.rigs.length}${g.clear ? '' : '. The guardian is weaker'}`,
      3.5,
    )
  g.tell(`All the land here is free${g.clear ? '' : `. The guardian is ${Math.round(STARVED * 100)}% weaker`}`, 3.5)
  g.drop(g.map.footing(plus(at, 2.6, 0, 1.4)) ?? at, 'Upgrade', Math.floor(g.rnd() * g.u.length))
  g.stock[g.stock.length - 1].placed = true
}
export function regrow(g: Run, dt: number) {
  for (const r of g.rigs) if (r.freed >= 0) r.freed += dt
}
/** How far out from a freed harvester the life has come back, in metres. */
export const front = (r: Rig) => (r.freed < 0 ? 0 : min(60, 0.01 + r.freed * SWEEP))

const life = 0xb9f08a,
  pale = 0xe9ffc4
/** What is drawn out of the land, on its way in along the ground and up into the sky, and the burst as it comes back. */
export function siphon(g: Run, b: Brush, fx: Effects, t: number) {
  if (!g.rigs.length) return
  b.place(new V())
  for (const r of g.rigs) {
    const d = Math.hypot(r.x - g.p.x, r.z - g.p.z)
    if (d > 112) continue
    const y = g.map.ground(r.x, r.z)
    if (r.freed < 0) {
      const top = 34,
        close = smooth(70, 45, d)
      for (const [w, a] of [
        [1.5, 0.2],
        [0.36, 0.5],
      ] as const)
        fx.line(new V(r.x, y + 3.4, r.z), new V(r.x, y + top, r.z), life, w, a, true)
      // Beads of it climb the column.
      for (let i = 0; i < 9; i++) {
        const u = (t * 0.22 + i / 9) % 1,
          h = y + 3.4 + u * (top - 6),
          s = 0.24 * sin(u * Math.PI)
        b.part(
          'oct',
          pale,
          r.x + 0.28 * sin(i * 3 + t * 2),
          h,
          r.z + 0.28 * cos(i * 3 + t * 2),
          s,
          s * 2.4,
          s,
          t + i,
          0,
          0,
          true,
        )
      }
      if (close < 0.02) continue
      for (let i = 0; i < 26; i++) {
        const u = (t * (0.13 + 0.02 * (i % 4)) + i * 0.618) % 1,
          a = i * 2.399 + u * 0.9,
          out = DRAIN * 0.92 * (1 - u) + 1,
          x = r.x + cos(a) * out,
          z = r.z + sin(a) * out,
          up = g.map.ground(x, z) + 0.25 + 2.6 * u ** 5 + 0.12 * sin(t * 3 + i),
          s = 0.1 * sin(u * Math.PI) * close
        if (s < 0.01) continue
        const lens = smooth(3, 9, fx.camera.position.distanceTo(new V(x, up, z)))
        const back = new V(r.x + cos(a - 0.09) * (out + 1), up - 0.05, r.z + sin(a - 0.09) * (out + 1))
        b.part('oct', pale, x, up, z, s, s, s, 0, t + i, 0, true)
        fx.line(new V(x, up, z), back, life, 0.11, 0.42 * close * lens, true)
      }
    } else if (r.freed < 5) {
      const f = front(r),
        k = clamp(1 - r.freed / 3)
      // What was still on its way up falls back as light, and motes ride the edge of the green outwards.
      if (r.freed < 0.9)
        fx.line(
          new V(r.x, y, r.z),
          new V(r.x, y + 34 * (1 - r.freed / 0.9), r.z),
          pale,
          2.6,
          0.9 * (1 - r.freed / 0.9),
          true,
        )
      for (let i = 0; i < 44; i++) {
        const a = (i * TAU) / 44 + 0.3 * sin(i * 7),
          out = max(0, f - (i % 5) * 0.9)
        if (out > DRAIN) continue
        const x = r.x + cos(a) * out,
          z = r.z + sin(a) * out,
          s = (0.1 + 0.08 * (i % 3)) * k
        if (s > 0.01)
          b.part(
            'oct',
            i % 3 ? life : 0xfff2b0,
            x,
            g.map.ground(x, z) + 0.5 + 0.7 * ((i * 5) % 4) * 0.5 + r.freed * 0.5,
            z,
            s,
            s * 1.6,
            s,
            t * 3 + i,
            0,
            0,
            true,
          )
      }
    }
  }
}
