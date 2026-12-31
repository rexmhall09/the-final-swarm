import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { Intent, Run } from '../game/session'

// A small stand-in for the browser: just the events and elements Controls touches, so touch, mouse
// and keyboard sequences can be played back without a page.
type Handler = (e: never) => void
class Classes {
  set = new Set<string>()
  add(...n: string[]) {
    n.forEach((x) => this.set.add(x))
  }
  remove(...n: string[]) {
    n.forEach((x) => this.set.delete(x))
  }
  toggle(n: string, on?: boolean) {
    if (on ?? !this.set.has(n)) this.set.add(n)
    else this.set.delete(n)
  }
  contains(n: string) {
    return this.set.has(n)
  }
}
function target(pad?: string) {
  const el = {
    dataset: pad ? { pad } : {},
    classList: new Classes(),
    style: {} as Record<string, string>,
    closest(sel: string) {
      if (sel === '[data-pad]') return pad ? el : null
      return null
    },
    getBoundingClientRect: () => ({ left: 22, top: 600, width: 116, height: 116 }),
  }
  return el
}
let window: { listeners: Map<string, Handler[]> }
let doc: { listeners: Map<string, Handler[]>; documentElement: { classList: Classes } }
let clock = 0
const saved: Record<string, PropertyDescriptor | undefined> = {}
function define(name: string, value: unknown) {
  saved[name] ??= Object.getOwnPropertyDescriptor(globalThis, name)
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
}
function emitter(into: Map<string, Handler[]>) {
  return {
    listeners: into,
    addEventListener(t: string, f: Handler) {
      into.set(t, [...(into.get(t) ?? []), f])
    },
  }
}
const send = (to: { listeners: Map<string, Handler[]> }, type: string, e: object = {}) => {
  const ev = { type, preventDefault() {}, cancelable: true, ...e }
  for (const f of to.listeners.get(type) ?? []) f(ev as never)
}
const stick = target(),
  knob = target()
let paused = 0

async function boot(w: number, h: number, touchy: boolean) {
  window = Object.assign(emitter(new Map()), { location: { search: '' } }) as never
  doc = Object.assign(emitter(new Map()), {
    documentElement: { classList: new Classes() },
    pointerLockElement: null,
    hidden: false,
    exitPointerLock() {},
    querySelector: (s: string) => (s === '.stick' ? stick : s === '.knob' ? knob : null),
  }) as never
  define('window', window)
  define('document', doc)
  define('innerWidth', w)
  define('innerHeight', h)
  define('matchMedia', () => ({ matches: touchy }))
  define('navigator', { maxTouchPoints: touchy ? 5 : 0 })
  define('performance', { now: () => clock })
  paused = 0
  const { Controls } = await import('./controls')
  const c = new Controls({} as HTMLCanvasElement, () => paused++)
  c.begin({ yaw: 0, pitch: -0.13 } as Run)
  return c
}
const finger = (id: number, x: number, y: number, pad?: string, pointerType = 'touch') => ({
  pointerId: id,
  pointerType,
  button: 0,
  clientX: x,
  clientY: y,
  target: target(pad),
})
const press = (f: ReturnType<typeof finger>) => send(window, 'pointerdown', f)
const slide = (f: ReturnType<typeof finger>, x: number, y: number) => {
  f.clientX = x
  f.clientY = y
  send(window, 'pointermove', f)
}
const lift = (f: ReturnType<typeof finger>) => send(window, 'pointerup', f)
const steps = (c: { sample(): Intent }, n: number) => {
  let i = c.sample()
  for (let k = 1; k < n; k++) i = c.sample()
  return i
}

beforeEach(() => {
  clock = 1000
})
afterEach(() => {
  for (const [k, d] of Object.entries(saved)) {
    if (d) Object.defineProperty(globalThis, k, d)
    else delete (globalThis as Record<string, unknown>)[k]
  }
})

test('the left thumb steers on a stick that plants where it lands, and sprints past its ring', async () => {
  const c = await boot(844, 390, true)
  const a = finger(1, 120, 300, 'stick')
  press(a)
  expect(c.sample().x).toBe(0)
  slide(a, 120 + 50, 300) // full travel to the right
  let i = c.sample()
  expect(i.x).toBeCloseTo(1, 1)
  expect(i.forward).toBeCloseTo(0, 5)
  expect(i.sprint).toBe(false)
  slide(a, 120, 300 - 50) // straight up the screen is forward
  i = c.sample()
  expect(i.forward).toBeCloseTo(1, 1)
  slide(a, 120, 300 - 90) // past the ring
  expect(c.sample().sprint).toBe(true)
  slide(a, 120, 300 - 60) // back inside the ring, still running: no flicker at the edge
  expect(c.sample().sprint).toBe(true)
  slide(a, 120, 300 - 30)
  expect(c.sample().sprint).toBe(false)
  lift(a)
  i = c.sample()
  expect([i.x, i.forward, i.sprint]).toEqual([0, 0, false])
})

