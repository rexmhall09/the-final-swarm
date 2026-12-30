import { claw } from './cradle'
import type { Prop } from '../ui/map'
import { PI, TAU, V, abs, atan2, cos, hash, hypot, max, min, sin } from '../game/math'
import { type Brush, sides } from '../render/paint'
import {
  CEILING,
  CS,
  CX,
  EQUATOR,
  RIBS,
  SPAN,
  azure,
  brass,
  brassDark,
  dome,
  ember,
  flank,
  gold,
  goldHot,
  navy0,
  navy1,
  navy2,
  navy3,
  slate,
} from './shipPlan'

const centre = new V()
const inlay = 0xc79a45,
  frost = 0x8fa6cc,
  nest = 0x2b1b36,
  husk = 0x161c2c
const flip = PI,
  lie = PI / 2

// A rib is a chain of tapering bones with a ball at every joint. It is thickest at
// the shoulder and thins towards the keel and towards the talon.
function nave(b: Brush, shell: Brush, p: Prop, coarse: boolean) {
  for (const k of sides) {
    const z = k * 1.5
    let w = 6.4
    for (let i = 4; i + 1 < flank.length; i++) {
      const [x0, y0] = flank[i],
        [x1, y1] = flank[i + 1]
      b.rod(i > 9 ? navy0 : navy1, k * x0, y0, z, k * x1, y1, z, w, false, 'taper')
      b.part('orb', navy0, k * x0, y0, z, w * 1.1)
      if (i === 5 || i === 7 || i === 9) {
        // A lit band a quarter of the way up the bone.
        const dx = x1 - x0,
          dy = y1 - y0,
          n = hypot(dx, dy)
        b.rod(
          gold,
          k * (x0 + dx * 0.2),
          y0 + dy * 0.2,
          z,
          k * (x0 + dx * 0.2 + (dx / n) * 0.8),
          y0 + dy * 0.2 + (dy / n) * 0.8,
          z,
          w * 0.99,
          true,
        )
      }
      w *= 0.885
    }
    const [tx, ty] = flank[flank.length - 1]
    b.part('horn', navy0, k * tx, ty + 3.1, z, 5, 7, 10, (k * PI) / 2)
    w = 6.4
    for (let i = 4; i > 0; i--) {
      const [x0, y0] = flank[i],
        [x1, y1] = flank[i - 1]
      b.rod(navy0, k * x0, y0, z, k * x1, y1, z, w, false, 'taper')
      if (i < 4) b.part('orb', navy0, k * x0, y0, z, w * 1.08)
      w *= 0.8
    }
    // Three dark plates a bay close the vault. The flanks below them stay open.
    for (let i = 7; i < 10; i++) {
      const [x0, y0] = flank[i],
        [x1, y1] = flank[i + 1]
      const a = atan2(y1 - y0, x1 - x0),
        len = hypot(x1 - x0, y1 - y0)
      const x = (x0 + x1) / 2 - sin(a) * -2.4,
        y = (y0 + y1) / 2 + cos(a) * -2.4
      shell.box(
        i === 8 ? navy1 : navy0,
        k * x,
        y + 1.2,
        -SPAN / 2,
        len + 2.4,
        0.9,
        SPAN + 0.6,
        0,
        k > 0 ? a : PI - a,
      )
    }
    if (!coarse) b.part('orb', gold, k * 34.4, 9.6, z, 1.9, 1.9, 1.9, 0, 0, 0, true)
  }
}
function spine(b: Brush, p: Prop, coarse: boolean) {
  const { h, d } = p
  b.rod(navy1, 0, h, -d / 2, 0, h, d / 2, 5.2, false, 'hex')
  b.light(goldHot, 0, h - 2.7, 0, 1.2, 0.36, d * 0.8)
  b.part('orb', navy0, 0, h + 0.6, d / 2, 7.4, 6.6, 6)
  b.part('dome', gold, 0, h - 3.5, d / 2, 2.6, 1.5, 2.6, 0, flip, 0, true)
  if (coarse) return
  for (const k of sides) b.part('horn', navy0, k * 2.4, h + 3.2, 0, 3.2, 5.4, 7, (-k * PI) / 2)
}
// The ribcage's bones are drawn from the core outwards, so every one of them
// shares the same curve whatever its bearing.
function cage(b: Brush, shell: Brush, p: Prop) {
  centre.set(CX, 0, -CS)
  b.place(centre, p.yaw)
  const upper = [EQUATOR, 112, 99, 84, 67, 49, 31, 16]
  let w = 7.6
  for (let i = 0; i + 1 < upper.length; i++) {
    const r0 = upper[i],
      r1 = upper[i + 1],
      y0 = dome(r0),
      y1 = dome(r1)
    b.rod(navy1, 0, y0, r0, 0, y1, r1, w, false, 'taper')
    b.part('orb', navy0, 0, y0, r0, w * 1.1)
    if (i === 1 || i === 3) {
      const n = hypot(r1 - r0, y1 - y0),
        u = 0.22
      b.rod(
        gold,
        0,
        y0 + (y1 - y0) * u,
        r0 + (r1 - r0) * u,
        0,
        y0 + (y1 - y0) * u + ((y1 - y0) / n) * 0.9,
        r0 + (r1 - r0) * u + ((r1 - r0) / n) * 0.9,
        w * 0.99,
        true,
      )
    }
    w *= 0.87
  }
  b.part('horn', navy0, 0, dome(16) - 3.6, 15.4, 4.4, 8, 11, 0, 0, PI)
  const lower = [EQUATOR, 106, 84, 58, 32, 16]
  w = 7.6
  for (let i = 0; i + 1 < lower.length; i++) {
    b.rod(
      navy0,
      0,
      dome(lower[i], true),
      lower[i],
      0,
      dome(lower[i + 1], true),
      lower[i + 1],
      w,
      false,
      'taper',
    )
    if (i) b.part('orb', navy0, 0, dome(lower[i], true), lower[i], w * 1.08)
    w *= 0.82
  }
  b.part('orb', gold, 0, 9.4, EQUATOR - 3.6, 2.1, 2.1, 2.1, 0, 0, 0, true)
  if (!p.h) return
  // The vault closes only over the inner half of the dome.
  shell.place(centre, p.yaw + PI / RIBS)
  for (let i = 2; i + 1 < upper.length; i++) {
    const r0 = upper[i],
      r1 = upper[i + 1],
      y0 = dome(r0),
      y1 = dome(r1),
      mid = (r0 + r1) / 2
    shell.box(
      i % 2 ? navy0 : navy1,
      0,
      (y0 + y1) / 2 + 3.2,
      mid,
      2 * mid * Math.tan(PI / RIBS) + 1.6,
      0.9,
      hypot(r1 - r0, y1 - y0) + 2,
      0,
      0,
      atan2(y0 - y1, r1 - r0),
    )
  }
}
// A moon gate. The lit lip sits just inside the dark tube.
function gate(b: Brush, p: Prop) {
  const { w, h, d } = p,
    great = w > 40
  b.part('ring', navy1, 0, h, 0, w, w, great ? w * 0.72 : w * 0.8)
  b.part('ring', gold, 0, h, 0, w * 0.948, w * 0.948, w * 0.3, 0, 0, 0, true)
  if (great) return
  if (d) for (const k of sides) b.part('dome', navy0, k * (w * 0.355), 0.9, 0, 4.6, 1.8, d + 1.2)
}
function dock(b: Brush, p: Prop) {
  const { w, h, d } = p,
    r = w / 2,
    f = d / 2
  if (p.p.y > 1) {
    // The throat's roof: a dark lid on three arched beams, one lamp line down the middle.
    b.box(navy0, 0, 0.7, 0, w, 1.4, d)
    b.light(goldHot, 0, -0.06, 0, 0.5, 0.12, d * 0.86)
    for (let z = -f + 5; z < f; z += 10) b.part('half', navy1, 0, 0, z, 2.2, w, 2.6, PI / 2, 0, lie)
    return
  }
  b.box(navy2, 0, h / 2, 0, w, h, d)
  b.box(navy0, 0, 0.7, f + 0.12, w, 1.4, 0.3)
  if (w > 12) {
    // The docking ring the scavenger came through, shut behind them.
    b.part('ring', navy0, 0, 5.2, f + 0.4, 11, 11, 9)
    b.part('cylinder', navy1, 0, 5.2, f + 0.2, 8.6, 0.6, 8.6, 0, 0, lie)
    b.part('ring', brassDark, 0, 5.2, f + 0.5, 6, 6, 3)
    b.light(gold, 0, 5.2, f + 0.56, 8.2, 0.12, 0.1)
    return
  }
  b.part('half', navy1, -r, h / 2, f, 2.4, h, 2.6)
  b.light(gold, -r + 1.7, h * 0.5, f + 0.06, 0.16, h * 0.68, 0.1)
  b.light(inlay, 0, 2.3, f + 0.06, w - 3.6, 0.08, 0.06)
}
function hangar(b: Brush, p: Prop, coarse: boolean) {
  const { h, d, seed } = p,
    f = d / 2
  b.rod(navy0, 0, h, -f, 0, h, f, 1.1, false, 'hex')
  for (const k of sides) b.rod(navy0, 0, h, k * f * 0.7, 0, h + 34, k * f * 0.7, 0.3)
  let slot = 0
  for (let y = h - 2.7; y > -0.5; y -= 3.3)
    for (let z = -f + 1.6; z < f; z += 2.9) {
      // A few clamps are empty: those hunters are already out.
      if (hash(seed, slot++) < 0.2) continue
      b.rod(navy0, 0, y + 0.5, z, 0, y + 2.9, z, 0.16)
      b.part('oct', husk, 0, y, z, 1.3, 0.9, 1.5)
      if (coarse) continue
      for (const k of sides) b.part('wedge', navy1, k * 0.52, y - 0.34, z + 0.1, 0.36, 1.2, 1.1, 0, k * 0.5)
      b.part('orb', 0x7c2a1c, 0, y + 0.02, z - 0.66, 0.26, 0.2, 0.26, 0, 0, 0, true)
    }
}
// A server ark: dark tiers stacked on a lit core, so each gap is a band of light.
function ark(b: Brush, p: Prop, coarse: boolean) {
  const { w, h, d, seed } = p,
    lamp = seed % 6 === 0 ? azure : gold
  const tiers = coarse ? 2 : max(3, Math.round(h / 4.2)),
    step = h / tiers
  b.part('hex', lamp, 0, h / 2, 0, w * 0.82, h - 0.2, w * 0.82, 0, 0, 0, true)
  for (let i = 0; i < tiers; i++)
    b.part('hex', i % 2 ? navy1 : navy2, 0, (i + 0.5) * step, 0, w, step * 0.74, w)
  b.part('dome', navy0, 0, h + w * 0.28, 0, w * 1.16, w * 0.56, w * 1.16)
  b.part('dome', navy0, 0, -w * 0.28, 0, w * 1.16, w * 0.56, w * 1.16, 0, flip)
  b.rod(navy0, 0, h + w * 0.5, 0, 0, h + d, 0, 0.42)
  if (coarse) return
  b.part('ring', brass, 0, h + w * 0.56, 0, w * 0.5, w * 0.5, w * 0.5, 0, 0, lie)
  b.rod(navy0, 0, -w * 0.5, 0, 0, -w * 0.5 - 5 - (seed % 5), 0, 0.26)
  b.part('orb', lamp, 0, -w * 0.5 - 5.3 - (seed % 5), 0, 0.7, 0.9, 0.7, 0, 0, 0, true)
}
function hive(b: Brush, p: Prop, coarse: boolean) {
  const { w, h, d, seed } = p
  if (p.p.y > 2) b.rod(navy0, 0, 0, 0, 0, d, 0, 0.3)
  b.rod(nest, 0, 0.3, 0, 0, -h * 0.3, 0, w * 0.5, false, 'taper')
  b.part('orb', nest, 0, -h * 0.55, 0, w * 1.2, h * 0.74, w * 1.2)
  b.part('orb', 0x3b2444, w * 0.42, -h * 0.34, w * 0.2, w * 0.8, h * 0.4, w * 0.8)
  if (coarse) return
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + seed,
      u = 0.34 + 0.12 * i
    b.part(
      'orb',
      ember,
      cos(a) * w * 0.52,
      -h * u - 0.4,
      sin(a) * w * 0.52,
      0.62,
      0.74,
      0.62,
      0,
      0,
      0,
      true,
    )
  }
}
function cradle(b: Brush, p: Prop) {
  // The floor's rim and dais, the bowl that carries it and the keel below.
  b.part('cylinder', gold, 0, 0.02, 0, 15.5, 0.1, 15.5, 0, 0, 0, true)
  b.part('cylinder', navy2, 0, 0.09, 0, 15.1, 0.12, 15.1)
  b.part('cylinder', gold, 0, 0.26, 0, 8.6, 0.3, 8.6, 0, 0, 0, true)
  b.part('cylinder', navy1, 0, 0.3, 0, 8.2, 0.44, 8.2)
  b.part('dome', navy0, 0, -8.4, 0, 58, 14, 58, PI / 8, flip)
  b.part('cone', navy0, 0, -30, 0, 15, 30, 15, 0, flip)
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6
    b.light(inlay, 17 * sin(a + PI / 6), 0.02, -17 * cos(a + PI / 6), 0.14, 0.03, 19, a + PI / 6)
    claw(b, a)
  }
  // The trunk that feeds the core hangs from the top of the ribcage.
  const top = p.h
  b.rod(navy1, 0, top, 0, 0, 15.2, 0, 5.4, false, 'taper')
  b.part('dome', navy0, 0, 14.4, 0, 6.6, 2.6, 6.6, 0, flip)
  b.part('ring', brass, 0, 15.6, 0, 7.4, 7.4, 6, 0, 0, lie)
  for (const y of [22, 31, 41]) {
    const girth = 4 + (1.84 * (y - 15.2)) / (top - 15.2)
    b.part('cylinder', gold, 0, y, 0, girth, 0.7, girth, 0, 0, 0, true)
  }
  b.part('orb', navy0, 0, top + 1, 0, 13, 9, 13)
}
function rail(b: Brush, p: Prop, coarse: boolean) {
  const { w, h, d, seed } = p
  b.box(navy0, 0, -0.76, -0.08, w, 1.72, 0.4)
  b.light(gold, 0, -0.26, -0.3, w * 0.94, 0.1, 0.06)
  if (h) {
    b.box(navy2, 0, h * 0.5 + 0.08, 0.22, w - 0.22, h - 0.1, 0.32)
    if (!coarse) b.box(brass, 0, h + 0.06, 0.22, w - 0.08, 0.1, 0.44)
  } else b.box(navy1, 0, 0.1, 0.24, w, 0.2, 0.5)
  if (seed % 2 || w < 2.6) return
  // An outrigger curls up from under the deck and holds a lamp over the drop.
  b.part('horn', navy1, 0, -0.3, -0.3, 2.8, 2.7, 4.7)
  b.part('orb', gold, 0, 1.2, -2.72, 0.62, 0.62, 0.62, 0, 0, 0, true)
  if (d) b.rod(navy0, 0, 1.3, -2.7, 0, d > 2 ? 37 : 46, -2.7 + d, 0.2)
}
// Where each deck's two gold lines run: across it, and from and to along it (ship.ts).
export const inlays = new WeakMap<Prop, [x: number, from: number, to: number][]>()
function floor(b: Brush, p: Prop, coarse: boolean) {
  const { w, d } = p,
    style = Math.round(p.h - CEILING)
  if (style === 2) return
  if (style === 1)
    b.part('dome', navy0, 0, -1.4 - min(w, d) * 0.16, 0, w * 0.96, min(w, d) * 0.32, d * 0.96, 0, flip)
  else b.part('half', navy0, 0, -1.4, 0, w * 0.84, d, w * 0.62, 0, 0, lie)
  if (coarse) return
  for (const [x, from, to] of inlays.get(p) ?? []) b.light(inlay, x, 0.012, (from + to) / 2, 0.1, 0.02, to - from)
}

