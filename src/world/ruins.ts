import { PUMP, type Landscape, type Prop } from '../ui/map'
import { Brush, amber, blend, bone, hot, ink, iron, mint, rust, sides, steel, yellow } from '../render/paint'
import { cottage } from './cottages'
import { belfry, cart, well } from './landmarks'
import { moorland } from './moorProps'
import { places } from './places'
import { wreck } from './wrecks'
import { PI, V, abs, atan2, cos, max, min, seeded, sin, sqrt, TAU } from '../game/math'

const wood = 0x614239,
  board = 0x89705a,
  slate = 0x344051,
  rock = 0x736e64,
  darkStone = 0x46474a
const stones = [0x585959, 0x72726a, 0x66635d, 0x7f786d, 0x858777, 0x45494c, 0x525858]

// Two rails and their rungs, standing in the plane z from `foot` to `top` and running on up for a handhold.
function ladder(b: Brush, x: number, z: number, foot: number, top: number) {
  for (const k of sides) b.rod(rust, x + k * 0.3, foot, z, x + k * 0.3, top + 0.95, z, 0.075)
  for (let y = foot + 0.4; y < top + 0.1; y += 0.42) b.rod(steel, x - 0.3, y, z, x + 0.3, y, z, 0.055)
}
// The machines' lookout (its solids are in map.ts): a steel frame on four legs, a plank deck with a rail, a sheet
// of roofing over it with one corner bent up, and a lamp on a whip that still burns.
function lookout(b: Brush, p: Prop) {
  const { h } = p,
    r = p.w / 2 - 0.13,
    f = p.d / 2 - 0.13,
    eaves = h + 2.7
  for (const k of sides)
    for (const j of sides) {
      b.rod(iron, k * r, -1.5, j * f, k * r, eaves, j * f, 0.24, false, 'box')
      b.box(ink, k * r, 0.05, j * f, 0.62, 0.3, 0.62)
    }
  // Two frames of bracing on the three sides without the ladder.
  const mid = h * 0.5
  for (const y of [mid, h - 0.4]) {
    for (const k of sides) b.rod(steel, k * r, y, -f, k * r, y, f, 0.12)
    b.rod(steel, -r, y, -f, r, y, -f, 0.12)
  }
  for (const [lo, hi] of [
    [0.3, mid],
    [mid, h - 0.4],
  ]) {
    for (const k of sides) b.rod(rust, k * r, lo, -k * f, k * r, hi, k * f, 0.08)
    b.rod(rust, -r, lo, -f, r, hi, -f, 0.08)
  }
  // The deck, five planks wide, on a steel edge.
  b.box(iron, 0, h - 0.15, 0, p.w + 0.2, 0.14, p.d + 0.2)
  for (let j = 0; j < 5; j++) {
    const pw = (p.w + 0.1) / 5
    b.box(blend(oldBark, 0x8d8577, 0.35 + (j % 3) * 0.12), (j - 2) * pw, h - 0.05, 0, pw * 0.94, 0.1, p.d + 0.12)
  }
  // The rail, open over the ladder.
  const side = p.w / 2 - 0.6
  for (const y of [h + 0.5, h + 0.98]) {
    for (const k of sides) {
      b.rod(steel, k * r, y, -f, k * r, y, f, 0.08)
      b.rod(steel, k * 0.6, y, f, k * r, y, f, 0.08)
    }
    b.rod(steel, -r, y, -f, r, y, -f, 0.08)
  }
  for (const k of sides) b.rod(steel, k * (r - side + 0.13), h, f, k * (r - side + 0.13), h + 1, f, 0.08)
  // The roof.
  b.box(rust, 0, eaves + 0.08, 0, p.w + 0.5, 0.16, p.d + 0.5)
  for (let j = -2; j <= 2; j++) b.box(blend(rust, ink, 0.35), j * (p.w / 5), eaves + 0.18, 0, 0.1, 0.06, p.d + 0.5)
  b.rod(iron, r * 0.6, eaves, -f * 0.6, r * 0.6, eaves + 1.7, -f * 0.6, 0.07)
  b.part('orb', hot, r * 0.6, eaves + 1.75, -f * 0.6, 0.24, 0.24, 0.24, 0, 0, 0, true)
  ladder(b, 0, p.d / 2 + 0.2, -0.4, h)
}
function cutter(b: Brush, p: Prop) {
  const { h, w } = p
  b.part('cylinder', iron, 0, h * 0.35, 0, w * 0.72, h * 0.99, w * 0.72)
  for (const k of sides) {
    b.box(rust, k * w * 0.32, h * 0.54, 0, w * 0.23, h * 0.8, w * 0.32, 0, k * 0.067)
    b.rod(steel, k * w * 0.43, h * 0.53, 0, k * w * 1.2, h * 0.08, 0, w * 0.23)
    b.rod(iron, k * w * 1.2, h * 0.08, 0, k * w * 1.24, -1, 0, w * 0.33)
    b.rod(hot, k * w * 0.39, h * 0.56, w * 0.04, k * w * 0.96, h * 0.21, w * 0.05, 0.1, true)
    b.wire(ink, new V(k * w * 0.4, h * 0.77, 0), new V(k * w * 1.32, 0, 3), h * 0.2, 0.115)
    b.box(iron, k * w * 0.57, h * 0.94, 0, w * 0.44, h * 0.21, w * 0.57, 0, -k * 0.25)
    b.light(hot, k * w * 0.57, h * 0.94, w * 0.29, 0.13, h * 0.18, 0.12, 0, -k * 0.25)
  }
  for (let j = 0; j < 4; j++) {
    b.part('cylinder', j === 3 ? rust : steel, 0, h * (0.23 + 0.17 * j), 0, w * 0.91, 0.55, w * 0.91)
    b.part('cylinder', hot, 0, h * (0.23 + 0.17 * j) - 0.31, 0, w * 0.84, 0.11, w * 0.84, 0, 0, 0, true)
  }
  b.part('oct', hot, 0, h * 0.94, 0, w * 0.68, w * 1.54, w * 0.68, 0, 0, 0, true)
  b.box(ink, 0, h * 0.08, 0, w * 1.25, h * 0.18, w * 1.26)
  // The plinth's steel edge, its bolts, and a band of warning paint round it.
  b.box(steel, 0, h * 0.17 + 0.02, 0, w * 1.3, 0.06, w * 1.31)
  for (const k of sides)
    for (const j of sides) {
      b.part('cylinder', iron, k * w * 0.56, h * 0.17 + 0.07, j * w * 0.56, 0.12, 0.08, 0.12)
      for (let s = 0; s < 3; s++)
        b.box(0xd9a63a, k * w * (0.18 + s * 0.17), h * 0.1, j * w * 0.632, w * 0.08, h * 0.08, 0.02, 0, 0.6)
    }
  // A ladder up the back to a service ledge under the lamp (map.ts), and a cage of bars round the burning head.
  const ledge = h * PUMP.ledge
  b.box(rust, 0, ledge - 0.07, -(w * 0.5 + 0.45), w * 0.95, 0.14, 0.9)
  for (const k of sides)
    b.rod(iron, k * w * 0.4, ledge - 0.1, -(w * 0.5 + 0.8), k * w * 0.4, ledge - 0.95, -w * 0.4, 0.09)
  ladder(b, 0, -(w * 0.5 + PUMP.out), -0.3, ledge)
  for (let j = 0; j < 4; j++) {
    const a = (j * PI) / 2 + PI / 4
    b.rod(
      iron,
      cos(a) * w * 0.4,
      h * 0.84,
      sin(a) * w * 0.4,
      cos(a) * w * 0.32,
      h * 0.94 + w * 0.7,
      sin(a) * w * 0.32,
      0.05,
    )
  }
  b.part('ring', iron, 0, h * 0.94 + w * 0.7, 0, w * 0.75, w * 0.75, 0.5, 0, 0, PI / 2)
}
// The prevailing wind blows from the south-west, so trees, reeds and moss all answer to it.
const windX = 0.8,
  windZ = -0.6
