import { Area } from './ids'
import {
  V,
  abs,
  arc,
  atan2,
  bearing,
  clamp,
  cos,
  distance,
  heading,
  hypot,
  max,
  min,
  mix,
  PI,
  plus,
  sin,
  smooth,
  TAU,
} from './math'
import { type Enemy, enraged, GROUND, bodies, EAGER, RAGE, Run, TORN } from './session'
import { relic } from './catalog'
import type { Kind } from '../ui/map'
import { aimFoot, arrive, arriving, begin, fan, impact, lift, pace, zone } from './ordnance'
import { course } from './nav'
import { DRAWN, within } from './range'
import { falling, waking } from './showdown'
import { chosen, named, strive, thrown } from './strains'
import { enlist, listen, odd, odds, petrified } from './oddities'
import { siege } from './alarm'
import { letGo, raid, raiders } from './raiders'
import { astray } from './retriever'

function place(g: Run, kind: Kind, base: V, n: number, yaw: number, reinforcement = false) {
  // `near` is how much of its way out from the middle of the pack the next one stands.
  for (let i = 0, near = 1; i < n; i++) {
    const q = base.clone()
    if (i) {
      const angle = i * 2.4 + g.pack * 1.4
      q.x += cos(angle) * (2.8 + i * 0.89) * near
      q.z += sin(angle) * (2.8 + i * 0.89) * near
    }
    q.y = g.map.ground(q.x, q.z)
    if (kind === 'Sea') q.y = -1.8
    if (q.y < -5) continue
    if (!['Mimic', 'Dweller', 'Wall', 'Sea', 'Pipe', 'Stone', 'Snapper', 'Crate', 'Traitor'].includes(kind)) {
      g.map.resolve(q, 0.86, 2, 0.2)
      // Between two shelves each can push it back into the other: a pack leaves out whoever has no room to stand, and
      // a camp has them stand further in.
      const room = q.clone()
      g.map.resolve(room, 0.5, 2, 0.2)
      if (hypot(room.x - q.x, room.z - q.z) > 0.1) {
        if (reinforcement) continue
        if (i && near > 0.3) {
          near -= 0.2
          i--
          continue
        }
      }
    }
    near = 1
    q.y = kind === 'Sea' ? q.y : g.map.ground(q.x, q.z)
    if (q.y < -5) continue
    const e = g.spawn(kind, q, false, yaw)
    if (!i) chosen(g, e, n)
    if (reinforcement) {
      e.alert = true
      e.hidden = false
      e.cd = 0.2 + g.rnd() * 0.88
      arrive(g, e)
    }
  }
}
// How long the scavenger hangs in the air before what fights on the ground reaches up for them.
const HIGH = 0.45
export function director(g: Run, dt: number) {
  g.up = !g.grounded && lift(g) > 2.2 ? g.up + dt : max(0, g.up - dt * 2)
  if (g.area === Area.Village) return
  for (let j = g.camps.length - 1; j >= 0; j--) {
    const [x, s, kind, n = 1, yaw = PI] = g.camps[j]
    if ((x - g.p.x) ** 2 + (g.p.z + s) ** 2 > DRAWN ** 2) continue
    place(g, kind, new V(x, 0, -s), n, yaw)
    g.camps.splice(j, 1)
  }
  if (siege(g, place, dt)) return
  if (g.clear || (g.area === Area.Island && g.p.z > -150)) return
  // Packs come to whoever explores: ground not trodden before brings the next one on, and standing still puts it off.
  g.wave -= g.boss ? dt : dt * 0.45
  const cell = `${Math.floor(g.p.x / 20)},${Math.floor(g.p.z / 20)}`
  if (!g.trod.has(cell)) {
    g.trod.add(cell)
    if (!g.boss) g.wave -= 2.6
  }
  if (g.wave > 0) return
  // A harvester is no part of a pack: with one at work in view the next pack comes as it would have.
  const living = g.foes.filter((e) => e.life > 0 && distance(g.p, e.p) < 60 && e.alert && e.type !== 'Harvester').length
  // A big swarm meets bigger packs, not tougher ones: one more for every eight drones past ten,
  // so the fire coming back stays worth dodging.
  const swarm = g.fleet.filter((d) => d.hp > 0).length,
    extra = min(5, Math.floor(max(0, swarm - 10) / 8))
  // The mast, halls and core already call their own packs. Keep the
  // director from dropping another full wave on top of a phase change. Indoors, where a big fleet's
  // shields take most of what a pack sends, the next pack comes while seven are still fighting, and a pack is up to eight.
  if (
    living > (g.boss ? 3 : (g.area > Area.Island ? 7 : 8) + extra) ||
    (g.boss && [Area.Island, Area.Halls, Area.Ship].includes(g.area))
  ) {
    g.wave = 4
    return
  }
  // Bursts come from the land around the player. Later waves carry mixed packs,
  // with a short recovery after each one so the field is not a constant trickle.
  const pressure = (g.area - 1) * 0.21 + g.t / 2210
  const waveSize = min(9, 4 + Math.floor(pressure * 1.12 + g.rnd() * 1.56))
  const count = g.boss ? max(1, waveSize - 2) : (g.area >= Area.Halls ? min(waveSize, 8) : waveSize) + extra
  const indoor = g.area >= Area.Halls
  // Outdoors a pack is first seen a long way off, through the haze, and closes in; indoors there is no such distance.
  const away = indoor ? 21 : 40
  const kinds: Kind[] = indoor
    ? ['Hunter', 'Soldier', 'Soldier', 'Guard', 'Hunter']
    : ['Hunter', 'Crawler', 'Hunter', 'Crawler']
  // A bigger pack brings one of the place's own: a nester off the cliffs, a wraith or a golem
  // on the island, and indoors another guard.
  // Every fourth pack from the island on, once there are drones worth taking, brings what hunts them (raiders.ts).
  const raider = raiders[g.area],
    raided = !!raider && swarm > 2 && g.pack % 4 === 2 && !g.boss
  const own: Kind[] = raided
    ? [raider]
    : g.area === Area.Moor
      ? ['Nester']
      : g.area === Area.Island
        ? ['Wraith', 'Golem']
        : ['Guard']
  // The biggest bring two.
  let natives = (extra || raided) && !g.boss ? (extra >= 3 ? 2 : 1) : 0
  let spawned = 0
  // Indoors the bigger packs close from both ends of the aisle at once, and outdoors the biggest
  // come from behind as well as ahead.
  const pincer = g.area >= Area.Halls ? extra > 0 : extra >= 2
  for (let j = 0; j < (pincer ? 18 : 14) && spawned < count; j++) {
    const a = g.yaw + (pincer && j % 2 ? PI : 0) + (g.rnd() - 0.5) * (j < 6 ? 3.71 : TAU)
    const at = g.p.clone().addScaledVector(heading(a), away + g.rnd() * 14)
    at.y = g.map.ground(at.x, at.z)
    if (at.y < -4 || abs(at.y - g.p.y) > (indoor ? 8 : 14) || g.map.resolve(at, 0.79, 2, 0.24) > at.y + 0.33) continue
    if (g.map.trace(g.chest, plus(at, 0, 1.3)) < 0.86 && j < 9) continue
    const native = natives > 0
    const type = native
      ? own[(g.pack + natives) % own.length]
      : kinds[(g.pack + spawned + Math.floor(g.rnd() * kinds.length)) % kinds.length]
    const size = native ? 1 : min(count - spawned, type === 'Guard' ? 1 : type === 'Hunter' ? 3 : 2)
    if (native) natives--
    place(g, type, at, size, a + PI, true)
    spawned += size
  }
  // A bigger pack calls fire down ahead of itself: one strike where the scavenger stands and,
  // for the biggest, another where they are heading. They land whether or not the pack lives.
  const caller = g.foes[g.foes.length - 1]
  if (spawned && caller && extra && !g.boss)
    for (let k = 0; k < 1 + (extra >> 1); k++) {
      const q = aimFoot(g, g.p.clone().addScaledVector(g.velocity, 0.7 * k))
      // A column, as tall as a Lift drone carries: hanging in the air is no way out from under it.
      if (q.y > -4) zone(g, 'blast', q, plus(q, 0, 9), 3.2, 9, 1.3 + 0.4 * k, 0.39, 0, named(caller))
    }
  g.pack++
  // Indoors, with nowhere to go round them, packs come closer together. A big swarm, which clears
  // a pack in moments, is found by the next one sooner.
  const gap = indoor && !g.boss ? 14 : 17
  g.wave = (max(10, gap - pressure * 4.6) + g.rnd() * 8) * (g.boss ? 1.3 : 1 / (1 + 0.15 * extra))
  if (spawned) g.cue('target', g.p, 0.63)
}

