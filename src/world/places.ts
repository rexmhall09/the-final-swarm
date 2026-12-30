import { cave } from './cave'
import { glassGarden } from './garden'
import type { Landscape, Prop } from '../ui/map'
import { leviathan } from '../enemies/leviathan'
import { type Brush, blend, bone, ink, iron, rust, sides, steel } from '../render/paint'
import { ringfort } from './ringfort'
import { PI, TAU, V, abs, atan2, cos, hypot, max, min, seeded, sin, sqrt } from '../game/math'

// The places off the way that are worth the walk. Each is one piece that can be stood on or gone into, so what it is
// drawn as here and what stops a scavenger (map.ts) are worked out from the same measurements.
//   jetty    a timber landing stage out over the sea, its deck at the prop's own height
//   trawler  a small fishing boat lying alongside, its deck to be walked and its wheelhouse to be got round
//   tomb     a passage grave: a ring of quartz under turf, with a way in and a chamber at the end of it
//   menhir   a standing stone
//   dummy    a straw figure to rehearse on
//   hold     the cargo hold of a carrier that came down, open at the back and burst at the top

/** The tomb: how far out its wall is, how high its ceiling, and the way in and the chamber cut through it. */
export const TOMB = { r: 7.5, ceiling: 2.75, strips: 10, hall: 1.05, room: 2.5, from: -3.2, to: 1.8, crown: 2 }
/** Half the width of a boat `z` along it from the middle, bow at -z. */
export const beam = (w: number, d: number, z: number) => {
  const t = z / (d / 2)
  return (w / 2) * (t < 0 ? sqrt(max(0, 1 - abs(t) ** 2.6)) : 1 - 0.2 * t ** 3)
}
/** The wheelhouse, and the gap in the rail amidships: both from the middle of the deck. */
export const HULL = { rail: 0.62, gap: 1.1, house: [2.1, 2.3, 2.7, 3.1] as const }

const oldBark = 0x3b2f30
const stone = [0x74736d, 0x83807a, 0x66685f, 0x8d877a],
  quartz = [0xe2dccb, 0xd0cabb, 0xeee8d8, 0xc2bba9],
  turf = [0x56653a, 0x626f3f, 0x4b5a37]

export function places(m: Landscape, b: Brush, p: Prop, near: boolean) {
  const rnd = seeded(p.seed * 53 + 11)
  const floor = (x: number, z: number) => {
    const q = b.world(x, 0, z)
    return m.ground(q.x, q.z) - p.p.y
  }
  switch (p.kind) {
    case 'jetty':
      return jetty(b, p, rnd, near)
    case 'trawler':
      return trawler(b, p, rnd, near)
    case 'tomb':
      return tomb(b, p, rnd, floor, near)
    case 'menhir':
      return menhir(b, p, rnd, floor)
    case 'dummy':
      return dummy(b, p, rnd)
    case 'cave':
      return cave(b, p, near)
    case 'garden':
      return glassGarden(b, rnd, near)
    case 'leviathan':
      return leviathan(m, b, p, near)
    case 'hold':
      return hold(b, p, rnd, floor, near)
    case 'ringfort':
      return ringfort(m, b, p, near)
  }
}

