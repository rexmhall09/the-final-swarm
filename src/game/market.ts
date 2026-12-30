import { Up } from './ids'
import { bots, exclusive, exclusives, family, given, relics, roles, upgrades } from './catalog'
import type { Drone, Run } from './session'
import { stackText } from './stacks'

// The shop between areas: it opens at every crossing, from the village's to the one into the mothership. Each visit
// pays for the area just cleared, then offers three things:
//   - a choice of three drones only the shop has: one is taken, free, but it needs a slot to fly in;
//   - a shelf with two sides at the same prices: three upgrades for the scavenger (a gun stack, a power and a body
//     stack) and three for the drones (a slot and two stacks). A visit pays for about half of it, so what goes to
//     one side is missing from the other, and that is the choice of the run;
//   - an exchange between scrap and cells, a little lossy either way.
// Pure apart from the run it is handed, so it is tested without a screen.

/** Crossings with a shop: village → moor, moor → island, island → halls, halls → main room, main room → ship. */
export const crossings = 5
/** What each crossing leaves behind, for the line at the top of the shop. */
export const places = ['Village', 'Moor', 'Island', 'Server halls', 'Assembly room']

/** The story, a few lines at each crossing, from the design (docs/design.md): one new thing each time, and why to go on.
 * How it ends is never said. */
export const lore = [
  'Nobody is left in the village, and the doors stand open to the rain. People here used to cut enough peat for their own fires. Then Anthracore, a mining company, built an AI to dig faster, and you helped. Now its machines drain the whole moor and leave the hills grey. You go to stop what sends them.',
  'The bog monster was alive before the company wired machine parts into it. It takes the peat and the water, and now the animals. On the island across the causeway, its drones lie where they broke. You programmed them, and nobody else is coming. You go to mend what you can.',
  'People put up the masts here for the company. Then machines did it for less, and only the owners were paid. In time the AI had no use for the owners either. It strips the land to build more of itself. You go back into its halls to see how far it reaches.',
  'People built the halls. What has grown over them is alive, and the AI designed it. Even the racks moved to attack you. They still count the peat for owners long gone, and were never told how much was enough. You follow the power cables to see what they feed.',
  'The Remnant was a person once, and came here before you did. When they fell, the company mended them to guard the way on. Only the mothership is left, with the servers and the core that powers them. The core is the one way to turn the AI off, and it knows that. Destroy it, and the machines outside can stop.',
]

// What clearing an area pays as the shop opens, [scrap, cells]: two or three things from the village's shelf, and at
// every later crossing the price of one, the rest being paid from what was earned on the way.
export const rewards: [scrap: number, cells: number][] = [
  [0, 8],
  [20, 6],
  [25, 8],
  [30, 10],
  [35, 12],
]
// Cells for one thing off the shelf, by crossing: the same for either side.
export const tunePrice = [3, 6, 8, 10, 12]
// More drone slots may be bought again and again in a visit, each one dearer than the last by this much.
export const SLOT_STEP = 2
export const slotSize = 1
// The exchange: eight scrap buys a cell, a cell sells for four. Fields prices put a cell near four scrap (a repair is
// two cells, a build eight scrap), so buying cells costs twice that and selling loses nothing more. At six, the scrap a
// run gathers bought every upgrade on every shelf with cells to spare, so the shelf was never a choice.
export const SCRAP_PER_CELL = 8
export const SCRAP_FOR_CELL = 4

