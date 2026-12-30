import { HOUSE, type Landscape, type Prop } from '../ui/map'
import { Brush, blend, ink, iron, rust, sides } from '../render/paint'
import { surround } from './lived'
import { PI, abs, cos, max, seeded, sin, TAU } from '../game/math'

// The village's cottages, built the way a mason would: a wall of real thickness with the windows and the door
// cut through it, so each opening has a deep reveal; stone quoins at the corners, a lintel and a sill to every
// opening; a slate roof with a ridge, rafter tails and a gutter; a chimney with pots. Then the years: the
// render peeling off to the stone, a shutter hanging by one hinge, a broken pane with a curtain still behind
// it, a hole in the roof with the rafters showing, slates fallen in the grass, ivy and docks at the foot.
// Nothing here is solid: the collision box is the same one the plain cottage had.

const wood = 0x614239,
  board = 0x89705a,
  slate = 0x344051,
  rock = 0x736e64,
  darkStone = 0x46474a,
  pale = 0xa7a28f
// Limewash and render, in the faded colours the houses were painted in.
const washes = [0xb4ac91, 0xa3a794, 0xb49b7c, 0x9fa8a5, 0xb19a90]
const shutters = [0x6a4a3c, 0x56604f, 0x4f5b6a, 0x7a4a40]
const stones = [0x585959, 0x72726a, 0x66635d, 0x7f786d, 0x858777, 0x45494c, 0x525858]
const ivy = [0x2f4a2e, 0x3d5f33, 0x55763a, 0x6b8a43, 0x2a3f2b]
const lean = 0.54,
  { wall: T, floor: FLOOR } = HOUSE

interface Hole {
  x0: number
  x1: number
  y0: number
  y1: number
}
// The pieces of a wall that are left when its openings are cut out: strips between the openings' edges,
// each broken only where an opening crosses it.
export function pieces(len: number, top: number, holes: Hole[]) {
  const xs = [...new Set([-len / 2, len / 2, ...holes.flatMap((h) => [h.x0, h.x1])])]
    .filter((x) => x >= -len / 2 - 1e-6 && x <= len / 2 + 1e-6)
    .sort((a, b) => a - b)
  const out: Hole[] = []
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i],
      b = xs[i + 1],
      mid = (a + b) / 2
    if (b - a < 0.02) continue
    let y = 0
    const cut = holes.filter((h) => h.x0 <= mid && h.x1 >= mid).sort((p, q) => p.y0 - q.y0)
    for (const h of cut) {
      if (h.y0 > y + 0.01) out.push({ x0: a, x1: b, y0: y, y1: h.y0 })
      y = max(y, h.y1)
    }
    if (y < top - 0.01) out.push({ x0: a, x1: b, y0: y, y1: top })
  }
  return out
}

interface Ctx {
  m: Landscape
  b: Brush
  p: Prop
  near: boolean
  rnd: () => number
  wash: number
  ruin: boolean
  r: number
  f: number
  h: number
}
// Draw in a wall's own axes: +z out of the wall, x along it.
function frame(c: Ctx, x: number, z: number, yaw: number, draw: () => void) {
  c.b.place(c.p.p, c.p.yaw).translate(x, 0, z, yaw)
  draw()
  c.b.place(c.p.p, c.p.yaw)
}
function floorAt(c: Ctx) {
  return (x: number, z: number) => {
    const q = c.b.world(x, 0, z)
    return c.m.ground(q.x, q.z) - c.p.p.y
  }
}

// A tone is used to index the palettes of stone, glass, sash and shutter, so it has to be a whole number from
// 0 up: a house whose seed is 0 once had a jamb stone and a sash come out black from an index of -1.
export const toneOf = (n: number) => ((n % 84) + 84) % 84

