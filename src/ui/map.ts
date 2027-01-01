import { Area } from '../game/ids'
import type { GrassSheet } from '../world/grass'
import { abs, atan2, clamp, cos, floor, hash, hypot, max, min, mix, noise, sin, smooth, V } from '../game/math'
import { caveBlocks } from '../world/cave'
import { gardenSolids } from '../world/garden'
import { giant } from '../enemies/leviathan'
import { beam, HOLD, HULL, TOMB } from '../world/places'
import { fortStones } from '../world/ringfort'
import { enterFaces, type Face, ridge, roundSolid } from '../game/solids'

export type Kind =
  | 'Hunter'
  | 'Crawler'
  | 'Soldier'
  | 'Guard'
  | 'Harvester'
  | 'Peat'
  | 'Wall'
  | 'Nester'
  | 'Sea'
  | 'Wraith'
  | 'Dweller'
  | 'Golem'
  | 'Mimic'
  | 'Pipe'
  | 'Swarm'
  | 'Shrike'
  | 'Claw'
  | 'Leech'
  // One to each place off the way (oddities.ts).
  | 'Listener'
  | 'Stone'
  | 'Snapper'
  | 'Jammer'
  | 'Crate'
  | 'Double'
  | 'Traitor'
  | 'Bog'
  | 'Mast'
  | 'Halls'
  | 'Remnant'
  | 'Core'
// 'Buy', 'Slot' and 'Tune' are the depot's kiosks: a drone or room for more of them
// for scrap, an upgrade for cells. 'Alarm', 'Siege' and 'Pick' are an alarm post, the fight it calls and what it pays (alarm.ts).
export type Stock =
  | 'Upgrade'
  | 'Repair'
  | 'Build'
  | 'Trade'
  | 'Hack'
  | 'Scrap'
  | 'Cell'
  | 'Buy'
  | 'Slot'
  | 'Tune'
  | 'Alarm'
  | 'Siege'
  | 'Pick'
export type PropKind =
  | 'cottage'
  | 'gutted'
  | 'belfry'
  | 'dyke'
  | 'rail'
  | 'tree'
  | 'rock'
  | 'cart'
  | 'well'
  | 'gate'
  | 'pump'
  | 'gouge'
  | 'pipe'
  | 'slab'
  | 'gantry'
  | 'lookout'
  | 'pier'
  | 'skerry'
  | 'hut'
  | 'arch'
  | 'steps'
  | 'crash'
  | 'mast'
  | 'husk'
  | 'wings'
  | 'rack'
  | 'cabinet'
  | 'tubes'
  | 'vein'
  | 'bulkhead'
  | 'glass'
  | 'pod'
  | 'column'
  // The Remnant's ground: shelving, and the grid hung over its aisles.
  | 'stack'
  | 'net'
  | 'cradle'
  | 'iris'
  | 'ship'
  | 'blade'
  | 'dock'
  | 'bridge'
  | 'cable'
  | 'spine'
  | 'deck'
  | 'truss'
  | 'heather'
  | 'reeds'
  | 'cairn'
  | 'fence'
  | 'stones'
  // The moor's own (moorProps.ts).
  | 'stake'
  | 'turf'
  | 'bones'
  | 'boat'
  | 'hulk'
  // Places to go into or out onto (places.ts).
  | 'jetty'
  | 'trawler'
  | 'tomb'
  | 'menhir'
  | 'hold'
  | 'dummy'
  | 'cave'
  | 'ringfort'
  // The mothership's glass garden (garden.ts).
  | 'garden'
  | 'leviathan'
export interface Prop {
  kind: PropKind
  p: V
  yaw: number
  w: number
  h: number
  d: number
  seed: number
}
// `up` is a height over the ground to look down from, for what lies on a floor or a platform.
export type Cache = [x: number, north: number, kind: Stock, n: number, up?: number]
// A ladder that can be climbed: the middle of its rungs' plane, the way it faces (out from what it stands
// against), and the heights of its foot and of the floor it leads to.
export interface Ladder {
  x: number
  z: number
  nx: number
  nz: number
  bottom: number
  top: number
  // The height of one of its rungs; the rest are RUNGS apart from it.
  rung: number
}
export const RUNGS = 0.42
export type Camp = [x: number, north: number, kind: Kind, pack?: number, yaw?: number]
// Maps are drawn east, north, height. The camera looks north (-Z) on entry.
export type Knot = [east: number, north: number, height: number, radius: number]
type Spot = [x: number, north: number, rx: number, rz: number, y: number]
type Edge = [north: number, x: number]
interface Segment {
  x: number
  z: number
  dx: number
  dz: number
  len: number
  start: number
  y: number
  dy: number
  r: number
  dr: number
}
export interface Rect {
  x: number
  z: number
  bottom: number
  top: number
  w: number
  d: number
  c: number
  s: number
  radius: number
  faces?: Face[]
}
interface RoutePoint {
  x: number
  z: number
  y: number
  width: number
  dist: number
  along: number
  yaw: number
}
// A house's measures, shared by its drawing (cottages.ts) and its solids: wall thickness, the foundation's top
// that is the floor inside, half the door's width and the height of its lintel.
export const HOUSE = { wall: 0.5, floor: 0.425, door: 0.8, lintel: 2.78 }
// The cutter's ledge (a share of its height) and how far out from its side the ladder up to it stands.
export const PUMP = { ledge: 0.66, out: 1 }
export const GRID = 2
export const SEA = -6
const outside = -80
// The broken causeway ends at this distance north. West of it the island's rock face stands out of the
// sea for up to `apron` metres further south, so the headland meets the water instead of hanging over it.
const LANDING = 152
const apron = 30
const bucket = (x: number, z: number) => (floor(x / 24) + 2048) * 4096 + floor(z / 24)
function interval(axis: number[], v: number) {
  let lo = 0,
    hi = axis.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (axis[mid] > v) hi = mid
    else lo = mid
  }
  return lo
}
function coastAt(edge: Edge[], s: number) {
  let i = 0
  while (i + 1 < edge.length && edge[i + 1][0] < s) i++
  const a = edge[i],
    b = edge[i + 1]
  return b ? mix(a[1], b[1], clamp((s - a[0]) / (b[0] - a[0]))) : a[1]
}
function belly(x: number, s: number, e: Spot) {
  return ((x - e[0]) / e[2]) ** 2 + ((s - e[1]) / e[3]) ** 2
}

