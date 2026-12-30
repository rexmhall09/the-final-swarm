import type { Motion } from '../enemies/beasts'
import type { Effects } from '../render/effects'
import type { Landscape } from '../ui/map'
import { PI, TAU, V, abs, clamp, cos, distance, hash, max, min, mix, sin, smooth } from '../game/math'
import { type Brush, blend } from '../render/paint'
import type { Attack, Enemy, Run } from '../game/session'
import {
  CS,
  CX,
  NAVE,
  OUTER,
  SPINE,
  azure,
  brass,
  ember,
  gold,
  goldHot,
  navy0,
  navy1,
  navy2,
  navy3,
} from './shipPlan'

// Everything that moves inside the mothership: the power core, the streams of
// data that feed it, and the first two seconds of its death.
const zero = new V(),
  heart = new V(CX, 5.87, -CS),
  a = new V(),
  c = new V()
const white = 0xfff6dc,
  rose = 0xff84a6,
  wine = 0x8e2348,
  amber = 0xff9a52
// One colour for each attack, so a wind-up can be read before its shape is clear.
const tints: Partial<Record<Attack, number>> = {
  pulse: gold,
  nova: rose,
  rake: ember,
  call: amber,
  flood: azure,
}
const BREACH = 2.18
let ending = 0,
  spark = 0

const fract = (x: number) => x - Math.floor(x)

// A claw hinged at its root. `side` 1 stands up, -1 hangs down; `open` swings the tip outward.
function petal(
  b: Brush,
  colour: number,
  angle: number,
  r0: number,
  y0: number,
  w: number,
  h: number,
  d: number,
  open: number,
  side: number,
  lit = false,
) {
  const r = r0 + 0.5 * h * sin(open),
    y = y0 + side * 0.5 * h * cos(open)
  b.part(
    'horn',
    colour,
    r * sin(angle),
    y,
    -r * cos(angle),
    w,
    h,
    d,
    angle + PI,
    side < 0 ? PI : 0,
    side * open,
    lit,
  )
}
// A point along a bent pipe, `u` from 0 to 1 over its joints.
function along(out: V, p: number[][], u: number) {
  const n = p.length - 1,
    f = clamp(u) * n,
    j = Math.min(n - 1, Math.floor(f)),
    w = f - j
  return out.set(mix(p[j][0], p[j + 1][0], w), mix(p[j][1], p[j + 1][1], w), mix(p[j][2], p[j + 1][2], w))
}

