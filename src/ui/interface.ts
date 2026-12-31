import { Area, Bot, Up } from '../game/ids'
import type { Camera } from 'three'
import {
  type Action,
  actionOf,
  actions,
  aimLeast,
  aimMost,
  allowed,
  bind,
  codeOf,
  every,
  keyFor,
  nameOf,
  plainSetup,
  type Setup,
} from '../input/binds'
import { blowShown, charged, gunJammed, marks, seized } from '../game/feedback'
import { shrink } from './fit'
import { abreast, flock } from './flock'
import type { Motion } from '../render/follow'
import { bots, family, rarity, roles, standing } from '../game/catalog'
import { colours, type Crosshair, type Part, plainCrosshair, shapes, sizes } from './crosshair'
import { lampOf } from '../drones/crew'
import { icon, icons } from './glyphs'
import { offer } from '../game/offer'
import { distance, V, arc, bearing, clamp, max, min, sin, smooth } from '../game/math'
import { portrait } from './shopPreview'
import { bubble, canRaise, parts } from '../game/levels'
import { carried, carrying, lanceWait } from '../game/scavenger'
import type { Lesson, Step } from '../game/lesson'
import { places } from '../game/market'
import { alarmStatus, PACKS, post, underway } from '../game/alarm'
import { clock, type Results, route } from '../game/record'
import { advice } from '../game/showdown'
import { toward } from './focus'
import { type Make, padKey, padName, SMART, START } from '../input/pad'
import { type Order, sent, sighted, suggested } from '../game/orders'
import { named } from '../game/strains'
import { enraged, type Enemy, guardNames, type Run, warning } from '../game/session'
import { type Box, layout } from '../input/touchLayout'

// What each place is, or what it asks, as it is entered: the first says how every area is won, and no line comes twice.
const arrivals = [
  '',
  'Destroy its guardian to open the way on',
  'Broken drones lie all over. Mend what you can.',
  'Follow the lit cable to the living racks',
  'The machines are made here',
  'Destroy the power core',
]

// 'shop': between areas, the shop is open over the drawn veil, and the run waits. 'bay': the drones' own screen is open
// over the stopped game, and closing it goes straight back to playing.
export type Mode = 'loading' | 'start' | 'play' | 'pause' | 'death' | 'end' | 'shop' | 'bay'

// Flat, hard-cornered marks on a 16 unit grid, cut slightly off true.
const glyph = {
  vitality: 'M1 5.2 4.1 2 8 4.7 11.9 2 15 5.2v3L8 15 1 8.2z',
  atlas: 'M1 3l4-2 6 2 4-2v12l-4 2-6-2-4 2zM5 2.8v8.6l1.4.5V3.3zm5.9 1.9v8.6l1.4-.7V4.1z',
  route: 'M2 4h7V1l6 7-6 7v-3H2l4-4z',
  timer:
    'M6 0h4v2H6zM1 9a7 7 0 1 1 14 0 7 7 0 0 1-14 0zm2 0a5 5 0 1 0 10 0A5 5 0 0 0 3 9zm4-4h1.7v3.3l2.5 1.8-.9 1.3L7 9.2z',
  scrap: 'M2.2 6.1 6.4 1.8l5.3 1.1 2.4 4.2-1.9 6-6.1 1.2L1.8 10.2zM6.6 6.2l-.5 3.2 3.2 1 1.1-3.3z',
  cell: 'M5.4 1.2h5.2v1.9h2.1v11.6H3.3V3.1h2.1zM8.9 5.4 5.9 9.3h2l-.8 3 3.1-4.1H8.2z',
  swarm:
    'M1 3.6h5.2v1.5H1zM9.8 3.6H15v1.5H9.8zM3 5.1h1.4l2 2.3-.8.8zM13 5.1h-1.4l-2 2.3.8.8zM8 5.2l3.8 3.8L8 12.8 4.2 9zM8 8 7 9l1 1 1-1z',
  run: 'M5 3h2.8L12 8l-4.2 5H5l4.2-5z',
  dash: 'M2 3h2.6l4.2 5-4.2 5H2l4.2-5zM8 3h2.6l4.2 5-4.2 5H8l4.2-5z',
  jump: 'M3 8.6V6l5-4.2L13 6v2.6L8 4.4zM3 14.2v-2.6l5-4.2 5 4.2v2.6L8 10z',
  use: 'M2.5 2.2h4v1.9H4.4v7.8h2.1v1.9h-4zM13.5 2.2h-4v1.9h2.1v7.8H9.5v1.9h4zM6.9 6.9h2.2v2.2H6.9z',
  heavy: 'M1 6.6h7.2V4.2L15 8l-6.8 3.8V9.4H1zM1 3h4.6v1.6H1zM1 11.4h4.6V13H1z',
  fire: 'M7.1 1h1.8v3.6H7.1zM7.1 11.4h1.8V15H7.1zM1 7.1h3.6v1.8H1zM11.4 7.1H15v1.8h-3.6zM8 5.8 10.2 8 8 10.2 5.8 8z',
  hold: 'M3 1h1.9v14H3zM5.6 1.8 13.6 4.6 5.6 8.2z',
  back: 'M6.4 2.2v3.1h2.9a4.4 4.4 0 0 1 0 8.8H4v-2h5.2a2.4 2.4 0 0 0 0-4.8H6.4v3.1L1.2 6.3z',
  pause: 'M4 3h2.8v10H4zM9.2 3H12v10H9.2z',
}
export const mark = (name: keyof typeof glyph) =>
  `<svg class="${name}" viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="${glyph[name]}"/></svg>`
const rim =
  '<svg class="rim" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 2.6C48 1.9 61 14.4 61.4 31.4 61.8 48 49.6 61.2 33 61.6 15.6 62 2.8 49.8 2.4 33 2 16 15 3.2 32 2.6z"/><path d="M30 3.8C47 2 60 13 60.2 30 60.6 47.4 50 59.6 34 60.2 17 60.8 4 50.6 3.6 34 3.2 17.4 14 5.4 30 3.8z"/></svg>'
const pad = (name: 'fire' | 'jump' | 'dash' | 'heavy' | 'use', extra = '') =>
  `<div class="pad ${name}" data-pad="${name}">${rim}${extra}${mark(name)}</div>`
const fill = '<i class="wait"></i>'
// The stroke through a pad whose gun is jammed.
const seize = '<i class="seize"></i>'
const gauge = (name: string, d: string) =>
  `<g class="${name}"><path class="track" d="${d}"/><path class="level" pathLength="100" d="${d}"/></g>`
/** A control as it looks under the hand: a mouse with its button lit, or a key. */
const cap = (a: Action, name: string) => {
  const side = name === 'Left button' ? 'left' : name === 'Right button' ? 'right' : ''
  return side
    ? `<span class="mouse" data-do="${a}" role="img" aria-label="${name}"><svg viewBox="0 0 48 66"><path class="body" d="M24 3C10 3 4 12 4 25v18c0 12 8 20 20 20s20-8 20-20V25C44 12 38 3 24 3Z"/><path class="press" d="${side === 'left' ? 'M22 5C11 6 6 13 6 25v4h16Z' : 'M26 5c11 1 16 8 16 20v4H26Z'}"/><path class="seam" d="M5 30h38M24 4v26"/><path class="wheel" d="M24 12v9"/></svg></span>`
    : `<kbd data-do="${a}"${name.length > 2 ? ' class="long"' : ''}>${name}</kbd>`
}
const rows = (list: [string, string][]) => list.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')

