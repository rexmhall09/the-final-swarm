import type { Landscape, Prop } from '../ui/map'
import { Euler } from 'three'
import { Brush, amber, blend, bone, ink, iron, mint, rust, sides, steel } from '../render/paint'
import { PI, V, abs, cos, min, seeded, sin } from '../game/math'

// What fell on the island's low land. A transport that came in too low and too fast, slid, and split open
// along its belly: the nose and the tail still hold their skin, between them it is a trough with its frames
// standing bare. The paint has gone to primer where the weather finds it, a stripe or two of the livery left, and
// cable and cells spill from the open belly. The box the map collides with is the hull's own.

const chalk = 0xbfb8a0,
  primer = 0x93806e,
  soot = 0x2a2829,
  cell = 0x2a5a63,
  cable = 0x221e2a
const liveries = [chalk, 0x768389, 0x9a5f4a]

function floor(m: Landscape, b: Brush, p: Prop, x: number, z: number) {
  const q = b.world(x, 0, z)
  return m.ground(q.x, q.z) - p.p.y
}
// A plate of skin: livery paint worn to primer in patches, a stripe of the old colour, rust along an edge,
// a row of rivets.
function skin(
  b: Brush,
  rnd: () => number,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  yaw: number,
  roll: number,
  pitch: number,
  near: boolean,
) {
  b.box(c, x, y, z, w, h, d, yaw, roll, pitch)
  if (!near) return
  // The wear lies on the plate's broad face, whichever way the plate stands.
  const side = w < h,
    out = side ? (x < 0 ? -1 : 1) : 1,
    on = (u: number, v: number, q: number) => {
      const o = new V(u, v, q).applyEuler(new Euler(pitch, -yaw, roll, 'YXZ'))
      return [x + o.x, y + o.y, z + o.z] as const
    }
  const worn = 0.4 + rnd() * 0.4,
    slip = (rnd() - 0.5) * d * 0.4,
    turn = rnd() * 2
  if (side)
    b.part('ico', blend(c, primer, 0.8), ...on(out * w * 0.5, 0, slip), 0.03, h * worn, d * 0.3, yaw, roll, pitch)
  else b.part('ico', blend(c, primer, 0.8), ...on(0, h * 0.5, slip), w * worn, 0.03, d * 0.3, yaw + turn, roll, pitch)
  if (rnd() < 0.5) {
    if (side) b.box(rust, ...on(out * w * 0.5, -h * 0.42, 0), 0.025, 0.12, d * 0.96, yaw, roll, pitch)
    else b.box(rust, ...on(0, h * 0.5, -d * 0.4), w * 0.96, 0.025, 0.16, yaw, roll, pitch)
  }
}

