import { Area } from '../game/ids'
import type { Landscape, Prop, PropKind, Rect } from './map'
import { cos, hash, max, min, PI, sin, TAU } from '../game/math'

// The hand-drawn half of the atlas: small buildings, trees and rocks standing upright on the sheet, and the
// plans of whatever is large enough to be drawn from above. Nothing here needs an image file.
export type Pen = CanvasRenderingContext2D
export const ink = '#1d2925'
export const ivory = '#f8edcf'
const sepia = '#4b3b29'

// Each picture is cut from a few flat shapes on a 24-unit square that stands on its bottom edge, lit from the
// left. A shape with no colour is a line.
type Cut = [colour: string, path: string]
const line = ''
const cottage: Cut[] = [
  ['#efe5c8', 'M3 12.5h12.5V21.5H3z'],
  ['#bdaf8c', 'M15.5 13l3.4-5.6 3.4 5.6v8.5h-6.8z'],
  ['#a9793f', 'M1.4 13.6L6 6.6h13L15.8 13.6z'],
  ['#c69a58', 'M1.4 13.6L6 6.6h5.5L8 13.6z'],
  ['#d8ccab', 'M7.2 3.6h2.7v4H7.2z'],
  ['#8a4632', 'M8 15.8h3v5.7H8z'],
  [ink, 'M4.4 15.8h1.8V18H4.4z M12.5 15.8h1.7V18h-1.7z M18 14.5h1.8V17H18z'],
  [line, 'M3.8 10.4l13.6 0M10 7l-2.6 6.4M14 7l-2.4 6.4'],
]
const gutted: Cut[] = [
  ['#cfc4a4', 'M2.6 21.5v-8l2-.8 1.7 1.6 2.4-3 2 2.4 2.2-1.2 2.7 1V21.5z'],
  ['#978c71', 'M15.6 21.5v-8.4l3.3-5.7 1.3 3 2.1 2.6v8.5z'],
  [ink, 'M5 16.2h2.2v2.6H5z M9.5 15.6h2.8v5.9H9.5z M18 14.4h1.9V17H18z'],
  [line, 'M4 12.7L8 7M8.7 12L12 6.6'],
]
const wreck: Cut[] = [
  ['#46575a', 'M1 20.5l7.4-8.6 3.2 2L20.5 3l-3.2 10.4 5.2 7z'],
  ['#7d8e8a', 'M1 20.5l7.4-8.6 3.2 2-2.5 6.6z'],
  [line, 'M11.6 13.9l5.7-.5M12.6 20l2-6M16.8 7.8l1.6 1.6'],
]
const rock: Cut[] = [
  ['#767765', 'M1.5 20.5l3.4-8.2 6.3-4 7.6 3.6 3.7 8.6z'],
  ['#aaa68b', 'M1.5 20.5l3.4-8.2 6.3-4 1.2 6-3.6 6.2z'],
]
const pictures: Partial<Record<PropKind, Cut[]>> = {
  cottage,
  gutted,
  crash: wreck,
  hulk: wreck,
  rock,
  tree: [
    ['#4a3a29', 'M10.4 14h3l.9 8.4H9.8z'],
    [
      '#46593f',
      'M12.6 1.6C8.6.6 5.4 3.6 5.6 6.8 2.4 7.6 1.6 11 3.4 13.2c1 2.4 4 3 5.8 1.7 2 2.2 5.6 2.2 7.2.2 3.4.8 6-1.8 5.4-4.8 0-2-1.4-3.4-2.8-3.7C19 3.8 16 1.4 12.6 1.6z',
    ],
    [
      '#7c8f59',
      'M11.8 2.8C9 2.4 6.8 4.6 7 7.4 4.6 7.8 3.4 10 4.4 12c2.4 1 4-.2 4.6-1.6 2.6.2 4-1.4 3.8-3.2C14.6 6 14 3.4 11.8 2.8z',
    ],
    [line, 'M14.6 10.6c1.4.8 2.8.6 3.8-.4M10 14.4c.6-.4 1.2-1 1.4-1.8'],
  ],
  belfry: [
    ['#e2d7b8', 'M7.4 9H14v13.5H7.4z'],
    ['#ab9f80', 'M14 9h3.4v13.5H14z'],
    ['#6b5a42', 'M6 9.4l6-6.6 6.4 6.6z'],
    [ink, 'M9.6 11.2h2.6v3.6H9.6z M9.6 18.4h2.6v4.1H9.6z'],
    [line, 'M12 3V0M10.8 1.2h2.4'],
  ],
  hut: [
    ['#86836d', 'M2.4 21.5C2 14 6 6 12 5.4c6 .6 10 8.6 9.6 16.1z'],
    ['#b6b08f', 'M2.4 21.5C2 14 6 6 12 5.4c-1.4 4-3 9-2.8 16.1z'],
    [ink, 'M9.8 21.5v-5l1-1.6h3l1 1.6v5z'],
    [line, 'M4 15.4h4.6M5.8 10.6h4M16 13l3.4.2M16.6 17.6h4.4M12.6 9.4h4.6'],
  ],
  lookout: [
    [line, 'M6.4 22.5L8.6 11M17.6 22.5L15.4 11M7.4 17.6l9-3.6M16.6 17.6l-9-3.6'],
    ['#c9b183', 'M6 6.8h12v5H6z'],
    ['#7a5b3a', 'M4.4 7L12 2.2 19.6 7z'],
    [ink, 'M8 8.2h8v1.8H8z'],
  ],
  skerry: [
    ['#6e6f61', 'M1 20.5L5.6 9.4 9.8 2l4.4 6 3.4 1.6 5.4 10.9z'],
    ['#aca68d', 'M1 20.5L5.6 9.4 9.8 2l1 8-3 10.5z'],
    [line, 'M14.2 8l-.6 5.6 2 5M17.6 9.6l.8 4'],
  ],
  well: [
    ['#b4ab8d', 'M5 14.5h14v7H5z'],
    ['#87806a', 'M14 14.5h5v7h-5z'],
    [line, 'M6.6 14.5V8M17.4 14.5V8'],
    ['#8b6840', 'M3.6 9L12 3.6 20.4 9z'],
  ],
  cairn: [
    ['#8b8871', 'M4 21.5l2-5h12l2.4 5z'],
    ['#aaa586', 'M7 16.5l1.6-4.6h7L17 16.5z'],
    ['#c4bd9b', 'M9.4 11.9l1.6-4h2.8l1.4 4z'],
  ],
  menhir: [
    ['#85836f', 'M7.6 22L8.4 5.6 12.6 2l4.4 5-.6 15z'],
    ['#b9b295', 'M7.6 22L8.4 5.6 12.6 2l-.4 9L10.8 22z'],
  ],
  boat: [
    ['#7d5636', 'M1 12.4h22l-4.2 7.4H6z'],
    ['#d8c090', 'M1 12.4h22l-1.2 2.2H2.2z'],
  ],
  cart: [
    ['#94683f', 'M3 9h14v6H3z'],
    [line, 'M17 12.6l6 1.6M3 11.8h14'],
    ['#5b4028', 'M10 12.2a4.4 4.4 0 1 0 .1 0z M10 15a1.6 1.6 0 1 1-.1 0z'],
  ],
  heather: [
    [
      '#86606e',
      'M3 21c0-5 2-7 3.4-9 1.4 2 2 3 2.4 5 .6-4 2-7 3.8-9.6 1.6 2.6 2.6 5 3 8.6.6-2 1.4-3 2.6-4.6C20 14 21 17 21 21z',
    ],
    ['#b08a91', 'M3 21c0-5 2-7 3.4-9 1.4 2 2 3 2.4 5L8 21z'],
  ],
  reeds: [[line, 'M6 22L4 11M9.5 22L9 6M13 22l.8-13M16.4 22L19 8M10 13l-2.4-4M15 15l5.6-3']],
  mast: [
    [
      line,
      'M12 1L6.4 22.5M12 1l5.6 21.5M10.6 7h2.8M9.4 12h5.2M8 17.4h8M9.4 12L16 17.4M14.6 12L8 17.4M8 5c-1.6-1-1.6-3.4 0-4.4M16 5c1.6-1 1.6-3.4 0-4.4',
    ],
  ],
  pump: [
    ['#5f6d66', 'M8.4 4h7.2v18.5H8.4z'],
    ['#9ca58f', 'M8.4 4h3v18.5h-3z'],
    ['#a4532f', 'M6.6 2.4h10.8v3H6.6z M6.6 12h10.8v2.4H6.6z'],
  ],
}
// What each stands for in metres, the smallest it is worth drawing in pixels, and which gives way to which.
const stand: Partial<Record<PropKind, [metres: number, least: number]>> = {
  belfry: [10.5, 21],
  cottage: [10, 17],
  gutted: [9.6, 16],
  hut: [9.6, 16],
  skerry: [0, 13],
  crash: [13, 16],
  mast: [9, 20],
  pump: [7, 18],
  lookout: [6.4, 15],
  well: [5, 12],
  menhir: [4, 11],
  tree: [6.6, 13],
  rock: [5, 8.5],
  hulk: [5, 11],
  boat: [5, 11],
  cart: [4.4, 9.5],
  cairn: [2.7, 8],
  heather: [2.8, 8],
  reeds: [2.7, 8],
}
const order = Object.keys(stand) as PropKind[]
const scrub = new Set<PropKind>(['heather', 'reeds', 'cairn', 'cart'])