// Pairs of piles driven into the bed, a cap across each pair, two runners along them and the planks laid over, no two
// quite the same width or quite level, one or two gone.
function jetty(b: Brush, p: Prop, rnd: () => number, near: boolean) {
  const { w, d } = p,
    r = w / 2,
    f = d / 2,
    bays = Math.round(d / 3.4)
  for (let i = 0; i <= bays; i++) {
    const z = -f + 0.25 + (i / bays) * (d - 0.5)
    for (const k of sides) {
      const lean = (rnd() - 0.5) * 0.3,
        tall = i % 2 || i === bays ? 0.95 : 0.1
      b.rod(blend(oldBark, ink, 0.45), k * (r + lean), -7, z + lean * 0.5, k * (r - 0.02), -1.5, z, 0.36)
      b.rod(blend(oldBark, 0x6f7a5a, 0.2), k * (r - 0.02), -1.5, z, k * (r - 0.02), tall, z, 0.34)
      // Weed below the tide line, and an iron band at the head.
      b.part('cylinder', 0x3c4a34, k * (r - 0.02), -1.75, z, 0.42, 0.7, 0.42)
      if (tall > 0.5) b.part('cylinder', iron, k * (r - 0.02), tall - 0.1, z, 0.39, 0.1, 0.39)
    }
    b.box(blend(oldBark, ink, 0.25), 0, -0.38, z, w + 0.5, 0.26, 0.3)
    if (i < bays && i % 2 === 0)
      for (const k of sides)
        b.rod(blend(oldBark, ink, 0.4), k * (r - 0.1), -1.6, z, k * (r - 0.1), -0.45, z + d / bays, 0.13, false, 'box')
  }
  for (const k of sides) b.box(blend(oldBark, ink, 0.2), k * (r - 0.35), -0.2, 0, 0.22, 0.18, d)
  const boards = Math.round(d / 0.42)
  for (let i = 0; i < boards; i++) {
    const z = -f + ((i + 0.5) / boards) * d
    if (i > 5 && i < boards - 5 && rnd() < 0.045) continue
    b.box(
      blend(oldBark, 0x9a917f, 0.3 + rnd() * 0.4),
      (rnd() - 0.5) * 0.1,
      -0.06 + (rnd() - 0.5) * 0.02,
      z,
      w + (rnd() - 0.5) * 0.2,
      0.1,
      (d / boards) * 0.93,
      (rnd() - 0.5) * 0.025,
    )
  }
  // A line slung between the tall piles on the one side; the other is where boats lie.
  for (let i = 1; i + 2 <= bays; i += 2) {
    const z = (j: number) => -f + 0.25 + (j / bays) * (d - 0.5)
    b.wire(0x8d7f66, new V(-r, 0.72, z(i)), new V(-r, 0.72, z(i + 2)), 0.22, 0.05, 6)
  }
  if (!near) return
  // What was left standing at the end: creels, a coil and a lantern that still has some light in it.
  creel(b, -r + 0.7, 0, f - 1, 0.3)
  creel(b, -r + 0.75, 0.48, f - 1.05, 0.5)
  creel(b, -r + 0.7, 0, f - 1.95, -0.2)
  for (let i = 0; i < 3; i++)
    b.part('ring', 0x9a8a6b, r - 0.7, 0.05 + i * 0.07, f - 0.9, 0.7 - i * 0.05, 0.7 - i * 0.05, 1.1, 0, 0, PI / 2)
}
// A lobster pot: a slatted base under three hoops with a net over them.
function creel(b: Brush, x: number, y: number, z: number, yaw: number) {
  const c = cos(yaw),
    s = sin(yaw)
  b.box(oldBark, x, y + 0.05, z, 0.95, 0.07, 0.6, yaw)
  for (const k of [-1, 0, 1])
    b.part('arc', 0x7d6a4c, x + k * 0.42 * c, y + 0.08, z + k * 0.42 * s, 0.62, 0.8, 0.5, yaw + PI / 2)
  for (const [u, v] of [
    [-0.24, 0.24],
    [0, 0.38],
    [0.24, 0.24],
  ] as const)
    b.box(0x4f5a55, x - u * s, y + v, z + u * c, 0.92, 0.035, 0.05, yaw)
}

