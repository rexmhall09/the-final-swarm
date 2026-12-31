import { type Action, actionOf, codeOf, every, plainSetup, type Setup } from './binds'
import { strike } from '../ui/focus'
import type { Press } from '../game/orders'
import { DOWN, LEFT, type Make, Pad, pads, RIGHT, SMART, START, turn, UP } from './pad'
import type { Intent, Run } from '../game/session'

type Role = 'stick' | 'look' | 'fire' | 'jump' | 'dash' | 'heavy' | 'use'
interface Finger {
  role: Role
  x: number
  y: number
  pad?: HTMLElement
  born: number
  x0: number
  y0: number
  moved: number // pixels travelled, to tell a tap from a drag
  pair: boolean // another finger was on the open glass at some point
}

// What each bit of a mouse event's `buttons` is called, in its order.
const buttons = ['Mouse0', 'Mouse2', 'Mouse1', 'Mouse3', 'Mouse4']
const mouseTurn = 0.0023 // radians per counted pixel
// A thumb sweep of one short side of the screen turns about 120 degrees, whatever the phone.
const touchTurn = (w: number, h: number) => clamp(2.1 / Math.min(w, h), 0.0036, 0.0064)
const reach = 50 // stick travel for full speed, in CSS pixels
const nearest = 5.07 // the camera's usual distance behind the scavenger
const ease = 0.52 // share of a pending touch turn applied each step, about one step of lag
const tapTime = 260 // ms a finger may stay down and still be a tap
const tapSlop = 14 // px it may wander
const doubleTap = 340 // ms between taps
const pairSlop = 14 // px two fingers travel before they count as a pinch or a swing
const mouseShot = -1 // who owns a pending shot when it came from the mouse button
const resumes = new Set<Action | undefined>(['forward', 'left', 'back', 'right', 'sprint'])
const useGap = 220 // ms before a second press of Use counts, so a double tap cannot buy twice
const clamp = (x: number, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x))

// Keyboard and mouse, and the on-screen pads the interface mounts under `.pads`.
// Every listener lives on the window so a release is seen wherever it lands.
export class Controls {
  /** What each key does, and how the aim moves: the player's own, from Settings. */
  setup: Setup = plainSetup()
  touch = false
  private active = false
  private locked = false
  private seen = false // a finger has been on the glass
  private asked = -1e3
  private order?: Press
  private yaw = 0
  private pitch = -0.13
  // Touch turning arrives in bursts, one per pointer event, and is fed to the run over a few steps.
  private turnYaw = 0
  private turnPitch = 0
  private reach = nearest
  private back = nearest // where the camera returns to when first person ends
  private orbit = 0
  private rise = 0
  private returnStep = 0
  private returnLength = 0
  private returnYaw = 0
  private returnPitch = 0
  private pinch = 0
  // Two fingers on the open glass: whether they are spreading or sliding is decided once, from
  // where they have got to together, because each finger's own move says little by itself.
  private pair?: {
    mode: 0 | 1 | 2
    a: Finger
    b: Finger
    pending?: Finger
    span: number
    mx: number
    my: number
  }
  private tapAt = -1e3
  private tapX = 0
  private tapY = 0
  private usedAt = -1e3
  private keys = new Set<string>() // keys and mouse buttons, by the names in binds.ts
  // The keys physically down, in the menus too: the ones that move are taken up again when play goes on.
  private pressed = new Set<string>()
  // Side buttons that went down in play: their release is ours as well, whatever has opened since.
  private sides = new Set<number>()
  private fingers = new Map<number, Finger>()
  // A press of Fire that has not been seen by a step yet. A tap can begin and end between two steps, and the
  // held state alone would never show it: the step reads this once, as a press, and the gun's own buffer
  // does the rest. `shotBy` is the pointer that made it, so that pointer being cancelled takes it back.
  private shot = false
  private shotBy = mouseShot
  private jump = false
  private dodge = false
  private lance = false
  private interact = false
  private sx = 0
  private sy = 0
  private run = false
  private ox = 0
  private oy = 0
  private restX = 0
  private restY = 0
  private drift = 0
  // A game controller, once something on it has been touched, until a key, the mouse or a finger is used instead.
  private pad = new Pad()
  padded = false
  private named?: Make
  /** On an enemy, the sight turns slower: a stick has to stop on it, where a mouse only has to be put there. */
  slow = false
  private padHeld = new Set<number>()
  // What was held on the controller as the mouse or a key took over, for when it takes over again.
  private padLeft = new Set<number>()
  private padRun = false
  private menuWay = ''
  private centreFirst = false
  private menuAt = 0
  private wide = innerWidth > innerHeight
  private stick = document.querySelector<HTMLElement>('.stick')
  private knob = document.querySelector<HTMLElement>('.knob')

