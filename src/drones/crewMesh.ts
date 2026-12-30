import * as T from 'three'

// A small modeller for machined parts: hulls lofted along Z, turned parts, chamfered blocks and cut plates, all in
// metres with -Z ahead and +Y up. Hard edges stay hard and shallow ones shade smooth, and each face carries the
// colour it is painted, so one form can hold its panel lines, dark intakes and bare metal.

/** What a face is painted: `BASE` takes the colour the form is drawn in, `TRIM` goes into the form's second skin,
 *  drawn over the same shape in the drone's own coat, and any other number is a colour baked in. */
export const BASE = -1
export const TRIM = -2
export type Ink = number

export type P = [number, number, number]
/** Where on a lofted hull a face lies, from its keel up to its deck. */
export type Zone = 'keel' | 'bilge' | 'low' | 'seam' | 'side' | 'shoulder' | 'deck' | 'nose' | 'tail'
export interface Loft {
  /** The height of the seam between the shell and the belly. */
  belt?: number
  seam?: number
  /** How far the top edge comes in and drops, as parts of the width and of the height above the belt. */
  shoulder?: [number, number]
  bilge?: [number, number]
  /** Faces round each of those edges: 1 is a flat chamfer. */
  steps?: number
  /** Extra stations between the ones given, eased, for a hull that curves. */
  smooth?: number
  /** Dark panel lines across the hull. */
  cuts?: number[]
  /** Other places a change of colour needs an edge. */
  marks?: number[]
  ink?: (zone: Zone, z: number, k: number) => Ink | undefined
}

export const SEAM = 0x14191d
const { sin, cos, abs, sqrt, hypot, PI, max, min } = Math

const matrix = new T.Matrix4()
const euler = new T.Euler(0, 0, 0, 'YXZ')
const quat = new T.Quaternion()
const at = new T.Vector3()
const ONE = new T.Vector3(1, 1, 1)
const UP = new T.Vector3(0, 1, 0)

export class Shell {
  private pos: number[] = []
  private ink: number[] = []
  private space = [new T.Matrix4()]
  constructor(readonly fine: boolean) {}

  private get here() {
    return this.space[this.space.length - 1]
  }
  /** Runs `build` in a space moved and turned from this one. */
  at(x: number, y: number, z: number, rx: number, ry: number, rz: number, build: () => void) {
    matrix.compose(at.set(x, y, z), quat.setFromEuler(euler.set(rx, ry, rz)), ONE)
    this.space.push(this.here.clone().multiply(matrix))
    build()
    this.space.pop()
    return this
  }
  /** Both sides: `k` is -1 on the left and 1 on the right. */
  both(build: (k: number) => void) {
    build(-1)
    build(1)
    return this
  }
  /** `n` copies turned round Y. */
  round(n: number, from: number, build: (i: number) => void) {
    for (let i = 0; i < n; i++) this.at(0, 0, 0, 0, from + (i * PI * 2) / n, 0, () => build(i))
    return this
  }
  private vertex(p: P) {
    at.set(p[0], p[1], p[2]).applyMatrix4(this.here)
    this.pos.push(at.x, at.y, at.z)
  }
  tri(a: P, b: P, c: P, ink: Ink) {
    this.vertex(a)
    this.vertex(b)
    this.vertex(c)
    this.ink.push(ink)
  }
  quad(a: P, b: P, c: P, d: P, ink: Ink) {
    this.tri(a, b, c, ink)
    this.tri(a, c, d, ink)
  }
  /** Rings of points, each joined to the next, the points running anticlockwise seen from the far end. */
  private rings(rows: P[][], ink: (i: number, j: number) => Ink) {
    for (let i = 0; i + 1 < rows.length; i++) {
      const r = rows[i],
        s = rows[i + 1],
        n = r.length
      for (let j = 0; j < n; j++) {
        const k = (j + 1) % n,
          c = ink(i, j)
        if (hypot(r[j][0] - r[k][0], r[j][1] - r[k][1], r[j][2] - r[k][2]) < 1e-6) this.tri(r[j], s[k], s[j], c)
        else if (hypot(s[j][0] - s[k][0], s[j][1] - s[k][1], s[j][2] - s[k][2]) < 1e-6) this.tri(r[j], r[k], s[j], c)
        else this.quad(r[j], r[k], s[k], s[j], c)
      }
    }
  }
  private cap(ring: P[], ink: Ink, front: boolean) {
    const m: P = [0, 0, 0]
    for (const p of ring) for (let i = 0; i < 3; i++) m[i] += p[i] / ring.length
    for (let j = 0; j < ring.length; j++) {
      const a = ring[j],
        b = ring[(j + 1) % ring.length]
      if (front) this.tri(b, a, m, ink)
      else this.tri(a, b, m, ink)
    }
  }

