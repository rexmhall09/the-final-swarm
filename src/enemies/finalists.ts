import { Euler, Matrix4, Quaternion } from 'three'
import type { Motion } from './beasts'
import { reach } from '../drones/crewParts'
import { V, PI, abs, arc, atan2, clamp, cos, max, min, mix, sin, smooth } from '../game/math'
import { Brush, blend, hot, mint, sides } from '../render/paint'
import type { Enemy } from '../game/session'

// The assembly room's guardian: the remnant, a scavenger who came this far before and was rebuilt.

// The facility's machine colours, as on its cyborg soldiers.
const black = 0x111421,
  lacquer = 0x7f3845,
  lead = 0x393447,
  cord = 0xb24d46,
  copper = 0xb76549
// The scavenger's own colours, gone dull: cloth, scarf, sash, skin and the pastel gun.
const cloth = 0x27494d,
  clothDark = 0x18333a,
  clothPale = 0x3c6c69,
  scarf = 0xd0432b,
  scarfDark = 0x9c3020,
  sash = 0xdf9a30,
  skin = 0x6f4c40,
  wrap = 0xa39d87,
  hide = 0x47372b,
  canvas = 0x3a4741,
  pale = 0xe6d388,
  paleDark = 0xb09a55,
  shell = 0x8d856f,
  edge = 0x5b566b
const ember = 0xff8a4a,
  dark = 0x16131d
const axis = PI / 2

// A second brush, moved from joint to joint, poses limbs with ordinary Brush calls.
// Joints are kept in the guardian's own space, so their points can be joined by rods.
const limb = new Brush(() => {})
const base = new Matrix4(),
  turn = new Matrix4(),
  still = new Matrix4()
const euler = new Euler(),
  spin = new Quaternion(),
  origin = new V(),
  size = new V()
const HIPS = new Matrix4(),
  WAIST = new Matrix4(),
  CHEST = new Matrix4(),
  HEAD = new Matrix4(),
  J1 = new Matrix4(),
  J2 = new Matrix4(),
  J3 = new Matrix4()
const va = new V(),
  vb = new V(),
  vc = new V(),
  vd = new V(),
  pole = new V(),
  ra = new V(),
  rb = new V(),
  rc = new V(),
  tip = new V()
// A hydraulic ram between two points: a thick cylinder and a bright rod sliding in it.
function ram(b: Brush, a: V, z: V, c: number, glow = false) {
  rc.lerpVectors(a, z, 0.55)
  b.rod(black, a.x, a.y, a.z, rc.x, rc.y, rc.z, 0.16)
  b.rod(c, rc.x, rc.y, rc.z, z.x, z.y, z.z, 0.08, glow)
  b.part('orb', lead, a.x, a.y, a.z, 0.2)
  b.part('orb', lead, z.x, z.y, z.z, 0.17)
}
// Small lights that run along a cable between two points.
function current(b: Brush, a: V, z: V, sag: number, t: number, rate: number, c: number, n = 3) {
  for (let j = 0; j < n; j++) {
    const u = (t * rate + j / n) % 1
    rc.lerpVectors(a, z, u)
    rc.y -= 4 * sag * u * (1 - u)
    b.part('orb', c, rc.x, rc.y, rc.z, 0.14, 0.14, 0.14, 0, 0, 0, true)
  }
}

function open(b: Brush) {
  const o = b.world(0, 0, 0)
  base.makeBasis(b.world(1, 0, 0).sub(o), b.world(0, 1, 0).sub(o), b.world(0, 0, 1).sub(o)).setPosition(o)
  limb.draw = b.draw
}
function joint(
  out: Matrix4,
  parent: Matrix4,
  x: number,
  y: number,
  z: number,
  yaw = 0,
  pitch = 0,
  roll = 0,
) {
  turn.makeRotationFromEuler(euler.set(pitch, -yaw, roll, 'YXZ')).setPosition(x, y, z)
  return out.multiplyMatrices(parent, turn)
}
function on(m: Matrix4, world = false) {
  if (world) turn.copy(m)
  else turn.multiplyMatrices(base, m)
  turn.decompose(origin, spin, size)
  euler.setFromQuaternion(spin, 'YXZ')
  return limb.place(origin, -euler.y, euler.x, euler.z, size.x)
}
const spot = (out: V, m: Matrix4, x: number, y: number, z: number) => out.set(x, y, z).applyMatrix4(m)

// What the art remembers between frames: when the phase last changed, and which way
// the guardian is really travelling.
interface Trace {
  uid: number
  phase: number
  at: number
  x: number
  z: number
  drift: number
}
const traces: Partial<Record<Enemy['type'], Trace>> = {}
function trace(e: Enemy, t: number) {
  let r = traces[e.type]
  if (!r || r.uid !== e.uid || t < r.at)
    r = traces[e.type] = {
      uid: e.uid,
      phase: e.phase,
      at: t - 99,
      x: e.p.x,
      z: e.p.z,
      drift: e.cycle % 2 ? -1.2 : 1.2,
    }
  if (r.phase !== e.phase) {
    r.phase = e.phase
    r.at = t
  }
  const dx = e.p.x - r.x,
    dz = e.p.z - r.z
  if (dx * dx + dz * dz > 0.0004) {
    r.drift += arc(r.drift, arc(e.yaw, atan2(dx, -dz))) * 0.3
    r.x = e.p.x
    r.z = e.p.z
  }
  return r
}