export class Landscape {
  path: Segment[] = []
  length = 0
  props: Prop[] = []
  stock: Cache[] = []
  grass: GrassSheet = []
  camps: Camp[] = []
  pools: Spot[] = []
  folds: Spot[] = []
  scars: Spot[] = []
  // Side paths, and the way in, cut through a surveyed place: each a run of knots, level across its radius, its
  // banks running out over `bank` metres.
  spurs: { knots: Knot[]; bank: number }[] = []
  cliffs: Edge[] = []
  // Where the land ends and drops to the sea: past `from` north (and `west` and `south`, where given) there is only
  // the way itself, `neck` metres to each side and as far beyond the gate, and the guardian's ground, a headland `rim`
  // metres across whose cliff stands right behind its fence.
  // How high the land stands: above `cap` it levels off into open ground instead of rising into mountains.
  cap = Infinity
  bounds?: { from: number; west?: number; south?: number; neck: number; rim?: number }
  rooms: Rect[] = []
  holes: Rect[] = []
  // Grids hung over an aisle: the scavenger cannot get up through one. Drones, shots and what flies pass between its
  // bars. [west, north edge (z), east, south edge (z), height].
  nets: [x0: number, z0: number, x1: number, z1: number, y: number][] = []
  blocks: Rect[] = []
  ladders: Ladder[] = []
  seal?: Rect
  goal: V
  boss: V
  start: V
  // Different spatial indices for fixed collision, terrain samples, and the route.
  private cells = new Map<number, Rect[]>()
  private heights = new Map<number, number>()
  private routes = new Map<number, Segment[]>()
  private section?: { east: number[]; north: number[]; rows: number[][] }

  // Survey stations across the map and a series of cross-sections, south to north.
  // The first number on a section is its northing. The rest are the exact heights
  // at the stations. A knot must coincide with a vertex of the collision mesh.
  sculpt(east: number[], rows: number[][]) {
    const north = rows.map((row) => row[0])
    for (const axis of [east, north]) {
      if (axis.length < 2 || axis.some((v, i) => !Number.isFinite(v) || v % GRID !== 0 || (i > 0 && v <= axis[i - 1])))
        throw new Error('Terrain stations must increase along the ground grid')
    }
    for (const row of rows)
      if (row.length !== east.length + 1 || !row.every(Number.isFinite))
        throw new Error(`Missing terrain height at north ${row[0]}`)
    this.section = { east, north, rows }
    this.heights.clear()
  }

  // Cut a path into the survey. Later ones lie over earlier ones.
  spur(bank: number, ...knots: Knot[]) {
    this.spurs.push({ knots, bank })
    this.heights.clear()
  }
  // The nearest point of a run of knots: how far off it is, and the height and radius there.
  private beside(knots: Knot[], x: number, s: number) {
    let dist = Infinity,
      y = 0,
      r = 0
    for (let i = 1; i < knots.length; i++) {
      const a = knots[i - 1],
        b = knots[i],
        dx = b[0] - a[0],
        ds = b[1] - a[1],
        t = clamp(((x - a[0]) * dx + (s - a[1]) * ds) / (dx * dx + ds * ds)),
        d = hypot(x - a[0] - dx * t, s - a[1] - ds * t)
      if (d >= dist) continue
      dist = d
      y = mix(a[2], b[2], t)
      r = mix(a[3], b[3], t)
    }
    return { dist, y, r }
  }
  /** How far a point is from anything trodden: the way itself, or a side path. */
  worn(x: number, z: number) {
    let d = this.route(x, z).dist
    for (const { knots } of this.spurs) d = min(d, this.beside(knots, x, -z).dist)
    return d
  }

