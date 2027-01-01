import { Area, Bot, Up } from './ids'
import { abs, arc, atan2, bearing, clamp, distance, floor, hypot, max, min, PI, plus, sin, V } from './math'
import { team } from './teams'
import type { Landscape } from '../ui/map'
import type { Drone, Loot, Run } from './session'

// The Retriever: it leaves the scavenger and goes round the whole area for loose scrap, the nearest to it first, then
// the next, and comes back when there is none left.
//
// It finds a way first and then flies it, so it never meets a wall on the way. Under open sky the way is over
// everything: up, across above whatever stands between, and down. Under a roof it first finds its way out from under
// it. Indoors it keeps between floor and ceiling, round the walls and through the doors. The search is spread over
// steps by a fixed budget, and a piece with no way to it is left alone for a while.

/** Metres a second at levels 1 to 5. */
export const PACE = [6, 9, 12, 15, 18]
// Coming back it is at least this fast, or it would never catch up with a scavenger on the move.
const HOME = 12
// Nearer than this, and in sight, it is back at the scavenger's side; from there it may be this far off and still be.
const BESIDE = 9,
  STRAY = 18
// How far it has to be off before nothing takes any notice of it.
const ALONE = 12
// How long a piece it could not get to is left alone, and how often it looks for the next.
const SPURN = 60,
  LOOK = 0.25
// The gap it can squeeze through, half across, and the half width it keeps to where there is room; the half metre its ways
// are measured in; and how high it flies over floors and roofs.
const BODY = 0.36,
  WIDE = 0.8,
  CELL = 0.5,
  LOW = 1.5,
  HIGH = 1.8
// Work done on ways each step, by all of them together, and the most that goes on finding the way out from one spot.
const BUDGET = 350,
  OUT = 7000

type Way = Generator<number, V[] | undefined>
/** A way it is on: the points it goes by, the next of them, and how fast it is going. */
export interface Trip {
  way: V[]
  next: number
  at: V
  speed: number
}

/** Whether it is out on its own, where nothing hunts it, hits it or is roused by it. */
export const astray = (g: Pick<Run, 'p'>, d: Drone) =>
  d.type === Bot.Retriever && !!(d.trip || d.plan) && d.p.distanceTo(g.p) > ALONE
/** Calls off whatever it was doing. */
export function recallRetriever(d: Drone) {
  d.fetch = d.trip = d.plan = undefined
  d.look = 0
}

// ---- Finding a way

const probe = new V()
/** Whether there is room for it at a point. */
function room(m: Landscape, x: number, y: number, z: number, r = BODY) {
  if (y - BODY < m.ground(x, z)) return false
  probe.set(x, y - BODY, z)
  const top = m.resolve(probe, r, BODY * 2, 0)
  return probe.x === x && probe.z === z && top <= y - BODY + 0.001
}
const clear = (m: Landscape, a: V, b: V, pad = 0.3) => m.trace(a, b, pad) >= 1
/** Whether it can go straight up from here and meet nothing. */
const open = (m: Landscape, p: V) => m.area < Area.Halls && m.skyline(p.x, p.z, BODY) <= p.y

// Waiting cells, the least first.
class Heap {
  items: number[] = []
  keys: number[] = []
  push(item: number, key: number) {
    const { items, keys } = this
    let n = items.length
    while (n > 0) {
      const p = (n - 1) >> 1
      if (keys[p] <= key) break
      items[n] = items[p]
      keys[n] = keys[p]
      n = p
    }
    items[n] = item
    keys[n] = key
  }
  pop() {
    const { items, keys } = this,
      top = items[0],
      last = items.pop()!,
      key = keys.pop()!
    if (!items.length) return top
    let n = 0
    for (;;) {
      let c = n * 2 + 1
      if (c >= items.length) break
      if (c + 1 < items.length && keys[c + 1] < keys[c]) c++
      if (keys[c] >= key) break
      items[n] = items[c]
      keys[n] = keys[c]
      n = c
    }
    items[n] = last
    keys[n] = key
    return top
  }
}