const cuts = new Map<string, Path2D>()
export function shape(path: string) {
  let cut = cuts.get(path)
  if (!cut) cuts.set(path, (cut = new Path2D(path)))
  return cut
}

function picture(c: Pen, kind: PropKind, size: number) {
  const u = size / 24
  c.scale(u, u)
  c.translate(-12, -14)
  c.lineJoin = c.lineCap = 'round'
  c.strokeStyle = '#2a2a20'
  const fine = min(1.7, max(0.8, min(1.6, size * 0.03)) / u)
  // A tidy dark edge round the whole thing, then the paint over the inner half of it.
  for (const [colour, path] of pictures[kind]!) {
    c.lineWidth = colour ? fine * 2 : fine * 1.15
    c.stroke(shape(path))
  }
  for (const [colour, path] of pictures[kind]!) {
    c.fillStyle = colour
    c.lineWidth = fine * 0.75
    if (colour) c.fill(shape(path), 'evenodd')
    else c.stroke(shape(path))
  }
}

/** Every upright picture on a sheet, furthest first. Where a small sheet has no room for them all the buildings
 * stay and the scrub goes, so none is drawn on another. */
export function vignettes(
  c: Pen,
  m: Landscape,
  k: number,
  w: number,
  h: number,
  sunRight: boolean,
  project: (p: Prop['p']) => { x: number; y: number },
) {
  const shown: { x: number; y: number; size: number; kind: PropKind; flip: boolean }[] = []
  const props = m.props.filter((p) => stand[p.kind]).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
  for (const p of props) {
    if (k < 0.7 && scrub.has(p.kind)) continue
    const [metres, least] = stand[p.kind]!
    // Only the great rocks standing off the coast are worth more than a mark.
    const size = min(110, max(least, (metres || max(p.w, p.d) * 1.5) * k))
    const { x, y } = project(p.p)
    if (x < -size || y < -size || x > w + size || y > h + size) continue
    if (shown.some((q) => Math.hypot(q.x - x, q.y - y) < (q.size + size) * 0.4)) continue
    shown.push({ x, y, size, kind: p.kind, flip: sunRight })
  }
  for (const { x, y, size, kind, flip } of shown.sort((a, b) => a.y - b.y)) {
    c.save()
    c.translate(x, y)
    if (kind === 'skerry') surf(c, size)
    else {
      c.beginPath()
      c.ellipse(flip ? -size * 0.1 : size * 0.1, size * 0.31, size * 0.44, size * 0.13, 0, 0, TAU)
      c.fillStyle = '#26301f52'
      c.fill()
    }
    if (flip) c.scale(-1, 1)
    picture(c, kind, size)
    c.restore()
  }
}