  constructor(
    public area: number,
    knots: Knot[],
    boss: [number, number],
  ) {
    for (let i = 1; i < knots.length; i++) {
      const [x, s, y, r] = knots[i - 1],
        [x1, s1, y1, r1] = knots[i],
        len = hypot(x1 - x, s1 - s)
      this.path.push({
        x,
        z: -s,
        dx: x1 - x,
        dz: s - s1,
        len,
        start: this.length,
        y,
        dy: y1 - y,
        r,
        dr: r1 - r,
      })
      this.length += len
    }
    this.start = new V(knots[0][0], knots[0][2], -knots[0][1])
    const end = knots[knots.length - 1]
    this.goal = new V(end[0], end[2], -end[1])
    this.boss = new V(boss[0], 0, -boss[1])
  }
  finish() {
    if (this.bounds) {
      const drops = (x: number, s: number) => this.inland(x, -s) < 2
      this.grass = this.grass.filter(
        ([x, s, ...rows]) =>
          !drops(x, s) && !drops(x + 0.16 * max(...rows.map((r) => r.length)), s + 0.18 * rows.length),
      )
    }
    for (const p of [this.start, this.goal, this.boss]) p.y = this.ground(p.x, p.z)
    const gate = this.props.find((p) => p.kind === 'gate')
    if (gate && this.area) this.seal = this.block(gate.p.x, -gate.p.z, 10.4, 9.4, 1.21, gate.yaw, gate.p.y - 0.4)
    return this
  }
  // Query the path by projection, so a player can explore in either direction.
  route(x: number, z: number): RoutePoint {
    const key = bucket(x, z)
    let nearby = this.routes.get(key)
    if (!nearby) {
      const u = floor(x / 24) * 24 + 12,
        v = floor(z / 24) * 24 + 12
      let best = Infinity
      const distances = this.path.map((line) => {
        const t = clamp(((u - line.x) * line.dx + (v - line.z) * line.dz) / (line.len * line.len))
        const d = hypot(u - line.x - line.dx * t, v - line.z - line.dz * t)
        best = min(best, d)
        return d
      })
      nearby = this.path.filter((_, i) => distances[i] < best + 36)
      this.routes.set(key, nearby)
    }
    let best = Infinity,
      seg = nearby[0],
      t = 0
    for (const l of nearby) {
      const dx = x - l.x,
        dz = z - l.z,
        f = clamp((dx * l.dx + dz * l.dz) / (l.len * l.len))
      const d = (dx - l.dx * f) ** 2 + (dz - l.dz * f) ** 2
      if (d < best) {
        best = d
        seg = l
        t = f
      }
    }
    return {
      x: seg.x + t * seg.dx,
      z: seg.z + t * seg.dz,
      y: seg.y + t * seg.dy,
      width: seg.r + t * seg.dr,
      dist: Math.sqrt(best),
      along: seg.start + t * seg.len,
      yaw: atan2(seg.dx, -seg.dz),
    }
  }
  along(n: number, offset = 0) {
    const l = this.path.find((l) => l.start + l.len >= n) ?? this.path[this.path.length - 1]
    const t = clamp((n - l.start) / l.len)
    const x = l.x + t * l.dx - (l.dz * offset) / l.len,
      z = l.z + t * l.dz + (l.dx * offset) / l.len
    return new V(x, this.ground(x, z), z)
  }
  water(x: number, z: number) {
    if (this.area > Area.Island) return outside
    for (const pool of this.pools) if (belly(x, -z, pool) < 1.08) return pool[4]
    return SEA
  }
  shore(x: number, z: number) {
    return this.cliffs.length ? coastAt(this.cliffs, -z) - x : 500
  }
  drained(x: number, z: number) {
    let v = 0
    for (const e of this.scars) v = max(v, smooth(1.3, 0.15, belly(x, -z, e)))
    return v
  }
  /** How far inside the edge of the land a point is; below nought it is over the drop. */
  inland(x: number, z: number) {
    const b = this.bounds
    if (!b) return 99
    const wander = 5 * noise(x * 0.07, z * 0.07 + 9)
    let d = min(b.from + z, x - (b.west ?? -1e4), -z - (b.south ?? -1e4)) + wander
    if (d > 12) return d
    d = max(d, b.neck - this.route(x, z).dist + wander * 0.4)
    if (b.rim) d = max(d, b.rim - hypot(x - this.boss.x, z - this.boss.z) + wander * 0.3)
    return d
  }
  relief(x: number, z: number): number {
    const lie = this.lie(x, z),
      y = lie > this.cap ? this.cap + (lie - this.cap) * 0.14 : lie,
      b = this.bounds
    if (!b || y <= -14) return y
    let h = y
    if (b.rim) {
      // The guardian's ground is open to its fence: no bank rises round it.
      const d = hypot(x - this.boss.x, z - this.boss.z)
      if (d < b.rim + 12) {
        const cap = this.route(this.boss.x, this.boss.z).y + 2.2 + 0.8 * noise(x * 0.09, z * 0.09)
        const off = smooth(b.neck - 5, b.neck + 5, this.route(x, z).dist)
        // Where the land runs on behind it, the ground climbs back to that.
        const back = 1 - smooth(-14, 8, b.from + z)
        if (y > cap) h = mix(y, cap, off * back * smooth(b.rim - 26, b.rim - 10, d))
      }
    }
    return mix(-14, h, smooth(-7, 0, this.inland(x, z)))
  }
  private lie(x: number, z: number): number {
    if (this.section) {
      const { east, north, rows } = this.section
      const i = interval(east, x),
        j = interval(north, -z)
      const u = clamp((x - east[i]) / (east[i + 1] - east[i]))
      const v = clamp((-z - north[j]) / (north[j + 1] - north[j]))
      const a = rows[j],
        b = rows[j + 1]
      let y = mix(mix(a[i + 1], a[i + 2], u), mix(b[i + 1], b[i + 2], u), v)
      for (const hill of this.folds) {
        const k = smooth(1, 0, belly(x, -z, hill))
        if (k > 0) y += k * (hill[4] + 7 * (noise(x * 0.06, z * 0.06) - 0.5) + 1.6 * (noise(x * 0.19, z * 0.19) - 0.5))
      }
      for (const { knots, bank } of this.spurs) {
        const p = this.beside(knots, x, -z)
        if (p.dist < p.r + bank) y = mix(y, p.y, smooth(p.r + bank, p.r, p.dist))
      }
      return y
    }
    const r = this.route(x, z),
      s = -z
    // A level road of broken causeway is modelled separately from the island.
    if (this.area === Area.Island && s < LANDING) return this.headland(x, s)
    const off = smooth(2, 24, r.dist)
    const edge = r.dist - r.width
    let y =
      r.y +
      off * (3.5 * (noise(x * 0.039, z * 0.039) - 0.5) + 0.6 * sin(z * 0.17 + x * 0.16)) +
      0.48 * (noise(x * 0.19, z * 0.19) - 0.5) +
      0.13 * sin(x * 0.46 - z * 0.18)
    // Soften a switchback's watershed instead of creating a vertical seam between its slopes.
    if (off > 0.01) {
      let sy = 0,
        w = 0
      for (const l of this.routes.get(bucket(x, z))!) {
        const a = x - l.x,
          b = z - l.z,
          t = clamp((a * l.dx + b * l.dz) / (l.len * l.len))
        const d2 = (a - l.dx * t) ** 2 + (b - l.dz * t) ** 2
        const f = 1 / (d2 + 20) ** 2
        w += f
        sy += f * (l.y + t * l.dy)
      }
      y += off * (sy / w - r.y)
    }
    for (const patch of this.folds) y += patch[4] * smooth(1, 0, belly(x, s, patch))
    for (const pool of this.pools) {
      const f = belly(x, s, pool)
      if (f < 1.38) y = mix(pool[4] - 0.18 - 0.83 * max(0, 1 - f), max(y, pool[4] + 0.35), smooth(0.66, 1.38, f))
    }
    const coast = this.shore(x, z)
    // The coast drops to the ocean. The inland limit is a crown of inaccessible crags.
    const ridge = smooth(-2, 24, edge)
    // East of the road the land drops to the sea. The road bends west further on, and the point nearest a
    // far corner of it must not carve a chasm out of the western mountain.
    const east = x > r.x && !(s < 240 && x < -12)
    const fall = this.area === Area.Island && edge > 0 && (east || s > 1170)
    const mountains = 21 + 26 * noise(x * 0.032, z * 0.032) + 9 * noise(x * 0.12, z * 0.12)
    if (fall) y = mix(y, -13, smooth(0, 9, edge))
    else y += ridge * mountains * smooth(-4, 22, coast)
    y = mix(-14, y, smooth(-10, 1, coast))
    return y
  }
  // The sea cliff along the south of the island's western rock. Its crest is the height the land already
  // has at the landing; below that it runs down through scree and a few ledges, in buttresses and gullies,
  // to the water.
  private headland(x: number, s: number): number {
    if (x > -16 || s < LANDING - apron) return -14
    const top = this.sample(x, -LANDING),
      run = clamp(12 + 12 * noise(x * 0.05, 3.1) + 3 * sin(x * 0.21), 11, apron - 1),
      u = clamp((s - (LANDING - run)) / run),
      body = u * 0.5 + 0.5 * u * u * (3 - 2 * u)
    const ledge = 0.05 * sin(u * 13 + x * 0.19) * 4 * u * (1 - u) * top
    return mix(-14, max(top, -13) + ledge, body * smooth(-16, -27, x))
  }
  sample(x: number, z: number): number {
    const key = (x + 4096) * 16384 + z
    const old = this.heights.get(key)
    if (old !== undefined) return old
    const y = this.relief(x, z)
    // Bound CPU cache across a long run. Chunks store their own geometry in the renderer.
    if (this.heights.size > 90000) this.heights.clear()
    this.heights.set(key, y)
    return y
  }
  inside(r: Rect, x: number, z: number, inflate = 0) {
    const a = x - r.x,
      b = z - r.z
    return abs(a * r.c + b * r.s) <= r.w + inflate && abs(-a * r.s + b * r.c) <= r.d + inflate
  }
  ground(x: number, z: number) {
    if (this.area >= Area.Halls) {
      for (const p of this.holes) if (this.inside(p, x, z)) return -18
      let top = outside
      for (const r of this.rooms) if (this.inside(r, x, z)) top = max(top, r.top)
      return top
    }
    if (this.area === Area.Island && -z < LANDING) {
      if (!(-z < -10 || abs(x) > 4.9 || (-z > 99 && -z < 102 && x < 2.4))) return 0
      // South of the causeway is the shore it leaves from.
      if (-z > 0 && (x > -16 || -z < LANDING - apron)) return -14
    }
    // Exact barycentric interpolation on the same triangles used by the renderer.
    const i = floor(x / GRID) * GRID,
      j = floor(z / GRID) * GRID,
      u = (x - i) / GRID,
      v = (z - j) / GRID
    if (u + v < 1) return this.sample(i, j) * (1 - u - v) + this.sample(i + GRID, j) * u + this.sample(i, j + GRID) * v
    return (
      this.sample(i + GRID, j + GRID) * (u + v - 1) +
      this.sample(i, j + GRID) * (1 - u) +
      this.sample(i + GRID, j) * (1 - v)
    )
  }
  // The nearest point to `p` where a pile `r` across lies wholly on footing above the sea: where the spoils of
  // a kill over the water come down.
  footing(p: V, r = 3, reach = 40) {
    let best: V | undefined,
      near = Infinity
    const dry = (x: number, z: number) => this.ground(x, z) > SEA + 0.5
    for (let a = -reach; a <= reach; a++)
      for (let b = -reach; b <= reach; b++) {
        const x = Math.round(p.x) + a,
          z = Math.round(p.z) + b,
          d = (x - p.x) ** 2 + (z - p.z) ** 2
        if (d >= near || !dry(x, z) || !dry(x - r, z) || !dry(x + r, z) || !dry(x, z - r) || !dry(x, z + r)) continue
        near = d
        best = new V(x, this.ground(x, z), z)
      }
    return best
  }
  at(x: number, north: number, up = 0) {
    return new V(x, this.ground(x, -north) + up, -north)
  }
  rect(x: number, s: number, w: number, h: number, d: number, yaw = 0, bottom = this.ground(x, -s)): Rect {
    // yaw follows the pilot: +X is right, local -Z is forward.
    return {
      x,
      z: -s,
      bottom,
      top: bottom + h,
      w: w / 2,
      d: d / 2,
      s: sin(yaw),
      c: cos(yaw),
      radius: hypot(w, d) * 0.5,
    }
  }
  room(x: number, s: number, w: number, d: number, yaw = 0, y = 0) {
    this.rooms.push(this.rect(x, s, w, 1, d, yaw, y - 1))
  }
  block(x: number, s: number, w: number, h: number, d: number, yaw = 0, bottom = this.ground(x, -s)) {
    const r = this.rect(x, s, w, h, d, yaw, bottom)
    this.blocks.push(r)
    const extent = Math.ceil((r.radius + 2) / 24)
    for (let a = -extent; a <= extent; a++)
      for (let b = -extent; b <= extent; b++) {
        const k = bucket(x + a * 24, -s + b * 24)
        if (!this.cells.has(k)) this.cells.set(k, [])
        this.cells.get(k)!.push(r)
      }
    return r
  }
  prop(
    kind: PropKind,
    x: number,
    s: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    solid = false,
    base = this.ground(x, -s),
  ) {
    // A living tree roots on dry ground, never in a pool or the shallows: one planted in the water is
    // moved to the nearest bank.
    if (!this.section && kind === 'tree') {
      const [bx, bs] = this.bank(x, s)
      if (bx !== x || bs !== s) {
        x = bx
        s = bs
        base = this.ground(x, -s)
      }
    }
    this.props.push({ kind, p: new V(x, base, -s), yaw, w, h, d, seed: this.props.length + 91 * this.area })
    if (solid) {
      const footing = kind === 'gutted' || kind === 'cottage' || kind === 'hut' ? 7 : 0.45
      const width = kind === 'blade' && this.area === Area.Ship ? w * 1.15 : w
      if (kind === 'gutted') {
        this.ruin(x, s, w, h, d, yaw, base, footing)
        return
      }
      const body = this.block(x, s, width, h + footing, d, yaw, base - footing)
      if (kind === 'cottage') {
        // Match the slates and chimney in cottages.ts. The overhang has a
        // separate underside, so the player can still walk along the wall.
        const r = w / 2,
          pitch = 0.54
        const crest = r * (0.296 + 0.51 * Math.tan(pitch)) + 0.17 / cos(pitch)
        ridge(this.block(x, s, w + 0.5, crest + 0.18, d + 0.84, yaw, base + h - 0.18), pitch)
        const x0 = x + r * 0.64 * body.c + 0.65 * body.s
        const s0 = s - r * 0.64 * body.s + 0.65 * body.c
        this.block(x0, s0, 1.12, 3.37, 1.2, yaw, base + h)
      } else if (kind === 'hut') {
        const intact = this.props[this.props.length - 1].seed % 3 !== 0
        if (intact) body.top += h * 0.12
        roundSolid(body, h * (intact ? 0.85 : 0.73))
      } else if (kind === 'blade' && this.area === Area.Ship) {
        roundSolid(body, h)
      }
    }
    if (kind === 'lookout') this.lookout(x, s, w, h, d, yaw, base)
    if (kind === 'jetty') this.block(x, s, w, 0.3, d, yaw, base - 0.3)
    if (kind === 'trawler') this.afloat(x, s, w, d, yaw, base)
    if (kind === 'hold') this.carrier(x, s, w, h, d, yaw, base)
    if (kind === 'garden') this.glasshouse(x, s, yaw, base)
    if (kind === 'tomb') this.barrow(x, s, h, yaw, base)
    if (kind === 'cave') this.burrow(x, s, yaw, base)
    if (kind === 'ringfort') this.fort(x, s, yaw, base)
    if (kind === 'leviathan') this.carcass(x, s, yaw, base)
    // The cutter's service ledge, with the ladder up to it.
    if (kind === 'pump') {
      const ledge = base + h * PUMP.ledge
      this.block(x + (w / 2 + 0.45) * sin(yaw), s + (w / 2 + 0.45) * cos(yaw), w * 0.95, 0.14, 0.9, yaw, ledge - 0.14)
      this.ladder(x, s, yaw, 0, -(w / 2 + PUMP.out), -1, base, ledge, 0.1)
    }
    if (kind === 'gantry') this.ladder(x, s, yaw, w * 0.5, d * 0.5 + 0.35, 1, base, base + h + 0.74, -0.1)
    if (kind === 'gate' || kind === 'gantry') {
      for (const k of [-1, 1])
        this.block(x + k * w * 0.5 * cos(yaw), s - k * w * 0.5 * sin(yaw), 1.68, h, d, yaw, base - 0.4)
      this.block(x, s, w * 1.26, 1.48, d, yaw, base + h - 0.74)
    }
  }
  // A ladder at (u, v) in a prop's own axes, facing along its own +z (`way` 1) or -z.
  private ladder(
    x: number,
    s: number,
    yaw: number,
    u: number,
    v: number,
    way: number,
    bottom: number,
    top: number,
    rung = 0,
  ) {
    const c = cos(yaw),
      sn = sin(yaw)
    this.ladders.push({
      x: x + u * c - v * sn,
      z: -s + u * sn + v * c,
      nx: -sn * way,
      nz: c * way,
      bottom,
      top,
      rung: bottom + rung,
    })
  }
  // The rungs in reach of someone standing at `p`: in front of them, not behind or beside.
  rungs(p: V) {
    for (const l of this.ladders) {
      if (p.y < l.bottom - 0.6 || p.y >= l.top) continue
      const dx = p.x - l.x,
        dz = p.z - l.z,
        out = dx * l.nx + dz * l.nz
      if (out > 0.1 && out < 0.95 && abs(dx * l.nz - dz * l.nx) < 0.55) return l
    }
  }
  // The machines' lookout, as ruins.ts draws it: four legs that run on up to a sheet roof, a deck with a rail
  // round it, and a gap in the rail over the ladder on its +z side.
  private lookout(x: number, s: number, w: number, h: number, d: number, yaw: number, base: number) {
    const c = cos(yaw),
      sn = sin(yaw),
      r = w / 2,
      f = d / 2
    const part = (u: number, v: number, pw: number, pd: number, bottom: number, top: number) =>
      this.block(x + u * c - v * sn, s - u * sn - v * c, pw, top - bottom, pd, yaw, base + bottom)
    for (const k of [-1, 1]) for (const j of [-1, 1]) part(k * (r - 0.13), j * (f - 0.13), 0.26, 0.26, -1.5, h + 2.7)
    part(0, 0, w + 0.2, d + 0.2, h - 0.22, h)
    for (const k of [-1, 1]) part(k * (r - 0.05), 0, 0.1, d, h, h + 1)
    part(0, -(f - 0.05), w, 0.1, h, h + 1)
    for (const k of [-1, 1]) part(k * (r / 2 + 0.3), f - 0.05, r - 0.6, 0.1, h, h + 1)
    part(0, 0, w + 0.5, d + 0.5, h + 2.7, h + 2.86)
    this.ladder(x, s, yaw, 0, f + 0.2, 1, base, base + h)
  }
  // Blocks laid in a prop's own axes: across, back to front (+v out through its front), and up from its base.
  private laid(x: number, s: number, yaw: number, base: number) {
    const c = cos(yaw),
      sn = sin(yaw)
    return (u: number, v: number, w: number, d: number, bottom: number, top: number) =>
      this.block(x + u * c - v * sn, s - u * sn - v * c, w, top - bottom, d, yaw, base + bottom)
  }
  // A boat to be walked about on: the deck in five lengths as wide as the hull is there, the rail along each side but
  // for the gap amidships, the hatch, the wheelhouse and the mast.
  private afloat(x: number, s: number, w: number, d: number, yaw: number, base: number) {
    const part = this.laid(x, s, yaw, base),
      n = 7
    for (let i = 0; i < n; i++) {
      const len = d / n,
        z = -d / 2 + (i + 0.5) * len,
        half = min(beam(w, d, z - len * 0.3), beam(w, d, z + len * 0.3))
      part(0, z, half * 2, len, -2.2, 0)
      if (i !== (n - 1) / 2) for (const k of [-1, 1]) part(k * (half - 0.02), z, 0.24, len, -1, HULL.rail)
    }
    part(0, d / 2 - 0.02, beam(w, d, d / 2) * 2, 0.24, -1, HULL.rail)
    const [hw, hh, hd, hz] = HULL.house
    part(0, hz, hw, hd, 0, hh + 0.14)
    part(0, -0.9, 1.6, 1.4, 0, 0.35)
    part(0, -d * 0.2, 0.26, 0.26, 0, 5.6)
  }
  // The hold of a fallen carrier: a floor, two walls, a roof with a hole in it, and its cargo.
  private carrier(x: number, s: number, w: number, h: number, d: number, yaw: number, base: number) {
    const part = this.laid(x, s, yaw, base),
      { wall, floor, hole, cargo } = HOLD,
      f = d / 2
    part(0, 0, w, d, -1, floor)
    // The ramp, in steps too low to notice.
    part(0, f + 0.7, w - 1.5, 1.4, -1, floor * 0.75)
    part(0, f + 2.1, w - 1.5, 1.4, -1, floor * 0.35)
    for (const k of [-1, 1]) part(k * (w / 2 - wall / 2), 0, wall, d, -1, h)
    part(0, (hole[1] + f) / 2, w, f - hole[1], h - 0.25, h)
    part(0, (hole[0] - f) / 2, w, hole[0] + f, h - 0.25, h)
    for (const [u, v, cw, cd, ch] of cargo) part(u, v, cw, cd, 0, floor + ch)
  }
  // The glass garden: its glass and ribs, the beam round it, the bed and what stands about, as garden.ts lists them.
  private glasshouse(x: number, s: number, yaw: number, base: number) {
    const c = cos(yaw),
      sn = sin(yaw)
    for (const [u, v, w, d, from, to, turn = 0, round] of gardenSolids()) {
      const b = this.block(x + u * c - v * sn, s - u * sn - v * c, w, to - from, d, yaw + turn, base + from)
      if (round !== undefined) roundSolid(b, round)
    }
  }
  // The passage grave: strips across it from back to front, solid but for the way in and the chamber, a roof over all
  // of it and the turf on that.
  private barrow(x: number, s: number, h: number, yaw: number, base: number) {
    const part = this.laid(x, s, yaw, base),
      { r, ceiling, strips, hall, room, from, to, crown } = TOMB
    // The strips meet the ends of the chamber, so its corners are square.
    const cuts = [-r, (-r + from) / 2, from, (from + to) / 2, to]
    for (let i = 1; i <= strips - 4; i++) cuts.push(to + ((r - to) * i) / (strips - 4))
    for (let i = 1; i < cuts.length; i++) {
      const z = (cuts[i - 1] + cuts[i]) / 2,
        d = cuts[i] - cuts[i - 1],
        out = Math.sqrt(r * r - z * z) + 0.15,
        inner = z < from ? 0 : z < to ? room : hall
      if (inner) for (const k of [-1, 1]) part((k * (out + inner)) / 2, z, out - inner, d, -1, ceiling)
      else part(0, z, out * 2, d, -1, ceiling)
      part(0, z, out * 2, d, ceiling, h)
    }
    part(0, 0, r * 1.32, r * 1.32, h, h + crown * 0.62)
    part(0, 0, r * 0.8, r * 0.8, h, h + crown * 0.84)
  }
  // The hollow tor (cave.ts): its walls stand at every angle, so each block has a turn of its own.
  private burrow(x: number, s: number, yaw: number, base: number) {
    for (const [u, v, w, d, lo, hi, turn] of caveBlocks())
      this.block(x + u * cos(yaw) - v * sin(yaw), s - u * sin(yaw) - v * cos(yaw), w, hi - lo, d, yaw + turn, base + lo)
  }
  // The ring fort: every stone of it as ringfort.ts measures it, each turned its own way round the ring.
  private fort(x: number, s: number, yaw: number, base: number) {
    const c = cos(yaw),
      sn = sin(yaw)
    for (const { u, v, w, d, bottom, top, turn } of fortStones())
      this.block(x + u * c - v * sn, s - u * sn - v * c, w, top - bottom, d, yaw + turn, base + bottom)
  }
  // The bones of the sea giant (leviathan.ts), each set down on whatever ground is under it.
  private carcass(x: number, s: number, yaw: number, base: number) {
    const c = cos(yaw),
      sn = sin(yaw)
    giant(
      (u, v) => this.ground(x + u * c - v * sn, -s + u * sn + v * c) - base,
      (u, v, w, d, bottom, top, turn = 0) =>
        this.laid(x + u * c - v * sn, s - u * sn - v * c, yaw + turn, base)(0, 0, w, d, bottom, top),
    )
  }
  // A roofless house, as cottages.ts draws it: four walls of real thickness round an open room, the door in the
  // front with a lintel over it and steps up to it, the foundation's top for a floor and the chimney stack standing
  // up from it. Set down inside by a Lift drone the scavenger stands on the floor, not on the air at the wall heads.
  private ruin(x: number, s: number, w: number, h: number, d: number, yaw: number, base: number, footing: number) {
    const c = cos(yaw),
      sn = sin(yaw),
      r = w / 2,
      f = d / 2,
      { wall: T, floor: F, door: D, lintel: L } = HOUSE
    // A block at (u, v) in the house's own axes, +v out through the front.
    const part = (u: number, v: number, pw: number, pd: number, bottom: number, top: number) =>
      this.block(x + u * c - v * sn, s - u * sn - v * c, pw, top - bottom, pd, yaw, base + bottom)
    part(0, 0, w, d, -footing, F)
    for (const k of [-1, 1]) {
      part(k * (r - T / 2), 0, T, d, -footing, h)
      part((k * (r + D)) / 2, f - T / 2, r - D, T, -footing, h)
    }
    part(0, -(f - T / 2), w, T, -footing, h)
    part(0, f - T / 2, 2 * D, T, L, h)
    // The two worn steps out from the door.
    part(0, f + 0.5, 2 * D + 0.55, 0.8, -footing, 0.18)
    part(r * 0.64, -0.65, 1.12, 1.2, F, h + 3.37)
  }
  // The nearest point to (x, s) where a tree can stand: well above the water and off the road.
  private bank(x: number, s: number): [number, number] {
    const dry = (u: number, v: number) => {
      return this.ground(u, -v) > this.water(u, -v) + 0.7 && this.route(u, -v).dist > 3.5
    }
    if (this.area > Area.Island || dry(x, s)) return [x, s]
    const turn = hash(x * 3.1, s * 1.7) * 6.28
    for (let d = 2; d <= 30; d += 1.5)
      for (let i = 0; i < 16; i++) {
        const a = turn + (i / 16) * 6.283,
          u = x + cos(a) * d,
          v = s + sin(a) * d
        if (dry(u, v)) return [u, v]
      }
    return [x, s]
  }
  span(kind: PropKind, x: number, s: number, endX: number, endS: number, w: number, h: number, solid = true) {
    const len = hypot(endX - x, endS - s)
    const yaw = atan2(endX - x, endS - s)
    // Long walls follow hillside contours. Their individual courses share collision.
    const n = ['dyke', 'rail'].includes(kind) ? Math.ceil(len / 3) : 1
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      this.prop(kind, mix(x, endX, t), mix(s, endS, t), w, h, len / n + 0.03, yaw, solid)
    }
  }
  cache(...entries: Cache[]) {
    this.stock.push(...entries)
  }
  camp(...entries: Camp[]) {
    this.camps.push(...entries)
  }
  // Cast straight down, ignoring anything overhead. Shadows and targeted
  // blasts should sit on the deck under the player, even on a raised perch.
  floorBelow(x: number, y: number, z: number) {
    let floor = this.ground(x, z)
    const blocks = this.cells.get(bucket(x, z))
    if (!blocks) return floor
    cover: for (const b of blocks) {
      if (b.top <= floor || b.bottom > y || b.top <= b.bottom) continue
      const u = (x - b.x) * b.c + (z - b.z) * b.s
      const v = (z - b.z) * b.c - (x - b.x) * b.s
      if (abs(u) > b.w || abs(v) > b.d) continue
      let top = b.top
      if (b.faces) {
        for (const f of b.faces) {
          const d = f.edge - u * f.x - v * f.z
          if (d < 0) continue cover
          if (f.rise) top = min(top, b.bottom + d / f.rise)
        }
      }
      if (top <= y) floor = max(floor, top)
    }
    return floor
  }
  /** The top of everything that stands within `r` of a point, roofs and all, or the ground. */
  skyline(x: number, z: number, r: number) {
    let top = this.ground(x, z)
    for (const b of this.cells.get(bucket(x, z)) ?? [])
      if (b.top > top && b.top > b.bottom && this.inside(b, x, z, r)) top = b.top
    return top
  }
  // Highest foot position that fits beneath the next overhead solid. Use
  // a circle in the block's own axes, as for sideways contact below.
  headroom(p: V, radius: number, height: number) {
    const blocks = this.cells.get(bucket(p.x, p.z))
    let limit = Infinity
    for (const [x0, z0, x1, z1, y] of this.nets)
      if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && p.y + height <= y + 0.3) limit = min(limit, y)
    if (!blocks) return limit - height
    for (const b of blocks) {
      if (b.bottom < p.y + height - 1e-6 || b.bottom >= limit || b.top <= b.bottom) continue
      const dx = p.x - b.x,
        dz = p.z - b.z
      const a = dx * b.c + dz * b.s,
        t = -dx * b.s + dz * b.c
      const x = max(0, abs(a) - b.w),
        z = max(0, abs(t) - b.d)
      if (x * x + z * z >= radius * radius - 1e-8) continue
      if (b.faces && b.faces.some((f) => a * f.x + t * f.z >= f.edge + radius)) continue
      limit = b.bottom
    }
    return limit - height
  }
  // Push a capsule out of oriented static cover and return support height.
  resolve(p: V, radius: number, height: number, step: number) {
    let support = this.ground(p.x, p.z)
    const blocks = this.cells.get(bucket(p.x, p.z))
    if (!blocks) return support
    cover: for (const b of blocks) {
      if (
        p.y + height <= b.bottom + 1e-6 ||
        b.top <= b.bottom ||
        abs(p.x - b.x) > b.radius + radius ||
        abs(p.z - b.z) > b.radius + radius
      )
        continue
      const x = (p.x - b.x) * b.c + (p.z - b.z) * b.s,
        z = -(p.x - b.x) * b.s + (p.z - b.z) * b.c
      if (abs(x) >= b.w + radius || abs(z) >= b.d + radius) continue
      let dx = x - clamp(x, -b.w, b.w),
        dz = z - clamp(z, -b.d, b.d)
      const len = hypot(dx, dz)
      if (len >= radius) continue
      let top = b.top
      if (b.faces) {
        // Project the feet onto the actual surface, including a narrow
        // allowance for the toes. Below it, push along the nearest face.
        let nearest = Infinity,
          nx = 0,
          nz = 0
        for (const f of b.faces) {
          const reach = f.edge - x * f.x - z * f.z
          if (reach <= -radius) continue cover
          if (f.rise) top = min(top, b.bottom + (reach + radius * 0.15) / f.rise)
          const gap = reach - f.rise * max(0, p.y - b.bottom)
          if (gap < nearest) {
            nearest = gap
            nx = f.x
            nz = f.z
          }
        }
        if (top < b.bottom) continue
        if (p.y + step < top && nearest < min(b.w - abs(x), b.d - abs(z))) {
          p.x += (nearest + radius) * (nx * b.c - nz * b.s)
          p.z += (nearest + radius) * (nx * b.s + nz * b.c)
          continue
        }
      }
      if (p.y + step >= top) {
        support = max(support, top)
        continue
      }
      if (len > 0.0001) {
        dx *= radius / len - 1
        dz *= radius / len - 1
      } else if (b.w - abs(x) < b.d - abs(z)) dx = (x < 0 ? -1 : 1) * (b.w + radius - abs(x))
      else dz = (z < 0 ? -1 : 1) * (b.d + radius - abs(z))
      p.x += dx * b.c - dz * b.s
      p.z += dx * b.s + dz * b.c
    }
    return max(support, this.ground(p.x, p.z))
  }
  // Slab intersection catches fast rounds and thin, rotated cover between steps.
  trace(a: V, b: V, padding = 0, terrain = true) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      dz = b.z - a.z
    const len = hypot(dx, dy, dz)
    let end = 1
    const count = Math.ceil(len / 18)
    let previous: Rect[] | undefined
    for (let i = 0; i <= count; i++) {
      const t = count ? i / count : 0
      const here = this.cells.get(bucket(a.x + dx * t, a.z + dz * t))
      if (!here || here === previous) continue
      previous = here
      for (const r of here) {
        if (
          r.top <= r.bottom ||
          min(a.y, b.y) > r.top + padding ||
          max(a.y, b.y) < r.bottom - padding ||
          min(a.x, b.x) > r.x + r.radius + padding ||
          max(a.x, b.x) < r.x - r.radius - padding ||
          min(a.z, b.z) > r.z + r.radius + padding ||
          max(a.z, b.z) < r.z - r.radius - padding
        )
          continue
        const ax = (a.x - r.x) * r.c + (a.z - r.z) * r.s,
          az = -(a.x - r.x) * r.s + (a.z - r.z) * r.c
        const vx = dx * r.c + dz * r.s || 1e-10,
          vz = -dx * r.s + dz * r.c || 1e-10,
          vy = dy || 1e-10
        const x1 = (-r.w - padding - ax) / vx,
          x2 = (r.w + padding - ax) / vx
        const z1 = (-r.d - padding - az) / vz,
          z2 = (r.d + padding - az) / vz
        const y1 = (r.bottom - padding - a.y) / vy,
          y2 = (r.top + padding - a.y) / vy
        const entry = max(0, min(x1, x2), min(z1, z2), min(y1, y2))
        const exit = min(end, max(x1, x2), max(z1, z2), max(y1, y2))
        if (entry > exit) continue
        end = r.faces ? min(end, enterFaces(r.faces, ax, a.y - r.bottom, az, vx, dy, vz, padding, entry, exit)) : entry
      }
    }
    if (terrain) {
      const n = Math.ceil(len / (padding > 0.1 ? 0.48 : 1.15))
      for (let i = 1; i <= n && i / n < end + 0.0001; i++) {
        const t = i / n
        if (a.y + dy * t - padding < this.ground(a.x + dx * t, a.z + dz * t)) {
          end = (i - 1) / n
          break
        }
      }
    }
    return end
  }
}
