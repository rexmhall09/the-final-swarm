import { Matrix4, Quaternion, Vector3 } from 'three'
import type { ClimbPose, Draw, PilotPose } from '../game/rig'
import { RUNGS } from '../ui/map'
import { longTail, shortTail, longHem, shortHem, type Silk } from './heroSilk'
import type { HeroForm } from './heroForms'
import {
  PI,
  begin,
  bone,
  clamp,
  glow,
  heading,
  here,
  lerp,
  load,
  mix,
  part,
  place,
  pop,
  push,
  reach,
  save,
  shift,
  smooth,
  spot,
  tint,
  turn,
} from '../drones/crewParts'

// The scavenger, drawn each frame from sculpted forms (heroForms.ts) on a small skeleton: pelvis, a chest
// that turns towards the gun, a neck and head, two-bone legs and arms reaching their goals (crewParts.ts).
// Nothing is kept between calls: every pose is worked out from the pose it is given. `joints` holds the
// skeleton of the last call, for tests.

const { sin, cos, sqrt, abs, hypot, min } = Math
const TAU = PI * 2

const INK = 0x192136
const SLATE = 0x344363
const TEAL = 0x29857f
const DEEP = 0x255569
const RED = 0xff4222
const CRIMSON = 0xd92619
const GOLD = 0xffb421
const MINT = 0x63ffdb
const OXIDE = 0xad4926
const LEATHER = 0x703921
const BONE = 0xffe6ad
const STEEL = 0x283649
const COPPER = 0xc96529
const YELLOW = 0xffdb6a
const BEAM = 0xfff3a6
const VOID = 0x07060b

// Radians of stride for each metre travelled, as `move` in scavenger.ts counts it: a footfall
// every 2.09 m, which is a jog at walking speed and a sprint at a run.
const PACE = 1.5
// The ankle stands this high when the sole is flat on the ground.
const ANKLE = 0.12
// Where the Lift drone's claw closes: 0.5 m under its centre, which rides 2.45 m above the feet.
const GRIP = 1.95
// The pelvis stands this high, and the chest sits this far above it.
const STAND = 1.02
const WAIST = 0.12
// Bones, in metres.
const THIGH = 0.45
const SHIN = 0.44
const UPPER = 0.31
const FORE = 0.36 // elbow to the middle of the hand
const HIP_X = 0.095
const SHOULDER_X = 0.215
const SHOULDER_Y = 0.335
const NECK = 0.43

const ROOT = new Matrix4()
const HIPS = new Matrix4()
const CHEST = new Matrix4()
const HEAD = new Matrix4()
const GUN = new Matrix4()
const UP = new Vector3(0, 1, 0)
const right = new Vector3()
const back = new Vector3()
const travel = new Vector3()
const wind = new Vector3()
const from = new Vector3()
const goal = new Vector3()
const pole = new Vector3()
const mid = new Vector3()
const end = new Vector3()
const wrist = new Vector3()
const hem = new Vector3()
const side = new Vector3()
const vt = new Vector3()
const va = new Vector3()
const vb = new Vector3()
const vc = new Vector3()
const vd = new Vector3()
const cur = new Vector3()
const CLOTH = new Matrix4()
const dir = new Vector3()
const tangent = new Vector3()
const LADDER = new Matrix4()
const SLUNG = new Matrix4()
const turned = new Quaternion()
const unturned = new Quaternion()
const thighSwing = [0, 0]
let blow = 0
let stir = 1 // how much the cloth moves of itself: little in still air
let floor = 0
let now = 0

// The skeleton of the last pose drawn, in the world: [left, right] for limbs.
export const joints = {
  hip: [new Vector3(), new Vector3()],
  knee: [new Vector3(), new Vector3()],
  ankle: [new Vector3(), new Vector3()],
  shoulder: [new Vector3(), new Vector3()],
  elbow: [new Vector3(), new Vector3()],
  hand: [new Vector3(), new Vector3()],
  grip: [new Vector3(), new Vector3()], // where each hand was sent
  neck: new Vector3(),
  head: new Vector3(), // the middle of the hood
  pelvis: new Vector3(),
  chest: new Vector3(),
}

