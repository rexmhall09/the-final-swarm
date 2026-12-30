import { Area } from './ids'
import { abs, atan2, floor, hypot, max, min, V } from './math'
import type { Landscape } from '../ui/map'
import type { Enemy, Run } from './session'

// The way round cover for a walker that cannot go straight at the scavenger.
//
// A walker looks down its straight line now and then, stepping the line with its own body the way it walks
// (cover it would be pushed off, a gap, a rise it cannot climb). While the line is open it charges as it always
// has. When it is shut it follows a distance field spread out from the scavenger over an 80 m square of half-metre
// cells: one field per body size, shared by every walker of that size, grown only as far as the walkers that need
// it, grown again once the scavenger has moved a step and a half, and spread over frames by a fixed budget. What
// the cells hold is learnt once and kept as the square follows the scavenger. A walker the field cannot reach (a
// scavenger on a ledge or over a gap, or a way only narrower bodies fit) keeps charging as before.

const CELL = 0.5,
  SIDE = 160,
  CELLS = SIDE * SIDE,
  SPAN = SIDE * CELL,
  // Cells settled per frame for all walkers and body sizes together.
  BUDGET = 800,
  // How often a walker looks down its straight line again, and how far off it starts going round. The square is
  // moved when the scavenger is 4 m from its middle and grown again after they go a step and a half, so a walker
  // that far off is inside it.
  LOOK = 0.2,
  REACH = 34
// Two body sizes: a golem, and every other walker.
const sizes = [
  [0.75, 2.45],
  [1.22, 3.4],
]
// What is left of this frame's budget.
const spent = { frame: -1, left: 0 }
const DX = [1, -1, 0, 0, 1, 1, -1, -1],
  DZ = [0, 0, 1, -1, 1, -1, 1, -1]
const at = new V()