const oldBark = 0x3b2f30,
  peat = [0x3b2d2a, 0x47362f, 0x2e2427, 0x51402f],
  moss = 0x56653a,
  lichens = [0xa9ae94, 0x949f88, 0xbdb99b]

export { thornFrame } from './thorns'
// Trees still live where the machines have not stripped the ground; grey, lichened
// ones and those in the drained cuts stand bare.
export function leafy(m: Landscape, p: Prop) {
  return p.seed % 4 !== 2 && m.drained(p.p.x, p.p.z) < 0.2
}

// A peat bank cut in two steps along one face: turf and heather overhanging the top, the
// fibrous brown upper peat over black, spade marks down the face, a wet bench below and
// black water lying in the cut. Turves stand on end in footings to dry beside it.
function peatBank(m: Landscape, b: Brush, p: Prop) {
  const { w, d, seed } = p,
    f = d * 0.5,
    rnd = seeded(seed * 41 + 3)
  const at = (x: number, z: number) => {
    const q = b.world(x, 0, z),
      g = m.ground(q.x, q.z)
    return { y: g - p.p.y, wet: g < m.water(q.x, q.z) + 0.1, road: m.route(q.x, q.z).dist < 3.2 }
  }
  const bank = -f * 0.2,
    n = 12,
    seg = (w * 0.86) / n
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * w * 0.86,
      s = at(x, bank),
      lip = at(x, bank + 2.2)
    if (s.wet || s.road) continue
    const z = bank + (rnd() - 0.5) * 0.25,
      tall = 0.95 + rnd() * 0.25,
      wide = seg + 0.14,
      tilt = (rnd() - 0.5) * 0.06,
      step = i % 4 !== 1
    // Heather and rough turf rolling away behind the cut.
    b.part(
      'dome',
      blend(0x3f4530, 0x4a3d3c, rnd() * 0.6),
      x,
      s.y + tall * 0.3,
      z - 2.2,
      wide * 1.7,
      tall * 0.62,
      3.4,
      rnd() * 0.3,
    )
    // The face: black peat below, fibrous brown above, the turf on top.
    b.box(peat[2], x, s.y + tall * 0.3, z - 0.7, wide, tall * 0.62, 1.8, tilt)
    b.box(blend(peat[1], 0x6a5040, rnd() * 0.35), x, s.y + tall * 0.75, z - 0.72, wide, tall * 0.34, 1.8, tilt)
    b.box(
      blend(0x3a4027, 0x4c3c38, rnd() * 0.7),
      x,
      s.y + tall * 0.96,
      z - 0.62,
      wide + 0.06,
      0.14,
      1.96,
      tilt,
      0,
      -0.05,
    )
    // Spade marks.
    for (let k = 0; k < 2; k++)
      b.box(
        0x241c1e,
        x + (k - 0.5) * seg * 0.5 + (rnd() - 0.5) * 0.1,
        s.y + tall * 0.5,
        z + 0.21,
        0.035,
        tall * 0.8,
        0.02,
        tilt,
      )
    // The lower step, wet and darker, one spade's depth below.
    if (step) {
      b.box(0x2a2224, x, s.y + tall * 0.18 - 0.2, z + 0.7, wide, tall * 0.4, 1.1, tilt)
      b.box(blend(0x3d3a2a, 0x2a2224, 0.5), x, s.y + tall * 0.18 - 0.02, z + 0.7, wide, 0.04, 1.1, tilt)
    } else b.box(peat[(i + 1) % 3], x, s.y + tall * 0.16, z + 0.35, wide, tall * 0.36, 0.5)
    // Black water lies in the cut where the ground is level enough to hold it.
    if (!lip.wet && !lip.road && abs(lip.y - s.y) < 0.35 && i % 3 === 0)
      b.part('cylinder', 0x141b20, x + seg, lip.y + 0.03, bank + 2.2, seg * 3, 0.04, 2.2, rnd())
  }
  // Footings: turves stood on end, leaning together to dry in the wind, and a few lying flat.
  for (let row = 0; row < 2; row++)
    for (let j = 0; j < 5; j++) {
      const x = ((j + 0.5) / 5 - 0.5) * w * 0.7 + (rnd() - 0.5),
        z = f * (0.35 + row * 0.25) + (rnd() - 0.5),
        s = at(x, z)
      if (s.wet || s.road) continue
      const c = peat[3 - (j % 2)],
        turn = rnd() * TAU,
        count = 4 + Math.floor(rnd() * 2)
      for (let k = 0; k < count; k++) {
        const a = turn + (k * TAU) / count + (rnd() - 0.5) * 0.3
        b.box(
          blend(c, 0x6b5844, rnd() * 0.3),
          x - sin(a) * 0.13,
          s.y + 0.24,
          z + cos(a) * 0.13,
          0.26,
          0.52,
          0.11,
          a,
          (rnd() - 0.5) * 0.15,
          -0.32 - rnd() * 0.12,
        )
      }
      if (rnd() < 0.5) b.box(blend(c, 0x6b5844, 0.2), x + 0.55, s.y + 0.06, z + 0.2, 0.28, 0.12, 0.52, rnd(), 0, 0)
    }
}

