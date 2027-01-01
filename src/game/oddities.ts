import { V, abs, arc, atan2, bearing, clamp, cos, distance, heading, max, min, plus, sin } from './math'
import { relic } from './catalog'
import { leap, pursue, recover } from './encounters'
import { lens } from '../render/framing'
import type { Kind } from '../ui/map'
import { within } from './range'
import { astray } from './retriever'
import { aimFoot, begin, fan, impact, lift } from './ordnance'
import { type Drone, type Enemy, release, type Run } from './session'

// What lives in the places off the way, one kind to a place and none of it met anywhere else. Each breaks a rule
// that everything else keeps, and each has an answer other than shooting at it harder.
//
//   Listener  the cave: blind. It goes for the last sound it heard, so a noise made and left is a trap for it
//   Stone     the ring round the grave: moves only while nobody looks at it, and is hard as stone while they do
//   Snapper   the glass garden: rooted. It swallows drones, and they come out alive if it is killed in time
//   Jammer    the cooling plant: the gun is dead in its sight, so the drones have to kill it
//   Crate     the carrier's hold: a crate until it is reached for. It bites off some scrap and runs with it
//   Double    the practice street: does what the scavenger does. It shoots when they shoot
//   Traitor   the bones on the island: a wrecked drone that joins the swarm, and shoots the scavenger in the back
export const odds = new Set<Kind>(['Listener', 'Stone', 'Snapper', 'Jammer', 'Crate', 'Double', 'Traitor'])
const tips: Partial<Record<Kind, string>> = {
  Listener: 'It is blind. It goes for the last thing it heard',
  Stone: 'It moves only when you look away',
  Snapper: 'It eats drones. Kill it to get them back',
  Jammer: 'Your gun is dead near it. Your drones are not',
  Crate: 'It took your scrap. Kill it to get it back',
  Double: 'It shoots when you shoot',
  Traitor: 'One of your drones is not yours. Its light blinks red',
}
function warn(g: Run, e: Enemy) {
  if (g.met.has(e.type)) return
  g.met.add(e.type)
  g.tell(tips[e.type]!, 5)
}

export function odd(g: Run, e: Enemy, dt: number) {
  switch (e.type) {
    case 'Listener':
      return listener(g, e, dt)
    case 'Stone':
      return stone(g, e, dt)
    case 'Snapper':
      return snapper(g, e, dt)
    case 'Jammer':
      return jammer(g, e, dt)
    case 'Crate':
      return crate(g, e, dt)
    case 'Double':
      return double(g, e, dt)
    case 'Traitor':
      return traitor(g, e, dt)
  }
}

// ---- The cave listener

