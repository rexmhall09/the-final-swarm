import { Area } from '../game/ids'
import * as T from 'three'
import { V, PI, abs, cos, hypot, max, min, seeded, sin, smooth, TAU } from '../game/math'
import { blend } from './paint'
import { type Pools } from './pools'
import { type Made, type Underfoot, material, underfoot } from '../world/underfoot'
import { type Run } from '../game/session'
import { type Effects } from './effects'

// What the scavenger's own shot and footsteps leave on the ground: soft dust, loose chips, spark streaks and a
// short glow, and in the wet drops, rings and a low spray in place of the dust (underfoot.ts says which). Every
// piece lives in one fixed pool that is reused, so a long fight allocates nothing, and nothing here is made by the
// fleet's shots: a big fleet adds no more than a small one.

const PUFF = 0 // soft dust or smoke, grows as it fades
const CHIP = 1 // a loose bit of stone, earth or wood that falls
const SPARK = 2 // a short bright streak
const GLOW = 3 // a brief soft light where the beam struck
const PING = 4 // a ring that opens on the thing that was hit
const DROP = 5 // a drop of water
const RIPPLE = 6 // a ring that opens flat on water
const SCORCH = 7 // soot where the beam struck, flat on the ground or facing the lens on a wall

interface Bit {
  on: boolean
  kind: number
  p: V
  v: V
  age: number
  life: number
  size: number
  c: number
  c2: number // the colour it ends in
  a: number // how strong it starts
  spin: number
}

type Stuff = 'body' | 'water' | Made

const flat = new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), -PI / 2)
const root = new V()

