import { Up } from '../game/ids'
import './shop.css'
import { bots, families, rarities, rarity } from '../game/catalog'
import { lampOf } from '../drones/crew'
import { fit } from './fit'
import { toward } from './focus'
import { check, icon, icons, marks } from './glyphs'
import { Hangar } from './hangar'
import { mark } from './interface'
import {
  buy,
  exchange,
  family,
  pickText,
  lore,
  places,
  SCRAP_FOR_CELL,
  SCRAP_PER_CELL,
  state,
  take,
  tuneText,
  visit,
  type Counter,
  type Visit,
  type Way,
} from '../game/market'
import type { Run } from '../game/session'
import { Showcase } from './shopPreview'

// The shop on screen, over the drawn veil at each crossing, one thing at a time: the story so far and what the area paid;
// a drone to choose from three; upgrades, for the scavenger and for the drones, from one purse; and the drones, who flies
// and who waits (hangar.ts). One button leads on through them and says what it will do. A choice is only made when that
// button is pressed, so any card can be tapped to look. The run is not stepped while it is open. What it offers and for
// how much is market.ts; this is the page and the input. Each drone's card shows the drone itself, turning and at its
// work (shopPreview.ts), with its mark in its place where that cannot be drawn.

type Step = NonNullable<Counter['page']>

/** How long the shop waits before a press, click or tap counts, so nothing held from the fight takes or leaves. */
export const ARM = 450

// Keys that press a focused button.
const pressing = new Set(['Enter', 'NumpadEnter', 'Space'])

/** Which key presses may act on the shop. A key repeat never does, a key held from before the shop opened never
 * does, and nothing does before the shop is armed. Space presses a button as it is let go, so a release counts
 * only for a press this gate let through. */
export class Gate {
  private held = new Set<string>()
  private opened = -Infinity
  open(now: number) {
    this.held.clear()
    this.opened = now
  }
  armed(now: number) {
    return now - this.opened >= ARM
  }
  press(code: string, repeat: boolean, now: number) {
    if (repeat || !this.armed(now)) return false
    this.held.add(code)
    return true
  }
  lift(code: string) {
    const ok = this.held.has(code)
    this.held.delete(code)
    return ok
  }
}

const markup = `
<div class="shop-sheet">
  <header class="shop-head">
    <h2 class="shop-title" id="shop-title"></h2>
    <div class="shop-purse">
      <span class="scrap" title="Scrap">${mark('scrap')}<b class="shop-scrap"></b></span>
      <span class="cell" title="Power cells">${mark('cell')}<b class="shop-cells"></b></span>
    </div>
  </header>
  <section class="shop-story"><p class="shop-lore"></p><p class="shop-paid"></p></section>
  <section class="shop-picks"></section>
  <section class="shop-tunes">
    <div class="side" data-who="you" role="group" aria-labelledby="shop-you"><h3 class="shop-label" id="shop-you">You</h3></div>
    <div class="side" data-who="drones" role="group" aria-labelledby="shop-yours"><h3 class="shop-label" id="shop-yours">Your drones</h3></div>
  </section>
  <section class="shop-bay"></section>
  <footer class="shop-foot">
    <button class="back" type="button">Back</button>
    <button type="button" class="swap" data-way="cell">Trade <b>${SCRAP_PER_CELL}</b>${mark('scrap')} for <b>1</b>${mark('cell')}</button>
    <button type="button" class="swap" data-way="scrap">Trade <b>1</b>${mark('cell')} for <b>${SCRAP_FOR_CELL}</b>${mark('scrap')}</button>
    <button class="leave" type="button" disabled></button>
  </footer>
  <p class="shop-said" aria-live="polite"></p>
</div>`

