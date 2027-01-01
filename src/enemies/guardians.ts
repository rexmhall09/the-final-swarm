import { Area, Bot } from '../game/ids'
import { named } from '../game/strains'
import {
  V,
  abs,
  arc,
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
} from '../game/math'
import { type Attack, BITE, enraged, type Enemy, RAGE, Run } from '../game/session'
import { ARENA } from '../game/arena'
import { relic } from '../game/catalog'
import { aimFoot, begin, dread, fan, impact, lift, pace, summon, zone } from '../game/ordnance'
import { within } from '../game/range'
import { frenzy, leap, pursue, recover } from '../game/encounters'
import { course } from '../game/nav'
import { unleash } from '../game/orders'
import { astray } from '../game/retriever'

// Every guardian, and the sea monster at the crossing, has its own set of attacks, each with a wind-up that shows
// what is coming. None of them can be waited out from the air or from far off: each one has an answer to a
// scavenger hanging under their Lift drones (a pounce, a pillar, a laser or a pulse that knocks the Lift drones out
// until they land), and to one keeping their distance. Everything can still be dodged: by a dash, a jump, a sprint
// or cover.
//
//   Bog      stomp (rings to jump), acid spit, pounce (onto them, or up through them in the air), peat geysers (a line
//            of pillars that runs at them and bends after them), call (its screech shakes Lift drones out)
//   Sea      grip (the scavenger or a drone, dragged to the sea), spouts (pillars where they are and where they are
//            going), slam (an arm crashes down on a marked spot and throws a ring along the causeway)
//   Mast     turret (a stream of shots at them), sweep (a low lantern ray round its foot), flak (shells that burst
//            into pillars where they are and ahead), grounding pulse (rings to jump, a shard fan, and its signal
//            knocks the Lift drones out)
//   Halls    volley (shard fans from its arms), rack walls (dash through), tracking laser (aimed at them, wherever
//            they are, one shot after another), pound (rides its gantry after them and drives pillars down on them)
//   Remnant  hunts them through the shelving: it knows roughly where they are and runs the aisles after them. In
//            reach, a blade flurry that takes most of a life; down an aisle, a rush that leaves it open, leading shots or
//            a laser fan; out of reach, a leap over the shelves to land near. Keep corners between, and let the
//            drones work.
//   Core     nova (rings of shards at a low height to jump and a high one to stay under, and one at a flier's height),
//            sweeping beams (low, and one at a flier's height), pillar rain, drain pulse (rings, shards, and it pulls
//            the power out of the Lift drones)

const frost = 0x9de8ff,
  ember = 0xff6a3d

// The share of full health a guardian gives back as it reaches each new stage.
const BREATH = 0.25
// Each guardian rests less between its attacks than the one before: the core three quarters as long as the bog.
const haste = (g: Run) => 1 - 0.06 * max(0, g.area - 1)

// How long the scavenger has been up off the ground, out of reach of what runs along it, as each guardian sees it.
const aloft = new WeakMap<Enemy, number>()
function watch(g: Run, e: Enemy, dt: number) {
  // Up on the shelving counts too: the Remnant's ground has no safe place over it.
  const high = (!g.grounded && lift(g) > 2.6) || (e.type === 'Remnant' && over(g, e) > 3.4)
  const t = aloft.get(e) ?? 0
  aloft.set(e, high ? t + dt : max(0, t - dt * 1.5))
}
/** Whether the scavenger has hung in the air long enough for this guardian to answer it. */
function airborne(e: Enemy) {
  return (aloft.get(e) ?? 0) > 1.15 - 0.25 * e.phase
}

/** The guardian whose ground this is, by name. */
const owner = (g: Run) => (g.boss ? named(g.boss) : '')

