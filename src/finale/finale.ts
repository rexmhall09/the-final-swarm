import * as T from 'three'
import { Lighting } from '../render/light'
import { TAU, V, arc, bearing, clamp, cos, hash, max, min, mix, sin, smooth } from '../game/math'
import { Batch, Brush, blend, rgb } from '../render/paint'
import type { Run } from '../game/session'
import { CS, ember, gold, goldHot } from '../world/shipPlan'
import type { View } from '../render/view'
import { Sky, Sprites } from './finaleFx'
import { HUSH, Ship } from './finaleShip'
import {
  Cloth,
  type Capsule,
  ISLAND,
  type Tree,
  WIND,
  cottage,
  drawLeaves,
  drawTree,
  grass,
  ground,
  hawthorn,
  height,
  sea,
  wall,
} from './finaleWorld'

// The ending, without a word. In the chamber the broken heart's light builds and quickens, the
// swarm falls out of the air drone by drone and the scavenger stands and lowers the gun; then
// white. From the moor the mothership hangs in cloud over the sea, and fire runs from its heart
// down its spine until its back breaks. The last blast makes no sound: the wreck comes down into
// the sea in long, slow arcs and the cloud is torn open on the first of the dawn. And at dawn, on
// the same slope, the scavenger's scarf comes down alone and catches in the thorn among the rags
// that others left there before.
// The sound is cut to these times: the breach at 2.18 s and the silence at 6.8 s (tick.ts).
const BREACH = 2.18,
  DAWN = 10.4,
  END = 16.5
const wash = 0xfff6dc,
  vermilion = 0xe0452b,
  vermilionDark = 0xb3341f,
  saffron = 0xf0a630