// A window with the whole depth of the wall round it: sash and mullions set back at the inner face, a stone
// sill that carries the drip, a lintel, and one of the ways such a window ends up.
function window(c: Ctx, o: Hole, mode: number, tone0: number) {
  const { b, near, rnd, ruin } = c
  // The tone picks stones, glass, sash and shutter colours by index, so it must never be negative: a house whose
  // seed is 0 had a jamb stone and a sash that came out black.
  const tone = toneOf(tone0)
  const W = o.x1 - o.x0,
    H = o.y1 - o.y0,
    u = (o.x0 + o.x1) / 2,
    y = (o.y0 + o.y1) / 2
  // The inner face the glass lies on is T behind the wall's face.
  const z = -T + 0.04
  // Dark behind the glass; a ruin has no inside left to be dark, only the room open to the sky.
  if (!ruin) b.box(0x0e1822, u, y, -T + 0.01, W + 0.02, H + 0.02, 0.06)
  const glass = [0x1a2a39, 0x22364a, 0x2f4659, 0x16232f]
  if (!ruin && mode !== 3) {
    // Four panes; the sky lies across the upper ones.
    for (let i = 0; i < 4; i++) {
      const gx = u + ((i % 2) - 0.5) * (W / 2 - 0.02),
        gy = y + (i < 2 ? 0.5 : -0.5) * (H / 2 - 0.02)
      if (mode === 1 && i === 0) {
        // Broken: nothing in the frame, a curtain still hanging behind, and shards in the corners.
        b.box(0x0b1219, gx, gy, z - 0.05, W / 2 - 0.05, H / 2 - 0.05, 0.05)
        b.box(blend(0x8c5a4a, 0x6a4a3c, rnd()), gx - 0.1, gy + 0.05, z - 0.01, W / 2 - 0.2, H / 2 - 0.12, 0.03, 0, 0.08)
        for (let s = 0; s < 3; s++)
          b.part(
            'wedge',
            0x7e97a4,
            gx + (rnd() - 0.5) * (W / 2 - 0.1),
            gy + (s % 2 ? 1 : -1) * (H / 4 - 0.06),
            z + 0.03,
            0.09,
            0.13,
            0.03,
            rnd() * 3,
            0,
            rnd() * 3,
          )
        continue
      }
      const sky = i < 2 ? 0.38 : 0.08
      b.box(
        blend(glass[(i + tone) % 4], 0x6d8a9c, sky + (mode === 2 ? 0.1 : 0)),
        gx,
        gy,
        z,
        W / 2 - 0.05,
        H / 2 - 0.05,
        0.05,
      )
    }
    // A streak of the day across the glass.
    if (near) b.box(0x7f9aa8, u - 0.12, y + 0.12, z + 0.03, 0.06, H * 0.55, 0.02, 0, 0.5)
  } else if (mode === 3) {
    b.box(0x0b1219, u, y, z, W - 0.04, H - 0.04, 0.05)
  } else {
    // A ruin: the window is a hole to the dark and the sky beyond.
    b.box(0x0a1017, u, y, z - 0.02, W, H, 0.05)
  }
  if (near) {
    // The sash: frame, cross and meeting rail, painted once.
    const sash = [0x8a8473, 0x6b6a5e, 0x7a6e5a][tone % 3]
    for (const s of sides) {
      b.box(sash, u + s * (W / 2 - 0.05), y, z + 0.05, 0.1, H, 0.09)
      b.box(sash, u, y + s * (H / 2 - 0.05), z + 0.05, W, 0.1, 0.09)
    }
    b.box(sash, u, y, z + 0.06, 0.06, H - 0.1, 0.07)
    b.box(sash, u, y, z + 0.06, W - 0.1, 0.06, 0.07)
    // A dead plant in a pot on the inner sill.
    if (!ruin && mode === 0 && tone % 2) {
      b.part('cylinder', 0x874e40, u + W * 0.25, o.y0 + 0.1, z + 0.18, 0.2, 0.2, 0.2)
      for (let s = 0; s < 4; s++)
        b.rod(
          0x6f6444,
          u + W * 0.25,
          o.y0 + 0.2,
          z + 0.18,
          u + W * 0.25 + (s - 1.5) * 0.07,
          o.y0 + 0.5 + 0.1 * (s % 2),
          z + 0.2,
          0.025,
          false,
          'cone',
        )
    }
  }
  // Sill: a slab proud of the wall, worn at its lip. Lintel: one long stone over the opening.
  b.box(blend(rock, pale, 0.3), u, o.y0 - 0.08, 0.13, W + 0.55, 0.16, 0.5)
  b.box(blend(rock, pale, 0.15), u, o.y0 - 0.2, 0.04, W + 0.4, 0.07, 0.3)
  b.box(blend(darkStone, rock, 0.5), u, o.y1 + 0.16, 0.05, W + 0.75, 0.32, 0.2)
  if (near) {
    // Stones standing either side of the opening, long and short.
    for (let i = 0; i < 3; i++)
      for (const s of sides)
        b.box(
          stones[(i * 2 + (s > 0 ? 1 : 0) + tone) % 7],
          u + s * (W / 2 + 0.1),
          o.y0 + 0.3 + i * (H / 3),
          0.05,
          i % 2 ? 0.28 : 0.4,
          H / 3 - 0.04,
          0.18,
        )
  }
  // Shutters.
  if (ruin || mode === 3) return
  const col = shutters[(tone + c.p.seed) % 4],
    sw = W / 2 + 0.02
  const leaf = (cx: number, yaw: number, roll: number, pitch: number, zz: number) => {
    b.box(col, cx, y, zz, sw, H + 0.06, 0.07, yaw, roll, pitch)
    for (let s = 0; s < 3; s++)
      b.box(
        blend(col, 0x2a211f, 0.15 + 0.1 * s),
        cx + (s - 1) * (sw / 3),
        y,
        zz + 0.01,
        sw / 3 - 0.03,
        H + 0.04,
        0.075,
        yaw,
        roll,
        pitch,
      )
    b.box(blend(col, 0x1a1514, 0.5), cx, y + H * 0.3, zz + 0.05, sw, 0.07, 0.04, yaw, roll, pitch)
    b.box(blend(col, 0x1a1514, 0.5), cx, y - H * 0.3, zz + 0.05, sw, 0.07, 0.04, yaw, roll, pitch)
  }
  if (mode === 0) {
    // Folded back against the wall, the left one hanging off its top hinge.
    leaf(u - W / 2 - sw / 2 - 0.1, -0.12, 0, 0, 0.08)
    leaf(u + W / 2 + sw / 2 + 0.12, 0.1, 0.5, 0.0, 0.1)
  } else if (mode === 1) {
    leaf(u - W / 2 - sw / 2 - 0.1, 0.05, 0, 0, 0.08)
    // Shut, with its mate gone.
    leaf(u + sw / 2 - 0.03, 0, 0, 0, 0.12)
  } else {
    // Boarded over, planks nailed on at slants.
    for (let i = 0; i < 4; i++)
      b.box(
        blend(board, 0x4a3a30, rnd() * 0.5),
        u + (rnd() - 0.5) * 0.15,
        y - H * 0.38 + i * (H * 0.26),
        0.12 + 0.015 * i,
        W + 0.5,
        0.2,
        0.06,
        0,
        (rnd() - 0.5) * 0.2,
      )
  }
}

