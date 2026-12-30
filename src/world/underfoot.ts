import { Area } from '../game/ids'
import { roofed, sump } from './cave'
import { GARDEN, wet as fromStream } from './garden'
import { GRID, type Landscape } from '../ui/map'
import { type V, abs, clamp, cos, floor, hypot, max, mix, noise, sin, smooth } from '../game/math'
import type { Pools } from '../render/pools'
import type { Run } from '../game/session'
import { waterline } from './shore'
import { sheltered, weather } from './weather'

// What the scavenger's boots are on: what it is made of, how wet it is, and whether water stands on it. Asked only
// when a boot comes down or pushes off (impact.ts), so it can afford to look closely.

export type Made = 'earth' | 'stone' | 'wood' | 'metal'

const METAL = new Set([
  'pump',
  'pipe',
  'gantry',
  'lookout',
  'crash',
  'mast',
  'husk',
  'wings',
  'rack',
  'cabinet',
  'stack',
  'tubes',
  'bulkhead',
  'pod',
  'cradle',
  'iris',
  'ship',
  'blade',
  'dock',
  'cable',
  'spine',
  'deck',
  'truss',
  'gate',
  'hulk',
  'stake',
  'hold',
  'garden',
])
const WOOD = new Set(['rail', 'fence', 'tree', 'cart', 'boat', 'jetty', 'trawler', 'dummy'])
// Cut peat and dug ground. Everything not named here or above (walls, rocks, standing stones, bones) is stone.
const EARTH = new Set(['turf'])
// What grows is walked through, never stood on.
const GROWTH = new Set(['heather', 'reeds'])

/** What the thing standing nearest a point is made of. */
export function material(m: Landscape, p: V): Made {
  let best: Made = 'stone',
    near = Infinity
  for (const o of m.props) {
    const dx = p.x - o.p.x,
      dz = p.z - o.p.z
    if (abs(dx) > 14 || abs(dz) > 14 || GROWTH.has(o.kind)) continue
    const c = cos(o.yaw),
      s = sin(o.yaw)
    const over = max(abs(dx * c + dz * s) - o.w * 0.5, abs(-dx * s + dz * c) - o.d * 0.5)
    if (over < 1 && p.y < o.p.y + o.h + 1.5 && over < near) {
      near = over
      best = METAL.has(o.kind) ? 'metal' : WOOD.has(o.kind) ? 'wood' : EARTH.has(o.kind) ? 'earth' : 'stone'
    }
  }
  return best
}

/** How trodden the ground is at a point, 0 turf to 1 bare: field.ts paints the trail from it. */
export const trodden = (m: Landscape, x: number, z: number) =>
  smooth(3.1, 1.4, m.worn(x, z) + (noise(x * 0.12, z * 0.12) - 0.5) * 2.2)

// The noise of light.ts, in the single precision a screen works it out in: rounded any later, its lattice comes out
// different and the splashes would miss the water that is drawn.
const f32 = Math.fround
const part = (v: number) => f32(v - floor(v))
function h12(x: number, y: number) {
  let a = part(f32(x * f32(0.1031))),
    b = part(f32(y * f32(0.1031))),
    c = a
  const d = f32(f32(f32(a * f32(b + f32(33.33))) + f32(b * f32(c + f32(33.33)))) + f32(c * f32(a + f32(33.33))))
  a = f32(a + d)
  b = f32(b + d)
  c = f32(c + d)
  return part(f32(f32(a + b) * c))
}
function h13(x: number, y: number, z: number) {
  let a = part(f32(x * f32(0.1031))),
    b = part(f32(y * f32(0.1031))),
    c = part(f32(z * f32(0.1031)))
  const d = f32(f32(f32(a * f32(c + f32(31.32))) + f32(b * f32(b + f32(31.32)))) + f32(c * f32(a + f32(31.32))))
  a = f32(a + d)
  b = f32(b + d)
  c = f32(c + d)
  return part(f32(f32(a + b) * c))
}
const ease = (f: number) => f * f * (3 - 2 * f)
function vnoise(x: number, y: number) {
  const i = floor(x),
    j = floor(y),
    u = ease(x - i),
    v = ease(y - j)
  return mix(mix(h12(i, j), h12(i + 1, j), u), mix(h12(i, j + 1), h12(i + 1, j + 1), u), v)
}
function grain(x: number, y: number, z: number) {
  const i = floor(x),
    j = floor(y),
    k = floor(z),
    u = ease(x - i),
    v = ease(y - j)
  const layer = (n: number) =>
    mix(mix(h13(i, j, n), h13(i + 1, j, n), u), mix(h13(i, j + 1, n), h13(i + 1, j + 1, n), u), v)
  return mix(layer(k), layer(k + 1), ease(z - k))
}

