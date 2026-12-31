import { Bot } from './ids'
import { V, PI, clamp, cos, distance, max, plus, sin } from './math'
import type { Drone, Enemy, Run } from './session'

// Orders for the drones that fight: all of them on one enemy, all of them to a place, or back beside the scavenger.
// The rest (healing, shields, salvage, the Lift) stay at the scavenger's side whatever is asked, so nobody is left
// without them. An order gives no extra damage. What it buys is where the shots go and where they come from.

export type Order = 'follow' | 'attack' | 'hold'
/** What was pressed: one of the three, or the touch button, which picks the one that makes sense. */
export type Press = Order | 'smart'

/** How far from the scavenger a drone can be sent, and how far they may then walk before it comes back by itself. */
export const LEASH = 26
const SLACK = 34
const SEEN = 48

/** Whether a drone goes where it is sent: every one that attacks, the shop's own among them, the Harpoon and the Anchor. */
export const sent = (d: Drone) =>
  d.hp > 0 &&
  (d.type <= Bot.RapidGunner ||
    d.type === Bot.Harpoon ||
    d.type === Bot.Anchor ||
    (d.type >= Bot.Splitter && d.type <= Bot.Beacon) ||
    d.type === Bot.Thresher ||
    (d.type >= Bot.Gannet && d.type <= Bot.Lodestone))

/** What the drones that have been sent fight round: the enemy they were sent at, or the spot they hold. */
export const hub = (g: Run) => (g.order === 'attack' ? g.prey?.p : g.order === 'hold' ? g.post : undefined)

/** The nearest enemy in plain sight under the crosshair. What lies in wait gives nothing away. */
export function sighted(g: Run, slack = 0.3) {
  let found: Enemy | undefined,
    near = SEEN
  for (const e of g.foes) {
    if (e.life <= 0 || e.hidden) continue
    const to = e.p.clone().sub(g.eye),
      along = to.dot(g.aim)
    if (along < 0 || along > near || to.addScaledVector(g.aim, -along).length() > e.size + slack) continue
    if (g.map.trace(g.eye, e.p) < 0.9) continue
    found = e
    near = along
  }
  return found
}
// Pointing at an enemy to send drones at it is easier than hitting it.
const pointed = (g: Run) => sighted(g) ?? sighted(g, 1.6)

/** What the touch button would do now. */
export function suggested(g: Run): Order {
  const e = pointed(g)
  if (e && e !== g.prey) return 'attack'
  return g.order === 'follow' ? 'hold' : 'follow'
}

export function command(g: Run, press: Press) {
  const want = press === 'smart' ? suggested(g) : press
  // Whatever was asked for since, it stands.
  g.quarry = undefined
  const refuse = (why: string) => {
    g.tell(why)
    g.cue('deny')
  }
  if (want === 'follow') {
    if (g.order === 'follow') return
    release(g)
    g.cue('ready', g.chest, 0.6)
    return
  }
  if (!g.fleet.some(sent)) return refuse('No drone to send')
  if (want === 'attack') {
    // The Remnant can be hunted unseen.
    const e = pointed(g) ?? (hunter(g.boss) ? g.boss : undefined)
    if (!e) return refuse('Aim at an enemy first')
    release(g)
    g.order = 'attack'
    g.prey = e
    g.cue('target', e.p, 0.9)
  } else {
    release(g)
    g.order = 'hold'
    g.post = spot(g)
    g.cue('latch', g.post, 0.8)
  }
}

function release(g: Run) {
  g.order = 'follow'
  g.prey = g.post = undefined
}

// The place under the crosshair, no farther than the drones can be sent and never through a wall.
function spot(g: Run) {
  const far = g.eye.clone().addScaledVector(g.aim, SEEN),
    at = g.eye.clone().lerp(far, g.map.trace(g.eye, far))
  const from = g.chest,
    to = at.sub(from)
  if (to.length() > LEASH) to.setLength(LEASH)
  const goal = from.clone().add(to)
  goal.lerpVectors(from, goal, g.map.trace(from, goal, 0.2) * 0.97)
  goal.y = max(goal.y, g.map.ground(goal.x, goal.z) + 0.2)
  return goal
}

/** The Remnant's ground is all blind corners, so the drones go for it over the shelving wherever it is. */
export const hunter = (e?: Enemy) => e?.type === 'Remnant' && e.life > 0 && e.alert
/** Set on it as it wakes, so the scavenger is free to keep out of its way. */
export function unleash(g: Run, e: Enemy) {
  g.quarry = g.fleet.some(sent) ? undefined : e
  if (g.quarry) return
  release(g)
  g.order = 'attack'
  g.prey = e
  g.cue('target', e.p, 0.9)
}

/** Once a step: an order ends when its enemy is down or out of reach, or when the scavenger walks off. */
export function keep(g: Run) {
  if (g.quarry && !hunter(g.quarry)) g.quarry = undefined
  if (g.quarry && g.fleet.some(sent)) unleash(g, g.quarry)
  if (
    g.order === 'attack' &&
    !hunter(g.prey) &&
    (!g.prey || g.prey.life <= 0 || g.prey.hidden || distance(g.prey.p, g.p) > SEEN + 6)
  )
    release(g)
  if (g.order === 'hold' && (!g.post || distance(g.post, g.p) > SLACK)) release(g)
  if (g.order !== 'follow' && !g.fleet.some(sent)) {
    // The last of those hunting the Remnant is gone: the next to fly goes after it.
    if (g.order === 'attack' && hunter(g.prey)) g.quarry = g.prey
    release(g)
  }
}

/** Where a drone that has been sent should be, or nothing if it is at the scavenger's side. */
export function station(g: Run, d: Drone, i: number, center: V) {
  if (g.order === 'follow' || !sent(d)) return
  // The long guns stand off; the rest close in.
  const long = d.type === Bot.HeavyGunner || d.type === Bot.Lancer || d.type === Bot.Mortar || d.type === Bot.Mire
  const spread = (i % 2 ? 1 : -1) * (0.25 + 0.42 * Math.floor(i / 2)),
    bob = 0.25 * sin(g.t * 2.1 + i * 1.9)
  let at: V
  if (g.order === 'attack' && g.prey && hunter(g.prey)) {
    // Right over it, just clear of the shelves, looking down into its aisle.
    const a = i * 2.4 + g.t * 0.5,
      r = 0.5 + 0.42 * Math.sqrt(i)
    return new V(g.prey.p.x + cos(a) * r, g.prey.p.y + 4 + (i % 3) * 0.45 + bob, g.prey.p.z + sin(a) * r)
  }
  if (g.order === 'attack' && g.prey) {
    const e = g.prey,
      a = Math.atan2(center.z - e.p.z, center.x - e.p.x) + clamp(spread, -PI * 0.8, PI * 0.8),
      r = e.size + (long ? 10 : d.type === Bot.Thresher ? 2.6 : 5.5)
    at = plus(e.p, cos(a) * r, 1.4 + (i % 3) * 0.5 + bob, sin(a) * r)
  } else if (g.post) {
    const a = i * 2.4 + g.t * 0.25,
      r = 0.9 + 0.55 * Math.sqrt(i)
    at = plus(g.post, cos(a) * r, 1.7 + (i % 3) * 0.4 + bob, sin(a) * r)
  } else return
  const out = at.clone().sub(center)
  if (out.length() > LEASH) at.copy(center).add(out.setLength(LEASH))
  return at
}