export class Shop {
  private root = document.createElement('div')
  private at = <T extends Element = HTMLElement>(s: string) => this.root.querySelector<T>(s)!
  private seen = new Set<number>()
  private g?: Run
  private visit?: Visit
  private picks: HTMLButtonElement[] = []
  private tunes: HTMLButtonElement[] = []
  private swaps: HTMLButtonElement[]
  private gate = new Gate()
  private armTimer = 0
  private leaving = false
  private leave: HTMLButtonElement
  private was = { scrap: -1, cells: -1 }
  private showcase = new Showcase()
  private hangar = new Hangar(
    (text, ok) => this.tell(text, ok),
    () => this.visit && fit(this.at('.shop-sheet')),
  )
  private step: Step = 'story'
  // The card that is lit, taken when the button is pressed.
  private want = -1

  constructor(
    private onLeave: () => void,
    private rnd: () => number = Math.random,
    private save: () => void = () => {},
  ) {
    const r = this.root
    r.className = 'shop'
    r.setAttribute('role', 'dialog')
    r.setAttribute('aria-modal', 'true')
    r.setAttribute('aria-labelledby', 'shop-title')
    r.innerHTML = markup
    r.inert = true
    document.body.append(r)
    this.leave = this.at<HTMLButtonElement>('.leave')
    this.swaps = [...r.querySelectorAll<HTMLButtonElement>('.swap')]
    this.at('.shop-bay').append(this.hangar.root)
    r.addEventListener('click', this.click, true)
    addEventListener('keydown', this.keydown, true)
    addEventListener('keyup', this.keyup, true)
    // A card held still is drawn again when the screen changes size or the wish for less motion does.
    const again = () => {
      if (this.visit) fit(this.at('.shop-sheet'))
      this.showcase.refresh()
    }
    addEventListener('resize', again)
    if (typeof matchMedia === 'function')
      matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', again)
  }

  /** The crossings this run has already shopped at. */
  get visited(): ReadonlySet<number> {
    return this.seen
  }
  get isOpen() {
    return !!this.visit
  }

  /** The wares set out now, while the shop is open. */
  get wares(): Counter | undefined {
    return this.visit && { ...this.visit, page: this.step, want: this.step === 'drone' ? this.want : undefined }
  }

  /** Opens the shop for the crossing out of the run's area, once; or again as it was left, with the wares it had. */
  open(g: Run, left?: Counter) {
    if (this.visit || (this.seen.has(g.area) && !left)) return
    this.seen.add(g.area)
    this.g = g
    this.was = { scrap: g.scrap, cells: g.cells }
    this.visit = left ?? visit(g, this.rnd)
    this.leaving = false
    this.want = left?.want ?? -1
    this.build()
    const r = this.root
    r.inert = false
    this.show(left?.page ?? (this.visit.taken >= 0 ? 'wares' : 'story'))
    r.classList.add('open')
  }

  close() {
    clearTimeout(this.armTimer)
    this.showcase.hide()
    const r = this.root
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    r.classList.remove('open')
    r.inert = true
    this.visit = this.g = undefined
  }

  // One page of it. The drone cards turn only while they are showing.
  private show(step: Step) {
    const v = this.visit!
    this.step = step
    // A double tap on Next must not also take the first action on the next page.
    this.gate.open(performance.now())
    this.leave.disabled = true
    clearTimeout(this.armTimer)
    this.root.dataset.step = step
    this.at('.shop-title').textContent =
      step === 'story'
        ? places[v.at] + (v.at ? ' cleared' : ' left behind')
        : step === 'drone'
          ? 'Pick a drone'
          : step === 'wares'
            ? 'Upgrades'
            : 'Your drones'
    if (step === 'bay' && this.g) this.hangar.show(this.g)
    this.refresh()
    this.showcase.refresh()
    if (this.root.classList.contains('open')) this.save()
    this.armTimer = window.setTimeout(() => {
      this.leave.disabled = step === 'drone' && this.want < 0
      if (document.documentElement.classList.contains('touch')) return
      const first =
        step === 'drone' ? (this.picks[this.want] ?? this.picks[0]) : this.buttons().find((b) => b !== this.at('.back'))
      ;(first ?? this.leave).focus({ preventScroll: true })
    }, ARM)
  }
  // What the button does on this page.
  private onward() {
    const v = this.visit!,
      g = this.g!
    if (this.step === 'story') return this.show(v.taken < 0 && v.choice.length ? 'drone' : 'wares')
    if (this.step === 'drone') {
      const n = v.choice[this.want]
      if (n === undefined || !take(g, v, n)) return refuse(this.leave, g)
      g.cue('online', g.p, 1.2)
      this.show('wares')
      // Said once the page has turned.
      this.at('.shop-said').textContent = g.hold.some((d) => d.type === n)
        ? `${bots[n]} is with your spares.`
        : `${bots[n]} joined.`
      return
    }
    if (this.step === 'wares') return this.show('bay')
    // Once: the next place is built and the run resumes in this same press, so the pointer can be caught again.
    this.leaving = true
    this.leave.disabled = true
    this.onLeave()
  }

