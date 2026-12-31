import { Area } from '../game/ids'
import type { Landscape } from './map'
import { clamp, max, noise } from '../game/math'

// The outline of the land outdoors, as a path in metres, so that it stays a clean line however far it is magnified.
type Dot = [x: number, z: number]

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

/** Where a hand tracing over a point would put it, up to `by` metres out. */
export const waver = (x: number, z: number, by: number): Dot => [
  x + 2 * by * (noise(x * 0.11, z * 0.11 + 31) - 0.5),
  z + 2 * by * (noise(x * 0.11 + 57, z * 0.11) - 0.5),
]

/** The coast: everything inside it is dry, and ponds are holes in it. With it, the box that has all of it in view. */
export function coast(m: Landscape, box: { x0: number; x1: number; z0: number; z1: number }) {
  const step = m.area === Area.Village ? 2 : 4,
    x0 = box.x0 - 88,
    z0 = box.z0 - 88,
    w = Math.ceil((box.x1 + 88 - x0) / step),
    h = Math.ceil((box.z1 + 88 - z0) / step),
    stride = w + 1
  const dry = new Float32Array(stride * (h + 1)).fill(-1.6)
  for (let j = 1; j < h; j++)
    for (let i = 1; i < w; i++) {
      const x = x0 + i * step,
        z = z0 + j * step
      const y = m.area === Area.Island && z > -152 && Math.abs(x) <= 8 ? m.ground(x, z) : m.sample(x, z)
      dry[i + j * stride] = clamp(y - m.water(x, z), -1.6, 1.6)
    }
  const path = new Path2D(),
    all = { ...box }
  for (const run of trace(soften(dry, stride, 4), stride, 0)) {
    const line = run.map(([i, j]): Dot => waver(x0 + i * step, z0 + j * step, step * 0.7))
    let left = Infinity,
      right = -Infinity
    for (const [x] of line) {
      left = Math.min(left, x)
      right = max(right, x)
    }
    // Puddles and lone rocks in the sea are left out.
    if (right - left < 14) continue
    for (const [x, z] of line) {
      all.x0 = Math.min(all.x0, x - 4)
      all.x1 = max(all.x1, x + 4)
      all.z0 = Math.min(all.z0, z - 4)
      all.z1 = max(all.z1, z + 4)
    }
    if (run[0] === run[run.length - 1]) line[line.length - 1] = line[0]
    pen(path, line)
  }
  return { path, box: all }
}
