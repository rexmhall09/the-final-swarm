import { Vector3 } from 'three'

export { Vector3 as V }
export const { sin, cos, abs, PI, hypot, max, min, sqrt, atan2, floor, round } = Math
export const TAU = Math.PI * 2
export const clamp = (x: number, lo = 0, hi = 1) => max(lo, min(hi, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function smooth(a: number, b: number, x: number) {
  const f = clamp((x - a) / (b - a))
  return f * f * (3 - 2 * f)
}
export function arc(a: number, b: number) {
  return Math.atan2(sin(b - a), cos(b - a))
}
export const plus = (p: Vector3, x = 0, y = 0, z = 0) => new Vector3(p.x + x, p.y + y, p.z + z)
export const bearing = (a: Vector3, b: Vector3) => atan2(b.x - a.x, a.z - b.z)
export const distance = (a: Vector3, b: Vector3) => hypot(a.x - b.x, a.z - b.z)
export const heading = (angle: number, pitch = 0) =>
  new Vector3(sin(angle) * cos(pitch), sin(pitch), -cos(angle) * cos(pitch))
export function seeded(seed: number) {
  let state = seed | 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0
    return (state >>> 0) / 4294967296
  }
}
// Stable per-coordinate detail independent of the order in which landscape chunks load.
export function hash(x: number, z = 0) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
export function noise(x: number, z: number) {
  const i = floor(x),
    j = floor(z),
    fx = smooth(0, 1, x - i),
    fz = smooth(0, 1, z - j)
  return mix(mix(hash(i, j), hash(i + 1, j), fx), mix(hash(i, j + 1), hash(i + 1, j + 1), fx), fz)
}
