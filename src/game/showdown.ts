import { Area } from './ids'
import type { Enemy, Run, Stuff } from './session'
import { type V, cos, hash, max, mix, plus, sin, smooth, TAU } from './math'

// How a guardian's fight opens and closes. It wakes with a moment to itself: its name comes up, dust comes off it and it
// does nothing yet. When it falls, time drags for a breath, and each goes in its own way.

/** Seconds a guardian takes to wake before it can attack. */
export const ENTRANCE = 2.4
/** What to know about each guardian, under its name as it wakes. */
export const advice = [
  '',
  'Jump the rings it stamps out. Hit it after it leaps.',
  'Keep moving, and jump the rings from its foot.',
  'Dash through its walls. Keep out of its marks.',
  'Keep corners between you, and let your drones work.',
  'Jump its low rings. Step out of its marks.',
]

/** How fast time runs, 1 being as usual: slow for a breath after a guardian falls. */
export const tempo = (g: Run) => mix(0.22, 1, smooth(0.1, 0.42, g.felled))

/** A guardian waking: called once a step while it does. */
export function waking(g: Run, e: Enemy, dt: number) {
  const was = g.entrance
  if (was <= 0) return
  g.entrance = max(0, was - dt)
  if (was === ENTRANCE) {
    g.shake = max(g.shake, 0.2)
    g.cue('snarl', e.p, 1.4)
  }
  // Dust and grit come off it as it moves for the first time.
  if (Math.floor(was * 7) !== Math.floor(g.entrance * 7)) {
    const a = hash(Math.floor(was * 7), e.seed) * TAU
    g.sparks(plus(e.p, cos(a) * e.size, e.size * 0.5, sin(a) * e.size), g.area < Area.Halls ? 0xb8a98a : 0xffb27a, 6, 4)
    e.flash = max(e.flash, 0.5)
  }
}

// How each comes down, no two alike: how far through its fall it was and now is, 0 to 1.
type Fall = (g: Run, e: Enemy, at: (k: number) => boolean, is: number) => void
const round = (e: Enemy, i: number, r: number, y = 0) =>
  plus(e.p, cos(i * 2.4 + e.seed) * r, y, sin(i * 2.4 + e.seed) * r)
const foot = (g: Run, p: V) => ((p.y = g.map.ground(p.x, p.z) + 0.2), p)
const jolt = (g: Run, n: number) => (g.shake = max(g.shake, n))

