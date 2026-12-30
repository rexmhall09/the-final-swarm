import type { Landscape, Prop } from '../ui/map'
import { Brush, hot, ink, iron, sides } from '../render/paint'
import { PI, V, hash, max, min } from '../game/math'
import { FIXTURE_TINT, fixtures } from '../render/pools'
import { RACKS, RAIL, RAMP, TOPPLED, WALLS, ceilingAt } from './indoor'

const black = 0x0c1522,
  steelBlue = 0x3f5564,
  plum = 0x432440,
  red = 0x8d3753,
  shardDark = 0x292137,
  shardPlum = 0x63304c,
  seam = 0xff7167
const shade = [0, 0, 0, 0x35444d, 0x3a404f, 0x2f3549]
const glow = [0, 0, 0, 0x7bede7, 0xffad72, 0x8fbafa]

// A shard of the growth: where it stands and leans, in the frame of what it grows on.
type Shard = [
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  yaw: number,
  roll: number,
  pitch: number,
]
function shards(b: Brush, list: Shard[], dz = 0) {
  list.forEach(([x, y, z, w, h, d, yaw, roll, pitch], i) =>
    b.part('oct', i % 2 ? shardPlum : shardDark, x, y, z + dz, w, h, d, yaw, roll, pitch),
  )
}
// A lit seam where the growth has gone into the metal, through these points.
function seamThrough(b: Brush, points: [number, number][], z: number, w = 0.09) {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1],
      [x1, y1] = points[i]
    b.rod(seam, x0, y0, z, x1, y1, z, w, true)
  }
}

// A rack's status lights, shelf by shelf from the bottom: the width of its bar (none at 0) and whether the
// small green lamp beside it shows. Two rhythms, so neighbouring racks do not blink alike.
const rhythms: [number, number][][] = [
  [
    [0.3, 1],
    [0.19, 0],
    [0.41, 0],
    [0, 1],
    [0.3, 0],
    [0.19, 0],
    [0.41, 1],
  ],
  [
    [0.19, 0],
    [0, 0],
    [0.3, 1],
    [0.41, 0],
    [0.19, 0],
    [0.3, 1],
    [0, 0],
  ],
]
const rhythmOf: Record<number, number> = { 0: 0, 1: 1, 2: 0, 3: 1, 4: 0, 6: 1, 8: 1, 11: 0 }
// The growth over a rack ('g'), and the mass that has eaten the top of one ('G').
const overgrown: Shard[] = [
  [-1.22, 0.62, 0.55, 0.7, 1.6, 0.6, 0.3, -0.4, -0.2],
  [-1.26, 1.72, 0.18, 0.55, 1.4, 0.5, 1.1, -0.3, 0.1],
  [-1.16, 2.92, -0.4, 0.5, 1.2, 0.45, 2.0, -0.5, 0.2],
  [0.92, 4.3, 0.3, 0.6, 1.1, 0.5, 0.7, 0.3, -0.2],
]
const eaten: Shard[] = [
  [-0.7, 4.6, 0.4, 0.9, 2.4, 0.8, 0.5, -0.3, -0.2],
  [0.6, 4.9, -0.3, 1.1, 2.9, 0.9, 1.7, 0.35, 0.15],
  [0.1, 5.3, 0.6, 0.7, 2.2, 0.6, 2.6, 0.1, -0.4],
  [1.15, 2.4, 0.7, 0.6, 1.8, 0.5, 0.9, 0.5, -0.3],
  [-1.2, 1.3, -0.5, 0.65, 1.5, 0.55, 2.2, -0.45, 0.2],
]

// A rack. The front and back use the same hinged doors, optical buses and partitions. A sleeping mimic is
// drawn with this very same rack, from its own number.
export function rack(b: Brush, look: number, open = 0, simple = false) {
  const hotSide = look === RACKS.h,
    dark = look === RACKS.d
  if (look === RACKS.o) open = max(open, 0.82)
  const rhythm = rhythms[rhythmOf[look] ?? Math.abs(look) % 2]
  b.box(black, 0, 2.08, 0, 2.48, 4.12, 1.41)
  b.box(steelBlue, 0, 0.11, 0, 2.58, 0.27, 1.81)
  b.box(0x34404e, 0, 4.15, 0, 2.58, 0.21, 1.87)
  for (const k of sides) {
    b.box(0x253543, k * 1.16, 2.13, 0, 0.19, 3.92, 1.76)
    const dx = k * (0.56 + open * 0.86)
    b.box(0x203344, dx, 2.1, 0.73 + open * 0.38, 1.09, 3.77, 0.16, -k * open * 0.87, -k * open * 0.21)
    const top = dark ? 0x2b3a44 : hotSide ? 0xff844c : 0x6ba1a8
    b.light(top, k * 0.93, 3.91, -0.765, 0.18, 0.086, 0.091)
    if (open < 0.1 && !dark) b.light(0x75a9a9, k * 0.98, 3.91, 0.844, 0.16, 0.088, 0.096)
  }
  if (simple) {
    for (const y of [0.65, 1.88, 3.11]) b.box(0x364850, 0, y, 0, 2.24, 0.09, 1.76)
    return
  }
  rhythm.forEach(([bar, lamp], j) => {
    const y = 0.53 + j * 0.509
    b.box(black, 0, y, open * 0.16, 1.93, 0.34, 1.71)
    b.box(0x4d5f64, 0, y - 0.15, 0, 1.91, 0.037, 1.74)
    if (dark) return
    if (bar) b.light(j === 5 && hotSide ? hot : 0x63c5c7, -0.65, y, 0, bar, 0.046, 1.771)
    if (lamp) b.light(0x9bc6ad, 0.74, y, 0, 0.13, 0.061, 1.78)
  })
  b.rod(ink, 0.83, 4.18, 0.38, 0.83, 4.76, 0.38, 0.19)
  b.rod(steelBlue, -0.8, 4.18, 0.38, -0.8, 4.49, 0.38, 0.14)
  if (look === RACKS.g) {
    shards(b, overgrown)
    seamThrough(
      b,
      [
        [-1.3, 0.3],
        [-1.24, 1.6],
        [-1.3, 2.7],
        [-1.18, 3.7],
      ],
      0.92,
      0.07,
    )
  }
  if (look === RACKS.G) {
    b.part('ico', plum, 0.15, 4.1, 0.05, 2.9, 2.5, 2.1, 0.4)
    b.part('ico', 0x2f1f33, -0.5, 3.4, 0.4, 1.9, 1.7, 1.5, 1.3)
    shards(b, eaten)
    seamThrough(
      b,
      [
        [0.2, 1.1],
        [-0.1, 2.2],
        [0.25, 3.3],
        [0.05, 4.4],
      ],
      0.93,
    )
  }
}

