import { Area, Bot } from './ids'
import { named } from './strains'
import { mastered, trick } from './levels'
import { astray } from './retriever'
import type { Landscape } from '../ui/map'
import { V, abs, atan2, bearing, clamp, distance, heading, max, min, PI, plus, TAU } from './math'
import { type Attack, type Enemy, type Round, type Hazard, type Sound, enraged, RAGE, Run } from './session'

const red = 0xff5c40,
  ember = 0xff6a3d,
  frost = 0x9de8ff
// How much harder a guardian hits than anything else in its area: more with every area, and more once it rages.
export const dread = (g: Run) =>
  (1.25 + 0.22 * max(0, g.area - 1)) *
  // The last one hits hardest of all.
  (g.area === Area.Ship ? 1.4 : 1) *
  (g.boss && enraged(g.boss) ? RAGE : 1)
export function begin(
  g: Run,
  e: Enemy,
  action: Attack,
  windup: number,
  duration: number,
  target = g.chest,
  sound: Sound = 'alarm',
) {
  e.action = action
  e.elapsed = 0
  e.windup = windup
  e.duration = duration
  e.from.copy(e.p)
  e.target.copy(target)
  e.aim = bearing(e.p, target)
  e.dashHit = false
  e.offset = 0
  e.cycle++
  g.cue(sound, e.p, e.boss ? 1.45 : 1)
}
// Every aimed shot flies twice as fast as in the area before: the moor's at double what is written beside the attack,
// the island's at four times. It stops at a speed that crosses a room in a fifth of a second, past which a shot could
// only be avoided by luck.
const FASTEST = 110
export const pace = (g: Pick<Run, 'area'>, speed: number) => min(FASTEST, speed * 2 ** g.area)
export function fan(
  g: Run,
  e: Enemy,
  n: number,
  spread: number,
  speed: number,
  power: number,
  style: Round['style'] = 'heat',
  target = e.target,
  origin = e.p,
) {
  speed = pace(g, speed)
  const yaw = bearing(origin, target),
    pitch = atan2(target.y - origin.y, distance(origin, target))
  for (let i = 0; i < n; i++) {
    const v = heading(yaw + spread * (i - 0.5 * (n - 1)), pitch).multiplyScalar(speed)
    g.projectiles.push({
      p: origin.clone(),
      v,
      damage: power * g.strength * (e.boss ? dread(g) : 1),
      life: min(6, 82 / speed),
      style,
      heavy: e.boss,
      by: named(e),
      radius: style === 'acid' ? 0.37 : style === 'shard' ? 0.28 : style === 'ice' ? 0.24 : 0.19,
    })
  }
  e.flash = 1
  g.cue(style === 'ice' ? 'freeze' : e.boss ? 'blast' : 'burst', origin, n > 3 ? 1 : 0.71)
}
export function zone(
  g: Run,
  kind: Hazard['kind'],
  from: V,
  to: V,
  radius: number,
  power: number,
  warn: number,
  duration: number,
  angle = 0,
  by = '',
) {
  g.hazards.push({
    kind,
    from: from.clone(),
    to: to.clone(),
    radius,
    power: power * g.strength,
    warn,
    age: 0,
    duration,
    hit: false,
    angle,
    by,
  })
}
export function impact(g: Run, e: Enemy, range: number, damage: number, stagger: number, origin = e.p) {
  if (e.dashHit || distance(origin, g.p) > range || abs(origin.y - g.chest.y) > max(1.69, range * 0.66)) return
  if (g.map.trace(origin, g.chest) < 0.96) return
  e.dashHit = true
  if (g.damage(damage * g.strength * (e.boss ? dread(g) : 1), origin, false, named(e))) {
    g.kick.addScaledVector(heading(bearing(origin, g.p)), stagger)
    g.sparks(g.chest, red, 9)
  }
}
/** Metres between the scavenger's feet and the floor under them. */
export function lift(g: Run) {
  return g.p.y - g.map.floorBelow(g.p.x, g.p.y + 0.15, g.p.z)
}
export function aimFoot(g: Run, p: V) {
  const point = p.clone()
  point.y = g.map.floorBelow(point.x, point.y + 0.15, point.z) + 0.1
  return point
}
/** How long an enemy sent against the scavenger takes to arrive: one that walks climbs out of the ground, and one that
 * flies drops from above. It can be shot meanwhile, and does nothing. */
