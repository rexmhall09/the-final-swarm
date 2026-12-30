import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import type { Draw, Form } from '../game/rig'
import { FIT, type CrewForm } from './crewForms'

// A small matrix stack and the few drawing helpers the crew rigs are built from.
// Everything here is scratch space: a rig is drawn start to finish inside one call.

export const PI = Math.PI
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
export function smooth(a: number, b: number, v: number) {
  const k = clamp((v - a) / (b - a))
  return k * k * (3 - 2 * k)
}
export function mix(a: number, b: number, k: number) {
  const r = a >> 16
  const g = (a >> 8) & 255
  const u = a & 255
  return (
    ((r + ((b >> 16) - r) * k) << 16) |
    ((g + (((b >> 8) & 255) - g) * k) << 8) |
    ((u + ((b & 255) - u) * k) & 255)
  )
}

const stack = Array.from({ length: 24 }, () => new Matrix4())
const local = new Matrix4()
const world = new Matrix4()
const euler = new Euler(0, 0, 0, 'YXZ') // yaw, then pitch, then roll
const quat = new Quaternion()
const pos = new Vector3()
const size = new Vector3()
const X = new Vector3()
const Y = new Vector3()
const Z = new Vector3()
const UP = new Vector3(0, 1, 0)
let top = 0
let out: Draw
let flash = 0
let dark = 0
let spread = 0
let worn: ReadonlyMap<number, number> | undefined

// Start a rig at a point, facing -Z at yaw 0 and +X at yaw pi/2.
export function begin(draw: Draw, at: Vector3, yaw: number) {
  out = draw
  top = 0
  flash = dark = spread = 0
  worn = undefined
  stack[0].makeRotationY(-yaw).setPosition(at)
}
// flash: lit colours go towards a warm white. dark: towards soot. apart: parts drift from their pivots.
export function tint(white: number, soot = 0, apart = 0) {
  flash = white
  dark = soot
  spread = apart
}
// Repaints some of a rig's colours: the trim a drone earns with its levels.
export function wear(trim?: ReadonlyMap<number, number>) {
  worn = trim
}
function tone(color: number) {
  color = worn?.get(color) ?? color
  if (dark > 0) color = mix(color, 0x14181b, dark)
  return flash > 0 ? mix(color, 0xfff4de, flash) : color
}
export function push() {
  stack[top + 1].copy(stack[top])
  top++
}
export function pop() {
  top--
}
export function load(m: Matrix4) {
  stack[++top].copy(m)
}
export function save(m: Matrix4) {
  m.copy(stack[top])
}
// A copy of a saved space, moved to a world point.
export function place(m: Matrix4, v: Vector3) {
  stack[++top].copy(m).setPosition(v)
}
export function shift(x: number, y: number, z: number) {
  const k = 1 + spread
  stack[top].multiply(local.makeTranslation(x * k, y * k, z * k))
}
export function turn(rx: number, ry = 0, rz = 0) {
  stack[top].multiply(local.makeRotationFromEuler(euler.set(rx, ry, rz)))
}
export function grow(s: number) {
  stack[top].multiply(local.makeScale(s, s, s))
}
// A point or a direction of the current space, in the world.
export function spot(v: Vector3, m: Matrix4, x: number, y: number, z: number) {
  return v.set(x, y, z).applyMatrix4(m)
}
export function heading(v: Vector3, m: Matrix4, x: number, y: number, z: number) {
  return v.set(x, y, z).transformDirection(m)
}
export function here(v: Vector3, x: number, y: number, z: number) {
  return v.set(x, y, z).applyMatrix4(stack[top])
}

export function part(
  shape: Form,
  color: number,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  rx = 0,
  ry = 0,
  rz = 0,
  unlit = false,
) {
  const k = 1 + spread
  quat.setFromEuler(euler.set(rx, ry, rz))
  local.compose(pos.set(x * k, y * k, z * k), quat, size.set(sx, sy, sz))
  out(shape, world.multiplyMatrices(stack[top], local), unlit ? color : tone(color), unlit)
}
export function glow(
  shape: Form,
  color: number,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  rx = 0,
  ry = 0,
  rz = 0,
) {
  part(shape, color, x, y, z, sx, sy, sz, rx, ry, rz, true)
}