// ---------------------------------------------------------------------------------------------
// In the chamber. The view draws the chamber, the scavenger and the swarm as in play; this moves
// the camera, turns the core's light into a low hard key, and lets the drones fall.
const heart0 = new V(0, 5.87, -CS)
class Chamber {
  private glow = new Sprites(160, true)
  private glare = new Sprites(4, true)
  private dust = new Sprites(220, false)
  private bits: Batch
  private b: Brush
  private start?: {
    lens: V
    aim: V
    yaw: number
    pitch: number
    pose: number
    run: number
    drones: { p: V; pitch: number; bank: number; yaw: number }[]
  }
  private saved: { sun: V; key: T.Color; ambient: T.Color; fog: T.Color; density: number }
  private spy: View['spy']
  private last = 0
  private hand = 0
  private core = new V()
  private eye = new V()
  private aim = new V()
  constructor(private v: View) {
    const u = v.light.params
    this.saved = {
      sun: u.sun.value.clone(),
      key: u.key.value.clone(),
      ambient: u.ambient.value.clone(),
      fog: u.fogColor.value.clone(),
      density: u.density.value,
    }
    this.spy = v.spy
    this.bits = new Batch(v.scene, v.light.solid, 64)
    this.b = new Brush(this.bits.draw)
    this.glare.material.depthTest = false
    v.scene.add(this.glow.mesh, this.dust.mesh, this.glare.mesh)
  }
  dispose() {
    const u = this.v.light.params
    u.sun.value.copy(this.saved.sun)
    u.key.value.copy(this.saved.key)
    u.ambient.value.copy(this.saved.ambient)
    u.fogColor.value.copy(this.saved.fog)
    u.density.value = this.saved.density
    this.v.spy = this.spy
    for (const m of this.bits.meshes.values()) {
      this.v.scene.remove(m)
      m.dispose()
    }
    this.glow.dispose()
    this.dust.dispose()
    this.glare.dispose()
  }
  frame(g: Run, e: number, t: number) {
    const v = this.v,
      u = v.light.params,
      boss = g.foes.find((f) => f.boss),
      core = this.core.copy(boss ? boss.p : heart0)
    core.y += 1.5
    if (!this.start || e < this.last - 0.05) {
      this.hand = 0
      const aim = new V(
        -Math.sin(-g.viewYaw) * Math.cos(g.viewPitch),
        Math.sin(g.viewPitch),
        -Math.cos(-g.viewYaw) * Math.cos(g.viewPitch),
      )
      this.start = {
        lens: g.lens.clone(),
        aim: g.lens.clone().addScaledVector(aim, 10),
        yaw: g.yaw,
        pitch: g.pitch,
        pose: g.pose,
        run: g.run,
        drones: g.fleet.map((d) => ({ p: d.p.clone(), pitch: d.pitch, bank: d.bank, yaw: d.yaw })),
      }
    }
    const s = this.start,
      prev = this.last
    this.last = e
    // The light builds and quickens: about one beat a second at first, eight by the white.
    const beat = 0.5 + 0.5 * sin(TAU * (1.1 * e + 1.7 * e * e)),
      build = smooth(0, BREACH, e),
      power = 0.7 + 1.9 * build * build + (0.35 + 0.9 * build) * beat * beat
    // The scavenger turns to it, stops, and lets the gun down.
    const face = bearing(g.p, core)
    g.yaw = s.yaw + arc(s.yaw, face) * smooth(0, 0.8, e)
    g.pitch = mix(s.pitch, -0.62, smooth(0.5, 1.6, e))
    g.pose = s.pose * (1 - smooth(0, 0.5, e))
    g.run = s.run * (1 - smooth(0, 0.4, e))
    g.recoil = g.dash = g.landing = g.hurt = 0
    // The heart is the only light that counts now: low, hard, white-gold.
    const dir = this.aim.subVectors(core, g.p)
    dir.y = max(dir.y, 0.18 * dir.length())
    u.sun.value.copy(dir.normalize())
    rgb(blend(goldHot, wash, build), u.key.value).multiplyScalar(0.7 * power)
    u.ambient.value.copy(this.saved.ambient).multiplyScalar(1 - 0.62 * build)
    // The air itself fills with the light, from the far side of the room in.
    u.fogColor.value.copy(this.saved.fog).lerp(rgb(0x9a8470), build ** 3 * 0.75)
    u.density.value = this.saved.density * (1 + 0.5 * build)
    v.light.lamp(core, goldHot, 50 + 50 * build, 1 + 1.4 * power)
    // The camera leaves the shoulder, comes round to the side the heart can be seen from, down,
    // and pushes in on the scavenger.
    const fx = Math.sin(face),
      fz = -Math.cos(face),
      k = smooth(0, 2.1, e),
      chest = g.chest
    const rig = (out: V, hand: number) => {
      const back = mix(4.6, 2.9, k),
        side = hand * mix(1.9, 1.15, k),
        up = mix(1.7, 0.75, k)
      out.set(g.p.x - fx * back - fz * side, g.p.y + up, g.p.z - fz * back + fx * side)
      return out.lerpVectors(chest, out, g.map.trace(chest, out, 0.2))
    }
    if (!this.hand) {
      const a = rig(new V(), 1),
        b = rig(new V(), -1)
      this.hand = g.map.trace(a, core) >= g.map.trace(b, core) ? 1 : -1
    }
    const eye = rig(this.eye, this.hand)
    const look = new V(g.p.x, g.p.y + 1.3, g.p.z).lerp(core, mix(0.16, 0.24, k))
    const blend0 = smooth(0, 0.9, e)
    eye.lerpVectors(s.lens, eye, blend0)
    look.lerpVectors(s.aim, look, blend0)
    const shake = (0.012 + 0.05 * build) * (0.6 + 0.4 * beat)
    eye.x += shake * sin(t * 41)
    eye.y += shake * sin(t * 53 + 1)
    v.spy = { from: eye.clone(), at: look }
    // The swarm loses its power one drone after another and drops.
    const n = g.fleet.length
    for (const [i, d] of g.fleet.entries()) {
      const was = s.drones[i]
      if (!was) continue
      // Each falls away from the lens, so none drops across it.
      let ax = was.p.x - this.eye.x,
        az = was.p.z - this.eye.z
      const al = Math.hypot(ax, az) || 1
      ax /= al
      az /= al
      const drop = 0.25 + (1.25 * i) / max(1, n - 1) + 0.12 * hash(i, 3),
        a = max(0, e - drop),
        floor = g.map.ground(was.p.x, was.p.z) + 0.22,
        away = 2.2 * a
      d.hurt = e < drop ? 0.25 * beat : 0
      d.pulse = 0
      d.death = 0.5 * smooth(drop - 0.1, drop + 0.45, e)
      const fall = 0.5 * 9.8 * a * a,
        land = Math.sqrt((2 * max(0, was.p.y - floor)) / 9.8)
      d.p.set(
        was.p.x + ax * away + (hash(i, 5) - 0.5) * a,
        max(floor, was.p.y - fall + (e < drop ? 0.04 * sin(t * 30 + i) : 0)),
        was.p.z + az * away + (hash(i, 6) - 0.5) * a,
      )
      d.pitch = was.pitch + (a > 0 ? min(a, land) * (1.5 + 2 * hash(i, 7)) : 0)
      d.bank = was.bank + (a > 0 ? min(a, land) * (2 * hash(i, 8) - 1) * 3 : 0)
      if (prev < drop + land && e >= drop + land && e - prev < 0.2) g.sparks(d.p, gold, 8, 3)
    }
    // Dust and grit shaken down out of the dark, lit from the heart; sparks from overhead.
    this.dust.clear()
    this.glow.clear()
    const cam = v.camera
    for (let i = 0; i < 90; i++) {
      const life = 1.6 + 1.2 * hash(i, 1),
        a = ((e + hash(i, 2) * life) % life) / life,
        x = g.p.x + (hash(i, 3) - 0.5) * 14 - fx * 2,
        z = g.p.z + (hash(i, 4) - 0.5) * 14 - fz * 2,
        y = g.p.y + 9 - 9 * a * a - 0.5 * hash(i, 5)
      const s = 0.05 + 0.25 * hash(i, 6)
      this.dust.put(
        x,
        y,
        z,
        s,
        s,
        blend(0x6a6470, 0xe8c890, build * 0.7),
        (0.25 + 0.4 * build) * smooth(0, 0.15, a) * (1 - a) * smooth(0, 0.3, e),
        i + 0.3,
        a * 3,
      )
    }
    for (let i = 0; i < 26; i++) {
      const cut = Math.floor(e * 3 + hash(i, 9) * 3),
        a = (e * 3 + hash(i, 9) * 3) % 1,
        x = g.p.x + (hash(i, cut + 10) - 0.5) * 16,
        z = g.p.z + (hash(i, cut + 20) - 0.5) * 16,
        y = g.p.y + 12 - 14 * a * a
      if (hash(i, cut) > 0.3 + 0.5 * build || y < g.p.y) continue
      this.glow.put(x, y, z, 0.05, 0.5, i % 3 ? goldHot : wash, 0.9 * (1 - a), 3)
    }
    // The heart's glare in the air, swelling with each beat.
    this.glow.put(
      core.x,
      core.y,
      core.z,
      14 + 40 * build + 8 * beat,
      14 + 40 * build + 8 * beat,
      goldHot,
      0.35 + 0.4 * build,
      2,
    )
    // And the glare that takes the picture, opening from it.
    this.glare.clear()
    const open = smooth(0.9, BREACH, e) ** 2
    this.glare.put(
      core.x,
      core.y,
      core.z,
      10 + 260 * open + 6 * beat,
      10 + 260 * open + 6 * beat,
      blend(goldHot, wash, open),
      0.25 + 0.5 * open,
      2,
    )
    this.glare.flush(cam, t)
    this.glow.flush(cam, t)
    this.dust.flush(cam, t)
    // Panels come down from the dark round the scavenger.
    this.bits.clear()
    const b = this.b.place(g.p, face)
    for (let i = 0; i < 9; i++) {
      const go = 0.35 + 0.18 * i,
        a = max(0, e - go),
        x = (hash(i, 31) - 0.5) * 12,
        z = -3 - 9 * hash(i, 32),
        y = max(0.1, 16 - 4.9 * a * a)
      if (a <= 0) continue
      b.part(
        'box',
        [0x1b2648, 0x121935, 0x2a3862][i % 3],
        x,
        y,
        z,
        0.9 + hash(i, 33),
        0.12,
        1.4 + hash(i, 34),
        i,
        y > 0.2 ? a * 3 : 0.2,
        y > 0.2 ? a * 2 : 0,
      )
    }
    this.bits.flush()
  }
}

