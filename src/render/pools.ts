import { Area } from '../game/ids'
import type { Landscape, Prop } from '../ui/map'
import { cos, hash, max, min, sin } from '../game/math'

// Indoors, the light on the floor comes from the fixtures: a pool under each ceiling lamp,
// a cold spill along the front of each rack bank, a red bleed round the living growth,
// fire round the assembly wells and gold round the ship's inlays. They are baked once
// per map into a floor-plan texture the interior shader reads. Its alpha marks where
// the floor is wet or oily, which the shader turns into puddles that reflect the lamps.

export interface Pools {
  // Texels across and along, the world x and z of the first texel's corner, and metres per texel.
  w: number
  h: number
  x: number
  z: number
  cell: number
  // RGBA, light at half scale so a texel can hold twice a lamp's colour.
  data: Uint8Array
}

const CELL = 1.25,
  LIMIT = 512

const rgb = (hex: number, k = 1): [number, number, number] => [
  (((hex >> 16) & 255) / 255) * k,
  (((hex >> 8) & 255) / 255) * k,
  ((hex & 255) / 255) * k,
]
const tint = (a: number, b: number, t: number): [number, number, number] => {
  const p = rgb(a),
    q = rgb(b)
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]
}

// The colours of the fixtures each room is drawn with (interior.ts, assembly.ts, shipHull.ts).
const lampOf = [0, 0, 0, 0x7bede7, 0xffad72, 0x8fbafa]

class Plan {
  light: Float32Array
  wet: Float32Array
  constructor(
    public map: Landscape,
    public w: number,
    public h: number,
    public x: number,
    public z: number,
    public cell: number,
  ) {
    this.light = new Float32Array(w * h * 3)
    this.wet = new Float32Array(w * h)
  }
  // A soft lamp on the floor: `along` metres of half-length on the yaw axis, `across` the other way.
  glow(x: number, z: number, c: [number, number, number], power: number, along: number, across = along, yaw = 0) {
    this.stamp(x, z, along, across, yaw, power, c)
  }
  damp(x: number, z: number, amount: number, along: number, across = along, yaw = 0) {
    this.stamp(x, z, along, across, yaw, amount)
  }
  // Light adds; wetness keeps the wettest. Both fall off as (1 - d²)² to the ellipse's edge.
  private stamp(x: number, z: number, along: number, across: number, yaw: number, k: number, c?: number[]) {
    const reach = max(along, across),
      cs = cos(yaw) / along,
      sn = sin(yaw) / along,
      cs2 = cos(yaw) / across,
      sn2 = sin(yaw) / across,
      { cell, light, wet } = this
    const i0 = max(0, Math.floor((x - reach - this.x) / cell)),
      i1 = min(this.w - 1, Math.ceil((x + reach - this.x) / cell))
    const j0 = max(0, Math.floor((z - reach - this.z) / cell)),
      j1 = min(this.h - 1, Math.ceil((z + reach - this.z) / cell))
    for (let j = j0; j <= j1; j++) {
      const dz = this.z + (j + 0.5) * cell - z
      for (let i = i0; i <= i1; i++) {
        const dx = this.x + (i + 0.5) * cell - x
        // Local axes of a prop drawn with yaw: x' = x cos - z sin, z' = x sin + z cos.
        const u = dx * cs + dz * sn,
          v = dz * cs2 - dx * sn2,
          d = u * u + v * v
        if (d >= 1) continue
        const f = (1 - d) * (1 - d) * k,
          at = j * this.w + i
        if (c) {
          light[at * 3] += c[0] * f
          light[at * 3 + 1] += c[1] * f
          light[at * 3 + 2] += c[2] * f
        } else if (f > wet[at]) wet[at] = f
      }
    }
  }
}