// The growth itself: a dark core, eight roots that leave the floor, climb and spread overhead, and shards along
// each. Each shape is one hand-set list of how far each root reaches: where it leaves the floor, and where it ends
// across and along. The last number is how thick its foot is.
const veins: [number, number, number, number][][] = [
  [
    [1.6, 1.5, 1.7, 1.2],
    [2.1, 1.3, 1.4, 1.6],
    [1.4, 2.0, 1.9, 0.95],
    [1.9, 1.6, 1.3, 1.4],
    [1.35, 1.25, 1.8, 1.1],
    [2.2, 1.9, 1.6, 1.7],
    [1.5, 1.4, 2.1, 1.0],
    [1.75, 2.1, 1.5, 1.3],
  ],
  [
    [2.0, 1.3, 1.5, 1.5],
    [1.4, 1.8, 2.0, 1.0],
    [1.8, 1.5, 1.3, 1.3],
    [2.25, 2.1, 1.7, 1.8],
    [1.5, 1.2, 1.4, 0.9],
    [1.3, 1.7, 1.9, 1.2],
    [2.1, 1.4, 1.25, 1.6],
    [1.6, 1.9, 1.6, 1.1],
  ],
  [
    [1.35, 2.0, 1.8, 1.0],
    [1.85, 1.4, 1.3, 1.4],
    [2.2, 1.7, 2.1, 1.75],
    [1.5, 1.25, 1.5, 0.9],
    [1.95, 2.15, 1.9, 1.5],
    [1.45, 1.5, 1.3, 1.2],
    [2.05, 1.8, 1.6, 1.65],
    [1.7, 1.3, 2.0, 1.05],
  ],
]
function vein(b: Brush, p: Prop) {
  const { h, w } = p,
    r = w * 0.5,
    roots = veins[p.seed] ?? veins[0]
  b.part('ico', black, 0, h * 0.43, 0, w, h * 1.32, w)
  roots.forEach(([v, e1, e2, foot], j) => {
    const a = j * 2.4,
      dx = Math.cos(a),
      dz = Math.sin(a)
    const start = new V(dx * r * v, 0.05, dz * r * v),
      mid = new V(dx * r * 0.74, h * 0.48, dz * r * 0.74),
      end = new V(dx * r * e1, h * 1.03, dz * r * e2)
    b.beam(start, mid, j % 3 ? plum : 0x412536, foot, false, 'cone')
    b.beam(mid, end, j % 2 ? red : 0x3c2d44, 1.43, false, 'cylinder')
    b.wire(j % 2 ? red : ink, start, end, h * 0.24, 0.35, 8)
    for (let i = 0; i < 5; i++) {
      const s = i / 5
      b.part(
        'oct',
        i % 2 ? shardPlum : shardDark,
        dx * (r * 0.74 + 0.39 * Math.sin(i)),
        (0.18 + 0.65 * s) * h,
        dz * (r * 0.76 + 0.43 * Math.cos(i)),
        1.36,
        4.5,
        1.17,
        a,
        -0.64 * dx,
        0.36 * dz,
      )
    }
    if (j % 2 === 0) {
      b.rod(0xff7167, start.x, 0.16, start.z, mid.x, h * 0.48, mid.z, 0.125, true)
      b.rod(0xed5c60, mid.x, h * 0.48, mid.z, end.x, h, end.z, 0.14, true)
    }
  })
  b.part('oct', 0xff8c76, 0.5, h * 0.48, r, 1.48, 2.44, 1.33, 0, 0, 0, true)
}

// A hanging strip lamp. It belongs to the ceiling, which casts no shadow, so its housing never darkens the pool
// it throws.
const hang = new V()
function pendant(b: Brush, x: number, y: number, z: number, top: number, state: number, coarse: boolean) {
  b.place(hang.set(x, 0, z))
  const dead = state === 3
  b.box(iron, 0, y + 0.12, 0, 3.4, 0.34, 0.86)
  if (dead) b.box(0x2b3a44, 0, y - 0.06, 0, 3, 0.08, 0.5)
  else b.light(FIXTURE_TINT[state], 0, y - 0.07, 0, 3, 0.07, 0.5)
  if (coarse) return
  b.box(steelBlue, 0, y + 0.33, 0, 2.9, 0.1, 0.58)
  for (const k of sides) {
    b.rod(ink, k * 1.25, y + 0.3, 0, k * 1.25, top, 0, 0.06)
    b.box(ink, k * 1.66, y + 0.1, 0, 0.12, 0.42, 0.92)
  }
  // A dead lamp hangs a little askew from one broken hanger.
  if (dead) b.box(ink, 0.9, y - 0.2, 0.2, 0.7, 0.05, 0.3, 0.4, 0.3)
}

