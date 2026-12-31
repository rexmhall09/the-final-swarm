import type { Rig } from '../enemies/beastKit'
import type { Motion } from '../enemies/beasts'
import type { Effects } from '../render/effects'
import type { Kind } from '../ui/map'
import { V, bearing, clamp, cos, distance, max, min, plus, sin, smooth } from './math'
import { zone } from './ordnance'
import { blend, type Brush, bone, iron, steel } from '../render/paint'
import { type Enemy, foeNames, type Run } from './session'

// Now and then one of a pack is a stronger kind of itself: bigger, tougher, with a trick the others do not have and a
// colour that says which. Each asks for something: the armour for a heavy shot, the healer to be killed first, the
// burning one for a step back, the cold one for distance and the splitting one for a second look at where it fell.
export type Strain = 'armoured' | 'burning' | 'freezing' | 'splitting' | 'healing'
interface Trait {
  name: string
  tint: number
  /** How much of a plain one's life it has. */
  life: number
  /** The first area it is met in. */
  from: number
  /** Said once a run, the first time one is met. */
  tip: string
}
export const strains: Record<Strain, Trait> = {
  armoured: { name: 'Armoured', tint: 0xa9c6d8, life: 1.25, from: 1, tip: 'Armour: a heavy shot breaks it' },
  splitting: { name: 'Splitting', tint: 0xb7e35c, life: 1.5, from: 1, tip: 'Splits into two when it dies' },
  burning: { name: 'Burning', tint: 0xff7a2e, life: 1.7, from: 1, tip: 'This one bursts when it dies' },
  freezing: { name: 'Freezing', tint: 0x9de8ff, life: 1.8, from: 2, tip: 'Cold round this one slows you' },
  healing: { name: 'Healing', tint: 0x74ffb0, life: 1.4, from: 2, tip: 'This one heals the others' },
}
const all = Object.keys(strains) as Strain[]
const able = new Set<Kind>(['Hunter', 'Crawler', 'Soldier', 'Guard', 'Golem', 'Nester'])
/** How much bigger one is drawn, and hit. */
export const GROWN = 1.28
/** How far its cold reaches, and how far it heals. */
const COLD = 6.5
const MEND = 15
// How likely a pack is to bring one, by area: none in the village, and never two in one pack.
const odds = [0, 0.3, 0.42, 0.5, 0.55, 0.6]
export const named = (e: Enemy) =>
  e.strain ? `${strains[e.strain].name} ${foeNames[e.type].toLowerCase()}` : foeNames[e.type]
export const sized = (e: Enemy) => (e.strain ? GROWN : e.half ? 0.7 : 1)

export function temper(e: Enemy, s: Strain) {
  e.strain = s
  e.size *= GROWN
  e.life = e.max *= strains[s].life
  if (s === 'armoured') e.shell = e.max * 0.9
}
/** Whether this one, the first of its pack, comes as a stronger kind. */
export function chosen(g: Run, e: Enemy, many: number) {
  if (!able.has(e.type) || g.boss || g.rnd() > odds[g.area]) return
  const pool = all.filter((s) => g.area >= strains[s].from && (s !== 'healing' || many > 1))
  temper(e, pool[Math.floor(g.rnd() * pool.length)])
}
/** The heavy shot goes through armour: whatever is left of it comes off. */
export const crack = (e: Enemy) => {
  if (e.type === 'Stone' && e.still) e.cracked = true
  if (e.shell) e.shell = 0.001
}
/** What a blow leaves for the body under the armour: nothing while it holds. */
export function shell(g: Run, e: Enemy, n: number) {
  if (!e.shell) return n
  const over = n - e.shell / 0.6
  e.shell = max(0, e.shell - n * 0.6)
  if (e.shell) {
    g.cue('armor', e.p, 0.7)
    if (g.rnd() < 0.5) g.sparks(e.p, strains.armoured.tint, 3, 4)
    return 0
  }
  g.cue('break', e.p, 1.2)
  g.sparks(e.p, strains.armoured.tint, 34, 9)
  g.ring(e.p, strains.armoured.tint, e.size * 3, 0.4)
  e.stun = max(e.stun, 1.5)
  return over
}
/** What it does while it is up and awake, besides what every one of its type does. */
export function strive(g: Run, e: Enemy, dt: number) {
  if (!e.strain) return
  if (!g.met.has(e.strain) && distance(e.p, g.p) < 40) {
    g.met.add(e.strain)
    g.tell(strains[e.strain].tip, 4.5)
  }
  if (e.strain === 'freezing') {
    if (distance(e.p, g.p) < COLD && Math.abs(e.p.y - g.p.y) < COLD) g.chill = max(g.chill, 0.35)
  } else if (e.strain === 'healing') {
    e.tend = undefined
    let worst = 1
    for (const o of g.foes) {
      if (
        o === e ||
        o.life <= 0 ||
        o.boss ||
        o.hidden ||
        o.life >= o.max ||
        o.p.distanceTo(e.p) > MEND ||
        o.life / o.max > worst
      )
        continue
      worst = o.life / o.max
      e.tend = o
    }
    if (e.tend) e.tend.life = min(e.tend.max, e.tend.life + e.tend.max * 0.12 * dt)
  }
}
// How fast a half is thrown, and for how long.
const THROW = 7.5,
  LOOSE = 0.5