function surf(c: Pen, size: number) {
  for (const [r, colour] of [
    [0.72, '#cfe6d61f'],
    [0.56, '#e4f0dc6b'],
  ] as const) {
    c.beginPath()
    c.ellipse(0, size * 0.25, size * r, size * r * 0.42, 0, 0, TAU)
    c.fillStyle = colour
    c.fill()
  }
}

/** What is long, or large enough, to be drawn from above. In metres, under the upright pictures. */
export function grounds(c: Pen, m: Landscape, k: number) {
  c.lineCap = 'butt'
  // Field walls: a dark bed with the capstones picked out along it.
  c.beginPath()
  for (const { kind, p, yaw, d } of m.props)
    if (kind === 'dyke' || kind === 'stones' || kind === 'fence') {
      c.moveTo(p.x + (sin(yaw) * d) / 2, p.z - (cos(yaw) * d) / 2)
      c.lineTo(p.x - (sin(yaw) * d) / 2, p.z + (cos(yaw) * d) / 2)
    }
  c.strokeStyle = '#3a3a2cb0'
  c.lineWidth = max(2.6 / k, 0.9)
  c.stroke()
  c.strokeStyle = '#d9cfad'
  c.lineWidth = max(1.3 / k, 0.5)
  c.setLineDash([max(1.8 / k, 0.7), max(0.9 / k, 0.25)])
  c.stroke()
  c.setLineDash([])
  for (const p of m.props) {
    const plan = plans[p.kind]
    if (!plan) continue
    c.save()
    c.translate(p.p.x, p.p.z)
    c.rotate(p.yaw)
    c.lineJoin = c.lineCap = 'round'
    c.strokeStyle = sepia
    c.lineWidth = 1.1 / k
    plan(c, p.w, p.d, 1 / k)
    c.restore()
  }
}