test('move, fire and aim work together with two thumbs', async () => {
  const c = await boot(844, 390, true)
  const left = finger(1, 120, 300, 'stick'),
    right = finger(2, 740, 260, 'fire')
  press(left)
  slide(left, 120, 250)
  press(right)
  const before = c.sample()
  expect(before.fire).toBe(true)
  expect(before.forward).toBeGreaterThan(0.9)
  slide(right, 740 + 100, 260) // aim while holding the trigger
  let last = before.yaw
  const seen: number[] = []
  for (let k = 0; k < 12; k++) {
    const i = c.sample()
    expect(i.fire).toBe(true)
    expect(i.forward).toBeGreaterThan(0.9)
    seen.push(i.yaw - last)
    last = i.yaw
  }
  // The turn is spread over several steps, never a jump and never lost.
  expect(Math.max(...seen)).toBeLessThan(0.0063 * 100 * 0.5)
  expect(last - before.yaw).toBeCloseTo(100 * (2.1 / 390), 2)
  lift(right)
  expect(c.sample().fire).toBe(false)
  expect(c.sample().forward).toBeGreaterThan(0.9)
})

test('a quick tap on Jump, Dash or Use is felt once even if it ends between two steps', async () => {
  const c = await boot(844, 390, true)
  for (const [pad, key] of [
    ['jump', 'jump'],
    ['dash', 'dodge'],
    ['use', 'interact'],
  ] as const) {
    const f = finger(9, 700, 200, pad)
    press(f)
    lift(f)
    clock += 300
    const first = c.sample() as unknown as Record<string, boolean>
    expect(first[key]).toBe(true)
    expect((c.sample() as unknown as Record<string, boolean>)[key]).toBe(false)
  }
})

test('Jump held keeps the drone carrying, and letting go stops it', async () => {
  const c = await boot(844, 390, true)
  const f = finger(3, 700, 200, 'jump')
  press(f)
  expect(c.sample().jump).toBe(true)
  for (let k = 0; k < 5; k++) {
    const i = c.sample()
    expect(i.hover).toBe(true)
    expect(i.jump).toBe(false)
  }
  lift(f)
  expect(c.sample().hover).toBe(false)
})

test('a second press of Use right behind the first is the same tap, a deliberate one is not', async () => {
  const c = await boot(844, 390, true)
  const tap = () => {
    const f = finger(5, 640, 200, 'use')
    press(f)
    lift(f)
    return c.sample().interact
  }
  expect(tap()).toBe(true)
  clock += 90
  expect(tap()).toBe(false)
  clock += 400
  expect(tap()).toBe(true)
})

test('a finger the system takes away, a lost touch list and a blur all let go of everything', async () => {
  const c = await boot(844, 390, true)
  const s = finger(1, 120, 300, 'stick'),
    fire = finger(2, 740, 260, 'fire')
  press(s)
  slide(s, 160, 300)
  press(fire)
  expect(c.sample().fire).toBe(true)
  send(window, 'pointercancel', fire)
  expect(c.sample().fire).toBe(false)
  expect(c.sample().x).toBeGreaterThan(0.5)
  // The browser forgets to say the stick finger left, then reports an empty glass.
  send(window, 'touchend', { touches: [] })
  const i = c.sample()
  expect([i.x, i.forward]).toEqual([0, 0])
  // The same, by the page losing focus: held controls clear and the game pauses once.
  const again = finger(3, 740, 260, 'fire')
  press(again)
  expect(c.sample().fire).toBe(true)
  send(window, 'blur')
  expect(c.sample().fire).toBe(false)
  expect(paused).toBe(1)
  send(window, 'blur')
  expect(paused).toBe(1)
})

test('a touch number used again before its release arrived ends the old touch, so no stick is left lit', async () => {
  const c = await boot(844, 390, true)
  press(finger(1, 120, 300, 'stick'))
  const lost = finger(1, 120, 300, 'stick')
  slide(lost, 170, 300)
  expect(c.sample().x).toBeGreaterThan(0.5)
  // The release of the first touch never came; the browser hands out its number again.
  const next = finger(1, 100, 320, 'stick')
  press(next)
  expect(c.sample().x).toBe(0)
  slide(next, 100, 270)
  const i = c.sample()
  expect([i.x === 0, i.forward > 0.5]).toEqual([true, true])
  lift(next)
  expect(stick.classList.contains('down')).toBe(false)
})

test('turning the phone round drops what the thumbs were holding', async () => {
  const c = await boot(844, 390, true)
  press(finger(1, 740, 260, 'fire'))
  expect(c.sample().fire).toBe(true)
  define('innerWidth', 390)
  define('innerHeight', 844)
  send(window, 'resize')
  expect(c.sample().fire).toBe(false)
  // A same-orientation resize (the address bar sliding away) leaves a held thumb alone.
  press(finger(2, 300, 700, 'fire'))
  define('innerHeight', 760)
  send(window, 'resize')
  expect(c.sample().fire).toBe(true)
})

