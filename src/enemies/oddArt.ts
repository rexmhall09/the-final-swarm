import type { Motion } from './beasts'
import type { Rig } from './beastKit'
import { crate, double, jammer } from './oddMade'
import { listener, snapper, stone } from './oddWild'
import type { Enemy } from '../game/session'

/** Draws one of the odd kinds (oddities.ts). */
export function oddity(b: Rig, e: Enemy, m: Motion) {
  switch (e.type) {
    case 'Listener':
      return listener(b, e, m)
    case 'Stone':
      return stone(b, e, m)
    case 'Snapper':
      return snapper(b, e, m)
    case 'Jammer':
      return jammer(b, e, m)
    case 'Crate':
      return crate(b, e, m)
    case 'Double':
      return double(b, e, m)
  }
}