// The orders the drones take, their keys and their marks.
const orders = [
  ['attack', 'fire', 'Attack'],
  ['hold', 'hold', 'Guard'],
  ['follow', 'back', 'Follow'],
] as const
const markup = `
<div class="edge sore"></div><div class="edge cold"></div><div class="edge fall"></div>
<div class="hud">
  <div class="way"><div class="tape"><i></i></div><b class="goal"></b><b class="seek"></b><b class="bell"></b><b class="pin"></b><span class="pin-range"></span></div>
  <div class="brow">
    <div class="guard"><div class="guard-title"><span></span><b></b><em></em></div><div class="bar"><i class="lag"></i><i class="fill"></i></div><i class="tell"></i></div>
    <p class="siege" role="status"><b></b><span></span></p>
    <div class="prize" role="status"><span class="prize-icon"></span><b></b><em class="tier"></em><p></p><div><span class="slot">+1 slot</span><span class="scrap">${mark('scrap')}<i></i></span><span class="cell">${mark('cell')}<i></i></span></div></div>
    <div class="lesson" role="status">
      <div class="lesson-keys"></div>
      <div class="lesson-say"><b></b><i aria-hidden="true"></i></div>
      <p class="lesson-lore"></p>
    </div>
  </div>
  <svg class="reticle" viewBox="-60 -60 120 120" aria-hidden="true">
    ${gauge('heat', 'M22.3 20.1A30 30 0 0 0 22.3-20.1')}${gauge('lift', 'M-22.3 20.1A30 30 0 0 1-22.3-20.1')}
    <g class="ticks"><path fill-rule="evenodd"/></g>
    <g class="charge"><circle class="track" r="24"/><path class="level" pathLength="100" d="M0 24A24 24 0 0 1 0-24"/><path class="level" pathLength="100" d="M0 24A24 24 0 0 0 0-24"/></g>
    <path class="seized" d="${seized}"/>
    <path class="strike" data-mark="hit" d="${marks.hit}"/>
  </svg>
  <div class="guide" aria-hidden="true"><svg viewBox="0 0 40 34"><path d="M20 32 3 8l11 2 1-9h10l1 9 11-2z"/></svg></div>
  <div class="herald" role="status"><b></b><p></p></div>
  <div class="foe"><div class="bar"><i class="fill"></i></div><span></span></div>
  <div class="from"><i></i></div>
  <div class="aim-for"><div class="where"><strong></strong>${mark('atlas')}</div><b></b><span></span><em></em></div>
  <div class="vital">
    <div class="bar shield"><i class="fill"></i></div>
    <div class="bar health"><i class="lag"></i><i class="fill"></i><div class="life-value">${mark('vitality')}<b></b><small></small><strong></strong></div></div>
    <div class="bar sprint"><i class="fill"></i></div>
  </div>
  <div class="acts">
    <span class="act dodge">${mark('dash')}<i></i><em></em></span>
    <span class="act lance">${mark('heavy')}<i></i><b class="held"></b><em></em></span>
  </div>
  <div class="side-left">
    <div class="store">
      <span>${mark('scrap')}<b class="scraps"></b></span>
      <span>${mark('cell')}<b class="cells"></b></span>
      <span class="fleet">${mark('swarm')}<b class="drones"></b><i></i><em>Full</em></span>
    </div>
    <div class="wing"></div>
    <div class="orders"><span data-order="attack">${mark('fire')}Attacking</span><span data-order="hold">${mark('hold')}Guarding a spot</span></div>
  </div>
  <div class="calls">
    <p class="states"><span>Chilled</span><span>Drones jammed</span><span>Caught: dash to break free</span><span>Overheated</span><span>The way is shut until it is dead</span><span class="steady"><i class="k">Release keys to move</i><i class="t">Lift thumb to move</i></span><span class="gun-jam">Gun jammed</span></p>
    <p class="note"></p>
    <p class="prompt"><kbd data-key="use"></kbd>${mark('use')}<span class="what"></span><span class="tier"></span><span class="cost"><b></b>${mark('scrap')}${mark('cell')}</span><span class="why"></span></p>
  </div>
</div>
<div class="pads">
  <div class="zone" data-pad="stick"><div class="stick"><i class="ring">${rim}</i>${rim}<i class="knob"></i></div></div>
  ${pad('fire', fill + seize)}${pad('jump', fill)}${pad('dash', fill)}${pad('heavy', fill + seize)}${pad('use', '<b class="verb"></b>')}
</div>
<i class="inset"></i>
<button class="halt" type="button" aria-label="Pause">${mark('pause')}</button>
<button class="bay-pad" type="button" aria-label="Choose drones">${mark('swarm')}</button>
<button class="order-pad" type="button" aria-label="Order the drones">${orders.map(([, icon]) => mark(icon)).join('')}</button>
<div class="veil"></div>
<div class="menu-art"></div>
<div class="shade"></div>
<div class="panel">
  <h1 class="title"><span>The Final</span> <span>Swarm</span></h1>
  <p class="state">Paused</p>
  <div class="pause-route"><strong></strong><span>${mark('timer')}<b></b></span><em></em></div>
  <p class="epilogue">The core is destroyed, and the company died with it. Out on the moor the machines stop in the rain. Grass grows after many years.</p>
  <div class="record">
    <dl><div class="r-far"><dt>Reached</dt><dd class="r-area"></dd></div><div class="r-way" aria-hidden="true">${route.map(() => '<i></i>').join('')}</div><div><dt>Time</dt><dd class="r-time"></dd></div><div><dt>Enemies destroyed</dt><dd class="r-kills"></dd></div><div class="r-foe"><dt>Killed by</dt><dd class="r-by"></dd></div><div class="r-close"><dt></dt><dd class="r-left"></dd></div></dl>
    <div class="flew"></div>
    <p class="best"></p>
  </div>
  <h2 class="sub keys">Controls</h2>
  <h2 class="sub sets">Settings</h2>
  <div class="menu">
    <button class="go" type="button"><b>New game</b><i></i>${mark('route')}</button>
    <button class="field-open" type="button">Field map<kbd data-key="map"></kbd></button>
    <button class="photo-open" type="button">Photo mode<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M3 6h4l2-3h6l2 3h4q2 0 2 2v11q0 2-2 2H3q-2 0-2-2V8q0-2 2-2Zm9 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 1 0 0-11Zm0 2a3.5 3.5 0 1 1 0 7 3.5 3.5 0 1 1 0-7Z"/></svg></button>
    <button class="teach" type="button" aria-pressed="true">Tutorial<i>On</i></button>
    <button class="help" type="button" aria-expanded="false">Controls</button>
    <label class="slide">Sound<input type="range" class="loud" min="0" max="1" step="0.05"><output></output></label>
    <svg class="sample" viewBox="-24 -24 48 48" aria-hidden="true"><path fill-rule="evenodd"/></svg>
    <button class="opt" type="button" data-cross="shape">Crosshair<i></i></button>
    <button class="opt" type="button" data-cross="colour">Crosshair colour<i></i></button>
    <button class="opt" type="button" data-cross="size">Crosshair size<i></i></button>
    <button class="look opt" type="button">Your drones<i class="look-name">See-through</i><kbd data-key="look"></kbd></button>
    <button class="motion opt" type="button">Camera motion<i>Full</i></button>
    <button class="set" type="button" aria-expanded="false">Settings</button>
    <button class="hide-ui" type="button">Hide menu<kbd data-key="hide"></kbd></button>
    <button class="again" type="button">Start over</button>
    <button class="home" type="button">Main menu</button>
  </div>
  <div class="binds">
    <div class="bind-rows" role="group" aria-label="Keys" style="--rows:${Math.ceil((every.length + 1) / 2)}">${every
      .map((a) => {
        const spot = (n: number) => `<button type="button" data-bind="${a}" data-place="${n}"></button>`
        return `<div class="bind"><span>${actions[a][0]}</span>${spot(0)}${spot(1)}</div>`
      })
      .join('')}<div class="bind fixed"><span>Zoom</span><i>Wheel</i><span>Pause</span><i>Esc</i></div></div>
  </div>
  <dl class="taps">${rows([
    ['Stick', 'Move, and past the ring to sprint'],
    ['Drag', 'Aim'],
    ['Pinch', 'Zoom, and slide two fingers to look round'],
    ['Tap twice', 'First person'],
    [mark('fire'), 'Fire, and drag to aim'],
    [mark('jump'), 'Jump, and hold to fly with a Lift drone'],
    [mark('dash'), 'Dash'],
    [mark('heavy'), 'Heavy shot'],
    [mark('use'), 'Take, buy, hack, repair'],
    [mark('hold'), 'Order drones: attack, guard, follow'],
    [mark('swarm'), 'Choose drones'],
    ['Pause', 'Field map and upgrades'],
  ])}</dl>
  <dl class="sticks"></dl>
  <div class="aiming">
    <label>Aim speed<input type="range" class="aim" min="${aimLeast}" max="${aimMost}" step="0.05"><output></output></label>
    <button type="button" class="flip" aria-pressed="false">Invert up and down<i></i></button>
    <button type="button" class="lefty" aria-pressed="false">Move with<i></i></button>
    <button type="button" class="reset-keys">Reset all</button>
  </div>
</div>
<button class="restore-ui" type="button" aria-label="Show pause controls"></button>
<div class="cut"></div>`

const q = (x: number, steps = 100) => Math.round(x * steps) / steps
const tapeTurn = 168 / Math.PI // pixels per radian: a tick every 60 degrees, 56px apart
const tapeSpan = 0.92

