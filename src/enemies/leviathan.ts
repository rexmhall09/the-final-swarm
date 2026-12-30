import type { Landscape, Prop } from '../ui/map'
import { Brush, blend, ink, iron, sides, steel } from '../render/paint'
import { PI, TAU, V, abs, atan2, clamp, cos, hypot, max, min, mix, seeded, sin } from '../game/math'

// The bones of a sea giant, far bigger than the thing that lives in the sound now, that died on the high ground when
// the high ground was the sea bed. It lies on its belly, chin in the turf and mouth open: in between the jaws, down a
// nave of ribs under the spine. The back has rolled over to one side, so its crest leans out like a rail and the flank
// of it is flat enough to walk. Two ribs have come down in a heap that leads up to it.
//
// Along the body +v is towards the head; across it, +u is the side the ribs fell out of and -u the side the company
// has started on. Everything here is measured from the prop's own base; `lie` is how high the ground is over that.
type Lie = (u: number, v: number) => number
type Stops = readonly (readonly [number, number])[]
/** A value read off a line of stops, which run upwards. */
function along(stops: Stops, at: number) {
  let i = 1
  while (i + 1 < stops.length && stops[i][0] < at) i++
  const [a, y] = stops[i - 1],
    [b, z] = stops[i]
  return mix(y, z, clamp((at - a) / (b - a)))
}

/** The top of the spine: up out of the tail, a sag behind the shoulders, and down to the skull. */
const spine = (v: number) =>
  along(
    [
      [-11.2, 6.4],
      [-8, 7.4],
      [-4, 8.1],
      [0, 7.9],
      [5, 8.4],
      [9, 7.6],
      [12.4, 6.35],
    ],
    v,
  )
/** One bone of the back every PITCH metres; the one that has slipped, and how far. */
const PITCH = 1.3,
  BACK = 18,
  SLIPPED = 4,
  DROP = 1.15
const back = Array.from({ length: BACK }, (_, i) => {
  const v = 11.6 - PITCH * i
  return {
    v,
    top: spine(v) - (i === SLIPPED ? DROP : 0),
    slope: atan2(spine(v + 0.6) - spine(v - 0.6), 1.2),
    slipped: i === SLIPPED,
  }
})
/** Whose crest has snapped short. The slipped one has lost all of its own. */
const snapped = (i: number) => i === 7 || i === 12
/** Where the walk along the back lies: its middle, and its width. */
const WALK = { u: 0.2, w: 2.2 }

// The ribs. `from` and `to` are the lengths of it still there, nought at the spine and one underground.
interface Rib {
  v: number
  k: number
  r: number
  top: number
  from: number
  to: number
  /** What happened at its open end: broken in a fall, or sawn. */
  end?: 'broken' | 'sawn'
}
const WIDEST = 2.4,
  RAKE = 0.22
const rib = (r: Rib, t: number) => {
  const a = PI / 2 - t * 2.6,
    y = WIDEST + sin(a) * (a > 0 ? r.top - WIDEST : 5.2)
  return new V(r.k * (0.6 + (r.r - 0.6) * cos(a)), y, r.v + RAKE * (y - r.top))
}
const ribs: Rib[] = []
for (let i = 1; i < BACK; i += 2)
  for (const k of sides) {
    const v = back[i].v,
      n = (i - 1) / 2,
      r = [4.3, 5, 5.4, 5.6, 5.6, 5.3, 4.8, 4.1, 3.2][n],
      whole = { v, k, r, top: spine(v) - 0.6 }
    // Two on the one side have come down (the heap), all but their roots and their feet.
    if (k > 0 && (n === 4 || n === 5))
      ribs.push(
        { ...whole, from: 0, to: 0.12 + n * 0.02, end: 'broken' },
        { ...whole, from: 0.76 - n * 0.02, to: 1, end: 'broken' },
      )
    // One is sawn through, and a length of it taken out.
    else if (k < 0 && n === 2)
      ribs.push({ ...whole, from: 0, to: 0.36, end: 'sawn' }, { ...whole, from: 0.58, to: 1, end: 'sawn' })
    else if (k < 0 && n === 6) ribs.push({ ...whole, from: 0.5, to: 1, end: 'broken' })
    else ribs.push({ ...whole, from: 0, to: 1 })
  }

// The heap: two fallen ribs side by side from the turf to the edge of the spine.
const HEAP = { from: [11.4, -5.6], to: [1.15, -1.5], w: 1.5, steps: 34 } as const
/** How steeply it climbs at `t`, over its whole length. */
const climb = (t: number) => 7.2 + 2.2 * (1 - 2 * t)
const heap = (t: number, lie: Lie) => {
  const u = mix(HEAP.from[0], HEAP.to[0], t),
    v = mix(HEAP.from[1], HEAP.to[1], t),
    foot = lie(HEAP.from[0], HEAP.from[1]) - 0.25
  return new V(u, mix(foot, spine(HEAP.to[1]) - 0.05, t) + 2.2 * t * (1 - t), v)
}

/** The skull: where its back stands, how far the snout is lifted, and its top and half its width from back to front. */
const SKULL = { v: 12.3, y: 4.6, tilt: 0.17, long: 9.6 }
const crown: Stops = [
    [0, 1.75],
    [1.5, 2],
    [3, 1.88],
    [9.2, 1.05],
    [9.7, 0.8],
  ],
  half: Stops = [
    [0, 2],
    [1.6, 2.3],
    [3, 1.6],
    [9.2, 1.05],
  ]