/** A half on its way out. True while it is still flying. */
export function thrown(g: Run, e: Enemy, dt: number) {
  if (!e.thrown || (e.loose ?? 0) <= g.t) return false
  const by = e.thrown.clone().multiplyScalar(dt * (0.5 + clamp(((e.loose ?? 0) - g.t) / LOOSE)))
  const at = e.p.clone().add(by)
  // A walker is not thrown off an edge, and nothing is thrown into a wall.
  if (!e.flying && Math.abs(g.map.floorBelow(at.x, e.p.y, at.z) - g.map.floorBelow(e.p.x, e.p.y, e.p.z)) > 1.2)
    return true
  e.p.copy(at)
  g.map.resolve(e.p, 0.6, 1.6, 0.3)
  // Thrown up a slope, it goes over the ground and not into it.
  if (!e.flying) e.p.y = Math.max(e.p.y, g.map.floorBelow(e.p.x, e.p.y, e.p.z) + e.height)
  return true
}

/** What it leaves behind when it falls. Says whether the usual spoils follow. */
export function fallen(g: Run, e: Enemy) {
  if (e.half) return false
  if (!e.strain) return true
  if (e.strain === 'burning') {
    const at = e.p.clone()
    at.y = g.map.floorBelow(at.x, at.y + 0.3, at.z) + 0.1
    zone(g, 'blast', at, at, 3.6, 11, 0.95, 0.35, 0, named(e))
    g.cue('hot', e.p, 1)
  } else if (e.strain === 'splitting') {
    // The body comes apart and the halves are thrown clear to either side of the scavenger, so there are two to see.
    const line = bearing(g.p, e.p)
    g.sparks(e.p, strains.splitting.tint, 22, 6)
    g.cue('hot', e.p, 0.8)
    for (const k of [-1, 1]) {
      const at = plus(e.p, k * cos(e.yaw) * e.size, -e.height, k * sin(e.yaw) * e.size)
      if (g.map.ground(at.x, at.z) < -4) continue
      g.map.resolve(at, 0.6, 1.6, 0.3)
      const o = g.spawn(e.type, at, false, e.yaw)
      o.half = o.alert = true
      o.hidden = false
      o.size *= 0.7
      // Never so little that whatever finished the whole one finishes both halves with it.
      o.life = o.max = max(o.max * 0.4, min(o.max, 75))
      o.cd = 0.8 + 0.3 * k
      o.p.y = max(o.p.y, e.flying ? e.p.y : o.p.y)
      o.flash = 1
      o.thrown = new V(k * cos(line) * THROW, 0, k * sin(line) * THROW)
      o.loose = g.t + LOOSE
    }
  }
  const at = plus(e.p, 0, -e.height)
  g.drop(at, 'Cell')
  g.drop(plus(at, 0.9, 0, 0.5), 'Scrap')
  g.drop(plus(at, -0.8, 0, 0.6), 'Scrap')
  return true
}