test('two fingers pinch to zoom, all the way in is first person, and the way back returns', async () => {
  const c = await boot(844, 390, true)
  expect(c.sample().reach).toBeCloseTo(5.07, 2)
  const a = finger(1, 400, 200),
    b = finger(2, 440, 200)
  press(a)
  press(b)
  for (let x = 0; x < 150; x += 6) slide(b, 440 + x, 200) // fingers apart: closer
  const near = c.sample().reach
  expect(near).toBeLessThan(5.07)
  expect(near).toBeGreaterThanOrEqual(0)
  for (let x = 0; x < 600 && c.sample().reach > 0; x += 6) slide(b, 590 + x, 200)
  expect(c.sample().reach).toBe(0)
  for (let x = 0; x < 100; x += 6) slide(b, 700 - x, 200) // fingers together: out again
  expect(c.sample().reach).toBeGreaterThan(0)
  // Pinching never turns the aim.
  expect(c.sample().yaw).toBe(0)
})

test('two fingers sliding together swing the camera round, and it comes back when they lift', async () => {
  const c = await boot(844, 390, true)
  const a = finger(1, 400, 200),
    b = finger(2, 460, 200)
  press(a)
  press(b)
  for (let x = 0; x < 120; x += 8) {
    slide(a, 400 + x, 200)
    slide(b, 460 + x, 200)
  }
  let i = c.sample()
  expect(Math.abs(i.orbit)).toBeGreaterThan(0.2)
  expect(i.reach).toBeCloseTo(5.07, 1)
  expect(i.yaw).toBe(0)
  // Held while both fingers stay.
  const held = i.orbit
  i = steps(c, 40)
  expect(i.orbit).toBeCloseTo(held, 5)
  lift(a)
  lift(b)
  i = steps(c, 90)
  expect(i.orbit).toBe(0)
})

test('two quick taps on the open glass swap first person, and slow or far apart ones do not', async () => {
  const c = await boot(844, 390, true)
  const tap = (x: number, gap = 0) => {
    clock += gap
    const f = finger(7, x, 180)
    press(f)
    clock += 70
    lift(f)
    return c.sample().reach
  }
  expect(tap(500)).toBeCloseTo(5.07, 2)
  expect(tap(505, 150)).toBe(0) // the second tap came quickly and close by
  expect(tap(500, 1000)).toBe(0) // a first tap again: nothing yet
  expect(tap(505, 150)).toBeCloseTo(5.07, 2) // and back to the old distance
  // Too slow, and too far from the first.
  tap(500)
  expect(tap(500, 700)).toBeCloseTo(5.07, 2)
  tap(500, 1000)
  expect(tap(780, 100)).toBeCloseTo(5.07, 2)
  // A drag is not a tap.
  const f = finger(8, 500, 180)
  press(f)
  slide(f, 560, 180)
  lift(f)
  expect(c.sample().reach).toBeCloseTo(5.07, 2)
})

test('a new run starts with the camera, the fingers and the sticks all back where a run begins', async () => {
  const c = await boot(844, 390, true)
  const a = finger(1, 400, 200),
    b = finger(2, 440, 200)
  press(a)
  press(b)
  for (let x = 0; x < 400; x += 6) slide(b, 440 + x, 200)
  press(finger(3, 740, 260, 'fire'))
  expect(c.sample().reach).toBe(0)
  c.stop()
  c.reset()
  c.begin({ yaw: 1, pitch: -0.13 } as Run)
  const i = c.sample()
  expect(i.reach).toBeCloseTo(5.07, 2)
  expect(i.fire).toBe(false)
  expect(i.orbit).toBe(0)
  expect(i.yaw).toBe(1)
})

test('touches that arrive while the game is paused or over do nothing', async () => {
  const c = await boot(844, 390, true)
  c.stop()
  press(finger(1, 740, 260, 'fire'))
  press(finger(2, 120, 300, 'stick'))
  c.begin({ yaw: 0, pitch: -0.13 } as Run)
  const i = c.sample()
  expect([i.fire, i.x, i.forward]).toEqual([false, 0, 0])
})

