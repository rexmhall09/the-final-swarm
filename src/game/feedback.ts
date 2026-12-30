import { clamp, cos, PI, sin } from './math'
import { LANCE } from './scavenger'
import type { Landed, Run } from './session'

// What the screen says about the scavenger's own gun and the blows that reach them: how the last shot landed, how far
// the heavy shot has charged, whether the gun is held dead, and where a hit came from. Each is told by its shape first
// and its colour second. Interface draws them and nothing here is remembered, so nothing can be left lit.

type Point = [x: number, y: number]
// Shapes are cut slightly off true, like the rest of the painted marks, pointing up from the middle of the reticle's
// own grid. They stay between the largest crosshair and the heat gauge.
const cut = (turn: number, shapes: Point[][]) =>
  shapes
    .map(
      (s) =>
        'M' +
        s
          .map(
            ([x, y]) => `${(x * cos(turn) - y * sin(turn)).toFixed(2)} ${(x * sin(turn) + y * cos(turn)).toFixed(2)}`,
          )
          .join('L') +
        'z',
    )
    .join('')
const corners = (...shapes: Point[][]) => [1, 3, 5, 7].map((k) => cut((k * PI) / 4, shapes)).join('')

export const marks: Record<Landed, string> = {
  // Four thin darts.
  hit: corners([
    [-1, -18.6],
    [1.2, -18.2],
    [0.7, -11],
    [-0.5, -11.3],
  ]),
  // Four broad barbs driven inwards.
  crit: corners([
    [0, -9.6],
    [3.7, -21],
    [0.4, -18.4],
    [-3.5, -21.6],
  ]),
  // Four flat plates across the way in: a closed box the shot did not get through.
  block: corners([
    [-6.4, -21.5],
    [6.2, -21.9],
    [5.5, -18.4],
    [-5.7, -18.1],
  ]),
  // The same plates, each in two and thrown outwards.
  break: corners(
    [
      [-10, -20.5],
      [-3.4, -25.5],
      [-1.6, -22.2],
      [-7.4, -18],
    ],
    [
      [1.4, -20],
      [4, -26.4],
      [9.4, -21],
      [6.4, -18.4],
    ],
  ),
}
/** A stroke through the crosshair, open in the middle, while the gun is held dead. */
export const seized = [1, 5]
  .map((k) =>
    cut((k * PI) / 4, [
      [
        [-1.5, -24],
        [1.5, -24.5],
        [1.1, -7],
        [-1, -7.3],
      ],
    ]),
  )
  .join('')

/** How far the heavy shot has charged, 0 to 1. Nothing unless it is charging now. */
export const charged = (g: Run) => (g.wind > 0 ? clamp(1 - g.wind / LANCE.wind) : 0)
/** Whether the gun is held dead by a Gun jammer. A heavy shot already charging still leaves it. */
export const gunJammed = (g: Run) => g.hush > 0 && g.wind <= 0
/** How strongly the mark towards the last blow shows: as long as the hurt of one that drew blood, or the ripple of one the shield took whole. */
export const blowShown = (g: Run) => (g.taken === 'body' ? g.hurt : g.taken === 'shield' ? g.shieldPulse : 0)
