import { Area } from '../game/ids'
import type { Landscape, Prop } from '../ui/map'
import { Brush, blend, iron, rust, sides } from '../render/paint'
import { PI, V, max, min, seeded } from '../game/math'

// The belongings of the last households on the harbour road.
const wood = 0x614239,
  board = 0x89705a
const stones = [0x585959, 0x72726a, 0x66635d, 0x7f786d, 0x858777, 0x45494c, 0x525858]
const leaves = [0x2f4a2e, 0x3d5f33, 0x55763a, 0x6b8a43, 0x2a3f2b]
const cloth = [0x7d4b4b, 0x4b6a7d, 0xb7a77a, 0x6b7a5a, 0x8c6a4a]

// Draw in a spot's own axes, at the house's origin: x along, z out.
export function spot(b: Brush, p: Prop, x: number, y: number, z: number, yaw: number, draw: () => void) {
  b.place(p.p, p.yaw).translate(x, y, z, yaw)
  draw()
  b.place(p.p, p.yaw)
}
// Ivy flat to a face, climbing from its foot.
export function ivy(b: Brush, rnd: () => number, x: number, height: number, spread: number) {
  let px = x
  for (let y = 0.1; y < height; y += 0.26) {
    px += (rnd() - 0.5) * 0.3
    px = min(x + spread, max(x - spread, px))
    b.rod(0x3a3128, px, y, 0.04, px + (rnd() - 0.5) * 0.15, y + 0.3, 0.04, 0.04)
    const n = 4 + Math.floor(rnd() * 3),
      fade = 1 - (y / height) * 0.55
    for (let i = 0; i < n; i++) {
      const s = (0.2 + rnd() * 0.16) * fade
      b.part(
        'ico',
        leaves[Math.floor(rnd() * 5)],
        px + (rnd() - 0.5) * 0.7 * fade,
        y + (rnd() - 0.5) * 0.4,
        0.05,
        s * 1.1,
        s * 1.25,
        0.035,
        rnd() * PI,
        (rnd() - 0.5) * 1.6,
      )
    }
  }
}

function woodpile(b: Brush, rnd: () => number) {
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 6 - row; i++) {
      const c = blend(wood, 0x8a7358, rnd() * 0.55)
      b.part(
        'cylinder',
        c,
        0,
        0.12 + row * 0.2,
        (i - (5 - row) / 2) * 0.23 + (rnd() - 0.5) * 0.02,
        0.2 + rnd() * 0.04,
        1.4 + rnd() * 0.15,
        0.2,
        0,
        0,
        PI / 2,
      )
    }
  // A tarpaulin pulled over one end and weighted with a stone.
  b.box(0x4b5a63, 0.35, 0.74, 0, 0.95, 0.05, 1.5, 0, 0.12)
  b.part('oct', stones[2], 0.35, 0.82, 0.2, 0.3, 0.2, 0.26, 0.5)
}
function barrel(b: Brush) {
  const roll = 0,
    y = 0.5
  b.part('cylinder', 0x6b4a36, 0, y, 0, 0.78, 1, 0.78, 0, roll)
  for (const h of [-0.3, 0.3]) {
    const dy = h,
      dx = 0
    b.part('cylinder', iron, dx, y + dy, 0, 0.82, 0.07, 0.82, 0, roll)
  }
  b.part('cylinder', 0x2a2122, 0, y + 0.5, 0, 0.62, 0.02, 0.62, 0, roll)
}
function chair(b: Brush) {
  const roll = 0
  b.box(wood, 0, 0.45, 0, 0.5, 0.05, 0.5, 0, roll)
  for (const x of sides) for (const z of sides) b.rod(wood, x * 0.2, 0.45, z * 0.2, x * 0.22, 0, z * 0.22, 0.05)
  for (const x of sides) b.rod(wood, x * 0.2, 0.45, -0.2, x * 0.2, 1.0, -0.22, 0.05)
  b.box(board, 0, 0.85, -0.22, 0.45, 0.09, 0.04)
  b.box(board, 0, 0.7, -0.22, 0.45, 0.08, 0.04)
}
function crates(b: Brush) {
  b.box(blend(board, 0x4a3a30, 0.25), 0, 0.3, 0, 0.75, 0.6, 0.6, 0.12)
  for (const y of [0.15, 0.45]) b.box(0x3a2c27, 0, y, 0.01, 0.77, 0.06, 0.62, 0.12)
  b.box(blend(board, 0x4a3a30, 0.1), 0.08, 0.86, 0.02, 0.7, 0.55, 0.55, 0.5)
  b.box(board, 0.65, 0.05, 0.6, 0.6, 0.06, 0.45, 0.7, 0.04, 0.02)
}
function sacks(b: Brush, rnd: () => number) {
  for (let i = 0; i < 3; i++) {
    const x = (i % 2) * 0.55 - 0.2 + (rnd() - 0.5) * 0.1,
      y = i === 2 ? 0.55 : 0.2
    b.part('orb', blend(0xb8a785, 0x8a7a5a, rnd() * 0.5), x, y, i * 0.1, 0.62, 0.46, 0.46, rnd() * 3)
    b.part('cone', 0x7a6a4a, x, y + 0.26, i * 0.1, 0.16, 0.14, 0.16)
  }
}
function boots(b: Brush) {
  for (const s of sides) {
    b.part('box', 0x3a2c27, s * 0.12, 0.09, 0, 0.14, 0.18, 0.3, s * 0.15)
    b.part('box', 0x2a2022, s * 0.12, 0.03, 0.02, 0.16, 0.06, 0.34, s * 0.15)
    b.part('box', 0x3a2c27, s * 0.12, 0.22, -0.07, 0.12, 0.2, 0.14, s * 0.15)
  }
}
function barrow(b: Brush) {
  // Tipped up on its nose, handles in the air.
  b.part('box', rust, 0, 0.35, 0.3, 0.8, 0.5, 0.7, 0, 0, -0.9)
  b.part('ring', iron, 0, 0.3, 0.8, 0.5, 0.5, 0.5, 0, 0, PI / 2)
  for (const s of sides) b.rod(wood, s * 0.35, 0.7, -0.2, s * 0.3, 0.2, -1.2, 0.07)
}
function line(b: Brush, rnd: () => number, len: number) {
  for (const s of sides) b.rod(wood, s * len, 0, 0, s * len, 2.3, 0, 0.1)
  b.wire(0x2c2a2e, new V(-len, 2.25, 0), new V(len, 2.25, 0), 0.3, 0.025, 6)
  for (let i = 0; i < 4; i++) {
    const x = -len + ((i + 0.6) * 2 * len) / 4.4,
      sag = 0.3 * 4 * ((x + len) / (2 * len)) * (1 - (x + len) / (2 * len))
    b.box(
      cloth[Math.floor(rnd() * 5)],
      x,
      2.2 - sag - 0.3,
      0.01,
      0.5 + rnd() * 0.25,
      0.55 + rnd() * 0.3,
      0.025,
      0,
      (rnd() - 0.5) * 0.15,
    )
  }
}