const skull = (x: number, y: number, z: number) =>
  new V(x, SKULL.y + y * cos(SKULL.tilt) + z * sin(SKULL.tilt), SKULL.v + z * cos(SKULL.tilt) - y * sin(SKULL.tilt))
/** The lower jaw, hinge to chin: along, across, and how far it stands out of the turf. */
const jaw = [
  [12.2, 3.15, 2.1],
  [14.4, 3.2, 1.8],
  [16.8, 2.95, 1.35],
  [19.2, 2.5, 0.95],
  [21, 1.95, 0.6],
] as const
/** The tail: across and height over the ground at each of its bones. */
const TAIL = 12
const tail = (i: number, lie: Lie) => {
  const t = i / (TAIL - 1),
    v = -13.2 - t * 9.4 - 0.4 * sin(t * PI),
    u = 2.6 * t * t,
    size = mix(1.25, 0.5, t)
  return { u, v, size, y: lie(u, v) + mix(3, 0.05, t ** 0.75) }
}
/** The company's rig and the length of rib they took, on their trestles. */
const RIG = { u: -8.6, v: 2.6 },
  TAKEN = { u: -8.9, v: 7.4 }

/** Where the best of it lies, on the brow, and how high that is over the base. */
export const BROW = { u: 0, v: 14.4, y: skull(0, 1.95, 2.2).y }
/** The way up: its foot, its head, and the height of the spine at any `v`. For the tests. */
export const CLIMB = { foot: HEAP.from, head: HEAP.to, spine }

/** What stops a scavenger, in the prop's own axes. `turn` is a block's own, over the prop's. */
export function giant(
  lie: Lie,
  part: (u: number, v: number, w: number, d: number, bottom: number, top: number, turn?: number) => void,
) {
  // Along the back, two to a bone, and the crest that leans off it.
  back.forEach(({ v, top, slope, slipped }, i) => {
    for (const k of [-0.25, 0.25])
      part(WALK.u, v + k * PITCH, WALK.w, PITCH / 2, top - 1.5, top + (slipped ? 0 : k * PITCH * Math.tan(slope)))
    if (!slipped) part(-1.3, v - 0.1, 0.55, 0.8, top - 0.5, top + (snapped(i) ? 0.45 : 1.1))
  })
  const n = 7
  for (const r of ribs)
    for (let i = 0; i < n; i++) {
      const a = max(r.from, i / n),
        b = min(r.to, (i + 1) / n)
      if (b - a < 0.02) continue
      const p = rib(r, a),
        q = rib(r, b)
      part((p.x + q.x) / 2, (p.z + q.z) / 2, abs(p.x - q.x) + 0.42, 0.9, min(p.y, q.y) - 0.15, max(p.y, q.y) + 0.15)
    }
  const turn = atan2(-(HEAP.to[0] - HEAP.from[0]), HEAP.to[1] - HEAP.from[1]),
    run = hypot(HEAP.to[0] - HEAP.from[0], HEAP.to[1] - HEAP.from[1]) / HEAP.steps
  for (let i = 0; i < HEAP.steps; i++) {
    const p = heap((i + 0.5) / HEAP.steps, lie)
    part(p.x, p.z, HEAP.w, run + 0.02, p.y - 0.8, p.y, turn)
  }
  // The skull from the nape to the snout, what holds it up, and the jaw to each side of the way in.
  for (let i = 0; i < 10; i++) {
    const z = ((i + 0.5) / 10) * SKULL.long,
      p = skull(0, along(crown, z), z)
    part(0, p.z, 2 * along(half, z), SKULL.long / 10 + 0.02, skull(0, -0.1, z).y, p.y)
  }
  for (const k of sides) {
    part(k * 2.95, 12.2, 0.7, 0.9, lie(k * 2.95, 12.2) - 0.5, SKULL.y + 0.4)
    for (let i = 1; i < jaw.length; i++) {
      const [v0, u0, h0] = jaw[i - 1],
        [v1, u1, h1] = jaw[i],
        g = lie((k * (u0 + u1)) / 2, (v0 + v1) / 2)
      part(
        (k * (u0 + u1)) / 2,
        (v0 + v1) / 2,
        0.6,
        hypot(v1 - v0, u1 - u0) + 0.1,
        g - 1,
        g + (h0 + h1) / 2,
        atan2(-k * (u1 - u0), v1 - v0),
      )
    }
  }
  for (let i = 0; i < TAIL; i++) {
    const { u, v, size, y } = tail(i, lie)
    part(u, v, size * 1.3, 0.9, y - size * 1.2, y)
  }
  for (const k of sides) part(k * 1.75, -12.7, 0.5, 1.7, lie(k * 1.75, -12.7) - 1, lie(k * 1.75, -12.7) + 2)
  const g = lie(RIG.u, RIG.v)
  part(RIG.u, RIG.v, 1.9, 2.7, g - 1, g + 0.75)
  part(RIG.u - 0.35, RIG.v - 0.55, 1.1, 1.3, g, g + 1.7)
  const t = lie(TAKEN.u, TAKEN.v)
  part(TAKEN.u, TAKEN.v, 0.9, 2.9, t - 1, t + 1.25)
}

