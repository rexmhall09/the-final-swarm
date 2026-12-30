import { type Landscape, type Prop } from '../ui/map'
import { blend } from '../render/paint'
import { leafy } from './ruins'
import { thornFrame, type Shelf } from './thorns'
import { timber } from './wood'
import { clamp, cos, hypot, max, min, sin, TAU } from '../game/math'

export interface Painter {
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
// Downwind, as in thorns.ts: the prevailing wind comes from the south-west.
const ax = 0.8,
  az = -0.6
// Shade, lit leaf and the paler green of the rim that catches the sky.
const leaves = [
  [0x2c4630, 0x6f9a44, 0xa6bf58],
  [0x2a3a2c, 0x64803e, 0x9a9c4c],
  [0x2a4632, 0x68a048, 0xa4c45c],
]
// A shelf of leaf in profile, from its crown to the middle of its underside: [how far out, how high]. A full dome
// that rolls over its rim and rounds back under to a shaded belly.
const profile = [
  [0, 1],
  [0.22, 0.975],
  [0.42, 0.9],
  [0.6, 0.79],
  [0.76, 0.63],
  [0.89, 0.42],
  [0.97, 0.18],
  [1, -0.08],
  [0.94, -0.34],
  [0.78, -0.56],
  [0.5, -0.7],
  [0, -0.76],
]
// One shelf: the rim is scalloped in five slow lobes and three slower ones, set by hand for each shelf through
// `turn`, and the top is carried a little downwind of the belly, as the wind combs it.
function shelf(out: Painter, l: Shelf, mid: Shelf, colors: number[], turn: number, sway: number, sides: number) {
  const rows: number[][][] = []
  for (const [out0, up] of profile) {
    const row: number[][] = []
    for (let j = 0; j < (out0 ? sides : 1); j++) {
      const a = (j / sides) * TAU,
        edge = out0 * out0
      const r = out0 * (1 + edge * (0.13 * cos(5 * a + turn) + 0.07 * cos(3 * a - turn * 1.7)))
      const lx = cos(a) * r + max(0, up) * 0.2,
        lz = sin(a) * r,
        ly = up + edge * 0.16 * cos(5 * a + turn) + out0 * (1 - out0) * 0.5 * cos(3 * a - turn * 1.7) * max(0, up)
      row.push([l.x + (lx * ax - lz * az) * l.rx, l.y + ly * l.ry, l.z + (lx * az + lz * ax) * l.rz, up, out0])
    }
    rows.push(row)
  }
  const top = mid.y + mid.ry,
    bottom = mid.y - mid.ry
  const put = (q: number[]) => {
    const [x, y, z, up, far] = q
    // Lit as one rounded shelf, leaning a little on the lighting of the whole crown so the tree reads as one mass.
    let nx = (x - l.x) / (l.rx * l.rx),
      ny = ((y - l.y) / (l.ry * l.ry)) * 0.7,
      nz = (z - l.z) / (l.rz * l.rz)
    let len = hypot(nx, ny, nz) || 1
    const mx = (x - mid.x) / (mid.rx * mid.rx),
      my = (y - mid.y) / (mid.ry * mid.ry),
      mz = (z - mid.z) / (mid.rz * mid.rz),
      ml = hypot(mx, my, mz) || 1
    nx = (nx / len) * 0.7 + (mx / ml) * 0.3
    ny = (ny / len) * 0.7 + (my / ml) * 0.3 + 0.5
    nz = (nz / len) * 0.7 + (mz / ml) * 0.3
    len = hypot(nx, ny, nz) || 1
    const lift = clamp((y - bottom) / (top - bottom || 1))
    let c = up < 0 ? blend(colors[0], colors[1], 0.3) : blend(colors[0], colors[1], 0.35 + 0.65 * lift)
    if (up > 0 && up < 0.8) c = blend(c, colors[2], 0.4 * far * far)
    const reach = hypot(x - mid.x, z - mid.z) / max(mid.rx, mid.rz)
    out.vertex(x, y, z, nx / len, ny / len, nz / len, c, 3, sway * (0.35 + 0.65 * min(1, reach)) * (0.6 + lift * 0.4))
  }
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i],
      b = rows[i + 1]
    for (let j = 0; j < sides; j++) {
      const j1 = (j + 1) % sides
      if (a.length === 1) {
        put(a[0])
        put(b[j1])
        put(b[j])
      } else if (b.length === 1) {
        put(a[j])
        put(a[j1])
        put(b[0])
      } else {
        put(a[j])
        put(a[j1])
        put(b[j])
        put(a[j1])
        put(b[j1])
        put(b[j])
      }
    }
  }
}
function crownOf(lobes: Shelf[]): Shelf {
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity
  for (const l of lobes) {
    x0 = min(x0, l.x - l.rx)
    x1 = max(x1, l.x + l.rx)
    y0 = min(y0, l.y - l.ry)
    y1 = max(y1, l.y + l.ry)
    z0 = min(z0, l.z - l.rz)
    z1 = max(z1, l.z + l.rz)
  }
  return {
    x: (x0 + x1) / 2,
    y: (y0 + y1) / 2,
    z: (z0 + z1) / 2,
    rx: (x1 - x0) / 2,
    ry: (y1 - y0) / 2,
    rz: (z1 - z0) / 2,
  }
}

