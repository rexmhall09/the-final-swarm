import { Area } from '../game/ids'
import { type Landscape, type Prop, SEA } from '../ui/map'
import { blend } from '../render/paint'
import { clamp, cos, hash, max, min, seeded, sin, sqrt, TAU } from '../game/math'

// Sea stacks. Each is a cluster of broken stone towers standing on one wave-cut shelf: the beds of the
// cliff run through them, one bed jutting out where another has weathered back, so the sides step and
// overhang; each tower leans its own way, is split by a gully, and ends in a broken, turfed summit.
// Faceted rock is built straight into the field's tiles, so the ground shader lays its courses, joints
// and mossy ledges over every steep face exactly as it does on the headlands.

interface Skin {
  vertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    c: number,
    mark: number,
    wind?: number,
    above?: number,
    sea?: number,
  ): void
}

type Pt = [number, number, number]
// A tower stands at (x, z) from the sea up. Heights below are metres above the sea.
interface Tower {
  x: number
  z: number
  r: number
  squash: number
  turn: number
  top: number
  sides: number
  lean: [number, number]
  taper: number
  // 0: a stack, 1: a fallen block, 2: the shelf they all stand on
  kind: number
  seed: number
}
interface Ring {
  pts: Pt[]
  col: number
  // The mark of the band that arrives at this ring: 0 is rock, which the shader dresses; 3 is painted
  // directly (weed, peat, turf lip).
  mark: number
}

const stone = [0x6b6a64, 0x77756c, 0x5f625f, 0x82796b, 0x56585a, 0x707367, 0x8a8678]
const weed = [0x1b2823, 0x22312a, 0x2a3a2c, 0x18222a]
const peat = 0x3a3a28
const cache = new WeakMap<Prop, Tower[]>()

export function towers(p: Prop): Tower[] {
  const known = cache.get(p)
  if (known) return known
  const rnd = seeded(p.seed * 131 + 17)
  const H = max(5.5, p.h * 1.15 - 3),
    R = max(p.w * 0.45, H * 0.34)
  const out: Tower[] = []
  const lean = (dir: number, mag: number): [number, number] => [cos(dir) * mag, sin(dir) * mag]
  out.push({
    x: 0,
    z: 0,
    r: R,
    squash: 0.7 + 0.22 * rnd(),
    turn: rnd() * TAU,
    top: H,
    sides: 10 + Math.floor(rnd() * 4),
    lean: lean(rnd() * TAU, 0.07 + 0.13 * rnd()),
    taper: 0.8 + 0.12 * rnd(),
    kind: 0,
    seed: p.seed * 7 + 1,
  })
  // Lesser towers round the main one, some leaning right out over the water.
  const n = clamp(Math.round(p.w / 6) + 1, 2, 5),
    a0 = p.yaw + rnd() * TAU
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * TAU + (rnd() - 0.5) * 0.9,
      d = R * (0.72 + 0.55 * rnd())
    out.push({
      x: cos(a) * d,
      z: sin(a) * d,
      r: R * (0.4 + 0.3 * rnd()),
      squash: 0.65 + 0.3 * rnd(),
      turn: rnd() * TAU,
      top: max(4, H * (0.25 + 0.5 * rnd())),
      sides: 7 + Math.floor(rnd() * 3),
      lean: lean(rnd() < 0.6 ? a + (rnd() - 0.5) : rnd() * TAU, 0.08 + 0.18 * rnd()),
      taper: 0.8 + 0.15 * rnd(),
      kind: 0,
      seed: p.seed * 7 + 2 + i,
    })
  }
  // Blocks fallen from the stacks lie round their feet, the lower ones awash.
  const blocks = clamp(3 + Math.floor(p.w / 4), 3, 8),
    size = clamp(sqrt(R / 4), 0.8, 1.8)
  for (let i = 0; i < blocks; i++) {
    const a = rnd() * TAU,
      d = R * (1.1 + 0.75 * rnd())
    out.push({
      x: cos(a) * d,
      z: sin(a) * d,
      r: (0.8 + 1.4 * rnd()) * size,
      squash: 0.6 + 0.35 * rnd(),
      turn: rnd() * TAU,
      top: 0.5 + 2.4 * rnd() * size,
      sides: 5 + Math.floor(rnd() * 2),
      lean: lean(rnd() * TAU, 0.1 * rnd()),
      taper: 0.55,
      kind: 1,
      seed: p.seed * 7 + 20 + i,
    })
  }
  out.push({
    x: 0,
    z: 0,
    r: R * 1.55,
    squash: 0.8 + 0.15 * rnd(),
    turn: rnd() * TAU,
    top: 1.2,
    sides: 13,
    lean: [0, 0],
    taper: 0.92,
    kind: 2,
    seed: p.seed * 7 + 5,
  })
  cache.set(p, out)
  return out
}