const pale = 0xdccfa8,
  old = [0xcbbd97, 0xc0b18a, 0xd3c6a1, 0xb7a984],
  shade = 0x7c6c52,
  hollow = 0x211d1f,
  ivory = 0xece2c4,
  moss = [0x4c7747, 0x597f49, 0x436c40],
  lichen = [0xc4983f, 0x9aa574, 0xd0b45c],
  orange = 0xb8602f

// A bone between two points, `w` across and `t` through.
function shaft(
  b: Brush,
  form: 'cylinder' | 'taper' | 'hex' | 'box',
  c: number,
  a: V,
  e: V,
  w: number,
  t: number,
  over = 0,
) {
  const dx = e.x - a.x,
    dy = e.y - a.y,
    dz = e.z - a.z,
    out = hypot(dx, dz)
  b.part(
    form,
    c,
    (a.x + e.x) / 2,
    (a.y + e.y) / 2,
    (a.z + e.z) / 2,
    w,
    hypot(out, dy) + over,
    t,
    atan2(-dx, dz),
    0,
    atan2(out, dy),
  )
}

export function leviathan(m: Landscape, b: Brush, p: Prop, near: boolean) {
  const rnd = seeded(p.seed * 53 + 11),
    any = (n = 1) => (rnd() - 0.5) * n,
    bony = () => old[Math.floor(rnd() * 4)]
  const lie: Lie = (u, v) => {
    const q = b.world(u, 0, v)
    return m.ground(q.x, q.z) - p.p.y
  }
  // Barnacles from when all this was under the water, in clumps, on whatever faces out.
  const barnacles = (x: number, y: number, z: number, k: number, n = 5) => {
    if (near)
      for (let i = 0; i < n; i++)
        b.part(
          'taper',
          blend(0xe6e0d0, 0x9d9a90, rnd()),
          x + any(0.1),
          y + any(0.6),
          z + any(0.6),
          0.16 + rnd() * 0.14,
          0.16,
          0.16 + rnd() * 0.14,
          0,
          (k * -PI) / 2 + any(0.5),
        )
  }
  backbone(b, rnd, near)
  for (const r of ribs) {
    const n = near ? 11 : 6,
      tone = bony(),
      open = r.end && (r.from > 0 ? r.from : r.to)
    const girth = (t: number) => mix(0.5, 0.62, sin(t * PI)),
      broad = (t: number) => mix(0.62, 1.02, sin(min(1, t * 1.25) * PI * 0.8))
    let ends: [V, number, number, number, number] | undefined
    for (let i = 0; i < n; i++) {
      const t0 = max(r.from, i / n),
        t1 = min(r.to, (i + 1) / n)
      if (t1 - t0 < 0.004) continue
      const a = rib(r, t0),
        e = rib(r, t1),
        len = a.distanceTo(e),
        t = (t0 + t1) / 2,
        roll = Math.asin(clamp((a.x - e.x) / len, -1, 1)),
        // Down from the spine: drawn foot to head, so the pitch is only ever the rake.
        turn = -roll,
        pitch = atan2(RAKE, 1),
        y = (a.y + e.y) / 2,
        // Damp and green at the foot, bleached above.
        c = blend(blend(tone, pale, clamp((y - 3) / 6)), 0x80805a, clamp(1 - (y - lie(a.x, a.z)) / 1.5) * 0.5)
      b.part('cylinder', c, (a.x + e.x) / 2, y, (a.z + e.z) / 2, girth(t), len + 0.02, broad(t), 0, turn, pitch)
      // A bead over each bend, so the curve runs on and is not a row of pipes.
      if (near && t1 < r.to)
        b.part('orb', c, e.x, e.y, e.z, girth(t1) * 0.965, girth(t1) * 0.9, broad(t1) * 0.965, 0, turn, pitch)
      if (open === t0 || open === t1) ends = [open === t0 ? a : e, turn, pitch, girth(t), broad(t)]
    }
    if (ends) {
      const [q, turn, pitch, w, d] = ends,
        up = r.from > 0 ? 1 : -1
      if (r.end === 'sawn') {
        // The cut, quite flat, white, with the marrow showing.
        b.part('cylinder', 0xf4eed8, q.x, q.y + up * 0.04, q.z, w * 1.02, 0.1, d * 1.02, 0, turn, pitch)
        b.part('cylinder', 0xa9705a, q.x, q.y + up * 0.055, q.z, w * 0.5, 0.1, d * 0.55, 0, turn, pitch)
      } else {
        // Splintered: one long side to the break, one short.
        const over = turn + (up < 0 ? PI : 0)
        b.part('orb', blend(tone, shade, 0.35), q.x, q.y, q.z, w * 0.95, 0.4, d * 0.95, 0, turn, pitch)
        b.part(
          'spire',
          blend(tone, pale, 0.4),
          q.x,
          q.y + up * 0.38,
          q.z - d * 0.16,
          w * 0.8,
          1,
          d * 0.62,
          0,
          over,
          pitch + 0.12,
        )
        b.part(
          'spire',
          blend(tone, pale, 0.15),
          q.x,
          q.y + up * 0.2,
          q.z + d * 0.22,
          w * 0.8,
          0.6,
          d * 0.5,
          0,
          over,
          pitch - 0.1,
        )
      }
    }
    if (r.to < 1) continue
    // Turf drawn up round the foot.
    const foot = rib(r, 0.8),
      g = lie(foot.x, foot.z)
    b.part(
      'ico',
      moss[Math.floor(rnd() * 3)],
      foot.x + r.k * 0.05,
      g - 0.06,
      foot.z,
      1.5 + rnd() * 0.5,
      0.55 + rnd() * 0.25,
      1.7 + rnd() * 0.5,
      rnd() * 3,
    )
    if (near && r.from < 0.5) {
      const q = rib(r, 0.5 + rnd() * 0.15)
      barnacles(q.x + r.k * 0.32, q.y, q.z, r.k, 6)
      const l = rib(r, 0.3 + rnd() * 0.1)
      b.part('ico', lichen[Math.floor(rnd() * 3)], l.x + r.k * 0.17, l.y + 0.14, l.z, 0.3, 0.55, 0.5, 0, r.k * 0.5)
    }
  }
  fallen(b, rnd, lie, near)
  head(b, p, rnd, lie, near, barnacles)
  trailing(b, rnd, lie, near)
  flipper(b, rnd, lie)
  works(b, lie, near)
}

