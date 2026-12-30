import type { Prop } from '../ui/map'
import { type Brush, blend, bone, ink, sides } from '../render/paint'
import { PI, TAU, V, atan2, cos, hypot, max, sin, sqrt } from '../game/math'
import { azure, brass, brassDark, gold, goldHot, navy0, navy1, navy2, navy3, slate } from './shipPlan'

// The glass garden: the piece of Ireland the company keeps while it takes the rest. A ribbed glass dome on its own deck
// off the nave (ship.ts), a bed of real ground in the middle of it, and round that the machinery that keeps it alive.
// Everything is measured here: what is drawn from the stage's own shapes (below), the turf, leaf, water and glass
// (gardenLand.ts) and what stops a scavenger (map.ts). In the prop's own axes +z is the way in from the nave, and an
// angle is counted from there round towards +x.
export const GARDEN = {
  // Ribs stand this far out, sixteen of them, with the way in between two.
  r: 11.4,
  bays: 16,
  curb: 0.75,
  // The bed: how far out, and how high its turf lies where it is level.
  bed: 7.6,
  turf: 0.3,
  // The ring beam, as wide as a walkway, from its inner edge to the glass.
  beam: { y: 3.4, inner: 9.7, thick: 0.3 },
  // The rise in the turf, the top of a great flat egg set down in the bed: where, how far across, its middle and its height.
  rise: { x: -2.1, z: -2.3, rx: 6.3, rz: 5.8, y: -2, h: 3 },
  thorn: { x: -2.6, z: -2.9, h: 5.3, w: 0.56, seed: 9 },
  // The stone wall, from its broken end to the end by the tank, and the tank that makes a step up to the ring beam.
  wall: { from: [-1.5, 4.7], to: [-6.7, 1.2], h: 1.12, thick: 0.62 },
  tank: { a: -1.4, r: 8.72, w: 2.1, d: 1.36, h: 2.42 },
  desk: { a: 0.72, r: 9, w: 1.7, d: 0.8, h: 1.12 },
  racks: { r: 10.45, w: 3, d: 0.85, h: 2.6, bays: [5, 6, 7, 9] },
  lamps: { r: 4.7, y: 6.5, n: 5 },
  // The bays of the beam that have come down, and how that length lies: one end on its rib still, the other on the deck.
  gap: [10, 11],
  fallen: { r: 10.4, w: 1.1, high: 3.38, thick: 0.28 },
} as const
const G = GARDEN
/** Whether the ring beam is down at a bay. */
export const down = (bay: number) => bay === G.gap[0] || bay === G.gap[1]
/** The bearing of a bay's middle. */
export const bearing = (bay: number) => (bay * TAU) / G.bays
// The glass in profile: the levels its panes are divided at, and how far out it is at a height.
export const LEVELS = [G.curb, G.beam.y, 5, 6.5, 7.8, 8.9, 9.6, 9.9]
export const outAt = (y: number) => (y <= G.beam.y ? G.r : G.r * max(0, 1 - ((y - G.beam.y) / 6.6) ** 2.5) ** 0.4)
/** Panes that are gone, as [bay, level]. The first is the other way in; 0 on the ground is the door. */
export const broken: readonly (readonly [bay: number, level: number])[] = [
  [3, 0],
  [10, 1],
  [11, 1],
  [11, 2],
  [12, 2],
  [4, 3],
  [14, 3],
  [8, 4],
  [2, 1],
]
export const isBroken = (bay: number, level: number) =>
  (bay === 0 && level === 0) || broken.some((b) => b[0] === bay && b[1] === level)
/** How high the turf lies at a point of the bed. */
export function land(x: number, z: number) {
  const { x: cx, z: cz, rx, rz, y, h } = G.rise,
    q = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2
  return max(G.turf, y + h * sqrt(max(0, 1 - q)))
}
// The stream, from its spring by the thorn to the drain in the kerb: a smooth line through these points.
const course = [
  [-0.9, -3.3],
  [0.6, -2.6],
  [2.4, -1.2],
  [2.9, 0.7],
  [1.7, 2.2],
  [1.6, 3.9],
  [2.6, 5.5],
  [3.1, 7.1],
]
export const stream = Array.from({ length: 43 }, (_, i) => {
  const u = (i / 42) * (course.length - 1),
    j = Math.min(course.length - 2, Math.floor(u)),
    t = u - j,
    at = (k: number) => course[Math.min(course.length - 1, max(0, k))]
  const [x, z] = [0, 1].map(
    (n) =>
      0.5 *
      (2 * at(j)[n] +
        (at(j + 1)[n] - at(j - 1)[n]) * t +
        (2 * at(j - 1)[n] - 5 * at(j)[n] + 4 * at(j + 1)[n] - at(j + 2)[n]) * t * t +
        (3 * at(j)[n] - at(j - 1)[n] - 3 * at(j + 1)[n] + at(j + 2)[n]) * t * t * t),
  )
  return { x, z, w: 0.36 + 0.2 * sin(i * 0.7) ** 2 + 0.006 * i }
})
/** How far a point is from the middle of the stream, in half widths of it. */
export function wet(x: number, z: number) {
  let d = 9
  for (const q of stream) d = Math.min(d, hypot(q.x - x, q.z - z) / q.w)
  return d
}
/** The fallen length, from its foot to its head along the top of it. */
export function fallen() {
  const { r, high } = G.fallen,
    a = bearing(G.gap[1]),
    half = PI / G.bays,
    end = (t: number, y: number) => new V(sin(a + t * half) * r, y, cos(a + t * half) * r)
  return [end(-2.2, 0.05), end(0.78, high)] as const
}
/** Where the lamps hang, in the prop's own axes. */
export const lampsIn = () =>
  Array.from({ length: G.lamps.n }, (_, i) => {
    const a = ((2 * i + 1) * PI) / G.lamps.n
    return { a, x: sin(a) * G.lamps.r, y: G.lamps.y, z: cos(a) * G.lamps.r }
  })

