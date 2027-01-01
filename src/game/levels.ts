import { Bot } from './ids'
import { type Rarity, rarity } from './catalog'
import { stow } from './loadout'
import type { Drone, Run } from './session'

// Drone levels. Every drone starts at level 1 and can be raised four times on the Drones screen: levels 2 and 4 make it
// better at its one job, level 3 gives it something new to do and level 5 makes that bigger. It is paid for in scrap, or
// with other drones of the same type. The Retriever is the one exception: every level makes it faster (retriever.ts).
// The scrap is the same scrap that builds new drones and buys cells, so raising one is a choice against a bigger fleet
// and against the shop. What each level does is applied where the drone does its work (scavenger.ts, elite.ts,
// ordnance.ts); this is the prices, the words and the rules.

export const TOP = 5
/** How much better a drone is at what it does, at levels 1 to 5. */
const BETTER = [1, 1.5, 1.5, 2, 2]
/** What an enemy caught in a level 3 Slow field, or in a level 3 Mire's acid, takes more of from everything; and in a
 * level 5 Slow field. */
export const FRAIL = 1.2
export const FRAILER = 1.4

// About half as much again as finding or building the drones that would do instead (`parts`), at 8 to 12 scrap each.
const asks: Record<Rarity, number> = { common: 15, uncommon: 20, rare: 25, legendary: 30 }
/** Scrap for the next level, more for each one: once, twice, three and four times the first. */
export const levelPrice = (type: number, level: number) => asks[rarity(type)] * level