function avoid(g: Run, e: Enemy) {
  let pushed = false
  for (const other of g.foes) {
    if (e === other || other.life <= 0 || other.hidden || abs(e.p.y - other.p.y) > e.size + other.size) continue
    const dx = e.p.x - other.p.x,
      dz = e.p.z - other.p.z
    if (abs(dx) > 5 || abs(dz) > 5) continue
    const d = hypot(dx, dz),
      gap = (e.size + other.size) * 0.95
    if (d > 0.001 && d < gap) {
      const factor = min(0.15, (gap - d) * 0.24) / d
      e.p.x += dx * factor
      e.p.z += dz * factor
      pushed = true
    }
  }
  // A walker stops with its head at arm's length, just inside its bite, and gives ground to a scavenger who walks into it.
  if (!e.flying && abs(e.p.y - g.chest.y) < e.size + 1) {
    const dx = e.p.x - g.p.x,
      dz = e.p.z - g.p.z,
      d = hypot(dx, dz),
      gap = min(1.95, e.size * 1.1 + 0.9)
    if (d > 0.001 && d < gap) {
      const factor = min(0.16, (gap - d) * 0.5) / d
      e.p.x += dx * factor
      e.p.z += dz * factor
      pushed = true
    }
  }
  return pushed
}
/** Drags or throws an enemy a share of the way to a place. A walker goes in short steps, each one it could have taken
 *  itself: never over a drop, into a wall or up a ledge. */
