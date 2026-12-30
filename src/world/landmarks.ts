import type { Landscape, Prop } from '../ui/map'
import { Brush, blend, ink, iron, rust, sides } from '../render/paint'
import { PI, V, atan2, clamp, cos, seeded, sin, TAU } from '../game/math'
import { ivy, spot } from './lived'

// The village's three landmarks, each with something that has gone wrong with it: the belfry has lost part of
// its spire and its door, the well has lost its bucket, the cart has lost a wheel.

const wood = 0x614239,
  board = 0x89705a,
  slate = 0x344051,
  rock = 0x736e64,
  darkStone = 0x46474a,
  pale = 0xa7a28f
const stones = [0x585959, 0x72726a, 0x66635d, 0x7f786d, 0x858777, 0x45494c, 0x525858]

function ground(m: Landscape, b: Brush, p: Prop) {
  return (x: number, z: number) => {
    const q = b.world(x, 0, z)
    return m.ground(q.x, q.z) - p.p.y
  }
}

export function belfry(m: Landscape, b: Brush, p: Prop, near: boolean) {
  const { w, d, h, seed } = p,
    rnd = seeded(seed * 97 + 3),
    gnd = ground(m, b, p)
  const col = 0x7d8082
  b.place(p.p, p.yaw)
  b.part('plaster', col, 0, h * 0.42, 0, w, h + 2, d)
  b.box(rock, 0, h * 0.73, 0, w + 0.48, 0.38, d + 0.48)
  b.box(rock, 0, h * 0.94, 0, w + 0.42, 0.44, d + 0.42)
  // The spire, in slate, with the weather's bite out of the south-east face.
  const R = w * 0.76,
    H = 8
  b.part('spire', slate, 0, h + 3.3, 0, R * 2, H, R * 2, PI / 4)
  for (const k of sides)
    for (const j of sides) {
      b.part('render', blend(rock, col, 0.3), k * (w / 2 - 0.16), h * 0.35, j * (d / 2 - 0.16), 1.24, h * 0.79, 1.25)
      b.part('plaster', blend(0x686459, col, 0.2), k * (w / 2 - 0.16), 1, j * (d / 2 - 0.16), 1.62, 4.1, 1.64)
      // Each buttress is finished with a weathered cap of dressed stone, set back a step, so it does not end in a bare slab.
      b.box(blend(rock, pale, 0.3), k * (w / 2 - 0.16), 3.12, j * (d / 2 - 0.16), 1.74, 0.16, 1.76)
      b.box(blend(rock, pale, 0.15), k * (w / 2 - 0.16), 3.26, j * (d / 2 - 0.16), 1.4, 0.14, 1.42)
    }
  bite(b, p, rnd)
  // The vane's rod, bent over.
  b.rod(iron, 0, h + 6.8, 0, 0.25, h + 9, 0.1, 0.13)
  b.rod(iron, 0.25, h + 9, 0.1, 0.9, h + 9.4, 0.45, 0.1)
  // Four louvred belfry openings a side, with a bell still hanging in the one that faces the street.
  const y = h * 0.834
  const opening = (x: number, z: number, yaw: number, bell: boolean) =>
    spot(b, p, x, 0, z, yaw, () => {
      b.box(ink, 0, y, 0.05, 0.9, 2.46, 0.14)
      b.part('cylinder', ink, 0, y + 1.23, 0.05, 0.9, 0.14, 0.9, 0, 0, PI / 2)
      for (const s of sides) b.box(blend(rock, pale, 0.2), s * 0.62, y, 0.12, 0.3, 2.7, 0.3)
      b.box(blend(rock, darkStone, 0.2), 0, y + 1.6, 0.14, 1.5, 0.34, 0.38)
      b.box(blend(rock, pale, 0.3), 0, y - 1.34, 0.2, 1.3, 0.2, 0.5)
      if (bell) {
        b.box(wood, 0, y + 0.95, -0.15, 1.2, 0.16, 0.18)
        b.part('dome', 0x8a7448, 0, y + 0.2, -0.15, 0.8, 1.1, 0.8)
        b.part('cylinder', 0x6f8d72, 0, y - 0.38, -0.15, 0.95, 0.12, 0.95)
        b.part('orb', 0x3a2f2c, 0, y - 0.5, -0.15, 0.16)
        b.rod(0x3a2f2c, 0.4, y + 0.5, 0.2, 0.5, y - 0.3, 0.3, 0.04)
        return
      }
      for (let i = 0; i < 6; i++)
        b.box(blend(wood, 0x2c2420, i % 2 ? 0.3 : 0), 0, y - 1.0 + i * 0.42, 0.1, 0.82, 0.07, 0.3, 0, 0, -0.7)
    })
  for (const k of sides) {
    opening(k * 1.38, d * 0.5, 0, k < 0)
    opening(k * 1.38, -d * 0.5, PI, false)
    opening(w * 0.5, k * 1.38, -PI / 2, false)
    opening(-w * 0.5, k * 1.38, PI / 2, false)
  }
  // The doorway: dressed stones round an arch, the door gone to a few boards hanging off their straps.
  spot(b, p, 0, 0, d * 0.5, 0, () => {
    b.box(ink, 0, 2.23, 0.1, 2.37, 4.8, 0.22)
    b.part('cylinder', ink, 0, 4.5, 0.1, 2.38, 0.23, 2.38, 0, 0, PI / 2)
    for (const s of sides) {
      const n = 5
      for (let i = 0; i < n; i++)
        b.box(stones[(i + (s > 0 ? 3 : 0)) % 7], s * 1.45, 0.5 + i * 0.95, 0.18, i % 2 ? 0.55 : 0.8, 0.88, 0.34)
    }
    const n = near ? 9 : 5
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * PI
      b.box(stones[(i * 2) % 7], cos(a) * 1.55, 4.55 + sin(a) * 1.55, 0.2, 0.5, 0.62, 0.34, 0, a - PI / 2)
    }
    b.box(blend(rock, pale, 0.2), 0, 0.1, 0.9, 3.4, 0.2, 1.3)
    b.box(blend(rock, pale, 0.1), 0, 0.04, 1.8, 3, 0.1, 0.8)
    // What is left of the door.
    for (let i = 0; i < 5; i++) {
      if (i === 2 || i === 4) continue
      b.box(
        blend(wood, 0x2c2420, rnd() * 0.5),
        -0.95 + i * 0.48,
        1.9 - 0.4 * (i === 3 ? 1 : 0),
        0.3,
        0.42,
        3.8 - (i % 2) * 0.7 - (i === 3 ? 0.8 : 0),
        0.08,
        0,
        i === 3 ? 0.3 : (rnd() - 0.5) * 0.06,
      )
    }
    b.box(iron, 0, 2.6, 0.36, 2.1, 0.1, 0.05)
    b.box(iron, 0, 1.2, 0.36, 2.1, 0.1, 0.05)
  })
  if (!near) return
  // Ivy up the corner, and up the buttress beside the door.
  spot(b, p, w / 2 + 0.5, 0, d / 2 - 0.4, -PI / 2, () => ivy(b, rnd, 0, 8.5, 0.5))
  spot(b, p, -(w / 2 - 0.5), 0, d / 2 + 0.45, 0, () => ivy(b, rnd, 0, 6, 0.5))
  // A handful of slates have slipped below the bell opening.
  for (const [x, z, yaw] of [
    [-4.08, 1.52, 0.22],
    [-4.27, 1.26, -0.41],
    [-4.81, 2.55, 0.87],
    [3.08, 4.33, 1.82],
    [2.78, 4.56, -0.23],
  ]) {
    b.box(slate, x, gnd(x, z) + 0.024, z, 0.48, 0.06, 0.34, yaw)
  }
  // The vane, down in the grass.
  const vx = -w * 0.9,
    vz = d * 0.5 + 2.2,
    vg = gnd(vx, vz)
  b.rod(iron, vx, vg + 0.12, vz, vx + 2.6, vg + 0.2, vz - 0.9, 0.12)
  b.part('wedge', rust, vx + 2.9, vg + 0.16, vz - 1.0, 0.1, 0.5, 0.8, 1.3)
  b.part('box', rust, vx + 1.6, vg + 0.15, vz - 0.55, 0.06, 0.5, 0.06, 0.3, 0, 1.5)
}