// A colour near the livery, never quite the same twice.
function i2(c: number, rnd: () => number) {
  const t = rnd()
  return t < 0.18 ? primer : t < 0.32 ? blend(c, rust, 0.4) : blend(c, bone, t * 0.25)
}
// Which side of the hull (+1 or -1 on its own x axis) looks towards the route.
function facing(m: Landscape, p: Prop, b: Brush) {
  const r = m.route(p.p.x, p.p.z),
    o = b.world(0, 0, 0),
    a = b.world(1, 0, 0)
  return (r.x - o.x) * (a.x - o.x) + (r.z - o.z) * (a.z - o.z) >= 0 ? 1 : -1
}
export function wreck(m: Landscape, p: Prop, b: Brush, near: boolean) {
  const { w, h, d, seed } = p,
    rx = w * 0.5,
    ry = h * 0.5,
    f = d * 0.5,
    rnd = seeded(seed * 7 + 13),
    enamel = liveries[seed % 3],
    stripe = seed % 2 ? rust : 0x2f4a5c,
    cy = h * 0.42,
    // The side that took the impact is open, and it is the side the route passes: the standing wall is behind.
    open = facing(m, p, b),
    nose = d * 0.26,
    tail = d * 0.28
  const mid0 = -f + nose,
    mid1 = f - tail,
    midLen = mid1 - mid0
  // -- The hull's own mass, kept inside the collision box: a dark keel and floor under everything.
  b.part('ico', iron, 0, cy - ry * 0.55, 0, w * 0.96, h * 0.62, d * 0.98, 0.02, 0, 0.02)
  b.box(iron, 0, cy - ry * 0.4, (mid0 + mid1) * 0.5, w * 0.78, 0.2, midLen, 0, 0, 0.03)
  // -- Nose: a blunt cone of skin, closed at the split by its own bulkhead, with seams round it, its canopy of dark
  // glass in a frame, a chin crumpled and scorched where it struck, and the livery bands wrapped round its root.
  const H = nose * 1.15,
    base = -f + nose * 0.6 + H * 0.5
  b.part('dome', enamel, 0, cy, -f + nose * 0.6, w * 0.96, H, h * 0.94, 0, 0, -PI / 2)
  for (const u of [0.42, 0.72]) {
    const r = Math.sqrt(1 - u * u) * 1.012
    b.part('cylinder', blend(enamel, soot, 0.45), 0, cy, base - u * H, w * 0.96 * r, 0.07, h * 0.94 * r, 0, 0, PI / 2)
  }
  b.part(
    'ico',
    blend(enamel, soot, 0.55),
    0,
    cy - ry * 0.62,
    -f + nose * 0.38,
    w * 0.62,
    h * 0.3,
    nose * 0.62,
    0,
    0,
    0.22,
  )
  b.part('ico', 0x1a2a39, 0, cy + ry * 0.62, -f + nose * 0.62, w * 0.44, h * 0.32, nose * 0.62, 0, 0, 0.3)
  for (const k of [-1, 0, 1])
    b.box(
      blend(enamel, primer, 0.35),
      k * w * 0.1,
      cy + ry * 0.71 - abs(k) * ry * 0.06,
      -f + nose * 0.62,
      0.14,
      0.1,
      nose * 0.6,
      0,
      0,
      0.3,
    )
  b.box(0x0b1219, 0, cy + ry * 0.55, -f + nose * 0.34, w * 0.5, 0.04, 0.05, 0, 0.5)
  b.part(
    'wedge',
    blend(enamel, primer, 0.5),
    0,
    cy + ry * 0.92,
    -f + nose * 0.75,
    w * 0.8,
    0.5,
    nose * 0.6,
    0,
    0,
    -0.18,
  )
  for (let i = 0; i < 3; i++)
    b.part(
      'cylinder',
      i % 2 ? stripe : blend(enamel, bone, 0.3),
      0,
      cy,
      base - 0.2 - i * 0.34,
      w * 0.975,
      0.26,
      h * 0.955,
      0,
      0,
      PI / 2,
    )
  // -- Tail: a tapering barrel, a fin, two engine pods, one of them torn half off.
  b.part('taper', blend(enamel, primer, 0.25), 0, cy, f - tail * 0.5, w * 0.92, tail * 1.1, h * 0.9, 0, 0, PI / 2)
  b.part('cylinder', stripe, 0, cy, f - tail * 1.05 + 0.3, w * 0.93, 0.36, h * 0.91, 0, 0, PI / 2)
  b.part('cylinder', blend(enamel, soot, 0.45), 0, cy, f - tail * 0.62, w * 0.86, 0.07, h * 0.84, 0, 0, PI / 2)
  b.part('wedge', stripe, 0, cy + ry * 1.25, f - tail * 0.35, 0.36, h * 1.05, tail * 0.8, 0, 0, 0.06)
  b.part('wedge', enamel, 0, cy + ry * 1.15, f - tail * 0.3, 0.32, h * 0.92, tail * 0.7, 0, 0.1, 0.06)
  b.box(primer, 0, cy + ry * 1.9, f - tail * 0.02, 0.3, 0.4, 0.8, 0, 0.1)
  for (const k of sides) {
    const torn = k === open
    b.part(
      'cylinder',
      torn ? iron : steel,
      k * rx * (torn ? 0.8 : 0.55),
      cy - ry * 0.25,
      f - tail * 0.35,
      rx * 0.5,
      tail * 0.7,
      rx * 0.5,
      0,
      torn ? k * 0.15 : 0,
      PI / 2 + (torn ? 0.1 : 0),
    )
    b.part(
      'ring',
      rust,
      k * rx * (torn ? 0.8 : 0.55),
      cy - ry * 0.25,
      f - tail * 0.02,
      rx * 0.74,
      rx * 0.74,
      rx * 0.5,
      0,
      0,
      0,
    )
    b.part(
      'cylinder',
      ink,
      k * rx * (torn ? 0.8 : 0.55),
      cy - ry * 0.25,
      f - tail * 0.04,
      rx * 0.5,
      0.2,
      rx * 0.5,
      0,
      0,
      PI / 2,
    )
    if (torn) b.rod(cable, k * rx * 0.7, cy - ry * 0.1, f - tail * 0.6, k * rx * 1.4, 0.2, f - tail * 0.2, 0.14)
  }
  // -- The open belly: frames standing bare, the roof plate hanging, the walls peeled out.
  const frames = near ? Math.max(3, Math.round(midLen / 2.7)) : 3
  for (let i = 0; i < frames; i++) {
    const z = mid0 + ((i + 0.5) * midLen) / frames
    const reach = i % 3 === 0 ? 0.98 : 0.62 + rnd() * 0.12
    const steps = 6
    for (const k of sides) {
      const top = k === open ? reach * 0.45 : reach + 0.05
      let prev: V | undefined
      for (let s = 0; s <= steps; s++) {
        const t = (s / steps) * top * (PI / 2 + 0.2),
          pt = new V(k * cos(t) * rx * 0.97, cy + sin(t) * ry * 1.02, z)
        if (prev) b.rod(i % 2 ? iron : steel, prev.x, prev.y, prev.z, pt.x, pt.y, pt.z, 0.17)
        prev = pt
      }
      if (k === open && prev)
        b.rod(
          steel,
          prev.x,
          prev.y,
          prev.z,
          prev.x + k * (0.6 + rnd() * 0.6),
          prev.y - 0.5 - rnd() * 0.6,
          prev.z + (rnd() - 0.5) * 0.4,
          0.15,
        )
    }
    // A stringer along the frames' feet.
    if (i < frames - 1)
      for (const k of sides) b.rod(iron, k * rx * 0.97, cy + 0.1, z, k * rx * 0.97, cy + 0.1, z + midLen / frames, 0.14)
  }
  // Wall plates: the standing side to the roofline; the open side low and peeled outward.
  let z = mid0 + 0.4
  while (z < mid1 - 0.6) {
    const len = min(mid1 - z, 2.0 + rnd() * 1.3),
      c = z + len * 0.5
    const k = -open
    const full = 0.8 + rnd() * 0.25
    if (rnd() < 0.78) {
      skin(
        b,
        rnd,
        i2(enamel, rnd),
        k * rx * 0.94,
        cy + ry * (full * 0.5 - 0.1),
        c,
        0.2,
        ry * full * 1.2,
        len - 0.08,
        0,
        k * 0.08,
        0,
        near,
      )
      if (rnd() < 0.5)
        b.box(
          stripe,
          k * (rx * 0.94 + 0.11) - k * 0.08 * ry * (0.4 - full * 0.5),
          cy + ry * 0.3,
          c,
          0.05,
          0.3,
          len - 0.2,
          0,
          k * 0.08,
        )
      // The top edge torn into teeth, a scorch across one plate, a row of rivets along its foot.
      for (let t = 0; t < 3; t++)
        b.part(
          'wedge',
          blend(enamel, primer, 0.3),
          k * rx * 0.94,
          cy + ry * (full * 1.1 - 0.1) + 0.1,
          c - len * 0.35 + t * len * 0.35,
          0.2,
          0.5 + rnd() * 0.5,
          0.5,
          0,
          k * 0.08,
          rnd() * 3,
        )
      // soot scorched in a band under the torn top edge, where the fire licked over it
      if (near && rnd() < 0.5) {
        // it follows the plate's lean, so it lies on its face
        const sy = cy + ry * (full * 1.1 - 0.1) - 0.3 - rnd() * 0.15,
          lean = sy - (cy + ry * (full * 0.5 - 0.1))
        b.box(soot, k * (rx * 0.94 + 0.11) - k * 0.08 * lean, sy, c, 0.03, 0.16 + rnd() * 0.12, len - 0.1, 0, k * 0.08)
      }
    }
    // The open side: a low stub of wall and a flap bent out over the grass, still joined at its foot.
    if (rnd() < 0.85) {
      const low = 0.25 + rnd() * 0.3
      skin(
        b,
        rnd,
        i2(enamel, rnd),
        open * rx * 0.97,
        cy + ry * (low * 0.5 - 0.4),
        c,
        0.2,
        ry * low,
        len - 0.1,
        0,
        open * 0.1,
        0,
        near,
      )
      if (rnd() < 0.7) {
        // hinged on the stub's top edge and hanging out from it to the grass
        const paint = i2(enamel, rnd),
          wide = 1.2 + rnd() * 1.1,
          bent = 1.0 + rnd() * 0.5
        skin(
          b,
          rnd,
          paint,
          open * (rx * 0.97 + sin(bent) * wide * 0.5),
          cy - ry * 0.2 - cos(bent) * wide * 0.5,
          c + (rnd() - 0.5) * 0.5,
          0.18,
          wide,
          len * 0.9,
          0,
          open * bent,
          0,
          near,
        )
      }
    }
    z += len
  }
  // The roof plate: a long curved piece that has slipped in from the standing wall and hangs there, torn.
  b.box(
    blend(enamel, primer, 0.2),
    -open * rx * 0.55,
    cy + ry * 0.95,
    (mid0 + mid1) * 0.5 - midLen * 0.1,
    rx * 1.0,
    0.18,
    midLen * 0.62,
    0,
    -open * 0.3,
    0.03,
  )
  b.box(
    stripe,
    -open * rx * 0.55,
    cy + ry * 0.95 + 0.1,
    (mid0 + mid1) * 0.5 - midLen * 0.1,
    0.18,
    0.04,
    midLen * 0.6,
    0,
    -open * 0.3,
    0.03,
  )
  // -- Inside: a bulkhead with its round hatch, a rack of cells still glowing, spilled cable.
  b.box(iron, 0, cy + ry * 0.1, mid0 + 0.3, w * 0.86, h * 0.8, 0.25)
  b.part('ring', steel, 0, cy + ry * 0.05, mid0 + 0.46, rx * 1.2, rx * 1.2, 0.8)
  b.light(mint, 0, cy + ry * 0.05, mid0 + 0.4, rx * 0.55, 0.14, 0.1)
  for (let i = 0; i < 3; i++) {
    const zz = mid0 + 2.2 + i * min(2.2, midLen * 0.24)
    if (zz > mid1 - 1) break
    b.box(ink, -open * rx * 0.45, cy - ry * 0.12, zz, rx * 0.55, ry * 0.8, 1.2, 0.1 * i, 0, 0)
    for (let q = 0; q < 3; q++)
      b.part('cylinder', cell, -open * rx * (0.3 + q * 0.17), cy + ry * 0.2, zz, 0.2, 0.6, 0.2)
    b.light(amber, -open * rx * 0.45, cy + ry * 0.2, zz + 0.61, 0.3, 0.05, 0.05)
  }
  for (let i = 0; i < 3; i++) {
    const zz = mid0 + 1.5 + rnd() * (midLen - 3)
    b.wire(
      i % 2 ? cable : 0x2a4d5c,
      new V((rnd() - 0.5) * rx, cy + ry * 0.7, zz),
      new V(open * (rx * 1.4 + rnd() * 1.5), 0.2, zz + (rnd() - 0.5) * 2),
      1.0 + rnd(),
      0.09,
      7,
    )
  }
  if (near) {
    // A landing leg, bent out and planted, its foot sunk in the turf.
    const lx = open * (rx + 1.2),
      ly = floor(m, b, p, lx + open * 1.4, mid1 - 1)
    b.rod(steel, open * rx * 0.8, cy - ry * 0.4, mid1 - 1, lx, ly + 0.5, mid1 - 0.8, 0.2)
    b.rod(iron, lx, ly + 0.5, mid1 - 0.8, lx + open * 1.4, ly + 0.08, mid1 - 1, 0.17)
    b.part('cylinder', rust, lx + open * 1.4, ly + 0.05, mid1 - 1, 0.7, 0.12, 0.7)
  }
}
// Where a fallen mast was sheared from its footing: the concrete block it stood on, anchor bolts bent over,
// rebar ends, and the stays it was hung from, frayed and trailing.
export function mastFoot(b: Brush, p: Prop) {
  const f = p.d * 0.5,
    rnd = seeded(p.seed * 19 + 3)
  b.box(0x6d6f6c, 0, -0.1, -f - 2.4, 4.4, 1.2, 4.4, 0.1, 0.05, 0.05)
  b.box(0x58595a, 0.3, 0.55, -f - 2.7, 3.2, 0.4, 3.0, 0.3, -0.1, 0.08)
  for (const x of sides)
    for (const z of sides) {
      b.rod(
        steel,
        x * 1.4,
        0.2,
        -f - 2.4 + z * 1.4,
        x * 1.4 + (rnd() - 0.5) * 0.6,
        1.2 + rnd() * 0.4,
        -f - 2.4 + z * 1.4 + (rnd() - 0.5) * 0.6,
        0.1,
      )
      b.part('cylinder', 0x8a949a, x * 1.4, 0.2, -f - 2.4 + z * 1.4, 0.34, 0.1, 0.34)
    }
  for (let i = 0; i < 5; i++)
    b.rod(
      i % 2 ? rust : iron,
      -1.2 + i * 0.6,
      0.5,
      -f - 1.0,
      -1.2 + i * 0.6 + (rnd() - 0.5) * 0.5,
      0.6 + rnd() * 0.5,
      -f - 0.2 + rnd() * 0.6,
      0.045,
    )
  for (const k of sides)
    b.wire(cable, new V(k * 1.2, 1.0, -f + 4), new V(k * (3.4 + rnd()), 0.1, -f - 4 - rnd() * 3), 0.4, 0.09, 8)
}
