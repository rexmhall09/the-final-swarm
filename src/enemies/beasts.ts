import { V, PI, abs, arc, atan2, clamp, cos, max, min, mix, plus, seeded, sin, smooth } from '../game/math'
import { ARRIVAL } from '../game/ordnance'
import { cushion } from '../world/ruins'
import { type Enemy, warning, release } from '../game/session'
import type { Kind, Landscape } from '../ui/map'
import { sized, strains } from '../game/strains'
import { Brush, hot, ink, iron, rust, steel, bone, blend, sides } from '../render/paint'
import type { Draw } from '../game/rig'
import { Rig, bend, bump, leg, pace, snap, step } from './beastKit'
import { bog } from './beastBog'
import { hunter } from './beastHunter'
import { crawler } from './beastCrawler'
import { golem } from './beastGolem'
import { wallCrawler } from './beastWall'
import { recall } from './cyborgs'

const shell = 0x7d3a48,
  hide = 0x3b2a37,
  tendon = 0xc4573f,
  peat = 0x4d4138,
  loam = 0x33292a,
  moss = 0x7f8644,
  straw = 0xb3a45c,
  gum = 0x93402f,
  slate = 0x5a677a,
  dusk = 0x3c4558,
  plume = 0x2c3349,
  covert = 0xb04a3b,
  wattle = 0xa06058,
  ochre = 0xc28a36
// All art faces local -Z. Limbs use the same wind-up and contact times as the simulation.
export interface Motion {
  t: number
  walk: number
  coil: number
  act: number
  swing: number
  charge: number
  pop: number
  lamp: number
  // What the body is doing between frames, in its own frame: metres a second forward,
  // to its right and upward, and radians a second of turn.
  speed: number
  slide: number
  rise: number
  turn: number
  // A weight on a spring trailing the body, for tails, reeds and aerials.
  lagX: number
  lagY: number
  lagZ: number
  hurt: number
  dead: number
  // The lie of the ground under it: nose up, right side up, and how far it settles into a slope.
  pitch: number
  roll: number
  sink: number
  // How far up or down its head and gun turn to face the scavenger.
  gaze: number
}
interface Trace {
  pitch: number
  roll: number
  t: number
  p: V
  yaw: number
  v: V
  turn: number
  lag: V
  drift: V
}
const traces = new WeakMap<Enemy, Trace>()
// What goes on its belly or on many legs lies along a slope; what stands on two stays upright and settles
// into it, so the lower foot is never in the air.
const upright = new Set<Kind>(['Soldier', 'Guard', 'Golem', 'Remnant', 'Stone', 'Snapper', 'Jammer', 'Double'])
const still = new Set<Kind>(['Sea', 'Mast', 'Halls', 'Core', 'Pipe', 'Bog'])
const steepest = 0.5
function lie(e: Enemy, map: Landscape | undefined): [number, number] {
  if (!map || e.flying || still.has(e.type)) return [0, 0]
  const r = max(0.8, e.size),
    c = cos(e.yaw) * r,
    s = sin(e.yaw) * r,
    at = (x: number, z: number) => map.ground(e.p.x + x, e.p.z + z),
    here = at(0, 0)
  // Up on something, or in mid-leap, the ground below says nothing.
  if (abs(e.p.y - e.height - here) > 0.35) return [0, 0]
  // One side of a drop or a wall is not a slope: the gentler half of each axis is the one it lies on.
  const slope = (a: number, b: number) => {
    const u = a - here,
      d = here - b
    return u * d <= 0 ? (u + d) / 2 : abs(u) < abs(d) ? u : d
  }
  const f = slope(at(s, -c), at(-s, c)) / r,
    k = slope(at(c, s), at(-c, -s)) / r
  const pitch = clamp(Math.atan(f), -steepest, steepest)
  return [pitch, clamp(Math.atan(k * cos(pitch)), -steepest, steepest)]
}
export function motion(e: Enemy, t: number, map?: Landscape): Motion {
  // The wind-up is under way from its first frame: at elapsed 0 it is not yet the release.
  const coil = e.action !== 'none' && e.elapsed < e.windup ? max(1e-4, warning(e)) : 0,
    act = release(e),
    swing = sin(PI * act)
  const charge = coil > 0 ? smooth(0.07, 1, coil) : swing * 0.4
  let s = traces.get(e)
  const [pitch, roll] = e.died ? [s?.pitch ?? 0, s?.roll ?? 0] : lie(e, map)
  if (!s)
    traces.set(
      e,
      (s = { t, p: e.p.clone(), yaw: e.yaw, v: new V(), turn: 0, lag: e.p.clone(), drift: new V(), pitch, roll }),
    )
  const dt = t - s.t
  if (dt < 0 || dt > 0.25) {
    s.p.copy(e.p)
    s.lag.copy(e.p)
    s.v.setScalar(0)
    s.drift.setScalar(0)
    s.turn = 0
    s.yaw = e.yaw
    s.pitch = pitch
    s.roll = roll
  } else if (dt > 1e-4) {
    const k = clamp(dt * 9)
    s.v.x = mix(s.v.x, (e.p.x - s.p.x) / dt, k)
    s.v.y = mix(s.v.y, (e.p.y - s.p.y) / dt, k)
    s.v.z = mix(s.v.z, (e.p.z - s.p.z) / dt, k)
    s.pitch = mix(s.pitch, pitch, k)
    s.roll = mix(s.roll, roll, k)
    s.turn = mix(s.turn, arc(s.yaw, e.yaw) / dt, k)
    const n = dt > 1 / 45 ? 3 : 1,
      h = dt / n
    for (let i = 0; i < n; i++) {
      s.drift.x += ((e.p.x - s.lag.x) * 70 - s.drift.x * 9) * h
      s.drift.y += ((e.p.y - s.lag.y) * 70 - s.drift.y * 9) * h
      s.drift.z += ((e.p.z - s.lag.z) * 70 - s.drift.z * 9) * h
      s.lag.addScaledVector(s.drift, h)
    }
    if (s.lag.distanceTo(e.p) > 1.6) s.lag.sub(e.p).setLength(1.6).add(e.p)
    s.p.copy(e.p)
    s.yaw = e.yaw
  }
  s.t = t
  const c = cos(e.yaw),
    n = sin(e.yaw),
    dx = s.lag.x - e.p.x,
    dz = s.lag.z - e.p.z
  return {
    t: t + e.seed,
    walk: sin(e.stride) * e.move,
    coil,
    act,
    swing,
    charge,
    pop: e.flash,
    lamp: blend(hot, 0xffea9b, charge),
    speed: s.v.x * n - s.v.z * c,
    slide: s.v.x * c + s.v.z * n,
    rise: s.v.y,
    turn: s.turn,
    lagX: dx * c + dz * n,
    lagY: s.lag.y - e.p.y,
    lagZ: dz * c - dx * n,
    gaze: e.stun > 0 || e.hidden ? 0 : clamp(e.look, -0.75, 0.95) * (1 - clamp(e.died * 3)),
    hurt: e.hurt,
    dead: clamp(e.died),
    pitch: upright.has(e.type) ? 0 : s.pitch,
    roll: upright.has(e.type) ? 0 : s.roll,
    sink: upright.has(e.type) ? (abs(s.pitch) * 0.2 + abs(s.roll) * 0.6) * e.size * 0.8 : 0,
  }
}