// A pillar: marked on the ground under where it will burst, then a column of fire as tall as a Lift drone carries,
// so it catches the scavenger on the ground or over it. Step or dash out of the circle.
function pillar(g: Run, at: V, r: number, power: number, warn: number, own = true, by = owner(g)) {
  const q = aimFoot(g, at)
  if (q.y < -4) return
  zone(g, 'blast', q, plus(q, 0, 9), r, power * (own ? dread(g) : 1), warn, 0.39, 0, by)
  // Seen from the air the mark on the ground is easy to miss: a thin line stands up out of it.
  if (lift(g) > 2) g.beam(plus(q, 0, 0.3), plus(q, 0, 11), ember, 0.07, warn)
}
// A straight laser from `from` through `at` and on to the far side of the fight. A thin line shows where it will
// go; dash or step off it before it fires. Cover stops it.
function lance(g: Run, from: V, at: V, width: number, power: number, warn: number, duration = 0.24) {
  const dir = at.clone().sub(from)
  if (dir.lengthSq() < 0.01) return
  dir.normalize()
  zone(
    g,
    'ray',
    from,
    from.clone().addScaledVector(dir, ARENA * 2),
    width,
    power * dread(g),
    warn,
    duration,
    0,
    owner(g),
  )
}
// The Lift drones carrying the scavenger lose their hold, and stay spent until the scavenger lands.
function grounding(g: Run, from: V, reach = 70) {
  if (g.grounded) return 0
  let n = 0
  for (const d of g.fleet) {
    if (d.type !== Bot.Lift || d.hp <= 0 || d.spent || distance(d.p, from) > reach) continue
    d.spent = true
    d.hurt = 1
    g.beam(from, d.p, frost, 0.11, 0.45)
    g.sparks(d.p, frost, 9, 4)
    n++
  }
  if (n) {
    g.ring(g.chest, frost, 3.4, 0.55)
    g.cue('zap', g.p, 1.3)
  }
  return n
}
// Where a guardian aims a stream of rounds: a little ahead of a moving scavenger, but short of where they will be when
// a round arrives. Its shots are too fast to step aside from once fired, so to keep moving has to be enough.
const trailing = (g: Run, e: Enemy, speed: number) => ahead(g, (0.3 * distance(e.p, g.p)) / pace(g, speed), g.chest)
// Where to aim at a scavenger on the move: where they will be this long from now.
const ahead = (g: Run, s: number, from = g.p) => from.clone().addScaledVector(g.velocity, s)
/** One burst of the mast's flak or the Remnant's volley. */
export function aimed(g: Run, e: Enemy, kind: 'turret' | 'volley', i: number) {
  if (kind === 'turret') {
    const origin = plus(e.p, cos(e.clock * 3) * 2, 1.15, sin(e.clock * 3) * 2)
    fan(g, e, i === 2 ? 3 : 1, 0.09, 22, 6.1, 'heat', trailing(g, e, 22), origin)
    // Two at once pass either side of a scavenger who keeps moving.
  } else fan(g, e, 1 + i, i === 1 ? 0.2 : 0.113, 27, 5.6, 'heat', trailing(g, e, 27))
}
function beat(e: Enemy, f: number, n: number) {
  if (e.offset >= n || f * n < e.offset) return false
  e.offset++
  return true
}
// Inside the closed ground, with room to land.
function inside(e: Enemy, q: V, margin = 6) {
  const dx = q.x - e.home.x,
    dz = q.z - e.home.z,
    d = hypot(dx, dz),
    r = ARENA - margin
  if (d > r) {
    q.x = e.home.x + (dx * r) / d
    q.z = e.home.z + (dz * r) / d
  }
  return q
}

// A pounce up through a scavenger in the air: the arc peaks where they hang, then comes down past them.
// It aims where they will be when it gets there, and keeps aiming through its crouch until the last quarter second:
// a flier who keeps going the same way is caught, one who turns or dashes then is not.
const vaults = new WeakMap<Enemy, { peak: number; h: number; past: number }>()
function vault(g: Run, e: Enemy, past: number, lead: number) {
  const mid = ahead(g, lead)
  const dir = heading(bearing(e.p, mid))
  const land = inside(e, mid.clone().addScaledVector(dir, past))
  if (g.map.ground(land.x, land.z) < -4) land.copy(mid)
  const whole = max(1, distance(e.p, land))
  const peak = clamp(distance(e.p, mid) / whole, 0.3, 0.85)
  const h = max(2, g.chest.y - (g.map.ground(mid.x, mid.z) + e.height) + 0.3)
  vaults.set(e, { peak, h, past })
  return aimFoot(g, land)
}
function arcTo(g: Run, e: Enemy, u: number, reach: number, damage: number) {
  const v = vaults.get(e)
  if (!v) return
  leap(g, e, u, 0)
  const { peak, h } = v
  e.p.y += h * (u < peak ? sin(((u / peak) * PI) / 2) : cos((((u - peak) / (1 - peak)) * PI) / 2))
  if (abs(u - peak) < 0.25) impact(g, e, reach, damage, 15)
}

