import type { Landscape, Prop } from '../ui/map'
import { Brush, blend, bone, hot, ink, iron, rust, sides, steel } from '../render/paint'
import { local } from './bare'
import { PI, V, abs, atan2, cos, hypot, max, mix, seeded, sin, sqrt } from '../game/math'

// What the moor has that the village and the island do not: the old turf-cutters' work and what the machines
// left in its place. Each is drawn in its own axes, its feet found on the ground under every part.
//   stake   a machine's marker: a steel pin with a lamp, set round ground that is to be stripped next
//   turf    a stack of cut turf: a narrow hand-built clamp with the slane left in it, or (1.6 m wide and more)
//           the machines' squared blocks on a skid
//   bones   what is left of a stag on the open moor
//   boat    a boat pulled up on what was the bog's shore, with nothing now to float it
//   hulk    a dead harvester sunk to its rim in the peat it was cutting

const peat = [0x3b2d2a, 0x47362f, 0x2e2427, 0x51402f],
  blackPeat = [0x241d1e, 0x2c2324, 0x1e1a1c],
  wood = 0x614239,
  board = 0x89705a,
  tar = 0x2b2626,
  moss = 0x56653a,
  stone = [0x6a6a66, 0x7a776d, 0x5f625f, 0x857f71]

export function moorland(m: Landscape, b: Brush, p: Prop, near: boolean) {
  const rnd = seeded(p.seed * 41 + 7)
  // The ground under a point in the prop's own axes, measured from its base.
  const floor = (x: number, z: number) => {
    const q = b.world(x, 0, z)
    return m.ground(q.x, q.z) - p.p.y
  }
  switch (p.kind) {
    case 'stake':
      return stake(b, p, rnd, floor)
    case 'turf':
      return p.w >= 1.6 ? blocks(b, p, rnd, floor, near) : clamp(b, p, rnd, floor, near)
    case 'bones':
      return bones(b, p, rnd, floor)
    case 'boat':
      return boat(b, p, rnd, floor, near)
    case 'hulk':
      return hulk(b, p, rnd, floor, near)
  }
}

type Floor = (x: number, z: number) => number

// A steel pin driven into the turf, leaning a little, a band of the machines' red at its middle and a lamp in a
// small housing at its head; a cable from the head runs down and along the ground to the next.
function stake(b: Brush, p: Prop, rnd: () => number, floor: Floor) {
  const { h } = p,
    g = floor(0, 0),
    lx = (rnd() - 0.5) * 0.24,
    lz = (rnd() - 0.5) * 0.24
  b.rod(iron, 0, g - 0.3, 0, lx, g + h, lz, 0.09)
  b.rod(hot, lx * 0.45, g + h * 0.42, lz * 0.45, lx * 0.55, g + h * 0.5, lz * 0.55, 0.11)
  b.box(ink, lx, g + h + 0.09, lz, 0.2, 0.2, 0.2, rnd())
  b.light(hot, lx, g + h + 0.12, lz, 0.13, 0.1, 0.22, rnd())
  b.part('dome', iron, lx, g + h + 0.21, lz, 0.24, 0.08, 0.24)
  // The cable: off the head, down the pin, and away along the ground in the stake's own line.
  const end = new V(0, floor(0, p.d * 0.5) + 0.04, p.d * 0.5)
  b.wire(ink, new V(lx, g + h * 0.95, lz), new V(0, g + 0.05, 0.25), 0.05, 0.035, 3)
  b.wire(ink, new V(0, g + 0.05, 0.25), end, 0.02, 0.04, 4)
}

