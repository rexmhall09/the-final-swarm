import type { Prop } from '../ui/map'
import type { Run } from '../game/session'
import { Brush, iron, steel, ink, sides } from '../render/paint'
import { V, TAU, PI, cos, sin, distance, hash, min } from '../game/math'
import type { Landscape } from '../ui/map'
import type { Effects } from '../render/effects'

// The old human hardware the line has taken in: weathered sage paint, mustard bands, rust.
const sage = 0x7b9183,
  mustard = 0xb8935a,
  umber = 0x7e4b3b,
  bay = 0xa9ccc8
const soot = 0x201d29,
  plum = 0x482434,
  red = 0x7d3340,
  copper = 0xb76549,
  brass = 0xe69e59,
  flame = 0xffb773
const arc = PI / 2

// What a frame holds, as its line in chamberPlan.ts chose. pools.ts lights a frame from the same number: a casing
// (2 mod 5 and up) burns orange, a broken frame (1 mod 7) not at all, the rest pale.
export const FRAME = {
  // A casing being built, a welder at work on it.
  building: 2,
  // A finished casing, waiting.
  finished: 7,
  // Something people built, held in the clamps: a gas cylinder, or an old drone.
  cylinder: 0,
  drone: 5,
  // A frame with a side torn away, nothing in it.
  broken: 1,
  // An empty frame by the door, a red scarf caught on its clamp and an old pack at its foot.
  scarf: 10,
}

// Something people built, held in the clamps and half taken. The line's own plum growth climbs it and a red seam
// runs up where it has gone in.
function relic(b: Brush, p: Prop, y: number, drone: boolean) {
  const r = p.w * 0.5
  if (drone) {
    // A small old drone, one rotor gone, one arm wrapped.
    b.box(sage, 0, y + 0.1, 0.95, r * 0.7, 0.34, r * 0.6)
    b.part('ico', 0xaab5a6, 0, y + 0.34, 0.95, r * 0.42, 0.3, r * 0.4)
    b.part('ico', ink, 0, y - 0.15, 1.12, 0.33, 0.28, 0.3)
    for (const a of sides)
      for (const c of sides) {
        const x = a * r * 0.62,
          z = 0.95 + c * r * 0.5
        b.rod(iron, a * r * 0.3, y + 0.15, 0.95 + c * r * 0.2, x, y + 0.3, z, 0.07)
        const dead = a < 0 && c < 0
        b.part(
          'cylinder',
          dead ? umber : steel,
          x,
          y + (dead ? 0.1 : 0.38),
          z,
          r * 0.62,
          0.035,
          r * 0.62,
          0,
          dead ? 0.5 : 0,
          dead ? 0.3 : 0,
        )
      }
    b.rod(plum, -r * 0.62, y + 0.2, 0.45, -r * 0.3, y + 0.14, 0.95, 0.16)
  } else {
    // A gas cylinder with a mustard band and a handwheel.
    b.part('cylinder', sage, 0, y, 0.95, 0.9, 2.5, 0.9)
    b.part('orb', sage, 0, y + 1.25, 0.95, 0.9, 0.62, 0.9)
    b.part('cylinder', mustard, 0, y + 0.3, 0.95, 0.94, 0.34, 0.94)
    b.part('cylinder', umber, 0, y - 0.6, 0.95, 0.94, 0.12, 0.94)
    b.rod(steel, 0, y + 1.5, 0.95, 0, y + 1.82, 0.95, 0.1)
    b.part('ring', iron, 0, y + 1.86, 0.95, 0.46, 0.46, 0.06, 0, 0, arc)
    for (const a of sides) b.part('cylinder', iron, 0, y + a * 0.62, 0.95, 1.14, 0.08, 1.14)
  }
  // The growth: shards at its foot, wire up its side, a lit seam where it has gone into the metal.
  const g = drone ? 1.0 : 0.8
  b.part('oct', plum, 0.42 * g, y - 1.05, 1.28, 0.5, 1.2, 0.42, 0.4, 0.2, -0.3)
  b.part('oct', 0x2b2238, -0.38, y - 1.1, 1.2, 0.42, 0.9, 0.36, 2.1, -0.2, -0.2)
  b.part('oct', red, 0.3 * g, y - 0.5, 1.42, 0.3, 0.8, 0.28, 1.2, 0.1, -0.2)
  b.rod(0xff7167, 0.4 * g, y - 1.2, 1.36, 0.28 * g, y + 0.2, 1.4, 0.06, true)
}
// The scarf of someone who came this far before, caught on the clamp of the frame they were taken from, and
// what was left of their pack at its foot.
const scarf = 0xb3341f,
  faded = 0x9c3a2c
