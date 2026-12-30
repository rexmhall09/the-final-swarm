import { bots, cost, given, upgrades } from './catalog'
import { handful } from './alarm'
import { stackText } from './stacks'

// What pressing Use would do to what is in front of the scavenger, as one line: what it is, its price in the
// counter it comes out of, and, only when a press would fail, why. Pure, so every kind of find and every shortfall
// can be checked without a screen.

// What pressing Use does here, in a word, for the Use pad.
const verbs: Record<string, string> = {
  Upgrade: 'Take',
  Pick: 'Take',
  Alarm: 'Ring',
  Tune: 'Buy',
  Slot: 'Buy',
  Buy: 'Buy',
  Build: 'Build',
  Trade: 'Trade',
  Hack: 'Hack',
  Repair: 'Repair',
}
const slotUpgrade = upgrades.indexOf('More drone slots')

export interface Offer {
  // "Hack Gunner", "Repair Healer", "Faster fire".
  text: string
  verb: string
  // The drone it gives, or -1 for an upgrade.
  drone: number
  // What an upgrade changes: "Damage 0% → +32%".
  gain: string
  price: number
  have: number
  // The counter the price comes out of, if it is paid for at all.
  currency: 'scrap' | 'cell' | 'none'
  free: boolean
  // Every slot is flying: a drone taken now goes to the hold, to be swapped in from Drones.
  crowded: boolean
  short: boolean
  // Why a press would fail ("Need 2 more"), where a drone would go when the slots are full ("Goes to your spares"), or nothing.
  why: string
}
export interface Purse {
  u: number[]
  area: number
  scrap: number
  cells: number
  cap: number
}
export function offer(l: { kind: string; n: number }, g: Purse, alive: number): Offer {
  if (l.kind === 'Alarm')
    return {
      text: 'Ring the alarm',
      verb: verbs.Alarm,
      drone: -1,
      gain: 'Beat two packs, then choose one of three upgrades',
      price: 0,
      have: 0,
      currency: 'none',
      free: false,
      crowded: false,
      short: false,
      why: '',
    }
  const slot = l.kind === 'Slot',
    pick = l.kind === 'Pick',
    free = pick || l.kind === 'Upgrade',
    upgrade = free || slot || l.kind === 'Tune',
    power = l.kind === 'Hack' || l.kind === 'Repair' || l.kind === 'Tune',
    which = slot ? slotUpgrade : given(l.n, g.u),
    price = free ? 0 : cost(l.kind, g.u, g.area, l.n),
    have = power ? g.cells : g.scrap,
    crowded = !upgrade && alive >= g.cap,
    short = !free && have < price,
    verb = verbs[l.kind] ?? 'Use'
  // An upgrade is named by itself; a drone by what pressing does to it.
  const name = upgrade ? (slot ? 'Drone slots' : upgrades[which]) : bots[l.n]
  return {
    text: upgrade ? (name ?? '') : `${verb} ${name ?? ''}`.trim(),
    verb,
    drone: upgrade ? -1 : l.n,
    gain: upgrade && !slot ? stackText(which, g.u[which], pick ? handful(which) : 1) : '',
    price,
    have,
    currency: free ? 'none' : power ? 'cell' : 'scrap',
    free,
    crowded,
    short,
    why: short ? `Need ${price - have} more` : crowded ? 'Goes to your spares' : '',
  }
}