const planks = (c: Pen, w: number, d: number, px: number) => {
  const wide = max(w, 3 * px)
  c.fillStyle = '#c3ad7d'
  c.fillRect(-wide / 2, -d / 2, wide, d)
  c.beginPath()
  const gap = max(2.5, 5 * px)
  for (let z = -d / 2 + gap; z < d / 2; z += gap) {
    c.moveTo(-wide / 2, z)
    c.lineTo(wide / 2, z)
  }
  c.strokeStyle = '#5a482f70'
  c.stroke()
  c.strokeStyle = sepia
  c.strokeRect(-wide / 2, -d / 2, wide, d)
}
// A hull from above, bow to the north of its own frame.
const hull = (c: Pen, w: number, d: number, colour: string) => {
  c.beginPath()
  c.moveTo(0, -d / 2)
  c.quadraticCurveTo(w * 0.62, -d * 0.26, w / 2, d * 0.1)
  c.lineTo(w * 0.4, d / 2)
  c.lineTo(-w * 0.4, d / 2)
  c.lineTo(-w / 2, d * 0.1)
  c.quadraticCurveTo(-w * 0.62, -d * 0.26, 0, -d / 2)
  c.fillStyle = colour
  c.fill()
  c.stroke()
}
const mound = (c: Pen, r: number, px: number, open: boolean) => {
  c.beginPath()
  c.arc(0, 0, r, 0, TAU)
  c.fillStyle = open ? '#6f7d5480' : '#8d9166'
  c.fill()
  c.stroke()
  c.beginPath()
  for (let i = 0; i < 26; i++) {
    const a = (i * TAU) / 26,
      far = r * (i % 2 ? 1.16 : 1.24)
    c.moveTo(r * cos(a), r * sin(a))
    c.lineTo(far * cos(a), far * sin(a))
  }
  c.stroke()
  if (!open) return
  c.beginPath()
  c.arc(0, 0, r * 0.82, -PI / 2 + 0.24, PI * 1.5 - 0.24)
  c.lineWidth = max(2.4, 3 * px)
  c.strokeStyle = '#5b5443'
  c.stroke()
  c.lineWidth *= 0.5
  c.strokeStyle = '#d2c8a5'
  c.stroke()
}
const plans: Partial<Record<PropKind, (c: Pen, w: number, d: number, px: number) => void>> = {
  bridge: planks,
  jetty: planks,
  trawler: (c, w, d, px) => {
    hull(c, max(w, 8 * px), max(d, 22 * px), '#8d4b35')
    c.fillStyle = '#e4d8b6'
    c.fillRect(-w * 0.25, d * 0.06, w * 0.5, d * 0.24)
  },
  hold: (c, w, d) => {
    hull(c, w * 1.4, d * 1.2, '#5a6a69')
    c.beginPath()
    for (const z of [-0.2, 0, 0.2, 0.4]) {
      c.moveTo(-w * 0.55, z * d)
      c.lineTo(w * 0.55, z * d + d * 0.03)
    }
    c.stroke()
  },
  ringfort: (c, w, _d, px) => mound(c, w * 0.47, px, true),
  tomb: (c, w, _d, px) => mound(c, w * 0.5, px, false),
  // A break in the rock, with its pool showing.
  cave: (c, w, _d, px) => {
    const r = w * 0.2
    mound(c, r, px, false)
    c.beginPath()
    c.ellipse(0, 0, r * 0.8, r * 0.66, 0.3, 0, TAU)
    c.fillStyle = '#26352f'
    c.fill()
    c.beginPath()
    c.ellipse(r * 0.08, r * 0.1, r * 0.56, r * 0.4, 0.3, 0, TAU)
    c.fillStyle = '#4f9490'
    c.fill()
  },
  // The giant's spine and ribs, lying where the sea left them.
  leviathan: (c, w, d, px) => {
    for (const bone of [false, true]) {
      c.beginPath()
      c.moveTo(0, -d / 2)
      c.quadraticCurveTo(w * 0.16, 0, 0, d / 2)
      for (let i = 0; i < 9; i++) {
        const z = d * (i / 10 - 0.36),
          r = w * 0.72 * sin(((i + 1.6) / 11) * PI)
        for (const s of [-1, 1]) {
          c.moveTo(0, z)
          c.quadraticCurveTo(s * r, z - d * 0.02, s * r, z + d * 0.075)
        }
      }
      c.strokeStyle = bone ? '#f0e6c6' : '#3d382b'
      c.lineWidth = bone ? max(1.5 * px, 0.6) : max(3.2 * px, 1.3)
      c.stroke()
    }
  },
  gouge: (c, w, d) => {
    c.beginPath()
    c.ellipse(0, 0, w / 2, d / 2, 0, 0, TAU)
    c.fillStyle = '#5b4c3a5c'
    c.fill()
  },
  pipe: (c, w, d, px) => {
    c.fillStyle = '#7b6248'
    const wide = max(w, 2.5 * px)
    c.fillRect(-wide / 2, -d / 2, wide, d)
    c.strokeRect(-wide / 2, -d / 2, wide, d)
  },
}