/** How far off the scavenger is heard, in metres, for what they are doing now. Walking, they are all but silent. */
function noise(g: Run) {
  if (g.recoil > 1.6) return 70
  if (g.recoil > 0.85) return 48
  if (g.dash > 0) return 20
  if (g.run > 0.5 && g.velocity.length() > 5) return 20
  if (!g.grounded && lift(g) > 0.4) return 14
  return g.velocity.length() > 1 ? 3.6 : 1.6
}
/** Whether it hears them now. It keeps the place it heard, and nothing else about them. */
export function listen(g: Run, e: Enemy) {
  if (e.p.distanceTo(g.chest) > noise(g) || g.death) return false
  e.heard ??= new V()
  e.heard.copy(g.chest)
  e.keen = g.t + 5
  return true
}
const CLICK = 2.4
function listener(g: Run, e: Enemy, dt: number) {
  const hears = listen(g, e)
  if (distance(e.p, g.p) < 24) warn(g, e)
  if (e.action === 'lunge') {
    const f = (e.elapsed - e.windup) / e.duration
    if (f < 0) return
    if (e.elapsed - dt * (e.rate ?? 1) < e.windup) g.cue('screech', e.p, 1.1)
    leap(g, e, clamp(f), 1.1)
    impact(g, e, 2.7, 17, 12)
    if (f < 1) return
    const hit = e.dashHit
    recover(e, hit ? 1.5 : 0.4)
    g.ring(aimFoot(g, e.p), 0xe9d9b8, 5.2, 0.45)
    g.sparks(plus(e.p, 0, 0.3 - e.height), 0x8d8a80, 18, 6)
    g.shake = max(g.shake, distance(e.p, g.p) < 14 ? 0.12 : 0)
    g.cue('blast', e.p, 0.6)
    // It came down on nothing, head first.
    if (!hit) e.stun = 2.1
    e.keen = min(e.keen ?? 0, g.t + 1.2)
    return
  }
  // The clicks it finds its way by: a scavenger who stands in one, near and in the open, is heard.
  if (e.cool <= 0) {
    e.cool = CLICK
    e.flash = 1
    g.ring(plus(e.p, 0, 0.4), 0xbfe9ff, 7, 0.7)
    g.cue('ready', e.p, 0.7)
    if (e.p.distanceTo(g.chest) < 6.5 && g.map.trace(e.p, g.chest) > 0.96) {
      e.heard ??= new V()
      e.heard.copy(g.chest)
      e.keen = g.t + 3
    }
  }
  const at = e.heard
  if (!at || (e.keen ?? 0) < g.t) {
    // Nothing to go on: it casts about, turning its head from side to side.
    const way = distance(e.p, e.home) > 9 ? bearing(e.p, e.home) : e.seed + g.t * 0.3 + 1.6 * sin(g.t * 0.41 + e.seed)
    e.yaw += arc(e.yaw, way) * clamp(dt * 2)
    pursue(g, e, dt, 1.9, way)
    return
  }
  const d = distance(e.p, at),
    way = bearing(e.p, at)
  e.yaw += arc(e.yaw, way) * clamp(dt * 8)
  e.look += (atan2(at.y - e.p.y, max(2, d)) - e.look) * clamp(dt * 7)
  if (e.cd <= 0 && d > 2.2 && d < 17 && g.map.trace(e.p, at) > 0.9) {
    // It goes for the spot, never for the scavenger: whoever has left it by the time it lands is safe.
    begin(g, e, 'lunge', 0.62, clamp(d / 21, 0.34, 0.8), at, 'snarl')
    return
  }
  if (d < 2.2 && !hears) {
    // There, and nobody is. It noses about the place.
    e.keen = min(e.keen ?? 0, g.t + 0.7)
    return
  }
  pursue(g, e, dt, 6.6, way)
}

// ---- The walking stones

