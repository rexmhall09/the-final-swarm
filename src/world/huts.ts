import type { Landscape, Prop } from '../ui/map'
import { Brush, blend, bone, ink, iron, rust, sides, steel } from '../render/paint'
import { PI, V, abs, cos, hash, max, min, seeded, sin, TAU } from '../game/math'

// The stone huts, steps and gateways of the island's rock. These are far older than the village below and
// built the other way: no mortar and no squared stone, just whatever the hill gave, laid dry in rough
// courses that lean in until a last slab closes the roof (a beehive hut), then roofed again in turf. The
// weather has had them since: the seaward side has slumped, stones lie fanned out where it fell, orange and
// grey lichen has taken the faces. And something has moved in: a torn plate off a wrecked machine lashed
// over the worst of the roof, a stovepipe through the turf, a stay-wire to an aerial, and cable, glass and
// enamel dragged out across the doorstep.

const rocks = [0x8f8c7a, 0x7d7a6c, 0x6f7270, 0x66696a, 0x9a9788, 0x817f72, 0x85766a, 0x727a6a, 0x5c5b57]
const lichens = [0xb89a56, 0xa8a46a, 0x8d9a62, 0xc2a36a, 0x9aa27e]
const turf = [0x5f6e3e, 0x6c7a45, 0x56653a, 0x7a8048]
const enamels = [0xc9c2a6, 0x6e8087, 0xb28049, 0x9c4e3f]
const hide = 0x343c40

// The hillside is not level under these buildings. Every piece that stands on the ground is set on the lowest
// ground under its footprint, so none hangs over a slope, and a piece the slope has already buried is left alone.
// Heights here are relative to the prop's base, the ground under its centre.
// The lowest ground under a footprint of half sizes hw and hd, centred on (x, z) and turned by the piece's yaw,
// taking its nine points (corners, edge middles and the middle). b.world takes each point from the piece's frame
// to the prop's frame and then the world; a single point when both half sizes are zero.
function low(m: Landscape, p: Prop, b: Brush, x: number, z: number, hw: number, hd: number, yaw = 0) {
  const c = cos(yaw),
    s = sin(yaw)
  let g = Infinity
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const fx = i * hw,
        fz = j * hd,
        q = b.world(x + fx * c - fz * s, 0, z + fx * s + fz * c)
      g = min(g, m.ground(q.x, q.z))
    }
  return g - p.p.y
}
// How far the rim of a piece drops when it leans by roll and pitch: its half size times the sine of the lean.
function lean(half: number, roll: number, pitch: number) {
  return half * (abs(sin(roll)) + abs(sin(pitch)))
}
// A stone standing on the ground: its top stays where it was drawn, and its underside is carried down until it is
// under the ground at every corner, so no corner hangs over the slope. A box leaning by roll and pitch is turned
// Rz then Rx then yaw, so its bottom corners move sideways as well as down: a corner (u, -H/2, v) of a box H tall
// lands at x = u·cos r + (H/2)·sin r and z = (u·sin r - (H/2)·cos r)·sin p + v·cos p before the yaw. The height is
// found by iterating, since the corners move with it.
function seat(
  m: Landscape,
  p: Prop,
  b: Brush,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  yaw = 0,
  roll = 0,
  pitch = 0,
): [number, number] {
  const top = y + h * 0.5,
    sr = sin(roll),
    cr = cos(roll),
    sp = sin(pitch),
    cp = cos(pitch),
    k = 1 + cr * cp,
    c = cos(yaw),
    s = sin(yaw)
  let H = h
  for (let it = 0; it < 6; it++) {
    let next = h
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const u = (i * w) / 2,
          v = (j * d) / 2,
          y1 = u * sr - (H / 2) * cr,
          x2 = u * cr + (H / 2) * sr,
          z2 = y1 * sp + v * cp,
          q = b.world(x + x2 * c - z2 * s, 0, z + x2 * s + z2 * c),
          // The underside lies off the centre-top line by this much, and (H/2)·k below it at the middle.
          off = u * sr * cp - v * sp,
          g = m.ground(q.x, q.z) - p.p.y
        next = max(next, (2 * (top + off - g + 0.1)) / k)
      }
    H = next
  }
  return [top - H * 0.5, H]
}
// A round stone (a boulder, a lens) is not stretched to reach the ground: it is sunk until its lowest point meets
// it. `drop` is how far a tipped piece's lowest point lies below its middle-bottom.
function sink(
  m: Landscape,
  p: Prop,
  b: Brush,
  x: number,
  y: number,
  z: number,
  rad: number,
  half: number,
  yaw = 0,
  drop = 0,
) {
  return min(y, low(m, p, b, x, z, rad, rad, yaw) - 0.05 + half + drop)
}
// A flat patch of lichen on a stone's face.
function lichen(b: Brush, rnd: () => number, x: number, y: number, z: number, yaw: number, s: number) {
  b.part('ico', lichens[Math.floor(rnd() * 5)], x, y, z, s, s * 0.8, 0.06, yaw, rnd() * 3)
}

