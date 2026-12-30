import { expect, test } from 'bun:test'
import type { Landscape, Prop } from '../ui/map'
import { V } from '../game/math'
import { rigsOf } from '../game/blight'
import { moor } from './moor'
import { readGrass } from './grass'
import { GROUND } from '../game/session'

const m = moor()
// Half the width of the way that is kept clear: nothing solid stands within this of the route's line.
const WALKED = 2.5

// A prop's footprint, sampled round its edge and across it, in world x and z.
function footprint(p: Prop, inset = 0) {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw),
    out: [number, number][] = []
  const hw = Math.max(0, p.w / 2 - inset),
    hd = Math.max(0, p.d / 2 - inset)
  for (let a = -1; a <= 1; a += 0.25)
    for (let b = -1; b <= 1; b += 0.125) out.push([p.p.x + a * hw * c - b * hd * s, p.p.z + a * hw * s + b * hd * c])
  return out
}
// Whether a world point is under a prop's footprint, grown by `grow`.
function under(p: Prop, x: number, z: number, grow = 0) {
  const dx = x - p.p.x,
    dz = z - p.p.z,
    c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  return Math.abs(dx * c + dz * s) <= p.w / 2 + grow && Math.abs(-dx * s + dz * c) <= p.d / 2 + grow
}
const solid = ['dyke', 'rock', 'crash', 'gutted', 'pump', 'pipe', 'gate', 'tree', 'cart', 'turf', 'boat', 'hulk']
const kinds = (...k: string[]) => m.props.filter((p) => k.includes(p.kind))

test('the moor is a short walk: about six hundred metres start to gate', () => {
  expect(m.length).toBeGreaterThan(560)
  expect(m.length).toBeLessThan(650)
})

test('the way is continuous, gentle and walkable from the start to the gate, and nothing solid stands on it', () => {
  const issues: string[] = []
  let last = m.along(0)
  for (let d = 0; d < m.length - 4; d += 0.5) {
    const p = m.along(d)
    if (Math.abs(p.y - last.y) > 0.25) issues.push(`a step of ${(p.y - last.y).toFixed(2)} m at ${d}`)
    if (p.y < m.water(p.x, p.z) - 0.1) issues.push(`the way is under water at ${d}`)
    last = p
    for (let k = -WALKED; k <= WALKED; k += 0.5) {
      const q = m.along(d, k),
        r = q.clone(),
        y = m.resolve(r, 0.43, 1.92, 0.33)
      if (Math.hypot(r.x - q.x, r.z - q.z) > 0.02 || y > q.y + 0.05) {
        issues.push(`something solid on the way at ${d}, ${k} across`)
        break
      }
      if (Math.abs(q.y - p.y) > 0.5 * Math.abs(k) + 0.15) issues.push(`the way leans at ${d}, ${k} across`)
    }
  }
  expect(issues).toEqual([])
})

test('no wall or pipe crosses the way, and every wall stands on dry ground', () => {
  const issues: string[] = []
  for (const p of kinds('dyke', 'pipe', 'pump')) {
    for (const [x, z] of footprint(p)) {
      if (m.route(x, z).dist < WALKED)
        issues.push(`${p.kind} at ${p.p.x.toFixed(1)}, ${(-p.p.z).toFixed(1)} is on the way`)
      if (p.kind === 'dyke' && m.ground(x, z) < m.water(x, z) + 0.15)
        issues.push(`dyke at ${p.p.x.toFixed(1)}, ${(-p.p.z).toFixed(1)} stands in water`)
      if (issues.length) break
    }
  }
  expect(issues).toEqual([])
})