// The back, bone by bone: a drum with a collar at each end and dark gristle between, the flat flank on top of it that
// is walked on, a wing to each side where there is no rib, and the crest leaning away.
function backbone(b: Brush, rnd: () => number, near: boolean) {
  back.forEach(({ v, top, slope, slipped }, i) => {
    const c = old[(i * 3) % 4],
      roll = slipped ? 0.13 : (rnd() - 0.5) * 0.03,
      pitch = -slope,
      dv = cos(slope) * 0.55,
      dy = sin(slope) * 0.55,
      y = top - 0.85,
      line = (k: number, l = 1) => new V(0, y + k * dy * l, v + k * dv * l)
    shaft(b, 'cylinder', blend(c, shade, 0.22), line(-1), line(1), 1.42, 1.25)
    if (near) for (const k of sides) shaft(b, 'cylinder', blend(c, shade, 0.05), line(k, 0.72), line(k, 1), 1.68, 1.5)
    if (i && !slipped && !back[i - 1].slipped)
      shaft(
        b,
        'cylinder',
        0x3a302c,
        line(1, 0.9),
        new V(0, back[i - 1].top - 0.85, back[i - 1].v - dv * 0.9),
        1.2,
        1.05,
      )
    b.part('box', blend(c, pale, 0.12), WALK.u, top - 0.2, v, WALK.w - 0.3, 0.4, 1.16, 0, roll, pitch)
    for (const k of sides)
      b.part(
        'orb',
        blend(c, pale, 0.1),
        WALK.u + k * (WALK.w / 2 - 0.16),
        top - 0.23,
        v,
        0.6,
        0.42,
        1.1,
        0,
        roll,
        pitch,
      )
    // The crest.
    const h = 1.75 + 0.35 * sin(i * 0.5) - (i > 14 ? 0.4 : 0),
      gone = snapped(i)
    if (!slipped)
      b.part(
        'taper',
        blend(c, pale, 0.2),
        -1.18 - (gone ? 0 : 0.18),
        top + (gone ? 0.2 : h * 0.33),
        v - 0.18,
        0.42,
        gone ? 0.9 : h,
        1,
        0,
        0.5,
        -0.22,
      )
    if (!gone && !slipped)
      b.part('orb', blend(c, pale, 0.4), -1.24 - h * 0.35, top + h * 0.74, v - 0.38, 0.4, 0.34, 0.86, 0, 0.5, -0.22)
    if (i % 2 === 0)
      for (const k of sides) {
        const e = new V(k * 2.05, top - 0.5, v - 0.35)
        shaft(b, 'taper', blend(c, shade, 0.12), new V(k * 0.6, top - 0.75, v), e, 0.62, 0.34)
        if (near) b.part('orb', c, e.x, e.y, e.z, 0.42, 0.34, 0.5)
      }
    // Moss in the joins, where the wet lies.
    if (near && !slipped)
      for (let j = 0; j < 3; j++)
        if (rnd() < 0.75)
          b.part(
            'ico',
            moss[(i + j) % 3],
            WALK.u + (j - 1) * 0.7 + (rnd() - 0.5) * 0.4,
            top - 0.03 - dy,
            v - dv * 1.1,
            0.5 + rnd() * 0.5,
            0.14,
            0.26 + rnd() * 0.16,
            (rnd() - 0.5) * 0.4,
          )
  })
  // The slipped one hangs in a strap the company put round it.
  const s = back[SLIPPED]
  for (const k of [-0.36, 0.36]) {
    b.box(iron, 0, s.top - 1.56, s.v + k, 1.75, 0.09, 0.16)
    for (const j of sides)
      b.rod(iron, j * 0.86, s.top - 1.54, s.v + k, j * 0.95, spine(s.v) - 0.35, s.v + k * 2.2, 0.09)
  }
}