/** What it wears, on the joint its body rears and leans with. */
export function dress(b: Rig, e: Enemy, m: Motion) {
  if (!e.strain || m.dead > 0.02) return
  const { tint } = strains[e.strain],
    r = bodies[e.type] ?? [0.7, 0, 0],
    [w, y, z] = r,
    t = m.t
  b.mount()
  if (e.strain === 'armoured' && e.shell) {
    // Plates bolted over the back and flanks, and a crest.
    const left = clamp(e.shell / (e.max * 0.9))
    const plate = blend(steel, 0xffffff, 0.12)
    b.part('dome', plate, 0, y + w * 0.42, z + 0.04, w * 1.7, w * 0.62, w * 2)
    b.part('ring', iron, 0, y + w * 0.2, z + 0.04, w * 1.95, w * 2.25, 0.7, 0, 0, Math.PI / 2)
    for (const k of [-1, 1]) {
      b.box(plate, k * w * 0.98, y + w * 0.05, z, w * 0.16, w * 0.85, w * 1.35, 0, k * 0.22)
      if (left > 0.5) b.box(iron, k * w * 1.07, y + w * 0.1, z, w * 0.06, w * 0.5, w * 0.9, 0, k * 0.22)
      b.part('orb', bone, k * w * 0.98, y + w * 0.34, z - w * 0.5, w * 0.16)
      b.part('orb', bone, k * w * 0.98, y + w * 0.34, z + w * 0.5, w * 0.16)
    }
    // The crest is sunk into the dome, the outer two lower down its curve.
    for (let i = 0; i < 3; i++)
      b.part('spike', iron, 0, y + w * (i === 1 ? 0.93 : 0.8), z + 0.04 + (i - 1) * w * 0.55, w * 0.2, w * 0.5, w * 0.3)
    b.pop()
    return
  }
  // Growths out of the back, tall enough to be seen over the body from in front: flame, ice, buds or a healer's lamp.
  // The body's own wash would dull them, so what glows is given its full colour.
  const beat = 0.6 + 0.4 * sin(t * 4)
  for (let i = 0; i < 7; i++) {
    const u = i / 6 - 0.5,
      lean = u * 2.1,
      h = w * (1.9 - 2 * Math.abs(u)),
      x = u * w * 1.7,
      c = blend(tint, 0xffffff, 0.35 * beat)
    if (e.strain === 'freezing')
      b.part('spike', c, x * 1.25, y + w * 0.5 + h * 0.4, z, w * 0.34, h, w * 0.34, i, -lean * 0.6, 0.25, i % 2 === 0)
    else if (e.strain === 'burning') {
      const f = h * (0.95 + 0.3 * sin(t * 11 + i * 1.7))
      b.part(
        'cone',
        c,
        x,
        y + w * 0.45 + f * 0.45,
        z,
        w * 0.46,
        f,
        w * 0.46,
        0,
        -lean * 0.3,
        0.2 + 0.1 * sin(t * 9 + i),
        true,
      )
      b.part(
        'cone',
        0xfff0b0,
        x,
        y + w * 0.45 + f * 0.26,
        z - 0.02,
        w * 0.24,
        f * 0.55,
        w * 0.24,
        0,
        -lean * 0.3,
        0.2,
        true,
      )
    } else if (e.strain === 'splitting') {
      const s = w * (0.62 - 0.35 * Math.abs(u)) * (1 + 0.1 * sin(t * 3.4 + i * 2))
      b.part(
        'orb',
        i % 2 ? c : tint,
        x,
        y + w * (0.95 - 1.1 * Math.abs(u)),
        z + (i % 2 ? 0.35 : -0.3) * w,
        s,
        s * 1.1,
        s,
        0,
        0,
        0,
        i % 2 === 1,
      )
    }
  }
  if (e.strain === 'healing') {
    b.part('cylinder', iron, 0, y + w * 0.7, z, w * 0.4, w * 0.9, w * 0.4)
    const c = blend(tint, 0xffffff, 0.35 * beat)
    b.light(c, 0, y + w * 1.75, z, w * 0.34, w * 1.1, w * 0.3)
    b.light(c, 0, y + w * 1.75, z, w * 1.1, w * 0.34, w * 0.3)
  }
  b.pop()
}
// Half the width of each body, and where the middle of its back is, over its centre and behind it.
const bodies: Partial<Record<Kind, [number, number, number]>> = {
  Hunter: [0.5, 0.12, 0.18],
  Crawler: [0.62, 0.02, 0.25],
  Soldier: [0.46, 0.62, 0.3],
  Guard: [0.6, 0.85, 0.34],
  Golem: [1.05, 0.7, 0.2],
  Nester: [0.6, 0.1, 0.2],
}
/** What hangs in the air round it: cold on the ground, sparks, a thread to the one it is healing. */
export function aura(g: Run, e: Enemy, b: Brush, fx: Effects, t: number) {
  if (!e.strain || e.life <= 0) return
  const { tint } = strains[e.strain],
    foot = plus(e.p, 0, -e.height + 0.05)
  b.place(new V())
  if (e.strain === 'freezing') {
    if (!e.flying) fx.circle(g, foot, tint, COLD, 0.3 + 0.1 * sin(t * 2.4))
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4 + t * 0.35,
        r = COLD * ((i * 0.618 + 0.1) % 1),
        u = (t * 0.22 + i * 0.37) % 1,
        s = 0.09 * sin(u * Math.PI)
      b.part('oct', 0xe4fbff, e.p.x + cos(a) * r, foot.y + 0.1 + u * 2, e.p.z + sin(a) * r, s, s, s, a, t, 0, true)
    }
  } else if (e.strain === 'burning')
    for (let i = 0; i < 7; i++) {
      const u = (t * (0.7 + 0.1 * (i % 3)) + i * 0.29) % 1,
        a = i * 2.4 + t,
        s = 0.12 * (1 - u)
      b.part(
        'oct',
        u < 0.4 ? 0xffd27a : tint,
        e.p.x + cos(a) * e.size * 0.5,
        e.p.y + 0.3 + u * 1.7,
        e.p.z + sin(a) * e.size * 0.5,
        s,
        s,
        s,
        t + i,
        0,
        0,
        true,
      )
    }
  else if (e.strain === 'healing' && e.tend && e.tend.life > 0) {
    const a = plus(e.p, 0, e.size * 0.6),
      z = e.tend.p
    fx.line(a, z, tint, 0.3, 0.55, true)
    for (let i = 0; i < 4; i++) {
      const u = (t * 0.9 + i / 4) % 1,
        p = a.clone().lerp(z, u)
      b.part('oct', 0xe6fff0, p.x, p.y, p.z, 0.12, 0.12, 0.12, t * 3, 0, 0, true)
    }
    fx.halo(z, tint, e.tend.size * 2.2, 0.3)
  }
  fx.halo(
    e.p,
    tint,
    e.size * 3.2,
    (0.2 + 0.05 * sin(t * 3 + e.seed)) * smooth(1.5, 6, fx.camera.position.distanceTo(e.p)),
  )
}
