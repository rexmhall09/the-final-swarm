import { Area, Up } from './ids'
import { given } from './catalog'
import type { Kind } from '../ui/map'
import { type V, cos, distance, heading, max, plus, sin, TAU } from './math'
import type { Loot, Run } from './session'
import { temper } from './strains'

// Alarm posts, off the route. Ringing one calls the machines in, twice, and once they are all down the post pays:
// three upgrades come up round it, one for the gun, one for the scavenger and one for the drones, and taking one
// closes the others. Nothing has to be rung; it is there for whoever goes looking and wants the fight.
//
// Where a fight has got to is kept in the post itself, so a saved run holds it: an 'Alarm' waits to be rung, a 'Siege'
// has `n` packs still to come and is as old as its last pack, and a 'Pick' is one of the three.

/** How many packs come. */
export const PACKS = 2
/** How far from the post a machine still counts as part of the fight. */
const FIELD = 48
const NEAR = FIELD + 12
/** Seconds before the next pack, once the last is down, so there is time to turn round. */
const BREATH = 2.5
/** Seconds without an attack or a hit after which the fight goes on, whatever is still about. */
const PATIENCE = 45
/** How many of the upgrade a pick gives. A drone slot is worth more, and comes singly. */
export const handful = (n: number) => (n === Up.MoreDroneSlots ? 1 : 2)
/** What can come up: for the gun, for the scavenger and for the drones. */
export const pools = [
  [
    Up.FasterFire,
    Up.MoreDamage,
    Up.PiercingShots,
    Up.CriticalHits,
    Up.StrongerHeavyShot,
    Up.KillsExplode,
    Up.BurningShots,
  ],
  [Up.MaxHealth, Up.HealthRegen, Up.MoveSpeed, Up.FasterDashRecharge, Up.Armour, Up.HealOnKill],
  [
    Up.DroneDamage,
    Up.DroneHealth,
    Up.MoreDroneSlots,
    Up.DronesRepairThemselves,
    Up.DroneFireRate,
    Up.DronesGetASmallShield,
  ],
]
// What answers, by area.
const callers: Kind[][] = [
  ['Hunter'],
  ['Hunter', 'Crawler', 'Nester'],
  ['Crawler', 'Hunter', 'Golem'],
  ['Soldier', 'Hunter', 'Guard'],
  ['Soldier', 'Guard', 'Hunter'],
  ['Hunter', 'Guard', 'Soldier'],
]

export function ring(g: Run, l: Loot) {
  l.kind = 'Siege'
  l.n = PACKS
  l.age = 0
  g.near = undefined
  g.cue('alarm', l.p, 1.4)
  g.ring(l.p, 0xff7a4a, 14, 1)
  g.tell('The alarm is ringing. Machines are coming', 3.5)
}
/** What is still fighting round the post. */
const fighters = (g: Run, l: Loot) =>
  g.foes.filter(
    (e) => e.life > 0 && !e.boss && e.alert && e.type !== 'Harvester' && e.type !== 'Sea' && distance(e.p, l.p) < FIELD,
  )
const fighting = (g: Run, l: Loot) => fighters(g, l).length

type Place = (g: Run, kind: Kind, base: V, n: number, yaw: number, reinforcement?: boolean) => void

/** The moor and the island each have two posts. Leaving one ringing must not silence the other. */
export function underway(g: Run) {
  if (g.boss) return
  return g.stock.find((l) => l.kind === 'Siege' && distance(g.p, l.p) <= NEAR)
}

/** What the post is waiting for. Counts the same machines as the fight does. */
export function alarmStatus(g: Run, l: Loot) {
  const left = fighting(g, l)
  if (left && l.age < PATIENCE) return `${left} ${left === 1 ? 'machine' : 'machines'} left`
  return l.n ? 'Incoming' : 'Area clear'
}

/** Runs the fight round a post that has been rung. Returns whether there is one, so ordinary packs keep away. */
export function siege(g: Run, place: Place, dt = 0) {
  const l = underway(g)
  if (!l) return false
  // A post only counts time spent fighting here. The other post keeps its own clock.
  l.age += dt
  // One that hangs back too long does not hold up the rest. While any attacks, or is being hit, none is hanging back.
  if (l.age > BREATH && fighters(g, l).some((e) => e.action !== 'none' || g.t - e.lastHit < 0.5)) l.age = BREATH
  if (l.age < BREATH || (l.age < PATIENCE && fighting(g, l))) return true
  if (l.n > 0) call(g, l, place)
  else pay(g, l)
  return true
}
function call(g: Run, l: Loot, place: Place) {
  const last = l.n === 1,
    kinds = callers[g.area],
    // Two groups, and on the first three places a third in the last pack; one of that pack is a stronger kind.
    groups = last && g.area < Area.Chamber ? 3 : 2,
    from = g.rnd() * TAU,
    first = g.foes.length
  let sent = 0
  for (let k = 0; k < 42 && sent < groups; k++) {
    const at = l.p
      .clone()
      .addScaledVector(
        heading(from + (sent * TAU) / groups + k * 0.7),
        g.area > Area.Island ? 11 - (k % 7) : 19 + (k % 4),
      )
    at.y = g.map.ground(at.x, at.z)
    if (at.y < -4 || Math.abs(at.y - l.p.y) > 5 || g.map.resolve(at, 0.8, 2, 0.24) > at.y + 0.33) continue
    if (distance(at, g.p) < 4.5) continue
    const kind = kinds[sent % kinds.length]
    place(g, kind, at, kind === 'Guard' || kind === 'Golem' || kind === 'Nester' ? 1 : 2, from, true)
    sent++
  }
  const lead = g.foes.slice(first).find((e) => !e.strain)
  if (last && lead) temper(lead, g.rnd() < 0.5 ? 'armoured' : 'burning')
  l.n--
  l.age = 0
  g.cue('alarm', l.p, 1)
  g.tell(last ? 'Last pack' : 'First of two packs')
}
function pay(g: Run, l: Loot) {
  g.stock.splice(g.stock.indexOf(l), 1)
  // Side by side, facing whoever won them.
  const toward = Math.atan2(g.p.x - l.p.x, g.p.z - l.p.z)
  pools.forEach((pool, k) => {
    // One that is full is never offered: what would be given in its place is.
    const n = given(pool[Math.floor(g.rnd() * pool.length)], g.u),
      a = toward + (k - 1) * 1.15,
      at = plus(l.p, sin(a) * 2.9, 0, cos(a) * 2.9)
    g.drop(g.map.footing(at) ?? at, 'Pick', n)
    g.stock[g.stock.length - 1].placed = true
  })
  g.cue('breach', l.p, 0.8)
  g.ring(l.p, 0xffda77, 12, 1)
  g.wave = max(g.wave, 14)
  g.tell('Choose one upgrade', 4)
}
/** One is taken: the others go. */
export function close(g: Run, l: Loot) {
  for (let i = g.stock.length - 1; i >= 0; i--) {
    const o = g.stock[i]
    if (o === l || o.kind !== 'Pick' || distance(o.p, l.p) > 9) continue
    g.sparks(o.p, 0x8a9aa0, 12, 3)
    g.stock.splice(i, 1)
  }
}
/** The nearest post or prize worth a mark on the compass. */
export function post(g: Run) {
  let found: Loot | undefined,
    near = 120
  for (const l of g.stock) {
    if (l.kind !== 'Alarm' && l.kind !== 'Siege' && l.kind !== 'Pick') continue
    const d = distance(l.p, g.p)
    if (d < near) {
      near = d
      found = l
    }
  }
  return found
}