// The door: stone jambs in long and short, a heavy lintel, two worn steps, planks hung on straps, standing
// shut, ajar, or gone.
function door(c: Ctx, o: Hole, mode: number) {
  const { b, near, rnd, ruin } = c
  const W = o.x1 - o.x0,
    H = o.y1
  if (!ruin) b.box(0x0b1219, 0, H / 2, -T + 0.02, W, H, 0.06)
  for (const s of sides) {
    const n = near ? 5 : 1
    for (let i = 0; i < n; i++) {
      const hh = H / n
      b.box(
        stones[(i + (s > 0 ? 3 : 0)) % 7],
        s * (W / 2 + 0.17),
        hh * (i + 0.5),
        0.06,
        i % 2 ? 0.44 : 0.62,
        hh - 0.04,
        0.2,
      )
    }
  }
  b.box(blend(rock, darkStone, 0.2), 0, H + 0.2, 0.06, W + 1.3, 0.4, 0.28)
  if (near) {
    for (const s of sides) b.part('wedge', rock, s * 0.45, H + 0.48, 0.08, 0.5, 0.18, 0.2, 0, 0, 0)
    b.box(pale, 0, H + 0.45, 0.08, 0.5, 0.14, 0.2)
  }
  // Steps worn hollow in the middle.
  b.box(blend(rock, pale, 0.25), 0, 0.09, 0.5, W + 0.55, 0.18, 0.8)
  b.box(blend(rock, pale, 0.1), 0, 0.04, 1.15, W + 0.3, 0.1, 0.6, 0.05)
  // Where the ground falls away in front of the door, the plinth is carried out under the steps in one plain
  // block, so they stand on it and do not hang in the air.
  const g = floorAt(c)
  let low = 0
  for (const x of [-(W + 0.55) / 2, 0, (W + 0.55) / 2]) for (const z of [0.1, 0.8, 1.45]) low = Math.min(low, g(x, z))
  if (low < -0.04) b.box(rock, 0, low / 2 - 0.1, 0.76, W + 0.5, -low + 0.2, 1.36)
  if (!ruin && mode === 2) {
    // Gone: only a hinge strap still on the post, and the dark inside.
    b.box(iron, -W / 2 + 0.1, H * 0.7, -T + 0.12, 0.34, 0.07, 0.05)
    return
  }
  // A ruin's door is broken: what is left of the leaf hangs open into the room, its planks snapped off
  // at different heights, and the gap stands clear to walk through.
  const open = ruin ? 1.2 + rnd() * 0.25 : mode === 1 ? 0.9 : 0,
    leafW = W - 0.06,
    hx = -W / 2 + 0.03
  const cols = [0x523833, 0x614239, 0x4a3430, 0x5c4034, 0x6b4c3b]
  const z = -T + 0.14
  const place = (lx: number, ly: number, lz: number, w: number, h: number, d: number, col: number) => {
    // A leaf hinged at its left edge and swung out by `open`.
    const px = lx - hx,
      pz = lz - z
    b.box(col, hx + px * cos(open) + pz * sin(open), ly, z - px * sin(open) + pz * cos(open), w, h, d, open)
  }
  if (ruin) {
    // Three planks still on the hinge side, each snapped at its own height; the rest lie on the step.
    const w = leafW / 5,
      tops = [0.96, 0.7 + rnd() * 0.2, 0.42 + rnd() * 0.2]
    for (let i = 0; i < 3; i++) {
      const col = blend(cols[(i + c.p.seed) % 5], 0x2a2422, 0.3)
      place(hx + (i + 0.5) * w, (H * tops[i]) / 2 + 0.03, z, w - 0.02, H * tops[i] - 0.06, 0.09, col)
    }
    place(hx + 1.5 * w, H * 0.22, z + 0.06, 3 * w, 0.1, 0.05, rust)
    place(hx + w, H * 0.6, z + 0.06, 2 * w, 0.1, 0.05, rust)
    b.box(blend(cols[c.p.seed % 5], 0x2a2422, 0.3), 0.22, 0.215, 0.5, 0.26, 0.07, 0.7, 0.5)
    b.box(blend(cols[(c.p.seed + 2) % 5], 0x2a2422, 0.4), -0.3, 0.21, 0.52, 0.24, 0.06, 0.6, -0.35)
    return
  }
  for (let i = 0; i < 5; i++) {
    const w = leafW / 5
    place(hx + (i + 0.5) * w, H / 2, z, w - 0.02, H - 0.06 - 0.05 * (i % 2), 0.09, cols[(i + c.p.seed) % 5])
  }
  place(hx + leafW / 2, H * 0.78, z + 0.06, leafW, 0.1, 0.05, 0x1a1c20)
  place(hx + leafW / 2, H * 0.22, z + 0.06, leafW, 0.1, 0.05, 0x1a1c20)
  place(hx + leafW - 0.18, H * 0.48, z + 0.08, 0.1, 0.1, 0.05, 0x8a7a54)
}