// What grows up the foot of a wall ('g'), and the old human conduit the line has taken ('o').
const footGrowth: Shard[] = [
  [-1.8, 0.6, 0.7, 1.1, 2.2, 0.7, 0.4, -0.3, -0.3],
  [-0.6, 0.8, 0.9, 1.4, 3.0, 0.8, 1.6, 0.2, -0.3],
  [0.9, 0.5, 0.6, 0.9, 1.8, 0.6, 2.7, 0.4, -0.2],
  [1.9, 0.7, 0.8, 1.2, 2.6, 0.7, 0.9, -0.2, -0.4],
  [0.1, 0.45, 1.1, 0.8, 1.5, 0.6, 2.2, 0.1, -0.5],
]
const conduitGrowth: Shard[] = [
  [-0.5, 0, 0.95, 0.9, 2.4, 0.6, 0.6, -0.3, -0.3],
  [0.4, 0.8, 1.05, 1.0, 2.9, 0.6, 1.9, 0.25, -0.3],
  [-0.2, 1.6, 1.0, 0.8, 2.2, 0.6, 2.8, -0.15, -0.3],
  [0.5, 2.4, 0.95, 0.7, 1.8, 0.6, 0.2, 0.3, -0.3],
]
function wallDetail(b: Brush, p: Prop, look: number) {
  const { h } = p,
    f = p.d * 0.5
  if (look === WALLS.r) {
    // A conduit riser: three pipes, their brackets, and a junction box where they turn into the wall.
    for (const i of [-1, 0, 1])
      b.rod(i ? 0x253543 : steelBlue, i * 0.5, 0.2, f + 0.72, i * 0.5, h * 0.86, f + 0.72, i ? 0.26 : 0.36)
    for (let y = 2.2; y < h * 0.84; y += 3.1) b.box(iron, 0, y, f + 0.66, 1.7, 0.22, 0.32)
    b.box(ink, 0, h * 0.86, f + 0.62, 2, 0.6, 0.5)
  } else if (look === WALLS.v) {
    // A louvred vent, lit from behind.
    b.box(ink, 0, 2.4, f + 0.5, 3.3, 2.6, 0.24)
    b.light(0x24505a, 0, 2.4, f + 0.53, 3, 2.3, 0.04)
    for (let i = 0; i < 6; i++) b.box(0x34404e, 0, 1.35 + i * 0.42, f + 0.66, 3.1, 0.08, 0.26, 0, 0, -0.5)
  } else if (look === WALLS.g) {
    // The growth pushing up through the plate: shards at the foot and a lit seam climbing the wall.
    shards(b, footGrowth, f)
    seamThrough(
      b,
      [
        [0, 0.4],
        [-0.5, 1.7],
        [0.3, 3.0],
        [-0.2, 4.4],
        [0.4, 5.9],
      ],
      f + 0.36,
    )
  } else if (look === WALLS.o) {
    // An old human conduit run climbing the wall. The growth has taken its upper half, and a red seam shows
    // where the metal has gone.
    const top = h * 0.55
    for (const k of sides) b.rod(0x8aa293, k * 0.5, 0.2, f + 0.8, k * 0.5, top, f + 0.8, 0.5)
    for (let y = 2.4; y < top; y += 3.3) b.box(iron, 0, y, f + 0.72, 1.5, 0.22, 0.34)
    b.box(0xc29c5e, 0, h * 0.3, f + 0.9, 1.9, 1.4, 0.6)
    b.light(0xffb773, 0.5, h * 0.3 + 0.35, f + 1.22, 0.36, 0.2, 0.04)
    b.translate(0, top, 0)
    shards(b, conduitGrowth)
    b.translate(0, -top, 0)
    b.rod(seam, 0, top - 2.2, f + 1.06, 0.2, top + 2, f + 1.2, 0.08, true)
  } else if (look === WALLS.d) {
    // A sealed hatch: a heavy frame, two leaves barred shut, and a lamp gone red above it.
    const y = min(4.6, h * 0.6)
    for (const k of sides) b.box(iron, k * 2.3, y / 2, f + 0.3, 0.6, y, 0.6)
    b.box(iron, 0, y + 0.3, f + 0.3, 5.2, 0.6, 0.6)
    for (const k of sides) b.box(0x1a2633, k * 1.0, y / 2, f + 0.12, 1.96, y - 0.1, 0.2)
    for (const k of sides) b.box(steelBlue, 0, y * (0.5 + k * 0.22), f + 0.32, 4.2, 0.28, 0.2, 0, k * 0.35)
    b.light(0xc4473a, 0, y + 0.85, f + 0.32, 1.1, 0.16, 0.08)
  }
}
function bulkhead(b: Brush, p: Prop, a: number, coarse: boolean) {
  const { w, h, d, seed: look } = p,
    r = w * 0.5,
    f = d * 0.5,
    lamp = glow[a],
    base = shade[a]
  if (look === WALLS.w) return pane(b, p, a)
  b.box(base, 0, h * 0.5, 0, w, h, d)
  // A header over an opening: a lintel with a lamp line along its foot.
  if (p.p.y > 0.5) {
    b.box(iron, 0, 0.5, f + 0.2, w, 1, 0.5)
    b.light(look === WALLS.b ? 0x2b3a44 : lamp, 0, 0.06, f + 0.3, w - 0.3, 0.06, 0.08)
    b.box(steelBlue, 0, h * 0.6, f + 0.18, w, 0.5, 0.36)
    return
  }
  b.box(ink, 0, 0.74, f, w, 1.57, 0.39)
  b.box(iron, 0, h * 0.72, f, w, h * 0.36, 0.56)
  const n = Math.ceil(w / 4),
    darkened = look === WALLS.b
  for (let j = 0; j < n; j++) {
    const u = ((j + 0.5) * w) / n - r
    b.box(0x172433, u, h * 0.35, f + 0.18, (w / n) * 0.83, h * 0.5, 0.51)
    // The middle bay of a lit wall carries the room's lamp; the others glow faintly, a dark wall not at all.
    if (w > 3)
      b.light(
        darkened ? 0x1d2a36 : j === n >> 1 && look <= WALLS.v ? lamp : 0x456277,
        u,
        h * 0.51,
        f + 0.49,
        (w / n) * 0.71,
        0.14,
        0.055,
      )
    b.box(steelBlue, u, h * 0.88, f + 0.31, (w / n) * 0.54, h * 0.172, 0.44)
  }
  if (!coarse) wallDetail(b, p, look)
  if (w >= 3) {
    b.box(iron, -r + 0.38, h * 0.5, f + 0.51, 0.76, h, 1.21)
    b.rod(steelBlue, -r + 0.54, h * 0.5, f + 0.62, -r + 0.54, h * 0.89, f + 3.11, 0.65)
    b.light(darkened ? 0x22303c : lamp, 0, 1.63, f + 0.29, w - 0.34, 0.069, 0.06)
  }
}
// Glass: a sill, a head, mullions, and only a glint on the panes, so what lies beyond is seen through them.
function pane(b: Brush, p: Prop, a: number) {
  const { w, h, d } = p,
    r = w * 0.5,
    f = d * 0.5,
    base = shade[a],
    sill = 1.2,
    head = min(h - 1.2, 9.5),
    n = max(1, Math.round(w / 3.2))
  b.box(base, 0, sill / 2, 0, w, sill, d)
  b.box(base, 0, (head + h) / 2, 0, w, h - head, d)
  for (const k of sides) {
    b.box(iron, 0, sill + 0.08, k * f, w, 0.16, 0.5)
    b.box(iron, 0, head - 0.1, k * f, w, 0.2, 0.5)
  }
  b.light(0x2f6f73, 0, sill + 0.2, f + 0.26, w - 0.3, 0.05, 0.05)
  for (let i = 0; i <= n; i++) b.box(iron, -r + (i * w) / n, (sill + head) / 2, 0, 0.22, head - sill, d * 0.6)
  for (let i = 0; i < n; i++) {
    const x = -r + ((i + 0.5) * w) / n
    b.light(0x24414c, x - 0.3, (sill + head) * 0.55, 0, 0.05, (head - sill) * 0.5, 0.02, 0, 0.5)
    b.light(0x1d3540, x + 0.5, (sill + head) * 0.45, 0, 0.04, (head - sill) * 0.3, 0.02, 0, 0.5)
  }
}
// A floor, its ceiling and the lamps that hang from it. A raised floor stands on a plinth with a lit edge.
function deck(m: Landscape, p: Prop, b: Brush, shell: Brush, a: number, coarse: boolean) {
  const { w, h, d } = p,
    y = p.p.y,
    base = shade[a]
  shell.place(p.p, p.yaw)
  b.box(base, 0, -0.72, 0, w, 1.44, d)
  if (y > 0.3) {
    b.box(base, 0, -y / 2, 0, w, y, d)
    for (const k of sides) {
      b.light(glow[a], k * (w / 2 + 0.02), -0.08, 0, 0.05, 0.06, d)
      b.light(glow[a], 0, -0.08, k * (d / 2 + 0.02), w, 0.06, 0.05)
    }
  }
  shell.box(a === 5 ? 0x11172b : 0x172633, 0, h + 0.45, 0, w, 0.94, d)
  for (const l of fixtures(m).get(p) ?? []) pendant(shell, l.x, l.y, l.z, y + h, l.state, coarse)
}
// A catwalk or a ramp: a grated deck with a lit nosing, and rails wherever the plan put them.
function slab(m: Landscape, p: Prop, b: Brush, coarse: boolean) {
  const { w, h, d, seed } = p,
    r = w / 2,
    f = d / 2,
    ramp = (seed & 3) === RAMP
  if (!ramp) {
    b.box(iron, 0, h / 2, 0, w, h, d)
    b.box(0x2a3a46, 0, h + 0.01, 0, w - 0.3, 0.02, d - 0.3)
    for (const k of sides) b.light(glow[m.area], k * (r - 0.12), h + 0.03, 0, 0.06, 0.03, d - 0.2)
    // Brackets back to the wall, and hangers up to the roof, every few metres along it.
    const top = ceilingAt(m, p.p.x, p.p.z, p.p.y + h + 6) - p.p.y
    for (let z = -f + 2; z < f; z += 6.5) {
      b.box(ink, 0, -0.35, z, w, 0.35, 0.3)
      if (!coarse) for (const k of sides) b.rod(ink, k * (r - 0.3), h, z, k * (r - 0.3), top, z, 0.07)
    }
    rails(b, seed, w, d, h, 0)
    return
  }
  // A ramp rising towards its far end, its steps marked.
  const slope = Math.atan2(h, d),
    len = Math.hypot(h, d)
  b.box(iron, 0, h / 2 - 0.15, 0, w, 0.3, len, 0, 0, slope)
  for (const k of sides) b.box(ink, k * (r - 0.1), h / 2 - 0.45, 0, 0.2, 0.6, len, 0, 0, slope)
  b.box(ink, 0, h / 2 - 0.1, -f + 0.25, w, h, 0.5)
  const steps = Math.round(d / 0.55)
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps
    b.light(i % 4 ? 0x3d5560 : glow[m.area], 0, h * t + 0.02, f - d * t, w - 0.5, 0.03, 0.06)
  }
  rails(b, seed, w, d, h, h)
}
function rails(b: Brush, seed: number, w: number, d: number, h: number, rise: number) {
  const r = w / 2,
    f = d / 2
  const run = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) => {
    b.rod(steelBlue, x0, y0 + 1.04, z0, x1, y1 + 1.04, z1, 0.07)
    b.rod(iron, x0, y0 + 0.55, z0, x1, y1 + 0.55, z1, 0.05)
    const n = max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2.2))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const x = x0 + (x1 - x0) * t,
        z = z0 + (z1 - z0) * t,
        y = y0 + (y1 - y0) * t
      b.rod(iron, x, y, z, x, y + 1.06, z, 0.06)
    }
  }
  // A ramp climbs from its back (+z) to its front (-z).
  if (seed & RAIL.left) run(-r + 0.08, f, -r + 0.08, -f, h - rise, h)
  if (seed & RAIL.right) run(r - 0.08, f, r - 0.08, -f, h - rise, h)
  if (seed & RAIL.front) run(-r, -f + 0.08, r, -f + 0.08, h, h)
  if (seed & RAIL.back) run(-r, f - 0.08, r, f - 0.08, h, h)
}
// The breach in the Taken Rows: plates broken up round its edge and fallen in, the shaft below lit red.
const plates: [x: number, z: number, w: number, d: number, yaw: number, roll: number, pitch: number, drop: number][] = [
  [-3.6, -7.2, 2.6, 1.6, 0.2, 0.3, 0.45, 0.1],
  [1.2, -7.4, 3.1, 1.4, -0.1, -0.2, 0.6, 0.25],
  [4.6, -4.4, 1.5, 2.8, 0.4, -0.5, 0.1, 0.2],
  [5.2, 1.8, 1.4, 3.2, -0.2, -0.55, -0.1, 0.4],
  [3.8, 7.1, 2.6, 1.5, 0.1, -0.2, -0.5, 0.15],
  [-1.6, 7.3, 2.9, 1.5, -0.3, 0.25, -0.4, 0.3],
  [-5.1, 3.2, 1.4, 2.6, 0.2, 0.6, 0.1, 0.2],
  [-5.0, -3.4, 1.5, 2.4, -0.3, 0.45, -0.15, 0.35],
  [-1.4, -3.9, 2.2, 1.3, 0.9, 0.8, 0.3, 3.6],
  [2.3, 2.6, 2.0, 1.5, -0.7, -0.6, 0.5, 5.1],
]
const breach: Shard[] = [
  [-3.4, -2.6, -5.6, 1.2, 4.6, 1.0, 0.4, -0.4, 0.35],
  [3.9, -1.8, -4.8, 1.0, 3.8, 0.9, 1.5, 0.45, 0.3],
  [4.1, -2.2, 4.9, 1.3, 5.2, 1.1, 2.4, 0.4, -0.35],
  [-3.7, -1.6, 5.4, 0.9, 3.4, 0.8, 0.9, -0.5, -0.3],
  [0.6, -3.0, 6.2, 1.1, 4.4, 1.0, 2.9, 0.1, -0.45],
]
function gouge(b: Brush, p: Prop) {
  const { w, d } = p,
    r = w / 2,
    f = d / 2
  for (const k of sides) {
    b.box(0x1a1520, k * (r + 0.2), -9, 0, 0.4, 18, d)
    b.box(0x1a1520, 0, -9, k * (f + 0.2), w, 18, 0.4)
    b.light(0x5c1f2a, k * (r - 0.05), -6, 0, 0.06, 2.4, d - 1)
    b.light(0x3d1621, 0, -12, k * (f - 0.05), w - 1, 3, 0.06)
  }
  b.box(0x2a1420, 0, -17.6, 0, w, 0.8, d)
  b.light(0xb0383a, 0, -17.1, 0, w * 0.6, 0.12, d * 0.6)
  for (const [x, z, pw, pd, yaw, roll, pitch, drop] of plates)
    b.box(0x2f3a45, x, -0.18 - drop, z, pw, 0.3, pd, yaw, roll, pitch)
  shards(b, breach)
  seamThrough(
    b,
    [
      [-r + 0.4, -14],
      [-r + 0.6, -9],
      [-r + 0.3, -4],
      [-r + 0.7, 0.1],
    ],
    -1.5,
    0.12,
  )
}
// The rails the heart of the halls runs on: two girders hung from the roof, lit underneath.
function track(m: Landscape, p: Prop, b: Brush) {
  const { w, h, d } = p,
    top = ceilingAt(m, p.p.x, p.p.z, h) - p.p.y
  for (const k of sides) {
    b.box(iron, 0, h, k * d * 0.5, w, 0.9, 0.7)
    b.light(0xff6a4a, 0, h - 0.48, k * d * 0.5, w - 1, 0.05, 0.2)
  }
  for (const x of [-0.45, -0.15, 0.15, 0.45]) {
    b.box(ink, x * w, h + 0.5, 0, 0.8, 0.5, d + 1)
    b.rod(ink, x * w, h + 0.7, 0, x * w, top, 0, 0.3)
  }
  for (const k of sides) b.box(steelBlue, k * (w / 2 + 0.4), h, 0, 0.8, 1.6, d + 1.4)
}
// A power cabinet. The low one is a battery bank, waist high: a plinth, the cells behind ribbed doors on both
// faces, a vented end, charge lamps along the top and a fat cable out to the floor. The long one is a switch
// cabinet on a kick plinth: a row of doors down each face, each with its handle, a louvre at its foot and a lamp
// (one or two of them dead), vented ends under a lit strip, and the seams of a hatch on its flat lid. Nothing
// stands on either lid, which is the top of the solid in map.ts.
function cabinet(b: Brush, p: Prop, lamp: number) {
  const { w, h, d, seed } = p,
    r = w * 0.5,
    f = d * 0.5,
    look = p.p.x * 0.31 + p.p.z * 0.17
  b.box(0x1d2a37, 0, 0.11, 0, w + 0.06, 0.22, d + 0.06)
  if (seed === 1) {
    // A low battery cabinet: waist high, its vents and a row of charge lamps along the top.
    b.box(ink, 0, h * 0.5, 0, w, h, d)
    b.box(steelBlue, 0, h + 0.04, 0, w + 0.1, 0.08, d + 0.1)
    for (const k of sides) {
      b.box(0x1a2633, 0, h * 0.45, k * (d / 2 + 0.01), w - 0.4, h * 0.6, 0.02)
      // The cells' doors: ribbed plates with a latch each.
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * (w - 0.5) * 0.25
        b.box(0x22313f, x, h * 0.45, k * (f + 0.03), (w - 0.5) * 0.23, h * 0.56, 0.03)
        for (const y of [0.3, 0.45, 0.6]) b.box(0x2c3d4c, x, h * y, k * (f + 0.05), (w - 0.5) * 0.19, 0.03, 0.02)
        b.box(steelBlue, x + (w - 0.5) * 0.09, h * 0.45, k * (f + 0.06), 0.05, 0.16, 0.03)
      }
      for (const x of [-0.3, -0.1, 0.1, 0.3])
        b.light(x > 0.15 ? 0xffb94c : 0x6fd3b8, x * w, h - 0.14, k * (d / 2 + 0.02), 0.18, 0.05, 0.02)
      // The ends: a vent, and a handle to pull the bank out by.
      b.box(0x141e29, k * (r + 0.01), h * 0.5, 0, 0.02, h * 0.5, d * 0.6)
      for (let i = 0; i < 4; i++) b.box(0x2c3d4c, k * (r + 0.03), h * (0.32 + i * 0.12), 0, 0.03, 0.03, d * 0.56)
      b.box(steelBlue, k * (r + 0.07), h * 0.82, 0, 0.05, 0.05, d * 0.4)
    }
    // The feed: a fat cable from one end down to the floor.
    b.wire(black, new V(r - 0.2, h * 0.3, f * 0.5), new V(r + 1.1, 0.07, f * 0.8), 0.15, 0.16, 4)
    return
  }
  b.box(ink, 0, h * 0.46, 0, w, h, d)
  b.box(steelBlue, 0, h * 0.96, 0, w * 1.02, 0.33, d * 1.06)
  // The hatch in the lid, flush with it.
  b.box(0x2f4250, 0, h * 0.96 + 0.17, 0, w * 0.5, 0.01, d * 0.6)
  b.box(steelBlue, 0, h * 0.96 + 0.172, 0, w * 0.48, 0.01, d * 0.56)
  for (const k of sides) {
    b.box(steelBlue, k * r * 0.86, h * 0.5, 0, 0.33, h, d * 1.11)
    b.light(lamp, k * r * 0.64, h * 0.72, 0, w * 0.23, 0.089, d * 1.02)
    // The end: a louvred vent and the conduit into it.
    b.box(0x0f1a25, k * (r + 0.01), h * 0.42, 0, 0.04, h * 0.42, d * 0.56)
    for (let i = 0; i < 5; i++)
      b.box(0x2c3d4c, k * (r + 0.05), h * (0.25 + i * 0.08), 0, 0.06, 0.05, d * 0.52, 0, k * 0.4)
    b.rod(black, k * (r + 0.12), 0.05, -f * 0.6, k * (r + 0.12), h * 0.78, -f * 0.6, 0.22)
    b.box(iron, k * (r + 0.1), h * 0.8, -f * 0.6, 0.3, 0.3, 0.4)
  }
  // Doors down both faces, between the end posts: each a proud panel with a handle, a louvre and a lamp.
  const n = Math.max(2, Math.round((w * 0.72) / 1.5)),
    span = w * 0.72,
    dw = span / n
  for (const z of sides)
    for (let i = 0; i < n; i++) {
      const x = -span / 2 + (i + 0.5) * dw
      b.box(0x1b2836, x, h * 0.39, z * (f + 0.03), dw * 0.9, h * 0.58, 0.05)
      b.box(steelBlue, x + dw * 0.34, h * 0.45, z * (f + 0.07), 0.06, 0.32, 0.05)
      for (let j = 0; j < 3; j++) b.box(0x0d1620, x, h * (0.15 + j * 0.045), z * (f + 0.065), dw * 0.6, 0.025, 0.02)
      const dead = hash(look + i, z) < 0.15
      if (dead) b.box(0x2b3a44, x - dw * 0.3, h * 0.6, z * (f + 0.065), 0.09, 0.09, 0.02)
      else b.light(i % 3 ? 0x6fd3b8 : lamp, x - dw * 0.3, h * 0.6, z * (f + 0.065), 0.09, 0.09, 0.02)
    }
}
const columnGrowth: Shard[] = [
  [-1.4, 0.7, 0.6, 1.0, 2.4, 0.8, 0.5, -0.35, -0.2],
  [0.9, 0.9, -1.2, 1.2, 3.0, 0.9, 1.8, 0.3, 0.25],
  [1.3, 0.6, 1.0, 0.8, 1.9, 0.7, 2.6, 0.4, -0.3],
  [-0.6, 1.4, -1.4, 0.9, 2.6, 0.7, 1.1, -0.3, 0.3],
]
// A structural column: a ribbed shaft on a bolted footing, three collars with a lit ring under each, steel
// cheeks either side, and a cable riser clamped up its back to the middle collar.
function column(b: Brush, p: Prop, lamp: number) {
  const { w, h, d } = p,
    r = w * 0.5
  b.part('cylinder', iron, 0, h * 0.5, 0, w, h, d)
  for (const k of sides) b.box(steelBlue, k * r * 0.89, h * 0.47, 0, w * 0.32, h * 0.91, d * 0.67)
  // Ribs round the shaft, between the cheeks.
  for (const a of [PI / 3, (2 * PI) / 3, (4 * PI) / 3, (5 * PI) / 3])
    b.box(0x1b2836, Math.cos(a) * r * 0.97, h * 0.47, Math.sin(a) * r * 0.97, w * 0.08, h * 0.88, w * 0.12, a - PI / 2)
  // The footing: a wider drum and a ring of bolts.
  b.part('cylinder', 0x1a2633, 0, 0.22, 0, w * 1.42, 0.44, d * 1.42)
  b.part('cylinder', steelBlue, 0, 0.46, 0, w * 1.3, 0.06, d * 1.3)
  for (let i = 0; i < 8; i++) {
    const a = (i * PI) / 4 + PI / 8
    b.part('cylinder', steelBlue, Math.cos(a) * r * 1.22, 0.5, Math.sin(a) * r * 1.22, w * 0.06, 0.1, w * 0.06)
  }
  for (const u of [0.14, 0.69, 0.92]) {
    b.part('cylinder', ink, 0, h * u, 0, w * 1.24, 1.13, d * 1.24)
    b.part('cylinder', lamp, 0, h * u + 0.58, 0, w * 1.19, 0.114, d * 1.19, 0, 0, 0, true)
    b.part('cylinder', steelBlue, 0, h * u - 0.58, 0, w * 1.28, 0.08, d * 1.28)
  }
  // The riser up the back, clamped every few metres.
  const rx = -r * 0.2,
    rz = -r * 1.06
  b.rod(black, rx, 0.44, rz, rx, h * 0.69 - 0.6, rz, w * 0.1)
  b.rod(0x253543, rx + w * 0.12, 0.44, rz + 0.02, rx + w * 0.12, h * 0.69 - 0.6, rz + 0.02, w * 0.06)
  for (let y = 1.6; y < h * 0.69 - 1; y += 2.4) b.box(steelBlue, rx + w * 0.05, y, rz + 0.01, w * 0.3, 0.16, w * 0.12)
  if (p.seed === 1) {
    shards(b, columnGrowth)
    seamThrough(
      b,
      [
        [r * 0.9, 0.3],
        [r * 0.95, 2.6],
        [r * 0.85, 5.1],
        [r * 0.95, 7.4],
      ],
      0.3,
      0.1,
    )
  }
}