// Twin streamers. The long one leaves the knot outboard of the left shoulder,
// the shorter one rolls over the pack. Bend in the travel frame so a headwind
// can lift the tips but cannot drive the roots forward through the pack.
function streamer(anchor: Vector3, outer: boolean, down: number) {
  const tail = outer ? longTail : shortTail
  const tip = outer ? longHem : shortHem
  const n = tail.spans + tip.spans
  const phase = outer ? 0 : 1.8
  const width = outer ? 0.18 : 0.142
  const breeze = wind.dot(right)
  const lift = wind.dot(back)
  const speed = clamp(blow, 0, 1.6)
  const swing = sin(now * 3.3 + phase)
  cur.copy(anchor)
  for (let i = 0; i <= n; i++) {
    const u = i / n
    const root = (1 - u) ** 4
    const wave = sin(now * 5.2 - u * 8.5 + phase)
    const across = cur.dot(right) - anchor.dot(right)
    const separate = outer ? -0.159 : 0.075
    const drift = breeze * 0.55 + swing * 0.1 * stir + wave * (0.095 * stir + 0.08 * speed)
    const lateral = (separate - across) * (0.95 + 2.6 * root) + drift * (1 - root)
    const trail = 0.23 + Math.max(-0.12, lift * 1.25) + root * 2.8 + (outer ? 0 : 0.21)
    dir
      .copy(back)
      .multiplyScalar(trail + wave * (0.12 * stir + 0.13 * speed))
      .addScaledVector(right, lateral)
      .addScaledVector(UP, -1 + 0.8 * root + 0.55 * wind.y + wave * speed * 0.21)
    // On the ground the loose ends fan out beside the body.
    dir
      .lerp(
        hem
          .copy(right)
          .multiplyScalar(outer ? -1 : -0.76)
          .addScaledVector(back, outer ? 0.72 : 0.09)
          .addScaledVector(UP, -0.14 - 1.18 * smooth(0.12, 0.65, u)),
        down,
      )
      .normalize()
    const len = outer ? 0.077 : 0.068
    const low = clamp((floor - cur.y) / len, -1, 1)
    if (dir.y < low) {
      dir.y = 0
      dir.normalize().multiplyScalar(sqrt(1 - low * low))
      dir.y = low
    }
    side
      .copy(right)
      .addScaledVector(back, (0.36 + u * 0.62) * wave + (outer ? -0.2 : 0.25) + 0.18 * sin(12 * u + phase) + down * 1.5)
    if (i === 0) tangent.copy(dir)
    else tangent.lerp(dir, 0.62).normalize()
    const w = width * (0.76 + 0.28 * smooth(0, 0.35, u) - 0.27 * u ** 3)
    if (i <= tail.spans) tail.row(i, cur, tangent, side, w)
    if (i >= tail.spans) tip.row(i - tail.spans, cur, tangent, side, w, i === n ? 0.052 : 0)
    cur.addScaledVector(dir, len)
  }
  cloth(tail, outer ? 'longTail' : 'shortTail', outer ? RED : CRIMSON)
  cloth(tip, outer ? 'longHem' : 'shortHem', GOLD)
}

function cloth(piece: Silk, name: HeroForm, color: number) {
  piece.finish()
  const s = piece.size
  load(CLOTH.setPosition(piece.center))
  part(name, color, 0, 0, 0, s.x, s.y, s.z)
  pop()
}

function portrait() {
  load(HEAD)
  part('stormHood', TEAL, 0, 0.157, 0.011, 0.33, 0.334, 0.4)
  part('binding', 0x418d80, 0, 0.155, -0.14925, 0.3, 0.3, 0.0855)
  // Nothing of a face is ever seen: the hood is filled with its own dark, set back from the lip.
  part('orb', VOID, 0, 0.142, -0.005, 0.232, 0.262, 0.214)
  pop()
}

function kneeGuard(knee: Vector3, ankle: Vector3, ivory: boolean) {
  // Face the plate out of the shin, including when the heel kicks up.
  dir.subVectors(ankle, knee).normalize()
  side.crossVectors(right, dir).normalize()
  va.lerpVectors(knee, ankle, 0.035).addScaledVector(side, 0.065)
  vb.lerpVectors(knee, ankle, 0.42).addScaledVector(side, 0.079)
  bone('sleeve', ivory ? BONE : STEEL, va, vb, 0.151, 0.075, right, 0.087)
}

let stepAlong = 0
let stepUp = 0
let stepToe = 0
// Where one foot is in its cycle. It strikes the ground ahead of the hips at phase 0, is carried
// back under the body at exactly the speed of the ground, then kicks up behind and swings through.
function step(p: number, run: number) {
  p %= TAU
  if (p < 0) p += TAU
  const stance = lerp(1.3, 1.05, run)
  const lead = lerp(0.46, 0.4, run)
  const trail = lead - stance / PACE
  if (p < stance) {
    const q = p / stance
    stepAlong = lead - p / PACE
    stepUp = 0
    // heel strike, flat through the middle of the stance, then up onto the toes
    stepToe = 0.22 * (1 - smooth(0, 0.22, q)) - 0.7 * smooth(0.6, 1, q)
  } else {
    const u = (p - stance) / (TAU - stance)
    const u2 = u * u
    const u3 = u2 * u
    stepAlong = (2 * u3 - 3 * u2 + 1) * trail + (u3 - 2 * u2 + u) * -1.5 + (3 * u2 - 2 * u3) * lead + (u3 - u2) * -0.9
    stepUp = lerp(0.22, 0.38, run) * sin(PI * u ** 0.7)
    stepToe = lerp(-0.7 - 0.45 * sin(PI * clamp(u / 0.5)), 0.22, smooth(0.3, 0.95, u))
  }
}

// Where a hand or a foot is on a ladder, in the ladder's own frame (x to the right, y in the world, -z beyond it).
// Each takes every other rung: it holds one while the body goes by, then reaches for the one two above. It is all
// worked out from the body's height, so what holds does not slip, and coming down is the same thing backwards.
// `reach` is how far above the feet it takes hold.
const HOLD = 0.58
let away = 0
function rung(v: Vector3, c: ClimbPose, feet: number, k: number, reach: number, hand: boolean) {
  const pair = RUNGS * 2
  const at = (feet - c.rung + reach) / pair + (k > 0 ? 0.5 : 0)
  const n = Math.floor(at)
  const f = at - n
  let u = smooth(HOLD, 1, f)
  // Stopped half way, it goes to whichever rung is nearer.
  u = lerp(u, u > 0.5 ? 1 : 0, c.still)
  away = sin(PI * u)
  const y = c.rung + (n + u - (k > 0 ? 0.5 : 0)) * pair
  // Past the last rung there are the rails.
  const rail = hand ? smooth(c.top - 0.05, c.top + 0.3, y) : 0
  v.set(k * lerp(hand ? 0.17 : 0.13, 0.3, rail), y + away * (hand ? 0.03 : 0.07), (hand ? 0.09 : 0.17) * away)
  if (c.slide > 0) {
    // Down the rails: hands round them at the shoulders, insteps against their outsides.
    vd.set(k * 0.31, feet + (hand ? (k < 0 ? 1.52 : 1.36) : k < 0 ? 0.2 : 0.12), 0)
    v.lerp(vd, c.slide)
    away *= 1 - c.slide
  }
  return v.applyMatrix4(LADDER)
}
const around = (a: number) => Math.atan2(sin(a), cos(a))