// A form that knows its own size (crewForms.ts), its own origin set at a point: `s` makes the whole thing bigger.
export function model(form: CrewForm, color: number, x = 0, y = 0, z = 0, s = 1, rx = 0, ry = 0, rz = 0, lit = false) {
  const fit = FIT.get(form)
  if (!fit) return
  const k = 1 + spread
  quat.setFromEuler(euler.set(rx, ry, rz))
  pos.set(fit.mid[0] * s, fit.mid[1] * s, fit.mid[2] * s).applyQuaternion(quat)
  pos.set(x * k + pos.x, y * k + pos.y, z * k + pos.z)
  local.compose(pos, quat, size.set(fit.size[0] * s, fit.size[1] * s, fit.size[2] * s))
  out(form, world.multiplyMatrices(stack[top], local), lit ? color : tone(color), lit)
}

// A round shape stretched between two points of the current space: a strut, a leg, a length of cable.
// Its Y runs along the rod; `w` and `d` are its girth.
export function rod(
  shape: Form,
  color: number,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  w: number,
  d = w,
  unlit = false,
) {
  Y.set(x2 - x1, y2 - y1, z2 - z1)
  const len = Y.length()
  if (!(len > 1e-5)) return
  quat.setFromUnitVectors(UP, Y.divideScalar(len))
  const k = (1 + spread) * 0.5
  local.compose(pos.set((x1 + x2) * k, (y1 + y2) * k, (z1 + z2) * k), quat, size.set(w, len, d))
  out(shape, world.multiplyMatrices(stack[top], local), unlit ? color : tone(color), unlit)
}

// A shape stretched from one world point to another: its Y runs along the bone,
// its X stays as near to `hint` as it can, so boxes keep a steady roll.
export function bone(
  shape: Form,
  color: number,
  a: Vector3,
  b: Vector3,
  wx: number,
  wz: number,
  hint: Vector3,
  over = 0,
  unlit = false,
) {
  Y.subVectors(b, a)
  const len = Y.length()
  if (len < 1e-5) return
  Y.divideScalar(len)
  X.copy(hint).addScaledVector(Y, -hint.dot(Y))
  if (X.lengthSq() < 1e-4) {
    if (Math.abs(Y.x) < 0.9) X.set(1, 0, 0)
    else X.set(0, 1, 0)
    X.addScaledVector(Y, -X.dot(Y))
  }
  X.normalize()
  Z.crossVectors(X, Y)
  const l = len + over // `over` lengthens both ends, so neighbours overlap at a bend
  world.set(
    X.x * wx,
    Y.x * l,
    Z.x * wz,
    (a.x + b.x) / 2,
    X.y * wx,
    Y.y * l,
    Z.y * wz,
    (a.y + b.y) / 2,
    X.z * wx,
    Y.z * l,
    Z.z * wz,
    (a.z + b.z) / 2,
    0,
    0,
    0,
    1,
  )
  out(shape, world, unlit ? color : tone(color), unlit)
}

// A form set at a world point, square to the world: balls at joints, small lights.
export function knob(shape: Form, color: number, v: Vector3, s: number, unlit = false) {
  world.makeScale(s, s, s).setPosition(v)
  out(shape, world, unlit ? color : tone(color), unlit)
}

// Two-bone reach from `from` towards `goal`, bending towards `pole`. Fills `mid` and `end`;
// `end` stops short of the goal when the goal is out of reach.
export function reach(
  from: Vector3,
  goal: Vector3,
  l1: number,
  l2: number,
  pole: Vector3,
  mid: Vector3,
  end: Vector3,
) {
  Y.subVectors(goal, from)
  let d = Y.length()
  if (d < 1e-5) {
    Y.set(0, -1, 0)
    d = 1e-5
  } else Y.divideScalar(d)
  d = clamp(d, Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004)
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  const rise = Math.sqrt(Math.max(0, l1 * l1 - along * along))
  X.copy(pole).addScaledVector(Y, -pole.dot(Y))
  if (X.lengthSq() < 1e-5) {
    if (Math.abs(Y.x) < 0.9) X.set(1, 0, 0)
    else X.set(0, 1, 0)
    X.addScaledVector(Y, -X.dot(Y))
  }
  X.normalize()
  mid.copy(from).addScaledVector(Y, along).addScaledVector(X, rise)
  end.copy(from).addScaledVector(Y, d)
}