// What each drone gains at levels 2, 3, 4 and 5, in catalog order.
export const gains: [string, string, string, string][] = [
  ['Hits 50% harder.', 'Shoots two enemies at once.', 'Hits twice as hard.', 'Shoots three enemies at once.'],
  [
    'Hits 50% harder.',
    'Its shots burst and hurt enemies close by.',
    'Hits twice as hard.',
    'Its bursts hit twice as hard.',
  ],
  [
    'Hits 50% harder.',
    'Your gun does 50% more to what it marks, up from 30%.',
    'Hits twice as hard.',
    'Your gun does 80% more to what it marks.',
  ],
  [
    'Heals you 50% faster.',
    'Heals three times as fast while you are below half health.',
    'Heals you twice as fast.',
    'Heals six times as fast while you are below half health.',
  ],
  [
    'Repairs 50% faster.',
    'Every 40 seconds it can save a drone from being destroyed.',
    'Repairs twice as fast.',
    'It can save a drone every 20 seconds.',
  ],
  [
    'Its bubble soaks up 50% more.',
    'When the bubble breaks, enemies close to you are stunned.',
    'Its bubble soaks up twice as much.',
    'The breaking bubble stuns twice as far, for twice as long.',
  ],
  [
    'Stops half as many shots again.',
    'Shots it stops fly back at the enemy.',
    'Stops twice as many shots.',
    'Shots it sends back hit three times as hard.',
  ],
  [
    'Goes 50% farther for scrap.',
    'Every piece it brings back counts double.',
    'Goes twice as far for scrap.',
    'Every piece it brings back counts triple.',
  ],
  [
    'Finds things 50% farther away.',
    'One crate in three holds a second upgrade.',
    'Finds things twice as far away.',
    'Two crates in three hold a second upgrade.',
  ],
  [
    'Fires 50% more often.',
    'Its pulse also hurts what it stuns.',
    'Fires twice as often.',
    'Its pulse hurts three times as much.',
  ],
  [
    'Reaches a third farther.',
    'Enemies it slows take 20% more damage.',
    'Reaches two thirds farther.',
    'Enemies it slows take 40% more damage.',
  ],
  [
    'Pulls 50% more often.',
    'Stuns what it pulls for two seconds.',
    'Pulls twice as often.',
    'Stuns what it pulls for four seconds.',
  ],
  ['Pins 50% more often.', 'Pins two enemies at once.', 'Pins twice as often.', 'Pins three enemies at once.'],
  [
    'Carries you 50% longer.',
    'Carries you a third faster.',
    'Carries you twice as long.',
    'Carries you two thirds faster.',
  ],
  [
    'Adds 50% more speed.',
    'Sprinting uses half as much stamina.',
    'Adds twice the speed.',
    'Sprinting uses no stamina.',
  ],
  ['Hits 50% harder.', 'Shots split to four more.', 'Hits twice as hard.', 'Shots split to six more.'],
  [
    'Hits 50% harder.',
    'Throws back and stuns what it hits.',
    'Hits twice as hard.',
    'Its blast spreads twice as wide.',
  ],
  [
    'Hits 50% harder.',
    'Stuns everything its beam goes through.',
    'Hits twice as hard.',
    'Its beam stuns for twice as long.',
  ],
  ['Hits 50% harder.', 'Jumps to eight enemies and never weakens.', 'Hits twice as hard.', 'Jumps to sixteen enemies.'],
  [
    'Hits 50% harder.',
    'Its shells burst twice as wide.',
    'Hits twice as hard.',
    'Its shells burst three times as wide.',
  ],
  [
    'Hits 50% harder.',
    'Enemies in its acid take 20% more damage.',
    'Hits twice as hard.',
    'Its acid spreads twice as wide.',
  ],
  ['Hits 50% harder.', 'Its beam ends up twice as hot.', 'Hits twice as hard.', 'Its beam ends up three times as hot.'],
  ['Hits 50% harder.', 'Throws six shards, not three.', 'Hits twice as hard.', 'Throws nine shards.'],
  ['Hits 50% harder.', 'Repeats your heavy shot too.', 'Hits twice as hard.', 'Repeats your heavy shot twice as hard.'],
  [
    'Hits 50% harder.',
    'Also strikes everything close to its target.',
    'Hits twice as hard.',
    'Strikes everything twice as far round its target.',
  ],
  ['Hits 50% harder.', 'Reaches half as far again.', 'Hits twice as hard.', 'Reaches twice as far.'],
  [
    'Recovers 50% faster.',
    'Shoots down two shots at once.',
    'Recovers twice as fast.',
    'Shoots down three shots at once.',
  ],
  ['Hits 50% harder.', 'Dives twice in a row.', 'Hits twice as hard.', 'Dives three times in a row.'],
  ['Hits 50% harder.', 'Its flock has nine darts, not six.', 'Hits twice as hard.', 'Its flock has twelve darts.'],
  [
    'Hits 50% harder.',
    'Its fire spreads half as wide again.',
    'Hits twice as hard.',
    'Its fire spreads twice as wide.',
  ],
  [
    'Hits 50% harder.',
    'Stuns enemies close by when it lands.',
    'Hits twice as hard.',
    'Its landing stuns twice as far away.',
  ],
  [
    'Pulls 50% more often.',
    'Crushes what it pulls, for heavy damage.',
    'Pulls twice as often.',
    'Crushes what it pulls twice as hard.',
  ],
  [
    'Ready again in 30 seconds, not 45.',
    'Fills your health right up.',
    'Ready again in 20 seconds.',
    'Heals you below half health, not a third.',
  ],
  [
    'The dome lasts half as long again.',
    'You heal while the dome is up.',
    'The dome lasts twice as long.',
    'You heal twice as fast under the dome.',
  ],
  ['Cuts 50% harder.', 'Your dash stuns what it cuts.', 'Cuts twice as hard.', 'Your dash stuns for twice as long.'],
  [
    'Cools your gun 50% faster.',
    'Your shots slow what they hit.',
    'Cools your gun twice as fast.',
    'Your shots slow for twice as long.',
  ],
  [
    'Finds cells twice as often.',
    'Every kill drops two extra scrap, not one.',
    'Finds cells three times as often.',
    'Every kill drops three extra scrap.',
  ],
  ['Flies 50% faster.', 'Flies twice as fast.', 'Flies two and a half times as fast.', 'Flies three times as fast.'],
]

