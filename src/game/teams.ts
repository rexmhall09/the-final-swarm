import { type Family, families, family } from './catalog'
import type { Run } from './session'

// What a loadout leans to pays. Three flying drones of one type are a team, and every type's team is good at something
// else; and a slot left empty makes the scavenger's own gun hit harder, so going without drones is a way to play too.
// With as few slots as a run has, one or two of these can be had at a time, never all of them.

/** How many of one type make a team. */
export const TEAM = 3
/** What each does, in a line for the Drones screen. */
export const bonuses: Record<Family, string> = {
  gun: 'drones hit 25% harder',
  care: 'healing is half as strong again',
  guard: 'you take 20% less damage',
  control: 'slowed, pinned and stunned enemies take 30% more damage',
  salvage: 'one more scrap from every piece',
  move: 'you run 15% faster and dash more often',
}
/** How much harder the scavenger's own gun hits for each empty slot. */
export const EMPTY = 0.12

type Flying = Pick<Run, 'fleet' | 'cap' | 'aloft'>
export function team(g: Pick<Run, 'fleet'>, f: Family) {
  let n = 0
  for (const d of g.fleet) if (d.hp > 0 && family(d.type) === f && ++n >= TEAM) return true
  return false
}
/** What to multiply by for a team that is flying, or 1. */
export const bonus = (g: Pick<Run, 'fleet'>, f: Family, by: number) => (team(g, f) ? by : 1)
export const alone = (g: Flying) => 1 + EMPTY * Math.max(0, g.cap - g.aloft)

/** The bonuses in force, in words. */
export function inForce(g: Flying): string[] {
  const out = (Object.keys(families) as Family[])
      .filter((f) => team(g, f))
      .map((f) => `${families[f]} team: ${bonuses[f]}`),
    free = g.cap - g.aloft
  if (free > 0)
    out.push(`${free} empty slot${free > 1 ? 's' : ''}: your gun hits ${Math.round((alone(g) - 1) * 100)}% harder`)
  return out
}
