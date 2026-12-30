import { BufferGeometry, Float32BufferAttribute } from 'three'
import { dye } from './cloth'
import { longTail, shortTail, longHem, shortHem } from './heroSilk'

// Profiles drawn at their actual landmarks. A sweep can turn back on itself, so the
// lining and the outside of the hood can share a lip without a cut through the crown.
type Point = [number, number, number]
type Ring = Point[]

function sweep(rows: Ring[], loop = false) {
  const positions: number[] = []
  const indices: number[] = []
  const n = rows[0].length
  for (const row of rows) for (const p of row) positions.push(...p)
  for (let r = 0; r < rows.length - (loop ? 0 : 1); r++) {
    const a = r * n,
      b = ((r + 1) % rows.length) * n
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n
      indices.push(a + j, b + j, b + k, a + j, b + k, a + k)
    }
  }
  if (!loop) {
    // Separate cap normals leave a pressed edge, even on shallow cuffs.
    for (const end of [0, rows.length - 1]) {
      const row = rows[end]
      const base = positions.length / 3
      const centre = [0, 0, 0]
      for (const p of row) {
        positions.push(...p)
        for (let k = 0; k < 3; k++) centre[k] += p[k] / n
      }
      positions.push(...centre)
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        indices.push(base + n, base + (end ? j : i), base + (end ? i : j))
      }
    }
  }
  // Normalize each axis independently. Author in mm, instance in metres.
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setIndex(indices)
  g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  g.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -(min.z + max.z) / 2)
  g.scale(1 / (max.x - min.x), 1 / (max.y - min.y), 1 / (max.z - min.z))
  g.computeVertexNormals()
  return g
}

// Walk from the lining, over the turned edge and out to the seam down the back.
// Each section is an arch in XY, peaked over the eyes and pleated beside the jaw.
function stormHood(binding = false) {
  const arch = [
    [0, 1, -43],
    [0.17, 0.92, -36],
    [0.52, 0.78, -23],
    [0.83, 0.55, -7],
    [0.97, 0.27, 3],
    [0.96, -0.05, 10],
    [0.9, -0.32, 9],
    [1, -0.62, 4],
    [0.88, -0.85, 5],
    [0.52, -0.96, 3],
    [0, -1, 0],
  ]
  const around = arch.concat(
    arch
      .slice(1, -1)
      .reverse()
      .map(([x, y, z]) => [-x, y, z]),
  )
  const sections = binding
    ? [
        [-134, 117, 22, 270, 1],
        [-147, 118, 20, 274, 1],
        [-149, 140, 12, 296, 1],
        [-132, 149, 7, 305, 1],
        [-121, 150, 5, 304, 0.98],
        [-116, 140, 14, 292, 0.95],
      ]
    : [
        // depth, half-width, bottom, top, projection of the peak
        [75, 65, 63, 210, 0],
        [-45, 110, 23, 262, 0.3],
        [-132, 117, 23, 270, 1],
        [-143, 121, 22, 274, 1],
        [-146, 138, 13, 294, 1],
        [-131, 146, 9, 301, 1],
        [-115, 145, 6, 298, 0.9],
        [-86, 153, 2, 306, 0.6],
        [-1, 165, -8, 324, 0.15],
        [78, 161, -10, 318, 0],
        [144, 144, -4, 287, 0],
        [183, 107, 23, 248, 0],
        [203, 51, 55, 209, 0],
        [211, 12, 91, 180, 0],
      ]
  const g = sweep(
    sections.map(([z, w, bottom, top, peak]) =>
      around.map(([x, y, dz]): Point => [x * w, bottom + ((top - bottom) * (y + 1)) / 2, z + dz * peak]),
    ),
    binding,
  )
  // Dark oilskin lining, a faded edge on the binding and a boxed seam
  // running from the peak of the hood over the crown.
  const n = around.length
  return dye(g, (i) => {
    const row = Math.floor(i / n)
    if (binding) return row === 3 ? [0xd4c492, 0.92] : [0x288f8b, 0.48]
    if (row < 4 || row === sections.length) return [0x0e2030, 0.89]
    const j = i % n
    if (j === 0 || row >= 12) return [0x113947, 0.72]
    if (j === 1 || j === n - 1) return [0x8bcdc0, 0.67]
    const high = around[j][1]
    return high > -0.08 ? [0x40aaa0, 0.42 + 0.22 * high] : [0x0e3446, 0.42]
  })
}