export class Debris {
  private bits: Bit[]
  private cursor = 0
  private seen = new WeakSet<object>()
  private rnd = seeded(41)
  private ground = true
  private wasDash = 0
  private step = 0
  private at = new V()
  private n = new V()
  private d = new V()
  private q = new V()
  private right = new V()
  private lift = new V()
  // Where the boots last stood, for what a jump kicks up behind it.
  private stood = new V()
  private under: Underfoot = { made: 'earth', wet: 0, water: 'none', y: 0 }
  private rain = 0
  /** Where the floor indoors is wet (light.ts). */
  plan?: Pools
  private cap: number
  constructor(touch: boolean) {
    this.cap = touch ? 56 : 104
    this.bits = Array.from({ length: this.cap }, () => ({
      on: false,
      kind: 0,
      p: new V(),
      v: new V(),
      age: 0,
      life: 1,
      size: 1,
      c: 0,
      c2: 0,
      a: 1,
      spin: 0,
    }))
  }
  clear() {
    for (const b of this.bits) b.on = false
    this.ground = true
    this.wasDash = 0
  }
  private put(
    kind: number,
    p: V,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    c: number,
    c2 = c,
    a = 1,
  ) {
    const b = this.bits[this.cursor]
    this.cursor = (this.cursor + 1) % this.cap
    b.on = true
    b.kind = kind
    b.p.copy(p)
    b.v.set(vx, vy, vz)
    b.age = 0
    b.life = life
    b.size = size
    b.c = c
    b.c2 = c2
    b.a = a
    b.spin = this.rnd() * TAU
  }
  private r(a = -1, b = 1) {
    return a + (b - a) * this.rnd()
  }
  // The soft dust of a boot, a landing or a dash: brown off earth, paler and thinner off laid stone and boards, none
  // off steel, and laid by the rain as the ground takes it up.
  private dust(g: Run, p: V, n: number, speed: number, size: number, alpha: number, up = 0.2) {
    const { made, wet } = this.under
    alpha *= (1 - wet) * (made === 'earth' ? 1 : made === 'stone' ? 0.6 : made === 'wood' ? 0.4 : 0)
    if (alpha < 0.03) return
    const c = made !== 'earth' ? 0xaeaaa0 : g.area === Area.Moor ? 0xa89c84 : 0xb3a78e
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * TAU
      const s = speed * (0.4 + 0.6 * this.rnd())
      this.put(
        PUFF,
        this.lift.copy(p).setY(p.y + up),
        cos(a) * s,
        0.25 + 0.5 * this.rnd(),
        sin(a) * s,
        0.55 + 0.3 * this.rnd(),
        size * 1.4 * (0.7 + 0.5 * this.rnd()),
        c,
        c,
        alpha,
      )
    }
  }
  // What a boot throws up where it is wet. Standing water gives drops and a ring, damp ground a few drops when it is
  // struck hard, and both a low spray that hangs no higher than the ankle. `force` is 0 for a walk to 1 for a hard
  // landing; (bx, bz) is the way it is thrown, for a dash.
  private splash(g: Run, p: V, force: number, bx = 0, bz = 0) {
    const { wet, water, y } = this.under
    if (wet < 0.05) return
    const standing = water !== 'none',
      at = this.lift.copy(p).setY(y + 0.03)
    const n = Math.floor(standing ? 2 + 6 * force : 4 * force * wet)
    for (let i = 0; i < n; i++) {
      const a = this.rnd() * TAU,
        s = (0.5 + 1.5 * force) * (0.5 + 0.5 * this.rnd()),
        vy = (1.1 + 1.5 * force) * (0.6 + 0.4 * this.rnd())
      // gone as it comes down again, so no drop is seen to pass into the ground
      this.put(
        DROP,
        at,
        cos(a) * s + bx * 2.4,
        vy,
        sin(a) * s + bz * 2.4,
        vy / 7,
        0.022 + 0.012 * this.rnd(),
        0xc6d8df,
        0xc6d8df,
        0.75,
      )
    }
    // The puddles outdoors open a ring of their own under each boot (light.ts).
    if (water === 'deep' || (standing && (g.area >= Area.Halls || this.rain <= 0)))
      this.put(RIPPLE, at, 0, 0, 0, 0.42, 0.5 + 0.7 * force, 0xb4cbd3, 0xb4cbd3, 0.38)
    if (force < 0.15 && !standing) return
    const mist = force > 0.45 ? 3 : force > 0.25 ? 2 : 1
    for (let i = 0; i < mist; i++) {
      const a = this.rnd() * TAU,
        s = 0.3 + 1.3 * force
      this.put(
        PUFF,
        at,
        cos(a) * s + bx * 2.2,
        0.12,
        sin(a) * s + bz * 2.2,
        0.3 + 0.14 * this.rnd(),
        0.26 + 0.3 * force,
        0xafbdc2,
        0xafbdc2,
        (0.12 + 0.1 * force) * wet,
      )
    }
  }
  // Watch the scavenger: a footfall, a landing, the start of a dash or a jump each throw up a little of whatever is
  // underfoot. `rain` is how hard it falls, 0 to 1.
  motion(g: Run, first: boolean, rain = 0) {
    const grounded = g.grounded
    const dash = g.dash
    const p = this.at.copy(g.p)
    this.rain = rain
    if (grounded && !this.ground && g.landing > 0.14) {
      const u = underfoot(g.map, p, rain, this.plan, this.under)
      this.dust(g, p, 3 + Math.floor(5 * g.landing), 1.4 + 2.4 * g.landing, 0.7 + 0.6 * g.landing, 0.3)
      this.splash(g, p, min(1, 0.3 + 0.7 * g.landing))
      // Even a swept steel floor gives up a breath of dust to a long fall.
      if (u.made === 'metal' && u.wet < 0.5 && g.landing > 0.6)
        for (let i = 0; i < 2; i++)
          this.put(PUFF, p, i ? 1.6 : -1.6, 0.15, this.r() * 1.2, 0.5, 0.6, 0x9aa2a4, 0x9aa2a4, 0.13)
    } else if (!grounded && this.ground && g.velocity.y > 2.5) {
      // from where the boots pushed off, not from the air they are in now
      p.copy(this.stood)
      underfoot(g.map, p, rain, this.plan, this.under)
      if (g.run > 0.4) this.dust(g, p, 2, 1.1, 0.6, 0.36)
      this.splash(g, p, 0.35)
    }
    if (dash > 0 && !this.wasDash && grounded) this.dashed(g, p, rain)
    this.wasDash = dash
    this.ground = grounded
    if (grounded) this.stood.copy(g.p)
    // each foot lands in turn: as the stride count passes a half turn. The puff stays small, thin and low, and
    // rises where the foot pushed off, so the boots are always seen through it.
    const s = Math.floor(g.stride / PI)
    if (s !== this.step) {
      this.step = s
      if (grounded && g.pose > 0.35 && !dash) {
        const run = g.run
        const side = s & 1 ? 1 : -1
        const l = hypot(g.velocity.x, g.velocity.z)
        const f = l > 0.1 ? -0.12 / l : 0
        this.right.set(cos(g.yaw), 0, sin(g.yaw))
        p.set(
          g.p.x + g.velocity.x * f + this.right.x * 0.12 * side,
          g.p.y,
          g.p.z + g.velocity.z * f + this.right.z * 0.12 * side,
        )
        if (first) p.addScaledVector(g.facing, 0.1)
        underfoot(g.map, p, rain, this.plan, this.under)
        this.dust(g, p, 1 + (run > 0.5 ? 1 : 0), 0.35 + 0.5 * run, 0.36 + 0.16 * run, 0.34 + 0.1 * run, 0.1)
        this.splash(g, p, 0.05 + 0.25 * run)
      }
    }
  }
  // The start of a dash throws everything back along the way it came.
  private dashed(g: Run, p: V, rain: number) {
    const { made, wet } = underfoot(g.map, p, rain, this.plan, this.under)
    const back = this.d.set(-g.dodgeDir.x, 0, -g.dodgeDir.z)
    const l = back.length()
    if (l > 0.1) back.multiplyScalar(1 / l)
    else back.set(-g.facing.x, 0, -g.facing.z)
    this.dust(g, p, 4, 2.2, 0.7, 0.32)
    if (made !== 'metal' && wet < 0.9)
      for (let i = 0; i < 2; i++)
        this.put(
          PUFF,
          p,
          back.x * 3,
          0.3,
          back.z * 3,
          0.55,
          0.7,
          0xb3a78e,
          0xb3a78e,
          0.4 * (1 - wet) * (made === 'earth' ? 1 : 0.5),
        )
    this.splash(g, p, 0.6, back.x, back.z)
    if (made !== 'metal' || wet > 0.3) return
    if (g.area === Area.Ship) {
      // The ship's floors are polished: a thin breath along them, and nothing struck from them.
      for (let i = 0; i < 2; i++)
        this.put(PUFF, p, back.x * (1.6 + i), 0.08, back.z * (1.6 + i), 0.4, 0.4, 0xb4bccb, 0xb4bccb, 0.12)
      return
    }
    // Hobnails on plate: a few sparks, no higher than the boot.
    const at = this.lift.copy(p).setY(p.y + 0.04)
    for (let i = 0; i < 4; i++) {
      const s = 2.2 + 2.4 * this.rnd(),
        out = this.r() * 1.1,
        vy = 0.5 + 0.7 * this.rnd()
      this.put(
        SPARK,
        at,
        back.x * s - back.z * out,
        vy,
        back.z * s + back.x * out,
        vy / 5,
        0.026,
        0xffe2a4,
        0xe0793a,
        0.75,
      )
    }
  }
  private stuff(g: Run, p: V): Stuff {
    const m = g.map
    for (const e of g.foes) {
      if (e.life <= 0 || e.hidden) continue
      const r = e.size * 1.25 + 0.45
      if (abs(e.p.x - p.x) < r && abs(e.p.z - p.z) < r && abs(e.p.y - p.y) < r + e.height) {
        if (hypot(e.p.x - p.x, e.p.y - p.y, e.p.z - p.z) < r) return 'body'
      }
    }
    const y = m.ground(p.x, p.z)
    if (g.area >= Area.Halls) return 'metal'
    const level = m.water(p.x, p.z)
    if (p.y < max(y, level) + 0.32) return level > y + 0.02 ? 'water' : 'earth'
    return material(m, p)
  }
  // What the scavenger's own beams strike, once each, the first time they are seen.
  impacts(g: Run) {
    for (const s of g.beams) {
      if (this.seen.has(s)) continue
      this.seen.add(s)
      if (s.a.distanceToSquared(g.muzzle) > 1 || s.duration >= 0.12 || s.life < s.duration * 0.3) continue
      const p = s.b
      if (p.distanceToSquared(g.muzzle) > 62 * 62) continue
      const what = this.stuff(g, p)
      const into = this.d.subVectors(p, s.a).normalize()
      const n = this.n
      if (what === 'body') n.copy(into).negate()
      else if (what === 'earth' || what === 'water') {
        const m = g.map
        n.set(
          m.ground(p.x - 0.4, p.z) - m.ground(p.x + 0.4, p.z),
          0.8,
          m.ground(p.x, p.z - 0.4) - m.ground(p.x, p.z + 0.4),
        ).normalize()
      } else n.set(-into.x, 0.25, -into.z).normalize()
      // pushed a little off the surface, so what is thrown is never inside it
      this.q.copy(p).addScaledVector(n, 0.06)
      const q = this.q
      const hot = s.c
      if (what === 'body') {
        for (let i = 0; i < 4; i++)
          this.put(
            SPARK,
            q,
            n.x * 5 + this.r() * 3,
            n.y * 5 + this.r() * 3 + 1,
            n.z * 5 + this.r() * 3,
            0.17 + 0.1 * this.rnd(),
            0.05,
            0xfff1b8,
            blend(hot, 0xff9a40, 0.6),
          )
        this.put(PING, q, 0, 0, 0, 0.17, 0.95, blend(hot, 0xffffff, 0.35))
      } else if (what === 'metal') {
        for (let i = 0; i < 6; i++)
          this.put(
            SPARK,
            q,
            n.x * 6 + this.r() * 4.5,
            n.y * 6 + this.r() * 4.5 + 1.2,
            n.z * 6 + this.r() * 4.5,
            0.2 + 0.2 * this.rnd(),
            0.05,
            0xfff4c4,
            0xff8a3a,
          )
        this.put(GLOW, q, 0, 0, 0, 0.13, 0.95, 0xffefb0)
        this.put(PUFF, q, n.x * 0.5, 0.5, n.z * 0.5, 0.45, 0.34, 0x5c5f60, 0x5c5f60, 0.2)
      } else if (what === 'water') {
        for (let i = 0; i < 6; i++)
          this.put(DROP, q, this.r() * 1.4, 2.6 + 2.2 * this.rnd(), this.r() * 1.4, 0.5, 0.05, 0xe4f4ff)
        this.put(PUFF, q, 0, 0.5, 0, 0.45, 0.6, 0xdcecef, 0xdcecef, 0.3)
        this.put(RIPPLE, q, 0, 0, 0, 0.35, 1.5, 0xcfe6ee)
      } else {
        const stone = what === 'stone'
        const dust = stone ? 0xe0ded4 : what === 'wood' ? 0xa09684 : 0xe2d8bc
        this.put(PUFF, q, n.x * 0.9, 0.55, n.z * 0.9, 0.6, stone ? 1.2 : 1.4, dust, dust, stone ? 0.6 : 0.65)
        const bits = what === 'wood' ? 3 : 4
        const chip = stone ? 0x8b8d89 : what === 'wood' ? 0x86694a : 0x5f4b37
        for (let i = 0; i < bits; i++)
          this.put(
            CHIP,
            q,
            n.x * 2.2 + this.r() * 1.8,
            n.y * 2.2 + 1.6 + 2 * this.rnd(),
            n.z * 2.2 + this.r() * 1.8,
            0.5 + 0.25 * this.rnd(),
            0.06 + 0.06 * this.rnd(),
            chip,
          )
        for (let i = 0; i < (stone ? 3 : 2); i++)
          this.put(
            SPARK,
            q,
            n.x * 4 + this.r() * 3,
            n.y * 4 + this.r() * 3 + 1,
            n.z * 4 + this.r() * 3,
            0.16 + 0.1 * this.rnd(),
            0.04,
            0xffe9a0,
            0xff9640,
          )
        this.put(GLOW, q, 0, 0, 0, 0.2, 0.7, 0xffe2a0)
        this.put(SCORCH, q, n.x, n.y, n.z, 1.3, stone ? 0.5 : 0.75, 0x14100c, 0x14100c, what === 'earth' ? 0.5 : 0.36)
      }
    }
  }
  // Move and draw everything alive. `dt` is 0 when the game is paused; `air` is how hard it blows (weather.ts).
  update(g: Run, dt: number, fx: Effects, air = 1) {
    const b = fx.brush
    b.place(root)
    const cam = fx.camera.quaternion
    const q = this.q
    const wind = 0.4 * air
    for (const bit of this.bits) {
      if (!bit.on) continue
      bit.age += dt
      if (bit.age >= bit.life) {
        bit.on = false
        continue
      }
      const u = bit.age / bit.life
      const { p, v } = bit
      if (bit.kind === PUFF) {
        v.multiplyScalar(max(0, 1 - 2.2 * dt))
        v.y += 0.1 * dt
        p.addScaledVector(v, dt)
        p.x += wind * dt * u
        const grow = bit.size * (1 + 1.5 * u)
        const fade = smooth(0, 0.12, u) * (1 - smooth(0.25, 1, u))
        // Its foot is on the ground and fades before it, so the ground never cuts it off in a line.
        q.copy(p).y += grow * 0.24
        fx.mist.put(q, cam, bit.spin > PI ? grow : -grow, grow * 0.78, bit.c, bit.a * fade, 6)
      } else if (bit.kind === CHIP) {
        v.y -= 15 * dt
        p.addScaledVector(v, dt)
        const floor = g.map.ground(p.x, p.z) + bit.size * 0.4
        if (p.y < floor) {
          p.y = floor
          v.x *= 0.45
          v.z *= 0.45
          v.y = abs(v.y) * 0.28
        }
        const s = bit.size * (1 - smooth(0.6, 1, u))
        b.part('ico', bit.c, p.x, p.y, p.z, s, s * 0.8, s * 1.15, bit.spin + bit.age * 9, bit.age * 7, bit.spin)
      } else if (bit.kind === SPARK || bit.kind === DROP) {
        v.y -= (bit.kind === DROP ? 14 : 10) * dt
        p.addScaledVector(v, dt)
        q.copy(p).addScaledVector(v, -0.035)
        const c = bit.kind === DROP ? bit.c : blend(bit.c, bit.c2, smooth(0, 0.8, u))
        fx.line(p, q, c, bit.size * (1 - 0.6 * u), 0.85 * bit.a * (1 - u * u))
      } else if (bit.kind === GLOW) {
        fx.halo(p, bit.c, bit.size * (0.8 + 0.5 * u), 0.5 * (1 - u) * (1 - u))
      } else if (bit.kind === SCORCH) {
        // soot: flat on the ground, or turned to the lens on a wall; it fades slowly
        const on = bit.v.y > 0.7
        fx.mist.put(
          p,
          on ? flat : cam,
          bit.size,
          bit.size * (on ? 1 : 0.8),
          bit.c,
          bit.a * smooth(0, 0.05, u) * (1 - u) * (1 - u),
        )
      } else {
        // a ring that opens on the thing that was hit, or flat on the water
        const r = bit.size * (0.3 + 0.9 * smooth(0, 1, u))
        fx.flare.put(p, bit.kind === RIPPLE ? flat : cam, r, r, bit.c, 0.6 * bit.a * (1 - u), 1)
      }
    }
  }
}