// The halls' ceiling carries a grid of hanging lamps, every 12 metres, wherever no gantry,
// chiller run, column or growth is in the way. A few have failed; a few old ones burn amber,
// and near the growth some have turned the growth's colour. interior.ts draws them from here.
export interface Fixture {
  x: number
  z: number
  y: number
  // 0: lit, 1: amber, 2: taken by the growth, 3: dead.
  state: number
}
export const FIXTURE_TINT = [0xd9f4ee, 0xffc98e, 0xff7f8a, 0]
const SPACING = 12
const grids = new WeakMap<Landscape, Map<Prop, Fixture[]>>()
export function fixtures(m: Landscape) {
  let all = grids.get(m)
  if (all) return all
  all = new Map()
  grids.set(m, all)
  if (m.area !== Area.Halls) return all
  const blockers = m.props.filter((p) => ['truss', 'tubes', 'column', 'vein'].includes(p.kind))
  const veins = blockers.filter((p) => p.kind === 'vein')
  const clear = (x: number, z: number) =>
    blockers.every((p) => {
      // Distance in the prop's own frame, from its footprint.
      const dx = x - p.p.x,
        dz = z - p.p.z,
        c = cos(p.yaw),
        s = sin(p.yaw)
      const u = Math.abs(dx * c + dz * s) - p.w / 2,
        v = Math.abs(-dx * s + dz * c) - p.d / 2
      const room = p.kind === 'tubes' ? 3 : p.kind === 'vein' ? 3.5 : 2.5
      return max(u, v) > room
    })
  for (const p of m.props) {
    if (p.kind !== 'deck') continue
    const list: Fixture[] = []
    // The decks tile the floor, so each grid point belongs to the one deck whose cell holds it.
    const x0 = p.p.x - p.w / 2,
      x1 = p.p.x + p.w / 2,
      z0 = p.p.z - p.d / 2,
      z1 = p.p.z + p.d / 2
    for (let x = Math.ceil((x0 - 6) / SPACING) * SPACING + 6; x < x1; x += SPACING)
      for (let z = Math.ceil((z0 - 6) / SPACING) * SPACING + 6; z < z1; z += SPACING) {
        const walled = [-2, 2].some((k) => m.ground(x + k, z) < -1 || m.ground(x, z + k) < -1)
        if (walled || !clear(x, z)) continue
        const roll = hash(x + 1013, z * 7 + 31),
          grown = veins.some((v) => Math.hypot(v.p.x - x, v.p.z - z) < v.w + 14)
        const state = roll < 0.11 ? 3 : grown && roll > 0.55 ? 2 : roll > 0.86 ? 1 : 0
        list.push({ x, z, y: p.h - 5.4, state })
      }
    if (list.length) all.set(p, list)
  }
  return all
}

// A point in a prop's own frame, in world x and z (as Brush.place draws it).
function at(p: Prop, lx: number, lz: number): [number, number] {
  const c = cos(p.yaw),
    s = sin(p.yaw)
  return [p.p.x + lx * c - lz * s, p.p.z + lx * s + lz * c]
}

// The lamps under one gantry that still burn: a few tubes have failed, and their bays stay dark.
function bays(p: Prop) {
  const list: { x: number; z: number; n: number }[] = []
  for (let j = -p.w / 2 + 3, n = 0; j < p.w / 2; j += 6, n++) {
    if (hash(p.seed * 1.7, n) < 0.16) continue
    const [x, z] = at(p, j, 0)
    list.push({ x, z, n })
  }
  return list
}
// Every gantry lamp in the room and the light it gives (shafts.ts).
export function gantryLamps(m: Landscape) {
  const c = tint(lampOf[m.area], 0xf2f4ea, m.area === Area.Halls ? 0.5 : m.area === Area.Chamber ? 0 : 0.3)
  return m.props
    .filter((p) => p.kind === 'truss')
    .flatMap((p) => bays(p).map((l) => ({ ...l, y: p.p.y + p.h - 2.8, yaw: p.yaw, c })))
}

