import { GRID, type Landscape, type Prop, SEA } from '../ui/map'
import { abs, cos, hash, hypot, sin } from '../game/math'
import { footprint } from './crags'

// Where land meets water. The ground uses the waterline to wet and colour its margin; the
// sea gets ribbons of foam, lee shade and spray along every shore, and round anything
// standing in the sea.

// The water whose margin a point belongs to: a bog pool's level near one, else the sea.
export function waterline(m: Landscape, x: number, z: number): [level: number, sea: number] {
  const s = -z
  for (const [px, ps, rx, rz, y] of m.pools)
    if (((x - px) / rx) ** 2 + ((s - ps) / rz) ** 2 < 1.7) return [y, 0]
  return [SEA, 1]
}

// The swell comes from the east-south-east (light.ts), so the faces turned to it take the spray.
const into = [0.8, 0.6]
const rows = [-0.15, 0, 0.1, 0.25, 0.5, 1]

export class Ribbons {
  pos: number[] = []
  foam: number[] = []
  private put(x: number, y: number, z: number, u: number, kind: number) {
    this.pos.push(x, y, z)
    this.foam.push(u, kind, 0)
  }
  // A strip from a-b on the shore out over the water along each point's own offshore direction.
  strip(a: number[], b: number[], y: number, wide: number, kind: number) {
    for (let i = 0; i < rows.length - 1; i++) {
      const u0 = rows[i],
        u1 = rows[i + 1]
      const p = (q: number[], u: number) => [q[0] + q[2] * wide * u, q[1] + q[3] * wide * u]
      const a0 = p(a, u0),
        a1 = p(a, u1),
        b0 = p(b, u0),
        b1 = p(b, u1)
      this.put(a0[0], y, a0[1], u0, kind)
      this.put(b0[0], y, b0[1], u0, kind)
      this.put(a1[0], y, a1[1], u1, kind)
      this.put(b0[0], y, b0[1], u0, kind)
      this.put(b1[0], y, b1[1], u1, kind)
      this.put(a1[0], y, a1[1], u1, kind)
    }
  }
  // A sheet of spray standing on the waterline; the shader lifts its top with each swell.
  spray(a: number[], b: number[], y: number) {
    const ax = a[0] + a[2] * 0.5,
      az = a[1] + a[3] * 0.5,
      bx = b[0] + b[2] * 0.5,
      bz = b[1] + b[3] * 0.5
    this.put(ax, y, az, 0, 2)
    this.put(bx, y, bz, 0, 2)
    this.put(ax, y, az, 1, 2)
    this.put(bx, y, bz, 0, 2)
    this.put(bx, y, bz, 1, 2)
    this.put(ax, y, az, 1, 2)
  }
}

// Marching squares over the tile's grid, on height above the local water.
export function shoreline(m: Landscape, left: number, back: number, cells: number, out: Ribbons) {
  const n = cells + 1,
    hs: number[] = []
  for (let b = 0; b < n; b++)
    for (let a = 0; a < n; a++) hs.push(m.sample(left + a * GRID, back + b * GRID))
  const offshore = (x: number, z: number) => {
    const gx = m.ground(x + 0.6, z) - m.ground(x - 0.6, z),
      gz = m.ground(x, z + 0.6) - m.ground(x, z - 0.6),
      l = hypot(gx, gz) || 1
    return [x, z, -gx / l, -gz / l, l / 1.2]
  }
  for (let b = 0; b < cells; b++)
    for (let a = 0; a < cells; a++) {
      const x = left + a * GRID,
        z = back + b * GRID
      const [level, sea] = waterline(m, x + GRID / 2, z + GRID / 2)
      // A pool has its own bank (tarn.ts).
      if (!sea) continue
      const k = b * n + a,
        v = [hs[k] - level, hs[k + 1] - level, hs[k + n + 1] - level, hs[k + n] - level]
      if (v.every((h) => h > 0) || v.every((h) => h <= 0)) continue
      const corner = [
        [x, z],
        [x + GRID, z],
        [x + GRID, z + GRID],
        [x, z + GRID],
      ]
      const hits: number[][] = []
      for (let e = 0; e < 4; e++) {
        const f = (e + 1) % 4
        if (v[e] > 0 === v[f] > 0) continue
        const t = v[e] / (v[e] - v[f])
        hits.push(
          offshore(corner[e][0] + (corner[f][0] - corner[e][0]) * t, corner[e][1] + (corner[f][1] - corner[e][1]) * t),
        )
      }
      for (let i = 0; i + 1 < hits.length; i += 2) {
        const p = hits[i],
          q = hits[i + 1]
        out.strip(p, q, level + 0.12, 7, sea)
        // Spray where the swell meets a steep face turned towards it.
        const face = (p[2] + q[2]) * 0.5 * into[0] + (p[3] + q[3]) * 0.5 * into[1]
        if (face > 0.15 && (p[4] + q[4]) * 0.5 > 0.9 && hash(x * 0.7, z * 1.3) < 0.7)
          out.spray(p, q, SEA)
      }
    }
}

// Foam round each tower and fallen block of a sea stack, and round anything else standing in the sea.
export function wading(p: Prop, out: Ribbons) {
  if (p.kind === 'skerry') {
    for (const [i, loop] of footprint(p).entries()) edge(loop, p.seed * 7 + i, out)
    return
  }
  ring(p.p.x, p.p.z, p.w * 0.5 + 0.1, p.d * 0.5 + 0.1, p.yaw, p.seed * 7, out)
}
// A closed outline in the water, counter-clockwise: each corner looks away from its two edges.
function edge(loop: number[][], seed: number, out: Ribbons) {
  const n = loop.length,
    pts: number[][] = []
  const normal = (a: number[], b: number[]) => {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      l = hypot(dx, dz) || 1
    return [dz / l, -dx / l]
  }
  for (let i = 0; i < n; i++) {
    const a = normal(loop[(i + n - 1) % n], loop[i]),
      b = normal(loop[i], loop[(i + 1) % n]),
      l = hypot(a[0] + b[0], a[1] + b[1]) || 1
    pts.push([loop[i][0], loop[i][1], (a[0] + b[0]) / l, (a[1] + b[1]) / l])
  }
  rim(pts, seed, out)
}
function ring(px: number, pz: number, rx: number, rz: number, yaw: number, seed: number, out: Ribbons) {
  const sides = 16,
    c = cos(yaw),
    s = sin(yaw)
  const pts: number[][] = []
  for (let i = 0; i < sides; i++) {
    const t = (i / sides) * Math.PI * 2,
      lx = cos(t) * rx,
      lz = sin(t) * rz
    // Outward normal of the ellipse, turned with the prop.
    const nx = cos(t) / rx,
      nz = sin(t) / rz,
      l = hypot(nx, nz)
    pts.push([
      px + lx * c - lz * s,
      pz + lx * s + lz * c,
      (nx * c - nz * s) / l,
      (nx * s + nz * c) / l,
    ])
  }
  rim(pts, seed, out)
}
function rim(pts: number[][], seed: number, out: Ribbons) {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length]
    out.strip(a, b, SEA + 0.12, 4, 1)
    const face = (a[2] + b[2]) * 0.5 * into[0] + (a[3] + b[3]) * 0.5 * into[1]
    if (face > 0.2 && hash(seed + i, i * 3) < 0.6) out.spray(a, b, SEA)
  }
}
export const wades = (p: Prop) => p.p.y < SEA - 0.4 && abs(p.w) > 0.5