  private tell(text: string, ok: boolean) {
    this.at('.shop-said').textContent = text
    if (this.g) this.g.cue(ok ? 'online' : 'deny', this.g.p, ok ? 0.6 : 1)
    this.refresh()
    if (ok) this.save()
  }

  /** A new run: no crossing has been shopped at. One taken up again has its own. */
  reset(seen: readonly number[] = []) {
    this.close()
    this.seen = new Set(seen)
  }

  private build() {
    const v = this.visit!
    const [scrap, cells] = v.paid
    const paid = [
      scrap || cells ? '<span class="earned">You earned</span>' : '',
      scrap ? `<span class="scrap">${mark('scrap')}+${scrap}</span>` : '',
      cells ? `<span class="cell">${mark('cell')}+${cells}</span>` : '',
      v.kept >= 0 ? `<span class="kept">${bots[v.kept]} joined, with a slot of its own</span>` : '',
    ]
    this.at('.shop-lore').textContent = lore[v.at]
    this.at('.shop-paid').innerHTML = paid.join('')
    this.at('.shop-paid').setAttribute(
      'aria-label',
      `Paid ${scrap} scrap and ${cells} cells.${v.kept >= 0 ? ` ${bots[v.kept]} joined.` : ''}`,
    )
    const list = this.at('.shop-picks')
    list.innerHTML = v.choice
      .map((n, i) => {
        const { name, line } = pickText(n),
          c = lampOf(n)
        return `<button type="button" class="pick" data-pick="${i}" data-rarity="${rarity(n)}" style="--lamp: ${c >> 16} ${(c >> 8) & 255} ${c & 255}" aria-label="${name}. ${rarities[rarity(n)]}, ${families[family(n)]}. ${line}">
  <span class="pick-view" aria-hidden="true"><canvas></canvas><span class="pick-icon">${icon(icons[family(n)])}</span></span>
  <span class="pick-name">${name}</span>
  <span class="pick-line">${line}</span>
</button>`
      })
      .join('')
    this.picks = [...list.querySelectorAll<HTMLButtonElement>('.pick')]
    this.showcase.show(this.picks.map((el, i) => ({ canvas: el.querySelector('canvas')!, type: v.choice[i] })))

    const shelf = this.at('.shop-tunes')
    shelf.querySelectorAll('.tune').forEach((el) => el.remove())
    // The scavenger's side comes first on the shelf, up to the drone slot.
    const half = v.shelf.findIndex((t) => t.n === Up.MoreDroneSlots)
    v.shelf.forEach((t, i) =>
      this.at(i < half ? '.side[data-who=you]' : '.side[data-who=drones]').insertAdjacentHTML(
        'beforeend',
        `<button type="button" class="tune" data-tune="${i}">
  <span class="tune-mark">${icon(marks[t.n])}</span>
  <span class="tune-name"></span>
  <span class="tune-line"></span>
  <span class="tune-price">${check}<b></b>${mark('cell')}</span>
</button>`,
      ),
    )
    this.tunes = [...shelf.querySelectorAll<HTMLButtonElement>('.tune')]
    this.at('.shop-said').textContent = ''
  }

