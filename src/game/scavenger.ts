import { Area, Bot, Up } from './ids'
import { aimAssist, coolShot, exclusive, GROWTH, reachPerStack } from './catalog'
import { crack } from './strains'
import { elite } from './elite'
import { haul } from './encounters'
import { slips } from './oddities'
import { better, bubble, FRAIL, FRAILER, master, mastered, trick, wards, weight } from './levels'
import { mend, WARDED } from './loadout'
import { alone, bonus, team } from './teams'
import { hub, hunter, station } from './orders'
import { retrieve } from './retriever'
import { BURN, SKY } from './stacks'
import { blend } from '../render/paint'
import { refuge, remember, steady } from './footing'
import { grit } from '../world/underfoot'
import { V, abs, arc, atan2, bearing, clamp, cos, distance, heading, hypot, max, min, mix, PI, plus, sin } from './math'
import { type Ladder, RUNGS } from '../ui/map'
import { type Drone, type Enemy, type Intent, MARK, type Round, Run, spared } from './session'

const gold = 0xfff3a6,
  mint = 0x72fdd4,
  blue = 0x89d7ff,
  steelWhite = 0xf6f0ff,
  rose = 0xff6f91,
  ice = 0x9ef0ff
/** How long one Lift drone can carry the scavenger before the next must take over. */
// Speed through the air on a jump taken at a sprint, in metres a second.
export const LEAP = 13
export const STINT = 4.69
/** How long this one can: half as long again from level 2. */
const stintOf = (d: Drone) => STINT * better(d)
/** Steps the scavenger. True when a fall put them back on ground walked before, this step. */
const RUNG = 0.55 // how far a climber's middle stays from the rungs
function clamber(g: Run, l: Ladder, toward: number, dt: number) {
  const p = g.p,
    m = g.map,
    side = (p.x - l.x) * l.nz - (p.z - l.z) * l.nx,
    out = (p.x - l.x) * l.nx + (p.z - l.z) * l.nz,
    k = min(1, dt * 14)
  p.x += (l.nx * (RUNG - out) - l.nz * side) * k
  p.z += (l.nz * (RUNG - out) + l.nx * side) * k
  // Up it goes hand over hand, down it slides with the rails between its boots.
  const rate = toward > 0.3 ? 3.1 : toward < -0.3 ? -5.4 : 0,
    step = rate < 0 ? RUNGS * 3 : RUNGS,
    beat = Math.floor((p.y - l.rung) / step)
  const top = m.headroom(p, 0.43, 1.92)
  p.y = min(p.y + rate * dt, max(p.y, top))
  g.climbing = true
  g.ladder = l
  g.grounded = g.flying = g.runningLeap = false
  g.velocity.set(0, 0, 0)
  g.kick.setScalar(0)
  g.jumps = g.hoverTime = g.lifter = g.stint = 0
  rested(g)
  g.flightBase = p.y
  g.carry = mix(g.carry, 0, clamp(dt * 9))
  g.pose = mix(g.pose, 0, min(1, dt * 8))
  g.wet = false
  if (Math.floor((p.y - l.rung) / step) !== beat) g.cue('metal', p, 0.4)
  const floor = m.resolve(p, 0.43, 1.92, 0.001)
  if (rate < 0 && p.y <= floor) {
    p.y = floor
    g.climbing = false
    g.grounded = true
  } else if (rate > 0 && p.y >= l.top) {
    // Over the top: a push up and on to the floor it leads to.
    g.climbing = false
    g.unhand = 0.3
    g.velocity.set(-l.nx * 4, 3.2, -l.nz * 4)
  }
  return false
}
export function move(g: Run, input: Intent, dt: number) {
  let back = false
  g.yaw = input.yaw
  g.pitch = clamp(input.pitch, -1.26, 1.17)
  g.reach = clamp(input.reach, 0, 9)
  g.orbit = input.orbit
  g.rise = input.rise
  const p = g.p,
    m = g.map,
    dir = heading(g.yaw)
  const wish = dir
    .clone()
    .multiplyScalar(input.forward)
    .addScaledVector(new V(-dir.z, 0, dir.x), input.x)
    .clampLength(0, 1)
  // Movement held through a fall waits to be let go or steered, so the way back is never walked blind.
  if (steady(g, wish)) wish.set(0, 0, 0)
  const amount = wish.length()
  if (g.stamina <= 0) g.tired = true
  if (g.stamina > 0.41) g.tired = false
  const sprint = amount > 0.28 && input.sprint && !g.tired && g.grounded
  if (g.grounded) g.runningLeap = sprint
  const leap = !g.grounded && !g.flying && g.runningLeap
  // Sprint is spent running and only comes back with a foot on the ground: a jump is no rest.
  g.stamina = clamp(
    g.stamina +
      dt *
        (sprint
          ? (-0.112 * trick(mastered(g, Bot.Booster) ?? { level: 1 }, 1, 0.5, 0)) / (1 + 0.4 * g.u[Up.LongerSprint])
          : g.grounded
            ? 0.19
            : 0),
  )
  g.run = mix(g.run, Number(sprint || (leap && amount > 0.28)), min(1, dt * 8))
  if (amount > 0.05) {
    // From a standstill the first step is the right way at once. Turning, the feet come round to the new way.
    const turn = g.pose < 0.08 ? 1 : 1 - Math.exp(-dt * 11),
      push = hypot(input.x, input.forward)
    g.strafe = mix(g.strafe, input.x / push, turn)
    g.forth = mix(g.forth, input.forward / push, turn)
  }
  g.pose = mix(g.pose, amount, min(1, dt * 11))
  g.landing = max(0, g.landing - 4.4 * dt)
  g.coyote = g.grounded ? 0.12 : max(0, g.coyote - dt)
  g.buffered = input.jump ? 0.14 : max(0, g.buffered - dt)
  g.jumpHeld = input.hover ? g.jumpHeld + dt : 0
  if (g.dodgeCd > 0 && g.dodgeCd <= dt) g.cue('ready', p, 0.35)
  g.dodgeCd = max(0, g.dodgeCd - dt)
  // Nothing hits a scavenger who is dashing, nor for a moment after, so the end of a dash is never the end of them.
  if (g.dash > 0 && g.dash <= dt) g.immune = max(g.immune, 0.15)
  g.dash = max(0, g.dash - dt)
  // A dash pressed a moment before it is ready still happens, as soon as it is.
  g.dodgeHeld = input.dodge ? 0.2 : max(0, g.dodgeHeld - dt)
  if (g.dodgeHeld > 0 && g.dodgeCd <= 0) {
    g.dodgeHeld = 0
    g.dash = 0.224
    g.evades = 0
    g.dodgeCd = g.recover
    g.dodgeDir.copy(amount > 0.1 ? wish : dir).normalize()
    g.velocity.y = max(g.velocity.y, 0)
    g.cue('dash')
    g.ring(g.chest, blue, 1.74, 0.28)
    g.shake = max(g.shake, 0.057)
    g.anchor = undefined
  }
  // A ladder: push at it to climb, let go of the stick to hang there, pull back to come down, jump to let go.
  g.unhand = max(0, g.unhand - dt)
  const rungs = g.unhand > 0 || g.dash || g.flying ? undefined : m.rungs(p),
    toward = rungs ? -(wish.x * rungs.nx + wish.z * rungs.nz) : 0
  const climbing =
    !!rungs && (g.climbing || toward > 0.3 || (!g.grounded && g.velocity.y <= 0)) && !(g.grounded && toward <= 0.3)
  if (climbing) g.coyote = 0.12
  const launch = g.buffered > 0 && (g.coyote > 0 || g.jumps < g.u[Up.DoubleJump])
  if (launch) {
    const air = g.coyote <= 0
    if (air) g.jumps++
    g.velocity.y = 8.37
    g.grounded = false
    g.buffered = g.coyote = 0
    g.cue('leap')
    if (air) g.ring(p, blue, 0.9, 0.21)
    g.sparks(p, air ? blue : grit(g, 0xb6a07d), 7, 3.1)
  }
  if (climbing && rungs && !launch) {
    clamber(g, rungs, toward, dt)
    g.camera(dt)
    return false
  }
  if (g.climbing) {
    g.climbing = false
    if (launch) g.unhand = 0.35
  }
  const floor = m.ground(p.x, p.z)
  const speed =
    // A running leap throws the scavenger forward: faster through the air than the sprint that began it.
    (leap || (launch && sprint) ? LEAP : sprint ? 10.4 : 6.4) *
    (1 + 0.09 * g.u[Up.MoveSpeed] + 0.092 * weight(g, Bot.Booster)) *
    bonus(g, 'move', 1.15) *
    (g.flying ? trick(g.fleet.find((d) => d.holding) ?? { level: 1 }, 1, 1.34, 1.67) : 1) *
    (g.chill > 0 ? 0.49 : 1) *
    (g.wet ? 0.79 : 1)
  // On the ground a new direction is run round into over a few steps, and letting go stops at once.
  // Commit the takeoff direction immediately. In the air let the player
  // correct a landing quickly, or coast through a briefly released stick.
  const follow =
    launch && amount > 0.08
      ? 0.74
      : 1 - Math.exp(-dt * (g.grounded ? (amount > 0.08 ? 12 : 22) : amount > 0.08 ? 13 : 2.65))
  g.velocity.x = mix(g.velocity.x, wish.x * speed, follow)
  g.velocity.z = mix(g.velocity.z, wish.z * speed, follow)
  const before = p.clone()
  const dx = (g.dash ? g.dodgeDir.x * 25.6 : g.velocity.x) + g.kick.x
  const dz = (g.dash ? g.dodgeDir.z * 25.6 : g.velocity.z) + g.kick.z
  g.kick.multiplyScalar(Math.exp(-dt * 6.5))
  if (g.dash) g.sparks(plus(p, 0, 0.67), blue, 2, 2.69)
  const from = p.clone()
  const climb = 0.19 + hypot(dx, dz) * dt * 0.89
  p.x += dx * dt
  if (m.ground(p.x, p.z) > p.y + climb) p.x = from.x
  p.z += dz * dt
  if (m.ground(p.x, p.z) > p.y + climb) p.z = from.z
  // Local uphill limit prevents scaling the mountains by accumulating tiny steps.
  const rise = m.ground(p.x, p.z) - floor
  if (rise > hypot(dx, dz) * dt * 1.04 + 0.008 && floor >= p.y - 0.05 && !g.flying && !g.dash) {
    const slope = new V(
      m.ground(p.x + 0.18, p.z) - m.ground(p.x - 0.18, p.z),
      0,
      m.ground(p.x, p.z + 0.18) - m.ground(p.x, p.z - 0.18),
    ).normalize()
    p.addScaledVector(slope, -max(0, dx * slope.x + dz * slope.z) * dt)
  }
  const step = g.grounded ? 0.33 : 0.001
  let support = m.resolve(p, 0.43, 1.92, step)
  for (const e of g.foes) {
    if (e.life <= 0 || e.hidden || e.flying || e.type === 'Swarm' || e.type === 'Sea' || e.type === 'Core') continue
    const d = distance(p, e.p),
      r = 0.44 + e.size * 0.68
    if (d > r || d < 0.002 || abs(p.y + 1 - e.p.y) > e.size + 1) continue
    p.x += ((p.x - e.p.x) * (r - d)) / d
    p.z += ((p.z - e.p.z) * (r - d)) / d
    support = m.resolve(p, 0.43, 1.92, step)
  }
  // Lift drones take turns, in fleet order, a stint each in a flight. One shot down or snared in the middle of its
  // stint leaves what is left of it to the next, which takes the scavenger with a dip; one already spent is not
  // missed when it is lost.
  let lift: Drone | undefined, held: Drone | undefined
  for (const d of g.fleet) {
    if (d.type !== Bot.Lift) continue
    if (d.holding) held = d
    if (!lift && d.hp > 0 && !d.snared && !d.spent) lift = d
  }
  const flying = !!(g.jumpHeld >= 0.09 && lift && !g.grounded && g.velocity.y < 2.2 && p.y < g.flightBase + 7.4)
  g.grip = min(1, g.grip + dt / 0.3)
  if (flying && lift) {
    if (!g.flying) g.cue('hover')
    // Carried, the scavenger's own air jumps are spent: they come back only on landing.
    g.jumps = max(g.jumps, g.u[Up.DoubleJump])
    if (lift !== held) {
      if (held) held.holding = false
      lift.holding = true
      // A change of hands in the air, not the first to take hold.
      if (g.hoverTime > 0) {
        g.lifter++
        g.grip = 0
        g.cue('lift', p, 0.8)
        g.sparks(plus(p, 0, 2.2), mint, 9, 3)
      }
    }
    // The weight sags for a moment as it changes hands.
    // It climbs to its ceiling over where it took off and levels out there, for as long as there are drones
    // to hold it up.
    const climb = 1.32 * clamp((g.flightBase + 6.9 - p.y) / 0.3, 0, 1)
    g.velocity.y = mix(g.velocity.y, climb - 2.1 * (1 - g.grip), clamp(dt * 11))
    g.hoverTime += dt
    g.stint += dt
    // One that is lost leaves what is left of its stint to the next, so only a stint seen through starts another.
    if (g.stint >= stintOf(lift)) {
      lift.spent = true
      g.stint = 0
    }
    if ((g.hoverTime * 14) % 1 < dt * 14) g.sparks(p, mint, 2, 2.2)
  } else g.velocity.y -= dt * (g.dash ? 1 : 20.72)
  g.flying = flying
  g.carry = mix(g.carry, Number(flying), clamp(dt * 9))
  // Resolve the ceiling on the way up, while the player is still on its
  // underside. Once inside a beam, resolving sideways could move a whole room.
  if (g.velocity.y > 0) {
    const top = m.headroom(p, 0.43, 1.92)
    p.y += g.velocity.y * dt
    if (p.y >= top) {
      p.y = top
      g.velocity.y = 0
    }
  } else p.y += g.velocity.y * dt
  // Leaping up a slope steeper than the leap, the feet ride up over the ground rather than passing into it: only
  // the step's own climb into it, never a scavenger already fallen well below.
  if (g.velocity.y > 0 && p.y < support && p.y > support - 0.6) p.y = support
  // On the ground a dash follows it down a slope, as walking does, rather than sailing off and landing hard.
  if (p.y <= support + (g.grounded ? (g.dash ? 0.6 : 0.23) : 0) && g.velocity.y <= 0) {
    p.y = support
    if (!g.grounded && g.velocity.y < -3.2) {
      g.landing = clamp(abs(g.velocity.y) * 0.085)
      g.cue(m.water(p.x, p.z) > support ? 'splash' : 'land')
      g.shake = max(g.shake, 0.039 * g.landing)
      g.sparks(p, grit(g, 0x998567), 8, 2.6)
    }
    g.grounded = true
    g.velocity.y = 0
    g.jumps = g.hoverTime = g.stint = g.lifter = 0
    rested(g)
    g.flightBase = p.y
    if (
      p.y > -4.5 &&
      (m.area !== Area.Island || p.z < -152 || p.z > 12 || abs(p.x) < 2.15) &&
      m.ground(p.x - 0.61, p.z) > -5 &&
      m.ground(p.x + 0.61, p.z) > -5 &&
      m.ground(p.x, p.z + 0.6) > -5 &&
      m.ground(p.x, p.z - 0.6) > -5
    )
      remember(g, p)
  } else g.grounded = false
  if (p.y < -5.86) {
    // Back to ground with room round it and room ahead along the way the scavenger went off, still holding what
    // they were holding: that waits until it is let go or steered.
    const to = refuge(g, p.x - g.safe.x, p.z - g.safe.z)
    const keys = g.held ?? (amount > 0.1 ? wish.clone().normalize() : undefined)
    g.cue('fall')
    g.immune = g.dash = 0
    g.damage(27 * g.pressure, p, false, 'A fall')
    p.set(to.x, to.y, to.z)
    g.safe.copy(p)
    g.held = keys
    g.kick.setScalar(0)
    g.velocity.setScalar(0)
    g.dodgeHeld = g.buffered = g.coyote = 0
    g.grounded = true
    g.anchor = undefined
    g.runningLeap = g.flying = false
    g.jumpHeld = g.carry = g.jumps = g.hoverTime = g.stint = g.lifter = 0
    rested(g)
    g.flightBase = p.y
    g.immune = 1
    // Put back outside a closed guardian's ground, they may come in from there: the limit starts again from here.
    g.outer = Infinity
    back = true
  }
  g.wet = m.water(p.x, p.z) > p.y + 0.08
  if (g.grounded && amount > 0.1 && !g.dash) {
    const old = Math.floor(g.stride / PI)
    g.stride += min(0.8, distance(p, before)) * 1.5
    if (old !== Math.floor(g.stride / PI)) {
      g.cue(g.wet ? 'splash' : m.area >= Area.Halls ? 'metal' : 'step', p, sprint ? 0.87 : 0.61)
    }
  }
  g.progress = m.route(p.x, p.z).along
  g.camera(dt)
  return back
}
// Back on the ground every Lift drone has a stint in it again.
function rested(g: Run) {
  for (const d of g.fleet) if (d.spent) d.spent = false
}
/** Seconds of carrying the Lift drones still have in them this flight. */
export function carrying(g: Run) {
  let left = 0
  for (const d of g.fleet)
    if (d.type === Bot.Lift && d.hp > 0 && !d.snared && !d.spent)
      left += stintOf(d) - (d.holding && g.hoverTime > 0 ? g.stint : 0)
  return max(0, left)
}
/** And how long all of them can carry from fresh. */
export const carried = (g: Run) => STINT * weight(g, Bot.Lift)
interface Candidate {
  e: Enemy
  d: number
  score: number
  point: V
}
function ring(g: Run, e: Enemy) {
  let best = e.p,
    near = g.aim.clone().cross(e.p.clone().sub(g.eye)).length()
  for (let j = 2; j < e.trail.length; j += 2) {
    const off = g.aim.clone().cross(e.trail[j].clone().sub(g.eye)).length()
    if (off < near - 0.2) {
      near = off
      best = e.trail[j]
    }
  }
  return best
}
function targets(g: Run, range: number, w: number, touch: boolean, gun: V) {
  const hits: Candidate[] = []
  const clear = (q: V) => g.map.trace(g.eye, q) >= 0.985 && g.map.trace(gun, q) >= 0.985
  for (const e of g.foes) {
    if (e.hidden || e.life <= 0) continue
    // A wall crawler is hit anywhere along its body: the ring nearest the crosshair stands for it.
    const heart = e.type === 'Wall' ? ring(g, e) : e.p
    const delta = heart.clone().sub(g.eye),
      d = delta.dot(g.aim)
    if (d < 0.18 || d > range + g.zoom || e.p.distanceTo(g.p) > range + e.size) continue
    const err = delta.addScaledVector(g.aim, -d)
    // Soldiers, masts and tall rigs also register hits above and below centre.
    const vertical =
      (
        { Soldier: 0.72, Guard: 0.74, Remnant: 1.36, Mast: 2.24, Mimic: 0.81, Halls: 1.31 } as Partial<
          Record<Enemy['type'], number>
        >
      )[e.type] ?? 0
    const center = heart.clone()
    center.y -= clamp(err.y, -vertical, vertical)
    const diff = center.clone().sub(g.eye)
    const along = diff.dot(g.aim)
    const off = diff.addScaledVector(g.aim, -along).length()
    const assistance = aimAssist(g.u[Up.AimAssist], d) + (touch ? d * 0.063 : 0)
    if (off > e.size + w + assistance) continue
    let point = center
    if (!clear(point)) {
      // Whatever shows over a wall or a crest can be hit: the part of the body under the crosshair, when its
      // middle is hidden.
      point = g.eye
        .clone()
        .addScaledVector(g.aim, along)
        .sub(center)
        .clampLength(0, e.size * 0.8)
        .add(center)
      if (!clear(point)) continue
    }
    // What the crosshair is on comes first, the nearest of it; Aim assist only reaches for a near miss when the
    // crosshair is on nothing, so a crowd never takes the shot from the one aimed at.
    const gap = off - e.size - w
    const score = (gap > 0 ? 100 + (gap / d) * 48 : 0) + d * 0.014
    hits.push({ e, d, score, point })
  }
  return hits.sort((a, b) => a.score - b.score)
}
/** What one shot of the gun does before upgrades. */
export const GUN = 30
/**
 * The lance, on the right button or F: the gun's whole charge in one shot. It charges for under a third of a second,
 * goes through everything on its line for twelve times a normal shot, staggers and throws back what it hits, bursts
 * where it lands, and the gun needs six seconds before it can do it again. Each Heavy shot stack hits harder and
 * recharges sooner.
 */
