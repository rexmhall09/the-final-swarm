import * as T from 'three'
import { playerForms } from './heroCut'

// Forms shared with the other islanders, in the same unit space as the primitives in paint.ts: each fits a box one
// unit on a side, centred on the origin, and is stretched to size by its matrix. They are smooth shaded and
// closed, so they shade and outline like the rest of the cast. `fine` is false on phones, with fewer rings.
//
// hood   the hood: a cloth shell with a deep, arched face opening at -Z, a crown that sweeps back to a soft
//        point and a back that hangs lower than the front. Its inside is a second, thinner shell.
// trunk  shoulders to waist: broad and rounded at the top, a flat back, narrowing to the waist at y -.5.
// limb   a long muscle: rounded at both ends, fullest a quarter of the way from y -.5, thinner towards y .5.
// boot   a foot along -Z: the heel and ankle at +Z standing to the top, the instep falling to a low round toe.
// block  a rounded box.
// cowl   a thick rolled collar round Y: wide at its foot (y -.5), narrow at its top.
// flap   a curved panel of thick cloth: part of a cone round Y, at -Z, flaring from the top edge to a hem.
// mask   a face plate at -Z with a ridge down its middle, narrowing to the chin.

type Hint = (x: number, y: number, z: number) => [number, number, number]

class Mesh {
  pos: number[] = []
  index: number[] = []
  v(x: number, y: number, z: number) {
    this.pos.push(x, y, z)
    return this.pos.length / 3 - 1
  }
  // A triangle, wound so that its face points along the hint taken at its middle.
  tri(a: number, b: number, c: number, hint: Hint) {
    const p = this.pos
    const ax = p[a * 3],
      ay = p[a * 3 + 1],
      az = p[a * 3 + 2]
    const ux = p[b * 3] - ax,
      uy = p[b * 3 + 1] - ay,
      uz = p[b * 3 + 2] - az
    const wx = p[c * 3] - ax,
      wy = p[c * 3 + 1] - ay,
      wz = p[c * 3 + 2] - az
    const nx = uy * wz - uz * wy,
      ny = uz * wx - ux * wz,
      nz = ux * wy - uy * wx
    const mx = (ax + p[b * 3] + p[c * 3]) / 3,
      my = (ay + p[b * 3 + 1] + p[c * 3 + 1]) / 3,
      mz = (az + p[b * 3 + 2] + p[c * 3 + 2]) / 3
    const [hx, hy, hz] = hint(mx, my, mz)
    if (nx * hx + ny * hy + nz * hz < 0) this.index.push(a, c, b)
    else this.index.push(a, b, c)
  }
  quad(a: number, b: number, c: number, d: number, hint: Hint) {
    this.tri(a, b, d, hint)
    this.tri(a, d, c, hint)
  }
  // Rows of vertex indices joined into a strip, each row to the next.
  sheet(rows: number[][], hint: Hint, wrap = false) {
    for (let i = 0; i + 1 < rows.length; i++) {
      const r = rows[i],
        s = rows[i + 1],
        n = r.length
      for (let j = 0; j < (wrap ? n : n - 1); j++) {
        const k = (j + 1) % n
        this.quad(r[j], r[k], s[j], s[k], hint)
      }
    }
  }
  // A ring closed by a fan to one point.
  fan(ring: number[], tip: number, hint: Hint) {
    for (let j = 0; j < ring.length; j++) this.tri(ring[j], ring[(j + 1) % ring.length], tip, hint)
  }
  build() {
    // squeeze any axis that reaches past the unit box back inside it, about the origin
    for (let k = 0; k < 3; k++) {
      let far = 0
      for (let i = k; i < this.pos.length; i += 3) far = max(far, abs(this.pos[i]))
      if (far > 0.5) for (let i = k; i < this.pos.length; i += 3) this.pos[i] *= 0.5 / far
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setIndex(this.index)
    g.computeVertexNormals()
    return g
  }
}

const { sin, cos, abs, sqrt, PI, max, min, sign } = Math
const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const ss = (a: number, b: number, v: number) => {
  const k = min(1, max(0, (v - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
// A superellipse: a squarer circle as n grows past 2.
const se = (c: number, n: number) => sign(c) * abs(c) ** (2 / n)
const outward: Hint = (x, y, z) => [x, y, z]

// Values along a list of [t, ...values] keys, eased between them.
function along(keys: number[][], t: number, k: number) {
  if (t <= keys[0][0]) return keys[0][k]
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const a = keys[i - 1],
        b = keys[i]
      const u = (t - a[0]) / (b[0] - a[0])
      return lerp(a[k], b[k], u * u * (3 - 2 * u))
    }
  }
  return keys[keys.length - 1][k]
}

// A body of rounded sections stacked up Y: [y, width, depth, centre z, squareness]. Closed at both ends.
function loft(keys: number[][], rings: number, cols: number) {
  const m = new Mesh()
  const rows: number[][] = []
  for (let i = 0; i <= rings; i++) {
    const y = lerp(keys[0][0], keys[keys.length - 1][0], i / rings)
    const w = along(keys, y, 1) / 2,
      d = along(keys, y, 2) / 2,
      zc = along(keys, y, 3),
      n = along(keys, y, 4)
    const row: number[] = []
    for (let j = 0; j < cols; j++) {
      const a = (j / cols) * PI * 2
      row.push(m.v(se(sin(a), n) * w, y, zc - se(cos(a), n) * d))
    }
    rows.push(row)
  }
  const hint: Hint = (x, y, z) => [x, 0, z - along(keys, y, 3)]
  m.sheet(rows, hint, true)
  const y0 = keys[0][0],
    y1 = keys[keys.length - 1][0]
  m.fan(rows[0], m.v(0, y0, keys[0][3]), () => [0, -1, 0])
  m.fan(rows[rings], m.v(0, y1, keys[keys.length - 1][3]), () => [0, 1, 0])
  return m.build()
}

// Turned round Y from a profile of [y, radius] running from the bottom tip to the top tip.
function lathe(profile: number[][], cols: number) {
  const m = new Mesh()
  const rows: number[][] = []
  let bottom = -1,
    top = -1
  profile.forEach(([y, r], i) => {
    if (r < 1e-4) {
      const v = m.v(0, y, 0)
      if (i === 0) bottom = v
      else top = v
      return
    }
    const row: number[] = []
    for (let j = 0; j < cols; j++) {
      const a = (j / cols) * PI * 2
      row.push(m.v(sin(a) * r, y, -cos(a) * r))
    }
    rows.push(row)
  })
  const hint: Hint = (x, _y, z) => [x, 0, z]
  m.sheet(rows, hint, true)
  if (bottom >= 0) m.fan(rows[0], bottom, () => [0, -1, 0])
  if (top >= 0) m.fan(rows[rows.length - 1], top, () => [0, 1, 0])
  return m.build()
}

// Turned round Y from a closed cross-section of [radius, y] points: a thick ring.
function torus(section: number[][], cols: number) {
  const m = new Mesh()
  let cr = 0,
    cy = 0
  for (const [r, y] of section) {
    cr += r / section.length
    cy += y / section.length
  }
  const rows: number[][] = section.map(([r, y]) => {
    const row: number[] = []
    for (let j = 0; j < cols; j++) {
      const a = (j / cols) * PI * 2
      row.push(m.v(sin(a) * r, y, -cos(a) * r))
    }
    return row
  })
  rows.push(rows[0])
  const hint: Hint = (x, y, z) => {
    const r = sqrt(x * x + z * z) || 1
    const dr = r - cr
    return [(x / r) * dr, y - cy, (z / r) * dr]
  }
  m.sheet(rows, hint, true)
  return m.build()
}

// A smooth closed curve through points, as a list of more points (Catmull-Rom).
function curve(pts: number[][], each: number) {
  const out: number[][] = []
  const n = pts.length
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n],
      p1 = pts[i],
      p2 = pts[(i + 1) % n],
      p3 = pts[(i + 2) % n]
    for (let s = 0; s < each; s++) {
      const t = s / each,
        t2 = t * t,
        t3 = t2 * t
      out.push(
        [0, 1].map(
          (k) =>
            0.5 *
            (2 * p1[k] +
              (-p0[k] + p2[k]) * t +
              (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
              (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3),
        ),
      )
    }
  }
  return out
}

function block(fine: boolean) {
  const m = new Mesh()
  const rings = fine ? 12 : 8,
    cols = fine ? 20 : 12,
    e = 0.42
  const rows: number[][] = []
  for (let i = 1; i < rings; i++) {
    const phi = (i / rings) * PI
    const row: number[] = []
    for (let j = 0; j < cols; j++) {
      const a = (j / cols) * PI * 2
      const s = se(sin(phi), 2 / e)
      row.push(m.v(0.5 * s * se(sin(a), 2 / e), 0.5 * se(cos(phi), 2 / e), -0.5 * s * se(cos(a), 2 / e)))
    }
    rows.push(row)
  }
  m.sheet(rows, outward, true)
  m.fan(rows[0], m.v(0, 0.5, 0), outward)
  m.fan(rows[rows.length - 1], m.v(0, -0.5, 0), outward)
  return m.build()
}

function hood(fine: boolean) {
  const m = new Mesh()
  const R = fine ? 16 : 10,
    C = fine ? 30 : 18
  // How far round from the front the opening reaches at each row, top (v 0) to rim (v 1).
  const gap = (v: number) => 1.0 * ss(0.3, 0.55, v) * (1 - 0.32 * ss(0.78, 1, v))
  const point = (v: number, a: number, k: number) => {
    const phi = lerp(0, 0.8 * PI, v)
    const back = (1 - cos(a)) / 2
    let x = sin(phi) * sin(a) * 0.5 * k
    let y = cos(phi) * 0.5 * k
    let z = -sin(phi) * cos(a) * 0.5 * k
    // the crown sweeps back to a soft point, the back hangs lower than the face, the cheeks fall in
    z += 0.13 * (1 - v) ** 2 + (z > 0 ? 0.08 * z : 0)
    y += 0.06 * (1 - v) ** 3 - 0.16 * v * v * back
    x *= lerp(0.94, 0.8, ss(0.55, 1, v))
    z -= 0.035 * ss(0.5, 1, v) * (1 - back)
    return [x, y - 0.02, z]
  }
  const shell = (k: number) => {
    const rows: number[][] = []
    for (let i = 0; i <= R; i++) {
      const v = i / R,
        g = gap(v)
      const row: number[] = []
      for (let j = 0; j <= C; j++) {
        const a = lerp(g, PI * 2 - g, j / C)
        const [x, y, z] = point(v, a, k)
        row.push(m.v(x, y, z))
      }
      rows.push(row)
    }
    return rows
  }
  const outer = shell(1)
  const inner = shell(0.84)
  const centre: Hint = (x, y, z) => [x, y + 0.05, z - 0.05]
  const inside: Hint = (x, y, z) => [-x, -y - 0.05, -z + 0.05]
  m.sheet(outer, centre)
  m.sheet(inner, inside)
  // the thick edge of the face opening and of the hem: its own vertices, so it keeps a crisp fold
  const edge = (a: number, b: number, c: number, d: number, out: [number, number, number]) => {
    const q = [a, b, c, d].map((i) => m.v(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]))
    m.quad(q[0], q[1], q[2], q[3], () => out)
  }
  const at = (i: number) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]
  for (let i = 0; i < R; i++) {
    if (gap((i + 1) / R) < 1e-4) continue // closed over the brow: no edge here
    for (const j of [0, C]) {
      const n = j ? C - 1 : 1
      const o = at(outer[i][j]),
        w = at(outer[i][n])
      edge(outer[i][j], outer[i + 1][j], inner[i][j], inner[i + 1][j], [o[0] - w[0], o[1] - w[1], o[2] - w[2]])
    }
  }
  for (let j = 0; j < C; j++) {
    const o = at(outer[R][j]),
      w = at(outer[R - 1][j])
    edge(outer[R][j], outer[R][j + 1], inner[R][j], inner[R][j + 1], [o[0] - w[0], o[1] - w[1], o[2] - w[2]])
  }
  return m.build()
}

function boot(fine: boolean) {
  // [z, width, top]: heel at +Z, toe at -Z; the sole is flat at y -.5
  const keys = [
    [-0.5, 0.5, -0.3],
    [-0.44, 0.82, -0.14],
    [-0.3, 0.98, -0.04],
    [-0.1, 1.0, 0.12],
    [0.08, 0.94, 0.5],
    [0.3, 0.9, 0.5],
    [0.43, 0.78, 0.36],
    [0.5, 0.45, 0.0],
  ]
  const m = new Mesh()
  const rings = fine ? 16 : 9,
    cols = fine ? 18 : 10
  const rows: number[][] = []
  for (let i = 0; i <= rings; i++) {
    const z = lerp(-0.5, 0.5, i / rings)
    const w = along(keys, z, 1) / 2,
      top = along(keys, z, 2)
    const h = (top + 0.5) / 2,
      cy = -0.5 + h
    const row: number[] = []
    for (let j = 0; j < cols; j++) {
      const a = (j / cols) * PI * 2
      const c = cos(a)
      // rounded over the top, nearly flat underneath
      const n = c < 0 ? 5 : 2.4
      row.push(m.v(se(sin(a), n) * w, cy + se(c, n) * h, z))
    }
    rows.push(row)
  }
  const hint: Hint = (x, y, z) => [x, y - lerp(-0.25, 0, ss(-0.5, 0.3, z)), 0]
  m.sheet(rows, hint, true)
  m.fan(rows[0], m.v(0, -0.38, -0.5), () => [0, 0, -1])
  m.fan(rows[rings], m.v(0, -0.25, 0.5), () => [0, 0, 1])
  return m.build()
}

function mask(fine: boolean) {
  const m = new Mesh()
  const rings = fine ? 14 : 8,
    cols = fine ? 20 : 12
  const rows: number[][] = []
  for (let i = 1; i < rings; i++) {
    const phi = (i / rings) * PI
    const row: number[] = []
    for (let j = 0; j < cols; j++) {
      const a = (j / cols) * PI * 2
      let x = sin(phi) * sin(a) * 0.5
      const y = cos(phi) * 0.5
      let z = -sin(phi) * cos(a) * 0.5
      x *= lerp(0.5, 1, ss(-0.5, 0.2, y))
      if (z < 0) z -= 0.14 * (1 - ss(0, 0.22, abs(x))) * (-z / 0.5) * ss(-0.45, 0.1, y)
      row.push(m.v(x, y, z * (z < 0 ? 1 : 0.6)))
    }
    rows.push(row)
  }
  m.sheet(rows, outward, true)
  m.fan(rows[0], m.v(0, 0.5, 0), outward)
  m.fan(rows[rows.length - 1], m.v(0, -0.5, 0), outward)
  return m.build()
}

export function heroForms(fine: boolean) {
  const round = fine ? 16 : 10
  return {
    hood: hood(fine),
    trunk: loft(
      [
        [-0.5, 0.74, 0.8, 0.0, 2.4],
        [-0.3, 0.76, 0.84, -0.01, 2.4],
        [-0.05, 0.86, 0.94, -0.03, 2.6],
        [0.2, 0.97, 0.92, -0.01, 2.8],
        [0.34, 1.0, 0.84, 0.02, 2.8],
        [0.43, 0.9, 0.7, 0.04, 2.6],
        [0.48, 0.66, 0.54, 0.05, 2.2],
        [0.5, 0.36, 0.4, 0.05, 2],
      ],
      fine ? 16 : 9,
      fine ? 22 : 14,
    ),
    limb: lathe(
      [
        [-0.5, 0],
        [-0.488, 0.2],
        [-0.46, 0.32],
        [-0.41, 0.41],
        [-0.33, 0.47],
        [-0.22, 0.5],
        [-0.06, 0.48],
        [0.12, 0.43],
        [0.3, 0.38],
        [0.41, 0.34],
        [0.46, 0.28],
        [0.49, 0.17],
        [0.5, 0],
      ],
      round,
    ),
    boot: boot(fine),
    block: block(fine),
    cowl: torus(
      curve(
        [
          [0.34, -0.5],
          [0.5, -0.46],
          [0.47, -0.05],
          [0.4, 0.4],
          [0.33, 0.5],
          [0.27, 0.42],
          [0.29, 0.0],
        ],
        fine ? 3 : 2,
      ),
      fine ? 24 : 14,
    ),
    ...playerForms(fine),
    mask: mask(fine),
  }
}
export type HeroForm = keyof ReturnType<typeof heroForms>