// Each entry belongs to a particular house and faces a particular window,
// door or strip of lane. Local +Z is out of the front door. Coordinates are
// on the ground, independent of the height of the building's floor.
type Belonging = 'logs' | 'barrel' | 'chair' | 'crates' | 'sacks' | 'boots' | 'barrow' | 'linen'
type Yard = [kind: Belonging, x: number, z: number, turn: number][]
const yards: Record<number, Yard> = {
  0: [
    ['logs', -2.93, 4.44, 0.18],
    ['boots', 1.72, 3.87, -0.26],
    ['chair', 2.66, 4.17, 0.54],
  ],
  1: [
    ['barrel', -2.94, 3.98, 0],
    ['barrel', -3.8, 4.31, 0],
    ['crates', 2.61, 4.24, 0.04],
  ],
  2: [['sacks', -2.53, 3.81, 0.27]],
  3: [
    ['linen', -0.14, -5.36, 0.02],
    ['chair', 3.35, 4.33, 0.22],
    ['logs', -3.65, 4.69, 0.04],
  ],
  4: [['barrel', -3.2, 3.71, 0.2]],
  5: [
    ['barrow', -3.46, 4.76, 0.28],
    ['sacks', 2.49, 4.07, -0.18],
  ],
  6: [['crates', -3.86, 4.42, 0.1]],
}

export function surround(m: Landscape, b: Brush, p: Prop, near: boolean, ruin: boolean) {
  if (!near) return
  const rnd = seeded(p.seed * 389 + 17),
    r = p.w * 0.5,
    f = p.d * 0.5
  const side = ruin ? -1 : 1
  spot(b, p, side * r, 0, f - 0.8, (-side * PI) / 2, () => ivy(b, rnd, 0, p.h * 0.68, 0.45))
  if (ruin) spot(b, p, r - 0.78, 0, f, 0, () => ivy(b, rnd, 0, p.h * 0.89, 0.42))
  if (m.area !== Area.Village) return
  for (const [kind, x, z, yaw] of yards[p.seed] ?? []) {
    const at = b.world(x, 0, z)
    spot(b, p, x, m.ground(at.x, at.z) - p.p.y, z, yaw, () => {
      switch (kind) {
        case 'logs':
          return woodpile(b, rnd)
        case 'barrel':
          return barrel(b)
        case 'chair':
          return chair(b)
        case 'crates':
          return crates(b)
        case 'sacks':
          return sacks(b, rnd)
        case 'boots':
          return boots(b)
        case 'barrow':
          return barrow(b)
        case 'linen':
          return line(b, rnd, 2.1)
      }
    })
  }
}