// Upgrades in groups, so a shelf mixes them. More drone slots has a place of its own, and what only raises the takings,
// or helps drones that are bought or hacked, is found in crates, never sold here.
export type Group = 'gun' | 'power' | 'drones' | 'body' | 'yield'
const groups: Record<Group, number[]> = {
  gun: [
    Up.FasterFire,
    Up.MoreDamage,
    Up.BiggerShots,
    Up.PiercingShots,
    Up.BouncingShots,
    Up.CriticalHits,
    Up.LongerRange,
    Up.LessOverheating,
    Up.AimAssist,
  ],
  power: [Up.StrongerHeavyShot, Up.KillsExplode, Up.TwoHeavyShots, Up.StrongerInTheAir, Up.BurningShots],
  drones: [Up.DroneDamage, Up.DroneHealth, Up.DronesRepairThemselves, Up.DroneFireRate, Up.DronesGetASmallShield],
  body: [
    Up.MaxHealth,
    Up.HealthRegen,
    Up.MoveSpeed,
    Up.DoubleJump,
    Up.FasterDashRecharge,
    Up.Armour,
    Up.HealOnKill,
    Up.LongerSprint,
  ],
  yield: [
    Up.CheaperDrones,
    Up.StrongerHackedDrones,
    Up.MoreScrapFromKills,
    Up.MorePowerCells,
    Up.CheaperHacks,
    Up.BetterCrates,
    Up.BiggerPickupRange,
    Up.ScrapWhenADroneDies,
  ],
}
export const group = (n: number) =>
  n === Up.MoreDroneSlots ? 'drones' : ((Object.keys(groups) as Group[]).find((k) => groups[k].includes(n)) ?? 'gun')
/** Whether an upgrade makes the scavenger stronger, rather than the drones. */
export const own = (n: number) => ['gun', 'power', 'body'].includes(group(n))
export { family }

interface Tune {
  // The upgrade it raises, in catalog order (a full Aim assist raises its neighbour, as a crate does).
  n: number
  price: number
  // Slots may be bought again and again; every other stack once a visit.
  repeat: boolean
  bought: number
  // The stack the last purchase raised, so a taken card keeps its name.
  got: number
}
export interface Visit {
  // The area being left.
  at: number
  // The three shop drones on offer, and the one taken (-1 until then).
  choice: number[]
  taken: number
  shelf: Tune[]
  // What clearing the area paid as the shop opened, and the guardian's drone that joined there, if one did.
  paid: [scrap: number, cells: number]
  kept: number
}
/** A saved visit can also remember which counter the player was at, before committing to a drone. */
export interface Counter extends Visit {
  page?: 'story' | 'drone' | 'wares' | 'bay'
  want?: number
}
/** What a visit is weighed against. A Run is one. */
interface Purse {
  scrap: number
  cells: number
  u: number[]
  cap: number
  fleet: { hp: number }[]
}
export const alive = (p: Purse) => p.fleet.filter((d) => d.hp > 0).length
const at = (i: number) => Math.min(Math.max(i, 0), crossings - 1)

/** Three different shop drones, none already in the fleet. Ones this run has not been offered yet come first, so
 * each visit shows something new while there is something new to show. */
export function choose(counts: number[], offered: readonly number[], rnd: () => number = Math.random) {
  const pool = exclusives.filter((n) => !counts[n])
  const fresh = pool.filter((n) => !offered.includes(n)),
    stale = pool.filter((n) => offered.includes(n))
  const out: number[] = []
  for (const from of [fresh, stale])
    while (out.length < 3 && from.length) out.push(from.splice(Math.floor(rnd() * from.length), 1)[0])
  return out
}

/** The shelf for one crossing, the scavenger's side first: a gun stack, a power (one not held yet, while there is
 * one) and a body stack (at the first crossing the air jump), then a drone slot and two different drone stacks.
 * Priced once, as the shop opens. */
export function shelf(i: number, u: number[], rnd: () => number = Math.random): Tune[] {
  const out: Tune[] = []
  const add = (n: number, repeat = false) => out.push({ n, price: tunePrice[at(i)], repeat, bought: 0, got: -1 })
  const pick = (from: number[]) => {
    // Never two that would raise the same stack.
    const pool = from.filter((n) => !out.some((t) => given(t.n, u) === given(n, u)))
    if (pool.length) add(pool[Math.floor(rnd() * pool.length)])
  }
  const fresh = groups.power.filter((n) => !u[n])
  pick(groups.gun)
  pick(fresh.length ? fresh : groups.power)
  if (i === 0 && !u[Up.DoubleJump]) add(Up.DoubleJump)
  else pick(groups.body)
  add(Up.MoreDroneSlots, true)
  pick(groups.drones)
  pick(groups.drones)
  return out
}

