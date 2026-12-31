import './photo.css'
import { toward } from './focus'
import { clamp, hypot } from '../game/math'
import { PhotoLens } from './photoLens'
import { clock, route } from '../game/record'
import type { Run } from '../game/session'
import type { View } from '../render/view'

const icon = (path: string) => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`
const tool = (name: string, label: string, path: string) =>
  `<button type="button" data-tool="${name}" aria-label="${label}" title="${label}">${icon(path)}</button>`

const content = `
  <div class="photo-scene" aria-hidden="true"><i></i></div>
  <button data-tool="show" type="button" aria-label="Show camera tools"></button>
  <header><span><b id="photo-title">Photo mode</b> <small></small></span>
    <div>
      ${tool('place', 'Place on left third', 'M7 4H3v16h4M17 4h4v16h-4M12 9v6')}
      ${tool('preview', 'Hide camera tools', 'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0')}
      ${tool('back', 'Back to pause', 'M5 5l14 14M19 5 5 19')}
    </div>
  </header>
  <footer>
    <p role="status"></p>
    <div class="photo-tools">
      <div>
        ${tool('out', 'Zoom out', 'M5 12h14')}
        <output aria-label="Zoom">1.0×</output>
        ${tool('in', 'Zoom in', 'M5 12h14M12 5v14')}
      </div>
      <div>
        ${tool('up', 'Raise focus', 'M5 12l7-7 7 7M12 5v14M5 21h14')}
        ${tool('down', 'Lower focus', 'M5 12l7 7 7-7M12 19V5M5 3h14')}
      </div>
      <div>
        ${tool('grid', 'Composition grid', 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18')}
        ${tool('reset', 'Reset camera', 'M4 4v6h6M4.3 10a8 8 0 1 1 .6 6')}
      </div>
      <button data-tool="save" type="button">${icon('M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0')}Save PNG</button>
    </div>
  </footer>`

interface Session {
  g: Run
  view: View
  lens: PhotoLens
  guide: View['guide']
  spy: View['spy']
  scale: number
}

// Over the frozen scene. Pointer moves change the lens as often as they arrive, but only
// the next animation frame paints it. At rest there is no drawing work.
export class Photo {
  private root = document.createElement('dialog')
  private session?: Session
  private changed = false
  private pending = false
  private grid = false
  private shift = 0
  private points = new Map<number, { x: number; y: number }>()
  private button = (name: string) => this.root.querySelector<HTMLButtonElement>(`[data-tool="${name}"]`)!
  private status: HTMLElement
  private message = 0
  private hint = ''

  constructor() {
    const root = this.root
    root.className = 'photo'
    root.setAttribute('aria-labelledby', 'photo-title')
    root.innerHTML = content
    document.body.append(root)
    this.status = root.querySelector('p')!
    root.addEventListener('cancel', (e) => {
      e.preventDefault()
      this.back()
    })
    root.addEventListener('click', (e) => {
      const name = (e.target as Element).closest('button')?.dataset.tool
      if (name) this.use(name)
    })
    window.addEventListener('keydown', (e) => this.keydown(e), true)
    window.addEventListener('resize', () => {
      this.changed = true
    })
    const scene = root.querySelector<HTMLElement>('.photo-scene')!
    scene.addEventListener('pointerdown', (e) => {
      if (e.button || this.points.size >= 2) return
      scene.setPointerCapture(e.pointerId)
      this.points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    })
    scene.addEventListener('pointermove', (e) => {
      const before = this.points.get(e.pointerId)
      if (!before || !this.session) return
      const lens = this.session.lens
      if (this.points.size > 1) {
        const other = [...this.points.values()].find((p) => p !== before)!
        const start = hypot(before.x - other.x, before.y - other.y)
        if (start > 8) lens.magnify(hypot(e.clientX - other.x, e.clientY - other.y) / start)
      } else {
        const step = 3.6 / Math.min(innerWidth, innerHeight)
        lens.turn((e.clientX - before.x) * step, (e.clientY - before.y) * step * 0.6)
      }
      before.x = e.clientX
      before.y = e.clientY
      this.changed = true
    })
    scene.addEventListener('lostpointercapture', (e) => this.points.delete(e.pointerId))
    scene.addEventListener(
      'wheel',
      (e) => {
        if (!this.session) return
        e.preventDefault()
        const unit = e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 120 : 1
        this.session.lens.magnify(Math.exp(clamp(-e.deltaY * unit * 0.002, -0.5, 0.5)))
        this.changed = true
      },
      { passive: false },
    )
  }
  get active() {
    return !!this.session
  }
  open(g: Run, view: View) {
    if (this.session) return
    this.session = { g, view, lens: new PhotoLens(g), guide: view.guide, spy: view.spy, scale: view.scale }
    this.root.querySelector('small')!.textContent = `${route[g.area]}  ·  ${clock(g.t)}`
    this.status.textContent = this.hint = ''
    this.message = 0
    this.grid = false
    this.button('grid').setAttribute('aria-pressed', 'false')
    this.root.classList.remove('ruled', 'preview')
    this.place(0)
    this.root.showModal()
    document.documentElement.classList.add('taking-photo')
    this.button('save').focus({ preventScroll: true })
    view.guide = undefined
    if (view.scale !== 1) {
      view.scale = 1
      view.resize()
    }
    this.draw(this.session)
  }
  private preview(on: boolean) {
    this.points.clear()
    this.root.classList.toggle('preview', on)
    this.button(on ? 'show' : 'preview').focus({ preventScroll: true })
  }
  private place(shift: number) {
    this.shift = shift
    const b = this.button('place')
    b.title = shift === 0 ? 'Place on left third' : shift > 0 ? 'Place on right third' : 'Centre subject'
    b.setAttribute('aria-label', b.title)
    b.querySelector('path')!.setAttribute('d', 'M7 4H3v16h4M17 4h4v16h-4M' + (12 - shift * 24) + ' 9v6')
  }
  private back() {
    if (!this.session) return
    if (this.root.classList.contains('preview')) return this.preview(false)
    const { g, view, guide, spy, scale } = this.session
    this.session = undefined
    this.points.clear()
    view.guide = guide
    view.spy = spy
    if (view.scale !== scale) {
      view.scale = scale
      view.resize()
    }
    // Return the frozen game view and its projection before revealing the menu, even
    // if the next animation frame is still waiting for a large photograph to draw.
    view.render(g, 0)
    document.documentElement.classList.remove('taking-photo')
    this.root.close()
  }
  private use(name: string) {
    const s = this.session
    if (!s) return
    if (name === 'back') return this.back()
    if (name === 'preview' || name === 'show') return this.preview(name === 'preview')
    if (name === 'save') return this.save(s)
    if (name === 'grid') {
      this.grid = !this.grid
      this.root.classList.toggle('ruled', this.grid)
      this.button('grid').setAttribute('aria-pressed', String(this.grid))
      return
    }
    if (name === 'reset') {
      s.lens = new PhotoLens(s.g)
      this.place(0)
    }
    if (name === 'place') this.place(this.shift === 0 ? 1 / 6 : this.shift > 0 ? -1 / 6 : 0)
    if (name === 'up' || name === 'down') s.lens.lift(name === 'up' ? 0.2 : -0.2)
    if (name === 'in' || name === 'out') s.lens.magnify(name === 'in' ? 1.2 : 1 / 1.2)
    this.changed = true
  }
  private keydown(e: KeyboardEvent) {
    if (!this.session) return
    e.stopImmediatePropagation()
    if (e.altKey || e.metaKey || e.ctrlKey) return
    const key = e.code
    if (this.root.classList.contains('preview')) {
      if (key === 'Escape' || key === 'KeyH') {
        e.preventDefault()
        if (!e.repeat) this.preview(false)
      }
      return
    }
    if (key.startsWith('Arrow')) {
      e.preventDefault()
      const buttons = [...this.root.querySelectorAll('button')].filter((b) => b.getClientRects().length)
      toward(buttons, document.activeElement, key)?.focus({ preventScroll: true })
      return
    }
    const action: Record<string, string> = {
      Escape: 'back',
      KeyG: 'grid',
      KeyR: 'reset',
      KeyH: 'preview',
      KeyF: 'place',
      Equal: 'in',
      Minus: 'out',
      NumpadAdd: 'in',
      NumpadSubtract: 'out',
      PageUp: 'up',
      PageDown: 'down',
    }
    if (action[key]) {
      e.preventDefault()
      if (!e.repeat || !['Escape', 'KeyG', 'KeyR', 'KeyH', 'KeyF'].includes(key)) this.use(action[key])
    } else if (['KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(key)) {
      e.preventDefault()
      this.session.lens.turn(
        (Number(key === 'KeyD') - Number(key === 'KeyA')) * 0.09,
        (Number(key === 'KeyW') - Number(key === 'KeyS')) * 0.05,
      )
      this.changed = true
    } else if (e.repeat && (key === 'Enter' || key === 'Space')) e.preventDefault()
  }
  frame(dt: number, stick: { x: number; y: number } | undefined) {
    const s = this.session
    if (!s) return
    if (stick && (stick.x || stick.y)) {
      s.lens.turn(stick.x * dt * 2.2, -stick.y * dt * 1.2)
      this.changed = true
    }
    const touch = document.documentElement.classList.contains('touch')
    const hint = stick
      ? 'Right stick to orbit · D-pad for tools'
      : touch
        ? 'Drag to orbit · Pinch to zoom'
        : 'Drag or WASD to orbit · Scroll to zoom'
    if (performance.now() >= this.message && this.hint !== hint) this.status.textContent = this.hint = hint
    if (this.changed) this.draw(s)
  }
  private draw({ lens, view, g }: Session) {
    view.spy = { ...lens.frame(innerWidth / innerHeight), shift: this.shift }
    const output = this.root.querySelector('output')!,
      value = lens.zoom.toFixed(1) + '×'
    if (output.value !== value) output.value = value
    view.render(g, 0)
    this.changed = false
  }
  private save(s: Session) {
    if (this.pending) return
    this.pending = true
    const note = (text: string) => {
      if (this.session !== s) return
      this.hint = ''
      this.message = performance.now() + 2600
      this.status.textContent = text
    }
    // WebGL discards the canvas after compositing. Read it in this paint, without the
    // HTML controls or guides and without keeping a full-size buffer during play.
    if (this.changed) this.draw(s)
    else s.view.post.present()
    const canvas = s.view.renderer.domElement
    const size = `${canvas.width} × ${canvas.height}`
    const name = `the-final-swarm-${route[s.g.area].toLowerCase().replaceAll(' ', '-')}-${Math.floor(s.g.t)}.png`
    note('Preparing PNG…')
    try {
      canvas.toBlob((blob) => {
        this.pending = false
        if (!blob) return note('Could not save PNG')
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = name
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(link.href), 15000)
        note(`PNG ready · ${size}`)
      }, 'image/png')
    } catch {
      this.pending = false
      note('Could not save PNG')
    }
  }
}
