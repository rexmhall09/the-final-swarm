import { type Landscape, type Prop } from '../ui/map'
import { blend } from '../render/paint'
import { clamp, cos, hash, hypot, max, min, seeded, sin, smooth } from '../game/math'

// Weathered boulders, and the soft lumpiness shared with the leaf. Each stone is a closed, many-sided
// body whose outline is worn, not round: broad swells, a few rounded flats where the rock has split,
// a squat foot, and moss and lichen painted on by where each patch faces. Built into the field's
// tiles with the crowns, so they are lit as soft masses and the ground shader never dresses them.

export interface Skin {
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
  ): void
}

// Smooth value noise on a lattice in three dimensions, in [0, 1].
export function lump(x: number, y: number, z: number, seed: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  const fx = x - ix,
    fy = y - iy,
    fz = z - iz
  const sx = fx * fx * (3 - 2 * fx),
    sy = fy * fy * (3 - 2 * fy),
    sz = fz * fz * (3 - 2 * fz)
  const h = (a: number, b: number, c: number) => hash(ix + a + seed * 17.3, (iy + b) * 31.7 + (iz + c) * 7.1 + seed)
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  return lerp(
    lerp(lerp(h(0, 0, 0), h(1, 0, 0), sx), lerp(h(0, 1, 0), h(1, 1, 0), sx), sy),
    lerp(lerp(h(0, 0, 1), h(1, 0, 1), sx), lerp(h(0, 1, 1), h(1, 1, 1), sx), sy),
    sz,
  )
}

const stones = [0x585959, 0x72726a, 0x66635d, 0x7f786d, 0x858777, 0x45494c, 0x525858]
const moss = 0x56653a,
  lichens = [0xa9ae94, 0x949f88, 0xbdb99b]
// Downwind, as in ruins.ts.
const windX = 0.8,
  windZ = -0.6

interface Stone {
  x: number
  y: number
  z: number
  rx: number
  ry: number
  rz: number
  yaw: number
  tilt: number
  roll: number
  color: number
  mossy: number
  lichen: number
  seed: number
}

// The huddle: the same positions, sizes and tints the old boulders had, so nothing moves.
export function stonesOf(p: Prop): Stone[] {
  const { w, h, d, seed } = p,
    rnd = seeded(seed * 129 + 50),
    out: Stone[] = []
  for (let i = 0; i < 6; i++) {
    const x = (rnd() - 0.5) * w * 0.71,
      z = (rnd() - 0.5) * d * 0.72,
      height = h * (i === 0 ? 1.2 : 0.48 + 0.54 * rnd()),
      bw = w * (i === 0 ? 0.92 : 0.58),
      bh = height * 1.4,
      bd = d * (i === 0 ? 0.87 : 0.66),
      tip = (rnd() - 0.5) * 0.42,
      roll = (rnd() - 0.5) * 0.31
    out.push({
      x,
      y: height * 0.26,
      z,
      rx: bw * 0.53,
      ry: bh * 0.53,
      rz: bd * 0.53,
      yaw: i,
      tilt: roll,
      roll: tip,
      color: stones[(i + 1) % 7],
      mossy: i < 4 ? 1 : 0,
      lichen: i < 2 ? 1 : 0,
      seed: seed * 11 + i,
    })
  }
  return out
}

// How far in a point is drawn: all of it inside the solid, easing up to a hair past its face outside it.
const held = (q4: number) => {
  const q = q4 ** 0.25
  return q > 0.9 ? (0.9 + 0.15 * (1 - Math.exp((0.9 - q) / 0.15))) / q : 1
}