/** Spreads out through the air from a point until `done`, and gives the points to there. Given a height to make for, it
 * tries that way first. */
function* spread(m: Landscape, from: V, done: (p: V) => boolean, height?: number): Way {
  if (done(from)) return [from]
  const W = 256,
    HALF = W / 2
  const first = HALF * (1 + W + W * W),
    back = new Map<number, number>([[first, -1]]),
    far = new Map<number, number>([[first, 0]]),
    heap = new Heap()
  heap.push(first, 0)
  const at = (c: number) =>
    plus(from, ((c % W) - HALF) * CELL, (floor(c / (W * W)) - HALF) * CELL, ((floor(c / W) % W) - HALF) * CELL)
  for (let n = 0; heap.items.length && n < OUT; n++) {
    const c = heap.pop(),
      steps = far.get(c)! + 1
    for (const step of [1, -1, W, -W, W * W, -W * W]) {
      const next = c + step
      if (back.has(next)) continue
      const p = at(next)
      if (max(abs(p.x - from.x), abs(p.y - from.y), abs(p.z - from.z)) > 60) continue
      if (!room(m, p.x, p.y, p.z)) continue
      back.set(next, c)
      if (done(p)) {
        const way = [p]
        for (let b = c; b >= 0; b = back.get(b)!) way.push(at(b))
        return way.reverse()
      }
      far.set(next, steps)
      heap.push(next, steps + (height === undefined ? 0 : (2.5 * abs(p.y - height)) / CELL))
    }
    yield 4
  }
  return undefined
}

const EDGES = [
  [1.3, 0],
  [-1.3, 0],
  [0, 1.3],
  [0, -1.3],
]
/** Over everything between two points under open sky. */
function* across(m: Landscape, a: V, b: V): Way {
  const n = max(1, Math.ceil(distance(a, b) / 2)),
    way: V[] = [],
    climb = (distance(a, b) / n) * 1.3
  for (let i = 0; i <= n; i++) {
    const p = a.clone().lerp(b, i / n)
    p.y = max(m.skyline(p.x, p.z, 1.3), m.water(p.x, p.z))
    // The land can end in an edge: the causeway's, or a cliff's.
    for (const [x, z] of EDGES) p.y = max(p.y, m.ground(p.x + x, p.z + z))
    p.y += HIGH
    way.push(p)
    yield 15
  }
  way[0].y = max(way[0].y, a.y)
  // It starts to climb before it has to, and comes down the far side the same way.
  for (let i = 1; i <= n; i++) way[i].y = max(way[i].y, way[i - 1].y - climb)
  for (let i = n - 1; i >= 0; i--) way[i].y = max(way[i].y, way[i + 1].y - climb)
  return way
}

// The air indoors, as far as it is known: how high it flies over each half metre, or SHUT where it cannot.
interface Air {
  x: number
  z: number
  w: number
  high: Float32Array
  // 1 where it has to squeeze.
  tight: Uint8Array
  key: string
}
// How many cells have been looked into since that was last counted, which is most of the work.
let fresh = 0
const SHUT = -1e6,
  airs = new WeakMap<Landscape, Air>()