function rings(t: Tower, turf: number[]): { rs: Ring[]; cap?: Pt; capCol: number } {
  const rnd = seeded(t.seed * 31 + 5),
    n = t.sides
  const ang: number[] = [],
    fac: number[] = []
  // Few sides and uneven reach, so each face of a tower is a broad plane between sharp corners.
  const rough = t.kind === 1 ? 0.62 : t.kind === 2 ? 0.34 : 0.5
  for (let i = 0; i < n; i++) {
    ang.push(((i + (rnd() - 0.5) * 0.6) / n) * TAU)
    fac.push(1 - rough * 0.5 + rough * rnd())
  }
  // Each corner runs down the tower in its own gentle swell, so no edge is straight.
  const rib = ang.map(() => [(0.06 + 0.12 * rnd()) * (t.kind === 0 ? 1 : 0.4), 0.12 + 0.3 * rnd(), rnd() * TAU])
  let twist = 0
  // Planes of fracture slice the corners off the section, leaning in or out as they climb: the diagonal
  // faces and chamfers of a cleaved rock.
  const cuts = Array.from({ length: t.kind === 2 ? 0 : t.kind === 1 ? 1 : 2 + Math.floor(rnd() * 2) }, () => ({
    a: rnd() * TAU,
    e: 0.55 + 0.4 * rnd(),
    slope: (rnd() - 0.55) * 0.2,
  }))
  const cleft = t.kind === 0 && t.top > 8 && rnd() < 0.8 ? Math.floor(rnd() * n) : -1,
    c0 = t.top * (0.25 + 0.3 * rnd()),
    c1 = c0 + t.top * (0.25 + 0.3 * rnd())
  const S = (y: number) => (1 + (t.taper - 1) * clamp(y / t.top) ** 0.85) * (1 + 0.2 * Math.exp(-y / 4.5))
  const cs = cos(t.turn),
    sn = sin(t.turn),
    lead = Math.atan2(t.lean[1], t.lean[0])
  const sec = (
    y: number,
    scale: number,
    k: number,
    shift: number[],
    col: number,
    mark: number,
    dy?: number[],
  ): Ring => {
    const cx = t.x + t.lean[0] * y + shift[0],
      cz = t.z + t.lean[1] * y + shift[1],
      pts: Pt[] = []
    for (let i = 0; i < n; i++) {
      let rad = t.r * scale * fac[i] * (1 + 0.3 * rough * (hash(t.seed * 7 + i * 31, k * 17 + 3) - 0.5))
      rad *= 1 + rib[i][0] * sin(y * rib[i][1] + rib[i][2])
      // Overhung on the side it leans to, cut away on the other.
      rad *= 1 + 0.14 * cos(ang[i] + t.turn - lead) * clamp(y / t.top) * (t.kind === 0 ? 1 : 0)
      if (i === cleft && y > c0 && y < c1) rad *= 0.5
      let lx = cos(ang[i] + twist) * rad,
        lz = sin(ang[i] + twist) * rad * t.squash
      for (const c of cuts) {
        const reach = lx * cos(c.a) + lz * sin(c.a),
          limit = max(t.r * 0.3, t.r * c.e * scale + c.slope * y)
        if (reach > limit) {
          lx *= limit / reach
          lz *= limit / reach
        }
      }
      pts.push([cx + lx * cs - lz * sn, SEA + y + (dy ? dy[i] : 0), cz + lx * sn + lz * cs])
    }
    return { pts, col, mark }
  }
  const dark = weed[Math.floor(rnd() * 4)],
    rs: Ring[] = []
  const cap = (top: Ring, dy: number[]) => {
    // A lip of sod over the broken edge, then the turf rising to a low crown.
    const mid = top.pts.reduce((m, q) => [m[0] + q[0] / n, m[1] + q[1] / n, m[2] + q[2] / n], [0, 0, 0])
    const put = (scale: number, lift: number, col: number, mark: number): Ring => ({
      pts: top.pts.map(([x, y, z]) => [mid[0] + (x - mid[0]) * scale, y + lift, mid[2] + (z - mid[2]) * scale]),
      col,
      mark,
    })
    rs.push(put(1.035, 0.4, blend(peat, turf[0], 0.35), 3))
    rs.push(put(0.92, 0.75, turf[0], 0))
    return [mid[0], mid[1] + 1.15 + 0.5 * max(...dy), mid[2]] as Pt
  }
  if (t.kind === 2) {
    rs.push(sec(-3, 1.3, 0, [0, 0], dark, 3), sec(0, 1.14, 1, [0, 0], dark, 3))
    const dy = Array.from({ length: n }, (_, i) => (hash(t.seed + i, 3) - 0.5) * 0.7)
    rs.push(sec(t.top - 0.1, 0.92, 2, [0, 0], weed[2], 3, dy))
    const mid = rs[2].pts.reduce((m, q) => [m[0] + q[0] / n, m[1] + q[1] / n, m[2] + q[2] / n], [0, 0, 0])
    return { rs, cap: [mid[0], mid[1] + 0.1, mid[2]], capCol: weed[1] }
  }
  if (t.kind === 1) {
    rs.push(sec(-2.6, 1.5, 0, [0, 0], dark, 3), sec(-0.3, 1.2, 1, [0, 0], dark, 3))
    const awash = t.top < 2.2,
      body = stone[Math.floor(rnd() * 7)]
    rs.push(sec(min(1.4, t.top * 0.6), 1.02, 2, [0, 0], awash ? weed[2] : dark, 3))
    const dy = Array.from({ length: n }, (_, i) => (hash(t.seed + i, 9) - 0.5) * t.top * 0.5)
    rs.push(sec(t.top, 0.8, 3, [0, 0], awash ? weed[1] : body, awash ? 3 : 0, dy))
    const mid = rs[3].pts.reduce((m, q) => [m[0] + q[0] / n, m[1] + q[1] / n, m[2] + q[2] / n], [0, 0, 0])
    return { rs, cap: [mid[0], mid[1] + 0.35, mid[2]], capCol: awash ? weed[1] : blend(body, 0x9aa28a, 0.2) }
  }
  // The tidal foot: wide and weed-black at the waterline, cut back by the swell above it.
  rs.push(
    sec(-3.2, 1.38, 0, [0, 0], dark, 3),
    sec(-0.4, 1.22, 1, [0, 0], dark, 3),
    sec(0.7, 1.0, 2, [0, 0], weed[(1 + Math.floor(rnd() * 3)) % 4], 3),
    sec(1.3, 0.9, 3, [0, 0], dark, 3),
  )
  const b = [2.2],
    size = clamp(sqrt(t.top / 16), 0.75, 1.7)
  for (;;) {
    const next = b[b.length - 1] + (1.6 + 5 * rnd() ** 1.4) * size
    if (next > t.top - 2.4) break
    b.push(next)
  }
  b.push(t.top)
  const last = b.length - 2,
    tiltDir = rnd() * TAU,
    tilt = 0.1 + 0.25 * rnd(),
    // Some summits are split into two horns with a saddle between.
    split = rnd() < 0.45 ? 0.1 + 0.14 * rnd() : 0,
    terrace = last >= 2 && rnd() < 0.75 ? 1 + Math.floor(rnd() * (last - 1)) : -1
  // The broken summit slopes one way, and each corner stands at its own height.
  const dy = Array.from({ length: n }, (_, i) =>
    clamp(
      cos(ang[i] - tiltDir) * t.r * tilt * 0.4 +
        cos(2 * (ang[i] - tiltDir)) * split * t.top +
        (hash(t.seed + i, 4) - 0.5) * 0.07 * t.top,
      -1.2,
      t.top * 0.16,
    ),
  )
  let shift = [0, 0],
    pale = rnd() * 7,
    cum = 1
  for (let j = 0; j <= last; j++) {
    // Resistant beds jut, soft ones are cut back: the ledges and overhangs of the cliff. Once up the
    // tower a bed is set well back, leaving a broad terrace.
    const r = rnd(),
      step = j === 0 ? 1 : j === terrace ? 0.72 + 0.1 * rnd() : r < 0.22 ? 1.02 + 0.05 * rnd() : 0.9 + 0.1 * rnd()
    cum *= step
    // Each bed has slipped a little on the one below, and the last ones most of all.
    twist += (rnd() - 0.5) * 0.2
    const slip = j >= last - 1 ? 0.12 : 0
    shift = [
      shift[0] * 0.5 + (rnd() - 0.5) * t.r * 0.2 + t.lean[0] * slip * t.r * 2,
      shift[1] * 0.5 + (rnd() - 0.5) * t.r * 0.2 + t.lean[1] * slip * t.r * 2,
    ]
    pale += 1 + Math.floor(rnd() * 3)
    const col = blend(stone[Math.floor(pale) % 7], 0x2c3338, 0.1 + 0.25 * (1 - b[j] / t.top) * rnd()),
      g = cum
    rs.push(sec(b[j] + 0.02, S(b[j]) * g, 10 + j * 2, shift, col, j === 0 ? 3 : 0))
    rs.push(
      sec(
        b[j + 1] - 0.02,
        S(b[j + 1]) * g * (0.88 + 0.12 * rnd()),
        11 + j * 2,
        shift,
        blend(col, 0xa7a28f, 0.18),
        0,
        j === last ? dy : undefined,
      ),
    )
  }
  const c = cap(rs[rs.length - 1], dy)
  return { rs, cap: c, capCol: turf[1] }
}