// The power core hangs from the trunk of the ship inside six claws: a burning heart in a bud
// of dark petals, three gold rings around it and a lens below that aims its rays.
// Each attack has its own colour and its own pose.
export function core(b: Brush, e: Enemy, pose: Motion) {
  const { t, coil, act } = pose
  const dead = e.life <= 0,
    fall = dead ? clamp(ending / BREACH) : 0
  const i = dead ? 2 : e.phase,
    action = dead ? 'none' : e.action,
    busy = action !== 'none'
  const tint = tints[action] ?? gold
  const ease = coil * coil * (3 - 2 * coil)
  // What the release looks like: a quick burst that settles.
  const burst = busy && coil === 0 ? smooth(0, 0.1, act) * (1 - 0.55 * smooth(0.45, 1, act)) : 0
  const beat = 1 + 0.05 * sin(t * (2.6 + i * 1.5)) + 0.03 * sin(t * 9.1)
  let up = [0.1, 0.3, 0.52][i] + 0.035 * sin(t * 1.3) + e.hurt * 0.22,
    low = [0.14, 0.3, 0.48][i] + 0.04 * sin(t * 1.1 + 2) + e.hurt * 0.16,
    rise = 0,
    k = 1.2,
    glow = beat,
    reach = 1,
    flat = 0,
    lift = 0,
    turn = t * (0.12 + i * 0.1),
    whirl = [0.5, 0.85, 1.5][i],
    sting = 0,
    lens = 0.75 + 0.1 * sin(t * 3),
    shaft = 0.34
  switch (action) {
    case 'pulse': {
      // A hammer: the crown shuts to a point, the skirt spreads flat, the rings stack and drop.
      const n = 2 + i,
        thump = coil > 0 ? 0 : abs(sin(PI * act * n)) ** 3
      rise = coil > 0 ? 1.7 * ease : 1.7 - 3.1 * thump
      up = mix(up, -0.08, max(ease, burst))
      low = mix(low, 1.4, coil > 0 ? ease : 1 - 0.4 * thump)
      flat = coil > 0 ? ease : 1
      lift = -2.3 * (coil > 0 ? ease : 1) - 1.6 * thump
      reach = 1 + 0.5 * thump
      lens = 1 + 1.2 * (coil > 0 ? ease : thump)
      break
    }
    case 'nova':
      // Everything is pulled in tight and dark, then thrown open like a star.
      k = 1.2 - 0.26 * ease + 0.3 * burst
      up = mix(up, -0.14, ease)
      low = mix(low, -0.12, ease)
      if (coil === 0) up = low = mix(-0.14, 1.32, burst)
      glow = coil > 0 ? beat * (1 - 0.5 * ease) + 0.18 * ease * sin(t * 40) : 1 + 0.12 * burst
      reach = 1 - 0.36 * ease + 0.42 * burst
      whirl = whirl + 9 * ease
      rise = 0.25 * sin(t * 47) * ease * ease
      lens = 0.6 + 2 * burst
      break
    case 'rake': {
      // A turret: the skirt becomes a flat rotor, the rings stand up in a cage, the sting drops.
      const sign = e.cycle % 2 ? 1 : -1,
        on = coil > 0 ? ease : 1
      low = mix(low, 1.5, on)
      turn = sign * (-0.81 * (coil > 0 ? ease : 1) + 1.94 * act) + PI / 6
      flat = -on
      sting = 1.5 * on
      rise = 0.7 * on
      lens = 1 + 2.1 * on + 0.3 * sin(t * 31)
      break
    }
    case 'call': {
      // A beacon: the crown opens to a dish, the rings rise over it and the trunk lights up.
      const on = coil > 0 ? ease : 1 - 0.6 * smooth(0.3, 1, act)
      up = mix(up, 1.18, on)
      rise = 0.9 * on
      flat = on
      lift = 5.2 * on
      reach = 1 - 0.3 * on
      shaft = 0.34 + 2.3 * on * (0.8 + 0.2 * sin(t * 23))
      break
    }
    case 'flood': {
      // A mortar: the core squats, the crown gapes and blue charges climb out of it.
      const on = coil > 0 ? ease : 1 - smooth(0.5, 1, act)
      rise = -1.1 * on
      up = mix(up, 0.86, on)
      low = mix(low, 0.02, on)
      lift = 1.2 * on
      reach = 1 - 0.22 * on
      const n = 3 + i
      for (let j = 0; j < n; j++) {
        const angle = (j * TAU) / n + t * 1.7,
          shot = coil > 0 ? 0 : fract(act * n - j * 0.37)
        const y = rise + 3.4 + 2.6 * ease + (coil > 0 ? 0 : 3 + 15 * shot),
          size = coil > 0 ? 0.5 + ease : 1.5 * (1 - shot)
        b.part(
          'spike',
          azure,
          1.5 * sin(angle),
          y,
          1.5 * cos(angle),
          size * 0.8,
          size * 2.2,
          size * 0.8,
          0,
          0,
          0,
          true,
        )
      }
      break
    }
  }
  // Stunned, the bud sags open, the rings all but stop and tip, and the heart gutters.
  if (e.stun > 0 && !dead) {
    up += 0.45
    low += 0.55
    whirl *= 0.15
    glow *= 0.75 + 0.2 * sin(t * 29) * sin(t * 7)
    lens *= 0.5
    rise -= 0.4
  }
  if (dead) {
    // Its death: the bud tears open, the skirt drops away and light comes through the cracks.
    const d = fall,
      shiver = sin(t * 53) * (0.05 + 0.1 * d)
    up = 0.5 + 1.2 * d + shiver
    low = 0.5 + 0.9 * d - shiver
    glow = 1 + 1.9 * d * d + 0.25 * sin(t * 38) * d
    reach = 1 + 2.6 * d * d
    whirl = 1.5 + 9 * d
    shaft = 0.34 + 3 * d
    rise = shiver * 2
    lens = 0.6 * (1 - d)
    for (let j = 0; j < 11; j++) {
      const yaw = hash(j, 3) * TAU,
        pitch = (hash(j, 9) - 0.5) * 2.6,
        length = 30 * smooth(0.08 + 0.05 * j, 0.5 + 0.05 * j, d) * (0.8 + 0.2 * sin(t * 30 + j))
      if (length < 0.2) continue
      const r = cos(pitch) * length
      b.rod(
        white,
        0,
        rise,
        0,
        r * sin(yaw),
        rise + sin(pitch) * length,
        r * cos(yaw),
        0.35 + 1.1 * d,
        true,
        'spike',
      )
    }
  }
  const hot = busy ? max(ease, burst) : 0
  const fire = dead
    ? blend(amber, white, clamp(fall * 1.6))
    : blend(
        [gold, amber, ember][i],
        busy ? tint : white,
        busy ? 0.25 + 0.6 * hot : 0.12 * (beat - 0.92) * 6,
      )
  // Thrown open for a nova the heart is bare, so it burns a deeper rose: as pale as the rest it would be one white blob.
  const bare = action === 'nova' ? burst : 0
  const shell = action === 'nova' && coil > 0 ? blend(navy1, navy0, ease) : navy1
  const bob = e.p.y - e.home.y

  // The heart and the brass collar that carries the petals.
  // It beats: a double knock, quicker as it is worn down.
  const rate = 2.6 + i * 0.8,
    pump = dead ? 0 : max(0, sin(t * rate)) ** 8 + 0.6 * max(0, sin(t * rate - 0.7)) ** 8,
    vein = dead ? white : busy ? blend(gold, tint, 0.35 + 0.65 * hot) : i > 0 ? amber : gold
  const hs = 3.5 * glow * k * (1 + 0.05 * pump)
  b.part('orb', blend(fire, wine, 0.85 * bare), 0, rise, 0, hs, hs, hs, 0, 0, 0, true)
  if (hot > 0.05 || dead) {
    const s = 1.7 * k * (dead ? 1 + fall * 3.2 : hot) * glow
    b.part('orb', white, 0, rise, 0, s, s, s, 0, 0, 0, true)
  }
  b.part('ring', brass, 0, rise, 0, 6.5 * k, 6.5 * k, 5.2 * k, 0, 0, PI / 2)
  // Six petals over it. The core loses them as it is worn down.
  for (let j = 0; j < 6; j++) {
    const angle = (j * TAU) / 6 + (dead ? 0.3 * fall * (j % 2 ? 1 : -1) : 0)
    const lost = (i > 0 && j === 4) || (i > 1 && (j === 1 || j === 2))
    const x = sin(angle),
      z = -cos(angle)
    if (!lost) {
      petal(b, j % 2 ? shell : navy2, angle, 2.5 * k, rise + 0.3 * k, 3.1 * k, 5.7 * k, 4.4 * k, up, 1)
      // a lit seam down the back of each petal
      petal(b, blend(navy0, vein, 0.35 + 0.65 * max(pump * 0.6, hot)), angle, 2.5 * k + 0.12, rise + 0.3 * k, 0.32 * k, 5.5 * k, 4.62 * k, up, 1, true)
    }
    else b.part('dome', navy0, 2.7 * k * x, rise + 0.75 * k, 2.7 * k * z, 1.5 * k, 1.1 * k, 1.5 * k)
    b.part('orb', lost ? ember : tint, 3.25 * k * x, rise, 3.25 * k * z, 0.62, 0.62, 0.62, 0, 0, 0, true)
    // The skirt of six shorter petals below hangs between them.
    const under = angle + turn,
      drop = rise - 0.3 * k - (dead ? 11 * fall * fall * (0.6 + 0.4 * hash(j, 5)) : 0)
    petal(b, navy3, under, 2.2 * k + (dead ? 5 * fall : 0), drop, 2.5 * k, 4.1 * k, 3.5 * k, low, -1)
    if (action === 'rake')
      b.part(
        'orb',
        ember,
        4.4 * sin(under) * hot,
        rise - 1.1,
        -4.4 * cos(under) * hot,
        0.7,
        0.7,
        0.7,
        0,
        0,
        0,
        true,
      )
  }
  // Three rings. They tumble at rest, lie flat for a hammer or a beacon and stand up for a turret.
  for (let j = 0; j < 3; j++) {
    const size = (7.3 + j * 1.05) * reach * k
    const tumble =
      0.5 + 0.52 * j + 0.3 * sin(t * (0.5 + 0.13 * j) + j * 2) + (dead ? fall * sin(t * 7 + j * 2) : 0)
    const pitch = flat >= 0 ? mix(tumble, PI / 2, flat) : mix(tumble, 0, -flat)
    const yaw =
      flat < 0
        ? mix(t * whirl + j * 2.1, (j * PI) / 3 + turn, -flat)
        : t * whirl * (0.7 + 0.25 * j) + j * 2.1
    const y = rise + lift * (flat < 0 ? 0 : 1 - 0.24 * j) * (action === 'pulse' ? 0.5 + 0.5 * j : 1)
    // Only the middle ring burns at rest. All three light up in the colour of an attack, until a nova opens.
    const lit = dead || j === 1 || (hot > 0.12 && bare < 0.1)
    const colour = !lit ? brass : busy ? blend(blend(gold, tint, hot), wine, 0.6 * bare) : dead ? white : i > 0 ? amber : gold
    b.part('ring', colour, 0, y, 0, size, size, size * 0.3, yaw, e.hurt * 0.5 * (j - 1), pitch, lit)
  }
  // The sting and its lens, which stays where the rays start: 1.22 m over the floor.
  if (fall < 0.55) {
    const eye = 1.22 - e.home.y - bob,
      top = rise - 2.1 * k
    b.rod(brass, 0, top, 0, 0, eye + 0.4 - sting * 0.2, 0, 1.7 * k, false, 'taper')
    b.part('ring', navy0, 0, top - 0.5, 0, 2.5, 2.5, 3, 0, 0, PI / 2)
    b.part('orb', busy ? tint : goldHot, 0, eye, 0, 0.8 * lens, 0.8 * lens, 0.8 * lens, 0, 0, 0, true)
    b.part('cone', navy0, 0, eye + 0.9, 0, 1.5 + sting * 0.5, 1.1, 1.5 + sting * 0.5, 0, PI)
    // its vertebrae, which spread as it drops for a rake
    for (let j = 0; j < 3; j++) {
      const y = mix(top - 0.9, eye + 1.4, j / 2.4),
        s = (1.75 - j * 0.3) * (1 + 0.25 * sting)
      b.part('hex', navy2, 0, y, 0, s, 0.32, s, t * 0.4 * (j % 2 ? 1 : -1))
      b.part('cylinder', vein, 0, y - 0.24, 0, s * 0.72, 0.1, s * 0.72, 0, 0, 0, true)
    }
  }
  // A shaft of light joins it to the trunk overhead.
  const roof = 10.7 - bob
  b.part(
    'cylinder',
    busy ? tint : dead ? white : goldHot,
    0,
    (roof + rise) / 2 + 1.6,
    0,
    shaft,
    roof - rise - 3.2,
    shaft,
    0,
    0,
    0,
    true,
  )
  // A brass cage of six ribs holds the heart. It draws tight before a nova and spins as a rotor for a rake.
  const tight = action === 'nova' ? 1 - 0.16 * ease : 1,
    spin = t * 0.25 + (action === 'rake' ? (coil > 0 ? ease * ease * 3 : 3 + 9 * act) : 0),
    cage = 5.2 * k * tight
  if (fall < 0.7) {
    for (let j = 0; j < 6; j++) b.part('arc', j % 2 ? brass : navy0, 0, rise, 0, cage, cage, 2.4, spin + (j * PI) / 3, PI / 2)
    for (const s of [1, -1]) {
      b.part('cylinder', brass, 0, rise + s * 2.2 * k * tight, 0, 1.9, 0.5, 1.9)
      b.part('cylinder', vein, 0, rise + s * 2.2 * k * tight + s * 0.3, 0, 1.2, 0.12, 1.2, 0, 0, 0, true)
    }
  }
  // Four valves on its crown swell with each beat and stand open to call the guard.
  const valve = action === 'call' ? ease + burst : action === 'nova' ? -0.5 * ease : 0
  for (let j = 0; j < 4; j++) {
    if (dead && fall > 0.4) break
    const angle = (j * PI) / 2 + PI / 4,
      x = 1.65 * k * sin(angle),
      z = -1.65 * k * cos(angle),
      y = rise + 1.75 * k,
      s = 0.85 * (1 + 0.25 * pump + 0.45 * valve)
    b.part('orb', vein, x, y, z, s, s, s, 0, 0, 0, true)
    b.part('cylinder', brass, x * 1.08, y + 0.45 * s, z * 1.08, 0.85, 0.3 + 0.5 * max(0, valve), 0.85, angle, 0, 0.35)
  }
  // Six arteries run from the trunk overhead down to the collar, bowing out between the petals. Light runs down
  // them with each beat; before a nova it drains back up, before a flood it races down blue, and a hammer makes
  // them swell.
  const H = roof - rise,
    flow = action === 'nova' ? -0.4 - ease : action === 'flood' ? 1.4 + 1.6 * ease : action === 'call' ? 1 + ease : 0.55,
    swell = action === 'pulse' ? (coil > 0 ? ease : 1) * (0.25 + 0.35 * pump) : 0.12 * pump
  const pipe = [
    [3.45 * k, rise + 0.2],
    [4.05 * k, rise + 0.38 * H],
    [3.15 * k, rise + 0.74 * H],
    [1.5, roof + 0.1],
  ]
  for (let j = 0; j < 6; j++) {
    const angle = (j * TAU) / 6 + PI / 6 + (dead ? 0.2 * fall * (j % 2 ? 1 : -1) : 0),
      sx = sin(angle),
      sz = -cos(angle),
      torn = dead && fall > 0.15 + 0.1 * (j % 3),
      p = pipe.map(([r, y]) => [r * sx, y, r * sz])
    if (torn) {
      // torn loose, it hangs from the trunk and swings
      const sway = sin(t * 3 + j) * 0.5
      p[0] = [p[2][0] * 1.3 + sway, rise - 1.5 + 3 * fall, p[2][2] * 1.3]
      p[1] = [(p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2, (p[0][2] + p[2][2]) / 2]
    }
    const w = (j % 2 ? 0.62 : 0.78) * (1 + swell)
    for (let q = 0; q < 3; q++) b.rod(j % 2 ? navy1 : navy0, p[q][0], p[q][1], p[q][2], p[q + 1][0], p[q + 1][1], p[q + 1][2], w)
    for (let q = 1; q < 3; q++) b.part('orb', brass, p[q][0], p[q][1], p[q][2], w * 1.35)
    b.part('cylinder', brass, p[0][0], p[0][1], p[0][2], w * 1.6, 0.5, w * 1.6)
    // the pulse of light along it
    const u = fract(-t * flow * 0.5 + j / 6)
    along(a, p, 1 - u)
    along(c, p, 1 - u - 0.07)
    b.rod(action === 'flood' && busy ? azure : vein, a.x, a.y, a.z, c.x, c.y, c.z, w * 1.15, true)
  }
}

// Where the streams of data turn, for each map: x, y, z, a seed.
const streams = new WeakMap<Landscape, Float32Array>()
function anchors(m: Landscape) {
  let list = streams.get(m)
  if (!list) {
    const out: number[] = []
    for (let d = 26, n = 0; d < 716 + OUTER; d += 31, n++) {
      const side = n % 2 ? 1 : -1,
        q = m.along(d, side * (11 + hash(n, 7) * 9))
      out.push(q.x, 5.5 + hash(n, 4) * 8, q.z, n)
    }
    streams.set(m, (list = new Float32Array(out)))
  }
  return list
}
// A point on the looping path of one stream.
function path(out: V, x: number, y: number, z: number, n: number, u: number, wide: number) {
  return out.set(
    x + wide * (7 * sin(u + n) + 2.3 * sin(u * 2.7 + n * 3)),
    y + wide * (2.3 * sin(u * 1.6 + 1 + n) + 0.9 * sin(u * 4.1)),
    z + wide * (7 * cos(u * 1.3 + n * 2) + 2.1 * cos(u * 3.1)),
  )
}

// Called for every frame in the ship, after the actors, with the brush at the origin.
export function shipMotion(g: Run, b: Brush, fx: Effects, t: number) {
  ending = g.ending
  const p = g.p,
    near = distance(p, heart),
    d = clamp(ending / BREACH)
  b.place(zero)
  // Data swarms: ribbons of gold dashes that loop out over the drop and back across the decks.
  const list = anchors(g.map),
    tick = Math.floor(t * 7)
  for (let f = 0; f < list.length; f += 4) {
    const x = list[f],
      y = list[f + 1],
      z = list[f + 2],
      n = list[f + 3]
    const far = (x - p.x) ** 2 + (z - p.z) ** 2
    if (far > 60 * 60) continue
    const colour = n % 4 === 2 ? azure : gold,
      wide = 1 + d * 1.6
    for (let j = 0; j < 34; j++) {
      if (hash(j + n * 40, tick) < 0.14) continue
      const u = t * (0.3 + d) + j * 0.05 + hash(j, n) * 0.022,
        length = 0.035 + 0.05 * hash(j, n + 9)
      path(a, x, y, z, n, u, wide)
      path(c, x, y, z, n, u + length, wide)
      b.rod(
        d > 0 ? blend(colour, ember, d) : colour,
        a.x,
        a.y,
        a.z,
        c.x,
        c.y,
        c.z,
        0.08 + 0.07 * hash(j, 2),
        true,
        'box',
      )
    }
  }
  // Pulses run north along the spine of the nave, towards the heart.
  for (let j = 0; j < 6 && !ending; j++) {
    const s = NAVE[0] + ((t * 17 + j * 31.5) % (NAVE[1] - NAVE[0]))
    if (abs(-s - p.z) > 95) continue
    b.part('orb', goldHot, 0, SPINE - 1.5, -s, 1.25, 1.25, 1.25, 0, 0, 0, true)
    b.light(gold, 0, SPINE - 1.5, -s + 3.2, 0.36, 0.3, 5)
  }
  if (near > 112) return
  const boss = g.foes.find((e) => e.boss),
    alive = boss && boss.life > 0
  // The heart draws data in from the whole chamber, and bands of light come down its trunk.
  for (let j = 0; j < 90; j++) {
    // Six arms spiral in from the ribs, each a file of dashes following one another.
    const arm = j % 6,
      life = fract(t * 0.06 + j / 90 + arm * 0.37),
      angle = (arm * TAU) / 6 + life * 4.4 + t * 0.08
    const r = (alive ? mix(48, 5.5, life ** 0.75) : 10 + 36 * hash(j, 6)) + d * d * 40 * hash(j, 8),
      y = mix(9 + 4 * arm, 5.9, alive ? life * life : 0) + 0.5 * sin(j * 1.7) - d * 9 * hash(j, 4)
    if (hash(j, tick) < 0.1) continue
    const turn = 1.1 / r
    b.rod(
      d > 0 ? ember : j % 5 ? gold : azure,
      CX + r * sin(angle),
      y,
      -CS + r * cos(angle),
      CX + (r - 0.3) * sin(angle + turn),
      y - 0.1,
      -CS + (r - 0.3) * cos(angle + turn),
      0.09 + 0.06 * hash(j, 5),
      true,
      'box',
    )
  }
  if (alive) {
    const charge = boss.action !== 'none' && boss.elapsed < boss.windup ? boss.elapsed / boss.windup : 0
    for (let j = 0; j < 3; j++) {
      const y = 16.4 + 27 * (1 - fract(t * (0.3 + 0.9 * charge) + j / 3)),
        girth = 4.6 + 1.84 * ((y - 15.2) / 40.8)
      b.part('cylinder', tints[boss.action] ?? goldHot, CX, y, -CS, girth, 0.4, girth, 0, 0, 0, true)
    }
    if (near < 70)
      fx.halo(boss.p, tints[boss.action] ?? gold, 15 + 5 * charge + sin(t * 2.6), 0.26 + 0.2 * charge)
  }
  if (!ending) return
  // The first two seconds of the end: the chamber shakes, arcs jump to the claws,
  // rings of light cross the floor and the glare grows until nothing else is left.
  g.shake = max(g.shake, 0.1 + 0.3 * d)
  const at = boss ? boss.p : heart
  fx.halo(at, white, 18 + 70 * d * d, 0.45 + 0.5 * d)
  for (let j = 0; j < 3; j++) {
    const ring = fract(ending * 1.3 + j / 3)
    fx.circle(g, a.set(CX, 0.25, -CS), j ? gold : white, 5 + 62 * ring, (1 - ring) * (0.4 + 0.5 * d))
  }
  for (let j = 0; j < 6; j++) {
    if (hash(j, Math.floor(t * 19)) > 0.35 + 0.5 * d) continue
    const angle = (j * TAU) / 6 + PI / 6,
      kink = hash(j, Math.floor(t * 31)) - 0.5
    a.set(CX + 4.2 * sin(angle), 12.6, -CS - 4.2 * cos(angle))
    c.set(CX + 3.4 * sin(angle + kink), at.y + 4 + 3 * kink, -CS - 3.4 * cos(angle + kink))
    fx.line(a, c, white, 0.3, 0.85)
    fx.line(c, at, goldHot, 0.4, 0.85)
  }
  if (t - spark > 0.09 || t < spark) {
    spark = t
    const angle = hash(Math.floor(t * 11), 3) * TAU,
      r = 3 + 9 * hash(Math.floor(t * 11), 5)
    g.sparks(
      a.set(at.x + r * sin(angle), at.y + 4 * sin(angle * 3), at.z + r * cos(angle)),
      d > 0.5 ? white : gold,
      9,
      9 + 9 * d,
    )
  }
}

// Lights for the view to add each frame: the heart, its lens while it aims, and the lamps of
// the arks and gates near the scavenger. `lamp` takes a position, colour, radius and power.
const fixed = new WeakMap<Landscape, { p: V; c: number; r: number }[]>()
export function shipLamps(
  g: Run,
  t: number,
  lamp: (p: V, c: number, radius: number, power: number) => void,
) {
  let list = fixed.get(g.map)
  if (!list) {
    list = []
    for (const q of g.map.props) {
      if (q.kind === 'pod')
        list.push({ p: new V(q.p.x, q.p.y + q.h * 0.5, q.p.z), c: q.seed % 6 ? gold : azure, r: 7 + q.w })
      if (q.kind === 'garden') list.push({ p: new V(q.p.x, 5.6, q.p.z), c: 0xffe2a4, r: 17 })
      if (q.kind === 'iris') list.push({ p: new V(q.p.x, q.h, q.p.z), c: gold, r: q.w * 0.75 })
    }
    fixed.set(g.map, list)
  }
  for (const l of list) {
    const far = distance(l.p, g.p)
    if (far < l.r + 26) lamp(l.p, l.c, l.r, 0.62 * (1 - smooth(l.r + 12, l.r + 26, far)))
  }
  const boss = g.foes.find((e) => e.boss)
  if (!boss || distance(boss.p, g.p) > 90) return
  const d = clamp(g.ending / BREACH)
  if (boss.life <= 0) return lamp(boss.p, white, 40 + 50 * d, 1.4 + 2.4 * d)
  const charge = boss.action !== 'none' ? min(1, boss.elapsed / boss.windup) : 0,
    tint = tints[boss.action] ?? gold
  lamp(boss.p, tint, 34 + 8 * charge, 1.05 + 0.1 * sin(t * 2.6) + 0.85 * charge)
  if (charge > 0) lamp(c.set(boss.p.x, 1.4, boss.p.z).clone(), tint, 13, 1.3 * charge)
}