// A heather or gorse cushion on the ground (`floor` gives its height under a point, in the brush's frame): one in
// three seeds grows gorse, the rest heather. The moor's peat stalkers lie hidden as one of these (beasts.ts).
export function cushion(
  b: Brush,
  w: number,
  h: number,
  d: number,
  seed: number,
  near: boolean,
  floor: (x: number, z: number) => number,
  rnd: () => number,
) {
  if (seed % 3 === 0) {
    // Gorse: a few dense, dark clumps grown into one bush, each sat on the ground under it. Thorny sprigs
    // stand out of the outline, the flowers lie in bright clusters over the top and the sunny side, and a
    // grey, woody stem or two shows at the foot where the old growth has died back.
    for (let i = 0; i < 4; i++) {
      const a = i * 1.75 + rnd(),
        q = i ? 0.22 : 0,
        x = cos(a) * w * q,
        z = sin(a) * d * q,
        s = i ? 0.62 + rnd() * 0.3 : 1,
        W = w * s * (i ? 0.62 : 0.72),
        H = h * s,
        D = d * s * (i ? 0.6 : 0.68),
        g = floor(x, z) - 0.06
      b.part('dome', [0x34412c, 0x2c3828, 0x3e4b30, 0x313f2a][i], x, g + H / 2, z, W, H, D, a)
      if (!near) continue
      // A point on the clump's skin, `q` of the way out from its crown in the direction `t`.
      const skin = (t: number, q: number, out = 0): [number, number, number] => [
        x + cos(t) * q * (W / 2 + out),
        g + H * sqrt(max(0, 1 - q * q)) + out * 0.5,
        z + sin(t) * q * (D / 2 + out),
      ]
      for (let j = 0; j < 5; j++) {
        const t = rnd() * TAU,
          [sx, sy, sz] = skin(t, 0.55 + rnd() * 0.35, 0.04)
        b.part('spike', 0x33432a, sx, sy, sz, 0.07, 0.22 + rnd() * 0.1, 0.07, 0, -cos(t) * 0.7, sin(t) * 0.7)
      }
      for (let j = 0; j < 16; j++) {
        // Flowers gather to the south and the crown.
        const t = j < 10 ? -PI / 2 + (rnd() - 0.5) * 2.4 : rnd() * TAU,
          [fx, fy, fz] = skin(t, rnd() * 0.85, 0.03)
        b.part('oct', j % 3 ? 0xe8c247 : 0xf6dc6a, fx, fy, fz, 0.13, 0.11, 0.13, t, rnd(), rnd())
      }
    }
    if (near)
      for (const k of sides)
        b.rod(
          0x55473d,
          k * w * 0.3,
          floor(k * w * 0.3, -d * 0.2) - 0.05,
          -d * 0.2,
          k * w * 0.36,
          h * 0.32,
          -d * 0.28,
          0.06,
        )
  } else {
    // Heather: low, lumpy cushions, each sat on the ground under it, the brown wiry body darker at the foot
    // and the flowering tops a haze of mauve over the crown; grey dead stems where a cushion has died back.
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3 + rnd(),
        q = i ? 0.3 : 0,
        x = cos(a) * w * q,
        z = sin(a) * d * q,
        s = 0.5 + rnd() * 0.4,
        W = w * s * 0.65,
        H = h * s * 0.9,
        D = d * s * 0.6,
        g = floor(x, z) - 0.08,
        body = [0x4e3f45, 0x5a4652, 0x4a4238][(i + seed) % 3]
      b.part('dome', body, x, g + H / 2, z, W, H, D, a)
      if (!near) continue
      // The flowering tops: a paler, mauve cap over the crown, and sprays of bloom standing out of it.
      const dead = (i + seed) % 4 === 1
      // The smaller cushions carry their bloom in the sprays alone.
      const capped = i < 3 || dead
      if (capped)
        b.part(
          'dome',
          dead ? 0x6d6560 : blend(0x9a6a92, body, 0.25),
          x,
          g + H * 0.84,
          z,
          W * 0.74,
          H * 0.56,
          D * 0.72,
          a + 0.4,
        )
      for (let j = 0; j < 4; j++) {
        const t = rnd() * TAU,
          r = rnd() * 0.6
        b.part(
          'spike',
          dead ? 0x857a70 : j % 2 ? 0xa07597 : 0x8a6386,
          x + cos(t) * r * W * 0.5,
          g + H * (capped ? 0.85 + sqrt(1 - r * r) * 0.22 : 0.8 + sqrt(1 - r * r) * 0.15),
          z + sin(t) * r * D * 0.5,
          0.07,
          0.26 + rnd() * 0.1,
          0.07,
          t,
          (rnd() - 0.5) * 0.4,
        )
      }
      if (dead) b.rod(0x6f655d, x, g + H * 0.3, z, x + cos(a) * W * 0.4, g + H * 0.9, z + sin(a) * D * 0.4, 0.04)
    }
  }
}