function air(m: Landscape) {
  // The gate is all that ever opens.
  const key = `${m.blocks.length},${m.seal?.top}`,
    old = airs.get(m)
  if (old?.key === key) return old
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity
  for (const r of m.rooms) {
    x0 = min(x0, r.x - r.radius)
    z0 = min(z0, r.z - r.radius)
    x1 = max(x1, r.x + r.radius)
    z1 = max(z1, r.z + r.radius)
  }
  const w = Math.ceil((x1 - x0) / CELL) + 1,
    size = w * (Math.ceil((z1 - z0) / CELL) + 1),
    made = { x: x0, z: z0, w, high: new Float32Array(size), tight: new Uint8Array(size), key }
  airs.set(m, made)
  return made
}
/** How high it flies over a cell: clear of the floor, over a pit as over the floor round it, and over what is low. */
function level(m: Landscape, a: Air, c: number) {
  if (a.high[c]) return a.high[c]
  const x = a.x + (c % a.w) * CELL,
    z = a.z + floor(c / a.w) * CELL
  fresh++
  let base = SHUT,
    high = SHUT
  for (const r of m.rooms) if (m.inside(r, x, z)) base = max(base, r.top)
  if (base > SHUT)
    for (const up of [LOW, LOW + 1.1, LOW + 2.2])
      if (room(m, x, base + up, z)) {
        high = base + up
        if (!room(m, x, high, z, WIDE)) a.tight[c] = 1
        break
      }
  return (a.high[c] = high)
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1],
  DZ = [0, 0, 1, -1, 1, -1, 1, -1]
/** Between two points indoors, round the walls and through the doors. */
function* through(m: Landscape, from: V, to: V): Way {
  const a = air(m),
    cell = (p: V) => Math.round((p.z - a.z) / CELL) * a.w + Math.round((p.x - a.x) / CELL),
    point = (c: number) => new V(a.x + (c % a.w) * CELL, level(m, a, c), a.z + floor(c / a.w) * CELL)
  const found = (p: V) => {
    const c = cell(p)
    return (
      c >= 0 && c < a.high.length && level(m, a, c) > SHUT && p.distanceTo(point(c)) < 0.6 && clear(m, p, point(c), 0.2)
    )
  }
  const over = (p: V) => max(-50, ...m.rooms.filter((r) => m.inside(r, p.x, p.z)).map((r) => r.top)) + LOW
  const first = yield* spread(m, from, found, over(from)),
    last = first && (yield* spread(m, to, found, over(to)))
  if (!first || !last) return undefined
  const start = cell(first[first.length - 1]),
    end = cell(last[last.length - 1]),
    ex = end % a.w,
    ez = floor(end / a.w)
  const far = (c: number) => {
    const x = abs((c % a.w) - ex),
      z = abs(floor(c / a.w) - ez)
    return max(x, z) + 0.414 * min(x, z)
  }
  const back = new Map<number, number>([[start, -1]]),
    cost = new Map<number, number>([[start, 0]]),
    done = new Set<number>(),
    heap = new Heap()
  heap.push(start, far(start))
  while (heap.items.length) {
    const c = heap.pop()
    if (c === end) break
    if (done.has(c)) continue
    done.add(c)
    const y = level(m, a, c),
      so = cost.get(c)!
    for (let k = 0; k < 8; k++) {
      const u = (c % a.w) + DX[k],
        next = c + DX[k] + DZ[k] * a.w
      if (u < 0 || u >= a.w || next < 0 || next >= a.high.length || done.has(next)) continue
      const high = level(m, a, next)
      if (high === SHUT) continue
      // Up or down a step it goes straight up and down, beside it.
      if (abs(high - y) > 0.7 && !rise(m, y > high ? point(next) : point(c), max(y, high))) continue
      const now = so + (k > 3 ? 1.414 : 1) * (a.tight[next] ? 3 : 1) + abs(high - y)
      if (now >= (cost.get(next) ?? Infinity)) continue
      cost.set(next, now)
      back.set(next, c)
      heap.push(next, now + far(next) * 1.05)
    }
    yield 1 + 2 * fresh
    fresh = 0
  }
  if (!back.has(end)) return undefined
  const way: V[] = []
  for (let c = end; c >= 0; c = back.get(c)!) {
    const p = point(c),
      was = way[way.length - 1]
    if (was && abs(was.y - p.y) > 0.7) way.push(was.y > p.y ? new V(p.x, was.y, p.z) : new V(was.x, p.y, was.z))
    way.push(p)
  }
  return [...first, ...way.reverse(), ...last.reverse()]
}
function rise(m: Landscape, p: V, to: number) {
  for (let y = p.y + 0.5; y < to; y += 0.5) if (!room(m, p.x, y, p.z)) return false
  return room(m, p.x, to, p.z)
}

