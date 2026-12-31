import { coast, waver } from './atlasLand'
import type { Landscape, Prop } from './map'
import { Area } from '../game/ids'
import { clamp, cos, max, min, PI, sin, TAU } from '../game/math'
import type { Run } from '../game/session'
import { siteState, type Bearing, type Site } from '../game/survey'

// The compass, trail and pins use one projection. On a wide screen a long level runs left to right.
type Point = { x: number; z: number }
export { coast }
type Pen = CanvasRenderingContext2D
const ivory = '#f8edcf',
  mint = '#7dfbd6'
const pinColour = '#ffbf66'
const symbols: Record<Bearing, [colour: string, path: string]> = {
  gate: [ivory, 'M3 20V4h18v16h-4V8H7v12z M9 20v-8l6-2v10z'],
  alarm: ['#ff996f', 'M5 15l2-7 3-2 1-3h2l1 3 3 2 2 7 3 3H2z M9 19h6l-1 2h-4z'],
  rig: [
    ivory,
    'M8 2h8l1 7H7z M10.4 10.4h3.2v7L12 22.5l-1.6-5z M6 7.4L1 21h3l4-10.4H6.6z M18 7.4L23 21h-3l-4-10.4h1.4z',
  ],
  place: [ivory, 'M2 20l8-16h3l3 7 2-2 5 11z M8 13l3-2 3 2-3-6z'],
}
const tickMark = 'M2 12l3-3 5 5L20 4l3 3-13 13z'
const pictures: Record<string, string> = {
  trawler: 'M1 13h22l-5 7H6z M6 12V7h5V3h2v4h4v5h-3V9h-5v3z M3 21h18v2H3z',
  ringfort: 'M2 18V9l5-4h10l5 4v9l-8 3v-6h-4v6z M5 10l5 2h4l5-2-3-2H8z',
  tomb: 'M1 9l5-5h13l4 5-1 2H2z M5 12h5v9H3z M14 12h5l2 9h-7z',
  cave: 'M1 19L4 8l6-5 8 2 5 14h-6l-2-7-4-2-3 4-1 5z M8 20l3-2 5 2-4 2z',
  leviathan: 'M11 2h2v3l5 1 3 6-1 5-3-6-4-2v4l3 1 1 7-4-4v5h-2v-5l-4 4 1-7 3-1V9l-4 2-3 6-1-5 3-6 5-1z',
  hold: 'M1 10l10 3-3 6-4-2z M11 20l4-9 8-2-2 9z M5 9V5h5v6z M16 9l1-7 2 2-1 5z',
  garden: 'M12 21L5 16 4 9l6 2 2 5 1-8 7-5-1 10-5 4v4z M2 22v-2h20v2z',
  street: 'M1 11L12 2l11 9h-3v10h-6v-7h-4v7H4V11z',
  plant:
    'M11 1h2v5l4-3 1 2-5 4v2l3-2 1-4 2 1-1 3 4-1v3l-7 1 7 2v3l-7-2-2-1v2l5 4-2 2-3-3v4h-2v-4l-4 3-2-2 6-4v-2l-9 3v-3l7-2-7-1V8l7 2 2 1V9L6 5l1-2 4 3z',
}
export function symbol(site: Site, done: boolean) {
  const [colour, path] = symbols[site.kind]
  return { colour: done ? '#a9bfb0' : colour, path: done ? tickMark : (pictures[site.key] ?? path) }
}