/** Whether any of it can be seen in the picture now. */
export function watched(g: Run, e: Enemy) {
  const v = e.p.clone().sub(g.eye),
    up = (lens(g.aspect) * Math.PI) / 360,
    side = Math.atan(Math.tan(up) * g.aspect),
    d = v.length(),
    slack = e.size / max(1.5, d)
  if (d > 60) return false
  if (abs(arc(g.viewYaw, atan2(v.x, -v.z))) > side + slack) return false
  if (abs(atan2(v.y, Math.hypot(v.x, v.z)) - g.viewPitch) > up + slack) return false
  return g.map.trace(g.eye, e.p) > 0.97 || g.map.trace(g.eye, plus(e.p, 0, e.height * 0.8)) > 0.97
}
/** One step of being a stone. True while it is one: it neither turns nor moves, nor finishes a blow it has begun. */
export function petrified(g: Run, e: Enemy) {
  const was = e.still
  // Once it has thrown itself, looking is too late.
  e.still = !(e.action === 'crush' && e.elapsed >= e.windup) && watched(g, e)
  if (e.still && !was) {
    e.action = 'none'
    e.elapsed = 0
    e.move = 0
    e.cd = max(e.cd, 0.25)
    if (distance(e.p, g.p) < 16) g.cue('land', e.p, 0.5)
  }
  if (e.still && distance(e.p, g.p) < 26) warn(g, e)
  return e.still
}
function stone(g: Run, e: Enemy, dt: number) {
  const d = distance(e.p, g.p)
  // How far its arms have come up, for whoever turns to look (oddWild.ts).
  e.special = clamp(1 - (d - 2.6) / 11)
  if (e.action === 'crush') {
    if (e.elapsed < e.windup) {
      e.target.copy(g.chest)
      return
    }
    const f = release(e)
    leap(g, e, clamp(f / 0.7) * 0.86, 0.9)
    if (f > 0.7 && !e.dashHit) {
      impact(g, e, 3, 16, 13)
      e.dashHit = true
      g.ring(aimFoot(g, e.p), 0xcfc8b4, 4, 0.4)
      g.cue('blast', e.p, 0.55)
      g.shake = max(g.shake, 0.09)
    }
    if (e.elapsed > e.windup + e.duration) recover(e, 1.1)
    return
  }
  // The camera rides a few metres behind the scavenger, so it would be seen before it could touch them: from just
  // outside the picture it throws itself. A look round while it gathers itself still stops it.
  if (e.cd <= 0 && d < 6.4) return begin(g, e, 'crush', 0.6, 0.55, g.chest, 'grind')
  pursue(g, e, dt, 7.8, bearing(e.p, g.p))
  // Stone dragged over stone: the only warning of one behind.
  if (e.cool <= 0 && e.move > 0.3) {
    e.cool = 0.42
    g.cue('grind', e.p, clamp(1.1 - d / 30, 0.15, 0.8))
    g.sparks(plus(e.p, 0, 0.1 - e.height), 0x9b988c, 3, 2)
  }
}
/** What a blow leaves for the body under it: little on a stone that is being looked at, unless it is a heavy shot. */
export function glance(g: Run, e: Enemy, n: number) {
  if (e.type !== 'Stone' || !e.still) return n
  if (e.cracked) {
    e.cracked = false
    g.cue('break', e.p, 1)
    g.sparks(e.p, 0xb9b2a6, 24, 8)
    return n * 1.25
  }
  if (g.rnd() < 0.4) g.cue('armor', e.p, 0.5)
  g.sparks(e.p, 0xb9b2a6, 3, 4)
  return n * 0.3
}

// ---- The drone snapper

