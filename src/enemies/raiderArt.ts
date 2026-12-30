import { clamp, cos, PI, sin, smooth, TAU } from '../game/math'
import type { Motion } from './beasts'
import type { Rig } from './beastKit'
import { amber, blend, bone, type Brush, hot, ink, iron, rust, sides, steel, yellow } from '../render/paint'
import { diving } from '../game/raiders'
import type { Enemy } from '../game/session'

// The three that hunt drones: a knife with wings, a crane with a rotor, and a fat ringed thing that hangs on. Each is
// a different outline against the sky, so which one has come can be told before it arrives.

const lacquer = 0x7f3845,
  plum = 0x532649,
  hide = 0x4d5a34,
  belly = 0xc8ff5a

export function raider(b: Brush, e: Enemy, m: Motion) {
  const r = b as Rig
  if (m.dead > 0.08)
    r.scatter(smooth(0.08, 1, m.dead), 3.4, 1.6, 6, e.p.y - e.height + 0.1, smooth(0.6, 1, m.dead) * 0.6)
  if (e.type === 'Shrike') shrike(r, e, m)
  else if (e.type === 'Claw') claw(r, e, m)
  else leech(r, e, m)
  r.scatter(0)
}

// Shrike: a hunched keel behind a hooked beak, two jointed wings edged with blades. It beats them hanging, and folds
// them back into an arrowhead to dive.
function shrike(b: Rig, e: Enemy, m: Motion) {
  const { t, dead } = m,
    stun = e.stun > 0 && !dead,
    dive = diving(e) && !stun ? 1 : 0,
    beat = dive ? 0 : sin(t * (stun ? 3 : 15) + e.seed) * (1 - dead),
    lift = dive ? -0.1 : 0.28 + 0.42 * beat - (stun ? 0.6 : 0),
    eye = blend(hot, 0x2a1020, stun ? 0.6 : dead)
  b.part('oct', ink, 0, 0, 0, 0.74, 0.58, 1.5)
  b.part('oct', lacquer, 0, 0.2, 0.12, 0.54, 0.44, 1.14, 0, 0, 0.1)
  b.part('oct', plum, 0, -0.18, 0.2, 0.4, 0.36, 0.9)
  // the head and its hook, which drops open as it comes in
  const gape = dive ? 0.16 : 0.03 + 0.1 * m.pop
  b.part('oct', iron, 0, 0.1, -0.68, 0.5, 0.44, 0.62)
  b.rod(bone, 0, 0.12, -0.84, 0, 0.06, -1.32, 0.24, false, 'cone')
  b.rod(bone, 0, 0.06, -1.2, 0, -0.2, -1.36, 0.12, false, 'cone')
  b.rod(steel, 0, -0.08, -0.78, 0, -0.12 - gape, -1.12, 0.14, false, 'cone')
  for (const k of sides) {
    b.light(eye, k * 0.2, 0.18, -0.84, 0.13, 0.08, 0.2, k * 0.3)
    b.rod(rust, k * 0.1, 0.3, -0.6, k * 0.2, 0.62 - dive * 0.2, -0.05, 0.12, false, 'cone')
    // shoulder, elbow, hand
    const ex = k * (0.86 - dive * 0.3),
      ey = 0.2 + lift,
      ez = 0.02 + dive * 0.42,
      hx = k * (1.62 - dive * 0.82),
      hy = 0.12 + lift * 1.5,
      hz = -0.3 + dive * 1.32
    b.part('orb', steel, k * 0.28, 0.12, -0.08, 0.34, 0.34, 0.34)
    b.rod(iron, k * 0.28, 0.12, -0.08, ex, ey, ez, 0.17)
    b.rod(iron, ex, ey, ez, hx, hy, hz, 0.12)
    b.part('oct', steel, ex, ey, ez, 0.22, 0.22, 0.22)
    // blades hung along the wing, longest at the hand
    for (let j = 0; j < 4; j++) {
      const u = j / 3,
        x = ex + (hx - ex) * u,
        y = ey + (hy - ey) * u,
        z = ez + (hz - ez) * u
      b.rod(j % 2 ? lacquer : bone, x, y, z, x + k * (0.1 + 0.2 * u), y - 0.06, z + 0.55 + 0.34 * u, 0.2, false, 'cone')
    }
    b.rod(bone, hx, hy, hz, hx + k * 0.12, hy, hz - 0.52, 0.13, false, 'cone')
    // tail
    b.rod(lacquer, k * 0.12, 0.08, 0.6, k * (0.34 - dive * 0.16), 0.2 + 0.1 * beat, 1.34, 0.18, false, 'cone')
  }
  b.part(
    'orb',
    blend(amber, 0x2a1020, dead),
    0,
    0,
    0.72,
    0.26 + dive * 0.14,
    0.26 + dive * 0.14,
    0.3 + dive * 0.5,
    0,
    0,
    0,
    dead < 0.4,
  )
}