// Low dressing for empty ground. None of it is solid.
function dressing(m: Landscape, b: Brush, p: Prop, near: boolean) {
  const { w, h, d, seed } = p,
    f = d * 0.5,
    rnd = seeded(seed * 17 + 5)
  const floor = (x: number, z: number) => {
    const q = b.world(x, 0, z)
    return m.ground(q.x, q.z) - p.p.y
  }
  switch (p.kind) {
    case 'heather':
      cushion(b, w, h, d, seed, near, floor, rnd)
      break
    case 'reeds':
      b.place(p.p, 0)
      for (let i = 0; i < 18; i++) {
        const a = i * 2.4 + rnd(),
          q = rnd() * w * 0.5,
          x = cos(a) * q,
          z = sin(a) * q,
          tall = h * (0.55 + rnd() * 0.45),
          bend = 0.12 + rnd() * 0.18
        const c = [0x55603a, 0x46512f, 0x6e7444, 0x5d5a3b][i % 4]
        b.rod(c, x, -0.2, z, x + windX * tall * bend, tall, z + windZ * tall * bend, 0.1, false, 'cone')
        if (i % 4 === 1)
          b.rod(
            0x4e3a2e,
            x + windX * tall * bend * 0.6,
            tall * 0.62,
            z + windZ * tall * bend * 0.6,
            x + windX * tall * bend * 0.8,
            tall * 0.8,
            z + windZ * tall * bend * 0.8,
            0.12,
          )
      }
      break
    case 'cairn': {
      // A heap of field stones raised by hand: a dark core of rubble, a footing ring of the biggest stones sunk
      // into the turf, each course above smaller and drawn in, every stone laid flat and tipped in towards the
      // middle; flat slabs mixed with rounded ones, a cap slab on top and one long stone set on end. Lichen
      // takes the crowns of the stones, and moss the foot on the side out of the wind.
      const g0 = floor(0, 0),
        courses = [
          [8, 0.4, 0.1, 0.34],
          [7, 0.31, 0.32, 0.3],
          [5, 0.21, 0.52, 0.26],
          [3, 0.11, 0.7, 0.22],
        ]
      b.part('dome', darkStone, 0, g0 + h * 0.4 - 0.1, 0, w * 0.84, h * 0.84, d * 0.84, seed)
      courses.forEach(([n, rad, up, size], j) => {
        // From afar the core carries the middle courses.
        if (!near && j % 2) return
        const turn = rnd() * TAU
        for (let i = 0; i < n; i++) {
          const a = turn + (i * TAU) / n + (rnd() - 0.5) * 0.4,
            x = cos(a) * w * rad,
            z = sin(a) * d * rad,
            s = h * size * (0.85 + rnd() * 0.35),
            // The footing stones sit on the ground under each one; the courses rest on the heap.
            y = j ? g0 + h * up : floor(x, z) + s * 0.22,
            c = blend(stones[(i + j * 3 + seed) % 7], 0x2c3036, j ? 0 : 0.15),
            slab = (i + j + seed) % 2 === 0,
            tip = 0.18 + rnd() * 0.12
          // Each stone is tipped down towards the outside, so the heap sheds the rain.
          if (slab) b.part('box', c, x, y, z, s * 1.55, s * 0.5, s * 1.15, a, -tip * 0.8)
          else b.part('dome', c, x, y, z, s * 1.45, s * 0.78, s * 1.15, a, -tip, (rnd() - 0.5) * 0.2)
          if (near && rnd() < 0.4)
            b.part(
              'cylinder',
              lichens[(i + seed) % 3],
              x * 0.92,
              y + s * (slab ? 0.26 : 0.36),
              z * 0.92,
              s * 0.6,
              0.04,
              s * 0.45,
              rnd() * 3,
            )
          if (near && !j && sin(a) * windZ + cos(a) * windX > 0.3)
            b.part('dome', moss, x * 1.1, floor(x * 1.1, z * 1.1) + 0.02, z * 1.1, s * 0.9, 0.12, s * 0.7, a)
        }
      })
      // The cap slab, and a long stone set on end in it.
      b.part('box', stones[(seed + 4) % 7], 0, g0 + h * 0.82, 0, w * 0.34, h * 0.09, d * 0.3, seed, 0.06, -0.05)
      b.part(
        'box',
        blend(stones[(seed + 2) % 7], 0xa7a28f, 0.25),
        w * 0.02,
        g0 + h * 0.93,
        0,
        w * 0.13,
        h * 0.2,
        d * 0.09,
        seed + 0.4,
        0.08,
        0.04,
      )
      b.part('cylinder', lichens[seed % 3], 0, g0 + h * 0.87, 0, w * 0.2, 0.03, d * 0.16, seed)
      break
    }
    case 'fence': {
      let last: V[] | undefined
      for (let z = -f; z <= f + 0.01; z += 2.6) {
        const g = floor(0, z)
        if (rnd() < 0.18) {
          // A post that has gone over lies in the grass.
          b.rod(wood, 0, g + 0.03, z, 0.9, floor(0.9, z + 0.6) + 0.03, z + 0.6, 0.13)
          last = undefined
          continue
        }
        const tall = 1 + rnd() * 0.25,
          lx = (rnd() - 0.5) * 0.6,
          lz = (rnd() - 0.5) * 0.5
        const base = new V(0, g - 0.2, z),
          top = new V(lx, g + tall, z + lz)
        b.rod(rnd() < 0.5 ? wood : 0x5a4a40, base.x, base.y, base.z, top.x, top.y, top.z, 0.13)
        const wires = [top, base.clone().lerp(top, 0.6)]
        if (last)
          for (let k = 0; k < 2; k++) {
            if (rnd() < 0.25) {
              // Snapped: the loose end trails to the ground.
              const end = last[k].clone().lerp(wires[k], 0.5)
              end.y = floor(end.x, end.z) + 0.05
              b.wire(0x2c2a2e, last[k], end, 0.1, 0.035, 3)
            } else b.wire(0x2c2a2e, last[k], wires[k], 0.15 + rnd() * 0.25, 0.035, 4)
          }
        last = wires
      }
      break
    }
    case 'stones':
      // The broken end of a wall, slumped into a spill of fallen stones.
      for (let j = 0; j < 3; j++) {
        const z = -f + j * 0.75,
          g = floor(0, z)
        for (let n = 0; n < 3 - j; n++)
          b.part(
            'orb',
            stones[(n + j * 2 + seed) % 7],
            (rnd() - 0.5) * 0.2,
            g + (n + 0.4) * h * 0.34,
            z,
            w * (1.05 - n * 0.12),
            h * 0.5,
            1.05,
            rnd() * 0.5,
            rnd() * 0.28,
            rnd() * 0.26,
          )
      }
      for (let i = 0; i < 7; i++) {
        const x = (rnd() - 0.5) * w * 2.6,
          z = -f + 1.5 + rnd() * (d - 1.5),
          s = 0.35 + rnd() * 0.35
        b.part(
          'orb',
          stones[(i + seed) % 7],
          x,
          floor(x, z) + s * 0.2,
          z,
          s * 1.5,
          s * 0.8,
          s * 1.2,
          rnd() * 3,
          (rnd() - 0.5) * 0.4,
        )
      }
      break
  }
}
// Runs of stone along a wall, each its own length, breaking at the segment's ends.
function run(total: number, lo: number, hi: number, rnd: () => number) {
  const out: [number, number][] = []
  let at = -total / 2
  while (at < total / 2 - 0.05) {
    let len = lo + (hi - lo) * rnd()
    if (total / 2 - (at + len) < lo * 0.7) len = total / 2 - at
    out.push([at + len / 2, len])
    at += len
  }
  return out
}