  private refresh() {
    const v = this.visit,
      g = this.g
    if (!v || !g) return
    const step = this.step
    this.picks.forEach((el, i) => {
      el.dataset.state = i === this.want ? 'taken' : 'ready'
      el.setAttribute('aria-pressed', '' + (i === this.want))
      this.showcase.look(i, i === this.want ? 'taken' : 'ready')
    })
    this.leave.textContent =
      step === 'story'
        ? 'Next'
        : step === 'drone'
          ? this.want < 0
            ? 'Tap one'
            : `Take ${bots[v.choice[this.want]]}`
          : step === 'wares'
            ? 'Next'
            : `Go to the ${next[v.at]}`
    if (this.gate.armed(performance.now()) && !this.leaving) this.leave.disabled = step === 'drone' && this.want < 0
    v.shelf.forEach((t, i) => {
      const el = this.tunes[i],
        s = state(t, g),
        { name, line, had } = tuneText(t, g)
      el.dataset.state = s
      el.querySelector('.tune-name')!.textContent = name
      el.querySelector('.tune-line')!.textContent = brief(line, name)
      el.querySelector('.tune-price b')!.textContent = '' + t.price
      el.setAttribute('aria-disabled', '' + (s !== 'ready'))
      el.setAttribute(
        'aria-label',
        s === 'taken'
          ? `${name}, bought. ${line}.`
          : `Buy ${name} for ${t.price} cells. ${line}.${had ? ` Have ${had}.` : ''}`,
      )
    })
    const can = { cell: g.scrap >= SCRAP_PER_CELL, scrap: g.cells >= 1 }
    for (const el of this.swaps) {
      const way = el.dataset.way as Way
      el.dataset.state = can[way] ? 'ready' : 'short'
      el.setAttribute('aria-disabled', '' + !can[way])
      el.setAttribute(
        'aria-label',
        way === 'cell' ? `Trade ${SCRAP_PER_CELL} scrap for a cell` : `Trade a cell for ${SCRAP_FOR_CELL} scrap`,
      )
    }
    this.count('.shop-scrap', g.scrap, 'scrap')
    this.count('.shop-cells', g.cells, 'cells')
    if (step === 'bay') this.hangar.build()
    fit(this.at('.shop-sheet'))
  }

  private count(s: string, n: number, key: 'scrap' | 'cells') {
    const el = this.at(s)
    el.textContent = '' + n
    if (this.was[key] !== n) flash(el, n < this.was[key])
    this.was[key] = n
  }

  private click = (e: MouseEvent) => {
    const t = e.target as Element,
      now = performance.now()
    const el = t.closest<HTMLElement>(
      '.pick, .tune, .swap, .leave, .back, .dock, .dock-out, .dock-fly, .dock-clear, .dock-raise',
    )
    if (!el || !this.visit || !this.g) return
    if (!this.gate.armed(now) || this.leaving) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    if (el.classList.contains('back')) return this.show('wares')
    // The loadout answers its own presses.
    if (el.matches('.dock, .dock-out, .dock-fly, .dock-clear, .dock-raise')) return
    if (el === this.leave) return this.onward()
    const v = this.visit,
      g = this.g,
      said = this.at('.shop-said')
    if (el.classList.contains('pick')) {
      this.want = +el.dataset.pick! === this.want ? -1 : +el.dataset.pick!
      this.save()
      g.cue('pickup', g.p, 0.6)
      answer(el)
      return this.refresh()
    }
    if (el.classList.contains('tune')) {
      const tune = v.shelf[+el.dataset.tune!]
      if (!tune || !buy(g, v, tune)) return refuse(el, g)
      g.cue('open', g.p)
      answer(el)
      said.textContent = `Bought ${tuneText(tune, g).name}.`
    } else {
      if (!exchange(g, el.dataset.way as Way)) return refuse(el, g)
      g.cue('pickup', g.p, 0.8)
      answer(el)
    }
    this.save()
    this.refresh()
  }