const edible = (g: Run, d: Drone) => d.hp > 0 && !relic(d.type) && !d.snared && !astray(g, d)
/** How long a swallowed drone lasts, in seconds, and how many go down before it is full. */
export const DIGEST = 13
export const FULL = 3
function snapper(g: Run, e: Enemy, dt: number) {
  const belly = (e.belly ??= [])
  // What is inside goes with it, and is worn away.
  for (let i = belly.length - 1; i >= 0; i--) {
    const d = belly[i]
    if (!d.snared || d.hp <= 0 || !g.fleet.includes(d)) {
      belly.splice(i, 1)
      continue
    }
    d.snared = true
    d.cd = max(d.cd, 0.5)
    const a = g.t * 0.7 + i * 2.1
    d.p.set(e.p.x + cos(a) * 0.45, e.p.y - 0.9 + 0.12 * sin(g.t * 2 + i), e.p.z + sin(a) * 0.45)
    d.yaw += dt * 1.3
  }
  if (belly.length && e.cool <= 0) {
    e.cool = 1
    for (const d of [...belly]) g.damageBot(d, d.shield + (g.botHealth / DIGEST) * (1 + 0.25 * (d.level - 1)))
    g.cue('suck', e.p, 0.35)
  }
  const d = distance(e.p, g.p)
  if (d < 24 && (belly.length || g.fleet.length)) warn(g, e)
  if (e.action === 'grip') {
    const prey = e.locked,
      gone = !prey || !edible(g, prey) || !g.fleet.includes(prey)
    if (e.elapsed < e.windup) {
      if (!gone) e.target.copy(prey.p)
      return
    }
    if (!e.dashHit) {
      e.dashHit = true
      g.cue('swing', e.p, 0.9)
      if (gone || e.p.distanceTo(prey.p) > 17 || g.map.trace(e.p, prey.p) < 0.95) e.locked = undefined
      else {
        prey.snared = true
        g.cue('latch', prey.p, 1.1)
        g.sparks(prey.p, 0xe8589a, 14, 5)
      }
    }
    const f = release(e)
    // Taken out of its grip, on the drones' screen or by a Fixer.
    if (e.locked && (!e.locked.snared || !g.fleet.includes(e.locked))) e.locked = undefined
    if (e.locked) {
      e.locked.p.lerpVectors(e.target, plus(e.p, 0, 0.5), clamp((f - 0.25) / 0.75) ** 2)
      if (f >= 1) {
        belly.push(e.locked)
        e.locked = undefined
        g.cue('suck', e.p, 1)
        g.tell(belly.length > 1 ? `${belly.length} drones swallowed` : 'Drone swallowed')
      }
    }
    if (f >= 1) recover(e, belly.length < FULL ? 2.7 : 1)
    return
  }
  if (e.action === 'volley') {
    if (e.elapsed < e.windup) return
    if (!e.dashHit) {
      e.dashHit = true
      fan(g, e, 5, 0.17, 5, 5, 'acid', g.chest)
    }
    if (release(e) >= 1) recover(e, 2)
    return
  }
  if (e.cd > 0) return
  let prey: Drone | undefined,
    near = 16
  if (belly.length < FULL)
    for (const o of g.fleet) {
      const r = o.p.distanceTo(e.p)
      if (!edible(g, o) || r > near || g.map.trace(e.p, o.p) < 0.97) continue
      prey = o
      near = r
    }
  // Rooted, it cannot come to them: it spits at whatever it can see.
  if (prey) {
    begin(g, e, 'grip', 0.75, 0.6, prey.p, 'snarl')
    e.locked = prey
  } else if (within(e.p, g.p) && g.map.trace(e.p, g.chest) > 0.95) begin(g, e, 'volley', 0.7, 0.4, g.chest, 'suck')
}
/** Whatever it had swallowed comes out again, shaken but whole. */
export function disgorge(g: Run, e: Enemy) {
  for (const [i, d] of (e.belly ?? []).entries()) {
    if (d.hp <= 0) continue
    d.snared = false
    d.p.copy(e.p).add(heading(i * 2.1).multiplyScalar(1.4))
    d.p.y += 0.8
    d.hp = max(d.hp, g.botHealth * 0.35)
    d.pulse = 1
    g.beam(e.p, d.p, 0x72fdd4, 0.06, 0.4)
    g.cue('online', d.p, 0.6)
  }
  if (e.belly?.length) g.tell(e.belly.length > 1 ? 'Drones freed' : 'Drone freed')
  e.belly = undefined
}

// ---- The gun jammer

/** How far its magnet reaches, how long it holds, and how long it then has to cool, when the gun works again. */
const HUSH = 23
const HOLDS = 7,
  COOLS = 3.2
