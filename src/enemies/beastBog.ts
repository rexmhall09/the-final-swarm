import { V, PI, abs, clamp, cos, max, min, mix, sin, smooth } from '../game/math'
import type { Enemy } from '../game/session'
import { bone, hot, ink, iron, rust, steel, blend, sides } from '../render/paint'
import { type Rig, bend, bump, pace, step } from './beastKit'
import type { Motion } from './beasts'

const peat = 0x4d4138,
  loam = 0x33292a,
  hide = 0x45303a,
  moss = 0x7f8644,
  straw = 0xb3a45c,
  gum = 0x93402f,
  char = 0x2a2327,
  belly = 0x6a4d3e,
  slime = 0x2f3a22

// The bog: a peat-backed giant that walks on its fists, with a dredging boiler driven through
// its spine. Its left arm is cased in iron. Moss burns off its shoulders as the boiler runs hotter.
export function bog(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, hurt, dead } = m
  // Its fires go out as it dies, eyes last.
  const lamp = dead ? blend(m.lamp, char, smooth(0.42, 0.66, dead)) : m.lamp
  const ground = -3.19,
    phase = e.phase,
    a = e.action,
    stun = e.stun > 0 && !dead
  const w = smooth(0, 1, coil)
  const twice = phase === 2
  // Stomp: both fists go up through the wind-up and land as it ends; in the last phase a second blow follows.
  let raise = 0,
    slam = 0
  if (a === 'stomp') {
    if (coil > 0) raise = smooth(0, 0.6, coil) * (1 - smooth(0.86, 1, coil))
    else {
      raise = twice ? smooth(0.12, 0.36, act) * (1 - smooth(0.42, 0.5, act)) : 0
      slam = twice && act > 0.42 ? 1 - smooth(0.5, 0.95, act) : 1 - smooth(0.1, twice ? 0.3 : 0.8, act)
    }
  }
  const spit = a === 'spit',
    shots = 2 + phase,
    cough = spit && act > 0 ? 1 - ((act * shots) % 1) : 0,
    gulp = spit ? (coil > 0 ? w : 0.35 * (1 - cough)) : 0
  const leap = a === 'leap',
    crouch = leap ? w : 0,
    air = leap && act > 0 ? smooth(0, 0.12, act) * (1 - smooth(0.6, 0.72, act)) : 0,
    crash = leap && act > 0 ? smooth(0.66, 0.74, act) * (1 - smooth(0.8, 1, act)) : 0
  const burrow = a === 'burrow',
    lifted = burrow && coil > 0 ? smooth(0, 0.6, coil) * (1 - smooth(0.8, 1, coil)) : 0,
    dug = burrow ? (coil > 0 ? smooth(0.8, 1, coil) : 1 - smooth(0.9, 1, act)) : 0,
    heave = burrow && act > 0 ? sin(act * (4 + phase) * PI * 2) : 0
  const call = a === 'call',
    inhale = call && coil > 0 ? w : 0,
    roar = call && act > 0 ? smooth(0, 0.12, act) * (1 - smooth(0.8, 1, act)) : 0
  const reel = stun ? 1 : 0,
    sway = reel * sin(t * 2.4)
  // Death, as an animal goes: it staggers with its head up, its forelegs give, it goes over on to its side and lies
  // there, breathes out once, and the bog closes over it.
  const up = bump(dead, 0, 0.2),
    totter = dead ? sin(dead * 46) * bump(dead, 0, 0.26) : 0,
    kneel = smooth(0.14, 0.27, dead) * (1 - smooth(0.3, 0.44, dead)),
    // Over like a tree, slowly and then all at once, and the smallest of bounces when it lands.
    over = clamp((dead - 0.24) / 0.18) ** 2.4 + 0.05 * bump(dead, 0.42, 0.5),
    down = smooth(0.26, 0.44, dead),
    last = bump(dead, 0.52, 0.7),
    slack = smooth(0.62, 0.72, dead),
    sink = smooth(0.8, 1, dead)
  const ph = e.stride * pace(1.5),
    tread = abs(sin(ph)) * 0.28 * e.move,
    breath = sin(t * (1.5 + phase * 0.9)) * (0.08 + phase * 0.03) * (1 - down)
  const open =
    max(gulp * 0.6 + cough, roar, slam * 0.4, crash * 0.6, inhale * 0.2, reel * 0.4, up, kneel * 0.5, last * 0.7) +
    0.08 +
    0.05 * sin(t * 1.3) * (1 - down) +
    slack * 0.16
  const fire = blend(blend(hot, 0xffea9b, max(m.charge, phase * 0.3)), char, smooth(0.42, 0.66, dead))

  // On its side its flank is the ground, a little lower than its middle stood.
  b.push(totter * 0.5 + over * 1.5, over * 0.3 - sink * 7.2, 0, 0, 0, -over * 1.42 + totter * 0.07)
  const ty =
    breath +
    tread +
    raise * 1.3 -
    slam * 0.7 -
    crouch * 1.1 +
    air * 0.5 -
    crash * 0.9 -
    dug * 0.9 +
    heave * 0.12 +
    inhale * 0.3 +
    roar * 0.8 -
    reel * 0.35 +
    up * 0.7 -
    kneel * 1.3
  const pitch =
    raise * 0.5 -
    slam * 0.24 +
    gulp * 0.22 -
    cough * 0.2 -
    crouch * 0.22 +
    air * 0.3 -
    crash * 0.3 -
    dug * 0.36 +
    lifted * 0.3 -
    inhale * 0.2 +
    roar * 0.42 -
    reel * 0.14 +
    hurt * 0.05 +
    up * 0.34 -
    kneel * 0.42 +
    last * 0.05
  b.push(
    0,
    ty,
    gulp * 0.5 - cough * 0.7,
    0,
    pitch,
    sin(ph) * 0.07 * e.move + sway * 0.08 + heave * 0.05,
    1 + crouch * 0.08 + crash * 0.1 + last * 0.05,
    1 - crouch * 0.12 - crash * 0.14 + air * 0.06,
    1,
  )
  // A hunched back, fullest over the shoulders and falling away to the haunches, over a paler belly.
  b.aim('limb', peat, 0, 0.45, 0.5, 0, 0.22, 1, 0, -1, 0, 6.3, 7.6, 5.3)
  b.aim('limb', belly, 0, -1.0, -0.3, 0, 0.12, 1, 0, -1, 0, 4.6, 5.8, 3.2)
  // Haunches that slope down and back to a low rump, not a ball: two thick muscles over the hind legs, a spine
  // of knuckled peat ridges running back from the shoulders, and roots trailing from the rump like a tail.
  for (const k of sides) b.aim('limb', hide, k * 1.75, -0.35, 2.35, k * 0.25, -0.55, 1, 0, -1, 0, 2.7, 3.8, 2.3)
  b.aim('limb', peat, 0, -0.1, 3.3, 0, -0.7, 1, 0, -1, 0, 3, 2.8, 2.2)
  for (let j = 0; j < 4; j++)
    b.aim(
      'spike',
      j % 2 ? loam : peat,
      0,
      2.55 - j * 0.75,
      0.6 + j * 0.95,
      0,
      1,
      0.35 + j * 0.2,
      0,
      0,
      -1,
      1.1 - j * 0.15,
      1.1 - j * 0.15,
      0.9,
    )
  for (let j = -1; j <= 1; j++) {
    const x = j * 0.7,
      ex = x * 1.6 + m.lagX * 1.2 + sin(t * 1.1 + j) * 0.2,
      ez = 5.6 + m.lagZ * 1.2 - abs(j) * 0.4
    b.rod(
      j ? loam : peat,
      x,
      -0.6,
      4.1,
      ex,
      max(ground + 0.3, -1.9 + abs(j) * 0.3 + m.lagY * 0.5),
      ez,
      0.55,
      false,
      'cone',
    )
  }
  // Shoulders: slabs of muscle either side of the head, bridged by a ridge behind it.
  for (const k of sides) b.rod(peat, k * 1.4, 2.5, -0.1, k * 3.3, 0.9, -1.1, 3.2, false, 'limb')
  b.part('orb', hide, 0, 1.3, -1.7, 3.6, 2.2, 2.6)
  // Peat drips from the belly and swings back as it moves.
  for (let j = 0; j < 4; j++) {
    const x = (j - 1.5) * 1.1,
      z = -0.6 + (j % 2) * 1.3,
      // a drip shortens as the belly comes down on the ground, and goes when it is pressed flat
      room = b.world(x, -2.2, z).y - (e.p.y + ground) - 0.7,
      len = min(room, 1.1 + 0.4 * sin(j * 3.1) + 0.15 * sin(t * 1.3 + j))
    if (len > 0.2)
      b.rod(j % 2 ? slime : loam, x, -2.2, z, x + m.lagX * 0.5, -2.2 - len, z + m.lagZ * 0.5 + 0.2, 0.34, false, 'cone')
  }
  // The mantle: whole at first, scorched and shrunk, then gone, leaving lit seams.
  const mantle = [1, 0.8, 0][phase]
  if (mantle) {
    // a hummock of moss over the shoulders and back, with tussocks on it and reeds standing out of them
    const moor = phase ? blend(moss, char, 0.45) : moss
    b.part('dome', moor, 0, 2.35, 0.4, 6.6 * mantle, 2.4 * mantle, 6.4 * mantle, 0, 0, -0.16)
    for (let j = 0; j < 5; j++) {
      const a = j * 1.26 + 0.4,
        x = cos(a) * 2.6 * mantle,
        z = 0.6 + sin(a) * 2.2 * mantle
      b.part(
        'dome',
        j % 2 ? blend(moor, straw, 0.3) : moor,
        x,
        2.75 + 0.3 * sin(a),
        z,
        2.1 * mantle,
        1.1 * mantle,
        1.9 * mantle,
        a,
      )
    }
    for (let j = 0; j < 9; j++) {
      const x = cos(j * 2.4) * 2.4 * mantle,
        z = 0.5 + sin(j * 2.4) * 1.9 * mantle
      b.rod(
        j % 2 ? straw : moss,
        x,
        3.1,
        z,
        x * 1.25 + m.lagX * 0.9 + sin(t * 1.4 + j) * 0.12,
        4.6 + 0.5 * sin(j * 4.1),
        z + 0.7 + m.lagZ * 0.8,
        0.3,
        false,
        'cone',
      )
    }
  }
  if (phase)
    for (const k of sides)
      for (let j = 0; j < phase + 1; j++)
        b.part(
          'box',
          fire,
          k * (1.5 + j * 0.9),
          2.5 - j * 0.45,
          -1.2 + j * 0.5,
          0.22,
          0.2,
          1.5,
          k * 0.5,
          -k * 0.6,
          0.2,
          true,
        )
  for (let j = 0; j < 6; j++) {
    const k = j % 2 ? 1 : -1,
      i = j >> 1
    b.claw(
      bone,
      k * (1.1 + i * 0.75),
      2.3 - i * 0.25,
      1 + i * 0.95,
      k * 0.3,
      1,
      0.3,
      k * 0.2,
      0,
      1,
      1.9 - i * 0.25,
      0.5,
    )
  }
  // The boiler. One more band lights with each phase, and the stacks start to burn.
  const beat = (roar + inhale * 0.3 + heave * 0.2 + reel * 0.5) * 0.3
  // Straps hold the boiler down across the chest.
  b.part('ring', iron, 0, 0.5, 0.2, 6.9, 5.7, 3.2, 0, 0.1)
  b.part('ring', iron, 0, 0.5, 0.2, 6.9, 5.7, 3.2, 0, -0.5)
  // feed pipes driven into the flesh either side of the boiler, with a lit seam where each goes in
  for (const k of sides) {
    b.rod(rust, k * 0.9, 3.4, 1.3, k * 2.2, 1.9, 2.6, 0.42)
    b.part('ring', iron, k * 2.2, 1.95, 2.6, 0.8, 0.8, 1.2, k * 0.7, 0, 0.6)
    b.part('orb', fire, k * 2.25, 1.85, 2.65, 0.4, 0.4, 0.4, 0, 0, 0, true)
  }
  b.push(0, 2.5, 1.5, 0, 0.42 + sin(t * 9) * 0.01 * (1 + phase), 0, 1.22)
  b.part('cylinder', iron, 0, 1, 0, 2.4, 3.3, 2.4)
  b.part('dome', rust, 0, 3, 0, 2.4, 0.9, 2.4)
  for (let j = 0; j < 3; j++) {
    const on = j <= phase
    b.part('cylinder', on ? lamp : rust, 0, 0.1 + j * 0.95, 0, 2.56, on ? 0.26 : 0.34, 2.56, 0, 0, 0, on)
  }
  for (const k of sides) {
    b.part('taper', ink, k * 1.45, 2.4, 0.2, 0.7, 2.6, 0.7, 0, -k * 0.2)
    b.part('ring', rust, k * 1.72, 3.7, 0.2, 0.86, 0.86, 1.4, 0, -k * 0.2, PI / 2)
    const flame = phase * 0.7 + beat * 4 + (reel ? 0.5 : 0)
    if (flame > 0.05)
      b.part(
        'cone',
        reel ? 0x9de8ff : fire,
        k * 1.8,
        4 + flame * 0.5,
        0.2,
        0.6,
        flame * (1 + 0.2 * sin(t * 23 + k)),
        0.6,
        0,
        -k * 0.2,
        0,
        true,
      )
    b.part('arc', ink, k * 1.6, 0.2, -1.2, 2, 2.4, 1.6, PI / 2, 0, 0.3)
  }
  b.pop()
  const shoulders = [b.out(-3.3, 1.1, -0.9), b.out(3.3, 1.1, -0.9)],
    hips = [b.out(-1.8, -1.3, 1.9), b.out(1.8, -1.3, 1.9)]
  // Head, slung low between the shoulders.
  b.push(
    0,
    -0.35 + gulp * 0.9 + cough * 0.3 + roar * 0.9 - reel * 0.2,
    -2.75 + gulp * 0.9 - cough * 0.9,
    clamp(m.turn * 0.15, -0.4, 0.4) + sway * 0.25,
    m.gaze * 0.6 +
      gulp * 0.4 -
      cough * 0.15 +
      roar * 0.7 -
      inhale * 0.3 -
      reel * 0.2 +
      hurt * 0.12 +
      raise * 0.2 +
      up * 0.5 +
      last * 0.22 -
      slack * 0.3,
    totter * 0.12,
  )
  b.part('block', hide, 0, 0, 0, 3.4, 2.3, 3.1)
  b.part('dome', peat, 0, 0.55, 0.35, 3.9, 1.5, 3.0)
  // a heavy brow over sunken eyes, cheeks, and two wet nostrils
  b.part('block', peat, 0, 1.0, -1.15, 3.7, 0.62, 1.0, 0, 0, 0.3)
  for (const k of sides) {
    b.part('orb', char, k * 1.05, 0.52, -1.18, 0.95, 0.8, 0.5)
    b.part('orb', hide, k * 1.45, -0.35, -0.85, 1.35, 1.3, 1.5)
    b.part('orb', ink, k * 0.32, 0.22, -1.58, 0.26, 0.2, 0.2)
  }
  if (open > 0.2) b.part('orb', lamp, 0, -0.6, -0.5, 2.3, 0.3 + open * 1.1, 1.8, 0, 0, 0, true)
  b.part('ring', steel, -1.05, 0.55, -1.3, 0.95, 0.95, 1.2, -0.45)
  b.part('orb', lamp, -1.05, 0.55, -1.28, 0.62, 0.62, 0.5, 0, 0, 0, true)
  b.part('orb', lamp, 1.05, 0.58, -1.25, 0.34, 0.34, 0.34, 0, 0, 0, true)
  for (const k of sides)
    for (let j = 0; j < 2; j++)
      b.aim('spike', bone, k * (0.5 + j * 0.75), -0.72, -1.38 + j * 0.3, 0, -1, 0, 0, 0, -1, 0.42, 0.7, 0.42)
  b.push(0, -0.5, 0.7, 0, -open * 0.58)
  b.part('dome', loam, 0, -0.5, -1.55, 3.4, 1.2, 2.9, 0, PI)
  b.part('orb', gum, 0, -0.05, -1.5, 2.7, 0.4, 2.3)
  for (const k of sides) {
    b.claw(bone, k * 1.35, 0, -2.2, k * 0.25, 1, -0.2, 0, 0, -1, 1.7, 0.5)
    b.aim('spike', bone, k * 0.55, 0.3, -2.6, 0, 1, 0, 0, 0, -1, 0.4, 0.7, 0.4)
  }
  b.pop()
  b.pop()
  b.pop()
  for (const k of sides) {
    const i = k < 0 ? 0 : 1,
      sh = shoulders[i],
      metal = k < 0
    const s = step(ph + i * PI, 1.5, 1, e.move)
    let hx = k * 4.3,
      hy = ground + 0.95 + s.y,
      hz = -2.1 + s.z
    const to = (x: number, y: number, z: number, f: number) => {
      hx = mix(hx, x, f)
      hy = mix(hy, y, f)
      hz = mix(hz, z, f)
    }
    to(k * 2.5, 6 + ty, -1.4, raise)
    to(k * 3.2, ground + 0.6, -4.4, slam)
    to(k * 5, ground + 0.8, -0.6, crouch)
    to(k * 4.4, 5.6 + ty, 0.8, air)
    to(k * 3, ground + 0.6, -4.2, crash)
    to(k * 3, 5 + ty, -2, lifted)
    to(k * 2.6, ground - 1.2 + (k * heave > 0 ? 0.7 : 0), -3.6, dug)
    to(k * 4.6, 0.5, 1, inhale)
    to(k * 5.6, 2.8 + ty, 0.4, roar)
    to(k * 4.9, ground + 0.7, -0.9 + sway * k * 0.4, reel)
    // Folded under it, then thrown out in front as it lies.
    to(k * 3.4, ground + 0.5, -0.6, kneel)
    if (k > 0) to(2.3, ground + 0.7 - slack * 0.15, -2.9, down)
    else to(-1.5 + slack * 1.2, ground + 0.5 + last * 0.4, -3.3, down)
    // Upper arm from the shoulder, a forearm fullest at the fist (it walks on its knuckles).
    const el = bend(sh.x, sh.y, sh.z, hx, hy, hz, 2.7, 3.1, k, 0.7, 1).clone()
    b.rod(peat, sh.x, sh.y, sh.z, el.x, el.y, el.z, 2.3, false, 'limb')
    b.part('orb', hide, el.x, el.y, el.z, 1.55)
    if (metal) {
      // The iron arm: a casing of flat-faced plate round the forearm, three riveted bands, a lit seam that
      // opens one band further with each phase, and a cowl of plate over the elbow.
      b.rod(steel, hx, hy, hz, el.x, el.y, el.z, 2.5, false, 'hex')
      b.rod(iron, hx, hy, hz, el.x, el.y, el.z, 2.62, false, 'hex')
      const ux = el.x - hx,
        uy = el.y - hy,
        uz = el.z - hz
      for (let j = 0; j < 3; j++) {
        const f = 0.2 + j * 0.3,
          x = hx + ux * f,
          y = hy + uy * f,
          z = hz + uz * f
        b.aim('cylinder', rust, x, y, z, ux, uy, uz, 0, 1, 0, 2.95, 0.4, 2.95)
        b.aim('cylinder', j < phase + 1 ? lamp : 0x3a2a22, x, y, z, ux, uy, uz, 0, 1, 0, 3.0, 0.1, 3.0, j < phase + 1)
        for (const r of sides) b.part('orb', steel, x + r * 1.45, y + 0.2, z, 0.3)
      }
      b.part('dome', steel, el.x, el.y + 0.4, el.z + 0.2, 2.4, 1.3, 2.4, 0, 0, -0.4)
      b.part('orb', rust, el.x, el.y + 1.0, el.z + 0.1, 0.4)
      b.rod(steel, sh.x, sh.y + 1, sh.z + 0.6, el.x, el.y + 0.9, el.z + 0.5, 0.4)
      b.wire(
        phase ? lamp : ink,
        new V(sh.x + 1.2, sh.y + 2.6, sh.z + 1.8),
        new V(el.x, el.y + 1, el.z),
        1,
        0.34,
        4,
        phase > 0,
      )
    } else if (mantle)
      for (let j = 0; j < 3; j++) {
        const f = 0.25 + j * 0.25,
          x = mix(el.x, hx, f),
          y = mix(el.y, hy, f),
          z = mix(el.z, hz, f)
        b.rod(
          j % 2 ? straw : moss,
          x,
          y - 0.6,
          z,
          x + m.lagX * 0.6,
          max(ground + 0.5, y - 2.4 + j * 0.3),
          z + m.lagZ * 0.6,
          0.5,
          false,
          'cone',
        )
      }
    if (!metal) b.rod(hide, hx, hy, hz, el.x, el.y, el.z, 2.6, false, 'limb')
    b.part('block', metal ? rust : peat, hx, hy, hz, 2.6, 2.0, 2.6)
    if (metal) b.box(steel, hx, hy + 1.05, hz - 0.3, 2.2, 0.25, 2.0)
    for (let j = 0; j < 4; j++)
      b.part('orb', metal ? steel : hide, hx + (j - 1.5) * 0.6, hy - 0.45, hz - 1.05, 0.72, 0.62, 0.72)
    for (let j = -1; j <= 1; j++) b.claw(bone, hx + j * 0.8, hy - 0.2, hz - 0.9, j * 0.3, -0.5, -1, 0, -1, 0, 1.5, 0.5)
    const f = step(ph + (1 - i) * PI, 1.5, 0.8, e.move),
      fx = mix(k * (2.5 + crouch * 0.4), k > 0 ? 1.7 : -0.9 + slack, down),
      fy = ground + f.y + air * 1.6,
      fz = 2.5 + f.z + air * 1.2 + down * (k > 0 ? 0.5 : 1.3)
    const hip = hips[i],
      kn = bend(hip.x, hip.y, hip.z, fx, fy + 0.6, fz, 1.6, 1.7, k * 0.6, 0.4, -1)
    b.rod(peat, hip.x, hip.y, hip.z, kn.x, kn.y, kn.z, 2.4, false, 'limb')
    b.part('orb', hide, kn.x, kn.y, kn.z, 1.5)
    b.rod(hide, kn.x, kn.y, kn.z, fx, fy + 0.6, fz, 1.5, false, 'taper')
    b.part('dome', loam, fx, fy + 0.4, fz - 0.4, 2.2, 0.9, 3)
    for (const j of sides) b.claw(bone, fx + j * 0.5, fy + 0.3, fz - 1.7, 0, 0.2, -1, 0, -1, 0, 0.8, 0.34)
  }
  b.pop()
}
