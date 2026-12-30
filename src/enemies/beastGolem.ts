import { V, PI, abs, clamp, cos, max, mix, sin, smooth } from '../game/math'
import type { Enemy } from '../game/session'
import { blend, bone, hot, ink, iron, rust, sides, steel } from '../render/paint'
import { type Rig, bump, leg, pace, step } from './beastKit'
import type { Motion } from './beasts'

const enamel = 0xb9b2a6,
  ochre = 0xc28a36,
  soot = 0x1a222c,
  moss = 0x7f8644,
  oxide = 0x7a3b33

// Scrap golem: a hunched heap of wrecks round a lit core, on two short pillar legs. A dead drone's hull is
// its left shoulder and a tractor engine its right; a slab of plating hangs off the left arm for a club and a
// hydraulic grab ends the right. Its head is a sensor dome sunk low between them, with a grille for a jaw.
//
// The crush: both arms go up over its head through the wind-up, the back arches, the core flares and the
// head tips back; at the blow it pitches forward and drives both down into the ground in front, and its
// weight follows them. The rebuild: it kneels, opens its chest, and its loose plates lift and circle it
// before they slam home. Dying, the core gutters, the knees go, it drops on them, and the heap comes apart.
export function golem(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, lamp, hurt, dead } = m
  const ground = -2.02,
    crush = e.action === 'crush' || e.action === 'volley',
    mend = e.action === 'rebuild',
    stun = e.stun > 0 && !dead ? 1 : 0
  const raise = crush ? (coil > 0 ? smooth(0, 0.85, coil) : 1 - smooth(0, 0.14, act)) : 0,
    slam = crush && act > 0 ? smooth(0, 0.14, act) * (1 - smooth(0.55, 1, act)) : 0,
    impact = crush && act > 0 ? bump(act, 0.1, 0.4) : 0,
    kneel = mend ? (coil > 0 ? smooth(0, 0.6, coil) : 1 - smooth(0.85, 1, act)) : 0,
    lift = mend ? (coil > 0 ? smooth(0.4, 1, coil) : 1 - smooth(0.7, 0.9, act)) : 0
  // Plates sit looser the more it has lost.
  const loose = (1 - e.life / e.max) * 0.12 + hurt * 0.1,
    shake = raise * sin(t * 40) * 0.03 + stun * sin(t * 11) * 0.05
  const ph = e.stride * pace(0.8),
    mv = e.move * (1 - stun * 0.5),
    tread = abs(sin(ph)) * 0.16 * mv,
    breath = sin(t * 1.4 + e.seed)
  // Death: the knees buckle onto the ground (0 to .35), then it all comes apart (.35 on).
  const buckle = smooth(0, 0.35, dead),
    gutter = dead > 0 ? 0.5 + 0.5 * sin(t * 31) * (1 - buckle) : 1
  const core = blend(lamp, 0x2a1d1a, max(dead * 1.4 * (1 - gutter * 0.5), stun * (0.5 + 0.4 * sin(t * 23))))
  if (dead > 0.35) b.scatter(smooth(0.35, 1, dead), 2.6, 1.5, 9, e.p.y + ground + 0.3, smooth(0.8, 1, dead) * 0.85)
  const low = tread - kneel * 0.75 - slam * 0.35 - buckle * 0.95 - stun * 0.12 + breath * 0.02
  // ----- legs: short and thick, a plated thigh, a knee cap, a ram down the shin, a wide tracked foot
  for (const k of sides) {
    const s = step(ph + (k > 0 ? 0 : PI), 0.8, 0.42, mv),
      fx = k * (0.86 + buckle * 0.2),
      fy = ground + s.y + kneel * 0 + buckle * 0.1,
      fz = 0.1 + s.z + (k < 0 ? kneel * 0.6 : -kneel * 0.3) - buckle * 0.5
    const hip = new V(k * 0.58, -0.7 + low, 0.05)
    const kn = leg(b, k > 0 ? rust : steel, iron, ink, hip, fx, fy + 0.42, fz, 0.66, 0.8, 0, 0.2, -1, 0.74, 0.66)
    b.part('dome', k > 0 ? enamel : rust, kn.x, kn.y + 0.05, kn.z - 0.24, 0.6, 0.38, 0.42, 0, 0, -1.2)
    b.rod(bone, kn.x + k * 0.3, kn.y - 0.1, kn.z, fx + k * 0.3, fy + 0.5, fz, 0.12)
    b.part('block', ink, fx, fy + 0.2, fz - 0.14, 1.05, 0.4, 1.55)
    b.box(steel, fx, fy + 0.06, fz - 0.14, 1.12, 0.12, 1.4)
    for (let j = -1; j <= 1; j++)
      b.aim('wedge', iron, fx + j * 0.32, fy + 0.14, fz - 0.95, 0, 1, 0, 0, 0, -1, 0.26, 0.28, 0.3)
  }
  // the pelvis: a gearbox
  b.part('hex', iron, 0, -0.72 + low, 0.05, 1.5, 0.66, 1.2)
  b.part('cylinder', rust, 0, -0.72 + low, 0.05, 0.7, 1.66, 0.7, 0, PI / 2)
  // ----- the heap: hunched forward over its legs
  b.push(
    shake,
    low + raise * 0.2 - impact * 0.1,
    -slam * 0.55 + raise * 0.2 + kneel * 0.1,
    sin(ph) * 0.06 * mv,
    0.22 * 0 - 0.12 + raise * 0.38 - slam * 0.75 - kneel * 0.35 + hurt * 0.14 - stun * 0.2 - buckle * 0.3,
    sin(ph) * 0.07 * mv + stun * sin(t * 2.6) * 0.1,
    1 + breath * 0.012,
  )
  b.carry()
  // a barrel chest of plate round the core, open at the front over it
  b.aim('trunk', soot, 0, 0.35, 0.15, 0, 1, 0.05, 0, 0, -1, 2.5, 2.1, 1.9)
  const open = 0.95 + kneel * 0.5 + raise * 0.3 - stun * 0.4
  for (const k of sides) {
    // the chest doors: a car's, one faded white and one rust, hinged at the sides
    b.push(k * 1.02, 0.45, -0.62, k * (0.25 + open * 0.55))
    b.part('block', k < 0 ? enamel : rust, -k * 0.42, 0, 0, 0.86, 1.4, 0.16)
    b.box(k < 0 ? rust : oxide, -k * 0.42, 0.42, -0.06, 0.6, 0.1, 0.08)
    b.part('orb', steel, -k * 0.12, -0.5, -0.07, 0.1)
    b.part('orb', steel, -k * 0.12, 0.5, -0.07, 0.1)
    b.pop()
  }
  // the core in its cage of bent girders, swelling with each breath and flaring for the blow
  const glow = 0.95 + raise * 0.3 + kneel * 0.35 + 0.05 * breath - buckle * 0.3
  b.part('ico', core, 0, 0.42, -0.52, glow, glow, glow * 0.85, t * 0.6, 0, 0, true)
  b.part(
    'orb',
    blend(core, 0xfff3c0, 0.5 + raise * 0.4),
    0,
    0.42,
    -0.72,
    glow * 0.4,
    glow * 0.4,
    glow * 0.3,
    0,
    0,
    0,
    true,
  )
  for (let j = -1; j <= 1; j++) b.part('arc', steel, 0, 0.42 + j * 0.42, -0.42, 1.9, 1.3, 2.3, 0, 0, -PI / 2)
  // a spine of stacked wreck down the back, two exhaust stacks and a cable loop
  for (let j = 0; j < 4; j++)
    b.part(
      j % 2 ? 'hex' : 'block',
      j % 2 ? iron : oxide,
      0,
      1.15 - j * 0.45,
      1.05 + j * 0.06,
      0.95 - j * 0.1,
      0.42,
      0.55,
      j * 0.4,
      (j - 1.5) * 0.1,
      -0.3,
    )
  for (const k of sides) {
    const puff = max(0, sin(t * 2.2 + k)) * 0.1 + raise * 0.15
    b.part('cylinder', ink, k * 0.42, 1.55, 0.95, 0.3, 1.1, 0.3, 0, k * 0.15, -0.35)
    b.part('ring', steel, k * 0.48, 2.08 + puff * 0.2, 0.75, 0.34, 0.34, 0.6, 0, k * 0.15, PI / 2 - 0.35)
    b.part(
      'orb',
      blend(0x4a1d18, hot, 0.4 + raise * 0.6),
      k * 0.48,
      2.06 + puff * 0.3,
      0.76,
      0.2,
      0.1 + puff,
      0.2,
      0,
      0,
      0,
      true,
    )
  }
  b.rod(cord(), -0.9, 0.9, 0.9, 0.2, -0.2, 1.1, 0.12)
  // the left shoulder: a dead drone's hull, its lens dark but for a spark, its rotor ring bent
  const sl = -1.55 - loose
  b.part('dome', enamel, sl, 1.25, 0.05, 1.9, 1.3, 1.8, 0, 0.3)
  b.part('dome', rust, sl - 0.05, 1.62, 0.1, 1.2, 0.5, 1.1, 0, 0.3)
  b.part('ring', ink, sl - 0.15, 1.72, 0.25, 1.3, 1.25, 1.6, 0.2, 0.3, PI / 2 + 0.2)
  b.part('orb', soot, sl - 0.35, 1.2, -0.75, 0.5, 0.5, 0.3)
  b.part('orb', hot, sl - 0.35, 1.2, -0.88, 0.16, 0.16, 0.1, 0, 0, 0, sin(t * 3 + e.seed) > 0.3 && !dead)
  // the right shoulder: a tractor engine block with its fan and two pipes
  const sr = 1.5 + loose
  b.part('block', rust, sr, 1.3, 0.05, 1.35, 1.5, 1.6, 0, -0.18)
  b.part('cylinder', ink, sr + 0.1, 1.35, -0.82, 1.05, 0.14, 1.05, 0, -0.18, PI / 2)
  b.part('cylinder', steel, sr + 0.1, 1.35, -0.84, 0.18, 0.2, 0.18, 0, 0, PI / 2)
  for (let j = 0; j < 3; j++)
    b.box(steel, sr + 0.1, 1.35, -0.88, 0.9, 0.05, 0.12, 0, t * 3 * (e.alert ? 2 : 0.5) + (j * PI) / 3, PI / 2)
  for (const k of sides) b.part('cylinder', ink, sr + k * 0.38, 2.1, 0.4, 0.24, 0.8, 0.24, 0, -0.2, 0.3)
  // moss and grass in the seams: it has stood out on the island a long time
  b.part('dome', moss, sl + 0.2, 1.85, 0.4, 0.9, 0.22, 0.7, 0.4, 0.2)
  b.part('dome', moss, 0.3, 1.35, 1.05, 0.8, 0.2, 0.6, 0, 0, -0.6)
  // loose plates riding the heap: they rattle when struck, and lift and circle it while it rebuilds
  for (let i = 0; i < 5; i++) {
    const a = -1.4 + i * 0.7 + lift * (t * 2.4 + i),
      r = 1.25 + loose * 2 + lift * 1.3,
      y = 0.1 + ((i * 0.37) % 1) * 1.2 + lift * (0.9 + 0.3 * sin(t * 4 + i)) + hurt * 0.08 * sin(i * 7 + t * 40)
    b.part(
      i % 3 === 0 ? 'block' : i % 3 === 1 ? 'wedge' : 'hex',
      i % 3 === 1 ? steel : i % 2 ? enamel : rust,
      sin(a) * r,
      y,
      cos(a) * r * 0.9,
      0.8,
      0.62,
      0.28,
      a + PI / 2,
      i * 0.4 + lift * t * 3,
      0.2,
    )
  }
  const shoulders = [b.out(-1.55, 0.95, 0), b.out(1.5, 0.95, 0)]
  // ----- the head: a sensor dome sunk between the shoulders under a brow of plate, a grille jaw that drops
  // as it roars into the swing
  const roar = max(raise, kneel * 0.6, hurt * 0.5)
  b.push(
    0,
    1.32 - kneel * 0.1,
    -0.75,
    clamp(m.turn * 0.15, -0.5, 0.5) + sin(t * 0.7) * 0.15 * (1 - raise),
    m.gaze * 0.7 + raise * 0.45 - slam * 0.3 - stun * 0.5 + hurt * 0.3 - buckle * 0.6,
    stun * sin(t * 1.9) * 0.4,
  )
  b.part('dome', steel, 0, 0.12, 0, 0.95, 0.66, 0.95)
  b.part('block', rust, 0, 0.36, -0.22, 1.1, 0.22, 0.6, 0, 0, -0.2)
  b.part('cylinder', soot, 0, 0, -0.38, 0.62, 0.22, 0.62, 0, 0, PI / 2)
  b.part('ring', ink, 0, 0, -0.46, 0.62, 0.62, 0.5)
  const eye = 0.26 + roar * 0.08
  b.part('orb', core, 0, 0, -0.48, eye, eye, 0.2, 0, 0, 0, true)
  b.push(0, -0.2, -0.2, 0, -roar * 0.7 - 0.08)
  b.part('block', iron, 0, -0.08, -0.3, 0.78, 0.18, 0.5)
  for (let j = -2; j <= 2; j++) b.box(steel, j * 0.13, -0.08, -0.56, 0.05, 0.16, 0.05)
  b.pop()
  b.pop()
  b.pop()
  // ----- arms: long, hanging to the knuckles, and swinging against the stride
  for (const k of sides) {
    const i = k < 0 ? 0 : 1,
      s = step(ph + i * PI, 0.8, 0, mv)
    let hx = k * 2.1,
      hy = -0.7 + low,
      hz = -0.45 - s.z * 0.7
    const to = (x: number, y: number, z: number, f: number) => {
      hx = mix(hx, x, f)
      hy = mix(hy, y, f)
      hz = mix(hz, z, f)
    }
    to(k * 0.85, 4.1, 0.6, raise)
    to(k * 0.75, ground + 0.75, -2.5, slam)
    to(k * 1.05, ground + 0.4, -1.3, kneel)
    to(k * 1.6, ground + 0.6, -0.6, buckle)
    hy = max(hy, ground + 0.45)
    const sh = shoulders[i]
    const el = leg(b, iron, k < 0 ? steel : iron, ink, sh, hx, hy, hz, 1.3, 1.5, k, -0.2, 1, 0.68, 0.05)
    if (k < 0) {
      // the club: a slab of plating on the forearm and a fist of fused scrap
      b.rod(enamel, el.x, el.y, el.z, hx, hy, hz, 1.05, false, 'box')
      b.rod(rust, el.x - 0.36, el.y, el.z, hx - 0.36, hy, hz, 0.4, false, 'box')
      b.part('ico', rust, hx, hy - 0.15, hz, 1.45, 1.35, 1.45, t * 0.2)
      b.part('ico', iron, hx + 0.3, hy - 0.4, hz - 0.3, 0.8, 0.8, 0.8, 1)
      b.part('orb', steel, el.x, el.y, el.z, 0.7)
    } else {
      // the grab: a hydraulic forearm and three hooked fingers that open as the arm goes up
      b.rod(steel, el.x, el.y, el.z, hx, hy, hz, 0.62, false, 'hex')
      b.rod(bone, el.x + 0.3, el.y + 0.2, el.z, mix(el.x, hx, 0.8) + 0.3, mix(el.y, hy, 0.8), mix(el.z, hz, 0.8), 0.14)
      b.part('cylinder', ink, hx, hy, hz, 0.8, 0.4, 0.8)
      const spread = 0.35 + raise * 0.6 - slam * 0.3
      for (let j = -1; j <= 1; j++)
        b.claw(
          steel,
          hx + j * 0.28,
          hy - 0.15,
          hz - 0.15,
          j * spread,
          -0.45,
          -1 + abs(j) * 0.3,
          -j * 0.4,
          -1,
          0.3,
          0.9,
          0.26,
        )
    }
  }
  b.scatter(0)
  // the ground breaks where the blow lands
  if (impact > 0.05) {
    const r = 1 + impact * 2.4
    b.part('ring', 0x8a7f73, 0, ground + 0.08, -2.5, r, r, 0.7 * impact, 0, 0, PI / 2)
    for (let j = 0; j < 5; j++) {
      const a = j * 1.26 + 0.4
      b.part(
        'wedge',
        0x6b6358,
        cos(a) * r * 0.6,
        ground + 0.15 + impact * 0.25,
        -2.5 + sin(a) * r * 0.6,
        0.4,
        0.3 * impact,
        0.5,
        a,
      )
    }
  }
}
const cord = () => 0x2a2238