/** One solid: where, how big, from and to what height, turned how far, and how much of its top is rounded (0 an upright drum). */
export type Solid = [
  x: number,
  z: number,
  w: number,
  d: number,
  from: number,
  to: number,
  turn?: number,
  round?: number,
]
export function gardenSolids(): Solid[] {
  const all: Solid[] = [],
    half = PI / G.bays,
    // Out along a bearing, facing out. Boxes round a ring meet at the middle of their depth.
    ring = (a: number, r: number, w: number, d: number, from: number, to: number) =>
      all.push([sin(a) * r, cos(a) * r, w, d, from, to, -a]),
    chord = (r: number) => 2 * r * Math.tan(half)
  for (let i = 0; i < G.bays; i++) {
    const a = bearing(i),
      apothem = G.r * cos(half)
    if (i) ring(a, apothem, chord(G.r) + 0.05, 0.36, 0, G.curb)
    // The ribs, down either side of a bay.
    ring(a + half, G.r, 0.34, 0.4, 0, G.beam.y)
    if (!isBroken(i, 0)) ring(a, apothem, chord(G.r), 0.2, 0, G.beam.y - 0.1)
    if (!down(i)) {
      const r = (G.beam.inner + G.r) / 2
      ring(a, r * cos(half), chord(G.r) * 0.98, (G.r - G.beam.inner) * cos(half), G.beam.y - G.beam.thick, G.beam.y)
    }
    for (let k = 1; k + 1 < LEVELS.length; k++) {
      if (isBroken(i, k)) continue
      const y0 = LEVELS[k],
        y1 = LEVELS[k + 1],
        r0 = outAt(y0),
        r1 = outAt(y1),
        lean = max(0.2, r0 - r1)
      ring(a, ((r0 + r1) / 2) * cos(half) + 0.1, chord(r0), lean, y0, y1)
    }
  }
  // The fallen length can be walked up: steps too low to notice.
  const [foot, head] = fallen(),
    n = 14,
    long = hypot(head.x - foot.x, head.z - foot.z)
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n,
      y = foot.y + (head.y - foot.y) * t
    all.push([
      foot.x + (head.x - foot.x) * t,
      foot.z + (head.z - foot.z) * t,
      long / n,
      G.fallen.w,
      y - G.fallen.thick - 0.1,
      y,
      atan2(head.z - foot.z, head.x - foot.x),
    ])
  }
  const stub = bearing(G.gap[1]) + half * 0.88
  ring(stub, G.fallen.r, 0.62, G.fallen.w, G.fallen.high - G.fallen.thick, G.fallen.high)
  const top = LEVELS[LEVELS.length - 1]
  all.push([0, 0, 2 * outAt(top), 2 * outAt(top), top, 10.3, 0, 0.35])
  // The bed is one drum, the rise a rounded one in it.
  all.push([0, 0, 2 * G.bed, 2 * G.bed, 0, G.turf, 0, 0])
  const s = G.rise
  all.push([s.x, s.z, 2 * s.rx, 2 * s.rz, s.y, s.y + s.h, 0, s.h])
  const t = G.thorn
  all.push([t.x, t.z, 0.6, 0.6, 0.5, 3])
  const [x0, z0] = G.wall.from,
    [x1, z1] = G.wall.to
  all.push([
    (x0 + x1) / 2,
    (z0 + z1) / 2,
    hypot(x1 - x0, z1 - z0),
    G.wall.thick,
    0,
    G.turf + G.wall.h,
    atan2(z1 - z0, x1 - x0),
  ])
  for (const { a, r, w, d, h } of [G.tank, G.desk]) ring(a, r, w, d, 0, h)
  for (const i of G.racks.bays) ring(bearing(i), G.racks.r, G.racks.w, G.racks.d, 0, G.racks.h)
  return all
}