export const magnetic = (e: Enemy) => (e.special ?? 0) > 0
function jammer(g: Run, e: Enemy, dt: number) {
  const d = distance(e.p, g.p),
    sees = g.map.trace(e.p, g.chest) > 0.93
  // Seconds it still holds, then, below nothing, seconds it still cools.
  if (!e.special) e.special = HOLDS
  const was = e.special
  e.special -= dt
  if (was > 0 && e.special <= 0) {
    g.cue('cool', e.p, 0.9)
    g.sparks(plus(e.p, 0, 1), 0xffc27a, 12, 4)
  }
  if (e.special <= -COOLS) {
    e.special = HOLDS
    g.ring(e.p, 0x8fb4ff, HUSH * 0.7, 0.8)
    g.cue('warp', e.p, 0.8)
  }
  const on = magnetic(e)
  if (on && sees && d < HUSH) {
    g.hush = 0.25
    warn(g, e)
    // What holds the gun is seen to: arcs from one pole of the magnet and then the other.
    if (Math.floor(g.t * 7) !== Math.floor((g.t - dt) * 7)) {
      const k = Math.floor(g.t * 7) % 2 ? 1 : -1,
        pole = plus(e.p, k * cos(e.yaw) * 0.62 + sin(e.yaw) * 1.1, 0.75, k * sin(e.yaw) * 0.62 - cos(e.yaw) * 1.1),
        mid = pole.clone().lerp(g.muzzle, 0.5)
      mid.y += 0.6 + g.rnd() * 0.8
      g.beam(pole, g.muzzle, 0xa9c6ff, 0.035, 0.13, mid)
    }
  }
  if (e.action === 'grip') {
    // The gun is steel, and the scavenger is holding it.
    const f = release(e)
    if (e.elapsed < e.windup) {
      e.target.copy(g.chest)
      return
    }
    if (f < 1 && g.dash <= 0 && g.immune <= 0 && sees && !e.dashHit && d > 2.6) {
      const pull = heading(bearing(g.p, e.p)).multiplyScalar(15 * dt)
      const to = g.p.clone().add(pull)
      if (g.map.ground(to.x, to.z) > g.p.y - 2.5) g.kick.addScaledVector(pull, 4.2)
    } else if (f < 1 && g.dash > 0) e.dashHit = true
    if (f >= 1) recover(e, 0.35)
    return
  }
  if (e.action === 'crush') {
    if (e.elapsed < e.windup) return
    if (!e.dashHit) {
      impact(g, e, 3.6, 15, 11)
      e.dashHit = true
      g.ring(aimFoot(g, e.p), 0x8fb4ff, 4.4, 0.4)
      g.cue('blast', e.p, 0.7)
      g.shake = max(g.shake, 0.1)
    }
    if (release(e) >= 1) recover(e, 1.5)
    return
  }
  if (e.cd <= 0 && d < 3.8 && sees) begin(g, e, 'crush', 0.55, 0.5, g.chest, 'grind')
  else if (e.cd <= 0 && on && sees && d < 19 && d > 6 && e.cool <= 0) {
    e.cool = 5
    begin(g, e, 'grip', 0.7, 0.75, g.chest, 'warp')
  } else if (d > 7 || !sees) pursue(g, e, dt, on ? 2.6 : 1.4, bearing(e.p, g.p))
}

// ---- The false crate

/** The most scrap one bite takes. */
export const BITE = 40
function crate(g: Run, e: Enemy, dt: number) {
  const d = distance(e.p, g.p)
  if (e.action === 'lunge') {
    const f = release(e)
    if (e.elapsed < e.windup) return
    leap(g, e, clamp(f), 1)
    const had = e.dashHit
    impact(g, e, 2.1, 8, 6)
    if (e.dashHit && !had && !e.loot) {
      const took = min(BITE, Math.ceil(g.scrap * 0.4))
      if (took) {
        g.scrap -= took
        e.loot = took
        e.fled = g.t + 11
        g.cue('pickup', e.p, 0.9)
        g.sparks(e.p, 0xffd27a, 20, 7)
        g.tell(`It took ${took} scrap`, 3)
      }
    }
    if (f >= 1) recover(e, e.loot ? 0.1 : 1.2)
    return
  }
  if (e.loot) {
    // Away with it, zigzagging, a little slower than a scavenger at a run.
    if (e.cool <= 0) {
      e.cool = 0.7 + 0.5 * g.rnd()
      e.offset = 0
      e.phase = g.rnd() * 1.6 - 0.8
    }
    warn(g, e)
    pursue(g, e, dt, 8.7, bearing(g.p, e.p) + e.phase)
    if (g.t > (e.fled ?? 0) && d > 16 && g.map.trace(e.p, g.chest) < 0.9) {
      // Out of sight, it is a crate again, somewhere else.
      e.hidden = true
      e.alert = false
      e.home.copy(e.p)
      e.move = 0
    }
    return
  }
  if (e.cd <= 0 && d < 9 && g.map.trace(e.p, g.chest) > 0.93) begin(g, e, 'lunge', 0.38, 0.45, g.chest, 'snarl')
  else pursue(g, e, dt, 5.6, bearing(e.p, g.p))
}
/** What it had taken, and as much again. */
export function repay(g: Run, e: Enemy) {
  if (!e.loot) return
  g.scrap += e.loot * 2
  g.tell(`${e.loot * 2} scrap back`)
  g.cue('pickup', e.p, 1)
  g.ring(e.p, 0xffd27a, 3, 0.5)
  e.loot = 0
}