test('on a computer the keyboard and mouse still steer, fire and look', async () => {
  const c = await boot(1280, 800, false)
  expect(c.touch).toBe(false)
  expect(doc.documentElement.classList.contains('touch')).toBe(false)
  send(window, 'keydown', { code: 'KeyW' })
  send(window, 'keydown', { code: 'KeyD' })
  send(window, 'keydown', { code: 'ShiftLeft' })
  let i = c.sample()
  expect([i.forward, i.x, i.sprint]).toEqual([1, 1, true])
  send(window, 'keydown', { code: 'Space' })
  send(window, 'keydown', { code: 'Space', repeat: true })
  i = c.sample()
  expect([i.jump, i.hover]).toEqual([true, true])
  expect(c.sample().jump).toBe(false)
  // Holding E does not buy again and again.
  send(window, 'keydown', { code: 'KeyE' })
  send(window, 'keydown', { code: 'KeyE', repeat: true })
  expect(c.sample().interact).toBe(true)
  expect(c.sample().interact).toBe(false)
  send(window, 'keyup', { code: 'KeyW' })
  send(window, 'keyup', { code: 'KeyD' })
  send(window, 'keyup', { code: 'ShiftLeft' })
  send(window, 'keyup', { code: 'Space' })
  i = c.sample()
  expect([i.forward, i.x, i.sprint, i.hover]).toEqual([0, 0, false, false])
  send(window, 'mousedown', { button: 0, target: target(), buttons: 1 })
  expect(c.sample().fire).toBe(true)
  send(window, 'mousemove', { movementX: 100, movementY: 0, buttons: 1, clientX: 640 })
  expect(c.sample().yaw).toBeCloseTo(0.23, 2)
  send(window, 'mouseup', { button: 0 })
  expect(c.sample().fire).toBe(false)
  send(window, 'mousedown', { button: 2, target: target(), buttons: 2 })
  expect(c.sample().heavy).toBe(true)
  // V steps into first person and back out to where the camera was.
  send(window, 'wheel', { deltaY: 100, preventDefault() {} })
  const far = c.sample().reach
  send(window, 'keydown', { code: 'KeyV' })
  expect(c.sample().reach).toBe(0)
  send(window, 'keyup', { code: 'KeyV' })
  send(window, 'keydown', { code: 'KeyV' })
  expect(c.sample().reach).toBeCloseTo(far, 5)
  // Losing the window clears held keys and pauses once.
  send(window, 'keydown', { code: 'KeyA' })
  send(window, 'blur')
  expect(c.sample().x).toBe(0)
  expect(paused).toBe(1)
})

// The gun reads a press as the step where Fire turns from off to on, so a tap that begins and ends between two
// steps has to be reported as one step of Fire, once.
const edges = (c: { sample(): Intent }, n: number) => {
  let was = false,
    up = 0
  for (let k = 0; k < n; k++) {
    const f = c.sample().fire
    if (f && !was) up++
    was = f
  }
  return up
}

test('a tap on the Fire pad that ends between two steps is one shot, not none and not two', async () => {
  const c = await boot(844, 390, true)
  const f = finger(4, 740, 260, 'fire')
  press(f)
  lift(f)
  expect(c.sample().fire).toBe(true)
  expect(edges(c, 10)).toBe(0)
  // Two taps in the same gap are the same press; two taps with a step between are two.
  const a = finger(5, 740, 260, 'fire')
  press(a)
  lift(a)
  press(a)
  lift(a)
  expect(edges(c, 5)).toBe(1)
  press(a)
  lift(a)
  expect(c.sample().fire).toBe(true)
  press(a)
  lift(a)
  expect(c.sample().fire).toBe(true)
  expect(c.sample().fire).toBe(false)
})

test('a held Fire pad is still held fire: one press, then steady, then gone when lifted', async () => {
  const c = await boot(844, 390, true)
  const f = finger(4, 740, 260, 'fire')
  press(f)
  const run = Array.from({ length: 8 }, () => c.sample().fire)
  expect(run.every(Boolean)).toBe(true)
  lift(f)
  expect(c.sample().fire).toBe(false)
  expect(c.sample().fire).toBe(false)
})

test('a tap whose finger the system took away never fires, and one that had lifted already still does', async () => {
  const c = await boot(844, 390, true)
  const lost = finger(4, 740, 260, 'fire')
  press(lost)
  send(window, 'pointercancel', lost)
  expect(edges(c, 5)).toBe(0)
  const done = finger(6, 740, 260, 'fire')
  press(done)
  lift(done)
  send(window, 'pointercancel', done) // a stray cancel for a number that is already finished
  send(window, 'touchend', { touches: [] })
  expect(c.sample().fire).toBe(true)
  // A finger lost without a word, and then an empty glass: no ghost shot either.
  press(finger(7, 740, 260, 'fire'))
  send(window, 'touchcancel', { touches: [] })
  expect(edges(c, 5)).toBe(0)
})

test('turning the phone, losing focus, pausing or starting again between a press and the step leaves no shot behind', async () => {
  const c = await boot(844, 390, true)
  press(finger(1, 740, 260, 'fire'))
  define('innerWidth', 390)
  define('innerHeight', 844)
  send(window, 'resize')
  expect(edges(c, 5)).toBe(0)
  const f = finger(2, 300, 700, 'fire')
  press(f)
  lift(f)
  send(window, 'blur')
  expect(edges(c, 5)).toBe(0)
  expect(paused).toBe(1)
  c.begin({ yaw: 0, pitch: -0.13 } as Run)
  const g = finger(3, 300, 700, 'fire')
  press(g)
  lift(g)
  c.stop()
  c.begin({ yaw: 0, pitch: -0.13 } as Run) // Continue
  expect(edges(c, 5)).toBe(0)
  const h = finger(8, 300, 700, 'fire')
  press(h)
  lift(h)
  c.stop()
  c.reset()
  c.begin({ yaw: 0, pitch: -0.13 } as Run) // Begin again
  expect(edges(c, 5)).toBe(0)
})

