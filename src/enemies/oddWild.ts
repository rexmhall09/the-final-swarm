import type { Motion } from './beasts'
import { type Rig, bump, leg, pace, snap, step } from './beastKit'
import { PI, TAU, abs, clamp, cos, max, mix, sin, smooth } from '../game/math'
import { blend, bone, ink, iron, sides, steel } from '../render/paint'
import type { Enemy } from '../game/session'

// The odd kinds that are flesh, stone and leaf (oddities.ts): the cave listener, the walking stone, the drone snapper.

const pale = 0xb3a69c,
  back = 0x7d7480,
  belly = 0xd6c8b6,
  vein = 0x9c6d6e,
  inner = 0xc4727a,
  gum = 0x7c2f3c

// Cave listener: a long pale hound that has never seen light. Where eyes would be there is smooth skin; above it stand
// two ears as big as its head, ribbed like a bat's. What it knows can be read off them. They swivel each on its own
// while it has nothing, both snap forward at a sound, and they lie back flat as it goes for it.
export function listener(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, hurt, dead } = m,
    ground = -e.height,
    keen = (e.keen ?? 0) > 0 && !!e.heard && e.stun <= 0 && !dead ? 1 : 0,
    lunge = e.action === 'lunge',
    w = lunge ? smooth(0, 1, coil) : 0,
    fly = lunge && act > 0 ? bump(act, 0, 0.95) : 0,
    dazed = e.stun > 0 && !dead ? smooth(0, 0.4, e.stun) : 0,
    click = m.pop,
    fall = smooth(0, 0.4, dead),
    gone = smooth(0.7, 1, dead),
    ph = e.stride * pace(0.62),
    breath = sin(t * 2.1) * 0.03
  b.push(0, 0, 0, 0, 0, 0, 1 - gone * 0.85)
  // The trunk: deep in the chest and tucked at the loin, slung between shoulder blades that stand up as it creeps.
  b.push(
    clamp(m.turn * 0.03, -0.12, 0.12),
    0.06 + abs(sin(ph)) * 0.07 * e.move - w * 0.42 + fly * 0.25 - dazed * 0.42 - fall * 0.72,
    w * 0.35 - fly * 0.2,
    0,
    -w * 0.12 + fly * 0.22 + hurt * 0.1,
    sin(ph) * 0.05 * e.move + fall * 1.25,
  )
  b.aim('limb', pale, 0, 0.02, 0.35, 0, 0.02, 1, 0, -1, 0, 1.02 + breath, 1.9, 0.98)
  b.part('orb', pale, 0, 0.08, -0.42, 1.16 + breath, 1.12, 1.1)
  b.part('orb', belly, 0, -0.2, -0.36, 0.86, 0.74, 0.96)
  b.part('orb', pale, 0, 0.02, 1.02, 0.84, 0.82, 0.9)
  // Grey over the back, where the wet runs off it, blotched down to the flanks.
  b.aim('limb', back, 0, 0.2, 0.35, 0, 0.0, 1, 0, 1, 0, 0.86, 1.86, 0.74)
  b.part('orb', back, 0, 0.26, -0.38, 0.98, 0.84, 0.98)
  b.part('orb', back, 0, 0.16, 1.02, 0.72, 0.64, 0.86)
  // Every knuckle of its spine shows, and its ribs.
  for (let i = 0; i < 9; i++) {
    const u = i / 8
    b.part(
      'orb',
      blend(pale, bone, 0.5),
      0,
      0.6 - abs(u - 0.25) * 0.34 + (w - fly) * 0.05 * sin(u * PI),
      -0.78 + u * 1.95,
      0.17 - u * 0.05,
      0.15,
      0.2,
    )
  }
  for (const k of sides)
    for (let i = 0; i < 4; i++)
      b.part(
        'arc',
        blend(pale, vein, 0.4),
        k * (0.44 - i * 0.03),
        -0.02,
        -0.52 + i * 0.27,
        0.24,
        0.95 - i * 0.08,
        0.7,
        PI / 2 + k * 0.12,
        k * 0.25,
      )
  // What the company fitted when it found it: a collar, with a lamp for the handlers it no longer has.
  b.part('ring', iron, 0, 0.18, -0.88, 0.94, 0.94, 1.1, 0, 0, 0.5)
  b.part('orb', keen ? 0xff7a4a : 0x7fb9c9, 0, -0.32, -1.04, 0.14, 0.14, 0.12, 0, 0, 0, true)
  b.rod(ink, 0.3, 0.52, -0.8, 0.5, 0.76, -0.4 + m.lagZ * 0.2, 0.05)
  // The head, carried low on a long neck. Casting about, it swings slowly; with a sound to go on, it is dead still.
  const cast = (1 - keen) * (1 - dazed) * (1 - fall),
    hx = sin(t * 0.8) * 0.16 * cast,
    hy = 0.16 - w * 0.16 + fly * 0.12 - dazed * 0.32,
    hz = -1.42 - keen * 0.12 + w * 0.3 - fly * 0.3
  b.limb(pale, 0, 0.18, -0.72, hx * 0.6, hy + 0.02, hz + 0.3, 0.68, pale)
  const gape = clamp(click * 0.3 + w * 0.5 + fly * 1.1 + dazed * 0.25 + dead * 0.5 + 0.06)
  b.push(
    hx,
    hy,
    hz,
    sin(t * 0.8) * 0.45 * cast + dazed * sin(t * 13) * 0.35,
    m.gaze * 0.6 - w * 0.1 + fly * 0.1 - dazed * 0.35,
    sin(t * 0.53) * 0.12 * cast + dazed * 0.4 * sin(t * 6),
  )
  b.part('orb', pale, 0, 0.04, 0.02, 0.74, 0.62, 0.8)
  // The muzzle is long and blunt, and the brow runs down into it without a mark where eyes should be.
  b.aim('limb', pale, 0, -0.02, -0.4, 0, -0.1, -1, 0, 1, 0, 0.52, 0.86, 0.46)
  b.aim('limb', back, 0, 0.12, -0.22, 0, -0.14, -1, 0, 1, 0, 0.4, 0.9, 0.26)
  b.part('orb', back, 0, 0.17, 0.06, 0.62, 0.42, 0.72)
  for (const k of sides) {
    // Slits at the end of the muzzle, and folds of skin grown over where the eyes were.
    b.aim('box', ink, k * 0.075, 0.03, -0.83, k * 0.5, 1, 0, 0, 0, -1, 0.03, 0.1, 0.05)
    b.part('orb', blend(back, ink, 0.35), k * 0.27, 0.08, -0.22, 0.12, 0.1, 0.24, k * 0.3)
    b.part('orb', blend(pale, back, 0.5), k * 0.27, 0.12, -0.2, 0.16, 0.07, 0.3, k * 0.3)
    b.box(blend(gum, ink, 0.4), k * 0.2, -0.13, -0.5, 0.03, 0.03, 0.56, k * 0.12)
  }
  for (let j = -2; j <= 2; j++)
    b.aim('spike', bone, j * 0.09, -0.16, -0.8 + abs(j) * 0.07, 0, -1, 0.1, 0, 0, -1, 0.06, 0.2, 0.06)
  b.push(0, -0.14, 0.02, 0, -gape * 0.72)
  b.aim('limb', belly, 0, -0.08, -0.36, 0, -0.02, -1, 0, 1, 0, 0.42, 0.82, 0.2)
  b.part('orb', gum, 0, 0.0, -0.36, 0.32, 0.09, 0.66)
  for (let j = -2; j <= 2; j++)
    b.aim('spike', bone, j * 0.08, 0.05, -0.74 + abs(j) * 0.07, 0, 1, 0, 0, 0, -1, 0.055, 0.17, 0.055)
  b.pop()
  if (click > 0.1 || fly > 0.1)
    b.part('orb', blend(gum, 0xbfe9ff, click), 0, -0.14, -0.3, 0.3, 0.16, 0.4, 0, 0, 0, click > 0.3)
  for (const k of sides) {
    // An ear: a cup on five ribs, the lit inside facing the way it listens.
    const flat = clamp(w * 1.1 + fly * 1.2 + dazed * 0.6 + fall),
      swing = cast * (0.55 * sin(t * (k > 0 ? 1.7 : 1.23) + k) + 0.2 * sin(t * 4.1 * k)),
      twitch = 0.08 * bump((t * 0.7 + k * 0.3) % 1, 0, 0.1)
    b.push(
      k * 0.27,
      0.28,
      0.06,
      k * (0.5 - keen * 0.42) + swing,
      -flat * 1.35 + keen * 0.22 * (1 - flat),
      -k * (0.42 + 0.2 * flat - keen * 0.12 + twitch),
      1 + click * 0.06,
    )
    b.part('orb', back, 0, 0.04, 0, 0.26, 0.3, 0.26)
    b.part('orb', blend(back, vein, 0.2), 0, 0.56, 0.05, 0.72, 1.1, 0.16)
    b.aim('cone', blend(back, vein, 0.2), 0, 1.1, 0.04, k * 0.3, 1, 0, 0, 0, -1, 0.34, 0.36, 0.12)
    b.part('orb', inner, 0, 0.55, -0.02, 0.6, 0.96, 0.12)
    b.part('orb', gum, 0, 0.32, -0.06, 0.24, 0.4, 0.08)
    for (let j = -2; j <= 2; j++)
      b.rod(
        blend(inner, bone, 0.45),
        j * 0.03,
        0.14,
        -0.055,
        j * 0.12,
        0.94 - j * j * 0.07,
        -0.06,
        0.03,
        false,
        'taper',
      )
    b.pop()
  }
  b.pop()
  const hips = sides.map((k) => b.out(k * 0.42, 0.22, -0.55)),
    haunch = sides.map((k) => b.out(k * 0.34, 0.1, 1.02)),
    tail = b.out(0, 0.12, 1.42)
  b.pop()
  // A short bald tail, trailing.
  const tx = tail.x + m.lagX * 0.4 + sin(t * 1.4) * 0.12,
    ty = max(ground + 0.1, tail.y - 0.16)
  b.limb(back, tail.x, tail.y, tail.z - 0.1, tx, ty, tail.z + 0.42, 0.22, back)
  b.rod(
    pale,
    tx,
    ty,
    tail.z + 0.42,
    tx + m.lagX * 0.5 + sin(t * 1.4 - 0.7) * 0.2,
    max(ground + 0.08, ty - 0.24),
    tail.z + 1.0,
    0.13,
    false,
    'cone',
  )
  // The long arms go in front and the knees stand above the back. Each hand is three hooked fingers.
  for (const [i, k] of sides.entries()) {
    const f = step(ph + i * PI, 0.62, 0.42, e.move)
    let x = k * (0.74 + 0.2 * dazed),
      y = ground + f.y,
      z = -1.02 + f.z
    x = mix(x, k * 0.52, fly)
    y = mix(y, 0.1, fly)
    z = mix(z, -2.25, fly)
    z = mix(z, -0.8, w)
    x = mix(x, hips[i].x + k * 0.35, fall)
    y = mix(y, ground + 0.1 + (k > 0 ? 0.5 * (1 - fall) : 0), fall)
    leg(b, back, pale, back, hips[i], x, y + 0.08, z, 0.98, 1.08, k * 0.9, 1.2, 0.5, 0.31, 0.2)
    b.part('orb', blend(pale, vein, 0.3), x, y + 0.07, z, 0.26, 0.17, 0.3)
    for (let j = -1; j <= 1; j++)
      b.claw(ink, x + j * 0.09, y + 0.05, z - 0.1, j * 0.35, -0.12, -1, 0, -1, 0, 0.36, 0.08)
    const h = step(ph + (1 - i) * PI, 0.5, 0.3, e.move)
    let hx2 = k * 0.52,
      hy2 = ground + h.y,
      hz2 = 1.12 + h.z
    hz2 = mix(hz2, 2.0, fly)
    hy2 = mix(hy2, -0.3, fly)
    hx2 = mix(hx2, haunch[i].x + k * 0.2, fall)
    leg(b, back, pale, back, haunch[i], hx2, hy2 + 0.08, hz2, 0.72, 0.8, k * 0.5, 0.7, -1, 0.36, 0.17)
    b.part('orb', blend(pale, vein, 0.3), hx2, hy2 + 0.06, hz2 - 0.08, 0.2, 0.14, 0.36)
    for (let j = -1; j <= 1; j += 2)
      b.claw(ink, hx2 + j * 0.06, hy2 + 0.05, hz2 - 0.22, j * 0.3, -0.15, -1, 0, -1, 0, 0.22, 0.06)
  }
  b.pop()
}