// These pose their own deaths; every other kind topples, sinks and shrinks.
const own = new Set<Kind>([
  'Hunter',
  'Crawler',
  'Peat',
  'Wall',
  'Nester',
  'Harvester',
  'Bog',
  'Sea',
  'Golem',
  'Dweller',
  'Wraith',
  'Mast',
  'Soldier',
  'Guard',
  'Remnant',
  'Listener',
  'Stone',
  'Snapper',
  'Jammer',
  'Crate',
  'Double',
  'Traitor',
])
export class Skin {
  brush: Rig
  private hit = 0
  private decay = 0
  private heat = 0
  // A stronger kind (strains.ts) is washed in its own colour, lamps and all.
  private coat = 0
  private depth = 0
  /** How much of a hit's flash is shown: less close to the lens, where a pale body would fill the screen. */
  calm = 1
  constructor(draw: Draw) {
    this.brush = new Rig((form, m, c, glow) => {
      if (this.coat) c = blend(c, this.coat, glow ? 0.75 : this.depth)
      if (this.hit > 0.02) c = blend(c, 0xffedbf, this.hit)
      if (this.decay > 0.01) c = blend(c, 0x101621, this.decay * 0.92)
      if (this.heat > 0.01) c = blend(c, 0xff8a4a, this.heat * 0.8)
      // Only the first instant of a hit glows, so a body under steady fire keeps its shape and its tells.
      draw(form, m, c, glow || this.hit > 0.55)
    })
  }
  frame(e: Enemy, m: Motion) {
    const b = this.brush
    // A guardian is struck many times a second: its flash is a glint, not a strobe.
    this.hit = e.hurt ** 2 * (e.boss ? 0.45 : 0.68) * this.calm
    const stun = e.stun > 0,
      jitter = stun ? 0.095 * sin(67 * m.t) : 0
    // Arriving: up out of the ground, or down from above, still hot, and full size only once it is here.
    const left = clamp((e.arriving ?? 0) / ARRIVAL),
      came = 1 - left * left,
      grown = left ? mix(e.flying ? 0.3 : 0.75, 1, came) : 1,
      off = e.flying ? 8 * left * left : -(e.height + e.size) * (1 - came)
    this.heat = left
    const big = sized(e)
    this.coat = e.strain && !(e.strain === 'armoured' && !e.shell) ? strains[e.strain].tint : 0
    this.depth = e.strain === 'armoured' ? 0.3 : 0.36
    if (own.has(e.type)) {
      this.decay = e.type === 'Bog' ? smooth(0.5, 0.95, m.dead) * 0.5 : smooth(0.15, 1, m.dead) * 0.72
      // Cyborgs and the Remnant lie where they fell, then the last of them shrinks into the ground.
      const lies = e.type === 'Soldier' || e.type === 'Guard' || e.type === 'Remnant'
      const s = (1 - (lies ? smooth(0.84, 1, m.dead) : 0) * 0.92) * grown * big
      const shake = e.type === 'Soldier' || e.type === 'Guard' ? 0.3 : 1
      // Its middle stands off the ground square to the slope, not straight up.
      const up = cos(m.pitch) * cos(m.roll),
        ahead = -sin(m.pitch) * cos(m.roll) * e.height,
        aside = -sin(m.roll) * e.height
      b.place(
        plus(
          e.p,
          jitter * shake * (e.boss ? 0.35 : 1) + sin(e.yaw) * ahead + cos(e.yaw) * aside,
          (e.flying ? 0.145 * sin(m.t * 3.1) : 0) - e.height * (1 - s) - e.height * (1 - up) - m.sink + off,
          -cos(e.yaw) * ahead + sin(e.yaw) * aside,
        ),
        e.yaw,
        m.pitch,
        m.roll + jitter * shake * (e.boss ? 0.2 : 1),
        s,
      )
      return b
    }
    this.decay = clamp(e.died)
    const down = this.decay
    const scale = (1 - smooth(0.46, 1, down) * 0.93) * grown
    // A flyer comes down no lower than its body clears the ground under it.
    const drop = e.height * down * 0.77,
      fall = e.flying && e.floor !== undefined ? min(drop, max(0, e.p.y - e.floor - e.size * scale)) : drop
    const p = plus(e.p, jitter, (e.flying ? 0.145 * sin(m.t * 3.1) : 0) + e.hurt * 0.05 - fall + off, 0)
    const roll = (e.mobile ? -0.075 * m.walk : 0) + jitter + down * (e.boss ? 0.28 : 1.67)
    b.place(p, e.type === 'Halls' ? PI : e.yaw, m.pop * 0.084 + e.hurt * 0.096 + down * 0.48, roll, scale)
    return b
  }
}