export function haul(g: Run, e: Enemy, to: V, share: number) {
  if (e.flying) {
    e.p.lerp(to, g.map.trace(e.p, to, 0.3) * share)
    return unseat(e)
  }
  const angle = bearing(e.p, to),
    far = distance(e.p, to) * share,
    { offset, pin, slow } = e,
    steps = 8
  // Pinned or slowed, it is still moved by force.
  e.pin = e.slow = 0
  for (let i = 0; i < steps; i++) pursue(g, e, 1, far / steps, angle)
  e.offset = offset
  e.pin = pin
  e.slow = slow
  unseat(e)
}
// Moved by force in a leap, or as it gathers for one: the leap is over, or starts from where it is now. Without this it
// would be back on its old line the moment it could move.
function unseat(e: Enemy) {
  if (e.action !== 'lunge' && e.action !== 'dive' && !(e.action === 'crush' && e.type === 'Stone')) return
  if (e.elapsed < e.windup) e.from.copy(e.p)
  else recover(e, 0.6)
}
// Try a tangent when cover blocks the pursuit vector. Stay on the same side
// until sight is recovered so walkers do not oscillate at a corner.
export function pursue(g: Run, e: Enemy, dt: number, speed: number, angle = bearing(e.p, g.p), lift = e.height) {
  if (e.pin > 0 || !e.mobile) return
  const m = g.map,
    at = e.p,
    prev = at.clone(),
    travel = dt * speed * (enraged(e) ? RAGE : 1) * (e.slow > 0 ? (e.boss ? 0.72 : 0.42) : 1)
  const sign = e.uid % 2 ? 1 : -1
  const step = heading(angle).multiplyScalar(travel)
  const steering = e.offset || sign
  let accepted = false
  for (let j = 0; j < 3; j++) {
    at.copy(prev)
    if (j) at.addScaledVector(heading(angle + steering * (j === 1 ? 1.23 : -1.3)), travel)
    else at.add(step)
    const ground = m.ground(at.x, at.z)
    if (ground < -4.9 && !e.flying) continue
    const feet = plus(at, 0, -(e.flying ? 0.39 : e.height))
    const h = m.resolve(feet, min(1.37, e.size * 0.69), e.flying ? 0.84 : e.height * 1.67, 0.29)
    if (!e.flying && h > prev.y - e.height + 0.37) continue
    at.x = feet.x
    at.z = feet.z
    // Once it has turned along cover, it keeps to that side until the way ahead is open: sliding back along
    // the wall towards the scavenger would undo the turn and leave it rocking in place.
    if (j < 2 && distance(at, prev) < travel * (j === 0 && e.offset ? 0.9 : 0.44)) continue
    // A flyer eases to its height, but never into a slope rising under it faster than it eases.
    if (e.flying) at.y = max(h + 0.39, mix(at.y, max(h + 0.69, g.p.y + lift), clamp(dt * 4.15)))
    else at.y = h + lift
    accepted = true
    if (j) e.offset = steering * (j === 1 ? 1 : -1)
    break
  }
  if (!accepted) at.copy(prev)
  if (!e.boss) {
    const before = at.clone()
    if (avoid(g, e)) {
      const foot = plus(at, 0, -(e.flying ? 0.39 : e.height))
      const h = m.resolve(foot, min(1.37, e.size * 0.69), e.flying ? 0.84 : e.height * 1.67, 0.29)
      at.x = foot.x
      at.z = foot.z
      // Shouldered aside on a slope, it stands on the ground it was moved to, as a step would; never up a ledge.
      if (!e.flying) {
        if (h > before.y - e.height + 0.37) at.copy(before)
        else at.y = h + lift
      }
    }
  }
  if (!e.flying && m.ground(at.x, at.z) < -5) at.copy(prev)
  const moved = distance(prev, at)
  e.move = mix(e.move, clamp(moved / (dt * 3)), clamp(dt * 9))
  e.stride += moved * 1.74
}
export function leap(g: Run, e: Enemy, f: number, height: number, followFloor = true) {
  if (e.pin > 0) return
  const u = clamp(f)
  const target = e.from.clone().lerp(e.target, u)
  const ground = g.map.ground(target.x, target.z)
  if (ground < -4 && !e.flying) return
  target.y = (followFloor ? ground + e.height : target.y) + sin(u * PI) * height
  const foot = plus(target, 0, -min(e.height, 0.96))
  g.map.resolve(foot, e.size * 0.64, e.size * 1.4, 0.22)
  e.p.x = foot.x
  // Pushed off cover onto higher ground, it rises with it rather than sinking in.
  e.p.y = followFloor ? max(target.y, g.map.ground(foot.x, foot.z) + e.height) : target.y
  e.p.z = foot.z
  e.move = 1
}