const rock = [0x74736d, 0x83807a, 0x66685f],
  lichen = 0x83876a,
  turf = 0x56653a,
  hollow = 0x15191d,
  ember = 0xffc27a

// Walking stone: one of the ring until nobody is looking. It is only ever seen stopped, in whatever it was doing: far
// off a stone like the rest, nearer with its arms coming away from its sides, and close with both of them up. Nothing
// about it moves while it can be seen, so none of this is drawn with the clock.
export function stone(b: Rig, e: Enemy, m: Motion) {
  const ground = -e.height,
    c = rock[e.uid % 3],
    dark = blend(c, ink, 0.3),
    light = blend(c, bone, 0.1),
    // How far it has got, 0 a stone in the grass to 1 with its arms over them.
    near = e.hidden ? 0 : clamp(e.special),
    open = smooth(0.05, 0.4, near),
    raise = smooth(0.5, 0.95, near),
    blow = e.action === 'crush' && m.act > 0 ? snap(m.act * 2) : 0,
    lean = (e.uid % 5) * 0.03 - 0.06
  if (m.dead > 0) b.scatter(smooth(0, 0.8, m.dead), 2, 1.2, 7, e.p.y + ground + 0.16, smooth(0.8, 1, m.dead) * 0.9)
  // The hollow it left in the grass, or the tuft at its foot.
  if (!open) b.part('ico', turf, 0, ground + 0.02, 0, 2, 0.36, 1.5)
  b.push(0, 0, 0, 0, -open * 0.12 - blow * 0.35, lean + open * 0.05 * (e.uid % 2 ? 1 : -1))
  // Two faces of the one stone, as the others in the ring are, and a broken shoulder.
  b.box(c, 0, -0.02, 0, 1.24, 2.5, 0.74, 0.08, 0.02)
  b.box(light, 0.03, 0.18, 0.01, 1.06, 2.62, 0.7, -0.12, -0.03, 0.03)
  b.box(dark, 0, -0.62, 0.02, 1.36, 1.34, 0.66, 0.22, 0.02, -0.03)
  b.box(c, -0.18, 1.42, 0, 0.66, 0.42, 0.56, 0.2, 0.3)
  b.part('ico', lichen, 0.3, 0.3, -0.37, 0.42, 0.34, 0.035)
  b.part('ico', lichen, -0.4, -0.72, -0.37, 0.36, 0.24, 0.035)
  // The rings someone cut in it once. The middle one has gone in deeper than it was cut.
  for (const [i, r] of [0.62, 0.42, 0.22].entries())
    b.part('ring', blend(dark, hollow, 0.35), 0, -0.12, -0.375 - i * 0.005, r, r, 0.12)
  if (open > 0) {
    // A face, where the weathering looked like one: two holes and a crack, with something burning a long way in.
    const jaw = 0.1 + 0.34 * raise
    for (const k of sides) {
      b.part('oct', hollow, k * 0.23, 0.82, -0.35, 0.28, 0.3 * open, 0.16, 0, k * 0.25)
      b.part('orb', ember, k * 0.23, 0.81, -0.4, 0.09 * open, 0.09 * open, 0.05, 0, 0, 0, true)
      b.box(light, k * 0.24, 1.03, -0.38, 0.36, 0.13, 0.2, 0, k * (0.1 + 0.22 * raise))
    }
    b.box(hollow, 0, 0.42, -0.37, 0.5, jaw, 0.1, 0, 0.05)
    for (let j = -2; j <= 2; j++)
      b.aim('spike', light, j * 0.1, 0.42 + jaw * 0.36, -0.4, 0, -1, 0, 0, 0, -1, 0.1, 0.1 + jaw * 0.35, 0.08)
    // Arms of broken pieces that do not quite touch one another.
    for (const k of sides) {
      const up = raise * (k > 0 ? 1 : 0.86),
        sx = k * (0.62 + 0.16 * open),
        ex = k * (0.72 + 0.42 * open),
        ey = 0.1 + 1.0 * up - blow * 0.75,
        ez = -0.12 - 0.34 * open - blow * 0.2,
        hx = k * mix(0.72, 0.62, open),
        hy = mix(-0.62, 1.72, up) - blow * 1.75,
        hz = mix(-0.1, -1.1, open) - 0.2 * up - blow * 0.4
      b.part('oct', dark, sx, 0.62, -0.04, 0.52, 0.5, 0.52, 0, k * 0.4)
      b.aim(
        'box',
        c,
        (sx + ex) / 2,
        (0.62 + ey) / 2,
        ez * 0.5,
        ex - sx || 0.01,
        ey - 0.62,
        ez,
        0,
        0,
        -1,
        0.34,
        0.6,
        0.34,
      )
      b.aim(
        'box',
        light,
        (ex + hx) / 2,
        (ey + hy) / 2,
        (ez + hz) / 2,
        hx - ex,
        hy - ey,
        hz - ez,
        k,
        0,
        0,
        0.3,
        0.84,
        0.32,
      )
      b.part('oct', c, hx, hy, hz, 0.5, 0.44, 0.5, k * 0.3)
      for (let j = -1; j <= 1; j++)
        b.aim(
          'spike',
          dark,
          hx + j * 0.15,
          hy + 0.14 - up * 0.02,
          hz - 0.18,
          j * 0.3,
          0.35 - up * 0.7,
          -1,
          0,
          1,
          0,
          0.15,
          0.42,
          0.13,
        )
    }
  }
  b.pop()
  // It has torn itself off at the foot, and walks on the two halves of the break.
  if (open > 0)
    for (const k of sides) {
      const fore = k * (e.uid % 2 ? 0.26 : -0.26) * open
      b.box(dark, k * 0.36, ground + 0.22, fore, 0.5, 0.5, 0.62, k * 0.1, 0, fore * 0.2)
      b.part('ico', turf, k * 0.36, ground + 0.06, fore, 0.72, 0.2, 0.8)
    }
  b.scatter(0)
}