// A dry-stone dyke: a dark rubble heart laid up in rough courses of flat, chipped stones, each its own
// length and height, the joints breaking from course to course, the faces drawn in a little with each
// course, then capped with overlapping slabs, a few set on edge, and a little moss on them.
function dyke(m: Landscape, b: Brush, p: Prop, rnd: () => number) {
  const { w, h, d } = p
  b.box(darkStone, 0, h * 0.29, 0, w * 0.55, h * 1.0, d)
  const rows = [0.27, 0.26, 0.24, 0.22],
    thick = [1.08, 1, 0.92, 0.84],
    lichen = blend(stones[p.seed % 7], 0xa7a28f, 0.3)
  const ground = (z: number) => {
    const q = b.world(0, 0, z)
    return m.ground(q.x, q.z) - p.p.y
  }
  for (let n = 0; n < rows.length; n++) {
    let lift = 0
    for (let k = 0; k < n; k++) lift += rows[k] * h
    // Courses break their joints in different places, so none runs down through the wall.
    for (const [z, len] of run(d, 0.38, 0.95, rnd)) {
      const hh = rows[n] * h * (0.72 + 0.5 * rnd()),
        tt = w * thick[n] * (0.84 + 0.26 * rnd()),
        pale = rnd() < 0.2
      const c = blend(blend(stones[Math.floor(rnd() * 7)], 0x2c3036, n ? 0.08 : 0.3), lichen, pale ? 0.45 : 0)
      const x = (rnd() - 0.5) * w * 0.16,
        y = ground(z) + lift * 0.96 + hh * 0.5 - 0.03
      if (rnd() < 0.2) {
        // A chipped block, its broken face turned out.
        const turn = (rnd() - 0.5) * 0.5 + (rnd() < 0.5 ? 0 : PI)
        b.part('wedge', c, x, y, z, tt * 0.9, hh * 1.05, len * 0.95, turn, 0, (rnd() - 0.5) * 0.2)
      } else {
        const lean = [(rnd() - 0.5) * 0.24, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.12]
        b.part('box', c, x, y, z, tt, hh, len * 1.04, lean[0], lean[1], lean[2])
      }
    }
  }
  // The coping: slabs laid overlapping, with the odd one on edge.
  const top = rows.reduce((a, b) => a + b) * h * 0.96
  for (const [z, len] of run(d, 0.42, 0.8, rnd)) {
    const up = rnd() < 0.2,
      c = blend(stones[Math.floor(rnd() * 7)], 0x9a9684, 0.2 + 0.2 * rnd())
    const hh = up ? h * (0.24 + 0.08 * rnd()) : h * (0.1 + 0.07 * rnd()),
      tt = up ? w * (0.3 + 0.1 * rnd()) : w * (0.78 + 0.2 * rnd())
    const y = ground(z) + top + hh * 0.5 - 0.02 + (rnd() - 0.5) * 0.04
    const lean = [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.16]
    b.part('box', c, (rnd() - 0.5) * 0.12, y, z, tt, hh, len * (up ? 0.55 : 1.12), lean[0], lean[1], lean[2])
    if (rnd() < 0.3) {
      const moss = blend(0x56653c, 0x6e794e, rnd()),
        dz = (rnd() - 0.5) * len * 0.3
      b.part('ico', moss, (rnd() - 0.5) * 0.2, y + hh * 0.5, z + dz, tt * 0.5, 0.09, len * 0.45, rnd() * 3)
    }
  }
}