// A plank from one point to another, on edge: `h` up and down, `t` through.
function plank(b: Brush, c: number, a: V, e: V, h: number, t: number) {
  const dx = e.x - a.x,
    dy = e.y - a.y,
    dz = e.z - a.z,
    out = hypot(dx, dz)
  b.box(
    c,
    (a.x + e.x) / 2,
    (a.y + e.y) / 2,
    (a.z + e.z) / 2,
    t,
    h,
    hypot(out, dy) + t * 0.55,
    atan2(-dx, dz),
    0,
    -atan2(dy, out),
  )
}
// Carvel-built, broad and high in the bow. The paint is what the family chose, gone chalky and run with rust under
// every bolt. Tyres hung over the side, a net heaped aft, the wheelhouse with its windows salted over.
function trawler(b: Brush, p: Prop, rnd: () => number, near: boolean) {
  const { w, d } = p,
    f = d / 2,
    paint = [0x3f6f86, 0x8a4a3a, 0x4d6f58][p.seed % 3],
    cream = 0xd9cfb4,
    n = 12
  const at = (i: number) => -f + (i / n) * d,
    // How far the sheer rises: high at the bow, a little at the stern.
    up = (z: number) => (z < 0 ? 0.95 * (z / f) ** 2 : 0.18 * (z / f) ** 2)
  // The sides, strake over strake, drawn in as they go down to the keel.
  const strakes = [
    { y: HULL.rail - 0.08, k: 1.04, c: cream, t: 0.22 },
    { y: 0.32, k: 1.03, c: paint, t: 0.44 },
    { y: -0.08, k: 1, c: paint, t: 0.46 },
    { y: -0.5, k: 0.95, c: blend(paint, ink, 0.12), t: 0.5 },
    { y: -0.95, k: 0.85, c: blend(paint, ink, 0.2), t: 0.56 },
    { y: -1.45, k: 0.68, c: 0x6a3a32, t: 0.64 },
    { y: -1.95, k: 0.42, c: 0x552f2b, t: 0.7 },
  ]
  for (const { y, k: draw, c, t } of strakes)
    for (let i = 0; i < n; i++) {
      const z0 = at(i),
        z1 = at(i + 1),
        rise = max(0, 1 + y / 2)
      for (const k of sides) {
        // The rail is open amidships, where the plank comes aboard.
        if (y > 0 && abs((z0 + z1) / 2) < HULL.gap * 0.7) continue
        const a = beam(w, d, z0) * draw,
          e = beam(w, d, z1) * draw
        plank(
          b,
          blend(c, 0x2b2626, rnd() * 0.1),
          new V(k * a, y + up(z0) * rise, z0),
          new V(k * e, y + up(z1) * rise, z1),
          t * 1.04 + up((z0 + z1) / 2) * 0.26,
          0.2,
        )
      }
    }
  // The transom, the stem and the keel.
  const wide = beam(w, d, f) * 2
  b.box(paint, 0, 0.1, f, wide + 0.2, 1.1, 0.2)
  b.box(blend(paint, ink, 0.2), 0, -0.85, f - 0.05, wide * 0.92, 0.95, 0.2)
  b.box(0x552f2b, 0, -1.7, f - 0.1, wide * 0.6, 0.9, 0.2)
  b.box(cream, 0, HULL.rail + 0.12, f, wide + 0.3, 0.14, 0.26)
  plank(b, blend(paint, ink, 0.3), new V(0, -1.9, -f * 0.93), new V(0, HULL.rail + 1.1, -f - 0.16), 0.3, 0.24)
  b.box(0x4a2a27, 0, -2.2, 0.3, 0.24, 0.4, d * 0.9)
  // The deck, planked fore and aft in short lengths.
  for (let i = 0; i < n; i++) {
    const z = (at(i) + at(i + 1)) / 2,
      half = min(beam(w, d, at(i)), beam(w, d, at(i + 1))) + 0.12,
      lanes = 6
    for (let j = 0; j < lanes; j++)
      b.box(
        blend(0x8b7a5e, oldBark, 0.15 + rnd() * 0.35),
        ((j + 0.5) / lanes - 0.5) * 2 * half,
        -0.07,
        z,
        (2 * half) / lanes - 0.02,
        0.12,
        d / n + 0.01,
      )
  }
  // The wheelhouse.
  const [hw, hh, hd, hz] = HULL.house,
    white = 0xd8d2c0
  b.box(white, 0, hh * 0.32, hz, hw, hh * 0.64, hd)
  b.box(paint, 0, 0.12, hz, hw + 0.06, 0.24, hd + 0.06)
  b.box(white, 0, hh - 0.1, hz, hw, 0.2, hd)
  for (const k of sides)
    for (const j of sides) b.box(white, k * (hw / 2 - 0.09), hh * 0.76, hz + j * (hd / 2 - 0.09), 0.18, hh * 0.3, 0.18)
  // Dim glass behind the posts, all the way round.
  b.box(0x33464c, 0, hh * 0.77, hz, hw - 0.16, hh * 0.28, hd - 0.16)
  for (const k of [-0.33, 0.33]) b.box(white, k * hw, hh * 0.77, hz - hd / 2 + 0.05, 0.09, hh * 0.28, 0.08)
  b.box(paint, 0, hh + 0.07, hz - 0.12, hw + 0.36, 0.15, hd + 0.5)
  b.box(blend(paint, ink, 0.35), 0, hh * 0.42, hz + hd / 2 + 0.02, 0.8, hh * 0.8, 0.06)
  b.part('orb', bone, 0.28, hh * 0.42, hz + hd / 2 + 0.07, 0.08)
  // Lamp, aerial and stovepipe on the roof.
  b.light(0xffd98a, 0, hh + 0.27, hz - hd / 2 - 0.05, 0.3, 0.2, 0.16)
  b.rod(iron, hw * 0.35, hh, hz + 0.6, hw * 0.35, hh + 0.75, hz + 0.6, 0.16)
  b.part('cone', iron, hw * 0.35, hh + 0.85, hz + 0.6, 0.32, 0.2, 0.32)
  // The mast forward of the hold, its boom swung aft, and the stays.
  const mz = -f * 0.4,
    top = new V(0, 5.6, mz)
  b.rod(0x7a5b3c, 0, 0, mz, 0, 5.7, mz, 0.24, false, 'taper')
  b.rod(0x7a5b3c, 0, 1.6, mz + 0.1, 0.5, 3.1, mz + 3.4, 0.15)
  b.wire(ink, top, new V(0.5, 3.1, mz + 3.4), 0.05, 0.035, 3)
  b.wire(ink, top, new V(0, HULL.rail + 1, -f + 0.1), 0.05, 0.04, 4)
  b.wire(ink, top, new V(0, hh + 0.2, hz), 0.05, 0.04, 4)
  for (const k of sides) b.wire(ink, top, new V(k * (beam(w, d, mz) - 0.05), HULL.rail, mz + 0.4), 0.03, 0.035, 3)
  // The hatch over the hold, and the winch behind it.
  b.box(blend(oldBark, ink, 0.2), 0, 0.14, -0.9, 1.5, 0.3, 1.3)
  b.box(blend(oldBark, 0x9a917f, 0.4), 0, 0.31, -0.9, 1.62, 0.07, 1.42)
  // Tyres over the side, to take the knocks.
  for (const [z, k] of [
    [-2.6, 1],
    [2.1, 1],
    [-2.4, -1],
    [2.4, -1],
    [4.4, 1],
  ] as const) {
    const x = k * (beam(w, d, z) + 0.2)
    b.part('ring', ink, x, -0.1, z, 0.78, 0.78, 1.7, PI / 2)
    b.rod(0x8d7f66, x - k * 0.06, 0.25, z, x - k * 0.16, HULL.rail, z, 0.045)
  }
  // Rust run down from the scuppers.
  for (let i = 0; i < 8; i++) {
    const z = -f * 0.6 + rnd() * f * 1.4,
      k = i % 2 ? 1 : -1
    b.box(blend(rust, paint, 0.3), k * (beam(w, d, z) + 0.17), -0.15 - rnd() * 0.2, z, 0.1, 0.5 + rnd() * 0.4, 0.08)
  }
  if (!near) return
  b.part('cylinder', iron, 0, 0.35, 0.75, 0.42, 1.2, 0.42, 0, PI / 2)
  for (const k of sides) b.part('cylinder', steel, k * 0.6, 0.35, 0.75, 0.72, 0.09, 0.72, 0, PI / 2)
  // The net, let fall in a heap at the stern, its floats still on it.
  for (let i = 0; i < 6; i++)
    b.part(
      'ico',
      blend(0x3f6660, 0x6a7a58, rnd()),
      -0.7 + rnd() * 1.4,
      0.12 + rnd() * 0.12,
      f - 1.3 + rnd() * 0.7,
      0.9,
      0.42,
      0.75,
      rnd() * 3,
    )
  for (let i = 0; i < 5; i++)
    b.part('orb', 0xd0803a, -1 + i * 0.45 + rnd() * 0.2, 0.4 + rnd() * 0.1, f - 1.2 + rnd() * 0.6, 0.2)
}