// Drop, shift back, uncurl, twist, look up, tilt, stride split, stance width,
// gun shoulder / elbow / spread, blade shoulder / elbow / spread / sweep / wrist, back arms' reach and splay.
type Pose = number[]
const idle: Pose = [0, 0, 0, 0, 0, 0, 0.15, 0, 0.32, 0.95, 0.12, 0.1, 0.55, -0.2, 0, -1.5, 0, 0]
const slack: Pose = [
  1.5, 0.3, -0.65, 0.2, -0.8, 0.3, 0.3, 0.1, 0.05, 0.1, 0.15, 0.02, 0.1, -0.15, 0, -0.9, 0, 0.8,
]
const aimed: Pose = [
  0.3, 0.1, -0.05, -0.3, 0.05, -0.2, 0.6, 0.15, 0.55, 1.02, -0.42, 0.6, 0.15, -0.5, 0, -0.25, 0, 0.4,
]
const coiled: Pose = [1.2, 0.8, -0.3, 0.25, 0.15, 0, 0.9, 0.1, 0.5, 0.5, 0.3, -1.2, 0.6, -0.3, 0, 1.2, 0, 0]
const lunge: Pose = [
  0.7, -0.6, -0.5, -0.2, 0.1, 0, -1.8, 0, -0.9, 0.4, 0.2, 1.46, 0.06, -0.08, 0, 0.06, 0.7, 0,
]
const reared: Pose = [
  -0.2, 0.15, 0.75, -0.45, 0, 0.1, 0.3, 0.25, -0.3, 1.3, 0.3, 2.2, 0.4, 0, -1.7, 0.2, 0, 1,
]
const slash: Pose = [
  0.9, -0.25, -0.12, 0, 0.05, 0, -0.5, 0.35, -0.35, 1.25, 0.25, 1.15, 0.12, 0, 0, 0.05, 0, 0.5,
]
const kneel: Pose = [1.5, 0.2, -0.5, 0, 0.1, 0, 1.2, 0.2, 0.1, 1.47, 0.05, 2.95, -0.2, -0.3, 0, 0, 0, 1]
const raised: Pose = [
  -0.2, 0.1, 0.8, 0, -0.1, 0, 0.1, 0.5, 2.6, 0.25, 0.25, 2.7, 0.2, -0.25, 0, 0.1, 0, 0.6,
]
const slammed: Pose = [
  1.3, -0.1, -0.45, 0, 0, 0, 0.1, 0.6, 0.3, 0.35, 0.1, 0.4, 0.25, -0.15, 0, -0.1, 1, 0.2,
]
const blendPose = (a: Pose, b: Pose, k: number) => a.map((v, j) => mix(v, b[j], k))