// A run of shelving, deep and five metres high, with what the line has made boxed on it. `look` picks what is stored:
// crates, drums, casings under wrap, bundled limbs, or shelves half cleared.
const goods = [0x6a4a3c, 0x4a5a56, 0x7a6a4a, 0x55424f, 0x3d4a58]
function stack(b: Brush, p: Prop, lamp: number, coarse: boolean) {
  const { w, h, d, seed: look } = p,
    r = w / 2,
    f = d / 2,
    bays = max(1, Math.round(w / 2.6)),
    bay = w / bays
  // The core keeps light and eyes from passing through; everything else is hung on it.
  b.box(black, 0, h * 0.49, 0, w - 0.36, h * 0.96, d - 1.1)
  b.box(steelBlue, 0, 0.13, 0, w, 0.26, d)
  b.box(steelBlue, 0, h - 0.09, 0, w, 0.18, d)
  for (const y of [1.72, 3.3]) b.box(0x2b3a48, 0, y, 0, w - 0.04, 0.13, d - 0.04)
  // A worn hazard edge along the foot, and one lamp strip at knee height so an aisle can be read in the dark.
  for (const k of sides) {
    b.box(0x8a6a2c, 0, 0.29, k * (f - 0.05), w - 0.1, 0.07, 0.12)
    b.light(look === 3 ? red : lamp, 0, 1.6, k * (f - 0.03), w * 0.62, 0.05, 0.05)
  }
  for (let i = 0; i <= bays; i++)
    for (const k of sides)
      b.box(i % bays ? 0x33475a : steelBlue, -r + 0.08 + ((w - 0.16) * i) / bays, h / 2, k * (f - 0.08), 0.16, h, 0.16)
  if (coarse) return
  for (const k of sides) {
    // the closed ends: a brace across each
    b.rod(steelBlue, k * (r - 0.03), 0.4, -f + 0.2, k * (r - 0.03), h - 0.4, f - 0.2, 0.09)
    b.rod(steelBlue, k * (r - 0.03), 0.4, f - 0.2, k * (r - 0.03), h - 0.4, -f + 0.2, 0.09)
    for (let i = 0; i < bays; i++)
      for (let j = 0; j < 3; j++) {
        const n = hash(look * 7.1 + i * 3.3 + j, k * 1.7 + p.p.x * 0.31 + p.p.z * 0.17),
          x = -r + bay * (i + 0.5) + (n - 0.5) * 0.4,
          y = [0.28, 1.79, 3.37][j],
          z = k * (f - 0.42),
          c = goods[Math.floor(n * 97) % goods.length]
        if (n < (look === 4 ? 0.5 : 0.16)) continue
        const kind = Math.floor(n * 41) % 4
        if (kind === 0) for (const q of sides) b.part('cylinder', c, x + q * 0.46, y + 0.56, z, 0.78, 1.1, 0.66)
        else if (kind === 1) {
          b.box(c, x, y + 0.46, z, bay * 0.7, 0.92, 0.64, (n - 0.5) * 0.12)
          b.box(iron, x, y + 0.46, z + k * 0.33, bay * 0.5, 0.1, 0.03)
        } else if (kind === 2) {
          b.part('orb', 0x59636b, x - 0.3, y + 0.5, z, 0.84, 0.94, 0.62)
          b.part('orb', 0x59636b, x + 0.52, y + 0.42, z, 0.72, 0.8, 0.56)
          b.box(0x1b2836, x - 0.3, y + 0.62, z + k * 0.27, 0.42, 0.12, 0.1)
        } else {
          for (let q = 0; q < 3; q++)
            b.rod(
              q % 2 ? 0x6b5a4a : steelBlue,
              x - bay * 0.36,
              y + 0.16 + q * 0.26,
              z,
              x + bay * 0.34,
              y + 0.18 + q * 0.26,
              z + 0.05 * q,
              0.23,
            )
        }
      }
  }
}
// The lifting grid: bars hung on hooks from the gantries, a lamp at some of the crossings. Drones fit between them.
function net(b: Brush, p: Prop, lamp: number, coarse: boolean) {
  const { w, h, d } = p
  for (let x = -w / 2 + 2, i = 0; x < w / 2; x += 4, i++) {
    b.box(i % 4 ? 0x2a3846 : steelBlue, x, h + 0.1, 0, 0.13, 0.2, d)
    if (i % 4 === 2) for (let z = -d / 2 + 9; z < d / 2; z += 16) b.rod(ink, x, h, z, x, h + 22, z, 0.07)
  }
  for (let z = -d / 2 + 1, j = 0; z < d / 2; z += 4, j++) {
    b.box(j % 4 ? 0x2a3846 : steelBlue, 0, h + 0.18, z, w, 0.12, 0.11)
    if (coarse || j % 3 !== 1) continue
    for (let x = -w / 2 + 6 + (j % 2) * 8; x < w / 2; x += 16) {
      b.box(ink, x, h - 0.1, z, 0.5, 0.22, 0.5)
      b.light(hash(x, z) < 0.2 ? red : lamp, x, h - 0.24, z, 0.36, 0.08, 0.36)
    }
  }
}