// A passage grave, older than anything else on the land. The wall is white quartz with dark cobbles set through it,
// on a kerb of great stones; the turf has long since closed over the roof. Inside, uprights line a way in to a
// chamber whose end stone is carved. Nothing the company made has touched it.
function tomb(b: Brush, p: Prop, rnd: () => number, floor: (x: number, z: number) => number, near: boolean) {
  const { r, ceiling: y, hall, room, from, to } = TOMB,
    top = p.h
  // The wall: courses of quartz round the ring, left open at the way in.
  const around = 46
  for (let i = 0; i < around; i++) {
    const a = (i / around) * TAU,
      x = sin(a) * r,
      z = cos(a) * r
    if (z > 0 && abs(x) < hall + 0.55) continue
    const g = min(0, floor(x, z))
    b.box(
      blend(stone[i % 4], ink, 0.1),
      x,
      (g - 0.6 + top - 0.3) / 2,
      z,
      (TAU * r) / around + 0.12,
      top - 0.3 - g + 0.6,
      0.5,
      -a,
    )
    // Hand-sized quartz over great stones: courses that wander, joints broken, a dark cobble set in here and there.
    const rows = near ? 8 : 5
    for (let c = 0; c < rows; c++) {
      const each = (top - 1.1) / rows,
        cy = 0.95 + (c + 0.5) * each + (rnd() - 0.5) * 0.06,
        turn = a + ((c % 2) * 0.5 * TAU) / around,
        out = r * (1.032 + rnd() * 0.016)
      if (cos(turn) > 0 && abs(sin(turn) * r) < hall + 0.62) continue
      b.box(
        rnd() < 0.12 ? 0x565a5c : quartz[Math.floor(rnd() * 4)],
        sin(turn) * out,
        cy,
        cos(turn) * out,
        ((TAU * r) / around) * (0.8 + rnd() * 0.22),
        each * (0.8 + rnd() * 0.2),
        0.26,
        -turn,
        (rnd() - 0.5) * 0.22,
        (rnd() - 0.5) * 0.12,
      )
    }
  }
  // The kerb.
  const kerb = 18
  for (let i = 0; i < kerb; i++) {
    const a = ((i + 0.5) / kerb) * TAU,
      x = sin(a) * (r + 0.42),
      z = cos(a) * (r + 0.42)
    if (z > 0 && abs(x) < hall + 0.95) continue
    b.box(
      stone[Math.floor(rnd() * 4)],
      x,
      floor(x, z) + 0.36,
      z,
      2.35,
      1.1 + rnd() * 0.16,
      0.8,
      -a,
      (rnd() - 0.5) * 0.05,
      (rnd() - 0.5) * 0.12,
    )
    b.part('ico', turf[i % 3], x, floor(x, z) + 0.95, z, 1.7, 0.14, 0.6, -a)
  }
  // The turf over it: a low crown, and tufts hanging over the top of the wall.
  b.part('dome', turf[0], 0, top - 0.15 + TOMB.crown / 2, 0, r * 2.06, TOMB.crown, r * 2.06)
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU + rnd() * 0.1
    b.part('ico', turf[i % 3], sin(a) * (r - 0.05), top - 0.02, cos(a) * (r - 0.05), 1.7, 0.3 + rnd() * 0.18, 0.95, -a)
  }
  // The way in: two uprights and a lintel with a slot over it, for the one morning a year the sun comes in.
  for (const k of sides)
    b.box(stone[k > 0 ? 1 : 3], k * (hall + 0.38), y / 2 - 0.1, r + 0.1, 0.72, y + 0.5, 1, 0, k * -0.02)
  b.box(stone[0], 0, y + 0.18, r + 0.12, 2 * hall + 1.9, 0.5, 1.15, 0, 0.015)
  b.box(stone[2], 0, top + 0.12, r - 0.05, 2 * hall + 1.1, 0.34, 1.2)
  b.box(0x22282a, 0, y + 0.56, r + 0.12, 1.2, 0.26, 0.9)
  // The dark behind the walls: what the uprights stand against, so no daylight shows between them.
  const back = 0x3b3c3a
  for (const k of sides) b.box(back, k * (hall + 0.5), y / 2, (to + r) / 2, 0.5, y + 0.4, r - to)
  for (const k of sides) b.box(back, k * (room + 0.35), y / 2, (from + to) / 2, 0.5, y + 0.4, to - from + 0.6)
  b.box(back, 0, y / 2, from - 0.35, 2 * room + 1, y + 0.4, 0.5)
  for (const k of sides) b.box(back, k * ((room + hall) / 2 + 0.2), y / 2, to + 0.3, room - hall + 0.4, y + 0.4, 0.5)
  b.box(back, 0, y + 0.1, (from + r) / 2, 2 * room + 1, 0.24, r - from)
  // The uprights down the passage and round the room, each its own height and lean.
  const post = (x: number, z: number, w: number, a: number) =>
    b.box(
      blend(stone[Math.floor(rnd() * 4)], ink, 0.12),
      x,
      y / 2 - 0.08,
      z,
      w,
      y - 0.1 - rnd() * 0.18,
      0.4,
      a,
      (rnd() - 0.5) * 0.05,
      (rnd() - 0.5) * 0.06,
    )
  for (const k of sides) {
    for (let z = r - 0.9; z > to + 0.4; z -= 1.08) post(k * (hall + 0.24), z, 1, PI / 2)
    for (let z = to - 0.5; z > from; z -= 1.12) post(k * (room + 0.12), z, 1.05, PI / 2)
    post(k * ((room + hall) / 2 + 0.05), to + 0.05, room - hall, 0)
    post(k * (room - 0.55), from - 0.12, 1.15, 0)
  }
  // The end stone, and three spirals cut in it that run into one another.
  b.box(stone[1], 0, y / 2 - 0.05, from - 0.1, 2.9, y - 0.1, 0.42)
  const cut = 0xe8d9a0
  for (const [x, cy, turns] of [
    [-0.42, 1.25, 1],
    [0.42, 1.25, -1],
    [0, 1.88, 1],
  ] as const) {
    let last: V | undefined
    const steps = near ? 34 : 16
    for (let i = 0; i <= steps; i++) {
      const t = i / steps,
        a = turns * t * TAU * 2.6,
        q = new V(x + cos(a) * 0.4 * t, cy + sin(a) * 0.4 * t, from + 0.13)
      if (last) b.rod(cut, last.x, last.y, last.z, q.x, q.y, q.z, 0.045, true, 'box')
      last = q
    }
  }
  // Roof slabs across the way in, corbelled over the room.
  for (let z = r - 0.7; z > to; z -= 1.25)
    b.box(
      blend(stone[Math.floor(rnd() * 4)], ink, 0.2),
      0,
      y - 0.02,
      z,
      2 * hall + 0.8,
      0.22,
      1.18,
      (rnd() - 0.5) * 0.04,
    )
  for (let i = 0; i < 3; i++) {
    const s = room * 2 + 0.7 - i * 0.2
    for (const k of sides) {
      b.box(
        blend(stone[(i + 1) % 4], ink, 0.25),
        k * (s / 2 - 0.35 - i * 0.42),
        y - 0.3 + i * 0.13,
        (from + to) / 2,
        0.85,
        0.15,
        to - from + 0.2,
      )
      b.box(
        blend(stone[i], ink, 0.25),
        0,
        y - 0.3 + i * 0.13,
        (from + to) / 2 + k * ((to - from) / 2 - 0.2 - i * 0.36),
        s,
        0.15,
        0.75,
      )
    }
  }
  // Flags underfoot, and a basin stone in the room with the ash of small fires in it.
  for (let z = r + 0.6; z > from + 0.3; z -= 1.15)
    b.box(
      blend(stone[Math.floor(rnd() * 4)], 0x4d4a40, 0.3),
      (rnd() - 0.5) * 0.12,
      0.01,
      z,
      (z > to ? hall : room) * 1.9,
      0.09,
      1.05,
      (rnd() - 0.5) * 0.06,
    )
}

