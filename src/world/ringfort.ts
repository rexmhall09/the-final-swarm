import type { Landscape, Prop } from '../ui/map'
import { Brush, blend, bone, ink, iron, rust, sides } from '../render/paint'
import { PI, V, abs, cos, max, min, seeded, sin } from '../game/math'

// The old ring fort over the village: a round dry-stone wall thrown down in two places, steps up its inner face to a
// walk behind the parapet, and a gate under one great stone. From the yard a covered way runs under a turf bank and out
// through the wall, with a round room halfway along it. A thousand years ago and more, people hid there from raiders. When the
// machines came the village remembered it.
//
// Everything is measured once, here: `fortStones` is what stops a scavenger and `ringfort` draws over the same numbers.
// Angles are in degrees round the middle of the yard, 0 out through the gate.

const rad = PI / 180
/** The wall: its inner face, the back of the parapet, its outer face, and how high the walk and the parapet are. */
export const FORT = { r0: 11, r1: 12.2, r2: 13, walk: 1.92, top: 3.1, segs: 48, gate: 1.2, head: 2.4, over: 2.88 }
/** The covered way: half its width, its ceiling, the top of the bank, and the round room it bends in. */
export const WAY = {
  hall: 1.05,
  ceiling: 2.7,
  top: 3.45,
  room: 2.9,
  dome: 4,
  far: 15.5,
  at: 120,
  legs: [
    [300, 11.3],
    [45, 10.5],
  ] as const,
}
// How high the wall still stands where it has come down, by the angle of the middle of each length of it.
const fallen: Record<string, number> = {
  63.75: 2.35,
  71.25: 0.95,
  78.75: 0.3,
  86.25: 0.62,
  93.75: 1.92,
  '-63.75': 2.5,
  '-71.25': 1.3,
  '-78.75': 0.9,
  '-86.25': 1.25,
  '-93.75': 2.3,
}
// Steps up to the walk: where each flight's foot is and which way round it climbs. Two of them meet at the back.
const flights = [
  [44, 1],
  [-24, -1],
  [-168, 1],
  [-132, -1],
] as const
const RISE = 0.32,
  TREAD = 3.3
// The footings of two houses: where, how wide, and which way the door looked.
const houses = [
  [-92, 6, 2.7, 60],
  [40, 6.2, 2.2, 230],
] as const

const spin = (a: number, r: number): [number, number] => [sin(a * rad) * r, cos(a * rad) * r]
/** The middle of the round room, in the fort's own axes. */
export const ROOM = spin(WAY.at, WAY.far)
/** The lamp still burning in it: where, and how high. */
export const LAMP = { a: 154, r: 2.35, y: 1.02 }
/** Every length of the wall that still stands: its middle, how high it is, and how high its walk is. */
function wall() {
  const out: { a: number; h: number; walk: number }[] = []
  for (let i = 0; i < FORT.segs; i++) {
    let a = ((i + 0.5) * 360) / FORT.segs
    if (a > 180) a -= 360
    // The gate, and where the covered way goes through.
    if (abs(a) < 5 || abs(a - WAY.at) < 5) continue
    const h = fallen[a] ?? FORT.top
    // The walk climbs three steps to go over the gate.
    out.push({ a, h, walk: min(h, FORT.walk + (abs(a) < 12 ? 2 : abs(a) < 20 ? 1 : 0) * RISE) })
  }
  return out
}
// The lengths of the round room's wall, between its two openings.
function rounds() {
  const out: { a: number; half: number }[] = []
  const gap = 24.5,
    [one, two] = [WAY.legs[0][0], WAY.legs[1][0]]
  for (const [from, to, n] of [
    [two + gap, one - gap, 10],
    [one + gap, two + 360 - gap, 3],
  ])
    for (let i = 0; i < n; i++) out.push({ a: from + ((i + 0.5) * (to - from)) / n, half: (to - from) / n / 2 })
  return out
}