// ---- The straw double

const ECHO = 0.34
function double(g: Run, e: Enemy, dt: number) {
  const d = distance(e.p, g.p),
    sees = g.map.trace(e.p, g.chest) > 0.95
  if (d < 26 && sees) warn(g, e)
  // As in a glass: what is done towards it, it does towards them, and what is done to one side it does to that side.
  const n = heading(bearing(g.p, e.p)),
    v = g.velocity.clone().setY(0),
    along = v.dot(n)
  v.addScaledVector(n, -2 * along)
  if (g.dash > 0 && e.cool <= 0) {
    e.cool = 0.7
    e.dodge = 0.2
    g.ring(e.p, 0xffb35c, 1.6, 0.28)
    g.cue('dash', e.p, 0.7)
  }
  const speed = min(9, v.length())
  if (slips(e)) pursue(g, e, dt, 21, speed > 1 ? atan2(v.x, -v.z) : e.yaw + 1.57)
  else if (speed > 0.8) pursue(g, e, dt, speed * 0.9, atan2(v.x, -v.z))
  else if (!sees || d > 20) pursue(g, e, dt, 3.4, bearing(e.p, g.p))
  // It jumps when they do.
  const high = g.grounded ? 0 : min(2.4, max(0, lift(g)))
  e.hop = (e.hop ?? 0) + (high - (e.hop ?? 0)) * clamp(dt * 12)
  // A shot for a shot, a moment behind. It never fires first.
  if (g.recoil > 0.86 && (e.special ?? 0) <= 0 && e.cd <= 0) {
    e.special = ECHO
    e.cd = 0.2
  }
  if ((e.special ?? 0) > 0) {
    e.special -= dt
    if (e.special <= 0 && sees)
      fan(g, e, 1, 0, 9, 5, 'heat', g.chest, plus(e.p, sin(e.yaw) * 0.8, 0.3, -cos(e.yaw) * 0.8))
  }
}
/** Nothing touches it while it dashes, any more than it would them. */
export const slips = (e: Enemy) => (e.dodge ?? 0) > 0

// ---- The traitor drone