export class Sheet {
  x = 0
  z = 0
  across = false
  zoom = 1
  scale = 1
  constructor(
    public width: number,
    public height: number,
    public box: ReturnType<typeof bounds>,
  ) {
    const { x0, x1, z0, z1 } = box
    this.x = (x0 + x1) / 2
    this.z = (z0 + z1) / 2
    const w = x1 - x0,
      d = z1 - z0
    this.across = d > w && width > height * 1.12
    const room = max(24, min(48, height * 0.105))
    this.scale = max(0.05, min((width - 2 * room) / (this.across ? d : w), (height - 2 * room) / (this.across ? w : d)))
  }
  get k() {
    return this.scale * this.zoom
  }
  project({ x, z }: Point) {
    const u = (x - this.x) * this.k,
      v = (z - this.z) * this.k
    return { x: this.width / 2 + (this.across ? -v : u), y: this.height / 2 + (this.across ? u : v) }
  }
  pan(dx: number, dy: number) {
    const { x0, x1, z0, z1 } = this.box
    this.x = clamp(this.x - (this.across ? dy : dx) / this.k, x0, x1)
    this.z = clamp(this.z - (this.across ? -dx : dy) / this.k, z0, z1)
  }
  magnify(next: number, x = this.width / 2, y = this.height / 2) {
    const old = this.zoom
    this.zoom = clamp(next, 1, 6)
    if (this.zoom === 1) {
      const { x0, x1, z0, z1 } = this.box
      this.x = (x0 + x1) / 2
      this.z = (z0 + z1) / 2
    } else this.pan((x - this.width / 2) * (1 - this.zoom / old), (y - this.height / 2) * (1 - this.zoom / old))
  }
}

/** Include the player even when well off the road, and leave the whole of the indoor deck in view. */
export function bounds(g: Run) {
  let x0 = g.p.x,
    x1 = x0,
    z0 = g.p.z,
    z1 = z0
  const include = (x: number, z: number, w = 0, d = w) => {
    x0 = min(x0, x - w)
    z0 = min(z0, z - d)
    x1 = max(x1, x + w)
    z1 = max(z1, z + d)
  }
  const m = g.map
  for (const s of m.path) include(s.x, s.z)
  for (const { knots } of m.spurs) for (const [x, n] of knots) include(x, -n)
  for (const r of m.rooms)
    include(r.x, r.z, Math.abs(r.c * r.w) + Math.abs(r.s * r.d), Math.abs(r.c * r.d) + Math.abs(r.s * r.w))
  for (const { p } of g.survey.sites) include(p.x, p.z)
  include(m.goal.x, m.goal.z)
  return { x0: x0 - 8, x1: x1 + 8, z0: z0 - 8, z1: z1 + 8 }
}

/** The corner under the zoom buttons is kept clear of marks and lettering. */
const corner = ({ width: w, height: h }: Sheet) => (w >= 560 && h >= 260 ? { w: 185, h: 60 } : { w: 152, h: 52 })

const shapes = new Map<string, Path2D>()
function shape(path: string) {
  let cut = shapes.get(path)
  if (!cut) shapes.set(path, (cut = new Path2D(path)))
  return cut
}

/** On a small screen, fan nearby marks apart. The same centres are used for drawing and taps.
 */
export function markers(g: Run, sheet: Sheet) {
  const here = sheet.project(g.p),
    { width: w, height: h } = sheet
  const taken = [{ ...here, radius: 15 }]
  const sites = g.survey.sites.slice().sort((a, b) => Number(b === g.survey.pin) - Number(a === g.survey.pin))
  const small = min(w, h) < 320 || sheet.k < 0.75
  const keep = corner(sheet)
  return sites.map((site) => {
    const spot = sheet.project(site.p)
    const radius = site === g.survey.pin ? 20 : small ? 12 : 14
    const room = (x: number, y: number) =>
      x > radius &&
      x < w - radius &&
      y > radius &&
      y < h - radius &&
      !(x < keep.w + radius && y > h - keep.h - radius) &&
      taken.every((p) => Math.hypot(x - p.x, y - p.y) >= p.radius + radius + 3)
    let { x, y } = spot
    if (x > 0 && x < w && y > 0 && y < h && !room(x, y)) {
      search: for (let r = 4; r <= 88; r += 4)
        for (let i = 0; i < 24; i++) {
          const u = x + r * cos((i * TAU) / 24),
            v = y + r * sin((i * TAU) / 24)
          if (room(u, v)) {
            x = u
            y = v
            break search
          }
        }
    }
    taken.push({ x, y, radius })
    return { site, x, y, spot, small }
  })
}