  constructor(
    private canvas: HTMLCanvasElement,
    private pause: () => void,
    // The keys that open or change something on the screen rather than steer.
    private menu: (a: 'drones' | 'look' | 'map' | 'hide') => void = () => {},
    // The controller that has been picked up, or nothing when it is put down.
    private onPad: (make?: Make) => void = () => {},
  ) {
    const on = window.addEventListener.bind(window) as (
      type: string,
      f: (e: never) => void,
      o?: AddEventListenerOptions,
    ) => void
    const loud = { passive: false }
    on('keydown', this.keydown)
    on('keyup', this.keyup)
    on('mousedown', this.mousedown)
    on('mouseup', (e: MouseEvent) => {
      this.keys.delete('Mouse' + e.button)
      // The side buttons are Back and Forward to the browser.
      if (this.sides.delete(e.button) || (this.active && e.button > 2)) e.preventDefault()
    })
    on('mousemove', this.mousemove)
    on(
      'wheel',
      (e: WheelEvent) => {
        if (!this.active) return
        e.preventDefault()
        // Mouse wheels can report lines or whole pages, trackpads report
        // pixels. A horizontal swipe must never push us out of first person.
        const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 100 : 1
        if (e.deltaY) this.zoom(clamp(e.deltaY * unit * 0.012, -1.2, 1.2))
      },
      loud,
    )
    on('pointerdown', this.down, loud)
    on('pointermove', this.drag)
    on('pointerup', this.up)
    on('pointercancel', this.up)
    on('contextmenu', (e: Event) => e.preventDefault())
    on('dragstart', (e: Event) => e.preventDefault())
    on('gesturestart', (e: Event) => e.preventDefault(), loud)
    // Stops the loupe, the callout and synthesised mouse events without eating taps on real buttons.
    const quiet = (e: TouchEvent) => {
      if (this.active && e.cancelable && !(e.target as Element).closest?.('button')) e.preventDefault()
    }
    on('touchstart', quiet, loud)
    on('touchmove', quiet, loud)
    // A finger the browser lost without a word (a system swipe, a call, a notification) must not
    // leave the stick leaning or the gun firing: with the glass empty, nothing is still held.
    const empty = (e: TouchEvent) => e.touches.length === 0 && this.fingers.size > 0 && this.letGo()
    on('touchend', empty)
    on('touchcancel', empty)
    on('blur', this.away)
    on('resize', this.resized)
    on('orientationchange', this.letGo)
    document.addEventListener('visibilitychange', () => document.hidden && this.away())
    document.addEventListener('mouseleave', () => (this.drift = 0))
    document.addEventListener('pointerlockchange', () => {
      const held = document.pointerLockElement === canvas
      const lost = this.locked && !held
      this.locked = held
      this.drift = 0
      if (held && (!this.active || this.touch)) document.exitPointerLock()
      else if (lost) this.halt()
    })
    this.detect()
  }

