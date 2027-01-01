import { Bot } from './ids'
import { bots, families, family, type Family, rarity, rarityOrder, relic } from './catalog'
import { bubble, wards } from './levels'
import { recallRetriever } from './retriever'
import type { Drone, Run } from './session'

// The loadout: every drone the run owns is either flying with the scavenger (the fleet, as many as there are slots)
// or stowed in the hold. Stowed drones do nothing and are never hit; they mend while stowed. Swapping happens only
// with the run stopped: in the shop's Drones tab or from the pause screen. Pure apart from the run it is handed.

/** How fast a stowed drone mends, in health a second. */
export const MEND = 6
/** The most of a shield a Warden fills. */
export const WARDED = 40

type Loadout = Pick<Run, 'fleet' | 'hold' | 'counts' | 'cap' | 'aloft' | 'p' | 'ward' | 'shield'>

/** Takes a stowed drone out of the hold to fly, if a slot is free. */
export function equip(g: Loadout, d: Drone) {
  const i = g.hold.indexOf(d)
  if (i < 0 || g.aloft >= g.cap) return false
  g.hold.splice(i, 1)
  d.p.copy(g.p).y += 2
  d.target = d.fetch = d.left = undefined
  recallRetriever(d)
  d.snared = d.holding = false
  d.fetching = d.charge = d.pulse = d.hurt = d.death = 0
  // A long rest is not cut short by a trip to the hold.
  d.cd = Math.max(d.cd, 0.3)
  g.fleet.push(d)
  g.counts[d.type]++
  return true
}

/** Stows a flying drone in the hold. A downed one cannot be stowed. */
export function stow(g: Loadout, d: Drone) {
  const i = g.fleet.indexOf(d)
  if (i < 0 || d.hp <= 0) return false
  g.fleet.splice(i, 1)
  g.counts[d.type]--
  d.holding = d.snared = false
  if (d.type === Bot.Barrier) g.ward = Math.min(g.ward, wards(g))
  // Its bubble goes with it, down to what the others hold or a Warden may have added.
  if (d.type === Bot.Shield)
    g.shield = Math.min(
      g.shield,
      Math.max(bubble(g), g.fleet.some((o) => o.type === Bot.Warden && o.hp > 0) ? WARDED : 0),
    )
  g.hold.push(d)
  return true
}

/** Stows every flying drone, in their order. Says how many went. */
export function stowAll(g: Loadout) {
  let n = 0
  for (const d of [...g.fleet]) if (stow(g, d)) n++
  return n
}

/** Puts a stowed drone in the slot a flying one holds, and the flying one in the hold. */
export function swap(g: Loadout, out: Drone, into: Drone) {
  const i = g.fleet.indexOf(out)
  if (i < 0 || !g.hold.includes(into) || !stow(g, out)) return false
  if (!equip(g, into)) return false
  // Into the slot the other one left, not onto the end.
  g.fleet.pop()
  g.fleet.splice(i, 0, into)
  return true
}

/** Stowed drones mend in the hold. */
export function mend(g: Pick<Run, 'hold' | 'botHealth'>, dt: number) {
  for (const d of g.hold) d.hp = Math.min(g.botHealth, d.hp + dt * MEND)
}

/** How a loadout leans: how many flying drones of each family. */
export function balance(fleet: readonly Drone[]) {
  const out = Object.fromEntries(Object.keys(families).map((k) => [k, 0])) as Record<Family, number>
  for (const d of fleet) if (d.hp > 0) out[family(d.type)]++
  return out
}

/** The hold as it is shown: the rarest first, and each rarity by type. */
export const ranked = (hold: readonly Drone[]) => {
  const kinds = Object.keys(families)
  const rank = (d: Drone) => -10 * rarityOrder.indexOf(rarity(d.type)) + kinds.indexOf(family(d.type))
  return [...hold].sort((a, b) => rank(a) - rank(b))
}

/** A drone's card in words. */
export const card = (d: Drone) => ({
  name: bots[d.type],
  family: families[family(d.type)],
  rarity: rarity(d.type),
  kept: relic(d.type),
})

/** How the drones are drawn: see-through by default so they never hide the way, solid, or not at all. */
export type Look = 'sheer' | 'solid' | 'hidden'
export const LOOKS: readonly Look[] = ['sheer', 'solid', 'hidden']
/** The look after this one, in the order the G key and the button step through them. */
export const nextLook = (l: Look): Look => LOOKS[(LOOKS.indexOf(l) + 1) % LOOKS.length]
/** A look kept from an earlier visit, or see-through if there is none or it is not a look. */
export const keptLook = (s: string | null): Look =>
  (LOOKS as readonly string[]).includes(s ?? '') ? (s as Look) : 'sheer'
/** Whether a drone is drawn: always, unless drones are hidden; then only a Lift drone that has the scavenger. */
export const drawn = (l: Look, d: Pick<Drone, 'holding'>, carry: number) =>
  l !== 'hidden' || (!!d.holding && carry > 0.02)