class Field {
  // Cell 0's centre. The window moves with the scavenger, and the cover inside it is learnt as it is needed.
  x = 0
  z = 0
  open = new Int8Array(CELLS)
  floor = new Float32Array(CELLS)
  spare = new Int8Array(CELLS)
  under = new Float32Array(CELLS)
  dist = new Float32Array(CELLS)
  // 2 × generation: reached; 2 × generation + 1: settled.
  mark = new Int32Array(CELLS)
  // The cells waiting to be settled, nearest first: only the edge of what is settled (a few hundred at most).
  heap = new Int32Array(4096)
  keys = new Float32Array(4096)
  size = 0
  gen = 0
  seeded = false
  tx = 1e9
  tz = 1e9
  built = -1e9
  // When the budget last ran out before a walker's cell was reached.
  short = -1e9
  blocks = -1
  holes = -1
  seal = 0
  constructor(
    public map: Landscape,
    public radius: number,
    public height: number,
  ) {}
  // A cell a body of this size can stand in: ground under it, and not pushed off cover. 1 is open ground,
  // 3 the top of low cover it can step up on, 2 shut.
  cell(i: number) {
    const known = this.open[i]
    if (known) return known !== 2
    const m = this.map,
      x = this.x + (i % SIDE) * CELL,
      z = this.z + floor(i / SIDE) * CELL,
      y = m.ground(x, z)
    let ok = y > -4.9
    if (ok) {
      at.set(x, y, z)
      const h = m.resolve(at, this.radius, this.height, 0.29)
      ok = hypot(at.x - x, at.z - z) < 0.02 && h < y + 0.37
      this.floor[i] = h
    }
    this.open[i] = !ok ? 2 : this.floor[i] > y + 0.01 ? 3 : 1
    return ok
  }
  index(x: number, z: number) {
    const i = Math.round((x - this.x) / CELL),
      j = Math.round((z - this.z) / CELL)
    return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? -1 : j * SIDE + i
  }
  // A walker can step from cell a to its neighbour b: both open, no corner cut, and no rise it cannot climb.
  step(a: number, b: number, k: number) {
    if (!this.cell(b)) return false
    if (k > 3 && !(this.cell(a + DX[k]) && this.cell(a + DZ[k] * SIDE))) return false
    // Up the land it climbs as it walks; onto cover only what it can step up from where it stands.
    return this.floor[b] - this.floor[a] <= (this.open[b] === 3 ? 0.29 : this.map.area > Area.Island ? 0.37 : 1.2)
  }
  push(i: number, d: number) {
    if (this.size >= this.heap.length) return
    let n = this.size++
    while (n > 0) {
      const p = (n - 1) >> 1
      if (this.keys[p] <= d) break
      this.heap[n] = this.heap[p]
      this.keys[n] = this.keys[p]
      n = p
    }
    this.heap[n] = i
    this.keys[n] = d
  }
  pop() {
    const top = this.heap[0],
      last = this.heap[--this.size],
      d = this.keys[this.size]
    let n = 0
    for (;;) {
      let c = n * 2 + 1
      if (c >= this.size) break
      if (c + 1 < this.size && this.keys[c + 1] < this.keys[c]) c++
      if (this.keys[c] >= d) break
      this.heap[n] = this.heap[c]
      this.keys[n] = this.keys[c]
      n = c
    }
    this.heap[n] = last
    this.keys[n] = d
    return top
  }
  // Grow the field again from where the scavenger stands now.
  grow(g: Run) {
    const m = this.map,
      p = g.p
    const seal = m.seal?.top ?? 0
    // The gate's seal is the only cover that changes in a run.
    if (this.blocks !== m.blocks.length || this.holes !== m.holes.length || this.seal !== seal) {
      this.open.fill(0)
      this.blocks = m.blocks.length
      this.holes = m.holes.length
      this.seal = seal
    }
    // Keep the scavenger near the middle, so every walker within reach of them is inside. What is already known
    // of the cover moves across with it.
    const si = Math.round((p.x - SPAN / 2 - this.x) / CELL),
      sj = Math.round((p.z - SPAN / 2 - this.z) / CELL)
    if (abs(si) > 8 || abs(sj) > 8) {
      const open = this.spare,
        level = this.under
      open.fill(0)
      for (let j = max(0, -sj); j < min(SIDE, SIDE - sj); j++) {
        const from = (j + sj) * SIDE + max(0, si),
          to = j * SIDE + max(0, -si),
          n = SIDE - abs(si)
        if (n <= 0) break
        open.set(this.open.subarray(from, from + n), to)
        level.set(this.floor.subarray(from, from + n), to)
      }
      this.spare = this.open
      this.under = this.floor
      this.open = open
      this.floor = level
      this.x += si * CELL
      this.z += sj * CELL
    }
    this.gen++
    this.size = 0
    this.tx = p.x
    this.tz = p.z
    this.built = g.t
    this.seeded = false
    // Start from the open cells right round the scavenger that it could reach out and touch.
    const c = this.index(p.x, p.z)
    if (c < 0) return
    const foot = seat
    for (const r of [3, 6]) {
      if (this.seeded) break
      for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i++) {
          const n = c + j * SIDE + i,
            u = (c % SIDE) + i
          if (u < 0 || u >= SIDE || n < 0 || n >= CELLS || this.mark[n] === this.gen * 2) continue
          const x = this.x + u * CELL,
            z = this.z + floor(n / SIDE) * CELL,
            d = hypot(x - p.x, z - p.z)
          if (d > r * CELL || !this.cell(n)) continue
          // Not through cover: a cell on the far side of a thin wall is no place to reach them from.
          const y = max(this.floor[n], p.y) + 0.45
          foot.set(x, y, z)
          if (m.trace(foot, eye.set(p.x, y, p.z), 0, false) < 0.999) continue
          this.mark[n] = this.gen * 2
          this.dist[n] = d
          this.push(n, d)
          this.seeded = true
        }
    }
  }
  // Settle cells in order of distance until cell i is settled or this frame's budget runs out.
  reach(g: Run, i: number) {
    if (spent.frame !== g.t) {
      spent.frame = g.t
      spent.left = BUDGET
    }
    const done = this.gen * 2 + 1
    while (this.mark[i] !== done && this.size > 0 && spent.left > 0) {
      const a = this.pop()
      if (this.mark[a] === done) continue
      this.mark[a] = done
      spent.left--
      const u = a % SIDE,
        da = this.dist[a]
      for (let k = 0; k < 8; k++) {
        const x = u + DX[k]
        if (x < 0 || x >= SIDE) continue
        const b = a + DX[k] + DZ[k] * SIDE
        if (b < 0 || b >= CELLS || this.mark[b] === done || !this.cell(b)) continue
        // The walker goes from b towards a.
        const d = da + (k > 3 ? CELL * Math.SQRT2 : CELL)
        if (this.mark[b] === this.gen * 2 && this.dist[b] <= d) continue
        if (!this.step(b, a, k > 3 ? oppose(k) : k ^ 1)) continue
        this.mark[b] = this.gen * 2
        this.dist[b] = d
        this.push(b, d)
      }
    }
    if (this.mark[i] === done) return true
    if (spent.left <= 0) this.short = g.t
    return false
  }
  // A point a few cells down the field from where the walker stands: the furthest of the next six its own body
  // can walk straight to, or else the next cell's centre, which pulls a body that has slid off the line back on.
  aim(g: Run, e: Enemy, w: Way) {
    let i = this.index(e.p.x, e.p.z)
    if (i < 0) return false
    const done = this.gen * 2 + 1
    // A body pressed against cover may stand in a cell its size cannot: start from the best one beside it.
    if (!this.cell(i) || !this.reach(g, i)) {
      let best = -1
      for (let k = 0; k < 8; k++) {
        const u = (i % SIDE) + DX[k],
          n = i + DX[k] + DZ[k] * SIDE
        if (u < 0 || u >= SIDE || n < 0 || n >= CELLS || !this.cell(n) || !this.reach(g, n)) continue
        if (best < 0 || this.dist[n] < this.dist[best]) best = n
      }
      if (best < 0) return false
      i = best
    }
    const start = i
    let n = 0
    for (; n < 6 && this.dist[i] > 0.8; n++) {
      let next = -1
      for (let k = 0; k < 8; k++) {
        const u = (i % SIDE) + DX[k],
          c = i + DX[k] + DZ[k] * SIDE
        if (u < 0 || u >= SIDE || c < 0 || c >= CELLS || this.mark[c] !== done) continue
        if (this.dist[c] < (next < 0 ? this.dist[i] : this.dist[next]) && this.step(i, c, k)) next = c
      }
      if (next < 0) break
      chain[n] = i = next
    }
    const steps = n
    // Failing those, the centre of the cell it stands in, then of any open cell beside it that is no further
    // from the scavenger: a body jammed on a corner backs off onto the field's line before going on.
    const u0 = start % SIDE
    chain[n++] = start
    for (let k = 0; k < 8; k++) {
      const c = start + DX[k] + DZ[k] * SIDE
      if (u0 + DX[k] < 0 || u0 + DX[k] >= SIDE || c < 0 || c >= CELLS || this.mark[c] !== done) continue
      if (this.dist[c] <= this.dist[start] + CELL * 0.5 && n < chain.length) chain[n++] = c
    }
    const r = min(1.37, e.size * 0.69),
      y = e.p.y - e.height
    for (let s = 0; s < n; s++) {
      const c = chain[s < steps ? steps - 1 - s : s],
        x = this.x + (c % SIDE) * CELL,
        z = this.z + floor(c / SIDE) * CELL
      if (!walk(this.map, e.p.x, e.p.z, y, x, z, r, e.height * 1.67, 0.05)) continue
      w.x = x
      w.z = z
      return true
    }
    // Nothing it can walk straight to: make for the next cell and let cover slide it there.
    const c = chain[0]
    w.x = this.x + (c % SIDE) * CELL
    w.z = this.z + floor(c / SIDE) * CELL
    return true
  }
}
const chain = new Int32Array(16)
const eye = new V(),
  seat = new V()
