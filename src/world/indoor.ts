import { Landscape, type Cache, type Camp, type Knot, type Prop, type PropKind, type Rect } from '../ui/map'
import type { Fixture } from '../render/pools'
import type { Face } from '../game/solids'
import { PI, atan2, hypot } from '../game/math'

// The server halls and the assembly room are drawn by hand. Every floor, wall, rack, lamp, pipe, cable, growth,
// machine, piece of cover, camp and supply below is written out in a plan (hallsPlan.ts, chamberPlan.ts) at the
// place it was put: no noise, no seeded scatter and no loop that lays out rows. The loops here only read those
// lists, or cut one authored thing (a wall, a lineup of racks, a ramp) into the pieces it is drawn and collided
// with. A prop's `seed` carries the look its line in the plan chose for it.

// East, south edge, west... in metres: [west, south, east, north].
type Box = [x0: number, s0: number, x1: number, s1: number]
// A floor at height `y` under a ceiling at `top`. One that is not `drawn` has its slab drawn by tiles round a pit.
export type Floor = [x0: number, s0: number, x1: number, s1: number, y: number, top: number, drawn?: boolean]
// A wall from one corner to the next with the room on its left. Each letter of `looks` is one panel, in order:
//   .  plain bays           r  conduit riser        v  louvred vent        g  growth at its foot
//   o  an old human conduit run, taken          w  glass onto what lies beyond          d  a sealed hatch
//   b  dark bays, no lamp
export type Wall = [
  x0: number,
  s0: number,
  x1: number,
  s1: number,
  looks: string,
  top: number,
  bottom?: number,
  thick?: number,
]
// A lamp hanging over the floor: lit, old amber, taken by the growth, or dead. `y` is the height it hangs at.
export type Lamp = [x: number, s: number, state: 0 | 1 | 2 | 3, y?: number]
// A lineup of racks bolted side by side, its first slot at (x, s), the fronts facing `face`. Slots run north
// along an east or west face, and east along a north or south one, 2.59 m apart. Each letter is one slot:
//   R  rack, cold lights      r  rack, another rhythm   c  rack with a riser to the tray overhead
//   h  rack running hot       o  doors hanging open     d  rack gone dark          g  growth over it
//   G  rack half eaten by the growth                    p  rack pulled out of the line
//   M  a mimic standing in the slot                     -  an empty slot
export type Lineup = [x: number, s: number, face: 'n' | 'e' | 's' | 'w', slots: string]
// Anything else, placed where it stands: [kind, x, s, width, height, depth, yaw, solid, look, floor height].
export type Item = [
  kind: PropKind,
  x: number,
  s: number,
  w: number,
  h: number,
  d: number,
  yaw: number,
  solid: boolean,
  look: number,
  base?: number,
]
// A catwalk deck whose top is at `y`, with a rail along each side named in `rails` (n, e, s, w).
export type Walk = [x0: number, s0: number, x1: number, s1: number, y: number, rails: string]
// A ramp rising towards `up` from one height to another, railed along the sides named.
export type Ramp = [
  x0: number,
  s0: number,
  x1: number,
  s1: number,
  up: 'n' | 'e' | 's' | 'w',
  from: number,
  to: number,
  rails: string,
]
// A cable laid along the floor through these points.
export type Path = [x: number, s: number][]

export interface Plan {
  area: number
  route: Knot[]
  boss: [number, number]
  floors: Floor[]
  tiles: Floor[]
  walls: Wall[]
  pits: Box[]
  lamps: Lamp[]
  lineups: Lineup[]
  items: Item[]
  walks: Walk[]
  ramps: Ramp[]
  cables: Path[]
  stock: Cache[]
  camps: Camp[]
}

export const SLOT = 2.59,
  RACK: [w: number, h: number, d: number] = [2.52, 4.25, 1.74]
// What each lineup letter draws (the prop's seed). A rack running hot is the only one at 3 mod 7, the colour
// pools.ts spills on the floor in front of it.
export const RACKS: Record<string, number> = { R: 0, r: 1, c: 2, h: 3, o: 4, d: 5, g: 6, p: 8, G: 11 }
export const TOPPLED = 9
export const WALLS: Record<string, number> = { '.': 0, r: 1, v: 2, g: 3, o: 4, w: 5, d: 6, b: 7 }
// What a 'slab' is: a catwalk deck or a ramp. Rails are kept as flags above it.
export const WALK = 0,
  RAMP = 1
export const RAIL = { left: 4, right: 8, front: 16, back: 32 }

const faces = { n: PI, e: -PI / 2, s: 0, w: PI / 2 } as const
// The direction a face looks, east and north.
const facing = { n: [0, 1], e: [1, 0], s: [0, -1], w: [-1, 0] } as const

