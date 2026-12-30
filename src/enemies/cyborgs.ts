import { V, PI, abs, clamp, cos, hypot, max, min, mix, sin, smooth, atan2 } from '../game/math'
import { hot, bone, ink, rust, steel, iron, ice, blend, sides } from '../render/paint'
import { Rig, bend, bump, pace, step } from './beastKit'
import type { Motion } from './beasts'
import type { Enemy } from '../game/session'

// The facility's cyborg soldiers and their shielded heavy: the same parts as ever, now hung on a
// skeleton. Hips carry the legs and sway with the stride; a waist twists and leans against them;
// a neck and head lead the turn; and both arms are solved to the rifle, which is carried low,
// shouldered through the wind-up, kicked by each shot of the burst and lowered afterwards.
const black = 0x111421,
  lacquer = 0x7f3845,
  lead = 0x393447,
  tin = 0xa5907c,
  skin = 0x86655d,
  cord = 0xb24d46

// The simulation's own numbers (encounters.ts) when this was drawn. The windup and the release are
// read from the enemy as it fires, and the pause before the next decision is noticed as the volley
// ends; these stand in until the first volley has been seen.
const BURST = 0.46,
  REST = { Soldier: 1.86, Guard: 2.06 }

// What the art remembers between frames: which way the feet were last stepping.
interface Mind {
  t: number
  dx: number
  dz: number
  firing: boolean
  rest: number
}
const minds = new WeakMap<Enemy, Mind>()
// Which way the feet should step, smoothed and remembered while the body is standing: x to its right,
// z backwards, so a body running forward steps along (0, -1) and one backpedalling along (0, 1).
export function recall(e: Enemy, m: Motion) {
  let s = minds.get(e)
  if (!s) {
    const rest = e.type === 'Guard' ? REST.Guard : REST.Soldier
    minds.set(e, (s = { t: m.t, dx: 0, dz: -1, firing: false, rest }))
  }
  const dt = m.t - s.t
  s.t = m.t
  // the first frame after a volley shows how long the simulation will wait before the next one
  const firing = e.action === 'volley'
  if (s.firing && !firing && e.action === 'none' && e.cd > 0.2) s.rest = e.cd
  s.firing = firing
  if (dt < 0 || dt > 0.25) {
    s.dx = 0
    s.dz = -1
    return s
  }
  const v = hypot(m.speed, m.slide)
  if (v > 0.45) {
    const k = clamp(dt * 14),
      nx = m.slide / v,
      nz = -m.speed / v
    s.dx = mix(s.dx, nx, k)
    s.dz = mix(s.dz, nz, k)
    const l = hypot(s.dx, s.dz) || 1
    s.dx /= l
    s.dz /= l
  }
  return s
}

const hip = new V(),
  knee = new V(),
  ank = new V(),
  hand = new V(),
  elbow = new V()
const kneeAt: V[] = [new V(), new V()],
  hips: V[] = [new V(), new V()],
  feet: V[] = [new V(), new V()],
  grips: V[] = [new V(), new V()]