/** The same way with its needless corners taken out. */
function* straighten(m: Landscape, way: V[]): Way {
  const out = [way[0]],
    wide = way.map((p) => room(m, p.x, p.y, p.z, WIDE))
  for (let i = 0; i < way.length - 1; ) {
    // The furthest of the points ahead it can go straight to.
    let far = i + 1
    for (let hop = 2; i + hop < way.length && way[i].distanceTo(way[i + hop]) < 24; hop *= 2) {
      yield 15
      if (!clear(m, way[i], way[i + hop], wide[i] && wide[i + hop] ? WIDE - 0.05 : 0.38)) break
      far = i + hop
    }
    out.push(way[far])
    i = far
  }
  return out
}

/** A way from one point to another, or nothing if there is none. */
export function* course(m: Landscape, from: V, to: V): Way {
  yield 20
  if (distance(from, to) < 50 && clear(m, from, to, WIDE - 0.05)) return [from, to]
  if (m.area >= Area.Halls) {
    const way = yield* through(m, from, to)
    return way && (yield* straighten(m, way))
  }
  const sky = (p: V) => open(m, p)
  const up = yield* spread(m, from, sky),
    down = up && (yield* spread(m, to, sky))
  if (!up || !down) return undefined
  return [
    ...(yield* straighten(m, up))!,
    ...(yield* across(m, up[up.length - 1], down[down.length - 1]))!,
    ...(yield* straighten(m, down.reverse()))!,
  ]
}

/** Where it stops to take a piece: over it, or as near as there is room. */
export function berth(m: Landscape, l: V) {
  for (const up of [0.5, 1, 1.6]) if (room(m, l.x, l.y + up, l.z)) return plus(l, 0, up)
  for (const r of [0.6, 1.2, 1.8])
    for (let i = 0; i < 8; i++) {
      const p = plus(l, sin((i * PI) / 4) * r, 0.5, sin((i * PI) / 4 + PI / 2) * r)
      if (room(m, p.x, p.y, p.z) && m.trace(p, l) > 0.6) return p
    }
  // Under something low: from on top of it.
  const top = m.skyline(l.x, l.z, BODY) + 0.6
  return m.area < Area.Halls && top < l.y + 3.5 ? new V(l.x, top, l.z) : undefined
}

// ---- Flying it

/** What the scavenger draws in without help. */
const drawn = (g: Run, l: Loot) => g.chest.distanceTo(l.p) < 3.45 + g.u[Up.BiggerPickupRange] * 2
function nearest(g: Run, d: Drone) {
  const taken = new Set(g.fleet.map((o) => o !== d && o.fetch))
  let found: Loot | undefined,
    best = Infinity
  for (const l of g.stock) {
    if (l.kind !== 'Scrap' || l.age < 0.3 || (l.spurned ?? 0) > g.t || l.p.y < -8) continue
    const far = l.p.distanceToSquared(d.p)
    if (far >= best || taken.has(l) || drawn(g, l)) continue
    found = l
    best = far
  }
  return found
}
const spent = { t: -1, left: 0 }

