import { bearing, distance, heading, max, min, plus, type V } from './math'
import { relic } from './catalog'
import { pursue } from './encounters'
import { astray } from './retriever'
import type { Kind } from '../ui/map'
import type { Drone, Enemy, Run } from './session'

// What comes for the drones instead of the scavenger, one kind to an area from the island on, and seldom: the mast is
// the only guardian that calls them up by the dozen. Each is met with a different answer, and shooting it always is one.
//
//   Shrike  the island: dives through a drone, climbs away, comes round again
//   Swarm   the halls: a shard of data that hangs on the nearest drone and grinds it down (encounters.ts)
//   Claw    the assembly room: a loose crane that hooks one drone, winches it in and crushes it unless it is shot off
//   Leech   the mothership: rides a drone, which cannot fire while it drains
//
// None of them can touch a guardian's drone or one of the shop's. With no other drone left they go for the scavenger.
export const raiders: (Kind | undefined)[] = [undefined, undefined, 'Shrike', 'Swarm', 'Claw', 'Leech']

const red = 0xff5a3c,
  amber = 0xffb04a,
  sick = 0xc8ff5a

const huntable = (g: Run, d: Drone) => d.hp > 0 && !relic(d.type) && !astray(g, d)
function nearest(g: Run, at: V, taken = false) {
  let found: Drone | undefined,
    near = 1e9
  for (const d of g.fleet) {
    if (!huntable(g, d) || (taken && (d.snared || g.foes.some((f) => f.life > 0 && f.locked === d)))) continue
    const r = d.p.distanceToSquared(at)
    if (r < near) {
      near = r
      found = d
    }
  }
  return found
}
export function letGo(g: Run, e: Enemy, wait: number) {
  if (e.locked) {
    e.locked.snared = false
    g.cue('break', e.p, 0.7)
    g.sparks(e.p, amber, 9, 4)
  }
  e.locked = undefined
  e.cd = wait
}
// Whether the drone it has hold of is still there to be held.
const held = (g: Run, e: Enemy) => !!e.locked && e.locked.hp > 0 && g.fleet.includes(e.locked)

export function raid(g: Run, e: Enemy, dt: number) {
  if (e.type === 'Shrike') shrike(g, e, dt)
  else if (e.type === 'Claw') claw(g, e, dt)
  else leech(g, e, dt)
}

function shrike(g: Run, e: Enemy, dt: number) {
  const prey = nearest(g, e.p),
    at = prey?.p ?? g.chest,
    a = bearing(e.p, at)
  // Climbing away from its last pass, wide of the shoulder it dived over.
  if (e.special > 0) {
    e.special -= dt
    pursue(g, e, dt, 8.6, a + (e.uid % 2 ? 1 : -1) * 2.2, max(4.6, at.y - g.p.y + 3.2))
    return
  }
  const d = e.p.distanceTo(at)
  // It hangs over them until its turn comes, then drops.
  if (e.cd > 0) return pursue(g, e, dt, 6.4, a + (e.uid % 2 ? 1.5 : -1.5) * min(1, 6 / max(1, d)), at.y - g.p.y + 3)
  pursue(g, e, dt, 11, a, at.y - g.p.y)
  if (d > 1.5) return
  if (prey) g.damageBot(prey, 9 * g.strength)
  else g.damage(4.6 * g.strength, e.p)
  g.beam(plus(at, 0, 0.7), plus(at, 0, -0.5), red, 0.09, 0.16)
  g.sparks(at, red, 7, 5)
  g.cue('swing', e.p, 0.7)
  e.flash = 1
  e.special = 1 + 0.5 * g.rnd()
  e.cd = e.special + 0.7 + 0.6 * g.rnd()
}

function claw(g: Run, e: Enemy, dt: number) {
  if (e.locked) {
    const d = e.locked
    if (!held(g, e)) return letGo(g, e, 2.2)
    // Shot hard enough, it drops what it holds. Stunned, too (awake, encounters.ts).
    if (e.special - e.life > e.max * 0.3 || distance(e.p, g.p) > 44) return letGo(g, e, 4)
    d.snared = true
    d.cd = max(d.cd, 0.6)
    // Up and away from the scavenger, reeling as it goes.
    pursue(g, e, dt, 2.6, bearing(g.p, e.p), 6)
    const hook = plus(e.p, 0, -1.5),
      gap = hook.sub(d.p),
      far = gap.length()
    d.p.addScaledVector(gap, min(1, (dt * 7) / max(0.01, far)))
    if (far > 1.2) g.beam(plus(e.p, 0, -0.5), d.p, amber, 0.05, 0.05)
    if (e.cool <= 0) {
      e.cool = 0.55
      if (far < 1.6) {
        g.damageBot(d, 13 * g.strength)
        g.cue('grind', e.p, 0.6)
        e.flash = 1
      }
    }
    return
  }
  const prey = nearest(g, e.p, true)
  if (!prey) {
    // Nothing to lift: it swings its hook at the scavenger.
    pursue(g, e, dt, 4.4, bearing(e.p, g.p), 1.7)
    if (e.cd <= 0 && e.p.distanceTo(g.chest) < 2.4) {
      g.damage(9 * g.strength, e.p)
      g.cue('swing', e.p)
      e.flash = 1
      e.cd = 1.5
    }
    return
  }
  const d = e.p.distanceTo(prey.p)
  pursue(g, e, dt, d > 7 ? 4.9 : 1.2, bearing(e.p, prey.p), prey.p.y - g.p.y + 2.4)
  if (e.cd > 0 || d > 9 || g.map.trace(e.p, prey.p) < 0.97) return
  e.locked = prey
  e.special = e.life
  e.cool = 0.9
  prey.snared = true
  g.beam(e.p, prey.p, amber, 0.12, 0.3)
  g.cue('latch', prey.p, 1.1)
  g.tell('A drone is being taken')
}

function leech(g: Run, e: Enemy, dt: number) {
  if (e.locked) {
    const d = e.locked
    if (!held(g, e)) return letGo(g, e, 1)
    if (e.special - e.life > e.max * 0.3) return letGo(g, e, 3)
    e.p.copy(d.p).add(heading(e.seed + g.t * 0.8).multiplyScalar(0.42))
    e.p.y += 0.3
    // Drained, it cannot fire or do its work.
    d.cd = max(d.cd, 0.4)
    if (e.cool <= 0) {
      e.cool = 0.6
      g.damageBot(d, 6.5 * g.strength)
      g.sparks(d.p, sick, 4, 3)
      g.cue('suck', d.p, 0.45)
      e.flash = 1
    }
    return
  }
  const prey = nearest(g, e.p, true),
    at = prey?.p ?? g.chest
  pursue(g, e, dt, 8.2, bearing(e.p, at), at.y - g.p.y + (e.cd > 0 ? 2 : 0))
  if (e.cd > 0 || e.p.distanceTo(at) > 1.3) return
  if (prey) {
    e.locked = prey
    e.special = e.life
    e.cool = 0.5
    g.cue('latch', e.p, 0.7)
  } else {
    g.damage(4 * g.strength, e.p)
    g.cue('suck', e.p, 0.7)
    e.flash = 1
    e.cd = 1.1
  }
}
/** How a raider leans into what it does, for its drawing. */
export const diving = (e: Enemy) => e.type === 'Shrike' && e.special <= 0 && e.cd <= 0