test('nothing solid overlaps anything else, and nothing small is left inside something solid', () => {
  const issues: string[] = []
  const hard = m.props.filter((p) => solid.includes(p.kind))
  for (let i = 0; i < hard.length; i++)
    for (let j = i + 1; j < hard.length; j++) {
      const a = hard[i],
        b = hard[j]
      // Wall courses meet at their ends and at corners; a pipe runs into its pump.
      if (a.kind === 'dyke' && b.kind === 'dyke') continue
      if ((a.kind === 'pump' && b.kind === 'pipe') || (a.kind === 'pipe' && b.kind === 'pump')) continue
      const clear = a.kind === 'tree' || b.kind === 'tree' ? 1.2 : 0.05
      if (
        footprint(a, 0.05).some(([x, z]) => under(b, x, z, clear)) ||
        footprint(b, 0.05).some(([x, z]) => under(a, x, z, clear))
      )
        issues.push(
          `${a.kind} at ${a.p.x.toFixed(1)}, ${(-a.p.z).toFixed(1)} meets ${b.kind} at ${b.p.x.toFixed(1)}, ${(-b.p.z).toFixed(1)}`,
        )
    }
  for (const p of kinds('heather', 'reeds', 'cairn', 'stones', 'stake', 'bones'))
    for (const h of hard)
      if (h.kind !== 'tree' && under(h, p.p.x, p.p.z, 0.4))
        issues.push(`${p.kind} at ${p.p.x.toFixed(1)}, ${(-p.p.z).toFixed(1)} is inside ${h.kind}`)
  expect(issues).toEqual([])
})

test('every pipe lies level on its ground, and each end meets its pump, runs into a bank, hangs over the sea or is broken off opposite the other half', () => {
  const pipes = kinds('pipe'),
    pumps = kinds('pump')
  const issues: string[] = []
  expect(pipes.length).toBeGreaterThan(1)
  for (const p of pipes) {
    const ux = Math.sin(p.yaw),
      uz = -Math.cos(p.yaw),
      top = p.p.y + p.h * 0.42 + p.w / 2
    const over = (k: number) => m.ground(p.p.x + ux * k * p.d * 0.5, p.p.z + uz * k * p.d * 0.5) < p.p.y - 3
    for (let t = -p.d / 2 + 0.5; t <= p.d / 2 - 0.5; t += 0.5) {
      const y = m.ground(p.p.x + ux * t, p.p.z + uz * t)
      // Sunk into the ground, or held up over a hollow: only the last few metres over the cliff it empties down.
      const edge = p.d / 2 - Math.abs(t) < 4 && over(Math.sign(t))
      if (y > p.p.y + 0.35 || (y < p.p.y - 0.35 && !edge))
        issues.push(`pipe at ${p.p.x}, ${-p.p.z} is off its ground at ${t}`)
    }
    for (const k of [-1, 1]) {
      const x = p.p.x + ux * k * p.d * 0.5,
        z = p.p.z + uz * k * p.d * 0.5
      const pumped = pumps.some((q) => Math.hypot(q.p.x - x, q.p.z - z) < q.w * 0.5 + 0.6)
      const buried = m.ground(x - ux * k * 0.4, z - uz * k * 0.4) > top
      const outfall = m.ground(x, z) < p.p.y - 3
      const broken = pipes.some(
        (q) =>
          q !== p &&
          Math.abs(Math.sin(q.yaw - p.yaw)) < 0.05 &&
          [-1, 1].some((j) => {
            const ex = q.p.x + Math.sin(q.yaw) * j * q.d * 0.5,
              ez = q.p.z - Math.cos(q.yaw) * j * q.d * 0.5,
              gap = Math.hypot(ex - x, ez - z)
            return gap > 0.5 && gap < 2.5
          }),
      )
      if (!(pumped || buried || outfall || broken)) issues.push(`pipe at ${p.p.x}, ${-p.p.z} ends in the open`)
    }
  }
  expect(issues).toEqual([])
})

