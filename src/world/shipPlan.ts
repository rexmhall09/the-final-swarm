import { PI, cos, sin } from '../game/math'

// The mothership is one long ribbed nave that opens into a ribcage around the
// power core. Every drawing in the ship reads its measurements from here, as
// does the finale's exterior model, so the two agree about the silhouette.
export const CX = 0,
  CS = 380,
  RING = 84
export const SPAN = 21
export const NAVE = [56, 245]
export const INLET = 262
// The outer nave, south of the one the finale draws: seven more bays, from the dock the scavenger comes in by.
export const OUTER = 7 * SPAN
export const SPINE = 38.6
export const RIBS = 24
export const EQUATOR = 120
export const CEILING = 400

export const navy0 = 0x0a0f20,
  navy1 = 0x121935,
  navy2 = 0x1b2648,
  navy3 = 0x2a3862,
  slate = 0x47567f,
  gold = 0xffc861,
  goldHot = 0xffeab5,
  brass = 0xc38e3b,
  brassDark = 0x75561f,
  azure = 0x7fb1ff,
  ember = 0xff7a4a

// One flank of a nave rib, keel to talon. It leans out to a shoulder just above
// the deck, closes over the causeway and crosses its twin before hooking up.
export const flank: [number, number][] = [
  [3, -44],
  [16, -40],
  [28, -30],
  [35, -16],
  [37.5, -2],
  [37, 10],
  [33.5, 21],
  [27, 30],
  [18, 36.5],
  [8, 40.6],
  [-1.5, 42.2],
  [-8.5, 46],
  [-11.5, 52.5],
]
// Height of the vault over a point `x` metres off the nave's axis.
export function vault(x: number) {
  const a = Math.abs(x)
  for (let i = 5; i < 10; i++) {
    const [x0, y0] = flank[i],
      [x1, y1] = flank[i + 1]
    if (a <= x0 && a >= x1) return y0 + ((y1 - y0) * (x0 - a)) / (x0 - x1)
  }
  return a > 37 ? 10 : 41
}
// The ribcage is a pointed dome above the ring and a shallower bowl below it.
// `rho` is the distance from the core's axis.
export function dome(rho: number, below = false) {
  const u = Math.min(1, Math.max(0, (rho - 16) / (EQUATOR - 16)))
  const f = Math.pow(1 - Math.pow(u, 1.5), 1 / 1.5)
  return below ? 6 - 44 * f : 6 + 50 * f
}
// Compass points of the ring, clockwise from the nave: south, west, north, east.
export function ringAt(deg: number, r = RING): [number, number] {
  const a = (deg * PI) / 180
  return [CX - r * sin(a), CS - r * cos(a)]
}