const dark = '#0d1b1f',
  chalk = '#d9d3b9'

type Box = { x: number; z: number; c: number; s: number; w: number; d: number }
const standing = (p: Prop, wide = 0): Box => ({
  x: p.p.x,
  z: p.p.z,
  c: cos(p.yaw),
  s: sin(p.yaw),
  w: max(p.w / 2, wide),
  d: p.d / 2,
})

// A box as a hand would trace it: its corners a little out, its sides not quite straight.
function trace(path: Path2D, { x, z, c, s, w, d }: Box, k: number) {
  const corners = [
    [-w, -d],
    [w, -d],
    [w, d],
    [-w, d],
  ]
  corners.forEach(([u, v], i) => {
    const [a, b] = corners[(i + 1) % 4],
      steps = max(1, Math.round((Math.hypot(a - u, b - v) * k) / 26))
    for (let n = 0; n < steps; n++) {
      const p = u + ((a - u) * n) / steps,
        q = v + ((b - v) * n) / steps
      const [e, f] = waver(x + p * c - q * s, z + p * s + q * c, 1.5 / k)
      if (i || n) path.lineTo(e, f)
      else path.moveTo(e, f)
    }
  })
  path.closePath()
}

/** The place in outline: its coast and its houses, or its walls. */
function outline(c: Pen, m: Landscape, k: number, land?: Path2D) {
  c.lineJoin = c.lineCap = 'round'
  c.strokeStyle = chalk
  c.fillStyle = dark
  const boxes = (of: Box[]) => {
    const path = new Path2D()
    for (const r of of) trace(path, r, k)
    return path
  }
  // Drawn round first and filled after, so that what overlaps has one line round all of it.
  const round = (path: Path2D) => {
    c.lineWidth = 4.6 / k
    c.stroke(path)
    c.fill(path)
  }
  if (land) {
    const over = boxes(m.props.filter((p) => p.kind === 'jetty' || p.kind === 'bridge').map((p) => standing(p, 6 / k)))
    c.lineWidth = 4.6 / k
    c.stroke(over)
    c.stroke(land)
    c.fill(land, 'evenodd')
    c.fill(over)
    if (m.area !== Area.Village) return
    c.lineWidth = 1.6 / k
    c.stroke(boxes(m.props.filter((p) => ['cottage', 'gutted', 'belfry'].includes(p.kind)).map((p) => standing(p))))
    return
  }
  round(boxes(m.rooms))
  c.lineWidth = 1.8 / k
  c.stroke(boxes(m.holes))
  // The shelving is a maze, so its walls are the map. Everywhere else the rooms are enough.
  if (m.area !== Area.Chamber) return
  const shelves = m.blocks.filter(
    (r) =>
      r.bottom < 2 &&
      r.top > 1.5 &&
      Math.abs(r.x - m.boss.x) < 38 &&
      r.z > m.boss.z - 27 &&
      r.z < m.boss.z + 42 &&
      max(r.w, r.d) < 50,
  )
  // One line down the middle of each, long enough to meet the next one at a corner.
  c.beginPath()
  for (const { x, z, c: a, s: b, w, d } of shelves) {
    if (max(w, d) < 1.25 * min(w, d)) continue
    const far = max(w, d) + min(w, d) * 0.6,
      [u, v] = w > d ? [far * a, far * b] : [-far * b, far * a]
    c.moveTo(x - u, z - v)
    c.lineTo(x + u, z + v)
  }
  c.lineWidth = 1.8 / k
  c.stroke()
}

