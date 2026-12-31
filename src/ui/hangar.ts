import { family, roles, standing } from '../game/catalog'
import { lampOf } from '../drones/crew'
import { fit } from './fit'
import { toward } from './focus'
import { icon, icons } from './glyphs'
import { combine, gains, levelPrice, parts, raise, TOP } from '../game/levels'
import { mark } from './interface'
import { card, equip, ranked, stow, stowAll, swap } from '../game/loadout'
import { portrait } from './shopPreview'
import type { Drone, Run } from '../game/session'
import { inForce } from '../game/teams'

// The drones on screen: those flying, one to a slot, and the spares. There are always fewer slots than drones worth flying,
// so this is where the mix is chosen. Each is a picture and a name; press one and the panel under them says what it does,
// with a button for what can be done: fly it, take it out, upgrade it, for scrap or with others of its type. With every slot full, a spare that is to fly asks
// which one it replaces, and the next press answers. Used in the shop and on the drones' own screen; the run is stopped
// in both.

const markup = `
<div class="bay-top"><h3 class="shop-label" id="bay-up">Flying <b class="bay-count"></b></h3><button type="button" class="dock-clear">Take out all</button></div>
<div class="bay-slots" role="group" aria-labelledby="bay-up"></div>
<h3 class="shop-label bay-hold-label" id="bay-down">Spares</h3>
<div class="bay-hold" role="group" aria-labelledby="bay-down"></div>
<p class="bay-team"></p>
<div class="bay-about">
  <div class="bay-say"><p class="bay-role"></p><p class="bay-next"></p></div>
  <button type="button" class="dock-raise"></button>
  <button type="button" class="dock-mix"></button>
  <button type="button" class="dock-fly">Fly</button>
  <button type="button" class="dock-out">Take out</button>
</div>`

type Spot = { slot: number; d?: Drone }

export class Hangar {
  readonly root = document.createElement('section')
  private g?: Run
  private tiles: HTMLButtonElement[] = []
  // Every tile: the slots first, empty ones too, then the hold (slot -1).
  private spots: Spot[] = []
  private picked = -1
  // A spare waiting to hear which flying drone it replaces.
  private coming?: Drone
  private out: HTMLButtonElement
  private up: HTMLButtonElement
  private mix: HTMLButtonElement
  private fly: HTMLButtonElement
  private clear: HTMLButtonElement
  private at = <T extends Element = HTMLElement>(s: string) => this.root.querySelector<T>(s)!

  constructor(
    // Told of every swap and every refusal, in words, for a screen reader and the sound.
    private said: (text: string, ok: boolean) => void,
    // Told after every press, when there may be more or less on the screen than there was.
    private laid: () => void,
  ) {
    const r = this.root
    r.className = 'hangar'
    r.innerHTML = markup
    this.out = this.at<HTMLButtonElement>('.dock-out')
    this.up = this.at<HTMLButtonElement>('.dock-raise')
    this.mix = this.at<HTMLButtonElement>('.dock-mix')
    this.fly = this.at<HTMLButtonElement>('.dock-fly')
    this.clear = this.at<HTMLButtonElement>('.dock-clear')
    r.addEventListener('click', (e) => {
      this.click(e)
      this.laid()
    })
  }

  get buttons() {
    return [...this.tiles, this.up, this.mix, this.fly, this.out, this.clear].filter((b) => !b.hidden)
  }

  show(g: Run) {
    this.g = g
    this.coming = undefined
    this.picked = -1
    this.build()
    // The first drone is open to begin with, so the panel shows what it is for; a spare, while a slot is free for it.
    const spare = this.spots.findIndex((s) => s.slot < 0)
    this.pick(spare >= 0 && this.spots.some((s) => s.slot >= 0 && !s.d) ? spare : 0)
  }