// One stone stood on end by people who had to drag it here: broader at the foot, its top broken on a slant.
function menhir(b: Brush, p: Prop, rnd: () => number, floor: (x: number, z: number) => number) {
  const { w, h, d } = p,
    g = floor(0, 0),
    c = stone[p.seed % 4],
    lean = (rnd() - 0.5) * 0.12
  // Two faces of the one stone, a little turned to each other, so it narrows and catches the light like broken rock.
  b.box(c, 0, g + h * 0.42 - 0.3, 0, w, h * 0.84 + 0.6, d, 0.1, lean)
  b.box(
    blend(c, bone, 0.07),
    -lean * h * 0.08,
    g + h * 0.48 - 0.3,
    0,
    w * 0.86,
    h * 0.96 + 0.6,
    d * 0.94,
    -0.14,
    lean * 1.2,
    0.03,
  )
  b.box(blend(c, ink, 0.06), 0, g + h * 0.26 - 0.3, 0.02, w * 1.1, h * 0.52 + 0.6, d * 0.84, 0.3, lean, -0.04)
  b.part('ico', 0x8f9466, w * 0.3, g + h * 0.55, d * 0.42, w * 0.5, h * 0.2, 0.12)
  b.part('ico', turf[p.seed % 3], 0, g + 0.02, 0, w * 1.7, 0.4, d * 2.1)
}