// The two that came down, one beside the other, and the pieces that broke off them.
function fallen(b: Brush, rnd: () => number, lie: Lie, near: boolean) {
  const n = near ? 9 : 5,
    du = HEAP.to[0] - HEAP.from[0],
    dv = HEAP.to[1] - HEAP.from[1],
    l = hypot(du, dv),
    // Square across the way up.
    x = -dv / l,
    z = du / l
  for (const k of sides) {
    const c = old[k > 0 ? 2 : 1]
    for (let i = 0; i < n; i++) {
      const at = (t: number) => {
        const q = heap(clamp(t), lie)
        return new V(q.x + x * k * 0.38, q.y - 0.29, q.z + z * k * 0.38)
      }
      shaft(b, 'cylinder', blend(c, pale, i / n), at(i / n - (k > 0 ? 0.04 : 0)), at((i + 1) / n), 0.86, 0.62, 0.12)
    }
  }
  // Earth and moss packed down the join, so it is one thing to walk on.
  const seam = (t: number) => heap(t, lie).add(new V(0, -0.24, 0))
  for (let i = 0; i < 8; i++) shaft(b, 'cylinder', 0x6f6a48, seam(i / 8), seam((i + 1) / 8), 0.6, 0.3, 0.06)
  for (const [t, side, w, len] of [
    [0.06, 0.2, 1, 1.5],
    [0.15, -0.3, 0.7, 0.9],
    [0.34, 0.1, 0.55, 1.3],
    [0.58, -0.25, 0.6, 0.8],
    [0.63, 0.2, 0.45, 0.7],
    [0.88, 0.05, 0.6, 1],
  ]) {
    const q = heap(t, lie)
    b.part(
      'ico',
      moss[Math.floor(t * 20) % 3],
      q.x + x * side,
      q.y - 0.08,
      q.z + z * side,
      w,
      0.2,
      len,
      atan2(-du, dv),
      0,
      -atan2(climb(t), l),
    )
  }
  const [u, v] = HEAP.from
  for (const [a, e, s] of [
    [0.3, 0.9, 1.6],
    [-0.5, -0.9, 1.4],
    [-1.5, 0.8, 1.2],
  ])
    b.part('ico', moss[Math.floor(rnd() * 3)], u + a, lie(u + a, v + e) - 0.08, v + e, s, 0.5, s * 0.9, rnd() * 3)
  // Splinters in the grass below the gap.
  for (const [a, e, turn, len] of [
    [5.2, 0.6, 0.6, 1.8],
    [6.9, -6.2, 2.2, 1.5],
    [3.1, -3.6, 1.2, 1.1],
    [-6.6, -7, 0.3, 2.3],
  ]) {
    const y = lie(a, e) + 0.08
    b.part('taper', old[0], a, y, e, 0.5, len, 0.4, turn, 0, PI / 2 - 0.08)
    b.part('ico', moss[1], a, y - 0.12, e, 1, 0.28, 1, turn)
  }
}

