// The wind-bent hawthorns, each one drawn by hand: every point of the trunk, every limb and every pad of leaf is a
// number set down here, not grown from a seed. A point is [downwind, up, across] in tree heights, the foot at 0 and
// the top of the leaf at 1. Three trees; a prop takes one by its seed, and half of them are mirrored across the wind.

// A length of wood: the points it passes through, its width at the first and at the last as a share of the
// trunk's, and its kind: 0 trunk, 1 limb, 2 twig, 3 root.
type Path = [number[], number, number, number]
// [downwind, up, across, half length along the wind, half height, half width]
type Pad = [number, number, number, number, number, number]
interface Model {
  points: [number, number, number][]
  paths: Path[]
  pads: Pad[]
}

// The flag: one leaning stem that forks high, the leaf drawn out downwind in one long wedge.
const flag: Model = {
  points: [
    [0, 0, 0], // 0 foot
    [0.03, 0.12, 0.015],
    [0.05, 0.26, 0],
    [0.11, 0.4, -0.02],
    [0.21, 0.53, 0], // 4 fork
    [0.33, 0.62, 0.07], // 5 the low limb
    [0.5, 0.68, 0.13],
    [0.68, 0.71, 0.16],
    [0.86, 0.7, 0.19], // 8
    [0.3, 0.66, -0.09], // 9 the high limb
    [0.43, 0.77, -0.13],
    [0.6, 0.84, -0.12],
    [0.76, 0.87, -0.08], // 12
    [0.17, 0.66, 0.04], // 13 the short limb into the wind
    [0.16, 0.78, 0.08],
    [0.1, 0.88, 0.11], // 15
    [0.52, 0.8, 0.2], // 16 twigs
    [0.72, 0.8, 0.06],
    [0.34, 0.88, -0.2],
    [0.52, 0.95, -0.03],
    [0.24, 0.88, 0],
    [0.6, 0.6, 0.26], // 21
    [0.05, 0.015, 0.05], // 22 roots
    [0.1, -0.03, 0.09],
    [-0.05, 0.015, 0.03],
    [-0.1, -0.03, 0.05],
    [0.01, 0.015, -0.06],
    [0.03, -0.03, -0.11], // 27
  ],
  paths: [
    [[0, 1, 2, 3, 4], 1, 0.7, 0],
    [[4, 5, 6, 7, 8], 0.56, 0.1, 1],
    [[4, 9, 10, 11, 12], 0.5, 0.1, 1],
    [[4, 13, 14, 15], 0.4, 0.08, 1],
    [[6, 16], 0.2, 0.05, 2],
    [[7, 17], 0.16, 0.05, 2],
    [[10, 18], 0.2, 0.05, 2],
    [[11, 19], 0.18, 0.05, 2],
    [[14, 20], 0.16, 0.05, 2],
    [[6, 21], 0.16, 0.05, 2],
    [[1, 22, 23], 0.6, 0.14, 3],
    [[1, 24, 25], 0.55, 0.14, 3],
    [[1, 26, 27], 0.5, 0.14, 3],
  ],
  pads: [
    [0.5, 0.8, -0.02, 0.34, 0.17, 0.3],
    [0.82, 0.74, 0.1, 0.26, 0.12, 0.22],
    [0.2, 0.82, 0.05, 0.22, 0.12, 0.2],
    [0.52, 0.93, -0.04, 0.24, 0.09, 0.22],
    [0.5, 0.7, 0.22, 0.2, 0.1, 0.17],
    [0.38, 0.78, -0.24, 0.2, 0.11, 0.17],
  ],
}

// The twin: forked near the ground into two stems, rounder and more upright.
const twin: Model = {
  points: [
    [0, 0, 0],
    [0.02, 0.1, 0],
    [0.04, 0.2, 0.01],
    [0.07, 0.29, 0.01], // 3 fork
    [0.13, 0.39, 0.06], // 4 the downwind stem
    [0.2, 0.5, 0.1],
    [0.28, 0.6, 0.13],
    [0.36, 0.7, 0.14],
    [0.5, 0.8, 0.12], // 8
    [0.07, 0.4, -0.05], // 9 the upright stem
    [0.09, 0.52, -0.1],
    [0.14, 0.64, -0.14],
    [0.2, 0.75, -0.16],
    [0.31, 0.86, -0.18], // 13
    [0.3, 0.55, 0.17], // 14 a side limb off the downwind stem
    [0.44, 0.6, 0.23],
    [0.6, 0.62, 0.27], // 16
    [0.03, 0.64, -0.05], // 17 a spur into the wind
    [0.02, 0.76, -0.03],
    [0.46, 0.9, 0.04], // 19 twigs
    [0.3, 0.92, 0.0],
    [0.4, 0.74, 0.26],
    [0.2, 0.9, -0.28],
    [0.05, 0.015, 0.05], // 23 roots
    [0.11, -0.03, 0.08],
    [-0.05, 0.015, 0.02],
    [-0.1, -0.03, 0.03],
    [0.01, 0.015, -0.06],
    [0.02, -0.03, -0.11], // 28
  ],
  paths: [
    [[0, 1, 2, 3], 1, 0.82, 0],
    [[3, 4, 5, 6, 7, 8], 0.64, 0.1, 1],
    [[3, 9, 10, 11, 12, 13], 0.6, 0.1, 1],
    [[5, 14, 15, 16], 0.3, 0.07, 1],
    [[10, 17, 18], 0.22, 0.06, 2],
    [[7, 19], 0.18, 0.05, 2],
    [[12, 20], 0.18, 0.05, 2],
    [[15, 21], 0.14, 0.05, 2],
    [[12, 22], 0.16, 0.05, 2],
    [[1, 23, 24], 0.6, 0.14, 3],
    [[1, 25, 26], 0.55, 0.14, 3],
    [[1, 27, 28], 0.5, 0.14, 3],
  ],
  pads: [
    [0.36, 0.82, -0.02, 0.36, 0.19, 0.34],
    [0.62, 0.68, 0.24, 0.24, 0.12, 0.2],
    [0.07, 0.78, -0.04, 0.2, 0.12, 0.19],
    [0.36, 0.95, -0.06, 0.24, 0.08, 0.22],
    [0.5, 0.84, 0.14, 0.22, 0.12, 0.2],
  ],
}