// The diagonal that undoes diagonal k.
function oppose(k: number) {
  return k === 4 ? 7 : k === 7 ? 4 : k === 5 ? 6 : 5
}

const fields = new WeakMap<Landscape, Field[]>()
function field(m: Landscape, e: Enemy) {
  let list = fields.get(m)
  if (!list) fields.set(m, (list = []))
  const k = min(1.37, e.size * 0.69) <= sizes[0][0] ? 0 : 1
  return (list[k] ??= new Field(m, sizes[k][0], sizes[k][1]))
}

// Whether a body of radius r, feet at y, can walk the straight line from x, z to tx, tz the way it walks: no gap,
// no rise it cannot climb, and never pushed further than give off the line by cover.
const probe = new V()
function walk(
  m: Landscape,
  x: number,
  z: number,
  y: number,
  tx: number,
  tz: number,
  r: number,
  tall: number,
  give: number,
) {
  const dx = tx - x,
    dz = tz - z,
    n = Math.ceil(hypot(dx, dz) / 0.25),
    rise = m.area > Area.Island ? 0.37 : 1.2
  for (let s = 1; s <= n; s++) {
    const u = x + (dx * s) / n,
      v = z + (dz * s) / n
    if (m.ground(u, v) < -4.9) return false
    probe.set(u, y, v)
    const h = m.resolve(probe, r, tall, 0.29)
    if (hypot(probe.x - u, probe.z - v) > give || h > y + rise) return false
    y = h
  }
  return true
}