export function roundhouse(m: Landscape, p: Prop, b: Brush, near: boolean) {
  const { w, h, seed } = p,
    r = w * 0.5,
    rnd = seeded(seed * 69 + 28),
    breach = seed % 3 === 0,
    // Where the roof has slumped: always away from the door.
    hole = PI + (rnd() - 0.5) * 1.4,
    levels = near ? 11 : 8,
    // The top of course 4, where the wall stubs stand at the rim of a slump.
    stub = (5.05 * h) / levels
  const [dy, dh] = seat(m, p, b, 0, -2, 0, w * 0.93, 8, w * 0.93)
  b.part('cylinder', hide, 0, dy, 0, w * 0.93, dh, w * 0.93, PI / 8)
  const [ty, th] = seat(m, p, b, 0, h * 0.5, 0, w * 0.9, h, w * 0.9)
  b.part('taper', 0x3b4244, 0, ty, 0, w * 0.9, th, w * 0.9)
  // The footing: big boulders set in a ring, the biggest at the corners the walls rest on.
  const foot = near ? 15 : 11
  for (let i = 0; i < foot; i++) {
    const a = (i * TAU) / foot + rnd() * 0.15
    if (cos(a) > 0.93) continue
    const s = 1.3 + rnd() * 0.9,
      c = rocks[Math.floor(rnd() * 9)],
      yaw = a + rnd(),
      roll = rnd() * 0.3,
      pitch = rnd() * 0.3,
      x = sin(a) * r * 0.99,
      z = cos(a) * r * 0.99
    if (i % 3)
      b.part(
        'oct',
        c,
        x,
        sink(m, p, b, x, 0.3 * s, z, s * 0.6, s * 0.35, yaw, lean(s * 0.6, roll, pitch)),
        z,
        s * 1.2,
        s * 0.7,
        s * 1.0,
        yaw,
        roll,
        pitch,
      )
    else {
      const [by, bh] = seat(m, p, b, x, 0.3 * s, z, s * 1.2, s * 0.7, s * 1.0, yaw, roll, pitch)
      b.part('box', c, x, by, z, s * 1.2, bh, s * 1.0, yaw, roll, pitch)
    }
  }
  // Courses of dry stone, each stepped in from the one below.
  for (let j = 0; j < levels; j++) {
    const t = (j + 0.5) / levels,
      radius = r * 0.97 * Math.sqrt(1 - 0.84 * t ** 2.3),
      n = Math.max(6, Math.round((radius * TAU) / (near ? 1.9 : 2.6))),
      y = ((j + 0.45) * h) / levels,
      ch = (h / levels) * 1.1
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n + (j % 2) * 0.17 + (rnd() - 0.5) * 0.05
      if (j < 4 && cos(a) > 0.93 - j * 0.0) continue
      // The slumped roof: a wedge missing from the top courses, wider the higher it goes.
      const off = abs(((a - hole + PI * 3) % TAU) - PI)
      if (breach && j >= 5 && off < 0.35 + (j - 4) * 0.2) continue
      if (!breach && j >= 8 && off < 0.4 && rnd() < 0.6) continue
      const long = rnd() < 0.18,
        x = sin(a) * radius,
        z = cos(a) * radius,
        // At the edge of a slump some stones have lost their tops, so the wall does not end in square blocks.
        broke = breach && j >= 4 && off < 0.75 + (j - 4) * 0.2 && hash(i, seed * 7 + j) < 0.45 ? 0.6 : 1,
        tall = ch * (0.8 + rnd() * 0.5) * broke
      const c = rocks[Math.floor(rnd() * 9)],
        bw = ((radius * TAU) / n) * (0.95 + rnd() * 0.28),
        bd = long ? 1.9 : 1.0 + rnd() * 0.5,
        roll = (rnd() - 0.5) * 0.09,
        pitch = (rnd() - 0.5) * 0.1,
        cy = y + (tall - ch) * 0.5
      // Only the bottom course has to reach the ground; the courses above rest on it.
      const [sy, sh] = j === 0 ? seat(m, p, b, x, cy, z, bw, tall, bd, -a, roll, pitch) : [cy, tall]
      b.box(c, x, sy, z, bw, sh, bd, -a, roll, pitch)
      if (near && rnd() < 0.07)
        lichen(b, rnd, sin(a) * (radius + 0.62), y, cos(a) * (radius + 0.62), -a, 0.6 + rnd() * 0.7)
    }
  }
  // The roof: turf on the slab that closes the beehive.
  if (!breach) {
    b.part('dome', turf[seed % 4], 0, h * 0.97, 0, r * 1.3, h * 0.3, r * 1.3)
    b.part('ico', turf[(seed + 1) % 4], r * 0.25, h * 1.08, -r * 0.1, r * 0.8, h * 0.1, r * 0.7, rnd() * 3)
  } else {
    // The slump: a dark cap sits inside the stubs, the stubs at the rim carry a ring of broken stones and
    // the poles that hold a plate across the hole. Nothing is left in the air.
    b.part('ico', hide, 0, stub, 0, r * 0.85, h * 0.3, r * 0.85)
    for (let i = 0; i < 5; i++) {
      const a = hole + (i - 2) * 0.28,
        x = sin(a) * r * 0.92,
        z = cos(a) * r * 0.92,
        sw = 1.6 - i * 0.12
      b.part(
        'ico',
        rocks[(i * 3 + seed) % 9],
        x,
        sink(m, p, b, x, 0.3 + i * 0.1, z, sw * 0.5, 0.45, a, lean(sw * 0.5, 0.1, 0)),
        z,
        sw,
        0.9,
        1.3,
        a,
        0.1,
      )
    }
    for (let i = 0; i < (near ? 9 : 4); i++) {
      const a = hole + (rnd() - 0.5) * 1.5,
        q = r * (1.0 + rnd() * 0.5),
        c = rocks[Math.floor(rnd() * 9)],
        sw = 0.9 + rnd() * 0.8,
        yaw = a + rnd(),
        roll = rnd() * 0.3,
        pitch = rnd() * 0.3,
        x = sin(a) * q,
        z = cos(a) * q
      b.part(
        'ico',
        c,
        x,
        sink(m, p, b, x, 0.35, z, sw * 0.5, 0.3, yaw, lean(sw * 0.5, roll, pitch)),
        z,
        sw,
        0.6,
        0.8,
        yaw,
        roll,
        pitch,
      )
    }
    // Poles laid across the hole under the plate, lashed with rope. Each one rests on the stubs at the rim.
    for (let i = 0; i < 3; i++) {
      const a = hole + (i - 1) * 0.26
      b.rod(
        0x5c4a3b,
        sin(a) * r * 0.2,
        stub + 0.1,
        cos(a) * r * 0.2,
        sin(a) * r * 0.9,
        stub + 0.1,
        cos(a) * r * 0.9,
        0.16,
      )
    }
  }
  // Salvage: a hull plate off a wreck, lashed to the roof; its paint gone to primer in streaks.
  {
    const ang = hole + (breach ? 0 : 0.7),
      px = sin(ang) * r * 0.48,
      pz = cos(ang) * r * 0.48,
      enamel = enamels[seed % 4],
      py = breach ? stub + 0.2 : h * 0.8
    const tilt = breach ? 0.06 : 0.62
    b.box(enamel, px, py, pz, 3.0, 0.13, 2.3, -ang, 0.05, -tilt)
    b.box(
      blend(enamel, 0x6c5a4d, 0.65),
      px + sin(ang) * 0.1,
      py + 0.07,
      pz + cos(ang) * 0.1,
      0.9,
      0.05,
      2.2,
      -ang,
      0.05,
      -tilt,
    )
    b.box(rust, px, py + 0.075, pz, 3.0, 0.03, 0.2, -ang, 0.05, -tilt)
    for (const k of sides) {
      const ex = px * 1.45 + cos(ang) * k * 0.6,
        ez = pz * 1.45 - sin(ang) * k * 0.6
      b.rod(
        0x7a6d52,
        px + cos(ang) * k * 0.8,
        py + 0.05,
        pz - sin(ang) * k * 0.8,
        ex,
        low(m, p, b, ex, ez, 0, 0) + 0.6,
        ez,
        0.05,
      )
    }
  }
  // A stovepipe through the turf: dented hood, a black stain above it, and its wire to an aerial. In a
  // slump it stands on the dark cap, not in the air.
  if (seed % 2 === 0 || breach) {
    const a = hole + PI * 0.7 + 0.3,
      px = sin(a) * r * 0.22,
      pz = cos(a) * r * 0.22,
      fy = breach ? stub + 0.14 * h : h * 1.04
    b.part('cylinder', steel, px, fy + 0.7, pz, 0.38, 1.6, 0.38)
    b.part('cylinder', rust, px, fy + 1.52, pz, 0.58, 0.12, 0.58)
    b.part('cylinder', ink, px, fy + 1.6, pz, 0.28, 0.06, 0.28)
    b.box(0x2a2828, px + 0.15, fy + 0.4, pz, 0.1, 0.9, 0.3, a)
    b.rod(steel, px - 0.3, fy + 0.2, pz, px - 0.8, fy + 2.8, pz - 0.2, 0.07)
    b.rod(steel, px - 1.0, fy + 2.4, pz - 0.3, px - 0.5, fy + 2.4, pz - 0.1, 0.05)
    b.light(0xff774e, px - 0.8, fy + 2.85, pz - 0.2, 0.16, 0.16, 0.16)
    b.wire(
      0x1d2128,
      new V(px - 0.8, fy + 2.7, pz - 0.2),
      new V(-sin(a) * r * 0.9, 1.8, -cos(a) * r * 0.9),
      0.5,
      0.045,
      6,
    )
  }
  // The door: two jamb stones, a long lintel across them, a worn threshold, and the dark inside.
  const [iy, ih] = seat(m, p, b, 0, 1.23, r - 0.1, 2.41, 2.51, 0.66)
  b.box(ink, 0, iy, r - 0.1, 2.41, ih, 0.66)
  for (const k of sides) {
    const [jy, jh] = seat(m, p, b, k * 1.5, 1.2, r + 0.1, 0.95, 2.7, 1.25, 0, k * 0.05)
    b.box(rocks[(k + 3 + seed) % 9], k * 1.5, jy, r + 0.1, 0.95, jh, 1.25, 0, k * 0.05)
    const x = k * 1.7,
      z = r + 0.9
    b.part('ico', rocks[(k + 4 + seed) % 9], x, sink(m, p, b, x, 0.4, z, 0.55, 0.4), z, 1.1, 0.8, 1.0, rnd() * 3)
  }
  b.box(0x827e72, 0, 2.62, r + 0.05, 4.0, 0.75, 1.4, 0, -0.02)
  const [sy, sh] = seat(m, p, b, 0, 0.04, r + 0.6, 2.4, 0.2, 1.6, 0, 0, 0.04)
  b.box(0x696056, 0, sy, r + 0.6, 2.4, sh, 1.6, 0, 0, 0.04)
  if (near) {
    // Claw marks down a jamb, light on dark stone.
    for (let i = 0; i < 3; i++) b.box(0xb2aa94, 1.02 + i * 0.1, 1.55, r + 0.76, 0.035, 0.9, 0.03, 0, 0.12 * i - 0.1)
    // What was dragged out to the doorstep: cable, torn enamel, a dead lens, a fan of stones.
    const dx = r + 1.7
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.7,
        ex = sin(a) * 2.4,
        ez = dx + cos(a) * 1.3,
        e = new V(ex, low(m, p, b, ex, ez, 0, 0) + 0.04, ez)
      b.wire(i % 2 ? ink : 0x2a4d5c, new V(sin(a) * 0.4, 0.3, r + 0.2), e, 0.2, 0.07, 6)
    }
    for (let i = 0; i < 4; i++) {
      const c = enamels[(i + seed) % 4],
        x = (rnd() - 0.5) * 3.5,
        z = dx + (rnd() - 0.4) * 1.6,
        pw = 0.5 + rnd() * 0.4,
        pd = 0.4 + rnd() * 0.3,
        yaw = rnd() * 6,
        pitch = rnd() * 0.3
      b.part(
        'wedge',
        c,
        x,
        sink(m, p, b, x, 0.06, z, pw * 0.5, 0.035, yaw, lean(max(pw, pd) * 0.5, 0, pitch)),
        z,
        pw,
        0.07,
        pd,
        yaw,
        0,
        pitch,
      )
    }
    const lx = 1.3,
      lz = dx + 0.6,
      ly = sink(m, p, b, lx, 0.2, lz, 0.45, 0.45)
    b.part('orb', 0x1a2a39, lx, ly, lz, 0.45)
    b.part('ring', iron, lx, ly, lz, 0.62, 0.62, 0.3, rnd())
    b.part('orb', 0xff7a5a, 1.32, ly + 0.03, dx + 0.78, 0.12)
    for (let i = 0; i < 7; i++) {
      const x = (rnd() - 0.5) * 6,
        z = r + 1 + rnd() * 3,
        c = rocks[Math.floor(rnd() * 9)],
        sw = 0.35 + rnd() * 0.5,
        sd = 0.35 + rnd() * 0.4,
        yaw = rnd() * 3
      b.part('ico', c, x, sink(m, p, b, x, 0.15, z, sw * 0.5, 0.15), z, sw, 0.3, sd, yaw)
    }
  }
}