function line(c: Pen, points: Point[], wide: number, colour: string) {
  c.beginPath()
  let prev: Point | undefined
  for (const p of points) {
    // A fall that put the player back on safe ground must not draw a shortcut over the sea.
    if (!prev || Math.hypot(p.x - prev.x, p.z - prev.z) > 22) c.moveTo(p.x, p.z)
    else c.lineTo(p.x, p.z)
    prev = p
  }
  c.lineWidth = wide
  c.strokeStyle = colour
  c.stroke()
}

function roads(c: Pen, g: Run, k: number) {
  const m = g.map
  c.lineJoin = c.lineCap = 'round'
  c.beginPath()
  c.moveTo(m.start.x, m.start.z)
  for (const s of m.path) c.lineTo(s.x + s.dx, s.z + s.dz)
  c.lineWidth = 3 / k
  c.strokeStyle = mint
  c.setLineDash([7 / k, 8 / k])
  c.stroke()
  c.setLineDash([])
  // Where they have been fills the route in, and leaves it only where they did.
  const trail = [...g.survey.trail, [g.p.x, g.p.z]].map(([x, z]) => {
    const { dist, along } = m.route(x, z)
    return dist < 9 ? m.along(along) : { x, z }
  })
  line(c, trail, 9 / k, dark)
  line(c, trail, 3.6 / k, mint)
}

// A mark is the outline of its picture, on a patch of the dark so that no line runs through it.
function pin(c: Pen, g: Run, site: Site, small: boolean, pinned: boolean, lit: boolean) {
  const done = ['Freed', 'Cleared'].includes(siteState(g, site))
  const { colour, path } = symbol(site, done)
  const minor = site.kind === 'rig' || site.kind === 'alarm'
  const size = (minor ? 0.74 : 1.1) * (small ? 0.86 : 1.05) * (pinned || lit ? 1.25 : 1)
  c.scale(size, size)
  c.translate(-12, -12)
  c.lineJoin = c.lineCap = 'round'
  c.lineWidth = 9
  c.strokeStyle = c.fillStyle = dark
  c.stroke(shape(path))
  c.fill(shape(path))
  c.lineWidth = 1.7 / size
  c.strokeStyle = pinned ? pinColour : colour
  c.stroke(shape(path))
}

interface Plate {
  x0: number
  y0: number
  x1: number
  y1: number
}
const meet = (a: Plate, b: Plate) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

/** Name the gate and the places, and whatever is chosen, wherever there is room beside them. */
function lettering(c: Pen, g: Run, sheet: Sheet, points: ReturnType<typeof markers>, highlight?: Site) {
  const { width: w, height: h } = sheet,
    here = sheet.project(g.p),
    keep = corner(sheet),
    marked = g.survey.pin
  const around = (x: number, y: number, r: number) => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r })
  const taken: Plate[] = [
    { x0: 0, y0: h - keep.h, x1: keep.w, y1: h },
    around(here.x, here.y, 14),
    ...points.map(({ x, y }) => around(x, y, 12)),
  ]
  // Where the route runs, a few steps apart, so that names can stand beside it.
  const way: { x: number; y: number }[] = []
  for (const l of g.map.path) {
    const steps = Math.ceil((l.len * sheet.k) / 9)
    for (let i = 0; i <= steps; i++)
      way.push(sheet.project({ x: l.x + (l.dx * i) / steps, z: l.z + (l.dz * i) / steps }))
  }
  const rank = (s: Site) =>
    s === highlight ? 0 : s === marked ? 1 : s.kind === 'place' ? 2 : s.kind === 'gate' ? 3 : 4
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  c.lineJoin = 'round'
  const size = min(w, h) < 420 ? 14 : 17
  c.font = `700 ${size}px Texturina, serif`
  for (const { site, x: u, y: v } of points.slice().sort((a, b) => rank(a.site) - rank(b.site))) {
    const n = rank(site)
    if (n === 4 || u < 0 || u > w || v < 0 || v > h) continue
    const hw = c.measureText(site.name).width / 2 + 3,
      hh = size * 0.62,
      gap = 16 + hh,
      side = 19 + hw,
      mid = clamp(u, hw + 7, w - hw - 7)
    const places = [
      [mid, v + gap],
      [mid, v - gap],
      [u + side, v],
      [u - side, v],
      [u + side - 8, v + gap - 6],
      [u - side + 8, v + gap - 6],
      [u + side - 8, v - gap + 6],
      [u - side + 8, v - gap + 6],
      [mid, v + gap + 14],
      [mid, v - gap - 14],
    ]
    let spot: number[] | undefined,
      least = Infinity
    for (const [x, y] of places) {
      if (x < hw + 6 || x > w - hw - 6 || y < hh + 6 || y > h - hh - 6) continue
      const mine = { x0: x - hw, y0: y - hh, x1: x + hw, y1: y + hh }
      // The buttons and the player come first in the list: never over those.
      const cost =
        taken.reduce((sum, t, i) => sum + (meet(t, mine) ? (i < 2 ? 1000 : 10) : 0), 0) +
        (way.some((q) => Math.abs(q.x - x) < hw && Math.abs(q.y - y) < hh) ? 1 : 0)
      if (cost < least) {
        least = cost
        spot = [x, y]
      }
    }
    // The one being pointed at is always named, if need be over another mark.
    if (!spot || least >= (n < 2 ? 1000 : 10)) continue
    const [x, y] = spot
    taken.push({ x0: x - hw - 3, y0: y - hh - 2, x1: x + hw + 3, y1: y + hh + 2 })
    c.lineWidth = 4.5
    c.strokeStyle = dark
    c.strokeText(site.name, x, y + size * 0.33)
    c.fillStyle = site === marked ? pinColour : ivory
    c.fillText(site.name, x, y + size * 0.33)
  }
}