// A spire's broken facet: the dark inside, the rafters across it, ragged slates round the edge. Needs the
// spire's own proportions, so it lives beside the belfry that owns them.
export function bite(b: Brush, p: Prop, rnd: () => number) {
  const { w, h } = p
  const R = w * 0.76,
    Hs = 8,
    alpha = atan2(Hs, R),
    psi = PI / 8,
    t = 0.4
  const rr = R * (1 - t) * 0.92 * cos(PI / 8)
  const mid = h - 0.7 + Hs * t + 0.1
  const slab = (c: number, up: number, w0: number, thick: number, len: number, dx = 0, roll = 0, pitch = 0) => {
    const r2 = rr + up * sin(alpha) - 0.0
    b.part(
      'box',
      c,
      r2 * sin(psi) + dx * cos(psi),
      mid + up * cos(alpha),
      r2 * cos(psi) - dx * sin(psi),
      w0,
      thick,
      len,
      -psi,
      roll,
      alpha + pitch,
    )
  }
  slab(0x0d0b0e, 0.12, 1.5, 0.05, 2.5)
  for (const dx of [-0.5, 0, 0.5]) slab(blend(wood, 0x2c2420, 0.2), 0.2, 0.15, 0.16, 2.6, dx, 0, dx === 0 ? 0.18 : 0)
  slab(0x3a2f2c, 0.22, 1.5, 0.1, 0.1, 0, 0, 0)
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU
    slab(
      blend(slate, 0x56606b, rnd() * 0.4),
      0.26,
      0.4,
      0.06,
      0.3,
      cos(a) * 0.85,
      0,
      (rnd() - 0.5) * 0.7 + sin(a) * 0.2,
    )
  }
}