export interface Stone {
  u: number
  v: number
  w: number
  d: number
  bottom: number
  top: number
  turn: number
}
/** The fort's solid parts, in its own axes. */
export function fortStones(): Stone[] {
  const out: Stone[] = []
  // A block round a middle: `r0` to `r1` out from it, `w` along the curve.
  const round = (cu: number, cv: number, a: number, r0: number, r1: number, w: number, bottom: number, top: number) => {
    const [u, v] = spin(a, (r0 + r1) / 2)
    out.push({ u: cu + u, v: cv + v, w, d: r1 - r0, bottom, top, turn: -a * rad })
  }
  const { r0, r1, r2, segs, gate, head, over } = FORT,
    long = (r: number, half: number) => 2 * r * Math.tan(half * rad)
  for (const { a, h, walk } of wall()) {
    round(0, 0, a, r0, r2, long(r2, 180 / segs), -1.5, walk)
    if (h > walk) round(0, 0, a, r1, r2, long(r2, 180 / segs), walk, h)
  }
  for (const k of sides) out.push({ u: k * (gate + 0.4), v: 12.05, w: 0.8, d: 2.5, bottom: -1.5, top: head, turn: 0 })
  out.push({ u: 0, v: 12.05, w: 4.3, d: 2.5, bottom: head, top: over, turn: 0 })
  out.push({ u: 0, v: 12.8, w: 2.9, d: 0.65, bottom: over, top: over + 0.5, turn: 0 })
  for (const [foot, way] of flights)
    for (let j = 0; j < 5; j++) round(0, 0, foot + way * (j + 0.5) * TREAD, 9.95, r0 + 0.05, 0.64, -1, RISE * (j + 1))
  round(0, 0, -150, 9.95, r0 + 0.05, 0.6, -1, RISE * 5)
  for (const [a, r, across, door] of houses) {
    const [u, v] = spin(a, r)
    for (let i = 0; i < 14; i++)
      if (abs((((i * 360) / 14 - door + 540) % 360) - 180) > 20)
        round(u, v, (i * 360) / 14, across - 0.3, across + 0.3, long(across, 180 / 14), -0.5, 0.3)
  }
  // The covered way's two legs, each out from the round room: its sides, its roof, and the bank falling away in tiers.
  const { hall, ceiling, top, room, dome, legs } = WAY,
    [cu, cv] = ROOM
  for (const [a, end] of legs) {
    const from = 2.75,
      mid = (from + end) / 2,
      part = (p: number, w: number, bottom: number, high: number) => {
        const [u, v] = spin(a, mid)
        out.push({
          u: cu + u + p * cos(a * rad),
          v: cv + v - p * sin(a * rad),
          w,
          d: end - from,
          bottom,
          top: high,
          turn: -a * rad,
        })
      }
    for (const k of sides)
      for (const [out, high] of [
        [1.7, ceiling],
        [2.6, 2.5],
        [3.3, 1.35],
      ])
        part((k * (hall + out)) / 2, out - hall, -1, high)
    part(0, 3.4, ceiling, top)
    round(cu, cv, a, room, 3.6, 2.7, ceiling, dome + 0.15)
  }
  for (const { a, half } of rounds()) {
    round(cu, cv, a, room, 3.6, long(3.6, half), -1, dome + 0.15)
    round(cu, cv, a, 3.5, 4.1, long(4.1, half), -1, 2.85)
    round(cu, cv, a, 4, 4.8, long(4.8, half), -1, 1.45)
  }
  for (let i = 0; i < 16; i++) round(cu, cv, i * 22.5, 2.25, 3, 1.2, 3.05, dome)
  for (const turn of [0, PI / 4]) out.push({ u: cu, v: cv, w: 5, d: 5, bottom: dome, top: dome + 0.15, turn })
  out.push({ u: cu, v: cv, w: 3.4, d: 3.4, bottom: dome, top: dome + 0.95, turn: 0 })
  return out
}

// Where that lamp burns on a map, if there is a fort on it.
const flames = new WeakMap<Landscape, V | null>()
export function flame(m: Landscape) {
  let at = flames.get(m)
  if (at === undefined) {
    const p = m.props.find((p) => p.kind === 'ringfort'),
      [u, v] = spin(LAMP.a, LAMP.r - 0.35)
    flames.set(
      m,
      (at = p ? new Brush(() => {}).place(p.p, p.yaw).world(ROOM[0] + u, LAMP.y + 0.25, ROOM[1] + v) : null),
    )
  }
  return at
}

const stone = [0x85837a, 0x939084, 0x76776f, 0x9c9685, 0x7f8078],
  dark = 0x4a4b47,
  turf = [0x50703f, 0x5d7a43, 0x456439],
  chalk = 0xe9e2cf,
  clay = 0xd0874a,
  earth = 0x51463a