export function interior(m: Landscape, p: Prop, b: Brush, shell: Brush, coarse: boolean) {
  const a = m.area
  // The mothership lays out its own decks and banks (ship.ts, shipHull.ts); only these are drawn here for it.
  if (a >= 5) return ship(m, p, b, shell, coarse)
  const { kind, w, h, d, seed } = p,
    f = d * 0.5,
    lamp = glow[a]
  b.place(p.p, p.yaw)
  switch (kind) {
    case 'deck':
      deck(m, p, b, shell, a, coarse)
      break
    case 'bulkhead':
      bulkhead(b, p, a, coarse)
      break
    case 'cable':
      b.box(0x13202c, 0, 0.013, 0, w, 0.023, d)
      for (const k of sides) b.box(0x697982, k * 0.47, 0.037, 0, 0.056, 0.039, d)
      b.light(0x87daca, 0, 0.047, 0, 0.093, 0.023, d)
      for (let z = -f + 1; z < f; z += 3.5) {
        b.box(iron, 0, 0.057, z, 1.17, 0.059, 0.18)
        b.light(lamp, 0, 0.093, z, 0.51, 0.016, 0.17)
      }
      break
    case 'rack':
      if (seed === TOPPLED) {
        // Pushed over onto its back, fronts to the roof.
        const s = Math.sin(p.yaw),
          c = Math.cos(p.yaw)
        b.place(hang.set(p.p.x - s * 2.125, p.p.y + 0.9, p.p.z + c * 2.125), p.yaw, -PI / 2, 0.06)
        rack(b, RACKS.d, 0.15, coarse)
        break
      }
      rack(b, seed, 0, coarse)
      if (seed === RACKS.c && !coarse) {
        // A riser from its roof to the cable tray overhead.
        const top = ceilingAt(m, p.p.x, p.p.z, 14) - p.p.y
        b.wire(black, new V(-0.8, 4.31, 0.31), new V(0.71, 8.19, 0.13), 1.68, 0.09, 6)
        b.box(iron, 0, 8.37, 0, 2.61, 0.45, 1.43)
        b.box(black, 0.44, (8.6 + top) / 2, 0, 0.16, top - 8.6, 0.29)
      }
      break
    case 'cabinet':
      cabinet(b, p, lamp)
      break
    case 'column':
      column(b, p, lamp)
      break
    case 'stack':
      stack(b, p, lamp, coarse)
      break
    case 'net':
      net(b, p, lamp, coarse)
      break
    case 'vein':
      vein(b, p)
      break
    case 'tubes': {
      const top = ceilingAt(m, p.p.x, p.p.z, h) - p.p.y
      for (const k of sides) {
        b.rod(k < 0 ? 0x526a78 : 0x394556, k * 0.58, h, -f, k * 0.58, h, f, 1.13)
        b.rod(k < 0 ? 0x25495b : 0x9f5550, k * 1.46, h - 0.29, -f, k * 1.46, h - 0.29, f, 0.34)
      }
      for (let j = -f; j < f; j += 5.73) {
        b.box(iron, 0, h, j, 3.46, 1.68, 0.48)
        b.light(lamp, 0, h - 0.88, j, 2.52, 0.14, 0.36)
        b.box(black, 0, (h + top) / 2, j, 0.37, top - h, 0.41)
      }
      break
    }
    case 'truss': {
      const r = w * 0.5
      b.box(ink, 0, h - 1, 0, w, 1.89, d)
      b.box(steelBlue, 0, h - 2.11, 0, w, 0.43, d * 1.24)
      // The same bays fail as pools.ts leaves dark on the floor.
      for (let j = -r + 3, n = 0; j < r; j += 6, n++) {
        b.box(shade[a], j, h - 2.44, 0, 4.94, 0.37, d * 0.91)
        if (hash(seed * 1.7, n) < 0.16) b.box(0x2b3a44, j, h - 2.67, 0, 4.61, 0.24, d * 0.58)
        else b.light(lamp, j, h - 2.67, 0, 4.61, 0.24, d * 0.58)
        if (j + 4.59 < r) b.wire(ink, new V(j, h - 2.32, f), new V(j + 4.7, h - 2.32, f), 1.67, 0.19, 5)
      }
      break
    }
    case 'slab':
      slab(m, p, b, coarse)
      break
    case 'gouge':
      gouge(b, p)
      break
    case 'rail':
      track(m, p, b)
      break
  }
}