export const LANCE = { wind: 0.3, wait: 6, power: 12, width: 0.46, splash: 3.6, shove: 3.4 }
/** Seconds the lance takes to recharge, with this many Heavy shot stacks. */
export const lanceWait = (u: readonly number[]) =>
  LANCE.wait / (1 + 0.12 * (u[Up.StrongerHeavyShot] ?? 0) + 0.25 * (u[Up.TwoHeavyShots] ?? 0))
/** What one lance does to each foe on its line. */
export const lancePower = (u: readonly number[]) =>
  GUN * (1 + GROWTH * u[Up.MoreDamage]) * LANCE.power * (1 + 0.3 * (u[Up.StrongerHeavyShot] ?? 0))
/** The gun hits harder with its owner off the ground, for each Stronger in the air stack. */
const sky = (g: Run) => (g.grounded ? 1 : 1 + SKY * g.u[Up.StrongerInTheAir])
/** Whatever the gun has set alight burns: hotter the longer it was kept on it, dying down once it is left alone. */
function burn(g: Run, dt: number) {
  g.ember -= dt
  const now = g.ember <= 0
  if (now) g.ember = 0.25
  for (const e of g.foes) {
    if (!e.blaze) continue
    if (e.life <= 0) e.blaze = 0
    else if (g.t - (e.lit ?? 0) > 2) e.blaze = max(0, e.blaze - dt * 0.6)
    if (!now || !e.blaze) continue
    g.sparks(e.p, 0xff9a3c, 1 + Math.round(e.blaze * 3), 2.4)
    g.hit(
      e,
      BURN * alone(g) * g.u[Up.BurningShots] * (1 + GROWTH * g.u[Up.MoreDamage]) * e.blaze * 0.25,
      e.p,
      false,
      false,
      true,
    )
  }
}
/** Sets a foe alight, or feeds the fire it is in. */
function light(g: Run, e: Enemy, k: number) {
  if (!g.u[Up.BurningShots] || e.life <= 0) return
  e.blaze = min(1, (e.blaze ?? 0) + k)
  e.lit = g.t
}
function lance(g: Run, input: Intent) {
  const u = g.u,
    range = 64 + 8 * u[Up.LongerRange],
    w = LANCE.width
  const bore = plus(g.p, 0, 1.34)
  const wall = g.map.trace(bore, g.muzzle, 0.05)
  if (wall < 1) g.muzzle.lerpVectors(bore, g.muzzle, max(0, wall - 0.04))
  const gun = wall < 1 ? bore : g.muzzle
  const candidates = targets(g, range, w, input.touch, gun)
  const first = candidates[0]
  // It leaves along the line to what the sight is on, and carries on to the first wall behind it.
  const far = g.eye.clone().addScaledVector(g.aim, range + g.zoom)
  far.lerpVectors(g.eye, far, g.map.trace(g.eye, far))
  const line = (first ? first.point : far).clone().sub(gun).normalize()
  const end = gun.clone().addScaledVector(line, range)
  end.lerpVectors(gun, end, g.map.trace(gun, end))
  const critical = g.rnd() < 1 - Math.pow(0.875, u[Up.CriticalHits])
  const power = lancePower(u) * sky(g) * alone(g) * (critical ? 2 : 1)
  const tint = critical ? 0xffca68 : 0xfff1c4
  g.beam(g.muzzle, end, tint, w, 0.42)
  g.beam(g.muzzle, end, 0xffffff, w * 0.4, 0.22)
  g.beam(g.muzzle, end, gold, w * 2.1, 0.14)
  g.ring(g.muzzle, tint, 2.4, 0.26)
  g.ring(end, tint, LANCE.splash, 0.5)
  g.sparks(end, tint, 26, 9)
  const struck = new Set<Enemy>()
  for (const { e, point } of candidates) {
    const v = point.clone().sub(gun),
      along = v.dot(line)
    if (along < 0 || v.addScaledVector(line, -along).length() > e.size + w + 0.28) continue
    struck.add(e)
    crack(e)
    g.hit(e, power, g.muzzle, true, critical)
    light(g, e, 0.35)
    g.sparks(point, tint, 20, 8)
    g.ring(point, tint, 1.4 + e.size * 0.8, 0.36)
    stagger(g, e, line)
  }
  // It bursts where it stops: whatever stands round the first thing it struck, or where it met a wall, is caught.
  const at = first && struck.has(first.e) ? first.point : end
  for (const e of around(g, at, LANCE.splash)) {
    if (struck.has(e)) continue
    crack(e)
    g.hit(e, power * 0.35, at, false, false, true)
    stagger(g, e, e.p.clone().sub(at).setY(0).normalize(), 0.5)
  }
  if (struck.size || g.p.distanceTo(end) < range - 0.1) {
    g.cue('blast', at, 0.85)
    g.boom(at, 1.15)
  }
  if (first && struck.has(first.e))
    for (const d of g.fleet)
      if (d.type === Bot.Echo && d.hp > 0 && master(d) && g.map.trace(d.p, first.point) > 0.98) {
        g.beam(d.p, first.point, tint, w * 0.6, 0.34)
        g.hit(first.e, power * trick(d, 0, 0.45, 0.9), d.p)
        d.pulse = 1
        d.yaw = bearing(d.p, first.point)
      }
  g.focus = first?.e
  g.recoil = 2.4
  g.shake = max(0.26, g.shake)
  g.fireCd = 0.3
  // It shoves back, more than a step's worth on the ground.
  g.kick.x -= line.x * 6.2
  g.kick.z -= line.z * 6.2
}
// What a lance does to the body it hits: anything but a guardian reels and is thrown back along the shot; a guardian
// is only dragged for a moment.
function stagger(g: Run, e: Enemy, line: V, k = 1) {
  if (e.life <= 0 || slips(e)) return
  if (e.boss) {
    e.slow = max(e.slow, 1.4 * k)
    return
  }
  e.stun = max(e.stun, 1.3 * k)
  if (!e.mobile) return
  haul(g, e, e.p.clone().addScaledVector(line.clone().setY(0).normalize(), LANCE.shove * k), e.flying ? 0.95 : 1)
}
export function weapon(g: Run, input: Intent, dt: number) {
  const u = g.u
  burn(g, dt)
  g.fireCd = max(-dt, g.fireCd - dt)
  g.recoil = max(0, g.recoil - dt * 7.1)
  // Armour breaking is rarer than a hit and stays a little longer. The next shot's mark replaces any of them.
  g.strike = max(0, g.strike - dt * (g.landed === 'break' ? 3.2 : 6.1))
  g.heat = max(0, g.heat - dt * (g.hot ? 0.37 : input.fire ? 0.16 : 0.44))
  if (g.hot && g.heat < 0.22) {
    g.hot = false
    g.cue('cool')
  }
  if (g.focus && (g.focus.life <= 0 || !input.fire)) g.focus = undefined
  // A quick tap of the trigger always fires once, even when it is let go before the gun is ready again.
  if (input.fire && !g.trigger) g.tap = 0.2
  g.trigger = input.fire
  if (g.wind <= 0 && g.fireCd <= 0) g.tap = max(0, g.tap - dt)
  // The lance. A press a moment early waits; once it starts charging nothing else leaves the gun until it has.
  if (g.lanceCd > 0 && g.lanceCd <= dt) g.cue('ready', g.p, 0.5)
  g.lanceCd = max(0, g.lanceCd - dt)
  // Extra heavy shots fill one after another behind the first.
  if (g.lanceCd <= 0 && g.spare < u[Up.TwoHeavyShots]) {
    g.spare++
    g.lanceCd = lanceWait(u)
  }
  g.lanceHeld = input.heavy ? 0.25 : max(0, g.lanceHeld - dt)
  if (g.wind > 0) {
    g.wind = max(0, g.wind - dt)
    // The charge gathers at the muzzle, brighter and wider as it comes, and the gun leans back into it.
    const k = 1 - g.wind / LANCE.wind
    g.sparks(g.muzzle, 0xfff1c4, 1 + Math.round(k * 3), 1.2 + k * 2.4)
    g.recoil = max(g.recoil, 0.3 + 0.5 * k)
    g.shake = max(g.shake, 0.02 * k)
    if (!g.wind) lance(g, input)
    return
  }
  // A Gun jammer has it: a press only clicks, and arcs run round the muzzle.
  g.hush = max(0, g.hush - dt)
  if (g.hush > 0) {
    if ((input.fire || input.heavy) && g.fireCd <= 0) {
      g.fireCd = 0.34
      g.sparks(g.muzzle, 0x8fb4ff, 4, 2.6)
      g.cue('zap', g.p, 0.35)
    }
    g.tap = g.lanceHeld = 0
    return
  }
  if (g.lanceHeld > 0 && (g.lanceCd <= 0 || g.spare > 0) && g.dash <= 0.135) {
    g.lanceHeld = 0
    g.wind = LANCE.wind
    g.ring(g.muzzle, 0xfff1c4, 1.1, LANCE.wind)
    if (g.lanceCd <= 0) g.lanceCd = lanceWait(u)
    else g.spare--
    g.cue('lance')
    return
  }
  if ((!input.fire && g.tap <= 0) || g.hot || g.fireCd > 0 || g.dash > 0.135) return
  g.tap = 0
  g.fireCd += 0.184 / (1 + 0.175 * u[Up.FasterFire])
  g.heat += (0.088 * coolShot(u[Up.FasterFire])) / (1 + 0.24 * u[Up.LessOverheating])
  if (g.heat >= 1) {
    g.hot = true
    g.cue('hot')
  }
  g.recoil = 1
  g.shake = max(0.017, g.shake)
  g.cue('fire')
  const range = 48 + 8 * u[Up.LongerRange],
    w = 0.081 + 0.038 * u[Up.BiggerShots],
    reach = w + reachPerStack * u[Up.BiggerShots]
  // The gun is held at shoulder height. A muzzle that would reach into a wall stops at its face and the shot
  // leaves from the shoulder, so a waist-high wall is cover to fire over and never a way through a tall one.
  const bore = plus(g.p, 0, 1.34)
  const wall = g.map.trace(bore, g.muzzle, 0.05)
  if (wall < 1) g.muzzle.lerpVectors(bore, g.muzzle, max(0, wall - 0.04))
  const gun = wall < 1 ? bore : g.muzzle
  const candidates = targets(g, range, reach, input.touch, gun)
  const first = candidates[0]
  g.focus = first?.e
  const miss = g.eye.clone().addScaledVector(g.aim, range + g.zoom)
  miss.lerpVectors(g.eye, miss, g.map.trace(g.eye, miss))
  miss.lerpVectors(gun, miss, g.map.trace(gun, miss))
  const critical = g.rnd() < 1 - Math.pow(0.875, u[Up.CriticalHits])
  const power = GUN * (1 + GROWTH * u[Up.MoreDamage]) * sky(g) * alone(g) * (critical ? 2 : 1)
  const tint = critical ? 0xffca68 : gold
  if (!first) {
    g.beam(g.muzzle, miss, tint, w)
    if (g.p.distanceTo(miss) < range - 0.1) g.sparks(miss, 0xffda8d, 4, 3)
    return
  }
  const curve =
    u[Up.AimAssist] || input.touch
      ? g.eye
          .clone()
          .addScaledVector(g.aim, first.d * 0.55)
          .lerp(g.muzzle.clone().lerp(first.point, 0.55), 0.44)
      : undefined
  g.beam(g.muzzle, first.point, tint, w, 0.107, curve)
  const line = first.point.clone().sub(g.muzzle).normalize()
  const hit = new Set<Enemy>(),
    chill = mastered(g, Bot.Rime)
  let last = first.point
  for (const { e, point, d } of candidates.sort((a, b) => a.d - b.d)) {
    if (e !== first.e) {
      if (d <= first.d || hit.size > u[Up.PiercingShots]) continue
      const v = point.clone().sub(g.muzzle)
      if (v.addScaledVector(line, -v.dot(line)).length() > e.size + reach + 0.28) continue
      g.beam(last, point, tint, w)
    }
    hit.add(e)
    if (chill && !e.boss) e.slow = max(e.slow, trick(chill, 0, 1.6, 3.2))
    g.hit(e, power, g.muzzle, true, critical)
    light(g, e, 0.05)
    g.sparks(point.clone().addScaledVector(line, -0.82 * e.size), tint, critical ? 13 : 6, 5)
    last = point
    if (hit.size > u[Up.PiercingShots]) break
  }
  // The Remnant's echo repeats the shot from where it hangs.
  for (const d of g.fleet)
    if (d.type === Bot.Echo && d.hp > 0 && g.map.trace(d.p, first.point) > 0.98) {
      g.beam(d.p, first.point, tint, w * 0.8, 0.1)
      g.hit(first.e, power * 0.45 * better(d), d.p)
      d.pulse = 1
      d.yaw = bearing(d.p, first.point)
      d.pitch = atan2(first.point.y - d.p.y, distance(first.point, d.p))
    }
  for (let i = 0; i < u[Up.BouncingShots]; i++) {
    let next: Enemy | undefined,
      best = 13
    for (const e of g.foes) {
      if (hit.has(e) || e.life <= 0 || e.hidden) continue
      const d = e.p.distanceTo(last)
      if (d < best && g.map.trace(last, e.p) > 0.98) {
        next = e
        best = d
      }
    }
    if (!next) break
    g.beam(last, next.p, tint, w * 0.79)
    g.hit(next, power * 0.59, last, false, false, true)
    hit.add(next)
    last = next.p
  }
}