export const ARRIVAL = 0.9
export function arrive(g: Run, e: Enemy) {
  land(g, e)
  e.arriving = ARRIVAL
}
function land(g: Run, e: Enemy) {
  const foot = plus(e.p, 0, -e.height)
  g.ring(foot, 0xff8058, e.size * 2.4, 0.6)
  if (e.flying) g.beam(plus(e.p, 0, 11), e.p, ember, 0.06, ARRIVAL * 0.7)
  g.cue('warp', e.p, 0.5)
}
// What a guardian calls up comes in its own colour, one after another: it throws a spark from its body in a high arc,
// a ring closes where that will land, and the spot breaks open as it does.
const summons: Partial<Record<Enemy['type'], { kind: Enemy['type']; n: [number, number, number]; tint: number }>> = {
  Bog: { kind: 'Crawler', n: [5, 7, 9], tint: 0xb6e35a },
  Mast: { kind: 'Shrike', n: [6, 8, 10], tint: 0x9de8ff },
  Halls: { kind: 'Soldier', n: [3, 4, 5], tint: 0xff5a5a },
  Remnant: { kind: 'Hunter', n: [4, 6, 7], tint: 0xffa04a },
  Core: { kind: 'Guard', n: [2, 3, 4], tint: 0xc79bff },
}
const FLIGHT = 0.7
const called = new WeakMap<Enemy, { from: V; tint: number; wait: number; thrown: boolean }>()
/** One step of arriving. Says whether it is still on its way. */
export function arriving(g: Run, e: Enemy, dt: number) {
  if (!e.arriving) return false
  const was = e.arriving
  const call = called.get(e)
  if (call) {
    const left = (call.wait -= dt),
      foot = plus(e.p, 0, 0.1 - e.height)
    if (!call.thrown && left <= FLIGHT) {
      call.thrown = true
      g.beam(
        call.from,
        e.flying ? e.p : foot,
        call.tint,
        0.22,
        FLIGHT,
        call.from
          .clone()
          .lerp(foot, 0.5)
          .add(new V(0, 13, 0)),
      )
      g.cue('heavyShot', call.from, 0.35)
    }
    // The ring draws in on the spot.
    if (Math.floor((left + dt) * 7) !== Math.floor(left * 7) && left > 0)
      g.ring(foot, call.tint, 0.8 + e.size * 1.6 * min(1.4, left), 0.24)
    if (left > 0) return true
    called.delete(e)
    g.beam(foot, plus(foot, 0, 15), call.tint, 0.5, 0.45)
    g.ring(foot, call.tint, e.size * 4, 0.5)
    g.sparks(plus(foot, 0, 0.3), call.tint, 22, 8)
    g.shake = max(g.shake, 0.07)
    land(g, e)
  }
  e.arriving = max(0, was - dt)
  // Earth outdoors and hot metal indoors, thrown up as it breaks through; a flash once it is here.
  if (!e.flying && Math.floor(was * 11) !== Math.floor(e.arriving * 11))
    g.sparks(plus(e.p, 0, 0.25 - e.height), g.area < Area.Halls ? 0x6a5236 : ember, 4, 3.4)
  if (!e.arriving) e.flash = 1
  return e.arriving > 0
}
// How many may be up against the scavenger at once before a guardian calls no more.
const CROWD = 16
/** A guardian calls up its own kind round itself. Called up in numbers, each has two thirds of the usual life. */
export function summon(g: Run, e: Enemy, share = 1) {
  const s = summons[e.type]
  if (!s) return
  const n = Math.round(s.n[e.phase] * share),
    offset = g.rnd() * TAU
  let sent = 0
  for (let i = 0; i < n * 2 && sent < n && g.foes.filter((f) => f.alert && f.life > 0 && !f.boss).length < CROWD; i++) {
    const p = e.home.clone().addScaledVector(heading(offset + (i * TAU) / n), (i < n ? 10 : 15) + 5 * g.rnd())
    p.y = g.map.ground(p.x, p.z)
    if (p.y < -4 || g.map.resolve(p, 0.6, 1.7, 0.18) > p.y + 0.5) continue
    const next = g.spawn(s.kind, p)
    next.alert = true
    next.hidden = false
    next.life = next.max *= 2 / 3
    next.arriving = ARRIVAL
    called.set(next, {
      from: plus(e.p, 0, e.size * 0.6),
      tint: s.tint,
      wait: FLIGHT + 0.25 + 0.13 * sent++,
      thrown: false,
    })
  }
  if (!sent) return
  // The guardian's own part of it: rings run out from its feet and light goes up through it.
  const foot = plus(e.p, 0, 0.2 - e.height)
  for (let k = 1; k <= 3; k++) g.ring(foot, s.tint, e.size * 2 * k, 0.4 + 0.22 * k)
  g.beam(foot, plus(e.p, 0, 24), s.tint, 0.9, 0.7)
  g.sparks(e.p, s.tint, 40, 12)
  g.cue('warp', e.p, 1.4)
  g.shake = max(g.shake, 0.16)
}
// Contact with a capsule projected onto a projectile's swept segment.
function pointOn(a: V, b: V, p: V) {
  const axis = b.clone().sub(a)
  return a.clone().addScaledVector(axis, clamp(p.clone().sub(a).dot(axis) / max(0.00001, axis.lengthSq())))
}
// Closest approach of a segment to the scavenger's upright capsule. First
// try its vertical axis. Outside that interval the nearest point is on a
// rounded end. This lets the player actually fly over a low sweeping beam.
function touchesPilot(a: V, b: V, p: V, radius: number) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z
  const x = p.x - a.x,
    z = p.z - a.z
  const flat = dx * dx + dz * dz
  const along = x * dx + z * dz
  let t = clamp(along / max(flat, 1e-10))
  const low = p.y + 0.43 - a.y,
    high = p.y + 1.49 - a.y
  const height = clamp(dy * t, low, high)
  if (dy * t !== height) t = clamp((along + height * dy) / max(flat + dy * dy, 1e-10))
  const gap = dy * t - clamp(dy * t, low, high)
  if ((x - t * dx) ** 2 + gap * gap + (z - t * dz) ** 2 > (0.43 + radius) ** 2) return
  return a.clone().lerp(b, t)
}
export function rounds(g: Run, dt: number) {
  const chest = g.chest
  let keep = 0
  for (const b of g.projectiles) {
    b.life -= dt
    if (b.life < 0) continue
    const before = b.p.clone()
    b.p.addScaledVector(b.v, dt)
    const wall = g.map.trace(before, b.p, b.radius * 0.48)
    const cold = b.style === 'ice'
    // It goes as far as the wall, and hits whatever stands in front of that first.
    if (wall < 1) b.p.lerpVectors(before, b.p, wall)
    const fly = () => {
      if (wall < 1) g.sparks(b.p, cold ? frost : red, 5, 3.4)
      else g.projectiles[keep++] = b
    }
    if (b.p.distanceToSquared(chest) > 100) {
      fly()
      continue
    }
    // The Barrier holds only so many at once: a guardian's fire wears it down twice as fast.
    const toll = b.heavy ? 2 : 1
    if (g.counts[Bot.Barrier] && g.ward >= toll && b.v.dot(g.facing) < -b.v.length() * 0.25) {
      const zone = chest.clone().addScaledVector(g.facing, 1.12)
      const rel = pointOn(before, b.p, zone).sub(zone)
      if (abs(rel.dot(g.facing)) < 0.35 && rel.length() < 1.48 + g.counts[Bot.Barrier] * 0.23) {
        g.ward -= toll
        g.sparks(b.p, 0x74ffe0, 8)
        for (const d of g.fleet) if (d.type === Bot.Barrier) d.pulse = 1
        g.cue('block', b.p)
        // A level 3 Barrier sends it back.
        const by = mastered(g, Bot.Barrier),
          back = by && g.nearest(b.p, 45)
        if (back) {
          g.beam(b.p, back.p, 0x74ffe0, 0.06, 0.16)
          g.hit(back, b.damage * trick(by!, 0, 1.5, 4.5), b.p)
        }
        continue
      }
    }
    const drone = g.fleet.find(
      (d) => d.hp > 0 && !astray(g, d) && pointOn(before, b.p, d.p).distanceToSquared(d.p) < (0.36 + b.radius) ** 2,
    )
    if (drone) {
      g.damageBot(drone, b.damage)
      continue
    }
    const point = touchesPilot(before, b.p, g.p, b.radius)
    if (point) {
      g.damage(b.damage, before, cold, b.by)
      g.sparks(point, cold ? frost : red, 7)
      continue
    }
    fly()
  }
  // A shot sent back that brings a guardian down clears every other out of the air at once.
  g.projectiles.length = min(keep, g.projectiles.length)
}