  /** Lays the slots and the hold out again from the run. */
  build() {
    const g = this.g
    if (!g) return
    const was = this.spots[this.picked]
    const flying = g.fleet.filter((d) => d.hp > 0)
    this.spots = [
      ...Array.from({ length: Math.max(g.cap, flying.length) }, (_, slot) => ({ slot, d: flying[slot] })),
      ...ranked(g.hold).map((d) => ({ slot: -1, d })),
    ]
    const slots = this.spots.filter((s) => s.slot >= 0).length
    this.at('.bay-slots').innerHTML = this.spots
      .slice(0, slots)
      .map((s, i) => tile(s, i, g.botHealth))
      .join('')
    this.at('.bay-hold').innerHTML = this.spots
      .slice(slots)
      .map((s, i) => tile(s, slots + i, g.botHealth))
      .join('')
    this.tiles = [...this.root.querySelectorAll<HTMLButtonElement>('button.dock')]
    this.at('.bay-count').textContent = `${flying.length}/${g.cap}`
    this.clear.hidden = flying.length < 2
    this.root.classList.toggle('none-held', !g.hold.length)
    this.at('.bay-team').innerHTML = inForce(g)
      .map((s) => `<b>${s}</b>`)
      .join('')
    this.root.style.setProperty('--hp-full', '' + g.botHealth)
    // What was picked stays picked where it is still there.
    this.pick(was ? this.spots.findIndex((s) => s.d === was.d && (s.d ? true : s.slot === was.slot)) : -1)
  }

  private pick(i: number) {
    this.picked = i
    const s = this.spots[i]
    this.root.classList.toggle('asking', !!this.coming)
    this.tiles.forEach((el, n) => {
      // While a spare waits, what a press on a flying drone does is said first.
      el.setAttribute(
        'aria-label',
        (this.coming && this.spots[n].slot >= 0 ? `Replace with ${card(this.coming).name}. ` : '') + el.dataset.says,
      )
      el.classList.toggle('picked', n === i)
      el.setAttribute('aria-pressed', '' + (n === i))
    })
    const d = s?.d,
      g = this.g
    this.at('.bay-role').innerHTML = this.coming
      ? `<b>${card(this.coming).name}</b> Every slot is full. Choose the flying drone it replaces.`
      : d
        ? `<b>${card(d).name}</b> <i class="tier" data-rarity="${card(d).rarity}">${standing(d.type)}</i> <span class="does">${roles[d.type]}</span>`
        : g?.hold.length
          ? 'Tap a spare to fly it.'
          : 'An empty slot. Drones you find fly here.'
    this.out.hidden = !(d && s!.slot >= 0) || !!this.coming
    this.fly.hidden = !(d && s!.slot < 0)
    this.fly.textContent = this.coming ? 'Cancel' : 'Fly'
    // The next level, and what it costs; or what the last one gave.
    const top = !!d && d.level >= TOP
    this.at('.bay-next').innerHTML =
      !d || this.coming
        ? ''
        : top
          ? `<b>Level ${TOP}</b> ${gains[d.type].join(' ')}`
          : `<b>Level ${d.level + 1}</b> ${gains[d.type][d.level - 1]}`
    this.up.hidden = !d || top || !!this.coming
    if (d && !top) {
      const price = levelPrice(d.type, d.level),
        short = (this.g?.scrap ?? 0) < price
      this.up.innerHTML = `Upgrade <span>${price}${mark('scrap')}</span>`
      this.up.dataset.state = short ? 'short' : 'ready'
      this.up.setAttribute('aria-disabled', '' + short)
      this.up.setAttribute(
        'aria-label',
        `Upgrade ${card(d).name} to level ${d.level + 1} for ${price} scrap. ${gains[d.type][d.level - 1]}`,
      )
    }
    // The other way to the same level: more of the same drone. Offered only when there are enough.
    const used = d && g && !this.coming ? parts(g, d) : undefined
    this.mix.hidden = !used
    if (d && used) {
      const from = usedUp(g!, used)
      this.mix.innerHTML = `Combine <span>${from}</span>`
      this.mix.setAttribute(
        'aria-label',
        `Upgrade ${card(d).name} to level ${d.level + 1} by using up ${from} of the same type. ${gains[d.type][d.level - 1]}`,
      )
    }
  }