test('a new area drops a tap that was never seen but not a thumb that is still down', async () => {
  const c = await boot(844, 390, true)
  const tap = finger(1, 740, 260, 'fire')
  press(tap)
  lift(tap)
  c.sync({ yaw: 0.5, pitch: -0.13 } as Run)
  expect(c.sample().fire).toBe(false)
  press(finger(2, 740, 260, 'fire'))
  c.sync({ yaw: 0.5, pitch: -0.13 } as Run)
  expect(c.sample().fire).toBe(true)
  expect(c.sample().fire).toBe(true)
})

test('a tap on the Fire pad while paused or over does not wait to shoot on Continue', async () => {
  const c = await boot(844, 390, true)
  c.stop()
  const f = finger(1, 740, 260, 'fire')
  press(f)
  lift(f)
  c.begin({ yaw: 0, pitch: -0.13 } as Run)
  expect(edges(c, 5)).toBe(0)
})

test('a quick click of the mouse is one shot, and holding it is fire without a second press', async () => {
  const c = await boot(1280, 800, false)
  send(window, 'mousedown', { button: 0, target: target(), buttons: 1 })
  send(window, 'mouseup', { button: 0 })
  expect(c.sample().fire).toBe(true)
  expect(edges(c, 8)).toBe(0)
  send(window, 'mousedown', { button: 0, target: target(), buttons: 1 })
  expect(edges(c, 20)).toBe(1)
  send(window, 'mouseup', { button: 0 })
  expect(c.sample().fire).toBe(false)
  // The other buttons never shoot, and a click on a button of the page does not either.
  send(window, 'mousedown', { button: 2, target: target(), buttons: 2 })
  send(window, 'mouseup', { button: 2 })
  send(window, 'mousedown', { button: 0, target: { ...target(), closest: () => ({}) }, buttons: 1 })
  expect(edges(c, 4)).toBe(0)
  // Focus lost between the click and the step.
  send(window, 'mousedown', { button: 0, target: target(), buttons: 1 })
  send(window, 'mouseup', { button: 0 })
  send(window, 'blur')
  expect(edges(c, 4)).toBe(0)
})

test('a click before the game is running, or while it is paused, does not shoot when it starts', async () => {
  const c = await boot(1280, 800, false)
  c.stop()
  send(window, 'mousedown', { button: 0, target: target(), buttons: 1 })
  send(window, 'mouseup', { button: 0 })
  c.begin({ yaw: 0, pitch: -0.13 } as Run)
  expect(edges(c, 5)).toBe(0)
})

test('a key still held after the game let go of it carries on; a repeat never presses anything', async () => {
  const c = await boot(1280, 800, false)
  send(window, 'keydown', { code: 'KeyW' })
  send(window, 'keydown', { code: 'ShiftLeft' })
  expect(c.sample().forward).toBe(1)
  // Pause and Continue clear the keys; the player never lifted theirs. A system repeats only the last key pressed, so
  // the ones that move are taken up again without waiting for that.
  c.stop()
  c.begin({ yaw: 0, pitch: -0.13 } as Run)
  expect([c.sample().forward, c.sample().sprint]).toEqual([1, true])
  send(window, 'keydown', { code: 'KeyW', repeat: true })
  send(window, 'keydown', { code: 'ShiftLeft', repeat: true })
  send(window, 'keydown', { code: 'Space', repeat: true })
  send(window, 'keydown', { code: 'KeyE', repeat: true })
  send(window, 'keydown', { code: 'KeyQ', repeat: true })
  const i = c.sample()
  expect([i.forward, i.sprint, i.jump, i.hover, i.interact, i.dodge]).toEqual([1, true, false, false, false, false])
  send(window, 'keyup', { code: 'KeyW' })
  expect(c.sample().forward).toBe(0)
  // Command released while a key stays down: the keys are cleared, then the repeat brings it back.
  send(window, 'keydown', { code: 'KeyD' })
  send(window, 'keyup', { code: 'MetaLeft' })
  expect(c.sample().x).toBe(0)
  send(window, 'keydown', { code: 'KeyD', repeat: true })
  expect(c.sample().x).toBe(1)
  // Nothing comes back for a key that was let go: no repeat arrives for it.
  send(window, 'keyup', { code: 'KeyD' })
  expect(c.sample().x).toBe(0)
})

