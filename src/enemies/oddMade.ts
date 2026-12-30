import type { Motion } from './beasts'
import { type Rig, bump, leg, pace, snap, step } from './beastKit'
import { PI, TAU, abs, clamp, cos, max, mix, sin, smooth } from '../game/math'
import { magnetic } from '../game/oddities'
import { amber, blend, bone, ink, iron, rust, sides, steel } from '../render/paint'
import type { Enemy } from '../game/session'

// The odd kinds that were made (oddities.ts): the gun jammer, the false crate, the straw double.

const enamel = 0xb8402f,
  enamelDark = 0x85291f,
  copper = 0xc9762f,
  field = 0x8fb4ff,
  casing = 0x4c5b66

// Gun jammer: a horseshoe magnet as tall as a man on three legs, leaning to whatever it holds. Blue light runs between
// its poles while it is on. While it cools the poles droop, the windings glow and it steams: that is the time to shoot.
export function jammer(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, hurt, dead } = m,
    ground = -e.height,
    on = magnetic(e) && e.stun <= 0 && !dead,
    // How far through its cooling it is, 1 as it starts.
    hotness = !dead && !magnetic(e) && e.special ? clamp(1 + (e.special + 0) / 3.2) : 0,
    pull = e.action === 'grip',
    slam = e.action === 'crush',
    w = pull || slam ? smooth(0, 1, coil) : 0,
    blow = slam && act > 0 ? snap(act * 3) * (1 - smooth(0.6, 1, act)) : 0,
    drag = pull && act > 0 ? 1 - smooth(0.85, 1, act) : 0,
    stun = e.stun > 0 && !dead ? 1 : 0,
    fall = smooth(0, 0.42, dead),
    ph = e.stride * pace(0.5)
  if (dead > 0.42) b.scatter(smooth(0.42, 1, dead), 2.4, 1.6, 6, e.p.y + ground + 0.14, smooth(0.8, 1, dead) * 0.85)
  b.push(
    0,
    abs(sin(ph * 1.5)) * 0.06 * e.move - w * 0.1 - fall * 0.95,
    w * 0.25 - drag * 0.3 - blow * 0.45,
    0,
    hurt * 0.1 + drag * 0.1 - blow * 0.2,
    sin(ph) * 0.06 * e.move + fall * 0.9 + stun * 0.12 * sin(t * 9),
  )
  // The body: a dynamo on its side between two end plates, turning, with cells strapped behind.
  b.part('cylinder', casing, 0, 0, 0.12, 0.98, 1.0, 0.98, 0, PI / 2)
  for (const k of sides) {
    b.part('cylinder', iron, k * 0.52, 0, 0.12, 1.16, 0.12, 1.16, 0, PI / 2)
    b.part('cylinder', steel, k * 0.6, 0, 0.12, 0.44, 0.1, 0.44, 0, PI / 2)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU
      b.part('orb', bone, k * 0.59, sin(a) * 0.46, 0.12 + cos(a) * 0.46, 0.09)
    }
  }
  const spin = t * (on ? 7 : 1.2)
  for (let i = 0; i < 6; i++) {
    const a = spin + (i / 6) * TAU
    b.box(blend(copper, amber, hotness), 0, sin(a) * 0.5, 0.12 + cos(a) * 0.5, 0.86, 0.09, 0.2, 0, 0, -a)
  }
  for (const k of sides) {
    b.part('cylinder', enamelDark, k * 0.24, 0.12, 0.8, 0.36, 0.72, 0.36)
    b.part('cylinder', steel, k * 0.24, 0.52, 0.8, 0.2, 0.12, 0.2)
    b.light(on ? field : hotness ? amber : 0x59656c, k * 0.24, 0.14, 0.99, 0.09, 0.36, 0.05)
  }
  if (hotness > 0)
    for (let i = 0; i < 4; i++) {
      const u = (t * 0.8 + i / 4) % 1
      b.part(
        'orb',
        blend(0xd9dcd8, casing, u * 0.6),
        (i % 2 ? 0.24 : -0.24) + sin(i * 4 + t) * 0.08,
        0.6 + u * 1.1,
        0.8 + u * 0.2,
        (0.12 + 0.22 * u) * (1 - u * 0.6),
      )
    }
  // The magnet, on a trunnion over the body: it leans at what it has hold of, rears for the blow and hangs while it cools.
  const tilt =
      m.gaze * 0.8 -
      hotness * 0.62 +
      w * (slam ? 0.85 : 0.2) -
      blow * 1.35 -
      fall * 0.8 +
      drag * 0.1 * sin(t * 40) +
      stun * -0.4,
    hum = on ? sin(t * 46) * 0.008 : 0
  for (const k of sides) b.rod(iron, k * 0.3, 0.3, 0.05, k * 0.22, 0.78, -0.1, 0.2)
  b.push(hum, 0.78, -0.12, clamp(m.turn * 0.05, -0.2, 0.2), tilt, 0)
  b.part('cylinder', steel, 0, 0, 0, 0.36, 0.72, 0.36, 0, PI / 2)
  // The bend of it, in five flats, and the two arms running forward to bright steel poles.
  let px = -0.62,
    pz = -0.35
  for (let i = 1; i <= 6; i++) {
    const a = PI - (i / 6) * PI,
      x = cos(a) * 0.62,
      z = -0.35 + sin(a) * 0.62
    b.aim(
      'box',
      i % 2 ? enamel : blend(enamel, enamelDark, 0.35),
      (px + x) / 2,
      0,
      (pz + z) / 2,
      x - px,
      0,
      z - pz,
      0,
      1,
      0,
      0.4,
      0.44,
      0.42,
    )
    px = x
    pz = z
  }
  for (const k of sides) {
    b.box(enamel, k * 0.62, 0, -0.62, 0.42, 0.4, 0.62)
    b.box(blend(enamel, bone, 0.25), k * 0.62, 0.17, -0.62, 0.3, 0.08, 0.6)
    b.box(bone, k * 0.62, 0, -0.96, 0.45, 0.43, 0.1)
    b.box(0xb7c0c4, k * 0.62, 0, -1.16, 0.4, 0.38, 0.34)
    // Windings, copper going to white as it is worked.
    for (let j = 0; j < 4; j++)
      b.box(
        blend(copper, hotness ? 0xff8a3c : field, hotness ? hotness * 0.9 : on ? 0.12 + 0.1 * sin(t * 9 - j) : 0),
        k * 0.62,
        0,
        -0.4 - j * 0.13,
        0.5,
        0.48,
        0.075,
      )
    b.light(on ? field : hotness ? amber : 0x59656c, k * 0.62, 0, -1.34, 0.26, 0.24, 0.03)
  }
  if (on) {
    // What passes from pole to pole, never the same twice.
    const n = 6,
      rough = 0.12 + 0.1 * (w + drag)
    for (let s = 0; s < 2; s++) {
      let x = -0.6,
        y = 0,
        z = -1.36
      const beat = Math.floor(t * 17 + s * 5)
      for (let i = 1; i <= n; i++) {
        const X = -0.6 + (1.2 * i) / n,
          q = i === n ? 0 : 1,
          Y = q * sin(beat * 12.9 + i * 78.2) * rough,
          Z = -1.36 - q * (0.14 + abs(sin(beat * 7.1 + i * 31.7)) * rough * 1.4)
        b.rod(s ? field : 0xe4eeff, x, y, z, X, Y, Z, s ? 0.05 : 0.03, true, 'box')
        x = X
        y = Y
        z = Z
      }
    }
  }
  b.pop()
  const hips = [0, 1, 2].map((i) => {
    const a = PI + (i / 3) * TAU
    return b.out(sin(a) * 0.38, -0.32, 0.12 + cos(a) * 0.38)
  })
  b.pop()
  // Three legs, so it never has to think which: each foot a disc that clamps to the plates.
  for (let i = 0; i < 3; i++) {
    const a = PI + (i / 3) * TAU,
      f = step(ph + (i / 3) * TAU, 0.42, 0.26, e.move),
      x = sin(a) * (1.02 + fall * 0.5),
      z = 0.12 + cos(a) * (1.02 + fall * 0.5) + f.z,
      y = ground + f.y
    leg(b, casing, iron, steel, hips[i], x, y + 0.12, z, 0.86, 0.98, sin(a), 1.1, cos(a), 0.26, 0.19)
    b.part('cylinder', iron, x, y + 0.07, z, 0.48, 0.12, 0.48)
    b.part('ring', on ? field : rust, x, y + 0.13, z, 0.4, 0.4, 0.5, 0, 0, PI / 2, on)
  }
  b.scatter(0)
}