// The trail as it lies between the corners of the drawn ground.
function trail(m: Landscape, x: number, z: number) {
  const i = floor(x / GRID) * GRID,
    j = floor(z / GRID) * GRID,
    u = (x - i) / GRID,
    v = (z - j) / GRID,
    a = trodden(m, i + GRID, j),
    b = trodden(m, i, j + GRID)
  return u + v < 1
    ? trodden(m, i, j) * (1 - u - v) + a * u + b * v
    : trodden(m, i + GRID, j + GRID) * (u + v - 1) + b * (1 - u) + a * (1 - v)
}
/** Whether rain stands at a point of open ground: the same sum as the puddles in light.ts, term for term. */
export function puddled(m: Landscape, x: number, z: number, rain: number) {
  if (rain <= 0) return false
  const mark = trail(m, x, z)
  if (mark < 0.1) return false
  const dx = (m.ground(x + GRID, z) - m.ground(x - GRID, z)) / (2 * GRID),
    dz = (m.ground(x, z + GRID) - m.ground(x, z - GRID)) / (2 * GRID),
    shallow = smooth(0.975, 0.997, 1 / hypot(dx, 1, dz))
  if (!shallow) return false
  const stroke = grain(x * 0.42 + z * 0.19, z * 1.25 - x * 0.27, 3.1),
    fine = grain(x * 2.6, z * 2.6, 5.3),
    grit = grain(x * 15, z * 15, 2.2),
    scuff = grain(x * 1.7 + z * 0.9, z * 1.4 - x * 0.8, 8.4)
  let t = smooth(0.47, 0.53, mark + (stroke - 0.5) * 0.44 + (fine - 0.5) * 0.26)
  t *= 1 - smooth(0.62, 0.7, scuff + (fine - 0.5) * 0.3) * (1 - smooth(0.75, 1, mark)) * 0.8
  const damp = rain * t * smooth(0.1, 0.55, m.ground(x, z) - waterline(m, x, z)[0])
  const dip = vnoise(x * 0.66 + 6.1, z * 0.66 + 6.1) + 0.33 * (stroke - 0.5) + 0.2 * (scuff - 0.5) + 0.18 * (fine - 0.5)
  const level = dip + 0.29 * rain + 0.075 * (grit - 0.5)
  return Math.sqrt(damp) * smooth(0.817, 0.851, level) * shallow > 0.4
}
/** Whether a floor indoors has water or oil standing on it there: the puddles of light.ts, from the baked plan. */
function pooled(plan: Pools, x: number, z: number) {
  const { w, h, data } = plan,
    a = (x - plan.x) / plan.cell - 0.5,
    b = (z - plan.z) / plan.cell - 0.5,
    i = floor(a),
    j = floor(b)
  if (i < 0 || j < 0 || i + 1 >= w || j + 1 >= h) return false
  const wet = (n: number, k: number) => data[(k * w + n) * 4 + 3] / 255
  const damp = mix(mix(wet(i, j), wet(i + 1, j), a - i), mix(wet(i, j + 1), wet(i + 1, j + 1), a - i), b - j)
  return damp + 0.5 * (grain(x * 0.21, z * 0.21, 9.1) - 0.5) + 0.22 * (grain(x * 0.83, z * 0.83, 2.3) - 0.5) > 0.58
}

export interface Underfoot {
  made: Made
  /** 0 dry to 1 soaked. */
  wet: number
  /** Dry ground, water standing on it, or water to wade in. */
  water: 'none' | 'puddle' | 'deep'
  /** The height things are thrown up from: the ground, or the top of the water over it. */
  y: number
}
/** What is under a boot at `p`, with this much rain falling. Fills in and returns `out`. */
export function underfoot(m: Landscape, p: V, rain: number, plan: Pools | undefined, out: Underfoot): Underfoot {
  const { x, y, z } = p
  out.wet = 0
  out.water = 'none'
  out.y = y
  if (m.area >= Area.Halls) {
    out.made = 'metal'
    if (plan && abs(y) < 0.05 && pooled(plan, x, z)) {
      out.water = 'puddle'
      out.wet = 1
    }
    // The bed of the glass garden is real ground, kept watered, with a stream through it.
    if (m.area === Area.Ship)
      for (const o of m.props) {
        if (o.kind !== 'garden') continue
        const dx = x - o.p.x,
          dz = z - o.p.z,
          c = cos(o.yaw),
          s = sin(o.yaw),
          u = dx * c + dz * s,
          v = dz * c - dx * s,
          up = y - o.p.y
        if (hypot(u, v) > GARDEN.bed || up < 0.1 || up > 1.15) continue
        out.made = 'earth'
        out.wet = 0.7
        out.water = fromStream(u, v) < 1 ? 'puddle' : 'none'
      }
    return out
  }
  const ground = m.ground(x, z),
    level = m.water(x, z)
  if (level > y + 0.03) {
    out.made = 'earth'
    out.wet = 1
    out.water = 'deep'
    out.y = level
    return out
  }
  const up = y - ground > 0.16
  // The broken causeway is laid stone, though the land takes it for ground (map.ts).
  const laid = m.area === Area.Island && z > -152 && z <= 10
  out.made = up ? material(m, p) : laid || roofed(m, x, y, z) ? 'stone' : 'earth'
  if (rain > 0 && !sheltered(m, x, y + 0.15, z)) {
    out.wet = smooth(0.02, 0.5, rain)
    if (!up && !laid && puddled(m, x, z, rain)) out.water = 'puddle'
  }
  if (up || laid) return out
  // The margin of a pool or the sea stays damp in any weather, and so does the water in the cave.
  const [margin, sea] = waterline(m, x, z)
  out.wet = max(out.wet, 1 - smooth(0.05, sea ? 0.9 : 0.3, y - margin))
  const pool = sump(m, x, z)
  if (pool !== undefined && abs(y - pool) < 0.4) {
    out.water = 'puddle'
    out.wet = 1
    out.y = max(y, pool)
  }
  return out
}

const here: Underfoot = { made: 'earth', wet: 0, water: 'none', y: 0 }
/** The colour of the loose bits a jump or a landing throws up: `dry` on dry ground, water where it is wet. */
export function grit(g: Run, dry: number) {
  if (g.area > Area.Island) return 0xb3cdd4
  const rain = weather(g.area, clamp(g.progress / g.map.length))?.rain ?? 0
  return underfoot(g.map, g.p, rain, undefined, here).wet > 0.5 ? 0xbfd3da : dry
}