export function hazardLine(h: Hazard, map?: Landscape) {
  const f = clamp((h.age - h.warn) / h.duration)
  if (h.kind === 'sweep' || h.kind === 'ray') {
    const end = h.to.clone()
    if (h.kind === 'sweep') {
      const a = bearing(h.from, h.to) + f * h.angle
      end.copy(h.from).addScaledVector(heading(a), distance(h.from, h.to))
    }
    if (map) end.lerpVectors(h.from, end, map.trace(h.from, end))
    return [h.from, end]
  }
  if (h.kind === 'wall') {
    const p = h.from.clone().lerp(h.to, Math.sin(f * PI))
    const right = heading(bearing(h.from, h.to) + PI / 2)
    return [p.clone().addScaledVector(right, -h.radius), p.clone().addScaledVector(right, h.radius)]
  }
  return [h.from, h.to]
}
// What a blast throws up: the bog's own are peat, the sea monster's are water, and the rest are fire.
const strewn = (g: Run, p: V) =>
  g.boss?.type === 'Bog'
    ? 'mud'
    : g.map.water(p.x, p.z) > g.map.ground(p.x, p.z) ||
        g.foes.some((e) => e.type === 'Sea' && e.life > 0 && distance(e.p, p) < 32)
      ? 'spray'
      : 'fire'