function halls(plan: Plan, p: Prop, area: number) {
  const { kind, w, h, d, seed, yaw } = p,
    r = w * 0.5,
    f = d * 0.5,
    lamp = lampOf[area]
  // The ceiling lamps are tinted towards white, so the pools read as light, not paint.
  const white = tint(lamp, 0xf2f4ea, area === Area.Halls ? 0.5 : area === Area.Chamber ? 0 : 0.3)
  switch (kind) {
    case 'truss':
      // A gantry's lamps hang under it; the higher the gantry, the wider and fainter the pool.
      for (const { x, z, n } of bays(p)) {
        const spread = 3 + h * 0.2
        plan.glow(
          x,
          z,
          white,
          (0.95 + 0.25 * hash(seed, n + 3)) * min(1, 22 / h),
          3.4 + spread,
          max(spread, d * 1.1),
          yaw,
        )
      }
      break
    case 'deck':
      for (const l of fixtures(plan.map).get(p) ?? []) {
        if (l.state === 3) continue
        plan.glow(l.x, l.z, rgb(FIXTURE_TINT[l.state]), l.state === 2 ? 1 : 1.25, 6.8, 5.6)
      }
      break
    case 'tubes':
      for (let j = -f, n = 0; j < f; j += 5.73, n++) {
        const [x, z] = at(p, 0, j)
        plan.glow(x, z, rgb(lamp), 0.55, 3.6, 3.2, yaw)
        // The chillers sweat: condensate collects under the runs.
        if (area === Area.Halls && hash(seed, n * 3 + 1) < 0.55) {
          const [a, b] = at(p, (hash(seed, n) - 0.5) * 3, j + 1.4)
          plan.damp(a, b, 0.9, 2.6 + 2.2 * hash(n, seed), 1.6 + 1.4 * hash(seed, n + 9), yaw + n)
        }
      }
      break
    case 'column':
      plan.glow(p.p.x, p.p.z, rgb(lamp), 0.7, w * 1.25, w * 1.25)
      break
    case 'stack':
      // The knee-high strip lights the floor of the aisle on both sides.
      for (const k of [-1, 1]) {
        const [x, z] = at(p, 0, k * (f + 0.7))
        plan.glow(x, z, seed === 3 ? rgb(0xc85a5a) : rgb(lamp), 0.34, max(1.4, w * 0.42), 1.3, yaw)
      }
      break
    case 'cabinet':
      for (const k of [-1, 1]) {
        const [x, z] = at(p, k * r * 0.64, 0)
        plan.glow(x, z, rgb(lamp), 0.5, w * 0.3 + 1.6, d * 0.7 + 1.6, yaw)
      }
      // Cooling units weep.
      if (area === Area.Halls) plan.damp(p.p.x, p.p.z, 0.85, r + 2.4, d * 0.5 + 2, yaw)
      break
    case 'vein': {
      // The growth bleeds: a red heart and a wide, dull plum spill, with a dark sheen of ichor.
      plan.glow(p.p.x, p.p.z, rgb(0xff6458), 0.95, w * 0.62 + 2.4)
      plan.glow(p.p.x, p.p.z, rgb(0x8a3a6e), 0.6, w * 1.3 + 4.5)
      plan.damp(p.p.x, p.p.z, 0.75, w * 0.85 + 2)
      break
    }
    case 'rack': {
      // Both faces carry rows of lights. Banks stand shoulder to shoulder, so the spills join.
      const warm = seed % 7 === 3
      for (const k of [-1, 1]) {
        const [x, z] = at(p, 0, k * 1.55)
        plan.glow(x, z, warm ? rgb(0xff844c) : rgb(0x63c5c7), warm ? 0.5 : 0.3, 1.7, 1.25, yaw)
      }
      break
    }
    case 'bulkhead':
      if (w > 3) {
        const [x, z] = at(p, 0, f + 1.1)
        plan.glow(x, z, rgb(lamp), 0.42, r, 1.6, yaw)
      }
      break
    case 'cable': {
      const c = rgb(area === Area.Ship ? 0xf4d399 : 0x87daca)
      for (let j = -f + 1; j < f; j += 3.5) {
        const [x, z] = at(p, 0, j)
        plan.glow(x, z, c, 0.22, 1.1, 2.4, yaw)
      }
      break
    }
  }
}

const flame = 0xffb773
function assembly(plan: Plan, p: Prop) {
  const { kind, w, h, d, seed, yaw } = p
  switch (kind) {
    case 'cradle':
      // Fire from the well comes up over every lip.
      for (const k of [-1, 1]) {
        plan.glow(p.p.x + k * (w / 2 + 1.6), p.p.z, rgb(0xff7a3e), 1.4, 4.6, d / 2 + 2)
        plan.glow(p.p.x, p.p.z + k * (d / 2 + 1.6), rgb(0xff7a3e), 1.4, w / 2 + 2, 4.6)
        plan.glow(p.p.x + k * (w / 2 + 6), p.p.z, rgb(0xd0482e), 0.45, 8, d / 2 + 6)
        plan.glow(p.p.x, p.p.z + k * (d / 2 + 6), rgb(0xd0482e), 0.45, w / 2 + 6, 8)
      }
      break
    case 'pod': {
      const full = seed % 5 > 1,
        broken = seed % 7 === 1
      if (broken) break
      const [x, z] = at(p, 0, 1.2)
      plan.glow(x, z, rgb(full ? 0xff9e5f : 0x9fcfcb), full ? 1.15 : 0.42, w * 0.7 + 2.4, w * 0.6 + 2, yaw)
      // Cutting fluid and old oil round the casings under construction.
      if (full) plan.damp(x, z, 0.7, w * 0.55 + 1.2, w * 0.45 + 1, yaw + seed)
      break
    }
    case 'blade':
      for (const k of [-1, 1]) {
        const [x, z] = at(p, k * w * 0.25, d * 0.5 + 1.4)
        plan.glow(x, z, rgb(flame), 0.55, 1.6, 3.2, yaw)
      }
      break
    case 'iris':
      plan.glow(p.p.x, p.p.z, rgb(flame), 0.8, w * 0.42, 10)
      // The floor before the doors, where the guardian stands, is the room's brightest ground: the ring's warmth comes down over it.
      plan.glow(p.p.x, p.p.z + 24, rgb(0xffa56a), 1.1, 27, 28)
      plan.glow(p.p.x, p.p.z + 8, rgb(flame), 0.7, 18, 9)
      break
  }
  void h
}