  /** In the trusted click on Begin, Continue or Begin again. */
  begin(g: Run) {
    this.release()
    this.sync(g)
    this.detect()
    this.active = true
    for (const code of this.pressed) if (resumes.has(actionOf(this.setup, code))) this.keys.add(code)
    if (!this.touch) this.lock()
  }
  /** After the run moves to another map: aim follows the run, held inputs stay held. */
  sync(g: Run) {
    this.yaw = g.yaw
    this.pitch = g.pitch
    this.turnYaw = this.turnPitch = 0
    this.orbit = this.rise = this.returnStep = this.drift = 0
    this.tapAt = -1e3
    this.jump = this.dodge = this.lance = this.interact = this.shot = false
    this.order = undefined
  }
  /** A new run: the camera is back where every run starts, and no gesture is half done. */
  reset() {
    this.release()
    this.reach = this.back = nearest
    this.orbit = this.rise = this.pinch = 0
    this.pair = undefined
    this.tapAt = this.usedAt = -1e3
  }
  /** A saved run opens at the same zoom, including the view from inside the hood. */
  restoreZoom(reach: number) {
    this.reach = reach
    this.back = reach || nearest
  }
  stop() {
    this.active = false
    // A held D-pad direction (including the one that opened the map) or a moving stick
    // must not navigate the menu that just appeared.
    this.centreFirst = this.padded && !!this.direction()
    this.menuWay = ''
    this.release()
    this.locked = false
    if (document.pointerLockElement === this.canvas) document.exitPointerLock()
  }
  // On 90/120/144 Hz displays the mouse can move between two simulation
  // steps. Render that new line of sight immediately, without consuming a
  // press, advancing zoom, or changing the gun's firing cadence.
  lookBetweenSteps(g: Run) {
    if (!this.active || this.touch || !g.active) return
    if (this.yaw === g.yaw && this.pitch === g.pitch && this.orbit === g.orbit && this.rise === g.rise) return
    g.yaw = this.yaw
    g.pitch = this.pitch
    g.orbit = this.orbit
    g.rise = this.rise
    g.camera(0)
  }
  /** An order from a button on the screen. */
  command(o: Press) {
    if (this.active) this.order = o
  }
  get cameraStick() {
    return this.padded ? this.pad.right : undefined
  }
  /** Once a frame, in play and in every menu: what the controller is doing. */
  poll() {
    const all = this.plugged(),
      busy = this.pad.read(all)
    if (busy === 'lost') {
      const playing = this.padded && this.active
      this.usePad(false)
      if (playing) this.away()
      return
    }
    if (busy) this.usePad(true)
    if (!this.padded) return
    for (const b of this.padHeld) if (!this.pad.held(b)) this.padHeld.delete(b)
    if (!this.active) return this.browse()
    if (Math.hypot(this.pad.left.x, this.pad.left.y) < 0.4) this.padRun = false
    for (const b of this.pad.fresh) {
      if (b === START) return this.halt()
      const a = every.find((a) => pads[a]?.includes(b))
      if (b === SMART) this.order = 'smart'
      else if (a === 'sprint') this.padRun = !this.padRun
      else {
        this.padHeld.add(b)
        this.act(a)
      }
      if (!this.active) return
    }
  }
  /** A short shake of the controller in hand. */
  shake(strong: number, weak: number, ms: number) {
    if (this.padded) this.pad.shake(this.plugged(), strong, weak, ms)
  }
  private plugged(): readonly (Gamepad | null)[] {
    try {
      return navigator.getGamepads?.() ?? []
    } catch {
      return []
    }
  }
  private usePad(on: boolean) {
    const make = on ? this.pad.make : undefined
    // Another pad, by another maker, is picked up: its own names from here on.
    if (on && this.padded && make !== this.named) this.onPad((this.named = make))
    if (on === this.padded) return
    this.named = make
    this.padded = on
    if (!on) this.centreFirst = false
    this.padRun = false
    const held = new Set(this.active ? (on ? this.padLeft : this.padHeld) : [])
    this.padHeld.clear()
    document.documentElement.classList.toggle('padded', on)
    this.onPad(make)
    this.detect()
    // A knock of the mouse with the trigger down does not let go of it.
    if (on) for (const b of held) this.pad.held(b) && this.padHeld.add(b)
    this.padLeft = on ? new Set() : held
  }
  private direction() {
    const p = this.pad,
      { x, y } = p.left
    return p.held(UP) || y < -0.6
      ? 'ArrowUp'
      : p.held(DOWN) || y > 0.6
        ? 'ArrowDown'
        : p.held(LEFT) || x < -0.6
          ? 'ArrowLeft'
          : p.held(RIGHT) || x > 0.6
            ? 'ArrowRight'
            : ''
  }
  // The menus: the D-pad or the left stick goes from button to button, the bottom button presses, the right one goes back.
  private browse() {
    const p = this.pad,
      now = performance.now(),
      way = this.direction()
    if (!way) this.centreFirst = false
    if (!this.centreFirst && way && (way !== this.menuWay || now > this.menuAt)) {
      this.menuAt = now + (way === this.menuWay ? 130 : 420)
      strike(way)
    }
    this.menuWay = way
    for (const b of p.fresh) {
      const here = document.activeElement as HTMLElement | null
      if (b === 0) {
        if (here?.matches('button')) here.click()
        else strike('ArrowDown')
      } else if (b === 1 || b === START) strike('Escape')
      else if (b === 3 || b === 8) document.querySelector<HTMLElement>('.bay.open .leave')?.click()
      else if (b === 4 || b === 5) document.querySelector<HTMLElement>('.open .tab[aria-selected="false"]')?.click()
      if (this.active) return
    }
  }
  /** One per fixed step. Presses of jump, dash and interact are reported once. */
  sample(): Intent {
    this.readPair()
    let fire = this.held('fire') || this.shot,
      hover = this.held('jump'),
      glass = 0
    for (const f of this.fingers.values()) {
      if (f.role === 'fire') fire = true
      else if (f.role === 'jump') hover = true
      else if (f.role === 'look') glass++
    }
    // Without pointer lock, pushing into the very edge keeps turning the
    // same view. An inward movement releases the edge immediately.
    if (this.drift && this.active && !this.locked && !this.touch) this.look(this.drift, 0, 2.7 / 60)
    if (this.turnYaw || this.turnPitch) {
      const x = this.turnYaw * ease,
        y = this.turnPitch * ease
      this.yaw += x
      this.pitch = clamp(this.pitch + y, -1.26, 1.17)
      this.turnYaw -= x
      this.turnPitch -= y
      if (Math.abs(this.turnYaw) + Math.abs(this.turnPitch) < 1e-5) this.turnYaw = this.turnPitch = 0
    }
    if (this.padded && this.active) {
      const [x, y] = turn(this.pad.right.x, this.pad.right.y),
        k = (this.setup.aim * (this.slow ? 0.55 : 1)) / 60
      if (x || y) this.look(x, y * this.upDown, k)
    }
    if ((fire || this.lance) && (this.orbit || this.rise)) {
      // Shooting commits to what is under the sight, even halfway through
      // swinging back. Looking around on its own leaves the runner's aim alone.
      this.yaw += this.orbit
      this.pitch = clamp(this.pitch + this.rise, -1.26, 1.17)
      this.orbit = this.rise = this.returnStep = 0
    } else if (this.held('orbit') || glass >= 2) {
      this.returnStep = 0
    } else if (this.orbit || this.rise) {
      // Start and finish at rest. The old exponential return took a 25°
      // bite on the first frame of a half turn.
      if (!this.returnStep) {
        this.returnYaw = this.orbit
        this.returnPitch = this.rise
        this.returnLength = 10 + Math.ceil(5 * Math.hypot(this.orbit, this.rise))
      }
      const t = Math.min(1, ++this.returnStep / this.returnLength)
      const weight = 1 - t * t * (3 - 2 * t)
      this.orbit = weight * this.returnYaw
      this.rise = weight * this.returnPitch
      if (t === 1) this.returnStep = 0
    }
    const on = this.padded && this.active
    const intent: Intent = {
      x: clamp(this.sx + (on ? this.pad.left.x : 0) + +this.held('right') - +this.held('left')),
      forward: clamp(this.sy - (on ? this.pad.left.y : 0) + +this.held('forward') - +this.held('back')),
      yaw: this.yaw,
      pitch: this.pitch,
      sprint: this.run || this.padRun || this.held('sprint'),
      jump: this.jump,
      hover,
      dodge: this.dodge,
      fire,
      heavy: this.lance,
      order: this.order,
      interact: this.interact,
      touch: this.touch || this.padded,
      reach: this.reach,
      orbit: this.orbit,
      rise: this.rise,
    }
    this.jump = this.dodge = this.lance = this.interact = this.shot = false
    this.order = undefined
    return intent
  }