// The machines' frame: two leaning pylons under a heavy lintel, braced out to the ground. Each pylon stands on a
// footing, its faces panelled and vented, a lit strip down the front; the shoulders carry a lamp and bolts, the
// lintel ribs and a lit keystone. The exit gate has a threshold plate; the island's gantry carries cables and a
// rusted box. Its outline and the solids in map.ts are unchanged.
function frame(b: Brush, p: Prop) {
  const { kind, w, h, d } = p,
    r = w * 0.5,
    gate = kind === 'gate',
    lamp = gate ? mint : hot,
    tall = h * 1.35,
    lean = 0.12,
    ux = sin(lean),
    uy = cos(lean)
  for (const k of sides) {
    const cx = k * r,
      cy = h * 0.4
    // A point on the pylon's axis, `s` of the way up its length and `o` out from it (positive away from the gap).
    const at = (s: number, o = 0): [number, number] => [
      cx + k * ux * tall * (s - 0.5) + k * uy * o,
      cy + uy * tall * (s - 0.5) - ux * o,
    ]
    b.box(iron, cx, cy, 0, 1.61, tall, d, 0, -k * lean)
    // The footing, sunk into the ground, and a skirt of plates round it.
    b.box(ink, cx + k * 0.05, 0.12, 0, 2.15, 0.9, d * 1.14)
    b.box(steel, cx + k * 0.05, 0.6, 0, 2.05, 0.12, d * 1.08)
    // Panels on both faces, three high, and a column of vents on the outer face.
    for (const z of sides)
      for (let j = 0; j < 3; j++) {
        const [x, y] = at(0.34 + j * 0.21)
        b.box(0x2b3846, x, y, z * d * 0.5, 1.2, tall * 0.18, 0.06, 0, -k * lean)
        const [bx, by] = at(0.34 + j * 0.21 + 0.09)
        for (const o of [-0.5, 0.5])
          b.part('cylinder', steel, bx + o * uy, by - k * o * ux, z * (d * 0.5 + 0.04), 0.09, 0.04, 0.09, 0, 0, PI / 2)
      }
    for (let j = 0; j < 5; j++) {
      const [x, y] = at(0.3 + j * 0.08, 0.8)
      b.box(ink, x, y, 0, 0.06, 0.12, d * 0.6, 0, -k * lean)
    }
    b.light(lamp, k * (r - 0.69), h * 0.68, d * 0.513, 0.19, h * 0.62, 0.11, 0, -k * lean)
    b.light(lamp, k * (r - 0.69), h * 0.68, -d * 0.513, 0.19, h * 0.62, 0.11, 0, -k * lean)
    // The shoulder, with a lamp under its outer end.
    b.box(steel, k * (r + 0.44), h * 0.83, 0, 2.2, h * 0.34, d * 1.13, 0, -k * 0.2)
    b.box(ink, k * (r + 1.3), h * 0.83 - h * 0.12, 0, 0.5, 0.3, d * 0.5, 0, -k * 0.2)
    b.light(lamp, k * (r + 1.32), h * 0.83 - h * 0.12 - 0.17, 0, 0.3, 0.06, d * 0.3, 0, -k * 0.2)
    for (const z of sides)
      b.part('cylinder', iron, k * (r + 0.6), h * 0.9, z * d * 0.57, 0.16, 0.06, 0.16, 0, 0, PI / 2)
    // The brace: a rusted strut out to a block on the ground, collared where it leaves the pylon.
    const top = new V(k * r * 1.02, h * 0.6, 0),
      foot = new V(k * r * 1.37, -0.53, 0)
    b.rod(rust, top.x, top.y, 0, foot.x, foot.y, 0, 1)
    const collar = top.clone().lerp(foot, 0.12)
    b.rod(iron, collar.x, collar.y, 0, top.x + (foot.x - top.x) * 0.2, top.y + (foot.y - top.y) * 0.2, 0, 1.18)
    b.box(ink, foot.x + k * 0.15, 0.05, 0, 1.4, 0.8, 1.5)
    b.rod(
      0x7e4637,
      top.x + (foot.x - top.x) * 0.5,
      top.y + (foot.y - top.y) * 0.5,
      0,
      top.x + (foot.x - top.x) * 0.55,
      top.y + (foot.y - top.y) * 0.55,
      0,
      1.08,
    )
    // A cable runs down the back of the pylon from the lintel.
    b.wire(ink, new V(k * (r - 0.4), h - 0.6, -d * 0.56), new V(k * (r + 0.7), 0.2, -d * 0.62), 0.4, 0.14, 6)
  }
  // The lintel: ribbed, trimmed along both faces, with a lit keystone over the middle.
  b.box(iron, 0, h, 0, w * 1.26, 1.48, d * 1.1)
  for (const z of sides) b.box(steel, 0, h - 0.62, z * d * 0.56, w * 1.2, 0.22, 0.08)
  const ribs = Math.round(w * 0.6)
  for (let j = 0; j <= ribs; j++) b.box(ink, (j / ribs - 0.5) * w * 1.1, h + 0.76, 0, 0.18, 0.1, d * 1.04)
  b.light(lamp, 0, h - 0.76, 0, w * 0.85, 0.21, d * 1.12)
  b.box(steel, 0, h + 0.1, 0, 1.4, 1.3, d * 1.16)
  b.light(lamp, 0, h + 0.1, 0, 0.5, 0.5, d * 1.18, 0, PI / 4)
  b.box(iron, 0, h + 0.1, 0, 0.32, 0.32, d * 1.2, 0, PI / 4)
  if (kind === 'gantry') {
    b.wire(ink, new V(-r, h, 1), new V(r, h, 1), h * 0.31, 0.15)
    // A ladder up its front to the top of the lintel (map.ts), held off the leg by three arms.
    ladder(b, r, d * 0.5 + 0.35, -0.5, h + 0.74)
    for (const y of [h * 0.3, h * 0.55, h * 0.95])
      for (const k of sides) b.rod(iron, r + k * 0.3, y, d * 0.5 - 0.3, r + k * 0.3, y, d * 0.5 + 0.35, 0.08)
    b.wire(ink, new V(-r, h, -1), new V(r, h, -1), h * 0.23, 0.16)
    b.box(rust, r * 0.35, h + 0.52, -0.36, w * 0.42, 2.4, d)
    b.box(0x7e4637, r * 0.35, h + 1.74, -0.36, w * 0.44, 0.12, d * 1.04)
    for (let j = 0; j < 4; j++)
      b.box(0x8a4a38, r * 0.35 + (j - 1.5) * w * 0.1, h + 0.52, -0.36 + d * 0.51, 0.1, 2.2, 0.06)
  } else {
    // The threshold: a plate with steel edges, lit strips, and the doors' track along its middle.
    // It runs down into the ground, so on a slope its edge meets the turf instead of standing off it.
    b.box(iron, 0, -0.6, 0, w, 1.28, d * 2.3)
    for (const z of sides) b.box(steel, 0, 0.05, z * d * 1.12, w * 1.01, 0.1, 0.16)
    for (let j = -2; j < 3; j++) b.light(mint, 0, 0.06, j * d * 0.38, w * 0.64, 0.04, 0.08)
    for (const x of sides) b.box(ink, x * w * 0.44, 0.05, 0, 0.5, 0.04, d * 2)
  }
}