// The skull, chin on the ground and snout lifted: a broad case, one long tapering muzzle with a keel each side of its
// top, great sockets that look up and out, and teeth like fence posts.
function head(
  b: Brush,
  p: Prop,
  rnd: () => number,
  lie: Lie,
  near: boolean,
  barnacles: (x: number, y: number, z: number, k: number, n?: number) => void,
) {
  const s = new Brush(b.draw).place(b.world(0, SKULL.y, SKULL.v), p.yaw, -SKULL.tilt),
    c = old[2],
    tooth = (q: Brush, x: number, y: number, z: number, w: number, h: number, lean: number, pitch = 0) => {
      const up = h > 0 ? 1 : -1
      q.part('orb', blend(shade, pale, 0.35), x, y, z, w * 1.2, 0.26, w * 1.2)
      q.part(
        'cone',
        blend(ivory, 0xb09a62, rnd() * 0.35),
        x - sin(lean) * h * 0.5,
        y + h * 0.5,
        z,
        w,
        abs(h),
        w * 1.1,
        0,
        lean + (up < 0 ? PI : 0),
        pitch,
      )
    }
  s.part('orb', c, 0, 0.95, 1.45, 4.5, 2, 4)
  s.part('orb', blend(c, pale, 0.4), 0, 1.5, 1.6, 3, 0.95, 3.6)
  shaft(s, 'taper', blend(c, pale, 0.15), new V(0, 1.12, 2.2), new V(0, 0.52, 9.2), 3.7, 1.55)
  s.part('orb', blend(c, pale, 0.3), 0, 0.42, 9.1, 2.35, 1.15, 1.7)
  for (const k of sides) {
    // The keels, brow to nostril, and the jaw's edge the teeth stand in.
    shaft(s, 'taper', blend(c, pale, 0.55), new V(k * 0.95, 1.72, 2.6), new V(k * 0.5, 0.98, 8.3), 0.62, 0.42)
    const edge = [
      new V(k * 2.35, 0.2, 2.7),
      new V(k * 1.95, 0.08, 5),
      new V(k * 1.55, 0.05, 7.4),
      new V(k * 0.95, 0.05, 9.3),
    ]
    for (let i = 1; i < edge.length; i++) {
      shaft(s, 'cylinder', blend(c, shade, 0.08), edge[i - 1], edge[i], 0.86 - i * 0.05, 0.85)
      s.part('orb', blend(c, shade, 0.08), edge[i].x, edge[i].y, edge[i].z, 0.82, 0.84, 0.8)
    }
    // The socket: dark, its rim standing proud, a heavy brow over it.
    s.part('orb', hollow, k * 1.72, 1.12, 3.3, 1.5, 1.5, 1.9, k * -0.2)
    s.part('ring', blend(c, pale, 0.5), k * 2.08, 1.18, 3.38, 2.15, 1.75, 2.6, k * -1.2, 0, -0.3)
    s.part('orb', blend(c, pale, 0.6), k * 1.62, 1.92, 3.1, 0.7, 0.44, 2.3, k * 0.25)
    // The hollow in front of it, and the nostril.
    s.part('orb', hollow, k * 1.42, 0.82, 5.15, 0.5, 0.5, 1.3, k * 0.14)
    s.part('orb', hollow, k * 0.62, 0.85, 8.85, 0.5, 0.36, 0.75, k * 0.3)
    // The cheek, back round the temple to the hinge, and the post the skull stands on.
    s.limb(c, k * 2.35, 0.35, 2.7, k * 2.95, 0.3, 1.2, 0.72)
    s.limb(c, k * 2.95, 0.3, 1.2, k * 2.75, 0.4, -0.2, 0.6)
    s.part('orb', hollow, k * 1.75, 1.25, 0.6, 1, 0.9, 1.5)
    const top = skull(k * 2.8, 0.35, 0),
      g = lie(k * 3, 12.2)
    b.limb(blend(c, shade, 0.1), k * 3.02, g + 1.4, 12.25, top.x, top.y, top.z, 0.95)
    b.rod(blend(c, shade, 0.2), top.x - k * 0.1, top.y, top.z, k * 1.2, SKULL.y + 0.6, 12.2, 0.5)
    // Upper teeth: long in the middle of the jaw and at the front, one or two gone.
    for (let i = 0; i < 10; i++) {
      if (i === (k > 0 ? 6 : 3)) continue
      const z = 3 + i * 0.68,
        x =
          i < 4
            ? mix(2.32, 1.9, i / 3.3)
            : along(
                [
                  [5, 1.95],
                  [7.4, 1.55],
                  [9.3, 0.95],
                ],
                z,
              ),
        long = [0.8, 1, 1.3, 1.5, 1.1, 0.85, 1, 1.35, 1.6, 1.15][i]
      tooth(s, k * x, -0.32, z, 0.36 + long * 0.1, -long, k * 0.08, -0.12)
    }
    // The lower jaw, sunk in the turf at the chin.
    for (let i = 1; i < jaw.length; i++) {
      const [v0, u0, h0] = jaw[i - 1],
        [v1, u1, h1] = jaw[i],
        a = new V(k * u0, lie(k * u0, v0) + h0, v0),
        e = new V(k * u1, lie(k * u1, v1) + h1, v1)
      const low = (q: V, h: number, y: number) => new V(q.x + k * 0.04, q.y - h - y, q.z)
      shaft(b, 'cylinder', blend(c, pale, 0.2), a.clone().setY(a.y - 0.3), e.clone().setY(e.y - 0.3), 0.66, 0.66, 0.1)
      shaft(
        b,
        'cylinder',
        blend(c, shade, 0.14),
        low(a, h0, -h0 * 0.42),
        low(e, h1, -h1 * 0.42),
        0.56,
        h0 * 0.95 + 0.4,
        0.15,
      )
      b.part(
        'ico',
        moss[i % 3],
        (a.x + e.x) / 2 + k * 0.2,
        lie((a.x + e.x) / 2, (v0 + v1) / 2) - 0.1,
        (v0 + v1) / 2,
        1.2,
        0.5,
        2.1,
        atan2(-k * (u1 - u0), v1 - v0),
      )
      if (near) barnacles((a.x + e.x) / 2 + k * 0.32, (a.y + e.y) / 2 - 0.6, (v0 + v1) / 2, k, 5)
      for (const t of [0.2, 0.72]) {
        const q = a.clone().lerp(e, t),
          long = 0.75 + 0.45 * ((i * 7 + t * 10) % 3) * 0.6
        if (i > 1 || t > 0.5)
          if (!(i === 3 && t < 0.5 && k > 0)) tooth(b, q.x, q.y - 0.02, q.z, 0.34 + long * 0.08, long, k * -0.12)
      }
    }
    // The chin: the two sides turn in under the grass, with a tooth at each corner and the way in between them.
    const [v, u, h] = jaw[jaw.length - 1],
      g1 = lie(k * u, v)
    b.limb(blend(c, pale, 0.1), k * u, g1 + h - 0.3, v, k * 0.9, g1 - 0.2, v + 0.75, 0.75)
    tooth(b, k * (u - 0.12), g1 + h - 0.08, v + 0.15, 0.46, 1.25, k * -0.14, 0.15)
    b.part('ico', moss[1], k * 1.05, lie(k * 1.05, v + 0.8) - 0.12, v + 0.8, 1.1, 0.45, 0.9)
  }
  // The roof of the mouth: two long plates that meet in a seam, dark towards the throat, and the hollows either side.
  for (const k of sides) {
    shaft(s, 'taper', 0x9a8768, new V(k * 0.98, 0.12, 0.3), new V(k * 0.42, 0.1, 9), 2.15, 0.7)
    s.part('orb', hollow, k * 1.05, -0.12, 3.4, 0.72, 0.4, 2.5, k * 0.07)
    s.part('orb', shade, k * 0.72, -0.14, 6.6, 0.42, 0.2, 1.7, k * 0.07)
  }
  s.rod(shade, 0, -0.02, 0.4, 0, -0.02, 8.8, 0.22)
  if (!near) return
  for (const [x, y, z, w] of [
    [-0.9, 1.88, 1, 1.5],
    [0.8, 1.98, 2.5, 1.2],
    [0.1, 1.6, 4.7, 1],
    [-0.1, 1.17, 7.3, 0.8],
  ])
    s.part('ico', moss[Math.floor(w * 7) % 3], x, y, z, w, 0.12, w * 0.8, w * 5)
  for (const [x, y, z] of [
    [1.3, 1.3, 6],
    [-1.45, 1.2, 5.8],
    [2.15, 1.4, 1.3],
  ])
    s.part('ico', lichen[0], x, y, z, 0.35, 0.3, 0.6, 0.3)
  // A crack down the case.
  for (const [x, z, X, Z] of [
    [0.6, 0.4, 0.25, 1],
    [0.25, 1, 0.55, 1.7],
    [0.55, 1.7, 0.3, 2.3],
  ])
    s.rod(shade, x, 1.98, z, X, 1.99, Z, 0.06, false, 'box')
}