/** How long it is seen for what it is once it has shot, or been shot, before it slips back in among the others. */
const BARE = 6
const BIDES = 5.5
/** A wreck like any other, until somebody comes to see to it. It takes the shape of a drone they have already. */
export function enlist(g: Run, e: Enemy) {
  e.alert = true
  e.guise = g.fleet.find((d) => d.hp > 0 && !relic(d.type))?.type ?? 0
  e.cd = BIDES + 2
  e.bare = 0
  g.cue('online', e.p, 1)
  g.ring(e.p, 0x72fdd4, 2.2, 0.5)
  g.tell('Drone online')
}
function unmask(g: Run, e: Enemy) {
  if (!e.hidden) return
  e.hidden = false
  e.bare = BARE
  warn(g, e)
}
// Whoever has seen through it can shoot it there and then, as it takes aim too. Drones never do.
function exposed(g: Run, e: Enemy) {
  if (g.recoil <= 0.86) return false
  const line = heading(g.viewYaw, g.viewPitch),
    to = e.p.clone().sub(g.eye),
    along = to.dot(line)
  if (along <= 0 || to.addScaledVector(line, -along).length() >= 0.75) return false
  unmask(g, e)
  e.stun = 1
  g.hit(e, 60, g.chest, true)
  g.cue('break', e.p, 0.8)
  return true
}
function traitor(g: Run, e: Enemy, dt: number) {
  const swoop = (to: V, k: number) => {
    // Never through a wall: over the scavenger's head if where it would be is out of sight of them.
    if (g.map.trace(g.chest, to) < 0.97) to = plus(g.p, 0, 2.9)
    const was = e.p.clone()
    e.p.lerp(to, 1 - Math.exp(-k * dt))
    const v = distance(was, e.p) / max(dt, 1e-3)
    // It cannot keep up with a scavenger any better than the others can.
    if (v > 24) e.p.lerpVectors(was, e.p, 24 / v)
    e.move = clamp(v / 8)
  }
  const back = g.viewYaw + Math.PI
  if (e.action === 'volley') {
    // In behind them, where the camera sees it and they do not.
    const f = e.elapsed / e.windup
    if (f < 1) {
      swoop(plus(g.p, 1.9 * sin(back + 0.35), 2.25, -1.9 * cos(back + 0.35)), 9)
      e.aim = bearing(e.p, g.p)
      e.target.copy(g.chest)
      if (exposed(g, e)) recover(e, BARE)
      return
    }
    // Three, one after another: a dash lets them all go by.
    const n = Math.floor(release(e) * 3)
    if (n >= e.cycle && n < 3) {
      e.cycle = n + 1
      if (!n) unmask(g, e)
      fan(g, e, 1, 0, 13, 7, 'heat', g.chest)
      g.sparks(e.p, 0xff5a4a, 6, 4)
    }
    if (release(e) >= 1) recover(e, BARE)
    return
  }
  if (e.hidden) {
    // One of the swarm: a little behind, and to the side it came from.
    const a = back + (e.uid % 2 ? 1.05 : -1.05)
    swoop(plus(g.p, 2.5 * sin(a), 2.35 + 0.16 * sin(g.t * 2.1 + e.seed), -2.5 * cos(a)), 3.4)
    e.yaw += arc(e.yaw, g.viewYaw) * clamp(dt * 5)
    if (exposed(g, e)) return
    if (e.cd <= 0 && !g.death && g.dash <= 0) {
      begin(g, e, 'volley', 0.95, 0.5, g.chest, 'ready')
      e.cycle = 0
    }
    return
  }
  // Found out: it keeps its distance and dodges about until they lose track of it.
  e.bare = (e.bare ?? 0) - dt
  const a = e.seed + g.t * 1.5 * (e.uid % 2 ? 1 : -1)
  swoop(plus(g.p, 7 * sin(a), 3 + 1.1 * sin(g.t * 2.7), -7 * cos(a)), 2.4)
  e.yaw += arc(e.yaw, bearing(e.p, g.p)) * clamp(dt * 7)
  if (e.bare <= 0) {
    e.hidden = true
    e.cd = BIDES + 2 * g.rnd()
    g.sparks(e.p, 0x72fdd4, 10, 4)
    g.cue('cool', e.p, 0.6)
  }
}
/** How red its light is: a blink now and then while it passes for a friend, full while it means harm. */
export const malice = (e: Enemy, t: number) =>
  !e.alert
    ? 0
    : !e.hidden
      ? 1
      : e.action === 'volley'
        ? clamp((e.elapsed / e.windup) * 1.6)
        : max(0, 1 - abs(((t * 0.42 + e.seed) % 1) - 0.08) / 0.07)