// Peat stalker: a tussock with a mouth as wide as itself, two digging arms and reeds on its back.
function stalker(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, lamp, hurt, dead } = m
  const ground = -0.98
  const reeds = (y: number, z: number, n: number) => {
    for (let j = 0; j < n; j++) {
      const x = (j - (n - 1) / 2) * 0.3,
        back = z + cos(j * 2.4) * 0.3
      b.rod(
        j % 2 ? straw : moss,
        x,
        y - abs(x) * abs(x) * 0.9,
        back,
        x * 1.5 + m.lagX * 0.6 + sin(t * 1.7 + j) * 0.05,
        y + 0.75 + 0.25 * sin(j * 5.1),
        back + 0.28 + m.lagZ * 0.5,
        0.11,
        false,
        'cone',
      )
    }
  }
  if (e.hidden) {
    // Hidden, it is a cushion of heather drawn by the same hand as the real ones on the moor (ruins.ts), its
    // colour, bloom, dead stems and size set by its own number, so no two lie alike. (Never gorse: a gorse bush
    // costs more parts than a field of these can afford.) No eyes, mouth or arms show. The tells are slow: a
    // breath that lifts the crown every seven seconds or so, and a shiver now and then.
    const n = e.uid,
      breath = sin(t * 0.9 + e.seed),
      twitch = bump((t * 0.11 + e.seed) % 1, 0, 0.035)
    b.push(0, ground, 0, twitch * 0.05, 0, twitch * 0.03, 1, 1 + breath * 0.03 + twitch * 0.04, 1)
    cushion(
      b,
      1.85 + (n % 4) * 0.15,
      0.62 + (n % 3) * 0.08,
      1.85 + ((n + 1) % 4) * 0.15,
      n * 3 + 1 + (n % 2),
      true,
      () => 0.02,
      seeded(n * 113 + 7),
    )
    b.pop()
    return
  }
  const lunge = e.action === 'lunge',
    bite = e.action === 'bite'
  const w = lunge || bite ? smooth(0, 1, coil) : 0
  const fly = lunge && act > 0 ? bump(act, 0, 0.82) : 0,
    land = lunge ? smooth(0.68, 0.8, act) * (1 - smooth(0.82, 1, act)) : 0,
    chomp = bite ? snap(act * 3.2) * (1 - smooth(0.45, 1, act)) : 0
  const open = lunge
    ? coil > 0
      ? w * 0.4
      : 1 - smooth(0.6, 0.78, act)
    : bite
      ? coil > 0
        ? w
        : 1 - smooth(0, 0.22, act)
      : 0.07 + 0.05 * sin(t * 1.7) + dead
  const ph = e.stride * pace(0.5),
    bob = abs(sin(ph)) * 0.09 * e.move + sin(t * 1.5) * 0.02
  const sink = smooth(0.08, 1, dead)
  b.push(0, -sink * 1.75, 0, 0, 0, 0, 1 + sink * 0.3, 1 - sink * 0.55, 1 + sink * 0.3)
  b.push(
    0,
    bob - w * 0.3 + fly * 0.1 - land * 0.22 - hurt * 0.07,
    w * 0.22 - chomp * 0.5,
    0,
    (lunge ? -w * 0.12 + fly * 0.4 - land * 0.3 : -w * 0.1 + chomp * 0.12) + hurt * 0.14,
    sin(ph) * 0.07 * e.move,
    1 + w * 0.1 - fly * 0.1,
    1 - w * 0.2 + fly * 0.06 - land * 0.15,
    1 + fly * 0.22,
  )
  // a hunched body of peat, fullest at the shoulders, under a hummock of moss with tussocks on it
  b.aim('limb', peat, 0, -0.25, 0.3, 0, 0.3, 1, 0, -1, 0, 1.8, 2.1, 1.4)
  b.part('dome', moss, 0, 0.12, 0.44, 1.52, 0.8, 1.5, 0, 0, -0.1)
  for (const k of sides) b.part('dome', k > 0 ? straw : moss, k * 0.42, 0.38, 0.2 + k * 0.25, 0.62, 0.36, 0.58, k)
  // shoulder humps over the digging arms
  for (const k of sides) b.part('orb', peat, k * 0.72, 0.0, -0.2, 0.78, 0.82, 0.86)
  reeds(0.45, 0.4, 5)
  if (open > 0.12) b.part('orb', lamp, 0, -0.2, -0.3, 0.95, 0.12 + open * 0.55, 0.7, 0, 0, 0, true)
  const fang = (x: number, up: number) => {
    const z = -1.12 + abs(x) * 0.55,
      big = abs(x) > 0.4 ? 1.5 : 1
    b.aim('spike', bone, x, up * 0.17 * big, z, 0, up, 0, 0, 0, -1, 0.17 * big, 0.34 * big, 0.17 * big)
  }
  b.push(0, -0.15, -0.1, 0, open * 0.55)
  b.part('dome', hide, 0, 0.12, -0.62, 1.52, 0.62, 1.32)
  for (const k of sides) {
    b.part('orb', peat, k * 0.46, 0.42, -0.6, 0.32)
    b.part('orb', lamp, k * 0.46, 0.45, -0.73, 0.14, 0.14, 0.14, 0, 0, 0, true)
    fang(k * 0.2, -1)
    fang(k * 0.54, -1)
  }
  b.pop()
  b.push(0, -0.2, -0.1, 0, -open * 0.78)
  b.part('dome', loam, 0, -0.2, -0.6, 1.42, 0.5, 1.26, 0, PI)
  b.part('orb', gum, 0, -0.02, -0.55, 1.1, 0.18, 1)
  for (const k of sides) {
    fang(k * 0.22, 1)
    fang(k * 0.56, 1)
  }
  b.pop()
  const shoulders = [b.out(-0.8, 0, -0.15), b.out(0.8, 0, -0.15)],
    hips = [b.out(-0.55, -0.45, 0.75), b.out(0.55, -0.45, 0.75)]
  b.pop()
  for (const k of sides) {
    const i = k < 0 ? 0 : 1,
      sh = shoulders[i],
      s = step(ph + i * PI, 0.5, 0.32, e.move)
    // Hands knuckle-walk, draw back before a lunge and reach ahead through it.
    let hx = k * 1.08,
      hy = ground + 0.14 + s.y,
      hz = -0.75 + s.z
    if (lunge) {
      hx = mix(mix(hx, k * 1.3, w), k * 0.8, fly)
      hy = mix(mix(hy, 0.3, w), 0.25, fly)
      hz = mix(mix(hz, 0.35, w), -1.75, fly)
    } else if (bite) {
      hy += w * 0.5 - chomp * 0.2
      hx += w * 0.3
      hz -= chomp * 0.5
    }
    hy -= land * 0.2
    // an upper arm of peat and a forearm, fullest at the hand, of the black stuff underneath
    const el = bend(sh.x, sh.y, sh.z, hx, hy, hz, 0.8, 0.85, k, 0.5, 0.9).clone()
    b.rod(peat, sh.x, sh.y, sh.z, el.x, el.y, el.z, 0.5, false, 'limb')
    b.part('orb', moss, el.x, el.y + 0.05, el.z, 0.34)
    b.rod(hide, hx, hy, hz, el.x, el.y, el.z, 0.58, false, 'limb')
    b.part('block', peat, hx, hy, hz, 0.5, 0.36, 0.48)
    for (let j = -1; j <= 1; j++)
      b.claw(bone, hx + j * 0.17, hy - 0.04, hz - 0.18, j * 0.3 * k, -0.45, -1, 0, -1, 0, 0.44, 0.14)
    const f = step(ph + (1 - i) * PI, 0.5, 0.22, e.move),
      hip = hips[i]
    const fx = k * 0.72,
      fy = ground + f.y + fly * 0.4,
      fz = 0.98 + f.z + fly * 0.4,
      kn = bend(hip.x, hip.y, hip.z, fx, fy, fz, 0.42, 0.46, k * 0.4, 0.3, -1)
    b.rod(loam, hip.x, hip.y, hip.z, kn.x, kn.y, kn.z, 0.46, false, 'limb')
    b.rod(peat, kn.x, kn.y, kn.z, fx, fy, fz, 0.3, false, 'taper')
    b.part('dome', loam, k * 0.72, ground + 0.08 + f.y + fly * 0.4, 0.9 + f.z + fly * 0.4, 0.44, 0.22, 0.62)
  }
  b.pop()
}