export function ringfort(m: Landscape, b: Brush, p: Prop, near: boolean) {
  const rnd = seeded(p.seed * 31 + 5),
    pick = () => blend(stone[Math.floor(rnd() * 5)], ink, rnd() * 0.12),
    off = (n: number) => (rnd() - 0.5) * n
  // A brush of its own for something standing at (u, v) in the yard, turned to look along `a`.
  const at = (u: number, v: number, a: number) => new Brush(b.draw).place(p.p, p.yaw).translate(u, 0, v, -a * rad)
  const round = (
    c: number,
    a: number,
    r: number,
    y: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    roll = 0,
    pitch = 0,
  ) => {
    const [u, v] = spin(a, r)
    b.box(c, u, y, v, w, h, d, yaw - a * rad, roll, pitch)
  }
  const floor = (u: number, v: number) => {
    const q = b.world(u, 0, v)
    return m.ground(q.x, q.z) - p.p.y
  }
  const { r0, r1, r2, segs, gate, head, over } = FORT,
    step = 360 / segs,
    len = 2 * r2 * Math.tan((180 / segs) * rad)

  // The wall. A dark heart, and long flat stones laid against it in courses that wander, the joints broken.
  const face = (a: number, r: number, from: number, to: number, out: number, each: number) => {
    const rows = max(1, Math.round((to - from) / each)),
      tall = (to - from) / rows
    for (let j = 0; j < rows; j++) {
      const y = from + (j + 0.5) * tall,
        // Drawn in a little as it goes up.
        lie = r - out * (0.17 + (out > 0 ? y * 0.045 : 0)),
        two = near && (j + Math.floor(a / step)) % 2 === 0 && (r > r1 || j === 1),
        shift = near && !two ? off(0.5) : 0
      // Where the length is made up of two stones, one is longer than the other.
      const split = off(0.44)
      for (const k of two ? sides : [0]) {
        const wide = (two ? len * (0.5 + k * split) : len) * (1 + rnd() * 0.1) * (r / r2)
        round(
          pick(),
          a + (two ? ((split + k * 0.5) * step) / 2 : (shift * step) / len),
          lie + out * rnd() * 0.08,
          y + off(0.07),
          wide,
          tall * (0.8 + rnd() * 0.26),
          0.42,
          off(0.06),
          off(0.09),
          off(0.1),
        )
      }
    }
    // Here and there one too big for the courses, that they had to be built round.
    if (near && rnd() < 0.4)
      round(
        blend(pick(), bone, 0.06),
        a + off(step),
        r - out * 0.05,
        from + (0.25 + rnd() * 0.4) * (to - from),
        0.75 + rnd() * 0.4,
        0.8 + rnd() * 0.2,
        0.36,
        0,
        off(0.12),
        off(0.06),
      )
  }
  for (const { a, h, walk } of wall()) {
    const low = h <= walk,
      w = len - 0.01
    round(dark, a, (r0 + r2) / 2, (walk - 1.62) / 2, w, walk + 1.38, r2 - r0 - 0.3)
    face(a, r2, -0.45, h - 0.12, 1, near ? 0.5 : 1.3)
    face(a, r0, -0.2, walk - 0.1, -1, near ? 0.5 : 1)
    if (low) {
      // Come down: the heart of the wall lying open, and what fell from it in the grass on either side.
      for (let i = 0; i < (near ? 4 : 1); i++)
        round(
          pick(),
          a + off(step),
          r0 + 0.35 + rnd() * 1.3,
          walk - 0.1 + off(0.1),
          0.7 + rnd() * 0.5,
          0.28,
          0.6 + rnd() * 0.3,
          rnd() * 3,
          off(0.3),
          off(0.3),
        )
      continue
    }
    round(dark, a, (r1 + r2) / 2 + 0.02, (walk + h) / 2 - 0.1, w, h - walk, r2 - r1 - 0.32)
    if (near) face(a, r1, walk, h - 0.12, -1, 0.52)
    round(blend(pick(), bone, 0.08), a, r0 + 0.62, walk - 0.05, w + 0.02, 0.16, 1.4, off(0.03), 0, off(0.02))
    if (near || h < FORT.top)
      round(
        blend(pick(), bone, 0.1),
        a,
        (r1 + r2) / 2,
        h - 0.05,
        w * (0.9 + rnd() * 0.16),
        0.17,
        0.92,
        off(0.08),
        off(0.05),
        off(0.05),
      )
    if (near && rnd() < 0.35) {
      const [u, v] = spin(a + off(4), r1 + 0.4 + off(0.3))
      b.part('ico', turf[Math.floor(rnd() * 3)], u, h + 0.03, v, 0.9 + rnd() * 0.6, 0.16, 0.5, -a * rad)
    }
  }
  for (const mid of [78.75, -78.75])
    for (let i = 0; i < (near ? 20 : 5); i++) {
      const [u, v] = spin(mid + off(26), i % 2 ? r0 - 0.2 - rnd() * 1.9 : r2 + 0.2 + rnd() * 2.2),
        big = 0.35 + rnd() * 0.5
      b.box(pick(), u, floor(u, v) + 0.06, v, big * 1.4, 0.3, big, rnd() * 3, off(0.5), off(0.5))
    }
  // Turf creeping up the foot of it.
  for (let i = 0; i < (near ? 34 : 14); i++) {
    const a = (i / (near ? 34 : 14)) * 360 + off(5)
    // Not across the gate, nor inside the round room.
    if (abs(((a + 180) % 360) - 180) < 10 || abs(a - WAY.at) < 24) continue
    const [u, v] = spin(a, r2 + 0.05)
    b.part('ico', turf[i % 3], u, floor(u, v) + 0.02, v, 1.7 + rnd(), 0.4 + rnd() * 0.25, 0.8, -a * rad)
  }

  // The gate: a great stone on end at each corner, and one across the top that must have taken the whole townland.
  for (const k of sides) {
    for (const [z, d] of [
      [12.72, 1.15],
      [11.45, 1.35],
    ])
      b.box(
        blend(stone[k > 0 ? 1 : 3], ink, 0.05),
        k * (gate + 0.42),
        head / 2 - 0.25,
        z,
        0.84,
        head + 0.5,
        d,
        off(0.06),
        k * -0.02,
      )
    b.box(dark, k * (gate + 0.6), head / 2, 12.05, 0.7, head, 2.2)
  }
  b.box(blend(stone[3], bone, 0.12), 0, (head + over) / 2 + 0.03, 12.78, 4.5, over - head + 0.08, 1.2, 0.015, 0.018)
  b.box(stone[0], 0, (head + over) / 2 - 0.02, 11.5, 4.2, over - head, 1.35, -0.02, -0.01)
  b.box(stone[1], 0.1, over + 0.24, 12.82, 2.9, 0.5, 0.62, -0.02, -0.02)
  b.part('ico', turf[1], -0.9, over + 0.5, 12.8, 1.3, 0.2, 0.6)
  if (near)
    for (let i = 0; i < 4; i++)
      b.box(blend(pick(), 0x5a4a38, 0.25), off(0.3), 0.02, 10.6 + i * 0.95, 1.9 + off(0.4), 0.1, 0.85, off(0.12))

  // The steps up to the walk.
  for (const [foot, way] of flights)
    for (let j = 0; j < 5; j++) {
      const a = foot + way * (j + 0.5) * TREAD,
        top = RISE * (j + 1)
      round(blend(dark, stone[2], 0.4), a, 10.55, top / 2 - 0.35, 0.62, top + 0.5, 0.96)
      round(blend(pick(), bone, 0.14), a, 10.48, top - 0.06, 0.68, 0.13, 1.1, off(0.04), 0, 0)
    }
  round(blend(dark, stone[2], 0.4), -150, 10.55, 0.55, 0.7, 1.9, 0.96)
  round(blend(pick(), bone, 0.14), -150, 10.48, 1.55, 0.66, 0.13, 1.1)

  // The footings of the houses, and a hearth in the bigger one.
  for (const [a, r, across, door] of houses) {
    const [u, v] = spin(a, r)
    for (let i = 0; i < 14; i++) {
      const t = (i * 360) / 14
      if (abs(((t - door + 540) % 360) - 180) <= 20) continue
      const [x, z] = spin(t, across)
      b.box(
        pick(),
        u + x,
        0.05 + off(0.12),
        v + z,
        0.8 + rnd() * 0.36,
        0.5,
        0.45 + rnd() * 0.25,
        off(0.4) - t * rad,
        off(0.2),
        off(0.2),
      )
    }
    b.part('ico', blend(turf[2], 0x6a5a46, 0.45), u, 0, v, across * 1.75, 0.1, across * 1.75)
  }
  // The fire pit in the yard: a ring of stones, ash, and the ends of the last logs.
  for (let i = 0; i < 9; i++)
    b.part('ico', pick(), -1.6 + cos(i * 0.7) * 0.8, 0.09, 2.4 + sin(i * 0.7) * 0.8, 0.46, 0.34, 0.4, i)
  b.part('cylinder', 0x2b2927, -1.6, 0.03, 2.4, 1.35, 0.08, 1.35)
  for (let i = 0; i < 3; i++)
    b.rod(
      0x2f2622,
      -1.6 + cos(i * 2.2) * 0.62,
      0.12,
      2.4 + sin(i * 2.2) * 0.62,
      -1.6 - cos(i * 2.2) * 0.12,
      0.22,
      2.4 - sin(i * 2.2) * 0.12,
      0.13,
    )

  // The carved slab, leaning now: a ringed cross somebody cut in an older stone.
  const [su, sv] = spin(176, 7.4),
    slab = at(su, sv, 4)
  slab.box(blend(stone[1], bone, 0.1), 0, 0.85, 0, 1.15, 2.4, 0.34, 0, 0.12, -0.16)
  slab.part('ico', turf[0], 0, 0.02, 0, 2, 0.34, 1.3)
  const carve = at(su, sv, 4)
  carve.translate(-0.05, 0, 0)
  const cut = 0x55564f
  // It leans back and to one side, and the cuts lie in its face.
  const mark = (x: number, y: number, X: number, Y: number) => {
    const f = (x: number, y: number) =>
        new V(
          x * cos(0.12) - y * sin(0.12) + 0.05,
          0.85 + (x * sin(0.12) + y * cos(0.12)) * cos(0.16),
          0.17 - y * sin(0.16),
        ),
      q = f(x, y),
      e = f(X, Y)
    carve.rod(cut, q.x, q.y, q.z, e.x, e.y, e.z, 0.07, false, 'box')
  }
  mark(0, -0.5, 0, 0.98)
  mark(-0.4, 0.5, 0.4, 0.5)
  for (let i = 0; i < 12; i++)
    mark(
      cos(i * 30 * rad) * 0.28,
      0.5 + sin(i * 30 * rad) * 0.28,
      cos((i + 1) * 30 * rad) * 0.28,
      0.5 + sin((i + 1) * 30 * rad) * 0.28,
    )

  souterrain(b, p, near, rnd, at, floor)
}

