import { Area, Bot } from '../game/ids'
import { charged } from '../game/feedback'
import * as T from 'three'
import { Glass } from '../drones/glass'
import { GardenLand } from '../world/gardenLand'
import { Shafts } from './shafts'
import { Booms } from './booms'
import { breeze, lightning, weather } from '../world/weather'
import { V, PI, abs, arc, clamp, cos, distance, hypot, max, min, plus, sin, smooth } from '../game/math'
import { type Landscape, type Prop } from '../ui/map'
import type { ClimbPose } from '../game/rig'
import { type Enemy, type Run } from '../game/session'
import { Brush, Batch, Scenery, Tape, amber, blend, hot, ice, ink, iron, mint, steel, yellow, sides } from './paint'
import { Field } from '../world/field'
import { lens as angleOf } from './framing'
import { Lighting } from './light'
import { Post } from './post'
import { flame } from '../world/ringfort'
import { ruins } from '../world/ruins'
import { defenders, rackWall } from '../enemies/defenders'
import { raider } from '../enemies/raiderArt'
import { oddity } from '../enemies/oddArt'
import { malice, odds } from '../game/oddities'
import { assembly, assemblyMotion } from '../enemies/assembly'
import { finalists } from '../enemies/finalists'
import { caveLamps } from '../world/cave'
import { within } from '../game/range'
import { core, shipLamps, shipMotion, shipProp } from '../world/ship'
import { finaleView } from '../finale/finale'
import { interior } from '../world/interior'
import { relics } from '../world/relics'
import { DRAIN, front, RIGS, siphon } from '../game/blight'
import { Effects } from './effects'
import { Debris } from './impact'
import { companion, pilot } from '../drones/crew'
import { joints } from '../hero/hero'
import { islander } from '../enemies/islanders'
import { motion, outdoor, Skin } from '../enemies/beasts'
import { arenaEdge } from '../enemies/arenaView'
import { aura, dress } from '../game/strains'
import { drawn, type Look } from '../game/loadout'