// Where the scavenger can get to: a flood over a one-metre grid from the start, stepping or jumping (1.5 m) up
// onto the next metre of ground or of something solid, never through it, never over the sea.
function reach(m: Landscape) {
  const x0 = -140,
    z0 = -500,
    nx = 240,
    nz = 640
  const best = new Float32Array(nx * nz).fill(-Infinity)
  const at = (x: number, z: number) => (z - z0) * nx + (x - x0)
  const start = m.start,
    queue: [number, number, number][] = [[Math.round(start.x), Math.round(start.z), start.y]]
  best[at(queue[0][0], queue[0][1])] = start.y
  while (queue.length) {
    const [x, z, y] = queue.pop()!
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const u = x + dx,
        w = z + dz
      if (u < x0 || u >= x0 + nx || w < z0 || w >= z0 + nz) continue
      if (m.ground(u, w) < -4.5) continue
      const q = new V(u, y, w),
        top = m.resolve(q, 0.43, 1.92, 1.5)
      if (Math.hypot(q.x - u, q.z - w) > 0.05 || top > y + 1.5) continue
      const i = at(u, w)
      if (top <= best[i] + 0.05) continue
      best[i] = top
      queue.push([u, w, top])
    }
  }
  return (x: number, s: number) => {
    let h = -Infinity
    for (const [dx, dz] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const u = Math.round(x) + dx,
        w = Math.round(-s) + dz
      if (u >= x0 && u < x0 + nx && w >= z0 && w < z0 + nz) h = Math.max(h, best[at(u, w)])
    }
    return h
  }
}

let reached: ReturnType<typeof reach> | undefined
const got = (x: number, s: number) => (reached ??= reach(m))(x, s)

test('every camp and every find can be got to from the start', () => {
  const missing: string[] = []
  for (const [x, s, kind] of [...m.camps, ...m.stock])
    if (got(x, s) === -Infinity) missing.push(`${kind} at ${x}, ${s}`)
  expect(got(m.goal.x, -m.goal.z - 3)).toBeGreaterThan(-Infinity)
  expect(missing).toEqual([])
})

test('the high places are worth the climb: the tor top and the cliff ledge each hold a find, off the way', () => {
  const tor = m.stock.find(([x, s]) => x === 4 && s === 204)!
  const ledge = m.stock.find(([x, s]) => x === 74 && s === 222)!
  for (const [x, s] of [tor, ledge]) expect(m.route(x, -s).dist).toBeGreaterThan(20)
  expect(m.ground(4, -204) - m.ground(20, -204)).toBeGreaterThan(3.5)
  // The ledge is half way down the cliff, with the sea below it.
  expect(m.ground(74, -222)).toBeLessThan(m.ground(66, -222) - 5)
  expect(m.ground(82, -222)).toBeLessThan(-6)
})

test('the stalkers lie in the bog and the wall crawlers in their walls', () => {
  for (const [x, s, kind, , yaw] of m.camps) {
    if (kind === 'Peat') expect(m.ground(x, -s)).toBeLessThan(1.2)
    if (kind !== 'Wall') continue
    // On the line of a course, and the run goes on far enough either way for it to creep along.
    for (const t of [-3.2, 0, 3.2]) {
      const px = x + Math.sin(yaw!) * t,
        pz = -s - Math.cos(yaw!) * t
      expect(kinds('dyke').some((p) => under(p, px, pz) && Math.abs(Math.sin(p.yaw - yaw!)) < 0.02)).toBe(true)
    }
  }
})

test('every stretch of the way has something made beside it: no 40 m of the walk without a thing to look at', () => {
  // Everything but the low growth and the sea stacks, within 30 m of the way.
  const made = m.props.filter((p) => !['heather', 'reeds', 'skerry', 'gate'].includes(p.kind))
  const bare: number[] = []
  for (let d = 0; d < m.length; d += 10) {
    const at = m.along(d)
    // The guardian's ground is left open.
    if (Math.hypot(at.x - m.boss.x, at.z - m.boss.z) < 62) continue
    const near = made.filter((p) => Math.hypot(p.p.x - at.x, p.p.z - at.z) < 30)
    if (new Set(near.map((p) => p.kind)).size < 2) bare.push(d)
  }
  expect(bare).toEqual([])
})

