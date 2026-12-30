import type { Rect } from '../ui/map'
import { abs, cos, hypot, min, sin, TAU } from './math'

// A cut trims the broad-phase box with one plane in local coordinates. Its
// horizontal normal is unit length so a body's radius is measured in metres.
// x * X + z * Z + rise * (Y - bottom) <= edge describes the solid side.
// Both the foot sweep and the ray cast use these same faces.
export interface Face {
  x: number
  z: number
  rise: number
  edge: number
  length: number
}

function face(b: Rect, x: number, z: number, rise: number, edge: number) {
  const scale = 1 / hypot(x, z)
  const faces = (b.faces ??= [])
  faces.push({
    x: x * scale,
    z: z * scale,
    rise: rise * scale,
    edge: edge * scale,
    length: hypot(1, rise * scale),
  })
}

// Two slate slopes meeting on the long axis.
export function ridge(b: Rect, pitch: number) {
  const rise = 1 / Math.tan(pitch)
  for (const side of [-1, 1]) face(b, side, 0, rise, rise * (b.top - b.bottom))
}

// An elliptical cross section. With no cap it is an upright cylinder.
// A rounded top is cut at the latitudes of the mesh, leaving a small flat
// crown for the feet. Only the few rounded solids need these extra faces.
export function roundSolid(b: Rect, cap = 0) {
  const base = b.top - b.bottom - cap
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12
    const x = cos(a) / b.w,
      z = sin(a) / b.d
    face(b, x, z, 0, 1)
    if (!cap) continue
    for (const t of [0.34, 0.69, 1.04, 1.39]) {
      const rise = Math.tan(t) / cap
      face(b, x, z, rise, 1 / cos(t) + base * rise)
    }
  }
}

// Clip the part of a ray already inside the enclosing slab. Infinity is a
// miss, including the case where a ray just misses a rounded top or corner.
export function enterFaces(
  faces: Face[],
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  pad: number,
  enter: number,
  exit: number,
) {
  for (const f of faces) {
    const room = f.edge + pad * f.length - (x * f.x + y * f.rise + z * f.z)
    const v = dx * f.x + dy * f.rise + dz * f.z
    if (abs(v) < 1e-10) {
      if (room < 0) return Infinity
    } else if (v > 0) exit = min(exit, room / v)
    else enter = Math.max(enter, room / v)
    if (enter > exit) return Infinity
  }
  return enter
}