function footprint(c: Pen, r: Rect, out = 0) {
  c.save()
  c.transform(r.c, r.s, -r.s, r.c, r.x, r.z)
  c.fillRect(-r.w - out, -r.d - out, 2 * (r.w + out), 2 * (r.d + out))
  c.restore()
}

/** An indoor plan: one drawing of all the floors, its walls in heavy ink, and what stands on them. */
export function plan(c: Pen, m: Landscape, k: number, shadow: [x: number, z: number]) {
  const px = 1 / k
  const floors = (colour: string | CanvasPattern, out: number) => {
    c.fillStyle = colour
    for (const r of m.rooms) footprint(c, r, out * px)
  }
  // Rock, or whatever else is outside, hatched close round the walls.
  floors('#0b262d5c', 17)
  floors('#4f7a7a2e', 12)
  const hatch = c.createPattern(hatching(), 'repeat')!
  hatch.setTransform(new DOMMatrix().scale(px / 2))
  if (m.area < Area.Ship) floors(hatch, 11)
  floors('#10282d', 4.4)
  floors('#efe2bd', 2.6)
  floors('#33473f', 1.1)
  floors('#b3a782', 0)
  for (const r of m.rooms)
    if (r.top > 1) {
      c.fillStyle = '#c8bb93'
      footprint(c, r)
      c.save()
      c.transform(r.c, r.s, -r.s, r.c, r.x, r.z)
      c.strokeStyle = '#4f4a3890'
      c.lineWidth = px
      c.setLineDash([4 * px, 3 * px])
      c.strokeRect(-r.w + 2 * px, -r.d + 2 * px, 2 * r.w - 4 * px, 2 * r.d - 4 * px)
      c.restore()
    }
  for (const r of m.holes) {
    c.fillStyle = '#efe2bd'
    footprint(c, r, 1.2 * px)
    c.fillStyle = '#0d252b'
    footprint(c, r)
    c.fillStyle = hatch
    footprint(c, r, -4 * px)
  }
  const pieces = m.blocks.filter((r) => r.bottom < 2 && r.top > 0.6 && r.w < 50 && r.d < 50)
  // Each piece casts a hard little shadow, so the walls and the furniture read apart at a glance.
  c.fillStyle = '#29322b8c'
  for (const r of pieces)
    if (max(r.w, r.d) * k > 1.6)
      footprint(c, { ...r, x: r.x + shadow[0] * 1.6 * px, z: r.z + shadow[1] * 1.6 * px }, 0.7 * px)
  c.fillStyle = '#2d3c37'
  for (const r of pieces) footprint(c, r, 0.6 * px)
  for (const r of pieces) {
    if (min(r.w, r.d) * k < 1.5) continue
    c.fillStyle = min(r.w, r.d) > 1.8 ? '#67756a' : '#7c7f69'
    footprint(c, r, -0.5 * px)
  }
}