  /** A hull along Z from stations of [z, half width, top, bottom], front to back. */
  loft(stations: number[][], o: Loft = {}) {
    const { belt = 0, seam = 0.012, shoulder = [0.4, 0.55], bilge = [0.45, 0.6], cuts = [], marks = [] } = o
    const steps = o.steps ?? 1
    const sub = o.smooth ? (this.fine ? o.smooth : max(1, o.smooth >> 1)) : 1
    let line = stations
    if (sub > 1) {
      line = []
      for (let i = 0; i + 1 < stations.length; i++) {
        const [a, b, c, d] = [
          stations[max(0, i - 1)],
          stations[i],
          stations[i + 1],
          stations[min(stations.length - 1, i + 2)],
        ]
        for (let j = 0; j < sub; j++) {
          const t = j / sub
          line.push(
            b.map((v, k) =>
              k
                ? 0.5 *
                  (2 * v +
                    (c[k] - a[k]) * t +
                    (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t +
                    (3 * v - a[k] - 3 * c[k] + d[k]) * t * t * t)
                : v + (c[0] - v) * t,
            ),
          )
        }
      }
      line.push(stations[stations.length - 1])
    }
    const when = (z: number) => {
      for (let i = 1; i < line.length; i++)
        if (z <= line[i][0]) {
          const a = line[i - 1],
            b = line[i],
            u = (z - a[0]) / (b[0] - a[0] || 1)
          return a.map((v, k) => v + (b[k] - v) * u)
        }
      return line[line.length - 1]
    }
    const zs = [...line.map((s) => s[0]), ...marks, ...cuts.flatMap((z) => [z - 0.0035, z + 0.0035])]
      .sort((a, b) => a - b)
      .filter((z, i, all) => !i || z - all[i - 1] > 1e-5)
    let zones: Zone[] = []
    const rows = zs.map((z) => {
      const [, w, yt, yb] = when(z)
      const h = yt - yb,
        mid = min(yt - 0.2 * h, max(yb + 0.2 * h + seam, belt))
      const right: [number, number, Zone][] = []
      // a quarter of an ellipse, in as many flats as asked for
      const edge = (iw: number, ih: number, y: number, up: number, zone: Zone) => {
        for (let i = 0; i <= steps; i++) {
          const a = ((up > 0 ? i : steps - i) / steps) * (PI / 2)
          right.push([w * (1 - iw + iw * cos(a)), y + up * ih * (sin(a) - 1), zone])
        }
      }
      edge(bilge[0], (mid - seam - yb) * bilge[1], yb, -1, 'bilge')
      right[right.length - 1][2] = 'low'
      right.push([w, mid - seam, 'seam'], [w, mid, 'side'])
      const n = right.length
      edge(shoulder[0], (yt - mid) * shoulder[1], yt, 1, 'shoulder')
      right[right.length - 1][2] = 'deck'
      void n
      zones = [
        ...right.map((p) => p[2]),
        ...right.map((_, i) => (i === right.length - 1 ? 'keel' : right[right.length - 2 - i][2]) as Zone),
      ]
      return [
        ...right.map((p): P => [p[0], p[1], z]),
        ...right.map((_, i): P => [-right[right.length - 1 - i][0], right[right.length - 1 - i][1], z]),
      ]
    })
    const half = zones.length / 2
    const paint = (zone: Zone, z: number, k: number) =>
      o.ink?.(zone, z, k) ??
      (zone === 'seam' ? SEAM : zone === 'keel' || zone === 'bilge' || zone === 'low' ? 0x4f5d66 : BASE)
    this.rings(rows, (i, j) => {
      const z = (zs[i] + zs[i + 1]) / 2
      if (cuts.some((c) => abs(c - z) < 0.003)) return SEAM
      return paint(zones[j], z, j < half ? 1 : -1)
    })
    this.cap(rows[0], paint('nose', zs[0], 0), true)
    this.cap(rows[rows.length - 1], paint('tail', zs[zs.length - 1], 0), false)
    return this
  }

  /** Turned round Y from [radius, height, ink?] points, from the bottom up its outside. The ink paints the band
   *  up to the next point. A profile that comes back down the inside is a hollow. */
  turn(profile: [number, number, Ink?][], sides = 20, ink?: (i: number, j: number) => Ink | undefined) {
    const n = this.fine || sides <= 8 ? sides : max(6, Math.round(sides * 0.6))
    const rows = profile.map(([r, y]) =>
      Array.from({ length: n }, (_, j): P => {
        const a = (j / n) * PI * 2
        return [r * cos(a), y, -r * sin(a)]
      }),
    )
    this.rings(rows, (i, j) => ink?.(i, j / n) ?? profile[i][2] ?? BASE)
    return this
  }
  /** The same, lying along Z with the last point at the back. */
  bore(
    x: number,
    y: number,
    z: number,
    profile: [number, number, Ink?][],
    sides = 16,
    ink?: (i: number, j: number) => Ink | undefined,
  ) {
    return this.at(x, y, z, PI / 2, 0, 0, () => this.turn(profile, sides, ink))
  }
  /** A tube between two points. */
  tube(a: P, b: P, r: number, ink: Ink = BASE, r2 = r, sides = 8) {
    const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      len = d.length()
    this.space.push(
      this.here
        .clone()
        .multiply(
          new T.Matrix4().compose(
            new T.Vector3(...a),
            new T.Quaternion().setFromUnitVectors(UP, d.divideScalar(len)),
            ONE,
          ),
        ),
    )
    this.turn(
      [
        [0, 0, ink],
        [r, 0, ink],
        [r2, len, ink],
        [0, len],
      ],
      sides,
    )
    this.space.pop()
    return this
  }
  /** A block with its edges cut off. `ink` may paint its six faces: right, left, top, bottom, back, front. */
  block(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    ink: Ink | Ink[] = BASE,
    c = min(w, h, d) * 0.18,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    return this.at(x, y, z, rx, ry, rz, () => {
      const s = [w / 2, h / 2, d / 2]
      const of = (f: number) => (Array.isArray(ink) ? ink[f] : ink)
      const edge = Array.isArray(ink) ? ink[2] : ink
      const pt = (i: number, a: number, j: number, b: number, k: number, e: number): P => {
        const p: P = [0, 0, 0]
        p[i] = a
        p[j] = b
        p[k] = e
        return p
      }
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3,
          k = (i + 2) % 3
        for (const q of [1, -1]) {
          const a = pt(i, q * s[i], j, s[j] - c, k, s[k] - c),
            b = pt(i, q * s[i], j, -s[j] + c, k, s[k] - c),
            e = pt(i, q * s[i], j, -s[j] + c, k, -s[k] + c),
            f = pt(i, q * s[i], j, s[j] - c, k, -s[k] + c)
          if (q > 0) this.quad(a, b, e, f, of(i * 2))
          else this.quad(f, e, b, a, of(i * 2 + 1))
        }
        // the bevel along each edge that runs in k
        if (c > 0)
          for (const q of [1, -1])
            for (const r of [1, -1]) {
              const a = pt(i, q * s[i], j, r * (s[j] - c), k, s[k] - c),
                b = pt(i, q * (s[i] - c), j, r * s[j], k, s[k] - c),
                e = pt(i, q * (s[i] - c), j, r * s[j], k, -s[k] + c),
                f = pt(i, q * s[i], j, r * (s[j] - c), k, -s[k] + c)
              if (q * r > 0) this.quad(a, f, e, b, edge)
              else this.quad(b, e, f, a, edge)
            }
      }
      if (c > 0)
        for (const q of [1, -1])
          for (const r of [1, -1])
            for (const t of [1, -1]) {
              const a: P = [q * s[0], r * (s[1] - c), t * (s[2] - c)],
                b: P = [q * (s[0] - c), r * s[1], t * (s[2] - c)],
                e: P = [q * (s[0] - c), r * (s[1] - c), t * s[2]]
              if (q * r * t > 0) this.tri(a, b, e, edge)
              else this.tri(a, e, b, edge)
            }
    })
  }
  /** A plate cut to an outline of [x, z] points (convex, either way round), `t` thick with a bevelled edge, and a
   *  panel let into its upper face when `panel` is given. */
  plate(outline: [number, number][], t: number, ink: Ink = BASE, panel?: Ink, c = t * 0.35, inset = 0.22) {
    let area = 0
    outline.forEach(([x, z], i) => {
      const [u, v] = outline[(i + 1) % outline.length]
      area += x * v - u * z
    })
    // anticlockwise seen from above, where z runs down the page
    const line = area > 0 ? [...outline].reverse() : outline
    const n = line.length
    const mx = line.reduce((a, p) => a + p[0], 0) / n,
      mz = line.reduce((a, p) => a + p[1], 0) / n
    // moved in from every edge by the same distance
    const inner = (d: number, y: number): P[] =>
      line.map((p, i) => {
        const a = line[(i + n - 1) % n],
          b = line[(i + 1) % n]
        const l1 = hypot(p[0] - a[0], p[1] - a[1]) || 1,
          l2 = hypot(b[0] - p[0], b[1] - p[1]) || 1
        const n1 = [-(p[1] - a[1]) / l1, (p[0] - a[0]) / l1],
          n2 = [-(b[1] - p[1]) / l2, (b[0] - p[0]) / l2]
        const s = n1[0] * (mx - p[0]) + n1[1] * (mz - p[1]) < 0 ? -1 : 1
        const k = max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1])
        return [p[0] + (s * d * (n1[0] + n2[0])) / k, y, p[1] + (s * d * (n1[1] + n2[1])) / k]
      })
    const reach = min(...line.map((p) => hypot(p[0] - mx, p[1] - mz)))
    const rows = [inner(c, -t / 2), inner(0, -t / 2 + c), inner(0, t / 2 - c), inner(c, t / 2)]
    if (panel !== undefined) {
      const d = c + reach * inset
      rows.push(inner(d, t / 2), inner(d + 0.006, t / 2 - 0.002))
    }
    this.rings(rows, (i) => (i === 4 ? SEAM : ink))
    this.cap(rows[0], ink, true)
    this.cap(rows[rows.length - 1], panel ?? ink, false)
    return this
  }
  /** Louvres: a dark mouth with bright slats across it, facing up. */
  vent(x: number, y: number, z: number, w: number, d: number, n: number, ink: Ink, rx = 0, ry = 0, rz = 0) {
    return this.at(x, y, z, rx, ry, rz, () => {
      this.block(0, 0, 0, w, 0.012, d, SEAM, 0.002)
      for (let i = 0; i < n; i++)
        this.block(0, 0.007, -d / 2 + (d * (i + 0.5)) / n, w * 0.88, 0.006, (d / n) * 0.42, ink, 0, 0.35)
    })
  }

  /** The finished form, and the skin of its `TRIM` faces if it has any. Both are fitted to a box one unit on a
   *  side round the origin; `box` says how large that box really is and where its middle was. */
  build(crease = 0.6) {
    const n = this.pos.length / 9,
      p = this.pos
    const faces = new Float32Array(n * 3),
      flat = new Float32Array(n * 3)
    const meet = new Map<string, number[]>()
    const key = (i: number) =>
      `${Math.round(p[i] * 5000)},${Math.round(p[i + 1] * 5000)},${Math.round(p[i + 2] * 5000)}`
    for (let f = 0; f < n; f++) {
      const o = f * 9
      const ax = p[o + 3] - p[o],
        ay = p[o + 4] - p[o + 1],
        az = p[o + 5] - p[o + 2]
      const bx = p[o + 6] - p[o],
        by = p[o + 7] - p[o + 1],
        bz = p[o + 8] - p[o + 2]
      const x = ay * bz - az * by,
        y = az * bx - ax * bz,
        z = ax * by - ay * bx
      const l = sqrt(x * x + y * y + z * z) || 1
      faces.set([x, y, z], f * 3)
      flat.set([x / l, y / l, z / l], f * 3)
      for (let v = 0; v < 3; v++) {
        const k = key(o + v * 3),
          m = meet.get(k)
        if (m) m.push(f)
        else meet.set(k, [f])
      }
    }
    const limit = cos(crease)
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < p.length; i++) {
      lo[i % 3] = min(lo[i % 3], p[i])
      hi[i % 3] = max(hi[i % 3], p[i])
    }
    const size = lo.map((v, i) => max(1e-4, hi[i] - v)) as P,
      mid = lo.map((v, i) => (v + hi[i]) / 2) as P
    const skin = (trim: boolean) => {
      const which: number[] = []
      for (let f = 0; f < n; f++) if ((this.ink[f] === TRIM) === trim) which.push(f)
      if (!which.length) return
      const pos = new Float32Array(which.length * 9),
        nor = new Float32Array(which.length * 9),
        dye = new Uint8Array(which.length * 12)
      which.forEach((f, w) => {
        for (let v = 0; v < 3; v++) {
          const o = f * 9 + v * 3
          let x = 0,
            y = 0,
            z = 0
          for (const g of meet.get(key(o))!) {
            if (
              flat[f * 3] * flat[g * 3] + flat[f * 3 + 1] * flat[g * 3 + 1] + flat[f * 3 + 2] * flat[g * 3 + 2] <
              limit
            )
              continue
            x += faces[g * 3]
            y += faces[g * 3 + 1]
            z += faces[g * 3 + 2]
          }
          // The matrix that stretches the form back to size bends its normals too, so they are bent the other way here.
          x *= size[0]
          y *= size[1]
          z *= size[2]
          const l = sqrt(x * x + y * y + z * z) || 1
          for (let i = 0; i < 3; i++) pos[w * 9 + v * 3 + i] = (p[o + i] - mid[i]) / size[i]
          nor.set([x / l, y / l, z / l], w * 9 + v * 3)
          const c = this.ink[f]
          if (c >= 0) dye.set([c >> 16, c >> 8, c, 255], w * 12 + v * 4)
        }
      })
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(pos, 3))
      g.setAttribute('normal', new T.BufferAttribute(nor, 3))
      g.setAttribute('dye', new T.BufferAttribute(dye, 4, true))
      return g
    }
    return { body: skin(false)!, trim: skin(true), size, mid }
  }
}