function utility(g: Run, d: Drone, dt: number) {
  const n = d.type
  if (n === Bot.Thresher) thresher(g, d, dt)
  if (n === Bot.Picket && d.cd <= 0) picket(g, d)
  if (n === Bot.Healer && g.hp < g.maxHP) {
    g.hp = min(
      g.maxHP,
      g.hp + dt * 1.21 * bonus(g, 'care', 1.5) * better(d) * (g.hp < g.maxHP / 2 ? trick(d, 1, 2, 3) : 1),
    )
    if (d.cd <= 0) {
      g.beam(d.p, g.chest, mint, 0.026, 0.39)
      d.pulse = 1
      g.cue('heal', d.p, 0.37)
      d.cd = 2.8
    }
  }
  if (n === Bot.Fixer) {
    let hurt: Drone | undefined
    for (const other of g.fleet) {
      if (other === d || other.hp <= 0 || other.hp >= g.botHealth) continue
      other.hp = min(g.botHealth, other.hp + dt * 1.72 * bonus(g, 'care', 1.5) * better(d))
      if (!hurt || other.hp < hurt.hp) hurt = other
    }
    if (hurt && d.cd <= 0) {
      g.beam(d.p, hurt.p, mint, 0.036, 0.46)
      d.pulse = 1
      d.cd = 1.06
      g.cue('heal', d.p, 0.24)
    }
  }
  if (n === Bot.Seeker && g.seek && d.cd <= 0) {
    g.beam(d.p, g.seek.p, 0xa2fff0, 0.025, 0.48)
    d.cd = 1.36
    d.pulse = 1
    d.yaw = bearing(d.p, g.seek.p)
  }
  if (n === Bot.SlowField) {
    // Each field contributes to slowing, not a permanent pin.
    const r = d.level > 3 ? 20 : d.level > 1 ? 16 : 12
    for (const e of g.foes)
      if (e.p.distanceTo(d.p) < r && !e.hidden) {
        e.slow = max(e.slow, 0.21)
        // Two of them on one enemy: the stronger holds.
        if (master(d)) {
          e.brittle = max((e.frail ?? 0) > g.t ? (e.brittle ?? FRAIL) : FRAIL, trick(d, 1, FRAIL, FRAILER))
          e.frail = g.t + 0.25
        }
      }
    if (d.cd <= 0 && g.fight > 0) {
      g.ring(g.p, blue, r, 1.35)
      d.pulse = 1
      d.cd = 2.32
      g.cue('zap', d.p, 0.31)
    }
  }
  if (n === Bot.Warden) {
    // The warden's ward: a short shield over every drone, then shards at whatever is near.
    if (d.cd <= 0 && g.fight > 0) {
      d.cd = 2.5 / (1 + 0.16 * g.u[Up.DroneFireRate])
      d.pulse = 1
      d.charge++
      if (d.charge % 4 === 1) {
        for (const other of g.fleet) if (other.hp > 0) other.shield = max(other.shield, 22)
        g.shield = max(g.shield, min(g.shield + 14, WARDED))
        g.ring(d.p, blue, 9, 0.6)
        g.cue('block', d.p, 0.8)
      }
      let shots = 0
      for (const e of g.foes) {
        if (shots >= trick(d, 3, 6, 9) || e.life <= 0 || e.hidden || spared(e) || distance(e.p, d.p) > 30) continue
        if (g.map.trace(d.p, e.p) < 0.985) continue
        g.beam(d.p, e.p, blue, 0.06, 0.12)
        g.hit(e, 9 * might(g, d), d.p)
        shots++
      }
      if (shots) g.cue('lightShot', d.p, 0.7)
    }
  }
  if (n === Bot.Booster && g.run > 0.48) d.pulse = g.run
}
// Riposte: when the scavenger dashes through a hit, it crosses the gap to whatever threw it
// and strikes once, hard. Against a guardian the blow is a share of its life.
function riposte(g: Run, d: Drone, from: V) {
  const e = around(g, from, 9)[0] ?? g.nearest(g.p, 22, undefined, false)
  if (!e || distance(e.p, g.p) > 28) return false
  const k = might(g, d),
    start = d.p.clone(),
    toward = e.p.clone().sub(start).normalize()
  // It lunges in, but stays near enough to the scavenger to fall back into formation.
  const end = e.p.clone().addScaledVector(toward, -(e.size + 0.7))
  const reach = end.clone().sub(g.chest)
  if (reach.length() > 12) end.copy(g.chest).addScaledVector(reach.normalize(), 12)
  end.lerpVectors(start, end, g.map.trace(start, end, 0.2))
  d.p.copy(end)
  g.beam(start, end, steelWhite, 0.05, 0.2)
  g.beam(end, e.p, steelWhite, 0.15, 0.13)
  g.hit(e, e.boss ? e.max * 0.0024 * k : 70 * k, d.p)
  if (!e.boss) e.stun = max(e.stun, 1.1)
  if (master(d))
    for (const o of around(g, e.p, trick(d, 5, 5, 10), e)) {
      g.beam(e.p, o.p, steelWhite, 0.08, 0.16)
      g.hit(o, o.boss ? o.max * 0.0024 * k : 70 * k, d.p)
    }
  g.ring(e.p, steelWhite, 1.6 + e.size, 0.32)
  g.sparks(e.p, steelWhite, 16, 7)
  g.cue('swing', d.p, 0.95)
  d.pulse = 1
  d.yaw = bearing(start, e.p)
  d.pitch = atan2(e.p.y - start.y, distance(e.p, start))
  d.cd = 1.1
  return true
}
// Thresher: winds up while enemies press in round the scavenger, faster the more of them,
// then lashes out in a ring that cuts them and throws them back.
function thresher(g: Run, d: Drone, dt: number) {
  let crowd = 0
  const r = trick(d, 7.5, 11.3, 15)
  // Round the scavenger, or round itself once it has been sent somewhere.
  const at = hub(g) ? plus(d.p, 0, -1) : g.p
  for (const e of g.foes)
    if (e.life > 0 && !e.hidden && e.alert && distance(e.p, at) < r + 1 + e.size) crowd += e.boss ? 2 : 1
  // Past three Threshers they share the wind-up rather than add to it.
  const share = min(1, 3 / g.counts[Bot.Thresher])
  d.charge = crowd ? min(1, d.charge + dt * 0.14 * min(6, crowd) * share) : max(0, d.charge - dt * 0.05)
  if (d.charge < 1 || d.cd > 0) return
  const k = might(g, d)
  let struck = 0
  for (const e of around(g, at, r)) {
    if (abs(e.p.y - at.y) > 5) continue
    g.hit(e, (e.type === 'Swarm' ? 64 : 26) * k, d.p)
    if (struck++ < 6) g.beam(d.p, e.p, rose, 0.045, 0.16)
    if (e.boss || !e.mobile) {
      e.slow = max(e.slow, 0.8)
      continue
    }
    const out = e.p.clone().sub(at).setY(0)
    if (out.lengthSq() < 0.01) out.set(cos(e.seed), 0, sin(e.seed))
    haul(g, e, e.p.clone().addScaledVector(out.normalize(), 3.4), 0.95)
    e.stun = max(e.stun, 0.4)
  }
  g.ring(plus(at, 0, 0.6), rose, r, 0.45)
  g.sparks(d.p, rose, 14, 6)
  g.cue(struck ? 'swing' : 'grind', d.p, 0.85)
  d.charge = 0
  d.pulse = 1
  d.cd = 0.6
}
// Picket: shoots down the round that would reach the scavenger soonest. A guardian's fire
// takes it longer to recover from.
function picket(g: Run, d: Drone) {
  const best = incoming(g)
  if (!best) {
    d.cd = 0.05
    return
  }
  d.pulse = 1
  d.yaw = bearing(d.p, best.p)
  d.pitch = atan2(best.p.y - d.p.y, distance(best.p, d.p))
  // Past three Pickets they share the work rather than add to it.
  d.cd = ((best.heavy ? 2.1 : 0.62) * max(1, g.counts[Bot.Picket] / 3)) / (1 + 0.16 * g.u[Up.DroneFireRate]) / better(d)
  if (g.jam > 0 && g.rnd() < 0.5) {
    g.beam(d.p, plus(best.p, g.rnd() * 3 - 1.5, 1.5, 0), 0xff7cac, 0.03, 0.09)
    return
  }
  // One it has shot down is not there to be found again.
  for (let b: Round | undefined = best, n = trick(d, 1, 2, 3); b && n > 0; n--, b = incoming(g)) {
    b.life = -1
    g.beam(d.p, b.p, ice, 0.035, 0.1)
    g.sparks(b.p, ice, 7, 3.4)
    g.cue('block', b.p, 0.45)
  }
}
// The round that would reach the scavenger soonest.
function incoming(g: Run) {
  const chest = g.chest
  let best: Round | undefined,
    soon = 1.3
  for (const b of g.projectiles) {
    if (b.life <= 0) continue
    const rel = chest.clone().sub(b.p),
      far = rel.length()
    if (far > 12) continue
    const speed = b.v.length(),
      closing = rel.dot(b.v) / max(0.01, far)
    if (closing < 0.5) continue
    // How wide of the chest it would pass.
    if (rel.addScaledVector(b.v, -(rel.dot(b.v) / (speed * speed))).length() > 1.9 + b.radius) continue
    if (far / closing < soon) {
      soon = far / closing
      best = b
    }
  }
  return best
}
const might = (g: Run, d: Drone) =>
  bonus(g, 'gun', 1.25) *
  (1 + g.u[Up.DroneDamage] * GROWTH) *
  better(d) *
  (d.hacked ? 1 + g.u[Up.StrongerHackedDrones] * 0.31 : 1)