  private held(a: Action) {
    return this.setup.keys[a].some((c) => !!c && this.keys.has(c)) || !!pads[a]?.some((b) => this.padHeld.has(b))
  }
  private get upDown() {
    return this.setup.flip ? -1 : 1
  }

  private detect = () => {
    const coarse = navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches
    // A small window on a computer with a mouse stays a computer.
    const mouse = !navigator.maxTouchPoints && matchMedia('(pointer: fine)').matches
    const touch = !this.padded && (this.seen || coarse || (!mouse && Math.min(innerWidth, innerHeight) <= 520))
    if (touch === this.touch) return
    this.touch = touch
    document.documentElement.classList.toggle('touch', touch)
    this.release()
    if (touch && document.pointerLockElement === this.canvas) document.exitPointerLock()
  }
  // Turning the phone moves every pad from under its thumb.
  private resized = () => {
    const wide = innerWidth > innerHeight
    if (wide !== this.wide) {
      this.wide = wide
      this.letGo()
    }
    this.detect()
  }
  private halt() {
    const now = performance.now()
    if (!this.active || now - this.asked < 300) return
    this.asked = now
    this.pause()
  }
  private away = () => {
    this.release()
    // Nothing says what is let go of while the page is not looking.
    this.pressed.clear()
    this.halt()
  }
  // Every finger, and what the fingers were holding.
  private letGo = () => {
    for (const f of this.fingers.values()) f.pad?.classList.remove('down')
    // A tap whose finger has already lifted stays a tap; one whose finger is being dropped never was.
    if (this.shot && this.fingers.has(this.shotBy)) this.shot = false
    this.fingers.clear()
    this.jump = this.dodge = this.lance = this.interact = false
    this.order = undefined
    this.pinch = 0
    this.pair = undefined
    this.turnYaw = this.turnPitch = 0
    this.tapAt = -1e3
    this.centre()
  }
  private release() {
    this.letGo()
    this.keys.clear()
    this.padHeld.clear()
    this.padLeft.clear()
    this.padRun = false
    this.shot = false
    this.orbit = this.rise = this.returnStep = this.drift = 0
  }
  // Nearer than a pace the camera goes behind the eyes, and comes out again in one step.
  private zoom(by: number) {
    const r = this.reach + by
    if (by < 0) {
      if (r < 1.3) {
        if (this.reach > 0) this.back = Math.max(2.4, this.reach)
        this.reach = 0
      } else this.reach = r
    } else this.reach = this.reach < 0.7 ? Math.min(this.back, 1.6) : Math.min(9, r)
  }
  private eyes() {
    if (this.reach < 0.7) this.reach = this.back
    else {
      this.back = this.reach
      this.reach = 0
    }
  }
  private look(dx: number, dy: number, rate: number, soft = false) {
    if (this.held('orbit')) return this.swirl(dx, dy, rate)
    if (soft) {
      this.turnYaw += dx * rate
      this.turnPitch -= dy * rate * 0.86
      return
    }
    this.yaw += dx * rate
    this.pitch = clamp(this.pitch - dy * rate * 0.86, -1.26, 1.17)
  }
  private swirl(dx: number, dy: number, rate: number) {
    this.returnStep = 0
    this.orbit += dx * rate
    if (this.orbit > Math.PI) this.orbit -= 2 * Math.PI
    if (this.orbit < -Math.PI) this.orbit += 2 * Math.PI
    this.rise = clamp(this.rise - dy * rate * 0.86, -1.26 - this.pitch, 1.17 - this.pitch)
  }
  // Use is pressed once. A second press so soon is the same tap arriving twice, not a second purchase.
  private press() {
    const now = performance.now()
    if (now - this.usedAt < useGap) return
    this.usedAt = now
    this.interact = true
  }
  private lock(again = true) {
    if (this.padded) return
    const c = this.canvas
    if (!c.requestPointerLock || document.pointerLockElement === c) return
    const ask = c.requestPointerLock as (o?: { unadjustedMovement: boolean }) => Promise<void> | undefined
    const plain = () => {
      try {
        ask.call(c)?.catch(() => {})
      } catch {}
    }
    try {
      // Raw counts where the platform has them. A refusal straight after Escape is retried
      // once the browser's short cool-off has passed; until then the unlocked fallback applies.
      ask.call(c, { unadjustedMovement: true })?.catch((e: Error) => {
        if (e?.name === 'NotSupportedError') plain()
        else if (again) setTimeout(() => this.active && !this.locked && !this.touch && this.lock(false), 1300)
      })
    } catch {
      plain()
    }
  }