const origin = new V()
const bubble = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  // Tint the picture without changing the ink and glow marks behind it.
  blending: T.CustomBlending,
  blendSrc: T.SrcAlphaFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneFactor,
  side: T.DoubleSide,
  forceSinglePass: true,
  uniforms: {
    hit: { value: new T.Vector4(0, 0, 0, 0) },
    intact: { value: 1 },
    strength: { value: 1 },
  },
  vertexShader: `
    varying float rim;
    varying vec3 vP;
    void main(){
      vec4 v=modelViewMatrix*vec4(position,1.);
      rim=pow(1.-abs(dot(normalize(normalMatrix*normal),normalize(v.xyz))),2.);
      vP=position;
      gl_Position=projectionMatrix*v;
    }`,
  fragmentShader: `
    varying float rim;
    varying vec3 vP;
    uniform vec4 hit;
    uniform float intact;
    uniform float strength;
    void main(){
      float seam=smoothstep(.94,1.,sin(vP.y*48.));
      float wave=0.;
      if(hit.w>0.){
        float r=length(normalize(vP)-hit.xyz);
        float front=abs(r-(1.-hit.w)*1.9);
        float ring=1.-smoothstep(.025,.115,front);
        float core=(1.-smoothstep(.07,.49,r))*hit.w;
        wave=hit.w*strength*(.44*ring+.28*core);
      }
      vec3 c=mix(vec3(.32,1.,.92),vec3(.7,.94,1.),min(1.,wave*3.));
      gl_FragColor=vec4(c,intact*(.009+rim*.22+seam*.016)+wave);
    }`,
})
export type { Look }
// Things of the village's that stand indoors too, on the main room's practice street: drawn as they are outside.
const rehearsed = new Set(['cottage', 'gutted', 'well', 'cart', 'dummy', 'garden'])
export class View {
  renderer: T.WebGLRenderer
  look: Look = 'sheer'
  motion = 1
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(62, 1, 0.056, 173)
  light: Lighting
  roof: Scenery
  stage: Scenery
  private casters: Scenery
  private space = new T.Matrix4()
  actors: Batch
  // See-through drones: a faint tint inside a bright outline.
  sheer: Glass
  b: Brush
  effects: Effects
  debris: Debris
  field: Field
  private shafts: Shafts
  private garden: GardenLand
  private booms: Booms
  /** What the tutorial is about, marked in the world. */
  guide?: V
  post: Post
  skin: Skin
  // An enemy that gets between the lens and the scavenger is drawn see-through, as the drones are.
  private ghost: Skin
  map?: Landscape
  last = new V(Infinity, 0, Infinity)
  private fresh = true
  muzzle = new V()
  shield = new T.Mesh(new T.SphereGeometry(1.47, 28, 18), bubble.clone())
  barrier = new T.Mesh(new T.BoxGeometry(2.94, 2.37, 0.074), bubble)
  clock = 0
  // How far each drone has filled in from see-through, past 1 while it stays solid a moment longer.
  private awake = new WeakMap<object, number>()
  // A fixed viewpoint for a paused photograph or a model preview.
  spy?: { from: V; at: V; fov?: number; shift?: number }
  constructor(
    canvas: HTMLCanvasElement,
    private touch: boolean,
  ) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      powerPreference: 'low-power',
      antialias: false,
      alpha: false,
    })
    this.light = new Lighting(this.scene, touch)
    this.roof = new Scenery(this.scene, this.light.stage)
    this.stage = new Scenery(this.scene, this.light.stage)
    this.casters = new Scenery(this.scene, this.light.stage, true)
    this.actors = new Batch(this.scene, this.light.solid)
    this.sheer = new Glass(this.scene, this.light.solid)
    this.b = new Brush(this.actors.draw)
    this.skin = new Skin(this.actors.draw)
    this.ghost = new Skin(this.sheer.draw)
    this.field = new Field(this.scene, this.light, touch)
    this.shafts = new Shafts(this.scene, this.light.params.clock)
    this.garden = new GardenLand(this.scene, this.light)
    this.booms = new Booms(this.scene, this.light.params, touch)
    this.post = new Post(this.renderer, touch)
    this.effects = new Effects(this.camera, this.scene, this.b, touch)
    this.debris = new Debris(touch)
    this.scene.add(this.shield, this.barrier)
    this.resize()
  }
  /** How sharply it is drawn, as a share of the most this screen is given (pace.ts). */
  scale = 1
  resize() {
    const c = this.camera
    c.aspect = innerWidth / innerHeight
    c.updateProjectionMatrix()
    // A pixel budget, so a large or dense screen is not drawn at full density. The scene is
    // multisampled (post.ts), so edges stay clean even where the picture is scaled up a little.
    const limit = this.touch ? 840000 : 2200000
    this.renderer.setPixelRatio(
      min(this.touch ? 1.75 : 1.5, devicePixelRatio, Math.sqrt(limit / (innerWidth * innerHeight))) * this.scale,
    )
    this.renderer.setSize(innerWidth, innerHeight, false)
    this.post.resize()
  }
  private scenery(g: Run) {
    const m = g.map
    if (this.map !== m) {
      this.field.reset(m)
      this.light.grade(g.area)
      this.light.rooms(m)
      this.debris.plan = this.light.floor
      this.shafts.room(m)
      this.garden.room(m)
      this.effects.bits.length = 0
      this.debris.clear()
      this.booms.clear()
      this.last.set(Infinity, 0, Infinity)
      this.map = m
      this.fresh = true
    }
    this.field.update(m, g.p)
    this.garden.see(g.p)
    // Whatever is about to come into view is built ahead of time, one thing a frame.
    this.ahead()
    if (this.last.distanceToSquared(g.p) < 12 * 12) return
    this.last.copy(g.p)
    this.stage.reset()
    this.roof.reset()
    this.casters.reset()
    this.due.length = 0
    for (const p of m.props) {
      if (p.kind === 'tree') continue // The wood and the leaves share a field tile.
      const far = distance(g.p, p.p),
        inside = m.area >= Area.Halls && p.kind !== 'gate',
        reach = (inside ? (m.area === Area.Halls ? 85 : 107) : 117) + max(p.w, p.d) * 0.5,
        near = far < (inside ? 46 : 72)
      if (far > reach) {
        if (far < reach + 16) this.due.push([p, near])
        continue
      }
      const t = this.built(m, p, near)
      this.stage.add(t.stage)
      this.roof.add(t.roof)
      this.casters.add(t.stage)
      if (!near && far < (inside ? 62 : 88)) this.due.push([p, true])
    }
  }
  private kept = new WeakMap<Prop, { stage: Tape; roof: Tape }[]>()
  private due: [Prop, boolean][] = []
  private ahead() {
    for (let next = this.due.pop(); next; next = this.due.pop()) {
      if (this.kept.get(next[0])?.[Number(next[1])]) continue
      this.built(this.map!, ...next)
      return
    }
  }
  // Each thing standing in the land is worked out once, close up and once far off, and kept.
  private built(m: Landscape, p: Prop, near: boolean) {
    let both = this.kept.get(p)
    if (!both) this.kept.set(p, (both = []))
    const old = both[Number(near)]
    if (old) return old
    let roof!: Tape
    const stage = new Tape((floor) => {
      roof = new Tape((above) => {
        const b = new Brush(floor),
          shell = new Brush(above)
        if (m.area >= Area.Halls && p.kind !== 'gate' && !rehearsed.has(p.kind)) {
          interior(m, p, b, shell, !near)
          if (m.area === Area.Chamber) assembly(b, p, shell, !near)
          if (m.area === Area.Ship) shipProp(b, p, shell, !near)
        } else ruins(m, p, b, near)
        if (m.area === Area.Island) relics(m, p, b, near)
      })
    })
    // The lens thins these away when they stand before it (light.ts reads the mark).
    if (p.kind === 'vein')
      for (const [form, { tint }] of stage.reels)
        if (form !== 'ico') for (let i = 1; i < tint.length; i += 3) tint[i] += 4
    return (both[Number(near)] = { stage, roof })
  }
  // How far along the place the sky has got: it follows the scavenger, and never jumps.
  private along = 0
  // The air on the scavenger: how hard it blows, easing in and out of shelter.
  private wind = 1
  private sky(g: Run, dt: number) {
    const u = clamp(g.progress / g.map.length)
    this.along = abs(u - this.along) > 0.3 || this.fresh ? u : this.along + (u - this.along) * (1 - Math.exp(-dt * 0.5))
    const w = weather(g.area, this.along)
    this.effects.rain = w?.rain ?? 0
    const blow = breeze(g.map, g.p, w, this.motion)
    this.wind = this.fresh ? blow : this.wind + (blow - this.wind) * (1 - Math.exp(-dt * 2.2))
    if (!w) return
    this.light.sky(w, lightning(g.t, w.storm))
    this.effects.air = this.light.params.fogColor.value.getHex(T.LinearSRGBColorSpace)
  }
  private lens(g: Run, t: number) {
    const c = this.camera
    // Gun kick is in the rig. Keep the sight steady instead of pulsing the
    // lens on every round. A dash, a landing or a hit can still jolt it.
    const shake = max(0, g.shake - 0.017) * 0.72 * this.motion
    c.position.copy(g.lens)
    c.position.x += sin(97 * t) * shake * 0.71
    c.position.y += sin(112 * t + 2) * shake * 0.68
    c.rotation.set(
      g.viewPitch + shake * 0.045 * sin(107 * t),
      -g.viewYaw + shake * 0.052 * sin(73 * t),
      g.follow.bank * this.motion + sin(t * 87) * shake * 0.034,
      'YXZ',
    )
    const fov = this.spy?.fov ?? angleOf(c.aspect) + g.follow.widen * this.motion
    if (abs(c.fov - fov) > 0.002) {
      c.fov = fov
      c.updateProjectionMatrix()
    }
    // Move the frame across the image plane without swinging the camera through a wall.
    if (this.spy?.shift) c.setViewOffset(c.aspect, 1, c.aspect * this.spy.shift, 0, c.aspect, 1)
    else if (c.view?.enabled) c.clearViewOffset()
    if (g.death) {
      const f = smooth(0, 1.92, g.death)
      const on = g.chest
      const end = plus(g.eye, -1.1 * f * cos(g.yaw), 1.46 * f, -1.1 * f * sin(g.yaw))
      end.lerpVectors(on, end, g.map.trace(on, end, 0.18))
      c.position.copy(end)
      c.lookAt(
        g.eye
          .clone()
          .addScaledVector(g.aim, 6)
          .lerp(plus(g.p, 0, 0.75), f),
      )
    }
    if (this.spy) {
      c.position.copy(this.spy.from)
      c.lookAt(this.spy.at)
    }
    this.light.params.body.value.set(
      g.chest.x,
      g.chest.y,
      g.chest.z,
      Number(!this.spy && !g.first && !g.death && !g.ending),
    )
    c.updateMatrixWorld()
  }
  private seen = new V()
  private depth = 0
  private off = 0
  // Where a point is in the picture: how far ahead of the lens (depth) and how far from the middle
  // of the screen (off), in half screen heights, or half screen widths on a tall phone. False when behind.
  private locate(p: V) {
    const c = this.camera
    this.seen.copy(p).applyMatrix4(c.matrixWorldInverse)
    this.depth = -this.seen.z
    if (this.depth < 0.05) return false
    const half = this.depth * Math.tan((c.fov * PI) / 360) * min(1, c.aspect)
    this.off = hypot(this.seen.x, this.seen.y) / half
    return true
  }
  private bore = new V()
  private tip = new V()
  private tuck = 0
  // How far a wall in front of the muzzle makes the gun come back: the same reach as `weapon` in scavenger.ts uses.
  private tucked(g: Run, dt: number) {
    const bore = this.bore.set(g.p.x, g.p.y + 1.34, g.p.z)
    const tip = this.tip.copy(g.p).addScaledVector(g.aim, 1.31)
    tip.y += 1.34
    tip.x += cos(g.yaw) * 0.47
    tip.z += sin(g.yaw) * 0.47
    const free = g.death ? 1 : g.map.trace(bore, tip, 0.05)
    const want = free < 1 ? clamp((1 - free) * 1.6) : 0
    this.tuck += (want - this.tuck) * (1 - Math.exp(-dt * 16))
    return this.tuck
  }
  private hold = { on: 0, still: 0, slide: 0, armed: 0 }
  private height = 0
  private drawn = 9
  // Eases on to a ladder and off it, between climbing, hanging and sliding, and between two hands and one with the gun.
  private climb(g: Run, dt: number): ClimbPose | undefined {
    const h = this.hold,
      l = g.ladder
    if (!l) return undefined
    if (dt > 0) {
      const ease = (k: 'on' | 'still' | 'slide' | 'armed', to: number, rate: number) =>
        (h[k] += (to - h[k]) * (1 - Math.exp(-dt * rate)))
      const speed = (g.p.y - this.height) / dt
      this.height = g.p.y
      this.drawn = g.recoil > 0.05 ? 0 : this.drawn + dt
      ease('on', Number(g.climbing), g.climbing ? 16 : 11)
      ease('still', Number(abs(speed) < 0.4), 14)
      ease('slide', Number(speed < -1), 13)
      ease('armed', Number(g.first || this.drawn < 0.9), this.drawn < 0.9 ? 30 : 7)
      if (h.on < 0.01 && !g.climbing) h.on = 0
    }
    if (!h.on) return undefined
    return { ...h, x: l.x, z: l.z, yaw: Math.atan2(-l.nx, l.nz), rung: l.rung, top: l.top }
  }
  private spin = 0
  private faced = 0
  // How fast the scavenger is turning, smoothed over a few frames, for the cloth to trail behind.
  private turning(g: Run, dt: number) {
    const by = arc(this.faced, g.yaw)
    this.faced = g.yaw
    if (this.fresh || g.climbing) this.spin = 0
    else if (dt > 0) this.spin += ((by / dt) * this.motion - this.spin) * (1 - Math.exp(-dt * 9))
    return this.spin
  }
  private crew(g: Run, t: number, dt: number) {
    const fx = this.effects,
      b = this.b
    this.muzzle.copy(g.muzzle)
    {
      pilot(
        this.actors.draw,
        {
          at: g.p,
          yaw: g.yaw,
          pitch: g.pitch,
          t,
          stride: g.stride,
          move: g.pose,
          strafe: g.strafe,
          backward: g.backwards,
          run: g.run,
          airborne: !g.grounded && !g.climbing,
          fall: g.velocity.y,
          land: g.landing,
          dash: g.dash / 0.224,
          recoil: g.recoil,
          hurt: g.hurt,
          death: g.death / 1.99,
          carry: g.carry,
          first: g.first && !this.spy && !g.death && !g.ending,
          heat: g.hot ? 1 : g.heat,
          charge: charged(g),
          health: g.hp / g.maxHP,
          shielded: g.shield > 0,
          tuck: this.tucked(g, dt),
          wind: this.wind,
          spin: this.turning(g, dt),
          climb: this.climb(g, dt),
        },
        this.muzzle,
      )
      if (g.area < Area.Halls) this.light.steps.mark(g, joints.ankle, t, this.fresh)
      fx.shade(g, g.p, 0.88)
    }
    this.shield.visible = (g.shield > 0.22 || g.shieldPulse > 0) && !g.death
    this.shield.position.copy(g.chest)
    if (this.shield.visible) {
      const u = this.shield.material.uniforms
      u.hit.value.set(g.shieldHit.x, g.shieldHit.y, g.shieldHit.z, g.shieldPulse)
      u.intact.value = Number(g.shield > 0.22)
      u.strength.value = 0.35 + this.motion * 0.65
    }
    this.barrier.visible = !!g.counts[Bot.Barrier] && !g.death
    this.barrier.position.copy(g.chest).addScaledVector(g.facing, 1.18)
    this.barrier.rotation.y = -g.yaw
    if (this.barrier.visible) {
      b.place(this.barrier.position, g.yaw)
      for (const k of sides) {
        b.light(mint, 1.42 * k, 0.84, 0, 0.025, 0.49, 0.025)
        b.light(mint, 1.42 * k, -0.84, 0, 0.025, 0.49, 0.025)
        b.light(mint, 1.23 * k, 1.07, 0, 0.4, 0.037, 0.023)
      }
    }
    // A big fleet is thinned out of the way of the aim, not out of the sky. Only drones that stand
    // near the lens or on the crosshair are drawn smaller and with a fainter bubble and glow; every
    // drone is still there, where it is. A small fleet is drawn in full.
    const crowd = smooth(this.touch ? 4 : 6, this.touch ? 20 : 28, g.fleet.length)
    // See-through drones keep a fainter glow; hidden ones show only a Lift drone that has the scavenger.
    const faint = this.look === 'solid' ? 1 : 0.55
    for (const d of g.fleet) {
      if (d.p.distanceToSquared(this.camera.position) < 0.91) continue
      if (!drawn(this.look, d, g.carry)) continue
      let near = 0,
        aim = 0
      if (crowd > 0 && this.locate(d.p)) {
        near = 1 - smooth(1.8, 5.5, this.depth)
        aim = 1 - smooth(0.12, 0.55, this.off)
      }
      // A drone at work shows itself: solid while it shoots or carries the scavenger, and for a moment after.
      // (A Shield drone's lamp is lit the whole time its bubble is up, which is no work to show.)
      const busy = (d.pulse > 0.05 && d.type !== Bot.Shield) || d.holding
      const awake = clamp((this.awake.get(d) ?? 0) + (busy ? dt * 9 : -dt * 1.6), 0, 1.5)
      this.awake.set(d, awake)
      const solid = this.look === 'solid' || awake >= 1
      this.sheer.wake = min(1, awake)
      // How much of the bubble and glow is kept.
      const keep = (1 - crowd * clamp(0.4 + 0.6 * near + 0.35 * aim)) * faint
      companion(solid ? this.actors.draw : this.sheer.draw, {
        at: d.p,
        type: d.type,
        level: d.level,
        yaw: d.yaw,
        pitch: d.pitch,
        bank: d.bank,
        t: t + d.uid * 3.77,
        pulse: d.pulse,
        hurt: d.hurt,
        offline: false,
        death: d.death,
        scale: 1 - crowd * near * (0.2 + 0.32 * aim),
      })
      if (d.pulse > 0) fx.halo(d.p, d.type <= Bot.RapidGunner ? yellow : mint, 1.13, d.pulse * 0.46 * keep)
      if (d.shield > 0) fx.flare.put(d.p, this.camera.quaternion, 1.34, 1.34, ice, 0.17 * keep, 1)
      if (g.jam > 0) fx.halo(d.p, 0xff76ce, 1.8, 0.33 + 0.31 * sin(t * 27 + d.uid))
      if (d.hp < g.botHealth * 0.34 && d.hp > 0) fx.halo(plus(d.p, 0, 0.47), hot, 0.52, 0.64 + 0.32 * sin(t * 6))
    }
  }
  // A traitor is drawn as the drone it passes for, wreck and all; only its light gives it away.
  private traitor(e: Enemy, t: number) {
    if (e.p.distanceToSquared(this.camera.position) < 0.91) return
    const passing = e.hidden && e.alert && e.action === 'none',
      red = malice(e, t)
    this.sheer.wake = 0
    companion(passing && this.look !== 'solid' ? this.sheer.draw : this.actors.draw, {
      at: e.p,
      type: e.guise ?? 0,
      yaw: e.yaw,
      pitch: e.alert ? -e.look * 0.7 : 0,
      bank: 0,
      t: t + e.uid * 3.77,
      pulse: e.hidden ? 0 : e.flash,
      hurt: e.hurt,
      offline: !e.alert,
      malice: red,
      death: e.died,
    })
    if (red > 0.02 && !e.died)
      this.effects.halo(
        plus(e.p, 0.3 * Math.sin(e.yaw), 0, -0.3 * Math.cos(e.yaw)),
        0xff3020,
        1.1 + 0.5 * red,
        0.62 * red,
      )
  }
  private gate(g: Run, t: number) {
    if (g.area === Area.Ship || distance(g.p, g.map.goal) > 110) return
    const b = this.b,
      p = g.map.goal
    b.place(p, g.map.route(p.x, p.z).yaw)
    const locked = !g.clear
    // The doors stand as tall as the frame they slide in: the moor's gate is lower than the others.
    let frame = 10
    for (const q of g.map.props) if (q.kind === 'gate' && distance(q.p, p) < 12) frame = q.h
    const f = min(1, frame / 10)
    for (const k of sides) {
      const x = k * (2.39 + 5.1 * smooth(0, 1, g.door))
      if (g.area) {
        b.box(iron, x, 4.27 * f, 0, 4.79, 8.67 * f, 1.16)
        b.box(steel, x, 4.27 * f, 0.64, 4.33, 7.86 * f, 0.29)
        b.light(locked ? hot : mint, x - k * 2.02, 4.17 * f, 0.82, 0.16, 7.63 * f, 0.13)
        for (let j = 0; j < 4; j++) b.box(ink, x, (1.66 * j + 1.32) * f, 0.86, 3.78, 0.37, 0.18, 0, -k * 0.34)
      }
    }
    if (g.clear) {
      const light = plus(p, 0, 2.3)
      this.effects.halo(light, mint, 9, 0.32 + 0.12 * sin(t * 2))
      this.effects.line(plus(p, 0, 1.23), plus(p, 0, 32), mint, 3, 0.36, true)
    }
  }
  // Indoors no beam shows over the roofs, so once a guardian is down light runs along the floor to the open gate.
  private wayOut(g: Run, t: number) {
    if (!g.clear || g.area < Area.Halls || g.area > Area.Chamber) return
    const from = g.map.route(g.p.x, g.p.z).along,
      reach = min(46, g.map.length - from)
    for (let j = 0; j < 4; j++) {
      const n = (t * 9 + j * 11.5) % 46
      if (n > reach) continue
      const k = Math.sin((PI * n) / 46),
        head = plus(g.map.along(from + n), 0, 0.3)
      // The cable is lit already: these are whiter and stand off it, with a tail to show which way they go.
      this.effects.line(plus(g.map.along(from + max(0, n - 4)), 0, 0.2), head, mint, 0.7, 0.75 * k, true)
      this.effects.halo(head, 0xd8fff2, 1.5, 0.85 * k)
    }
  }
  /** How solid an enemy is drawn: 1, and less as its body bars the lens's view of the scavenger. */
  private barring(g: Run, e: Run['foes'][number]) {
    if (g.first || g.death || g.ending || this.spy) return 1
    const eye = this.camera.position,
      sight = this.seen.subVectors(g.chest, eye).multiplyScalar(0.72),
      l = sight.lengthSq()
    if (l < 1) return 1
    const k = clamp(((e.p.x - eye.x) * sight.x + (e.p.y - eye.y) * sight.y + (e.p.z - eye.z) * sight.z) / l),
      gap = Math.hypot(e.p.x - eye.x - sight.x * k, e.p.y - eye.y - sight.y * k, e.p.z - eye.z - sight.z * k)
    return smooth(e.size * 0.9, e.size * 1.35 + 0.35, gap)
  }
  private flashes: { p: V; c: number; r: number; life: number }[] = []
  // Everything that glows offers its light; the lighting keeps the nearest few.
  private lamps(g: Run, dt: number) {
    const L = this.light,
      eye = this.camera.position
    // One light at the muzzle, never two: it grows with the charge, jumps as the shot leaves and is gone, and it leaves
    // what the gun is pointed at in plain sight throughout.
    if (!g.death) {
      if (g.wind > 0) L.lamp(this.muzzle, 0xfff1c4, 6.5, 0.9 * charged(g))
      else if (g.recoil > 0.1) L.lamp(this.muzzle, yellow, 9, min(g.recoil, 1.1))
    }
    for (const l of g.stock) {
      const d = l.p.distanceToSquared(eye)
      if (d > 45 * 45) continue
      if (l.kind === 'Upgrade') L.lamp(plus(l.p, 0, 1.3), 0xffd468, 6.5, 0.85)
      else if (l.kind === 'Scrap' || l.kind === 'Cell') {
        if (d < 14 * 14) L.lamp(l.p, l.kind === 'Cell' ? mint : amber, 2.6, 0.6)
      } else if (l.kind === 'Alarm' || l.kind === 'Siege')
        L.lamp(
          plus(l.p, 0, 2.6),
          0xff6a3a,
          l.kind === 'Siege' ? 12 : 6,
          l.kind === 'Siege' ? 0.7 + 0.5 * sin(g.t * 9) : 0.6,
        )
      else L.lamp(plus(l.p, 0, 0.8), l.kind === 'Hack' ? 0x8bdcff : mint, 5.5, 0.7)
    }
    for (const s of g.projectiles) L.lamp(s.p, s.style === 'ice' ? ice : s.style === 'shard' ? 0xff84a6 : hot, 4.6, 0.9)
    for (const h of g.hazards) {
      if (h.kind === 'wall') continue
      const live = h.age > h.warn
      if (h.kind === 'blast') L.lamp(plus(h.from, 0, 1.2), hot, h.radius * (live ? 3.4 : 1.8), live ? 1.7 : 0.5)
      else if (live) L.lamp(plus(h.from, 0, 1), hot, 7, 1)
    }
    for (const e of g.foes) {
      if (e.life <= 0 || e.hidden) continue
      const charge = e.action !== 'none' && e.elapsed < e.windup ? e.elapsed / e.windup : 0
      const glow = max(charge, e.flash, e.boss ? 0.45 : 0)
      if (glow > 0.05)
        L.lamp(e.p, e.type === 'Pipe' ? ice : blend(0xff4f37, 0xffb855, charge), 3 + e.size * 2.6, glow * 1.1)
    }
    for (const r of g.rings)
      if (r.p.distanceToSquared(g.muzzle) > 1)
        L.lamp(plus(r.p, 0, 0.6), r.c, r.radius * 1.5, (r.life / r.duration) * 0.9)
    for (const s of g.beams) L.lamp(s.b, s.c, 3.4 + s.width * 22, (s.life / s.duration) * 0.75)
    for (const b of g.bursts)
      if (b.n >= 12 && this.flashes.length < 12)
        this.flashes.push({ p: b.p.clone(), c: b.c, r: 4 + b.force * 0.45, life: 1 })
    let keep = 0
    for (const f of this.flashes) {
      f.life -= dt * 3.4
      if (f.life <= 0) continue
      this.flashes[keep++] = f
      L.lamp(f.p, f.c, f.r, f.life * 0.95)
    }
    this.flashes.length = keep
    for (const d of g.fleet) if (d.pulse > 0.4 && d.type <= Bot.RapidGunner) L.lamp(d.p, yellow, 3.2, d.pulse * 0.7)
    if (g.clear && g.area && g.area < Area.Ship) L.lamp(plus(g.map.goal, 0, 3), mint, 15, 0.8)
    // The lamp left alight in the round room of the ring fort.
    const lit = flame(g.map)
    if (lit && lit.distanceToSquared(eye) < 20 * 20)
      L.lamp(lit, 0xffc070, 6, 0.95 + 0.06 * sin(this.clock * 9) * sin(this.clock * 5.3))
    if (g.area === Area.Ship) shipLamps(g, this.clock, (p, c, r, k) => L.lamp(p, c, r, k))
    if (g.area === Area.Moor) caveLamps(g.map, eye, (p, c, r, k) => L.lamp(p, c, r, k))
    L.settle(eye)
  }
  render(g: Run, dt: number) {
    this.clock += dt
    const t = this.clock,
      fx = this.effects,
      b = this.b
    if (finaleView(this, g, t)) return
    this.scenery(g)
    this.sky(g, dt)
    this.lens(g, t)
    this.space.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)
    this.stage.show(this.space)
    this.roof.show(this.space)
    this.actors.clear()
    this.sheer.clear()
    fx.clear()
    this.crew(g, t, dt)
    this.gate(g, t)
    this.wayOut(g, t)
    arenaEdge(g, b, fx, t, dt)
    siphon(g, b, fx, t)
    for (const l of g.stock) fx.supplies(g, l, t)
    for (const e of g.foes) {
      if (!within(e.p, g.p)) continue
      const pose = motion(e, t, g.map)
      const solid = this.barring(g, e),
        skin = solid < 1 ? this.ghost : this.skin
      this.sheer.wake = solid * 0.9
      skin.calm = 0.15 + 0.85 * smooth(1.5, 6, distance(e.p, this.camera.position) - e.size)
      const brush = skin.frame(e, pose)
      outdoor(brush, e, pose)
      if (g.area === Area.Island) islander(brush, e, pose)
      if (g.area >= Area.Halls) defenders(brush, e, pose)
      if (e.type === 'Shrike' || e.type === 'Claw' || e.type === 'Leech') raider(brush, e, pose)
      if (e.type === 'Traitor') this.traitor(e, t)
      else if (odds.has(e.type)) oddity(brush, e, pose)
      if (e.boss && g.area === Area.Chamber) finalists(brush, e, pose)
      if (e.boss && g.area === Area.Ship) core(brush, e, pose)
      dress(brush, e, pose)
      if (e.died && e.type === 'Bog')
        fx.mire(g, e.p, 7.4 * smooth(0.62, 0.86, e.died), 0.85 * (1 - smooth(0.93, 1, e.died)))
      if (!e.died) {
        aura(g, e, b, fx, t)
        fx.shade(g, e.p, e.size * 1.22)
        b.place(origin)
        fx.warning(g, e)
      }
    }
    for (const h of g.hazards) if (h.kind === 'wall') rackWall(b, h)
    if (g.area === Area.Chamber) assemblyMotion(g, b, fx, t)
    if (g.area === Area.Ship) shipMotion(g, b, fx, t)
    if (this.guide) fx.guide(g, this.guide, t)
    fx.sky(g, t)
    fx.fire(g, this.muzzle)
    this.lamps(g, dt)
    fx.particles(g, dt)
    this.debris.motion(g, g.first, fx.rain)
    this.debris.impacts(g)
    this.debris.update(g, dt, fx, this.wind)
    this.booms.update(g, dt, fx)
    this.actors.flush()
    this.sheer.flush()
    fx.finish()
    for (let i = 0; i < RIGS; i++) {
      const r = g.rigs[i]
      this.light.params.rigs.value[i].set(r?.x ?? 0, r?.z ?? 0, r ? DRAIN : 0, r ? front(r) : 0)
    }
    const stir = this.light.wader.value
    stir.set(g.p.x, g.p.z, stir.z + ((g.wet && g.grounded ? 1 : 0) - stir.z) * Math.min(1, dt * 4), 0)
    this.light.paint(this.renderer, g.p, t, g.map.ground(g.p.x, g.p.z), this.casters)
    if (this.fresh) this.post.warm(this.scene, this.camera)
    this.fresh = false
    this.post.render(this.scene, this.camera, g.area)
  }
}