// The sea monster runs along the causeway, independently of the island's guardian. A tether breaks when the
// player dashes or puts enough shots into the animal.
// Off the causeway its arms no longer reach, so it swims to the near end, rears up and shoots, for as long as it has a
// clear line. The shots are aimed as a guardian's streams are: keep moving, or put rock in between.
function adrift(g: Run, e: Enemy, dt: number, s: number) {
  if (g.anchor === e) g.anchor = undefined
  if (e.action !== 'none' && e.action !== 'volley') recover(e, 0.7)
  e.p.z = mix(e.p.z, -clamp(s, 27, 130), clamp(dt * 1.6))
  e.p.x = 11 + 2.6 * cos(e.clock * 0.62)
  e.p.y = mix(e.p.y, 2.1 + 0.5 * sin(e.clock * 1.7), clamp(dt * 3))
  const mouth = plus(e.p, 0, 1.6)
  const sees = within(e.p, g.p) && g.map.trace(mouth, g.chest, 0.2) > 0.98
  if (e.action === 'none') {
    if (e.cd <= 0 && sees) begin(g, e, 'volley', 0.85, 1.1, g.chest, 'suck')
    return
  }
  const f = (e.elapsed - e.windup) / e.duration
  if (f < 0) return
  if (beat(e, f, 4) && sees) fan(g, e, 1, 0, 20, 6, 'shard', trailing(g, e, 20), mouth)
  if (f >= 1) recover(e, 1.7)
}
export function crossing(g: Run, e: Enemy, dt: number) {
  const s = -g.p.z
  if (e.life <= 0) {
    recover(e, 1.4)
    if (g.anchor === e) g.anchor = undefined
    return
  }
  if (s > 154 || s < 6) return adrift(g, e, dt, s)
  if (e.action === 'volley') recover(e, 0.6)
  watch(g, e, dt)
  if (e.action === 'none') {
    e.p.z = mix(e.p.z, -clamp(s + 7, 27, 130), clamp(dt * 2.1))
    e.p.x = 11 + 2.6 * cos(e.clock * 0.62)
    e.p.y = 0.56 + 1.62 * sin(e.clock * 1.7)
    if (e.cd <= 0 && distance(e.p, g.p) < 31) {
      // In turn: a grab at the scavenger, a grab at a drone, spouts, a slam. A scavenger up in the air is grabbed.
      const k = airborne(e) ? 0 : e.cycle % 4
      if (k < 2) {
        const fleet = g.fleet.filter((d) => d.hp > 0 && !relic(d.type) && !astray(g, d))
        e.locked = k === 1 ? fleet[Math.floor(g.rnd() * fleet.length)] : undefined
        begin(g, e, 'grip', 1.41, 2.05, e.locked?.p ?? g.chest, 'suck')
        e.special = e.life
      } else if (k === 2) begin(g, e, 'spit', 1.1, 1.5, g.chest, 'suck')
      else begin(g, e, 'stomp', 1.3, 0.75, aimFoot(g, g.p), 'snarl')
    }
    return
  }
  const f = (e.elapsed - e.windup) / e.duration,
    d = e.locked
  if (e.action === 'spit') {
    // It rears and spits into the sea round the causeway: the water bursts up where the scavenger stands and
    // where they are going.
    if (f >= 0 && beat(e, f, 3)) {
      pillar(g, ahead(g, 0.25), 2.5, 9.5, 0.9, false, named(e))
      pillar(g, ahead(g, 1.1), 2.5, 9.5, 1.05, false, named(e))
      g.cue('splash', e.p, 1.2)
    }
    if (f >= 1) recover(e, 1.5)
    return
  }
  if (e.action === 'stomp') {
    // An arm rises over the marked spot and crashes down: get out of the circle, then jump the ring it throws.
    if (f < 0) {
      if (e.elapsed < e.windup * 0.6) e.target.copy(aimFoot(g, g.p))
      // Once it has picked its spot, the spot is marked and fills until the arm comes down.
      else if (e.elapsed - dt < e.windup * 0.6)
        zone(g, 'blast', e.target, plus(e.target, 0, 3), 3.4, 14, e.windup - e.elapsed, 0.3, 0, named(e))
      return
    }
    if (beat(e, f, 1)) {
      zone(g, 'wave', e.target, e.target, 16, 8, 0.08, 16 / 11, 0, named(e))
      g.cue('blast', e.target, 1.3)
      g.sparks(e.target, 0x87f4ea, 30, 8)
      g.shake = max(g.shake, 0.18)
    }
    if (f >= 1) recover(e, 1.6)
    return
  }
  if (f < 0) {
    if (e.elapsed < e.windup * 0.75) e.target.copy(d?.p ?? g.chest)
    return
  }
  // A drone shot down, stowed in the hold or flown off since is out of its reach.
  const lost = !!d && (d.hp <= 0 || !g.fleet.includes(d) || (!d.snared && astray(g, d)))
  if (!e.dashHit) {
    e.dashHit = true
    if ((!d && (g.dash > 0 || distance(e.target, g.p) > 3.27 || abs(e.target.y - g.chest.y) > 3.5)) || lost) {
      recover(e, 1.86)
      return
    }
    if (d) d.snared = true
    else {
      g.anchor = e
      // Caught in the air, the Lift drones lose their hold on the scavenger.
      grounding(g, e.p)
    }
    g.cue('latch', e.p)
  }
  if (e.special - e.life > 135 || (!d && g.anchor !== e) || lost) {
    g.sparks(e.p, 0x87f4ea, 19, 6)
    g.cue('break', e.p)
    g.anchor = undefined
    recover(e, 2.69)
    return
  }
  if (d) {
    d.p.x += dt * 6.13
    d.p.y -= max(0, d.p.x - 4) * dt * 2.74
    if (d.p.y < -5.2) g.damageBot(d, 10000)
    e.target.copy(d.p)
  } else {
    g.p.x += dt * 7.73
    e.target.copy(g.chest)
    if (f > 0.56 && e.cool <= 0) {
      g.damage(7.2 * BITE, e.p)
      e.cool = 1.2
    }
  }
  if (f >= 1) {
    g.anchor = undefined
    recover(e, 1.78)
  }
}