export function well(m: Landscape, b: Brush, p: Prop, near: boolean) {
  const { w, d, seed } = p,
    r = w / 2,
    rnd = seeded(seed * 71 + 5),
    gnd = ground(m, b, p)
  b.place(p.p, p.yaw)
  b.part('cylinder', ink, 0, 0.46, 0, w * 0.83, 0.8, d * 0.83)
  for (let i = 0; i < 13; i++) {
    const a = (i * TAU) / 13,
      c0 = stones[i % 7],
      lo = i % 5 === 3
    // One stone has slipped, one has gone; the rest are mossy on top.
    if (i === 9) continue
    b.part(
      'box',
      c0,
      cos(a) * r,
      lo ? 0.38 : 0.48,
      sin(a) * r,
      0.62,
      lo ? 0.95 : 1.23,
      0.76,
      a,
      0,
      (rnd() - 0.5) * 0.06,
    )
    if (near && !lo) b.part('dome', blend(0x56653c, 0x6e794e, rnd()), cos(a) * r, 1.1, sin(a) * r, 0.62, 0.14, 0.7, a)
  }
  for (const k of sides) b.box(wood, k * r, 1.46, 0, 0.19, 3.6, 0.23)
  b.rod(board, -r, 3, 0, r, 3, 0, 0.25)
  if (!near) {
    b.rod(ink, 0.19, 3, 0, 0.19, 0.83, 0, 0.052)
    return
  }
  // The windlass: a drum with its rope wound, a crank, the rope run out over the rim.
  // Its axle runs from post to post through a bearing block on each, so the drum is carried and does not hang.
  b.rod(iron, -r, 2.5, 0, r + 0.4, 2.5, 0, 0.07)
  for (const k of sides) b.box(blend(wood, 0x2c2420, 0.3), k * (r - 0.02), 2.5, 0, 0.3, 0.3, 0.34)
  b.part('cylinder', 0x8a7a54, 0, 2.5, 0, 0.3, 1.5, 0.3, 0, PI / 2, 0)
  for (const k of sides) b.part('cylinder', 0x6b5a40, k * 0.78, 2.5, 0, 0.4, 0.07, 0.4, 0, PI / 2, 0)
  b.rod(iron, r + 0.4, 2.5, 0, r + 0.4, 2.5, 0.5, 0.05)
  b.rod(iron, r + 0.4, 2.5, 0.5, r + 0.4, 2.15, 0.5, 0.05)
  b.rod(0x6b5a40, 0.1, 2.4, 0, 0.1, 0.9, 0.3, 0.025)
  // The bucket has gone down the shaft; its mate lies on the grass by the rim, on its side.
  const bx = r + 1,
    bz = 0.9
  b.part('taper', 0x6b4a36, bx, gnd(bx, bz) + 0.18, bz, 0.4, 0.34, 0.4, 0, 1.4)
  b.part('cylinder', iron, bx, gnd(bx, bz) + 0.2, bz - 0.01, 0.42, 0.04, 0.42, 0, 1.4)
  b.rod(0x6b5a40, bx - 0.15, gnd(bx, bz) + 0.05, bz, r - 0.2, 1.0, 0.5, 0.035)
  // A puddle at the foot: a patch of dark wet ground, laid to the slope so it neither floats over the grass nor
  // sinks into it, and docks round it, none in the wet or on the trail.
  const pz = r * 1.55,
    e = (gnd(0.9, pz) - gnd(-0.9, pz)) / 1.8,
    n = (gnd(0, pz + 0.65) - gnd(0, pz - 0.65)) / 1.3,
    mid = (gnd(0.9, pz) + gnd(-0.9, pz) + gnd(0, pz + 0.65) + gnd(0, pz - 0.65)) / 8 + gnd(0, pz) / 2
  b.part('cylinder', 0x1e2522, 0, mid + 0.012, pz, 1.8, 0.02, 1.3, 0, Math.atan(e), -Math.atan(n))
}