// The mothership's decks and racks, as they have always been drawn.
function ship(m: Landscape, p: Prop, b: Brush, shell: Brush, coarse: boolean) {
  const { kind, w, h, d, seed } = p
  b.place(p.p, p.yaw)
  if (kind === 'deck') {
    shell.place(p.p, p.yaw)
    b.box(shade[5], 0, -0.72, 0, w, 1.44, d)
    shell.box(0x11172b, 0, h + 0.45, 0, w, 0.94, d)
    for (const l of fixtures(m).get(p) ?? []) pendant(shell, l.x, l.y, l.z, h, l.state, coarse)
  } else if (kind === 'rack') {
    rack(b, seed, 0, coarse)
    if (seed % 4 === 0 && !coarse) {
      b.wire(black, new V(-0.8, 4.31, 0.31), new V(0.71, 8.19, 0.13), 1.68, 0.09, 6)
      b.box(iron, 0, 8.37, 0, 2.61, 0.45, 1.43)
      b.box(black, 0.44, 13.22, 0, 0.16, 9.81, 0.29)
    }
  } else if (kind === 'cable') {
    const f = d * 0.5
    b.box(0x13202c, 0, 0.013, 0, w, 0.023, d)
    for (const k of sides) b.box(0x697982, k * 0.47, 0.037, 0, 0.056, 0.039, d)
    b.light(0xf4d399, 0, 0.047, 0, 0.093, 0.023, d)
    for (let z = -f + 1; z < f; z += 3.5) {
      b.box(iron, 0, 0.057, z, 1.17, 0.059, 0.18)
      b.light(glow[5], 0, 0.093, z, 0.51, 0.016, 0.17)
    }
  }
}
