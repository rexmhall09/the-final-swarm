import { Vector3 } from 'three'
import { companion } from '../drones/crew'
import { geometry } from '../render/paint'
import type { Draw } from '../game/rig'

// What each of the shop's drones shows on its card: the drone itself, drawn by the same rig as in play (crew.ts),
// hovering and turning slowly round so it can be seen from every side. A turning drone, not a scene of it
// at work. Pure: the same type and time draw the same picture, so a card can be held still and tested off screen.

const { max, PI } = Math
const TAU = PI * 2
const HOME = new Vector3(0, 0.1, 0),
  UP = new Vector3(0, 1, 0)

/** Seconds a card's drone takes to turn round once. */
export const TURN = 9

// Three-quarters on, showing its face.
const FACE = 2.3
/** Draws shop drone `type`'s card at `t` seconds, turning; with `still` it is held three-quarters on. */
export function stage(solid: Draw, _fx: Draw, type: number, t: number, still = false, level = 1) {
  const yaw = still ? FACE : FACE + (t / TURN) * TAU
  companion(solid, {
    at: HOME,
    type,
    level,
    yaw,
    pitch: 0,
    bank: 0,
    t: still ? 0 : t,
    pulse: 0,
    hurt: 0,
    offline: false,
    death: 0,
  })
}

// The points a picture must hold, seen from any side.
export type Cloud = Vector3[]
const clouds = new Map<number, Cloud>()
/** What a turning drone sweeps through, as rings of points, for framing its whole turn. Worked out once per type. */
export function reach(type: number): Cloud {
  let cloud = clouds.get(type)
  if (cloud) return cloud
  // How far it stands out from its axis at each height is how wide its turn is there.
  const wide = new Map<number, number>()
  for (const t of [0, 1.7])
    trace(type, 1, t, false, (p) => {
      const y = Math.round(p.y / 0.04)
      wide.set(y, max(wide.get(y) ?? 0, Math.hypot(p.x - HOME.x, p.z - HOME.z)))
    })
  cloud = []
  for (const [y, r] of wide)
    for (let a = 0; a < 16; a++)
      cloud.push(new Vector3(HOME.x + r * Math.cos((a * TAU) / 16), y * 0.04, HOME.z + r * Math.sin((a * TAU) / 16)))
  clouds.set(type, cloud)
  return cloud
}
/** The same for a drone held still, as its portrait shows it. */
export function pose(type: number, level: number): Cloud {
  const cloud: Cloud = []
  trace(type, level, 0, true, (p) => void cloud.push(p.clone()))
  return cloud
}
// Every corner of everything the drone is made of, where it is drawn.
function trace(type: number, level: number, t: number, still: boolean, each: (p: Vector3) => void) {
  const p = new Vector3()
  const take: Draw = (form, m) => {
    const at = geometry[form].getAttribute('position')
    for (let i = 0; i < at.count; i++) each(p.fromBufferAttribute(at, i).applyMatrix4(m))
  }
  stage(take, () => {}, type, t, still, level)
}

/** Where to put a camera of vertical field `fov` (degrees) and `aspect`, looking along `dir`, so the cloud fills its picture. */
export function frame(cloud: Cloud, aspect: number, fov: number, dir: Vector3, margin = 1.08) {
  const f = dir.clone().normalize()
  const right = new Vector3().crossVectors(UP, f).normalize()
  const up = new Vector3().crossVectors(f, right)
  const tv = Math.tan((fov * PI) / 360) / margin,
    th = tv * aspect
  // Along each side of the picture every point asks for the eye to be so far back and so far across. The two that ask
  // for the most from either side settle both.
  const need = (axis: Vector3, slope: number) => {
    let a = -Infinity,
      b = -Infinity
    for (const p of cloud) {
      const x = p.dot(axis) / slope,
        z = p.dot(f)
      a = max(a, z + x)
      b = max(b, z - x)
    }
    return { back: (a + b) / 2, across: ((a - b) / 2) * slope }
  }
  const x = need(right, th),
    y = need(up, tv)
  const eye = new Vector3()
    .addScaledVector(right, x.across)
    .addScaledVector(up, y.across)
    .addScaledVector(f, max(x.back, y.back))
  const mid = cloud.reduce((sum, p) => sum + p.dot(f), 0) / max(1, cloud.length)
  const distance = max(0.5, eye.dot(f) - mid)
  return { target: eye.clone().addScaledVector(f, -distance), eye, distance }
}
