import * as T from 'three'
import type { Draw, Form } from '../game/rig'
import { V, cos, sin, atan2, hypot, min, max, clamp, mix, plus, PI } from '../game/math'
import { heroForms } from '../hero/heroForms'
import { crewForms } from '../drones/crewForms'

// Pigments are specified directly in display space. The light ramp and haze in
// light.ts also work in that space, preserving the palette all the way to the screen.
export const iron = 0x23303b,
  ink = 0x111e2b,
  steel = 0x536470,
  bone = 0xd3caab,
  rust = 0xad5942
export const yellow = 0xfff3a6,
  mint = 0x78fbd5,
  hot = 0xff583e,
  ice = 0x90eaff,
  amber = 0xffb94c
export const rgb = (hex: number, target = new T.Color()) =>
  target.setRGB(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255)
export const blend = (a: number, b: number, t: number) => {
  t = clamp(t)
  return (
    (Math.round(mix(a >> 16, b >> 16, t)) << 16) +
    (Math.round(mix((a >> 8) & 255, (b >> 8) & 255, t)) << 8) +
    Math.round(mix(a & 255, b & 255, t))
  )
}
export const sides = [-1, 1]
export const unitY = new V(0, 1, 0),
  unitZ = new V(0, 0, 1)

function wedge() {
  const p = [
    [-0.5, -0.5, -0.5],
    [-0.5, -0.5, 0.5],
    [-0.5, 0.5, 0.5],
    [0.5, -0.5, -0.5],
    [0.5, -0.5, 0.5],
    [0.5, 0.5, 0.5],
  ]
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0, 1, 2, 3, 5, 4, 0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 0, 0, 5, 3].flatMap((i) => p[i]),
      3,
    ),
  )
  g.computeVertexNormals()
  return g
}
// Round forms are smooth shaded. Boxes keep flat faces and get their bevel in the
// fragment shader, which needs to know which primitives are boxes.
function merge(a: T.BufferGeometry, b: T.BufferGeometry) {
  const x = a.toNonIndexed(),
    y = b.toNonIndexed(),
    g = new T.BufferGeometry()
  for (const name of ['position', 'normal']) {
    const p = x.getAttribute(name).array,
      q = y.getAttribute(name).array,
      all = new Float32Array(p.length + q.length)
    all.set(p)
    all.set(q, p.length)
    g.setAttribute(name, new T.Float32BufferAttribute(all, 3))
  }
  return g
}
function tag(g: T.BufferGeometry, shape: number) {
  const n = g.getAttribute('position').count
  g.setAttribute('shape', new T.Float32BufferAttribute(new Float32Array(n).fill(shape), 1))
  return g
}
function ball(g: T.BufferGeometry) {
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal'),
    v = new V()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize()
    n.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}