const orange = 0xb8602f,
  tongue = 0xa8415a,
  gums = 0x5e1f2e

// False crate: one of the company's crates, strapped, stencilled and still, but for a light that shows in the crack
// under the lid now and then. Then the lid is a jaw and it has feet.
export function crate(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, hurt, dead } = m,
    ground = -e.height,
    s = 1.16,
    awake = e.hidden ? 0 : 1,
    lunge = e.action === 'lunge',
    w = lunge ? smooth(0, 1, coil) : 0,
    fly = lunge && act > 0 ? bump(act, 0, 1) : 0,
    ph = e.stride * pace(0.34),
    hop = awake * abs(sin(ph)) * 0.24 * e.move,
    loot = (e.loot ?? 0) > 0,
    chatter = loot ? 0.1 + 0.08 * sin(t * 21) : 0.08 + 0.04 * sin(t * 3),
    open = awake * clamp(chatter + w * 0.5 + fly * 1.05 + hurt * 0.25 + (e.stun > 0 ? 0.5 : 0) + dead * 0.9),
    rise = awake * (0.24 + hop + fly * 0.1 - w * 0.14)
  if (dead > 0.08) b.scatter(smooth(0.08, 1, dead), 3, 2.2, 8, e.p.y + ground + 0.1, smooth(0.75, 1, dead) * 0.85)
  b.push(
    0,
    rise,
    0,
    0,
    awake * (-w * 0.22 + fly * 0.3 + sin(ph * 2) * 0.07 * e.move) + hurt * 0.1,
    awake * sin(ph) * 0.13 * e.move + (e.stun > 0 ? 0.12 * sin(t * 7) : 0),
  )
  // The box, to the height of the lid.
  const low = ground,
    seam = low + s * 0.68
  b.box(orange, 0, (low + seam) / 2, 0, s - 0.1, seam - low, s - 0.1)
  for (let i = -1; i <= 1; i++)
    for (const k of sides)
      b.box(blend(orange, ink, 0.18), i * 0.33, (low + seam) / 2, k * (s / 2 - 0.045), 0.025, seam - low - 0.12, 0.02)
  for (const k of sides)
    for (const j of sides) {
      b.box(iron, k * (s / 2 - 0.05), (low + seam) / 2, j * (s / 2 - 0.05), 0.13, seam - low, 0.13)
      b.part('orb', bone, k * (s / 2 - 0.05), low + 0.16, j * (s / 2 + 0.01), 0.055)
    }
  for (const j of sides) {
    b.box(iron, 0, low + 0.05, j * (s / 2 - 0.05), s, 0.1, 0.13)
    b.box(iron, j * (s / 2 - 0.05), low + 0.05, 0, 0.13, 0.1, s)
    b.box(ink, j * 0.29, (low + seam) / 2, 0, 0.075, seam - low + 0.01, s - 0.06)
  }
  b.box(blend(orange, bone, 0.62), 0, low + 0.4, -s / 2 + 0.03, 0.4, 0.22, 0.03)
  b.box(ink, -0.05, low + 0.43, -s / 2 + 0.01, 0.2, 0.03, 0.02)
  b.box(ink, 0.0, low + 0.37, -s / 2 + 0.01, 0.28, 0.03, 0.02)
  // What is inside it.
  const peep = awake ? 1 : smooth(0.94, 1, sin(t * 0.55 + e.seed))
  if (awake) {
    b.box(gums, 0, seam - 0.02, 0, s - 0.2, 0.05, s - 0.2)
    for (let i = 0; i < 6; i++) {
      const x = -0.42 + i * 0.168
      b.aim('spike', bone, x, seam + 0.07, -s / 2 + 0.12, 0, 1, -0.12, 0, 0, -1, 0.13, 0.2 + 0.07 * (i % 2), 0.1)
    }
    for (const k of sides)
      for (let i = 0; i < 4; i++)
        b.aim('spike', bone, k * (s / 2 - 0.12), seam + 0.06, -0.3 + i * 0.2, k * 0.12, 1, 0, 0, 0, -1, 0.1, 0.18, 0.1)
    // The tongue, or what it has just bitten off you.
    const lick = open * 0.5 + fly * 0.35
    b.limb(
      tongue,
      0,
      seam + 0.04,
      0.2,
      sin(t * 5) * 0.05,
      seam + 0.12 + 0.05 * sin(t * 7),
      -0.42 - lick * 0.4,
      0.3,
      tongue,
    )
    b.limb(
      tongue,
      sin(t * 5) * 0.05,
      seam + 0.12 + 0.05 * sin(t * 7),
      -0.42 - lick * 0.4,
      sin(t * 5 - 1) * 0.12,
      seam - 0.05 - lick * 0.12,
      -0.6 - lick * 0.75,
      0.21,
      tongue,
    )
    if (loot)
      for (let i = 0; i < 5; i++)
        b.part(
          'hex',
          i % 2 ? 0xffd27a : 0xd9a24a,
          -0.26 + i * 0.13,
          seam + 0.12 + (i % 3) * 0.05,
          -0.1 - (i % 2) * 0.16,
          0.2,
          0.08,
          0.2,
          i,
          0.4 * i,
        )
  }
  // The lid is hinged at the back.
  b.push(0, seam, s / 2 - 0.06, 0, open * 0.95)
  const lid = s * 0.32
  b.box(blend(orange, bone, 0.06), 0, lid / 2, -s / 2 + 0.06, s - 0.1, lid - 0.02, s - 0.1)
  for (const j of sides) {
    b.box(iron, 0, lid - 0.05, -s / 2 + 0.06 + j * (s / 2 - 0.05), s, 0.1, 0.13)
    b.box(iron, j * (s / 2 - 0.05), lid - 0.05, -s / 2 + 0.06, 0.13, 0.1, s)
    b.box(ink, j * 0.29, lid / 2 + 0.01, -s / 2 + 0.06, 0.075, lid + 0.01, s - 0.06)
    for (const k of sides) b.box(iron, k * (s / 2 - 0.05), lid / 2, -s / 2 + 0.06 + j * (s / 2 - 0.05), 0.13, lid, 0.13)
  }
  if (awake) {
    b.box(gums, 0, 0.0, -s / 2 + 0.06, s - 0.2, 0.05, s - 0.2)
    for (let i = 0; i < 5; i++)
      b.aim(
        'spike',
        bone,
        -0.336 + i * 0.168,
        -0.08,
        -s + 0.2,
        0,
        -1,
        -0.12,
        0,
        0,
        -1,
        0.13,
        0.24 - 0.05 * (i % 2),
        0.1,
      )
    // Two eyes far back under the lid, and a third that is slower than the others.
    for (const [i, x] of [-0.24, 0.24, 0.02].entries()) {
      const blink = smooth(0.96, 1, sin(t * (0.9 + i * 0.3) + i * 2))
      b.part(
        'orb',
        0xffe58a,
        x,
        i === 2 ? 0.2 : 0.09,
        -s + 0.13,
        0.17 - i * 0.02,
        (0.17 - i * 0.02) * (1 - blink * 0.9),
        0.1,
        0,
        0,
        0,
        true,
      )
      b.part(
        'orb',
        ink,
        x + clamp(m.turn * 0.02, -0.04, 0.04),
        i === 2 ? 0.2 : 0.09,
        -s + 0.075,
        0.06,
        0.1 * (1 - blink),
        0.04,
      )
    }
  }
  b.pop()
  if (!awake && peep > 0)
    for (const k of sides)
      b.light(blend(ink, 0xffe58a, peep), k * 0.2, seam + 0.01, -s / 2 + 0.035, 0.12, 0.03 * peep, 0.02)
  const hips = sides.flatMap((k) => sides.map((j) => b.out(k * 0.4, low + 0.05, j * 0.38)))
  b.pop()
  if (!awake) return
  // Four short legs with too many toes.
  hips.forEach((h, i) => {
    const k = i < 2 ? -1 : 1,
      j = i % 2 ? 1 : -1,
      f = step(ph + (k * j > 0 ? 0 : PI), 0.3, 0.2, e.move),
      x = mix(k * 0.62, k * 0.5, fly),
      y = ground + f.y + hop * 0.5 + fly * 0.25,
      z = j * 0.52 + f.z - fly * 0.3 * j
    leg(
      b,
      blend(tongue, ink, 0.35),
      blend(tongue, ink, 0.5),
      gums,
      h,
      x,
      y + 0.07,
      z,
      0.26,
      0.28,
      k,
      0.6,
      j * 0.4,
      0.17,
      0.13,
    )
    for (let q = -1; q <= 1; q++)
      b.claw(bone, x + q * 0.06, y + 0.05, z - 0.04, q * 0.4 + k * 0.2, -0.1, -1, 0, -1, 0, 0.24, 0.06)
  })
  b.scatter(0)
}