// The old way: turves cut with the slane and built into a long clamp to dry, each course a little narrower, the
// sods laid across and their joints broken; the top course on edge to shed the rain.
function clamp(b: Brush, p: Prop, rnd: () => number, floor: Floor, near: boolean) {
  const { w, h, d } = p,
    rows = 4,
    course = h / rows
  for (let n = 0; n < rows; n++) {
    const across = w * (1 - n * 0.2),
      len = d * (1 - n * 0.08),
      sods = Math.max(2, Math.round(len / 0.5))
    for (let i = 0; i < sods; i++) {
      const z = -len / 2 + (i + 0.5) * (len / sods) + (n % 2 ? 0.12 : -0.12),
        base = Math.max(floor(-across * 0.3, z), floor(across * 0.3, z))
      for (const k of n === rows - 1 ? [0] : sides) {
        const x = n === rows - 1 ? 0 : k * across * 0.25
        const c = blend(peat[(i + n + (k > 0 ? 1 : 0)) % 4], 0x6b5844, rnd() * 0.25)
        b.box(
          c,
          x,
          base + course * (n + 0.5) - 0.04,
          z,
          across * (n === rows - 1 ? 0.5 : 0.48),
          course * 1.08,
          (len / sods) * 0.96,
          0,
          (rnd() - 0.5) * 0.14,
          (rnd() - 0.5) * 0.12,
        )
      }
    }
  }
  if (p.seed % 4 < 2 && near) {
    // The slane, left stuck in the end of the clamp: a long ash shaft, a crutch at the top, the narrow blade
    // with its wing driven in.
    const z = d * 0.5 + 0.18,
      g = floor(0, z)
    b.rod(0x8a6a4a, 0.1, g - 0.15, z, 0.35, g + 1.35, z + 0.32, 0.07)
    b.box(0x8a6a4a, 0.35, g + 1.37, z + 0.32, 0.36, 0.06, 0.06, 0.4)
    b.box(steel, 0.08, g + 0.06, z - 0.03, 0.16, 0.4, 0.04, 0, 0.17)
    b.box(steel, 0.17, g + 0.12, z - 0.03, 0.04, 0.28, 0.14, 0, 0.17)
  }
  // A few sods knocked off, lying at the foot.
  for (let i = 0; i < 3; i++) {
    const x = (rnd() < 0.5 ? -1 : 1) * (w * 0.55 + rnd() * 0.4),
      z = (rnd() - 0.5) * d * 0.8
    b.box(peat[i % 4], x, floor(x, z) + 0.08, z, 0.3, 0.16, 0.48, rnd() * 3, (rnd() - 0.5) * 0.3)
  }
}

// The machines' way: black peat cut in squared blocks, stacked square on a steel skid and strapped, with a
// tag lamp on the strap, waiting to be taken.
function blocks(b: Brush, p: Prop, rnd: () => number, floor: Floor, near: boolean) {
  const { w, h, d } = p,
    g = Math.max(floor(-w / 2, -d / 2), floor(w / 2, -d / 2), floor(-w / 2, d / 2), floor(w / 2, d / 2), floor(0, 0))
  // The skid: it rests on the high corner and is propped where the ground falls away.
  b.box(iron, 0, g + 0.08, 0, w, 0.16, d)
  for (const k of sides)
    for (const j of sides) {
      const x = k * w * 0.42,
        z = j * d * 0.42,
        f = floor(x, z)
      if (g - f > 0.05) b.box(iron, x, (g + f) / 2, z, 0.22, g - f + 0.04, 0.22)
    }
  const across = 3,
    along = Math.max(2, Math.round(d / 0.55)),
    tiers = Math.max(1, Math.round((h - 0.16) / 0.3)),
    bw = w / across,
    bd = d / along,
    bh = (h - 0.16) / tiers
  for (let t = 0; t < tiers; t++)
    for (let i = 0; i < across; i++)
      for (let j = 0; j < along; j++) {
        // The top tier is part taken: a gap where blocks have been lifted off.
        if (t === tiers - 1 && (i + j * 2 + p.seed) % 5 === 0) continue
        b.box(
          blackPeat[(i + j + t) % 3],
          (i - (across - 1) / 2) * bw,
          g + 0.16 + bh * (t + 0.5),
          (j - (along - 1) / 2) * bd,
          bw * 0.97,
          bh * 0.96,
          bd * 0.97,
        )
      }
  if (!near) return
  for (const j of [-0.3, 0.3]) {
    b.box(steel, 0, g + 0.16 + h * 0.5 - 0.08, j * d, w + 0.04, h - 0.16 + 0.04, 0.05)
    b.box(steel, 0, g + h + 0.01, j * d, w + 0.04, 0.03, 0.05)
  }
  b.light(hot, w / 2 + 0.03, g + h * 0.6, 0.3 * d, 0.03, 0.08, 0.14)
}