  private keydown = (e: KeyboardEvent) => {
    // The controller's own presses in a menu are not a keyboard.
    if (e.isTrusted) this.usePad(false)
    if (e.isTrusted !== false && !e.metaKey && !e.ctrlKey && !e.altKey) this.pressed.add(codeOf(e.code))
    // Held down, the Escape that closed the drones' screen would go on to pause.
    if (e.code === 'Escape') return void (e.repeat || this.halt())
    if (!this.active || e.metaKey || e.ctrlKey || e.altKey) return
    this.shift(e)
    const code = codeOf(e.code),
      a = actionOf(this.setup, code)
    // Tab would walk off to the buttons, and Space scrolls, whatever they are used for.
    if (a || code === 'Tab' || code === 'Space') e.preventDefault()
    if (e.repeat || this.keys.has(code)) {
      // The system only repeats a key that is physically down, so a repeat of one the game let go of (a pause,
      // a lost focus, Command released) is the player still holding it: movement carries on, nothing is pressed.
      if (e.repeat && resumes.has(a)) this.keys.add(code)
      return
    }
    this.keys.add(code)
    this.act(a)
  }
  // What a key or a mouse button does the moment it goes down. What it does while held is read in `sample`.
  private act(a?: Action) {
    if (a === 'fire') {
      this.shot = true
      this.shotBy = mouseShot
    } else if (a === 'jump') this.jump = true
    else if (a === 'dash') this.dodge = true
    else if (a === 'heavy') this.lance = true
    else if (a === 'use') this.press()
    else if (a === 'attack' || a === 'hold' || a === 'follow') this.order = a
    else if (a === 'eyes') this.eyes()
    else if (a === 'drones' || a === 'look' || a === 'map' || a === 'hide') this.menu(a)
  }
  // Shift does not repeat, so one held through a pause is seen on the next key instead.
  private shift(e: KeyboardEvent) {
    if (e.code.startsWith('Shift')) return
    if (e.shiftKey === false) this.keys.delete('Shift')
    else if (e.shiftKey) this.keys.add('Shift')
  }
  private keyup = (e: KeyboardEvent) => {
    // macOS never reports the release of a key let go while Command is down.
    if (e.code.startsWith('Meta')) {
      this.keys.clear()
      this.pressed.clear()
    }
    // One Shift let go with the other still down.
    else if (!e.code.startsWith('Shift') || !e.shiftKey) {
      this.keys.delete(codeOf(e.code))
      this.pressed.delete(codeOf(e.code))
    }
  }
  private mousedown = (e: MouseEvent) => {
    if (!this.active || this.touch || (e.target as Element).closest?.('button')) return
    e.preventDefault()
    if (e.button > 2) this.sides.add(e.button)
    const code = 'Mouse' + e.button
    if (!this.keys.has(code)) {
      this.keys.add(code)
      this.act(actionOf(this.setup, code))
    }
    if (e.button === 0 && this.active && !this.locked) this.lock()
  }
  private mousemove = (e: MouseEvent) => {
    if (this.padded && Math.abs(e.movementX) + Math.abs(e.movementY) > 3) this.usePad(false)
    if (!this.active || this.touch) return
    // Released outside the window.
    buttons.forEach((b, i) => !(e.buttons & (1 << i)) && this.keys.delete(b))
    if (Math.abs(e.movementX) >= 500 || Math.abs(e.movementY) >= 500) return
    this.look(e.movementX, e.movementY * this.upDown, mouseTurn * this.setup.aim)
    if (this.locked) return
    const side = e.clientX < 8 ? -1 : e.clientX > innerWidth - 9 ? 1 : 0
    if (!side || side * e.movementX < 0) this.drift = 0
    else if (e.movementX) this.drift = side * clamp(1 - Math.min(e.clientX, innerWidth - 1 - e.clientX) / 8, 0, 1)
  }

