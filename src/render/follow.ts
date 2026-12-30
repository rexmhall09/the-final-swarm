import { shoulder } from './framing'
import { V, abs, clamp, cos, hypot, max, min, mix, sin, smooth } from '../game/math'
import type { Landscape } from '../ui/map'
import type { Run } from '../game/session'

// Only the lens effects use this multiplier. The eye ray, inertia and collision
// checks have to stay the same for every player.
export const motionScale = { Full: 1, Reduced: 0.35, Steady: 0 }
export type Motion = keyof typeof motionScale
export function keptMotion(value: string | null, reduce: boolean): Motion {
  if (value === 'Steady' || value === 'Full' || value === 'Reduced') return value
  return reduce ? 'Steady' : 'Full'
}
export function nextMotion(value: Motion): Motion {
  return value === 'Full' ? 'Reduced' : value === 'Reduced' ? 'Steady' : 'Full'
}

// The shoulder and the gun share an eye ray. Only the length and the footing of
// the camera arm have inertia. Filtering yaw here would put the sight behind the mouse.
const clearance = 0.22

// trace() deliberately stops at the last safe terrain sample, up to 48 cm
// short. On the camera that looks like a staircase while panning up a hill.
// Refine just that last interval, leaving the exact slab intersections intact.
function room(map: Landscape, from: V, to: V) {
  let near = map.trace(from, to, clearance)
  if (near === 1) return 1
  const stop = map.trace(from, to, clearance, false)
  const count = Math.ceil(from.distanceTo(to) / 0.48)
  const under = (t: number) => mix(from.y, to.y, t) - clearance < map.ground(mix(from.x, to.x, t), mix(from.z, to.z, t))
  if (stop <= near) {
    // The ground is only looked at in steps, and a wall may stop the arm between two of them, already under the floor.
    if (!under(stop)) return stop
    near = Math.floor(stop * count) / count
  }
  let far = min(stop, near + 1 / count)
  for (let i = 0; i < 6; i++) {
    const t = (near + far) / 2
    if (under(t)) far = t
    else near = t
  }
  return near
}

export class FollowCamera {
  private pivot = new V()
  private rear = new V()
  private edge = new V()
  private full = new V()
  private direction = new V()
  private distance = 0
  private velocity = 0
  private height = 0
  private openness = 1
  private lateral = 1
  private sprint = 0
  bank = 0
  widen = 0

  // Critically damped zoom. Cut straight to the eyes on a deliberate switch
  // to first person, so a shot on the same step already leaves the new sight.
  private zoom(target: number, dt: number) {
    if (dt >= 0.5 || target === 0) {
      this.distance = target
      this.velocity = 0
      return
    }
    const delta = this.distance - target
    const decay = Math.exp(-36 * dt)
    const impulse = (this.velocity + 36 * delta) * dt
    this.velocity = (this.velocity - 36 * impulse) * decay
    this.distance = target + (delta + impulse) * decay
    if (abs(this.distance - target) < 0.001 && abs(this.velocity) < 0.02) {
      this.distance = target
      this.velocity = 0
    }
  }

  // Look around a pillar by tucking the shoulder in before moving right
  // up to the player's head. Never ease *through* a wall on the way in.
  private place(map: Landscape, yaw: number, direction: V, back: number, side: number, dt: number, out: V) {
    const origin = this.pivot
    const rear = this.rear.copy(origin).addScaledVector(direction, -back)
    rear.y += 0.08 * clamp(back)
    const edge = this.edge.set(rear.x + side * cos(yaw), rear.y, rear.z + side * sin(yaw))
    const open = room(map, origin, edge)
    let move = 1
    if (open < 0.99 && side > 0.08 && room(map, origin, rear) >= 0.995) {
      // Keep as much of the shoulder as fits rather than switching sides.
      const full = this.full.copy(edge)
      move = 0
      let limit = 1
      for (let k = 0; k < 5; k++) {
        const part = (move + limit) / 2
        if (room(map, origin, edge.lerpVectors(rear, full, part)) >= 0.995) move = part
        else limit = part
      }
      edge.copy(full)
    }
    this.lateral = min(move, 1 - (1 - this.lateral) * Math.exp(-dt * 12))
    if (this.lateral > 0.999) this.lateral = 1
    const fit = this.lateral === 1 ? open : room(map, origin, edge.lerpVectors(rear, edge, this.lateral))
    this.openness = min(fit, 1 - (1 - this.openness) * Math.exp(-dt * 13))
    if (fit === 1 && this.openness > 0.999) this.openness = 1
    out.lerpVectors(origin, edge, this.openness)
    return this.openness * back
  }

  track(g: Run, dt: number) {
    const { yaw, pitch, p } = g
    const x = sin(yaw),
      z = cos(yaw)
    g.facing.set(x, 0, -z)
    g.aim.set(x * cos(pitch), sin(pitch), -z * cos(pitch))
    g.muzzle.copy(p).addScaledVector(g.aim, 1.31)
    g.muzzle.x += z * 0.47
    g.muzzle.y += 1.34
    g.muzzle.z += x * 0.47
    const orbit = smooth(0, 0.72, hypot(g.orbit, g.rise))
    g.viewYaw = yaw + g.orbit
    g.viewPitch = clamp(pitch + g.rise, -1.3, 1.2)
    this.zoom(g.reach, dt)
    this.sprint = mix(this.sprint, g.run, 1 - Math.exp(-dt * 13))
    this.bank = mix(this.bank, -0.005 * g.strafe * g.pose, 1 - Math.exp(-dt * 11))
    const stretch = 2.7 * this.sprint + 3.4 * smooth(0, 0.15, g.dash)
    this.widen = mix(this.widen, stretch, 1 - Math.exp(-dt * 16))

    // Smooth stair steps and small bumps, but follow jumps and immediately
    // snap to safe ground on a respawn. The first-person view stays at eye level.
    const h = p.y + 1.68 - g.landing * 0.042 + 0.04 * this.sprint
    const lag = abs(this.height - h) > 1 ? 0 : clamp(this.height - h, -0.23, 0.23)
    this.height = dt >= 0.5 || !this.distance ? h : h + lag * Math.exp(-dt * (g.grounded ? 14 : 25))
    this.pivot.set(p.x, this.height, p.z)
    const back = this.distance + 0.28 * this.sprint * clamp(this.distance / 3.4)
    g.shoulder = shoulder(g.aspect, back)
    const side = g.shoulder * clamp(back / 3.4)
    if (!orbit) {
      g.zoom = this.place(g.map, yaw, g.aim, back, side, dt, g.eye)
      g.lens.copy(g.eye)
    } else {
      // Free look moves the lens, not the shot. The view stays over the
      // same shoulder throughout an orbit, including when crossing behind.
      this.rear.copy(this.pivot).addScaledVector(g.aim, -back)
      this.rear.x += side * z
      this.rear.y += 0.08 * clamp(back)
      this.rear.z += side * x
      const fit = room(g.map, this.pivot, this.rear)
      g.eye.lerpVectors(this.pivot, this.rear, fit)
      g.zoom = back * fit
      const a = g.viewYaw,
        v = g.viewPitch
      const dir = this.direction.set(sin(a) * cos(v), sin(v), -cos(a) * cos(v))
      const reach = mix(back, max(3.2, back), orbit)
      this.place(g.map, a, dir, reach, side, dt, g.lens)
    }
    const distance = this.pivot.distanceTo(g.lens)
    g.first = distance < (g.first ? 1.05 : 0.91)
  }
}