// How far the gun is heard: a sleeping enemy this near wakes to it even round cover.
export const HEARD = 22
// Whatever lies in wait keeps to its own short distance.
const waits = (e: Enemy) => e.hidden || e.boss
// How far an enemy sees a scavenger in plain sight. One out in the open sees them from as far off as it is drawn at all,
// so nothing in view is ever found standing and waiting. The village's own keep to the lesson.
export function sight(g: Run, e: Enemy) {
  const own = bodies[e.type][3]
  return waits(e) || g.area === Area.Village ? own : DRAWN
}
// Whether anything stands between them: body to body, or over low cover and the brow of a rise head to head. What
// shows its head to the scavenger sees them too.
const spots = (g: Run, e: Enemy) => clear(g, e.p, g.chest, 0.976, 1) || clear(g, crest(e), plus(g.p, 0, 1.6), 0.976, 1)
const crest = (e: Enemy) => plus(e.p, 0, e.size * 0.7)
// Whether the way from one to the other is open. The share of it that may be shut is only for what brushes the near end:
// over a long way it would let a whole wall in front of the scavenger through, so it is never more than `slack` metres.
function clear(g: Run, from: V, to: V, share: number, slack: number) {
  return g.map.trace(from, to) > max(share, 1 - slack / max(slack, from.distanceTo(to)))
}
// Where a fixed enemy's shot leaves it: its middle or, for the tall harvester, its top when low cover or a rise hides
// the middle. Nothing when neither has a way to the scavenger.
function bore(g: Run, e: Enemy) {
  if (clear(g, e.p, g.chest, 0.93, 2.4)) return e.p
  if (e.type === 'Harvester' && clear(g, crest(e), g.chest, 0.93, 2.4)) return crest(e)
}
// Until it has seen them it goes about its ground, a few steps this way and that, and never stands frozen.
function mill(g: Run, e: Enemy, dt: number) {
  if (!e.mobile || e.type === 'Wall') return
  const turn = e.seed + g.t * 0.35 + 1.4 * sin(g.t * 0.5 + e.seed * 3),
    way = distance(e.p, e.home) > 3.5 ? bearing(e.p, e.home) : turn
  e.yaw += arc(e.yaw, way) * clamp(dt * 3)
  pursue(g, e, dt, 1.3, way)
}
function wake(g: Run, e: Enemy) {
  e.alert = true
  if (!e.hidden && !e.boss) {
    // Seen to notice: a mark over it and a moment's start before it acts. The first of a pack calls out.
    e.cd = max(e.cd, 0.4 + g.rnd() * 0.4)
    g.ring(plus(e.p, 0, e.size + 0.5), 0xffa34d, 1.1, 0.5)
    if (g.t - g.called > 0.6) {
      g.called = g.t
      g.cue('target', e.p, 0.55)
    }
    // A harvester works alone: what stands about it has to see the scavenger for itself.
    if (e.type !== 'Harvester') g.call(e)
  }
  if (e.type === 'Stone') {
    // Not a sound: the rest of the ring wakes with it, one after another.
    let n = 0
    for (const o of g.foes)
      if (o.type === 'Stone' && o.life > 0 && o.hidden && distance(o.p, e.p) < 34) {
        o.hidden = false
        o.alert = true
        o.cd = 0.4 + 0.5 * n++
      }
    return
  }
  if (e.type === 'Traitor') return enlist(g, e)
  if (e.hidden) {
    e.hidden = false
    if (e.type === 'Wall') {
      // Out through the stones: they fly all along the stretch it was lying in.
      for (let j = 0; j < 5; j++)
        g.sparks(
          plus(e.p, 0, 0.3).addScaledVector(heading(e.yaw), -1.1 * j),
          j % 2 ? 0x8d8a80 : 0x6b685f,
          14,
          7 - j * 0.7,
        )
      g.cue('blast', e.p, 0.7)
      g.shake = max(g.shake, 0.06)
    } else g.sparks(e.p, e.type === 'Mimic' ? 0xff573c : 0x957960, 24, 6)
    g.cue(e.type === 'Mimic' ? 'grind' : 'snarl', e.p)
    e.cd = 0
    if (e.type === 'Wall' || e.type === 'Peat' || e.type === 'Dweller') {
      begin(g, e, 'lunge', e.type === 'Peat' ? 0.43 : 0.62, 0.64, g.chest, 'screech')
    }
  }
  if (e.boss) g.rouse(e)
}
// How long, in seconds, a guardian's plating takes to wear through whatever the swarm brings: its life divided by
// this is the rate it can be worn down. It starts with a twentieth already worn, and while it stands open its plating
// refills 2.5 times as fast and each blow counts half again, so a fight that uses every open moment ends a little
// before this (the bog's 85 ends in about 75 seconds). Each takes longer than the last, however strong the run has grown.
const stand: Partial<Record<Kind, number>> = {
  Sea: 28,
  Bog: 85,
  Mast: 97,
  Halls: 109,
  Remnant: 121,
  Core: 175,
}
// How a guardian rages. Down to two thirds of its life it hits, moves and attacks half as hard and fast again
// (enraged, session.ts). Down to one third it attacks three times as fast as it began, and the core five times.
export const frenzy = (e: Enemy) => (!enraged(e) ? 1 : e.life >= e.max / 3 ? 1.5 : e.type === 'Core' ? 5 : 3)
// What keeps that fair: a crouch is never shorter than this, in seconds, however fast the rest goes. The core never
// moves, and all it does is marked where it will land, so it needs none. Marks, sweeps and rounds keep their own pace,
// and so does the moment a guardian stands open after its heaviest move.
const CROUCH = 0.45
function rate(e: Enemy) {
  const k = frenzy(e)
  return e.type === 'Core' || e.elapsed >= e.windup ? k : clamp(e.windup / CROUCH, 1, k)
}
export function awake(g: Run, e: Enemy, dt: number) {
  if (e.life <= 0) {
    falling(g, e, dt)
    return false
  }
  if (arriving(g, e, dt) || thrown(g, e, dt)) return false
  if (e.tame) {
    e.stun -= dt
    e.flash = max(0, e.flash - dt * 5.32)
    e.hurt = max(0, e.hurt - dt * 6.55)
    e.yaw += arc(e.yaw, bearing(e.p, g.p)) * clamp(dt * 3)
    e.p.x += (e.home.x + 1.3 * sin(g.t * 0.9 + e.seed) - e.p.x) * clamp(dt * 2)
    e.p.y += (g.map.ground(e.p.x, e.p.z) + 1.7 + 0.25 * sin(g.t * 1.7) - e.p.y) * clamp(dt * 3)
    return false
  }
  const d = distance(e.p, g.p)
  // A grip cannot suspend a drone forever when its attacker stops being simulated.
  if (!e.boss && d > DRAWN) {
    if (e.locked) recover(e, 1)
    if (e.belly?.length) {
      for (const drone of e.belly) drone.snared = false
      e.belly = []
    }
    if (g.anchor === e) g.anchor = undefined
  }
  if (d > 82 && !e.boss) return false
  if (!e.alert) {
    if (e.type === 'Listener') {
      // Blind: it wakes to a sound and to nothing else.
      if (listen(g, e)) wake(g, e)
      else mill(g, e, dt)
      return false
    }
    if (e.type === 'Wall') {
      const t = sin(g.t * 0.62 + e.seed) * 3.1
      e.p.copy(e.home).addScaledVector(heading(e.yaw), t)
      e.p.y = g.map.ground(e.p.x, e.p.z) + 0.96
      // Grit shaken off the coping gives it away as it creeps along inside the wall.
      if (d < 34 && g.rnd() < dt * 2.2) g.sparks(plus(e.p, 0, 0.5), 0x9b988c, 2, 1.8)
    }
    // A guardian wakes only for a scavenger on its own ground, the way it is only hurt there. Anything else in
    // the open wakes to a scavenger in plain sight, or to the gun fired near it.
    if (
      (d <= sight(g, e) &&
        (!e.boss || distance(e.home, g.p) < GROUND) &&
        (e.hidden || e.boss || e.type === 'Sea' || spots(g, e))) ||
      (g.recoil > 0.85 && d < HEARD && !waits(e) && e.type !== 'Harvester' && g.area > Area.Village)
    )
      wake(g, e)
    if (!e.alert) {
      if (!waits(e) && g.area > Area.Village) mill(g, e, dt)
      return false
    }
  }
  if (d > DRAWN && !e.boss) return false
  if (d < 41 || e.boss) g.fight = 3.2
  if (e.boss) waking(g, e, dt)
  strive(g, e, dt)
  e.stun -= dt
  // A Double's dash runs out whether or not it can move.
  if (e.dodge) e.dodge = max(0, e.dodge - dt)
  e.pin -= dt
  e.slow -= dt
  if (e.boss)
    e.guard = min(
      e.max * 0.05,
      e.guard + ((dt * e.max) / (stand[e.type] ?? 60)) * (e.stun > 0 ? 2.5 : 1) * (e.life < e.max / 3 ? TORN : 1),
    )
  e.flash = max(0, e.flash - dt * 5.32)
  e.hurt = max(0, e.hurt - dt * 6.55)
  if (e.type === 'Wall') {
    if (!e.trail.length || e.trail[0].distanceTo(e.p) > 0.36) {
      e.trail.unshift(e.p.clone())
      e.trail.length = min(19, e.trail.length)
    }
  }
  if (e.stun > 0) {
    // Knocked silly, a raider drops the drone it holds.
    if (e.locked && raiders.includes(e.type)) letGo(g, e, 3)
    return false
  }
  if (e.type === 'Stone' && petrified(g, e)) return false
  e.clock += dt
  e.cd -= dt * (e.boss ? frenzy(e) : EAGER)
  e.cool -= dt
  e.move = max(0, e.move - dt * 2.68)
  if (e.action !== 'none') {
    e.rate = rate(e)
    e.elapsed += dt * e.rate
    e.yaw += arc(e.yaw, e.aim) * clamp(dt * 12)
  } else if (e.type === 'Listener' || (e.type === 'Traitor' && e.hidden) || (e.type === 'Crate' && e.loot)) return true
  else e.yaw += arc(e.yaw, bearing(e.p, g.p)) * clamp(dt * (e.boss ? 5 : 9))
  // It faces them up and down as well: at what it is aiming at while it takes aim, and at them otherwise.
  const mark = e.action !== 'none' && e.elapsed < e.windup ? e.target : g.chest
  e.look += (atan2(mark.y - e.p.y, max(2, distance(e.p, mark))) - e.look) * clamp(dt * 7)
  return true
}
export function recover(e: Enemy, n: number) {
  e.action = 'none'
  e.cd = n
  e.elapsed = e.duration = e.windup = e.offset = 0
  if (e.locked) e.locked.snared = false
  e.locked = undefined
}
// A leap up at a scavenger in the air: the arc peaks where they will be and carries on past them.
function vault(g: Run, e: Enemy, windup: number, duration: number) {
  const mid = g.chest.clone().addScaledVector(g.velocity, windup + duration * 0.4)
  const land = e.p.clone().lerp(mid, 1.9)
  if (g.map.ground(land.x, land.z) < -4) land.copy(mid)
  begin(g, e, 'lunge', windup, duration, land, 'screech')
  e.special = max(1.5, g.chest.y - g.map.ground(mid.x, mid.z) - e.height)
}
// Where to throw at a scavenger on the move, for something that flies this fast.
const lead = (g: Run, e: Enemy, speed: number) =>
  g.chest.clone().addScaledVector(g.velocity, (0.8 * e.p.distanceTo(g.chest)) / pace(g, speed))
