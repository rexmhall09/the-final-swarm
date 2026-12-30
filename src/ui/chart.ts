import { brushwork, grounds, ink, ivory, plan, rose, shape, vignettes, type Pen } from './atlasArt'
import { relief, type Land } from './atlasLand'
import type { Landscape } from './map'
import { clamp, cos, hash, max, min, PI, sin, TAU } from '../game/math'
import type { Run } from '../game/session'
import { siteState, type Bearing, type Site } from '../game/survey'

// The compass, trail and pins use one projection. On a wide screen a long level runs left to right.
type Point = { x: number; z: number }
export { relief }
export const pinColour = '#ffbf66'
export const symbols: Record<Bearing, [colour: string, path: string]> = {
  gate: ['#9ceadd', 'M3 20V4h18v16h-4V8H7v12z M9 20v-8l6-2v10z'],
  alarm: ['#ff996f', 'M5 15l2-7 3-2 1-3h2l1 3 3 2 2 7 3 3H2z M9 19h6l-1 2h-4z'],
  rig: [
    '#ebc794',
    'M8 2h8l1 7H7z M10.4 10.4h3.2v7L12 22.5l-1.6-5z M6 7.4L1 21h3l4-10.4H6.6z M18 7.4L23 21h-3l-4-10.4h1.4z',
  ],
  place: ['#e8ead6', 'M2 20l8-16h3l3 7 2-2 5 11z M8 13l3-2 3 2-3-6z'],
}
export const tickMark = 'M2 12l3-3 5 5L20 4l3 3-13 13z'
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
  return { colour: done ? '#acdebb' : colour, path: done ? tickMark : (pictures[site.key] ?? path) }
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

/** The corners kept clear of marks and lettering: the rose, the zoom buttons (185 x 60 on a large map, 152 x 52 on
 * a small one) and the scale. */
export function corners({ width: w, height: h }: Sheet) {
  const large = w >= 560 && h >= 260
  const roomy = large && h >= 420
  return {
    rose: roomy ? { w: 108, h: 112, r: 36 } : { w: 66, h: 68, r: 19 },
    zoom: large ? { w: 185, h: 60 } : { w: 152, h: 52 },
    scale: { w: 112, h: 44 },
  }
}

/** On a small screen, fan nearby marks apart. The same centres are used for drawing and taps.
 * The thin leader from a displaced mark still ends at the exact spot on the ground. */