// The old leaner: low and long, one limb reaching far downwind, a bare spur where another died back.
const leaner: Model = {
  points: [
    [0, 0, 0],
    [0.04, 0.09, 0],
    [0.1, 0.2, 0.01],
    [0.19, 0.32, 0.02],
    [0.31, 0.43, 0], // 4 fork
    [0.44, 0.49, -0.02], // 5 the long limb
    [0.58, 0.54, -0.04],
    [0.72, 0.6, -0.07],
    [0.85, 0.63, -0.09],
    [0.98, 0.63, -0.1], // 9
    [0.34, 0.55, 0.06], // 10 the limb that climbs
    [0.39, 0.67, 0.1],
    [0.46, 0.78, 0.13],
    [0.62, 0.89, 0.16], // 13
    [0.27, 0.53, -0.07], // 14 the dead spur
    [0.24, 0.63, -0.13],
    [0.33, 0.8, 0.17], // 16 twigs
    [0.66, 0.74, 0.04],
    [0.8, 0.74, -0.14],
    [0.5, 0.92, 0.08],
    [0.06, 0.015, 0.05], // 20 roots
    [0.12, -0.03, 0.09],
    [-0.05, 0.015, 0.02],
    [-0.11, -0.03, 0.03],
    [0.0, 0.015, -0.06],
    [0.0, -0.03, -0.12], // 25
  ],
  paths: [
    [[0, 1, 2, 3, 4], 1, 0.72, 0],
    [[4, 5, 6, 7, 8, 9], 0.54, 0.09, 1],
    [[4, 10, 11, 12, 13], 0.52, 0.09, 1],
    [[4, 14, 15], 0.3, 0.1, 2],
    [[11, 16], 0.18, 0.05, 2],
    [[6, 17], 0.2, 0.05, 2],
    [[7, 18], 0.16, 0.05, 2],
    [[12, 19], 0.16, 0.05, 2],
    [[1, 20, 21], 0.6, 0.14, 3],
    [[1, 22, 23], 0.55, 0.14, 3],
    [[1, 24, 25], 0.5, 0.14, 3],
  ],
  pads: [
    [0.82, 0.68, -0.08, 0.3, 0.13, 0.25],
    [0.52, 0.86, 0.12, 0.32, 0.15, 0.28],
    [1.0, 0.62, -0.04, 0.18, 0.08, 0.15],
    [0.32, 0.8, 0.15, 0.2, 0.1, 0.18],
    [0.66, 0.78, 0.02, 0.24, 0.12, 0.2],
  ],
}
const models = [flag, twin, leaner]

// Downwind: the prevailing wind comes from the south-west.
const windX = 0.8,
  windZ = -0.6
// How far a tree reaches along the ground for each metre it stands.
const reach = 0.82

export interface Shelf {
  x: number
  y: number
  z: number
  rx: number
  ry: number
  rz: number
}
export interface Limb {
  points: number[][]
  start: number
  end: number
  kind: number
}
// A tree in metres from its own foot. Every length of wood is drawn as a smooth curve through its points, cut
// into short pieces [x, y, z, X, Y, Z, width, kind] that thin evenly from one end to the other.
export function thornFrame(p: { w: number; h: number; seed: number }) {
  const model = models[p.seed % 3],
    side = (p.seed >> 1) % 2 ? -1 : 1,
    h = p.h
  const at = ([u, y, v]: number[]) => {
    const a = u * reach * h,
      c = v * side * reach * h
    return [a * windX - c * windZ, y * h, a * windZ + c * windX]
  }
  const points = model.points.map(at)
  const segs: number[][] = []
  const limbs: Limb[] = []
  const steps = 4
  for (const [ids, w0, w1, kind] of model.paths) {
    const q = ids.map((i) => points[i]),
      n = q.length - 1
    let last = q[0]
    const curve = [last]
    limbs.push({ points: curve, start: p.w * w0, end: p.w * w1, kind })
    for (let i = 0; i < n; i++) {
      const a = q[Math.max(0, i - 1)],
        b = q[i],
        c = q[i + 1],
        d = q[Math.min(n, i + 2)]
      for (let k = 1; k <= steps; k++) {
        const t = k / steps,
          t2 = t * t,
          t3 = t2 * t
        // Catmull-Rom through the four points round this span.
        const at = [0, 1, 2].map(
          (j) =>
            0.5 *
            (2 * b[j] +
              (c[j] - a[j]) * t +
              (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 +
              (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3),
        )
        const along = (i + t - 0.5 / steps) / n
        segs.push([...last, ...at, p.w * (w0 + (w1 - w0) * along), kind])
        curve.push(at)
        last = at
      }
    }
  }
  const pads: Shelf[] = model.pads.map((q) => {
    const [x, y, z] = at(q)
    return { x, y, z, rx: q[3] * reach * h, ry: q[4] * h, rz: q[5] * reach * h }
  })
  return { segs, limbs, pads, k: 1, spread: 1 }
}
