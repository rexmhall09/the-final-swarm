import { Area } from '../game/ids'
import type { Landscape } from './map'
import { clamp, hash, max, min, mix, noise, smooth } from '../game/math'

// The outdoor sheets of the atlas. The heightfield is sampled once an area; everything drawn from it is either a
// painted wash or a path in metres, so the coast stays a clean line however far the sheet is magnified.
type Dot = [x: number, z: number]
export interface Land {
  page: HTMLCanvasElement
  x0: number
  z0: number
  w: number
  h: number
  coast: Path2D
  // Where the sea deepens, nearest the shore first.
  shoals: Path2D[]
  contours: Path2D
  hachures: Path2D
  /** Metres of open water between a point and the nearest land. */
  offing(x: number, z: number): number
}

/** Follow one level through a grid of heights. Each run is a list of grid positions; one that ends where it began
 * is a closed loop, and every run is closed if the edge of the grid is below the level. */
export function trace(field: Float32Array, stride: number, level: number): Dot[][] {
  const rows = field.length / stride,
    dots = new Map<number, Dot>(),
    links = new Map<number, number[]>()
  const cross = (a: number, across: boolean) => {
    const id = 2 * a + (across ? 0 : 1)
    if (!dots.has(id)) {
      const p = field[a],
        q = field[across ? a + 1 : a + stride],
        t = (level - p) / (q - p)
      const i = a % stride,
        j = Math.floor(a / stride)
      dots.set(id, across ? [i + t, j] : [i, j + t])
      links.set(id, [])
    }
    return id
  }
  for (let j = 0; j + 1 < rows; j++)
    for (let i = 0; i + 1 < stride; i++) {
      const k = i + j * stride
      const a = field[k] < level,
        b = field[k + 1] < level,
        c = field[k + stride + 1] < level,
        d = field[k + stride] < level
      if (a === b && b === c && c === d) continue
      const met: number[] = []
      if (a !== b) met.push(cross(k, true))
      if (b !== c) met.push(cross(k + 1, false))
      if (c !== d) met.push(cross(k + stride, true))
      if (d !== a) met.push(cross(k, false))
      for (let n = 0; n < met.length; n += 2) {
        links.get(met[n])!.push(met[n + 1])
        links.get(met[n + 1])!.push(met[n])
      }
    }
  const runs: Dot[][] = [],
    used = new Set<number>()
  const walk = (from: number) => {
    const run: Dot[] = []
    let at: number | undefined = from
    while (at !== undefined) {
      used.add(at)
      run.push(dots.get(at)!)
      at = links.get(at)!.find((n) => !used.has(n))
    }
    return run
  }
  for (const [id, next] of links) if (next.length === 1 && !used.has(id)) runs.push(walk(id))
  for (const id of links.keys())
    if (!used.has(id)) {
      const run = walk(id)
      if (run.length > 2) runs.push([...run, run[0]])
    }
  return runs
}

// Round the corners off a run by drawing through the middle of each of its steps.
function pen(path: Path2D, run: Dot[]) {
  const last = run.length - 1,
    closed = run[0] === run[last]
  const half = (a: Dot, b: Dot): Dot => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const start = closed ? half(run[0], run[1]) : run[0]
  path.moveTo(...start)
  for (let i = 1; i < last; i++) path.quadraticCurveTo(...run[i], ...half(run[i], run[i + 1]))
  if (closed) {
    path.quadraticCurveTo(...run[0], ...start)
    path.closePath()
  } else path.lineTo(...run[last])
}

function soften(field: Float32Array, stride: number, times: number) {
  const rows = field.length / stride
  let from = field
  for (let n = 0; n < times; n++)
    for (const step of [1, stride]) {
      const to = new Float32Array(from.length)
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < stride; i++) {
          const k = i + j * stride,
            first = step === 1 ? i === 0 : j === 0,
            end = step === 1 ? i === stride - 1 : j === rows - 1
          to[k] = (from[first ? k : k - step] + 2 * from[k] + from[end ? k : k + step]) / 4
        }
      from = to
    }
  return from
}