/** Draw the map. `highlight` is a destination being hovered over or focused elsewhere: it is bigger and named first. */
export function draw(canvas: HTMLCanvasElement, sheet: Sheet, g: Run, land?: Path2D, highlight?: Site) {
  const { width: w, height: h, k, across } = sheet
  const dpr = min(devicePixelRatio || 1, 2),
    wide = Math.round(w * dpr),
    high = Math.round(h * dpr)
  if (canvas.width !== wide) canvas.width = wide
  if (canvas.height !== high) canvas.height = high
  const c = canvas.getContext('2d')!
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.fillStyle = dark
  c.fillRect(0, 0, w, h)
  c.save()
  c.translate(w / 2, h / 2)
  if (across) c.rotate(PI / 2)
  c.scale(k, k)
  c.translate(-sheet.x, -sheet.z)
  outline(c, g.map, k, land)
  roads(c, g, k)
  c.restore()
  const here = sheet.project(g.p),
    marked = g.survey.pin,
    points = markers(g, sheet)
  const to = points.find((p) => p.site === marked)
  if (to) {
    c.beginPath()
    c.moveTo(here.x, here.y)
    c.lineTo(to.x, to.y)
    c.setLineDash([5, 7])
    c.lineWidth = 2.5
    c.strokeStyle = pinColour
    c.stroke()
    c.setLineDash([])
  }
  // Whatever is chosen lies over its neighbours.
  const over = (s: Site) => (s === highlight ? 2 : s === marked ? 1 : 0)
  for (const { x, y, site, small } of points.slice().sort((a, b) => over(a.site) - over(b.site))) {
    c.save()
    c.translate(x, y)
    pin(c, g, site, small, site === marked, site === highlight)
    c.restore()
  }
  lettering(c, g, sheet, points, highlight)
  c.save()
  c.translate(here.x, here.y)
  c.rotate(g.viewYaw + (across ? PI / 2 : 0))
  const arrow = shape('M0 -15L10.5 11L0 6L-10.5 11Z')
  c.lineJoin = 'round'
  c.lineWidth = 6
  c.strokeStyle = dark
  c.stroke(arrow)
  c.fillStyle = mint
  c.fill(arrow)
  c.restore()
}
