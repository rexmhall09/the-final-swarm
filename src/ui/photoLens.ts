import { lens } from '../render/framing'
import { PI, clamp, heading, max, min, plus } from '../game/math'
import type { Run } from '../game/session'

export const closest = 3,
  widest = 0.6
const reach = 4.5
type Subject = Pick<Run, 'map' | 'chest' | 'viewYaw'>

// A paused photograph owns its lens. It never moves the player's aim, shoulder or first-person camera.
export class PhotoLens {
  yaw: number
  elevation = 0.14
  zoom = 1
  height = 0.08
  constructor(private subject: Subject) {
    this.yaw = subject.viewYaw
  }
  turn(x: number, y: number) {
    this.yaw += x
    this.elevation = clamp(this.elevation + y, -0.52, 1.31)
  }
  lift(by: number) {
    this.height = clamp(this.height + by, -0.65, 0.85)
  }
  magnify(factor: number) {
    if (Number.isFinite(factor) && factor > 0) this.zoom = clamp(this.zoom * factor, widest, closest)
  }
  frame(aspect: number) {
    const { chest, map } = this.subject
    const at = plus(chest, 0, this.height)
    at.lerpVectors(chest, at, map.trace(chest, at, 0.18))
    const radius = clamp(reach / Math.sqrt(this.zoom), 2, 6.2)
    const ground = map.ground(at.x, at.z)
    const tilt = max(this.elevation, Math.asin(clamp((ground + 0.3 - at.y) / radius, -1, 0)))
    const eye = (yaw: number, pitch = tilt) => {
      const from = at.clone().addScaledVector(heading(yaw + PI, pitch), radius)
      return from.lerpVectors(at, from, map.trace(at, from, 0.22))
    }
    // Against a wall or in a corner, look along the nearest clear bearing. Stay outside the
    // scavenger's head, even when the game was paused in first person.
    let from = eye(this.yaw)
    for (let step = 1; step <= 12 && from.distanceTo(at) < 1.15; step++) {
      for (const side of [-1, 1]) {
        const candidate = eye(this.yaw + (side * step * PI) / 12, clamp(tilt, 0.1, 0.5))
        if (candidate.distanceToSquared(at) > from.distanceToSquared(at)) from = candidate
      }
    }
    // Keep the requested framing when a nearby surface pulls the camera in.
    const distance = max(0.1, from.distanceTo(at))
    const tan = Math.tan(((lens(aspect) - 8) * PI) / 360)
    const fov = min(94, (360 / PI) * Math.atan((tan * reach) / (distance * this.zoom)))
    return { from, at, fov }
  }
}