function remains(b: Brush, h: number) {
  const y = h * 0.55
  b.box(scarf, 0.62, y, 1.05, 0.42, 0.05, 0.5, 0, 0.2, 0.1)
  b.box(faded, 0.74, y - 0.55, 1.18, 0.34, 1.0, 0.05, 0, 0.12, 0.05)
  b.box(scarf, 0.66, y - 1.25, 1.22, 0.3, 0.7, 0.05, 0, -0.1, 0.08)
  b.box(faded, 0.5, y - 0.3, 0.98, 0.3, 0.6, 0.05, 0, -0.25, 0.1)
  // The pack, slumped against the frame's foot: its body, the cell long dead, a bent aerial.
  b.box(0x4a5046, -0.4, 0.35, 1.55, 0.9, 0.7, 0.5, 0.3, 0.15, 0)
  b.box(0x2e3b3a, -0.35, 0.55, 1.82, 0.4, 0.3, 0.1, 0.3, 0.15, 0)
  b.rod(iron, -0.7, 0.7, 1.4, -1.05, 1.35, 1.2, 0.03)
}
function pod(b: Brush, p: Prop, simple: boolean) {
  const { w, h, seed: look } = p
  const full = look === FRAME.building || look === FRAME.finished,
    broken = look === FRAME.broken,
    r = w * 0.5,
    c = full ? 0xff9e5f : broken ? 0x6c343e : bay
  b.part('cylinder', soot, 0, 0.52, 0, w, 1.09, w)
  b.part('cylinder', c, 0, 1.11, 0, w, 0.1, w, 0, 0, 0, true)
  b.box(iron, 0, h * 0.5, -0.49, r * 1.52, h * 0.89, r)
  b.box(soot, 0, h * 0.57, 0.28, r * 1.42, h * 0.63, r * 0.58)
  b.part('cylinder', plum, 0, h - 0.61, 0, w, 1.39, w)
  b.part('cylinder', c, 0, h - 1.35, 0, w, 0.16, w, 0, 0, 0, true)
  b.box(soot, 0, h + 0.41, 0, w * 0.47, 1.31, w * 0.58)
  // The feed up to the roof.
  b.box(soot, 0, h * 0.5 + 24.5, -0.55, 0.28, 49 - h, 0.42)
  if (!simple) b.wire(red, new V(r * 0.3, h + 0.58, 0.45), new V(-r * 0.39, h + 4, -0.23), 2.72, 0.24, 7)
  for (const k of sides) {
    if (k > 0 && broken) continue
    b.box(red, k * 0.78 * r, h * 0.51, 0.32, 0.44, h * 0.81, 0.87)
    b.light(c, k * 0.78 * r, h * 0.54, 0.791, 0.09, h * 0.61, 0.061)
    for (const j of sides) {
      const y = h * 0.51 + j * h * 0.23
      b.rod(copper, k * r * 0.8, y + j * 0.31, 0.44, k * r * 0.61, y - j * 0.39, 1.09, 0.28)
      b.rod(steel, k * r * 0.61, y - j * 0.39, 1.09, k * r * 0.43, y - j * 0.51, 1.04, 0.17)
      b.part('ico', ink, k * r * 0.74, y + j * 0.23, 0.64, 0.56, 0.57, 0.54)
    }
    if (!simple) b.rod(brass, k * 0.32, h * 0.89, 0.31, k * 0.42, h * 0.65, 0.83, 0.15)
  }
  if (full) {
    // A casing, with the same shoulder and visor parts as the soldiers walking the floor. A finished one's
    // visor is lit.
    const y = h * 0.47
    b.part('ico', steel, 0, y, 0.94, 1.04, 1.14, 0.81)
    b.part('wedge', red, 0, y + 0.12, 1.13, 0.98, 0.73, 0.67, PI, 0, -0.34)
    b.box(soot, 0, y + 0.82, 1.09, 0.57, 0.57, 0.63)
    b.light(look === FRAME.finished ? 0xffd8a8 : c, 0, y + 0.86, 1.42, 0.37, 0.064, 0.02)
    for (const k of sides) {
      b.rod(soot, 0.33 * k, y + 0.26, 0.96, 0.54 * k, y - 0.53, 1.07, 0.24)
      b.rod(iron, 0.18 * k, y - 0.32, 0.97, 0.27 * k, y - 1.32, 0.94, 0.33)
      b.rod(copper, 0.29 * k, y - 1.32, 0.94, 0.36 * k, y - 1.72, 1.03, 0.19)
      b.rod(copper, 0.21 * k, y + 0.95, 1.13, 0.46 * k, h - 1.33, 0.33, 0.14)
    }
  } else if (simple) return
  else if (look === FRAME.cylinder || look === FRAME.drone) relic(b, p, h * 0.47, look === FRAME.drone)
  else if (look === FRAME.scarf) remains(b, h)
  else
    for (let i = 0; i < 4; i++) {
      b.box(iron, 0, h * 0.34 + i * 0.69, 0.93, r, 0.24, 0.21)
      b.light(brass, 0, h * 0.34 + i * 0.69, 1.05, r * 0.57, 0.07, 0.023)
    }
}
// A well: the shaft down to the fire, lit courses that dim with depth, and the machine that stands up out of it to
// the roof. Everything is in proportion to the well's own mouth.
function well(b: Brush, p: Prop, shell: Brush) {
  const { w, d, h } = p,
    k = min(w, d) / 83
  shell.place(p.p)
  shell.box(0x190f1c, 0, h + 0.46, 0, w, 0.96, d)
  b.box(0x692332, 0, -41, 0, w, 2, d)
  b.light(0xf05f3e, 0, -39.97, 0, w * 0.83, 0.37, d * 0.74)
  for (const s of sides) {
    for (const j of [0, 1]) {
      const x = j ? (s * w) / 2 : 0,
        z = j ? 0 : (s * d) / 2
      b.box(soot, x, -19.85, z, j ? 0.73 : w, 39.61, j ? d : 0.73)
      b.box(brass, x, 0.031, z, j ? 0.53 : w, 0.14, j ? d : 0.53)
      b.light(flame, x, -0.36, z, j ? 1.06 : w, 0.45, j ? d : 1.06)
      // Depth, read from the rim down: lit courses on the shaft walls, each dimmer than the last.
      const courses: [number, number][] = [
        [-3.2, flame],
        [-10.2, 0xe08c58],
        [-18.4, 0xb06640],
        [-27.2, 0x773d32],
        [-35.8, 0x47262e],
      ]
      for (const [y, c] of courses)
        b.light(c, x - (j ? s * 0.56 : 0), y, z - (j ? 0 : s * 0.56), j ? 0.14 : w * 0.86, 0.55, j ? d * 0.86 : 0.14)
      for (let i = 1; i < 6; i++) b.box(red, x, -6.3 * i, z, j ? 1.71 : w, 1.52, j ? d : 1.71)
      // Ribs down the shaft, one every couple of metres.
      const ribs = Math.round((j ? d : w) / 2.2)
      for (let i = 0; i < ribs; i++) {
        const a = (i + 0.5) / ribs - 0.5
        b.box(iron, x + a * (j ? 0 : w), -21, z + a * (j ? d : 0), 1.2, 41, 1.2)
        b.light(flame, x * 0.97 + a * (j ? 0 : w), -20, z * 0.96 + a * (j ? d : 0), j ? 0.4 : 0.8, 32, j ? 0.8 : 0.4)
      }
    }
  }
  // The machine: a spindle up out of the fire, a crown under the roof, a ring of rods round it and the cables
  // that hold the crown up.
  b.part('cylinder', soot, 0, 2, 0, 27 * k, 79, 27 * k)
  b.part('cylinder', red, 0, 39, 0, 51 * k, 18, 51 * k)
  for (const y of [-17, 1, 22, 35, 40]) {
    b.part('cylinder', soot, 0, y, 0, 39 * k, 2.5, 39 * k)
    b.part('ring', copper, 0, y, 0, 46 * k, 46 * k, 21 * k, 0, 0, arc)
    b.part('ring', flame, 0, y - 1.12, 0, 44 * k, 44 * k, 7 * k, 0, 0, arc, true)
  }
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10,
      x = cos(a),
      z = sin(a)
    b.rod(i % 2 ? red : copper, x * 22 * k, -31, z * 22 * k, x * 22 * k, 37, z * 22 * k, 2.5 * k + 0.2)
    b.rod(flame, x * 23.3 * k, -31, z * 23.3 * k, x * 23.3 * k, 37, z * 23.3 * k, 0.18, true)
    b.wire(soot, new V(x * 20 * k, 34, z * 20 * k), new V((x * w) / 2.2, h, (z * d) / 2.2), 5 + (i % 4), 0.5, 8)
  }
}
function petals(b: Brush, p: Prop) {
  const r = p.w * 0.5
  for (let i = 0; i < 32; i++) {
    const a = ((i + 0.5) * TAU) / 32
    if (sin(a) < -0.73) continue
    const dx = cos(a),
      dy = sin(a),
      x = r * dx,
      y = r * (0.64 + dy)
    b.box(soot, x, y, 0, 7.1, 4.14, 8.9, 0, a)
    b.box(i % 3 ? red : copper, x * 0.93, y - dy * 1.46, 4, 4.42, 3.11, 3.31, 0, a)
    b.light(flame, dx * (r - 4.59), y - dy * 4.59, 4.36, 0.44, 3.17, 3.4, 0, a)
    b.box(brass, dx * (r + 1.53), y + dy * 1.53, 4.41, 2.64, 1.72, 2.26, 0, a)
    b.rod(soot, dx * r * 1.04, y + dy * 2, -3.43, dx * (r + 6), y + dy * 5.74, -4.31, 0.91)
  }
}
export function assembly(b: Brush, p: Prop, shell: Brush, simple: boolean) {
  b.place(p.p, p.yaw)
  const { w, h, d } = p
  if (p.kind === 'pod') pod(b, p, simple)
  if (p.kind === 'cradle') well(b, p, shell)
  if (p.kind === 'iris') petals(b, p)
  if (p.kind === 'blade') {
    b.box(soot, 0, h / 2, 0, w * 0.74, h, d)
    for (const k of sides) {
      b.box(red, w * 0.34 * k, h * 0.5, 0, w * 0.23, h, d * 1.13)
      b.light(flame, k * w * 0.25, h * 0.42, d * 0.51, 0.17, h * 0.73, 0.31)
      b.rod(iron, k * w * 0.27, h * 0.33, d * 0.34, k * w * 0.33, h * 0.77, d * 2.92, w * 0.36)
      b.rod(copper, k * w * 0.27, h * 0.56, d * 1.75, k * w * 0.33, h * 0.84, d * 4.72, w * 0.21)
      b.rod(flame, k * w * 0.26, h * 0.561, d * 1.98, k * w * 0.33, h * 0.84, d * 4.88, 0.16, true)
    }
    for (let i = 0; i < 8; i++) b.box(i % 3 ? iron : copper, 0, 2.1 + 5.6 * i, 0, w * 1.04, 1.32, d * 1.19)
  }
}