function remnant(b: Brush, e: Enemy, m: Motion) {
  const { t, coil, act, charge, pop } = m
  const i = e.phase,
    A = e.action,
    floor = -e.height
  const rec = trace(e, t)
  const grown = smooth(0, 0.9, t - rec.at)
  // Machine parts unfold at a phase; the cloth that covered them burns away at the same moment.
  const has = (p: number) => (i > p ? 1 : i === p ? grown : 0)
  const worn = (p: number) => 1 - has(p)
  const dead = smooth(0, 0.4, e.died),
    limp = max(dead, e.stun > 0 ? 0.55 : 0)
  const winding = A !== 'none' && e.elapsed < e.windup
  const w = A === 'none' ? 0 : winding ? smooth(0, 0.55, coil) : 1 - smooth(0.86, 1, act)
  const mv = e.move * (1 - limp),
    st = e.stride,
    breath = sin(t * 1.6)
  const drift = clamp(A === 'none' ? rec.drift : 0, -1.5, 1.5)
  const dx = sin(drift),
    dz = -cos(drift)
  // Stunned, the machine is open and its lights fail in bursts.
  const stunned = e.stun > 0 && !dead
  const flicker = stunned ? clamp(0.5 + 0.45 * sin(t * 37) * sin(t * 11 + 1)) : 0
  const glow = blend(blend([0xc74a35, hot, ember][i], 0xffea9b, charge), dark, max(dead, flicker * 0.8))
  // Which hand is working: the gun phases and the blade phases must read apart at a glance.
  const shooting = A === 'volley' || A === 'rake',
    cutting = A === 'blades' || A === 'rush' || A === 'pulse'
  const gunUse = shooting ? w : 0,
    bladeUse = cutting ? w : 0
  const gunHot = blend(glow, 0xfff3a6, gunUse * 0.55 + (shooting ? charge * 0.3 : 0))

  // Each attack has its own wind-up shape and its own release.
  let pose = idle
  const stab = [0, 0]
  if (A === 'volley') pose = blendPose(idle, aimed, w)
  else if (A === 'rush') pose = blendPose(idle, blendPose(coiled, lunge, smooth(0, 0.16, act)), w)
  else if (A === 'blades') {
    const n = 2 + i,
      s = act * n,
      k = min(n - 1, Math.floor(s)),
      u = s - k,
      cut = slash.slice()
    const from = k % 2 ? 1 : -1.7
    cut[14] = mix(from, -0.7 - from, smooth(0, 0.5, u))
    cut[3] = cut[14] * 0.4
    if (!winding) stab[k % 2] = sin(PI * smooth(0, 0.85, u))
    pose = blendPose(idle, blendPose(reared, cut, winding ? 0 : smooth(0, 0.1, act)), w)
  } else if (A === 'rake') {
    pose = blendPose(idle, kneel, w)
    pose[11] = mix(pose[11], 0.95, smooth(0.6, 0.74, act))
  } else if (A === 'pulse') {
    const n = 2 + i,
      s = act * n,
      u = s - Math.floor(s)
    const up = winding
      ? smooth(0, 0.7, coil) * (1 - smooth(0.86, 1, coil))
      : s >= n - 1
        ? 0
        : smooth(0.12, 0.6, u) * (1 - smooth(0.84, 1, u))
    pose = blendPose(idle, blendPose(slammed, raised, up), w)
  }
  pose = pose.slice()
  // Idle: never still. A slow uneven weight shift, a breath that heaves the chest, a head that ticks,
  // and a blade arm that will not settle. These fade as an attack takes the body over.
  const life = (1 - w * 0.75) * (1 - limp)
  const n1 = sin(t * 0.83 + e.seed),
    n2 = sin(t * 1.31 + 1.7 + e.seed * 0.7),
    n3 = sin(t * 2.2 + 0.4 + e.seed)
  const tic =
    Math.max(0, sin(t * 0.9 + e.seed)) ** 30 * 0.9 + Math.max(0, sin(t * 1.73 + 1 + e.seed)) ** 40
  pose[1] += 0.07 * n1 * life
  pose[2] += 0.06 * n2 * life
  pose[3] += 0.09 * n1 * life
  pose[4] += 0.42 * tic * (1 - w) * (1 - limp)
  pose[5] += 0.07 * n2 * life + 0.3 * tic * (1 - w) * (e.uid % 2 ? 1 : -1)
  pose[8] += 0.05 * n2 * life
  pose[9] += 0.07 * n3 * life
  pose[11] += 0.1 * n1 * life
  pose[12] += 0.09 * n2 * life
  pose[15] += 0.12 * n3 * life
  if (i > 0) pose[17] += (0.2 + 0.16 * n2) * life
  // The arm not in use gets out of the way: the blade arm trails behind, the gun hangs back.
  if (gunUse) {
    const u = gunUse * 0.9
    pose[11] = mix(pose[11], -0.5, u)
    pose[12] = mix(pose[12], 0.3, u)
    pose[13] = mix(pose[13], -0.85, u)
    pose[15] = mix(pose[15], -1, u)
    pose[16] = mix(pose[16], 0, u)
    pose[17] = mix(pose[17], 0, u)
  }
  if (bladeUse) {
    const u = bladeUse * 0.85
    pose[8] = mix(pose[8], -0.2, u)
    pose[9] = mix(pose[9], 0.3, u)
    pose[10] = mix(pose[10], 0.4, u)
  }
  // The gun comes up to the height of the one it is aimed at.
  if (A === 'volley')
    pose[9] +=
      clamp(atan2(e.target.y - e.p.y, max(4, Math.hypot(e.target.x - e.p.x, e.target.z - e.p.z))), -0.7, 0.95) * w
  pose[4] += m.gaze * 0.6
  if (limp) pose = blendPose(pose, slack, limp)
  // Death: it staggers, folds at the knees, and pitches forward onto what it carried.
  const fold = smooth(0.1, 0.5, e.died),
    topple = smooth(0.42, 0.92, e.died)
  if (fold > 0) {
    pose = pose.slice()
    pose[0] += 0.5 * fold + 0.9 * topple
    pose[1] -= 1.1 * topple
    pose[8] = mix(pose[8], 0.5, topple)
    pose[11] = mix(pose[11], 0.4, topple)
    pose[16] = 0
  }
  // A hit throws the head and shoulders back for a moment.
  const flinch = e.hurt * (1 - dead)
  if (flinch > 0.02) {
    pose = pose.slice()
    pose[2] += 0.14 * flinch
    pose[4] += 0.35 * flinch
    pose[10] += 0.3 * flinch
    pose[13] -= 0.3 * flinch
  }
  const [drop, shift, bow, twist, nod, tilt, split, wide, gP, gE, gR, bP, bE, bR, bY, bW, armsOut, splay] =
    pose

  // The frame stands over its hit centre: the hips, not the heels, are where the shots go.
  b.translate(0, 0, -0.35)
  open(b)
  // Weight on the person's leg sinks the hip and tilts the whole body; the machine leg stands stiff.
  const left = max(0, -cos(st)) * mv
  const bob = 0.08 * (1 - cos(2 * st)) * mv - 0.03 * breath * (1 - mv) + 0.14 * left
  const lean = -0.16 * dx * mv + 0.07 * left - 0.035 * (1 - w) + 0.02 * sin(t * 0.8) * (1 - mv),
    turnHips = drift * 0.4 * mv + 0.06 * sin(st) * mv
  joint(
    HIPS,
    still,
    0,
    floor + 2.75 - drop - bob,
    0.35 + shift,
    turnHips,
    -0.05 + bow * 0.1 + 0.12 * dz * mv - 1.15 * topple,
    lean,
  )
  joint(WAIST, HIPS, 0, 0.15, 0, 0, -0.22 + bow * 0.3)
  joint(
    CHEST,
    WAIST,
    0,
    1.25,
    0,
    twist - 0.2 * turnHips,
    -0.5 + bow * 0.6 + 0.03 * breath,
    -lean * 0.5 - 0.05 * left,
  )
  // The breath heaves the chest; the mantle rises with it.
  CHEST.scale(va.set(1 + 0.014 * breath, 1 + 0.022 * breath, 1 + 0.014 * breath))
  joint(
    HEAD,
    CHEST,
    0,
    1.22,
    -0.42,
    -(turnHips + twist) * 0.85 + 0.06 * sin(t * 0.7),
    0.47 - bow + nod,
    tilt + 0.05 * sin(t * 1.1),
  ).scale(va.setScalar(1.18))

  // The wind the cloth feels: against the way it moves, and hard back in the dash.
  const dash = A === 'rush' && !winding ? sin(PI * act) : 0
  const wx = -dx * mv * 0.8 + 0.1 * sin(t * 0.7) + m.lagX * 0.9,
    wz = -dz * mv * 0.8 + 2.2 * dash + 0.08 * sin(t * 1.3) + m.lagZ * 0.9
  const strip = (
    from: V,
    yaw: number,
    n: number,
    seg: number,
    w0: number,
    w1: number,
    c: number,
    tip: number,
    ph: number,
    keep: number,
  ) => {
    if (keep < 0.03) return
    const lx = wx * cos(yaw) + wz * sin(yaw),
      lz = wz * cos(yaw) - wx * sin(yaw),
      gust = 0.3 + w * 0.45 + min(1.2, abs(lx) + abs(lz)),
      burn = keep < 1
    va.copy(from)
    for (let j = 0; j < n; j++) {
      const u = j / max(1, n - 1),
        far = 0.45 + 0.6 * u
      let p = -Math.atan(lz * far) + sin(t * 4.3 - j * 1.1 + ph) * 0.17 * gust * (0.3 + u)
      const r = Math.atan(lx * far) + sin(t * 3.1 - j * 0.8 + ph * 1.7) * 0.12 * gust * (0.3 + u)
      if (va.y - seg * keep < floor + 0.06) p = -1.45
      joint(J3, still, va.x, va.y, va.z, yaw, p, r)
      const width = mix(w0, w1, u) * (0.4 + 0.6 * keep),
        c1 = j === n - 1 ? tip : c
      on(J3).part(
        'box',
        burn ? blend(c1, ember, 1 - keep) : c1,
        0,
        -seg * keep * 0.5,
        0,
        width,
        seg * keep,
        0.07,
        0,
        0,
        0,
        burn && keep < 0.6,
      )
      spot(va, J3, 0, -seg * keep, 0)
    }
  }

  // Legs: the left is still a person's, bandaged; the right is a machine's, on its toes.
  for (const k of sides) {
    const p = st + (k > 0 ? PI : 0),
      s = sin(p) * mv,
      up = max(0, cos(p)) * mv
    const fx = k * (0.6 + wide) + dx * 1.05 * s,
      fz = 0.35 + k * split + dz * 1.05 * s + (k > 0 ? 0.1 : 0.2 * up),
      fy = floor + (k > 0 ? 0.78 : 0.5) * up + (dash && k * split < 0 ? 0.35 * dash : 0)
    spot(va, HIPS, k * 0.36, -0.12, 0)
    pole.set(k * 0.35, 0.15, -1)
    if (k > 0) {
      reach(va, vb.set(fx, fy + 0.8, fz + 0.55), 1.5, 1.35, pole, vc, vd)
      b.limb(lead, va.x, va.y, va.z, vc.x, vc.y, vc.z, 0.56, lacquer)
      b.rod(black, va.x, va.y - 0.1, va.z + 0.26, vc.x, vc.y, vc.z + 0.2, 0.12)
      b.limb(lead, vc.x, vc.y, vc.z, vd.x, vd.y, vd.z, 0.4, lacquer)
      // a knee plate cut from a drone's ivory shell
      b.part('ico', shell, vc.x, vc.y + 0.04, vc.z - 0.26, 0.48, 0.6, 0.3)
      // a ram runs from the thigh to the shin, and shortens as the knee folds
      ra.lerpVectors(va, vc, 0.28)
      ra.z -= 0.34
      rb.lerpVectors(vc, vd, 0.42)
      rb.z -= 0.34
      ram(b, ra, rb, copper)
      b.rod(lead, vd.x, vd.y, vd.z, fx, fy + 0.16, fz - 0.45, 0.24, false, 'taper')
      b.part('orb', lacquer, fx, fy + 0.18, fz - 0.45, 0.34)
      for (const j of [-1, 0, 1])
        b.rod(
          black,
          fx,
          fy + 0.16,
          fz - 0.45,
          fx + j * 0.34,
          fy + 0.05,
          fz - 1.1 + abs(j) * 0.2,
          0.26,
          false,
          'cone',
        )
      b.rod(black, fx, fy + 0.16, fz - 0.4, fx + k * 0.1, fy + 0.05, fz + 0.15, 0.24, false, 'cone')
      b.light(glow, vd.x + 0.19, vd.y, vd.z, 0.05, 0.2, 0.12)
    } else {
      reach(va, vb.set(fx, fy + 0.3, fz + 0.12), 1.5, 1.5, pole, vc, vd)
      b.limb(black, va.x, va.y, va.z, vc.x, vc.y, vc.z, 0.56)
      b.limb(clothDark, vc.x, vc.y, vc.z, vd.x, vd.y, vd.z, 0.44, hide)
      for (const f of [0.34, 0.62]) {
        vb.lerpVectors(vc, vd, f)
        pole.lerpVectors(vc, vd, f + 0.17)
        b.rod(wrap, vb.x, vb.y, vb.z, pole.x, pole.y, pole.z, 0.4)
      }
      vb.lerpVectors(va, vc, 0.45)
      b.part('ico', hide, vb.x - 0.23, vb.y, vb.z, 0.24, 0.46, 0.34)
      b.part('ico', hide, fx, fy + 0.2, fz - 0.16, 0.54, 0.44, 1.1)
      b.part('ico', black, fx, fy + 0.07, fz - 0.16, 0.58, 0.16, 1.18)
    }
  }

  // Hips and the long waist: a sash, and a spine that is no longer bone.
  const coat = worn(1),
    half = worn(2),
    bare = has(2)
  let q = on(HIPS)
  q.part('ico', lead, 0, 0, 0, 1.2, 0.76, 0.95)
  // the machine's hip plates over the joints, and a guard hung before the groin; the person's belt under them
  q.part('ico', lead, 0, -0.36, -0.14, 0.62, 0.62, 0.52, 0, 0, 0.2)
  q.light(glow, 0, -0.3, -0.41, 0.16, 0.05, 0.03)
  for (const k of sides) {
    q.part('ico', lacquer, k * 0.6, -0.12, -0.06, 0.38, 0.7, 0.78, 0, k * 0.28)
    q.part('orb', lead, k * 0.66, 0.06, -0.06, 0.2)
  }
  q.part('cylinder', hide, 0, 0.12, 0, 1.28, 0.12, 1.02)
  q.part('cylinder', sash, 0, 0.26, 0, 1.24 * (0.5 + 0.5 * half), 0.22 * half, 1, 0, 0.08)
  q.part('ico', sash, 0.64, 0.22, -0.12, 0.34 * half)
  strip(spot(vb, HIPS, 0.7, 0.2, -0.1), 0.3, 3, 0.5, 0.3, 0.2, sash, 0xa96f20, 1.3, half)
  // what is left of the long coat's skirts
  strip(spot(vb, HIPS, -0.3, 0.1, 0.42), 0, 3, 0.55, 0.5, 0.56, clothDark, cloth, 0.4, coat)
  strip(spot(vb, HIPS, 0.28, 0.1, 0.42), 0, 2, 0.6, 0.5, 0.5, clothDark, cloth, 2.1, half)
  strip(spot(vb, HIPS, -0.34, 0.1, -0.4), 0, 3, 0.5, 0.46, 0.5, cloth, clothDark, 3.3, half)
  strip(spot(vb, HIPS, 0.2, 0.1, -0.42), 0, 2, 0.5, 0.4, 0.3, cloth, clothDark, 4.6, coat)
  q = on(WAIST)
  q.part('ico', black, 0, 0.6, -0.04, 0.6, 1.5, 0.52)
  q.part('cylinder', cloth, 0, 0.2, 0, 0.84 * half, 0.5 * half, 0.7)
  for (let j = 0; j < 5; j++) {
    q.part('cylinder', lead, 0, 0.1 + j * 0.25, 0.2, 0.4, 0.17, 0.4)
    q.light(glow, 0, 0.1 + j * 0.25, 0.41, 0.18, 0.05 + 0.02 * i, 0.06)
  }
  for (const k of sides) q.rod(cord, k * 0.26, 0, -0.14, k * 0.36, 1.25, -0.28, 0.12)

  // Chest: a rib cage of lead under a mantle that is going.
  q = on(CHEST)
  q.part('ico', lead, 0, 0.5, 0, 1.7, 1.4, 1.25)
  for (let j = 0; j < 4; j++)
    q.part(
      'arc',
      lacquer,
      0,
      0.12 + j * 0.25,
      0.1,
      2.16 - j * 0.07,
      2.1 - 0.7 * coat - 0.1 * j,
      1.5,
      0,
      0,
      -axis,
    )
  q.part('ico', black, 0, 0.5, -0.46, 0.7, 0.8, 0.4)
  q.part('ico', glow, 0, 0.5, -0.56, (0.44 + 0.1 * charge) * bare, 0.5 * bare, 0.3 * bare, 0, 0, 0, true)
  q.part('cylinder', lead, 0, 0.94, 0, 0.5, 2.3, 0.56, 0, axis)
  q.part('dome', cloth, 0, 0.5, 0.08, 3.05 * coat, 1.9 * coat, 2.4 * coat)
  q.part('dome', cloth, -0.56, 0.5, 0.1, 1.95 * half, 1.85 * half, 2.2 * half, 0, 0.14)
  // the scavenger's own pieces: an ivory shoulder plate, the scarf heaped on the other shoulder
  q.part('ico', shell, 1.12, 1.02, -0.04, 0.95, 0.44, 1.02, 0, -0.34)
  q.part('ico', lacquer, -1.16, 0.98, 0, 1.05, 0.78, 1.1, 0, 0.3)
  q.part('ico', scarf, -0.56, 1.24, -0.18, 1.1 - 0.3 * bare, 0.62 - 0.2 * bare, 1.1 - 0.3 * bare)
  q.part('cylinder', scarfDark, 0, 1.16, -0.24, half, 0.32 * half, half, 0, 0.1, -0.35)
  // the back: a pack, bedroll and power cell while they last; a spine of vents under them
  const pack = coat
  q.part('ico', canvas, 0.06, 0.44, 0.96, 1.4 * pack, 1.4 * pack, 1 * pack)
  q.part('cylinder', clothPale, 0.06, 1.2, 0.96, 0.6 * pack, 1.7 * pack, 0.6 * pack, 0, axis)
  q.box(hide, -0.4, 1.2, 0.96, 0.08 * pack, 0.66 * pack, 0.66 * pack)
  q.box(hide, 0.52, 1.2, 0.96, 0.08 * pack, 0.66 * pack, 0.66 * pack)
  q.part('ico', lead, 0, 0.5, 0.56, 1.2, 1.3, 0.8)
  q.part('cylinder', black, 0.8, 0.3, 1, 0.36, 0.9, 0.36)
  q.part('cylinder', copper, 0.8, 0.78, 1, 0.28, 0.08, 0.28)
  q.light(blend(mint, dark, 0.35 * i), 0.8, 0.3, 1.19, 0.12, 0.5, 0.04)
  for (let j = 0; j < 4; j++) {
    q.part(
      'horn',
      j % 2 ? lead : lacquer,
      0,
      0.2 + j * 0.36,
      1.08 - 0.3 * pack,
      1.3,
      0.8 - 0.3 * pack,
      0.8 - 0.3 * pack,
      PI,
      0,
      -0.5,
    )
    if (j <= i) q.light(glow, 0, 0.26 + j * 0.36, 0.86, 0.46, 0.08 + 0.04 * charge, 0.06)
  }
  // a whip aerial with its pennant
  if (half > 0.03) {
    spot(va, CHEST, -0.4, 0.9, 0.9)
    spot(vb, CHEST, -0.48, 1.9, 1.25).addScaledVector(pole.set(wx, 0, wz), 0.1)
    spot(vc, CHEST, -0.44, 2.6, 1.45).addScaledVector(pole, 0.34)
    b.rod(black, va.x, va.y, va.z, vb.x, vb.y, vb.z, 0.07)
    b.rod(black, vb.x, vb.y, vb.z, vc.x, vc.y, vc.z, 0.05)
    strip(vd.copy(vc), 1.2, 2, 0.26, 0.22, 0.1, sash, scarf, 0.7, half)
  }
  // the mantle's hem in tatters, a half-cape off the left shoulder, and the scarf's tails
  strip(spot(vb, CHEST, 0.66, -0.1, -0.95), 0.4, 3, 0.5, 0.62, 0.4, cloth, clothDark, 5.2, coat)
  strip(spot(vb, CHEST, -0.56, -0.1, -0.98), -0.3, 4, 0.5, 0.7, 0.5, cloth, clothDark, 1.1, half)
  strip(spot(vb, CHEST, 1.3, -0.1, 0.2), 1.4, 2, 0.5, 0.6, 0.4, cloth, clothDark, 3.9, coat)
  strip(spot(vb, CHEST, -1.36, 0.05, 0.1), -1.3, 5, 0.56, 0.8, 0.95, clothDark, cloth, 0.2, coat)
  strip(spot(vb, CHEST, -0.7, -0.05, 1), 0, 5, 0.58, 0.76, 0.9, clothDark, cloth, 1.6, coat)
  strip(spot(vb, CHEST, -0.95, 0.3, 0.5), -0.7, 2, 0.5, 0.56, 0.4, clothDark, cloth, 2.7, has(1) * half)
  strip(spot(vb, CHEST, -0.68, 1.16, 0.42), -0.5, 5, 0.48, 0.36, 0.22, scarf, sash, 0, 1)
  strip(spot(vb, CHEST, -0.46, 1.18, 0.46), 0.2, 4, 0.44, 0.32, 0.2, scarfDark, scarf, 2.4, half)

  // Head: the same hood, as dark inside as the scavenger's, but for one mint lens. At the end the dark itself splits
  // over what replaced it.
  q = on(HEAD)
  const hood = half,
    cleft = bare,
    torn = has(1),
    eye = dead > 0.5 || i < 2 ? mint : blend(mint, 0x1d4a42, 0.5 + 0.5 * sin(t * 23) * sin(t * 7.3))
  q.part('cylinder', black, 0, -0.14, 0.08, 0.4, 0.6, 0.4)
  q.part('ico', lead, 0, 0.4, 0.04, 0.74, 0.9, 0.84)
  q.part('ico', black, 0, 0.38, -0.16, 0.6, 0.76, 0.56)
  q.part(
    'ico',
    clothDark,
    -0.12 * torn,
    0.46,
    0.16 + 0.06 * torn,
    (1.02 - 0.26 * torn) * hood,
    1.14 * hood,
    1.12 * hood,
  )
  q.part(
    'ico',
    cloth,
    -0.1 * torn,
    0.78,
    -0.02,
    (0.9 - 0.3 * torn) * hood,
    0.52 * hood,
    0.9 * hood,
    0,
    0,
    0.3,
  )
  const droop = 1.5 - 0.5 * min(1, Math.hypot(wx, wz)) + 0.05 * sin(t * 2.3)
  q.part(
    'horn',
    clothDark,
    0,
    0.92 - 0.2 * cos(droop),
    0.5 + 0.55 * sin(droop),
    1.9 * coat,
    1.1 * coat,
    1.1 * coat,
    PI,
    0,
    -droop,
  )
  for (const k of sides) {
    const x = k * (0.11 + 0.17 * cleft),
      z = -0.44 + 0.07 * cleft
    q.part('ico', black, x - k * 0.04 * (1 - cleft), 0.42 - 0.05 * cleft, z + 0.07, 0.3, 0.56, 0.18, k * 0.5 * cleft, -k * 0.26 * cleft)
    if (k > 0) q.part('orb', eye, x, 0.48, z - 0.05, 0.15, 0.15, 0.08, k * 0.5 * cleft, 0, 0, true)
  }
  q.light(glow, 0.03, 0.36, -0.487, 0.035 * torn * (1 - cleft), 0.6, 0.03, 0, 0.3)
  for (let j = 0; j < 3; j++)
    q.part(
      'orb',
      glow,
      (j - 1) * 0.12,
      0.46 - (j % 2 ? 0 : 0.17),
      -0.44,
      0.13 * cleft,
      0.13 * cleft,
      0.1,
      0,
      0,
      0,
      true,
    )
  q.part('cylinder', lead, 0, 0, -0.38, 0.3, 0.26, 0.3, 0, 0, axis)
  q.part('cylinder', clothPale, -0.22, -0.02, -0.32, 0.2 * coat, 0.26 * coat, 0.2 * coat, 0, 0.52, axis)
  spot(va, HEAD, 0.14, -0.06, -0.32)
  spot(vb, CHEST, 0.3, 0.8, -0.5)
  b.rod(cord, va.x, va.y, va.z, vb.x, vb.y, vb.z, 0.1)

  // Gun arm: a person's arm, stretched thin, grown into what was a power gun.
  spot(va, CHEST, 1.1, 0.92, -0.05)
  // The arm is long: where a pose or the stride would drag the muzzle through the floor, it swings forward
  // until it clears it.
  let gunPitch = gP + 0.2 * sin(st + PI) * mv
  const gunReach = -3.35 - 0.75 * gunUse
  for (let n = 0; n < 8 && !e.died; n++) {
    joint(J1, still, va.x, va.y, va.z, 0, gunPitch, gR)
    joint(J2, J1, 0, -1.5, 0, 0, gE - 0.07 * pop, -gR)
    if (spot(tip, J2, 0, gunReach, 0).y > floor + 0.3) break
    gunPitch += 0.2
  }
  joint(J1, still, va.x, va.y, va.z, 0, gunPitch, gR)
  q = on(J1)
  q.limb(black, 0, 0, 0, 0, -1.5, 0, 0.42, clothDark)
  q.part('cylinder', wrap, 0, -1.02, 0, 0.36, 0.2, 0.36)
  q.part('cylinder', sash, 0, -1.25, 0, 0.34, 0.12, 0.34)
  joint(J2, J1, 0, -1.5, 0, 0, gE - 0.07 * pop, -gR)
  // a ram across the elbow, and a strut along the forearm
  spot(ra, J1, 0.3, -0.8, 0.2)
  spot(rb, J2, 0.28, -0.55, 0.2)
  ram(b, ra, rb, copper, gunUse > 0.4)
  q = on(J2)
  const kick = 0.24 * pop
  q.part('ico', black, 0, 0, 0, 0.38)
  q.part('cylinder', lead, 0, -0.4 + kick, 0, 0.4, 0.8, 0.42)
  q.part('ico', lacquer, 0.12, -0.28 + kick, 0.1, 0.46, 0.56, 0.44)
  q.part('ico', lacquer, -0.1, -0.62 + kick, -0.08, 0.38, 0.44, 0.38)
  q.rod(cord, 0.2, -0.1, 0.1, 0.16, -1 + kick, 0.24, 0.1)
  q.part('hex', black, 0, -0.98 + kick, 0, 0.46, 0.84, 0.46)
  q.part('half', pale, 0, -0.98 + kick, -0.1, 0.5, 0.96, 0.42, PI)
  q.box(paleDark, 0.24, -1.06 + kick, -0.03, 0.06, 0.56, 0.28)
  q.box(clothPale, -0.27, -0.98 + kick, 0.02, 0.18, 0.42, 0.3)
  q.light(glow, -0.37, -0.98 + kick, 0.02, 0.03, 0.28, 0.2)
  q.box(pale, 0, -1.86 + kick, -0.19, 0.13, 0.84, 0.06)
  q.box(black, 0, -1.86 + kick, 0.15, 0.1, 0.9, 0.06)
  // The gun is the whole of this arm in its phases: it dims and hangs when the blades work, and in
  // its own it lights pale, stretches a telescoping muzzle out of itself and spins its coils up.
  const gunLit = blend(gunHot, dark, bladeUse * 0.75),
    reachOut = gunUse * (0.65 + 0.35 * charge),
    mz = -2.4 - 0.75 * reachOut + kick
  const core = 0.14 + 0.06 * charge
  q.part('cylinder', gunLit, 0, -1.86 + kick, 0, core, 0.86, core, 0, 0, 0, true)
  for (let j = 0; j < 3; j++) {
    const r = 0.36 + 0.07 * (charge + gunUse) * sin(t * 13 + j * 2) + 0.05 * gunUse
    q.part(
      'ring',
      blend(copper, gunLit, gunUse * 0.85),
      0,
      -1.62 - j * 0.2 + kick,
      0,
      r,
      r,
      0.34,
      0,
      0,
      axis,
      gunUse > 0.3 && sin(t * 22 - j * 2.1) > -0.3,
    )
  }
  q.part('ring', clothPale, 0, -2.34 + kick - 0.5 * reachOut, 0, 0.4, 0.4, 0.5, 0, 0, axis)
  if (reachOut > 0.02) {
    q.rod(pale, 0, -2.1 + kick, 0, 0, mz + 0.1, 0, 0.17)
    for (let j = 0; j < 3; j++) {
      const a = j * 2.094 + 0.6,
        spread = 0.2 + 0.24 * reachOut
      q.rod(paleDark, cos(a) * 0.2, -2.15 + kick, sin(a) * 0.2, cos(a) * spread, mz, sin(a) * spread, 0.07)
    }
  }
  const flare = 0.13 + 0.12 * charge + 0.55 * pop + 0.1 * gunUse
  q.part('oct', gunLit, 0, mz, 0, flare, flare * 1.8, flare, 0, 0, 0, true)
  if (A === 'rake')
    for (let j = -1 - i; j <= 1 + i; j++)
      q.rod(
        gunHot,
        0,
        mz,
        0,
        sin(0.26 * j) * 1.3 * w,
        mz - cos(0.26 * j) * 1.3 * w,
        0,
        0.06 + 0.07 * charge,
        true,
      )
  // the cable from the gun back to the cell, as the scavenger wears it: slack, then taut when it fires
  spot(va, J2, 0.1, -0.8 + kick, 0.22)
  spot(vb, CHEST, 0.8, 0.1, 1)
  b.wire(black, va, vb, 0.5 - 0.3 * gunUse, 0.09, 5)
  current(b, va, vb, 0.5 - 0.3 * gunUse, t, 0.4 + 2.6 * gunUse + charge, gunHot, 3)

  // Blade arm: nothing of the person left in it.
  const heat = blend(
    blend(0x8a2f2a, blend(glow, 0xffe2b8, bladeUse * 0.4), max(charge * (cutting ? 1 : 0.3), bladeUse)),
    dark,
    max(dead, flicker),
  )
  spot(va, CHEST, -1.12, 0.94, -0.05)
  // The blade too is lifted clear of the floor rather than cut into it.
  let bladePitch = bP + 0.2 * sin(st) * mv
  const bladeReach = -3.6 - 0.95 * bladeUse
  for (let n = 0; n < 8 && !e.died; n++) {
    joint(J1, still, va.x, va.y, va.z, bY, bladePitch, bR)
    joint(J2, J1, 0, -1.5, 0, 0, bE, 0)
    joint(J3, J2, 0, -1.5, 0, 0, bW, 0)
    if (spot(tip, J3, 0, bladeReach, 0).y > floor + 0.25) break
    bladePitch += 0.18
  }
  joint(J1, still, va.x, va.y, va.z, bY, bladePitch, bR)
  q = on(J1)
  q.limb(lacquer, 0, 0, 0, 0, -1.5, 0, 0.5)
  q.rod(black, 0.14, -0.1, 0.12, 0.09, -1.4, 0.14, 0.11)
  // a salvaged frame bolted along the arm: two struts, their brackets, and a ram across the elbow
  q.rod(lead, -0.3, -0.12, -0.2, -0.3, -1.42, -0.2, 0.07)
  for (const y of [-0.35, -1.05]) q.box(black, -0.3, y, -0.2, 0.16, 0.12, 0.16)
  joint(J2, J1, 0, -1.5, 0, 0, bE, 0)
  spot(ra, J1, 0.34, -0.95, 0.14)
  spot(rb, J2, 0.3, -0.55, 0.14)
  ram(b, ra, rb, copper, bladeUse > 0.4)
  q = on(J2)
  q.rod(lead, -0.26, -0.1, -0.2, -0.26, -1.4, -0.2, 0.07)
  q.light(glow, -0.22, 0, 0, 0.05, 0.2, 0.2)
  q.limb(lead, 0, 0, 0, 0, -1.5, 0, 0.4, black)
  q.part('cylinder', lacquer, 0, -0.9, 0, 0.42, 0.6, 0.42)
  joint(J3, J2, 0, -1.5, 0, 0, bW, 0)
  q = on(J3)
  q.part('ico', black, 0, 0, 0, 0.36)
  q.box(lacquer, 0, -0.16, 0, 1.05, 0.22, 0.26)
  // the blade draws itself out as it is put to use
  const lengthen = 0.95 * bladeUse
  q.part('spike', edge, 0, -1.8 - lengthen * 0.5, 0, 0.95 + 0.2 * bladeUse, 3.4 + lengthen, 0.14, 0, PI)
  q.light(heat, 0, -1.3 - lengthen * 0.5, 0, 0.06 + 0.04 * bladeUse, 2.2 + lengthen, 0.17)
  if ((mv > 0.3 && A === 'none') || bladeUse > 0.2)
    q.part('oct', ember, 0, -3.5 - lengthen, 0, 0.12 + 0.1 * sin(t * 31), 0.3 + 0.5 * bladeUse, 0.12, 0, 0, 0, true)

  // Two more blades unfold from the pack's place, one at each change.
  for (let a = 0; a < 2; a++) {
    const u = has(a + 1) * (1 - 0.6 * gunUse),
      k = a ? -1 : 1,
      hit = max(armsOut, stab[a])
    if (u < 0.02) continue
    joint(
      J1,
      CHEST,
      k * 0.5,
      0.86,
      0.5,
      k * (0.35 + 0.4 * splay) * u,
      mix(2.85, 0.85 - hit * 0.8 + 0.05 * sin(t * 1.9 + a), u),
    )
    q = on(J1)
    q.limb(lacquer, 0, 0, 0, 0, 1.4, 0, 0.36, black)
    joint(J2, J1, 0, 1.4, 0, 0, mix(-2.9, -1.3 + hit * 0.7, u))
    q = on(J2)
    q.light(glow, 0, 0, 0.2, 0.16, 0.16, 0.06)
    q.limb(lead, 0, 0, 0, 0, 1.5, 0, 0.28, black)
    joint(J3, J2, 0, 1.5, 0, 0, mix(2.9, -1.2 + hit * 0.8, u))
    q = on(J3)
    q.part('ico', lacquer, 0, 0, 0, 0.34)
    q.part('spike', edge, 0, 1.2, 0, 0.5, 2.3, 0.1)
    q.light(heat, 0, 0.9, 0, 0.045, 1.4, 0.13)
  }
}

export function finalists(b: Brush, e: Enemy, m: Motion) {
  // The power core is drawn with its chamber, in shipHeart.ts.
  if (e.type === 'Remnant') remnant(b, e, m)
}