export function pilot(draw: Draw, pose: PilotPose, muzzle: Vector3): void {
  const t = pose.t
  const first = !!pose.first
  const death = clamp(pose.death)
  const buckle = smooth(0, 0.28, death) // the knees go
  const topple = smooth(0.2, 0.78, death) // down onto the face
  const settle = smooth(0.7, 1, death)
  const drop = smooth(0.12, 0.55, death) // the hands leave the gun
  const alive = 1 - buckle
  const carry = smooth(0, 1, clamp(pose.carry || 0)) * alive // hanging from the Lift drone
  const c = pose.climb
  const climb = c ? smooth(0, 1, clamp(c.on)) * alive * (1 - carry) : 0
  const armed = c && climb ? lerp(1, clamp(c.armed), climb) : 1 // the gun in the right hand, not on the back
  // On a ladder the body faces the rungs, whichever way the scavenger looks. With the gun out it opens towards the aim.
  const look = c && climb ? around(pose.yaw - c.yaw) : 0
  const open = Math.sign(look) * Math.max(0, abs(look) - 0.8) * 0.75 * armed
  const yaw = c && climb ? pose.yaw + around(c.yaw + open - pose.yaw) * climb : pose.yaw
  const aside = clamp(look - open, -1.1, 1.1) * climb // how much further the chest and head turn
  const wrench = aside * 0.75 * armed
  // Which side has just taken hold: the body leans over to it as it pulls up.
  const pull = c && climb ? sin(((pose.at.y - c.rung) / (RUNGS * 2)) * TAU) * (1 - c.still) * (1 - c.slide) * climb : 0
  const slide = c ? c.slide * climb : 0
  const air = pose.airborne ? alive * (1 - carry) : 0
  const ground = pose.airborne ? 0 : (1 - carry) * (1 - climb)
  const move = clamp(pose.move) * alive * (1 - climb)
  const run = clamp(pose.run) * move
  const sx = clamp(pose.strafe, -1, 1)
  const forth = clamp(pose.forth, -1, 1) // 1 going forwards, -1 backwards, 0 sideways
  const sz = -forth
  const retreat = smooth(0.1, 0.5, sz) // 1 when backing away
  const rise = clamp(pose.fall / 7, -1, 1)
  const land = clamp(pose.land) ** 2 * alive
  const dash = clamp(pose.dash) * alive
  const hurt = clamp(pose.hurt)
  const tuck = clamp(pose.tuck || 0) * alive
  const heat = clamp(pose.heat || 0)
  const recoil = clamp(pose.recoil) * (1 - drop)
  const after = sin(PI * recoil) * (1 - drop) // the kick, arriving a moment later further down the body
  const pitch = clamp(pose.pitch, -1.35, 1.35) * (1 - drop)
  const ph = pose.stride
  const gait = move * ground
  const idle = (1 - move) * ground
  const lean = (move * 0.1 + run * 0.15) * lerp(1, 0.45, retreat) * (1 - carry) + dash * 0.45
  const tiltX = lean * sz
  const tiltZ = -lean * sx
  const breath = sin(t * 1.8) * alive
  const swing = cos(ph) * gait * forth // 1 as the left foot lands in front
  const sway = cos(ph - 0.6) * gait // 1 with the weight on the left foot
  const twist = -0.18 * swing // the pelvis turns with the leading leg
  const face = -0.5 * Math.atan2(sx, abs(sz) + 1e-4) * min(1, hypot(sx, sz)) * (1 - 2 * retreat) * gait // and towards the way of travel
  const bounce = cos(2 * (ph - 2.15)) * gait // 1 in mid flight, -1 with a foot under the body
  const flap = sin(2 * ph - 3.4) * gait // loose things, a beat behind the bounce

  // The pelvis drops onto the leg that takes the weight, and the body rises again through the push.
  let hy =
    STAND -
    (0.04 + 0.03 * run) * gait +
    (0.035 + 0.02 * run) * bounce -
    0.2 * land -
    0.14 * dash -
    0.05 * hurt * alive +
    0.005 * breath * idle
  hy = lerp(hy, 0.92, carry)
  hy = lerp(hy, 0.97 + 0.02 * abs(pull) - 0.1 * slide, climb)
  hy = lerp(lerp(hy, 0.6, buckle), 0.2 + 0.07 * sin(PI * settle) * (1 - settle), topple)

  begin(draw, pose.at, yaw)
  if (c) LADDER.makeRotationY(-c.yaw).setPosition(c.x, 0, c.z)
  if (carry > 0) {
    // the whole body swings from the claw, trailing behind the way of travel
    shift(0, GRIP, 0)
    turn((-0.22 * move * forth + 0.05 * sin(t * 1.7)) * carry, 0, (-0.2 * sx * move + 0.04 * cos(t * 1.3)) * carry)
    shift(0, -GRIP, 0)
  }
  tint(hurt * 0.3)
  save(ROOT)
  heading(right, ROOT, 1, 0, 0)
  heading(back, ROOT, 0, 0, 1)
  heading(travel, ROOT, sx, 0, sz)

  push()
  shift(
    0.1 * carry - 0.03 * sway + 0.035 * pull,
    hy,
    0.08 * buckle * (1 - topple) - 0.3 * topple - (0.1 - 0.14 * slide) * climb,
  )
  turn(
    lerp(tiltX * 0.5 + buckle * 0.22 + 0.06 * land + (0.02 - 0.16 * slide) * climb, -1.42, topple),
    twist + face - 0.14 * idle + 0.3 * topple - 0.03 * after - 0.1 * pull,
    tiltZ * 0.5 - 0.07 * sway - 0.1 * carry + 0.18 * topple + 0.06 * pull,
  )
  save(HIPS)
  shift(0, WAIST, 0)
  turn(
    tiltX * 0.5 +
      pitch * 0.45 * lerp(1, 0.6 * armed, climb) -
      0.06 * climb * (1 - armed) +
      0.18 * hurt * alive -
      0.3 * land +
      0.07 * rise * air +
      0.01 * breath +
      0.035 * flap +
      0.05 * recoil -
      0.25 * buckle * (1 - topple),
    -0.4 * alive * (1 - 0.6 * carry) * lerp(1, armed, climb) -
      wrench +
      0.24 * pull -
      twist * 1.7 -
      face * 0.8 -
      0.1 * recoil +
      0.06 * hurt * sin(t * 41) +
      0.45 * topple,
    tiltZ * 0.5 + 0.06 * sway - 0.12 * carry - 0.1 * topple - 0.09 * pull,
  )
  save(CHEST)
  shift(0, NECK, 0.012)
  // The head keeps to the aim: it turns back against the chest and only nods a little with the stride.
  turn(
    pitch * lerp(0.35, 0.8 - 0.45 * armed, climb) +
      0.12 * climb * (1 - armed) -
      tiltX * 0.6 -
      0.3 * hurt * alive +
      0.2 * land -
      0.02 * flap +
      0.05 * after -
      0.3 * buckle * (1 - topple) +
      0.35 * topple,
    0.4 * alive * (1 - 0.6 * carry) * lerp(1, armed, climb) -
      (aside - wrench) -
      0.14 * pull +
      0.12 * idle +
      0.04 * sin(t * 0.6) * idle +
      twist * 0.7 +
      face * 0.3 +
      0.95 * topple,
    0.3 * topple - 0.12 * carry - 0.04 * sway,
  )
  save(HEAD)
  pop()
  spot(joints.pelvis, HIPS, 0, 0, 0)
  spot(joints.chest, CHEST, 0, 0.2, 0)
  spot(joints.neck, HEAD, 0, 0, 0)
  spot(joints.head, HEAD, 0, 0.13, 0.02)

  // The air the cloth feels: against the way of travel, up when falling, down under the Lift
  // drone's rotors, whatever wind there is, gusting from the south-west, and to the far side of a turn.
  const force = pose.wind ?? 1
  const gust = force * (0.15 + 0.08 * sin(t * 0.63) + 0.04 * sin(t * 1.9))
  wind.copy(travel).multiplyScalar(-(move * 0.6 + run * 0.7 + 2.4 * dash))
  wind.x += gust * 0.8
  wind.z -= gust * 0.6
  wind.addScaledVector(right, clamp((pose.spin ?? 0) * 0.1, -0.5, 0.5) * alive)
  wind.y += air * clamp(-pose.fall * 0.09, -0.45, 1.1) - 0.25 * carry + 1.1 * slide
  blow = wind.length() + 0.6 * carry + 0.4 * after
  stir = lerp(0.3, 1, clamp(Math.max(force, blow)))
  floor = pose.airborne || carry > 0 || climb > 0 ? -1e9 : pose.at.y + 0.046
  now = t

  // The gun is carried on the right at chest height, under the shoulder, and keeps to the aim while the body
  // moves around it. Its place is the one the world muzzle (follow.ts) is worked out from.
  spot(va, CHEST, 0.37, 0.18, -0.16).lerp(spot(vb, ROOT, 0.43, hy + 0.31, -0.02), 0.5)
  if (drop > 0) {
    va.lerp(spot(vb, ROOT, 0.5, 0.109, -0.62), drop)
    va.y += 0.28 * sin(PI * drop)
  }
  // Keep the brake clear of the ground at the bottom of the aim arc.
  const elevation = pitch + 0.08 * recoil - 0.06 * land + 0.025 * flap
  va.y = Math.max(va.y, pose.at.y - 1.31 * sin(elevation) + 0.08 * cos(elevation))
  load(GUN.makeRotationY(-pose.yaw - 0.6 * drop).setPosition(va))
  // Raise the barrel as it comes back. A straight pull would drag the
  // support hand through the ribs long before the muzzle cleared the wall.
  turn(lerp(elevation, 1.04, tuck), 0.02 * sway, -1.45 * drop)
  shift(0, -0.045 * tuck, 0.12 * recoil + 0.092 * tuck)
  save(GUN)
  pop()
  if (armed < 1) {
    // Slung across the pack, muzzle down.
    load(CHEST)
    shift(0.17, 0.42, 0.4)
    turn(-1.5, 0, 0)
    turn(0, 0.42, 0)
    save(SLUNG)
    pop()
    va.setFromMatrixPosition(GUN).lerp(vb.setFromMatrixPosition(SLUNG), 1 - armed)
    turned.setFromRotationMatrix(GUN).slerp(unturned.setFromRotationMatrix(SLUNG), 1 - armed)
    // Swung out round the shoulder on its way, not through it.
    va.addScaledVector(right, 0.28 * sin(PI * armed))
    GUN.makeRotationFromQuaternion(turned).setPosition(va)
  }

  // Legs: tapered trousers into tall boots. The knee bends forward over the toes, the sole lies flat
  // while the foot is planted and rolls from heel to toe.
  for (let k = -1; k <= 1; k += 2) {
    const s = k < 0 ? 0 : 1
    step(ph + (k > 0 ? PI : 0), run)
    const along = stepAlong * gait
    let fx = k * 0.12 + sx * along + k * 0.07 * land + k * 0.035 * idle
    if (k * fx < 0.06) fx = k * 0.06 // the feet never cross
    let fy = ANKLE + stepUp * gait
    let fz = sz * along + idle * (k < 0 ? -0.1 : 0.12)
    let toe = stepToe * gait * forth
    if (air > 0) {
      // one knee up on the way up, both legs reaching for the ground on the way down
      const u = (rise + 1) / 2
      fx = lerp(fx, k * 0.13, air)
      fy = lerp(fy, k < 0 ? lerp(0.24, 0.5, u) : lerp(0.18, 0.3, u), air)
      fz = lerp(fz, k < 0 ? lerp(-0.16, -0.22, u) : lerp(0.16, 0.32, u), air)
      toe = lerp(toe, k < 0 ? -0.3 : -0.75, air)
    }
    const lunge = (k < 0 ? 0.4 : -0.5) * dash
    toe += dash * (k > 0 ? -0.6 : 0.1)
    // the ankle rises as the foot tips, so the boot rolls on the ground and not through it
    fy += (toe < 0 ? 0.2 : 0.08) * abs(sin(toe)) * ground
    toe -= 2.84 * topple // soles up once face down
    fx = lerp(fx + sx * lunge, k * 0.2 + 0.05, topple)
    fy = lerp(fy + (k > 0 ? 0.1 : 0.02) * dash, 0.118, topple * topple)
    fz = lerp(fz + sz * lunge, k < 0 ? 0.5 : 0.64, topple)
    spot(goal, ROOT, fx, fy, fz)
    if (carry > 0) {
      // hanging: loose, one knee a little bent, swinging
      const loose = sin(t * 2.3 + k * 0.9) * 0.07
      goal.lerp(spot(vb, HIPS, k * 0.1, k < 0 ? -0.86 : -0.76, (k < 0 ? -0.03 : 0.2) + loose), carry)
      toe = lerp(toe, -0.6 + loose * 2, carry)
    }
    if (c && climb > 0) {
      // The ball of the foot on a rung, the heel a little down; lifted clear and pointed as it steps up.
      rung(vb, c, pose.at.y, k, 0.56, false)
      vb.y += ANKLE + 0.02 - 0.03 * slide
      vb.addScaledVector(heading(va, LADDER, 0, 0, 1), 0.1 - 0.05 * slide)
      vb.addScaledVector(heading(va, LADDER, k, 0, 0), 0.03 * slide)
      goal.lerp(vb, climb)
      toe = lerp(toe, 0.12 - 0.5 * away, climb)
    }
    // Roll on the heel, toe or instep as the body falls.
    const sole = Math.max(
      0.12 * Math.max(0, cos(toe)) - 0.209 * sin(toe),
      0.12 * cos(toe) + 0.093 * sin(toe),
      -0.095 * cos(toe) - 0.045 * sin(toe),
    )
    goal.y = Math.max(goal.y, pose.at.y + sole)
    spot(from, HIPS, k * HIP_X, -0.06, 0)
    heading(
      pole,
      ROOT,
      lerp(k * (0.15 + 0.4 * climb + 0.5 * slide) + sx * 0.3 * gait, k * 0.9, topple),
      lerp(0.05, 0.099, topple),
      lerp(-1, -0.4, topple),
    )
    reach(from, goal, THIGH, SHIN, pole, mid, end)
    joints.hip[s].copy(from)
    joints.knee[s].copy(mid)
    joints.ankle[s].copy(end)
    // how far the thigh swings forward of straight down, in the hips' own frame, for the coat
    va.subVectors(mid, from).normalize()
    heading(vb, HIPS, 0, 0, -1)
    heading(vc, HIPS, 0, -1, 0)
    thighSwing[s] = Math.atan2(va.dot(vb), va.dot(vc))
    if (first) continue
    // Jodhpurs gather above a narrow knee. The gaiter widens into a
    // turned-down cuff, with the enamel shin guard slipped under it.
    bone('sleeve', SLATE, from, mid, 0.224, 0.235, right, 0.12)
    bone('limb', INK, mid, va.lerpVectors(mid, end, 0.65), 0.157, 0.17, right, 0.13)
    va.lerpVectors(mid, end, 0.26)
    bone('sleeve', LEATHER, va, end, 0.187, 0.198, right, 0.072)
    bone('cylinder', INK, va, vb.lerpVectors(mid, end, 0.36), 0.19, 0.198, right)
    kneeGuard(mid, end, k > 0)
    place(climb > 0.5 ? LADDER : ROOT, end)
    turn(toe, -k * (0.12 + 0.3 * slide) * (1 - gait * 0.6) - (k > 0 ? 0.35 * idle : 0))
    part('shoe', LEATHER, 0, -0.005, -0.056, 0.163, 0.2, 0.29)
    part('block', INK, 0, -0.1, -0.056, 0.17, 0.04, 0.297)
    part('block', STEEL, 0, -0.064, -0.155, 0.16, 0.072, 0.104, 0.12)
    part('block', OXIDE, 0, -0.011, -0.04, 0.161, 0.035, 0.151, -0.38)
    pop()
  }

  if (!first) {
    load(HIPS)
    part('trunk', INK, 0, -0.015, 0, 0.357, 0.235, 0.262, PI)
    // Four gores pivot at the belt, over the fronts and backs of the
    // corresponding thighs. Each has a lining, two pleats and a swept hem.
    for (let i = 0; i < 4; i++) {
      const k = i & 1 ? 1 : -1
      const rear = i >= 2
      const h = rear ? 0.504 : 0.307
      const thigh = thighSwing[i & 1]
      const swing = rear
        ? -0.1 - 0.86 * clamp(-thigh, 0, 1.18) - 0.28 * clamp(blow)
        : 0.035 + 0.89 * clamp(thigh, 0, 1.3)
      push()
      shift(0, 0.08, 0)
      turn(lerp(swing + 0.028 * sin(now * 4 + i) * blow, rear ? -0.06 : -0.5, topple))
      turn(0, rear ? PI + k * 0.74 : -k * 0.79)
      part('flap', rear ? TEAL : DEEP, 0, -h / 2, -0.192, 0.403, h, 0.162)
      pop()
    }
    part('block', LEATHER, 0, 0.083, 0, 0.405, 0.092, 0.332)
    part('block', GOLD, -0.026, 0.082, -0.169, 0.095, 0.061, 0.026)
    part('block', OXIDE, -0.199, 0.009, 0.003, 0.093, 0.175, 0.145, 0, -0.22, -0.15)
    part('block', INK, -0.205, 0.046, 0.003, 0.106, 0.082, 0.155, 0, -0.22, -0.15)
    part('box', GOLD, -0.26, 0.018, -0.01, 0.012, 0.039, 0.04, 0, -0.22, -0.15)
    pop()

    load(CHEST)
    part('trunk', DEEP, 0, 0.176, 0, 0.478, 0.493, 0.311)
    part('trunk', TEAL, 0, 0.277, 0.003, 0.519, 0.294, 0.342)
    for (let k = -1; k <= 1; k += 2) {
      here(va, k * 0.128, 0.4, 0.143)
      here(vt, k * 0.135, 0.401, -0.085)
      here(vb, k * 0.138, 0.337, -0.165)
      here(vc, k * 0.106, 0.01, -0.138)
      bone('block', INK, va, vt, 0.057, 0.032, right, 0.035)
      bone('block', INK, vt, vb, 0.057, 0.032, right, 0.027)
      bone('block', INK, vb, vc, 0.055, 0.033, right, 0.034)
      part('block', BONE, k * 0.127, 0.238, -0.173, 0.062, 0.046, 0.019, 0, -k * 0.26, -k * 0.1)
    }
    // An armoured radio satchel with one big enamel hatch and a glowing
    // recessed power gauge. A short fly rod aerial clears the hood on turns.
    part('block', STEEL, 0.022, 0.186, 0.21, 0.339, 0.371, 0.19)
    part('block', BONE, 0.022, 0.21, 0.272, 0.305, 0.287, 0.123)
    // Enamel around a brass-rimmed lens. The lens catches the blue of a
    // shield while the bars beside it always show the health underneath.
    const life = clamp(pose.health ?? 1)
    const lens = pose.shielded ? 0x66caff : life < 0.3 ? 0xff6044 : MINT
    part('block', INK, 0.04, 0.217, 0.334, 0.254, 0.174, 0.028)
    part('cylinder', COPPER, 0.067, 0.217, 0.352, 0.161, 0.034, 0.161, PI / 2)
    part('ring', GOLD, 0.067, 0.217, 0.371, 0.144, 0.144, 0.091)
    part('cylinder', INK, 0.067, 0.217, 0.37, 0.12, 0.019, 0.12, PI / 2)
    if (life > 0) {
      glow('cylinder', lens, 0.067, 0.217, 0.382, 0.091, 0.012, 0.091, PI / 2)
      glow('oct', mix(lens, 0xffffff, 0.64), 0.067, 0.217, 0.389, 0.04, 0.077, 0.019)
    }
    for (let i = -1; i <= 1; i++) part('box', COPPER, -0.052, 0.217 + i * 0.033, 0.35, 0.039, 0.011, 0.009)
    part('block', OXIDE, 0.022, 0.047, 0.262, 0.359, 0.105, 0.175)
    for (let k = -1; k <= 1; k += 2) {
      const x = 0.022 + k * 0.105
      part('block', INK, x, 0.047, 0.263, 0.043, 0.116, 0.189)
      part('box', GOLD, x, 0.064, 0.36, 0.051, 0.032, 0.012)
      part('block', OXIDE, x, 0.34, 0.299, 0.05, 0.072, 0.083)
    }
    part('block', STEEL, 0.209, 0.217, 0.229, 0.089, 0.252, 0.158)
    part('block', INK, 0.211, 0.218, 0.309, 0.077, 0.202, 0.023)
    for (let i = 0; i < 4; i++) {
      const y = 0.15 + 0.045 * i
      if (life > i / 4) glow('box', life < 0.3 ? 0xff6044 : 0x8affe1, 0.211, y, 0.324, 0.048, 0.029, 0.014)
      else part('box', SLATE, 0.211, y, 0.324, 0.048, 0.029, 0.014)
    }
    here(va, 0.194, 0.301, 0.237)
    here(vb, 0.272, 0.629, 0.269).addScaledVector(wind, 0.025)
    bone('cylinder', STEEL, va, vb, 0.015, 0.015, right)
    bone('cylinder', GOLD, va, vt.lerpVectors(va, vb, 0.29), 0.04, 0.04, right)
    bone('cylinder', BONE, vb, vt.lerpVectors(va, vb, 0.93), 0.024, 0.024, right)
    // Crossed layers of the neck wrap, a flattened knot and two unequal ends.
    part('wrap', CRIMSON, 0, 0.402, 0, 0.449, 0.152, 0.404, 0.06, 0, 0.08)
    part('wrap', RED, -0.008, 0.45, 0.003, 0.463, 0.157, 0.409, -0.07, 0, -0.09)
    part('block', RED, -0.166, 0.438, 0.16, 0.173, 0.146, 0.156, -0.3, 0.45, 0.54)
    part('hex', GOLD, 0.11, 0.449, 0.185, 0.082, 0.029, 0.082, PI / 2, 0.38)
    part('hex', OXIDE, 0.114, 0.449, 0.199, 0.048, 0.016, 0.048, PI / 2, 0.38)
    here(vc, -0.189, 0.448, 0.187)
    here(vd, -0.134, 0.438, 0.19)
    pop()
    streamer(vc, true, topple)
    streamer(vd, false, topple)
    portrait()
  }

  // Arms: the right hand on the grip, the left across on the side handle, until the gun falls.
  // Under the Lift drone the left hand lets go and holds the claw instead.
  for (let k = -1; k <= 1; k += 2) {
    const s = k < 0 ? 0 : 1
    spot(from, CHEST, k * SHOULDER_X, SHOULDER_Y, 0.01)
    if (k > 0) spot(goal, GUN, 0, -0.15, -0.05)
    else spot(goal, GUN, -0.17, -0.01, -0.36)
    if (k < 0 && carry > 0) goal.lerp(spot(vb, ROOT, 0, GRIP, 0), carry)
    // On a ladder a hand takes the rungs unless it has the gun.
    const grasp = c ? climb * (k < 0 ? 1 : 1 - armed) : 0
    if (c && grasp > 0) {
      rung(vb, c, pose.at.y, k, 1.86, true).addScaledVector(heading(va, LADDER, 0, 0, 1), 0.045)
      goal.lerp(vb, grasp)
    }
    if (drop > 0) goal.lerp(spot(vb, ROOT, k < 0 ? -0.45 : 0.6, 0.08, k < 0 ? -1.3 : -0.5), drop)
    joints.grip[s].copy(goal)
    const hang = k < 0 ? carry : 0
    // the elbows hang down from the chest, the right one back past the ribs and the left one under the
    // gun; aiming low brings the grip up behind the shoulder, so the right elbow swings out to the side
    heading(pole, CHEST, k > 0 ? 0.75 : -0.6, k > 0 ? -0.6 : -0.8, k > 0 ? 0.5 : 0)
    if (k > 0) pole.lerp(heading(va, ROOT, 1, -0.45, 0.3), smooth(-0.3, -1.1, pitch))
    pole.lerp(heading(va, ROOT, k * 0.75, -0.8, 0.35), grasp)
    pole.lerp(heading(va, ROOT, -0.9, 0.1, 0.5), hang).lerp(heading(va, ROOT, k, 0.4, 0.2), drop)
    // During a sideways dash into a high shot, let the shoulder blade
    // travel forward under its sleeve before the elbow runs out of reach.
    const distance = from.distanceTo(goal)
    const extension = clamp(distance - (UPPER + FORE - 0.016), 0, 0.045) * (1 - drop)
    if (extension > 0) from.lerp(goal, extension / distance)
    reach(from, goal, UPPER, FORE, pole, mid, end)
    joints.shoulder[s].copy(from)
    joints.elbow[s].copy(mid)
    joints.hand[s].copy(end)
    dir.subVectors(end, mid).normalize()
    wrist.copy(end).addScaledVector(dir, -0.046)
    if (!first) {
      bone('sleeve', DEEP, from, mid, 0.159, 0.159, right, 0.117)
      va.lerpVectors(from, mid, 0.41)
      bone('sleeve', k > 0 ? BONE : TEAL, from, va, 0.224, 0.228, right, 0.135)
      bone('cylinder', INK, va.lerpVectors(from, mid, 0.53), vb.lerpVectors(from, mid, 0.637), 0.181, 0.185, right)
      bone('cylinder', GOLD, va.lerpVectors(from, mid, 0.44), vb.lerpVectors(from, mid, 0.5), 0.187, 0.192, right)
    }
    bone('limb', DEEP, mid, wrist, 0.102, 0.108, right, 0.108)
    bone('sleeve', k > 0 ? SLATE : TEAL, va.lerpVectors(mid, wrist, 0.17), wrist, 0.145, 0.156, right, 0.035)
    bone(
      'cylinder',
      k > 0 ? COPPER : GOLD,
      va.lerpVectors(mid, wrist, 0.79),
      vb.lerpVectors(mid, wrist, 0.91),
      0.125,
      0.126,
      right,
    )
    // Fingers curl over the front of the vertical handle. Both hands
    // rotate with the tool until the carrier or the ground takes its weight.
    place(grasp > 0.5 ? LADDER : GUN, end)
    turn(-pitch * hang, 0, k * (hang * 0.75 + drop * 0.4))
    part('block', INK, k * 0.021, 0, 0, 0.079, 0.105, 0.093)
    part('block', LEATHER, 0, -0.022, -0.038, 0.092, 0.059, 0.055, 0, -k * 0.22)
    part('block', LEATHER, 0, 0.024, -0.039, 0.091, 0.029, 0.052, 0, -k * 0.22)
    part('block', OXIDE, -k * 0.03, 0.022, -0.005, 0.04, 0.043, 0.079, -0.42, 0, 0)
    pop()
  }

  // A cut-down industrial coil gun. Yellow casing over a dark spine, with
  // an exposed copper accelerator between the shroud and the muzzle brake.
  // While a heavy shot charges the gun only leans back: the muzzle holds a growing light, and no jet until it leaves.
  const charge = clamp(pose.charge || 0) * (1 - drop)
  const fire = charge ? 0 : recoil * recoil
  load(GUN)
  part('block', STEEL, 0, -0.026, 0.002, 0.085, 0.115, 0.67)
  part('block', INK, 0, -0.022, 0.308, 0.094, 0.169, 0.089, -0.15)
  part('block', LEATHER, 0, -0.152, -0.045, 0.064, 0.203, 0.076, -0.16)
  part('cylinder', STEEL, -0.105, -0.01, -0.36, 0.04, 0.151, 0.04, 0, 0, PI / 2)
  part('cylinder', LEATHER, -0.17, -0.01, -0.36, 0.052, 0.155, 0.052)
  part('block', YELLOW, 0, 0.028, -0.262, 0.181, 0.188, 0.517)
  part('block', STEEL, 0, 0.116, -0.21, 0.091, 0.043, 0.281)
  part('block', INK, 0.084, 0.027, -0.183, 0.033, 0.107, 0.214)
  glow('box', mix(MINT, BEAM, fire), 0.103, 0.035, -0.181, 0.011, 0.036, 0.124)
  for (let i = 0; i < 2; i++) part('box', OXIDE, 0, 0.029, -0.367 - i * 0.046, 0.186, 0.091, 0.023, -0.38)
  part('hex', STEEL, 0, 0.011, -0.633, 0.149, 0.342, 0.15, PI / 2)
  part('hex', BONE, 0, 0.011, -0.636, 0.161, 0.193, 0.162, PI / 2)
  part('box', INK, 0, -0.059, -0.964, 0.051, 0.041, 0.509)
  part('box', YELLOW, 0, 0.081, -0.963, 0.052, 0.033, 0.524)
  // The coil: it glows ember as the gun heats, and each shot runs a pulse of light forward through the three rings.
  const hot = heat * heat
  glow(
    'cylinder',
    mix(mix(0x8a7a48, 0xff6a2a, hot), BEAM, 0.25 + 0.75 * fire),
    0,
    0.01,
    -0.97,
    0.045,
    0.4,
    0.045,
    PI / 2,
  )
  const run3 = (1 - recoil) * 3.6
  for (let i = 0; i < 3; i++) {
    const lit = charge ? clamp(charge * 3 - i) : recoil > 0 ? clamp(1 - abs(run3 - (i + 0.5))) : 0
    if (lit > 0.02 || hot > 0.1)
      glow('ring', mix(mix(COPPER, 0xff7a30, 0.8 * hot), BEAM, lit), 0, 0.01, -0.86 - i * 0.09, 0.135, 0.135, 0.16)
    else part('ring', COPPER, 0, 0.01, -0.86 - i * 0.09, 0.135, 0.135, 0.16)
  }
  part('ring', YELLOW, 0, 0.01, -1.25, 0.173, 0.173, 0.29)
  part('hex', STEEL, 0, 0.01, -1.194, 0.189, 0.097, 0.189, PI / 2)
  const flare = 0.03 + 0.2 * fire + 0.09 * charge
  glow('oct', BEAM, 0, 0.01, -1.23, flare, flare, flare * 1.7)
  if (fire > 0.04) {
    // a short jet out of the muzzle and a crossed streak, only for the first few frames of a shot
    glow('cone', BEAM, 0, 0.01, -1.26 - 0.3 * fire, 0.13 * fire, 0.6 * fire, 0.13 * fire, -PI / 2)
    glow('oct', BEAM, 0, 0.01, -1.27, 0.03, 0.4 * fire, 0.03)
    glow('oct', BEAM, 0, 0.01, -1.27, 0.4 * fire, 0.03, 0.03)
  }
  pop()
  // On its way out from the back it is not yet where the shot leaves from.
  if (armed > 0.9) spot(muzzle, GUN, 0, 0.01, -1.31)
}
