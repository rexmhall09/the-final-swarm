import { Bot } from './ids'
import { type Rarity, rarity } from './catalog'
import type { Drone, Run } from './session'

// Drone levels. Every drone starts at level 1 and can be raised twice on the Drones screen, for scrap: level 2 makes it
// better at its one job, and level 3 gives it something new to do. The scrap is the same scrap that builds new drones and
// buys cells, so raising one is a choice against a bigger fleet and against the shop. What each level does is applied
// where the drone does its work (scavenger.ts, elite.ts, ordnance.ts); this is the prices, the words and the rules.

export const TOP = 3
/** How much better a level 2 drone is at what it does. */
const BETTER = 1.5
/** What an enemy caught in a level 3 Slow field, or in a level 3 Mire's acid, takes more of from everything. */
export const FRAIL = 1.2

const asks: Record<Rarity, number> = { common: 12, uncommon: 16, rare: 20, legendary: 24 }
/** Scrap for the next level: twice as much for the last. */
export const levelPrice = (type: number, level: number) => asks[rarity(type)] * level

// What each drone gains, [level 2, level 3], in catalog order.
export const gains: [string, string][] = [
  ['Hits 50% harder.', 'Shoots two enemies at once.'],
  ['Hits 50% harder.', 'Its shots burst and hurt enemies close by.'],
  ['Hits 50% harder.', 'Your gun does 50% more to what it marks, up from 30%.'],
  ['Heals you 50% faster.', 'Heals three times as fast while you are below half health.'],
  ['Repairs 50% faster.', 'Every 40 seconds it can save a drone from being destroyed.'],
  ['Its bubble soaks up 50% more.', 'When the bubble breaks, enemies close to you are stunned.'],
  ['Stops half as many shots again.', 'Shots it stops fly back at the enemy.'],
  ['Goes 50% farther for scrap.', 'Every piece it brings back counts double.'],
  ['Finds things 50% farther away.', 'One crate in three holds a second upgrade.'],
  ['Fires 50% more often.', 'Its pulse also hurts what it stuns.'],
  ['Reaches a third farther.', 'Enemies it slows take 20% more damage.'],
  ['Pulls 50% more often.', 'Stuns what it pulls for two seconds.'],
  ['Pins 50% more often.', 'Pins two enemies at once.'],
  ['Carries you 50% longer.', 'Carries you a third faster.'],
  ['Adds 50% more speed.', 'Sprinting uses half as much stamina.'],
  ['Hits 50% harder.', 'Shots split to four more.'],
  ['Hits 50% harder.', 'Throws back and stuns what it hits.'],
  ['Hits 50% harder.', 'Stuns everything its beam goes through.'],
  ['Hits 50% harder.', 'Jumps to eight enemies and never weakens.'],
  ['Hits 50% harder.', 'Its shells burst twice as wide.'],
  ['Hits 50% harder.', 'Enemies in its acid take 20% more damage.'],
  ['Hits 50% harder.', 'Its beam ends up twice as hot.'],
  ['Hits 50% harder.', 'Throws six shards, not three.'],
  ['Hits 50% harder.', 'Repeats your heavy shot too.'],
  ['Hits 50% harder.', 'Also strikes everything close to its target.'],
  ['Hits 50% harder.', 'Reaches half as far again.'],
  ['Recovers 50% faster.', 'Shoots down two shots at once.'],
  ['Hits 50% harder.', 'Dives twice in a row.'],
  ['Hits 50% harder.', 'Its flock has nine darts, not six.'],
  ['Hits 50% harder.', 'Its fire spreads half as wide again.'],
  ['Hits 50% harder.', 'Stuns enemies close by when it lands.'],
  ['Pulls 50% more often.', 'Crushes what it pulls, for heavy damage.'],
  ['Ready again in 30 seconds, not 45.', 'Fills your health right up.'],
  ['The dome lasts half as long again.', 'You heal while the dome is up.'],
  ['Cuts 50% harder.', 'Your dash stuns what it cuts.'],
  ['Cools your gun 50% faster.', 'Your shots slow what they hit.'],
  ['Finds cells twice as often.', 'Every kill drops two extra scrap, not one.'],
]

type Leveled = Pick<Drone, 'level'>
/** 1.5 from level 2 on: what a drone's one job is multiplied by. */
export const better = (d: Leveled) => (d.level > 1 ? BETTER : 1)
/** Whether a drone has what level 3 gives it. */
export const master = (d: Leveled) => d.level >= TOP

const up = (d: Drone) => d.hp > 0
/** How many drones of a type are flying, a level 2 one counting for one and a half. */
export function weight(g: Pick<Run, 'fleet'>, type: number) {
  let n = 0
  for (const d of g.fleet) if (d.type === type && up(d)) n += better(d)
  return n
}
/** The first flying drone of a type that has reached the last level, if any. */
export const mastered = (g: Pick<Run, 'fleet'>, type: number) =>
  g.fleet.find((d) => d.type === type && up(d) && master(d))

/** What the Shields hold, and how many shots the Barriers can stop before they have to refill. */
export const bubble = (g: Pick<Run, 'fleet'>) => 28 * weight(g, Bot.Shield)
export const wards = (g: Pick<Run, 'fleet'>) => 3 * weight(g, Bot.Barrier)

/** What a level 2 or 3 drone has had spent on it. */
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
