import type { Action } from './binds'

// Game controllers. This file only knows the pad: what each of its buttons does, what they are called on the pad in
// the player's hands, and how its sticks and buttons read. controls.ts turns that into play, and focus.ts into menus.

/** The browser numbers the buttons of every usual pad the same way. */
export const pads: Partial<Record<Action, number[]>> = {
  jump: [0],
  dash: [1, 5],
  use: [2],
  drones: [3, 8],
  heavy: [6],
  fire: [7],
  sprint: [10],
  eyes: [11],
  attack: [12],
  follow: [13],
  map: [14],
  hold: [15],
}
/** Gives the order that fits what is under the crosshair, as the button on a touch screen does. */
export const SMART = 4
export const START = 9
export const [UP, DOWN, LEFT, RIGHT] = [12, 13, 14, 15]

export type Make = 'xbox' | 'sony' | 'nintendo'
const names: Record<Make, string[]> = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick', 'Right stick'],
  sony: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'Left stick', 'Right stick'],
}
const arrows = ['D-pad ↑', 'D-pad ↓', 'D-pad ←', 'D-pad →']
/** What a button is called on the player's own pad. */
export const padName = (make: Make, button: number) => names[make][button] ?? arrows[button - UP] ?? '?'
/** Whose pad it is, from what it calls itself. */
export const makeOf = (id: string): Make =>
  /054c|sony|dualsense|dualshock|playstation/i.test(id)
    ? 'sony'
    : /057e|nintendo|joy-con/i.test(id)
      ? 'nintendo'
      : 'xbox'
/** The button for an action, by name. The sticks do the moving. */
export const padKey = (make: Make, a: Action) => {
  if (a === 'forward' || a === 'left' || a === 'back' || a === 'right') return 'Left stick'
  const b = pads[a]?.[0]
  return b === undefined ? '' : padName(make, b)
}

const dead = 0.16,
  full = 0.94
/** A stick, with the slack in its middle and at its rim taken out: a direction, and 0 to 1 of the way there. */
export function stick(x = 0, y = 0): { x: number; y: number } {
  const d = Math.hypot(x, y)
  if (d < dead) return { x: 0, y: 0 }
  const k = Math.min(1, (d - dead) / (full - dead)) / d
  return { x: x * k, y: y * k }
}
/** How fast the aim turns, in radians a second across and up, for a stick: fine near the middle, quick at the rim. */
export function turn(x: number, y: number): [number, number] {
  const d = Math.hypot(x, y)
  if (!d) return [0, 0]
  const k = Math.pow(d, 0.9)
  return [x * k * 3.6, y * k * 2.3]
}

/** The pad being used, as it was at the last look, and what has changed since. */
export class Pad {
  make?: Make
  private index = -1
  private was: boolean[] = []
  /** Buttons that have gone down since the last look. */
  fresh: number[] = []
  left = { x: 0, y: 0 }
  right = { x: 0, y: 0 }
  /** Reads the pads. True while one is plugged in and something on it is held or pushed. */
  read(all: readonly (Gamepad | null)[]) {
    this.fresh = []
    const busy = (p: Gamepad) =>
      p.buttons.some((b) => b.pressed || b.value > 0.4) || p.axes.slice(0, 4).some((a) => Math.abs(a) > 0.5)
    const known = all.filter((p): p is Gamepad => !!p && p.connected && p.mapping === 'standard')
    // Whichever pad is picked up is the one listened to.
    const now =
      known.find((p) => p.index === this.index && busy(p)) ??
      known.find(busy) ??
      known.find((p) => p.index === this.index)
    if (!now) {
      const lost = this.index >= 0 && !!this.make
      this.index = -1
      this.make = undefined
      this.was = []
      this.left = this.right = { x: 0, y: 0 }
      return lost ? 'lost' : false
    }
    if (now.index !== this.index) {
      this.index = now.index
      this.was = []
    }
    this.make = makeOf(now.id)
    const down = now.buttons.map((b, i) => (this.was[i] ? b.pressed || b.value > 0.3 : b.pressed || b.value > 0.45))
    down.forEach((d, i) => d && !this.was[i] && this.fresh.push(i))
    this.was = down
    this.left = stick(now.axes[0], now.axes[1])
    this.right = stick(now.axes[2], now.axes[3])
    return busy(now)
  }
  held(button: number) {
    return !!this.was[button]
  }
  /** A short shake, where the pad and the browser can. */
  shake(all: readonly (Gamepad | null)[], strong: number, weak: number, ms: number) {
    const p = all.find((p) => p?.index === this.index) as
      | (Gamepad & { vibrationActuator?: { playEffect?: (k: string, o: object) => Promise<unknown> } })
      | undefined
    p?.vibrationActuator
      ?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })
      ?.catch(() => {})
  }
}