const sack = 0xb59f74,
  straw = 0xd0b058,
  teal = 0x2d6f70,
  tealDark = 0x1f4f55,
  scarf = 0xcf4a2c,
  scarfDark = 0x96301e,
  wood = 0x5a4334

// Straw double: a dummy off the practice street, dressed from a photograph. The hood, the scarf and the pack are right,
// near enough. The gun is a length of pipe, and it works.
export function double(b: Rig, e: Enemy, m: Motion) {
  const { t, hurt, dead, pop } = m,
    hop = e.hop ?? 0,
    ground = -e.height + hop,
    dash = (e.dodge ?? 0) > 0 ? 1 : 0,
    ready = (e.special ?? 0) > 0 ? 1 - clamp((e.special ?? 0) / 0.34) : 0,
    ph = e.stride * pace(0.42),
    run = e.move,
    stun = e.stun > 0 && !dead ? 1 : 0,
    air = smooth(0.1, 0.6, hop),
    fall = smooth(0, 0.35, dead)
  if (dead > 0.12) b.scatter(smooth(0.12, 1, dead), 2.6, 2, 6, e.p.y - e.height + 0.1, smooth(0.78, 1, dead) * 0.85)
  // It moves like something on strings: the shoulders go first and the rest catches up.
  b.push(
    0,
    hop - fall * 0.7 + abs(sin(ph)) * 0.1 * run - 0.04 * ready,
    0,
    sin(ph) * 0.12 * run,
    clamp(-m.speed * 0.035, -0.3, 0.3) - dash * 0.35 + hurt * 0.18 + pop * 0.08,
    clamp(-m.slide * 0.05, -0.35, 0.35) + sin(t * 1.7) * 0.04 + stun * sin(t * 8) * 0.2,
  )
  // The coat: flared, belted and patched, with straw out at the hem.
  b.part('taper', teal, 0, -0.16, 0.0, 0.92, 0.92, 0.66)
  b.part('taper', tealDark, 0, -0.48, 0.02, 1.0, 0.34, 0.74)
  b.part('cylinder', wood, 0, -0.06, 0, 0.72, 0.1, 0.54)
  b.box(0xd3a24a, 0, -0.06, -0.27, 0.14, 0.13, 0.04)
  b.part('orb', teal, 0, 0.24, 0, 0.82, 0.52, 0.58)
  b.box(blend(teal, bone, 0.3), 0.19, 0.0, -0.305, 0.2, 0.2, 0.02, 0, 0.15)
  for (let i = 0; i < 4; i++)
    b.rod(bone, 0.12 + i * 0.045, 0.12 - (i % 2) * 0.24, -0.32, 0.12 + i * 0.045, 0.06 - (i % 2) * 0.2, -0.32, 0.014)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU,
      l = 0.2 + 0.07 * sin(i * 5.3)
    b.rod(
      i % 3 ? straw : blend(straw, wood, 0.3),
      cos(a) * 0.4,
      -0.6,
      sin(a) * 0.3,
      cos(a) * 0.5 + m.lagX * 0.1,
      -0.6 - l,
      sin(a) * 0.4 + m.lagZ * 0.1,
      0.045,
      false,
      'taper',
    )
  }
  // The pack is a biscuit tin, with a disc painted where the lamp would be.
  b.box(0x8b8468, 0, 0.18, 0.4, 0.46, 0.5, 0.26)
  b.box(iron, 0, 0.18, 0.4, 0.48, 0.06, 0.28)
  b.part('cylinder', 0x7fcfc0, 0, 0.24, 0.54, 0.2, 0.03, 0.2, 0, 0, PI / 2)
  // The head: sacking, tied at the neck, two goggles painted on and one of them running.
  b.push(
    sin(ph) * 0.03 * run,
    0.72,
    -0.04,
    sin(t * 0.9) * 0.12 + stun * sin(t * 6) * 0.5,
    m.gaze * 0.7,
    sin(t * 2.3) * 0.05 + 0.1 + stun * 0.3,
  )
  b.part('orb', sack, 0, 0, 0, 0.5, 0.54, 0.48)
  b.part('dome', teal, 0, 0.13, 0.05, 0.62, 0.44, 0.62, 0, 0, 0.18)
  b.part('orb', tealDark, 0, 0.0, 0.15, 0.6, 0.6, 0.46)
  b.part('cone', teal, 0, 0.34, 0.2, 0.3, 0.34, 0.3, 0, 0, 0.75)
  for (const k of sides) {
    const wide = 1 + ready * 0.25
    b.part('cylinder', ink, k * 0.115, 0.03, -0.225, 0.19 * wide, 0.04, 0.19 * wide, 0, 0, PI / 2)
    b.part(
      'cylinder',
      blend(0xffb35c, 0xfff0c0, ready),
      k * 0.115,
      0.03,
      -0.24,
      0.12 * wide,
      0.04,
      0.12 * wide,
      0,
      0,
      PI / 2,
      true,
    )
  }
  b.rod(ink, 0.14, -0.05, -0.235, 0.15, -0.17, -0.2, 0.022)
  // A mouth sewn shut.
  b.rod(ink, -0.12, -0.13, -0.215, 0.1, -0.15, -0.215, 0.02)
  for (let i = 0; i < 4; i++) b.rod(ink, -0.1 + i * 0.06, -0.1, -0.22, -0.1 + i * 0.06, -0.18, -0.21, 0.014)
  for (let i = 0; i < 6; i++)
    b.rod(straw, (i - 2.5) * 0.06, -0.24, -0.08, (i - 2.5) * 0.11, -0.38 - (i % 2) * 0.05, -0.16, 0.03, false, 'taper')
  b.pop()
  // The scarf, and its two tails dragging behind the way they move.
  b.part('ring', scarf, 0, 0.45, -0.01, 0.6, 0.6, 1.9, 0, 0, PI / 2)
  for (const k of sides) {
    let x = k * 0.12,
      y = 0.46,
      z = 0.24
    for (let j = 1; j <= 4; j++) {
      const X = x + m.lagX * 0.24 + k * 0.05 + sin(t * 3 + j + k) * 0.04,
        Y = y - 0.17 + clamp(abs(m.speed) * 0.02, 0, 0.13) + sin(t * 4 - j) * 0.03,
        Z = z + 0.15 + m.lagZ * 0.18
      b.aim(
        'box',
        j % 2 ? scarf : scarfDark,
        (x + X) / 2,
        (y + Y) / 2,
        (z + Z) / 2,
        X - x,
        Y - y,
        Z - z,
        0,
        0,
        1,
        0.2 - j * 0.01,
        0.27,
        0.045,
      )
      x = X
      y = Y
      z = Z
    }
  }
  // Arms on a broom handle through the shoulders. The right one holds the pipe out; the left swings.
  const kick = pop * 0.22,
    gx = 0.36,
    gy = 0.16 + m.gaze * 0.55 + ready * 0.05,
    gz = -0.62 + kick
  b.rod(wood, -0.5, 0.33, 0.0, 0.5, 0.33, 0.0, 0.07)
  b.limb(teal, 0.4, 0.32, 0, 0.52, 0.1, -0.24, 0.26, teal)
  b.limb(teal, 0.52, 0.1, -0.24, gx + 0.02, gy, gz + 0.12, 0.2, teal)
  b.part('orb', sack, gx, gy, gz + 0.02, 0.17)
  const lx = -0.6 - 0.1 * air,
    ly = -0.12 + air * 0.5 + stun * 0.3 * sin(t * 9),
    lz = -0.12 - sin(ph) * 0.4 * run
  b.limb(teal, -0.4, 0.32, 0, -0.56, 0.08, 0.04 + lz * 0.4, 0.26, teal)
  b.limb(teal, -0.56, 0.08, 0.04 + lz * 0.4, lx, ly, lz, 0.2, teal)
  for (let i = 0; i < 5; i++)
    b.rod(
      straw,
      lx,
      ly,
      lz,
      lx - 0.05 + (i - 2) * 0.05,
      ly - 0.2 - (i % 2) * 0.05,
      lz - 0.05 + (i % 3) * 0.04,
      0.035,
      false,
      'taper',
    )
  b.push(gx, gy, gz, 0, m.gaze * 0.9 + kick * 0.6)
  b.part('cylinder', 0x6f7a80, 0, 0.02, -0.22, 0.14, 0.86, 0.14, 0, 0, PI / 2)
  b.part('cylinder', rust, 0, 0.02, -0.36, 0.17, 0.1, 0.17, 0, 0, PI / 2)
  b.part('cylinder', rust, 0, 0.02, 0.02, 0.17, 0.08, 0.17, 0, 0, PI / 2)
  b.box(wood, 0, -0.08, 0.1, 0.09, 0.2, 0.16, 0, 0, 0.3)
  b.part(
    'orb',
    blend(0x6b3a20, 0xffe0a0, max(ready, pop)),
    0,
    0.02,
    -0.67,
    0.13 + 0.1 * pop,
    0.13 + 0.1 * pop,
    0.08,
    0,
    0,
    0,
    true,
  )
  b.pop()
  const hips = sides.map((k) => b.out(k * 0.18, -0.55, 0))
  b.pop()
  for (const [i, k] of sides.entries()) {
    const f = step(ph + i * PI, 0.42, 0.28, run),
      x = k * 0.2,
      y = ground + f.y * (1 - air) + air * (0.18 + 0.12 * i),
      z = f.z * (1 - air) + (i ? 0.2 : -0.14) * air
    leg(b, wood, wood, sack, hips[i], x, y + 0.24, z, 0.26, 0.3, 0, 0.1, -1, 0.17, 0.14)
    b.part('cylinder', 0x7a4a2c, x, y + 0.22, z, 0.24, 0.3, 0.24)
    b.part('block', 0x7a4a2c, x, y + 0.07, z - 0.07, 0.23, 0.15, 0.4)
    b.part('ring', scarfDark, x, y + 0.34, z, 0.25, 0.25, 0.8, 0, 0, PI / 2)
  }
  b.scatter(0)
}