type V3 = [number, number, number]
function stoneMesh(m: Landscape, p: Prop, s: Stone, out: Skin, sides: number, rings: number) {
  const rnd = seeded(s.seed * 37 + 3)
  // A few rounded flats where the stone has split: a direction and how far it cuts in.
  const cuts: { n: V3; at: number }[] = []
  // Five hard planes where the stone has split, most of them steep, one across the top.
  for (let k = 0; k < 5; k++) {
    const a = rnd() * 6.283,
      e = k === 0 ? 1.1 + rnd() * 0.3 : (rnd() - 0.4) * 1.1,
      c = cos(e)
    cuts.push({ n: [c * cos(a), sin(e), c * sin(a)], at: 0.6 + 0.26 * rnd() })
  }
  const yawC = cos(p.yaw),
    yawS = sin(p.yaw),
    sy = cos(s.yaw),
    sz = sin(s.yaw)
  // Upwind of the stone, in its own frame, where the moss gathers.
  const ux = -(windX * cos(p.yaw) + windZ * sin(p.yaw)),
    uz = -(-windX * sin(p.yaw) + windZ * cos(p.yaw))
  const grid: { x: number; y: number; z: number; d: V3; r: number; lat: number }[][] = []
  for (let i = 0; i <= rings; i++) {
    const lat = Math.PI / 2 - (i / rings) * Math.PI,
      row = []
    for (let j = 0; j < (i === 0 || i === rings ? 1 : sides); j++) {
      const lon = (j / sides) * 6.283 + (i % 2) * (3.1416 / sides)
      const d: V3 = [cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon)]
      // An uneven lump, every corner at its own reach, then cut back hard to each split plane: flat faces that
      // meet in sharp edges, not a worn round.
      let r = 0.92 + 0.34 * hash(i * 7.3 + s.seed, j * 3.1 + s.seed * 0.7)
      for (const c of cuts) {
        const dot = d[0] * c.n[0] + d[1] * c.n[1] + d[2] * c.n[2]
        if (dot > 0.15) r = min(r, (c.at / dot) * 1.12)
      }
      // Squat: the foot spreads and the crown is blunt.
      const ysq = d[1] < 0 ? 0.78 : 1
      const lx = d[0] * r * s.rx,
        ly = d[1] * r * s.ry * ysq,
        lz = d[2] * r * s.rz
      // Stand the stone: its own yaw and tilt, then the prop's.
      const tx = lx * sy - lz * sz,
        tz = lx * sz + lz * sy,
        ty = ly + tx * s.tilt * 0.6 - tz * s.roll * 0.6
      // No stone stands out past what is solid of the huddle (map.ts), so nobody stands in one or sees through it.
      const u = s.x + tx,
        v = s.z + tz,
        over = held(((2 * u) / p.w) ** 4 + ((2 * v) / p.d) ** 4),
        x = p.p.x + (u * yawC - v * yawS) * over,
        z = p.p.z + (u * yawS + v * yawC) * over
      row.push({ x, y: p.p.y + s.y + ty, z, d, r, lat })
    }
    grid.push(row)
  }
  const top = s.y + s.ry
  const point = (g: (typeof grid)[number][number], n: V3) => {
    // The normal is the surface's own, softened towards the ellipsoid's, so the body is lit as one mass.
    const len = hypot(n[0], n[1], n[2]) || 1
    const nx = n[0] / len,
      ny = n[1] / len,
      nz = n[2] / len
    const up = clamp(ny * 0.5 + 0.5),
      weather = clamp(g.d[0] * ux + g.d[2] * uz + 0.35)
    const lift = clamp((g.y - p.p.y - s.y + s.ry * 0.7) / (top + s.ry * 0.7))
    let c = blend(blend(s.color, 0x2b2f33, 0.3 * (1 - lift)), 0xa7a28f, 0.16 * lift)
    const patch = lump(g.x * 0.9, g.y * 0.9, g.z * 0.9, s.seed + 9)
    if (s.mossy) {
      const m = smooth(0.45, 0.7, patch * 0.65 + weather * 0.3 + up * 0.25)
      c = blend(c, s.seed % 2 ? blend(moss, 0x7d8a45, 0.45) : moss, m * 0.9)
    }
    if (s.lichen)
      c = blend(c, lichens[s.seed % 3], smooth(0.62, 0.8, lump(g.x * 2.2, g.y * 2.2, g.z * 2.2, s.seed + 5)) * 0.55)
    out.vertex(g.x, g.y, g.z, nx, ny, nz, c, 4)
  }
  // Face normals averaged round each point of the grid.
  const norms: V3[][] = grid.map((row, i) =>
    row.map((g, j) => {
      const up = grid[max(0, i - 1)],
        down = grid[min(grid.length - 1, i + 1)]
      const sample = (r: typeof row, k: number) => r[((k % r.length) + r.length) % r.length]
      const a = sample(up, up.length === 1 ? 0 : j),
        b = sample(down, down.length === 1 ? 0 : j)
      const l = sample(row, row.length === 1 ? 0 : j - 1),
        rr = sample(row, row.length === 1 ? 0 : j + 1)
      const du: V3 = [b.x - a.x, b.y - a.y, b.z - a.z],
        dv: V3 = [rr.x - l.x, rr.y - l.y, rr.z - l.z]
      let n: V3 = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]]
      // Orient outwards, from the stone's middle.
      const cx = g.x - (p.p.x + (s.x * yawC - s.z * yawS)),
        cy = g.y - (p.p.y + s.y),
        cz = g.z - (p.p.z + (s.x * yawS + s.z * yawC))
      if (n[0] * cx + n[1] * cy + n[2] * cz < 0) n = [-n[0], -n[1], -n[2]]
      const nl = hypot(...n) || 1
      // Blend with the plain body normal for the broad lighting.
      const e: V3 = [cx / (s.rx * s.rx), cy / (s.ry * s.ry), cz / (s.rz * s.rz)],
        el = hypot(...e) || 1
      return [
        (n[0] / nl) * 0.6 + (e[0] / el) * 0.4,
        (n[1] / nl) * 0.6 + (e[1] / el) * 0.4,
        (n[2] / nl) * 0.6 + (e[2] / el) * 0.4,
      ] as V3
    }),
  )
  for (let i = 0; i < grid.length - 1; i++) {
    const a = grid[i],
      b = grid[i + 1]
    for (let j = 0; j < sides; j++) {
      const j1 = (j + 1) % sides
      const A0 = a.length === 1 ? 0 : j,
        A1 = a.length === 1 ? 0 : j1,
        B0 = b.length === 1 ? 0 : j,
        B1 = b.length === 1 ? 0 : j1
      const tri = (g: (typeof a)[number], n: V3) => point(g, n)
      if (a.length === 1) {
        tri(a[0], norms[i][0])
        tri(b[B1], norms[i + 1][B1])
        tri(b[B0], norms[i + 1][B0])
      } else if (b.length === 1) {
        tri(a[A0], norms[i][A0])
        tri(a[A1], norms[i][A1])
        tri(b[0], norms[i + 1][0])
      } else {
        tri(a[A0], norms[i][A0])
        tri(a[A1], norms[i][A1])
        tri(b[B0], norms[i + 1][B0])
        tri(a[A1], norms[i][A1])
        tri(b[B1], norms[i + 1][B1])
        tri(b[B0], norms[i + 1][B0])
      }
    }
  }
  void m
}

export function boulders(m: Landscape, p: Prop, out: Skin, fine: boolean) {
  for (const s of stonesOf(p)) stoneMesh(m, p, s, out, fine ? 8 : 6, fine ? 5 : 4)
}