// A post-and-rail fence: split posts driven into the turf, damp and dark at the foot, their tops cut to shed the
// rain; two rails let through each post and pegged, every length its own board, silvered by the weather, with
// moss along their tops. Here and there a rail has split along its grain or dropped its far end into the grass.
// Its outline is the solid in map.ts: the posts and the rails stand inside it.
function railFence(m: Landscape, b: Brush, p: Prop, rnd: () => number, near: boolean) {
  const { d, seed } = p,
    f = d * 0.5
  const ground = (z: number) => {
    const q = b.world(0, 0, z)
    return m.ground(q.x, q.z) - p.p.y
  }
  const top = 1.165
  // The last panel of a run ends on a post of its own; any other is carried by the next panel's first.
  const end = b.world(0, 0, f).clone()
  const last = !m.props.some(
    (o) =>
      o !== p &&
      o.kind === 'rail' &&
      Math.hypot(o.p.x - Math.sin(o.yaw) * o.d * 0.5 - end.x, o.p.z - Math.cos(o.yaw) * o.d * 0.5 - end.z) < 0.8,
  )
  const posts = last ? [-f, 0, f - 0.1] : [-f, 0]
  for (const z of posts) {
    const lean = (rnd() - 0.5) * 0.1,
      foot = min(-0.39, ground(z) - 0.3),
      mid = (top + foot) / 2,
      c = blend(wood, 0x7a7469, rnd() * 0.35)
    b.box(c, 0, mid, z, 0.17, top - foot, 0.2, 0, lean)
    // Where the top of the post sits once it leans.
    const tx = -sin(lean) * (top - mid)
    b.part('wedge', blend(c, 0x8c8578, 0.3), tx, top + 0.035, z, 0.17, 0.07, 0.2, 0, lean)
    b.box(oldBark, 0, max(foot, ground(z)) + 0.1, z, 0.185, 0.26, 0.215, 0, lean)
    if (!near) continue
    if (rnd() < 0.6)
      b.part(
        'ico',
        lichens[Math.floor(rnd() * 3)],
        (rnd() < 0.5 ? -1 : 1) * 0.085,
        0.55 + rnd() * 0.3,
        z,
        0.03,
        0.16,
        0.13,
        0,
        0,
        0,
      )
  }
  // Each rail is two boards, one from the end post to the middle one and one on to the next panel's post.
  const dropped = seed % 3 === 0,
    split = seed % 3 === 1
  for (const [y, upper] of [
    [0.39, false],
    [0.87, true],
  ] as [number, boolean][])
    for (const k of sides) {
      const zc = k < 0 ? -f / 2 : f / 2,
        len = f + 0.12,
        c = blend(board, 0x9a958a, 0.15 + rnd() * 0.4),
        tall = 0.14 + rnd() * 0.04,
        sag = (rnd() - 0.5) * 0.03
      const end = ground(f - 0.25) + 0.07
      if (dropped && !upper && k > 0 && end < y - 0.2) {
        // Let go of the far post: the end rests in the grass, still pegged at the middle.
        const dy = end - y,
          run = f - 0.25
        b.box(c, 0, (y + end) / 2, run / 2, 0.13, tall, Math.hypot(run, dy) + 0.1, 0, 0.05, -Math.atan2(dy, run))
        continue
      }
      if (split && upper && k < 0) {
        // Split along its grain: the lower half has sprung away from the upper.
        b.box(c, 0, y + 0.045, zc, 0.13, tall * 0.48, len, 0, 0, sag)
        b.box(blend(c, oldBark, 0.2), 0.01, y - 0.06, zc, 0.12, tall * 0.42, len * 0.96, 0, 0.04, sag + 0.03)
      } else b.box(c, 0, y, zc, 0.13, tall, len, 0, 0, sag)
      if (near && upper && rnd() < 0.7)
        b.part(
          'ico',
          blend(moss, 0x6e794e, rnd()),
          0,
          y + tall * 0.5 + 0.01,
          zc + (rnd() - 0.5) * f * 0.6,
          0.11,
          0.05,
          0.5 + rnd() * 0.6,
          0,
        )
    }
  // The pegs through the posts, their heads standing proud on both faces.
  if (near)
    for (const z of posts)
      for (const y of [0.39, 0.87]) b.part('cylinder', oldBark, 0, y, z, 0.05, 0.25, 0.05, 0, PI / 2)
}