function action(g: Run, e: Enemy, dt: number) {
  const id = e.type,
    f = (e.elapsed - e.windup) / e.duration
  if (f < 0) {
    // Taking aim, the laser keeps to the scavenger until the shot leaves. A drill's beam lands the moment it fires,
    // so its aim is fixed a third of a second before.
    const left = e.windup - e.elapsed
    if (['volley', 'spray'].includes(e.action) || (e.action === 'drill' && left > 0.34)) {
      if (e.target.distanceTo(g.chest) < 9) e.target.lerp(g.chest, 1 - Math.exp(-dt * 9))
      e.aim = bearing(e.p, e.target)
    }
    return
  }
  const once = e.elapsed - dt < e.windup
  switch (e.action) {
    case 'lunge':
      leap(g, e, smooth(0, 0.81, f), e.special || (id === 'Peat' ? 2.19 : id === 'Wall' ? 0.73 : 1.44))
      if (f > (e.special ? 0.2 : 0.36)) impact(g, e, 2.57, id === 'Wall' ? 14 : 12, 9)
      if (once) g.cue('swing', e.p)
      break
    case 'dive':
      leap(g, e, smooth(0, 1, f), -1.17, false)
      impact(g, e, 2.48, 13, 10)
      if (once) g.cue('screech', e.p)
      break
    case 'bite':
      if (once) g.cue('swing', e.p)
      if (f < 0.5) pursue(g, e, dt, 4.4, e.aim)
      impact(g, e, 2.46, id === 'Crawler' ? 6.5 : 9.2, 4.8)
      break
    case 'drill':
      if (once) {
        zone(g, 'ray', plus(e.p, 0, -0.44), e.target, 0.93, 12, 0.19, 0.45, 0, named(e))
        g.hazards[g.hazards.length - 1].quiet = true
        g.cue('grind', e.p)
      }
      break
    case 'crush':
      if (once) {
        g.ring(aimFoot(g, e.p), 0xff8f67, 5.9, 0.44)
        zone(g, 'blast', e.target, e.target, 4.6, 16, 0, 0.3, 0, named(e))
      }
      break
    case 'rebuild':
      e.life = min(e.max, e.life + dt * e.max * 0.13)
      if (once) g.cue('grind', e.p)
      break
    case 'volley':
      if (id === 'Hunter' && once) fan(g, e, 1, 0, 18, 5.5, 'heat', e.target.clone().lerp(g.chest, 0.39))
      if (id === 'Harvester' && once) fan(g, e, 5, 0.19, 13, 7, 'acid', e.target, bore(g, e) ?? e.p)
      // At a scavenger in the air, a spread of three, thrown harder and ahead of them.
      if (id === 'Crawler' && once)
        g.up > 0 ? fan(g, e, 3, 0.13, 17, 5, 'acid', lead(g, e, 17)) : fan(g, e, 1, 0, 11, 5, 'acid')
      // A golem heaves its own rubble up at them.
      if (id === 'Golem' && once) {
        fan(g, e, 4, 0.12, 19, 8.5, 'shard', lead(g, e, 19), plus(e.p, 0, 1.4))
        g.shake = max(g.shake, 0.05)
      }
      if ((id === 'Soldier' || id === 'Guard') && Math.floor(f * 3) > e.offset - 1 && e.offset < 3) {
        fan(g, e, 1, 0, 21, 5.8, 'heat', e.target.clone().lerp(g.chest, 0.29))
        e.offset++
      }
      if (id === 'Mimic' && once) fan(g, e, 7, 0.145, 16, 7.3, 'shard')
      if (id === 'Wraith' && once) fan(g, e, 3, 0.12, 18, 6, 'shard')
      break
    case 'spray':
      if (e.offset <= Math.floor(f * 6) && e.offset < 6) {
        const target = e.target.clone().addScaledVector(heading(e.aim + PI * 0.5), sin(f * TAU) * 2.31)
        fan(g, e, 3, 0.14, 13.1, 4.3, 'ice', target)
        e.offset++
      }
      break
  }
  if (f >= 1) {
    if (e.action === 'lunge') e.special = 0
    if (id === 'Nester') {
      e.p.y = max(e.p.y, g.map.ground(e.p.x, e.p.z) + 1.54)
      e.special = 1.1
    }
    recover(
      e,
      (
        {
          Hunter: 2.56,
          Harvester: 2.29,
          Pipe: 2.82,
          Mimic: 1.73,
          Nester: 1.2,
          Soldier: 1.86,
          Guard: 2.06,
        } as Partial<Record<Kind, number>>
      )[id] ?? 1.26,
    )
  }
}

