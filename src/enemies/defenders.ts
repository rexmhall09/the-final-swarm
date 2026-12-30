import { V, PI, TAU, abs, bearing, clamp, cos, sin, max, min, mix, plus, smooth } from '../game/math'
import { Brush, hot, bone, ink, rust, steel, iron, amber, blend, sides, ice, mint, yellow } from '../render/paint'
import type { Motion } from './beasts'
import type { Enemy, Hazard } from '../game/session'
import { rack } from '../world/interior'
import { hazardLine } from '../game/ordnance'
import { cyborg } from './cyborgs'
import type { Rig } from './beastKit'
import { hallsHeart, upright } from '../world/hallsHeart'

const black = 0x111421,
  lacquer = 0x7f3845,
  lead = 0x393447,
  tin = 0xa5907c,
  cord = 0xb24d46,
  plum = 0x532649
const axis = PI * 0.5

function mouth(b: Brush, e: Enemy, m: Motion) {
  // Local +Z is the cabinet front. The twin doors obscure the jaws at rest.
  const open = e.hidden ? 0 : smooth(0, 0.54, e.clock)
  b.translate(0, -e.height, 0, PI)
  rack(b, e.uid, open)
  if (!open) return
  const z = 0.6 + open * 0.57 + 0.32 * m.charge - 0.39 * m.pop
  b.part('ico', plum, 0, 2.05, z - 0.25, 1.85, 2.28, 1.21)
  b.part('ring', cord, 0, 2.12, z + 0.15, 1.56, 1.51, 0.82, 0, m.t * 0.81)
  // The eye: a lit oval under two heavy lids. It blinks now and then, narrows as it gathers a shot and
  // stares wide as it fires; stunned, it rolls up and the lids sag; dying, it dims and the lids close.
  const stun = e.stun > 0 && !m.dead ? 1 : 0,
    blink = max(0, sin(m.t * 0.7 + e.seed)) ** 40,
    lid = clamp(
      0.75 - blink - m.coil * 0.35 + m.swing * 0.5 + m.pop * 0.3 - stun * 0.4 - m.dead * 1.2 + m.hurt * 0.3,
      0.05,
      1,
    ),
    eye = blend(m.lamp, 0x2a1020, max(m.dead, stun * 0.4)),
    look = stun ? 0.35 + 0.1 * sin(m.t * 3) : 0.08 * sin(m.t * 0.9 + e.seed) + clamp(m.gaze, -0.4, 0.4)
  b.part('orb', eye, 0, 2.12, z + 0.21, 0.78 + m.charge * 0.49, 1.31, 0.79, 0, 0, 0, !m.dead)
  b.part(
    'oct',
    black,
    0.05 * sin(m.t * 0.6),
    2.12 + look,
    z + 0.61,
    0.22 - m.coil * 0.1 + m.swing * 0.15,
    0.89 - stun * 0.3,
    0.19,
  )
  for (const k of sides) {
    const gap = lid * 0.66
    b.part('dome', k > 0 ? plum : lacquer, 0, 2.12 + k * (gap + 0.4), z + 0.24, 1.25, 0.8, 1.0, 0, k > 0 ? 0 : PI)
    b.part('ring', cord, 0, 2.12 + k * gap, z + 0.24, 1.2, 0.36, 1.1, 0, 0, PI / 2)
  }
  // a tongue of cable hangs from under the jaw and lashes out with the shot
  let tx = 0,
    ty = 0.9,
    tz = z + 0.3
  for (let j = 1; j <= 4; j++) {
    const f = j / 4,
      nx = sin(m.t * 2.2 + j) * 0.15 * f,
      ny = 0.9 - f * (0.7 - m.swing * 0.5),
      nz = z + 0.3 + f * (0.3 + m.swing * 1.4 + m.charge * 0.3)
    b.rod(j % 2 ? cord : lacquer, tx, ty, tz, nx, ny, nz, 0.2 - f * 0.08)
    tx = nx
    ty = ny
    tz = nz
  }
  b.part('oct', m.lamp, tx, ty, tz, 0.16, 0.16, 0.16, m.t * 3, 0, 0, true)
  for (const k of sides) {
    for (let j = 0; j < 4; j++) {
      const a = j * 1.74 + m.t * 3
      const x = (j - 1.5) * 0.45,
        y = 2.13 + k * (0.84 + 0.47 * open + 0.36 * m.charge)
      b.rod(lacquer, x, 2.1 + k * 1.42, 0.77, x, y, z + 0.32, 0.3)
      b.rod(bone, x, y, z + 0.32, x + 0.05 * sin(a), y - k * (0.47 + 0.11 * cos(a)), z + 0.51, 0.23, false, 'cone')
    }
    const px = k * (2.14 + sin(m.t * 4) * 0.23),
      py = 1.24 + 0.53 * k + 0.23 * cos(m.t * 4.83),
      tip = z + open * (1.73 + m.swing)
    b.rod(lead, k * 0.71, 1.84, 0.89, px, py, z + 0.14, 0.26)
    b.rod(cord, px, py, z + 0.14, px * 0.63, py - 0.18, tip, 0.16)
    b.rod(m.lamp, px * 0.63, py - 0.18, tip, k * 0.34, py - 0.37, tip + 0.4, 0.22, true, 'cone')
  }
}
// The coolant siphon: a frost-plated head on a ribbed hose that hangs from a socket on the line overhead. Its
// mouth is a ring of six mandibles round an icy lens, with a coolant tank on each cheek and radiator fins behind.
// Winding up a spray it rears back and up on its hose, its mandibles splaying wide and its tanks brightening; it
// then lunges, nose down at its mark, and sweeps from side to side as the spray comes. Struck, it jerks back;
// stunned, it hangs slack and swings with its lens guttering; dying, the hose goes limp and the head slumps
// towards the floor, its mandibles closing and its lights going out.
function coolant(b: Brush, e: Enemy, m: Motion) {
  const r = b as Rig
  const { t, charge, pop, swing, coil, act, hurt, dead } = m
  const { ground } = upright(r, e, m)
  const stun = e.stun > 0 && !dead ? smooth(0, 0.3, e.stun) : 0,
    spraying = e.action === 'spray',
    rear = coil > 0 ? smooth(0, 1, coil) : spraying ? 1 - smooth(0, 0.18, act) : 0,
    lunge = spraying && coil === 0 ? smooth(0, 0.12, act) * (1 - smooth(0.8, 1, act)) : 0,
    slump = smooth(0, 0.45, dead),
    out = 1 - smooth(0.05, 0.5, dead)
  const chill = blend(
    blend(0x68b6db, 0xe2fcff, max(charge, rear)),
    0x1a2a33,
    max(1 - out, stun * (sin(t * 19) > 0.2 ? 0.6 : 0)),
  )
  // where the head hangs and how it turns
  const sway =
      sin(t * 2.17) * 0.18 * (1 - rear) + stun * 0.35 * sin(t * 1.6) + slump * 0.25 * sin(t * 2.4) * (1 - dead),
    hx = sway,
    hy = 0.55 * rear - 0.25 * lunge - 0.5 * stun + slump * max(ground + 1.25, -1.6),
    hz = 0.65 * rear - 0.85 * lunge + 0.25 * hurt,
    pitch = m.gaze * 0.8 + 0.5 * rear - 0.4 * lunge - 0.45 * stun - 0.7 * slump + 0.25 * hurt + 0.12 * pop,
    yaw = 0.06 * sin(t * 0.8 + e.seed) + (spraying && coil === 0 ? 0.35 * sin(act * PI * 2) : 0),
    jaw = clamp(0.25 + 0.75 * max(rear, lunge) + 0.15 * swing - 0.5 * slump - 0.2 * stun, 0, 1.1)
  // the socket on the line above and its ribbed hose
  b.rod(lead, 0, 5.42, 0, 0, 15.4, 0, 1.16)
  b.part('cylinder', steel, 0, 5.13, 0, 2.47, 1.31, 2.47)
  b.part('cylinder', black, 0, 4.56, 0, 2.76, 0.29, 2.76)
  b.part('cylinder', chill, 0, 4.39, 0, 1.98, 0.14, 1.98, 0, 0, 0, out > 0.2)
  for (const k of sides) b.box(iron, k * 1.3, 5.0, 0, 0.3, 1.0, 1.6)
  const top = new V(0, 4.35, 0),
    end = new V(hx, hy + 0.85, hz + 0.35),
    bow = new V(0.4 * sway, (top.y + end.y) / 2, 0.9 + 0.5 * rear - 0.4 * lunge + 0.6 * slump)
  let last = top
  for (let i = 1; i <= 7; i++) {
    const u = i / 7,
      p = new V(
        (1 - u) * (1 - u) * top.x + 2 * u * (1 - u) * bow.x + u * u * end.x,
        (1 - u) * (1 - u) * top.y + 2 * u * (1 - u) * bow.y + u * u * end.y,
        (1 - u) * (1 - u) * top.z + 2 * u * (1 - u) * bow.z + u * u * end.z,
      )
    b.beam(last, p, i % 2 ? lead : steel, 1.0 - 0.3 * u, false, 'cylinder')
    b.part(
      'cylinder',
      i % 2 ? chill : ink,
      p.x,
      p.y,
      p.z,
      1.12 - 0.3 * u,
      0.16,
      1.12 - 0.3 * u,
      0,
      0,
      0,
      i % 2 === 1 && out > 0.2,
    )
    last = p
  }
  // the head
  r.push(hx, hy, hz, yaw, pitch, 0.2 * stun * sin(t * 1.3))
  b.part('ico', steel, 0, 0, 0.1, 1.95, 1.55, 2.2)
  b.part('wedge', lead, 0, 0.62, 0.35, 1.7, 0.55, 1.9)
  b.part('cylinder', black, 0, 0.8, 0.35, 1.05, 0.45, 1.05)
  b.part('cylinder', black, 0, 0, -0.8, 1.45, 0.7, 1.45, 0, 0, axis)
  b.part('ring', chill, 0, 0, -1.15, 1.3, 1.3, 0.7, 0, t, 0, out > 0.2)
  b.part('oct', ice, 0, 0, -1.2, 0.6 + 0.2 * rear, 0.66 + 0.2 * rear, 0.75 + swing * 0.6, 0, t, 0, out > 0.2)
  b.light(chill, 0, -0.72, -0.2, 0.9, 0.06, 1.2)
  for (const k of sides) {
    // a coolant tank on each cheek, and a brow plate over it
    b.part('cylinder', chill, k * 0.98, -0.12, 0.3, 0.5, 1.15, 0.5, 0, 0, axis, out > 0.2)
    b.part('cylinder', iron, k * 0.98, -0.12, 0.9, 0.58, 0.18, 0.58, 0, 0, axis)
    b.box(lacquer, k * 0.62, 0.45, -0.55, 0.75, 0.22, 0.9, k * 0.25, -k * 0.3)
  }
  for (let j = -1; j <= 1; j++) b.box(ink, j * 0.32, 0.45, 1.15, 0.08, 0.7, 0.85)
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3 + PI / 6 + t * 0.15,
      dx = cos(a),
      dy = sin(a),
      rr = 0.95 + 0.75 * jaw
    b.rod(i % 2 ? iron : lacquer, dx * 0.55, dy * 0.55, -0.85, dx * rr, dy * rr, -1.3, 0.3)
    b.rod(
      bone,
      dx * rr,
      dy * rr,
      -1.3,
      dx * (rr - 0.35 - 0.3 * jaw),
      dy * (rr - 0.35 - 0.3 * jaw),
      -2.0 + 0.2 * jaw,
      0.28,
      false,
      'cone',
    )
    b.part('oct', hot, dx * 0.82, dy * 0.82, -1.0, 0.2, 0.22, 0.2, 0, 0, 0, out > 0.2)
    if (spraying && coil === 0) {
      const f = (t * 1.68 + i / 6) % 1
      b.part('oct', chill, dx * f * 0.9, dy * f * 0.9, -1.5 - f * 2.4, 0.18, 0.22, 0.42, 0, t, 0, true)
    }
  }
  // frost breath gathering at the mouth as it rears
  if (rear > 0.05)
    for (let j = 0; j < 3; j++) {
      const f = (t * 2.3 + j / 3) % 1
      b.part(
        'oct',
        0xe2fcff,
        0.3 * sin(j * 2.1 + t),
        0.3 * cos(j * 2.1 + t),
        -1.4 - (1 - f) * 0.9,
        0.16 * rear * f,
        0.16 * rear * f,
        0.16 * rear * f,
        t * 3,
        0,
        0,
        true,
      )
    }
  r.pop()
  r.pop()
  r.pop()
}
// The data swarm: a cracked shard of black glass with a burning seam, the heart of a cloud of small wedge-shaped
// drones that fly it in three tilted orbits, each with a lit eye. It breathes: the orbits swell and draw in.
// Struck, the cloud bursts outward and re-forms; stunned, the orbits sag and the drones drift down and in while
// the seam stutters; dying, the shard splits along the seam and the drones scatter and fall.
function swarm(b: Brush, e: Enemy, m: Motion) {
  const { t, pop, hurt, dead } = m
  const r = b as Rig,
    stun = e.stun > 0 && !dead ? 1 : 0,
    split = smooth(0, 0.5, dead),
    seam = stun ? (sin(t * 37) * sin(t * 13) > 0 ? 1 : 0.2) : 1 - dead,
    breath = sin(t * 1.6 + e.seed),
    burst = max(pop, hurt) * 0.8
  // the shard: two halves that part along the seam when it dies
  for (const k of sides) {
    const off = k * (0.32 + 0.04 * breath + split * 0.9)
    b.part('oct', k < 0 ? plum : lead, off, -split * split * 2, 0, 0.95, 1.8, 1.4, t * 0.9, k * split * 0.8, 0.3)
  }
  b.part('oct', blend(0x3b1426, 0xff734d, seam), 0, 0, 0, 1.15 + breath * 0.05, 1.3, 1.15, t * 0.9, 0, 0.3, seam > 0.3)
  b.part('orb', blend(0x2a1020, 0xffc597, seam), 0, 0, -0.42, 0.26, 0.26, 0.18, 0, 0, 0, seam > 0.3)
  // two thin rails the orbits run on
  for (let o = 0; o < 2; o++) {
    const tilt = o ? 0.7 : -0.5,
      rad = 2.1 + breath * 0.1 + burst * 0.8
    b.part(
      'ring',
      o ? lead : black,
      0,
      0,
      0,
      rad * (1 - split * 0.4),
      rad * (1 - split * 0.4),
      0.18,
      t * (o ? 0.5 : -0.4),
      tilt,
      PI / 2 + tilt * 0.4,
    )
  }
  if (dead > 0.1) r.scatter(smooth(0.1, 1, dead), 3.2, 1.2, 6, e.p.y - e.height + 0.1, smooth(0.6, 1, dead) * 0.6)
  for (let j = 0; j < 24; j++) {
    const band = j % 3,
      tilt = (band - 1) * 0.75,
      a = (j / 24) * PI * 2 * 3 + t * (1.2 + band * 0.35) * (band === 1 ? -1 : 1),
      rad = (1.15 + band * 0.35 + breath * 0.12 + burst * (0.9 + ((j * 0.37) % 1))) * (1 - stun * 0.35)
    let x = cos(a) * rad,
      y = sin(a) * rad * sin(tilt) * 0.9,
      z = sin(a) * rad * cos(tilt)
    y -= stun * (0.6 + 0.3 * sin(t * 2 + j))
    // each wedge points along its orbit, nose first, with a lit eye in its nose
    const yaw = -a + (band === 1 ? 0 : PI)
    b.part('wedge', j % 4 === 3 ? 0xb27784 : lead, x, y, z, 0.18, 0.28, 0.5, yaw, tilt * 0.5, 0)
    const ex = x - sin(yaw) * 0.24,
      ez = z - cos(yaw) * 0.24
    b.light(j % 4 ? 0xff5366 : 0xffc597, ex, y + 0.04, ez, 0.08, 0.08, 0.1, yaw)
  }
  r.scatter(0)
}