const stone = [0x8b8a80, 0x77786f, 0x9a9688, 0x6d7069, 0x858b7c],
  moss = 0x5f7a3c,
  frame = blend(brass, bone, 0.18),
  pipe = 0x8fa6cc

export function glassGarden(b: Brush, rnd: () => number, near: boolean) {
  housing(b, near)
  keepers(b, near)
  ground(b, rnd, near)
}
// A turn round the dome's own axis at a radius and height, drawn as lengths between the ribs.
function hoop(
  b: Brush,
  c: number,
  r: number,
  y: number,
  w: number,
  h: number,
  skip = (_: number) => false,
  lit = false,
) {
  const half = PI / G.bays
  for (let i = 0; i < G.bays; i++) {
    if (skip(i)) continue
    const a = bearing(i)
    b.part(
      'box',
      c,
      sin(a) * r * cos(half),
      y,
      cos(a) * r * cos(half),
      2 * r * sin(half) + w * 0.4,
      h,
      w,
      -a,
      0,
      0,
      lit,
    )
  }
}
function housing(b: Brush, near: boolean) {
  const half = PI / G.bays,
    { y, inner, thick } = G.beam
  // The dish that carries the deck, and the stalk it hangs by down into the hull.
  b.part('dome', navy0, 0, -3.2, 0, 24.6, 3.9, 24.6, PI / 8, PI)
  b.part('dome', navy1, 0, -5.6, 0, 13, 4.4, 13, 0, PI)
  b.part('cone', navy0, 0, -13, 0, 5, 14, 5, 0, PI)
  b.part('orb', gold, 0, -20, 0, 1, 1.5, 1, 0, 0, 0, true)
  // The curb: a dark plinth with a brass sill the glass stands on, open at the door.
  const door = (i: number) => i === 0
  hoop(b, navy2, G.r, G.curb / 2 - 0.04, 0.42, G.curb - 0.08, door)
  if (near) hoop(b, navy0, G.r + 0.04, 0.12, 0.54, 0.24, door)
  hoop(b, frame, G.r, G.curb - 0.03, 0.5, 0.1, door)
  if (near) hoop(b, gold, G.r + 0.225, 0.42, 0.03, 0.07, door, true)
  // The ribs, bowed from the curb to the crown, every other one the heavier.
  const steps = near ? [0, y, 4.2, 5, 5.8, 6.5, 7.2, 7.8, 8.4, 8.9, 9.3, 9.6, 9.9] : [0, y, 5.8, 7.8, 9.3, 9.9]
  for (let i = 0; i < G.bays; i++) {
    const a = bearing(i) + half,
      s = sin(a),
      c = cos(a),
      great = i % 2 === 1 || i === 0,
      w = great ? 0.3 : 0.19
    for (let k = 0; k + 1 < steps.length; k++) {
      const r0 = outAt(steps[k]),
        r1 = outAt(steps[k + 1])
      b.rod(great ? frame : brassDark, s * r0, steps[k], c * r0, s * r1, steps[k + 1], c * r1, w)
      if (near && k && great) b.part('orb', frame, s * r0, steps[k], c * r0, w * 1.02)
    }
    // A foot, and a knee under the beam.
    b.box(navy1, s * G.r, 0.5, c * G.r, 0.56, 1, 0.62, -a)
    if (!near) continue
    b.box(frame, s * G.r, 1.03, c * G.r, 0.44, 0.1, 0.5, -a)
    if (!down(i) && !down((i + 1) % G.bays))
      b.rod(brassDark, s * (G.r - 0.1), y - 1.3, c * (G.r - 0.1), s * (inner + 0.2), y - thick, c * (inner + 0.2), 0.13)
  }
  // A thin bar up the middle of each bay, where there is glass for it to hold.
  for (let i = 0; near && i < G.bays; i++)
    for (let k = 0; k < 4; k++) {
      if (isBroken(i, k)) continue
      const a = bearing(i),
        r0 = outAt(LEVELS[k]) * cos(half),
        r1 = outAt(LEVELS[k + 1]) * cos(half)
      b.rod(brassDark, sin(a) * r0, LEVELS[k], cos(a) * r0, sin(a) * r1, LEVELS[k + 1], cos(a) * r1, 0.09)
    }
  // Hoops at each level of the glass, and the crown they close on.
  for (const l of near ? LEVELS.slice(2) : [6.5, 8.9])
    hoop(b, l === 6.5 ? frame : brassDark, outAt(l), l, l === 6.5 ? 0.22 : 0.13, l === 6.5 ? 0.22 : 0.13)
  const top = LEVELS[LEVELS.length - 1]
  b.part('dome', navy2, 0, top + 0.24, 0, outAt(top) * 2.02, 0.5, outAt(top) * 2.02)
  b.part('cylinder', frame, 0, top + 0.02, 0, outAt(top) * 2.08, 0.16, outAt(top) * 2.08)
  b.part('cylinder', goldHot, 0, top - 0.12, 0, outAt(top) * 1.3, 0.1, outAt(top) * 1.3, 0, 0, 0, true)
  b.part('orb', frame, 0, top + 0.6, 0, 0.9)
  // Where the beam is down only the bar it was bolted to is left.
  hoop(b, frame, G.r, y - 0.06, 0.16, 0.16, (i) => !down(i))
  // The ring beam: plate laid on brass, one length of it down.
  for (let i = 0; i < G.bays; i++) {
    if (down(i)) continue
    const a = bearing(i),
      r = ((inner + G.r) / 2) * cos(half),
      w = 2 * ((inner + G.r) / 2) * Math.tan(half)
    b.box(
      i % 2 ? navy3 : blend(navy3, slate, 0.35),
      sin(a) * r,
      y - thick / 2,
      cos(a) * r,
      w - 0.02,
      thick,
      G.r - inner - 0.1,
      -a,
    )
    if (!near) continue
    // The outer corners the plate leaves, and the lip along its inner edge.
    b.box(
      navy2,
      sin(a) * (G.r - 0.28),
      y - thick / 2 - 0.02,
      cos(a) * (G.r - 0.28),
      2 * G.r * Math.tan(half) * 0.97,
      thick - 0.04,
      0.5,
      -a,
    )
    const lip = inner * cos(half) + 0.02
    b.box(
      frame,
      sin(a) * lip,
      y - thick / 2 + 0.02,
      cos(a) * lip,
      2 * inner * Math.tan(half) + 0.05,
      thick + 0.06,
      0.12,
      -a,
    )
    for (const k of [-0.32, 0.32])
      b.box(navy1, sin(a) * r + cos(a) * k * w, y + 0.006, cos(a) * r - sin(a) * k * w, 0.05, 0.014, 1.2, -a)
  }
  // The fallen length, plate and lip, with its foot dug into the deck.
  {
    const [foot, head] = fallen(),
      dx = head.x - foot.x,
      dy = head.y - foot.y,
      dz = head.z - foot.z,
      out = hypot(dx, dz),
      yaw = atan2(-dx, dz),
      pitch = -atan2(dy, out),
      { w } = G.fallen
    // A length laid along it: how far across, how far under its top, how wide and how thick.
    const lay = (c: number, u: number, v: number, wide: number, deep: number, long = 1) =>
      b.box(
        c,
        (foot.x + head.x) / 2 + (dz / out) * u,
        (foot.y + head.y) / 2 - v,
        (foot.z + head.z) / 2 - (dx / out) * u,
        wide,
        deep,
        hypot(out, dy) * long,
        yaw,
        0,
        pitch,
      )
    // The bent stub it still hangs by.
    const a = bearing(G.gap[1]) + half * 0.88
    b.box(navy3, sin(a) * G.fallen.r, G.fallen.high - 0.15, cos(a) * G.fallen.r, 0.7, G.fallen.thick, w, -a)
    lay(blend(navy3, slate, 0.35), 0, 0.17, w, G.fallen.thick)
    for (const k of sides) lay(frame, k * w * 0.5, 0.18, 0.12, G.fallen.thick + 0.08, 0.99)
    if (near)
      for (let i = 1; i < 9; i++) {
        const t = i / 9
        b.box(navy1, foot.x + dx * t, foot.y + dy * t + 0.005, foot.z + dz * t, w * 0.82, 0.05, 0.07, yaw, 0, pitch)
      }
  }
  // The door: a brass arch out from the glass, and its two leaves run back into the curb.
  const f = G.r * cos(half)
  for (const k of sides) {
    b.box(navy1, k * 2.12, 1.55, f + 0.25, 0.42, 3.1, 1)
    b.box(frame, k * 1.95, 1.5, f + 0.78, 0.16, 3, 0.12)
    b.light(goldHot, k * 1.9, 1.6, f + 0.1, 0.05, 2.3, 0.12)
    b.part('orb', gold, k * 2.12, 3.25, f + 0.6, 0.36, 0.36, 0.36, 0, 0, 0, true)
  }
  b.box(navy1, 0, 3.05, f + 0.25, 4.6, 0.4, 1)
  b.box(frame, 0, 2.86, f + 0.78, 3.9, 0.14, 0.12)
  b.part('dome', frame, 0, 3.6, f + 0.25, 1.9, 0.7, 0.8)
  b.part('orb', 0x9fe08a, 0, 3.55, f + 0.66, 0.5, 0.5, 0.22, 0, 0, 0, true)
}
// What keeps it: rain pipes under the beam, seed racks at the back, the tank, the stand it is run from, and the lamps.
function keepers(b: Brush, near: boolean) {
  const { y, inner, thick } = G.beam,
    under = y - thick - 0.16
  for (const [r, c, w] of [
    [inner + 0.24, pipe, 0.2],
    [inner + 0.55, brass, 0.12],
  ] as const)
    if (near || w === 0.2) hoop(b, c, r, under, w, w, down)
  if (near)
    for (let i = 0; i < G.bays; i++) {
      if (down(i)) continue
      const a = bearing(i),
        r = (inner + 0.1) * cos(PI / G.bays)
      b.part('cone', brass, sin(a) * r, under - 0.16, cos(a) * r, 0.2, 0.22, 0.2)
    }
  for (const i of G.racks.bays) rack(b, bearing(i), i, near)
  tank(b)
  desk(b, near)
  for (const { a, x, y: h, z } of lampsIn()) {
    // An arm from the hoop overhead, with an elbow, and a wide shade with the light in it.
    const s = sin(a),
      c = cos(a),
      r = outAt(7) - 0.1,
      elbow = 7.9
    b.rod(navy1, s * r, 7, c * r, s * elbow, 7.7, c * elbow, 0.17)
    b.rod(navy1, s * elbow, 7.7, c * elbow, x, h + 0.62, z, 0.14)
    b.part('orb', frame, s * elbow, 7.7, c * elbow, 0.34)
    b.part('orb', frame, s * r, 7, c * r, 0.42)
    b.part('cylinder', navy2, x, h + 0.5, z, 0.5, 0.4, 0.5)
    b.part('dome', frame, x, h + 0.2, z, 2, 0.5, 2)
    b.part('cylinder', 0xfff0c4, x, h - 0.05, z, 1.72, 0.08, 1.72, 0, 0, 0, true)
  }
}
// Shelves of jars, each with a seedling in it, lit from the back.
function rack(b: Brush, a: number, bay: number, near: boolean) {
  const { r, w, d, h } = G.racks,
    s = sin(a),
    c = cos(a),
    // A point along the rack, up it, and out from the wall towards the garden.
    at = (u: number, v: number): [number, number] => [s * (r - v) + c * u, c * (r - v) - s * u],
    put = (col: number, u: number, y: number, v: number, pw: number, ph: number, pd: number, lit = false) => {
      const [x, z] = at(u, v)
      b.part('box', col, x, y, z, pw, ph, pd, -a, 0, 0, lit)
    }
  put(navy0, 0, h / 2, -d * 0.4, w - 0.1, h, d * 0.2)
  put(navy1, 0, 0.18, 0, w, 0.36, d)
  put(navy1, 0, h - 0.08, 0, w, 0.16, d)
  put(frame, 0, h - 0.08, d / 2, w, 0.09, 0.05)
  for (const k of sides) put(navy2, k * (w / 2 - 0.06), h / 2, 0, 0.12, h, d)
  for (let j = 0; j < 3; j++) {
    const y = 0.4 + j * 0.72
    if (j) put(navy2, 0, y - 0.05, 0, w - 0.1, 0.08, d * 0.9)
    put(j === 1 ? 0xbfe59a : goldHot, 0, y + 0.6, -d * 0.26, w - 0.4, 0.05, 0.08, true)
    const n = 5
    for (let i = 0; near && i < n; i++) {
      if ((i * 3 + j * 5 + bay) % 7 === 0) continue
      const [x, z] = at(((i + 0.5) / n - 0.5) * (w - 0.35), 0.1),
        tall = 0.16 + ((i * 7 + j * 3 + bay) % 5) * 0.045
      b.part('cylinder', brassDark, x, y + 0.06, z, 0.3, 0.12, 0.3)
      const leaf = [0x659a44, 0x7dad4c, 0x4f8a44][(i + j + bay) % 3]
      b.part('cone', leaf, x, y + 0.18 + tall / 2, z, 0.09, tall, 0.09)
      for (const k of sides)
        b.part(
          'orb',
          leaf,
          x + k * 0.07 * c,
          y + 0.2 + tall * 0.75,
          z - k * 0.07 * s,
          0.14,
          0.06,
          0.09,
          -a,
          k * 0.5,
          0,
          true,
        )
    }
  }
}
// A tank of clean water lying on its cradle, with a flat brass tread along the top.
function tank(b: Brush) {
  const { a, r, w, d, h } = G.tank,
    s = sin(a),
    c = cos(a)
  const at = (u: number, v: number): [number, number] => [s * (r - v) + c * u, c * (r - v) - s * u]
  const [x, z] = at(0, 0),
    girth = d * 0.96,
    mid = h - 0.12 - girth / 2
  b.part('cylinder', slate, x, mid, z, girth, w * 0.86, girth, -a, PI / 2)
  for (const k of sides) {
    const [ex, ez] = at(k * w * 0.42, 0)
    b.part('orb', navy3, ex, mid, ez, w * 0.17, girth * 0.95, girth * 0.95, -a)
    const [u, v] = at(k * w * 0.27, 0)
    b.box(navy1, u, (mid + 0.1) / 2, v, 0.3, mid + 0.1, d * 0.98, -a)
    b.part('cylinder', frame, u, mid, v, girth * 1.03, 0.12, girth * 1.03, -a, PI / 2)
  }
  b.box(navy1, x, h - 0.12, z, w, 0.12, d * 0.86, -a)
  b.box(frame, x, h - 0.04, z, w + 0.02, 0.08, d * 0.9, -a)
  // The gauge: how much is left.
  const [gx, gz] = at(0, d / 2 + 0.02)
  b.box(navy0, gx, mid, gz, 0.22, 0.95, 0.1, -a)
  b.part('box', azure, gx - s * 0.04, mid - 0.12, gz - c * 0.04, 0.1, 0.62, 0.08, -a, 0, 0, true)
  // The pipe from it up to the rain ring, and down under the kerb.
  const [px, pz] = at(-w * 0.36, -d * 0.42)
  b.rod(pipe, px, 0, pz, px, 2.95, pz, 0.18)
  const [qx, qz] = at(w * 0.36, d * 0.42)
  b.rod(pipe, qx, mid, qz, qx, 0.1, qz, 0.16)
}
function desk(b: Brush, near: boolean) {
  const { a, r, w, d, h } = G.desk,
    s = sin(a),
    c = cos(a),
    at = (u: number, v: number): [number, number] => [s * (r - v) + c * u, c * (r - v) - s * u],
    [x, z] = at(0, 0)
  b.box(navy1, x, 0.46, z, w * 0.82, 0.92, d * 0.72, -a)
  b.box(navy0, x, 0.09, z, w, 0.18, d, -a)
  b.box(navy3, x, h - 0.12, z, w, 0.16, d, -a, 0, -0.16)
  b.box(frame, x, h - 0.22, z, w + 0.05, 0.07, d + 0.05, -a, 0, -0.16)
  // Three dials: warmth, water and light, the last one low.
  for (const [i, c0] of [0xffb05a, azure, 0x9fe08a].entries()) {
    const [dx, dz] = at((i - 1) * 0.5, -0.06)
    b.part('cylinder', navy0, dx, h - 0.02, dz, 0.4, 0.06, 0.4, -a, 0, -0.16)
    b.part('cylinder', c0, dx, h + 0.012, dz, 0.28 - i * 0.04, 0.05, 0.28 - i * 0.04, -a, 0, -0.16, true)
    if (!near) continue
    const [kx, kz] = at((i - 1) * 0.5, -0.32)
    b.box(bone, kx, h - 0.05, kz, 0.2, 0.09, 0.08, -a)
  }
  // A bell jar with one flower under it, where whoever stood here kept it.
  const [fx, fz] = at(w * 0.36, 0.22)
  b.rod(0x6d9a44, fx, h - 0.05, fz, fx, h + 0.28, fz, 0.03)
  for (let i = 0; i < 5; i++)
    b.part('orb', 0xf4f1e2, fx + 0.07 * cos(i * 1.257), h + 0.3, fz + 0.07 * sin(i * 1.257), 0.1, 0.04, 0.1)
  b.part('orb', gold, fx, h + 0.32, fz, 0.07)
}
// The bed's kerb, and the stone in it: the field wall, the spring, the stream's pebbles, the flowers and the robin.
function ground(b: Brush, rnd: () => number, near: boolean) {
  const n = near ? 32 : 16,
    r = G.bed + 0.1
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU,
      w = 2 * r * Math.tan(PI / n) + 0.02
    b.box(i % 2 ? navy2 : navy1, sin(a) * r, 0.15, cos(a) * r, w, 0.34, 0.34, -a)
    if (near) b.box(frame, sin(a) * r, 0.33, cos(a) * r, w, 0.06, 0.24, -a)
  }
  // The drain the stream goes out by.
  const end = stream[stream.length - 1],
    ea = atan2(end.x, end.z)
  b.box(navy0, sin(ea) * (r - 0.12), 0.3, cos(ea) * (r - 0.12), 1.3, 0.2, 0.5, -ea)
  if (near)
    for (let i = 0; i < 6; i++)
      b.box(
        slate,
        sin(ea) * (r - 0.12) + cos(ea) * (i - 2.5) * 0.2,
        0.41,
        cos(ea) * (r - 0.12) - sin(ea) * (i - 2.5) * 0.2,
        0.06,
        0.05,
        0.5,
        -ea,
      )
  wall(b, rnd, near)
  // The spring: a few boulders the water comes out from under.
  const [sx, sz] = [stream[0].x, stream[0].z]
  for (const [dx, dz, w, h, d, t] of [
    [-0.55, -0.35, 1.3, 1, 1, 0.4],
    [0.45, -0.6, 1.1, 0.8, 0.9, 1.2],
    [-0.05, -0.75, 1, 1.35, 0.8, 0.1],
    [0.95, -0.35, 0.6, 0.45, 0.6, 2],
  ]) {
    const y = land(sx + dx, sz + dz)
    b.part('ico', stone[Math.floor(rnd() * 5)], sx + dx, y + h * 0.22, sz + dz, w, h, d, t, (rnd() - 0.5) * 0.3)
    b.part('ico', moss, sx + dx, y + h * 0.58, sz + dz, w * 0.72, h * 0.3, d * 0.7, t)
  }
  // Stones along both banks and in the bed of the stream.
  stream.forEach((q, i) => {
    if (!near) return
    const next = stream[Math.min(stream.length - 1, i + 1)],
      last = stream[max(0, i - 1)],
      len = hypot(next.x - last.x, next.z - last.z),
      nx = -(next.z - last.z) / len,
      nz = (next.x - last.x) / len
    for (const k of sides) {
      if (rnd() < 0.35) continue
      const far = q.w * (1 + rnd() * 0.3),
        x = q.x + nx * k * far,
        z = q.z + nz * k * far,
        s = 0.2 + rnd() * 0.3
      if (hypot(x, z) > G.bed - 0.3) continue
      b.part('ico', stone[Math.floor(rnd() * 5)], x, land(x, z) + 0.01, z, s, s * 0.6, s * 0.8, rnd() * 3)
    }
    if (near && i % 2) {
      const x = q.x + nx * (rnd() - 0.5) * q.w,
        z = q.z + nz * (rnd() - 0.5) * q.w,
        s = 0.12 + rnd() * 0.2
      b.part('orb', stone[Math.floor(rnd() * 5)], x, land(x, z) - 0.15, z, s, s * 0.5, s * 0.8, rnd() * 3)
    }
  })
  // Two flat stones to step over on, in line with the door.
  for (const i of [25, 27]) {
    const q = stream[i]
    b.part('hex', stone[i % 5], q.x + (i - 26) * 0.1, land(q.x, q.z) - 0.07, q.z, 0.85, 0.2, 0.7, i)
  }
  foxgloves(b, near)
  if (near) robin(b)
}
// A field wall as they are laid in the west: great stones stood along the foot, lighter ones over, gaps left for the
// wind, a coping set on edge. One end has tumbled.
function wall(b: Brush, rnd: () => number, near: boolean) {
  const [x0, z0] = G.wall.from,
    [x1, z1] = G.wall.to,
    len = hypot(x1 - x0, z1 - z0),
    ux = (x1 - x0) / len,
    uz = (z1 - z0) / len,
    yaw = atan2(uz, ux),
    { h, thick } = G.wall
  const at = (u: number, v = 0): [number, number] => [x0 + ux * u - uz * v, z0 + uz * u + ux * v]
  const base = (u: number) => land(...at(u))
  // A dark heart, so the gaps show shade and not the garden beyond.
  const [mx, mz] = at(len / 2)
  b.box(0x3e403a, mx, G.turf + h * 0.42, mz, len - 0.3, h * 0.84, thick * 0.5, yaw)
  const rows = near ? 4 : 3
  let y = 0
  for (let j = 0; j < rows; j++) {
    const tall = (h - 0.16) * (near ? [0.34, 0.26, 0.22, 0.18][j] : 1 / 3)
    for (let u = j % 2 ? -0.02 : 0.05; u < len - 0.08; ) {
      const w = tall * (1.1 + rnd() * 0.9),
        end = Math.min(len, u + w),
        [x, z] = at((u + end) / 2)
      b.part(
        rnd() < 0.3 ? 'ico' : 'box',
        stone[Math.floor(rnd() * 5)],
        x,
        base(u) + y + tall / 2,
        z,
        end - u + 0.01,
        tall * (0.98 + rnd() * 0.1),
        thick * (0.9 + rnd() * 0.16) * (1 - j * 0.05),
        yaw + (rnd() - 0.5) * 0.1,
        (rnd() - 0.5) * 0.1,
      )
      u = end
    }
    y += tall
  }
  for (let u = 0.15; near && u < len; u += 0.34) {
    const [x, z] = at(u)
    b.box(
      stone[Math.floor(rnd() * 5)],
      x,
      base(u) + h - 0.08,
      z,
      0.26 + rnd() * 0.06,
      0.24,
      thick * 0.94,
      yaw + (rnd() - 0.5) * 0.12,
      (rnd() - 0.5) * 0.3,
    )
  }
  for (let i = 0; near && i < 9; i++) {
    const [x, z] = at(-0.2 - rnd() * 0.9, (rnd() - 0.5) * 1.3),
      s = 0.3 + rnd() * 0.28
    b.part('ico', stone[i % 5], x, land(x, z) + s * 0.2, z, s * 1.2, s * 0.8, s, rnd() * 3)
  }
  for (const [u, s] of [
    [0.7, 0.7],
    [2.4, 0.9],
    [4.1, 0.75],
    [5.4, 0.8],
  ]) {
    const [x, z] = at(u, thick * 0.38)
    b.part('ico', moss, x, base(u) + 0.08, z, s, 0.3, 0.42, yaw)
    const [tx, tz] = at(u + 0.4)
    b.part('ico', blend(moss, 0x8f9466, 0.4), tx, base(u) + h + 0.02, tz, s * 0.6, 0.1, thick * 0.7, yaw)
  }
}
export const foxgloveSpots = [
  [-4.6, -3.9],
  [-4.1, -4.7],
  [-5.2, -3],
  [4.9, -2.6],
  [5.4, -1.8],
  [4.5, -3.5],
  [-3.5, 4.4],
  [-4.5, 3.9],
  [5.9, 2.9],
  [5.4, 3.7],
] as const
// Foxgloves: a leaning stem with its bells hung down the one side, largest at the foot, shut buds at the tip.
function foxgloves(b: Brush, near: boolean) {
  foxgloveSpots.forEach(([x, z], i) => {
    const y = land(x, z),
      h = 1.15 + ((i * 7) % 5) * 0.13,
      a = i * 1.7,
      lx = 0.12 * cos(a),
      lz = 0.12 * sin(a),
      c = [0xc05a9a, 0xd477ae, 0xb04f92][i % 3]
    b.rod(0x5f8a44, x, y - 0.05, z, x + lx, y + h, z + lz, 0.055)
    const n = near ? 11 : 3
    for (let k = 0; k < n; k++) {
      const t = (k + 0.3) / n,
        up = y + h * (0.34 + 0.62 * t),
        s = (near ? 0.17 : 0.26) * (1 - t * 0.62),
        q = a + ((k % 3) - 1) * 0.85,
        at = 0.34 + 0.62 * t
      if (t > 0.86) b.part('orb', 0x9dbb6a, x + lx * at, up, z + lz * at, 0.08, 0.1, 0.08)
      else
        b.part(
          'taper',
          blend(c, 0xf0c4dc, t * 0.35),
          x + lx * at + cos(q) * s * 0.75,
          up,
          z + lz * at + sin(q) * s * 0.75,
          s,
          s * 1.5,
          s,
          -q,
          0,
          0,
        )
    }
  })
}
// A robin on the coping of the wall.
function robin(b: Brush) {
  const [x0, z0] = G.wall.from,
    [x1, z1] = G.wall.to,
    t = 0.4,
    k = 0.8,
    x = x0 + (x1 - x0) * t,
    z = z0 + (z1 - z0) * t,
    y = land(x, z) + G.wall.h + 0.05,
    // Side on to whoever comes in, its tail cocked.
    a = 1.25,
    brown = 0x7a5f45,
    wing = blend(brown, ink, 0.25)
  // `f` forward of its feet, `u` to one side.
  const part = (
    form: 'orb' | 'cone' | 'box',
    col: number,
    f: number,
    up: number,
    u: number,
    w: number,
    h: number,
    d: number,
    pitch = 0,
  ) =>
    b.part(
      form,
      col,
      x + (sin(a) * f + cos(a) * u) * k,
      y + up * k,
      z + (cos(a) * f - sin(a) * u) * k,
      w * k,
      h * k,
      d * k,
      -a,
      0,
      pitch,
    )
  // One plump shape: the back, a pale belly under it, and the red from the brow down over the breast.
  part('orb', brown, -0.04, 0.22, 0, 0.27, 0.27, 0.38, 0.3)
  part('orb', 0xf0e8d6, 0.02, 0.17, 0, 0.23, 0.22, 0.27)
  part('orb', 0xe8622a, 0.1, 0.27, 0, 0.23, 0.25, 0.19, 0.3)
  part('orb', brown, 0.07, 0.41, 0, 0.22, 0.2, 0.23)
  part('orb', 0xe8622a, 0.125, 0.385, 0, 0.18, 0.17, 0.16)
  for (const j of sides) {
    part('orb', ink, 0.14, 0.43, j * 0.088, 0.04, 0.04, 0.04)
    part('orb', wing, -0.09, 0.24, j * 0.125, 0.06, 0.17, 0.31, 0.35)
    part('box', 0x5a4030, 0, 0.05, j * 0.05, 0.025, 0.16, 0.025)
  }
  part('cone', ink, 0.23, 0.39, 0, 0.05, 0.1, 0.05, PI / 2)
  part('box', wing, -0.32, 0.29, 0, 0.09, 0.03, 0.26, -0.5)
}
// The hawthorn and its blossom are drawn together in gardenLand.ts, in world coordinates.
const foot = new V()
export function thornAt(p: Prop) {
  const { x, z, h, w, seed } = G.thorn,
    c = cos(p.yaw),
    s = sin(p.yaw)
  return { p: foot.set(p.p.x + x * c - z * s, p.p.y + land(x, z) - 0.04, p.p.z + x * s + z * c), h, w, seed }
}
