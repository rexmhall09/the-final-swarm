import { Euler, Quaternion } from 'three'
import { V, PI, clamp, cos, sin, max, min, mix, smooth } from '../game/math'
import { blend, iron, sides, steel, yellow } from '../render/paint'
import type { Motion } from '../enemies/beasts'
import type { Enemy } from '../game/session'
import { snap, type Rig } from '../enemies/beastKit'
import { GANTRY } from '../enemies/guardians'

// The server halls' heart: a hooded mainframe that hangs from a carriage on a gantry over the Heart Hall, turning on it
// to face the scavenger. Its chest is
// one great eye behind armoured lids and ribs; two long arms end in server banks with claws and gun barrels, and a
// fan of rack blades stands behind its shoulders like a crest. Heavy cables run from its shoulders up to the rail.
//
// Each attack has its own wind-up, growing from the first frame of the warning and peaking as the blow lands:
//   volley  it leans in and levels both arms at the mark, crest folded back, barrels run out; each shot kicks them up
//   close   it rears back and throws its arms wide and high, crest spread like wings; then claps them forward
//   rake    it twists away, one arm cocked over its head and the eye narrowed to a slit; then sweeps across
//   flood   it climbs its hanger with both arms raised overhead; then drives them down at the floor, again and again
//   call    it throws its head back, spreads its arms low and opens its ribs wide on the lit core
// Struck, it jolts back; stunned, it sags on its hanger with its arms hanging and its eye guttering; dying, one
// cable snaps, it drops to the floor rolling onto that side, the eye goes dark and its armour falls away.

const black = 0x111421,
  lacquer = 0x7f3845,
  lead = 0x393447,
  cord = 0xb24d46,
  plum = 0x532649,
  led = 0x729897,
  dark = 0x1c0d16
const axis = PI * 0.5

const keys = [
  'ty', // torso lift on the hanger
  'tp', // torso pitch, + leans back
  'tw', // torso twist
  'tr', // torso roll
  'abL', // arm out from the side
  'fwL', // arm swung forward
  'ebL', // elbow bend, forearm forward
  'abR',
  'fwR',
  'ebR',
  'fin', // crest blades spread out
  'back', // crest blades laid back
  'lid', // eye open
  'iris',
  'ribs', // chest ribs open
  'guns', // barrels run out
  'nod', // eye tipped up
] as const
type Key = (typeof keys)[number]
type Pose = Record<Key, number>
type Part = Partial<Pose>

const memory = new WeakMap<Enemy, { t: number; p: Pose }>()
const E = new Euler(),
  Q = new Quaternion(),
  tmp = new V()
function toward(p: Pose, q: Part, u: number) {
  if (u <= 0) return
  for (const k in q) p[k as Key] = mix(p[k as Key], q[k as Key]!, u)
}
// A point of the body (relative to the torso's pivot) in the frame the heart is drawn in.
function turned(x: number, y: number, z: number, yaw: number, pitch: number, roll: number) {
  return tmp.set(x, y, z).applyEuler(E.set(pitch, -yaw, roll, 'YXZ'))
}

const pivot = 4.6, // the ball joint the body hangs from
  shoulder = [3.55, 2.85, 0.1] as const,
  upper = 2.3,
  fore = 3.1,
  claw = 1.0