// The floor a guardian stands on: one that hangs in place bobs, and its floor does not.
const floorOf = (e: Enemy) => (e.mobile ? e.p.y : e.home.y) - e.height
/** How far the scavenger's feet are above the floor a guardian stands on, in the air or on a ledge. */
const over = (g: Run, e: Enemy) => g.p.y - floorOf(e)
function groundRing(g: Run, e: Enemy, reach: number, power: number, speed: number) {
  const q = aimFoot(g, e.p)
  zone(g, 'wave', q, q, reach, power * dread(g), 0.12, reach / speed, 0, named(e))
  g.cue('shock', e.p)
  g.sparks(q, 0xffa354, 36, 9)
}
// A ray runs past the edge of the guardian's ground, so no part of it is out of reach.
function ray(
  g: Run,
  e: Enemy,
  offset: number,
  width: number,
  power: number,
  delay: number,
  sweep = 0,
  high = sweep ? 1 : 1.22,
) {
  const a = e.aim + offset,
    p = new V(e.p.x, floorOf(e) + high, e.p.z),
    q = p.clone().addScaledVector(heading(a), ARENA + 8)
  if (g.area < Area.Halls) q.y = g.map.ground(q.x, q.z) + high
  zone(g, sweep ? 'sweep' : 'ray', p, q, width, power * dread(g), delay, sweep ? 2.21 : 0.48, sweep, named(e))
  if (sweep && high === 1) g.hazards[g.hazards.length - 1].low = true
}
// Beyond this a guardian that cannot walk throws its ground at the scavenger, and a walking one does the same to
// a scavenger hiding from it behind cover: no corner of a closed ground is safe to stand in.
export const REACH = 30
// A walking guardian charges a scavenger further off than this between its moves.
const CHARGE = 22
function reach(g: Run, e: Enemy, dt: number) {
  const hidden = g.map.trace(e.p, g.chest) < 0.96
  const out = e.mobile ? hidden : distance(e.p, g.p) > REACH || (e.type === 'Halls' && hidden)
  if (!out) {
    e.reach = max(e.reach, 1.4)
    return
  }
  e.reach -= dt
  if (e.reach > 0) return
  e.reach = 3.5 - 0.5 * e.phase
  // Where they are heading, marked by a falling column a moment before it lands: a pillar, tall enough to catch
  // them in the air.
  const q = aimFoot(g, ahead(g, 0.45))
  if (q.y < -4) return
  pillar(g, q, 3.6, 10.5, 1.3)
  g.beam(plus(q, 0, 18), q, 0xff6a3d, 0.16, 1.3)
  g.cue('target', q, 0.9)
}

// The halls' heart hangs from a carriage that runs along a bridge, and the bridge runs along two rails on the Heart
// Hall's side walls: it can go anywhere over this much of the hall, east and west of its home and north or south,
// and it turns on the carriage to face the scavenger. The rails are in hallsPlan.ts, the bridge in hallsHeart.ts.
export const GANTRY = { east: 20, west: 20, north: 4, south: 36 }
function carriage(g: Run, e: Enemy, dt: number, keep: number, speed: number) {
  const away = bearing(g.p, e.p)
  const goal = keep > 0 ? g.p.clone().addScaledVector(heading(away), keep) : g.p.clone()
  goal.x = clamp(goal.x, e.home.x - GANTRY.west, e.home.x + GANTRY.east)
  goal.z = clamp(goal.z, e.home.z - GANTRY.north, e.home.z + GANTRY.south)
  const dx = goal.x - e.p.x,
    dz = goal.z - e.p.z,
    d = hypot(dx, dz),
    step = min(d, speed * (enraged(e) ? RAGE : 1) * dt * (e.slow > 0 ? 0.72 : 1) * (e.pin > 0 ? 0 : 1))
  if (d > 1e-4) {
    e.p.x += (dx / d) * step
    e.p.z += (dz / d) * step
  }
  e.move = mix(e.move, clamp(step / (dt * 3)), clamp(dt * 9))
}

const patterns: Partial<Record<Enemy['type'], Attack[][]>> = {
  Bog: [
    ['spit', 'stomp', 'call', 'burrow', 'leap'],
    ['spit', 'burrow', 'stomp', 'call', 'burrow', 'leap'],
    ['burrow', 'spit', 'stomp', 'leap', 'call', 'burrow', 'stomp', 'leap'],
  ],
  Mast: [
    ['turret', 'spit', 'call', 'rake', 'pulse'],
    ['turret', 'rake', 'spit', 'call', 'turret', 'pulse'],
    ['spit', 'turret', 'rake', 'call', 'spit', 'rake', 'turret', 'pulse'],
  ],
  Halls: [
    ['volley', 'close', 'call', 'rake', 'flood'],
    ['close', 'rake', 'volley', 'close', 'call', 'flood'],
    ['rake', 'close', 'volley', 'call', 'rake', 'close', 'volley', 'flood'],
  ],
  Core: [
    ['pulse', 'rake', 'call', 'flood', 'nova'],
    ['rake', 'call', 'flood', 'pulse', 'nova'],
    ['flood', 'rake', 'pulse', 'call', 'rake', 'flood', 'nova'],
  ],
}
// What each answers a scavenger hanging in the air with.
const skyward: Partial<Record<Enemy['type'], Attack>> = {
  Bog: 'leap',
  Mast: 'pulse',
  Halls: 'rake',
  Core: 'pulse',
}