// A gateway of two piers and a lintel. The piers are heaped slabs that lean and slip; the lintel is cracked
// across and held by a steel prop where it slipped; moss on top, tussocks in the joints.
export function gateway(m: Landscape, p: Prop, b: Brush, near: boolean) {
  const { w, h, d, seed } = p,
    r = w * 0.5,
    rnd = seeded(seed * 27 + 3)
  const slabs = near ? 10 : 7
  for (const k of sides) {
    const [cy, ch] = seat(m, p, b, k * r, h * 0.31, 0, 1.74, h * 1.33, d * 0.83)
    b.box(0x3d4144, k * r, cy, 0, 1.74, ch, d * 0.83)
    for (let j = 0; j < slabs; j++) {
      // Each slab sits a little out of line with the last, and some of them tip.
      const jog = (rnd() - 0.5) * 0.28,
        sz = (rnd() - 0.5) * 0.18,
        sw = 2.1 + rnd() * 0.45,
        sh = (h / (slabs + 0.5)) * (0.84 + rnd() * 0.3),
        sd = d * (0.88 + rnd() * 0.15),
        yaw = 0.07 * (rnd() - 0.5),
        roll = 0.035 * k + (rnd() - 0.5) * 0.04,
        pitch = (rnd() - 0.5) * 0.05,
        x = k * r + jog,
        y = (h * (j + 0.3)) / (slabs + 0.5)
      // Only the bottom slab has to reach the ground; the ones above rest on it.
      const [ty, th] = j === 0 ? seat(m, p, b, x, y, sz, sw, sh, sd, yaw, roll, pitch) : [y, sh]
      b.box(rocks[(j * 2 + (k > 0 ? 3 : 0) + seed) % 9], x, ty, sz, sw, th, sd, yaw, roll, pitch)
      if (near && rnd() < 0.3)
        lichen(
          b,
          rnd,
          k * r + jog + (k > 0 ? -1 : 1) * 1.08,
          (h * (j + 0.3)) / (slabs + 0.5),
          (rnd() - 0.5) * 0.5,
          PI / 2,
          0.4 + rnd() * 0.5,
        )
      if (!near || j === 0) continue
      // Pinning stones driven into the joint under this slab, and turf rooted in the odd gap.
      const joint = y - sh * 0.5
      for (const z of sides)
        if (rnd() < 0.45)
          b.part(
            'wedge',
            blend(rocks[(j + seed) % 9], 0x2f3235, 0.45),
            x + (rnd() - 0.5) * sw * 0.6,
            joint,
            z * sd * 0.47 + sz,
            0.5 + rnd() * 0.3,
            0.16,
            0.22,
            z > 0 ? 0 : PI,
          )
      if (rnd() < 0.18)
        b.part(
          'ico',
          turf[(j + seed) % 4],
          x - k * sw * 0.3,
          joint + 0.05,
          (rnd() < 0.5 ? -1 : 1) * sd * 0.46,
          0.5,
          0.22,
          0.3,
          rnd() * 3,
        )
    }
    b.part('ico', turf[(seed + (k > 0 ? 1 : 0)) % 4], k * r, h * 0.97, 0, 2.4, 0.5, d * 0.9, rnd() * 3)
    // Fallen slabs at the foot.
    for (let i = 0; i < 2; i++) {
      const c = rocks[(i + k + 4) % 9],
        x = k * (r + 1.5 + i * 0.7),
        z = (i ? 1 : -1) * (0.9 + rnd()),
        yaw = rnd() * 2,
        roll = (rnd() - 0.5) * 0.3,
        pitch = (rnd() - 0.5) * 0.3,
        [fy, fh] = seat(m, p, b, x, 0.25, z, 1.7, 0.5, 1.2, yaw, roll, pitch)
      b.box(c, x, fy, z, 1.7, fh, 1.2, yaw, roll, pitch)
    }
  }
  // The threshold: a worn flat stone between the piers, sunk level with the turf.
  if (near) {
    const ty = low(m, p, b, 0, 0, w * 0.28, d * 0.3)
    b.box(blend(rocks[(seed + 2) % 9], bone, 0.12), 0, ty - 0.02, 0, w * 0.56, 0.12, d * 0.62, 0.03)
    b.box(0x2f3235, 0, ty - 0.03, d * 0.31, w * 0.55, 0.1, 0.04, 0.03)
  }
  if (seed % 4 !== 0) {
    // The lintel: two lengths, one dropped at its end and held up by a bent steel prop and a stay.
    const sl = (seed % 2 ? 1 : -1) * 0.1
    b.box(0x73706a, -w * 0.22, h, 0, w * 0.52, 1.14, d * 0.86, 0.02, sl, 0)
    b.box(0x737163, w * 0.26, h - 0.14, 0, w * 0.5, 1.1, d * 0.84, -0.02, -sl * 1.8, 0)
    b.box(ink, w * 0.02, h - 0.02, 0, 0.06, 1.1, d * 0.8, 0)
    // The underside of the dropped length, where it bears on the prop: its height at x, for a box rolled by -1.8 sl.
    const soffit = (x: number) => h - 0.69 + sin(-sl * 1.8) * (x - w * 0.26)
    // The props rise from the ground to the soffit, so each one meets the lintel instead of stopping short.
    b.rod(
      steel,
      w * 0.2,
      low(m, p, b, w * 0.2, d * 0.35, 0, 0) + 0.1,
      d * 0.35,
      w * 0.14,
      soffit(w * 0.14) + 0.03,
      d * 0.36,
      0.2,
    )
    b.rod(
      steel,
      w * 0.2,
      low(m, p, b, w * 0.2, -d * 0.35, 0, 0) + 0.1,
      -d * 0.35,
      w * 0.14,
      soffit(w * 0.14) + 0.03,
      -d * 0.36,
      0.2,
    )
    b.box(rust, w * 0.14, h - 0.55, 0, 0.4, 0.12, d * 0.8)
    b.box(0x827e72, w * 0.02, h + 0.65, 0, 1.3, 0.2, d * 0.6)
    if (near) {
      b.wire(0x7a6d52, new V(-w * 0.4, h + 0.4, d * 0.4), new V(-r, 0.9, d * 0.55), 0.7, 0.06, 6)
    }
  } else {
    // The lintel is down: the broken halves lie against the east pier, clear of the way through.
    const [y1, h1] = seat(m, p, b, r + 0.9, 0.9, 0.5, 2.0, 1.1, d * 0.8, 0.3, 0, 0.55)
    b.box(0x73706a, r + 0.9, y1, 0.5, 2.0, h1, d * 0.8, 0.3, 0, 0.55)
    const [y2, h2] = seat(m, p, b, r + 1.4, 0.4, -1.2, 2.6, 0.9, d * 0.8, -0.5, 0.2, 0.1)
    b.box(0x737163, r + 1.4, y2, -1.2, 2.6, h2, d * 0.8, -0.5, 0.2, 0.1)
  }
}