export function cart(m: Landscape, b: Brush, p: Prop, near: boolean) {
  const { w, d, seed } = p,
    r = w / 2,
    f = d / 2,
    rnd = seeded(seed * 53 + 1),
    gnd = ground(m, b, p),
    gone = seed % 2 ? 1 : -1
  // Down on one side, where a wheel has come off: the bed slumps towards the missing wheel and the whole cart is
  // let down by just so much that the wheel it still has stands on the ground. On a slope it tips along its length
  // until the ends of the shafts lie on the ground too. A cart let down into a pool stays as deep as it was put.
  const T = 0.2,
    drop = 0.61 * cos(T) + r * 1.1 * sin(T) - 0.67,
    sunk = gnd(0, 0),
    axle = gnd(-gone * r * 1.1, -0.39) - sunk,
    tips = (gnd(r * 0.61, f + 1.33) + gnd(-r * 0.61, f + 1.33)) / 2 - sunk,
    tip = clamp(atan2(tips - axle, f + 1.72), -0.3, 0.3),
    seat = new V(p.p.x, p.p.y + axle + 0.39 * sin(tip), p.p.z)
  const slump = () => b.place(seat, p.yaw, -tip, gone * -T).translate(0, -drop, 0)
  slump()
  b.box(wood, 0, 0.69, 0, w, 0.24, d)
  for (let i = 0; i < 5; i++) b.box(0x3a2c27, 0, 0.82, -d * 0.4 + i * d * 0.2, w * 0.98, 0.03, 0.04)
  for (const k of sides) {
    b.box(board, k * r, 1.01, 0, 0.14, 0.45, d)
    if (k !== gone) {
      b.part('ring', ink, k * r * 1.1, 0.61, -0.39, 1.34, 1.34, 1.28, PI * 0.5)
      for (let j = 0; j < 4; j++) b.box(wood, k * r * 1.1, 0.61, -0.39, 0.13, 0.1, 1.2, 0, 0, j * 0.785)
    } else {
      b.rod(iron, k * r * 0.8, 0.61, -0.39, k * r * 1.25, 0.58, -0.39, 0.1)
    }
    b.rod(wood, k * r * 0.8, 0.52, f - 0.46, k * r * 0.61, 0.14, f + 1.33, 0.13)
  }
  // A crate in the bed with a tarpaulin over it and hanging down its sides, tied at the corners.
  b.translate(0.18, 0, -0.35, 0.3)
  b.box(board, 0, 1.13, 0, 0.89, 0.7, 1.12)
  b.box(0x4b5a63, 0, 1.5, 0, 1.0, 0.05, 1.22)
  for (const k of sides) b.box(0x435159, k * 0.5, 1.28, 0, 0.05, 0.42, 1.2, 0, k * 0.12)
  if (near) {
    for (const k of sides) b.box(0x3a2f2c, k * 0.47, 1.4, 0.55, 0.07, 0.2, 0.07)
  }
  if (near) {
    // A couple of sacks at the tail of the bed, one stood up and one tipped over against it, each tied at the neck.
    slump()
    b.part('orb', 0x7d6a4c, -0.36, 1.02, 1.05, 0.6, 0.5, 0.5, 0.4)
    b.part('cylinder', 0x3f3226, -0.36, 1.28, 1.05, 0.13, 0.14, 0.13)
    b.part('orb', 0x6b5a42, 0.24, 0.95, 1.22, 0.78, 0.36, 0.44, 0.5)
    b.part('cylinder', 0x3f3226, 0.58, 0.97, 1.4, 0.12, 0.14, 0.12, 0.5, -PI / 2)
  }
  // The side that lost its wheel rests on two piles of stones, not on air: each is a broad one bedded in
  // the ground and a smaller one on it, level with the underside of the bed there.
  slump()
  const sx = gone * r * 0.9,
    beds = [-0.39, 0.5].map((z) => b.world(sx, 0.57, z).y - p.p.y)
  b.place(p.p, p.yaw)
  for (const [i, z] of [-0.39, 0.5].entries()) {
    const low = gnd(sx, z) - 0.15,
      tall = beds[i] + 0.04 - low
    b.box(stones[(seed + i * 3) % 7], sx, low + tall * 0.32, z, 0.58, tall * 0.64, 0.5, 0.4 + i, gone * -0.05)
    b.box(stones[(seed + i * 3 + 2) % 7], sx, low + tall * 0.8, z, 0.44, tall * 0.4, 0.4, 0.1 - i * 0.5, gone * -0.16)
  }
  // The wheel itself, lying in the grass beside it, rim up, flat to the ground whichever way that leans. It is
  // too big to come and go with the small things, so it is drawn from far off as well.
  const wx = gone * (r * 1.1 + 1.2),
    wz = -0.2,
    east = (gnd(wx + 0.6, wz) - gnd(wx - 0.6, wz)) / 1.2,
    out = (gnd(wx, wz + 0.6) - gnd(wx, wz - 0.6)) / 1.2,
    lie = (gnd(wx + 0.6, wz) + gnd(wx - 0.6, wz) + gnd(wx, wz + 0.6) + gnd(wx, wz - 0.6)) / 4
  b.place(b.world(wx, lie, wz), p.yaw, -atan2(out, 1), atan2(east, 1))
  b.part('ring', ink, 0, 0.12, 0, 1.34, 1.34, 1.28, 0, 0, PI / 2)
  for (let j = 0; j < 4; j++) b.box(wood, 0, 0.1, 0, 0.13, 0.1, 1.2, j * 0.785, 0.06)
}