function quoins(c: Ctx) {
  const { b, p, r, f, h, rnd, near } = c
  b.place(p.p, p.yaw)
  for (const k of sides)
    for (const j of sides) {
      if (!near) {
        b.box(blend(rock, darkStone, 0.2), k * (r - 0.14), h / 2, j * (f - 0.14), 0.7, h, 0.7)
        continue
      }
      const n = Math.ceil(h / 0.62)
      for (let i = 0; i < n; i++) {
        const hh = h / n,
          long = i % 2 === 0,
          c0 = blend(stones[(i * 3 + (k + 1) + (j + 1) * 2 + p.seed) % 7], c.wash, 0.5)
        if (rnd() < 0.08) continue
        b.box(
          blend(c0, 0x2c3036, 0.04 + 0.08 * rnd()),
          k * (r - (long ? 0.3 : 0.15)),
          hh * (i + 0.5),
          j * (f - (long ? 0.15 : 0.3)),
          long ? 0.7 : 0.4,
          hh - 0.03,
          long ? 0.4 : 0.7,
          (rnd() - 0.5) * 0.03,
          (rnd() - 0.5) * 0.02,
        )
      }
    }
}

// The point on a roof slope: u from the ridge (0) to the eave (1), v along the house, lift off the slate.
function slope(c: Ctx, k: number, u: number, v: number, lift: number): [number, number, number] {
  const { r, h } = c,
    L = r * 1.2 + 0.34,
    a = lean
  const cx = k * r * 0.51,
    cy = h + r * 0.296
  const t = (u - 0.5) * L
  return [cx + k * cos(a) * t + k * sin(a) * lift, cy - sin(a) * t + cos(a) * lift, v]
}