export function markers(g: Run, sheet: Sheet) {
  const here = sheet.project(g.p),
    { width: w, height: h } = sheet
  const taken = [{ ...here, radius: 15 }]
  const sites = g.survey.sites.slice().sort((a, b) => Number(b === g.survey.pin) - Number(a === g.survey.pin))
  const small = min(w, h) < 320 || sheet.k < 0.75
  const keep = corners(sheet)
  return sites.map((site) => {
    const spot = sheet.project(site.p)
    const radius = site === g.survey.pin ? 20 : small ? 12 : 14
    const room = (x: number, y: number) =>
      x > radius &&
      x < w - radius &&
      y > radius &&
      y < h - radius &&
      !(x < keep.rose.w + radius && y < keep.rose.h + radius) &&
      !(x < keep.zoom.w + radius && y > h - keep.zoom.h - radius) &&
      !(x > w - keep.scale.w - radius && y > h - keep.scale.h - radius) &&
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

const sepiaEdge = '#54452fa8',
  sea = '#1d4f58',
  dark = '#14363e'

function outdoors(c: Pen, m: Landscape, land: Land, k: number) {
  const px = 1 / k
  c.lineJoin = c.lineCap = 'round'
  // The sea shelves in flat washes, each with a fine line drawn round it.
  for (const [i, wash] of ['#5f9d9a24', '#6fada32b', '#86c0b033'].entries()) {
    const shoal = land.shoals[2 - i]
    c.fillStyle = wash
    c.fill(shoal, 'evenodd')
    c.strokeStyle = ['#b9dccb2e', '#c4e3d048', '#d3ecd766'][i]
    c.lineWidth = 0.9 * px
    c.stroke(shoal)
  }
  for (const [wide, colour] of [
    [13, '#d8f0dd24'],
    [7.5, '#e6f5e252'],
    [3.8, '#f6f3daf2'],
  ] as const) {
    c.lineWidth = wide * px
    c.strokeStyle = colour
    c.stroke(land.coast)
  }
  c.save()
  c.clip(land.coast, 'evenodd')
  c.drawImage(land.page, land.x0, land.z0, land.w, land.h)
  c.lineWidth = 0.8 * px
  c.strokeStyle = '#5b4a3040'
  c.stroke(land.contours)
  c.lineWidth = clamp(0.32, 0.75 * px, 1.3 * px)
  c.strokeStyle = '#46392766'
  c.stroke(land.hachures)
  // A darker wash gathered along the inside of the coast.
  for (const wide of [15, 8]) {
    c.lineWidth = wide * px
    c.strokeStyle = '#4c422a1c'
    c.stroke(land.coast)
  }
  c.restore()
  c.lineWidth = 1.1 * px
  c.strokeStyle = '#3c3524'
  c.stroke(land.coast)
  grounds(c, m, k)
  // Side paths, in dots.
  c.beginPath()
  for (const { knots } of m.spurs) knots.forEach(([x, n], i) => (i ? c.lineTo(x, -n) : c.moveTo(x, -n)))
  c.lineCap = 'round'
  for (const [wide, colour] of [
    [3.6, sepiaEdge],
    [2, '#f7e9c4'],
  ] as const) {
    c.setLineDash([0.01 * px, 5.4 * px])
    c.lineWidth = wide * px
    c.strokeStyle = colour
    c.stroke()
  }
  c.setLineDash([])
}

// Small swells in the open water, level on the page whichever way the sheet is turned.
function swells(c: Pen, sheet: Sheet, land: Land) {
  const { width: w, height: h, k } = sheet
  const gap = 58 / 2 ** Math.round(Math.log2(k)),
    reach = Math.hypot(w, h) / k / 2 + gap
  c.beginPath()
  for (let i = Math.floor((sheet.x - reach) / gap); i * gap < sheet.x + reach; i++)
    for (let j = Math.floor((sheet.z - reach) / gap); j * gap < sheet.z + reach; j++) {
      if (hash(i, j) > 0.36) continue
      const p = { x: (i + hash(i, j + 91)) * gap, z: (j + hash(i + 37, j)) * gap }
      if (land.offing(p.x, p.z) * k < 34) continue
      const { x, y } = sheet.project(p),
        r = 4 + 3 * hash(j, i)
      for (const [dx, dy, n] of [
        [0, 0, 3],
        [r * 1.4, 5, 2],
      ]) {
        c.moveTo(x + dx, y + dy)
        for (let a = 0; a < n; a++)
          c.quadraticCurveTo(x + dx + (a + 0.5) * r, y + dy - r * 0.75, x + dx + (a + 1) * r, y + dy)
      }
    }
  c.lineCap = c.lineJoin = 'round'
  c.lineWidth = 1.1
  c.strokeStyle = '#bcdccb4d'
  c.stroke()
}

// The names the plans give their rooms, by where the lettering stands: east and north, as they were built.
const rooms: Record<number, [name: string, east: number, north: number][]> = {
  3: [
    ['Goods dock', -23, -53],
    ['Cage store', 19, -53],
    ['Cold Rows', 0, 58],
    ['Rack farm', -51, 48],
    ['Battery store', 43, 44],
    ['Chiller gallery', -30, 95],
    ['Taken Rows', -62, 128],
    ['Spent annex', -106, 124],
    ['Watch room', -45, 184],
    ['Heart Hall', -62, 232],
  ],
  4: [
    ['Parts store', 0, -44],
    ['Cold room', 44, -46],
    ['Casting hall', -22, 90],
    ['Press deck', 38, 56],
    ['Pattern shop', 64, 111],
    ['Mending room', -63, 101],
    ['Shelving', 14, 150],
  ],
  5: [
    ['Docking throat', 0, -127],
    ['Outer nave', 0, -40],
    ['Nave', 0, 140],
    ['Overlook', 0, 296],
    ['Rookery', -72, 440],
    ['Garrison', 74, 440],
  ],
}

/** Everything that stays put while the pointer moves over the map: the sea, the land and what stands on it. */
function base(c: Pen, sheet: Sheet, m: Landscape, land?: Land) {
  const { width: w, height: h, k, across } = sheet
  c.fillStyle = land ? sea : dark
  c.fillRect(0, 0, w, h)
  const world = (paint: () => void) => {
    c.save()
    c.translate(w / 2, h / 2)
    if (across) c.rotate(PI / 2)
    c.scale(k, k)
    c.translate(-sheet.x, -sheet.z)
    paint()
    c.restore()
  }
  if (land) {
    swells(c, sheet, land)
    world(() => outdoors(c, m, land, k))
  } else world(() => plan(c, m, k, across ? [1, -1] : [1, 1]))
  vignettes(c, m, k, w, h, across, (p) => sheet.project(p))
  // The same brush went over the whole sheet, and moves with it.
  const strokes = c.createPattern(brushwork(), 'repeat')!,
    o = sheet.project({ x: 0, z: 0 })
  strokes.setTransform(new DOMMatrix().translate(o.x % 768, o.y % 512))
  c.fillStyle = strokes
  c.fillRect(0, 0, w, h)
}

function rounded(c: Pen, points: Point[], radius: number) {
  c.moveTo(points[0].x, points[0].z)
  const gap = (i: number) => Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z)
  for (let i = 1; i + 1 < points.length; i++)
    c.arcTo(points[i].x, points[i].z, points[i + 1].x, points[i + 1].z, min(radius, gap(i) * 0.4, gap(i + 1) * 0.4))
  const end = points[points.length - 1]
  c.lineTo(end.x, end.z)
}

function roads(c: Pen, g: Run, k: number) {
  const m = g.map
  const stroke = (wide: number, colour: string) => {
    c.lineWidth = wide / k
    c.strokeStyle = colour
    c.stroke()
  }
  c.lineJoin = c.lineCap = 'round'
  c.beginPath()
  rounded(c, [m.start, ...m.path.map((s) => ({ x: s.x + s.dx, z: s.z + s.dz }))], 3)
  stroke(7, '#2c2a1e3d')
  stroke(4.8, '#4a3a24')
  stroke(2.8, '#fff3d3')
  c.beginPath()
  let prev: Point | undefined
  for (const [x, z] of [...g.survey.trail, [g.p.x, g.p.z]]) {
    // A fall that put the player back on safe ground must not draw a shortcut over the sea.
    if (!prev || Math.hypot(x - prev.x, z - prev.z) > 12) c.moveTo(x, z)
    else c.lineTo(x, z)
    prev = { x, z }
  }
  stroke(5.4, '#0f3a3a')
  stroke(3, '#7dfbd6')
}

function disc(c: Pen, radius: number, colour: string) {
  c.beginPath()
  c.arc(0, 0, radius, 0, TAU)
  c.fillStyle = colour
  c.fill()
}

// A seal cut by hand: not quite round, and never the same twice.
function seal(c: Pen, radius: number, colour: string, seed: number) {
  c.beginPath()
  for (let i = 0; i <= 14; i++) {
    const at = (n: number) => {
      const a = (n * TAU) / 14,
        r = radius * (1 + 0.045 * (hash(n % 14, seed) - 0.5) * 2)
      return [r * cos(a), r * sin(a)]
    }
    const [x, y] = at(i),
      [u, v] = at(i + 1)
    if (i) c.quadraticCurveTo(x, y, (x + u) / 2, (y + v) / 2)
    else c.moveTo((x + u) / 2, (y + v) / 2)
  }
  c.fillStyle = colour
  c.fill()
}

function pin(c: Pen, g: Run, site: Site, small: boolean, pinned: boolean, lit: boolean) {
  const done = ['Freed', 'Cleared'].includes(siteState(g, site))
  const { colour, path } = symbol(site, done),
    seed = site.key.length * 31 + site.key.charCodeAt(site.key.length - 1)
  const tint = pinned ? pinColour : colour
  if (pinned || lit) {
    disc(c, 23, pinned ? '#ffbf6638' : '#fff3d34d')
    disc(c, 19.5, '#0f2427d9')
    c.lineWidth = 2.2
    c.strokeStyle = pinned ? pinColour : ivory
    c.stroke()
    if (pinned && lit) {
      c.beginPath()
      c.arc(0, 0, 23, 0, TAU)
      c.lineWidth = 1.5
      c.strokeStyle = ivory
      c.stroke()
    }
    c.scale(1.1, 1.1)
  } else if (small) c.scale(0.83, 0.83)
  c.save()
  c.translate(1, 2)
  seal(c, 14.4, '#0f1d1c73', seed)
  c.restore()
  seal(c, 14.2, ink, seed)
  seal(c, 12.5, tint, seed)
  // Light catches the seal's upper edge.
  c.beginPath()
  c.arc(0, 0, 10.9, PI * 1.05, PI * 1.75)
  c.lineWidth = 1.2
  c.lineCap = 'round'
  c.strokeStyle = '#ffffff70'
  c.stroke()
  c.scale(0.71, 0.71)
  c.translate(-12, -12)
  c.fillStyle = ink
  c.fill(shape(path), 'evenodd')
}

interface Plate {
  x0: number
  y0: number
  x1: number
  y1: number
}
const meet = (a: Plate, b: Plate) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

/** Letter the destinations, the chosen ones first, then the rooms of a plan wherever there is still space. */
function lettering(c: Pen, g: Run, sheet: Sheet, points: ReturnType<typeof markers>, highlight?: Site) {
  const { width: w, height: h } = sheet,
    here = sheet.project(g.p),
    keep = corners(sheet),
    marked = g.survey.pin
  const around = (x: number, y: number, r: number) => ({ x0: x - r, y0: y - r, x1: x + r, y1: y + r })
  const taken: Plate[] = [
    { x0: 0, y0: 0, x1: keep.rose.w, y1: keep.rose.h },
    { x0: 0, y0: h - keep.zoom.h, x1: keep.zoom.w, y1: h },
    { x0: w - keep.scale.w, y0: h - keep.scale.h, x1: w, y1: h },
    around(here.x, here.y, 14),
    ...points.map(({ site, x, y, small }) =>
      around(x, y, site === marked || site === highlight ? 22 : small ? 12 : 14),
    ),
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
  c.lineJoin = 'round'
  for (const { site, x: u, y: v } of points.slice().sort((a, b) => rank(a.site) - rank(b.site))) {
    const n = rank(site)
    if (n === 4 && sheet.k * min(w, h) < 1000) continue
    if (u < 0 || u > w || v < 0 || v > h) continue
    const strong = n < 2,
      size = n === 4 ? 13 : min(w, h) < 420 ? 13.5 : 15
    c.font = n === 4 ? `700 ${size}px "Alegreya Sans", sans-serif` : `700 ${size}px Texturina, serif`
    const hw = c.measureText(site.name).width / 2 + (strong ? 9 : 3),
      hh = strong ? 12 : 10
    const gap = (strong ? 24 : 15) + hh,
      side = (strong ? 26 : 18) + hw
    const mid = clamp(u, hw + 7, w - hw - 7)
    const places = [
      [mid, v + gap],
      [mid, v - gap],
      [u + side, v],
      [u - side, v],
      [u + side - 8, v + gap - 6],
      [u - side + 8, v + gap - 6],
      [u + side - 8, v - gap + 6],
      [u - side + 8, v - gap + 6],
      [u + hw * 0.7, v + gap],
      [u - hw * 0.7, v + gap],
      [u + hw * 0.7, v - gap],
      [u - hw * 0.7, v - gap],
    ]
    const plate = ([x, y]: number[]): Plate => ({ x0: x - hw, y0: y - hh, x1: x + hw, y1: y + hh })
    const inside = places.filter(([x, y]) => x >= hw + 6 && x <= w - hw - 6 && y >= hh + 6 && y <= h - hh - 6)
    const cost = (p: number[]) => {
      const mine = plate(p)
      // The corners and the player come first in the list: never over those.
      return (
        taken.reduce((sum, t, i) => sum + (meet(t, mine) ? (i < 4 ? 1000 : 10) : 0), 0) +
        (way.some((q) => Math.abs(q.x - p[0]) < hw && Math.abs(q.y - p[1]) < hh) ? 1 : 0)
      )
    }
    let spot: number[] | undefined,
      least = Infinity
    for (const p of inside) {
      const at = cost(p)
      if (at < least) {
        least = at
        spot = p
      }
    }
    // The one being pointed at is always named, if need be over another mark.
    if (!spot || least >= (strong ? 1000 : 10)) continue
    const [x, y] = spot
    taken.push({ x0: x - hw - 3, y0: y - hh - 2, x1: x + hw + 3, y1: y + hh + 2 })
    if (strong) {
      // A slip of card, its ends cut to a swallowtail.
      c.beginPath()
      c.moveTo(x - hw - 4, y - hh)
      c.lineTo(x + hw + 4, y - hh)
      c.lineTo(x + hw, y)
      c.lineTo(x + hw + 4, y + hh)
      c.lineTo(x - hw - 4, y + hh)
      c.lineTo(x - hw, y)
      c.closePath()
      c.lineWidth = 3
      c.strokeStyle = '#12282a'
      c.stroke()
      c.fillStyle = site === marked ? pinColour : ivory
      c.fill()
      c.fillStyle = '#1b2521'
    } else {
      c.lineWidth = 4.2
      c.strokeStyle = '#162b2be0'
      c.strokeText(site.name, x, y + size * 0.33)
      c.fillStyle = n === 4 ? '#eee1bd' : ivory
    }
    c.fillText(site.name, x, y + size * 0.33)
  }
  const size = min(w, h) < 420 ? 12 : 13
  c.font = `700 ${size}px "Alegreya Sans", sans-serif`
  for (const [name, east, north] of rooms[g.area] ?? []) {
    const { x, y } = sheet.project({ x: east, z: -north }),
      hw = c.measureText(name).width / 2 + 2
    for (const dy of [0, 17, -17, 28, -28]) {
      const plate = { x0: x - hw, y0: y + dy - 8, x1: x + hw, y1: y + dy + 8 }
      if (plate.x0 < 5 || plate.x1 > w - 5 || plate.y0 < 5 || plate.y1 > h - 5 || taken.some((t) => meet(t, plate)))
        continue
      if (way.some((p) => p.x > plate.x0 - 2 && p.x < plate.x1 + 2 && p.y > plate.y0 - 1 && p.y < plate.y1 + 1))
        continue
      taken.push(plate)
      c.lineWidth = 3.4
      c.strokeStyle = '#1b302dd9'
      c.strokeText(name, x, y + dy + 4)
      c.fillStyle = '#dcd8b8'
      c.fillText(name, x, y + dy + 4)
      break
    }
  }
}

function measure(c: Pen, sheet: Sheet) {
  const { width: w, height: h, k } = sheet
  const metres = [1, 2, 5, 10, 20, 50, 100, 200].filter((n) => n * k <= 88).pop() ?? 1
  const long = metres * k,
    right = w - 16,
    left = right - long,
    y = h - 17
  c.fillStyle = '#0d2327'
  c.fillRect(left - 2, y - 2, long + 4, 8)
  for (let i = 0; i < 4; i++) {
    c.fillStyle = i % 2 ? '#5d7a72' : ivory
    c.fillRect(left + (i * long) / 4, y, long / 4, 4)
  }
  c.font = '700 13px "Alegreya Sans", sans-serif'
  c.textAlign = 'right'
  c.lineJoin = 'round'
  c.lineWidth = 3.4
  c.strokeStyle = '#0d2327b0'
  c.strokeText(metres + ' m', right, y - 7)
  c.fillStyle = ivory
  c.fillText(metres + ' m', right, y - 7)
}

// The finished sheet under the marks, one for each canvas, kept while only the marks change. A magnified one is
// drawn wider than the canvas, so that it can be slid about underneath before any more has to be painted.
const spare = 140
interface Under {
  page: HTMLCanvasElement
  view: Sheet
  key: string
  k: number
  map: Landscape
  land?: Land
  at: number
  settle?: ReturnType<typeof setTimeout>
}
const sheets = new WeakMap<HTMLCanvasElement, Under>()

function beneath(canvas: HTMLCanvasElement, sheet: Sheet, map: Landscape, dpr: number, land?: Land) {
  const { width: w, height: h, k } = sheet,
    key = [w, h, dpr, sheet.across].join()
  const last = sheets.get(canvas),
    edge = sheet.zoom > 1 ? spare : 0
  clearTimeout(last?.settle)
  if (last && last.key === key && last.map === map && last.land === land) {
    const { page, view } = last,
      size = k / last.k,
      { x, y } = sheet.project(view)
    const room = (view.width - w) / 2
    if (size === 1 && max(Math.abs(x - w / 2), Math.abs(y - h / 2)) <= room + 0.01)
      return { page, x: x - view.width / 2, y: y - view.height / 2, size }
    // A pinch or a turn of the wheel stretches the last painting, and a fresh one follows as soon as it settles.
    if (size !== 1 && size > 0.75 && size < 1.6 && performance.now() - last.at < 700)
      return { page, x: x - (size * view.width) / 2, y: y - (size * view.height) / 2, size, stale: last }
  }
  const page = last?.page ?? document.createElement('canvas'),
    c = page.getContext('2d')!
  const view: Sheet = Object.assign(Object.create(Sheet.prototype), sheet, {
    width: w + 2 * edge,
    height: h + 2 * edge,
  })
  const wide = Math.round(view.width * dpr),
    high = Math.round(view.height * dpr)
  if (page.width !== wide) page.width = wide
  if (page.height !== high) page.height = high
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  base(c, view, map, land)
  sheets.set(canvas, { page, view, key, k, map, land, at: performance.now() })
  return { page, x: -edge, y: -edge, size: 1 }
}

/** Draw the map. `highlight` is a destination being hovered over or focused elsewhere: it is ringed and named first. */
export function draw(canvas: HTMLCanvasElement, sheet: Sheet, g: Run, ground?: Land, highlight?: Site) {
  const { width: w, height: h, k, across } = sheet
  const dpr = min(devicePixelRatio || 1, 2),
    wide = Math.round(w * dpr),
    high = Math.round(h * dpr)
  if (canvas.width !== wide) canvas.width = wide
  if (canvas.height !== high) canvas.height = high
  const c = canvas.getContext('2d')!
  const under = beneath(canvas, sheet, g.map, dpr, ground)
  c.setTransform(1, 0, 0, 1, 0, 0)
  if (under.stale) {
    under.stale.at = performance.now()
    under.stale.settle = setTimeout(() => {
      under.stale!.at = 0
      draw(canvas, sheet, g, ground, highlight)
    }, 130)
    c.fillStyle = ground ? sea : dark
    c.fillRect(0, 0, wide, high)
  }
  c.drawImage(
    under.page,
    Math.round(under.x * dpr),
    Math.round(under.y * dpr),
    under.page.width * under.size,
    under.page.height * under.size,
  )
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  const veil = c.createRadialGradient(w / 2, h / 2, min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.53)
  veil.addColorStop(0, '#0a202500')
  veil.addColorStop(1, '#06161d73')
  c.fillStyle = veil
  c.fillRect(0, 0, w, h)
  c.save()
  c.translate(w / 2, h / 2)
  if (across) c.rotate(PI / 2)
  c.scale(k, k)
  c.translate(-sheet.x, -sheet.z)
  roads(c, g, k)
  c.restore()
  const here = sheet.project(g.p),
    marked = g.survey.pin
  const points = markers(g, sheet)
  const to = points.find((p) => p.site === marked)
  if (to) {
    c.beginPath()
    c.moveTo(here.x, here.y)
    c.lineTo(to.x, to.y)
    c.lineCap = 'round'
    c.setLineDash([5, 6])
    for (const [wide, colour] of [
      [4.4, '#1b2b28b8'],
      [2.1, pinColour],
    ] as const) {
      c.lineWidth = wide
      c.strokeStyle = colour
      c.stroke()
    }
    c.setLineDash([])
  }
  for (const { x, y, spot } of points)
    if (x !== spot.x || y !== spot.y) {
      c.save()
      c.translate(spot.x, spot.y)
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(x - spot.x, y - spot.y)
      c.lineWidth = 2.2
      c.strokeStyle = ink
      c.stroke()
      disc(c, 3.2, ink)
      disc(c, 1.7, ivory)
      c.restore()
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
  disc(c, 17, '#7dfbd62e')
  c.rotate(g.viewYaw + (across ? PI / 2 : 0))
  const arrow = shape('M0 -15.5L10.5 10.5L0 5.5L-10.5 10.5Z')
  c.lineJoin = 'round'
  c.lineWidth = 4.6
  c.strokeStyle = '#0d2b2c'
  c.stroke(arrow)
  c.fillStyle = '#9dffe4'
  c.fill(arrow)
  c.fillStyle = '#49c9a9'
  c.fill(shape('M0 -15.5L10.5 10.5L0 5.5Z'))
  c.restore()
  const { r } = corners(sheet).rose
  c.save()
  c.translate(r > 30 ? 56 : 32, r > 30 ? 66 : 38)
  rose(c, r, across ? PI / 2 : 0, 'N')
  c.restore()
  measure(c, sheet)
}