function wind(A: string, sign: number): [Part, Part] {
  switch (A) {
    case 'volley':
      return [
        {
          ty: -0.25,
          tp: -0.2,
          abL: 0.3,
          abR: 0.3,
          fwL: 1.3,
          fwR: 1.3,
          ebL: -0.1,
          ebR: -0.1,
          back: 1.05,
          fin: -0.25,
          lid: 1,
          iris: 0.7,
          guns: 1,
          ribs: 0,
          nod: -0.12,
        },
        { tp: -0.06, fwL: 1.55, fwR: 1.55, ebL: 0.18, ebR: 0.18, ty: -0.12, iris: 0.45, guns: 0.75, lid: 1 },
      ]
    case 'close':
      return [
        {
          ty: 0.35,
          tp: 0.22,
          abL: 1.85,
          abR: 1.85,
          fwL: -0.2,
          fwR: -0.2,
          ebL: 0.4,
          ebR: 0.4,
          fin: 1.05,
          back: 0.1,
          lid: 0.85,
          iris: 0.5,
          ribs: 0.45,
          nod: 0.15,
        },
        {
          ty: -0.15,
          tp: -0.15,
          abL: 0.55,
          abR: 0.55,
          fwL: 1.15,
          fwR: 1.15,
          ebL: 0.5,
          ebR: 0.5,
          fin: 0.3,
          ribs: 0.15,
          lid: 1,
          nod: -0.1,
        },
      ]
    case 'rake': {
      const [front, rear] = sign > 0 ? (['R', 'L'] as const) : (['L', 'R'] as const)
      return [
        {
          tw: -sign * 0.45,
          tr: sign * 0.1,
          ['ab' + front]: 0.65,
          ['fw' + front]: 1.9,
          ['eb' + front]: 0.6,
          ['ab' + rear]: 0.75,
          ['fw' + rear]: -0.45,
          ['eb' + rear]: 0.25,
          lid: 0.12,
          iris: 1,
          fin: 0.4,
          ribs: 0,
          nod: -0.08,
        } as Part,
        {
          tw: sign * 0.5,
          tr: -sign * 0.08,
          ['ab' + front]: 0.85,
          ['fw' + front]: 1.0,
          ['eb' + front]: 0.3,
          ['ab' + rear]: 0.5,
          ['fw' + rear]: 0.5,
          lid: 0.12,
          iris: 1,
        } as Part,
      ]
    }
    case 'flood':
      return [
        {
          ty: 1.0,
          tp: 0.2,
          abL: 0.3,
          abR: 0.3,
          fwL: 2.3,
          fwR: 2.3,
          ebL: 0.3,
          ebR: 0.3,
          fin: -0.1,
          back: 0.55,
          lid: 0.95,
          iris: 0.8,
          ribs: 0.3,
          nod: 0.2,
        },
        {
          ty: -0.35,
          tp: -0.35,
          abL: 0.42,
          abR: 0.42,
          fwL: 0.9,
          fwR: 0.9,
          ebL: 0.75,
          ebR: 0.75,
          fin: 0.2,
          back: 0.6,
          lid: 1,
          iris: 0.3,
          nod: -0.25,
        },
      ]
    case 'call':
      return [
        {
          ty: 0.3,
          tp: 0.38,
          abL: 0.95,
          abR: 0.95,
          fwL: -0.45,
          fwR: -0.45,
          ebL: 0.2,
          ebR: 0.2,
          fin: 0.9,
          back: -0.15,
          lid: 1,
          iris: 1,
          ribs: 1,
          nod: 0.15,
          guns: 0,
        },
        { ty: 0.1, tp: 0.12, abL: 0.85, abR: 0.85, fwL: -0.3, fwR: -0.3, fin: 1, ribs: 1, lid: 1, iris: 1.2 },
      ]
  }
  return [{}, {}]
}