// A browser makes a click only of a finger that is alone on the screen, and in play a thumb is nearly always down on
// the stick. These buttons answer the finger itself, and the click that would follow is called off.
function tap(el: HTMLElement, act: () => void) {
  el.addEventListener('click', act)
  el.addEventListener(
    'touchend',
    (e) => {
      if (!e.cancelable) return
      e.preventDefault()
      const { clientX: x, clientY: y } = e.changedTouches[0],
        r = el.getBoundingClientRect()
      if (x > r.left - 12 && x < r.right + 12 && y > r.top - 12 && y < r.bottom + 12) act()
    },
    { passive: false },
  )
}

export class Interface {
  private root = document.createElement('div')
  private page = document.documentElement
  private was: Record<string, string | number | boolean> = {}
  private mode: Mode = 'loading'
  private clock = 0
  private fade = 0
  private lag = 1
  private guardLag = 1
  // How long the guardian's present reeling began with: 1.2 to 3 seconds, by what left it so.
  private reeling = 0
  private lastShield = 0
  private goal = new V()
  private goalAge = 0
  private lead?: V
  private aimed?: Enemy
  private foe?: Enemy
  private foeHold = 0
  private armed = 0
  private noteLeft = 0
  private veil: HTMLElement
  private go: HTMLButtonElement
  private at = <T extends Element = HTMLElement>(s: string) => this.root.querySelector<T>(s)!
  private e: Record<string, HTMLElement>
  private states: HTMLElement[]