/** The carrier's hold: its walls, floor and roof, the hole in the roof, and the cargo that makes a way up to it. */
export const HOLD = {
  wall: 0.45,
  floor: 0.34,
  hole: [-5.8, -2.3] as const,
  // [across, along, width, depth, height]
  cargo: [
    [0.3, -7.6, 2.5, 2.2, 1.3],
    [-2.3, -6.95, 2.5, 3, 2.25],
    [-2.3, -4.15, 2.4, 2.5, 3.5],
    [2.35, -2.6, 2.2, 4.2, 2.2],
    [2.5, 5.1, 1.8, 2.2, 1.25],
  ] as const,
}
// The belly of one of the company's carriers, which broke up over the shore: a ribbed hold lying where it slid, its
// ramp down on the grass, its forward end torn off and the roof burst where a crate went through it. The cargo has
// shifted into a stair. What was in it was drones, folded flat, and the racks are empty.
function hold(b: Brush, p: Prop, rnd: () => number, floor: (x: number, z: number) => number, near: boolean) {
  const { w, h, d } = p,
    r = w / 2,
    f = d / 2,
    { wall, floor: deck, hole, cargo } = HOLD
  const shell = 0x5f6d72,
    pale = 0x8a9696,
    orange = 0xb8602f,
    n = 10,
    bay = d / n
  // The skin, plate by plate between the frames, some buckled, the company's band along it.
  for (let i = 0; i < n; i++) {
    const z = -f + (i + 0.5) * bay,
      torn = i === 0
    for (const k of sides) {
      const buckle = (rnd() - 0.5) * 0.05
      b.box(blend(shell, ink, rnd() * 0.15), k * (r - wall / 2), 1.1, z, wall * 0.7, 2.3, bay + 0.01, 0, buckle)
      if (!torn || k > 0)
        b.box(
          blend(pale, shell, rnd() * 0.5),
          k * (r - wall / 2 - 0.02),
          3.1,
          z,
          wall * 0.62,
          1.8,
          bay + 0.01,
          0,
          -buckle,
        )
      b.box(orange, k * (r - 0.08), 2.18, z, 0.16, 0.3, bay - 0.1)
      // The shoulder, where the wall leans in to the roof.
      if (!torn)
        b.box(blend(shell, ink, 0.1 + rnd() * 0.15), k * (r - 0.42), h - 0.62, z, 0.26, 1.15, bay + 0.01, 0, k * -0.62)
      // The frame, inside and out.
      b.box(steel, k * (r + 0.03), h * 0.42, z - bay / 2, 0.24, h * 0.86, 0.3)
      b.box(iron, k * (r - wall - 0.02), h * 0.42, z - bay / 2, 0.18, h * 0.86, 0.22)
      b.rod(iron, k * (r - wall - 0.02), h - 0.95, z - bay / 2, k * (r - 1.25), h - 0.2, z - bay / 2, 0.2, false, 'box')
    }
    if (z + bay / 2 > hole[0] + 0.1 && z - bay / 2 < hole[1] - 0.1) {
      // Plates peeled back round the hole.
      for (const k of sides)
        b.box(
          blend(shell, ink, 0.2),
          k * (r - 0.55),
          h - 0.02,
          z,
          0.95,
          0.13,
          bay * 0.9,
          (rnd() - 0.5) * 0.2,
          k * (0.3 + rnd() * 0.3),
        )
    } else if (!torn) {
      b.box(blend(shell, ink, rnd() * 0.2), 0, h - 0.1, z, w - 0.9, 0.2, bay + 0.01, 0, (rnd() - 0.5) * 0.02)
      b.box(iron, 0, h - 0.26, z - bay / 2, w - 1.4, 0.16, 0.2)
      b.box(steel, 0, h + 0.04, z - bay / 2, w - 0.7, 0.1, 0.28)
    }
    // The deck: tread plate, with rollers down the middle.
    b.box(blend(iron, shell, 0.25 + rnd() * 0.12), 0, deck / 2 - 0.12, z, w - wall, deck + 0.24, bay - 0.03)
    if (i % 2) for (const k of sides) b.box(yellowed, k * 0.95, deck + 0.012, z, 0.09, 0.02, bay * 0.8)
  }
  // Torn metal at the forward end, and earth driven up over it.
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * PI,
      x = cos(a) * (r - 0.3),
      y = 0.4 + sin(a) * (h - 0.9)
    b.part(
      'spike',
      blend(shell, rust, rnd() * 0.6),
      x,
      y,
      -f - 0.2,
      0.7,
      1.1 + rnd() * 0.9,
      0.12,
      0,
      a - PI / 2 + (rnd() - 0.5) * 0.5,
      -0.5 + rnd() * 0.4,
    )
  }
  for (let i = 0; i < 7; i++) {
    const x = (i / 6 - 0.5) * (w + 1.6)
    b.part(
      'ico',
      blend(0x5a4a38, turf[i % 3], rnd() * 0.6),
      x,
      floor(x, -f - 0.4) + 0.1,
      -f - 0.4 - rnd() * 0.5,
      2,
      0.9 + rnd() * 0.5,
      1.7,
      rnd(),
    )
  }
  // The ramp, down on the ground, and the rams that let it down.
  b.box(blend(iron, shell, 0.3), 0, deck / 2 - 0.02, f + 1.35, w - 1.5, 0.12, 2.9, 0, 0, 0.115)
  for (let i = 0; i < 6; i++)
    b.box(steel, 0, deck / 2 + 0.2 - i * 0.052, f + 0.35 + i * 0.44, w - 1.7, 0.05, 0.09, 0, 0, 0.115)
  for (const k of sides) {
    b.rod(steel, k * (r - 0.6), 2.5, f - 0.1, k * (r - 0.85), 0.35, f + 1.7, 0.11)
    b.rod(iron, k * (r - 0.6), 2.5, f - 0.1, k * (r - 0.72), 1.45, f + 0.8, 0.2)
    b.light(0xff7a4a, k * (r - 0.25), h - 0.75, f + 0.04, 0.2, 0.3, 0.12)
  }
  // The cargo: crates of the company's, strapped, one lid sprung.
  cargo.forEach(([x, z, cw, cd, ch], i) => {
    const y = deck + ch / 2,
      tone = [orange, 0x55706f, 0x8b8468][i % 3]
    b.box(tone, x, y, z, cw - 0.14, ch - 0.08, cd - 0.14)
    for (const k of sides)
      for (const j of sides) b.box(iron, x + k * (cw / 2 - 0.06), y, z + j * (cd / 2 - 0.06), 0.14, ch, 0.14)
    for (const e of [-1, 1])
      for (const j of sides) {
        b.box(iron, x, y + e * (ch / 2 - 0.05), z + j * (cd / 2 - 0.06), cw, 0.12, 0.14)
        b.box(iron, x + j * (cw / 2 - 0.06), y + e * (ch / 2 - 0.05), z, 0.14, 0.12, cd)
      }
    b.box(blend(tone, bone, 0.6), x, y + ch * 0.1, z + cd / 2 - 0.05, cw * 0.4, ch * 0.24, 0.05)
    if (near) for (const u of [-0.25, 0.25]) b.box(ink, x + u * cw, y, z, 0.08, ch + 0.02, cd + 0.02)
  })
  // The empty racks down the open side.
  for (const z of [0.4, 2.4, 4.4]) {
    const x = -r + wall + 0.28
    for (const y of [1.1, 1.9, 2.7]) b.box(steel, x, deck + y - 0.4, z, 0.5, 0.07, 1.7)
    for (const j of sides) b.box(iron, x + 0.2, deck + 1.35, z + j * 0.85, 0.08, 2.7, 0.08)
  }
  if (!near) return
  // Cables hanging out of the hole, and one lamp that still has power.
  b.wire(ink, new V(1.6, h - 0.1, hole[1]), new V(0.4, 1.9, hole[1] - 0.8), 0.2, 0.05, 5)
  b.wire(ink, new V(-0.6, h - 0.1, hole[1]), new V(-0.2, 2.5, hole[1] - 0.2), 0.05, 0.04, 4)
  b.light(0xffe3a0, 0, h - 0.4, 3.4, 1.1, 0.07, 0.16)
}
const yellowed = 0xb79a4a

