// Which key or mouse button does what, how fast the aim turns, and which thumb steers on a touch screen: the
// controls the player chose in Settings, remembered between visits. Keys are named by where they are (`KeyW`), mouse
// buttons `Mouse0` to `Mouse4`, and the two Shift keys are one. Escape always pauses and cannot be given away.

/** Everything that can be moved to another key: its name on the list, and the one or two keys it starts with. */
export const actions = {
  forward: ['Move forward', 'KeyW', 'ArrowUp'],
  left: ['Move left', 'KeyA', 'ArrowLeft'],
  back: ['Move back', 'KeyS', 'ArrowDown'],
  right: ['Move right', 'KeyD', 'ArrowRight'],
  sprint: ['Sprint', 'Shift'],
  jump: ['Jump, hold to fly', 'Space'],
  dash: ['Dash', 'KeyQ'],
  use: ['Take, buy, hack', 'KeyE'],
  fire: ['Fire', 'Mouse0'],
  heavy: ['Heavy shot', 'Mouse2', 'KeyF'],
  attack: ['Drones attack', 'Digit1', 'Numpad1'],
  hold: ['Drones guard a spot', 'Digit2', 'Numpad2'],
  follow: ['Drones follow', 'Digit3', 'Numpad3'],
  drones: ['Drones screen', 'Tab'],
  map: ['Field map', 'KeyM'],
  look: ['See-through drones', 'KeyG'],
  eyes: ['First person', 'KeyV'],
  orbit: ['Look around (hold)', 'KeyC', 'Mouse1'],
  hide: ['Hide menu', 'KeyH'],
} satisfies Record<string, [string, string, string?]>
export type Action = keyof typeof actions
export const every = Object.keys(actions) as Action[]

export type Binds = Record<Action, (string | undefined)[]> // two places each, either of them empty
export interface Setup {
  keys: Binds
  aim: number // how fast the aim turns, 1 as it comes
  flip: boolean // up is down
  lefty: boolean // the stick under the right thumb
}
export const aimLeast = 0.3
export const aimMost = 3

const first = (a: Action) => [actions[a][1], actions[a][2]] as (string | undefined)[]
export const plainSetup = (): Setup => ({
  keys: Object.fromEntries(every.map((a) => [a, first(a)])) as Binds,
  aim: 1,
  flip: false,
  lefty: false,
})

/** Both Shift keys count as one. */
export const codeOf = (code: string) => (code.startsWith('Shift') ? 'Shift' : code)
/** Keys the browser or the system would act on as well, or that must keep pausing. */
export const allowed = (code: string) =>
  /^\w+$/.test(code) &&
  !/^(Escape|Meta|OS|Control|Alt|ContextMenu|CapsLock|NumLock|ScrollLock|PrintScreen|Pause|Unidentified|F\d|Mouse[5-9])/.test(
    code,
  )

/** What a key does, if anything. */
export const actionOf = (s: Setup, code: string) => every.find((a) => s.keys[a].includes(code))

/** Gives an action a key in one of its two places, taking it from whatever had it. No code empties the place. */
export function bind(s: Setup, a: Action, place: number, code?: string): Setup {
  if (code && !allowed(code)) return s
  const keys = Object.fromEntries(
    every.map((b) => [b, s.keys[b].map((c) => (code && c === code ? undefined : c))]),
  ) as Binds
  keys[a][place] = code
  return { ...s, keys }
}

const names: Record<string, string> = {
  Mouse0: 'Left button',
  Mouse1: 'Middle button',
  Mouse2: 'Right button',
  Mouse3: 'Back button',
  Mouse4: 'Forward button',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
}
/** What a key is called on the screen. */
export const nameOf = (code: string) =>
  names[code] ??
  code
    .replace(/^(Key|Digit)/, '')
    .replace(/^Numpad/, 'Num ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
/** The first key of an action, by name, for prompts. */
export function keyFor(s: Setup, a: Action) {
  const code = s.keys[a].find(Boolean)
  return code ? nameOf(code) : '?'
}
/** Fills `{dash}` and the like in a prompt with the key that does it. */
export const spell = (named: (a: Action) => string, text: string) =>
  text.replace(/\{(\w+)\}/g, (all, a) => (a in actions ? named(a as Action) : all))

/** What was kept, with anything missing or unknown as it comes. A key is only ever kept for one action. */
export function keptSetup(text: string | null): Setup {
  const out = plainSetup()
  try {
    const kept = JSON.parse(text ?? '{}') as Partial<Setup> | null
    if (typeof kept?.aim === 'number' && kept.aim >= aimLeast && kept.aim <= aimMost) out.aim = kept.aim
    out.flip = kept?.flip === true
    out.lefty = kept?.lefty === true
    const taken = new Set<string>()
    const take = (code: unknown) => {
      if (typeof code !== 'string' || !allowed(code) || taken.has(code)) return undefined
      taken.add(code)
      return code
    }
    const known = every.filter((a) => Array.isArray(kept?.keys?.[a]))
    for (const a of known) out.keys[a] = [take(kept!.keys![a][0]), take(kept!.keys![a][1])]
    for (const a of every) if (!known.includes(a)) out.keys[a] = first(a).map(take)
  } catch {
    // Not something this game wrote.
  }
  return out
}