const leaf = 0x3f6b4a,
  leafLit = 0x6f9a55,
  stalk = 0x35543f,
  flesh = 0xb23a6a,
  fleshLit = 0xe8589a,
  nectar = 0xffd27a

/** Where the tongue leaves the snapper's mouth, and its head's turn towards what it is after: used by the drawing alone. */
// Drone snapper: a trap on a stalk over a cage of ribs. What it has swallowed can be seen turning in the cage. It rears
// and opens before it strikes; the tongue goes out along the line it was aimed on and comes back with the drone.
export function snapper(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, hurt, dead } = m,
    ground = -e.height,
    grip = e.action === 'grip',
    spit = e.action === 'volley',
    w = grip || spit ? smooth(0, 1, coil) : 0,
    out = grip && act > 0 ? 1 - smooth(0.25, 1, act) : 0,
    gulp = grip && act > 0.7 ? bump(act, 0.7, 1) : 0,
    kick = spit && act > 0 ? bump(act, 0, 0.6) : 0,
    full = e.belly?.length ?? 0,
    wilt = smooth(0, 0.6, dead),
    gone = smooth(0.7, 1, dead),
    sway = (1 - wilt) * (e.stun > 0 ? 2.2 : 1)
  b.push(0, 0, 0, 0, 0, 0, 1 - gone * 0.9)
  // Roots that have gone through the floor, and the broad leaves lying round them.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3
    b.limb(stalk, cos(a) * 0.35, ground + 0.5, sin(a) * 0.35, cos(a) * 1.5, ground + 0.05, sin(a) * 1.5, 0.34, stalk)
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU,
      l = 1.9 + 0.3 * sin(i * 2.7),
      lift = (0.42 + 0.05 * sin(t * 1.1 + i)) * (1 - wilt * 0.9),
      ca = cos(a),
      sa = sin(a)
    let x = ca * 0.4,
      y = ground + 0.3,
      z = sa * 0.4
    for (let j = 1; j <= 3; j++) {
      const f = j / 3,
        X = ca * (0.4 + l * f),
        Y = ground + 0.18 + sin(f * PI * 0.92) * l * lift,
        Z = sa * (0.4 + l * f),
        wide = [0.62, 0.86, 0.5][j - 1]
      b.aim(
        'orb',
        j % 2 ? leaf : blend(leaf, leafLit, 0.4),
        (x + X) / 2,
        (y + Y) / 2,
        (z + Z) / 2,
        X - x,
        Y - y,
        Z - z,
        0,
        1,
        0,
        wide,
        l / 2.3,
        0.1,
      )
      b.rod(leafLit, x, y + 0.04, z, X, Y + 0.05, Z, 0.055)
      x = X
      y = Y
      z = Z
    }
  }
  // The cage: ribs from a collar at the root to a collar at the throat, with the light of what it digests inside.
  const swell = 1 + 0.035 * sin(t * 2.2) + full * 0.05 + gulp * 0.12,
    top = 0.12 - wilt * 0.9
  b.part('orb', stalk, 0, ground + 0.42, 0, 1.3, 0.8, 1.3)
  b.part(
    'orb',
    blend(flesh, nectar, full ? 0.5 + 0.2 * sin(t * 4) : 0.1),
    0,
    ground + 0.62,
    0,
    1.02,
    0.5,
    1.02,
    0,
    0,
    0,
    full > 0,
  )
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.17,
      ca = cos(a),
      sa = sin(a)
    let px = ca * 0.55,
      py = ground + 0.6,
      pz = sa * 0.55
    for (let j = 1; j <= 4; j++) {
      const f = j / 4,
        r = (0.55 - 0.2 * f + 0.52 * sin(f * PI)) * swell * (1 + wilt * 0.7 * sin(f * PI)),
        X = ca * r,
        Y = mix(ground + 0.6, top, f),
        Z = sa * r
      b.rod(i % 3 ? stalk : blend(stalk, flesh, 0.55), px, py, pz, X, Y, Z, 0.17 - 0.02 * j, false, 'limb')
      if (j === 2) b.aim('spike', bone, X * 1.08, Y, Z * 1.08, ca, 0.35, sa, 0, 1, 0, 0.08, 0.24, 0.08)
      px = X
      py = Y
      pz = Z
    }
  }
  b.part('ring', stalk, 0, top, 0, 0.82, 0.82, 1.8, 0, 0, PI / 2)
  // The neck, a swallow going down it.
  const nx = sin(t * 0.9 + e.seed) * 0.1 * sway,
    hy = 0.86 + w * 0.34 - out * 0.1 - wilt * 1.7 - kick * 0.1,
    hz = -0.12 + w * 0.42 - out * 0.35 - kick * 0.3 - wilt * 0.9
  b.limb(stalk, 0, top, 0, nx * 0.5, mix(top, hy, 0.55), hz * 0.3 + 0.14, 0.5 + gulp * 0.3, stalk)
  b.limb(stalk, nx * 0.5, mix(top, hy, 0.55), hz * 0.3 + 0.14, nx, hy, hz, 0.42 + gulp * 0.12, stalk)
  // The trap: two lobes on a hinge at the back, green outside, wet and red in, each with a comb of teeth.
  const open = clamp(
    0.2 +
      0.05 * sin(t * 1.6) +
      w * 0.85 +
      out * 0.6 +
      kick * 0.5 +
      hurt * 0.25 -
      gulp * 0.4 +
      (e.stun > 0 ? 0.3 : 0) +
      wilt * 0.5,
    0.05,
    1.15,
  )
  b.push(
    nx,
    hy,
    hz,
    sin(t * 0.7) * 0.14 * sway * (1 - w),
    m.gaze * 0.9 + w * 0.24 - out * 0.1 - wilt * 0.9 + hurt * 0.2,
    nx,
  )
  b.part('orb', flesh, 0, 0.02, 0.02, 0.62, 0.5, 0.56)
  for (const k of sides) {
    b.push(0, 0, 0.08, 0, k * open * 0.8)
    b.part('orb', leaf, 0, k * 0.17, -0.66, 1.5, 0.42, 1.62)
    b.part('orb', blend(leaf, leafLit, 0.55), 0, k * 0.28, -0.6, 1.1, 0.3, 1.2)
    b.part('orb', flesh, 0, k * 0.07, -0.68, 1.3, 0.3, 1.42)
    b.part('orb', fleshLit, 0, k * 0.02, -0.66, 0.74, 0.22, 0.9)
    for (let j = -2; j <= 2; j++)
      b.part('orb', nectar, j * 0.2, k * -0.09, -0.72 + abs(j) * 0.1, 0.08, 0.07, 0.08, 0, 0, 0, true)
    // The teeth stand out round the rim, longest in front, and lace into the other lobe's.
    for (let j = 0; j < 9; j++) {
      const a = -1.25 + (j / 8) * 2.5 + k * 0.08,
        x = sin(a) * 0.72,
        z = -0.66 - cos(a) * 0.78
      b.aim(
        'spike',
        bone,
        x,
        k * -0.06,
        z,
        sin(a) * 0.5,
        -k,
        -cos(a) * 0.5,
        sin(a),
        0,
        -cos(a),
        0.09,
        0.32 + 0.16 * cos(a),
        0.09,
      )
    }
    b.pop()
  }
  const mouth = b.world(0, 0, -0.5)
  b.pop()
  // Feelers that stand up at a drone coming near.
  for (const k of sides) {
    const x = nx + k * 0.3,
      up = hy + 0.95 + w * 0.3 - wilt * 0.8
    b.rod(stalk, x, hy + 0.2, hz + 0.2, x + k * 0.35, up, hz + 0.3 + sin(t * 1.9 + k) * 0.12, 0.05)
    b.part('orb', fleshLit, x + k * 0.35, up, hz + 0.3 + sin(t * 1.9 + k) * 0.12, 0.15, 0.15, 0.15, 0, 0, 0, true)
  }
  b.pop()
  if (!grip || act <= 0 || act > 0.99) return
  // The tongue, out in the first quarter and home over the rest, knotted along its length.
  const end = e.locked
      ? e.locked.p.clone()
      : mouth.clone().lerp(e.target, act < 0.25 ? act * 4 : 1 - (act - 0.25) / 0.75),
    k = mouth.clone()
  if (act < 0.25) end.lerpVectors(mouth, e.target, smooth(0, 0.2, act))
  b.place(mouth.clone().setScalar(0))
  let last = k
  for (let i = 1; i <= 9; i++) {
    const f = i / 9,
      q = k.clone().lerp(end, f)
    q.y += sin(f * PI) * 0.35 + sin(f * 9 + t * 20) * 0.05
    b.beam(last, q, i % 2 ? flesh : fleshLit, 0.2 - 0.07 * f, false, 'cylinder')
    b.part('orb', flesh, q.x, q.y, q.z, 0.23 - 0.07 * f)
    last = q
  }
  for (let j = 0; j < 4; j++) {
    const a = (j / 4) * TAU
    b.claw(bone, end.x + cos(a) * 0.12, end.y + sin(a) * 0.12, end.z, cos(a), sin(a), 0, -cos(a), -sin(a), 0, 0.42, 0.1)
  }
}