// One leaf: a pointed blade from its stalk to its tip.
function leaf(
  out: Painter,
  b: number[],
  dir: number[],
  side: number[],
  len: number,
  n: number[],
  c: number,
  tip: number,
  sway: number,
) {
  const m = [b[0] + dir[0] * len * 0.45, b[1] + dir[1] * len * 0.45, b[2] + dir[2] * len * 0.45],
    t = [b[0] + dir[0] * len, b[1] + dir[1] * len, b[2] + dir[2] * len],
    w = len * 0.3
  const l = [m[0] - side[0] * w, m[1] - side[1] * w, m[2] - side[2] * w],
    r = [m[0] + side[0] * w, m[1] + side[1] * w, m[2] + side[2] * w]
  const put = (q: number[], col: number, s: number) => out.vertex(q[0], q[1], q[2], n[0], n[1], n[2], col, 3, s)
  // The field draws both faces, so two triangles make the whole leaf.
  for (const [a, bb, cc] of [
    [b, l, r],
    [l, t, r],
  ]) {
    put(a, a === t ? tip : c, a === b ? sway * 0.5 : sway)
    put(bb, bb === t ? tip : c, sway)
    put(cc, cc === t ? tip : c, sway)
  }
}
// The leaf itself, laid over a mass in sprays of three: set out along a spiral from the crown of the mass down
// past its rim, every spray standing out from the surface and combed downwind, lighter towards the top of the tree.
function sprays(
  out: Painter,
  l: Shelf,
  mid: Shelf,
  colors: number[],
  turn: number,
  sway: number,
  count: number,
  size: number,
) {
  const top = mid.y + mid.ry,
    bottom = mid.y - mid.ry
  for (let k = 0; k < count; k++) {
    const up = 1 - ((k + 0.5) / count) * 1.5,
      ring = Math.sqrt(max(0, 1 - up * up)),
      a = k * 2.39996 + turn
    const lx = cos(a) * ring,
      lz = sin(a) * ring,
      ly = up < 0 ? up * 0.8 : up
    // Outwards from the mass, in the world.
    const o = [lx * ax - lz * az, ly, lx * az + lz * ax],
      b = [l.x + o[0] * l.rx, l.y + o[1] * l.ry, l.z + o[2] * l.rz]
    const ol = hypot(o[0] / l.rx, o[1] / l.ry, o[2] / l.rz) || 1,
      nrm = [o[0] / l.rx / ol, o[1] / l.ry / ol, o[2] / l.rz / ol]
    // Lit as part of the whole crown, with a lift towards the sky, so the leaf is one soft mass of light and shade.
    const mx = (b[0] - mid.x) / (mid.rx * mid.rx),
      my = (b[1] - mid.y) / (mid.ry * mid.ry),
      mz = (b[2] - mid.z) / (mid.rz * mid.rz),
      ml = hypot(mx, my, mz) || 1
    let n = [nrm[0] * 0.5 + (mx / ml) * 0.5, nrm[1] * 0.5 + (my / ml) * 0.5 + 0.45, nrm[2] * 0.5 + (mz / ml) * 0.5]
    const nl = hypot(n[0], n[1], n[2]) || 1
    n = [n[0] / nl, n[1] / nl, n[2] / nl]
    const lift = clamp((b[1] - bottom) / (top - bottom || 1))
    const shade = blend(colors[0], colors[1], 0.2 + 0.8 * lift),
      c = k % 3 === 0 ? blend(shade, colors[2], 0.3 * lift) : k % 3 === 1 ? shade : blend(shade, colors[0], 0.25),
      tip = blend(c, colors[2], 0.2 + 0.4 * lift)
    for (let j = 0; j < 3; j++) {
      // Three leaves fanned round the spray's own line: out from the mass, downwind, and drooping below the rim.
      const f = (j - 1) * 0.75,
        fa = a + 1.57
      let d = [
        nrm[0] * 0.75 + ax * 0.55 + (cos(fa) * ax - sin(fa) * az) * f * 0.6,
        nrm[1] * 0.75 - 0.2 * (1 - lift) + (j === 1 ? 0.12 : -0.05),
        nrm[2] * 0.75 + az * 0.55 + (cos(fa) * az + sin(fa) * ax) * f * 0.6,
      ]
      const dl = hypot(d[0], d[1], d[2]) || 1
      d = [d[0] / dl, d[1] / dl, d[2] / dl]
      // Across the leaf: square to its line and to the way out of the mass.
      let s = [d[1] * nrm[2] - d[2] * nrm[1], d[2] * nrm[0] - d[0] * nrm[2], d[0] * nrm[1] - d[1] * nrm[0]]
      const sl = hypot(s[0], s[1], s[2]) || 1
      s = sl < 0.2 ? [-d[2], 0, d[0]] : [s[0] / sl, s[1] / sl, s[2] / sl]
      leaf(out, b, d, s, size * (j === 1 ? 1 : 0.82), n, c, tip, sway)
    }
  }
}