function roof(c: Ctx) {
  const { b, p, r, f, h, rnd, near, m } = c,
    d = p.d
  const L = r * 1.2 + 0.34
  const gnd = floorAt(c)
  const holeSide = p.seed % 2 ? 1 : -1,
    hole = p.seed % 3 !== 1
  for (const k of sides) {
    const [cx, cy] = slope(c, k, 0.5, 0, 0)
    b.part('slate', slate, cx, cy, 0, L, 0.34, d + 0.84, 0, -k * lean)
    // Verge and eave: the slates stand proud at the gable, a lip of drip course on the eave.
    for (const j of sides) {
      const e = slope(c, k, 0.5, j * (f + 0.44), 0.18)
      b.box(blend(slate, 0x56606b, 0.2), e[0], e[1], e[2], L, 0.1, 0.14, 0, -k * lean)
    }
    const lip = slope(c, k, 1, 0, 0.1)
    b.box(blend(slate, 0x56606b, 0.15), lip[0], lip[1], 0, 0.2, 0.16, d + 0.86, 0, -k * lean)
    b.box(wood, k * r * 1.04, h - 0.09, 0, 0.21, 0.3, d + 0.87)
    if (near) {
      // Rafter tails under the eave, and a barge board along each gable end.
      for (let z = -f + 0.1; z < f; z += 0.72)
        b.box(wood, k * (r * 1.04 + 0.04), h - 0.3, z, 0.2, 0.18, 0.2, 0, -k * lean * 0.3)
      for (const j of sides) {
        const a = slope(c, k, 0.02, j * (f + 0.44), 0.26),
          e = slope(c, k, 1.0, j * (f + 0.44), 0.26)
        const dead = c.ruin ? false : p.seed % 5 === 3 && k === holeSide && j === 1
        if (!dead) b.rod(blend(wood, 0x3a2f2c, 0.3), a[0], a[1], a[2], e[0], e[1], e[2], 0.18)
        else {
          const mid = slope(c, k, 0.55, j * (f + 0.44), 0.26)
          b.rod(blend(wood, 0x3a2f2c, 0.3), a[0], a[1], a[2], mid[0], mid[1], mid[2], 0.18)
          b.rod(0x3a2f2c, mid[0], mid[1], mid[2], mid[0] + k * 0.6, mid[1] - 0.9, mid[2], 0.14)
        }
      }
      // A gutter along the eave, rusted at its joins, and a downpipe at the corner.
      const g = slope(c, k, 1, 0, -0.12)
      b.rod(
        blend(iron, rust, 0.35),
        g[0] + k * 0.12,
        g[1] - 0.12,
        -f - 0.4,
        g[0] + k * 0.12,
        g[1] - 0.12,
        f + 0.4,
        0.15,
      )
      for (let z = -f; z <= f + 0.1; z += f * 0.8)
        b.part('cylinder', rust, g[0] + k * 0.12, g[1] - 0.12, z, 0.2, 0.18, 0.2, 0, 0, PI / 2)
      // The downpipe: a head at the gutter's end, a swan-neck in under the eave, then straight down the wall
      // on clips, ending in a shoe over the grass. It hangs from the gutter, so it does not read as a post.
      const pipe = blend(iron, rust, 0.25),
        px = k * (r + 0.13),
        pz = f - 0.35,
        out = g[0] + k * 0.12
      b.box(pipe, out, g[1] - 0.2, pz, 0.26, 0.24, 0.26)
      b.rod(pipe, out, g[1] - 0.2, pz, px, h - 0.7, pz, 0.1)
      b.rod(pipe, px, h - 0.7, pz, px, 0.3, pz, 0.1)
      b.rod(pipe, px, 0.3, pz, px + k * 0.3, 0.12, pz, 0.1)
      for (const y of [1.0, 2.2, h - 0.9]) b.box(0x3a3128, k * (r + 0.05), y, pz, 0.12, 0.08, 0.18)
    }
  }
  // The ridge: capping stones along it, one gone, one slipped.
  const n = Math.ceil((d + 0.88) / 0.66)
  for (let i = 0; i < n; i++) {
    if (!near && i % 2) continue
    const z = -(d + 0.88) / 2 + (i + 0.5) * ((d + 0.88) / n)
    if (near && (i === 3 || i === n - 2) && p.seed % 2) continue
    const top = slope(c, 1, 0, z, 0.2)
    b.box(
      blend(0x4a5460, 0x2c333c, rnd() * 0.4),
      0,
      top[1] + 0.02,
      z,
      0.46,
      0.24,
      near ? 0.62 : 1.3,
      rnd() * 0.04,
      0,
      near && i === 1 ? 0.12 : 0,
    )
  }
  // A patch of roof come in: the dark, the rafters across it, ragged slates round the rim, and the
  // slates themselves lying in the grass below.
  if (near && !c.ruin && hole) {
    const k = holeSide,
      z0 = (p.seed % 2 ? -1 : 1) * f * 0.28
    const c0 = slope(c, k, 0.46, z0, 0.2)
    b.box(0x0f0c10, c0[0], c0[1], z0, 1.9, 0.06, 1.9, 0, -k * lean)
    for (const s of [-0.55, 0, 0.55]) {
      const q = slope(c, k, 0.46, z0 + s, 0.25),
        broke = s === 0
      b.box(
        blend(wood, 0x2c2420, 0.2),
        q[0],
        q[1] - (broke ? 0.05 : 0),
        q[2],
        2.3,
        0.17,
        0.2,
        0,
        -k * lean + (broke ? k * 0.25 : 0),
      )
    }
    for (const u of [0.38, 0.54]) {
      const q = slope(c, k, u, z0, 0.3)
      b.box(0x3a2f2c, q[0], q[1], z0, 0.12, 0.1, 2.2, 0, -k * lean)
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU,
        u = 0.46 + cos(a) * 0.1,
        v = z0 + sin(a) * 1.05
      const q = slope(c, k, u, v, 0.3)
      b.box(
        blend(slate, 0x56606b, rnd() * 0.4),
        q[0],
        q[1],
        q[2],
        0.5,
        0.06,
        0.36,
        rnd() * 0.6,
        -k * lean + (rnd() - 0.5) * 0.5,
        (rnd() - 0.5) * 0.5,
      )
    }
    for (let i = 0; i < 9; i++) {
      const x = k * (r + 0.7 + rnd() * 2.2),
        z = z0 + (rnd() - 0.5) * 3.2
      b.box(
        blend(slate, 0x56606b, rnd() * 0.5),
        x,
        gnd(x, z) + 0.05,
        z,
        0.48,
        0.05,
        0.34,
        rnd() * 3,
        (rnd() - 0.5) * 0.3,
        (rnd() - 0.5) * 0.3,
      )
    }
  }
}