// Everything alive within `r` of a point, nearest first.
function around(g: Run, at: V, r: number, skip?: Enemy) {
  const found: Enemy[] = []
  for (const e of g.foes) if (e !== skip && e.life > 0 && !e.hidden && distance(e.p, at) < r + e.size) found.push(e)
  return found.sort((a, b) => a.p.distanceToSquared(at) - b.p.distanceToSquared(at))
}
const reachOf: Record<number, number> = {
  [Bot.HeavyGunner]: 39,
  [Bot.EMP]: 17,
  [Bot.Scatter]: 13,
  [Bot.Lancer]: 52,
  [Bot.Arc]: 24,
  [Bot.Mortar]: 36,
  [Bot.Beacon]: 40,
}
const pace: Record<number, number> = {
  [Bot.Gunner]: 0.91,
  [Bot.HeavyGunner]: 2.29,
  [Bot.RapidGunner]: 0.276,
  [Bot.EMP]: 7.4,
  [Bot.Splitter]: 1.15,
  [Bot.Scatter]: 1.5,
  [Bot.Lancer]: 3.4,
  [Bot.Arc]: 1.9,
  [Bot.Mortar]: 3.6,
  [Bot.Mire]: 2.3,
  [Bot.Beacon]: 0.12,
}
// The five later gunners and two of the guardians' drones.
function special(g: Run, d: Drone, e: Enemy) {
  const n = d.type,
    k = might(g, d)
  if (n === Bot.Splitter) {
    g.beam(d.p, e.p, gold, 0.06, 0.1)
    g.hit(e, 8 * k, d.p)
    for (const other of around(g, e.p, 9, e)
      .filter((o) => !spared(o))
      .slice(0, trick(d, 2, 4, 6))) {
      g.beam(e.p, other.p, gold, 0.04, 0.12)
      g.hit(other, 6 * k, e.p)
    }
    g.cue('lightShot', d.p, 0.8)
  } else if (n === Bot.Scatter) {
    const right = heading(d.yaw + PI / 2)
    for (let j = -2; j <= 2; j++)
      g.beam(
        d.p,
        e.p
          .clone()
          .addScaledVector(right, j * 0.55)
          .add(new V(0, (j % 2) * 0.4, 0)),
        gold,
        0.035,
        0.09,
      )
    g.hit(e, 26 * k, d.p)
    const near = around(g, e.p, trick(d, 4.5, 4.5, 9), e)
    for (const other of near) g.hit(other, 7 * k, d.p)
    if (master(d)) for (const other of [e, ...near]) stagger(g, other, other.p.clone().sub(d.p), 0.6)
    g.cue('heavyShot', d.p, 0.7)
  } else if (n === Bot.Lancer) {
    const dir = e.p.clone().sub(d.p).normalize(),
      end = d.p.clone().addScaledVector(dir, 52)
    end.lerpVectors(d.p, end, g.map.trace(d.p, end))
    const far = d.p.distanceTo(end)
    for (const other of g.foes) {
      if (other.life <= 0 || other.hidden) continue
      const along = other.p.clone().sub(d.p).dot(dir)
      if (along < 0 || along > far + other.size) continue
      if (d.p.clone().addScaledVector(dir, along).distanceTo(other.p) < other.size + 0.5) {
        g.hit(other, 30 * k, d.p)
        if (master(d) && !other.boss) other.stun = max(other.stun, trick(d, 0, 1.2, 2.4))
      }
    }
    g.beam(d.p, end, 0xfff9d0, 0.13, 0.22)
    g.cue('heavyShot', d.p)
  } else if (n === Bot.Arc) {
    let from = d.p,
      power = 9.5 * k
    const struck = [e]
    for (let j = 0; j < trick(d, 4, 8, 16); j++) {
      const next = struck[j]
      if (!next) break
      g.beam(from, next.p, blue, 0.05, 0.14)
      g.hit(next, power, from)
      from = next.p
      if (!master(d)) power *= 0.8
      const hop = around(g, from, 8).find((o) => !struck.includes(o) && !spared(o))
      if (hop) struck.push(hop)
    }
    g.cue('zap', d.p, 0.6)
  } else if (n === Bot.Mortar || n === Bot.Mire) {
    const acid = n === Bot.Mire,
      at = e.p.clone(),
      tint = acid ? 0xb6ff5c : gold,
      r = acid ? trick(d, 4.5, 4.5, 9) : trick(d, 5, 10, 15)
    g.beam(
      d.p,
      at,
      tint,
      acid ? 0.12 : 0.09,
      0.3,
      d.p
        .clone()
        .lerp(at, 0.5)
        .add(new V(0, 6, 0)),
    )
    g.ring(at, tint, r, 0.5)
    g.sparks(at, tint, 16, 6)
    for (const other of around(g, at, r)) {
      g.hit(other, (other === e ? (acid ? 20 : 24) : acid ? 10 : 16) * k, at)
      if (acid) other.slow = 2.6
      if (acid && master(d)) {
        other.brittle = (other.frail ?? 0) > g.t ? other.brittle : undefined
        other.frail = g.t + 2.6
      }
    }
    g.cue(acid ? 'splash' : 'blast', at, 0.7)
  } else if (n === Bot.Beacon) {
    // The beacon's beam grows stronger for as long as it stays on one thing. It never stops, so a faster rate burns hotter.
    d.charge = min(1, d.charge + 0.12 / 4)
    // It whitens as it heats: red is the enemy's colour.
    g.beam(d.p, e.p, blend(0xffa53d, 0xfff2cc, 0.8 * d.charge), 0.035 + 0.07 * d.charge, 0.13)
    g.hit(e, (12 + trick(d, 34, 80, 126) * d.charge) * 0.12 * k * (1 + 0.16 * g.u[Up.DroneFireRate]), d.p)
  }
}
function fireDrone(g: Run, d: Drone) {
  const n = d.type
  const held =
    n === Bot.Beacon && d.target && d.target.life > 0 && distance(d.target.p, d.p) < 42 ? d.target : undefined
  const range = reachOf[n] ?? 30,
    clear = (x?: Enemy) => (x && x.life > 0 && g.map.trace(d.p, x.p) > 0.985 ? x : undefined)
  // The enemy it was sent at comes before the nearest one.
  const prey = g.prey && g.prey.p.distanceTo(d.p) < range + g.prey.size ? clear(g.prey) : undefined
  let e = prey ?? clear(held) ?? g.nearest(d.p, range)
  // A guardian is proof against the EMP: it keeps its pulse for what comes with one.
  if (n === Bot.EMP && e?.boss) e = around(g, g.p, 16).find((o) => !o.boss)
  if (n === Bot.Beacon && e !== d.target) d.charge = 0
  d.target = e
  if (!e) {
    d.cd = 0.17
    return
  }
  d.cd = (pace[n] ?? 5.2) / (n === Bot.Beacon ? 1 : 1 + 0.16 * g.u[Up.DroneFireRate])
  // What these three do has no strength to raise, so they do it more often.
  if (n === Bot.EMP || n === Bot.Harpoon || n === Bot.Anchor) d.cd /= better(d)
  d.pulse = 1
  d.yaw = bearing(d.p, e.p)
  d.pitch = atan2(e.p.y - d.p.y, distance(e.p, d.p))
  if (g.jam > 0 && g.rnd() < 0.63) {
    g.beam(d.p, plus(d.p, g.rnd() * 18 - 9, 6, -8), 0xff7cac)
    g.cue('zap', d.p, 0.51)
    return
  }
  if (n >= Bot.Splitter) special(g, d, e)
  else if (n < Bot.Healer) {
    g.beam(d.p, e.p, gold, [0.054, 0.15, 0.033][n], n === Bot.HeavyGunner ? 0.158 : 0.083)
    g.cue(n === Bot.HeavyGunner ? 'heavyShot' : 'lightShot', d.p, n === Bot.RapidGunner ? 0.53 : 0.77)
    g.hit(e, [9, 29, 2.7][n] * might(g, d), d.p)
    g.sparks(e.p, gold, 3)
    // The heavy gunner's shot rocks what it hits; the rapid gunner marks it for the scavenger's gun.
    if (n === Bot.HeavyGunner && !e.boss) e.stun = max(e.stun, 0.45)
    if (n === Bot.HeavyGunner && master(d)) {
      g.ring(e.p, gold, 4, 0.35)
      for (const o of around(g, e.p, 4, e)) g.hit(o, trick(d, 0, 14, 28) * might(g, d), e.p)
    }
    if (n === Bot.RapidGunner) {
      e.mark = max((e.marked ?? 0) > g.t ? (e.mark ?? MARK) : MARK, trick(d, MARK, 1.5, 1.8))
      e.marked = g.t + 2.5
    }
    // A level 3 Gunner has a shot for the next one too, and a level 5 one for the next two.
    if (n === Bot.Gunner && master(d)) {
      const shot = [e]
      for (let i = trick(d, 0, 1, 2); i > 0; i--) {
        const o = g.nearest(d.p, range, shot)
        if (!o) break
        shot.push(o)
        g.beam(d.p, o.p, gold, 0.054, 0.083)
        g.hit(o, 9 * might(g, d), d.p)
        g.sparks(o.p, gold, 3)
      }
    }
  } else if (n === Bot.EMP) {
    for (const other of g.foes)
      if (!other.hidden && !other.boss && distance(other.p, g.p) < 16) {
        other.stun = 2.36
        g.beam(d.p, other.p, blue, 0.055, 0.24)
        if (master(d)) g.hit(other, trick(d, 0, 24, 72) * might(g, d), d.p)
      }
    g.ring(g.p, blue, 16, 0.45)
    g.cue('zap', d.p)
  } else if (n === Bot.Harpoon || n === Bot.Anchor) {
    g.beam(d.p, e.p, n === Bot.Harpoon ? mint : blue, 0.07, 0.53)
    g.cue('latch', d.p, 0.72)
    if (n === Bot.Harpoon && !e.boss && e.mobile) {
      const goal = e.p.clone().lerp(g.chest, 0.62)
      haul(g, e, goal, 0.97)
      e.stun = max(e.stun, trick(d, 0.39, 2, 4))
    } else if (n === Bot.Anchor) {
      if (e.boss) e.slow = max(e.slow, 1.4)
      else e.pin = 3.33
      const others = around(g, d.p, range, e).filter((x) => !x.boss && !spared(x) && x.pin <= 0 && clear(x))
      for (const o of others.slice(0, trick(d, 0, 1, 2))) {
        g.beam(d.p, o.p, blue, 0.07, 0.53)
        o.pin = 3.33
      }
    }
  }
}
// How each drone keeps its place. Most fly in the two banks at the scavenger's shoulders. The long guns hang
// back and high; the field drones circle; the Seeker goes ahead to what it has found; Salvage goes out for
// scrap; and the ones that work up close go out to meet the nearest enemy, this many metres at most.
const ways: Record<number, 'back' | 'ring' | 'lead' | number> = {
  [Bot.HeavyGunner]: 'back',
  [Bot.Lancer]: 'back',
  [Bot.Mortar]: 'back',
  [Bot.Mire]: 'back',
  [Bot.EMP]: 'ring',
  [Bot.SlowField]: 'ring',
  [Bot.Seeker]: 'lead',
  [Bot.Harpoon]: 6,
  [Bot.Anchor]: 7,
  [Bot.Scatter]: 9,
  [Bot.Arc]: 6.5,
}
/** How far a lone Salvage drone goes for scrap; each further one adds a little. */
const FETCH = 16
function salvage(g: Run, d: Drone, center: V, goal: V, dt: number) {
  let l = d.fetch
  const range = FETCH * better(d)
  if (l && (!g.stock.includes(l) || l.p.distanceTo(center) > range + 10)) l = undefined
  // A piece it cannot get to (behind a wall, the scavenger gone on) is given up after four seconds and left
  // alone until another has been fetched or it has had a rest.
  d.fetching = l ? (d.fetching ?? 0) + dt : 0
  if (l && d.fetching > 4) {
    d.left = l
    d.cd = 3
    l = undefined
  }
  if (!l && d.left && d.cd <= 0) d.left = undefined
  if (!l) {
    let best = range + 3 * (g.counts[Bot.Salvage] - 1)
    for (const other of g.stock) {
      if (other.kind !== 'Scrap' || other.age < 0.3 || other === d.left) continue
      const far = other.p.distanceTo(center)
      if (far >= best || g.fleet.some((o) => o !== d && o.fetch === other)) continue
      if (g.map.trace(center, other.p) < 0.9) continue
      l = other
      best = far
    }
  }
  d.fetch = l
  if (!l) return false
  goal.set(l.p.x, l.p.y + 0.5, l.p.z)
  d.yaw += arc(d.yaw, bearing(d.p, l.p)) * 0.3
  if (distance(d.p, l.p) < 0.8 && Math.abs(d.p.y - l.p.y) < 1.6) {
    // Picked up: it is the scavenger's the moment the claw closes.
    g.stock.splice(g.stock.indexOf(l), 1)
    g.scrap += (1 + g.u[Up.MoreScrapFromKills] + (team(g, 'salvage') ? 1 : 0)) * trick(d, 1, 2, 3)
    g.cue('pickup', l.p, 0.65)
    g.sparks(l.p, 0xffb55f, 5, 2.7)
    g.beam(d.p, center, 0xffb55f, 0.02, 0.22)
    d.pulse = 1
    d.fetch = d.left = undefined
    d.fetching = 0
  }
  return true
}
// The Seeker flies ahead toward the cell or crate it has found, as far as eight metres, and waits there.
function lead(g: Run, center: V, goal: V) {
  const l = g.seek
  if (!l) return false
  const to = l.p.clone().sub(center),
    far = to.length()
  if (far < 3) return false
  goal.copy(center).addScaledVector(to, min(8, far - 1.5) / far)
  goal.y = max(goal.y, center.y) + 0.6
  return true
}
// Out to meet the nearest enemy that has seen the scavenger: `out` metres from them at most, and never on top of it.
function close(g: Run, center: V, goal: V, out: number) {
  let foe: Enemy | undefined,
    best = out + 11
  for (const e of g.foes) {
    if (e.life <= 0 || e.hidden || !e.alert) continue
    const far = e.p.distanceTo(center)
    if (far < best && g.map.trace(center, e.p) > 0.9) {
      foe = e
      best = far
    }
  }
  if (!foe) return false
  const to = foe.p.clone().sub(center)
  const reach = clamp(best - foe.size - 2.6, 0, out)
  if (reach < 1.5) return false
  goal.lerp(
    center
      .clone()
      .addScaledVector(to, reach / best)
      .setY(max(center.y, foe.p.y) + 0.5),
    0.85,
  )
  return true
}
export function fleet(g: Run, dt: number) {
  mend(g, dt)
  g.hp = min(g.maxHP, g.hp + dt * g.u[Up.HealthRegen] * 0.57)
  g.shieldDelay -= dt
  // It fills to what the Shields hold. What a Warden adds on top stays until it is spent.
  if (g.shieldDelay <= 0) g.shield = max(g.shield, min(bubble(g), g.shield + dt * weight(g, Bot.Shield) * 2.1))
  g.jam = max(0, g.jam - dt)
  g.ward = min(wards(g), g.ward + dt * 0.8 * weight(g, Bot.Barrier))
  const center = plus(g.p, 0, 1.79),
    front = g.forward,
    answer = g.evaded
  g.evaded = undefined
  let carrier: Drone | undefined,
    struck = 0
  for (let i = g.fleet.length - 1; i >= 0; i--) {
    const d = g.fleet[i]
    if (d.hp <= 0) {
      d.death += dt * 1.85
      d.p.y -= dt * d.death * 5
      if (d.death >= 1) g.fleet.splice(i, 1)
      continue
    }
    d.hp = min(g.botHealth, d.hp + dt * g.u[Up.DronesRepairThemselves] * 0.62)
    if (d.hurt <= 0 && d.shield < g.u[Up.DronesGetASmallShield] * 13)
      d.shield = min(g.u[Up.DronesGetASmallShield] * 13, d.shield + dt * g.u[Up.DronesGetASmallShield] * 1.7)
    d.hurt = max(0, d.hurt - dt * 4)
    d.pulse = max(0, d.pulse - dt * 3.5)
    d.cd -= dt
    if (d.snared) continue
    if (d.type === Bot.Retriever && retrieve(g, d, center, dt)) continue
    // The Lift drone that has the scavenger (move) leaves the formation to take them by the pack. One coming in to
    // relieve another flies to it rather than appearing there.
    if (d.type === Bot.Lift && g.carry > 0.02 && !carrier && d.holding) {
      carrier = d
      d.p.lerp(plus(g.p, 0, 2.45), clamp((g.carry * 1.5 + dt * 14) * (0.12 + 0.88 * g.grip * g.grip)))
      d.yaw = g.yaw
      d.pitch = d.bank = 0
      if (g.flying) d.pulse = 1
      continue
    }
    // Two banks flanking the shoulder camera. Keep the centre of the screen clear
    // and let the outside bank lag behind through turns.
    const n = d.type,
      k = i % 2 ? 1 : -1,
      rank = Math.floor(i / 2)
    const x = 0.69 * g.shoulder + k * (2.27 + (rank % 3) * 1.01 + 0.39 * sin(g.t * 1.6 + i * 1.87))
    const depth = -0.65 + Math.floor(rank / 3) * 1.44 + cos(g.t * 0.91 + i * 1.4) * 0.8
    const high = 1.12 + (rank % 4) * 0.55 + 0.32 * cos(g.t * 2.7 + i)
    const way = ways[n]
    // The long guns hang high and behind the rest.
    const goal =
      way === 'back'
        ? plus(
            center,
            front.x * (depth + 1.7) - front.z * x * 1.25,
            high + 1.5,
            front.z * (depth + 1.7) + front.x * x * 1.25,
          )
        : plus(center, front.x * depth - front.z * x, high, front.z * depth + front.x * x)
    let roving = false
    const away = station(g, d, i, center)
    if (away) {
      goal.copy(away)
      roving = true
    } else if (n === Bot.Salvage) roving = salvage(g, d, center, goal, dt)
    else if (way === 'lead') roving = lead(g, center, goal)
    else if (way === 'ring') {
      // The field drones walk a slow circle round the scavenger, where what they do is centred.
      const a = g.t * 0.8 + i * 2.4
      goal.set(center.x + sin(a) * 3.1, center.y + 0.5 + 0.25 * sin(g.t * 1.7 + i), center.z + cos(a) * 3.1)
    } else if (typeof way === 'number') roving = close(g, center, goal, way)
    // Hunting the Remnant they go up, over the shelves, and down on it, from wherever they are.
    const over = !!away && g.order === 'attack' && hunter(g.prey)
    if (over) {
      const far = distance(d.p, goal)
      if (far > 2.5) goal.y = 7.4 + (i % 3) * 0.5
      if (d.p.y < 5.6 && far > 2.5) {
        goal.x = d.p.x
        goal.z = d.p.z
      }
      goal.lerpVectors(d.p, goal, g.map.trace(d.p, goal, 0.15) * 0.98)
    } else {
      const wall = g.map.trace(center, goal, 0.21)
      goal.lerpVectors(center, goal, wall * 0.96)
    }
    goal.y = max(goal.y, g.map.ground(goal.x, goal.z) + 0.74)
    // Lean into the move across the swarm's own line, whichever way it faces.
    d.bank = clamp(((goal.x - d.p.x) * -front.z + (goal.z - d.p.z) * front.x) * 0.15, -0.48, 0.48)
    const step = goal
      .clone()
      .sub(d.p)
      .multiplyScalar(1 - Math.exp(-dt * (roving ? 9 : 4.47 + 1.8 * sin(i))))
    // One that has gone out flies there and back; it does not snap across the gap.
    if (roving || d.p.distanceTo(center) > 5) step.clampLength(0, dt * 17)
    d.p.add(step)
    if (!over && d.p.distanceTo(g.p) > 34) d.p.copy(goal)
    if (d.pulse < 0.14) {
      d.yaw += arc(d.yaw, g.yaw) * min(1, dt * 3.84)
      d.pitch *= max(0, 1 - dt * 4)
    }
    if (
      n <= Bot.RapidGunner ||
      n === Bot.EMP ||
      n === Bot.Harpoon ||
      n === Bot.Anchor ||
      (n >= Bot.Splitter && n <= Bot.Beacon)
    ) {
      if (d.cd <= 0) fireDrone(g, d)
    } else if (n === Bot.Riposte) {
      // No more than three answer any one dodge.
      if (answer && d.cd <= 0 && struck < 3 && riposte(g, d, answer)) struck++
    } else if (exclusive(n)) elite(g, d, dt)
    else utility(g, d, dt)
  }
  // Every Riposte that answered also hands back part of the dodge.
  if (struck && g.dodgeCd > 0) {
    g.dodgeCd /= 1 + struck
    g.ring(g.chest, steelWhite, 1.4, 0.25)
  }
}