test('free look returns at rest, and shooting takes up the visible bearing without a snap', async () => {
  const c = await boot(1280, 800, false)
  send(window, 'keydown', { code: 'KeyC' })
  for (let i = 0; i < 3; i++) send(window, 'mousemove', { movementX: 400, movementY: -30, buttons: 0, clientX: 640 })
  const held = c.sample()
  expect(held.yaw).toBe(0)
  expect(held.orbit).toBeCloseTo(2.76)
  send(window, 'keyup', { code: 'KeyC' })
  const release = c.sample()
  expect(held.orbit - release.orbit).toBeLessThan(0.03)
  const view = steps(c, 5)
  expect(view.orbit).toBeLessThan(release.orbit)
  send(window, 'mousedown', { button: 0, target: target(), buttons: 1 })
  const shot = c.sample()
  expect(shot.fire).toBe(true)
  expect(shot.orbit).toBe(0)
  expect(shot.yaw).toBeCloseTo(view.orbit + view.yaw, 6)
  expect(shot.pitch).toBeCloseTo(view.rise + view.pitch, 6)
  expect(steps(c, 40).yaw).toBe(shot.yaw)
})

test('a frame between two ticks can see a new mouse bearing without stealing a tap', async () => {
  const c = await boot(1280, 800, false)
  const calls: number[] = []
  const g = {
    active: true,
    yaw: 0,
    pitch: -0.13,
    orbit: 0,
    rise: 0,
    camera: (dt: number) => calls.push(dt),
  } as unknown as Run
  send(window, 'mousemove', { movementX: 80, movementY: 0, clientX: 150 })
  send(window, 'mousedown', { button: 0, target: target(), buttons: 1 })
  send(window, 'mouseup', { button: 0 })
  c.lookBetweenSteps(g)
  c.lookBetweenSteps(g)
  expect(calls).toEqual([0])
  expect(g.yaw).toBeCloseTo(0.184, 5)
  expect(c.sample().fire).toBe(true)
  expect(c.sample().fire).toBe(false)
})

test('an unlocked mouse has no drift near a margin and pulls free of the edge immediately', async () => {
  const c = await boot(1280, 800, false)
  const turn = (clientX: number, movementX: number) =>
    send(window, 'mousemove', { movementX, movementY: 0, clientX, buttons: 0 })
  turn(1250, 50)
  expect(steps(c, 30).yaw).toBeCloseTo(0.115)
  turn(1279, 29)
  expect(steps(c, 30).yaw).toBeGreaterThan(1)
  turn(1277, -2)
  const still = c.sample().yaw
  expect(steps(c, 30).yaw).toBe(still)
})

test('line-mode wheel zoom works and a horizontal scroll stays in first person', async () => {
  const c = await boot(1280, 800, false)
  send(window, 'wheel', { deltaMode: 1, deltaY: -3 })
  const closer = c.sample().reach
  expect(closer).toBeCloseTo(3.918)
  send(window, 'keydown', { code: 'KeyV' })
  send(window, 'wheel', { deltaMode: 0, deltaX: 14, deltaY: 0 })
  expect(c.sample().reach).toBe(0)
})

test('touching beside the bezel is neutral until the thumb moves', async () => {
  const c = await boot(844, 390, true)
  const s = finger(1, 8, 381, 'stick')
  press(s)
  const neutral = c.sample()
  expect([neutral.x, neutral.forward, neutral.sprint]).toEqual([0, 0, false])
  slide(s, 8, 331)
  const moving = c.sample()
  expect([moving.x, moving.forward]).toEqual([0, 1])
})

test('a fast parallel swipe is an orbit in either pointer order, even if the first sample spans a pinch', async () => {
  for (const order of [1, -1]) {
    const c = await boot(844, 390, true)
    const left = finger(1, 400, 180),
      right = finger(2, 540, 180)
    press(left)
    press(right)
    for (let dx = 36; dx <= 144; dx += 36) {
      if (order > 0) slide(left, 400 + dx, 180)
      slide(right, 540 + dx, 180)
      if (order < 0) slide(left, 400 + dx, 180)
      c.sample()
    }
    const i = c.sample()
    expect(i.orbit).toBeGreaterThan(0.6)
    expect(i.reach).toBeCloseTo(5.07, 4)
    expect(i.yaw).toBe(0)
    lift(left)
    lift(right)
  }
})

test('a short two-finger pinch between ticks is still a zoom and never a swing', async () => {
  const c = await boot(844, 390, true)
  const left = finger(1, 360, 170),
    right = finger(2, 450, 170)
  press(left)
  press(right)
  slide(left, 330, 170)
  slide(right, 480, 170)
  lift(left)
  lift(right)
  const i = c.sample()
  expect(i.reach).toBeLessThan(4)
  expect(i.orbit).toBe(0)
})