function chimney(c: Ctx) {
  const { b, p, r, h, rnd, near } = c
  const x = r * 0.64,
    z = -0.65
  // In a ruin, with no room round it to hide its foot, the stack stands up from the floor.
  const foot = c.ruin ? FLOOR : h - 1.31
  b.part('plaster', blend(darkStone, c.wash, 0.18), x, (foot + h + 3.07) / 2, z, 1.06, h + 3.07 - foot, 1.14)
  // Corbelled out under the cap, then the flaunching and the pots.
  b.box(rock, x, h + 2.78, z, 1.2, 0.2, 1.28)
  b.box(blend(rock, pale, 0.2), x, h + 3.08, z, 1.38, 0.3, 1.46)
  b.box(0x5a5a58, x, h + 3.3, z, 1.2, 0.14, 1.28)
  if (!near) {
    for (const k of sides) b.part('cylinder', 0x874e40, x + k * 0.27, h + 3.48, z, 0.41, 0.53, 0.46)
    return
  }
  const pots = [0.9, 1.2]
  for (const [i, k] of [-1, 1].entries()) {
    const ph = pots[(i + p.seed) % 2] * 0.55
    if (p.seed % 4 === 0 && k === 1) {
      // One pot gone, the flue open to the weather.
      b.part('cylinder', 0x2a1e1e, x + k * 0.27, h + 3.42, z, 0.32, 0.1, 0.32)
      b.part('cylinder', 0x874e40, x + 0.9, h + 0.15, z + 0.6, 0.41, 0.53, 0.46, 0, 1.45)
      continue
    }
    b.part('cylinder', blend(0x874e40, 0x6a3a30, rnd() * 0.5), x + k * 0.27, h + 3.37 + ph / 2, z, 0.41, ph, 0.46)
    b.part('cylinder', 0x2a1e1e, x + k * 0.27, h + 3.4 + ph, z, 0.3, 0.06, 0.34)
    b.part('cylinder', blend(0x874e40, 0xb09a80, 0.3), x + k * 0.27, h + 3.38 + ph, z, 0.46, 0.12, 0.5)
  }
}