// What the plans hang from their ceilings, kept with the map they were built into.
const hung = new WeakMap<Landscape, Map<Prop, Fixture[]>>()
const roofs = new WeakMap<Landscape, Prop[]>()
/** The authored lamps of an indoor map, by the deck they hang over. pools.ts lights the floor under these. */
export function hanging(m: Landscape) {
  return hung.get(m)
}
/** The height of the ceiling over a point: the deck it lies in, or a little over `fallback`. */
export function ceilingAt(m: Landscape, x: number, z: number, fallback: number) {
  for (const p of roofs.get(m) ?? []) {
    if (Math.abs(x - p.p.x) <= p.w / 2 && Math.abs(z - p.p.z) <= p.d / 2) return p.p.y + p.h
  }
  return fallback + 4
}

function put(
  m: Landscape,
  kind: PropKind,
  x: number,
  s: number,
  w: number,
  h: number,
  d: number,
  yaw: number,
  solid: boolean,
  look: number,
  base?: number,
) {
  m.prop(kind, x, s, w, h, d, yaw, solid, base)
  const p = m.props[m.props.length - 1]
  p.seed = look
  return p
}

function face(rect: Rect, rise: number) {
  // Solid under a plane that climbs towards the block's local -Z: x·0 + z·1 + rise·(Y - bottom) <= d/2.
  const f: Face = { x: 0, z: 1, rise, edge: rect.d, length: hypot(1, rise) }
  rect.faces = [f]
  return rect
}

export function build(plan: Plan) {
  const m = new Landscape(plan.area, plan.route, plan.boss)
  for (const [x0, s0, x1, s1] of plan.pits)
    m.holes.push(m.rect((x0 + x1) / 2, (s0 + s1) / 2, x1 - x0, 1, s1 - s0, 0, -59))
  // Floors first: everything after stands on them.
  for (const [x0, s0, x1, s1, y] of plan.floors) m.room((x0 + x1) / 2, (s0 + s1) / 2, x1 - x0, s1 - s0, 0, y)
  const decks: Prop[] = []
  for (const [x0, s0, x1, s1, y, top, drawn = true] of [...plan.floors, ...plan.tiles]) {
    if (!drawn) continue
    decks.push(put(m, 'deck', (x0 + x1) / 2, (s0 + s1) / 2, x1 - x0, top - y, s1 - s0, 0, false, 0, y))
  }
  roofs.set(m, decks)
  // The ceilings are solid: nothing climbs, is carried or looks up through them.
  for (const p of decks) m.block(p.p.x, -p.p.z, p.w, 2, p.d, 0, p.p.y + p.h)
  const lamps = new Map<Prop, Fixture[]>()
  for (const [x, s, state, y] of plan.lamps) {
    const over = decks.find((p) => Math.abs(x - p.p.x) <= p.w / 2 && Math.abs(-s - p.p.z) <= p.d / 2)
    if (!over) throw new Error(`A lamp at ${x}, ${s} hangs over no floor`)
    const list = lamps.get(over) ?? []
    list.push({ x, z: -s, y: y ?? over.p.y + over.h - 4.6, state })
    lamps.set(over, list)
  }
  hung.set(m, lamps)
  for (const w of plan.walls) wall(m, w)
  for (const l of plan.lineups) lineup(m, l)
  for (const w of plan.walks) walk(m, w)
  for (const r of plan.ramps) ramp(m, r)
  for (const [kind, x, s, w, h, d, yaw, solid, look, base] of plan.items) {
    put(m, kind, x, s, w, h, d, yaw, solid, look, base)
    if (kind === 'net') m.nets.push([x - w / 2, -s - d / 2, x + w / 2, -s + d / 2, h])
  }
  for (const path of plan.cables)
    for (let i = 1; i < path.length; i++) {
      const [x, s] = path[i - 1],
        [x1, s1] = path[i]
      put(m, 'cable', (x + x1) / 2, (s + s1) / 2, 1.22, 0.039, hypot(x1 - x, s1 - s), atan2(x1 - x, s1 - s), false, 0)
    }
  m.cache(...plan.stock)
  m.camp(...plan.camps)
  return m.finish()
}

// A wall run, cut into the panels its looks name. Each panel stands just outside the room, its face on the edge.
function wall(m: Landscape, [x0, s0, x1, s1, looks, top, bottom = 0, thick = 2.05]: Wall) {
  const len = hypot(x1 - x0, s1 - s0),
    ux = (x1 - x0) / len,
    us = (s1 - s0) / len,
    // The room is on the left of the run.
    nx = -us,
    ns = ux,
    yaw = atan2(-nx, -ns),
    n = looks.length
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * len
    put(
      m,
      'bulkhead',
      x0 + ux * t - nx * thick * 0.5,
      s0 + us * t - ns * thick * 0.5,
      len / n + 0.02,
      top - bottom,
      thick,
      yaw,
      true,
      WALLS[looks[i]] ?? 0,
      bottom,
    )
  }
}