// Sacking stuffed with straw on a crossed post, somebody's coat put on it, a ring painted where the drones are to aim
// and a number for each. Some have been shot through; all have been stood up again.
function dummy(b: Brush, p: Prop, rnd: () => number) {
  const { h, seed } = p,
    s = h / 1.8,
    sack = 0xb59f74,
    straw = 0xc9a94f,
    coat = [0x46616d, 0x7a4238, 0x59663f, 0x6a5a72][seed % 4],
    lean = (rnd() - 0.5) * 0.12
  b.box(oldBark, 0, 0.05, 0, 0.9, 0.1, 0.16, 0.3)
  b.box(oldBark, 0, 0.05, 0, 0.16, 0.1, 0.9, 0.3)
  b.rod(oldBark, 0, 0, 0, -lean * 0.6, 1.6 * s, 0, 0.09)
  const at = (y: number) => -lean * 0.4 * y
  b.part('taper', coat, at(0.95), 0.92 * s, 0, 0.62 * s, 0.98 * s, 0.44 * s, 0, lean)
  b.rod(coat, at(1.3) - 0.24 * s, 1.3 * s, 0, at(1.2) - 0.72 * s, 1.18 * s, 0.03, 0.19 * s)
  b.rod(coat, at(1.3) + 0.24 * s, 1.3 * s, 0, at(1.2) + 0.7 * s, 1.24 * s, -0.03, 0.19 * s)
  b.part('orb', coat, at(1.35), 1.34 * s, 0, 0.56 * s, 0.32 * s, 0.4 * s)
  b.part('orb', sack, at(1.62), 1.62 * s, 0, 0.36 * s, 0.4 * s, 0.35 * s, rnd())
  b.part('cylinder', rust, at(1.45), 1.46 * s, 0, 0.21 * s, 0.05, 0.21 * s)
  // Straw at the cuffs, the hem and the neck.
  for (const k of sides)
    for (let i = 0; i < 3; i++)
      b.rod(
        straw,
        at(1.2) + k * 0.7 * s,
        1.21 * s,
        0,
        at(1.2) + k * (0.84 + rnd() * 0.06) * s,
        (1.12 + rnd() * 0.14) * s,
        (rnd() - 0.5) * 0.12,
        0.022,
      )
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU
    b.rod(
      straw,
      at(0.5) + cos(a) * 0.24 * s,
      0.5 * s,
      sin(a) * 0.17 * s,
      at(0.4) + cos(a) * 0.3 * s,
      (0.28 + rnd() * 0.1) * s,
      sin(a) * 0.22 * s,
      0.03,
    )
  }
  // The ring, and what has already gone through it.
  for (const k of sides) {
    b.part('ring', 0xe8e0cc, at(1.02), 1.02 * s, k * 0.235 * s, 0.4 * s, 0.4 * s, 0.35)
    b.part('ring', 0xc4452e, at(1.02), 1.02 * s, k * 0.24 * s, 0.2 * s, 0.2 * s, 0.35)
  }
  for (let i = 0; i < seed % 4; i++)
    b.part('orb', ink, at(1) + (rnd() - 0.5) * 0.36, (0.8 + rnd() * 0.5) * s, 0.2 * s, 0.07, 0.07, 0.06)
}
