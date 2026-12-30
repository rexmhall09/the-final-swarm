import { V, PI, abs, clamp, cos, max, mix, sin, smooth } from '../game/math'
import type { Enemy } from '../game/session'
import { bone, hot, ink, iron, rust, sides, steel } from '../render/paint'
import { type Rig, bend, bump, pace, snap, step } from './beastKit'
import type { Motion } from './beasts'
import { recall } from './cyborgs'

const shell = 0x7d3a48,
  shellDark = 0x5a2734,
  hide = 0x3b2a37,
  belly = 0x8a5a4c,
  tendon = 0xc4573f,
  loam = 0x33292a,
  gum = 0x93402f

const hipAt: V[] = [new V(), new V(), new V(), new V()],
  ankle = new V()

// Crawler: a low hound with a plated, humped back, a wedge of a skull on a thick neck, a jaw that drops on a
// lit throat, hooked mandibles, and a barbed tail. Two in three have been fitted with a canister on the back,
// a lens for one eye and a piston for a hind leg.
//
// The bite: it gathers its forelegs under it, drops its head and opens its jaw over the wind-up, then throws
// itself forward and snaps shut. The spit: it rises onto its hind legs and fills its throat, which lights,
// then thrusts its head out. Dying, it is thrown over onto its back and its legs curl in.
export function crawler(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, lamp, hurt, dead, pop } = m
  const cyborg = e.uid % 3 !== 0,
    bite = e.action === 'bite',
    spit = e.action === 'volley',
    stun = e.stun > 0 && !dead ? 1 : 0,
    ground = -0.71
  const flip = smooth(0.05, 0.45, dead),
    curl = smooth(0.12, 0.6, dead),
    gone = smooth(0.82, 1, dead)
  const w = smooth(0, 1, coil),
    lunge = bite ? snap(act * 3.4) * (1 - smooth(0.45, 1, act)) : 0,
    gather = bite ? (coil > 0 ? w : 1 - smooth(0, 0.25, act)) : 0,
    rear = spit ? (coil > 0 ? w : 1 - smooth(0.1, 0.7, act)) : 0,
    thrust = spit && act > 0 ? bump(act, 0, 0.5) : 0
  const open = clamp(
    bite
      ? coil > 0
        ? smooth(0, 0.7, coil)
        : 1 - smooth(0, 0.2, act)
      : 0.1 + 0.07 * sin(t * 2.3) + rear * 0.75 + thrust * 0.3 + stun * 0.3 + curl * 0.6 + hurt * 0.3,
  )
  const ph = e.stride * pace(0.42),
    mv = e.move * (1 - stun * 0.6),
    bob = abs(sin(ph)) * 0.06 * mv + sin(t * 2.1) * 0.012,
    breath = sin(t * 2.1 + e.seed)
  const way = recall(e, m)
  const undulate = sin(ph) * mv
  const side = e.uid % 2 ? 1 : -1
  // ----- the whole animal: thrown up and over onto its back when it dies, then flattened into the ground
  b.push(0, bump(dead, 0, 0.45) * 0.6 - flip * 0.1 - gone * 0.3, 0, 0, 0, flip * PI * side, 1, 1 - gone * 0.7, 1)
  // ----- body: crouches and leans back for the bite, rears for the spit, flinches from a hit, sags when stunned
  b.push(
    stun * sin(t * 3.1) * 0.06,
    bob - gather * 0.16 + lunge * 0.08 + rear * 0.2 - hurt * 0.06 - stun * 0.14,
    gather * 0.22 - lunge * 0.6 + rear * 0.12 - thrust * 0.1 - pop * 0.1 + hurt * 0.1,
    undulate * 0.08 - clamp(m.turn * 0.02, -0.2, 0.2) + hurt * 0.12 * side,
    -gather * 0.16 + lunge * 0.14 + rear * 0.45 - thrust * 0.12 + hurt * 0.14 - stun * 0.08,
    sin(ph) * 0.05 * mv - clamp(m.slide * 0.02, -0.15, 0.15) + stun * sin(t * 2.3) * 0.12,
    1 + breath * 0.012,
    1 + breath * 0.02,
    1,
  )
  b.carry()
  // torso: chest-heavy, the belly paler, the back humped under plates
  b.aim('limb', hide, 0, -0.06, 0.12, 0, 0.08, 1, 0, -1, 0, 0.98, 1.72, 0.72)
  b.aim('limb', belly, 0, -0.2, 0.0, 0, 0.12, 1, 0, -1, 0, 0.66, 1.3, 0.4)
  for (let j = 0; j < 4; j++) {
    const z = -0.38 + j * 0.34,
      lift = 0.3 - abs(j - 1.2) * 0.05 + breath * 0.01 * (j % 2 ? 1 : -1),
      s = 1.12 - abs(j - 1.3) * 0.16
    b.part('dome', j % 2 ? shellDark : shell, 0, lift, z, s, 0.5 - abs(j - 1.3) * 0.06, 0.52, 0, 0, -0.22)
    // a ridge spine on each plate, the biggest over the hump
    b.claw(bone, 0, lift + 0.18, z + 0.08, 0, 1, 0.5, 0, 0, 1, 0.34 - abs(j - 1.3) * 0.07, 0.12)
  }
  // haunches
  for (const k of sides) b.part('orb', hide, k * 0.36, -0.04, 0.62, 0.5, 0.56, 0.62)
  if (cyborg) {
    // a canister strapped over the hump, its band lit, a hose running forward to the neck
    b.part('cylinder', steel, 0.18, 0.66, 0.3, 0.3, 0.62, 0.3, 0, 0, PI / 2)
    b.part('cylinder', rust, 0.18, 0.66, 0.62, 0.32, 0.06, 0.32, 0, 0, PI / 2)
    b.part('cylinder', hot, 0.18, 0.66, 0.1, 0.32, 0.05, 0.32, 0, 0, PI / 2, true)
    b.part('arc', ink, 0.18, 0.56, 0.3, 0.6, 0.5, 0.8, PI / 2)
    b.wire(ink, new V(0.2, 0.66, -0.02), new V(0.14, 0.14, -0.62), -0.08, 0.06, 3)
  }
  // ----- tail: three segments trailing on a spring, swinging with the gait, a barb at its end
  let px = 0,
    py = 0.02,
    pz = 0.96
  for (let j = 0; j < 3; j++) {
    const f = (j + 1) / 3
    const nx = m.lagX * f * 0.6 - undulate * 0.18 * f + sin(t * 1.7 + e.seed) * 0.05 * f,
      ny = 0.05 + f * 0.12 - rear * f * 0.35 + m.lagY * f * 0.3 - curl * f * 0.2,
      nz = 0.96 + f * 0.62 + m.lagZ * f * 0.3
    b.rod(j % 2 ? shellDark : hide, px, py, pz, nx, ny, nz, 0.26 - j * 0.06, false, 'limb')
    px = nx
    py = ny
    pz = nz
  }
  b.aim('spike', bone, px, py, pz + 0.1, 0, 0.2, 1, 0, 1, 0, 0.12, 0.3, 0.12)
  // the throat lights as it fills for the spit
  const fill = max(rear, thrust * 0.8)
  hipAt[0].copy(b.out(-0.36, -0.16, -0.36))
  hipAt[1].copy(b.out(0.36, -0.16, -0.36))
  hipAt[2].copy(b.out(-0.4, -0.12, 0.6))
  hipAt[3].copy(b.out(0.4, -0.12, 0.6))
  // ----- neck and head: the head turns a little ahead of the body, drops for the bite, rises and thrusts
  // for the spit, and looks round when it stands
  const look = sin(t * 0.9 + e.seed) * 0.16 * (1 - mv) * (1 - w) * (1 - stun)
  const nx = 0,
    ny = 0.02 - gather * 0.12 + rear * 0.1,
    nz = -0.62 - lunge * 0.22 - thrust * 0.22
  b.rod(hide, 0, 0.02, -0.28, nx, ny, nz, 0.5, false, 'limb')
  b.push(
    nx,
    ny,
    nz,
    clamp(m.turn * 0.07, -0.45, 0.45) - undulate * 0.14 + look + hurt * 0.3 * side + stun * sin(t * 1.7) * 0.3,
    -gather * 0.22 +
      lunge * 0.24 -
      rear * 0.15 +
      thrust * 0.2 +
      sin(t * 1.7) * 0.04 -
      hurt * 0.25 -
      stun * 0.35 +
      (m.gaze - m.pitch) * 0.75,
    stun * 0.3 * side,
  )
  // skull: a wedge, broad behind the eyes, a brow over them, a snout that narrows
  b.part('block', cyborg ? iron : hide, 0, 0.04, -0.06, 0.62, 0.42, 0.56)
  b.aim('limb', hide, 0, 0.0, -0.34, 0, -0.15, -1, 0, 1, 0, 0.5, 0.56, 0.34)
  b.part('dome', shell, 0, 0.2, -0.02, 0.66, 0.24, 0.62, 0, 0, 0.08)
  b.part('wedge', shellDark, 0, 0.17, -0.3, 0.56, 0.12, 0.22, 0, 0, PI)
  for (let j = 0; j < 2; j++) b.claw(bone, 0, 0.26, 0.1 + j * 0.16, 0, 1, 0.6, 0, 0, 1, 0.2 - j * 0.05, 0.07)
  // eyes: two big, two small; on a cyborg the left big one is a lens in a ring
  for (const k of sides) {
    const lens = cyborg && k < 0,
      r = (lens ? 0.17 : 0.12) + m.charge * 0.04
    if (lens) {
      b.part('ring', steel, k * 0.22, 0.08, -0.33, 0.28, 0.28, 0.5, k * 0.5)
      b.part('cylinder', iron, k * 0.2, 0.08, -0.28, 0.2, 0.12, 0.2, k * 0.5, 0, PI / 2)
    }
    b.part('orb', lamp, k * 0.22, 0.08, -0.32, r, r * 0.9, r, 0, 0, 0, true)
    b.part('orb', lamp, k * 0.13, 0.16, -0.42, 0.06, 0.06, 0.06, 0, 0, 0, true)
  }
  // upper teeth
  for (let j = 0; j < 4; j++) {
    const x = (j - 1.5) * 0.11
    b.aim('spike', bone, x, -0.12, -0.56 + abs(x) * 0.4, 0, -1, 0, 0, 0, -1, 0.06, 0.13, 0.06)
  }
  // the lit throat behind the jaw
  if (open > 0.15 || fill > 0.05) {
    const s = 0.1 + open * 0.08 + fill * 0.14
    b.part('orb', fill > 0.05 ? lamp : gum, 0, -0.14, -0.26, s * 1.5, s, s * 1.3, 0, 0, 0, fill > 0.05)
  }
  // lower jaw, hinged under the eyes
  b.push(0, -0.12, -0.02, 0, -open * 0.75)
  b.aim('limb', loam, 0, -0.06, -0.26, 0, 0.1, -1, 0, -1, 0, 0.44, 0.56, 0.18)
  b.part('orb', gum, 0, 0.0, -0.26, 0.34, 0.08, 0.42)
  for (let j = 0; j < 4; j++) {
    const x = (j - 1.5) * 0.1
    b.aim('spike', bone, x, 0.06, -0.44 + abs(x) * 0.35, 0, 1, 0, 0, 0, -1, 0.05, 0.12, 0.05)
  }
  b.pop()
  // mandibles: hooked claws at the jaw's corners that spread with the mouth and close on the bite
  for (const k of sides)
    b.claw(bone, k * 0.25, -0.12, -0.24, k * (0.12 + open * 0.9), -0.12, -1, -k, 0, -0.2, 0.58, 0.15, 0.28)
  b.pop()
  b.pop()
  // ----- legs: diagonal pairs step together along the way it really goes. Before a bite the forelegs
  // gather back under it and the hind legs set wide to push; for the spit the forelegs come off the ground.
  for (let i = 0; i < 4; i++) {
    const k = i % 2 ? 1 : -1,
      front = i < 2,
      hip = hipAt[i]
    const s = step(ph + (i === 0 || i === 3 ? 0 : PI), 0.42, 0.24, mv)
    let fx = k * (front ? 0.66 - gather * 0.1 : 0.68 + gather * 0.14) - way.dx * s.z,
      fy = ground + s.y,
      fz = (front ? -0.62 + gather * 0.3 : 0.86 + gather * 0.2) - way.dz * s.z
    if (front) {
      fz -= lunge * 0.55
      fy += rear * 0.42 + lunge * 0.12
      fz += rear * 0.25
    }
    // stunned, the legs splay
    fx += k * stun * 0.2
    // the curl of a dead animal's legs, towards its belly
    fx = mix(fx, hip.x + k * 0.12, curl)
    fy = mix(fy, hip.y - 0.36, curl)
    fz = mix(fz, hip.z * 0.7, curl)
    // the ankle sits over the toe; the foot plants flat
    ankle.set(fx + k * 0.02, fy + 0.22, fz + (front ? 0.06 : 0.14))
    const kn = bend(hip.x, hip.y, hip.z, ankle.x, ankle.y, ankle.z, 0.44, 0.42, k * 0.3, 0.1, front ? 1 : -1)
    const metal = cyborg && i === 3
    b.rod(metal ? steel : tendon, hip.x, hip.y, hip.z, kn.x, kn.y, kn.z, 0.3, false, 'limb')
    b.part('orb', metal ? rust : hide, kn.x, kn.y, kn.z, 0.17)
    b.rod(metal ? iron : hide, kn.x, kn.y, kn.z, ankle.x, ankle.y, ankle.z, 0.15, false, 'taper')
    if (metal)
      b.rod(
        bone,
        mix(hip.x, kn.x, 0.4),
        mix(hip.y, kn.y, 0.4) - 0.04,
        mix(hip.z, kn.z, 0.4) + 0.08,
        mix(kn.x, ankle.x, 0.6),
        mix(kn.y, ankle.y, 0.6),
        mix(kn.z, ankle.z, 0.6) + 0.06,
        0.05,
      )
    // a ball at the ankle, so the two lengths meet in a joint at any bend
    b.part('orb', metal ? rust : hide, ankle.x, ankle.y, ankle.z, 0.125)
    b.rod(metal ? steel : loam, ankle.x, ankle.y, ankle.z, fx, fy + 0.05, fz - 0.06, 0.12, false, 'taper')
    // the foot: a pad and three hooked toes
    b.part('dome', loam, fx, fy + 0.04, fz - 0.05, 0.22, 0.1, 0.28)
    for (let j = -1; j <= 1; j++)
      b.claw(bone, fx + j * 0.07, fy + 0.04, fz - 0.14, j * 0.3, -0.25, -1, 0, -1, -0.1, 0.16, 0.05)
  }
  b.pop()
}