export function ruins(m: Landscape, p: Prop, b: Brush, near = true) {
  const { kind, w, h, d, seed } = p,
    rnd = seeded(seed * 129 + 50),
    r = w * 0.5,
    f = d * 0.5
  b.place(p.p, p.yaw)
  switch (kind) {
    case 'cottage':
    case 'gutted':
      return cottage(m, b, p, near)
    case 'belfry':
      return belfry(m, b, p, near)
    case 'dyke':
      return dyke(m, b, p, rnd)
    case 'rail':
      return railFence(m, b, p, rnd, near)
    case 'cart':
      return cart(m, b, p, near)
    case 'well':
      return well(m, b, p, near)
    case 'pump':
      return cutter(b, p)
    case 'pipe': {
      // A main laid on saddles: flanged joints bolted round, a strap over it between them, and a cable riding in
      // brackets along its crown.
      const y = h * 0.42
      b.rod(steel, 0, y, -f, 0, y, f, w)
      b.rod(ink, 0, h * 0.81, -f, 0, h * 0.81, f, w * 0.32)
      for (let j = -f; j < f; j += 3.5) {
        b.rod(rust, 0, y, j, 0, y, j + 0.29, w * 1.2)
        for (const dz of [-0.05, 0.34]) b.rod(0x7e4637, 0, y, j + dz, 0, y, j + dz + 0.04, w * 1.24)
        for (let k = 0; k < 6; k++) {
          const a = (k * TAU) / 6 + 0.3
          b.part('cylinder', iron, cos(a) * w * 0.57, y + sin(a) * w * 0.57, j + 0.145, 0.07, 0.36, 0.07, 0, 0, PI / 2)
        }
        // The saddle: a footing, a cradle under the pipe, and a strap over it.
        b.box(ink, 0, 0.02, j, w * 1.6, 0.36, 0.6)
        b.box(iron, 0, h * 0.12, j, w * 1.45, h * 0.65, 0.33)
        if (j + 1.8 > f) continue
        b.part('arc', iron, 0, y, j + 1.2, w * 1.22, w * 1.22, 1.6)
        // A clip holding the cable down.
        b.box(iron, 0, h * 0.81 + 0.02, j + 1.75, w * 0.38, w * 0.34, 0.1)
      }
      break
    }
    case 'gouge':
      return peatBank(m, b, p)
    case 'skerry':
      // Sea stacks are built into the field's tiles (crags.ts).
      return
    case 'rock':
    case 'slab':
      // The field renders rock geometry against the terrain.
      return
    case 'heather':
    case 'reeds':
    case 'cairn':
    case 'fence':
    case 'stones':
      return dressing(m, b, p, near)
    case 'crash':
      // The island draws its wrecks with its relics (relics.ts); the moor's are drawn here.
      if (m.area === 2) return
      return wreck(m, p, b, near)
    case 'stake':
    case 'turf':
    case 'bones':
    case 'boat':
    case 'hulk':
      return moorland(m, b, p, near)
    case 'jetty':
    case 'trawler':
    case 'tomb':
    case 'menhir':
    case 'hold':
    case 'dummy':
    case 'cave':
    case 'ringfort':
    case 'garden':
    case 'leviathan':
      return places(m, b, p, near)
    case 'lookout':
      return lookout(b, p)
    case 'gantry':
    case 'gate':
      return frame(b, p)
  }
}