// Claw: a workshop crane torn off its rail, flying on its own rotor. The winch pays out a three-fingered grab, which
// hangs open and works its fingers until it has something.
function claw(b: Rig, e: Enemy, m: Motion) {
  const { t, dead } = m,
    stun = e.stun > 0 && !dead,
    has = !!e.locked && !dead,
    spin = t * (stun ? 5 : 26) * (1 - dead),
    lamp = blend(has ? hot : amber, 0x2a1020, stun ? 0.6 : dead)
  b.part('cylinder', iron, 0, 0.1, 0, 1.5, 0.74, 1.5)
  b.part('cylinder', yellow, 0, 0.18, 0, 1.62, 0.26, 1.62)
  b.part('dome', rust, 0, 0.62, 0, 1.3, 0.5, 1.3)
  for (let j = 0; j < 6; j++) {
    const a = (j / 6) * TAU
    b.box(ink, sin(a) * 0.79, 0.18, cos(a) * 0.79, 0.24, 0.27, 0.08, -a, 0, 0)
  }
  // the lamp it looks through, in a hood
  b.part('cylinder', steel, 0, 0.04, -0.78, 0.56, 0.4, 0.56, 0, 0, PI / 2)
  b.part('orb', lamp, 0, 0.04, -0.98, 0.42, 0.42, 0.22, 0, 0, 0, !stun && dead < 0.5)
  b.box(iron, 0, 0.32, -0.9, 0.66, 0.08, 0.5, 0, 0, -0.2)
  // rotor
  b.rod(steel, 0, 0.8, 0, 0, 1.24, 0, 0.18)
  b.part('orb', rust, 0, 1.24, 0, 0.32, 0.24, 0.32)
  for (let j = 0; j < 3; j++) {
    const a = spin + (j / 3) * TAU
    b.box(j ? steel : bone, sin(a) * 0.78, 1.26, cos(a) * 0.78, 0.2, 0.05, 1.4, -a, 0.12, 0)
  }
  // booms to either side, each with a counterweight
  for (const k of sides) {
    b.rod(steel, k * 0.7, 0.2, 0, k * 1.24, 0.34, 0.16, 0.2)
    b.part('oct', rust, k * 1.32, 0.3, 0.18, 0.44, 0.62, 0.44)
    b.light(lamp, k * 1.32, 0.62, 0.18, 0.12, 0.08, 0.12)
  }
  // winch, cable and grab
  b.part('cylinder', steel, 0, -0.38, 0, 0.56, 0.86, 0.56, 0, PI / 2)
  const drop = has ? -1.05 : -1.12 + 0.06 * sin(t * 1.7),
    sx = clamp(m.lagX * 0.4, -0.4, 0.4),
    sz = clamp(m.lagZ * 0.4, -0.4, 0.4)
  b.rod(ink, 0, -0.4, 0, sx, drop, sz, 0.09)
  b.part('orb', iron, sx, drop, sz, 0.42, 0.34, 0.42)
  const wide = has ? 0.44 : 0.62 + 0.14 * sin(t * 2.6 + e.seed) + 0.2 * m.pop
  for (let j = 0; j < 3; j++) {
    const a = (j / 3) * TAU + 0.5 + (has ? 0 : t * 0.4),
      c = cos(a),
      s = sin(a)
    b.rod(yellow, sx, drop, sz, sx + c * wide, drop - 0.3, sz + s * wide, 0.17)
    b.rod(
      bone,
      sx + c * wide,
      drop - 0.3,
      sz + s * wide,
      sx + c * wide * 0.45,
      drop - 0.86,
      sz + s * wide * 0.45,
      0.17,
      false,
      'cone',
    )
  }
}

// Leech: a fat ringed body that swallows light as it feeds, a round mouth of hooks and two short whirring vanes.
function leech(b: Rig, e: Enemy, m: Motion) {
  const { t, dead } = m,
    stun = e.stun > 0 && !dead,
    fed = e.locked && !dead ? 0.5 + 0.5 * sin(t * 7) : 0,
    lamp = blend(belly, 0x1a2010, stun ? 0.7 : dead),
    swell = 1 + 0.16 * fed
  for (let j = 0; j < 5; j++) {
    const u = j / 4,
      wag = sin(t * (e.locked ? 3 : 8) - j * 0.9 + e.seed) * 0.13 * u,
      size = (0.86 - 0.5 * u * u) * (1 + 0.1 * fed * sin(j * 1.6 - t * 7))
    b.part('orb', j % 2 ? plum : hide, wag, 0.02, -0.28 + j * 0.36, size * swell, size * 0.92 * swell, 0.62)
    if (j < 4)
      b.part(
        'ring',
        lamp,
        wag,
        0.02,
        -0.1 + j * 0.36,
        size * 0.9 * swell,
        size * 0.84 * swell,
        0.5,
        0,
        0,
        0,
        !stun && dead < 0.5,
      )
  }
  b.rod(plum, 0, 0.02, 1.2, sin(t * 5) * 0.2, 0.14, 1.62, 0.18, false, 'cone')
  // the mouth
  const open = e.locked ? 0.2 : 0.34 + 0.08 * sin(t * 5)
  b.part('ring', rust, 0, 0, -0.62, 0.84, 0.84, 1)
  b.part('orb', lamp, 0, 0, -0.56, 0.5, 0.5, 0.2, 0, 0, 0, !stun && dead < 0.5)
  for (let j = 0; j < 6; j++) {
    const a = (j / 6) * TAU
    b.rod(
      bone,
      cos(a) * 0.36,
      sin(a) * 0.36,
      -0.64,
      cos(a) * open * 0.7,
      sin(a) * open * 0.7,
      -0.98,
      0.14,
      false,
      'cone',
    )
  }
  for (const k of sides) {
    const flap = sin(t * (stun ? 5 : 34) + k) * 0.3 * (1 - dead)
    b.rod(steel, k * 0.34, 0.24, 0, k * 0.62, 0.42, 0.06, 0.1)
    // hinged at the root, one beating up as the other beats down
    for (const h of sides)
      b.part(
        'oct',
        h > 0 ? steel : iron,
        k * 0.9,
        0.42 + 0.33 * sin(flap * h),
        0.07 + h * 0.12,
        0.7,
        0.05,
        0.3,
        0,
        k * flap * h,
      )
    b.light(hot, k * 0.27, 0.27, -0.46, 0.1, 0.1, 0.1)
  }
}