export function rackWall(b: Brush, h: Hazard) {
  const [a, z] = hazardLine(h)
  const yaw = bearing(h.from, h.to)
  const lift = 13.05 * (1 - smooth(0, h.warn * 0.84, h.age) + smooth(h.duration - 0.37, h.duration, h.age - h.warn))
  const mid = a.clone().lerp(z, 0.5)
  mid.y = lift + 0.08
  b.place(mid, yaw)
  b.box(black, 0, 4.47, 0, h.radius * 2.13, 0.52, 2.66)
  const peak = b.world(0, 4.86, 0)
  for (const k of sides) {
    b.light(hot, 0, 4.47, k * 1.34, h.radius * 2.12, 0.18, 0.11)
    b.box(steel, k * 4.91, 6.41, 0, 0.89, 4.15, 1.1)
    b.light(hot, k * 5.33, 2.1, 0, 0.18, 4.32, 1.66)
    if (peak.y < 16.51) b.box(iron, k * 4.91, (17.5 - lift + 7) / 2, 0, 0.48, max(0.3, 17.5 - lift - 7), 0.77)
  }
  for (let j = 0; j < 4; j++) {
    const p = a.clone().lerp(z, (j + 0.5) / 4)
    p.y = mid.y
    b.place(p, yaw)
    rack(b, 3 + j, 0, true)
    b.light(0xff4d37, 0, 2.11, 0, 0.092, 3.96, 1.89, 0, -0.38)
    b.light(amber, 0, 0.22, 0, 2.47, 0.18, 1.98)
  }
}
export function defenders(b: Brush, e: Enemy, m: Motion) {
  switch (e.type) {
    case 'Soldier':
    case 'Guard':
      cyborg(b as Rig, e, m)
      break
    case 'Mimic':
      mouth(b, e, m)
      break
    case 'Pipe':
      coolant(b, e, m)
      break
    case 'Swarm':
      swarm(b, e, m)
      break
    case 'Halls':
      hallsHeart(b as Rig, e, m)
      break
  }
}