function pose(e: Enemy, m: Motion): Pose {
  const { t, coil, act, hurt, dead } = m
  const A = e.action,
    s = e.seed,
    acting = A !== 'none' && coil === 0
  const p = {
    ty: 0.12 * sin(t * 0.9 + s),
    tp: 0.03 * sin(t * 0.6),
    tw: 0.06 * sin(t * 0.37 + s),
    tr: 0.03 * sin(t * 0.5 + 1),
    abL: 0.42 + 0.04 * sin(t * 0.8),
    fwL: 0.2 + 0.05 * sin(t * 0.7 + 1),
    ebL: 0.55 + 0.05 * sin(t * 0.9),
    abR: 0.42 + 0.04 * sin(t * 0.8 + 2),
    fwR: 0.2 + 0.05 * sin(t * 0.7 + 2.6),
    ebR: 0.55 + 0.05 * sin(t * 0.9 + 1.4),
    fin: 0,
    back: 0.3,
    lid: 0.62 + e.phase * 0.08 - max(0, sin(t * 0.7 + s)) ** 40,
    iris: e.phase * 0.2,
    ribs: 0.1,
    guns: 0,
    nod: 0,
  } as Pose
  if (A !== 'none') {
    const sign = e.cycle % 2 ? 1 : -1
    const [W, S] = wind(A, sign)
    // the wind-up grows from the first frame of the warning and holds through the blows
    const w = coil > 0 ? smooth(0, 1, coil) : acting ? 1 - smooth(0.75, 1, act) : 0
    toward(p, W, w)
    if (acting) {
      const n = A === 'volley' ? 3 + e.phase : A === 'close' ? 2 + e.phase : A === 'flood' ? 3 + e.phase : 1,
        envelope = A === 'rake' ? smooth(0, 0.7, act) : snap(act / 0.14),
        beat = n > 1 ? 0.35 + 0.65 * (0.5 + 0.5 * cos(2 * PI * act * n)) : 1
      toward(p, S, envelope * beat * (1 - smooth(0.82, 1, act)))
      if (A === 'call') p.tp += 0.04 * sin(t * 40) * (1 - smooth(0.6, 1, act))
    }
  }
  // stunned: it sags on its hanger, arms hanging, crest drooping, the eye guttering
  const stun = e.stun > 0 && !dead ? smooth(0, 0.3, e.stun) : 0
  toward(
    p,
    {
      ty: -0.45,
      tp: -0.32,
      tr: 0.1 * sin(t * 1.3),
      tw: 0.03 * sin(t * 23),
      abL: 0.3,
      abR: 0.24,
      fwL: -0.05 + 0.06 * sin(t * 1.1),
      fwR: -0.02 + 0.06 * sin(t * 1.1 + 1),
      ebL: 0.2,
      ebR: 0.15,
      fin: 0.7,
      back: 0.9,
      lid: 0.22 + 0.15 * (sin(t * 17) > 0.3 ? 1 : 0),
      iris: -0.4,
      ribs: 0.35,
      guns: 0,
      nod: -0.3,
    },
    stun,
  )
  // dying: a cable parts and it falls onto that side
  const fall = smooth(0, 0.35, dead)
  toward(
    p,
    {
      ty: -1.7,
      tp: -0.3,
      tr: -0.5,
      tw: 0.12,
      abL: 0.1,
      abR: 0.36,
      fwL: -0.1,
      fwR: 0.05,
      ebL: 0.05,
      ebR: 0.1,
      fin: 1.2,
      back: 1.2,
      lid: 0,
      iris: -0.6,
      ribs: 0.6,
      guns: 0,
      nod: -0.4,
    },
    fall,
  )
  // struck, it jolts back and flinches its arms out
  p.tp += 0.12 * hurt
  p.abL += 0.15 * hurt
  p.abR += 0.15 * hurt
  p.lid -= 0.3 * hurt
  p.ribs += 0.2 * m.pop
  return p
}

// Ease towards the pose the moment asks for, so a broken-off attack or a sudden stun never jumps.
function settle(e: Enemy, m: Motion) {
  const want = pose(e, m)
  const had = memory.get(e)
  if (!had) {
    memory.set(e, { t: m.t, p: want })
    return want
  }
  const dt = m.t - had.t
  had.t = m.t
  if (!(dt > 0 && dt < 0.5)) {
    had.p = want
    return want
  }
  const u = 1 - Math.exp(-dt * 14)
  for (const k of keys) had.p[k] = mix(had.p[k], want[k], u)
  return had.p
}