// The low ground is moss, the high ground bare parchment.
const washes = [
  [111, 129, 95],
  [141, 150, 104],
  [180, 169, 116],
  [205, 180, 127],
  [218, 196, 148],
]

export function relief(m: Landscape, box: { x0: number; x1: number; z0: number; z1: number }): Land {
  const step = m.area === Area.Village ? 2 : 4
  const x0 = Math.floor(box.x0 / step) * step - 88,
    z0 = Math.floor(box.z0 / step) * step - 88
  const w = Math.ceil((box.x1 + 88 - x0) / step),
    h = Math.ceil((box.z1 + 88 - z0) / step)
  const stride = w + 1,
    size = stride * (h + 1)
  const raw = new Float32Array(size),
    wet = new Float32Array(size),
    bare = new Float32Array(size)
  for (let j = 0; j <= h; j++)
    for (let i = 0; i <= w; i++) {
      const x = x0 + i * step,
        z = z0 + j * step,
        k = i + j * stride
      const y = m.area === Area.Island && z > -152 && Math.abs(x) <= 8 ? m.ground(x, z) : m.sample(x, z)
      const sea = m.water(x, z),
        edge = i === 0 || j === 0 || i === w || j === h
      raw[k] = max(y, sea)
      wet[k] = edge ? -1.6 : clamp(y - sea, -1.6, 1.6) + 0.9 * (noise(x * 0.13, z * 0.13) - 0.5)
      bare[k] = m.drained(x, z)
    }
  const shore = soften(wet, stride, 1),
    height = soften(raw, stride, 2)
  const place = (run: Dot[]) => run.map(([i, j]): Dot => [x0 + i * step, z0 + j * step])
  const outline = (field: Float32Array, level: number) => {
    const path = new Path2D()
    for (const run of trace(field, stride, level))
      if (run.length > 4) {
        const line = place(run)
        if (run[0] === run[run.length - 1]) line[line.length - 1] = line[0]
        pen(path, line)
      }
    return path
  }

  // How far each part of the sea is from land, spread out from the shore in two passes.
  const far = new Float32Array(size)
  for (let k = 0; k < size; k++) far[k] = shore[k] > 0 ? 0 : 1e4
  const reach = (k: number, i: number, j: number, by: number) => {
    if (i < 0 || j < 0 || i > w || j > h) return
    far[k] = min(far[k], far[i + j * stride] + by * step)
  }
  for (let j = 0; j <= h; j++)
    for (let i = 0; i <= w; i++) {
      const k = i + j * stride
      reach(k, i - 1, j, 1)
      reach(k, i, j - 1, 1)
      reach(k, i - 1, j - 1, 1.41)
      reach(k, i + 1, j - 1, 1.41)
    }
  for (let j = h; j >= 0; j--)
    for (let i = w; i >= 0; i--) {
      const k = i + j * stride
      reach(k, i + 1, j, 1)
      reach(k, i, j + 1, 1)
      reach(k, i + 1, j + 1, 1.41)
      reach(k, i - 1, j + 1, 1.41)
    }
  const depth = soften(far, stride, 2).map((d) => -d)
  const wide = m.area === Area.Village ? 1 : 2.1
  const shoals = [4.5, 9.5, 16].map((d) => outline(depth, -d * wide))

  // The wash, from curved patches of the survey so that none of its squares show.
  const unit = m.area === Area.Village ? 4 : 5
  const page = document.createElement('canvas')
  page.width = w * unit
  page.height = h * unit
  const c = page.getContext('2d')!,
    image = c.createImageData(page.width, page.height),
    out = image.data
  let low = Infinity,
    high = -Infinity
  for (let k = 0; k < size; k++)
    if (shore[k] > 1) {
      low = min(low, height[k])
      high = max(high, height[k])
    }
  const span = max(9, high - low)
  // Weights of the three survey points around each pixel, and how the height changes over them.
  const bend = Array.from({ length: unit }, (_, n) => {
    const f = (n + 0.5) / unit,
      back = f < 0.5 ? 1 : 0,
      t = f - 1 + back
    return [(0.5 - t) ** 2 / 2, 0.75 - t * t, (0.5 + t) ** 2 / 2, t - 0.5, -2 * t, t + 0.5, back]
  })
  for (let j = 0, at = 0; j < page.height; j++) {
    const row = Math.floor(j / unit),
      v = bend[j % unit]
    for (let i = 0; i < page.width; i++, at += 4) {
      const col = Math.floor(i / unit),
        u = bend[i % unit]
      if (depth[col + row * stride] < -3 * step) continue
      let y = 0,
        dx = 0,
        dz = 0,
        worn = 0
      for (let b = 0; b < 3; b++)
        for (let a = 0; a < 3; a++) {
          const k = min(w, max(0, col + a - u[6])) + min(h, max(0, row + b - v[6])) * stride,
            q = height[k]
          y += q * u[a] * v[b]
          dx += q * u[a + 3] * v[b]
          dz += q * u[a] * v[b + 3]
          worn += bare[k] * u[a] * v[b]
        }
      const x = i / unit,
        z = j / unit
      // Pigment gathers in uneven pools, and lies in broad strokes rather than an even gradient.
      const blot = noise(x * 0.31, z * 0.31) - 0.5,
        dab = noise(x * 1.7, z * 0.5) - 0.5
      const tone = clamp(((y - low) / span) * 1.12 + 0.13 * blot + 0.05 * dab) * (washes.length - 1)
      const n = min(washes.length - 2, Math.floor(tone)),
        t = smooth(0.28, 0.72, tone - n)
      const light = clamp((dx + dz) / step, -1.1, 1.1)
      const shade = (light > 0 ? 24 : 46) * light + 9 * blot + 11 * dab
      for (let p = 0; p < 3; p++)
        out[at + p] =
          mix(mix(washes[n][p], washes[n + 1][p], t), [128, 111, 94][p], worn * 0.75) + shade * (p === 2 ? 0.75 : 1)
      out[at + 3] = 255
    }
  }
  c.putImageData(image, 0, 0)

  const contours = new Path2D(),
    gap = span / 7
  const inland = height.map((y, k) => (shore[k] > 0.7 ? y : low - 1))
  for (let n = 1; n < 7; n++)
    for (const run of trace(inland, stride, low + n * gap)) {
      // Lift the pen where a contour would run along the edge of a cliff.
      let line: Dot[] = []
      const lift = () => {
        if (line.length > 5) pen(contours, line)
        line = []
      }
      for (const [i, j] of run) {
        if (shore[Math.round(i) + Math.round(j) * stride] > 1.2) line.push([x0 + i * step, z0 + j * step])
        else lift()
      }
      lift()
    }

  // Short strokes down the steep ground, longest where it falls furthest.
  const hachures = new Path2D()
  for (let j = 2; j < h - 1; j++)
    for (let i = 2; i < w - 1; i++) {
      const k = i + j * stride
      if (shore[k] < 0.25) continue
      const dx = (height[k + 1] - height[k - 1]) / (2 * step),
        dz = (height[k + stride] - height[k - stride]) / (2 * step)
      const steep = Math.hypot(dx, dz)
      if (steep < 0.34) continue
      for (let n = 0; n < 2; n++) {
        if (hash(i * 2 + n, j) > steep * 1.25) continue
        const x = x0 + (i + hash(i, j * 2 + n) - 0.5) * step,
          z = z0 + (j + hash(j, i * 2 + n) - 0.5) * step
        const long = (step * clamp(steep, 0.4, 1) * 0.75) / steep,
          lean = 0.12 * (hash(i + n, j + 7) - 0.5)
        hachures.moveTo(x, z)
        hachures.quadraticCurveTo(
          x - dx * long * 0.5 + dz * lean * step,
          z - dz * long * 0.5 - dx * lean * step,
          x - dx * long,
          z - dz * long,
        )
      }
    }
  const offing = (x: number, z: number) => {
    const i = Math.round((x - x0) / step),
      j = Math.round((z - z0) / step)
    return i < 0 || j < 0 || i > w || j > h ? 999 : -depth[i + j * stride]
  }
  return { page, x0, z0, w: w * step, h: h * step, coast: outline(shore, 0), shoals, contours, hachures, offing }
}