// A stag that lay down on the moor and was not moved: the spine along the ground, the ribs standing up out of
// the heather, the skull with its antlers at one end, leg bones pulled apart by the birds.
function bones(b: Brush, p: Prop, rnd: () => number, floor: Floor) {
  const { w, d } = p,
    f = d / 2,
    old = (t: number) => blend(bone, moss, t)
  const spine = (z: number) => floor(0, z) + 0.08
  for (let i = 0; i < 11; i++) {
    const z = -f * 0.75 + (i * (d * 0.62)) / 10
    b.part('oct', old(0.1 + rnd() * 0.2), 0, spine(z), z, 0.16, 0.14, 0.16, rnd())
    b.box(old(0.15), 0, spine(z) + 0.1, z, 0.04, 0.14, 0.06)
  }
  // Ribs: arcs over the spine, the first ones tallest, some broken off on the side the wind comes from.
  for (let i = 0; i < 7; i++) {
    const z = -f * 0.45 + i * 0.22,
      size = w * (0.85 - i * 0.06),
      y = floor(0, z) - 0.08
    if ((i + p.seed) % 4 === 1) {
      b.rod(old(0.2), 0, y + 0.18, z, size * 0.45, y + 0.5, z - 0.05, 0.05)
      b.rod(
        old(0.3),
        size * 0.7,
        floor(size * 0.7, z + 0.2) + 0.03,
        z + 0.2,
        size * 0.95,
        floor(size * 0.95, z + 0.1) + 0.03,
        z + 0.1,
        0.05,
      )
    } else
      b.part(
        'arc',
        old(0.08 + rnd() * 0.2),
        0,
        y + 0.1,
        z,
        size,
        size * 0.85,
        0.7,
        0,
        (rnd() - 0.5) * 0.15,
        (rnd() - 0.5) * 0.1,
      )
  }
  // The pelvis at the tail end, and the skull at the head, its antlers swept back.
  const tz = f * 0.62
  b.part('wedge', old(0.2), 0, floor(0, tz) + 0.18, tz, 0.5, 0.26, 0.38, 0, 0.1)
  const hz = -f * 0.88,
    hy = floor(0, hz) + 0.1
  b.part('oct', old(0.05), 0.06, hy, hz, 0.28, 0.22, 0.52, 0.2, 0.5)
  b.box(ink, 0.12, hy + 0.04, hz - 0.08, 0.05, 0.06, 0.08)
  for (const k of sides) {
    const root = new V(k * 0.04, hy + 0.03, hz + 0.06),
      bend = new V(k * 0.42, hy + 0.6, hz + 0.32),
      tip = new V(k * 0.55, hy + 0.95, hz + 0.72)
    b.rod(old(0.12), root.x, root.y, root.z, bend.x, bend.y, bend.z, 0.06)
    b.rod(old(0.15), bend.x, bend.y, bend.z, tip.x, tip.y, tip.z, 0.045)
    for (const t of [0.35, 0.7]) {
      const q = t < 0.5 ? root.clone().lerp(bend, 0.7) : bend.clone().lerp(tip, 0.4)
      b.rod(old(0.18), q.x, q.y, q.z, q.x + k * 0.05, q.y + 0.28, q.z - 0.18, 0.035)
    }
  }
  // Leg bones, scattered.
  for (let i = 0; i < 4; i++) {
    const x = (rnd() - 0.5) * w * 1.6,
      z = (rnd() - 0.5) * d * 0.8,
      a = rnd() * PI,
      l = 0.45 + rnd() * 0.25,
      x1 = x + cos(a) * l,
      z1 = z + sin(a) * l
    b.rod(old(0.25), x, floor(x, z) + 0.04, z, x1, floor(x1, z1) + 0.04, z1, 0.06)
  }
}

// A section of the boat's side, keel to gunwale: where the edges of its strakes come, out from the middle line (of half
// the beam) and up (of the depth). Round in the bilge, nearly upright at the top.
const SIDE = [
  [0.06, 0],
  [0.46, 0.1],
  [0.76, 0.34],
  [0.93, 0.66],
  [1, 1],
] as const
const strakes = SIDE.length - 1