// The generic topple (beasts.ts) tips, sinks and shrinks a body that does not pose its own death, mounting and all.
// Undo it for a body fixed to the hall, which falls in its own way and only shrinks away in its last moments.
// Pushes two joints (pop them both when done) and returns the floor's height in the frame it leaves.
export function upright(r: Rig, e: Enemy, m: Motion) {
  const t = m.t,
    stun = e.stun > 0 && !m.dead,
    down = clamp(e.died),
    s = 1 - smooth(0.46, 1, down) * 0.93,
    keep = 1 - smooth(0.82, 1, down) * 0.93,
    jitter = stun ? 0.095 * sin(67 * t) : 0,
    tip = m.pop * 0.084 + e.hurt * 0.096 + down * 0.48,
    tilt = (e.mobile ? -0.075 * m.walk : 0) + jitter + down * (e.boss ? 0.28 : 1.67)
  const off = tmp
    .set(-jitter, e.height * down * 0.77 - e.hurt * 0.05 - (e.flying ? 0.145 * sin(t * 3.1) : 0), 0)
    .applyQuaternion(Q.setFromEuler(E.set(tip, -(e.type === 'Halls' ? PI : e.yaw), tilt, 'YXZ')).invert())
    .divideScalar(s)
  r.push(off.x, off.y, off.z, 0, 0, -tilt, 1 / s)
  r.push(0, 0, 0, 0, -tip, 0, keep)
  return { ground: -e.height / keep, keep }
}

