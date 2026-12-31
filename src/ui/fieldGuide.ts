import { Area } from '../game/ids'
import './fieldGuide.css'
import { type Family, families, upgrades } from '../game/catalog'
import { bounds, coast, draw, markers, Sheet, symbol } from './chart'
import { toward } from './focus'
import { icon, icons, marks } from './glyphs'
import { mark } from './interface'
import { group, type Group } from '../game/market'
import { clamp, distance } from '../game/math'
import { clock, route } from '../game/record'
import type { Run } from '../game/session'
import { stackNow } from '../game/stacks'
import { siteState, type Site } from '../game/survey'
import { inForce } from '../game/teams'

const contents = `
  <header>
    <div class="field-title"><h2 id="field-name"></h2><small></small></div>
    <div class="field-tabs" role="tablist" aria-label="Field guide">
      <button type="button" class="tab" id="atlas-tab" role="tab" aria-controls="atlas"><span>Field map</span></button>
      <button type="button" class="tab" id="gear-tab" role="tab" aria-controls="gear"><span>Upgrades</span></button>
    </div>
    <div class="field-tally">
      <span title="Time" role="img">${mark('timer')}<b></b></span>
      <span title="Enemies destroyed" role="img">${icon(icons.downed)}<b></b></span>
    </div>
    <button type="button" class="field-close" aria-label="Close" title="Close">${icon(icons.shut)}</button>
  </header>
  <div id="atlas" role="tabpanel" aria-labelledby="atlas-tab">
    <div class="field-plot">
      <canvas aria-label="Terrain, main route, your trail and the destinations listed beside the map" role="img"></canvas>
      <div class="field-zoom" role="group" aria-label="Map view">
        <button type="button" data-scale="out" aria-label="Zoom out" title="Zoom out">${icon(icons.wider)}</button>
        <button type="button" data-scale="in" aria-label="Zoom in" title="Zoom in">${icon(icons.closer)}</button>
        <button type="button" data-scale="all" aria-label="Show whole area" title="Show whole area">${icon(icons.whole)}</button>
        <button type="button" data-scale="me" aria-label="Centre on you" title="Centre on you">${icon(icons.me)}</button>
      </div>
    </div>
    <div class="field-foot">
      <div class="field-pin"><p class="field-status" role="status"></p><button type="button" class="field-clear">${icon(icons.shut)}Clear pin</button></div>
    </div>
    <section class="field-side" aria-labelledby="field-places">
      <h3 id="field-places">Destinations</h3>
      <div class="field-sites"></div>
    </section>
  </div>
  <div id="gear" role="tabpanel" aria-labelledby="gear-tab" tabindex="0" hidden></div>`

// How a place stands is only said when there is something to do about it. What is done with goes faint.
const calls: Record<string, string> = { Ringing: 'hot', 'Claim reward': 'good' }
const done = (g: Run, site: Site) => ['Freed', 'Cleared', 'Visited'].includes(siteState(g, site))

/** The rows of the list: the gate and each place, then one for all the alarm posts and one for all the harvesters. */
function rows(g: Run) {
  const { sites, pin } = g.survey
  const left = (kind: Site['kind']) => sites.filter((s) => s.kind === kind && (!done(g, s) || s === pin))
  return [
    ...sites.filter((s) => s.kind === 'gate' || s.kind === 'place').map((s) => [s]),
    left('alarm'),
    left('rig'),
  ].filter((of) => of.length)
}

/** The one a row stands for: the pinned one, or one that calls, or else the nearest. */
function lead(g: Run, of: Site[]) {
  const far = (s: Site) => (s === g.survey.pin ? -2e6 : (siteState(g, s) in calls ? -1e6 : 0) + distance(s.p, g.p))
  return of.reduce((a, b) => (far(b) < far(a) ? b : a))
}