  private click = (e: MouseEvent) => {
    const g = this.g,
      t = e.target as Element
    if (!g) return
    if (t.closest('.dock-out')) {
      const d = this.spots[this.picked]?.d
      if (!d) return
      if (!stow(g, d)) return this.no(this.out, `${card(d).name} cannot be taken out now.`)
      return this.done(`${card(d).name} is with your spares.`, d)
    }
    if (t.closest('.dock-fly')) {
      const d = this.spots[this.picked]?.d
      if (!d) return
      if (this.coming) {
        this.coming = undefined
        return this.pick(this.picked)
      }
      if (equip(g, d)) return this.done(`${card(d).name} is flying.`, d)
      this.coming = d
      this.pick(this.picked)
      // With keys or a controller, straight to the first of those to choose from.
      if (this.fly.matches(':focus-visible')) this.tiles[0]?.focus()
      return
    }
    if (t.closest('.dock-raise')) {
      const d = this.spots[this.picked]?.d
      if (!d) return
      if (!raise(g, d)) return this.no(this.up, `Not enough scrap to upgrade ${card(d).name}.`)
      return this.raised(g, d, this.up)
    }
    if (t.closest('.dock-mix')) {
      const d = this.spots[this.picked]?.d
      if (!d) return
      if (!combine(g, d)) return this.no(this.mix, `Not enough of the same drone to upgrade ${card(d).name}.`)
      return this.raised(g, d, this.mix)
    }
    if (t.closest('.dock-clear')) {
      this.coming = undefined
      const n = stowAll(g)
      return n ? this.done('Every drone is with your spares.') : this.no(this.clear, 'None can be taken out now.')
    }
    const el = t.closest<HTMLButtonElement>('button.dock')
    if (!el) return
    const i = +el.dataset.i!,
      here = this.spots[i],
      d = this.coming
    // The answer to which one makes room.
    if (d && here.slot >= 0) {
      this.coming = undefined
      if (!(here.d ? swap(g, here.d, d) : equip(g, d))) return this.no(el, `${card(d).name} cannot fly there now.`)
      return this.done(`${card(d).name} is flying.`, d)
    }
    this.coming = undefined
    this.pick(i)
  }

  // A level more, by either way.
  private raised(g: Run, d: Drone, by: HTMLButtonElement) {
    // Seen on the drone itself once the game goes on.
    g.ring(d.p, 0xffd27a, 1.7, 0.7)
    g.sparks(d.p, 0xffd27a, 18, 4)
    const here = document.activeElement === by
    this.build()
    this.said(`${card(d).name} is level ${d.level}.`, true)
    const el = this.tiles[this.picked]
    el?.animate?.([{ scale: '0.95' }, { scale: '1.05', offset: 0.45 }, { scale: '1' }], {
      duration: 320,
      easing: 'ease-out',
    })
    if (by.hidden && here) el?.focus({ preventScroll: true })
  }

  // Laid out again, with the drone it was about still open.
  private done(text: string, d?: Drone) {
    const keys = this.root.contains(document.activeElement)
    this.build()
    this.pick(Math.max(0, d ? this.spots.findIndex((s) => s.d === d) : 0))
    this.said(text, true)
    if (keys) this.tiles[this.picked]?.focus({ preventScroll: true })
  }

  private no(el: HTMLElement, text: string) {
    this.said(text, false)
    el.animate?.([{ translate: '-5px 0' }, { translate: '4px 0' }, { translate: '-2px 0' }, { translate: '0 0' }], {
      duration: 240,
      easing: 'ease-out',
    })
  }
}

/** Which drones combining would use up, in a few words: "1 spare", "2 flying", "1 level 2 spare". */
function usedUp(g: Run, used: Drone[]) {
  const spare = used.filter((d) => g.hold.includes(d)).length,
    flying = used.length - spare,
    level = used[0].level > 1 ? `level ${used[0].level} ` : ''
  return [spare && `${spare} ${level}${spare > 1 ? 'spares' : 'spare'}`, flying && `${flying} ${level}flying`]
    .filter(Boolean)
    .join(', ')
}

function tile({ slot, d }: Spot, i: number, full: number) {
  if (!d)
    return `<button type="button" class="dock empty" data-i="${i}" data-says="Slot ${slot + 1}, empty"><span class="dock-name">Empty</span></button>`
  const { name, rarity } = card(d),
    c = lampOf(d.type),
    seen = portrait(d.type, d.level)
  return `<button type="button" class="dock ${slot >= 0 ? 'up' : 'down'}" data-i="${i}" data-rarity="${rarity}" style="--lamp: ${c >> 16} ${(c >> 8) & 255} ${c & 255}; --hp: ${Math.max(0, d.hp)}" data-says="${slot >= 0 ? `Slot ${slot + 1}: ` : ''}${name}, level ${d.level}. ${standing(d.type)}. ${roles[d.type]}" title="${roles[d.type]}">
  <span class="dock-icon">${seen ? `<img src="${seen}" alt="">` : icon(icons[family(d.type)])}</span>
  <span class="dock-name">${name}</span>
  ${d.level > 1 ? `<span class="dock-level">Level ${d.level}</span>` : ''}
  ${d.hp < full - 0.5 ? '<span class="dock-hp"><i></i></span>' : ''}
</button>`
}