export function hallsHeart(b: Rig, e: Enemy, m: Motion) {
  const r = b
  const { t, dead } = m
  const P = settle(e, m)
  const stun = e.stun > 0 && !dead
  // The heart falls in its own way, and the gantry it hangs from stays where it is.
  const { ground } = upright(r, e, m)
  const lit = blend(m.lamp, dark, max(smooth(0.05, 0.4, dead), stun && sin(t * 17) < -0.6 ? 0.7 : 0)),
    glow = !dead || dead < 0.4,
    // the big lit faces stay a deep orange as it charges: the pale lamp would bloom the chest into a blur
    hotEye = blend(0xff4a2e, 0xffa060, m.charge),
    eyeLit = blend(hotEye, dark, max(smooth(0.05, 0.4, dead), stun && sin(t * 17) < -0.6 ? 0.7 : 0))

  // the torso never drops its keel through the floor
  const ty = max(P.ty, ground + 3.02)
  const hy = pivot + ty

  // ---- the gantry. A bridge spans the hall from the rail on one side wall to the rail on the other (hallsPlan.ts)
  // and rides along them; the carriage runs along the bridge. The bridge keeps to the hall's walls whichever way the
  // heart turns, so it is drawn before the turn: the frame here is turned half round (beasts.ts), so the hall's
  // east is this frame's -x.
  const bx = e.p.x - e.home.x,
    span = GANTRY.east + GANTRY.west + 20
  b.box(lead, bx, 12.3, 0.2, span, 1.4, 1.7)
  b.light(lit, bx, 11.45, -0.72, span - 2, 0.08, 0.06)
  for (const k of sides) {
    // the end trucks, sitting on the rails, with their wheels
    b.box(steel, bx + k * (span / 2), 12.55, 0.2, 1.6, 1.1, 3.4)
    for (const z of [-1.1, 1.5]) b.part('cylinder', iron, bx + k * (span / 2), 12.1, z, 0.9, 0.5, 0.9, 0, 0, axis)
  }
  // the carriage under the bridge and the slewing ring the heart turns on
  b.box(iron, 0, 11.0, 0.2, 2.8, 1.1, 2.6)
  b.light(lit, 0, 11.0, -1.12, 2.2, 0.12, 0.05)
  for (const k of sides) b.part('cylinder', steel, k * 1.0, 11.55, 0.2, 0.55, 0.35, 0.55, 0, 0, axis)
  b.part('cylinder', black, 0, 10.1, 0.2, 1.6, 0.96, 1.6)
  b.part('ring', lit, 0, 10.15, 0.2, 1.75, 1.75, 0.5, 0, 0, axis, glow)
  // everything under the ring turns to face the scavenger
  // (one joint: the rig is only so deep, and the arms need the rest) about the ring's axis, 0.2 behind the origin
  const turn = -(e.yaw - PI)
  r.push(-0.2 * sin(turn), 0, 0.2 - 0.2 * cos(turn), e.yaw - PI)
  // ---- the yoke under the ring, the hanger and the cables
  b.box(lead, 0, 9.2, 0.6, 15.5, 1.0, 2.2)
  b.light(lit, 0, 8.72, -0.52, 14.2, 0.1, 0.06)
  for (const k of sides) {
    b.box(black, k * 5.6, 10.05, 0.6, 1.9, 0.9, 2.3)
    b.rod(steel, k * 5.4, 9.6, 0.6, k * 1.2, 10.0, 0.4, 0.45)
    b.rod(lit, k * 5.6, 10.0, -0.4, k * 1.4, 10.1, -0.4, 0.14, true)
    b.part('cylinder', steel, k * 1.25, 8.55, 0.6, 0.85, 0.4, 0.85, 0, axis)
  }
  b.box(iron, 0, 8.25, 0.6, 2.1, 0.95, 2.0)
  b.light(lit, 0, 8.25, -0.42, 1.5, 0.12, 0.06)
  // a telescoping hanger down to the ball joint the body swings from
  b.rod(steel, 0, 7.9, 0.2, 0, max(hy + 0.9, 5.9), 0.2, 0.95)
  b.rod(iron, 0, 6.6, 0.2, 0, hy, 0.2, 0.55)
  b.part('orb', iron, 0, hy, 0.2, 1.45)

  // the cables from the rail's ends to the shoulders; dying, the left one parts
  const snapped = dead > 0.02
  for (const k of sides) {
    const q = turned(k * 3.0, 3.6 - pivot, 0.8, P.tw, P.tp, P.tr)
    const from = new V(k * 6.7, 8.7, 0.7),
      to = new V(q.x, q.y + pivot + ty, q.z + 0.2)
    if (k < 0 && snapped) {
      const swing = 0.6 * sin(t * 2.4) * (1 - dead)
      const end = new V(k * 6.2 + swing, 4.0, 1.0)
      b.wire(black, from, end, 0.15, 0.32, 4)
      if (dead < 0.5)
        b.part(
          'oct',
          yellow,
          end.x,
          end.y - 0.1,
          end.z,
          0.35 * (1 - dead * 2) * (0.6 + 0.4 * sin(t * 50)),
          0.35,
          0.35,
          t * 9,
          0,
          0,
          true,
        )
    } else {
      b.wire(black, from, to, 0.55, 0.34, 6)
      b.wire(cord, new V(k * 7.3, 8.7, 0.2), new V(to.x - k * 0.6, to.y + 0.1, to.z + 0.3), 0.8, 0.17, 4)
    }
  }

  // ---- the body, swinging from the ball joint
  r.push(0, ty + pivot, 0.2, P.tw, P.tp, P.tr)
  r.push(0, -pivot, -0.2)
  // neck, shoulder yoke and the hood over the eye
  b.part('cylinder', steel, 0, 4.0, 0.2, 1.7, 0.9, 1.7)
  b.box(iron, 0, 3.0, 0.15, 6.6, 1.3, 2.9)
  b.box(lead, 0, 3.75, 0.25, 5.0, 0.35, 2.4)
  for (const k of sides) {
    b.box(steel, k * 1.05, 2.45, -1.85, 1.9, 0.55, 1.5, k * 0.3, -k * 0.22, -0.2)
    b.light(lit, k * 2.2, 3.0, -1.33, 1.5, 0.12, 0.06)
  }
  // the chest, its lit core and the belly segments under it
  b.part('ico', plum, 0, 0.95, 0.35, 4.9, 4.5, 3.7)
  const core = clamp((P.ribs - 0.25) / 0.75)
  b.part('orb', blend(plum, eyeLit, core * 0.75), 0, 0.95, -0.55, 2.9, 3.3, 1.6, 0, 0, 0, glow && core > 0.05)
  b.part('oct', lead, 0, -1.35, 0.4, 3.4, 1.5, 3.0)
  b.part('cylinder', black, 0, -2.05, 0.45, 2.4, 0.6, 2.2)
  b.part('ring', lit, 0, -2.05, 0.45, 2.7, 2.7, 1.4, 0, 0, axis, glow)
  b.rod(lacquer, 0, -2.3, 0.45, 0, -2.75, 0.45, 1.5, false, 'cone')
  for (const k of sides) {
    for (let j = 0; j < 3; j++)
      b.light(j === 1 ? lit : led, k * 1.92, 0.3 - j * 0.42, 0.95, 0.06, 0.16, 1.1, 0, k * 0.2)
    b.wire(black, new V(k * 0.9, -1.1, 1.5), new V(k * 2.4, -1.4, 6.0), 0.9, 0.42, 5)
  }

  // the eye, behind its lids and ribs
  r.push(0, 0.95, -1.35, 0, P.nod + m.gaze * 0.7, 0)
  const lid = clamp(P.lid),
    gap = 0.12 + lid * 1.18,
    iris = P.iris
  b.part('cylinder', black, 0, 0, -0.2, 3.3, 0.9, 3.3, 0, 0, axis)
  b.part('ring', cord, 0, 0, -0.66, 3.05, 3.05, 1.6)
  b.part('ring', eyeLit, 0, 0, -0.7, 2.3, 2.3, 1, 0, t * 0.8, 0, glow)
  b.part('oct', eyeLit, 0, 0, -0.62, 1.0 + 0.3 * iris, 1.65 + 0.3 * iris, 0.6, 0, 0, 0, glow)
  const look = stun ? 0.35 + 0.1 * sin(t * 3) : 0.12 * sin(t * 0.9 + e.seed)
  b.part(
    'oct',
    black,
    0.18 * sin(t * 0.6) * (1 - clamp(iris)),
    look,
    -0.92,
    0.3 - 0.12 * clamp(iris),
    1.2 * (1 - 0.3 * clamp(-iris)),
    0.2,
  )
  b.part('orb', 0xffe2c4, 0.35, 0.45, -0.95, 0.2, 0.2, 0.1, 0, 0, 0, glow)
  for (const k of sides) {
    // the lids: heavy plates that meet over the eye
    b.box(k > 0 ? steel : lead, 0, k * (gap + 0.55), -0.95, 3.1, 1.1, 0.45, 0, 0, k * 0.18)
    b.light(lit, 0, k * (gap + 0.02), -1.2, 2.5, 0.08, 0.06)
    // the ribs, three each side, swing open like petals
    const a = 0.55 + clamp(P.ribs, -0.2, 1.2) * 0.95
    for (let j = 0; j < 3; j++) {
      const hx = k * 1.95,
        hy2 = 0.95 - j * 0.95,
        dx = -k * cos(a) * 0.75,
        dz = -sin(a) * 0.75
      b.box(j === 1 ? lacquer : steel, hx + dx, hy2, -0.3 + dz, 1.5, 0.6, 0.34, k * a)
    }
  }
  r.pop()

  // ---- the arms
  const arm: Record<number, [number, number, number]> = { [-1]: [P.abL, P.fwL, P.ebL], [1]: [P.abR, P.fwR, P.ebR] }
  for (const k of sides) {
    let [ab, fw, eb] = arm[k]
    // levelled guns come up or down to the mark
    fw += m.gaze * clamp(P.guns)
    // bend the elbow until the claws clear the floor
    for (let i = 0; i < 10; i++) {
      tmp.set(0, -fore - claw, -0.5).applyEuler(E.set(eb, 0, 0, 'YXZ'))
      tmp.y -= upper
      tmp.applyEuler(E.set(fw, 0, k * ab, 'YXZ'))
      tmp.x += k * shoulder[0]
      tmp.y += shoulder[1] - pivot
      tmp.z += shoulder[2] - 0.2
      const y = tmp.applyEuler(E.set(P.tp, -P.tw, P.tr, 'YXZ')).y + pivot + ty
      if (y > ground + 0.32 || eb > 2.2) break
      eb += 0.15
    }
    b.part('orb', iron, k * shoulder[0], shoulder[1], shoulder[2], 1.5)
    r.push(k * shoulder[0], shoulder[1], shoulder[2], 0, fw, k * ab)
    b.rod(iron, 0, 0, 0, 0, -upper, 0, 1.2, false, 'taper')
    b.box(lead, k * 0.45, -1.05, -0.05, 0.4, 1.7, 1.05)
    b.rod(steel, 0, -0.3, 0.6, 0, -2.0, 0.6, 0.3)
    b.light(lit, 0, -1.2, 0.77, 0.12, 0.9, 0.05)
    b.part('orb', steel, 0, -upper, 0, 1.08)
    r.push(0, -upper, 0, 0, eb, 0)
    // the forearm: a server bank with its lights on its front
    b.box(black, 0, -1.6, 0, 1.75, fore, 1.95)
    b.box(steel, 0, -0.18, 0, 1.95, 0.4, 2.12)
    b.box(lead, 0, -fore + 0.05, 0, 1.95, 0.35, 2.12)
    for (let j = 0; j < 4; j++) {
      const y = -0.75 - j * 0.6
      b.box(lead, 0, y, -0.98, 1.45, 0.4, 0.12)
      b.light((j + (k > 0 ? 1 : 0)) % 3 ? led : lit, -0.3 * k, y, -1.06, 0.6, 0.07, 0.05)
    }
    b.light(lit, k * 0.9, -1.6, -0.5, 0.06, 2.5, 0.08)
    // the hand: two barrels between three claws that splay to bare them
    const g = clamp(P.guns),
      y0 = -fore
    for (const x of sides) {
      b.rod(steel, x * 0.42, y0, -0.25, x * 0.42, y0 - 0.25 - g * 0.85, -0.25, 0.36)
      b.part('cylinder', lit, x * 0.42, y0 - 0.28 - g * 0.85, -0.25, 0.3, 0.08, 0.3, 0, 0, 0, glow)
      const spread = 0.35 + g * 0.6
      b.rod(
        cord,
        x * 0.6,
        y0,
        -0.55,
        x * (0.6 + spread * 0.7),
        y0 - claw,
        -0.55 - 0.35 - spread * 0.2,
        0.42,
        false,
        'spike',
      )
    }
    b.rod(cord, 0, y0, 0.6, 0, y0 - claw * 0.85, 0.95 + g * 0.4, 0.42, false, 'spike')
    r.pop()
    r.pop()
  }

  // ---- armour that falls away as it dies: pauldrons and the crest of rack blades
  r.scatter(smooth(0.3, 0.9, dead), 3.2, 2.5, 9, e.p.y - e.height + 0.15, smooth(0.75, 1, dead) * 0.4)
  for (const k of sides) {
    b.part('dome', steel, k * 3.6, 3.3, 0.1, 2.5, 1.45, 2.7, 0, -k * 0.38)
    b.box(lacquer, k * 3.95, 2.75, 0.1, 1.9, 0.3, 2.6, 0, -k * 0.38)
    b.light(lit, k * 4.55, 2.45, -0.9, 0.5, 0.09, 0.06, 0, -k * 0.38)
    for (let j = 0; j < 2; j++) {
      r.push(k * (0.95 + j * 1.25), 3.55, 0.95, 0, P.back, -k * (0.25 + j * 0.45 + P.fin * (0.35 + 0.3 * j)))
      b.box(black, 0, 1.7, 0, 1.2, 3.4, 0.45)
      b.box(j ? lacquer : lead, 0, 3.45, 0, 1.3, 0.28, 0.55)
      b.part('spike', j ? lacquer : cord, 0, 3.95, 0, 0.9, 0.8, 0.4)
      b.light(j ? led : lit, -0.3, 1.6, -0.25, 0.08, 2.8, 0.05)
      b.light(lit, 0.3, 1.6, -0.25, 0.08, 2.8, 0.05)
      r.pop()
    }
  }
  r.scatter(0)
  // sparks at the shoulders while it is stunned
  if (stun)
    for (let j = 0; j < 4; j++) {
      const f = (t * 3 + j * 0.37) % 1,
        k = j % 2 ? 1 : -1
      b.part(
        'oct',
        j % 2 ? yellow : 0xffb37a,
        k * (2.6 + f * 1.2),
        3.4 + f * 1.5 - f * f * 3,
        -0.6 - j * 0.2,
        0.22 * (1 - f),
        0.22 * (1 - f),
        0.22 * (1 - f),
        t * 7 + j,
        0,
        0,
        true,
      )
    }
  r.pop()
  r.pop()
  r.pop()
  r.pop()
  r.pop()
}