// A clinker-built boat, pointed at both ends, keel down and listing on a stone. The side turned up is stove in: two strakes
// gone between the ribs, one board hanging inside, the end of the top strake sprung off its post and the thwart there
// let go. The oars are long gone.
function boat(b: Brush, p: Prop, rnd: () => number, floor: Floor, near: boolean) {
  const { w, h, d } = p,
    f = d / 2,
    r = w / 2,
    rope = 0x6e6150,
    grey = 0x8d8a80
  // The keel lies along the ground, on its middle or its ends, whichever is higher, and is bedded in a little.
  const fore = floor(0, -f * 0.9),
    aft = floor(0, f * 0.9),
    trim = -atan2(aft - fore, f * 1.8),
    g = max(floor(0, 0), (fore + aft) / 2) - 0.03
  // It lies over to the side the ground falls to; on the level, to either.
  const fall = floor(r, 0) - floor(-r, 0),
    list = 0.16 * (abs(fall) > 0.08 ? Math.sign(fall) : p.seed % 2 ? 1 : -1),
    low = list > 0 ? -1 : 1
  // An edge `j` strakes up, `u` of the way from amidships to an end (the stem at -1), on side `k`. The strakes sweep up to
  // the posts and close on them.
  const edge = (k: number, j: number, u: number) => {
    const [out, up] = SIDE[j],
      t = j / strakes,
      e = abs(u)
    return new V(
      k * r * sqrt(max(0, 1 - e ** 2.4)) * out,
      0.1 + (h - 0.1) * mix(up, t, e ** 3) * (1 + 0.2 * e * e),
      u * f * (0.93 + 0.07 * t),
    )
  }
  // A board from one point to another, `tall` up the side of the boat, which runs along `rise` there.
  const plank = (c: number, a: V, e: V, rise: V, k: number, tall: number, over = 0.03) => {
    const run = e.clone().sub(a),
      flat = hypot(run.x, run.z),
      turn = atan2(run.x, run.z),
      side = new V(cos(turn), 0, -sin(turn)),
      top = run.clone().normalize().cross(side)
    // Each laps over the one below it, its lower edge standing out.
    const roll = atan2(-rise.dot(side), rise.dot(top)) + k * 0.09
    b.box(
      c,
      (a.x + e.x) / 2,
      (a.y + e.y) / 2,
      (a.z + e.z) / 2,
      0.06,
      tall,
      run.length() + over,
      -turn,
      roll,
      -atan2(run.y, flat),
    )
  }
  const root = p.p.clone()
  root.y += g
  b.place(root, p.yaw, trim, list)
  // Keel and posts.
  b.box(tar, 0, 0.08, 0, 0.17, 0.18, d * 0.93)
  b.rod(wood, 0, 0.03, -f * 0.92, 0, h * 1.32, -f * 1.04, 0.15, false, 'box')
  b.rod(wood, 0, 0.03, f * 0.92, 0, h * 1.22, f * 1.035, 0.14, false, 'box')
  // Stations closer together towards the ends, where the sides turn in.
  const n = 8,
    at = (i: number) => sin(((i / n) * 2 - 1) * PI * 0.5),
    // How much of a strake is left at the hole: a stub on its fore side, its aft side, or no hole there.
    stub = (k: number, j: number, i: number) =>
      k === low || j < 2 ? undefined : i === 5 ? 'aft' : i === 4 && j === 2 ? 'fore' : undefined
  for (const k of sides)
    for (let j = 0; j < strakes; j++) {
      const c = j === strakes - 1 ? board : blend(wood, tar, [0.55, 0.42, 0.2][j])
      for (let i = 0; i < n; i++) {
        const a0 = edge(k, j, at(i)),
          a1 = edge(k, j + 1, at(i)),
          e0 = edge(k, j, at(i + 1)),
          e1 = edge(k, j + 1, at(i + 1)),
          a = a0.clone().lerp(a1, 0.5),
          e = e0.clone().lerp(e1, 0.5),
          rise = a1.clone().sub(a0).add(e1).sub(e0),
          tall = rise.length() / 2 + 0.06,
          worn = blend(c, grey, rnd() * 0.22),
          sprung = k !== low && j === strakes - 1 && i === n - 1
        const left = stub(k, j, i)
        if (left) {
          // Split along its grain, so the stub ends in two lengths.
          const up = rise.clone().multiplyScalar(0.115)
          for (const s of sides) {
            const q = a.clone().lerp(e, left === 'fore' ? 0.3 + s * 0.09 : 0.66 + s * 0.1),
              [x, y] = left === 'fore' ? [a, q] : [q, e]
            plank(worn, x.clone().addScaledVector(up, s), y.clone().addScaledVector(up, s), rise, k, tall * 0.5)
          }
          continue
        }
        if (sprung) e.add(new V(k * 0.2, 0.05, 0.02))
        plank(worn, a, e, rise, k, tall)
        // The rail along the top strake, gone where the strake has sprung.
        if (j === strakes - 1 && !sprung)
          b.rod(blend(board, grey, 0.35), a1.x, a1.y, a1.z, e1.x, e1.y, e1.z, 0.085, false, 'box')
      }
    }
  // The board that was stove in, still held at its forward end, its other end down in the bilge.
  const held = edge(-low, 2, at(4)).lerp(edge(-low, 3, at(4)), 0.5)
  plank(blend(wood, tar, 0.25), held, new V(-low * r * 0.34, 0.27, f * 0.42), new V(-low * 0.25, 1, 0), -low, 0.2)
  // Thwarts, let into the sides. The last has let go at its high end.
  for (const u of [-0.45, 0, 0.45]) {
    const end = edge(1, 3, u),
      y = end.y + 0.02
    if (u > 0) {
      const from = new V(low * end.x, y, 0),
        to = new V(-low * end.x * 0.5, 0.27, 0)
      const run = to.clone().sub(from).multiplyScalar(low)
      b.box(board, (from.x + to.x) / 2, (from.y + to.y) / 2, end.z, run.length(), 0.06, 0.25, 0, atan2(-run.y, -run.x))
    } else b.box(blend(board, grey, 0.2), 0, y, end.z, end.x * 2, 0.06, 0.26)
  }
  // What has washed and blown into the bilge, and what grows in it.
  b.part('ico', blend(peat[1], moss, 0.45), low * 0.14, 0.21, f * 0.1, 0.5, 0.12, f * 0.95)
  // Ribs, bent to the inside of the planking. They stand bare in the hole, so they are drawn from far off as well.
  for (const u of [-0.72, -0.4, -0.13, 0.13, 0.46, 0.78])
    for (const k of sides) {
      let last = edge(k, 0, u)
      for (let j = 1; j <= strakes; j++) {
        const q = edge(k, j, u)
        q.x -= k * 0.05
        q.y += j === strakes ? 0 : 0.03
        b.rod(blend(wood, tar, 0.45), last.x, last.y, last.z, q.x, q.y, q.z, 0.055, false, 'box')
        last = q
      }
    }
  if (near) {
    // One of the bottom boards, and the pins the oars worked against.
    b.box(blend(board, tar, 0.3), -low * 0.14, 0.215, -f * 0.12, 0.2, 0.04, d * 0.5, 0.03)
    for (const k of sides)
      for (const u of [-0.24, -0.16]) {
        const q = edge(k, strakes, u)
        b.rod(wood, q.x, q.y - 0.03, q.z, q.x, q.y + 0.13, q.z, 0.035)
      }
    b.part('ring', rope, 0, h * 1.12, -f * 1.022, 0.27, 0.27, 0.7, 0, 0, PI / 2)
  }
  const head = b.world(0, h * 1.12, -f * 1.022 - 0.1)
  // Under the turn of the bilge on the low side, a point of the planking, in the boat's own upright axes.
  const bilge = edge(low, 2, 0.17),
    under = b.world(bilge.x, bilge.y, bilge.z)
  b.place(p.p, p.yaw)
  // The stone that keeps it from rolling, big enough to reach from the ground to the planks.
  const [sx, sz] = local(p, under.x, under.z),
    foot = floor(sx, sz) - 0.08,
    tall = max(0.16, under.y - p.p.y - foot)
  b.part('orb', stone[p.seed % 4], sx, foot + tall / 2, sz, 0.5, tall, 0.62, rnd())
  if (!near) return
  // The rope from the stem to a ring in the turf.
  const [hx, hz] = local(p, head.x, head.z),
    ring = new V(0.4, floor(0.4, -f - 1.6) + 0.02, -f - 1.6)
  b.wire(rope, new V(hx, head.y - p.p.y, hz), ring, 0.12, 0.04, 6)
  b.part('ring', iron, ring.x, ring.y, ring.z, 0.22, 0.22, 0.6, 0, 0, PI / 2)
}