// The covered way. Two legs that do not line up, so neither end can be seen from the other, each lined with stones on end
// under a slab roof and a long back of turf; and the round room they meet in, its courses closing in to one capstone.
function souterrain(
  b: Brush,
  p: Prop,
  near: boolean,
  rnd: () => number,
  at: (u: number, v: number, a: number) => Brush,
  floor: (u: number, v: number) => number,
) {
  const { hall, ceiling, top, room, dome, legs } = WAY,
    [cu, cv] = ROOM,
    off = (n: number) => (rnd() - 0.5) * n,
    pick = (deep = 0.15) => blend(stone[Math.floor(rnd() * 5)], ink, deep + rnd() * 0.1),
    back = 0x3b3c3a
  for (const [a, end] of legs) {
    const q = at(cu, cv, a),
      from = 2.7,
      long = end - from,
      mid = (from + end) / 2
    // The bank: a hump down each side and a long back over the roof.
    for (const k of sides) q.part('cylinder', turf[0], k * 2.4, 0, mid, 2.6, long - 0.6, 5.8, 0, 0, -PI / 2)
    q.part('half', turf[0], 0, ceiling + 0.02, mid, 4.7, long - 0.58, (top - ceiling) * 2.1, 0, 0, -PI / 2)
    for (let i = 0; i < (near ? 16 : 5); i++) {
      const z = from + 0.8 + rnd() * (long - 1.6),
        x = off(5.6),
        y = abs(x) < 1.8 ? top - 0.1 - x * x * 0.06 : 2.9 * Math.sqrt(max(0, 1 - ((abs(x) - 2.4) / 1.3) ** 2))
      q.part('ico', turf[1 + (i % 2)], x, y - 0.05, z, 0.9 + rnd() * 0.7, 0.3, 1 + rnd() * 0.8, rnd() * 3, x * -0.35)
    }
    // Lining, uprights and roof slabs.
    for (const k of sides) {
      q.box(back, k * (hall + 0.55), ceiling / 2 - 0.2, mid, 0.5, ceiling + 0.4, long - 0.1)
      if (near)
        for (let z = end - 0.75; z > from - 0.1; z -= 1.02)
          q.box(
            pick(),
            k * (hall + 0.2),
            ceiling / 2 - 0.1,
            z,
            0.36,
            ceiling - rnd() * 0.12,
            1.04,
            off(0.06),
            off(0.04),
            off(0.05),
          )
    }
    q.box(back, 0, ceiling + 0.12, mid, 2 * hall + 1.3, 0.2, long - 0.1)
    if (near)
      for (let z = end - 0.7; z > from; z -= 1.2)
        q.box(pick(0.22), 0, ceiling - 0.02, z, 2 * hall + 0.7, 0.2, 1.14, off(0.05), off(0.02))
    // Trodden earth, and flags laid over it.
    if (near) q.box(earth, 0, -0.1, mid + 0.2, 2 * hall + 0.3, 0.25, long + 0.6)
    if (near)
      for (let z = end + 0.5; z > from - 0.6; z -= 1.05)
        q.box(blend(pick(), 0x5a4a38, 0.3), off(0.2), 0.01, z, 1.8 + off(0.3), 0.08, 0.95, off(0.1))
    // The mouth of it: two uprights, a lintel, and a low wall holding back the bank on either side.
    for (const k of sides) {
      q.box(
        stone[k > 0 ? 3 : 1],
        k * (hall + 0.36),
        ceiling / 2 - 0.2,
        end + 0.02,
        0.7,
        ceiling + 0.4,
        0.7,
        k * 0.05,
        k * -0.03,
      )
      for (let j = 0; j < 5; j++) {
        const wide = [2, 1.85, 1.6, 1.2, 0.75][j],
          cut = wide * (0.35 + rnd() * 0.3)
        // Two to a course, the outer one ragged.
        q.box(
          pick(0.04),
          k * (hall + 0.6 + cut / 2),
          0.15 + j * 0.5,
          end - 0.1 + off(0.1),
          cut + 0.04,
          0.5,
          0.5,
          off(0.05),
          off(0.05),
        )
        q.box(
          pick(0.04),
          k * (hall + 0.6 + cut + (wide - cut) / 2 + off(0.16)),
          0.12 + j * 0.5 + off(0.06),
          end - 0.12 + off(0.16),
          wide - cut + 0.1,
          0.42 + rnd() * 0.12,
          0.5,
          k * -0.12 + off(0.1),
          off(0.12),
        )
      }
    }
    q.box(blend(stone[1], bone, 0.08), 0, ceiling + 0.16, end + 0.02, 2 * hall + 1.8, 0.42, 0.8, 0, 0.02)
    for (const x of [-1.3, 0, 1.2])
      q.part('ico', turf[2], x, top - 0.12 - abs(x) * 0.12, end - 0.12, 1.7, 0.44, 0.7, off(0.3))
  }

  // The mound over the room, heaped round it and closed on top.
  const q = at(cu, cv, 0),
    part = (
      form: 'ico' | 'box',
      c: number,
      a: number,
      r: number,
      y: number,
      w: number,
      h: number,
      d: number,
      pitch = 0,
      roll = 0,
    ) => {
      const [u, v] = spin(a, r)
      q.part(form, c, u, y, v, w, h, d, -a * rad, roll, pitch)
    }
  for (const { a } of rounds()) {
    part('ico', turf[0], a, 4.2, 0.2, 2.1, 5.6, 1.7)
    part('ico', turf[0], a, 3.95, 3.4, 2.4, 2, 1.4)
  }
  for (const [a] of legs) part('ico', turf[0], a, 3.95, 3.65, 3.6, 1.45, 1.4)
  q.part('dome', turf[0], 0, dome + 0.62, 0, 6.3, 1.1, 6.3)
  for (let i = 0; i < (near ? 18 : 6); i++) {
    const r = 0.6 + rnd() * 3.2
    part(
      'ico',
      turf[1 + (i % 2)],
      rnd() * 360,
      r,
      r < 2.4 ? dome + 1.08 - r * r * 0.06 : 4.5 - (r - 2.4) * 0.7,
      1.1 + rnd() * 0.7,
      0.28,
      0.9 + rnd() * 0.5,
      r < 2.4 ? 0 : 0.35,
    )
  }
  // Inside: a lining, stones on end, then the courses closing in.
  for (const { a, half } of rounds()) {
    const w = 2 * 3.6 * Math.tan(half * rad)
    part('box', back, a, room + 0.42, 1.85, w + 0.1, 4.7, 0.3)
    if (near) part('box', pick(), a, room + 0.14, 1.12, w * 0.9, 2.4 + rnd() * 0.12, 0.36, off(0.04), off(0.03))
  }
  for (const [a] of legs) {
    part('box', back, a, room + 0.45, (ceiling + dome) / 2 + 0.15, 3.2, dome - ceiling + 0.2, 0.3)
    part('box', pick(), a, room + 0.2, ceiling + 0.2, 3.1, 0.5, 0.62)
  }
  const n = 13
  for (let j = 0; near && j < 5; j++) {
    const r = [2.85, 2.5, 2.05, 1.5, 0.95][j],
      y = 2.62 + j * 0.31
    for (let i = 0; i < n; i++) {
      const a = ((i + j * 0.5) / n) * 360
      if (j === 0 && legs.some(([l]) => abs(((a - l + 540) % 360) - 180) < 20)) continue
      part(
        'box',
        pick(0.12 + j * 0.03),
        a,
        r + 0.35,
        y,
        (2 * PI * (r + 0.7)) / n + 0.06,
        0.34,
        0.95,
        off(0.04) - 0.06,
        off(0.04),
      )
    }
  }
  q.box(back, 0, dome + 0.22, 0, 5, 0.2, 5)
  q.box(back, 0, dome + 0.24, 0, 5, 0.2, 5, PI / 4)
  q.part('hex', pick(0.3), 0, dome - 0.02, 0, 2.1, 0.24, 1.9)
  if (near) q.part('cylinder', earth, 0, -0.1, 0, 6.2, 0.25, 6.2)
  if (near)
    for (let i = 0; i < 13; i++) {
      const [u, v] = i ? spin(i * 30 + 8, i % 2 ? 2 : 1.75) : [0, 0]
      q.part('hex', blend(pick(), 0x5a4a38, 0.32), u, 0, v, 1.35 + off(0.3), 0.08, 1.2 + off(0.2), rnd() * 3)
    }
  if (near) hiding(at, rnd)
}