const gold = 0xffc861,
  azure = 0x7fb1ff,
  ember = 0xff7a4a
function ship(plan: Plan, p: Prop) {
  const { kind, w, h, d, seed, yaw } = p
  switch (kind) {
    case 'deck': {
      // Inlay lines run down both edges of every plain deck; the polished floor carries them.
      if (Math.round(h - 400) === 2) break
      for (const k of [-1, 1]) {
        const [x, z] = at(p, k * (w / 2 - 1.15), 0)
        plan.glow(x, z, rgb(gold), 0.45, 2.2, d / 2, yaw)
      }
      break
    }
    case 'rail':
      if (seed % 2 === 0 && w >= 2.6) {
        // The outrigger's lamp hangs over the drop; its light reaches back over the kerb.
        const [x, z] = at(p, 0, -1.2)
        plan.glow(x, z, rgb(gold), 0.55, 3.2, 3.2)
      }
      break
    case 'garden':
      // Its lamps are the colour of an afternoon, and spill out through the glass.
      plan.glow(p.p.x, p.p.z, rgb(0xffe6ae), 0.3, 15)
      plan.glow(p.p.x, p.p.z, rgb(0xfff0c8), 0.1, 8.5)
      break
    case 'cradle':
      plan.glow(p.p.x, p.p.z, rgb(gold), 0.9, 17)
      plan.glow(p.p.x, p.p.z, rgb(0xffeab5), 0.5, 9)
      break
    case 'iris':
      if (w <= 40) plan.glow(p.p.x, p.p.z, rgb(gold), 0.75, w * 0.6, 3.5, yaw)
      break
    case 'slab':
      for (const k of [-1, 1]) {
        const [x, z] = at(p, 0, k * (d / 2 + 1.2))
        plan.glow(x, z, rgb(gold), 0.45, w * 0.5 + 0.8, 1.5, yaw)
      }
      break
    case 'glass':
      for (const k of [-1, 1]) {
        const [x, z] = at(p, 0, k * (d / 2 + 1.4))
        plan.glow(x, z, rgb(seed % 3 ? gold : azure), 0.35, w * 0.5, 1.8, yaw)
      }
      break
    case 'pipe':
      for (let j = -d / 2 + 3; j < d / 2; j += 10) {
        const [x, z] = at(p, -0.7, j)
        plan.glow(x, z, rgb(azure), 0.4, 2.8)
      }
      break
    case 'husk':
      if (p.p.y > 2 && p.p.y - h < 14) plan.glow(p.p.x, p.p.z, rgb(ember), 0.45, w + 2.5)
      break
  }
}

// Bounds of the props, the texture laid over them, and every fixture stamped in.
export function bake(m: Landscape): Pools | undefined {
  if (m.area < Area.Halls) return
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity
  for (const p of m.props) {
    const r = max(p.w, p.d) * 0.5 + 8
    x0 = min(x0, p.p.x - r)
    x1 = max(x1, p.p.x + r)
    z0 = min(z0, p.p.z - r)
    z1 = max(z1, p.p.z + r)
  }
  if (!(x1 > x0 && z1 > z0)) return
  const cell = max(CELL, (x1 - x0) / LIMIT, (z1 - z0) / LIMIT),
    w = Math.ceil((x1 - x0) / cell),
    h = Math.ceil((z1 - z0) / cell)
  const plan = new Plan(m, w, h, x0, z0, cell)
  for (const p of m.props) {
    halls(plan, p, m.area)
    if (m.area === Area.Chamber) assembly(plan, p)
    if (m.area === Area.Ship) ship(plan, p)
  }
  const data = new Uint8Array(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    for (let k = 0; k < 3; k++) {
      // A soft knee keeps overlapping lamps from flattening to white.
      const v = plan.light[i * 3 + k]
      data[i * 4 + k] = Math.round(255 * min(1, (v / (1 + v * 0.2)) * 0.5))
    }
    data[i * 4 + 3] = Math.round(255 * min(1, plan.wet[i]))
  }
  return { w, h, x: x0, z: z0, cell, data }
}