export function cottage(m: Landscape, b: Brush, p: Prop, near: boolean) {
  const { w, h, d, seed } = p,
    f = d / 2,
    r = w / 2,
    ruin = p.kind === 'gutted',
    rnd = seeded(seed * 211 + 9)
  const wash = washes[seed % 5]
  const c: Ctx = { m, b, p, near, rnd, wash, ruin, r, f, h }
  b.place(p.p, p.yaw)
  // The foundation and the inner core of the house, dark between the openings' reveals. A roofless ruin is open
  // to the sky: its inside is the room's floor, the foundation's top, and nothing over it (map.ts walls it alike).
  b.box(rock, 0, -3.3, 0, w + 0.14, 7.45, d + 0.12)
  if (!ruin) b.box(0x2e2a2c, 0, h * 0.49, 0, w - 2 * T + 0.04, h, d - 2 * T + 0.04)

  // Front and back: a door in the front, two windows in each.
  const wy0 = 1.17,
    wy1 = 2.77,
    ww = 1.2
  const sheet = (face: number) => {
    const holes: Hole[] = []
    const wins: Hole[] = [-1, 1].map((k) => ({
      x0: k * r * 0.59 - ww / 2,
      x1: k * r * 0.59 + ww / 2,
      y0: wy0,
      y1: wy1,
    }))
    holes.push(...wins)
    const dr: Hole | null = face > 0 ? { x0: -HOUSE.door, x1: HOUSE.door, y0: 0, y1: HOUSE.lintel } : null
    if (dr) holes.push(dr)
    frame(c, 0, face * f, face > 0 ? 0 : PI, () => {
      for (const q of pieces(w - 2 * T + 0.04, h, holes))
        b.part(
          q.y0 < 0.01 ? 'plaster' : 'render',
          wash,
          (q.x0 + q.x1) / 2,
          (q.y0 + q.y1) / 2,
          -T / 2,
          q.x1 - q.x0 + 0.01,
          q.y1 - q.y0 + 0.01,
          T,
        )
      for (const [i, o] of wins.entries()) window(c, o, (seed + i + (face > 0 ? 0 : 2)) % 4, seed + i)
      if (dr) door(c, dr, ruin ? 3 : seed % 3)
    })
  }
  sheet(1)
  sheet(-1)
  // The two long sides, one window each.
  for (const k of sides) {
    const o: Hole = { x0: (k > 0 ? 0.5 : -0.5) - 0.75, x1: (k > 0 ? 0.5 : -0.5) + 0.75, y0: 1.0, y1: 2.62 }
    frame(c, k * r, 0, -k * (PI / 2), () => {
      for (const q of pieces(d, h, [o]))
        b.part(
          q.y0 < 0.01 ? 'plaster' : 'render',
          wash,
          (q.x0 + q.x1) / 2,
          (q.y0 + q.y1) / 2,
          -T / 2,
          q.x1 - q.x0 + 0.01,
          q.y1 - q.y0 + 0.01,
          T,
        )
      window(c, o, (seed + (k > 0 ? 1 : 3)) % 4, seed + k)
    })
  }
  quoins(c)
  if (ruin) ruined(c)
  else {
    // The gable above the walls, in the same render.
    for (const k of sides) b.part('gable', wash, k * r * 0.5, h + r * 0.285, 0, d, r * 0.58, r, (k * PI) / 2)
    roof(c)
  }
  chimney(c)
  surround(m, b, p, near, ruin)
}

