import { PI, TAU, clamp, cos, max, sin, smooth } from '../game/math'
import type { Enemy } from '../game/session'
import { bone, blend, hot, ink, iron, rust, sides, steel } from '../render/paint'
import { type Rig, bump, snap } from './beastKit'
import type { Motion } from './beasts'

const plate = 0x7a3b33,
  rim = 0x8a99a3,
  soot = 0x1a222c

// Hunter drone: a hunched hull with one big lens, a gun slung under its chin, two ducted rotors on
// shoulder arms and a stinger boom. It reads at a distance as a dark wedge between two rings with a hot eye.
//
// The shot: through the wind-up it rears back and rises, spreads its rotors to brace, curls the stinger
// under, pushes the gun's barrels out and closes its iris to a point; at the release it snaps its nose
// down onto the mark, the gun kicks and the lens flares. Dying, one rotor fails: it spirals down, strikes
// its own ground and breaks apart there.
export function hunter(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, lamp, pop, hurt, dead } = m
  const shot = e.action === 'volley'
  const stun = e.stun > 0 && !dead ? 1 : 0
  // rear: the anticipation, 0 to 1 over the wind-up and released fast at the shot.
  const rear = shot ? (coil > 0 ? smooth(0, 0.85, coil) : 1 - snap(act * 2.5)) : 0,
    strike = shot && act > 0 ? bump(act, 0, 0.7) : 0,
    kick = max(pop, strike * 0.6)
  // The fall: one rotor stops, the hull spirals down to the highest ground under it and lands 0.35 above it.
  const ground = e.floor ?? e.p.y - e.height
  const fall = smooth(0, 0.5, dead),
    drop = fall * fall * max(0, e.p.y - ground - 0.35),
    spin = fall * fall * 9,
    crash = smooth(0.48, 0.56, dead)
  if (dead > 0.5) b.scatter(smooth(0.5, 1, dead), 2.2, 1.4, 4, ground + 0.12, smooth(0.75, 1, dead) * 0.85)
  // A hover is never still: a slow figure of eight, a nose that leans into the way it goes and into a turn.
  const lean = clamp(-m.speed * 0.05, -0.45, 0.45),
    bank = clamp(-m.slide * 0.06 - m.turn * 0.08, -0.6, 0.6),
    wobble = stun * sin(t * 9.3) * 0.16
  b.push(
    sin(t * 1.3) * 0.07 * (1 - fall) + hurt * 0.08 * (e.uid % 2 ? 1 : -1),
    sin(t * 2.6) * 0.035 * (1 - fall) + rear * 0.22 - strike * 0.12 - drop - stun * 0.25 + hurt * 0.06,
    rear * 0.28 - strike * 0.32 + kick * 0.18 + cos(t * 1.3) * 0.05 * (1 - fall),
    spin + sin(t * 0.8) * 0.06 + clamp(m.turn * 0.04, -0.3, 0.3),
    m.gaze * 0.85 +
      lean +
      rear * 0.32 -
      strike * 0.55 +
      kick * 0.22 +
      hurt * 0.35 -
      stun * 0.3 -
      fall * 0.55 +
      crash * 0.4,
    bank + wobble + fall * 1.3 - crash * 0.9 + hurt * 0.25 * (e.uid % 2 ? -1 : 1),
  )
  b.carry()
  // ----- hull
  b.part('block', iron, 0, 0.02, 0.16, 0.92, 0.58, 1.3)
  b.part('dome', ink, 0, -0.18, 0.12, 0.8, 0.24, 1.1, 0, 0, PI)
  b.part('orb', soot, 0, -0.14, 0.62, 0.62, 0.4, 0.62)
  // a keel under the belly: the sensor pod and the cells that feed the gun, hung on two straps
  b.part('ico', soot, 0, -0.34, 0.06, 0.5, 0.36, 0.74)
  b.part('block', rust, 0, -0.44, 0.12, 0.3, 0.12, 0.46)
  for (const k of sides) b.box(steel, k * 0.2, -0.3, 0.06, 0.05, 0.26, 0.5)
  b.light(blend(0x4a1d18, hot, 0.4 + rear * 0.6), 0, -0.5, 0.3, 0.16, 0.03, 0.1)
  // dorsal plates, overlapping back to front like a beetle's, each with a pale edge
  for (let j = 0; j < 3; j++) {
    const z = -0.26 + j * 0.36,
      y = 0.36 - j * 0.04,
      lift = rear * 0.05 * (2 - j)
    b.part('block', j === 1 ? plate : rust, 0, y + lift - 0.02, z, 0.74 - j * 0.1, 0.1, 0.42, 0, 0, -0.18 - j * 0.06)
    b.box(rim, 0, y + lift + 0.04, z - 0.21, 0.58 - j * 0.1, 0.04, 0.05, 0, 0, -0.18)
  }
  // side armour, scuffed: the left one is a different panel, bolted on later
  for (const k of sides) {
    b.part('wedge', k < 0 ? steel : iron, k * 0.47, 0.02, 0.18, 0.1, 0.44, 0.92, 0, 0, PI)
    b.part('orb', bone, k * 0.53, 0.08, -0.1, 0.06)
    b.part('orb', bone, k * 0.53, 0.08, 0.42, 0.06)
  }
  // vents on the back, glowing a little hotter through the wind-up
  for (let j = 0; j < 3; j++)
    b.light(blend(0x4a1d18, hot, 0.3 + rear * 0.7), (j - 1) * 0.16, 0.24, 0.82, 0.08, 0.05, 0.16)
  // ----- face: a cowl over the lens, cheek plates, an iris that closes as it aims and a flare as it fires
  b.part('dome', ink, 0, 0.22, -0.4, 0.78, 0.34, 0.64, 0, 0, -0.42)
  b.part('cylinder', soot, 0, -0.02, -0.52, 0.6, 0.26, 0.6, 0, 0, PI / 2)
  b.part('ring', steel, 0, -0.02, -0.66, 0.6, 0.6, 0.7)
  for (const k of sides) b.aim('wedge', steel, k * 0.33, -0.04, -0.6, 0, 1, 0, k * 0.4, 0, -1, 0.1, 0.42, 0.3)
  const dim = stun ? blend(lamp, 0x2a1b22, 0.5 + 0.5 * sin(t * 37)) : lamp
  const iris = 0.36 - rear * 0.2 + kick * 0.22
  b.part('orb', dim, 0, -0.02, -0.64, 0.36 + kick * 0.08, 0.36 + kick * 0.08, 0.22, 0, 0, 0, true)
  b.part('ring', ink, 0, -0.02, -0.72, iris + 0.1, iris + 0.1, 0.5)
  b.part(
    'orb',
    blend(dim, 0xfff3c0, rear * 0.8 + kick),
    0,
    -0.02,
    -0.74,
    0.1 + rear * 0.05 + kick * 0.14,
    0.1 + rear * 0.05 + kick * 0.14,
    0.06,
    0,
    0,
    0,
    true,
  )
  for (const k of sides) b.part('orb', dim, k * 0.2, 0.18, -0.6, 0.06, 0.06, 0.06, 0, 0, 0, true)
  // ----- the gun under the chin: twin barrels slide out over the wind-up and kick back at the shot
  const out = rear * 0.22 - kick * 0.16
  b.part('block', soot, 0, -0.3, -0.36, 0.34, 0.2, 0.5)
  for (const k of sides) {
    b.rod(iron, k * 0.08, -0.33, -0.5, k * 0.08, -0.33, -0.9 - out, 0.08)
    b.part('cylinder', rust, k * 0.08, -0.33, -0.6 - out * 0.5, 0.11, 0.1, 0.11, 0, 0, PI / 2)
  }
  if (rear > 0.05 || kick > 0.05) {
    // charge rings round the barrels, a muzzle glow, then the flash
    const r = 0.16 + rear * 0.06
    b.part('ring', lamp, 0, -0.33, -0.78 - out * 0.7, r * 1.4, r, 0.4, 0, 0, 0, true)
    if (kick > 0.05) {
      b.part(
        'cone',
        0xfff3c0,
        0,
        -0.33,
        -1.02 - out - kick * 0.2,
        kick * 0.32,
        kick * 0.5,
        kick * 0.32,
        0,
        0,
        -PI / 2,
        true,
      )
      b.part('orb', 0xfff3c0, 0, -0.33, -0.94 - out, kick * 0.22, kick * 0.22, kick * 0.22, 0, 0, 0, true)
    }
  }
  // ----- shoulder arms and ducted rotors. The ducts tilt with the hover, spread and turn up to brace
  // for the shot, and the left one stops when it dies.
  for (const k of sides) {
    const failed = k < 0 ? fall : 0
    const sx = k * 0.42,
      sy = 0.14,
      sz = 0.1
    const x = k * (0.92 + rear * 0.12 - failed * 0.15),
      y = 0.22 + rear * 0.16 - failed * 0.3,
      z = 0.16 + rear * 0.1
    b.rod(iron, sx, sy, sz, x, y, z, 0.2, false, 'taper')
    b.rod(steel, sx, sy - 0.1, sz + 0.2, x, y - 0.06, z + 0.06, 0.07)
    b.part('orb', rust, sx, sy, sz, 0.24)
    const tilt = clamp(m.speed * 0.05, -0.35, 0.35) - rear * 0.35 + kick * 0.2 + failed * 0.9,
      roll = k * (0.12 + rear * 0.25) + clamp(m.slide * 0.04, -0.3, 0.3)
    b.push(x, y, z, 0, tilt, roll)
    b.part('ring', ink, 0, 0, 0, 0.8, 0.8, 1.9, 0, 0, PI / 2)
    b.part('ring', rust, 0, 0.07, 0, 0.84, 0.84, 0.6, 0, 0, PI / 2)
    b.box(steel, 0, 0, 0, 0.72, 0.03, 0.05)
    b.box(steel, 0, 0, 0, 0.05, 0.03, 0.72)
    b.part('cylinder', soot, 0, 0.02, 0, 0.16, 0.18, 0.16)
    b.part('cone', rust, 0, -0.12, 0, 0.14, 0.14, 0.14, 0, 0, PI)
    // blades: fast and steady, sputtering when stunned, slowing to a stop on the failed side
    const rate = (stun ? 9 + 6 * sin(t * 5) : 31) * (1 - failed * 0.97) * (1 + rear * 0.3)
    const a = (t * rate * k) % TAU
    for (let j = 0; j < 3; j++) b.box(bone, 0, 0.06, 0, 0.68, 0.022, 0.1, a + (j * TAU) / 3, 0.18 * k)
    b.pop()
  }
  // ----- stinger: a boom of plated segments trailing on a spring, curling under and forward for the shot
  let px = 0,
    py = -0.05,
    pz = 0.72
  for (let j = 0; j < 4; j++) {
    const f = (j + 1) / 4
    const nx = m.lagX * f * f * 0.9 + sin(t * 2.3 + j) * 0.03 * (1 - rear),
      ny = -0.08 - f * (0.22 + 0.5 * rear) + m.lagY * f * 0.5 + sin(t * 5 + j) * 0.02 - fall * f * 0.3,
      nz = 0.72 + f * 0.75 * (1 - rear * 0.75) + m.lagZ * f * f * 0.6 - rear * f * f * 0.3
    b.limb(j % 2 ? rust : iron, px, py, pz, nx, ny, nz, 0.2 - j * 0.035, soot)
    if (j < 3)
      b.aim('spike', plate, (px + nx) / 2, (py + ny) / 2 + 0.08, (pz + nz) / 2, 0, 1, 0.4, 0, 0, -1, 0.1, 0.18, 0.12)
    px = nx
    py = ny
    pz = nz
  }
  b.aim('spike', bone, px, py - 0.12, pz - rear * 0.12, 0, -1, -rear * 1.2, 0, 0, -1, 0.1, 0.32, 0.1)
  b.part('orb', lamp, px, py, pz, 0.09 + rear * 0.05, 0.09 + rear * 0.05, 0.09 + rear * 0.05, 0, 0, 0, true)
  // ----- two small hooked legs folded under the belly; they hang in a hover and tuck back at speed
  const tuck = clamp(m.speed * 0.15, 0, 1) * (1 - fall),
    hang = 1 - tuck
  for (const k of sides) {
    const hx = k * 0.22,
      fx = k * 0.3 + m.lagX * 0.2,
      fy = -0.48 - hang * 0.14 + m.lagY * 0.2 + rear * 0.08,
      fz = 0.1 + tuck * 0.32 + m.lagZ * 0.2
    b.rod(steel, hx, -0.28, 0.0, fx, fy, fz, 0.07)
    b.claw(bone, fx, fy, fz, 0, -0.5, -0.4, 0, -1, -0.5, 0.2, 0.05)
  }
  // ----- a whip aerial with a lamp at its tip
  const ax = 0.2 + m.lagX * 0.4,
    az = 0.5 + m.lagZ * 0.4
  b.rod(steel, 0.2, 0.36, 0.42, ax, 0.86, az, 0.03)
  b.part('orb', hot, ax, 0.88, az, 0.07, 0.07, 0.07, 0, 0, 0, sin(t * 4 + e.seed) > -0.4 && !dead)
  b.pop()
  b.scatter(0)
  // a puff where it struck its ground, before the pieces settle
  if (crash > 0 && dead < 0.75) {
    const k = smooth(0.5, 0.75, dead),
      r = 0.6 + k * 1.6
    b.part('ring', 0x8a7f73, 0, -e.height + 0.08, 0, r, r, 0.6 * (1 - k), 0, 0, PI / 2)
  }
}