// The wood travels in the same tile as the leaf, including on bare trees. Where the tree is
// still in leaf, each mass has a dark heart with sprays laid over it.
export function crown(m: Landscape, p: Prop, out: Painter, fine: boolean) {
  const frame = thornFrame(p)
  timber(out, p, frame.limbs, fine)
  if (!leafy(m, p)) return
  const pads = frame.pads.map((l) => ({ ...l, x: l.x + p.p.x, y: l.y + p.p.y, z: l.z + p.p.z }))
  const whole = crownOf(pads),
    palette = leaves[m.area] ?? leaves[0],
    turning = p.seed % 5 === 0
  const colors = turning ? [palette[0], blend(palette[1], 0x9a6a34, 0.45), 0xb8893e] : palette
  const heart = [blend(colors[0], 0x10181a, 0.45), blend(colors[0], 0x10181a, 0.15), colors[0]]
  for (const [i, l] of pads.entries()) {
    const turn = i * 1.9 + 0.6
    shelf(out, { ...l, rx: l.rx * 0.8, ry: l.ry * 0.8, rz: l.rz * 0.8 }, whole, heart, turn, 0.2, fine ? 14 : 10)
    // More sprays on a bigger mass, so the leaf is the same size all over the tree.
    const count = Math.round(((fine ? 80 : 30) * (l.rx * l.rz + l.rx * l.ry)) / 2.2)
    sprays(
      out,
      l,
      whole,
      colors,
      turn,
      0.3,
      max(fine ? 26 : 14, count),
      clamp(p.h * 0.055, 0.27, 0.4) * (fine ? 1 : 1.5),
    )
  }
}