// Called for every prop after the generic interior, which has already drawn the
// deck slabs, the route's cable and the rack banks.
export function shipProp(b: Brush, p: Prop, shell: Brush, coarse: boolean) {
  const { w, h, d } = p
  b.place(p.p, p.yaw)
  switch (p.kind) {
    case 'deck':
      floor(b, p, coarse)
      break
    case 'rail':
      rail(b, p, coarse)
      break
    case 'ship':
      shell.place(p.p, p.yaw)
      nave(b, shell, p, coarse)
      break
    case 'spine':
      spine(b, p, coarse)
      break
    case 'arch':
      cage(b, shell, p)
      break
    case 'iris':
      gate(b, p)
      break
    case 'dock':
      dock(b, p)
      break
    case 'wings':
      hangar(b, p, coarse)
      break
    case 'pod':
      ark(b, p, coarse)
      break
    case 'husk':
      hive(b, p, coarse)
      break
    case 'cradle':
      cradle(b, p)
      break
    case 'slab':
      // A plinth with a rounded back, low enough to fire over.
      b.box(navy2, 0, h * 0.42, 0, w, h * 0.84, d)
      b.part('half', navy1, 0, h * 0.84, 0, d, w, h * 0.34, PI / 2, 0, -lie)
      for (const k of sides) b.light(gold, 0, h * 0.5, k * (d / 2 + 0.02), w * 0.7, 0.1, 0.05)
      // Its foot, a brass kick along it, and below the lamp line a row of sunk panels, each with a grille.
      b.box(navy0, 0, 0.11, 0, w * 1.02, 0.22, d * 1.08)
      if (coarse) break
      for (const k of sides) {
        b.box(brass, 0, 0.24, k * (d * 0.54 + 0.01), w * 1.0, 0.05, 0.04)
        const n = max(1, Math.round(w / 1.8))
        for (let i = 0; i < n; i++) {
          const x = ((i + 0.5) / n - 0.5) * w * 0.88
          b.box(navy1, x, h * 0.27, k * (d / 2 + 0.012), (w / n) * 0.78, h * 0.24, 0.03)
          for (let j = 0; j < 3; j++) b.box(navy0, x, h * (0.2 + j * 0.065), k * (d / 2 + 0.03), (w / n) * 0.5, 0.035, 0.02)
        }
        b.box(brassDark, k * (w / 2 + 0.015), h * 0.4, 0, 0.04, h * 0.42, d * 0.46)
        b.box(navy1, k * (w / 2 + 0.03), h * 0.4, 0, 0.04, h * 0.34, d * 0.38)
      }
      break
    case 'blade':
      // A standing fin, lit along its two edges.
      b.box(navy0, 0, 0.2, 0, w * 1.5, 0.4, d * 1.1)
      b.part('dome', gold, 0, h / 2, 0, w * 0.5, h * 0.93, d * 1.05, 0, 0, 0, true)
      b.part('dome', navy1, 0, h / 2, 0, w * 1.15, h, d)
      break
    case 'glass': {
      // A dark pane with a few bars of light. Not a script, only a level.
      b.box(navy0, 0, h / 2 + 0.3, 0, w, h, d)
      b.part('half', navy1, 0, 0.3, 0, d * 3, w * 1.04, 1.2, PI / 2, 0, -lie)
      for (let i = 0; i < 4; i++) {
        const len = w * (0.25 + 0.6 * hash(p.seed, i)),
          y = h * (0.24 + 0.19 * i) + 0.3
        for (const k of sides)
          b.light(i === 2 ? azure : gold, (len - w * 0.86) / 2, y, k * (d / 2 + 0.03), len, 0.42, 0.05)
      }
      break
    }
    case 'pipe':
      b.rod(frost, -0.7, h, -d / 2, -0.7, h, d / 2, 1.35)
      b.rod(navy3, 0.75, h + 0.2, -d / 2, 0.75, h + 0.2, d / 2, 0.9)
      for (let z = -d / 2 + 3; z < d / 2; z += 10) {
        b.part('ring', brass, 0, h, z, 3.4, 2.6, 5)
        b.rod(navy0, 0, h + 1.2, z, 0, h + 34, z, 0.24)
        if (!coarse) b.part('orb', azure, -0.7, h - 0.78, z, 0.4, 0.3, 0.4, 0, 0, 0, true)
      }
      break
  }
  void slate
  void abs
}