test('a drag returning to its start cannot double tap and a pinch releasing one thumb never turns the shot', async () => {
  const c = await boot(844, 390, true)
  const a = finger(1, 400, 190),
    b = finger(2, 460, 190)
  press(a)
  slide(a, 440, 190)
  slide(a, 400, 190)
  lift(a)
  clock += 80
  press(a)
  lift(a)
  expect(c.sample().reach).toBeCloseTo(5.07, 2)
  press(a)
  press(b)
  slide(b, 490, 190)
  slide(b, 515, 190)
  lift(b)
  slide(a, 445, 190)
  lift(a)
  expect(steps(c, 15).yaw).toBe(0)
})

test('a key let go of in a menu, or pressed only by the controller there, does not steer when play goes on', async () => {
  const c = await boot(1280, 800, false),
    go = () => c.begin({ yaw: 0, pitch: -0.13 } as Run)
  send(window, 'keydown', { code: 'KeyW' })
  c.stop()
  send(window, 'keyup', { code: 'KeyW' })
  send(window, 'keydown', { code: 'ArrowUp', isTrusted: false })
  go()
  expect(c.sample().forward).toBe(0)
  // Nor one held as the page lost its focus, which may have been let go of anywhere.
  send(window, 'keydown', { code: 'KeyW' })
  send(window, 'blur')
  go()
  expect(c.sample().forward).toBe(0)
  // A jump held down is not pressed again.
  send(window, 'keydown', { code: 'Space' })
  c.stop()
  go()
  const i = c.sample()
  expect([i.jump, i.hover]).toEqual([false, false])
})

test('a side button that opens a screen does not go on to leave the page', async () => {
  const c = await boot(1280, 800, false)
  let kept = 0
  const e = { button: 3, target: target(), preventDefault: () => kept++ }
  send(window, 'mousedown', e)
  c.stop()
  kept = 0
  send(window, 'mouseup', e)
  expect(kept).toBe(1)
  // One pressed in the menu is the browser's.
  send(window, 'mouseup', e)
  expect(kept).toBe(1)
})

test('a knock of the mouse does not let go of the controller’s trigger', async () => {
  const c = await boot(1280, 720, false),
    p = controller()
  p.press(7)
  c.poll()
  expect(c.sample().fire).toBe(true)
  c.sample()
  send(window, 'mousemove', { movementX: 5, movementY: 0, buttons: 0, clientX: 600 })
  expect(c.padded).toBe(false)
  c.poll()
  expect([c.padded, c.sample().fire]).toEqual([true, true])
  p.press(7, false)
  c.poll()
  expect(c.sample().fire).toBe(false)
})

test('Shift held through a pause sprints again with the next key, and is let go with it', async () => {
  const c = await boot(1280, 800, false)
  send(window, 'keydown', { code: 'ShiftLeft', shiftKey: true })
  c.stop()
  c.begin({ yaw: 0, pitch: -0.13 } as Run)
  send(window, 'keydown', { code: 'KeyW', shiftKey: true })
  expect(c.sample().sprint).toBe(true)
  send(window, 'keyup', { code: 'ShiftLeft', shiftKey: false })
  expect(c.sample().sprint).toBe(false)
})

test('the number keys order the drones, once a press', async () => {
  const c = await boot(1280, 800, false)
  for (const [code, order] of [
    ['Digit1', 'attack'],
    ['Digit2', 'hold'],
    ['Digit3', 'follow'],
  ]) {
    send(window, 'keydown', { code })
    expect(c.sample().order as string).toBe(order)
    expect(c.sample().order).toBeUndefined()
  }
})
test('the player’s own keys and mouse buttons do what they were given, and the old ones nothing', async () => {
  const c = await boot(1200, 800, false)
  const { bind, plainSetup } = await import('./binds')
  let s = bind(plainSetup(), 'jump', 0, 'Mouse3')
  s = bind(s, 'fire', 0, 'KeyX')
  s = bind(s, 'forward', 0, 'KeyR')
  c.setup = { ...s, aim: 2, flip: true }
  const down = (code: string) => send(window, 'keydown', { code, shiftKey: false })
  down('KeyR')
  down('KeyX')
  send(window, 'mousedown', { button: 3, target: target() })
  let i = c.sample()
  expect([i.forward, i.fire, i.jump, i.hover]).toEqual([1, true, true, true])
  send(window, 'mouseup', { button: 3 })
  send(window, 'keyup', { code: 'KeyX' })
  down('KeyW')
  down('Space')
  i = c.sample()
  expect([i.forward, i.fire, i.jump, i.hover]).toEqual([1, false, false, false])
  const pitch = i.pitch,
    yaw = i.yaw
  send(window, 'mousemove', { movementX: 10, movementY: 10, buttons: 0, clientX: 500, clientY: 400 })
  i = c.sample()
  expect(i.yaw - yaw).toBeCloseTo(0.046, 5)
  expect(i.pitch).toBeGreaterThan(pitch)
})
test('a held Escape does not pause again, and the menu keys are told on once', async () => {
  await boot(1200, 800, false)
  send(window, 'keydown', { code: 'Escape', repeat: true })
  expect(paused).toBe(0)
  const { Controls } = await import('./controls')
  const told: string[] = [],
    c = new Controls(
      {} as HTMLCanvasElement,
      () => {},
      (a) => told.push(a),
    )
  c.begin({ yaw: 0, pitch: 0 } as Run)
  send(window, 'keydown', { code: 'Tab', shiftKey: false })
  send(window, 'keydown', { code: 'Tab', shiftKey: false, repeat: true })
  send(window, 'keydown', { code: 'KeyG', shiftKey: false })
  expect(told).toEqual(['drones', 'look'])
})