  constructor(
    primary: () => void,
    pause: () => void,
    // What the buttons do: the touch pad that opens the drones' screen, how the drones are drawn, their orders and so on.
    private more: {
      drones: () => void
      map: () => void
      photo: () => void
      look: () => void
      motion: () => void
      order: () => void
      loud: (v: number) => void
      teach: () => void
      again: () => void
      home: () => void
      cross: (part: Part) => void
      controls: (s: Setup) => void
    } = {
      drones() {},
      map() {},
      photo() {},
      look() {},
      motion() {},
      order() {},
      teach() {},
      again() {},
      home() {},
      loud() {},
      cross() {},
      controls() {},
    },
  ) {
    const r = this.root
    r.className = 'ui'
    r.innerHTML = markup
    document.body.append(r)
    this.veil = this.at('.veil')
    this.go = this.at<HTMLButtonElement>('.go')
    this.go.addEventListener('click', () => primary())
    // Space held since before a death would press it on being let go.
    this.go.addEventListener('keydown', (e) => e.repeat && e.preventDefault())
    tap(this.at('.halt'), () => pause())
    this.at('.teach').addEventListener('click', () => more.teach())
    const again = this.at<HTMLButtonElement>('.again')
    // Ends the run, so it asks once more.
    let asked = 0
    again.addEventListener('click', () => {
      if (again.classList.contains('sure')) {
        // The second half of a double click comes before the question can be read.
        if (performance.now() - asked < 700) return
        again.classList.remove('sure')
        return more.again()
      }
      again.classList.add('sure')
      again.textContent = 'Lose this run?'
      asked = performance.now()
    })
    again.addEventListener('blur', () => this.calm())
    // Enter held down presses a button over and over, which is not a second thought.
    again.addEventListener('keydown', (e) => e.repeat && e.preventDefault())
    this.at('.home').addEventListener('click', () => !this.go.disabled && more.home())
    this.at('.look').addEventListener('click', () => more.look())
    this.at('.motion').addEventListener('click', () => more.motion())
    this.at('.field-open').addEventListener('click', () => more.map())
    this.at('.photo-open').addEventListener('click', () => more.photo())
    tap(this.at('.bay-pad'), () => more.drones())
    tap(this.at('.order-pad'), () => more.order())
    const help = this.at<HTMLButtonElement>('.help')
    const restore = this.at<HTMLButtonElement>('.restore-ui')
    const hide = (hidden: boolean) => this.hide(hidden)
    this.at('.hide-ui').addEventListener('click', () => hide(true))
    restore.addEventListener('click', () => hide(false))
    // Controls and Settings each take the menu's place, and their own button is the way back.
    const page = (b: HTMLButtonElement, name: string, label: string) =>
      b.addEventListener('click', () => {
        const open = this.root.classList.toggle(name)
        b.setAttribute('aria-expanded', String(open))
        b.textContent = open ? 'Back' : label
        this.fit()
      })
    const set = this.at<HTMLButtonElement>('.set')
    page(help, 'instructions', 'Controls')
    page(set, 'settings', 'Settings')
    /** Closes whichever is open. */
    const back = () => {
      const open = [help, set].find((b) => b.getAttribute('aria-expanded') === 'true')
      open?.click()
      return !!open
    }
    for (const b of r.querySelectorAll<HTMLElement>('[data-cross]'))
      b.addEventListener('click', () => more.cross(b.dataset.cross as Part))
    this.edits()
    // The keys drawn in the tutorial go down with the ones under the hand.
    const press = (code: string, down: boolean) => {
      const a = this.showing && actionOf(this.setup, codeOf(code))
      if (a) this.e.lessonKeys.querySelector(`[data-do="${a}"]`)?.classList.toggle('down', down)
    }
    window.addEventListener('keydown', (e) => press(e.code, true), true)
    window.addEventListener('keyup', (e) => press(e.code, false), true)
    window.addEventListener('mousedown', (e) => press('Mouse' + e.button, true), true)
    window.addEventListener('mouseup', (e) => press('Mouse' + e.button, false), true)
    // A tap on a clean frame only reveals the menu, never fires the gun.
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.metaKey || e.altKey || e.ctrlKey) return
      if (e.code === 'Escape' && this.mode === 'start') {
        if (back()) e.preventDefault()
      } else if (e.code === 'Escape' && this.mode === 'pause') {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (this.root.classList.contains('clean')) hide(false)
        else if (!back() && !this.go.disabled) primary()
      }
    })
    // The arrows, and a controller, go from button to button.
    window.addEventListener('keydown', (e) => {
      if (!e.code.startsWith('Arrow') || this.asking || !['start', 'pause', 'death', 'end'].includes(this.mode)) return
      const here = document.activeElement
      if (here instanceof HTMLInputElement && /Left|Right/.test(e.code)) {
        // The aim speed. A real key moves it by itself.
        if (e.isTrusted) return
        here.value = '' + (+here.value + (e.code === 'ArrowRight' ? 0.1 : -0.1))
        here.dispatchEvent(new Event('input'))
        return
      }
      const all = [...this.root.querySelectorAll<HTMLButtonElement>('.panel button, .panel input, .restore-ui')].filter(
        (b) =>
          !b.disabled &&
          b.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) !== false &&
          b.getClientRects().length > 0,
      )
      e.preventDefault()
      toward(all, here, e.code)?.focus()
    })
    window.addEventListener('resize', () => this.fit())
    this.states = [...r.querySelectorAll<HTMLElement>('.states span')]
    const e: Record<string, HTMLElement> = {}
    for (const [key, s] of Object.entries({
      sore: '.sore',
      cold: '.cold',
      fall: '.fall',
      tape: '.tape i',
      goal: '.goal',
      seek: '.seek',
      bell: '.bell',
      pin: '.pin',
      range: '.pin-range',
      guard: '.guard',
      siege: '.siege',
      pack: '.siege b',
      left: '.siege span',
      herald: '.herald',
      guardName: '.guard span',
      guardLife: '.guard-title b',
      guardState: '.guard-title em',
      guardFill: '.guard .fill',
      guardLag: '.guard .lag',
      tell: '.tell',
      reticle: '.reticle',
      heat: '.heat',
      heatLevel: '.heat .level',
      lift: '.lift',
      liftLevel: '.lift .level',
      ticks: '.ticks',
      strike: '.strike',
      charge: '.charge',
      foe: '.foe',
      foeFill: '.foe .fill',
      foeName: '.foe span',
      lesson: '.lesson',
      lessonBar: '.lesson-say i',
      guide: '.guide',
      lessonTitle: '.lesson b',
      lessonKeys: '.lesson-keys',
      lessonLore: '.lesson-lore',
      from: '.from',
      vital: '.vital',
      shield: '.shield',
      shieldFill: '.shield .fill',
      health: '.health .fill',
      healthLag: '.health .lag',
      hp: '.health b',
      hpFull: '.health small',
      armour: '.health strong',
      sprint: '.sprint',
      sprintFill: '.sprint .fill',
      dodge: '.dodge',
      dashTime: '.dodge em',
      lance: '.lance',
      shotTime: '.lance em',
      held: '.held',
      scraps: '.scraps',
      cells: '.cells',
      fleet: '.fleet',
      drones: '.drones',
      cap: '.fleet i',
      wing: '.wing',
      aimFor: '.aim-for',
      aimForWhat: '.aim-for b',
      aimForMore: '.aim-for span',
      aimForPlace: '.aim-for .where strong',
      aimForPin: '.aim-for em',
      note: '.note',
      prize: '.prize',
      prompt: '.prompt',
      what: '.prompt .what',
      tier: '.prompt .tier',
      why: '.prompt .why',
      cost: '.cost',
      price: '.cost b',
      store: '.store',
      scrapStore: '.store span:nth-child(1)',
      cellStore: '.store span:nth-child(2)',
      firePad: '.pad.fire',
      jumpPad: '.pad.jump',
      dashPad: '.pad.dash',
      heavyPad: '.pad.heavy',
      usePad: '.pad.use',
      verb: '.verb',
      way: '.way',
      guardBar: '.guard',
      halt: '.halt',
      bayPad: '.bay-pad',
      orders: '.orders',
      orderPad: '.order-pad',
      zone: '.zone',
      stick: '.stick',
      inset: '.inset',
    }))
      e[key] = this.at(s)
    this.e = e
    this.setCrosshair(plainCrosshair)
    this.setControls(plainSetup())
    this.show('loading')
  }

  /** Clears the pause screen away for a look at the picture, or brings it back. */
  hide(hidden = !this.root.classList.contains('clean')) {
    this.root.classList.toggle('clean', hidden)
    const to = hidden ? this.at('.restore-ui') : this.go
    to.focus({ preventScroll: true })
  }

  private setup = plainSetup()
  // The place on the list of controls that is waiting for a key.
  private asking?: HTMLButtonElement
  /** Shows the controls as they are now: on their list, on the screen in play and in the tutorial. */
  setControls(s: Setup) {
    this.setup = s
    this.asking = undefined
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-bind]')) {
      const a = b.dataset.bind as Action,
        code = s.keys[a][+b.dataset.place!]
      b.classList.remove('asking')
      b.classList.toggle('none', !code)
      b.textContent = code ? nameOf(code) : '–'
      b.setAttribute('aria-label', `${actions[a][0]}: ${code ? nameOf(code) : 'no key'}`)
    }
    // In play there is room for the arrow alone.
    for (const k of this.root.querySelectorAll<HTMLElement>('[data-key]'))
      k.textContent = this.named(k.dataset.key as Action)
        .replace('D-pad ', '')
        .replace(' button', ' click')
    const aim = this.at<HTMLInputElement>('.aim')
    aim.value = '' + s.aim
    this.at('.aiming output').textContent = +s.aim.toFixed(2) + '×'
    const turn = (name: string, on: boolean, text: string) => {
      this.at(name).setAttribute('aria-pressed', '' + on)
      this.at(name + ' i').textContent = text
    }
    turn('.flip', s.flip, s.flip ? 'On' : 'Off')
    turn('.lefty', s.lefty, s.lefty ? 'Right thumb' : 'Left thumb')
    // Written again with the new keys, and the pads put on their side.
    delete this.was.lesson
    delete this.was.size
  }
  // The controller in the player's hands, if that is what they are using, and what its buttons are called.
  private make?: Make
  private named = (a: Action) => (this.make ? padKey(this.make, a) : keyFor(this.setup, a))
  setPad(make?: Make) {
    this.make = make
    this.at('.steady .k').textContent = make ? 'Let go of the stick to move' : 'Release keys to move'
    if (make) {
      const n = (b: number) => padName(make, b),
        k = (a: Action) => padKey(make, a)
      this.at('.sticks').innerHTML = rows([
        ['Left stick', 'Move'],
        ['Right stick', 'Aim'],
        [k('fire'), 'Fire'],
        [k('heavy'), 'Heavy shot'],
        [k('jump'), 'Jump, hold to fly'],
        [`${n(1)} or ${n(5)}`, 'Dash'],
        [k('use'), 'Take, buy, hack'],
        [`${n(10)}, pressed`, 'Sprint'],
        [`${n(11)}, pressed`, 'First person'],
        [k('drones'), 'Drones screen'],
        [k('map'), 'Field map and upgrades'],
        [n(SMART), 'Order drones: attack or guard what you aim at, or call them back'],
        [`${k('attack')} ${k('hold').slice(-1)} ${k('follow').slice(-1)}`, 'Drones attack, guard, follow'],
        [n(START), 'Pause'],
      ])
    }
    this.setControls(this.setup)
    this.fit()
  }
  // The list of controls: press a place, then the key or mouse button it should have. Escape leaves it as it was,
  // Backspace empties it.
  private edits() {
    const change = (s: Setup) => {
      this.setControls(s)
      this.more.controls(s)
    }
    const drop = () => this.asking && this.setControls(this.setup)
    // What follows the press that was taken: the key coming up, the click, the right button's menu.
    let swallow = 0
    const take = (e: Event, code: string) => {
      const b = this.asking!
      e.preventDefault()
      e.stopImmediatePropagation()
      swallow = performance.now() + 700
      if (code === 'Escape') return void drop()
      const empty = code === 'Backspace' || code === 'Delete'
      if (!empty && !allowed(code)) return
      change(bind(this.setup, b.dataset.bind as Action, +b.dataset.place!, empty ? undefined : code))
    }
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.asking) return
        if (e.repeat) {
          e.preventDefault()
          e.stopImmediatePropagation()
        } else take(e, codeOf(e.code))
      },
      true,
    )
    window.addEventListener(
      'mousedown',
      (e) => {
        if (!this.asking) return
        const other = (e.target as Element).closest?.('button,input')
        // Another button on the list, or the way back: the press was for that.
        if (other && other !== this.asking) drop()
        else take(e, 'Mouse' + e.button)
      },
      true,
    )
    for (const type of ['keyup', 'click', 'auxclick', 'mouseup'])
      window.addEventListener(
        type,
        (e) => {
          if (performance.now() > swallow) return
          e.preventDefault()
          e.stopImmediatePropagation()
          if (type !== 'mouseup') swallow = 0
        },
        true,
      )
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-bind]'))
      b.addEventListener('click', () => {
        drop()
        this.asking = b
        b.classList.add('asking')
        b.textContent = 'Press a key'
      })
    this.at<HTMLInputElement>('.aim').addEventListener('input', (e) =>
      change({ ...this.setup, aim: +(e.target as HTMLInputElement).value }),
    )
    this.at<HTMLInputElement>('.loud').addEventListener('input', (e) =>
      this.more.loud(+(e.target as HTMLInputElement).value),
    )
    this.at('.flip').addEventListener('click', () => change({ ...this.setup, flip: !this.setup.flip }))
    this.at('.lefty').addEventListener('click', () => change({ ...this.setup, lefty: !this.setup.lefty }))
    this.at('.reset-keys').addEventListener('click', () => change(plainSetup()))
  }

  // The title, the pause bar with its list of controls, and the end all stay whole on any screen.
  private fit() {
    const panel = this.at('.panel')
    shrink(panel, () => {
      const r = panel.getBoundingClientRect()
      if (panel.scrollWidth > panel.clientWidth + 1) return false
      return r.top >= 6 && r.left >= 6 && r.bottom <= innerHeight - 6 && r.right <= innerWidth - 6
    })
  }

  // Where the run that the main menu can go back to was left, if there is one: it offers Continue, and New game beside it.
  private kept = ''
  /** The run just over, under what happened: how far it got, what it came to, what ended it and what flew with it. */
  setResults(r: Results) {
    this.at('.r-area').textContent = `${route[r.area]}, ${r.area + 1} of ${route.length}`
    this.at('.r-time').textContent = r.time
    this.at('.r-kills').textContent = '' + r.kills
    this.at('.r-by').textContent = r.by
    this.at('.r-foe').hidden = !r.by
    this.at('.r-close').hidden = !r.left
    this.at('.r-close dt').textContent = `${guardNames[r.area]}’s health left`
    this.at('.r-left').textContent = `${r.left}%`
    this.at('.r-way')
      .querySelectorAll('i')
      .forEach((el, i) => (el.className = i < r.area ? 'past' : i === r.area ? 'here' : ''))
    this.at('.flew').innerHTML = r.drones
      .slice(0, 12)
      .map((n) => (portrait(n) ? `<img src="${portrait(n)}" alt="${bots[n]}">` : ''))
      .join('')
    this.at('.best').textContent = r.best
  }
  setKept(place = '') {
    this.kept = place
    this.page.classList.toggle('kept', !!place)
  }

  /** From one picture to another: dark at once, then the new one fades in. */
  cut() {
    this.at('.cut').animate?.([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], {
      duration: 1100,
      easing: 'ease-out',
    })
  }

  paused(g: Run) {
    this.at('.pause-route strong').textContent = route[g.area]
    this.at('.pause-route b').textContent = clock(g.t)
    const left = g.respite
    this.at('.pause-route em').textContent = left === undefined ? '' : `The machines get stronger in ${clock(left)}`
  }

  setMotion(motion: Motion) {
    this.at('.motion i').textContent = motion
    this.page.classList.toggle('steady-camera', motion === 'Steady')
  }

  show(mode: Mode) {
    this.mode = mode
    if (this.asking) this.setControls(this.setup)
    this.root.classList.remove('clean', 'instructions', 'settings')
    const help = this.at('.help')
    help.setAttribute('aria-expanded', 'false')
    help.textContent = 'Controls'
    this.at('.set').setAttribute('aria-expanded', 'false')
    this.at('.set').textContent = 'Settings'
    this.calm()
    this.page.dataset.mode = mode
    this.at('.state').textContent = mode === 'death' ? 'You died' : 'Paused'
    this.at('.go b').textContent =
      mode === 'pause' || (mode === 'start' && this.kept) ? 'Continue' : mode === 'start' ? 'New game' : 'Begin again'
    // Where the run it goes back to was left.
    this.at('.go i').textContent = mode === 'start' ? this.kept : ''
    this.fit()
    // A key or thumb still down from the fight must not restart the run: the button
    // takes presses only once it has faded in.
    clearTimeout(this.armed)
    this.go.blur()
    this.go.disabled = true
    if (mode === 'play' || mode === 'loading' || mode === 'shop' || mode === 'bay') return
    this.armed = window.setTimeout(
      () => {
        this.go.disabled = false
        if (!this.page.classList.contains('touch') && !this.root.classList.contains('clean'))
          this.go.focus({ preventScroll: true })
      },
      mode === 'end' ? 3400 : mode === 'death' ? 700 : 0,
    )
  }

  // "Start over" goes back to asking nothing.
  private calm() {
    const b = this.at('.again')
    b.classList.remove('sure')
    b.textContent = this.mode === 'start' ? 'New game' : 'Start over'
  }

  /** Draws the chosen crosshair, in play and beside its settings. */
  setCrosshair(c: Crosshair) {
    for (const s of ['.ticks path', '.sample path']) this.at<SVGPathElement>(s).setAttribute('d', shapes[c.shape])
    this.root.style.setProperty('--cross', colours[c.colour])
    this.root.style.setProperty('--cross-size', '' + sizes[c.size])
    for (const part of Object.keys(c) as Part[]) this.at(`[data-cross='${part}'] i`).textContent = c[part]
  }

  /** How loud the game is, 0 to 1. */
  setLoud(v: number) {
    this.at<HTMLInputElement>('.loud').value = '' + v
    this.at('.slide output').textContent = v ? Math.round(v * 100) + '%' : 'Off'
  }

  /** Whether the village teaches, on the start screen's button. */
  setTeach(on: boolean) {
    const b = this.at('.teach')
    b.setAttribute('aria-pressed', String(on))
    b.querySelector('i')!.textContent = on ? 'On' : 'Off'
  }

  /** The tutorial's prompt: the keys, drawn as they are and going down as they are pressed, a few words, and an arrow
   * over what it is about. Nothing takes it away but doing it. */
  private showing?: Step
  // When the step on show was done: it stays a moment with a tick before the next takes its place.
  private doneAt = 0
  private over = new V()
  // Where the words end: the arrow keeps below them.
  private below = 0
  teach(g: Run, l?: Lesson, to?: V, camera?: Camera) {
    this.lead = to
    const e = this.e
    let step = l?.step
    if (this.showing && step && step !== this.showing) {
      this.doneAt ||= performance.now()
      if (performance.now() - this.doneAt < 800) step = this.showing
    }
    const done = step === this.showing && this.doneAt > 0
    if (!done) this.doneAt = 0
    this.showing = step
    this.flag('lessonOn', e.lesson, 'on', !!step)
    this.flag('lessonDone', e.lesson, 'done', done)
    this.guide(g, done ? undefined : to, camera)
    // The pads that do it light up, on a touch screen.
    const pads = done || !step ? '' : step.pads.filter((_, i) => !l!.got[i]).join(' ')
    if (this.put('lessonPads', pads)) this.page.dataset.teach = pads
    if (!step || !l) return
    const part = done ? 1 : l.progress(g)
    this.flag('lessonMeter', e.lessonBar, 'on', part !== undefined)
    if (this.put('lessonPart', q(part ?? 0, 50))) e.lessonBar.style.setProperty('--part', '' + this.was.lessonPart)
    const touch = this.page.classList.contains('touch')
    const drawn = this.put('lesson', step.title + touch + (this.make ?? '') + step.keys.map(this.named))
    if (drawn) {
      e.lessonTitle.textContent = step.title
      e.lessonKeys.innerHTML = touch
        ? [...new Set(step.pads)].flatMap((p) => (p === 'stick' ? [] : [mark(p)])).join('')
        : step.keys.map((a) => cap(a, this.named(a))).join('')
      e.lessonKeys.dataset.set = step.keys[0] === 'forward' && !this.make ? 'cross' : ''
      // A line of the story passes by itself, starting again for each step that has one.
      const line = e.lessonLore.cloneNode() as HTMLElement
      line.textContent = step.lore ?? ''
      e.lessonLore.replaceWith(line)
      e.lessonLore = line
      answer(e.lessonTitle.parentElement!, false)
    }
    if (this.put('lessonFoot', `${step.title}${innerWidth}x${innerHeight}`))
      // On a phone the line of the story comes under the words.
      this.below =
        max(...[e.lessonTitle, touch ? e.lessonLore : e.lessonTitle].map((x) => x.getBoundingClientRect().bottom)) + 64
    if (this.put('lessonGot', l.got.join() + done) || drawn)
      [...e.lessonKeys.children].forEach((k, i) => k.classList.toggle('got', done || !!l.got[i]))
  }

  // The arrow over what the tutorial is about: it hangs above it, or waits at the side of the screen to turn to.
  private guide(g: Run, to?: V, camera?: Camera) {
    const el = this.e.guide,
      on = !!to && !!camera && distance(to, g.p) > 1.5
    this.flag('guideOn', el, 'on', on)
    if (!on) return
    const v = this.over.copy(to!)
    v.y += 1.5
    v.applyMatrix4(camera!.matrixWorldInverse)
    const behind = v.z > -0.1
    v.applyMatrix4(camera!.projectionMatrix)
    let x = behind ? (arc(g.viewYaw, bearing(g.p, to!)) < 0 ? -2 : 2) : v.x
    const side = x < -0.9 ? 'left' : x > 0.9 ? 'right' : ''
    x = clamp(x, -0.9, 0.9)
    const y = side ? innerHeight / 2 : clamp(((1 - v.y) / 2) * innerHeight, this.below, innerHeight * 0.8)
    if (this.put('guideSide', side)) el.dataset.side = side
    el.style.transform = `translate(${(((x + 1) / 2) * innerWidth).toFixed(1)}px, ${y.toFixed(1)}px)`
  }

  /** Says how the drones are drawn, on its button in Settings. */
  setLook(look: 'sheer' | 'solid' | 'hidden') {
    const name = { sheer: 'See-through', solid: 'Solid', hidden: 'Hidden' }[look]
    this.at('.look-name').textContent = name
  }

  /** A new run starts: nothing the last one left on the screen, or in what it remembers, stays. */
  reset() {
    this.was = {}
    this.lag = this.guardLag = 1
    this.reeling = 0
    this.lastShield = 0
    this.foe = undefined
    this.foeHold = 0
    this.lead = this.aimed = this.showing = undefined
    this.goalAge = this.doneAt = 0
    this.fade = 0
    this.noteLeft = 0
    this.clock = 0
    const e = this.e
    for (const el of [e.note, e.prize, e.prompt, e.guard, e.foe, e.usePad, e.lesson])
      el.classList.remove('on', 'ready', 'hit')
    e.sore.style.opacity = e.fall.style.opacity = e.cold.style.opacity = this.veil.style.opacity = '0'
  }

  // Every touch target goes where layout() says, inside the safe area the phone reports.
  private place() {
    if (!this.page.classList.contains('touch')) return
    // Looked at again twice a second as well: a phone turned right round has its cutout on the other side, at the same size.
    if (!this.put('size', `${innerWidth}x${innerHeight} ${Math.floor(this.clock * 2)}`)) return
    const e = this.e,
      pad = getComputedStyle(e.inset)
    const L = layout(
      innerWidth,
      innerHeight,
      {
        t: parseFloat(pad.paddingTop) || 0,
        r: parseFloat(pad.paddingRight) || 0,
        b: parseFloat(pad.paddingBottom) || 0,
        l: parseFloat(pad.paddingLeft) || 0,
      },
      this.setup.lefty,
    )
    const put = (el: HTMLElement, b: Box) => {
      const s = el.style
      s.left = b.x + 'px'
      s.top = b.y + 'px'
      s.width = b.w + 'px'
      s.height = b.h + 'px'
    }
    put(e.firePad, L.fire)
    put(e.jumpPad, L.jump)
    put(e.dashPad, L.dash)
    put(e.heavyPad, L.heavy)
    put(e.usePad, L.use)
    put(e.halt, L.halt)
    put(e.bayPad, L.drones)
    put(e.orderPad, L.order)
    // The stick is drawn inside its zone, so its box is measured from the zone's corner.
    put(e.stick, { ...L.stick, x: L.stick.x - L.zone.x, y: L.stick.y - L.zone.y })
    put(e.zone, L.zone)
    const r = this.root.style
    r.setProperty('--calls-b', L.calls.bottom + 'px')
    r.setProperty('--calls-w', L.calls.width + 'px')
    r.setProperty('--store-x', L.hud.store.x + 'px')
    r.setProperty('--store-y', L.hud.store.y + 'px')
    r.setProperty('--way-y', L.hud.way.y + 'px')
    r.setProperty('--guard-y', L.hud.guard.y + 'px')
    r.setProperty('--guard-w', L.hud.guard.w + 'px')
    r.setProperty('--vital-max', L.hud.vital.w + 'px')
  }

  update(g: Run, dt: number) {
    const e = this.e
    this.place()
    this.clock += dt
    this.flag('quiet', this.page, 'quiet', !g.active)

    // Passing a gate: into fog outdoors, into the dark once the way leads inside.
    if (g.crossing) {
      if (!this.fade) this.flag('dark', this.veil, 'dark', g.area >= Area.Island)
      this.fade = smooth(0, 0.66, g.crossing)
    } else this.fade = max(0, this.fade - dt * 1.2)
    this.fog('veil', this.veil, this.fade)
    this.fog('fall', e.fall, g.death ? smooth(0.15, 2.3, g.death) * 0.8 : 0)
    const low = g.hp < g.maxHP * 0.3
    this.fog(
      'sore',
      e.sore,
      g.death
        ? 0.85 * (1 - smooth(0, 1.4, g.death))
        : g.active
          ? max(g.hurt * 0.85, low ? 0.2 + 0.08 * sin(this.clock * 4.2) : 0)
          : 0,
    )
    this.fog('cold', e.cold, g.active ? min(1, g.chill / 0.5) : 0)
    // After a fall the scavenger is put back and what was held through it waits to be let go: a cue for that,
    // for as long as it is true and only while the run is being played. Held down, nothing else would say why.
    this.flag('steady', this.states[5], 'on', !!g.held && g.active && this.mode === 'play' && g.hp > 0)
    if (!g.active || this.mode !== 'play') return

    // Health, shield, sprint and dash
    const full = g.maxHP,
      hp = clamp(g.hp / full)
    this.lag = hp >= this.lag ? hp : max(hp, this.lag - dt * 0.4)
    this.bar('hp', e.health, hp)
    this.bar('hpLag', e.healthLag, this.lag)
    if (this.put('hpN', Math.ceil(g.hp))) e.hp.textContent = '' + Math.ceil(g.hp)
    if (this.put('hpMax', full)) {
      // For the bar, and for the recharge marks past its end.
      this.root.style.setProperty('--w', min(380, 230 + full * 0.5) + 'px')
      e.hpFull.textContent = '/ ' + full
    }
    if (this.put('shieldValue', Math.ceil(g.shield)))
      e.armour.textContent = g.shield > 0 ? '+' + Math.ceil(g.shield) : ''
    this.flag('low', e.vital, 'low', low)
    // A Warden's shield shows with no Shield drone flying.
    const cover = max(bubble(g), g.shield > 0 ? 40 : 0)
    this.flag('shield', e.shield, 'on', cover > 0)
    if (cover) this.bar('shieldN', e.shieldFill, g.shield / cover)
    if (g.shield < this.lastShield - 1) flash(e.shield)
    this.lastShield = g.shield
    this.bar('sprint', e.sprintFill, g.stamina)
    this.flag('tired', e.sprint, 'out', g.tired)
    this.flag('rested', e.sprint, 'idle', g.stamina > 0.995)
    const ready = g.dodgeCd <= 0,
      cooling = ready ? 0 : clamp(g.dodgeCd / g.recover)
    if (this.put('dodge', q(cooling, 50))) e.dodge.style.setProperty('--cd', '' + q(cooling, 50))
    if (this.flag('ready', e.dodge, 'idle', ready) && ready) flash(e.dodge)
    this.flag('padWait', e.dashPad, 'cooling', !ready)
    if (this.put('padCd', q(cooling, 25))) e.dashPad.style.setProperty('--cd', '' + q(cooling, 25))
    const charging = g.lanceCd / lanceWait(g.u),
      shots = g.spare + (g.lanceCd <= 0 ? 1 : 0),
      loaded = shots > 0
    // With Two heavy shots, how many are ready, beside the bar and on the pad.
    const held = g.u[Up.TwoHeavyShots] ? shots : -1
    if (this.put('held', held)) e.held.textContent = e.heavyPad.dataset.held = held < 0 ? '' : '' + held
    if (this.put('lance', q(clamp(charging), 100))) e.lance.style.setProperty('--cd', '' + q(clamp(charging), 100))
    if (this.flag('loaded', e.lance, 'idle', loaded) && loaded) flash(e.lance)
    this.flag('heavyWait', e.heavyPad, 'cooling', !loaded)
    this.countdown('dashTime', e.dashTime, e.dashPad, ready ? 0 : g.dodgeCd)
    this.countdown('shotTime', e.shotTime, e.heavyPad, loaded ? 0 : g.lanceCd)
    const filling = loaded ? 0 : q(charging, 25)
    if (this.put('heavyCd', filling)) e.heavyPad.style.setProperty('--cd', '' + filling)
    // Fire fills as the gun heats and goes red while it is locked out. Jump drains as a Lift drone carries.
    this.flag('padHot', e.firePad, 'hot', g.hot)
    const heated = q(g.hot ? 1 : min(1, g.heat), 25)
    if (this.put('padHeat', heated)) e.firePad.style.setProperty('--cd', '' + heated)

    // Reticle: hits, heat on the right, lift on the left
    const heat = g.hot || g.heat > 0.02
    this.flag('heat', e.heat, 'on', heat)
    if (heat && this.put('heatN', q(min(1, g.heat), 50)))
      e.heatLevel.style.strokeDashoffset = '' + (100 - 100 * q(min(1, g.heat), 50))
    this.flag('hot', e.reticle, 'hot', g.hot)
    const lifts = g.counts[Bot.Lift],
      aloft = lifts > 0 && !g.grounded
    this.flag('lift', e.lift, 'on', aloft)
    const left = aloft ? q(clamp(carrying(g) / carried(g)), 50) : 0
    if (aloft && this.put('liftN', left)) e.liftLevel.style.strokeDashoffset = '' + (100 - 100 * left)
    this.flag('padLift', e.jumpPad, 'carried', aloft && g.flying)
    this.flag('padLiftOn', e.jumpPad, 'winged', lifts > 0)
    const carry = aloft ? left : 0
    if (this.put('padCarry', carry)) e.jumpPad.style.setProperty('--cd', '' + carry)
    if (this.put('strike', q(g.strike, 10))) e.strike.style.opacity = '' + q(g.strike, 10)
    if (g.strike > 0 && this.put('landed', g.landed)) {
      e.strike.dataset.mark = g.landed
      e.strike.setAttribute('d', marks[g.landed])
    }
    // The heavy shot closes a ring round the aim as it charges.
    this.flag('charge', e.charge, 'on', g.wind > 0)
    if (g.wind > 0 && this.put('chargeN', q(charged(g), 20)))
      e.charge.style.setProperty('--charge', '' + this.was.chargeN)
    // A Gun jammer has the gun: struck through at the crosshair and on both pads, and said in words.
    const jammed = gunJammed(g)
    this.flag('gunJam', e.reticle, 'jammed', jammed)
    this.flag('gunJamFire', e.firePad, 'jammed', jammed)
    this.flag('gunJamHeavy', e.heavyPad, 'jammed', jammed)
    this.flag('gunJamState', this.states[6], 'on', jammed)
    if (this.put('recoil', q(g.recoil, 5))) e.ticks.setAttribute('transform', `scale(${1 + 0.16 * q(g.recoil, 5)})`)
    this.flag('locked', e.reticle, 'onto', !!g.focus)

    // The marker and the enemy being looked at are found a few times a second.
    if ((this.goalAge -= dt) <= 0) {
      this.goalAge = 0.12
      this.goal.copy(this.lead ?? g.goal)
      this.aimed = sighted(g)
      const able = g.fleet.some(sent),
        next: Order = able ? suggested(g) : 'hold'
      this.flag('ableRow', e.orders, 'on', able && g.order !== 'follow')
      this.flag('ablePad', e.orderPad, 'on', able)
      if (this.put('order', g.order)) e.orders.dataset.now = g.order
      if (this.put('orderNext', next)) {
        e.orderPad.dataset.next = next
        e.orderPad.setAttribute(
          'aria-label',
          { attack: 'Send the drones at it', hold: 'Guard that spot', follow: 'Call the drones back' }[next],
        )
      }
      this.flag('orderOut', e.orderPad, 'out', g.order !== 'follow')
      this.aimFor(g)
      const fight = underway(g)
      this.flag('siege', e.siege, 'on', !!fight)
      if (fight) {
        if (this.put('pack', fight.n))
          e.pack.textContent = fight.n === PACKS ? 'Alarm' : `Pack ${PACKS - fight.n}/${PACKS}`
        const left = alarmStatus(g, fight)
        if (this.put('left', left)) e.left.textContent = left
      }
    }
    // The enemy under the crosshair or under fire, by name, unless the guardian's own bar already shows it
    const boss = g.boss
    const eyed = g.focus ?? (this.aimed && this.aimed.life > 0 ? this.aimed : undefined)
    if (eyed && eyed !== boss) {
      this.foe = eyed
      this.foeHold = 0.7
    } else if ((this.foeHold -= dt) <= 0) this.foe = undefined
    this.flag('foe', e.foe, 'on', !!this.foe)
    if (this.foe) {
      this.bar('foeN', e.foeFill, clamp(this.foe.life / this.foe.max))
      const name = named(this.foe)
      if (this.put('foeName', name)) e.foeName.textContent = name
      const shell = q(clamp((this.foe.shell ?? 0) / (this.foe.max * 0.9)), 50)
      if (this.put('foeShell', shell)) e.foe.style.setProperty('--shell', '' + shell)
    }

    // The way the last blow came from: an open arrow for one that hurt, a teal plate for one the shield took whole.
    const blow = q(blowShown(g), 20)
    if (this.put('fromA', blow)) e.from.style.opacity = '' + blow
    if (blow) this.flag('warded', e.from, 'warded', g.taken === 'shield')
    if (blow && this.put('from', Math.round(arc(g.viewYaw, g.source) * 57.3)))
      e.from.style.transform = `rotate(${this.was.from}deg)`

    // Bearing: the way on, then the guardian, then the open gate
    if (this.put('tape', q(((g.viewYaw * tapeTurn) % 56) + 56, 2) % 56))
      e.tape.style.transform = `translateX(${-this.was.tape}px)`
    const turn = arc(g.viewYaw, bearing(g.p, this.goal))
    this.point('goal', e.goal, turn)
    this.flag('seen', e.way, 'seen', !!boss && Math.abs(turn) < 0.5)
    const guarded = !!boss || (!g.clear && !!g.guardian && g.progress > g.map.length - 84)
    this.flag('goalFoe', e.goal, 'guarded', guarded)
    this.flag('goalOpen', e.goal, 'open', g.clear && !guarded)
    this.flag('seek', e.seek, 'on', !!g.seek)
    const bell = post(g)
    this.flag('bell', e.bell, 'on', !!bell)
    if (bell) this.point('bell', e.bell, arc(g.viewYaw, bearing(g.p, bell.p)))
    if (g.seek) this.point('seek', e.seek, arc(g.viewYaw, bearing(g.p, g.seek.p)))
    const pin = g.survey.pin
    this.flag('pinned', e.way, 'pinned', !!pin)
    if (pin) {
      this.point('pin', e.pin, arc(g.viewYaw, bearing(g.p, pin.p)))
      const metres = Math.round(distance(g.p, pin.p))
      if (this.put('range', metres)) e.range.textContent = metres + ' m'
    }

    this.flag('guard', e.guard, 'on', !!boss && g.entrance <= 0.15)
    // Reeling after its heaviest move, a guardian takes more: its bar lights up for that moment, and the line under
    // it, which fills as a blow comes, runs out with the time left.
    const reels = !!boss && boss.stun > 0,
      torn = !!boss && boss.life < boss.max / 3
    this.reeling = reels ? max(this.reeling, boss.stun) : 0
    this.flag('guardOpen', e.guard, 'open', reels)
    this.flag('guardTorn', e.guard, 'torn', torn)
    if (boss) {
      const state = reels ? 'Hit it now' : torn ? 'Plating torn' : enraged(boss) ? 'Raging' : ''
      if (this.put('guardState', state)) e.guardState.textContent = state
      const life = clamp(boss.life / boss.max)
      const left = Math.ceil(life * 100)
      if (this.put('guardLife', left)) e.guardLife.textContent = left + '%'
      if (this.put('guardName', g.area)) {
        e.guardName.textContent = guardNames[g.area]
        this.guardLag = life
      }
      this.guardLag = max(life, this.guardLag - dt * 0.25)
      this.bar('guardN', e.guardFill, life)
      this.bar('guardLag', e.guardLag, this.guardLag)
      this.bar('tell', e.tell, reels ? boss.stun / this.reeling : warning(boss))
    }

    // A guardian's name as it wakes, and the name of each place as it is entered.
    const wakes = g.entrance > 0.15 && !!boss,
      enters = !wakes && g.area > Area.Village && g.local > 0.5 && g.local < 4.2
    if ((wakes || enters) && this.put('herald', wakes ? 10 + g.area : g.area)) {
      this.at('.herald b').textContent = wakes ? guardNames[g.area] : (places[g.area] ?? 'Mothership')
      this.at('.herald p').textContent = wakes ? advice[g.area] : arrivals[g.area]
    }
    this.flag('heraldOn', e.herald, 'on', wakes || enters)
    this.flag('heraldBoss', e.herald, 'boss', wakes)

    // Scrap, cells and the swarm
    this.count('scrap', e.scraps, g.scrap)
    this.count('cells', e.cells, g.cells)
    // A mark by the way to the Drones screen while the scrap, or spares of its type, would raise one that is flying.
    const raise = g.fleet.some(
      (d) => canRaise(g, d) || (g.hold.length && parts(g, d)?.every((o) => g.hold.includes(o))),
    )
    this.flag('raise', e.fleet, 'raise', raise)
    this.flag('raisePad', e.bayPad, 'raise', raise)
    let alive = 0,
      wing = ''
    for (const d of g.fleet) {
      if (d.hp <= 0) continue
      alive++
      wing += String.fromCharCode(97 + d.type, 48 + d.level)
    }
    this.fly(g, wing, dt)
    this.count('drones', e.drones, alive)
    if (this.put('cap', g.cap)) e.cap.textContent = '/' + g.cap
    this.flag('fleetFull', e.fleet, 'full', alive >= g.cap)
    this.flag('fleetJam', e.fleet, 'jam', g.jam > 0)

    const state = [g.chill > 0, g.jam > 0, !!g.anchor, g.hot]
    // Pressing on a guardian's closed ground: the quietest line, it gives way to anything that hurts.
    state.push(g.walled > 0 && !jammed && !state.some(Boolean))
    for (let i = 0; i < 5; i++) this.flag('state' + i, this.states[i], 'on', state[i])

    // A notice that says the same thing again (a second "Need more scrap") is still a new press
    // to the player, so it answers with a fresh pulse rather than staying quietly lit.
    const told = g.noticeLeft > this.noteLeft + 0.01 && !!g.notice
    this.noteLeft = g.noticeLeft
    const note = g.noticeLeft > 0 ? g.notice : ''
    if (this.put('note', note) && note) e.note.textContent = note
    if (note && (told || this.put('noteTone', note))) {
      const tone = /^Need|capacity| lost\b/.test(note) ? 'deny' : /joined$|spares$/.test(note) ? 'drone' : 'gain'
      e.note.dataset.tone = tone
      if (told) answer(e.note, tone === 'deny')
    }
    this.flag('noteOn', e.note, 'on', !!note)
    // Carried through the gate, the card makes way for the name of the new place.
    this.flag('prizeOn', e.prize, 'on', g.prizeLeft > 0 && !wakes && !enters)
    if (g.prize && this.put('prize', g.prize.type)) {
      const { type, scrap, cells } = g.prize,
        c = lampOf(type)
      e.prize.style.setProperty('--lamp', `${c >> 16} ${(c >> 8) & 255} ${c & 255}`)
      this.at('.prize-icon').innerHTML = portrait(type)
        ? `<img src="${portrait(type)}" alt="">`
        : icon(icons[family(type)])
      this.at('.prize b').textContent = bots[type] + ' joins you'
      const tier = this.at('.prize .tier')
      tier.textContent = standing(type)
      tier.dataset.rarity = rarity(type)
      this.at('.prize p').textContent = roles[type]
      this.at('.prize .scrap i').textContent = '+' + scrap
      this.at('.prize .cell i').textContent = '+' + cells
    }

    const l = g.near
    this.flag('near', e.prompt, 'on', !!l)
    this.flag('use', e.usePad, 'ready', !!l)
    if (!l) {
      this.flag('wantScrap', e.scrapStore, 'want', false)
      this.flag('wantCell', e.cellStore, 'want', false)
      return
    }
    const o = offer(l, g, alive)
    // Pressing Use with too little pulses the price and the counter it comes out of.
    if (told && /^Need|capacity/.test(note)) {
      flash(e.price, true)
      if (o.currency !== 'none') flash(o.currency === 'cell' ? e.cells : e.scraps, true)
    }
    this.flag('wantScrap', e.scrapStore, 'want', o.currency === 'scrap')
    this.flag('wantCell', e.cellStore, 'want', o.currency === 'cell')
    this.flag('wantShort', e.store, 'short', o.short)
    this.flag('useShort', e.usePad, 'short', o.short)
    // One line: what it is and its price; why a press would fail only when it would.
    if (!this.put('nearKey', `${l.uid} ${o.text} ${o.price} ${o.short} ${o.why} ${o.gain}`)) return
    e.what.textContent = o.text
    // A drone's rarity and type, so it can be weighed against what is flying before it is paid for, and what an
    // upgrade changes.
    e.tier.textContent = o.drone < 0 ? o.gain : standing(o.drone)
    e.tier.dataset.rarity = o.drone < 0 ? '' : rarity(o.drone)
    e.verb.textContent = o.verb
    e.price.textContent = o.currency === 'none' ? (o.free ? 'Free' : '') : '' + o.price
    e.why.textContent = o.why
    e.cost.className = 'cost' + (o.short ? ' short' : '') + (o.currency === 'none' ? '' : ' ' + o.currency)
    e.why.classList.toggle('stow', o.crowded && !o.short)
  }

  // The drones in the air by their pictures: a tile for each kind there is (flock.ts), how many of it, and the health of
  // the one that is worst off.
  private late = 0
  private seats: number[] = []
  private worst: number[] = []
  // Pictures already drawn, by type and level, so a drone lost or gained does not put them all back to marks.
  private drawn = new Map<string, string>()
  private fly(g: Run, wing: string, dt: number) {
    const box = this.e.wing,
      touch = this.page.classList.contains('touch')
    if (this.put('wing', `${wing}${g.cap} ${innerWidth}x${innerHeight}`)) {
      const { tiles, seats } = flock(g.fleet.filter((d) => d.hp > 0))
      this.seats = seats
      this.worst = tiles.map(() => 1)
      let h = ''
      for (const { type, level, n } of tiles) {
        const url = touch ? undefined : this.drawn.get(type + '.' + level)
        h += `<span data-type="${type}" data-level="${level}"${n > 1 ? ` data-n="×${n}"` : ''}${url ? ' class="seen"' : ''}>${url ? `<img src="${url}" alt="">` : icon(icons[family(type)])}<i></i></span>`
      }
      box.innerHTML = h
      box.style.setProperty('--across', '' + abreast(tiles.length))
      for (const k of Object.keys(this.was)) if (k.startsWith('wear')) delete this.was[k]
    }
    // Pictures are drawn one at a time, a moment apart, so a new drone never holds up the game.
    if (!touch && (this.late -= dt) <= 0) {
      this.late = 0.35
      const bare = box.querySelector<HTMLElement>('span[data-type]:not(.seen)'),
        url = bare && portrait(+bare.dataset.type!, +bare.dataset.level!)
      if (bare) {
        bare.classList.add('seen')
        if (url) {
          this.drawn.set(bare.dataset.type + '.' + bare.dataset.level, url)
          bare.firstElementChild!.outerHTML = `<img src="${url}" alt="">`
        }
      }
    }
    const worst = this.worst.fill(1)
    let i = 0
    for (const d of g.fleet)
      if (d.hp > 0) {
        const seat = this.seats[i++]
        worst[seat] = min(worst[seat], d.hp / g.botHealth)
      }
    for (let n = 0; n < worst.length; n++) {
      const left = q(clamp(worst[n]), 20)
      if (!this.put('wear' + n, left)) continue
      const el = box.children[n] as HTMLElement
      el.style.setProperty('--left', '' + left)
      el.classList.toggle('worn', left < 1)
      el.classList.toggle('faint', left <= 0.35)
    }
  }
  // What there is to do here, in a line, and what is left of it.
  private aimFor(g: Run) {
    const boss = this.e.guard.classList.contains('on') || g.entrance > 0
    const what =
      this.lead || this.showing
        ? ''
        : boss
          ? ''
          : g.clear
            ? 'Go through the gate'
            : g.area === Area.Ship
              ? 'Destroy the power core'
              : `Destroy the ${guardNames[g.area].replace('Living', 'living').replace('Bog', 'bog')}`
    const far = g.clear ? distance(g.p, g.map.goal) : g.guardian ? distance(g.p, g.guardian.home) : 0,
      freed = g.rigs.filter((r) => r.freed >= 0).length,
      more = what && far > 25 ? `${Math.round(far / 10) * 10} m` : ''
    if (this.put('aimFor', what)) {
      this.e.aimForWhat.textContent = what
    }
    this.flag('showAim', this.e.aimFor, 'on', !boss)
    if (this.put('areaLabel', g.area)) this.e.aimForPlace.textContent = route[g.area]
    const pinned = g.survey.pin?.name ?? ''
    if (this.put('pinnedPlace', pinned)) this.e.aimForPin.textContent = pinned
    const line = [more, g.rigs.length ? `Land freed ${freed}/${g.rigs.length}` : ''].filter(Boolean).join('   ')
    if (this.put('aimForMore', what ? line : '')) this.e.aimForMore.textContent = what ? line : ''
  }

  // Each write below reaches the page only when its value has changed.
  private countdown(key: string, el: HTMLElement, pad: HTMLElement, left: number) {
    const ticks = Math.ceil(left * 10)
    if (this.put(key, ticks)) el.textContent = pad.dataset.time = ticks > 0 ? (ticks / 10).toFixed(1) + 's' : ''
  }
  private put(key: string, v: string | number | boolean) {
    if (this.was[key] === v) return false
    this.was[key] = v
    return true
  }
  private flag(key: string, el: Element, name: string, on: boolean) {
    if (!this.put(key, on)) return false
    el.classList.toggle(name, on)
    return true
  }
  private fog(key: string, el: HTMLElement, v: number) {
    if (this.put(key, (v = q(v, 50)))) el.style.opacity = '' + v
  }
  private bar(key: string, el: HTMLElement, v: number) {
    if (this.put(key, (v = q(clamp(v), 250)))) el.style.transform = `scaleX(${v})`
  }
  private count(key: string, el: HTMLElement, n: number) {
    const before = this.was[key]
    if (!this.put(key, n)) return
    el.textContent = '' + n
    if (typeof before === 'number') flash(el, n < before)
  }
  private point(key: string, el: HTMLElement, turn: number) {
    const off = Math.abs(turn) > tapeSpan
    const x = q(clamp(turn, -tapeSpan, tapeSpan) * tapeTurn, 2)
    if (this.put(key, off ? (turn < 0 ? -1e3 : 1e3) : x))
      el.style.transform = `translateX(${x}px)` + (off && turn < 0 ? ' scaleX(-1)' : '')
    this.flag(key + 'Off', el, 'off', off)
  }
}

// A press that was heard: a little hop for good news, a shake for a refusal.
function answer(el: HTMLElement, refused: boolean) {
  el.animate?.(
    refused
      ? [{ translate: '-6px 0' }, { translate: '5px 0' }, { translate: '-3px 0' }, { translate: '0 0' }]
      : [{ scale: '0.86' }, { scale: '1.08', offset: 0.45 }, { scale: '1' }],
    { duration: refused ? 260 : 300, easing: 'ease-out' },
  )
}

function flash(el: HTMLElement, loss = false) {
  el.animate?.([{ opacity: 0.3, color: loss ? '#e2603f' : '#fffbe6', translate: '0 -2px' }, { opacity: 1 }], {
    duration: 260,
    easing: 'ease-out',
  })
}