// ---------------------------------------------------------------------------------------------
// Outside: the coast, life size. The ship hangs over the sea a kilometre out.
const SHIP = new V(-140, 255, -1150),
  TREE = new V(5.2, 0, -13),
  COTTAGE = new V(-12.5, 0, -30),
  // Where the camera stands under the thorn at dawn.
  LOW = new V(2.7, 0, -7.6),
  DAWN_DIR = new V(0.45, 0.13, -1).normalize(),
  WALL: [number, number][] = [
    [-15, 6],
    [-10, -4],
    [-4, -15],
    [8, -42],
    [26, -78],
    [52, -122],
    [70, -170],
  ]

// Where the scarf is let go, from the limb it comes down on: upwind and above it.
const SASH_FROM = new V(-2.75, 2.5, 0.55)
const col = new T.Color()
const hex = (c: T.Color) =>
  (Math.round(clamp(c.r) * 255) << 16) + (Math.round(clamp(c.g) * 255) << 8) + Math.round(clamp(c.b) * 255)

class Stage {
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(34, 1, 0.3, 26000)
  light: Lighting
  sky = new Sky()
  still: Batch
  solid: Batch
  b: Brush
  glow = new Sprites(1400, true)
  smoke = new Sprites(1400, false)
  ship = new Ship(SHIP, 1.044)
  tree: Tree
  cloth: Cloth
  sash = 0
  target = new V()
  private things: Capsule[] = []
  private clouds: { p: V; s: number; a: number; c: number }[] = []
  private steps: (() => void)[] = []
  private clock = -1
  private eye = new V()
  private aim = new V()
  private p = new V()
  private shocks: { p: V; r: number; k: number }[] = []
  ready = false
  constructor(
    private v: View,
    touch: boolean,
  ) {
    this.light = new Lighting(this.scene, touch)
    this.light.grade(0)
    // The lighting's own sky is replaced by one that the fire can light and the dawn can tear.
    for (const o of this.scene.children) if (o instanceof T.Mesh) o.visible = false
    this.scene.add(this.sky.mesh, this.glow.mesh, this.smoke.mesh)
    this.still = new Batch(this.scene, this.light.solid, 1024)
    this.solid = new Batch(this.scene, this.light.solid, 1024)
    this.b = new Brush(this.solid.draw)
    this.tree = hawthorn(new V(TREE.x, height(TREE.x, TREE.z), TREE.z), 41)
    this.cloth = new Cloth(this.light, 400)
    const L = this.light
    // Built a piece a frame while the chamber is still on screen.
    this.steps = [
      () => this.scene.add(ground(L)),
      () => this.scene.add(sea(L)),
      () =>
        this.scene.add(
          grass(
            L,
            [new V(0.5, 0, -4), new V(TREE.x, 0, TREE.z + 4), new V(TREE.x - 1, 0, TREE.z - 2)],
            touch ? 9000 : 22000,
            (x, z) => {
              const c = COTTAGE
              return (Math.abs(x - c.x) < 2.6 && z < c.z + 0.6 && z > c.z - 8) || Math.hypot(x - LOW.x, z - LOW.z) < 1.3
            },
            (x, z) => 0.45 + 0.55 * smooth(2, 9, Math.hypot(x - LOW.x, z - LOW.z)),
          ),
        ),
      () => this.furnish(),
      () => this.dress(),
      () => this.cloud(),
    ]
  }
  // Build one more piece; true once all are done.
  prepare() {
    const s = this.steps.shift()
    if (s) s()
    this.ready = !this.steps.length
    return this.ready
  }
  dispose() {
    for (const m of [...this.still.meshes.values(), ...this.solid.meshes.values()]) m.dispose()
    this.glow.dispose()
    this.smoke.dispose()
    this.sky.dispose()
    this.cloth.dispose()
    const L = this.light
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh && !(o instanceof T.InstancedMesh)) {
        o.geometry.dispose()
        if (!(o.material as T.Material & { uniforms?: unknown }).uniforms || o.material !== L.field)
          (o.material as T.Material).dispose()
      }
    })
    L.shadowTex.depthTexture?.dispose()
    L.shadowTex.dispose()
    for (const m of [L.solid, L.stage, L.field, L.lake, L.sea, L.foam, L.depth]) m.dispose()
    this.scene.clear()
  }

  // The things on the slope that do not move: the wall, the cottage, the thorn's wood, rocks
  // along the cliff and the island's huts.
  private furnish() {
    const b = new Brush(this.still.draw)
    wall(b, WALL, 5)
    cottage(b, COTTAGE.x, COTTAGE.z, 0.5)
    drawTree(b, this.tree, 41)
    b.place(new V())
    for (let i = 0; i < 26; i++) {
      const x = (hash(i, 1) - 0.5) * 30 + 2,
        z = -4 - 40 * hash(i, 2),
        s = 0.3 + 0.9 * hash(i, 3) ** 2
      if (Math.abs(x - TREE.x) < 1.5 && Math.abs(z - TREE.z) < 1.5) continue
      b.part(
        'ico',
        blend(0x5a5d61, 0x7b7a70, hash(i, 4)),
        x,
        height(x, z) + s * 0.15,
        z,
        s * 1.3,
        s * 0.7,
        s,
        hash(i, 5) * 3,
      )
    }
    // A standing stone further down the slope, older than the wall.
    const sx = -32,
      sz = -64
    b.part('box', 0x55595f, sx, height(sx, sz) + 1.7, sz, 1.1, 4, 0.7, 0.4, 0.06, -0.05)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU,
        r = 105 + 20 * hash(i, 8),
        x = ISLAND.x + r * cos(a) * 0.6,
        z = ISLAND.z + r * sin(a) * 0.6
      b.part('dome', 0x3c414c, x, height(x, z) + 2, z, 9, 7, 9)
    }
    this.still.flush()
    // The cloth catches on everything but the trunk.
    for (const s of this.tree.segs) if (s.depth >= 1) this.things.push({ a: s.a, b: s.b, r: s.r0 })
  }
  // The rags in the thorn, and the scarf held ready above it.
  private dress() {
    const c = this.cloth,
      tips = this.tree.tips,
      foot = height(TREE.x, TREE.z)
    const rags = [0x8d97a8, 0x8c4a3e, 0xa39a78, 0xb9b2a0, 0x5d6884]
    // Ties on outer twigs, low enough to be seen, one per limb.
    const chosen = tips
      .map((tip, i) => ({ tip, i }))
      .filter(({ tip }) => tip.p.y > foot + 1.5 && tip.p.y < foot + 3.4)
      .sort((a, b) => hash(a.i, 2) - hash(b.i, 2))
      .slice(0, rags.length)
    for (const [r, { tip }] of chosen.entries()) {
      const len = 0.5 + 0.3 * hash(r, 4),
        rows = 7,
        w = 0.1 + 0.04 * hash(r, 5)
      const id = c.add(
        rows,
        2,
        (i, j) => new V(tip.p.x + (j - 0.5) * w, tip.p.y - 0.04 - (i / (rows - 1)) * len, tip.p.z),
        (i) => blend(rags[r], 0x6b665c, 0.2 + (0.1 * i) / rows),
      )
      c.hold(c.strips[id].start)
      c.hold(c.strips[id].start + 1)
    }
    // The scarf: vermilion, its last length saffron, as the scavenger wore it.
    const rows = 24,
      len = 2.5,
      w = 0.5
    // It comes down onto a low limb on the near side, one that stands against the sky.
    let best = this.tree.segs[0],
      score = -Infinity
    for (const g of this.tree.segs) {
      if (g.depth < 2 || g.depth > 4) continue
      const y = (g.a.y + g.b.y) / 2 - foot,
        level = 1 - Math.abs(g.b.y - g.a.y) / (g.a.distanceTo(g.b) || 1),
        x = (g.a.x + g.b.x) / 2,
        z = (g.a.z + g.b.z) / 2
      if (y < 1.6 || y > 2.7 || x < TREE.x + 0.4 || x > TREE.x + 2.6) continue
      const k = level * 2 + z - TREE.z - Math.abs(x - TREE.x - 1.2) * 0.6 - Math.max(0, y - 2.2)
      if (k > score) {
        score = k
        best = g
      }
    }
    this.target = best.a.clone().lerp(best.b, 0.5)
    c.lure = this.target.clone().add(new V(0, best.r0 + 0.04, 0))
    const top = this.target.clone().add(SASH_FROM)
    this.sash = c.add(
      rows,
      3,
      (i, j) => {
        const u = i / (rows - 1)
        return new V(top.x + u * len * 0.9, top.y - 0.15 * Math.sin(u * 3), top.z + (j - 1) * w * 0.5 + u * 0.3)
      },
      (i, j) => (i >= rows - 7 ? saffron : j === 1 ? vermilion : vermilionDark),
      true,
    )
    c.build()
    this.scene.add(c.mesh)
  }
  // Cloud round the ship and mist over the sea.
  private cloud() {
    for (let i = 0; i < 44; i++) {
      const along = (hash(i, 1) - 0.5) * 1300,
        across = (hash(i, 2) - 0.3) * 700,
        a = 1.044
      this.clouds.push({
        p: new V(
          SHIP.x + along * Math.sin(a) + across * Math.cos(a),
          // A deck under the hull and broken cloud over it; the ship itself stands clear between.
          i % 3 ? SHIP.y - 150 + 60 * hash(i, 3) : SHIP.y + 110 + 120 * hash(i, 3),
          SHIP.z + along * Math.cos(a) - across * Math.sin(a) - 120,
        ),
        s: 200 + 260 * hash(i, 4),
        a: 0.5 + 0.35 * hash(i, 5),
        c: 0x1f2638,
      })
    }
    for (let i = 0; i < 26; i++)
      this.clouds.push({
        p: new V((hash(i, 11) - 0.5) * 3200, 25 + 60 * hash(i, 12), -700 - 1800 * hash(i, 13)),
        s: 280 + 300 * hash(i, 14),
        a: 0.22 + 0.2 * hash(i, 15),
        c: 0x2a3247,
      })
  }

  // How thick the air is between the camera and p, as the lit shader has it.
  private haze = (p: V) => {
    const d = p.distanceTo(this.eye) * this.light.params.density.value * 0.92
    return 1 - Math.pow(2, -d * d * 1.37)
  }
  private grade(fog: number, high: number, fill: number, key: number, power: number, density: number, sun: V) {
    const u = this.light.params
    rgb(fog, u.fogColor.value)
    rgb(high, u.high.value)
    rgb(fill, u.ambient.value)
    rgb(key, u.key.value).multiplyScalar(power)
    u.density.value = density
    u.sun.value.copy(sun).normalize()
  }

  // The scarf and the rags, stepped at a fixed rate from the start of the last picture, so the
  // same moment always looks the same.
  private gusts = (t: number) => 2.4 + 1.1 * sin(t * 0.83) + 0.7 * sin(t * 2.1 + 1) + 0.4 * sin(t * 5.3)
  private air = (out: V, x: number, y: number, z: number) => {
    const t = this.clock,
      g = this.gusts(t + x * 0.15)
    return out.set(
      WIND.x * g + 0.5 * sin(t * 3.1 + y * 2),
      0.35 * sin(t * 2.3 + x) - 0.1,
      WIND.z * g + 0.5 * cos(t * 2.7 + z * 2),
    )
  }
  private simulate(e: number) {
    const from = DAWN - 0.6,
      dt = 1 / 120
    if (this.clock < 0 || e < this.clock - 0.02 || e - this.clock > 2) {
      this.cloth.reset()
      this.clock = from
    }
    const ground = (x: number, z: number) => height(x, z)
    const fall = DAWN + 0.1
    while (this.clock + dt <= e) {
      // The scarf is held until it is let go above the tree.
      const s = this.cloth.strips[this.sash]
      for (let k = s.start; k < s.start + s.rows * s.cols; k++) if (s.caught < 0) this.cloth.hold(k, this.clock < fall)
      this.cloth.step(dt, this.air, this.things, ground)
      this.clock += dt
    }
    this.cloth.write()
  }

  render(e: number, t: number) {
    const v = this.v,
      cam = this.camera,
      { eye, aim } = this
    if (cam.aspect !== v.camera.aspect) cam.aspect = v.camera.aspect
    this.solid.clear()
    this.glow.clear()
    this.smoke.clear()
    const L = this.light,
      ship = this.ship
    // The film time of the ship: it runs on through the silence, slowed.
    const f = e
    let floorY = 0
    if (e < DAWN) {
      const night = e < HUSH
      // From the slope, by the wall, the cottage and the thorn. Slowly in, then slowly back.
      const k = smooth(BREACH, HUSH, e),
        back = smooth(HUSH, DAWN, e)
      const x = mix(0.8, 0.1, k) + 1.2 * back,
        z = mix(2, -4.2, k) + 5.5 * back
      eye.set(x, height(x, z) + 1.55 + 0.6 * back, z)
      aim.set(-120, mix(190, 215, k) - 40 * back, -1150)
      cam.fov = mix(33, 30.5, k) + 6 * back
      // Light comes before the shock: a small jolt a moment after each big one.
      let jolt = 0
      for (const b of ship.bursts)
        if (b.big) jolt += Math.exp(-max(0, e - b.t - 0.35) * 6) * smooth(b.t + 0.3, b.t + 0.36, e) * 0.025
      if (e > HUSH) jolt += 0.04 * Math.exp(-(e - HUSH - 0.45) * 4) * smooth(HUSH + 0.4, HUSH + 0.46, e)
      eye.x += jolt * sin(t * 37)
      eye.y += jolt * sin(t * 43)
      // Night over the sea; then, in the silence, the first of the morning.
      const dawn = smooth(HUSH + 0.5, DAWN, e)
      ship.render(f, this.solid.draw, this.glow, this.smoke, this.haze, t)
      ship.blast(f, this.glow, this.smoke, this.haze, eye)
      const lights = ship.lights,
        main = lights[0]
      const fire = main ? main.power : 0
      const sun = main ? this.p.subVectors(main.p, eye).normalize() : this.p.set(-0.2, 0.4, -1)
      if (sun.y < 0.05) sun.y = 0.05
      // The land has only the fire to see by, and the first grey of the morning.
      this.grade(
        blend(0x1b2336, 0x4c5470, dawn),
        blend(0x080c19, 0x2b3a62, dawn),
        blend(0x1c2335, 0x4a5272, dawn),
        main ? main.c : 0x8090c0,
        0.05 + 0.2 * min(fire, 3),
        0.00078,
        sun,
      )
      // Only the ship and the cloud are close enough to the fire for it to light them from nearby.
      for (let i = 0; i < min(8, lights.length); i++)
        L.lamp(lights[i].p, lights[i].c, lights[i].reach * 0.8, lights[i].power * 0.7)
      // The sky catches the same fire.
      this.sky.paint(
        blend(0x05080f, 0x263457, dawn),
        blend(0x1a2235, 0x6e6478, dawn),
        blend(0x0f1320, 0x343a4f, dawn),
        blend(0x252c40, 0x7a6a78, dawn),
        0xf29a68,
        0.66 - 0.12 * dawn,
        dawn * 0.85,
      )
      this.sky.u.dawnDir.value.copy(DAWN_DIR)
      for (let i = 0; i < min(4, lights.length); i++)
        this.sky.glow(eye, lights[i].p, lights[i].c, lights[i].power * 0.07, 14)
      this.clouds_(f, night, dawn)
      this.ash(e, t, 1 - smooth(DAWN - 0.8, DAWN, e), smooth(HUSH + 0.3, HUSH + 1.5, e))
      floorY = 0
    } else {
      // Dawn on the same slope, at the thorn. The scarf comes down.
      const k = smooth(DAWN, END, e)
      eye.set(LOW.x + 0.3 * k, 0, LOW.z - 0.6 * k)
      eye.y = height(eye.x, eye.z) + 0.95 + 0.1 * k
      aim.set(TREE.x + 0.1, height(TREE.x, TREE.z) + 2.15, TREE.z).lerp(this.target, 0.75 * k)
      cam.fov = 44 - 15 * k
      this.grade(0x8a8aa2, 0x5f6e9c, 0x6a7092, 0xffc890, 1.0, 0.0009, DAWN_DIR)
      this.sky.paint(0x44527e, 0xc09088, 0x56587a, 0xc89490, 0xf09a62, 0.64, 0.8)
      this.sky.u.dawnDir.value.copy(DAWN_DIR)
      this.sky.glow(eye, this.p.copy(eye).addScaledVector(DAWN_DIR, 1000), 0xffb070, 0.3, 60)
      // The wreck still burns far out on the water, smoke leaning off it.
      ship.remains(f, this.glow, this.smoke, this.haze, t)
      this.simulate(e)
      const g = this.gusts(t)
      drawLeaves(this.b, this.tree, t, g / 3)
      this.ash(e, t, 1, 0.8)
      floorY = height(TREE.x, TREE.z)
    }
    cam.position.copy(eye)
    cam.lookAt(aim)
    cam.updateProjectionMatrix()
    this.solid.flush()
    this.glow.flush(cam, t)
    this.smoke.flush(cam, t)
    this.sky.u.clock.value = t
    L.settle(eye)
    const target = this.p
      .copy(aim)
      .sub(eye)
      .setY(0)
      .normalize()
      .multiplyScalar(e < DAWN ? 14 : 2)
      .add(eye)
    target.y = height(target.x, target.z)
    L.paint(v.renderer, target, t, floorY)
    v.post.render(this.scene, cam)
  }

  // Cloud round the ship, lit by the fire from inside, pushed out and torn where a ring has run.
  private clouds_(f: number, night: boolean, dawn: number) {
    const shocks = this.ship.shock(f, this.shocks),
      p = this.p
    for (const [i, c] of this.clouds.entries()) {
      p.copy(c.p)
      p.x += WIND.x * f * 6
      p.z += WIND.z * f * 6
      let a = c.a
      for (const s of shocks) {
        const d = p.distanceTo(s.p)
        if (d < s.r) {
          const push = s.k * smooth(0, 1, (s.r - d) / 300)
          p.lerp(s.p, -push * 0.4)
          a *= 1 - 0.85 * push
        }
      }
      this.ship.litAt(col, p)
      const base = rgb(blend(c.c, 0x77708a, dawn))
      base.r += col.r * 0.22
      base.g += col.g * 0.14
      base.b += col.b * 0.08
      const tint = blend(hex(base), this.light.params.fogColor.value.getHex(), this.haze(p) * 0.6)
      this.smoke.put(
        p.x,
        p.y,
        p.z,
        c.s * 1.5,
        c.s,
        tint,
        a * (night ? 1 : 1 - 0.4 * dawn),
        i + 0.13,
        0,
        0xffa060,
        min(0.3, col.r * 0.1),
      )
    }
  }
  // Ash coming down past the camera, and a few sparks still alight.
  private ash(e: number, t: number, alpha: number, amount: number) {
    if (amount <= 0 || alpha <= 0) return
    const eye = this.eye,
      b = this.b.place(new V()),
      n = Math.floor(110 * amount)
    for (let i = 0; i < n; i++) {
      const life = 6 + 5 * hash(i, 1),
        u = ((e + hash(i, 2) * life) / life) % 1,
        x = eye.x + ((hash(i, 3) * 16 + WIND.x * u * 6 + 0.3 * sin(t * 0.9 + i)) % 16) - 8,
        z = eye.z - 1 - 12 * hash(i, 4) + WIND.z * u * 6,
        y = eye.y + 5 - 7 * u
      if (i % 9 === 0) {
        this.glow.put(x, y, z, 0.04, 0.04, i % 2 ? goldHot : ember, alpha * (0.5 + 0.5 * sin(t * 6 + i)) * 0.9)
        continue
      }
      b.part(
        'box',
        blend(0x2b2b33, 0x8f8f96, hash(i, 6) * 0.6),
        x,
        y,
        z,
        0.035,
        0.006,
        0.028,
        t * (1 + hash(i, 7)) + i,
        t * 1.3 + i,
      )
    }
  }
}