// What was left in the round room. They were here some time: four beds, the smallest beside the wall; a kettle on a few
// stones; a child's drawing of the house below, and everyone in front of it.
function hiding(at: (u: number, v: number, a: number) => Brush, rnd: () => number) {
  const [cu, cv] = ROOM,
    stand = (a: number, r: number, turn = 0) => {
      const [u, v] = spin(a, r)
      return at(cu + u, cv + v, a + 180 + turn)
    }
  // The stone it is drawn on faces whoever comes in from the yard.
  const s = stand(120, 2.72)
  s.box(0x5b5d5a, 0, 1.12, 0, 2.05, 2.3, 0.3, 0, 0.012)
  s.box(0x676966, 0, 1.18, 0.02, 1.85, 2.02, 0.3, 0, -0.015)
  const line = (c: number, w: number, ...pts: [number, number][]) => {
    for (let i = 1; i < pts.length; i++)
      s.rod(c, pts[i - 1][0], pts[i - 1][1], 0.17, pts[i][0], pts[i][1], 0.17, w, false, 'box')
  }
  const loop = (c: number, x: number, y: number, r: number, w: number) =>
    line(
      c,
      w,
      ...Array.from(
        { length: 10 },
        (_, i) => [x + cos(i * 40 * rad) * r, y + sin(i * 40 * rad) * r * 0.95] as [number, number],
      ),
    )
  // The house, its door and its smoke.
  line(chalk, 0.034, [-0.78, 1.02], [-0.76, 1.42], [-0.44, 1.7], [-0.1, 1.4], [-0.12, 1], [-0.78, 1.02])
  line(chalk, 0.03, [-0.52, 1.01], [-0.51, 1.26], [-0.36, 1.25], [-0.36, 1.01])
  line(chalk, 0.026, [-0.26, 1.56], [-0.2, 1.74], [-0.28, 1.86], [-0.18, 1.98])
  // The sun, in red clay.
  loop(clay, 0.52, 1.82, 0.13, 0.036)
  for (let i = 0; i < 8; i++)
    line(
      clay,
      0.028,
      [0.52 + cos(i * 45 * rad) * 0.19, 1.82 + sin(i * 45 * rad) * 0.19],
      [0.52 + cos(i * 45 * rad) * 0.27, 1.82 + sin(i * 45 * rad) * 0.27],
    )
  // Everyone, holding hands, and the dog.
  for (const [x, h, c] of [
    [0.1, 0.56, chalk],
    [0.36, 0.5, chalk],
    [0.58, 0.36, chalk],
    [0.76, 0.26, clay],
  ] as const) {
    const y = 0.62
    loop(c, x, y + h * 0.85, h * 0.14, 0.024)
    line(c, 0.026, [x, y + h * 0.7], [x, y + h * 0.32], [x - h * 0.15, y])
    line(c, 0.026, [x, y + h * 0.32], [x + h * 0.15, y])
    line(c, 0.024, [x - 0.12, y + h * 0.42], [x, y + h * 0.6], [x + 0.12, y + h * 0.42])
  }
  line(chalk, 0.026, [-0.62, 0.5], [-0.6, 0.66], [-0.32, 0.66], [-0.3, 0.5])
  line(chalk, 0.026, [-0.32, 0.66], [-0.24, 0.78], [-0.14, 0.73])
  line(chalk, 0.024, [-0.6, 0.66], [-0.7, 0.76])

  // The lamp on its shelf of stones, still alight.
  const l = stand(LAMP.a, LAMP.r)
  l.box(0x6d6e68, 0, 0.2, 0, 0.75, 0.5, 0.6, 0.1)
  l.box(0x7c7b72, 0.02, 0.6, 0, 0.62, 0.34, 0.52, -0.12)
  l.box(0x8a877b, 0, 0.8, 0, 0.78, 0.09, 0.62, 0.06)
  l.part('cylinder', iron, 0, 0.9, 0, 0.27, 0.12, 0.27)
  l.part('orb', 0xffd98a, 0, LAMP.y + 0.04, 0, 0.2, 0.26, 0.2, 0, 0, 0, true)
  for (const k of sides) l.rod(iron, k * 0.13, 0.95, 0, k * 0.1, 1.22, 0, 0.025)
  l.part('cone', iron, 0, 1.26, 0, 0.27, 0.12, 0.27)
  l.part('arc', iron, 0, 1.28, 0, 0.24, 0.3, 0.3)

  // The beds: straw, a blanket thrown back in a heap, a rolled coat for a pillow. The smallest is under the drawing.
  for (const [a, r, size, c, stripe] of [
    [222, 1.85, 1, 0x7a4238, 0xb98a5a],
    [252, 1.85, 1, 0x46616d, 0x8fa3a0],
    [84, 2.05, 0.68, 0xb0803c, 0xe0c890],
  ] as const) {
    const d = stand(a, r),
      skew = (rnd() - 0.5) * 0.16
    d.box(0xa8935a, 0, 0.07, 0, 0.8 * size, 0.14, 1.75 * size, skew * 0.5)
    d.box(c, 0, 0.12, 0.3 * size, 0.92 * size, 0.13, 1.1 * size, skew)
    for (const z of [0.5, 0.7]) d.box(stripe, 0, 0.125, z * size, 0.94 * size, 0.135, 0.08, skew)
    d.part('ico', blend(c, ink, 0.08), 0.05, 0.17, -0.12 * size, 0.92 * size, 0.24, 0.5 * size, skew + 0.2)
    d.part('ico', c, -0.12 * size, 0.2, 0.08 * size, 0.6 * size, 0.2, 0.42 * size, skew - 0.4)
    d.part('cylinder', blend(c, bone, 0.45), 0, 0.22, -0.68 * size, 0.24, 0.66 * size, 0.22, 0, PI / 2)
    if (size === 1) continue
    // On the smallest, a straw doll sat up against the pillow.
    d.part('orb', 0xd9bd78, 0.05, 0.43, -0.32, 0.15)
    d.part('taper', 0x9c4a3c, 0.05, 0.31, -0.28, 0.18, 0.22, 0.14)
    for (const k of sides) d.rod(0xd9bd78, 0.05 + k * 0.05, 0.37, -0.28, 0.05 + k * 0.17, 0.28, -0.2, 0.035)
  }
  // A pair of small boots set side by side at the foot of it.
  const w = stand(104, 1.6, 25)
  for (const k of sides) {
    w.part('taper', 0x6b4630, k * 0.1, 0.17, -0.04, 0.15, 0.24, 0.16)
    w.part('orb', 0x6b4630, k * 0.1, 0.09, 0.08, 0.15, 0.13, 0.27)
    w.box(0x33261f, k * 0.1, 0.045, 0.05, 0.14, 0.04, 0.3)
  }
  // The kettle, on three stones over cold ash, and two cups.
  const f = stand(345, 1.75)
  f.part('cylinder', 0x2b2927, 0, 0.05, 0, 0.85, 0.05, 0.85)
  for (let i = 0; i < 3; i++)
    f.part('ico', 0x6d6e68, cos(i * 2.1) * 0.27, 0.13, sin(i * 2.1) * 0.27, 0.28, 0.26, 0.24, i)
  f.part('orb', 0x34393b, 0, 0.42, 0, 0.5, 0.4, 0.5)
  f.part('cylinder', 0x4a5051, 0, 0.61, 0, 0.24, 0.05, 0.24)
  f.part('orb', rust, 0, 0.66, 0, 0.07)
  f.rod(0x34393b, 0.18, 0.4, 0, 0.42, 0.58, 0, 0.09, false, 'taper')
  f.part('arc', 0x23282a, 0, 0.56, 0, 0.42, 0.5, 0.3)
  for (const x of [-0.55, -0.72])
    f.part('cylinder', x < -0.6 ? 0xc9c0a6 : 0x7f93a0, x, 0.12, 0.25 + x * 0.2, 0.13, 0.15, 0.13)
}