interface Way {
  // When it next looks down its straight line, and whether that line was shut.
  next: number
  round: boolean
  // The point down the field it is making for, and when to choose it again.
  x: number
  z: number
  until: number
  held: boolean
}
const ways = new WeakMap<Enemy, Way>()
// The heading a walker takes towards the scavenger: straight at them (a) while its line is open or
// when the field has no way, otherwise down the field round the cover between them.
export function course(g: Run, e: Enemy, a: number) {
  // The Remnant is the one guardian that hunts through cover (guardians.ts).
  if (e.flying || (e.boss && e.type !== 'Remnant')) return a
  let w = ways.get(e)
  // Walkers that arrive together look down their lines on different frames.
  if (!w) ways.set(e, (w = { next: e.clock + (e.uid % 12) / 60, round: false, x: 0, z: 0, until: 0, held: false }))
  if (e.clock >= w.next) {
    w.next = e.clock + LOOK
    const d = hypot(g.p.x - e.p.x, g.p.z - e.p.z)
    const was = w.round
    // The line is looked down to a metre short of the scavenger, where the bite begins. A walker beyond REACH
    // starts going round only once it is nearer, and one already going round keeps on while the field still
    // reaches it, even where the way takes it out beyond that.
    w.round =
      d > 2 &&
      (d > REACH
        ? was
        : !walk(
            g.map,
            e.p.x,
            e.p.z,
            e.p.y - e.height,
            g.p.x - (g.p.x - e.p.x) / d,
            g.p.z - (g.p.z - e.p.z) / d,
            // Once it is going round, it goes back to the straight line only when there is room to weave on it,
            // not when the line just scrapes past the end of the cover.
            min(1.37, e.size * 0.69) + (was ? 0.35 : 0),
            e.height * 1.67,
            0.25,
          ))
    if (w.round && !was) w.until = 0
  }
  if (!w.round) {
    w.held = false
    return a
  }
  const f = field(g.map, e)
  // The field is grown again once the scavenger has moved a step and a half from where it was grown from, but
  // not while it is still growing out to the walkers that need it, unless that has gone on for over a second.
  const age = g.t - f.built
  if (((g.p.x - f.tx) ** 2 + (g.p.z - f.tz) ** 2 > 2.25 && age > 0.3 && (g.t - f.short > 0.1 || age > 1.2)) || age < 0)
    f.grow(g)
  const there = (e.p.x - w.x) ** 2 + (e.p.z - w.z) ** 2 < 0.16
  if (e.clock >= w.until || there) {
    if (f.seeded && f.aim(g, e, w)) {
      w.held = true
      w.until = e.clock + 0.15
    } else if (there || !w.held || e.clock > w.until + 0.5) {
      // No way round: it presses on at them as it always did.
      w.held = false
      return a
    }
    // Otherwise the field has not grown out to it yet, and for a moment it keeps to the point it was making for.
  }
  // Going round, it walks the field's line and not the side it last slid along.
  e.offset = 0
  return atan2(w.x - e.p.x, e.p.z - w.z)
}