function tone(c: number, i: number, k: number) {
  const f = hash(i * 13 + k, k * 7 + 1) - 0.5
  return blend(c, f > 0 ? 0xc2c0aa : 0x1b2226, Math.abs(f) * 0.28)
}

// The tile mesh gets the crag; `turf` is the grass of this part of the world.
export function crag(m: Landscape, p: Prop, out: Skin) {
  const turf = m.area === Area.Island ? [0x4d8a4a, 0x62984c] : [0x66813c, 0x86923f],
    ox = p.p.x,
    oz = p.p.z
  const tri = (a: Pt, b: Pt, c: Pt, ca: number, cb: number, cc: number, mark: number) => {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2]
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz)
    if (l < 1e-6) return
    nx /= l
    ny /= l
    nz /= l
    out.vertex(ox + a[0], a[1], oz + a[2], nx, ny, nz, ca, mark, 0, 99, 0)
    out.vertex(ox + b[0], b[1], oz + b[2], nx, ny, nz, cb, mark, 0, 99, 0)
    out.vertex(ox + c[0], c[1], oz + c[2], nx, ny, nz, cc, mark, 0, 99, 0)
  }
  for (const t of towers(p)) {
    const { rs, cap, capCol } = rings(t, turf),
      n = t.sides
    for (let k = 0; k + 1 < rs.length; k++) {
      const a = rs[k],
        b = rs[k + 1]
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const ca = tone(a.col, i, k),
          cb = tone(b.col, i, k + 1),
          cj = tone(a.col, j, k),
          cbj = tone(b.col, j, k + 1)
        tri(a.pts[i], b.pts[i], a.pts[j], ca, cb, cj, b.mark)
        tri(a.pts[j], b.pts[i], b.pts[j], cj, cb, cbj, b.mark)
      }
    }
    if (cap) {
      const top = rs[rs.length - 1],
        mark = t.kind === 1 && top.mark === 3 ? 3 : t.kind === 2 ? 3 : 0
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        tri(top.pts[i], cap, top.pts[j], top.col, capCol, top.col, mark)
      }
    }
  }
}

// Where each tower stands in the water, for the foam: loops of [x, z] in world space.
export function footprint(p: Prop) {
  const loops: number[][][] = []
  for (const t of towers(p)) {
    if (t.kind === 1 && t.r < 1.2) continue
    loops.push(rings(t, [0, 0]).rs[1].pts.map((q) => [p.p.x + q[0], p.p.z + q[2]]))
  }
  return loops
}