/** The drones on their own screen, over the stopped game: the same slots and hold, the drone count, and Done. Done, Esc
 * and the key that opened it all go straight back to playing. */
export class Bay {
  private root = document.createElement('div')
  private hangar = new Hangar(
    (text, ok) => {
      this.at('.shop-said').textContent = text
      this.g?.cue(ok ? 'online' : 'deny', this.g.p, ok ? 0.6 : 1)
      this.count()
      if (ok) this.save()
    },
    () => this.g && fit(this.at('.shop-sheet')),
  )
  private g?: Run
  private done: HTMLButtonElement
  private at = <T extends Element = HTMLElement>(s: string) => this.root.querySelector<T>(s)!

  constructor(
    private onClose: () => void,
    /** Whether a key is the one that opens this screen. */
    private own: (code: string) => boolean = () => false,
    private save: () => void = () => {},
  ) {
    const r = this.root
    r.className = 'shop bay'
    r.setAttribute('role', 'dialog')
    r.setAttribute('aria-modal', 'true')
    r.setAttribute('aria-labelledby', 'bay-title')
    r.inert = true
    r.innerHTML = `
<div class="shop-sheet">
  <header class="shop-head">
    <div class="shop-name"><h2 class="shop-title" id="bay-title">Your drones</h2></div>
    <div class="shop-purse"><span class="scrap" title="Scrap">${mark('scrap')}<b class="shop-scrap"></b></span></div>
  </header>
  <div class="bay-body"></div>
  <footer class="shop-foot"><span></span><button class="leave" type="button">Done</button></footer>
  <p class="shop-said" aria-live="polite"></p>
</div>`
    this.at('.bay-body').append(this.hangar.root)
    this.done = this.at<HTMLButtonElement>('.leave')
    this.done.addEventListener('click', () => this.close())
    document.body.append(r)
    addEventListener('keydown', this.keydown, true)
    addEventListener('resize', () => this.g && fit(this.at('.shop-sheet')))
  }

  get isOpen() {
    return !!this.g
  }

  open(g: Run) {
    this.g = g
    this.hangar.show(g)
    this.count()
    this.at('.shop-said').textContent = ''
    const r = this.root
    r.inert = false
    r.classList.add('open')
    fit(this.at('.shop-sheet'))
    ;(this.hangar.buttons[0] ?? this.done).focus({ preventScroll: true })
  }

  close() {
    if (!this.g) return
    this.g = undefined
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    this.root.classList.remove('open')
    this.root.inert = true
    this.onClose()
  }

  private count() {
    const g = this.g
    if (!g) return
    this.at('.shop-scrap').textContent = '' + g.scrap
    fit(this.at('.shop-sheet'))
  }

  private keydown = (e: KeyboardEvent) => {
    if (!this.g) return
    if (e.code === 'Escape' || (this.own(e.code) && !e.shiftKey)) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) this.close()
      return
    }
    const all = [...this.hangar.buttons, this.done],
      i = all.indexOf(document.activeElement as HTMLButtonElement)
    if (e.code.startsWith('Arrow')) {
      e.preventDefault()
      toward(
        all.filter((b) => !b.disabled),
        document.activeElement,
        e.code,
      )?.focus()
    }
    if (e.code === 'Tab') {
      // Tab stays inside.
      if (i === -1 || (e.shiftKey && i === 0) || (!e.shiftKey && i === all.length - 1)) {
        e.preventDefault()
        all[e.shiftKey ? all.length - 1 : 0].focus()
      }
      e.stopImmediatePropagation()
      return
    }
    // Nothing reaches the game underneath while it is open.
    if (!['Enter', 'NumpadEnter', 'Space'].includes(e.code)) e.stopImmediatePropagation()
  }
}