const falls: Partial<Record<Enemy['type'], Fall>> = {
  // The bog is a living thing, and dies like one: a last cry, its legs give, and it goes over on to its side. It breathes
  // out, lies still, and then the ground closes over it. Nothing on it blows up.
  Bog(g, e, at) {
    if (at(0.02)) g.cue('snarl', e.p, 1.5)
    for (const k of [0.09, 0.17])
      if (at(k)) {
        g.sparks(foot(g, round(e, k * 40, 3)), 0x5b4a33, 9, 4)
        g.cue('land', e.p, 1)
        jolt(g, 0.05)
      }
    if (at(0.24)) g.cue('snarl', e.p, 0.7)
    if (at(0.42)) {
      // All its weight at once.
      for (let i = 0; i < 7; i++) {
        const p = foot(g, round(e, i, 4.6))
        g.boom(p, 1.5, 'dust')
        g.sparks(p, 0x5b4a33, 10, 5)
      }
      g.cue('collapse', e.p, 0.9)
      jolt(g, 0.3)
    }
    if (at(0.47)) jolt(g, 0.07)
    if (at(0.55)) g.cue('snarl', e.p, 0.35)
    if (at(0.82)) g.cue('suck', foot(g, plus(e.p, 0)), 0.8)
    for (let i = 0; i < 4; i++) if (at(0.84 + i * 0.035)) g.sparks(foot(g, round(e, i, 3.4)), 0x4a3b2a, 6, 2.5)
  },
  // The mast draws the storm down on itself: three strikes, its lines short out, and it topples.
  Mast(g, e, at) {
    for (const [i, k] of [0.03, 0.13, 0.27].entries())
      if (at(k)) {
        const top = plus(e.p, cos(i * 2) * 1.2, 7, sin(i * 2) * 1.2),
          sky = plus(top, 5 - 5 * i, 26, 3 * i - 3),
          mid = plus(sky.clone().lerp(top, 0.55), 2.4 - 2 * i, 0, 1.6 * i - 1.5)
        for (const [a, b] of [
          [sky, mid],
          [mid, top],
          [top, round(e, i, 2.4, -1)],
        ]) {
          g.beam(a, b, 0xbfe6ff, 0.13, 0.26)
          g.beam(a, b, 0xffffff, 0.05, 0.34)
        }
        g.boom(top, 1.2, 'arc')
        g.sparks(top, 0xcfeeff, 30, 11)
        g.cue('zap', top, 1.5)
        g.cue('blast', top, 0.6)
        jolt(g, 0.2)
      }
    for (let i = 0; i < 8; i++)
      if (at(0.33 + i * 0.05)) {
        const p = round(e, i, 3.4, 1.5 - i * 0.4)
        g.beam(p, round(e, i + 3, 2, -0.5), 0x9fdcff, 0.04, 0.16)
        g.sparks(p, 0xbfe9ff, 10, 6)
        if (i % 2) g.cue('zap', p, 0.45)
      }
    if (at(0.66)) {
      for (let i = 0; i < 6; i++) g.boom(foot(g, round(e, i, 4.2)), 2.4, 'dust')
      g.sparks(e.p, 0xcfeeff, 40, 10)
      g.cue('collapse', e.p, 1)
      jolt(g, 0.36)
    }
  },
  // The machine of the halls goes up in fire, one part after another, and then all of it.
  Halls(g, e, at) {
    for (let i = 0; i < 8; i++)
      if (at(0.03 + i * 0.075)) {
        const p = round(e, i, e.size * (0.45 + 0.4 * ((i * 0.618) % 1)), e.size * (0.5 - i * 0.12))
        g.boom(p, 1.2 + 0.4 * (i % 3))
        g.sparks(p, 0xff9a4c, 16, 8)
        g.cue('blast', p, 0.55)
        jolt(g, 0.1)
      }
    if (at(0.68)) {
      const p = plus(e.p, 0, -e.size * 0.35)
      g.boom(p, 3.2)
      g.boom(plus(p, 1.6, 0.8, 1.1), 2)
      g.boom(plus(p, -1.7, 0.6, -0.9), 2)
      g.ring(p, 0xffc27a, 11, 0.7)
      g.sparks(p, 0xffb060, 60, 14)
      g.cue('collapse', p, 0.9)
      jolt(g, 0.34)
    }
  },
  // The Remnant's own light cuts its way out of it, line by line, and leaves the shell to fall.
  Remnant(g, e, at) {
    for (let i = 0; i < 7; i++)
      if (at(0.04 + i * 0.07)) {
        const a = round(e, i, 2.6, 1.3 - 0.2 * i),
          b = round(e, i, -2.6, -0.9 + 0.25 * i)
        g.beam(a, b, 0x86ffdc, 0.05, 0.3)
        g.sparks(e.p, 0x9affe2, 12, 7)
        g.cue('swing', e.p, 0.9)
        jolt(g, 0.06)
      }
    if (at(0.58)) {
      g.beam(plus(e.p, 0, -e.height), plus(e.p, 0, 24), 0x86ffdc, 0.4, 1)
      g.boom(e.p, 1.7, 'arc')
      g.ring(plus(e.p, 0, -e.height + 0.2), 0x9affe2, 8, 1)
      g.sparks(e.p, 0xd8fff4, 60, 11)
      g.cue('shift', e.p, 1.4)
      jolt(g, 0.24)
    }
  },
  // The sea monster rears up, cries out, and falls across the water; then the sea has it.
  Sea(g, e, at) {
    const spray = (i: number, r: number, size: number) => {
      const p = round(e, i, r)
      p.y = max(g.map.water(p.x, p.z), g.map.ground(p.x, p.z)) + 0.2
      g.boom(p, size, 'spray')
      g.sparks(p, 0xe4f4ff, 12, 7)
      return p
    }
    if (at(0.02)) {
      g.cue('screech', e.p, 1.3)
      g.cue('splash', spray(0, e.size * 0.6, 1.1), 0.7)
    }
    if (at(0.42)) {
      for (let i = 0; i < 6; i++) spray(i, e.size * 1.1, 1.7)
      g.cue('splash', e.p, 1.4)
      jolt(g, 0.12)
    }
    if (at(0.66)) g.cue('suck', e.p, 0.6)
    if (at(0.78)) g.cue('splash', spray(3, 1, 1.2), 0.5)
  },
}
/** What an ordinary enemy leaves in the air as it falls: machines blow up, and living things don't. */
export function remains(e: Enemy): Stuff {
  if (['Crawler', 'Peat', 'Snapper'].includes(e.type)) return 'mud'
  if (['Nester', 'Wall', 'Dweller', 'Stone', 'Crate', 'Double', 'Listener'].includes(e.type)) return 'dust'
  if (['Wraith', 'Swarm'].includes(e.type)) return 'arc'
  return e.type === 'Pipe' || e.type === 'Sea' ? 'spray' : 'fire'
}
const lengths: Partial<Record<Enemy['type'], number>> = { Bog: 5.6, Mast: 3, Halls: 2.9, Remnant: 2.7, Sea: 4.4 }
/** An enemy coming down, a step at a time. */
export function falling(g: Run, e: Enemy, dt: number) {
  // The white of the last hit fades as it would on the living, or it would lie there lit up like a lamp.
  e.hurt = max(0, e.hurt - dt * 6.5)
  e.flash = max(0, e.flash - dt * 5.3)
  const was = e.died,
    is = (e.died += dt / (lengths[e.type] ?? (e.boss ? 2.2 : 0.72)))
  falls[e.type]?.(g, e, (k) => was < k && is >= k, is)
}
