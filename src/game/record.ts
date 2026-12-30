import type { Run } from './session'
import { places } from './market'
import { max } from './math'

// What a run came to, for the screen it ends on, and the furthest any run has got, kept in the browser.

export const route = [...places, 'Mothership']
export const BEST = 'final-swarm-best'
export interface Best {
  area: number
  kills: number
  time: number
  won: boolean
}
export interface Results {
  area: number
  won: boolean
  time: string
  kills: number
  /** What ended it. */
  by: string
  /** The share of its life a guardian had left when it won, in per cent. */
  left?: number
  drones: number[]
  /** A line about the best run so far, or that this is it. */
  best: string
}
export function clock(seconds: number) {
  const s = Math.floor(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
export function keptBest(text: string | null): Best | undefined {
  try {
    const b = JSON.parse(text ?? '')
    if ([b.area, b.kills, b.time].every((n) => Number.isFinite(n) && n >= 0) && b.area < route.length)
      return { ...b, won: !!b.won }
  } catch {
    // Nothing kept, or nothing readable.
  }
}
// Further is better; as far, a win, then the quicker of two wins or the more destroyed of two losses.
function beats(a: Best, b: Best) {
  if (a.won !== b.won) return a.won
  if (a.area !== b.area) return a.area > b.area
  return a.won ? a.time < b.time : a.kills > b.kills
}
export function reckon(g: Run, won: boolean, old?: Best): { results: Results; best: Best } {
  // A guardian that did it, or that was being fought when something else did, says how near the run was to felling it.
  const boss = won ? undefined : g.boss
  const mine: Best = { area: g.area, kills: g.kills, time: g.t, won },
    top = !old || beats(mine, old)
  const best = top ? mine : old
  return {
    best,
    results: {
      area: g.area,
      won,
      time: clock(g.t),
      kills: g.kills,
      by: won ? '' : g.slayer,
      left: boss && max(1, Math.ceil((100 * boss.life) / boss.max)),
      drones: [...new Set(g.fleet.map((d) => d.type))],
      best: !old
        ? ''
        : top
          ? won
            ? old.won
              ? 'Your fastest win yet'
              : 'Your first win'
            : mine.area > old.area
              ? 'The furthest you have got'
              : 'Your best run yet'
          : old.won
            ? `Best: won in ${clock(old.time)}`
            : `Best: ${route[old.area]}, ${max(0, old.kills)} destroyed`,
    },
  }
}