/** Flies a Retriever for a step. False while it is at the scavenger's side, to be flown with the rest. */
export function retrieve(g: Run, d: Drone, center: V, dt: number) {
  const m = g.map
  // Gone, or close enough to the scavenger to come by itself.
  if (d.fetch && (!g.stock.includes(d.fetch) || drawn(g, d.fetch))) {
    recallRetriever(d)
    d.trip = { way: [], next: 0, at: d.p.clone(), speed: 0 }
  }
  if (!d.fetch && g.t >= (d.look ?? 0)) {
    d.look = g.t + LOOK
    const l = nearest(g, d),
      to = l && berth(m, l.p)
    if (l && !to) l.spurned = g.t + SPURN
    if (l && to) {
      d.fetch = l
      if (d.trip) d.trip.way = []
      d.plan = course(m, d.p.clone(), to)
    }
  }
  const gap = d.p.distanceTo(center)
  if (!d.fetch) {
    // Back beside the scavenger, or never away.
    if (d.trip || d.plan ? gap < BESIDE && clear(m, center, d.p, 0.2) : gap < STRAY) {
      d.trip = d.plan = undefined
      return false
    }
    d.trip ??= { way: [], next: 0, at: d.p.clone(), speed: 0 }
    // It makes for where the scavenger is now, and looks again when it gets there.
    if (!d.plan && d.trip.next >= d.trip.way.length) d.plan = course(m, d.p.clone(), center)
  }
  if (d.plan) {
    if (spent.t !== g.t) {
      spent.t = g.t
      spent.left = BUDGET
    }
    while (spent.left > 0) {
      const step = d.plan.next()
      if (!step.done) {
        spent.left -= step.value
        continue
      }
      d.plan = undefined
      if (step.value) d.trip = { way: step.value, next: 1, at: d.p.clone(), speed: d.trip?.speed ?? 0 }
      else if (d.fetch) {
        d.fetch.spurned = g.t + SPURN
        d.fetch = undefined
      } else {
        // No way back to where the scavenger has got to: it turns up there, as any drone left behind does.
        d.p.copy(center).y += 1
        d.trip = undefined
      }
      break
    }
  }
  const t = d.trip
  // Still beside the scavenger, working out where to go.
  if (!t) return false
  fly(d, t, d.fetch ? PACE[d.level - 1] : max(HOME, PACE[d.level - 1]), g.t, dt)
  if (d.fetch && !d.plan && t.next >= t.way.length && d.p.distanceTo(t.at) < 0.5) take(g, d, d.fetch, center)
  return true
}

const goal = new V()
function fly(d: Drone, t: Trip, pace: number, time: number, dt: number) {
  // It gathers speed, and slows for the end.
  let left = 0
  for (let i = t.next, p = t.at; i < t.way.length && left < 20; p = t.way[i++]) left += p.distanceTo(t.way[i])
  t.speed = min(pace, t.speed + 14 * dt, left ? 1.2 + Math.sqrt(22 * left) : 0)
  let step = t.speed * dt
  while (step > 0 && t.next < t.way.length) {
    const to = t.way[t.next],
      far = t.at.distanceTo(to)
    if (far > step) {
      t.at.lerp(to, step / far)
      break
    }
    t.at.copy(to)
    t.next++
    step -= far
  }
  goal.copy(t.at).y += 0.05 * sin(time * 2.7 + d.uid)
  // Less than half a metre behind, so that it never cuts a corner into what it goes round.
  goal.sub(d.p).multiplyScalar(1 - Math.exp(-dt * max(14, t.speed * 2.4)))
  d.p.add(goal)
  const flat = hypot(goal.x, goal.z) / dt,
    turn = flat > 0.8 ? arc(d.yaw, atan2(goal.x, -goal.z)) : 0
  d.yaw += turn * min(1, dt * 6)
  d.bank += (clamp(turn * 0.6, -0.45, 0.45) - d.bank) * min(1, dt * 5)
  d.pitch += (clamp(-flat * 0.016, -0.22, 0) - d.pitch) * min(1, dt * 5)
}

function take(g: Run, d: Drone, l: Loot, center: V) {
  g.stock.splice(g.stock.indexOf(l), 1)
  g.scrap += 1 + g.u[Up.MoreScrapFromKills] + (team(g, 'salvage') ? 1 : 0)
  g.cue('pickup', l.p, 0.65)
  g.sparks(l.p, 0xffb55f, 5, 2.7)
  if (d.p.distanceTo(center) < ALONE) g.beam(d.p, center, 0xffb55f, 0.02, 0.22)
  d.yaw += arc(d.yaw, bearing(d.p, l.p)) * 0.3
  d.pulse = 1
  d.fetch = undefined
  d.look = 0
}
