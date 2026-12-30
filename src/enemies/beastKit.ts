import * as T from 'three'
import { Brush } from '../render/paint'
import type { Draw, Form } from '../game/rig'
import { V, PI, TAU, clamp, cos, hypot, max, min, mix, sin, smooth, sqrt } from '../game/math'

const euler = new T.Euler(),
  quat = new T.Quaternion(),
  at = new V(),
  size = new V(),
  ax = new V(),
  ay = new V(),
  az = new V()

// A brush with a stack of joints. Parts drawn between `push` and `pop` turn, move and
// stretch with the joint, so a head can nod on a body that is itself rearing.
// `scatter` throws every following part clear of the body: a machine falling apart.
export class Rig extends Brush {
  private base = new T.Matrix4()
  private inverse = new T.Matrix4()
  private local: T.Matrix4[] = []
  private total: T.Matrix4[] = []
  private joint: T.Matrix4[] = []
  private back = new T.Matrix4()
  private depth = 0
  private scratch = new T.Matrix4()
  private spin = new T.Matrix4()
  private count = 0
  private apart = 0
  private force = 0
  private lift = 0
  private fall = 0
  private floor = -1e9
  private shrink = 0
  constructor(draw: Draw) {
    super(draw)
    for (let i = 0; i < 8; i++) {
      this.local.push(new T.Matrix4())
      this.total.push(new T.Matrix4())
      this.joint.push(new T.Matrix4())
    }
    this.draw = (form, m, c, lit) => {
      if (this.depth) m.premultiply(this.joint[this.depth])
      if (this.apart > 0) this.toss(m)
      draw(form, m, c, lit)
    }
  }
  place(origin: V, yaw = 0, pitch = 0, roll = 0, scale = 1) {
    super.place(origin, yaw, pitch, roll, scale)
    this.base
      .makeRotationFromEuler(euler.set(pitch, -yaw, roll, 'YXZ'))
      .scale(size.setScalar(scale))
      .setPosition(origin)
    this.inverse.copy(this.base).invert()
    this.depth = this.count = this.apart = 0
    this.back.identity()
    return this
  }
  translate(x: number, y: number, z: number, yaw = 0) {
    super.translate(x, y, z, yaw)
    this.base.multiply(this.scratch.makeTranslation(x, y, z))
    if (yaw) this.base.multiply(this.scratch.makeRotationY(-yaw))
    this.inverse.copy(this.base).invert()
    this.depth = 0
    return this
  }
  // Positive yaw turns the joint's -Z towards +X, positive pitch lifts its nose,
  // positive roll lifts its +X side: the same sense as `place`.
  push(x = 0, y = 0, z = 0, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
    const d = min(7, ++this.depth)
    this.depth = d
    this.local[d].compose(
      at.set(x, y, z),
      quat.setFromEuler(euler.set(pitch, -yaw, roll, 'YXZ')),
      size.set(sx, sy, sz),
    )
    if (d === 1) this.total[1].copy(this.local[1])
    else this.total[d].multiplyMatrices(this.total[d - 1], this.local[d])
    this.joint[d].multiplyMatrices(this.base, this.total[d]).multiply(this.inverse)
    return this
  }
  pop() {
    this.depth = max(0, this.depth - 1)
    return this
  }
  // Marks the current joint as the one that carries what is worn on the back, and `mount` goes back to it, so
  // that a crest or a plate stays on a body that rears or folds.
  carry() {
    if (this.depth) this.back.copy(this.total[this.depth])
    return this
  }
  mount() {
    this.depth = 1
    this.local[1].copy(this.back)
    this.total[1].copy(this.back)
    this.joint[1].multiplyMatrices(this.base, this.back).multiply(this.inverse)
    return this
  }
  // A point of the current joint, as the joint that holds it sees it.
  out(x: number, y: number, z: number) {
    const p = new V(x, y, z)
    return this.depth ? p.applyMatrix4(this.local[this.depth]) : p
  }
  world(x: number, y: number, z: number) {
    const p = new V(x, y, z)
    if (this.depth) p.applyMatrix4(this.total[this.depth])
    return p.applyMatrix4(this.base)
  }
  // A part whose +Y runs along `u` and whose -Z leans towards `f`: fins, teeth, plates.
  aim(
    form: Form,
    c: number,
    x: number,
    y: number,
    z: number,
    ux: number,
    uy: number,
    uz: number,
    fx: number,
    fy: number,
    fz: number,
    w: number,
    h = w,
    d = w,
    lit = false,
  ) {
    ay.set(ux, uy, uz).normalize()
    az.set(-fx, -fy, -fz)
    az.addScaledVector(ay, -az.dot(ay))
    if (az.lengthSq() < 1e-6)
      az.set(ay.y, ay.z, ay.x).addScaledVector(ay, -(ay.x * ay.y + ay.y * ay.z + ay.z * ay.x))
    az.normalize()
    ax.crossVectors(ay, az)
    this.scratch
      .makeBasis(ax, ay, az)
      .scale(size.set(w, h, d))
      .setPosition(x, y, z)
      .premultiply(this.base)
    this.draw(form, this.scratch, c, lit)
  }
  // A hooked claw rooted at a point, running along `u` and curling towards `f`.
  claw(
    c: number,
    x: number,
    y: number,
    z: number,
    ux: number,
    uy: number,
    uz: number,
    fx: number,
    fy: number,
    fz: number,
    length: number,
    thick: number,
    hook = length * 0.45,
  ) {
    const n = hypot(ux, uy, uz) || 1,
      w = thick / 0.4,
      k = (length * 0.5) / n
    this.aim(
      'horn',
      c,
      x + ux * k,
      y + uy * k,
      z + uz * k,
      ux,
      uy,
      uz,
      fx,
      fy,
      fz,
      w,
      length,
      max(w, hook * 2),
    )
  }
  // From here on every part flies off: `k` 0 to 1 is how far the fall has gone,
  // `floor` the world height where pieces come to rest.
  scatter(k: number, force = 3, lift = 2, fall = 9, floor = -1e9, shrink = 0) {
    this.apart = max(0, k)
    this.force = force
    this.lift = lift
    this.fall = fall
    this.floor = floor
    this.shrink = shrink
    return this
  }
  private toss(m: T.Matrix4) {
    const e = m.elements,
      o = this.base.elements,
      n = this.count++,
      k = this.apart
    const a = n * 2.399,
      r = 0.35 + 0.65 * ((n * 0.618) % 1)
    const dx = e[12] - o[12],
      dz = e[14] - o[14],
      len = hypot(dx, dz) + 0.3
    const x = e[12] + ((dx / len) * 0.7 + cos(a) * 0.45) * r * this.force * k,
      z = e[14] + ((dz / len) * 0.7 + sin(a) * 0.45) * r * this.force * k
    let y = e[13] + this.lift * r * k - this.fall * k * k
    const landed = y < this.floor
    if (landed) y = this.floor
    e[12] = e[13] = e[14] = 0
    const turn = landed ? 0.4 : k
    m.premultiply(this.spin.makeRotationFromEuler(euler.set(a * turn * 1.3, 0, (r - 0.5) * turn * 7)))
    const s = 1 - this.shrink
    if (s !== 1) for (let i = 0; i < 11; i++) if (i !== 3 && i !== 7) e[i] *= s
    e[12] = x
    e[13] = y
    e[14] = z
  }
}

