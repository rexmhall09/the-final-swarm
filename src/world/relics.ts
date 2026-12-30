import { type Landscape, type Prop } from '../ui/map'
import { bridge, pier } from './causeway'
import { gateway, roundhouse as hut, tread } from './huts'
import { mastFoot, wreck as crash } from './wrecks'
import { Brush, blend, ink, iron, mint, rust, sides, steel } from '../render/paint'
import { PI, V, min, seeded } from '../game/math'

const paint = 0x9c4e3f,
  cable = 0x221e2a,
  granite = 0x5d5f61
function fallingMast(b: Brush, p: Prop, near: boolean) {
  const f = p.d * 0.5
  for (const k of sides) {
    for (const a of sides) {
      b.rod(steel, k * 0.93, 0.78 + a * 0.97, -f, k * 0.58, 1.37 + a * 0.57, f, 0.22)
      for (let z = -f; z < f - 2; z += 3.4) {
        const t = 1 - ((z + f) / (2 * f)) * 0.35
        b.rod(rust, k * t, 0.99 - a * t, z, k * t, 0.99 + a * t, min(z + 3.4, f), 0.102)
        b.rod(iron, -k * t, 0.99 + a * t, z, k * t, 0.99 + a * t, min(z + 3.4, f), 0.1)
      }
    }
  }
  b.rod(ink, 0, 0.94, -f, 0, 1.21, f, 0.52)
  b.box(iron, 0, 1.24, -f + 3.33, 3.52, 2.44, 4.6, 0, 0, -0.14)
  for (let j = 0; j < 5; j++) b.box(j === 4 ? steel : paint, 0, 1.34, -f + 1.4 + j * 0.63, 3.83, 2.73, 0.29)
  for (const k of sides) {
    b.box(steel, k * 2.73, 1.23, f - 3, 0.28, 4.7, 1.21, 0, k * 0.47)
    b.rod(ink, k * 2.73, 1.44, f - 3, 0, 1.32, f - 2.79, 0.32)
    b.wire(cable, new V(k * 2.73, 2, f - 3), new V(k * 0.89, 1.46, -f + 4), 1.4, 0.1, 10)
    b.rod(steel, 0, 1.43, f - 1.4, k * 3.83, 2.21, f - 0.52, 0.19)
    b.part('ring', paint, k * 2.31, 1.92, f - 3.5, 3.48, 3.43, 1.4, 0, 0, 0.58)
  }
  b.rod(iron, 0, 1.61, f - 0.17, 0, 2.43, f + 3, 0.17)
  b.part('oct', 0xff774e, 0, 2.43, f + 3, 0.25, 0.31, 0.26, 0, 0, 0, true)
  if (!near) return
  const rnd = seeded(p.seed * 23 + 7)
  // The sheared foot: each leg torn off short and bent where it let go of the footing.
  for (const k of sides)
    for (const a of sides) {
      const y = 0.78 + a * 0.97
      b.rod(steel, k * 0.93, y, -f, k * (1.05 + rnd() * 0.2), y + a * (0.1 + rnd() * 0.2), -f - 0.4 - rnd() * 0.3, 0.16)
    }
  // Panel antennas still bolted either side, a third torn off into the grass, and insulators hanging from the arms.
  const z0 = f - 7,
    x0 = 0.93 - 0.35 * ((z0 + f) / (2 * f)) + 0.3
  for (const k of sides) {
    b.box(0x9aa0a2, k * x0, 1.0, z0, 0.14, 0.62, 1.9)
    b.box(ink, k * (x0 - 0.12), 1.0, z0, 0.1, 0.12, 1.4)
    b.box(blend(0x9aa0a2, rust, 0.5), k * (x0 + 0.075), 1.0, z0 + 0.6, 0.02, 0.4, 0.5)
    for (let i = 0; i < 3; i++) b.part('cylinder', 0xd8d2c0, k * 3.83, 2.1 - i * 0.1, f - 0.52, 0.3, 0.07, 0.3)
  }
  b.box(0x9aa0a2, 2.4, 0.07, z0 + 2.2, 0.62, 0.14, 1.9, 0.5, 0.06)
  b.wire(cable, new V(0.9, 1.0, z0 + 0.6), new V(2.4, 0.1, z0 + 1.6), 0.2, 0.06, 4)
  // Rust blooming on the cabinet's roof, and moss where the lower legs lie in the turf.
  b.part('ico', blend(rust, 0x5e3a30, 0.4), 0.4, 2.69, -f + 4.8, 1.6, 0.06, 1.2, 0, 0, -0.14)
  for (let i = 0; i < 6; i++) {
    const z = -f + 1 + rnd() * f * 0.9,
      k = i % 2 ? 1 : -1
    b.part('ico', blend(0x56653a, 0x6e794e, rnd()), k * 0.95, 0.06, z, 0.5, 0.22, 0.9 + rnd(), rnd())
  }
}
// The dock at the island's end: a back wall, two great blocks either side of the gate under a lintel that carries
// the wheel, a lit tower on the front of each block and a pipe out of each side to the ground. The blocks are cut
// into plates with their seams and rivets, stained where the rain runs off the lamps and dark along their foot; the
// lintel has a cornice, a riveted string course and louvred vents beside the wheel; the pipes are flanged, collared
// where they leave the block and stand on footings. Its outline is unchanged.
function dock(m: Landscape, b: Brush, p: Prop) {
  const { w, d } = p,
    f = d * 0.5,
    seam = 0x1a2530,
    stain = 0x3a3330
  const ground = (x: number, z: number) => {
    const q = b.world(x, 0, z)
    return m.ground(q.x, q.z) - p.p.y
  }
  b.box(ink, 0, 6, -10, w, 26, 3)
  b.box(iron, 0, 14, 0, w, 9, d)
  // The lintel's cornice, its string course and rivets, and vents either side of the wheel.
  b.box(steel, 0, 18.75, 0, w * 1.02, 0.7, d * 1.04)
  b.box(ink, 0, 18.3, 0, w * 1.01, 0.25, d * 1.02)
  b.box(steel, 0, 13.75, f + 0.08, w, 0.45, 0.2)
  for (let x = -w / 2 + 1; x < w / 2; x += 1.6) b.box(iron, x, 13.75, f + 0.2, 0.18, 0.18, 0.08)
  for (const k of sides) {
    b.box(ink, k * 7.9, 16.1, f + 0.04, 2.6, 2.8, 0.1)
    for (let i = 0; i < 4; i++) b.box(steel, k * 7.9, 15.1 + i * 0.66, f + 0.12, 2.4, 0.12, 0.22, 0, 0, -0.5)
  }
  for (const k of sides) {
    b.box(steel, k * 16, 5, 0, 18, 17, d)
    // Plates: seams across and down the front and the outer face, a rivet at each crossing.
    for (let i = 1; i < 4; i++) {
      const y = -3.5 + (17 * i) / 4
      b.box(seam, k * 16, y, f + 0.03, 18, 0.14, 0.08)
      b.box(seam, k * 25.03, y, 0, 0.08, 0.14, d)
    }
    for (const x of [10.6, 21.4]) b.box(seam, k * x, 5, f + 0.03, 0.14, 17, 0.08)
    for (const z of [-f / 3, f / 3]) b.box(seam, k * 25.03, 5, z, 0.08, 17, 0.14)
    for (let i = 1; i < 4; i++)
      for (const x of [10.6, 21.4]) b.box(iron, k * x, -3.5 + (17 * i) / 4, f + 0.08, 0.3, 0.3, 0.1)
    // Damp along the foot, and a footing where the block meets the ground.
    b.box(blend(steel, 0x34402f, 0.55), k * 16, -2.2, 0, 18.08, 2.6, d * 1.005)
    b.box(granite, k * 16, min(-3, ground(k * 16, f) - 1) + 1, 0, 18.8, 2.6, d * 1.06)
    // The lit tower on the block's front, ribbed at its edges, the rain's stains under its lamps.
    b.box(ink, k * 14, 9, 9, 7.4, 28, 4.91, 0, -k * 0.11)
    for (const dx of [-3.1, 3.1]) b.box(iron, k * 14 + dx, 9, 11.5, 0.5, 27.6, 0.3, 0, -k * 0.11)
    b.box(iron, k * 9.44, 8, 11, 2.19, 19, 3.94)
    for (let j = 0; j < 6; j++) {
      b.light(0x7aa2a2, k * 13.7 + k * 0.11 * (3 + j * 2.8 - 9), 3 + j * 2.8, 11.54, 4.83, 0.16, 0.22)
      if ((j + (k > 0 ? 1 : 0)) % 3 === 0)
        b.box(stain, k * 13.7 + k * 0.11 * (2 + j * 2.8 - 9), 2 + j * 2.8, 11.47, 0.5, 1.9, 0.05, 0, -k * 0.11)
    }
    // The pipe out to the ground: flanged along its length, collared at the block, a footing under its foot.
    const top = new V(k * 16, 18, 8),
      foot = new V(k * 34, 0, 16)
    b.rod(rust, top.x, top.y, top.z, foot.x, foot.y, foot.z, 2.84)
    for (const t of [0.12, 0.4, 0.68, 0.94]) {
      const a = top.clone().lerp(foot, t),
        c = top.clone().lerp(foot, t + 0.015)
      b.rod(0x7e4637, a.x, a.y, a.z, c.x, c.y, c.z, 3.3)
    }
    const gy = ground(foot.x, foot.z)
    b.box(granite, foot.x, (gy - 1 + foot.y + 1.2) / 2, foot.z, 4.2, foot.y + 2.2 - gy, 4.2, 0.4 * k)
    b.box(blend(granite, 0x56653a, 0.4), foot.x, foot.y + 1.15, foot.z, 4.3, 0.12, 4.3, 0.4 * k)
    b.wire(cable, new V(k * 16, 22, 7), new V(k * 29, 1, 18), 6, 1.32)
  }
  b.part('ring', steel, 0, 15, 10.46, 11, 11, 9.9)
  b.part('cylinder', ink, 0, 15, 10.74, 8.53, 0.8, 8.53, 0, 0, PI / 2)
  for (let j = 0; j < 6; j++) b.box(granite, 0, 15, 11.37, 8.13, 0.47, 0.33, 0, (j * PI) / 6)
  b.part('cylinder', steel, 0, 15, 11.5, 1.6, 0.5, 1.6, 0, 0, PI / 2)
  b.part('cylinder', iron, 0, 15, 11.8, 0.8, 0.3, 0.8, 0, 0, PI / 2)
  b.light(mint, 0, 9.76, 8.79, 12, 0.16, 0.23)
}
export function relics(m: Landscape, p: Prop, b: Brush, near = true) {
  const { kind, w, d } = p
  b.place(p.p, p.yaw)
  switch (kind) {
    case 'dock':
      return dock(m, b, p)
    case 'hut':
      return hut(m, p, b, near)
    case 'mast':
      fallingMast(b, p, near)
      return mastFoot(b, p)
    case 'crash':
      return crash(m, p, b, near)
    case 'steps':
      return tread(b, p, m)
    case 'arch':
      return gateway(m, p, b, near)
    case 'bridge':
      return bridge(b, p)
    case 'pier':
      return pier(m, p, b)
  }
}