let hatched: HTMLCanvasElement | undefined
function hatching() {
  if (hatched) return hatched
  const page = (hatched = document.createElement('canvas')),
    c = page.getContext('2d')!
  page.width = page.height = 64
  c.strokeStyle = '#a9c2b05e'
  c.lineWidth = 1.7
  c.lineCap = 'round'
  // Broken diagonals, repeated past each side so that the tile has no seam.
  for (let i = 0; i < 8; i++)
    for (const x of [-64, 0, 64])
      for (const y of [-64, 0, 64]) {
        const a = i * 8 + x,
          long = 22 + 26 * hash(i, 3),
          from = 64 * hash(i, 9)
        c.beginPath()
        c.moveTo(a + from, y + from)
        c.lineTo(a + from + long, y + from + long)
        c.stroke()
      }
  return page
}

let brushed: HTMLCanvasElement | undefined
/** Long level brushmarks, light and dark, over sea and land alike. The tile meets itself on every side. */
export function brushwork() {
  if (brushed) return brushed
  const page = (brushed = document.createElement('canvas')),
    c = page.getContext('2d')!
  page.width = 768
  page.height = 512
  c.lineCap = 'round'
  for (let i = 0; i < 300; i++) {
    const x = 768 * hash(i, 1),
      y = 512 * hash(i, 2),
      long = 70 + 260 * hash(i, 3),
      bow = 9 * (hash(i, 4) - 0.5)
    c.lineWidth = 0.7 + 3.4 * hash(i, 5) ** 2
    c.strokeStyle = hash(i, 6) > 0.45 ? '#f3e8c50e' : '#0716180f'
    for (const u of [-768, 0])
      for (const v of [-512, 0, 512]) {
        c.beginPath()
        c.moveTo(x + u, y + v)
        c.bezierCurveTo(x + u + long * 0.3, y + v + bow, x + u + long * 0.7, y + v - bow, x + u + long, y + v)
        c.stroke()
      }
  }
  return page
}

/** A mariner's rose, its points split into a lit and a shaded half. North turns with the sheet, the light does not. */
export function rose(c: Pen, r: number, turn: number, north: string) {
  const ring = (at: number, wide: number, colour: string) => {
    c.beginPath()
    c.arc(0, 0, r * at, 0, TAU)
    c.lineWidth = wide
    c.strokeStyle = colour
    c.stroke()
  }
  const glow = c.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.7)
  glow.addColorStop(0, '#0a2329a8')
  glow.addColorStop(1, '#0a232900')
  c.fillStyle = glow
  c.fillRect(-r * 1.7, -r * 1.7, r * 3.4, r * 3.4)
  ring(0.78, max(1, r * 0.035), '#e9dcb5b0')
  if (r > 24) ring(0.67, 0.7, '#e9dcb575')
  c.save()
  c.rotate(turn)
  c.beginPath()
  for (let i = 0; i < 32; i++) {
    const a = (i * TAU) / 32
    c.moveTo(r * 0.78 * cos(a), r * 0.78 * sin(a))
    c.lineTo(r * (i % 4 ? 0.72 : 0.67) * cos(a), r * (i % 4 ? 0.72 : 0.67) * sin(a))
  }
  c.lineWidth = 0.8
  c.strokeStyle = '#e9dcb5b0'
  c.stroke()
  c.lineJoin = 'round'
  for (const [first, long, waist] of [
    [1, 0.62, 0.13],
    [0, 1, 0.17],
  ] as const)
    for (let i = first; i < 8; i += 2) {
      const a = (i * TAU) / 8,
        lead = i === 0
      for (const side of [-1, 1]) {
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(r * long * sin(a), -r * long * cos(a))
        c.lineTo(r * waist * 1.41 * sin(a + (side * PI) / 4), -r * waist * 1.41 * cos(a + (side * PI) / 4))
        c.closePath()
        c.fillStyle = side < 0 ? (lead ? '#ffd28b' : ivory) : lead ? '#c67b34' : first ? '#4f7772' : '#7f8d7b'
        c.fill()
        c.lineWidth = 0.8
        c.strokeStyle = ink
        c.stroke()
      }
    }
  c.restore()
  c.beginPath()
  c.arc(0, 0, r * 0.1, 0, TAU)
  c.fillStyle = ink
  c.fill()
  c.lineWidth = 1
  c.strokeStyle = ivory
  c.stroke()
  const size = Math.round(max(13, r * 0.42)),
    out = r + size * 0.62
  c.font = `700 ${size}px Texturina, serif`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = ivory
  c.fillText(north, out * sin(turn), -out * cos(turn) + 1)
  c.textBaseline = 'alphabetic'
}