test('walls, clamps, carts, boats, stones and wrecks stand on their ground: none floats over a dip or is buried', () => {
  const issues: string[] = []
  for (const p of kinds('dyke', 'turf', 'cart', 'boat', 'hulk')) {
    // The drowned cart is meant to be let down into its pool.
    if (p.kind === 'cart' && m.ground(p.p.x, p.p.z) < m.water(p.p.x, p.p.z)) continue
    for (const [x, z] of footprint(p, 0.1)) {
      const y = m.ground(x, z)
      // The collision box reaches 0.45 m below the base: ground under its edge must be no lower than that.
      if (y < p.p.y - 0.45)
        issues.push(`${p.kind} at ${p.p.x.toFixed(1)}, ${(-p.p.z).toFixed(1)} floats ${(p.p.y - y).toFixed(2)} m`)
      if (y > m.ground(p.p.x, p.p.z) + p.h * 0.5)
        issues.push(`${p.kind} at ${p.p.x.toFixed(1)}, ${(-p.p.z).toFixed(1)} is buried`)
      if (issues.length) break
    }
  }
  expect(issues).toEqual([])
})

test('the marker stakes keep off the way and out of the water', () => {
  const issues: string[] = []
  for (const p of kinds('stake', 'bones')) {
    if (m.route(p.p.x, p.p.z).dist < 4) issues.push(`${p.kind} at ${p.p.x}, ${-p.p.z} is on the way`)
    if (m.ground(p.p.x, p.p.z) < m.water(p.p.x, p.p.z) + 0.1)
      issues.push(`${p.kind} at ${p.p.x}, ${-p.p.z} is in the water`)
  }
  expect(issues).toEqual([])
})

// The places above the way worth climbing to, each by jumps from one solid top to the next, with what is there.
// (The sunk harvester's back, up its stack of cut blocks, is a smaller climb: checked below with the others.)
const heights: [name: string, x: number, north: number, above: number][] = [
  ['the head of the shieling gable, looking out over the flow', -41.55, 79, 3.5],
  ['the top of the boulders on the cutting rim, the flow behind', 0.6, 128.1, 4.5],
  ['the tor, with an upgrade on it', 4, 204, 4.5],
  ['the stones cleared from the west field, over the whole fold', -52.8, 277.8, 6],
]
test('the high places can be climbed by jumping, and each stands well above the way beside it', () => {
  for (const [name, x, s, above] of heights) {
    const top = got(x, s)
    expect([name, top - m.route(x, -s).y > above]).toEqual([name, true])
  }
  // Each top is where it looks: the solid's own top, a jump from the next one down.
  for (const [x, s, top] of [
    [-41.55, 79, 5.66],
    [26, 104, 3.35],
    [0.6, 128.1, 10.52],
    [-52.8, 277.8, 15.63],
  ])
    expect(Math.abs(got(x, s) - top)).toBeLessThan(0.05)
})

test('the grass is planted by hand along the whole way, on its verges and never on its trodden middle', () => {
  const blades = readGrass(m.grass)
  expect(blades.length).toBeGreaterThan(5000)
  expect(m.grass.length).toBeGreaterThan(70)
  expect(blades.filter((b) => m.route(b.x, b.z).dist < 1.6)).toEqual([])
  // Every 40 m of the walk has grass within a few metres of the way; on the guardian's black floor, only a few
  // tough tufts.
  const bare: number[] = []
  for (let d = 0; d < m.length - 20; d += 40) {
    const near = blades.filter((b) => {
      const r = m.route(b.x, b.z)
      return r.dist < 8 && r.along >= d && r.along < d + 40
    })
    const floor = m.along(d + 20).distanceTo(m.boss) < 40
    if (near.length < (floor ? 20 : 100)) bare.push(d)
  }
  expect(bare).toEqual([])
  // Written as clumps, not filled rectangles or a row stamped over and over.
  for (const [, , ...rows] of m.grass) {
    expect(rows.some((r) => r.trim().length < r.length || r.includes(' '))).toBe(true)
    const grown = rows.filter(Boolean)
    expect(new Set(grown).size).toBe(grown.length)
  }
})

test('no heather and no hidden stalker stands in a pool: a stalker lies in the dry heather it hides among', () => {
  const m = moor()
  const wet = (x: number, z: number) => m.water(x, z) > m.ground(x, z) - 0.05
  for (const p of m.props.filter((p) => p.kind === 'heather')) expect(wet(p.p.x, p.p.z)).toBe(false)
  const stalkers = m.camps.filter((c) => c[2] === 'Peat')
  expect(stalkers.length).toBe(3)
  for (const [x, s] of stalkers) expect(wet(x, -s)).toBe(false)
})