let stage: Stage | undefined,
  chamber: Chamber | undefined,
  touched = false

// Called at the start of every frame, whatever the state of the run. True means the frame
// has been drawn here and the view should draw nothing else.
export function finaleView(v: View, g: Run, t: number): boolean {
  const u = v.post.final.uniforms,
    e = g.ending
  if (!e) {
    // A new run: hand everything back.
    if (touched) {
      u.washAmount.value = u.fade.value = u.grey.value = 0
      u.wash.value.setRGB(1, 1, 1)
      touched = false
    }
    chamber?.dispose()
    chamber = undefined
    stage?.dispose()
    stage = undefined
    return false
  }
  touched = true
  u.wash.value.setRGB(1, 0.95, 0.82)
  u.grey.value = e > HUSH && e < DAWN ? 0.16 * smooth(HUSH, HUSH + 1, e) : 0
  u.fade.value = max(smooth(DAWN - 0.45, DAWN, e) * (1 - smooth(DAWN, DAWN + 0.7, e)), smooth(15.4, 16.4, e))
  if (e < BREACH) {
    // The chamber is still drawn by the view, while the glare of the heart takes it.
    u.washAmount.value = smooth(1.7, 2.17, e) ** 2
    chamber ??= new Chamber(v)
    chamber.frame(g, e, t)
    if (e > 0.6) {
      stage ??= new Stage(v, v.light.shadowTex.width < 2048)
      stage.prepare()
    }
    return false
  }
  if (chamber) {
    chamber.dispose()
    chamber = undefined
  }
  u.washAmount.value = max(1 - smooth(BREACH, 2.85, e), smooth(6.45, 6.8, e) * (1 - smooth(HUSH, 7.8, e)))
  stage ??= new Stage(v, v.light.shadowTex.width < 2048)
  while (!stage.prepare());
  stage.render(e, t)
  return true
}