  private down = (e: PointerEvent) => {
    const finger = e.pointerType === 'touch'
    this.usePad(false)
    if (finger !== this.seen && (finger || e.pointerType === 'mouse')) {
      this.seen = finger
      this.detect()
    }
    const t = e.target as Element
    if (!this.active || !this.touch || e.button > 0 || !t.closest || t.closest('button')) return
    e.preventDefault()
    // A touch whose release never came, and whose number is being used again: it is over.
    if (this.fingers.has(e.pointerId)) this.up(e)
    const pad = t.closest<HTMLElement>('[data-pad]') ?? undefined
    let role = (pad?.dataset.pad ?? 'look') as Role
    if (role === 'stick') {
      for (const f of this.fingers.values()) if (f.role === 'stick') role = 'look'
      if (role === 'stick') this.plant(e.clientX, e.clientY)
    } else if (role === 'jump') this.jump = true
    else if (role === 'dash') this.dodge = true
    else if (role === 'heavy') this.lance = true
    else if (role === 'use') this.press()
    else if (role === 'fire') {
      this.shot = true
      this.shotBy = e.pointerId
    }
    if (role !== 'stick') pad?.classList.add('down')
    const f: Finger = {
      role,
      x: e.clientX,
      y: e.clientY,
      pad,
      born: performance.now(),
      x0: e.clientX,
      y0: e.clientY,
      moved: 0,
      pair: false,
    }
    if (role === 'look')
      for (const o of this.fingers.values())
        if (o.role === 'look') {
          o.pair = f.pair = true
          this.tapAt = -1e3
          this.pinch = 0
          const span = Math.hypot(f.x - o.x, f.y - o.y),
            mx = (f.x + o.x) / 2,
            my = (f.y + o.y) / 2
          this.pair = { mode: 0, a: o, b: f, span, mx, my }
          break
        }
    this.fingers.set(e.pointerId, f)
  }
  private drag = (e: PointerEvent) => {
    const f = this.fingers.get(e.pointerId)
    if (!f) return
    const dx = e.clientX - f.x,
      dy = e.clientY - f.y
    f.moved = Math.max(f.moved, Math.hypot(e.clientX - f.x0, e.clientY - f.y0))
    if (f.role === 'stick') this.steer(e.clientX, e.clientY)
    // The thumb holding Fire or Jump keeps aiming.
    else if (f.role === 'look' || f.role === 'fire' || f.role === 'jump') {
      const p = this.pair
      if (p && (p.a === f || p.b === f)) {
        // A phone reports a two-thumb motion one finger at a time. Wait for
        // its mate or the next tick so a wide pan never starts as a pinch.
        if (p.pending === f) this.readPair()
        p.pending = f
      } else if (!f.pair) {
        const rate = touchTurn(innerWidth, innerHeight) * this.setup.aim
        this.look(Math.abs(dx) < 160 ? dx : 0, Math.abs(dy) < 160 ? dy * this.upDown : 0, rate, true)
      }
    }
    f.x = e.clientX
    f.y = e.clientY
  }
  private readPair() {
    const p = this.pair
    if (!p?.pending) return
    p.pending = undefined
    const span = Math.hypot(p.a.x - p.b.x, p.a.y - p.b.y)
    const mx = (p.a.x + p.b.x) / 2,
      my = (p.a.y + p.b.y) / 2
    if (!p.mode) {
      const spread = Math.abs(span - p.span),
        slid = Math.hypot(mx - p.mx, my - p.my)
      if (Math.max(spread, slid) <= pairSlop) return
      p.mode = spread > slid * 1.5 ? 1 : 2
    }
    if (p.mode === 1) {
      this.pinch += (p.span - span) * 0.03
      if (Math.abs(this.pinch) > 0.08) {
        this.zoom(this.pinch)
        this.pinch = 0
      }
    } else this.swirl(mx - p.mx, (my - p.my) * this.upDown, touchTurn(innerWidth, innerHeight) * this.setup.aim)
    p.span = span
    p.mx = mx
    p.my = my
  }
  private up = (e: PointerEvent) => {
    const f = this.fingers.get(e.pointerId)
    if (!f) return
    this.fingers.delete(e.pointerId)
    if (f.role === 'stick') return this.centre()
    // A finger the system took away did not shoot.
    if (f.role === 'fire' && e.type === 'pointercancel' && this.shot && this.shotBy === e.pointerId) this.shot = false
    const now = performance.now()
    if (f.role === 'look') {
      if (this.pair && (this.pair.a === f || this.pair.b === f)) {
        if (e.type === 'pointerup') this.readPair()
        this.pair = undefined
      }
      if (!f.pair && f.moved < tapSlop && now - f.born < tapTime && e.type === 'pointerup') this.tapped(f.x, f.y, now)
      else this.tapAt = -1e3
    }
    for (const other of this.fingers.values()) if (other.pad === f.pad) return
    f.pad?.classList.remove('down')
  }
  // Two quick taps on the open glass: first person, and back.
  private tapped(x: number, y: number, now: number) {
    if (now - this.tapAt < doubleTap && Math.hypot(x - this.tapX, y - this.tapY) < 70) {
      this.tapAt = -1e3
      this.eyes()
    } else {
      this.tapAt = now
      this.tapX = x
      this.tapY = y
    }
  }