export function cyborg(b: Rig, e: Enemy, m: Motion) {
  const guard = e.type === 'Guard',
    { t, charge, pop, lamp } = m
  const mind = recall(e, m),
    rest = mind.rest,
    burst = e.action === 'volley' && e.duration > 0 ? e.duration : BURST
  const dead = m.dead,
    stunned = e.stun > 0,
    flinch = e.hurt * (1 - dead)
  const back = e.uid % 2 ? 1 : -1 // which way a hit turns the body, and which way it falls
  const ground = -e.height

  // The rifle: lowered across the body, shouldered through the windup, kicked by each shot.
  const volley = e.action === 'volley'
  let aim = 0,
    kick = 0
  if (volley) {
    aim = e.elapsed < e.windup ? smooth(0, 0.78, m.coil) : 1
    if (e.elapsed >= e.windup) {
      const s = e.elapsed - e.windup
      for (let k = 0; k < 3; k++) {
        const u = s - (k * burst) / 3
        if (u >= 0) kick = max(kick, (1 - clamp(u / 0.17)) ** 2)
      }
    }
  } else if (e.cycle > 0 && !stunned) {
    const since = rest - e.cd
    aim = since < 0 ? 0 : 1 - smooth(0.26, 0.7, since)
  }
  if (stunned) aim = 0
  // The shield opens for the same moments that the simulation lets shots through.
  const open = guard
    ? stunned
      ? 1
      : volley
        ? smooth(0, 0.27, e.elapsed)
        : e.cycle === 0
          ? 0
          : 1 - smooth(0.25, 0.57, rest - e.cd)
    : 0
  const ready = volley ? smooth(0.4, 1, m.coil) : 0

  // Gait: a foot planted for half a cycle, matched to the ground the body really covers, along
  // whichever way it is really going. Strafing steps sideways and backpedalling steps backwards.
  const limp = max(dead, stunned ? 0.7 : 0)
  const reach = guard ? 0.5 : 0.62,
    lift = guard ? 0.2 : 0.3
  const mv = clamp(e.move * (1 - limp) * (1 - aim * 0.8))
  const ph = e.stride * pace(reach)
  const sway = -sin(ph) * (guard ? 0.07 : 0.05) * mv,
    thump = 0.5 - 0.5 * cos(2 * ph)
  const fwd = clamp(m.speed / 4, -0.5, 1),
    side = clamp(m.slide / 4, -0.6, 0.6)
  const breath = sin(t * 1.9 + e.seed) * 0.014
  // Standing, it shifts its weight from foot to foot, rolls its shoulders and watches around it.
  const idle = (1 - mv) * (1 - aim) * (1 - limp)
  const shift = sin(t * 0.7 + e.seed) * idle
  const pelvis = cos(ph) * (guard ? 0.1 : 0.14) * mv
  const lean = -fwd * 0.12 - aim * 0.07 - (stunned ? 0.2 : 0)
  const crouch = (guard ? 0.1 : 0.06) + aim * 0.1 + (1 - mv) * 0.025 + kick * 0.03 + limp * 0.22

  // Death: the knees go, the body folds over the hips and lies where it fell.
  const fall = smooth(0.12, 0.78, dead),
    buckle = smooth(0, 0.3, dead),
    pitchDead = back * fall * (PI / 2 - 0.12)
  const bodyLow = buckle * 0.3 + smooth(0.25, 0.8, dead) * 0.62

  // ----- hips and everything above them
  const hipY = -0.3 - crouch - mv * 0.07 + thump * 0.07 * mv - bodyLow + breath
  const hipZ = flinch * 0.07 + kick * 0.04 + fall * back * 0.7
  b.push(
    sway - side * 0.03 + shift * (guard ? 0.05 : 0.07),
    hipY,
    hipZ,
    pelvis,
    lean - flinch * 0.05 + pitchDead - (stunned ? sin(t * 9) * 0.03 : 0),
    -side * 0.1 + sin(ph) * 0.025 * mv + flinch * back * 0.08 + (stunned ? sin(t * 4.1) * 0.1 : 0) - shift * 0.04,
  )
  b.part('ico', lead, 0, 0.02, 0.06, guard ? 0.82 : 0.56, 0.36, 0.5)
  b.part('cylinder', black, 0, 0.1, 0.03, guard ? 0.84 : 0.58, 0.1, 0.54)
  // a belt of pouches, and a groin plate
  for (const k of sides) b.part('block', tin, k * (guard ? 0.36 : 0.26), 0.06, -0.14, 0.14, 0.16, 0.12, k * 0.3)
  b.part('block', lead, 0.06, 0.05, 0.3, 0.2, 0.18, 0.12)
  b.part('wedge', lacquer, 0, -0.12, -0.2, guard ? 0.34 : 0.24, 0.22, 0.12, 0, 0, PI)
  for (let i = 0; i < 2; i++) {
    const k = i ? 1 : -1
    hips[i].copy(b.out(k * (guard ? 0.2 : 0.16), -0.1, 0.07))
  }

  // Waist: turns against the hips and bows into the shot.
  const twist =
    -pelvis * 0.85 +
    clamp(m.turn * 0.03, -0.25, 0.25) +
    back * flinch * 0.18 +
    side * 0.06 +
    sin(t * 0.5 + 1 + e.seed) * 0.1 * idle
  const bow =
    m.gaze * 0.3 - aim * 0.1 + flinch * 0.32 + kick * 0.1 - fall * 0.1 + (stunned ? 0.45 + sin(t * 6.1) * 0.05 : 0)
  b.push(0, 0.3, 0, twist, bow, back * flinch * 0.06 - side * 0.05)
  const y = 0
  b.part('ico', black, 0, y, 0.1, guard ? 1.22 : 0.91, 1.22, 0.74)
  b.part('trunk', lead, 0, y + 0.22, 0.12, guard ? 1.1 : 0.82, 0.7, 0.62)
  // what is left of the person: a neck between the collar and the helmet, and a cable into it
  b.part('limb', skin, 0.03, y + 0.62, -0.04, 0.24, 0.3, 0.24)
  b.rod(cord, 0.12, y + 0.45, 0.1, 0.1, y + 0.72, 0.02, 0.06)
  b.box(lead, 0, y + 0.48, 0.22, 0.62, 0.67, 0.64, 0, 0, 0.14)
  b.part('wedge', guard ? tin : lacquer, 0, y + 0.25, -0.28, guard ? 1.09 : 0.79, 0.65, 0.54, 0, 0, 0.29)
  // the chest strip brightens as the shot is made ready
  b.rod(hot, 0, y - 0.17, -0.29, 0, y + 0.29, -0.41, 0.05 + 0.03 * ready, true)
  if (guard) b.part('wedge', lacquer, 0, y + 0.97 + 0.04 * open, 0.053, 0.68, 0.23, 0.73, 0, 0, 0.23)
  // the antenna whips, and the canister on the back swings as a pendulum
  const wx = m.lagX * 0.6 + sin(t * 6.3 + e.seed) * 0.018,
    wz = m.lagZ * 0.6 + sin(t * 5.1) * 0.012
  const mx = -0.35 + wx * 0.5,
    mz = 0.375 + wz * 0.5
  b.rod(steel, -0.31, y + 0.28, 0.38, mx, y + 0.74, mz, 0.071)
  b.rod(steel, mx, y + 0.74, mz, -0.39 + wx * 1.4, y + 1.19, 0.37 + wz * 1.4, 0.06)
  b.light(hot, -0.39 + wx * 1.4, y + 1.17, 0.37 + wz * 1.4, 0.057, 0.12, 0.058)
  b.rod(lacquer, 0.22, y + 0.23, 0.31, 0.29 + m.lagX * 0.35, y - 0.42, 0.44 + m.lagZ * 0.4, 0.25)

  // Head: leads the body's turn, finds the target, and snaps back at a hit.
  const scan = (volley ? 0 : 1) * (sin(t * 0.8 + e.seed) * 0.2 + sin(t * 1.9 + e.seed * 2) * 0.07 * idle)
  b.push(
    0.05,
    y + 0.79,
    -0.085,
    clamp(m.turn * 0.05, -0.4, 0.4) + scan - twist * 0.5 + back * flinch * 0.3 + (stunned ? sin(t * 5) * 0.2 : 0),
    m.gaze * 0.6 + 0.12 - aim * 0.1 - flinch * 0.35 + kick * 0.14 + (stunned ? -0.35 : 0) - lean * 0.6 + fall * 0.2,
    sin(t * 1.1) * 0.02 + side * 0.08 + (stunned ? 0.18 : 0),
  )
  const glass = stunned ? blend(hot, 0x2a1b22, 0.5 + 0.5 * sin(t * 31)) : lamp
  // a helmet with a crest, a visor slot, a rebreather and ear modules; the jaw under it is still skin
  b.part('orb', skin, 0.02, -0.17, -0.06, 0.32, 0.24, 0.34)
  b.part('block', steel, 0, 0.05, 0.02, 0.52, 0.5, 0.6, 0, 0, 0.1)
  b.part('block', lacquer, 0, 0.3, 0.06, 0.07, 0.14, 0.52, 0, 0, 0.1)
  b.box(black, 0, -0.05, -0.235, 0.54, 0.2, 0.22, 0, 0, 0.07)
  b.light(blend(glass, 0xfff3c0, ready * 0.6), 0.022, -0.034, -0.36, 0.39, 0.071 + ready * 0.03, 0.028)
  for (const k of sides) b.part('cylinder', lead, k * 0.27, -0.02, 0.02, 0.18, 0.1, 0.18, 0, k * (PI / 2))
  b.part('cylinder', tin, 0.07, -0.22, -0.23, 0.2, 0.16, 0.2, 0, 0, PI / 2)
  b.part('ring', black, 0.07, -0.22, -0.31, 0.16, 0.16, 0.5)
  b.rod(black, 0.14, -0.27, -0.18, 0.2, -0.5, 0.0, 0.05)
  b.pop()

  // Rifle: carried low and across, brought up to the shoulder to fire. Stunned or dying, the left
  // hand lets go and the right one lets it hang.
  const drop = max(stunned ? 0.85 : 0, smooth(0, 0.25, dead))
  const gx = mix(guard ? 0.1 : 0.42, guard ? 0.05 : 0.26, aim),
    gy = mix(-0.16, 0.22, aim) - (1 - aim) * mv * thump * 0.05,
    gz = mix(-0.5, -0.42, aim) + kick * 0.24 * (guard ? 0.8 : 1) + (1 - aim) * mv * sin(ph) * 0.04
  const target = hypot(e.target.x - e.p.x, e.target.z - e.p.z)
  const lookup = volley ? clamp(atan2(e.target.y - e.p.y, max(3, target)), -0.8, 1) - m.gaze * 0.3 : 0
  b.push(
    mix(gx, 0.62, drop),
    mix(gy, -0.72, drop),
    mix(gz, -0.2, drop),
    mix(mix(guard ? 0 : -0.24, -0.015, aim), 0.15, drop),
    mix(mix(-0.28, lookup, aim) + kick * 0.13 + flinch * 0.15, -1.15, drop),
    mix(mix(-0.06, 0, aim), 0.1, drop),
  )
  b.box(iron, 0, 0, 0, 0.34, 0.33, 0.91)
  b.box(guard ? steel : rust, 0, 0.08, -0.27, 0.29, 0.25, 0.71)
  b.rod(black, 0, 0, -0.49, 0, 0, -0.89, 0.21)
  b.rod(lamp, 0, 0, -0.91, 0, 0, -0.95 - 0.37 * pop - 0.04 * ready, 0.132 + pop * 0.15, true)
  if (pop > 0.3) b.part('oct', lamp, 0, 0, -1.05 - 0.37 * pop, 0.34 * pop, 0.34 * pop, 0.5 * pop, 0, 0, 0, true)
  // the sight and the cell: a lit strip that fills as the burst approaches
  b.light(lamp, 0, 0.23, -0.12, 0.07, 0.04, 0.3 + 0.2 * ready)
  grips[0].copy(b.out(0.02, -0.15, 0.28))
  grips[1].copy(b.out(-0.04, -0.2, -0.36))
  b.pop()

  // Arms, solved to the rifle: the right on the grip, the left under the barrel.
  for (let i = 0; i < 2; i++) {
    const k = i ? 1 : -1,
      sx = k * (guard ? 0.6 : 0.45),
      sy = 0.33 + 0.05 * aim - flinch * 0.04
    const grip = k > 0 ? grips[0] : grips[1],
      slack = k > 0 ? 0 : drop
    hand.set(
      mix(grip.x, k * 0.62 + sway * 2, slack),
      mix(grip.y, -0.55 - 0.12 * sin(t * 3 + i), slack),
      mix(grip.z, 0.1 + 0.2 * sin(t * 2.2 + i * 2), slack),
    )
    // the shoulder plate sits on the joint and rides up as the rifle comes to the cheek
    b.part('orb', black, k * (guard ? 0.6 : 0.46), sy, 0.02, guard ? 0.34 : 0.28)
    b.part(
      'block',
      guard ? tin : k > 0 ? lacquer : steel,
      k * (guard ? 0.64 : 0.5),
      sy + 0.13,
      0.012,
      guard ? 0.6 : 0.4,
      0.2,
      guard ? 0.62 : 0.5,
      0,
      -0.42 * k,
    )
    b.box(black, k * (guard ? 0.7 : 0.55), sy + 0.02, -0.02, 0.06, 0.12, guard ? 0.5 : 0.4, 0, -0.42 * k)
    b.box(black, k * (guard ? 0.58 : 0.44), sy + 0.16, 0.21, 0.16, 0.18, 0.21)
    elbow.copy(bend(sx, sy, 0.02, hand.x, hand.y, hand.z, 0.52, 0.62, k * 0.7, -1, 0.35))
    b.rod(black, sx, sy, 0.02, elbow.x, elbow.y, elbow.z, guard ? 0.3 : 0.26, false, 'limb')
    b.part('orb', lead, elbow.x, elbow.y, elbow.z, guard ? 0.24 : 0.2)
    b.rod(iron, elbow.x, elbow.y, elbow.z, hand.x, hand.y, hand.z, guard ? 0.26 : 0.22, false, 'taper')
    // a bracer on the forearm
    b.rod(
      k > 0 ? lacquer : tin,
      mix(elbow.x, hand.x, 0.3),
      mix(elbow.y, hand.y, 0.3),
      mix(elbow.z, hand.z, 0.3),
      mix(elbow.x, hand.x, 0.75),
      mix(elbow.y, hand.y, 0.75),
      mix(elbow.z, hand.z, 0.75),
      guard ? 0.3 : 0.26,
      false,
      'hex',
    )
    b.part('block', black, hand.x, hand.y, hand.z, 0.18, 0.2, 0.22)
  }

  // The Guard's two leaves: a wall in front of the body that slides open and flares to fire.
  if (guard) {
    const clang = flinch * (1 - open)
    for (const k of sides) {
      const sx = k * (0.48 + open * 0.69),
        sz = -0.76 + 0.29 * open + clang * 0.14,
        fall2 = fall * k * 0.5
      b.push(
        sx,
        -0.03 - fall * 0.3,
        sz,
        -k * 0.17 * (1 - fall) + k * fall * 0.6,
        clang * 0.3 + sin(ph) * 0.02 * mv,
        k * (0.26 * open + fall2) + sin(t * 1.3 + k) * 0.01,
      )
      b.box(ink, 0, 0, 0, 0.96, 2.21, 0.28)
      b.box(skin, 0, 0.21, -0.12, 0.85, 1.72, 0.28)
      for (let j = -1; j <= 1; j++) {
        b.box(lead, 0, j * 0.56 + 0.15 - 0.03 + 0.03, -0.26, 0.69, 0.49, 0.24, 0, 0, 0)
        b.light(open > 0.42 ? hot : ice, 0, j * 0.56 + 0.063, -0.39, 0.53, 0.041, 0.043)
      }
      b.pop()
      b.rod(steel, k * 0.52, 0.15, -0.35, sx, -0.16, sz, 0.18)
    }
  }
  b.pop()
  b.pop()

  // ----- legs, from the hips to feet planted on the ground
  for (let i = 0; i < 2; i++) {
    const k = i ? 1 : -1,
      p = step(ph + (i ? PI : 0), reach, lift, mv)
    // feet stand wider, left one forward and right one back, to fire
    const rx0 = k * (guard ? 0.44 : 0.36) + k * aim * 0.06,
      rz0 = aim * (k < 0 ? -0.3 : 0.26)
    const stepX = -mind.dx * p.z,
      stepZ = -mind.dz * p.z
    let fx = rx0 + stepX,
      fy = ground + 0.16 + p.y * (1 - dead),
      fz = rz0 + stepZ
    // a foot is lifted when the stance changes
    if (volley || aim > 0) fy += (k > 0 ? 1 : 0) * 0.1 * bump(aim)
    const squat = dead
    fx = mix(fx, k * 0.55, squat)
    fz = mix(fz, k * 0.3 - back * 0.4, squat)
    fy = mix(fy, ground + 0.16, squat)
    feet[i].set(fx, fy, fz)
    hip.copy(hips[i])
    const kn = bend(hip.x, hip.y, hip.z, fx, fy, fz, 0.64, 0.64, k * 0.15, 0.18, -1)
    kneeAt[i].copy(kn)
    b.rod(lead, hip.x, hip.y, hip.z, kn.x, kn.y, kn.z, guard ? 0.4 : 0.3, false, 'limb')
    b.part('orb', lead, kn.x, kn.y, kn.z, guard ? 0.3 : 0.23)
    b.rod(steel, kn.x, kn.y, kn.z, fx * 1.0, fy, fz, 0.17, false, 'taper')
    // a shin guard down the front of the shin
    b.rod(
      black,
      mix(kn.x, fx, 0.2),
      mix(kn.y, fy, 0.2),
      mix(kn.z, fz, 0.2) - 0.08,
      mix(kn.x, fx, 0.8),
      mix(kn.y, fy, 0.8),
      mix(kn.z, fz, 0.8) - 0.08,
      guard ? 0.22 : 0.17,
      false,
      'hex',
    )
    // the knee plate follows the knee's own bend
    b.part('wedge', k > 0 ? lacquer : iron, kn.x, kn.y, kn.z - 0.12, 0.33, 0.39, 0.31, 0, 0, -0.5)
    // the foot: heel down, toe up on the swing's end, toe down at the start of the lift
    const swing = p.down ? 0 : 1,
      toe = swing ? (p.y > 0.02 ? -0.12 : 0) : 0
    const toeY = fy - 0.09 - toe * 0.3
    ank.set(fx * 1.06, fy, fz)
    b.aim(
      'boot',
      black,
      fx * 1.04,
      fy - 0.06,
      fz - 0.1,
      0,
      1,
      -(fy - toeY - 0.09) * 2,
      0,
      0,
      -1,
      guard ? 0.3 : 0.26,
      0.22,
      0.46,
    )
    if (guard) b.rod(bone, ank.x, fy - 0.03, fz + 0.12, ank.x, fy - 0.05, fz + 0.2, 0.1)
  }
}