// The casings under construction are still being worked on: an arm on each frame tracks over the half-built
// body, its torch catching and dropping, as on a line that never stopped.
const lines = new WeakMap<Landscape, Prop[]>()
function welders(g: Run, b: Brush, fx: Effects, t: number) {
  let pods = lines.get(g.map)
  if (!pods) lines.set(g.map, (pods = g.map.props.filter((p) => p.kind === 'pod' && p.seed === FRAME.building)))
  let n = 0
  for (const p of pods) {
    if (n >= 8 || distance(p.p, g.p) > 34) continue
    n++
    // Each frame's arm keeps its own time, set by where the frame stands.
    const { h } = p,
      phase = p.p.x * 0.37 + p.p.z * 0.21,
      side = p.p.x < 0 ? 1 : -1,
      u = t * 0.68 + phase,
      y = h * 0.47 + 0.6 * sin(u),
      x = 0.42 * sin(u * 1.7 + phase),
      z = 1.5 + 0.08 * sin(u * 3.1)
    b.place(p.p, p.yaw)
    // Shoulder on the frame's top, a jointed arm, the torch head.
    const sx = 0.55 * side,
      sy = h * 0.86,
      ex = (sx + x) * 0.5 + 0.18,
      ey = (sy + y) * 0.5 + 0.4,
      ez = 1.55
    b.part('cylinder', soot, sx, sy, 0.95, 0.42, 0.36, 0.42, 0, 0, PI / 2)
    b.rod(iron, sx, sy, 1.02, ex, ey, ez, 0.17)
    b.part('orb', steel, ex, ey, ez, 0.22)
    b.rod(copper, ex, ey, ez, x, y + 0.24, z, 0.12)
    b.part('cone', soot, x, y + 0.1, z, 0.16, 0.32, 0.16, 0, 0, PI)
    // The arc strikes in bursts.
    const on = hash(Math.floor(t * 13), phase) > 0.42 && sin(u * 0.6) > -0.3
    if (!on) continue
    b.part(
      'orb',
      0xfff2cf,
      x,
      y - 0.08,
      z - 0.04,
      0.09 + 0.05 * hash(Math.floor(t * 31), phase),
      0.09,
      0.09,
      0,
      0,
      0,
      true,
    )
    fx.halo(b.world(x, y - 0.08, z - 0.04), 0xffc98a, 0.75, 0.42)
  }
}
// The arms that turn over each well, lifting what people built up out of the fire.
const ARMS = 8
export function assemblyMotion(g: Run, b: Brush, fx: Effects, t: number) {
  welders(g, b, fx, t)
  for (const pit of g.map.holes) {
    const center = new V(pit.x, 0, pit.z)
    if (distance(center, g.p) > 120) continue
    b.place(center)
    const reach = min(pit.w, pit.d) * 0.68
    for (let i = 0; i < ARMS; i++) {
      const a = t * 0.109 + (i * TAU) / ARMS,
        x = cos(a) * reach,
        z = sin(a) * reach,
        y = 10 + 7.16 * sin(a * 3 + pit.z * 0.3)
      b.rod(iron, x, 29, z, x, y, z, 0.9)
      b.rod(copper, x, y, z, x * 0.93, y - 4, z * 0.93, 0.5)
      b.part('oct', red, x * 0.93, y - 4.28, z * 0.93, 2.4, 3.6, 1.7, a)
      b.part('oct', flame, x * 0.93, y - 5.6, z * 0.93, 0.9, 1.9, 0.9, a, 0, 0, true)
      fx.halo(b.world(x * 0.93, y - 5.6, z * 0.93), 0xff6933, 4, 0.4)
      // Every other arm lifts something people built out of the well: a gas cylinder, banded and rusted, in a
      // cradle of chain.
      if (i % 2 === 0) {
        const hx = x * 0.93,
          hz = z * 0.93,
          hy = y - 9.4
        for (const k of sides) b.rod(iron, hx, y - 6, hz, hx + k * 0.6, hy + 2.1, hz, 0.08)
        b.part('cylinder', sage, hx, hy, hz, 1.6, 4.2, 1.6, a, 0.18, 0.1)
        b.part('orb', sage, hx, hy + 2.15, hz, 1.6, 1.1, 1.6)
        b.part('cylinder', mustard, hx, hy + 0.7, hz, 1.65, 0.6, 1.65, a, 0.18, 0.1)
        b.part('cylinder', umber, hx, hy - 1.25, hz, 1.65, 0.24, 1.65, a, 0.18, 0.1)
        b.part('oct', plum, hx + 0.6, hy - 1.9, hz + 0.3, 0.8, 2.0, 0.7, a, 0.2, -0.3)
        b.rod(0xff7167, hx + 0.7, hy - 2.0, hz + 0.7, hx + 0.55, hy + 0.7, hz + 0.8, 0.08, true)
      }
    }
    // Sparks rising out of the fire, each on its own line up the shaft.
    for (let i = 0; i < 24; i++) {
      const u = (t * 0.14 + i * 0.267) % 1,
        a = i * 2.41 + t * 0.21
      const x = cos(a) * reach * (0.9 + 0.25 * sin(i * 64)),
        z = sin(a) * reach
      b.light(flame, x, 30 * u - 5, z, 0.065, 0.31, 0.067, 0, 0.55 * sin(i))
    }
  }
}