// A harvester, one of the machines still working the bog, that stopped where it stood and sank: its disc of a
// body down in the peat to the rim, three legs thrown out flat and the fourth snapped, the grinding arms fallen
// forward with their drums half buried, one stack broken, the eye dark. Long enough ago for moss on its back
// and peat drifted against its windward side. The box the map collides with is the body's; legs and arms lie
// low outside it.
function hulk(b: Brush, p: Prop, rnd: () => number, floor: Floor, near: boolean) {
  const ochre = 0xc28a36,
    dull = blend(ochre, 0x6b5844, 0.35),
    sink = 0.45,
    g = floor(0, 0) - sink
  // The ground under a point, measured from the sunk body's own zero.
  const under = (x: number, z: number) => floor(x, z) - g
  b.translate(0, g, 0)
  b.part('cylinder', ink, 0, 0.25, 0, 2.6, 0.5, 2.6)
  b.part('cylinder', dull, 0, 0.75, 0, 3, 1, 3)
  b.part('dome', ink, 0, 1.7, 0.1, 2.8, 1, 2.8)
  b.part('ico', moss, -0.3, 2.12, 0.3, 1.5, 0.22, 1.3, rnd())
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + rnd()
    b.box(rust, cos(a) * 1.48, 0.95 - rnd() * 0.3, sin(a) * 1.48, 0.06, 0.4 + rnd() * 0.3, 0.3, -a)
  }
  // One stack still standing, its lamp out; the other snapped off and lying on the back.
  b.part('taper', ink, 0.72, 2.3, 0.7, 0.38, 1.0, 0.38)
  b.part('ring', steel, 0.72, 2.8, 0.7, 0.42, 0.42, 1.4, 0, 0, PI / 2)
  b.part('orb', 0x2a3038, 0.72, 2.8, 0.7, 0.22, 0.12, 0.22)
  b.part('taper', ink, -0.72, 2.1, 0.7, 0.38, 0.45, 0.38)
  b.rod(ink, -0.4, 2.2, 1.1, 0.5, 1.95, 1.75, 0.3, false, 'taper')
  // The eye, dark and cracked.
  b.part('cylinder', iron, 0, 0.9, -1.4, 1.1, 0.6, 1.1, 0, 0, PI / 2)
  b.part('ring', steel, 0, 0.9, -1.72, 1, 1, 0.9)
  b.part('orb', 0x1a2228, 0, 0.9, -1.68, 0.56, 0.56, 0.4)
  b.box(steel, 0.1, 0.95, -1.9, 0.04, 0.4, 0.02, 0, 0.6)
  // The grinding arms, fallen forward, their drums in the peat.
  for (const k of sides) {
    const hx = k * 1.85,
      hz = -2.3,
      hy = under(hx, hz) + 0.15
    b.limb(iron, k * 1.3, 0.75, -0.5, hx, hy + 0.35, hz + 0.3, 0.5, steel)
    b.part('cylinder', steel, hx, hy, hz, 1.05, 0.8, 1.05, 0, PI / 2 + k * 0.2)
    for (let j = 0; j < 3; j++) {
      const a = 0.6 + j * 0.9
      b.part('spike', ochre, hx, hy + sin(a) * 0.55, hz + cos(a) * 0.55, 0.2, 0.4, 0.2, 0, 0, a - PI / 2)
    }
  }
  // The legs, thrown out; the one on the broken side has lost its shin, which lies apart in the grass.
  const broken = p.seed % 4
  for (let j = 0; j < 4; j++) {
    const a = PI / 4 + (j * PI) / 2,
      cx = cos(a),
      cz = sin(a)
    const hip = new V(cx * 1.05, 0.55, cz * 1.05),
      knee = new V(cx * 2.05, under(cx * 2.05, cz * 2.05) + 0.7, cz * 2.05),
      foot = new V(cx * 3, under(cx * 3, cz * 3) + 0.12, cz * 3)
    b.rod(steel, hip.x, hip.y, hip.z, knee.x, knee.y, knee.z, 0.5, false, 'taper')
    b.part('orb', rust, knee.x, knee.y, knee.z, 0.42)
    if (j === broken) {
      const lx = cx * 2.6 - cz * 1.2,
        lz = cz * 2.6 + cx * 1.2
      b.rod(iron, knee.x, knee.y - 0.1, knee.z, knee.x + cx * 0.3, knee.y - 0.35, knee.z + cz * 0.3, 0.3)
      b.rod(
        iron,
        lx,
        under(lx, lz) + 0.14,
        lz,
        lx + cx * 1.1,
        under(lx + cx * 1.1, lz + cz * 1.1) + 0.12,
        lz + cz * 1.1,
        0.34,
        false,
        'taper',
      )
      continue
    }
    b.rod(iron, knee.x, knee.y, knee.z, foot.x, foot.y, foot.z, 0.4, false, 'taper')
    b.part('dome', dull, foot.x, foot.y - 0.08, foot.z, 1.1, 0.36, 1.1)
  }
  // Peat drifted against the windward side.
  for (let i = 0; i < 3; i++) {
    const a = PI * 0.85 + (i - 1) * 0.5,
      x = cos(a) * 1.5,
      z = sin(a) * 1.5
    b.part('dome', blend(peat[i], moss, 0.3), x, under(x, z) - 0.05, z, 1.6, 0.7 + rnd() * 0.2, 1.3, -a)
  }
  if (near) b.wire(ink, new V(1.2, 0.6, 0.9), new V(2.4, under(2.4, 1.8) + 0.03, 1.8), 0.15, 0.07, 5)
  b.translate(0, -g, 0)
}