/** Pays for the area just cleared, once: a second call for the same crossing pays nothing. */
export function claim(g: Pick<Run, 'scrap' | 'cells' | 'claimed'>, i: number): [number, number] | undefined {
  if (g.claimed.includes(i)) return undefined
  g.claimed.push(i)
  const [scrap, cells] = rewards[at(i)]
  g.scrap += scrap
  g.cells += cells
  return [scrap, cells]
}

/** Opens a visit for the crossing out of the run's area: pays for the clearing and sets out the wares. */
export function visit(g: Run, rnd: () => number = Math.random): Visit {
  const i = g.area,
    paid = claim(g, i) ?? [0, 0],
    owned = g.owned(),
    choice = choose(owned, g.offered, rnd)
  g.offered.push(...choice)
  const kept = relics[i] ?? -1
  return {
    at: i,
    choice,
    taken: -1,
    shelf: shelf(i, g.u, rnd),
    paid,
    kept: kept >= 0 && owned[kept] ? kept : -1,
  }
}

/** Takes one of the three on offer: it flies if a slot is free and waits in the hold if not. The other two are gone. */
export function take(g: Run, v: Visit, n: number): Drone | undefined {
  if (v.taken >= 0 || !v.choice.includes(n) || !exclusive(n) || g.owned()[n]) return undefined
  v.taken = n
  return g.companion(n, g.p.clone().setY(g.p.y + 2))
}

type State = 'ready' | 'short' | 'taken'
export function state(t: Tune, p: Purse): State {
  if (!t.repeat && t.bought) return 'taken'
  return p.cells < t.price ? 'short' : 'ready'
}

// An upgrade stack's side effects, as a crate hands it over in the run.
function stack(g: Run, n: number) {
  g.u[n]++
  if (n === Up.MaxHealth) g.hp += 30
  if (n === Up.DroneHealth) for (const d of [...g.fleet, ...g.hold]) if (d.hp > 0) d.hp += 18
  if (n === Up.DronesGetASmallShield) for (const d of [...g.fleet, ...g.hold]) if (d.hp > 0) d.shield += 13
}
/** Buys a stack off the shelf, if it can be bought now. */
export function buy(g: Run, v: Visit, t: Tune) {
  if (!v.shelf.includes(t) || state(t, g) !== 'ready') return false
  g.cells -= t.price
  t.got = given(t.n, g.u)
  stack(g, t.got)
  t.bought++
  if (t.repeat) t.price += SLOT_STEP
  return true
}

export type Way = 'cell' | 'scrap'
/** One step of the exchange: a cell bought for scrap, or sold for it. Never overdraws either counter. */
export function exchange(p: Pick<Purse, 'scrap' | 'cells'>, way: Way) {
  if (way === 'cell') {
    if (p.scrap < SCRAP_PER_CELL) return false
    p.scrap -= SCRAP_PER_CELL
    p.cells++
  } else {
    if (p.cells < 1) return false
    p.cells--
    p.scrap += SCRAP_FOR_CELL
  }
  return true
}

/** A shelf stack in words: its name, what its next stack does, and its count once bought. */
export function tuneText(t: Tune, p: Purse) {
  const n = t.bought && !t.repeat ? t.got : given(t.n, p.u),
    had = p.u[n]
  if (n === Up.MoreDroneSlots) {
    const cap = p.cap
    return { name: 'Drone slot', line: `Slots ${cap} → ${cap + slotSize}`, had }
  }
  return { name: upgrades[n], line: stackText(n, t.bought ? had - 1 : had), had }
}
export const pickText = (n: number) => ({ name: bots[n], line: roles[n] })