// One lineup: a rack drawn in each slot, and one solid body for each run of racks standing in line.
function lineup(m: Landscape, [x, s, face, slots]: Lineup) {
  const yaw = faces[face],
    [fx, fs] = facing[face],
    along = face === 'e' || face === 'w' ? [0, 1] : [1, 0],
    [w, h, d] = RACK
  const at = (i: number, out = 0): [number, number] => [
    x + along[0] * i * SLOT + fx * out,
    s + along[1] * i * SLOT + fs * out,
  ]
  let run = -1
  for (let i = 0; i <= slots.length; i++) {
    const c = slots[i],
      inLine = c !== undefined && c !== '-' && c !== 'M' && c !== 'p'
    if (inLine && run < 0) run = i
    if (!inLine && run >= 0) {
      const [a, b] = at((run + i - 1) / 2)
      m.block(
        a,
        b,
        along[0] ? (i - run) * SLOT - 0.07 : d,
        h,
        along[0] ? d : (i - run) * SLOT - 0.07,
        0,
        m.ground(a, -b),
      )
      run = -1
    }
    if (c === undefined || c === '-') continue
    if (c === 'M') {
      const [a, b] = at(i)
      m.camp([a, b, 'Mimic', 1, yaw + PI])
      continue
    }
    if (!(c in RACKS)) throw new Error(`No rack is drawn for '${c}' in ${slots}`)
    const [a, b] = at(i, c === 'p' ? 0.95 : 0)
    put(m, 'rack', a, b, w, h, d, yaw, c === 'p', RACKS[c])
  }
}

// A catwalk: a grated deck 0.35 m deep and its rails.
function walk(m: Landscape, [x0, s0, x1, s1, y, rails]: Walk) {
  const x = (x0 + x1) / 2,
    s = (s0 + s1) / 2,
    w = x1 - x0,
    d = s1 - s0
  m.block(x, s, w, 0.35, d, 0, y - 0.35)
  let flags = 0
  for (const side of rails) {
    const [fx, fs] = facing[side as keyof typeof facing]
    if (fx) m.block(x + (fx * w) / 2 - fx * 0.08, s, 0.16, 1.06, d, 0, y)
    else m.block(x, s + (fs * d) / 2 - fs * 0.08, w, 1.06, 0.16, 0, y)
    // Rails on the deck's own sides, as the slab is drawn with yaw 0: west is its left, north its front.
    flags |= side === 'w' ? RAIL.left : side === 'e' ? RAIL.right : side === 'n' ? RAIL.front : RAIL.back
  }
  put(m, 'slab', x, s, w, 0.35, d, 0, false, WALK + flags, y - 0.35)
}

// A ramp: a block whose top is a plane from one height to the other, and rails that follow it.
function ramp(m: Landscape, [x0, s0, x1, s1, up, from, to, rails]: Ramp) {
  const x = (x0 + x1) / 2,
    s = (s0 + s1) / 2,
    yaw = { n: 0, e: PI / 2, s: PI, w: -PI / 2 }[up],
    ns = up === 'n' || up === 's',
    w = ns ? x1 - x0 : s1 - s0,
    d = ns ? s1 - s0 : x1 - x0,
    rise = to - from
  face(m.block(x, s, w, rise, d, yaw, from), d / rise)
  let flags = 0
  for (const side of rails) {
    // The sides of a ramp, named as on the map, and which hand they are on going up it.
    const left = { n: 'w', e: 'n', s: 'e', w: 's' }[up] === side,
      right = { n: 'e', e: 's', s: 'w', w: 'n' }[up] === side
    if (!left && !right) throw new Error(`A ramp rising ${up} has no side ${side}`)
    const k = left ? -1 : 1,
      // The rail's centre, in from the ramp's edge.
      ox = k * (w / 2 - 0.08) * Math.cos(yaw),
      os = -(k * (w / 2 - 0.08)) * Math.sin(yaw)
    const r = m.block(x + ox, s + os, 0.16, rise + 1.06, d, yaw, from)
    // Solid up to 1.06 m over the ramp's surface.
    face(r, d / rise)
    r.faces![0].edge = r.d + (1.06 * d) / rise
    flags |= left ? RAIL.left : RAIL.right
  }
  put(m, 'slab', x, s, w, rise, d, yaw, false, RAMP + flags, from)
}
