import { distance, type V } from './math'

/** How far from the scavenger an enemy is drawn, in metres over the ground. The view draws them to this distance and
 *  the simulation wakes and runs them to it, so none is ever seen standing outside its own reach. */
export const DRAWN = 78
/** Whether an enemy standing at `at` is near enough to be drawn, and so to act. */
export const within = (at: V, p: V) => distance(at, p) <= DRAWN