// The hips, stood on edge in the grass, and the tail running down into the ground, its own crest upright.
function trailing(b: Brush, rnd: () => number, lie: Lie, near: boolean) {
  for (const k of sides) {
    const g = lie(k * 1.75, -12.7)
    b.part('orb', old[1], k * 1.8, g + 0.95, -12.7, 0.5, 2.5, 2, k * 0.2, k * -0.14)
    b.limb(old[0], k * 1.95, g + 0.5, -12.2, k * 2.5, g + 0.05, -11.2, 0.6)
    b.part('ico', moss[0], k * 1.9, g, -12.7, 1.3, 0.5, 2.3)
  }
  for (let i = 0; i < TAIL; i++) {
    const { u, v, size, y } = tail(i, lie),
      n = tail(min(TAIL - 1, i + 1), lie),
      c = old[(i * 3) % 4],
      a = new V(u, y - size * 0.55, v),
      e = i < TAIL - 1 ? new V(n.u, n.y - n.size * 0.55, n.v) : new V(u + 0.4, y - 0.7, v - 0.8)
    shaft(b, 'cylinder', blend(c, pale, 0.2), a.clone().lerp(e, -0.32), a.clone().lerp(e, 0.4), size * 1.15, size * 1.1)
    shaft(b, 'cylinder', 0x3a302c, a, e, size * 0.8, size * 0.75)
    b.part('taper', blend(c, pale, 0.3), u, y + size * 0.42, v - 0.15, 0.24, size * 1.3, size * 0.62, 0, 0, -0.35)
    if (i < 7)
      for (const k of sides)
        shaft(
          b,
          'taper',
          blend(c, shade, 0.1),
          new V(u + k * size * 0.4, y - size * 0.5, v),
          new V(u + k * size * 1.35, y - size * 0.62, v - 0.3),
          0.4,
          0.24,
        )
    if (i % 2 || i > 7) b.part('ico', moss[i % 3], u + 0.3, lie(u, v) + 0.02, v, 1.3 + rnd() * 0.5, 0.4, 1.4)
    if (near && y - lie(u, v) > 1) b.rod(blend(c, shade, 0.2), u, y - size, v, u, y - size - 0.7, v - 0.35, 0.18)
  }
}

// One fore flipper, thrown out on the turf and grown over: the arm, then five rows of finger bones fanned back.
function flipper(b: Brush, rnd: () => number, lie: Lie) {
  const at = (u: number, v: number, up: number) => new V(u, lie(u, v) + up, v)
  shaft(b, 'taper', old[0], at(5.9, 8.6, 0.1), at(8, 9.2, 0), 1.2, 0.6)
  b.part('orb', old[2], 5.8, lie(5.8, 8.6) + 0.12, 8.6, 1, 0.6, 1.3)
  for (let f = 0; f < 5; f++) {
    let q = at(8.3 + f * 0.1, 9.9 - f * 0.42, -0.02),
      a = 0.35 - f * 0.3
    for (let i = 0; i < 6 - (f % 2); i++) {
      const len = 0.95 - i * 0.09,
        e = at(q.x + cos(a) * len, q.z + sin(a) * len, -0.02 - i * 0.015)
      shaft(b, 'cylinder', blend(old[(f + i) % 4], 0x80805a, i * 0.05), q, e, 0.42 - i * 0.035, 0.36, -0.14)
      q = e
      a -= 0.09
    }
  }
  for (const [u, v] of [
    [7, 9.7],
    [9.5, 7.3],
    [11.5, 10],
  ])
    b.part('ico', moss[Math.floor(rnd() * 3)], u, lie(u, v), v, 1.5, 0.3, 1.1, rnd() * 3)
}