// The island's stair: broad treads cut and laid in the rock, each with its own wear, so the climb is a
// flight of separate stones. Each tread reaches down to the slope while its top
// stays at the height the player can stand on.
export function tread(b: Brush, p: Prop, m: Landscape) {
  const { w, h, d, seed } = p,
    rnd = seeded(seed * 17 + 9)
  const c = blend(rocks[seed % 9], rocks[(seed + 3) % 9], 0.25)
  const tip = (rnd() - 0.5) * 0.03,
    roll = 0.016 + (rnd() - 0.5) * 0.03
  const [y, th] = seat(m, p, b, 0, h * 0.5, 0, w, h, d, 0, roll, tip)
  b.box(c, 0, y, 0, w, th, d, 0, roll, tip)
  // The worn middle: paler where feet have scuffed it, a dark bite under the nosing.
  b.box(blend(c, bone, 0.14), 0, h, -d * 0.1, w * (0.35 + rnd() * 0.2), 0.03, d * 0.7, 0, 0.016)
  const [by, bh] = seat(m, p, b, 0, h * 0.5, -d * 0.52, w * 0.98, h * 0.5, 0.05)
  b.box(0x2f3235, 0, by, -d * 0.52, w * 0.98, bh, 0.05)
  if (rnd() < 0.3) {
    // A broken corner, and a chip of it on the tread below.
    const k = rnd() < 0.5 ? -1 : 1
    b.part('ico', blend(c, 0x39383a, 0.4), k * (w * 0.5 - 0.3), h * 0.85, -d * 0.15, 0.7, 0.3, 0.6, rnd() * 3)
    b.part('ico', c, k * (w * 0.5 - 0.1), h * 0.2, -d * 0.8, 0.28, 0.14, 0.24, rnd() * 3)
  }
  if (rnd() < 0.32)
    b.part(
      'ico',
      lichens[seed % 5],
      (rnd() - 0.5) * w * 0.8,
      h * 0.99,
      (rnd() - 0.5) * d * 0.5,
      0.8 + rnd() * 0.8,
      0.05,
      0.35,
      rnd() * 3,
    )
  if (rnd() < 0.3) b.part('ico', turf[seed % 4], (rnd() - 0.5) * w, h * 0.96, d * 0.38, 0.9, 0.12, 0.2, rnd())
}