// How high the feet must be for a shockwave or a low sweep to pass under them: a plain jump is over it for 0.6 s.
const HOP = 0.69
export function hazards(g: Run, dt: number) {
  let keep = 0
  for (const h of g.hazards) {
    const previous = h.age
    h.age += dt
    const f = (h.age - h.warn) / h.duration
    if (f >= 1) continue
    g.hazards[keep++] = h
    if (f < 0) continue
    const [from, to] = hazardLine(h, g.map)
    // One with no warning goes off on its first step.
    if (previous < h.warn || !previous) {
      const blast = h.kind === 'blast'
      g.cue(h.kind === 'wall' ? 'grind' : blast ? 'blast' : 'shock', from, 1.1)
      g.sparks(from, red, blast ? 25 : 8, blast ? 9 : 6)
      if (blast) {
        g.ring(from, red, h.radius, 0.41)
        g.boom(plus(from, 0, h.radius * 0.25), h.radius * 0.42, strewn(g, from))
        // A blast catches the swarm as well as the scavenger.
        let caught = 0
        for (const d of g.fleet)
          if (d.hp > 0 && caught < 3 && abs(d.p.y - from.y) < 3.5 && distance(d.p, from) < h.radius + 0.6) {
            g.damageBot(d, h.power * 0.35)
            caught++
          }
      }
      if (distance(from, g.p) < 12) g.shake = max(g.shake, 0.144)
    }
    if (h.hit) continue
    if (h.kind === 'ray' || h.kind === 'sweep') {
      if (h.low && !g.grounded && g.p.y > g.map.ground(g.p.x, g.p.z) + HOP) continue
      if (!touchesPilot(from, to, g.p, h.radius) || g.map.trace(from, g.chest) < 0.98) continue
      h.hit = true
      g.damage(h.power, from, false, h.by)
      continue
    }
    const q = pointOn(from, to, g.p)
    const gap = distance(q, g.p),
      r = h.kind === 'wall' ? 1.55 : h.radius
    const close = h.kind === 'wave' ? abs(gap - r * f) < 0.88 : gap <= r + 0.35
    if (!close) continue
    if (h.kind === 'wave' && g.p.y > g.map.ground(g.p.x, g.p.z) + HOP) continue
    if (h.kind === 'blast' && abs(g.p.y - q.y) > 2.7) continue
    if (h.kind === 'wall') {
      if (g.p.y > 4.45 || g.dash > 0) {
        // Dashing through a wall counts as dodging it.
        if (g.dash > 0 && !g.evades++) g.evaded = q.clone()
        h.hit = true
        continue
      }
      const pushed = heading(bearing(h.from, h.to) + (f > 0.5 ? PI : 0))
      g.kick.addScaledVector(pushed, 19)
    }
    h.hit = true
    g.damage(h.power, from, false, h.by)
  }
  g.hazards.length = min(keep, g.hazards.length)
}