// What the company has got done: bands bolted round two ribs with a cable between, a small drill leant in to one of
// them, the rib sawn through and the length out of it on trestles, and a lamp left on.
function works(b: Brush, lie: Lie, near: boolean) {
  const held = ribs.filter((r) => r.k < 0 && !r.end),
    clamps = [held[1], held[2]].map((r) => {
      const t = 0.42,
        q = rib(r, t),
        a = rib(r, t - 0.03),
        e = rib(r, t + 0.03),
        roll = -Math.asin(clamp((a.x - e.x) / a.distanceTo(e), -1, 1))
      for (const j of [-0.2, 0.2])
        b.part('box', iron, q.x + sin(roll) * -j, q.y + cos(roll) * j, q.z, 0.76, 0.16, 1.2, 0, roll, atan2(RAKE, 1))
      b.part('box', orange, q.x, q.y, q.z, 0.84, 0.26, 0.5, 0, roll, atan2(RAKE, 1))
      b.part('orb', steel, q.x - 0.5, q.y, q.z, 0.24)
      return new V(q.x - 0.5, q.y, q.z)
    })
  b.wire(ink, clamps[0], clamps[1], 0.5, 0.07, near ? 8 : 4)
  const { u, v } = RIG,
    g = lie(u, v)
  // The rig: tracks, a bed, the engine, and the mast laid over towards the rib.
  for (const k of sides) {
    b.part('box', ink, u + k * 0.72, g + 0.24, v, 0.42, 0.5, 2.5)
    for (const j of near ? [-0.85, 0, 0.85] : [])
      b.part('cylinder', steel, u + k * 0.94, g + 0.24, v + j, 0.42, 0.08, 0.42, 0, PI / 2)
    for (const j of sides) b.part('cylinder', ink, u + k * 0.72, g + 0.24, v + j * 1.25, 0.5, 0.42, 0.5, 0, PI / 2)
  }
  b.box(iron, u, g + 0.6, v, 1.5, 0.28, 2.3)
  b.box(orange, u - 0.35, g + 1.15, v - 0.55, 1.05, 0.95, 1.2)
  b.box(iron, u - 0.35, g + 1.66, v - 0.55, 1.12, 0.1, 1.27)
  if (near) for (const j of [-0.3, 0, 0.3]) b.box(ink, u - 0.35 + j, g + 1.15, v + 0.06, 0.14, 0.6, 0.05)
  b.rod(iron, u - 0.65, g + 1.6, v - 0.95, u - 0.65, g + 2.2, v - 0.95, 0.14)
  // The rib it is drilling is the second clamp's; the bit goes in under the band.
  const r = held[2],
    hit = rib(r, 0.56),
    foot = new V(u + 0.35, g + 0.85, hit.z),
    dir = hit.clone().sub(foot).normalize(),
    tip = foot.clone().addScaledVector(dir, foot.distanceTo(hit)),
    head = foot.clone().addScaledVector(dir, 0.9)
  for (const k of sides) {
    const o = new V(0, 0, k * 0.24)
    b.beam(
      foot.clone().addScaledVector(dir, -0.5).add(o),
      tip.clone().addScaledVector(dir, -0.75).add(o),
      steel,
      0.12,
      false,
    )
  }
  for (const t of [-0.4, 0.5, 1.3]) b.part('box', iron, foot.x + dir.x * t, foot.y + dir.y * t, foot.z, 0.16, 0.12, 0.6)
  b.beam(head.clone().addScaledVector(dir, -0.35), head.clone().addScaledVector(dir, 0.35), orange, 0.46, false)
  b.beam(head, tip, steel, 0.13, false, 'cylinder')
  b.rod(iron, u + 0.35, g + 0.7, hit.z, foot.x + dir.x * 1.1, foot.y + dir.y * 1.1, hit.z, 0.12)
  b.wire(ink, new V(u - 0.2, g + 1.6, v), clamps[1], 0.5, 0.06, near ? 7 : 4)
  // Bone dust under the bit and under the saw cut.
  for (const [x, z, w] of [
    [hit.x - 0.5, hit.z, 1.2],
    [-5.6, 4.3, 1.6],
  ])
    b.part('ico', 0xe6dcc0, x, lie(x, z), z, w, 0.16, w * 0.9)
  // The length they took, on trestles.
  const T = TAKEN,
    y = lie(T.u, T.v)
  for (const j of [-0.85, 0.85]) {
    for (const k of sides)
      for (const i of sides)
        b.rod(steel, T.u + k * 0.55, y - 0.1, T.v + j + i * 0.22, T.u + k * 0.2, y + 0.66, T.v + j, 0.08)
    b.box(iron, T.u, y + 0.67, T.v + j, 1, 0.12, 0.2)
  }
  const a = new V(T.u, y + 1, T.v - 1.4),
    mid = new V(T.u, y + 1.04, T.v),
    e = new V(T.u, y + 1, T.v + 1.4)
  shaft(b, 'cylinder', old[2], a, mid, 0.95, 0.58)
  shaft(b, 'cylinder', old[2], mid, e, 0.95, 0.58)
  for (const [q, k] of [
    [a, -1],
    [e, 1],
  ] as const) {
    b.part('cylinder', 0xf4eed8, q.x, q.y, q.z + k * 0.03, 0.97, 0.08, 0.6, 0, 0, PI / 2)
    b.part('cylinder', 0xa9705a, q.x, q.y, q.z + k * 0.045, 0.5, 0.08, 0.3, 0, 0, PI / 2)
  }
  // The lamp, on three legs, its face to the cut.
  const lu = -8,
    lv = 5.2,
    lg = lie(lu, lv)
  for (let i = 0; i < 3; i++)
    b.rod(iron, lu, lg + 1.5, lv, lu + cos((i / 3) * TAU) * 0.55, lg - 0.05, lv + sin((i / 3) * TAU) * 0.55, 0.07)
  b.rod(iron, lu, lg + 1.4, lv, lu, lg + 2.1, lv, 0.09)
  b.part('box', orange, lu, lg + 2.25, lv, 0.3, 0.5, 0.8, 0, -0.15)
  b.part('box', 0xffe3a0, lu + 0.16, lg + 2.27, lv, 0.06, 0.38, 0.66, 0, -0.15, 0, true)
  // Another hung in under the spine.
  const hung = spine(-1)
  b.rod(ink, 0.3, hung - 1.4, -1, 0.3, hung - 2.3, -1, 0.05)
  b.part('taper', iron, 0.3, hung - 2.35, -1, 0.42, 0.22, 0.42)
  b.part('orb', 0xffe3a0, 0.3, hung - 2.53, -1, 0.24, 0.28, 0.24, 0, 0, 0, true)
}