// A claw: a tube swept along a quarter turn, thinning to a point.
function horn(fine: boolean) {
  const rings = fine ? 9 : 6,
    sides = fine ? 10 : 7
  const pos: number[] = [],
    nor: number[] = [],
    index: number[] = []
  const c = new V(),
    out = new V(),
    side = new V(1, 0, 0),
    tan = new V(),
    up = new V()
  for (let i = 0; i <= rings; i++) {
    const u = i / rings,
      a = (u * Math.PI) / 2,
      r = 0.2 * (1 - u) ** 0.8 + 0.004
    c.set(0, -0.5 + sin(a), -0.5 + 0.5 * cos(a) - 0.5 * u * 0)
    c.z = -0.5 * (1 - cos(a))
    tan.set(0, cos(a), -0.5 * sin(a)).normalize()
    up.crossVectors(tan, side).normalize()
    for (let j = 0; j <= sides; j++) {
      const t = (j / sides) * Math.PI * 2
      out.copy(side).multiplyScalar(cos(t)).addScaledVector(up, sin(t))
      pos.push(c.x + out.x * r, c.y + out.y * r, c.z + out.z * r)
      nor.push(out.x, out.y, out.z)
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < sides; j++) {
      const k = i * (sides + 1) + j
      index.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setIndex(index)
  return g
}
function flat(g: T.BufferGeometry) {
  const f = g.index ? g.toNonIndexed() : g
  f.computeVertexNormals()
  return f
}
function shapeSet(fine: boolean) {
  const round = fine ? 18 : 10
  const dome = new T.SphereGeometry(0.5, fine ? 16 : 10, fine ? 7 : 4, 0, Math.PI * 2, 0, Math.PI / 2)
  dome.scale(1, 2, 1).translate(0, -0.5, 0)
  // Close the base so a dome can also stand alone.
  const base = new T.CircleGeometry(0.5, fine ? 16 : 10).rotateX(Math.PI / 2).translate(0, -0.5, 0)
  const half = new T.CylinderGeometry(0.5, 0.5, 1, fine ? 10 : 6, 1, false, -Math.PI / 2, Math.PI)
  const cut = new T.PlaneGeometry(1, 1).rotateY(Math.PI)
  return {
    box: tag(new T.BoxGeometry(), 0),
    cylinder: tag(new T.CylinderGeometry(0.5, 0.5, 1, round), 1),
    cone: tag(new T.ConeGeometry(0.5, 1, fine ? 14 : 8), 1),
    oct: tag(flat(new T.OctahedronGeometry(0.5)), 2),
    ico: tag(ball(new T.IcosahedronGeometry(0.54, fine ? 2 : 1)), 1),
    orb: tag(new T.SphereGeometry(0.53, fine ? 16 : 10, fine ? 11 : 7), 1),
    ring: tag(new T.TorusGeometry(0.425, 0.075, fine ? 7 : 5, fine ? 26 : 16), 1),
    wedge: tag(wedge(), 2),
    taper: tag(new T.CylinderGeometry(0.33, 0.5, 1, round), 1),
    dome: tag(merge(dome, base), 1),
    horn: tag(horn(fine), 1),
    arc: tag(new T.TorusGeometry(0.425, 0.075, fine ? 7 : 5, fine ? 14 : 9, Math.PI), 1),
    hex: tag(flat(new T.CylinderGeometry(0.5, 0.5, 1, 6)), 2),
    spike: tag(flat(new T.ConeGeometry(0.5, 1, 4).rotateY(Math.PI / 4)), 2),
    half: tag(merge(half, cut), 1),
    // Worked surfaces, painted in the fragment shader (light.ts): rendered wall that is damp at its foot,
    // the same render higher up (and as a gable), and a slate roof. Their wear is laid in world space, so
    // pieces butted together read as one wall.
    plaster: tag(new T.BoxGeometry(), 4),
    render: tag(new T.BoxGeometry(), 5),
    gable: tag(wedge(), 5),
    slate: tag(new T.BoxGeometry(), 6),
    spire: tag(flat(new T.ConeGeometry(0.5, 1, 8)), 7),
    // The scavenger's sculpted forms. Cloth carries its own dye over the base colour.
    ...(Object.fromEntries(Object.entries(heroForms(fine)).map(([k, g]) => [k, tag(g, g.hasAttribute('dye') ? 8 : 1)])) as Record<
      keyof ReturnType<typeof heroForms>,
      T.BufferGeometry
    >),
    // The friendly drones' machined pieces, with their panel lines and bare metal baked in the same way.
    ...(Object.fromEntries(Object.entries(crewForms(fine)).map(([k, g]) => [k, tag(g, 8)])) as ReturnType<typeof crewForms>),
  }
}
export const geometry = shapeSet(!(typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0))

// One draw call per primitive, even for a swarm. A separate static batch changes
// only when the visible landscape changes. Unlit colors use the red channel + 2.
export class Batch {
  meshes = new Map<Form, T.InstancedMesh>()
  // How solid what is drawn next is, in sixteenths: only the see-through drones (glass.ts) read it, from blue.
  wake = 0
  private color = new T.Color()
  constructor(
    private parent: T.Object3D,
    private material: T.ShaderMaterial,
    private size = 256,
    private order = 0,
    // Whether what it draws throws a shadow.
    private casts = true,
  ) {}
  clear() {
    for (const m of this.meshes.values()) m.count = 0
  }
  private allocate(form: Form, old?: T.InstancedMesh) {
    const m = new T.InstancedMesh(
      geometry[form],
      this.material,
      old ? old.instanceMatrix.count * 2 : this.size,
    )
    m.frustumCulled = false
    if (this.casts) m.layers.enable(1)
    m.renderOrder = this.order
    m.count = 0
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    m.setColorAt(0, this.color)
    m.instanceColor!.setUsage(T.DynamicDrawUsage)
    if (old) {
      m.count = old.count
      m.instanceMatrix.array.set(old.instanceMatrix.array)
      m.instanceColor!.array.set(old.instanceColor!.array)
      this.parent.remove(old)
      old.dispose()
    }
    this.meshes.set(form, m)
    this.parent.add(m)
    return m
  }
  draw: Draw = (form, matrix, color, lit = false) => {
    let m = this.meshes.get(form)
    if (!m || m.count === m.instanceMatrix.count) m = this.allocate(form, m)
    rgb(color, this.color)
    if (lit) this.color.r += 2
    if (this.wake) this.color.b += 4 * this.wake
    m.setMatrixAt(m.count, matrix)
    m.setColorAt(m.count++, this.color)
  }
  /** Everything a tape holds, copied in at once. */
  play(tape: Tape) {
    for (const [form, { at, tint }] of tape.reels) {
      const n = tint.length / 3
      let m = this.meshes.get(form)
      while (!m || m.count + n > m.instanceMatrix.count) m = this.allocate(form, m)
      m.instanceMatrix.array.set(at, m.count * 16)
      m.instanceColor!.array.set(tint, m.count * 3)
      m.count += n
    }
  }
  flush() {
    for (const m of this.meshes.values()) {
      m.visible = m.count > 0
      if (!m.visible) continue
      for (const attr of [m.instanceMatrix, m.instanceColor!]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, m.count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
}
/** What a still thing is built from, worked out once and kept, to be played into a batch whenever it is in view. */
export class Tape {
  reels = new Map<Form, { at: Float32Array; tint: Float32Array }>()
  readonly bounds = new T.Box3()
  constructor(build: (draw: Draw) => void) {
    const color = new T.Color(),
      piece = new T.Box3(),
      loose = new Map<Form, { at: number[]; tint: number[] }>()
    build((form, matrix, c, lit = false) => {
      // A roof overhang or a leaning post can reach far beyond its collision box.
      const g = geometry[form]
      if (!g.boundingBox) g.computeBoundingBox()
      this.bounds.union(piece.copy(g.boundingBox!).applyMatrix4(matrix))
      let r = loose.get(form)
      if (!r) loose.set(form, (r = { at: [], tint: [] }))
      rgb(c, color)
      r.at.push(...matrix.elements)
      r.tint.push(color.r + (lit ? 2 : 0), color.g, color.b)
    })
    for (const [form, r] of loose) this.reels.set(form, { at: new Float32Array(r.at), tint: new Float32Array(r.tint) })
  }
}

// The player and the sun each see their own set of still things. The selection changes with the
// view, but as long as its membership stays the same all instance data stays on the graphics card.
export class Scenery extends Batch {
  private nearby: Tape[] = []
  private shown: boolean[] = []
  private dirty = true
  private frustum = new T.Frustum()
  private linger = new T.Frustum()
  constructor(parent: T.Object3D, material: T.ShaderMaterial, private shadow = false) {
    super(parent, material, 256, 0, false)
  }
  reset() {
    this.nearby.length = this.shown.length = 0
    this.dirty = true
  }
  add(tape: Tape) {
    if (tape.reels.size) this.nearby.push(tape)
  }
  show(space: T.Matrix4) {
    if (!this.dirty && !this.nearby.length) return
    this.frustum.setFromProjectionMatrix(space)
    this.linger.copy(this.frustum)
    // Allow for precision at the edge, and keep a little more on the way out so a small
    // camera movement doesn't keep uploading the same data over and over.
    for (const plane of this.frustum.planes) plane.constant += 0.35
    for (const plane of this.linger.planes) plane.constant += 2.5
    for (let i = 0; i < this.nearby.length; i++) {
      const seen = (this.shown[i] ? this.linger : this.frustum).intersectsBox(this.nearby[i].bounds)
      if (seen !== this.shown[i]) this.dirty = true
      this.shown[i] = seen
    }
    if (!this.dirty) return
    this.dirty = false
    this.clear()
    for (let i = 0; i < this.nearby.length; i++) if (this.shown[i]) this.play(this.nearby[i])
    this.flush()
    if (this.shadow) for (const mesh of this.meshes.values()) mesh.layers.set(1)
  }
}
// Local coordinates for hand-built meshes. Local +Z points back toward the road.
export class Brush {
  private root = new T.Matrix4()
  private shape = new T.Matrix4()
  private offset = new V()
  private scale = new V()
  private rotation = new T.Quaternion()
  private euler = new T.Euler()
  private dir = new V()
  constructor(public draw: Draw) {}
  place(origin: V, yaw = 0, pitch = 0, roll = 0, scale = 1) {
    this.root
      .makeRotationFromEuler(this.euler.set(pitch, -yaw, roll, 'YXZ'))
      .scale(this.scale.setScalar(scale))
      .setPosition(origin)
    return this
  }
  translate(x: number, y: number, z: number, yaw = 0) {
    this.root.multiply(this.shape.makeTranslation(x, y, z))
    if (yaw) this.root.multiply(this.shape.makeRotationY(-yaw))
    return this
  }
  world(x: number, y: number, z: number) {
    return new V(x, y, z).applyMatrix4(this.root)
  }
  part(
    form: Form,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    yaw = 0,
    roll = 0,
    pitch = 0,
    lit = false,
  ) {
    this.rotation.setFromEuler(this.euler.set(pitch, -yaw, roll, 'YXZ'))
    this.shape
      .compose(this.offset.set(x, y, z), this.rotation, this.scale.set(w, h, d))
      .premultiply(this.root)
    this.draw(form, this.shape, c, lit)
  }
  box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    roll = 0,
    pitch = 0,
  ) {
    this.part('box', c, x, y, z, w, h, d, yaw, roll, pitch)
  }
  light(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    roll = 0,
    pitch = 0,
  ) {
    this.part('box', c, x, y, z, w, h, d, yaw, roll, pitch, true)
  }
  rod(
    c: number,
    x: number,
    y: number,
    z: number,
    X: number,
    Y: number,
    Z: number,
    w: number,
    glow = false,
    form: Form = 'cylinder',
  ) {
    this.dir.set(X - x, Y - y, Z - z)
    const length = this.dir.length()
    if (length < 0.0001) return
    this.rotation.setFromUnitVectors(unitY, this.dir.divideScalar(length))
    this.shape
      .compose(
        this.offset.set((x + X) * 0.5, (y + Y) * 0.5, (z + Z) * 0.5),
        this.rotation,
        this.scale.set(w, length, w),
      )
      .premultiply(this.root)
    this.draw(form, this.shape, c, glow)
  }
  // A limb: a tapering shaft from a thick end to a thinner one, with a ball at each joint.
  limb(c: number, x: number, y: number, z: number, X: number, Y: number, Z: number, w: number, joint = c) {
    this.rod(c, x, y, z, X, Y, Z, w, false, 'taper')
    this.part('orb', joint, x, y, z, w * 1.02)
    this.part('orb', joint, X, Y, Z, w * 0.7)
  }
  wire(c: number, a: V, b: V, sag: number, w: number, n = 8, lit = false) {
    let last = a
    for (let i = 1; i <= n; i++) {
      const q = a.clone().lerp(b, i / n)
      q.y -= ((4 * sag * i) / n) * (1 - i / n)
      this.rod(c, last.x, last.y, last.z, q.x, q.y, q.z, w, lit)
      last = q
    }
  }
  beam(a: V, b: V, c: number, w: number, lit = true, form: Form = 'box') {
    this.rod(c, a.x, a.y, a.z, b.x, b.y, b.z, w, lit, form)
  }
}