// Cliff nester: a bare-necked carrion bird with slab feathers, a hooked beak and a jet strapped to its back.
function nester(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, lamp, hurt, dead } = m
  const dive = e.action === 'dive',
    stun = e.stun > 0 && !dead ? 1 : 0
  const rear = dive && coil > 0 ? smooth(0, 0.8, coil) : 0,
    stoop = dive && act > 0 ? smooth(0, 0.15, act) * (1 - smooth(0.6, 0.85, act)) : 0,
    grab = dive && act > 0 ? smooth(0.5, 0.8, act) : 0
  const beat = t * (e.alert ? 6.6 : 3.2),
    amp = (e.alert ? (e.special > 0 ? 0.75 : 0.55) : 0.3) * (1 - stoop) * (1 - rear * 0.5) * (1 - dead)
  const flap = sin(beat),
    tip = sin(beat - 0.9),
    fold = max(stoop, smooth(0.1, 0.5, dead)),
    cry = max(rear, grab)
  b.push(
    0,
    -flap * amp * 0.24 -
      dead * dead * min(4, max(0, e.p.y - (e.floor ?? e.p.y - e.height) - 1.4)) -
      stun * (0.4 + 0.2 * sin(t * 3)),
    rear * 0.3,
    dead * 7,
    rear * 0.75 - stoop * 0.9 + grab * 0.5 + clamp(m.rise * 0.04, -0.3, 0.3) + hurt * 0.3 - dead,
    clamp(-m.turn * 0.1 - m.slide * 0.03, -0.5, 0.5) + dead * 1.5 + stun * sin(t * 4.3) * 0.45,
    1 - smooth(0.72, 1, dead) * 0.86,
  )
  // a heavy carrion body, a keel of a breast under it, and a ruff of dark feathers round the bare neck
  b.aim('limb', plume, 0, -0.08, 0.25, 0, 0.08, 1, 0, -1, 0, 1.25, 2.1, 1.05)
  b.part('orb', dusk, 0, -0.32, -0.25, 0.9, 0.7, 1, 0, 0, 0.3)
  b.part('dome', covert, 0, 0.12, -0.52, 0.98, 0.5, 0.8, 0, 0, -1.15)
  for (let j = 0; j < 6; j++) {
    const a = -PI * 0.85 + (j / 5) * PI * 1.7
    b.aim(
      'spike',
      j % 2 ? plume : dusk,
      sin(a) * 0.4,
      0.2 + cos(a) * 0.3,
      -0.62,
      sin(a),
      cos(a),
      0.4,
      0,
      0,
      -1,
      0.3,
      0.6,
      0.12,
    )
  }
  const hy = 0.36 + rear * 0.25 - stoop * 0.22,
    hz = -1.22 + rear * 0.35
  b.limb(wattle, 0, 0.12, -0.6, 0, hy, hz, 0.36)
  b.push(
    0,
    hy,
    hz,
    clamp(m.turn * 0.08, -0.5, 0.5),
    -rear * 0.7 + stoop * 0.5 + sin(t * 1.3) * 0.05 + m.gaze * 0.8 * (1 - stoop),
  )
  b.part('orb', bone, 0, 0, 0, 0.5, 0.46, 0.6)
  b.claw(ochre, 0, 0.03, -0.2, 0, 0, -1, 0, -1, 0, 0.78, 0.3, 0.3)
  b.part('cone', bone, 0, -0.14 - cry * 0.08, -0.44, 0.2, 0.5, 0.2, 0, 0, -PI / 2 - cry * 0.6)
  for (let j = -1; j <= 1; j++) b.aim('spike', covert, j * 0.14, 0.2, 0.14, j * 0.3, 0.55, 1, 0, 1, 0, 0.11, 0.6, 0.3)
  b.part('ring', steel, -0.21, 0.06, -0.19, 0.24, 0.24, 0.4, -0.9)
  for (const k of sides) {
    const eye = k < 0 ? 0.16 : 0.12
    b.part('orb', lamp, k * 0.21, 0.06, -0.19, eye, eye, eye, 0, 0, 0, true)
  }
  b.pop()
  for (const k of sides) {
    const a1 = 0.25 + flap * amp + rear * 0.75 - fold * 0.5,
      s1 = fold * 0.9,
      a2 = a1 - 0.35 + tip * amp * 0.9 - rear * 0.2 - fold * 0.2,
      s2 = 0.15 + fold * 1.3
    const sx = k * 0.42,
      sy = 0.28,
      sz = -0.05
    const ex = sx + k * 1.05 * cos(a1) * cos(s1),
      ey = sy + 1.05 * sin(a1),
      ez = sz + 1.05 * cos(a1) * sin(s1)
    const wx = ex + k * 1.5 * cos(a2) * cos(s2),
      wy = ey + 1.5 * sin(a2),
      wz = ez + 1.5 * cos(a2) * sin(s2)
    b.limb(hide, sx, sy, sz, ex, ey, ez, 0.27, covert)
    b.rod(plume, ex, ey, ez, wx, wy, wz, 0.2, false, 'taper')
    b.part('dome', covert, ex, ey + 0.03, ez + 0.1, 0.62, 0.22, 0.72, 0, k * a1)
    const feather = (f: number, x: number, y: number, z: number, dx: number, dz: number, len: number, c: number) =>
      b.aim(
        'spike',
        c,
        x + dx * len * 0.5,
        y - 0.03,
        z + dz * len * 0.5,
        dx,
        -0.06 - f * 0.05,
        dz,
        0,
        1,
        0,
        0.95,
        len,
        0.09,
      )
    // The covering feathers: one broad vane down each length of the wing, so the long ones grow out of it.
    const vane = (
      x: number,
      y: number,
      z: number,
      u: number,
      v: number,
      w: number,
      turn: number,
      chord: number,
      c: number,
    ) =>
      b.aim(
        'block',
        c,
        (x + u) / 2 - k * sin(turn) * chord * 0.42,
        (y + v) / 2 - 0.02,
        (z + w) / 2 + cos(turn) * chord * 0.42,
        u - x,
        v - y,
        w - z,
        0,
        1,
        0,
        chord,
        Math.hypot(u - x, v - y, w - z) * 1.12,
        0.12,
      )
    vane(sx, sy, sz, ex, ey, ez, s1, 0.85, dusk)
    vane(ex, ey, ez, wx, wy, wz, s2, 0.72, plume)
    for (let j = 0; j < 3; j++) {
      const f = 0.12 + j * 0.38
      feather(f, mix(sx, ex, f), mix(sy, ey, f), mix(sz, ez, f) + 0.35, k * 0.1, 1, 1.05, j % 2 ? plume : dusk)
    }
    for (let j = 0; j < 4; j++) {
      const f = 0.14 + j * 0.27
      feather(
        f,
        mix(ex, wx, f),
        mix(ey, wy, f),
        mix(ez, wz, f) + 0.25 * (1 - f),
        k * (0.25 + f * 0.9) * (1 - fold * 0.8),
        1 - f * 0.45,
        1.45 - j * 0.06,
        j % 2 ? dusk : plume,
      )
    }
    // Legs trail in flight and come forward, talons open, for the strike.
    const reach = max(rear * 0.8, grab)
    const fx = k * mix(0.3, 0.42, reach),
      fy = mix(-0.55, -0.95, reach),
      fz = mix(1, -0.85, reach)
    const hip = new V(k * 0.3, -0.33, 0.3)
    leg(b, plume, steel, steel, hip, fx, fy, fz, 0.6, 0.62, 0, -1, -0.6, 0.24, 0.14)
    for (let j = -1; j <= 1; j++)
      b.claw(steel, fx, fy, fz, j * 0.5, -0.3 - reach * 0.4, -1 + reach * 0.3, 0, -1, 0.4, 0.34, 0.1)
  }
  for (let j = -1; j <= 1; j++)
    b.aim(
      'spike',
      j ? plume : covert,
      j * 0.2,
      0.03,
      1.4,
      j * 0.35 + m.lagX * 0.4,
      -0.05 + m.lagY * 0.3,
      1,
      0,
      1,
      0,
      0.36,
      1,
      0.07,
    )
  // the jet the machines strapped to it: twin nozzles on a saddle, two straps round the body, a lamp
  b.part('block', iron, 0, 0.5, 0.2, 0.7, 0.3, 0.9)
  for (const k of sides) b.part('ring', steel, 0, 0.0, 0.05 + k * 0.3, 1.2, 1.1, 0.5, 0, 0, (PI / 2) * 0)
  const burn = (e.alert ? 0.45 : 0.15) + 0.12 * sin(t * 31) + (e.special > 0 ? 0.4 : 0) + stoop * 0.5
  for (const k of sides) {
    b.part('cylinder', steel, k * 0.2, 0.55, 0.35, 0.3, 0.8, 0.3, 0, 0, PI / 2)
    b.part('ring', rust, k * 0.2, 0.55, 0.76, 0.34, 0.34, 0.6)
    b.part('cone', lamp, k * 0.2, 0.55, 0.78 + burn * 0.5, 0.24, burn, 0.24, 0, 0, PI / 2, true)
  }
  b.part('orb', hot, 0, 0.68, -0.15, 0.1, 0.1, 0.1, 0, 0, 0, sin(t * 5) > 0 && !dead)
  b.pop()
}