const { sin, cos, PI } = Math
// The roll sags into a bib at the front, bunching up on the left at the knot.
function wrap(fine: boolean) {
  const profile = [
    [0.31, -0.3],
    [0.43, -0.48],
    [0.49, -0.28],
    [0.46, -0.09],
    [0.5, 0.06],
    [0.49, 0.21],
    [0.42, 0.48],
    [0.31, 0.4],
    [0.27, 0.08],
  ]
  const count = fine ? 32 : 18
  return sweep(
    profile.map(([r, h]) =>
      Array.from({ length: count }, (_, i): Point => {
        const a = (i * 2 * PI) / count
        const tuck = 0.22 * sin(a) + 0.32 * Math.max(0, cos(a)) ** 3
        return [r * sin(a), h - tuck * (0.9 - h), -r * cos(a)]
      }),
    ),
    true,
  )
}

// A quarter of a flared oilskin. The two deep folds run out towards a scalloped hem.
// Duplicate the cut on the lining and walk back up it to close the bottom edge.
function skirt(fine: boolean) {
  const cols = fine ? 18 : 12
  const profile = [
    [0, 0],
    [0.23, 0],
    [0.65, 0],
    [0.74, 0],
    [0.8, 0],
    [0.84, 0],
    [0.87, 0],
    [0.94, 0],
    [1, 0],
    [1, 1],
    [0.6, 1],
    [0, 1],
  ]
  const rows = profile.map(([drop, inner]) =>
    Array.from({ length: cols + 1 }, (_, i): Point => {
      const u = i / cols - 0.5
      // The band takes a small peak above each fold. It follows the cut,
      // with no second surface to fight the hem for depth.
      const v = drop > 0.65 && drop < 0.94 ? drop - 0.066 * Math.max(0, 1 - Math.abs(Math.abs(u) - 1 / 6) * 8) : drop
      const a = u * (1.75 - v * 0.21)
      const fold = 0.032 * cos(u * 5 * PI) * v
      const r = 0.32 + 0.18 * v + fold - inner * 0.03
      return [r * sin(a), -v * (1 - 0.48 * u * u + fold), -r * cos(a)]
    }),
  )
  // Sweep along the arc so that each cut edge has its own end cap.
  const g = sweep(rows[0].map((_, i) => rows.map((row) => row[i])))
  return dye(g, (i) => {
    const col = Math.floor(i / profile.length)
    if (col > cols) return [0x102a38, 0.8]
    const [drop, inner] = profile[i % profile.length]
    if (inner || drop > 0.9) return [0x132d43, 0.75]
    if (drop === 0.8 || drop === 0.84) return [0xf7bf56, 0.94]
    if (drop === 0.74 || drop === 0.87) return [0x0e4254, 0.86]
    const fold = cos((col / cols - 0.5) * 5 * PI)
    return fold < 0 ? [0x143450, -fold * 0.52] : [0x47b6a6, fold * 0.75]
  })
}

// Compact cloth or armour section, from the joint out towards the cuff.
function sleeve(fine: boolean) {
  const n = fine ? 12 : 8
  return sweep(
    [
      [-0.5, 0.22],
      [-0.44, 0.4],
      [-0.31, 0.5],
      [-0.06, 0.47],
      [0.24, 0.37],
      [0.32, 0.395],
      [0.38, 0.35],
      [0.48, 0.34],
      [0.5, 0.28],
    ].map(([y, r]) =>
      Array.from({ length: n }, (_, i): Point => {
        const a = (i * 2 * PI) / n
        return [sin(a) * r, y, -cos(a) * r + 0.08 * y]
      }),
    ),
  )
}

function shoe() {
  return sweep(
    [
      // z, width, sole, upper
      [-201, 86, -91, -58],
      [-180, 141, -103, -32],
      [-130, 163, -105, -17],
      [-78, 157, -105, 16],
      [-44, 147, -102, 73],
      [26, 149, -101, 95],
      [76, 139, -104, 82],
      [89, 112, -94, 27],
    ].map(([z, w, low, high]) =>
      [
        [0, 1],
        [0.37, 0.92],
        [0.5, 0.46],
        [0.49, 0.08],
        [0.41, 0],
        [-0.41, 0],
        [-0.49, 0.08],
        [-0.5, 0.46],
        [-0.37, 0.92],
      ].map(([x, y]): Point => [w * x, low + (high - low) * y, z]),
    ),
  )
}

export function playerForms(fine: boolean) {
  return {
    stormHood: stormHood(),
    binding: stormHood(true),
    wrap: wrap(fine),
    flap: skirt(fine),
    longTail: longTail.mesh,
    shortTail: shortTail.mesh,
    longHem: longHem.mesh,
    shortHem: shortHem.mesh,
    sleeve: sleeve(fine),
    shoe: shoe(),
  }
}
