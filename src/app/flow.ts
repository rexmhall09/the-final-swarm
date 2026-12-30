import type { Mode } from '../ui/interface'
import { crossings } from '../game/market'
import type { Run } from '../game/session'
import { deathLength, finale } from '../game/tick'

// The moments a run changes mode, kept out of the frame loop so they can be checked on their own.

/** The mode a run in play has reached, if it has: once the fall or the ending has run its course. */
export function outcome(mode: Mode, g: Run): 'death' | 'end' | undefined {
  if (mode !== 'play') return undefined
  if (g.death >= deathLength) return 'death'
  if (g.ending >= finale) return 'end'
  return undefined
}

/** Whether the controls, or a script standing in for them, may steer the scavenger this step. */
export function steering(mode: Mode, g: Run) {
  return mode === 'play' && !g.death && !g.ending
}

/** At a crossing, once the veil is drawn: whether the shop opens before the next place is entered. It opens once
 * for each crossing, from the village's to the one into the mothership, and never twice for one. */
export function shopDue(mode: Mode, g: Run, seen: ReadonlySet<number>) {
  return mode === 'play' && g.transition && !g.death && g.area < crossings && !seen.has(g.area)
}