  // The stick floats: its base jumps under the thumb, and follows a thumb that travels past the rim.
  private plant(x: number, y: number) {
    const s = this.stick
    if (!s) return
    s.style.transform = ''
    const r = s.getBoundingClientRect()
    this.restX = r.left + r.width / 2
    this.restY = r.top + r.height / 2
    // A thumb planting by a bezel must start at rest. Clamping its origin to
    // fit the ring used to move the runner as soon as that thumb touched down.
    this.ox = x
    this.oy = y
    s.classList.add('down')
    this.steer(x, y)
  }
  private steer(x: number, y: number) {
    let dx = x - this.ox,
      dy = y - this.oy,
      d = Math.hypot(dx, dy)
    const far = reach * 1.9
    if (d > far) {
      this.ox += (dx / d) * (d - far)
      this.oy += (dy / d) * (d - far)
      dx *= far / d
      dy *= far / d
      d = far
    }
    const push = clamp((d / reach - 0.14) / 0.86, 0, 1)
    this.sx = d ? (dx / d) * push : 0
    this.sy = d ? (-dy / d) * push : 0
    this.run = d > reach * (this.run ? 1.15 : 1.5)
    const s = this.stick,
      k = d ? Math.min(d, reach * (this.run ? 1.32 : 1)) / d : 0
    if (!s) return
    s.classList.toggle('run', this.run)
    s.style.transform = `translate(${this.ox - this.restX}px,${this.oy - this.restY}px)`
    if (this.knob) this.knob.style.transform = `translate(${dx * k}px,${dy * k}px)`
  }
  private centre() {
    this.sx = this.sy = 0
    this.run = false
    if (this.stick) {
      this.stick.classList.remove('down', 'run')
      this.stick.style.transform = ''
    }
    if (this.knob) this.knob.style.transform = ''
  }
}