function nextAction(g: Run, e: Enemy, dt: number) {
  const i = e.phase,
    d = distance(g.p, e.p),
    angle = bearing(e.p, g.p)
  const ready = e.cd <= 0
  if (e.type === 'Bog' && !ready) {
    // Far off, it lopes after the scavenger; near, it stalks.
    if (d > 7.5) pursue(g, e, dt, d > CHARGE ? 5.4 + i * 0.6 : 2.4 + i * 0.65, angle)
    return
  }
  if (e.type === 'Remnant') return hunt(g, e, dt, d, angle)
  if (e.type === 'Halls' && !ready) {
    // It rides its gantry to keep the scavenger in front of it, a few metres off.
    carriage(g, e, dt, 11, 4.2 + 0.8 * i)
    return
  }
  if (e.type === 'Core') e.p.y = e.home.y + sin(e.clock * 1.1) * 0.76
  if (!ready) return
  const list = patterns[e.type]
  if (!list) return
  const sky = airborne(e)
  let pick = sky ? skyward[e.type]! : list[i][e.cycle % list[i].length]
  // With enough of what it called still up it strikes instead, and in its last third, when it would call a crowd in
  // moments, sooner.
  if (pick === 'call' && g.foes.filter((f) => f.life > 0 && !f.boss).length > (frenzy(e) > 2 ? 3 : 6)) pick = list[i][0]
  if (sky) aloft.set(e, 0)
  switch (e.type) {
    case 'Bog':
      if (pick === 'leap') {
        if (sky) {
          e.special = 1
          begin(g, e, 'leap', 0.95, 1.2, vault(g, e, 7, 1.45), 'snarl')
          g.ring(g.chest, ember, 2.4, 0.9)
        } else {
          e.special = 0
          const dest = inside(e, e.p.clone().addScaledVector(heading(angle), clamp(d, 6, 22)))
          begin(g, e, 'leap', 1.19 - i * 0.09, 1.11, aimFoot(g, dest), 'snarl')
        }
      } else if (pick === 'stomp') begin(g, e, 'stomp', 1.18, 1.12, g.chest, 'grind')
      else if (pick === 'call') begin(g, e, 'call', 1.23, 0.93, g.chest, 'screech')
      else if (pick === 'burrow') begin(g, e, 'burrow', 1.0, 2.4 + 0.35 * i, g.chest, 'suck')
      else begin(g, e, 'spit', 1.05, 1.24, g.chest, 'snarl')
      break
    case 'Mast':
      begin(
        g,
        e,
        pick,
        pick === 'rake' ? 1.33 : pick === 'pulse' && sky ? 0.85 : 0.97,
        pick === 'turret' ? 2.38 : pick === 'rake' ? 2.25 : pick === 'spit' ? 1.6 : 1.32,
        g.chest,
        pick === 'call' ? 'warp' : pick === 'pulse' ? 'suck' : 'alarm',
      )
      break
    case 'Halls':
      begin(
        g,
        e,
        pick,
        pick === 'rake' ? 0.9 : 1.05,
        pick === 'close' ? 2.85 : pick === 'rake' ? 2.2 + 0.3 * i : pick === 'flood' ? 2.4 : 1.94,
        g.chest,
        pick === 'rake' ? 'target' : 'grind',
      )
      break
    case 'Core':
      begin(
        g,
        e,
        pick,
        pick === 'pulse' && sky ? 0.9 : 1.15,
        pick === 'nova' ? 3.07 : 2.21,
        g.chest,
        pick === 'nova' || pick === 'pulse' ? 'suck' : 'alarm',
      )
      break
  }
}

// How the Remnant fights: it runs the aisles after the scavenger, and strikes when it has them. `lost` is how long it
// has gone without seeing them, `calm` how long until it may call its hunters again.
const hunts = new WeakMap<
  Enemy,
  { lost: number; calm: number; halt: number; shot: number; volleys: number; crash: boolean }
>()
function hunt(g: Run, e: Enemy, dt: number, d: number, angle: number) {
  const i = e.phase
  let h = hunts.get(e)
  if (!h) {
    hunts.set(e, (h = { lost: 0, calm: 9, halt: 0, shot: 6, volleys: 0, crash: false }))
    unleash(g, e)
  }
  const sees = g.map.trace(plus(e.p, 0, 0.4), g.chest) > 0.96
  h.lost = sees ? 0 : h.lost + dt
  h.calm -= dt * (1 + 0.4 * i)
  h.shot -= dt * frenzy(e)
  if (airborne(e) && e.cd <= 0) {
    // Hanging in the air or up on the shelves: it goes straight up through them.
    aloft.set(e, 0)
    e.special = 1
    begin(g, e, 'rush', 0.7, 0.75, vault(g, e, 5, 1.05), 'swing')
    g.ring(g.chest, ember, 2, 0.7)
    return
  }
  if (e.cd <= 0) {
    const act = (pick: Attack, windup: number, duration: number, target = g.chest) => {
      e.special = 0
      begin(g, e, pick, windup, duration, target, pick === 'rush' ? 'swing' : pick === 'call' ? 'screech' : 'target')
    }
    if (i && sees && d < 9 && e.cycle % 4 === 1) return act('pulse', 0.84, 0.91)
    if (sees && d < 5) return act('blades', 0.55, 0.91)
    // It fires seldom, and only down a long aisle: what it wants is to get close.
    if (sees && d > 8 && h.shot <= 0) {
      h.shot = 9 - 1.5 * i
      const sweep = i > 0 && h.volleys++ % 2 === 0
      return act(sweep ? 'rake' : 'volley', 0.84, sweep ? 0.91 : 1.29)
    }
    if (sees && d < 15)
      return act('rush', 0.83, 0.49, inside(e, e.p.clone().addScaledVector(heading(angle), min(25, d + 3.5))))
    if (h.calm <= 0 && g.foes.filter((f) => f.life > 0 && !f.boss).length < 3) {
      h.calm = 26
      return act('call', 1.1, 1)
    }
    // Left far behind, it comes over the top and lands an aisle or two away.
    if (d > 27 || h.lost > 14) {
      const to = drop(g, e)
      if (to) {
        h.lost = 0
        return act('leap', 0.8, 1.15, to)
      }
    }
  }
  // Having lost them for a while it stands and listens, and can be heard doing it.
  if (h.halt > 0) {
    h.halt -= dt
    return
  }
  if (h.lost > 5.5 && h.lost % 5.5 < dt) {
    h.halt = 1.3
    g.cue('alarm', e.p, 0.7)
    return
  }
  // Quicker with them in sight than round a corner. A sprint outruns it; a walk does not.
  if (d > 2) pursue(g, e, dt, (sees ? 6.3 : 5.5) + 0.3 * i, course(g, e, angle))
}
// A clear place to come down, an aisle or two from the scavenger and never on them.
function drop(g: Run, e: Enemy) {
  const turn = g.rnd() * TAU
  for (let k = 0; k < 24; k++) {
    const q = g.p.clone().addScaledVector(heading(turn + k * 2.4), 9 + (k % 5))
    q.y = g.map.ground(q.x, q.z)
    if (q.y < -4 || distance(q, e.home) > ARENA - 5) continue
    const was = q.clone()
    if (g.map.resolve(q, 1.5, 3.4, 0.2) > was.y + 0.3 || distance(was, q) > 0.05) continue
    return aimFoot(g, was)
  }
}