test('six harvesters strip the moor, spread along the way and off it, each on level open ground that can be walked right round', () => {
  const rigs = rigsOf(m.camps)
  expect(rigs.length).toBe(6)
  const issues: string[] = []
  for (const [i, r] of rigs.entries()) {
    const name = `harvester at ${r.x}, ${-r.z}`,
      far = (p: { x: number; z: number }) => Math.hypot(p.x - r.x, p.z - r.z),
      y = m.ground(r.x, r.z)
    for (const q of rigs.slice(i + 1)) if (far(q) < 70) issues.push(`${name} is ${far(q).toFixed(0)} m from the next`)
    // It throws as far as 34 m. The arrival and the guardian's ground are out of its reach, and it never stands on the way.
    if (far(m.start) < 50) issues.push(`${name} is on top of the arrival`)
    if (far(m.boss) < 100) issues.push(`${name} is in the guardian's fight`)
    if (m.worn(r.x, r.z) < 10) issues.push(`${name} stands on a path`)
    if (y < m.water(r.x, r.z) + 0.2) issues.push(`${name} stands in water`)
    for (let a = 0; a < 16; a++) {
      const c = Math.cos((a * Math.PI) / 8),
        s = Math.sin((a * Math.PI) / 8)
      // Its feet reach 2.45 m out.
      if (Math.abs(m.ground(r.x + c * 2.45, r.z + s * 2.45) - y) > 0.35)
        issues.push(`${name} has a foot off the ground`)
      if (got(r.x + c * 5, -r.z - s * 5) === -Infinity) issues.push(`${name} cannot be walked round`)
    }
    for (const p of m.props)
      if (solid.includes(p.kind) && far(p.p) < 5) issues.push(`${name} is up against a ${p.kind}`)
    // Finds and benches keep clear of it, so nothing is bought or picked up under its drill.
    for (const [x, s, kind] of m.stock)
      if (Math.hypot(x - r.x, -s - r.z) < 8) issues.push(`${name} stands over a ${kind}`)
  }
  expect(issues).toEqual([])
  // Four are met from the way itself, the others by leaving it.
  expect(rigs.filter((r) => m.route(r.x, r.z).dist < 30).length).toBe(4)
})

test('a harvester that fights at 78 m sees neither the arrival nor any of the guardian’s ground', () => {
  const REACH = 78,
    issues: string[] = []
  for (const r of rigsOf(m.camps)) {
    const eye = new V(r.x, m.ground(r.x, r.z) + 1.98, r.z)
    const seen = (x: number, z: number, up = 0) =>
      Math.hypot(x - r.x, z - r.z) <= REACH && m.trace(eye, new V(x, m.ground(x, z) + 1.04 + up, z)) > 0.9
    // Where the scavenger arrives and a few steps round it, standing or in a jump, and the first of the road.
    for (let a = -6; a <= 6; a += 2)
      for (let b = -6; b <= 6; b += 2)
        for (const up of [0, 1.5])
          if (seen(m.start.x + a, m.start.z + b, up)) issues.push(`${r.x}, ${-r.z} sees the arrival`)
    for (let d = 0; d < 16; d++)
      if (seen(m.along(d).x, m.along(d).z)) issues.push(`${r.x}, ${-r.z} sees the road at ${d}`)
    for (let a = -GROUND; a <= GROUND; a += 3)
      for (let b = -GROUND; b <= GROUND; b += 3)
        if (Math.hypot(a, b) <= GROUND && seen(m.boss.x + a, m.boss.z + b))
          issues.push(`${r.x}, ${-r.z} sees ${a}, ${b} of the guardian's ground`)
  }
  expect(issues).toEqual([])
  // The brow itself hides the first one from where the scavenger arrives, however far it saw.
  const [x, s] = m.camps.filter((c) => c[2] === 'Harvester')[3]
  const chest = m.start.clone()
  chest.y += 1.04
  expect(m.trace(new V(x, m.ground(x, -s) + 1.98, -s), chest)).toBeLessThan(0.9)
})