// A controller as the browser reports it: which buttons are down, and where the sticks are.
function controller(id = 'Xbox Wireless Controller') {
  const p = {
    index: 0,
    id,
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    press(b: number, on = true) {
      p.buttons[b] = { pressed: on, value: +on }
    },
  }
  let all: unknown[] = [p]
  define('navigator', { maxTouchPoints: 0, getGamepads: () => all })
  return Object.assign(p, { unplug: () => (all = [null]) })
}

test('a controller steers, aims, fires and is put down again for the mouse', async () => {
  const c = await boot(1280, 720, false)
  const p = controller()
  c.poll()
  // Lying on the table it changes nothing.
  expect(c.padded).toBe(false)
  p.axes = [0, -1, 0, 0]
  c.poll()
  expect(c.padded).toBe(true)
  let i = c.sample()
  expect([i.forward, i.touch]).toEqual([1, true])
  p.axes = [0.1, 0.05, 1, 0]
  c.poll()
  i = steps(c, 60)
  // The slack in the middle of the stick is nothing, and a second at the rim turns more than half way round.
  expect(i.x).toBe(0)
  expect(i.yaw).toBeGreaterThan(3)
  const before = i.yaw
  c.slow = true
  expect(steps(c, 60).yaw - before).toBeLessThan(2.2)
  p.axes = [0, 0, 0, 0]
  p.press(7)
  p.press(0)
  c.poll()
  i = c.sample()
  expect([i.fire, i.jump, i.hover]).toEqual([true, true, true])
  c.poll()
  i = c.sample()
  expect([i.fire, i.jump, i.hover]).toEqual([true, false, true])
  p.press(7, false)
  p.press(0, false)
  p.press(1)
  p.press(6)
  c.poll()
  i = c.sample()
  expect([i.fire, i.hover, i.dodge, i.heavy]).toEqual([false, false, true, true])
  // The mouse moves: the controller is let go of.
  p.press(1, false)
  p.press(6, false)
  c.poll()
  send(window, 'mousemove', { movementX: 9, movementY: 0, buttons: 0, clientX: 600 })
  expect(c.padded).toBe(false)
})

test('a press of the left stick runs until it is let go, and Menu or an unplugged controller pauses', async () => {
  const c = await boot(1280, 720, false)
  const p = controller('DualSense Wireless Controller')
  p.axes = [0, -1, 0, 0]
  p.press(10)
  c.poll()
  p.press(10, false)
  c.poll()
  expect(c.sample().sprint).toBe(true)
  p.axes = [0, 0, 0, 0]
  c.poll()
  expect(c.sample().sprint).toBe(false)
  p.press(9)
  c.poll()
  expect(paused).toBe(1)
  clock += 1000
  p.unplug()
  c.poll()
  expect([paused, c.padded]).toEqual([2, false])
})

test('what was held when a menu closed is not pressed again in play', async () => {
  const c = await boot(1280, 720, false)
  const p = controller()
  p.press(0)
  c.poll()
  c.stop()
  c.begin({ yaw: 0, pitch: 0 } as Run)
  c.poll()
  const i = c.sample()
  expect([i.jump, i.hover]).toEqual([false, false])
})

test('the D-pad press that opens the field map is not also an arrow until released', async () => {
  const c = await boot(1280, 720, false)
  const p = controller()
  const keys: string[] = []
  define(
    'KeyboardEvent',
    class {
      code: string
      constructor(_: string, e: { code: string }) {
        this.code = e.code
      }
    },
  )
  Object.assign(doc, { body: { dispatchEvent: (e: KeyboardEvent) => keys.push(e.code) } })
  p.press(14)
  c.poll()
  c.stop()
  c.poll()
  clock += 600
  c.poll()
  expect(keys).toEqual([])
  p.press(14, false)
  c.poll()
  p.press(14)
  c.poll()
  expect(keys).toEqual(['ArrowLeft'])
})

test('a saved first-person view persists through Continue and can be left with V', async () => {
  const c = await boot(1280, 720, false)
  c.restoreZoom(0)
  c.begin({ yaw: 1, pitch: 0.3 } as Run)
  expect(c.sample().reach).toBe(0)
  send(window, 'keydown', { code: 'KeyV' })
  expect(c.sample().reach).toBeCloseTo(5.07)
})