function row(g: Run, of: Site[]) {
  const site = lead(g, of),
    state = siteState(g, site),
    { colour, path } = symbol(site, state === 'Freed' || state === 'Cleared'),
    metres = Math.round(distance(site.p, g.p)),
    many = { alarm: 'alarm posts', rig: 'harvesters' }[site.kind as string]
  const name = !many ? site.name : of.length > 1 ? `${of.length} ${many}` : site.name.replace(/ \d+$/, '')
  return {
    site,
    tone: done(g, site) ? 'done' : (calls[state] ?? ''),
    colour,
    html: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${path}"/></svg>
    <strong>${name}</strong>${state in calls ? `<small>${state}</small>` : ''}<b>${metres <= site.radius ? 'Here' : metres + ' m'}</b>`,
  }
}

const names: Record<Group, string> = { gun: 'Gun', power: 'Powers', body: 'You', drones: 'Drones', yield: 'Salvage' }
const tile = (d: string, name: string, line: string, stacks = 0) =>
  `<li${stacks ? '' : ' class="team"'}>${icon(d)}<strong>${name}</strong><em>${line}</em>${stacks > 1 ? `<b>×${stacks}</b>` : ''}</li>`

// What the loadout itself pays: a team's bonus, or a stronger gun for each slot left empty.
function bonuses(g: Run) {
  return (
    inForce(g)
      .map((s) => {
        const [who, what] = s.split(': ')
        const f = (Object.keys(families) as Family[]).find((f) => who.startsWith(families[f] + ' '))
        return tile(f ? icons[f] : icons.ugun, who, what[0].toUpperCase() + what.slice(1))
      })
      .join('') || '<li class="tip">Fly three drones of one type for a team bonus.</li>'
  )
}

// A crate somebody got to first.
const crate = `<svg class="field-crate" viewBox="0 0 150 112" aria-hidden="true">
  <path fill="#0b191c" opacity=".55" d="M10 101l28-9 82 1 22 7-31 8-76 1z"/>
  <path fill="#7d5636" d="M26 44l17-29 70-6-9 31z"/><path fill="#94683f" d="M31 42l15-24 61-5-7 26z"/><path fill="#5b4028" d="M52 41l9-24 7-1-7 24zM81 39l8-24 7-1-7 25z"/>
  <path fill="#1a1712" d="M25 47l80-6 18 9-84 9z"/><path fill="#a9793f" d="M25 47l14 11 1 43-13-12z"/>
  <path fill="#c69a58" d="M39 58l84-8-3 44-80 7z"/><path fill="#7a5b3a" d="M39 70l83-7v3l-83 7zM40 85l81-7v3l-81 7z"/>
  <path fill="#8b6840" d="M47 57l9-1 1 43-9 1zM106 52l9-1-2 44-8 1z"/>
  <path fill="#1a1712" opacity=".7" d="M74 67l11-1 7 6-1 9-10 5-8-6zm5 5l-1 5 5 3 4-3v-5z"/>
  <path fill="#62c2b4" opacity=".75" d="M14 104c-1-8-4-12-8-16 6 2 9 6 11 11 0-7 2-12 6-17-2 8-2 14-1 22zM121 103c0-8 3-14 9-19-3 7-4 11-4 15 3-5 7-8 13-9-6 3-9 7-10 13z"/>
</svg>`

function gear(g: Run) {
  const part = (key: Group) => {
    const rows = g.u
      .map((stacks, n) => (stacks && group(n) === key ? tile(marks[n], upgrades[n], stackNow(n, stacks), stacks) : ''))
      .join('')
    const team = key === 'drones' ? bonuses(g) : ''
    return rows || team ? `<section><h3>${names[key]}</h3><ul>${team}${rows}</ul></section>` : ''
  }
  // Three columns where there is room, and none of them empty.
  const sides = ([['gun', 'power'], ['body', 'yield'], ['drones']] as Group[][])
    .map((keys) => keys.map(part).join(''))
    .filter((side) => side)
  const stat = (picture: string, value: number, of: string, name: string) =>
    `<div>${picture}<strong>${value}${of && `<i>/${of}</i>`}</strong><small>${name}</small></div>`
  return `<section class="field-stats" aria-label="What you have">
    ${stat(mark('vitality'), Math.ceil(g.hp), '' + g.maxHP, 'Health')}
    ${stat(mark('swarm'), g.aloft, '' + g.cap, 'Drones flying')}
    ${stat(mark('scrap'), g.scrap, '', 'Scrap')}
    ${stat(mark('cell'), g.cells, '', 'Cells')}
  </section>
  ${g.u.some((n) => n) ? '' : `<section class="field-none">${crate}<div><h3>Nothing but the gun you came with</h3><p>Break open a crate or visit a shop. Every upgrade you take is kept here, with what it does for you.</p></div></section>`}
  <div class="field-tunes">${sides.map((side) => `<div>${side}</div>`).join('')}</div>`
}

/** A field guide over the paused game. Pinning is its only change to the run. */
export class Field {
  private root = document.createElement('dialog')
  private at = <T extends HTMLElement = HTMLElement>(selector: string) => this.root.querySelector<T>(selector)!
  private canvas: HTMLCanvasElement
  private sheet?: Sheet
  private ground?: ReturnType<typeof coast>
  private land?: Run['map']
  private g?: Run
  private returnToGame = false
  private ready = false
  // The destination under the pointer or the focus, marked in the list and on the map alike.
  private near?: Site
  private spots?: ReturnType<typeof markers>
  private listed: Site[][] = []
  private frame = 0

  constructor(
    private resume: () => void,
    private save: () => void,
    private own: (code: string) => boolean,
  ) {
    const r = this.root
    r.className = 'field'
    r.setAttribute('aria-labelledby', 'field-name atlas-tab')
    r.innerHTML = contents
    document.body.append(r)
    this.canvas = this.at<HTMLCanvasElement>('canvas')
    this.at('.field-close').onclick = () => this.close()
    r.oncancel = (e) => {
      e.preventDefault()
      this.close()
    }
    for (const tab of r.querySelectorAll<HTMLButtonElement>('.tab')) tab.onclick = () => this.tab(tab.id === 'gear-tab')
    const list = this.at('.field-sites')
    const listed = (e: Event) => {
      const key = (e.target as Element).closest<HTMLElement>('[data-site]')?.dataset.site
      return this.g?.survey.sites.find((s) => s.key === key)
    }
    list.onclick = (e) => {
      const site = listed(e)
      if (site) this.track(site)
      // A finger leaves nothing lit behind it.
      if ((e as PointerEvent).pointerType === 'touch') this.glance()
    }
    list.onpointerover = (e) => void (e.pointerType === 'mouse' && this.glance(listed(e)))
    list.onpointerleave = () => this.glance()
    list.addEventListener('focusin', (e) => this.glance(listed(e)))
    list.addEventListener('focusout', () => this.glance())
    this.at('.field-clear').onclick = () => {
      const pin = this.g?.survey.pin
      if (!pin) return
      this.track(pin)
      this.line(pin)?.focus()
    }
    for (const b of r.querySelectorAll<HTMLButtonElement>('[data-scale]')) b.onclick = () => this.zoom(b.dataset.scale!)
    this.gestures()
    window.addEventListener('keydown', (e) => this.keydown(e), true)
    new ResizeObserver(() => this.fit()).observe(this.canvas)
  }

  open(g: Run, playing: boolean) {
    if (this.g) return
    this.g = g
    this.returnToGame = playing
    this.at('#field-name').textContent = route[g.area]
    this.at('.field-title small').textContent = `Area ${g.area + 1} of ${route.length}`
    const tally = this.root.querySelectorAll('.field-tally span')
    for (const [i, text] of [clock(g.t), '' + g.kills].entries()) {
      tally[i].querySelector('b')!.textContent = text
      tally[i].setAttribute('aria-label', `${['Time', 'Enemies destroyed'][i]}: ${text}`)
    }
    const sites = this.at('.field-sites')
    this.listed = rows(g)
    sites.innerHTML = this.listed.map(() => '<button type="button" data-site></button>').join('')
    this.at('#gear').innerHTML = gear(g)
    this.root.classList.add('open')
    document.documentElement.classList.add('reading-map')
    this.root.showModal()
    this.ready = true
    this.tab(false)
    this.at('#gear').scrollTop = sites.scrollTop = 0
    this.legend()
    this.fit()
    // Keep a pinned destination in view in a short or rotated window.
    this.root.querySelector('[data-site][aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }

  private close() {
    if (!this.g) return
    this.ready = false
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.g = this.sheet = this.spots = this.near = undefined
    this.root.classList.remove('open')
    document.documentElement.classList.remove('reading-map')
    this.root.close()
    if (this.returnToGame) this.resume()
  }

  private tab(upgrades: boolean) {
    this.at('#atlas').hidden = upgrades
    this.at('#gear').hidden = !upgrades
    this.root.classList.toggle('upgrades', upgrades)
    this.glance()
    for (const tab of this.root.querySelectorAll<HTMLButtonElement>('.tab')) {
      const selected = (tab.id === 'gear-tab') === upgrades
      tab.setAttribute('aria-selected', String(selected))
      tab.tabIndex = selected ? 0 : -1
      if (selected) tab.focus({ preventScroll: true })
    }
    if (!upgrades) this.fit()
  }

  /** The row a destination is listed under, if it is. */
  private line(site: Site) {
    const i = this.listed.findIndex((of) => of.includes(site))
    return this.root.querySelectorAll<HTMLButtonElement>('[data-site]')[i] as HTMLButtonElement | undefined
  }

  private legend() {
    const g = this.g!,
      { pin } = g.survey
    // The rows stay as they were when the map was opened, so that none moves from under a finger.
    for (const [i, b] of [...this.root.querySelectorAll<HTMLButtonElement>('[data-site]')].entries()) {
      const { site, tone, colour, html } = row(g, this.listed[i])
      b.dataset.site = site.key
      b.dataset.tone = tone
      b.style.setProperty('--site', colour)
      b.innerHTML = html
      b.setAttribute('aria-pressed', String(site === pin))
    }
    this.at('.field-status').textContent = pin ? `Tracking ${pin.name}` : 'Pick a place to track it'
    this.at('.field-clear').classList.toggle('on', !!pin)
  }

  private track(site: Site) {
    const g = this.g!,
      sheet = this.sheet!
    g.survey.pin = g.survey.pin === site || distance(g.p, site.p) <= site.radius ? undefined : site
    this.legend()
    if (distance(g.p, site.p) <= site.radius) this.at('.field-status').textContent = 'You’re at ' + site.name
    if (sheet.zoom > 1 && g.survey.pin) {
      sheet.x = site.p.x
      sheet.z = site.p.z
    }
    this.line(site)?.scrollIntoView({ block: 'nearest' })
    this.redraw()
    this.save()
  }

  /** Lights one destination in the list and on the map, or none. */
  private glance(site?: Site) {
    if (this.near === site) return
    this.near = site
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-site]'))
      b.classList.toggle('near', !!site && b === this.line(site))
    this.redraw()
  }

  private fit() {
    const g = this.g,
      w = this.canvas.clientWidth,
      h = this.canvas.clientHeight
    if (!this.ready || !g || !w || !h || (this.sheet?.width === w && this.sheet?.height === h)) return
    if (g.map !== this.land) {
      this.land = g.map
      this.ground = g.area < Area.Halls ? coast(g.map, bounds(g)) : undefined
    }
    const old = this.sheet
    this.sheet = new Sheet(w, h, this.ground?.box ?? bounds(g))
    // A turned phone or a resized window keeps the view it had.
    if (old && old.zoom > 1) Object.assign(this.sheet, { x: old.x, z: old.z, zoom: old.zoom })
    this.paint()
  }

  /** Draws the map again before the next frame, however many times it is asked. */
  private redraw() {
    this.spots = undefined
    this.frame ||= requestAnimationFrame(() => this.paint())
  }

  private paint() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.spots = undefined
    if (!this.g || !this.sheet) return
    draw(this.canvas, this.sheet, this.g, this.ground?.path, this.near)
    const level = this.sheet.zoom
    this.canvas.classList.toggle('loose', level > 1)
    for (const el of this.root.querySelectorAll<HTMLButtonElement>('[data-scale]:not([data-scale="me"])'))
      el.setAttribute('aria-disabled', String(el.dataset.scale === 'in' ? level >= 6 : level <= 1))
  }

  /** The destination drawn within reach of a point on the map. */
  private under(x: number, y: number, reach = 22) {
    if (!this.g || !this.sheet) return
    let nearest: Site | undefined
    for (const p of (this.spots ??= markers(this.g, this.sheet))) {
      const delta = Math.hypot(p.x - x, p.y - y)
      if (delta >= reach) continue
      reach = delta
      nearest = p.site
    }
    return nearest
  }

  private zoom(how: string) {
    const s = this.sheet
    if (!s) return
    const { p, survey } = this.g!,
      on = how === 'me' ? p : how === 'in' && s.zoom === 1 ? (survey.pin?.p ?? p) : s
    s.x = on.x
    s.z = on.z
    s.magnify(how === 'all' ? 1 : how === 'me' ? Math.max(s.zoom, 2.5) : s.zoom * (how === 'out' ? 0.625 : 1.6))
    this.redraw()
  }

  private gestures() {
    const canvas = this.canvas,
      contacts = new Map<number, { x: number; y: number }>()
    let dragged = false
    canvas.onwheel = (e) => {
      if (!this.sheet) return
      e.preventDefault()
      const by = clamp(e.deltaY * (e.deltaMode ? 0.12 : 0.0025), -0.55, 0.55)
      const { zoom } = this.sheet
      this.sheet.magnify(zoom * Math.exp(-by), e.offsetX, e.offsetY)
      if (this.sheet.zoom !== zoom) this.redraw()
    }
    canvas.onpointerdown = (e) => {
      if (e.button !== 0) return
      canvas.setPointerCapture(e.pointerId)
      contacts.set(e.pointerId, { x: e.offsetX, y: e.offsetY })
      dragged = contacts.size > 1
    }
    canvas.onpointermove = (e) => {
      const s = this.sheet,
        p = contacts.get(e.pointerId)
      if (s && !p && e.pointerType === 'mouse') {
        const site = this.under(e.offsetX, e.offsetY)
        canvas.classList.toggle('over', !!site)
        this.glance(site)
      }
      if (!s || !p) return
      const x = e.offsetX,
        y = e.offsetY,
        dx = x - p.x,
        dy = y - p.y
      if (!dragged && Math.hypot(dx, dy) < 5) return
      dragged = true
      const other = [...contacts.values()].find((v) => v !== p)
      if (other) {
        const before = Math.hypot(p.x - other.x, p.y - other.y)
        if (before > 4)
          s.magnify((s.zoom * Math.hypot(x - other.x, y - other.y)) / before, (x + other.x) / 2, (y + other.y) / 2)
      }
      if (s.zoom > 1) s.pan(dx / contacts.size, dy / contacts.size)
      p.x = x
      p.y = y
      if (other || s.zoom > 1) this.redraw()
    }
    canvas.onpointerleave = () => this.glance()
    canvas.onlostpointercapture = (e) => void contacts.delete(e.pointerId)
    canvas.onpointerup = (e) => {
      if (!contacts.delete(e.pointerId) || dragged || !this.g || !this.sheet) return
      const site = this.under(e.offsetX, e.offsetY, e.pointerType === 'mouse' ? 22 : 28)
      if (site) this.track(site)
    }
  }

  private keydown(e: KeyboardEvent) {
    if (!this.g) return
    e.stopImmediatePropagation()
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (e.code === 'Escape' || (!e.shiftKey && this.own(e.code))) {
      e.preventDefault()
      if (!e.repeat) this.close()
      return
    }
    if (!e.code.startsWith('Arrow')) return
    e.preventDefault()
    const here = document.activeElement,
      gear = this.at('#gear')
    const across = e.code === 'ArrowRight' || e.code === 'ArrowLeft'
    if (here?.matches('.tab') && across) return this.tab(gear.hidden)
    if (!gear.hidden && !across && gear.scrollHeight > gear.clientHeight + 1) {
      gear.focus({ preventScroll: true })
      if (e.code === 'ArrowUp' && !gear.scrollTop) this.at('#gear-tab').focus()
      else gear.scrollTop += e.code === 'ArrowUp' ? -72 : 72
      return
    }
    const all = [...this.root.querySelectorAll<HTMLButtonElement>('button')].filter(
      (b) => b.getClientRects().length && !b.matches('.field-clear:not(.on)'),
    )
    const next =
      here?.matches('.tab') && e.code === 'ArrowDown' && gear.hidden
        ? (this.at('[data-site][aria-pressed="true"]') ?? this.at('[data-site]'))
        : toward(all, here, e.code)
    next?.focus()
  }
}