export function guardian(g: Run, e: Enemy, dt: number) {
  watch(g, e, dt)
  if (e.type !== 'Remnant') reach(g, e, dt)
  if (e.action === 'none') {
    const phase = e.life < e.max / 3 ? 2 : enraged(e) ? 1 : 0
    if (phase > e.phase) {
      e.phase = phase
      e.cd = 0.72
      g.sparks(e.p, 0xffb461, 42, 11)
      g.boom(plus(e.p, 0, e.size * 0.4), 1.5, e.type === 'Bog' ? 'mud' : e.type === 'Halls' ? 'fire' : 'arc')
      g.tell(phase > 1 ? 'It is nearly beaten, and at its fastest' : 'It rages: faster, and hits harder', 3)
      g.cue('shift', e.p, 1.2)
      // Getting it this far gives the scavenger breath for what comes next.
      g.hp = min(g.maxHP, g.hp + g.maxHP * BREATH)
      g.beam(e.p, g.chest, 0x74fcdb, 0.09, 0.5)
      g.cue('heal', g.p, 1.2)
      g.shake = 0.14
      summon(g, e, 0.75)
    }
    nextAction(g, e, dt)
    return
  }
  const f = (e.elapsed - e.windup) / e.duration,
    once = e.elapsed - dt * (e.rate ?? 1) < e.windup,
    i = e.phase,
    air = e.special > 0,
    // Real seconds left of the crouch, however fast it goes.
    left = (e.windup - e.elapsed) / (e.rate ?? 1)
  if (e.type === 'Halls') {
    // It keeps turning on its ring to face them while it works.
    e.aim = bearing(e.p, g.p)
    // Pounding, it rides after the scavenger; otherwise it holds nearly still while it works.
    carriage(g, e, dt, e.action === 'flood' && f >= 0 ? 6 : 11, e.action === 'flood' && f >= 0 ? 3.6 : 0.8)
  }
  if (f < 0) {
    // A pounce at a flier follows them through the crouch, until its last quarter second.
    if (air && left > 0.25) {
      const v = vaults.get(e)!
      e.target.copy(
        vault(g, e, v.past, left + ((e.duration * 0.85) / frenzy(e)) * (e.action === 'rush' ? 0.93 : 0.85) * v.peak),
      )
      e.aim = bearing(e.p, e.target)
    }
    // A rush follows its mark until the last quarter second of the crouch.
    if (
      e.action === 'rush' &&
      !air &&
      left > 0.25 &&
      (e.type !== 'Remnant' || g.map.trace(plus(e.p, 0, 0.4), g.chest) > 0.96)
    ) {
      const a = bearing(e.p, g.p)
      e.aim = a
      e.target.copy(inside(e, e.p.clone().addScaledVector(heading(a), min(27, distance(e.p, g.p) + 4.5))))
    }
    return
  }
  const repeat = (n: number) => beat(e, f, n)
  switch (e.action) {
    case 'leap':
      if (e.type === 'Remnant') {
        // Over the shelves, not through them.
        leap(g, e, smooth(0, 0.85, f), 8.5)
        if (f > 0.8 && e.offset === 0) {
          e.offset = 1
          impact(g, e, 4.2, 14, 10)
          g.ring(aimFoot(g, e.p), ember, 4.4, 0.4)
          g.sparks(aimFoot(g, e.p), ember, 26, 7)
          g.shake = max(g.shake, 0.16)
          g.cue('land', e.p, 1.4)
        }
        break
      }
      if (air) arcTo(g, e, smooth(0, 0.85, f), 4.6, 16)
      else leap(g, e, smooth(0, 0.79, f), 6.47)
      if (f > 0.69 && e.offset === 0) {
        e.offset = 1
        groundRing(g, e, 18 + 3 * i, 10, 14)
        impact(g, e, 5.63, 17, 17)
        g.shake = max(g.shake, 0.21)
      }
      break
    case 'burrow':
      // Peat geysers: a line of pillars bursts out of the bog from its fists towards the scavenger, one after
      // another, bending after them as they go. Step off the line.
      if (repeat(8 + 2 * i)) {
        const k = e.offset - 1
        e.aim += clamp(arc(e.aim, bearing(e.p, g.p)), -0.16, 0.16)
        const q = e.p.clone().addScaledVector(heading(e.aim), e.size + 2 + 3.4 * k)
        if (distance(q, e.home) < ARENA) pillar(g, q, 2.3, 10.5, 0.5)
        // Later, every third geyser bursts under the scavenger as well.
        if (i && k % 3 === 2) pillar(g, ahead(g, 0.5), 2.6, 9.5, 0.75)
        g.cue('grind', q, 0.6)
        g.sparks(aimFoot(g, q), 0x6a5236, 10, 5)
      }
      break
    case 'stomp':
      if (repeat(i === 2 ? 2 : 1)) {
        groundRing(g, e, 32, 12.5, 12.4)
        impact(g, e, 6.5, 17.5, 14.4)
      }
      break
    case 'spit':
      if (e.type === 'Mast') {
        // Flak: shells thrown up over the scavenger that burst into pillars where they are and where they are
        // going.
        if (repeat(2 + i)) {
          const top = plus(e.p, 0, 2.6)
          for (const [s, r] of [
            [0.35, 2.7],
            [1.2, 2.9],
          ] as const) {
            const q = aimFoot(g, ahead(g, s + 0.25 * (e.offset - 1)))
            pillar(g, q, r, 10, 0.95)
            g.beam(
              top,
              q,
              0xff9a4a,
              0.12,
              0.95,
              top
                .clone()
                .lerp(q, 0.5)
                .setY(max(top.y, q.y) + 12),
            )
          }
          e.flash = 1
          g.cue('blast', e.p, 0.9)
        }
      } else if (repeat(2 + i)) {
        const q = e.target.clone().lerp(ahead(g, 0.3, g.chest), 0.55)
        fan(g, e, 5 + 2 * i, 0.148, 13.1 + i * 1.61, 6.7, e.type === 'Bog' ? 'acid' : 'heat', q)
      }
      break
    case 'call':
      if (once) {
        summon(g, e)
        // The bog's screech shakes the Lift drones out of the air.
        if (e.type === 'Bog') grounding(g, e.p, 45)
      }
      break
    case 'turret':
      if (repeat(5 + i * 2)) aimed(g, e, 'turret', i)
      break
    case 'rake':
      if (e.type === 'Halls') {
        // A tracking laser from its eye: each shot aimed where the scavenger is, on the ground or in the air, a
        // thin line first, then the beam. Keep moving across it; a dash goes through.
        if (repeat(4 + i)) {
          const eye = plus(e.p, sin(e.yaw) * 1.4, 0.9, -cos(e.yaw) * 1.4)
          lance(g, eye, ahead(g, 0.33, g.chest), 0.55, 9, 0.48)
          e.flash = 1
          g.cue('target', e.p, 0.8)
        }
      } else if (e.type === 'Remnant') {
        // A fan of lasers from its arm, levelled at the scavenger's height.
        if (once) {
          const from = plus(e.p, 0, 0.3)
          const up = g.chest.y - from.y
          const far = max(4, distance(from, g.p))
          for (let j = -1 - i; j <= 1 + i; j++) {
            const q = from.clone().addScaledVector(heading(e.aim + 0.26 * j), far)
            q.y = from.y + up
            lance(g, from, q, 0.65, 9, 0.65 + 0.093 * abs(j), 0.48)
          }
        }
      } else if (once) {
        // A sweeping ray along the ground round its foot to jump, and for the core another at a flier's height.
        const sign = e.cycle % 2 ? 1 : -1
        const count = e.type === 'Core' ? 2 + i : e.type === 'Mast' && i === 2 ? 2 : 1
        for (let j = 0; j < count; j++) ray(g, e, -sign * 0.81 + (TAU * j) / count, 0.8, 10.53, 0.88, 1.94 * sign)
        // Up in the air or on top of something, they are swept at as well, at their own height.
        if (over(g, e) > 2.4) ray(g, e, sign * 0.81 + PI / count, 1.27, 10.53, 0.88, -1.94 * sign, over(g, e) + 1.1)
      }
      break
    case 'pulse':
      if (repeat(2 + i)) {
        groundRing(g, e, e.mobile ? 39 : ARENA + 4, 8.4, 13 + 2 * i)
        if (e.type !== 'Remnant') fan(g, e, 6, 0.23, 16.3, 6.5, 'shard', g.chest)
        // The mast's signal and the core's draw knock the Lift drones out of the air.
        if (e.type === 'Mast' || e.type === 'Core') {
          g.ring(e.p, frost, 20, 0.6)
          if (grounding(g, e.p) && e.offset === 1) pillar(g, ahead(g, 0.6), 3, 10, 1.1)
        }
      }
      break
    case 'close':
      if (repeat(2 + i)) {
        const k = e.offset % 2 ? 1 : -1
        const s = clamp(g.p.z, e.home.z - ARENA + 4, e.home.z + ARENA - 4)
        const from = new V(e.home.x + 32 * k, 1.19, s)
        const to = new V(e.home.x - 19 * k, 1.19, s)
        if (i && e.offset === 2) {
          from.set(g.p.x, 1.19, e.home.z - 23)
          to.set(g.p.x, 1.19, e.home.z + 37)
        }
        zone(g, 'wall', from, to, 5.36, 9.8 * dread(g), 1.66, 4.18, 0, named(e))
      }
      break
    case 'flood':
      // Pillars rained on the scavenger: the halls' heart drives them down as it rides after them, the core
      // calls them out of the deck. Keep running; a dash clears a circle.
      if (repeat(3 + i)) {
        const point = ahead(g, 0.44)
        pillar(g, point, e.type === 'Halls' ? 3.4 : 3.9, 11.1, e.type === 'Halls' ? 1.0 : 1.22)
        if (e.type === 'Core' || i)
          for (let k = -1; k <= 1; k += 2) pillar(g, plus(point, k * 9.4, 0, k * 2), 3.25, 8.9, 1.17)
        e.flash = 1
      }
      break
    case 'volley':
      if (repeat(e.type === 'Mast' ? 5 + i : 3 + i)) {
        const q = e.target.clone().lerp(g.chest, 0.72)
        if (e.type === 'Halls') fan(g, e, 7, 0.168, 15.98, 7.4, 'shard', q, plus(e.p, sin(e.clock * 2.7) * 7, -0.8))
        else {
          aimed(g, e, 'volley', i)
        }
      }
      break
    case 'rush':
      if (air) arcTo(g, e, smooth(0, 0.93, f), 3.6, 15.5)
      else {
        const h = hunts.get(e)
        if (once && h) {
          // Whoever steps round a corner in time leaves it to run into the shelves.
          const u = g.map.trace(plus(e.p, 0, 0.4), plus(e.target, 0, 0.4), 0.7)
          h.crash = u < 0.97
          if (h.crash) e.target.lerpVectors(e.p, e.target, max(0, u - 0.02))
        }
        leap(g, e, smooth(0, 0.93, f), 0.45)
        impact(g, e, 3.3, 19, 11.6)
      }
      if (once) g.cue('dash', e.p, 1.16)
      break
    case 'blades':
      if (repeat(2 + i)) {
        g.cue('swing', e.p)
        e.dashHit = false
        g.ring(e.p, 0xff7966, 5.48, 0.34)
      }
      {
        // Finding a way round something writes over the count of its swings.
        const swings = e.offset
        pursue(g, e, dt, 4.2, bearing(e.p, g.p))
        e.offset = swings
      }
      impact(g, e, 4.7, 20, 7)
      break
    case 'nova':
      // Rings of shards, each at its own height: a low one to jump, a high one to stay under, and for a
      // scavenger in the air one at their height. Gaps turn round the core between rings.
      if (repeat(4 + i)) {
        const n = 14 + 3 * i
        const floor = e.home.y - e.height
        const bands = [e.offset % 2 ? 2.75 : 0.72]
        if (over(g, e) > 2.4) bands.push(g.chest.y - floor)
        for (const y of bands) {
          const origin = new V(e.p.x, floor + y, e.p.z)
          const angle = e.aim + e.offset * 0.23
          for (let j = 0; j < n; j++) {
            const v = heading(angle + (j * TAU) / n).multiplyScalar(10 + i * 1.72)
            g.projectiles.push({
              p: origin.clone(),
              v,
              style: 'shard',
              heavy: true,
              by: named(e),
              radius: 0.31,
              life: 5.8,
              damage: 6.41 * g.strength * dread(g),
            })
          }
        }
        e.flash = 1
        g.cue('shock', e.p)
        if (i > 0 && e.offset % 2 === 0) pillar(g, g.p, 3.22, 9.8, 1.48)
      }
      break
  }
  if (f >= 1) {
    // Each guardian works through its round in the same order every time and ends on
    // its heaviest move. That one leaves it reeling, and open, for a moment.
    const spent = heavy[e.type] === e.action && !air
    e.special = 0
    // A pounce at a flier takes it a moment longer to come back from.
    recover(e, ((e.type === 'Remnant' ? 0.8 : 1.12) - i * 0.2) * haste(g) + (air ? 0.6 : 0))
    if (spent) {
      e.stun = 1.9
      const h = hunts.get(e)
      if (h) {
        e.stun = h.crash ? 3 : 1.2
        if (h.crash) {
          g.sparks(e.p, ember, 40, 9)
          g.ring(e.p, ember, 4, 0.4)
          g.shake = max(g.shake, 0.2)
          g.cue('collapse', e.p, 0.8)
        }
        h.crash = false
      }
      g.ring(e.p, 0x9de8ff, e.size * 2.4, 0.7)
      g.cue('cool', e.p, 1.4)
    }
  }
}
const heavy: Partial<Record<Enemy['type'], Attack>> = {
  Bog: 'leap',
  Mast: 'pulse',
  Halls: 'flood',
  Remnant: 'rush',
  Core: 'nova',
}