const dir = new V(),
  pole = new V(),
  knee = new V()
// The middle joint of a two-bone limb from (hx,hy,hz) to (fx,fy,fz), bent towards the pole.
export function bend(
  hx: number,
  hy: number,
  hz: number,
  fx: number,
  fy: number,
  fz: number,
  l1: number,
  l2: number,
  px: number,
  py: number,
  pz: number,
) {
  dir.set(fx - hx, fy - hy, fz - hz)
  const reach = dir.length() || 0.001
  dir.divideScalar(reach)
  const L = clamp(reach, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.01)
  const along = (l1 * l1 - l2 * l2 + L * L) / (2 * L),
    off = sqrt(max(0, l1 * l1 - along * along))
  pole.set(px, py, pz)
  pole.addScaledVector(dir, -pole.dot(dir))
  if (pole.lengthSq() < 1e-6) pole.set(0, 1, 0)
  pole.normalize()
  return knee.set(hx, hy, hz).addScaledVector(dir, along).addScaledVector(pole, off)
}
// A leg in three parts: thigh, knee ball, shin. Returns the knee.
export function leg(
  b: Rig,
  thigh: number,
  shin: number,
  ball: number,
  hip: V,
  fx: number,
  fy: number,
  fz: number,
  l1: number,
  l2: number,
  px: number,
  py: number,
  pz: number,
  w1: number,
  w2 = w1 * 0.8,
) {
  const k = bend(hip.x, hip.y, hip.z, fx, fy, fz, l1, l2, px, py, pz)
  b.rod(thigh, hip.x, hip.y, hip.z, k.x, k.y, k.z, w1, false, 'taper')
  b.part('orb', ball, k.x, k.y, k.z, w1 * 0.86)
  b.rod(shin, k.x, k.y, k.z, fx, fy, fz, w2, false, 'taper')
  return k
}
// The simulation adds 1.74 radians of stride per metre. A foot that reaches `reach`
// ahead of and behind its rest stays planted when the cycle runs at this rate.
export const pace = (reach: number) => 0.903 / reach
// One foot through a cycle: half of it planted and sliding back under the body,
// half lifted and swung forward. `z` is behind the rest point when positive.
export const foot = { y: 0, z: 0, down: 0 }
export function step(phase: number, reach: number, lift: number, move: number) {
  const u = (((phase / TAU) % 1) + 1) % 1
  if (u < 0.5) {
    foot.z = mix(-reach, reach, u * 2) * move
    foot.y = 0
    foot.down = 1
  } else {
    const s = (u - 0.5) * 2
    foot.z = mix(reach, -reach, smooth(0, 1, s)) * move
    foot.y = lift * sin(PI * s) * move
    foot.down = 0
  }
  return foot
}
// Rises to one and falls back: a blow, a recoil, a gulp.
export const bump = (x: number, a = 0, b = 1) => sin(PI * clamp((x - a) / (b - a)))
// Fast out, slow settle.
export const snap = (x: number) => 1 - (1 - clamp(x)) ** 3