type Leveled = Pick<Drone, 'level'>
/** What a drone's one job is multiplied by. */
export const better = (d: Leveled) => BETTER[d.level - 1] ?? 1
/** Whether a drone has what level 3 gives it. */
export const master = (d: Leveled) => d.level >= 3
/** One of three values: without what level 3 gives, with it, and with what level 5 makes of it. */
export const trick = <T>(d: Leveled, plain: T, third: T, fifth: T) =>
  d.level >= TOP ? fifth : master(d) ? third : plain

const up = (d: Drone) => d.hp > 0
/** How many drones of a type are flying, a raised one counting for more. */
export function weight(g: Pick<Run, 'fleet'>, type: number) {
  let n = 0
  for (const d of g.fleet) if (d.type === type && up(d)) n += better(d)
  return n
}
/** The flying drone of a type with the highest level, if it has what level 3 gives. */
export function mastered(g: Pick<Run, 'fleet'>, type: number) {
  let best: Drone | undefined
  for (const d of g.fleet) if (d.type === type && up(d) && master(d) && d.level > (best?.level ?? 0)) best = d
  return best
}

/** What the Shields hold, and how many shots the Barriers can stop before they have to refill. */
export const bubble = (g: Pick<Run, 'fleet'>) => 28 * weight(g, Bot.Shield)
export const wards = (g: Pick<Run, 'fleet'>) => 3 * weight(g, Bot.Barrier)

/** What a raised drone's levels cost in scrap, however they were paid for. */
export function spentOn(d: Pick<Drone, 'level' | 'type'>) {
  let n = 0
  for (let l = 1; l < d.level; l++) n += levelPrice(d.type, l)
  return n
}

/** Whether a drone has a level left and the run the scrap for it. */
export const canRaise = (g: Pick<Run, 'scrap'>, d: Drone) =>
  d.level < TOP && d.hp > 0 && g.scrap >= levelPrice(d.type, d.level)
/** Raises a drone a level, if there is one left and the scrap for it. */
export function raise(g: Pick<Run, 'scrap' | 'fleet' | 'hold'>, d: Drone) {
  if (!canRaise(g, d) || !(g.fleet.includes(d) || g.hold.includes(d))) return false
  g.scrap -= levelPrice(d.type, d.level)
  d.level++
  return true
}

/** How many plain drones have gone into one at a level: 1, 2, 4, 7 and 11. */
export const madeOf = (level: number) => 1 + (level * (level - 1)) / 2
/** The drones of its own type that would raise a drone a level, or nothing if there are too few. A level asks for as many
 * plain drones as the level it starts from: one for level 2, two for level 3 and so on. A raised one counts for all that
 * went into it, but none above the drone's own level is used up. Plain ones and spares go first, and none that an enemy
 * has hold of. */
export function parts(g: Pick<Run, 'fleet' | 'hold'>, d: Drone): Drone[] | undefined {
  if (d.level >= TOP || !up(d)) return undefined
  const like = (list: Drone[]) =>
    list
      .filter((o) => o !== d && o.type === d.type && up(o) && !o.snared && o.level <= d.level)
      .sort((a, b) => a.level - b.level)
  const spares = like(g.hold)
  return enough(spares, d.level) ?? enough([...spares, ...like(g.fleet)], d.level)
}
// The first few of these that come to `need` plain drones, less any that turn out not to be wanted.
function enough(list: Drone[], need: number) {
  const used: Drone[] = []
  let n = 0
  for (const o of list) {
    if (n >= need) break
    used.push(o)
    n += madeOf(o.level)
  }
  if (n < need) return undefined
  return used.filter((o) => {
    const spare = n - madeOf(o.level) >= need
    if (spare) n -= madeOf(o.level)
    return !spare
  })
}
/** Raises a drone a level with others of its type, which are used up. Says which they were. */
export function combine(g: Run, d: Drone) {
  if (!(g.fleet.includes(d) || g.hold.includes(d))) return undefined
  const used = parts(g, d)
  if (!used) return undefined
  for (const o of used) {
    // Taken out first, so that everything which counts the flying ones is told.
    stow(g, o)
    g.hold.splice(g.hold.indexOf(o), 1)
  }
  d.level++
  return used
}