// A roofless house: the rafters that are left, a beam come down, the wall heads broken into steps of rubble.
function ruined(c: Ctx) {
  const { b, p, r, f, h, rnd, near } = c,
    d = p.d
  for (const k of sides) {
    for (let i = -3; i <= 3; i++) {
      const len = (r + 0.44) * (0.5 + rnd() * 0.53)
      b.box(
        blend(wood, 0x2c2420, 0.15 * rnd()),
        k * (r + 0.22 - len * 0.43),
        h + len * 0.23 - 0.15,
        i * d * 0.145,
        len,
        0.22,
        0.2,
        0,
        -k * 0.55,
      )
    }
    // The wall plate, rotted through in one place.
    b.box(wood, k * (r - 0.25), h + 0.08, -f * 0.2, 0.3, 0.22, d * 0.55)
  }
  // A ridge beam fallen across the room, one end on the wall head, the other on the floor.
  b.rod(wood, -r + 0.4, h + 0.3, f - 0.9, r * 0.3, 0.7, -0.3, 0.3)
  if (!near) return
  // Wall heads broken into steps: courses of the wall's own stone, each laid flat on the one below.
  const n = 9,
    run = (p.w - 1.3) / n,
    rise = 0.23
  for (const j of sides) {
    const steps = Array.from({ length: n }, (_, i) => Math.min(3, Math.floor(rnd() * 2.4 + (abs(i - 4) > 2 ? 0.9 : 0))))
    for (let i = 0; i < n; i++)
      for (let k = 0; k < steps[i]; k++) {
        const top = k === steps[i] - 1,
          // Every other course is set a little along, so the joints do not line up.
          x = (i - (n - 1) / 2 + (k % 2 ? 0.2 : 0)) * run,
          c0 = blend(stones[(i * 2 + k * 3 + p.seed) % 7], c.wash, 0.3)
        b.box(
          c0,
          x,
          h + rise * (k + 0.5),
          j * (f - T / 2),
          run * (top ? 0.86 : 0.97),
          rise - 0.02,
          T * (top ? 0.86 : 0.98),
          top ? (rnd() - 0.5) * 0.12 : 0,
        )
        if (top && i % 4 === 1)
          b.part('dome', 0x56653c, x, h + rise * (k + 1) - 0.03, j * (f - T / 2), run * 0.7, 0.09, T * 0.7)
      }
  }
}