  private keydown = (e: KeyboardEvent) => {
    if (!this.visit) return
    const now = performance.now()
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code.startsWith('Arrow')) {
      e.preventDefault()
      this.move(e.code)
      return
    }
    if (e.code === 'Escape') {
      // Esc goes to Continue rather than through it: one press too many never skips the shop.
      e.preventDefault()
      this.leave.focus({ preventScroll: true })
      return
    }
    if (e.code === 'Tab') return this.trap(e)
    const fresh = this.gate.press(e.code, e.repeat, now)
    if (!fresh && pressing.has(e.code)) e.preventDefault()
    // Nothing the shop does not use reaches the game underneath while it is open.
    e.stopPropagation()
  }
  private keyup = (e: KeyboardEvent) => {
    if (!this.visit) return
    if (!this.gate.lift(e.code) && pressing.has(e.code)) e.preventDefault()
    e.stopPropagation()
  }

  private buttons() {
    const page = {
        story: [],
        drone: this.picks,
        wares: [...this.tunes, this.swaps[0]],
        bay: [...this.hangar.buttons, this.swaps[1]],
      }[this.step],
      back = this.step === 'bay' ? [this.at<HTMLButtonElement>('.back')] : []
    return [...page, ...back, this.leave].filter((el) => !el.disabled)
  }
  // Arrow keys walk the sheet as it is laid out: left and right along a row, up and down to the nearest below.
  private move(code: string) {
    const all = this.buttons()
    toward(all, document.activeElement, code)?.focus({ preventScroll: false })
  }
  // Tab stays inside the shop.
  private trap(e: KeyboardEvent) {
    const all = this.buttons().filter((b) => b.tabIndex >= 0)
    if (!all.length) return
    const i = all.indexOf(document.activeElement as HTMLButtonElement)
    if (i === -1 || (e.shiftKey && i === 0) || (!e.shiftKey && i === all.length - 1)) {
      e.preventDefault()
      all[e.shiftKey ? all.length - 1 : 0].focus()
    }
  }
}

// Where each crossing leads, for the button.
const next = ['moor', 'island', 'server halls', 'assembly room', 'mothership']
/** What an upgrade is worth, in as few words as say it: "Fire rate 0% → +18%" is "+18% fire rate", and just "+18%" when
 * the name beside it has said the rest. */
export function brief(line: string, name = '') {
  const label = line.match(/^[^\d+-]+/)?.[0].trim() ?? ''
  const [was, now] = line.slice(label.length).trim().split(' → ')
  if (!/^[+-]?0(\D|$)/.test(was)) return `${was} → ${now}`
  if (/^\d+$/.test(now)) return ''
  return name.toLowerCase().includes(label.toLowerCase()) ? now : `${now} ${label.toLowerCase()}`
}

// Something that went through: a small hop.
function answer(el: HTMLElement) {
  el.animate?.([{ scale: '0.96' }, { scale: '1.02', offset: 0.5 }, { scale: '1' }], {
    duration: 260,
    easing: 'ease-out',
  })
}
// One that did not: a shake and the refusal sound.
function refuse(el: HTMLElement, g: Run) {
  g.cue('deny', g.p)
  el.animate?.([{ translate: '-5px 0' }, { translate: '4px 0' }, { translate: '-2px 0' }, { translate: '0 0' }], {
    duration: 240,
    easing: 'ease-out',
  })
}
function flash(el: HTMLElement, loss: boolean) {
  el.animate?.([{ opacity: 0.3, color: loss ? '#f0795c' : '#fffbe6', translate: '0 -2px' }, { opacity: 1 }], {
    duration: 280,
    easing: 'ease-out',
  })
}