// Harvester: a planted rig. Four hydraulic legs and an auger stay put, while the drum
// above turns its lens, lance and two grinding arms on whoever comes near.
function harvester(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, lamp, pop, hurt, dead } = m
  const ground = -1.98,
    drill = e.action === 'drill',
    volley = e.action === 'volley'
  const w = smooth(0, 1, coil),
    kick = drill ? bump(act, 0, 0.5) : pop,
    busy = e.alert ? 1 : 0.35
  const buckle = smooth(0, 0.4, dead),
    pump = sin(t * 3 * busy) * 0.12
  const y = sin(t * 3) * 0.04 - (drill ? w * 0.28 : 0) - hurt * 0.08 - buckle * 0.9
  if (dead > 0.3) b.scatter(smooth(0.3, 1, dead), 3.5, 2.6, 8, e.p.y + ground + 0.2, smooth(0.7, 1, dead) * 0.85)
  b.push(0, 0, 0, e.seed - e.yaw)
  for (let j = 0; j < 4; j++) {
    const a = PI / 4 + (j * PI) / 2,
      cx = cos(a),
      cz = sin(a),
      r = 2.45 + buckle * 0.7
    const hip = new V(cx * 1.05, y - 0.2, cz * 1.05)
    const k = leg(b, steel, iron, rust, hip, cx * r, ground + 0.25, cz * r, 1.5, 2.2, cx, 3, cz, 0.7, 0.6)
    b.rod(bone, k.x, k.y - 0.5, k.z, cx * r, ground + 0.4, cz * r, 0.24)
    b.part('hex', iron, cx * r, ground + 0.16, cz * r, 1.3, 0.32, 1.3)
    b.part('cylinder', ochre, cx * r, ground + 0.36, cz * r, 0.7, 0.1, 0.7)
    for (let i = 0; i < 3; i++) {
      const g = a + (i - 1) * 0.9
      b.claw(
        bone,
        cx * r + cos(g) * 0.55,
        ground + 0.2,
        cz * r + sin(g) * 0.55,
        cos(g),
        -0.4,
        sin(g),
        cos(g),
        -1,
        sin(g),
        0.4,
        0.12,
      )
    }
  }
  b.part('cylinder', steel, 0, y - 0.95, 0, 1.6, 0.5, 1.6)
  b.part('cone', iron, 0, -1.6 + pump - buckle * 0.3, 0, 1.4, 1.5, 1.4, t * 5 * busy, PI)
  for (let j = 0; j < 2; j++)
    b.part(
      'ring',
      rust,
      0,
      -1.3 - j * 0.4 + pump,
      0,
      1.4 - j * 0.5,
      1.4 - j * 0.5,
      1.6,
      t * 5 * busy + j * 2,
      0,
      PI / 2 + 0.3,
    )
  b.part('cylinder', lamp, 0, y - 0.66, 0, 1.2, 0.08, 1.2, 0, 0, 0, true)
  b.pop()
  b.push(0, y, kick * 0.2, 0, (volley ? w * 0.22 : 0) - (drill ? w * 0.1 : 0) - kick * 0.12 + hurt * 0.08)
  // the drum: dark plate with a hazard band round it, bolted seams and vents
  b.part('cylinder', iron, 0, 0.05, 0, 3, 1, 3)
  b.part('cylinder', ochre, 0, 0.32, 0, 3.06, 0.26, 3.06)
  for (let j = 0; j < 8; j++) {
    const a = (j * PI) / 4 + PI / 8
    b.box(ink, sin(a) * 1.53, 0.32, cos(a) * 1.53, 0.32, 0.28, 0.08, a + PI / 2, 0, 0.5)
    b.part('orb', steel, sin(a + 0.39) * 1.5, -0.2, cos(a + 0.39) * 1.5, 0.12)
  }
  b.part('cylinder', ink, 0, -0.5, 0, 2.6, 0.5, 2.6)
  b.part('dome', ink, 0, 0.95, 0.1, 2.8, 1, 2.8)
  b.part('cylinder', rust, 0, 0.75, 1.05, 0.95, 1.9, 0.95, 0, PI / 2)
  for (const k of sides) {
    // Stacks pump in turn.
    const rise = max(0, sin(t * 3 * busy + (k > 0 ? 0 : PI))) * 0.16
    b.part('taper', ink, k * 0.72, 1.7 + rise, 0.7, 0.38, 1.3, 0.38)
    b.part('ring', steel, k * 0.72, 2.34 + rise, 0.7, 0.42, 0.42, 1.4, 0, 0, PI / 2)
    b.part('orb', lamp, k * 0.72, 2.34 + rise, 0.7, 0.22, 0.12 + rise, 0.22, 0, 0, 0, true)
    // Grinding arms open wide before the lance fires.
    const spread = drill ? w : 0,
      hx = k * (1.55 + spread * 0.5),
      hy = -0.75 + sin(t * 2.2 * busy + k) * 0.1,
      hz = -1.75 + kick * 0.3
    b.limb(iron, k * 1.3, 0, -0.5, hx, hy + 0.2, hz + 0.3, 0.55, steel)
    b.part('cylinder', steel, hx, hy, hz, 1.05, 0.8, 1.05, 0, PI / 2)
    const turn = t * (e.alert ? 9 : 2.6) * k
    for (let j = 0; j < 4; j++) {
      const a = turn + (j * PI) / 2
      b.aim('spike', bone, hx, hy + cos(a) * 0.6, hz + sin(a) * 0.6, 0, cos(a), sin(a), 1, 0, 0, 0.5, 0.36, 0.2)
    }
  }
  b.part('cylinder', iron, 0, 0.22, -1.12, 1.1, 0.6, 1.1, 0, 0, PI / 2)
  b.part('ring', steel, 0, 0.22, -1.44, 1, 1, 0.9)
  const lens = 0.56 + (coil > 0 ? w * 0.3 : 0)
  b.part('orb', lamp, 0, 0.22, -1.4, lens, lens, 0.4, 0, 0, 0, true)
  b.rod(iron, 0, -0.34, -0.9, 0, -0.44, -1.95 + kick * 0.3, 0.32)
  b.part(
    'ring',
    drill ? lamp : steel,
    0,
    -0.44,
    -1.98 + kick * 0.3,
    0.4 + (drill ? w * 0.3 : 0),
    0.4 + (drill ? w * 0.3 : 0),
    0.6,
    0,
    0,
    0,
    drill,
  )
  for (let j = -1; j <= 1; j++) {
    b.part('cylinder', iron, j * 0.5, 1.2, -0.62, 0.36, 0.6, 0.36, 0, 0, -0.6)
    if (volley) b.part('orb', lamp, j * 0.5, 1.42, -0.78, 0.2 + w * 0.22, 0.2 + w * 0.22, 0.2, 0, 0, 0, true)
  }
  b.pop()
}

// What is met in more than one area. It is drawn wherever it turns up, so a golem on the moor is whole too.
export function outdoor(b: Brush, e: Enemy, m: Motion) {
  const r = b as Rig
  switch (e.type) {
    case 'Hunter':
      hunter(r, e, m)
      break
    case 'Crawler':
      crawler(r, e, m)
      break
    case 'Peat':
      stalker(r, e, m)
      break
    case 'Wall':
      wallCrawler(r, e, m)
      break
    case 'Nester':
      nester(r, e, m)
      break
    case 'Harvester':
      harvester(r, e, m)
      break
    case 'Golem':
      golem(r, e, m)
      break
    case 'Bog':
      bog(r, e, m)
      break
  }
}