export function regular(g: Run, e: Enemy, dt: number) {
  const d = distance(e.p, g.p),
    a = bearing(e.p, g.p),
    id = e.type,
    k = e.uid % 2 ? 1 : -1
  const ready = e.cd <= 0
  if (id === 'Wraith' && d < 24.5) {
    g.jam = 0.74
    if (e.cool <= 0) {
      e.cool = 2.67
      g.ring(e.p, 0xfa7bcc, 21, 1.15)
      g.cue('warp', e.p)
    }
  }
  if (odds.has(id)) return odd(g, e, dt)
  if (e.action !== 'none') return action(g, e, dt)
  switch (id) {
    case 'Hunter':
    case 'Wraith': {
      const level = (id === 'Hunter' ? 2.84 : 3.91) + 0.86 * sin(e.clock * 2.05 + e.seed)
      // Over a grid they keep above it and close, to shoot down into the aisles.
      const grid = g.boss && g.map.nets.length > 0
      const orbit = d > (grid ? 7 : 20) ? 0 : d < (grid ? 3 : 9) ? 2.46 : 1.46
      pursue(
        g,
        e,
        dt,
        id === 'Hunter' ? 6.76 : 4.51,
        a + k * (orbit + 0.23 * sin(e.clock * 1.47)),
        grid ? level + 4.2 : level,
      )
      if (ready && d < 32 && g.map.trace(e.p, g.chest) > 0.96) {
        const intercept = g.chest.clone().addScaledVector(g.velocity, g.area > Area.Moor ? 0.45 : 0.14)
        const drone = g.area > Area.Moor && e.uid % 3 === 0 ? g.fleet[e.uid % g.fleet.length] : undefined
        const target = drone && !astray(g, drone) ? drone.p : intercept
        begin(g, e, 'volley', 0.57, 0.16, target, 'target')
      }
      break
    }
    case 'Nester': {
      e.special -= dt
      if (e.special > 0) pursue(g, e, dt, 9, a + k * 2.31, 6.7)
      else if (ready && d < 26) {
        const end = g.chest.clone().addScaledVector(heading(a), 3.33)
        end.y += 0.63
        begin(g, e, 'dive', 0.1, clamp(d / 22, 0.57, 1.29), end, 'screech')
      } else pursue(g, e, dt, 6.39, a + k * 0.36, 5.43 + sin(e.clock))
      break
    }
    case 'Harvester':
    case 'Pipe':
    case 'Mimic': {
      // Fixed where they are, they cannot come closer: awake, they shoot from as far off as they are drawn.
      const from = ready && within(e.p, g.p) ? bore(g, e) : undefined
      if (from) {
        if (id === 'Pipe') begin(g, e, 'spray', 0.85, 1.22, g.chest, 'suck')
        else if (id === 'Harvester' && e.cycle % 2 === 0 && d < 34 && from === e.p)
          begin(g, e, 'drill', 1.24, 0.5, plus(g.chest, 0, -0.13), 'grind')
        else begin(g, e, 'volley', 0.93, 0.32, g.chest, 'alarm')
      }
      break
    }
    case 'Soldier':
    case 'Guard': {
      const sight = g.map.trace(e.p, g.chest) > 0.98
      if (ready && d < 34 && sight) begin(g, e, 'volley', id === 'Guard' ? 0.99 : 0.72, 0.46, g.chest, 'target')
      else
        pursue(
          g,
          e,
          dt,
          id === 'Guard' ? 2.8 : 3.96,
          sight ? a + (d < 18 ? k * (d < 8 ? 2.41 : 1.29) : 0) : course(g, e, a),
        )
      break
    }
    case 'Golem':
      if (e.life < e.max * 0.62 && e.cool <= 0) {
        e.cool = 13.17
        begin(g, e, 'rebuild', 0.47, 1.55, e.p, 'grind')
      } else if (ready && g.up < HIGH && d < 6.19 && g.map.trace(e.p, g.chest) > 0.95)
        begin(g, e, 'crush', 1.12, 0.58, aimFoot(g, g.p), 'snarl')
      else if (ready && g.up > HIGH && d < 30 && g.map.trace(e.p, g.chest) > 0.95)
        begin(g, e, 'volley', 0.95, 0.35, g.chest, 'grind')
      else pursue(g, e, dt, 3.86, course(g, e, a))
      break
    case 'Swarm': {
      const victim = g.fleet
        .filter((b) => b.hp > 0 && !relic(b.type) && !astray(g, b))
        .sort((a, b) => a.p.distanceToSquared(e.p) - b.p.distanceToSquared(e.p))[0]
      const point = victim?.p ?? g.chest
      pursue(g, e, dt, 6.48, bearing(e.p, point), point.y - g.p.y)
      if (e.p.distanceTo(point) < 1.88 && ready) {
        if (victim) {
          g.damageBot(victim, 12 * g.strength)
          g.beam(e.p, victim.p, 0xff703c, 0.08, 0.21)
        } else g.damage(5.2 * g.strength, e.p)
        g.cue('suck', e.p, 0.7)
        e.cd = 0.53
        e.flash = 1
      }
      break
    }
    case 'Shrike':
    case 'Claw':
    case 'Leech':
      raid(g, e, dt)
      break
    default: {
      const high = ready && g.up > HIGH && g.map.trace(e.p, g.chest) > 0.95
      if (high && id === 'Crawler' && d < 24) begin(g, e, 'volley', 0.6, 0.31, g.chest, 'snarl')
      else if (high && id !== 'Crawler' && d < 15) vault(g, e, 0.6, 0.7)
      else if (ready && d < 2.31) begin(g, e, 'bite', 0.48, 0.32, g.chest, 'snarl')
      else if (ready && d < 12 && d > 4 && id !== 'Crawler') begin(g, e, 'lunge', 0.72, 0.63, g.chest, 'snarl')
      else if (ready && id === 'Crawler' && e.cycle % 3 === 0 && d < 18 && d > 7 && e.uid % 2 === 0)
        begin(g, e, 'volley', 0.79, 0.31, g.chest, 'snarl')
      else if (id === 'Wall' && e.cd > 0.15 && d < 9 && g.map.trace(e.p, g.chest) > 0.95)
        // Between strikes it runs a ring round them, its whole length behind it, and turns in for the next one.
        pursue(g, e, dt, 7.4, a + (e.uid % 2 ? 1 : -1) * (d < 5 ? 1.75 : 1.2))
      else {
        // Round cover it takes the field's line; in the open it weaves a little on the way in.
        const way = course(g, e, a)
        pursue(
          g,
          e,
          dt,
          id === 'Crawler' ? 4.91 : id === 'Wall' ? 6.3 : 4.52,
          way + (way === a && d > 3 ? 0.29 * sin(e.clock * 2 + e.seed) : 0),
        )
      }
    }
  }
}
