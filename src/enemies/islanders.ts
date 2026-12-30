import { Brush, blend, bone, hot, ink, iron, rust, sides, steel } from '../render/paint'
import { PI, TAU, V, abs, atan2, clamp, cos, floor, hash, max, mix, sin, smooth } from '../game/math'
import type { Motion } from './beasts'
import type { Enemy } from '../game/session'
import { type Rig, bump, leg, pace, snap, step } from './beastKit'

const shell = 0x5d3549,
  skin = 0x27293a,
  wine = 0x7f3d49,
  flesh = 0x9a4f52,
  enamel = 0xb9b2a6,
  stoneA = 0x7b776b,
  stoneB = 0x57595a,
  moss = 0x7f8644,
  pale = 0xbfb39d,
  pink = 0xfb80c3,
  blush = 0xffd6ef,
  shroud = 0x2a2238,
  veil = 0x4d3760,
  straw = 0xb3a45c

// The hauler at the causeway: a hooded head on a thick neck, a beak of four hooked petals
// that opens on a lit throat, and six arms standing out of the sea around it.
function leviathan(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, hurt, dead } = m
  // Its lights go out as it goes under.
  const lamp = dead ? blend(m.lamp, 0x2a2327, smooth(0.4, 0.62, dead)) : m.lamp
  // It rears for every attack: a grab, the spouts, the slam. An arm reaches out on a tether for the grab and the slam.
  const grip = e.action === 'grip' || e.action === 'stomp',
    rear = e.action !== 'none',
    w = rear ? (coil > 0 ? smooth(0, 1, coil) : 1 - smooth(0, 0.2, act) * 0.6) : 0,
    haul = e.action === 'grip' && act > 0 ? 1 : 0,
    tug = haul * sin(t * 7)
  const sea = -6 - e.p.y,
    // Dying, it rears up out of the sea with a cry, sways, and falls over on its side; it lies on the water a moment,
    // and then goes down.
    cry = dead ? smooth(0, 0.12, dead) * (1 - smooth(0.2, 0.42, dead)) : 0,
    limp = clamp((dead - 0.2) / 0.24) ** 1.8,
    sink = limp * 1.6 + smooth(0.55, 1, dead) * 12
  const open = clamp(max(w, haul * (0.7 + 0.2 * tug), hurt * 0.4, cry, limp * 0.35) + 0.1 + 0.06 * sin(t * 1.3))
  b.push(
    cry * 0.8 * sin(dead * 30),
    w * 1.3 + cry * 2.4 - sink - hurt * 0.2,
    w * 0.8 + haul * (1 + 0.5 * tug),
    0,
    0,
    limp * 1.15 + cry * 0.1 * sin(dead * 30),
  )
  let px = 0,
    py = sea - 2.5,
    pz = 3
  for (let j = 1; j <= 5; j++) {
    const f = j / 5,
      g = 1 - f
    const x = sin(t * 0.8 + f * 2.5) * 0.7 * g,
      y = mix(sea - 2.5, -1.2, f),
      z = 3 * g ** 1.5 + sin(t * 1.1 + f * 3) * 0.5 * g
    b.limb(j % 2 ? skin : shell, px, py, pz, x, y, z, 6 - f * 1.3, skin)
    if (j > 1) b.claw(bone, x, y + 0.4, z + 2.3 - f * 0.3, 0, 0.5, 1, 0, -1, 0.2, 1.7, 0.6)
    px = x
    py = y
    pz = z
  }
  b.part('ring', iron, 0, -2.7, 0.7, 6.3, 6.3, 5, 0, 0, PI / 2)
  for (let j = -1; j <= 1; j++) b.part('orb', lamp, j * 1.9, -2.7, -2.3 + abs(j) * 0.7, 0.6, 0.6, 0.6, 0, 0, 0, true)
  b.push(
    0,
    0,
    0,
    clamp(m.turn * 0.2, -0.3, 0.3),
    m.gaze * 0.5 + w * 0.35 - haul * (0.22 + 0.1 * tug) + hurt * 0.1 + cry * 0.6 - limp * 0.15,
  )
  // The skull: long and low, dark hide under an arched carapace of four plates, each edged in pale shell and
  // tipped back over the next, with heavy brows that lower over the eyes before a grab.
  const breath = sin(t * 1.1 + e.seed),
    blink = smooth(0.97, 1, sin(t * 0.37 + e.seed * 3)) * (1 - w),
    flare = 0.5 + 0.5 * breath + w * 0.8
  b.part('orb', skin, 0, -0.55, 0.6, 6.3, 4.2, 7.8)
  for (let j = 0; j < 4; j++) {
    const z = -0.9 + j * 1.45,
      s = 1 - j * 0.06,
      hi = 2.55 + j * 0.22,
      y = -0.1 + breath * 0.04 * j
    // each plate over a paler lip that shows round its edge, a hooked spine on its crest
    b.part('dome', enamel, 0, y - 0.05, z + 0.3, 6.8 * s, hi * 0.97, 3.3, 0, 0, 0.12)
    b.part('dome', j % 2 ? wine : shell, 0, y, z, 6.9 * s, hi, 3.2, 0, 0, 0.12)
    b.claw(bone, 0, y + hi * 0.45, z + 0.2, 0, 1, 0.8, 0, 0, 1, 1.0 + j * 0.2, 0.45)
  }
  // barnacles crusted on one side of the crown, and on the other an iron plate bolted into the hide, a lens
  // in it and two cables running down into the neck
  for (let j = 0; j < 4; j++)
    b.aim(
      'cone',
      j % 2 ? enamel : stoneA,
      1.5 + j * 0.35,
      1.45 - j * 0.23,
      -0.1 + j * 0.6,
      0.4,
      1,
      0.1,
      0,
      0,
      -1,
      0.5 - j * 0.06,
      0.55,
      0.5 - j * 0.06,
    )
  b.part('dome', iron, -2.3, 0.95, 1.2, 2.3, 0.6, 2.5, 0.1, 0.8)
  for (let j = 0; j < 3; j++)
    b.part('cylinder', steel, -2.9 + j * 0.45, 0.7 + j * 0.42, 0.7 + j * 0.45, 0.22, 0.24, 0.22, 0, 0.8)
  b.part('cylinder', lamp, -2.5, 1.2, 1.3, 0.6, 0.2, 0.6, 0, 0.8, 0, true)
  b.rod(ink, -2.7, 0.7, 2.1, -2.7, -1.6, 2.6, 0.3)
  b.rod(ink, -2.4, 0.9, 2.2, -1.9, -2.2, 2.8, 0.24)
  for (const k of sides) {
    // the brows, lowering into a scowl for the grab
    b.part(
      'dome',
      shell,
      k * 1.6,
      0.6 - w * 0.2,
      -2.45,
      2.7,
      1.0,
      1.6,
      k * 0.35,
      -k * (0.3 + w * 0.3 + hurt * 0.2),
      0.25,
    )
    // two eyes a side, each in a dark socket; they close now and then
    for (let j = 0; j < 2; j++) {
      const r = j ? 0.46 : 0.64,
        x = k * (j ? 2.3 : 1.55),
        y = j ? -0.3 : 0.05,
        z = j ? -2.3 : -2.95
      b.part('orb', ink, x, y, z + 0.14, r * 1.4, r * 1.3, r * 1.1)
      b.part('orb', lamp, x, y, z, r, r * (1 - blink * 0.9), r, 0, 0, 0, true)
    }
    // three gill slits behind the eyes, glowing as it breathes and flaring before a grab
    for (let j = 0; j < 3; j++)
      b.aim(
        'box',
        lamp,
        k * 3.12,
        -0.5,
        0.2 + j * 0.8,
        0,
        1,
        0.18,
        k,
        0,
        0,
        0.14 + flare * 0.1,
        1.5 + flare * 0.3,
        0.2,
        true,
      )
    // The hood lies back along the head and stands out square before a grab: a membrane on three ribs.
    b.push(k * 2.7, 0.4, 0.8, k * (1.05 - w * 0.95 - hurt * 0.3))
    const span = 4.6 * (0.55 + 0.45 * w)
    b.part('dome', wine, k * span * 0.5, 0, 0, 5.4, span, 0.7, 0, -k * (PI / 2))
    for (let j = -1; j <= 1; j++) b.rod(enamel, 0, j * 1.1, 0, k * span * 0.96, j * 2.2, 0.1, 0.3, false, 'taper')
    for (let j = -1; j <= 1; j += 2)
      b.aim('spike', bone, k * span * 0.9, j * 2.1, 0, k, j * 0.7, 0, 0, 0, 1, 0.7, 2, 0.5)
    b.pop()
  }
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + (i * PI) / 2,
      cx = cos(a),
      cy = sin(a),
      o = -0.12 + open * 1.15
    b.part('orb', flesh, cx * 1.3, cy * 1.3 - 0.4, -2.7, 2, 2, 1.6)
    b.claw(i % 2 ? shell : wine, cx * 1.5, cy * 1.5 - 0.4, -2.8, cx * o, cy * o, -1, -cx, -cy, -0.3, 3.5, 1.5, 1.2)
  }
  b.part('ring', bone, 0, -0.4, -3.1, 2.7, 2.7, 2.4)
  // a ring of teeth inside the beak, pointing in at the throat
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8 + 0.2,
      cx = cos(a),
      cy = sin(a)
    b.aim('spike', enamel, cx * 1.55, cy * 1.55 - 0.4, -3.15, -cx, -cy, -0.4, 0, 0, -1, 0.34, 0.85, 0.3)
  }
  const throat = 1.3 + open * 1.1
  b.part('orb', lamp, 0, -0.4, -2.95, throat, throat, 1.2, 0, 0, 0, true)
  const mouth = b.world(0, -0.4, -3.4)
  b.pop()
  b.pop()
  // Arms rise out of the sea, rear back with the head, and lash forward while it hauls.
  b.push(0, -sink * 0.8)
  for (const k of sides)
    for (let j = 0; j < 3; j++) {
      const a = k * (0.7 + j * 0.75),
        bx = sin(a) * 6.2,
        bz = 1 - cos(a) * 4.6,
        ph = t * 1.5 + j * 2.3 + k
      let x = bx,
        y = sea - 1.5,
        z = bz
      for (let l = 1; l <= 6; l++) {
        const f = l / 6,
          out = 1 + f * 0.55 + w * 0.3 * f
        const qx = bx * out + k * sin(ph - f * 4) * 1.2 * f,
          qz = bz * out + cos(ph + f * 4) * 1.6 * f - haul * f * f * (3 + 2 * tug),
          qy = mix(
            sea - 1.5 + (7.5 + 1.8 * cos(ph) + w * 2.6) * sin(f * 2),
            sea - 0.6 + sin(ph + f * 5) * 0.3,
            limp * f,
          )
        const width = 1.55 - f * 1.1
        // flesh tapering out to the tip, overlapping at each joint so the arm bends in one piece
        b.rod(l % 2 ? skin : shell, x, y, z, qx, qy, qz, width * 1.15, false, 'limb')
        // suckers along the inside of the curl, pale against the dark skin
        if (l > 1 && l < 6)
          b.part(
            'orb',
            flesh,
            mix(x, qx, 0.5) - bx * 0.06,
            mix(y, qy, 0.5) - width * 0.4,
            mix(z, qz, 0.5) - bz * 0.06,
            width * 0.36,
            width * 0.22,
            width * 0.36,
          )
        // the machine's bands, clamped on and lit
        if (l % 3 === 0) {
          b.aim('cylinder', iron, x, y, z, qx - x, qy - y, qz - z, 0, 1, 0, width * 1.12, 0.5, width * 1.12)
          b.aim('cylinder', lamp, x, y, z, qx - x, qy - y, qz - z, 0, 1, 0, width * 1.16, 0.14, width * 1.16, true)
        }
        if (l === 6) b.claw(bone, qx, qy, qz, qx - x, qy - y, qz - z, -bx, -1, -bz, 1.3, 0.34)
        x = qx
        y = qy
        z = qz
      }
    }
  b.pop()
  if (!grip) return
  // The tether grows out to the recorded victim during the tell, then follows the
  // actual drone or player as it is hauled sideways.
  // For the slam the arm rises high over the marked spot through the tell, and comes down on it.
  const slam = e.action === 'stomp',
    raised = slam ? (act > 0 ? 6.5 * (1 - smooth(0, 0.12, act)) : 6.5) : 0
  const end = mouth
    .clone()
    .lerp(new V(e.target.x, e.target.y + raised, e.target.z), act > 0 ? 1 : slam ? smooth(0, 0.6, m.charge) : m.charge)
  b.place(new V())
  let previous = mouth
  for (let j = 1; j <= 14; j++) {
    const f = j / 14,
      q = mouth.clone().lerp(end, f),
      width = 0.5 - 0.16 * f
    q.y += sin(f * PI) * (1.64 + 0.32 * cos(t * 3))
    q.z += sin(j * 0.69 + t * 8) * 0.25 * sin(f * PI)
    b.beam(previous, q, j % 4 ? ink : rust, width, false, 'cylinder')
    if (j % 2 === 0)
      b.part('orb', j % 4 ? skin : lamp, q.x, q.y, q.z, width * 1.3, width * 1.3, width * 1.3, 0, 0, 0, j % 4 === 0)
    previous = q
  }
  for (let j = 0; j < 3; j++) {
    const a = (j * TAU) / 3 + t * 2
    b.claw(bone, end.x, end.y, end.z, cos(a) * 0.9, -0.5, sin(a) * 0.9, -cos(a), -1, -sin(a), 0.8, 0.22)
  }
}

// Hut dweller: it wears a beehive hut of dry stone on its back and walks on four long
// pale limbs, with its face in the doorway.
function dweller(b: Rig, e: Enemy, m: Motion) {
  if (e.hidden) return
  const { t, coil, act, lamp, hurt, dead } = m
  const ground = -1.22,
    stun = e.stun > 0 && !dead ? 1 : 0,
    lunge = e.action === 'lunge',
    bite = e.action === 'bite'
  const w = lunge || bite ? smooth(0, 1, coil) : 0,
    fly = lunge && act > 0 ? bump(act, 0, 0.82) : 0,
    land = lunge ? smooth(0.68, 0.8, act) * (1 - smooth(0.82, 1, act)) : 0,
    chomp = bite ? snap(act * 3.2) * (1 - smooth(0.45, 1, act)) : 0,
    crouch = lunge ? w : 0,
    rear = bite ? w : 0
  const open = clamp(max(w * 0.6, fly, chomp * 0.3, dead) + 0.1)
  const ph = e.stride * pace(0.5),
    bob = abs(sin(ph)) * 0.1 * e.move + sin(t * 1.4) * 0.02
  const drop = smooth(0, 0.35, dead),
    curl = smooth(0.1, 0.5, dead),
    gone = smooth(0.75, 1, dead)
  b.push(0, 0, 0, 0, 0, 0, 1 - gone * 0.85)
  b.push(
    0,
    bob - crouch * 0.5 + fly * 0.2 - land * 0.25 - drop * 0.75 + rear * 0.15 - stun * 0.25,
    crouch * 0.15 - chomp * 0.4,
    0,
    -crouch * 0.1 + fly * 0.35 - land * 0.2 + rear * 0.3 - chomp * 0.3 + hurt * 0.15,
    sin(ph) * 0.08 * e.move + clamp(m.lagX * 0.2, -0.3, 0.3) + stun * sin(t * 2.4) * 0.2,
  )
  // a pale, starved body slung under the hut: ribs showing along its flanks, a sunken belly
  b.aim('limb', pale, 0, -0.18, 0.1, 0, 0.15, 1, 0, -1, 0, 1.1, 1.5, 0.78)
  b.part('orb', shroud, 0, -0.3, 0.2, 0.86, 0.34, 1)
  for (const k of sides)
    for (let j = 0; j < 3; j++) b.part('arc', bone, k * 0.47, -0.2, -0.25 + j * 0.27, 0.12, 0.5, 0.5, PI / 2, k * 0.3)
  // The head comes out of the doorway on a long neck, gaunt and grey, with lamps for eyes in deep sockets
  // under a heavy brow, a jaw of needle teeth that hangs open on a lit throat, and dry grass for hair.
  const hy = 0.02 - crouch * 0.1 + rear * 0.15,
    hz = -0.95 - chomp * 0.55 - fly * 0.35 + w * 0.15
  b.limb(pale, 0, 0.0, -0.45, 0, hy, hz, 0.3, bone)
  b.push(
    0,
    hy,
    hz,
    clamp(m.turn * 0.1, -0.5, 0.5) + sin(t * 0.6) * 0.2 * (1 - w),
    m.gaze * 0.7 - rear * 0.25 + chomp * 0.3 + sin(t * 1.9) * 0.05 + hurt * 0.3,
    sin(t * 0.9) * 0.08,
  )
  b.part('orb', pale, 0, 0.04, 0, 0.6, 0.66, 0.66)
  b.part('dome', stoneB, 0, 0.2, -0.12, 0.62, 0.22, 0.52, 0, 0, -0.35)
  b.part('orb', 0x3a3e4a, 0, 0.0, -0.26, 0.52, 0.3, 0.2)
  for (const k of sides) {
    const eye = 0.13 + w * 0.04 + hurt * 0.04
    b.part('orb', ink, k * 0.15, 0.06, -0.27, 0.2, 0.2, 0.14)
    b.part('orb', lamp, k * 0.15, 0.06, -0.33, eye, eye, 0.08, 0, 0, 0, true)
    b.rod(straw, k * 0.2, 0.3, 0.05, k * 0.45 + m.lagX * 0.3, -0.1 + m.lagY * 0.3, 0.45 + m.lagZ * 0.4, 0.05)
  }
  b.push(0, -0.2, -0.1, 0, -open * 0.75)
  b.part('dome', 0x8f8a7d, 0, -0.05, -0.12, 0.46, 0.16, 0.46, 0, PI)
  if (open > 0.15) b.part('orb', lamp, 0, 0.04, -0.16, 0.3, 0.06 + open * 0.08, 0.3, 0, 0, 0, true)
  for (let j = -2; j <= 2; j++)
    b.aim('spike', bone, j * 0.07, 0.04, -0.3 + abs(j) * 0.05, 0, 1, 0, 0, 0, -1, 0.05, 0.16, 0.05)
  b.pop()
  for (let j = -2; j <= 2; j++)
    b.aim('spike', bone, j * 0.07, -0.14, -0.32 + abs(j) * 0.05, 0, -1, 0, 0, 0, -1, 0.05, 0.14, 0.05)
  b.pop()
  const shoulders = [b.out(-0.6, -0.1, -0.4), b.out(0.6, -0.1, -0.4)],
    hips = [b.out(-0.55, -0.15, 0.6), b.out(0.55, -0.15, 0.6)]
  // The hut: corbelled courses of dry stone, each laid a little in from the one under it, a lintel over the
  // door, stones standing proud of the face, turf and a capstone on top. It rocks behind the body, and
  // comes apart course by course when it dies.
  if (dead > 0.2) b.scatter(smooth(0.2, 1, dead), 1.8, 0.9, 7, e.p.y + ground + 0.15, gone * 0.85)
  b.push(
    0,
    0.1,
    0.25,
    0,
    -0.1 + clamp(m.lagZ * 0.25, -0.3, 0.3) - w * 0.1,
    clamp(m.lagX * 0.3, -0.35, 0.35) + hurt * 0.1,
  )
  for (let j = 0; j < 5; j++)
    b.part('hex', j % 2 ? stoneB : stoneA, 0, j * 0.3, 0.05, 2.3 - j * 0.38, 0.32, 2.2 - j * 0.38, j * 0.52)
  for (let j = 0; j < 6; j++) {
    const a = j * 1.1 + 0.4,
      y = 0.15 + (j % 3) * 0.3,
      r = 1.12 - (j % 3) * 0.19
    b.part('block', j % 2 ? stoneA : pale, sin(a) * r, y, 0.05 + cos(a) * r, 0.34, 0.2, 0.26, -a)
  }
  b.part('dome', stoneA, 0, 1.5, 0.05, 0.62, 0.3, 0.62)
  b.part('dome', moss, 0.3, 1.2, 0.3, 1, 0.3, 0.9, 0, -0.5)
  b.part('dome', moss, -0.5, 0.75, 0.55, 0.7, 0.22, 0.5, 0, 0.7)
  // the doorway, dark inside, two jamb stones and a lintel
  b.box(ink, 0, 0.12, -0.9, 0.7, 0.66, 0.4)
  for (const k of sides) b.box(stoneB, k * 0.44, 0.12, -0.98, 0.2, 0.7, 0.3)
  b.box(stoneA, 0, 0.55, -1.0, 1.15, 0.2, 0.36)
  b.pop()
  b.scatter(0)
  b.pop()
  for (const k of sides) {
    const i = k < 0 ? 0 : 1,
      sh = shoulders[i],
      hip = hips[i]
    const s = step(ph + i * PI, 0.5, 0.3, e.move)
    let hx = k * 1.15,
      hy2 = ground + s.y,
      hz2 = -0.8 + s.z
    const to = (x: number, y: number, z: number, f: number) => {
      hx = mix(hx, x, f)
      hy2 = mix(hy2, y, f)
      hz2 = mix(hz2, z, f)
    }
    to(k * 0.75, ground, -0.3, crouch)
    to(k * 0.6, 0.1, -1.75, fly)
    to(k * 1.25, 0.95, -0.9, rear)
    to(k * 0.4, -0.5, -1.55, chomp)
    to(sh.x + k * 0.3, sh.y - 0.35, sh.z - 0.1, curl)
    leg(b, pale, pale, bone, sh, hx, hy2, hz2, 0.9, 1, k, 1, 0.3, 0.21, 0.17)
    b.part('orb', ink, hx, hy2 + 0.05, hz2, 0.27)
    for (let j = -1; j <= 1; j++)
      b.claw(ink, hx + j * 0.1, hy2 + 0.04, hz2 - 0.08, j * 0.4, -0.3, -1, 0, -1, 0, 0.42, 0.09)
    const f = step(ph + (1 - i) * PI, 0.5, 0.26, e.move)
    let fx = k * 1.05,
      fy = ground + f.y + fly * 0.5,
      fz = 0.85 + f.z + fly * 0.5
    fx = mix(fx, hip.x + k * 0.3, curl)
    fy = mix(fy, hip.y - 0.35, curl)
    fz = mix(fz, hip.z, curl)
    leg(b, pale, pale, bone, hip, fx, fy, fz, 0.75, 0.85, k, 1, -0.2, 0.2, 0.16)
    b.part('dome', ink, fx, fy + 0.05, fz - 0.05, 0.3, 0.14, 0.4)
  }
  b.pop()
}

// Signal wraith: a hooded shape that tears sideways like a bad picture, with a television
// aerial on its back, a ring for a face and cable for arms.
function signal(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, pop, hurt, dead } = m
  const tick = floor(t * 11),
    id = e.uid * 7
  const tear = (j: number) =>
    hash(tick, j + id) > 0.86 - hurt * 0.4 - dead * 0.6 ? (hash(tick + 3, j + id) - 0.5) * (0.9 + dead * 3) : 0
  const jam = clamp((e.cool - 2.1) / 0.57),
    cast = e.action === 'volley' ? (coil > 0 ? smooth(0, 1, coil) : 1 - smooth(0, 0.6, act)) : 0,
    gone = smooth(0.5, 1, dead),
    stun = e.stun > 0 && !dead ? 1 : 0,
    // stunned, the picture rolls: the whole shape slips down and snaps back up, over and over
    roll = stun ? ((t * 1.6) % 1) * 0.5 - 0.25 : 0
  if (dead > 0.1) b.scatter(smooth(0.1, 1, dead), 3.4, 0.3, 1, e.floor ?? -1e9, gone * 0.9)
  b.push(
    0,
    sin(t * 1.7) * 0.08 - roll - stun * 0.3,
    pop * 0.2,
    stun * sin(t * 0.9) * 0.4,
    m.gaze * 0.6 + clamp(-m.speed * 0.04, -0.3, 0.3) + cast * 0.12 - pop * 0.2 + hurt * 0.25 - stun * 0.25,
    clamp(-m.slide * 0.05, -0.3, 0.3) + stun * 0.15,
  )
  if (jam > 0) {
    const r = 1 + (1 - jam) * 3.2
    b.part('ring', pink, 0, 1.3, 0.6, r, r, 0.5, 0, 0, 0, true)
  }
  const gx = tear(0)
  // A deep hood over a broad mantle, and inside it, where a face should be, an old screen: dark glass, a
  // pink ring for an eye and lines of static rolling down it. The eye widens as it casts.
  b.part('cowl', veil, tear(9) * 0.5, -0.05, 0.12, 2.1, 0.7, 1.7)
  b.part('hood', shroud, gx, 0.7, 0.05, 1.6, 1.7, 1.7, 0, 0, 0.12)
  b.part('orb', ink, gx, 0.62, -0.14, 0.95, 0.95, 0.75)
  b.box(0x1b1030, gx, 0.62, -0.5, 0.8, 0.66, 0.1, 0, 0, 0.12)
  const face = 0.5 + cast * 0.2 + jam * 0.18
  b.part('ring', pink, gx, 0.62, -0.58, face, face, 0.8, 0, t * 2, 0.12, true)
  b.part('oct', blush, gx, 0.62, -0.6, 0.2 + cast * 0.16, 0.2 + cast * 0.16, 0.12, 0, 0, 0, true)
  for (let j = 0; j < 2; j++) {
    const y = 0.92 - ((t * 0.9 + j * 0.5 + (stun ? t * 3 : 0)) % 1) * 0.62
    b.light(j ? blush : pink, gx + tear(40 + j) * 0.4, y, -0.56, 0.7, 0.025, 0.02)
  }
  for (let j = 0; j < 5; j++) {
    const wd = 1.45 - j * 0.25
    b.part(
      'taper',
      j % 2 ? veil : shroud,
      tear(j + 1),
      0.15 - j * 0.4,
      j * 0.05 + m.lagZ * j * 0.08,
      wd,
      0.46,
      wd * 0.9,
      0,
      PI,
    )
  }
  // the hem in tatters, streaming behind it
  for (let j = 0; j < 5; j++) {
    const a = (j / 5) * PI * 2 + 0.3,
      x = cos(a) * 0.3,
      z = sin(a) * 0.25 - 0.08
    b.box(
      j % 2 ? shroud : veil,
      x + tear(50 + j) * 0.3 + m.lagX * 0.5,
      -1.6 + sin(t * 3 + j) * 0.05,
      z + 0.2 + m.lagZ * 0.5,
      0.2,
      0.9,
      0.04,
      -a + PI / 2,
      sin(t * 2.6 + j) * 0.15,
      0.3 + m.lagZ * 0.2,
    )
  }
  for (let j = -1; j <= 1; j++) {
    const x = j * 0.13,
      ex = x * 2.5 + m.lagX * 0.8 + sin(t * 2.1 + j) * 0.08,
      ez = 0.5 + m.lagZ * 0.8
    b.rod(veil, x, -1.5, 0.22, ex, -2.5 + abs(j) * 0.3, ez, 0.11, false, 'cone')
    b.part('orb', pink, ex, -2.5 + abs(j) * 0.3, ez, 0.09, 0.09, 0.09, 0, 0, 0, true)
  }
  for (const k of sides) {
    let ex = k * 0.95,
      ey = -0.35,
      ez = 0.1,
      hx = k * 0.85 + m.lagX * 0.5,
      hy = -1.05,
      hz = -0.2 + m.lagZ * 0.5
    const to = (a: number, c: number, d: number, x: number, y: number, z: number, f: number) => {
      ex = mix(ex, a, f)
      ey = mix(ey, c, f)
      ez = mix(ez, d, f)
      hx = mix(hx, x, f)
      hy = mix(hy, y, f)
      hz = mix(hz, z, f)
    }
    to(k * 1.15, 0.5, -0.3, k * 0.75, 0.9, -1, cast)
    to(k * 1.3, 0.8, 0, k * 1.75, 1.5, 0, jam)
    b.limb(veil, k * 0.6, 0.3, 0, ex, ey, ez, 0.16, ink)
    b.rod(shroud, ex, ey, ez, hx, hy, hz, 0.12, false, 'taper')
    const glow = 0.16 + cast * 0.22 + jam * 0.12
    b.part('oct', pink, hx, hy, hz, glow, glow, glow, t * 3, 0, 0, true)
    // fingers of bare wire, splayed as it casts
    for (let j = -1; j <= 1; j++) {
      const sx = hx + k * 0.08 + j * (0.08 + cast * 0.12),
        sy = hy - 0.3 + cast * 0.2,
        sz = hz - 0.12 - cast * 0.3
      b.rod(steel, hx, hy, hz, sx, sy, sz, 0.035)
      b.part('orb', blush, sx, sy, sz, 0.05, 0.05, 0.05, 0, 0, 0, true)
    }
  }
  b.pop()
}

// The living mast: a broken lattice with something growing up the middle of it. A lidded
// eye and two barrels turn at chest height, a lantern sweeps from the base, and a crown of
// aerial panels opens wider each time it is hurt badly.
function mast(b: Rig, e: Enemy, m: Motion) {
  const { t, lamp, coil, act, pop, hurt, dead } = m
  const phase = e.phase,
    a = e.action,
    stun = e.stun > 0 && !dead ? 1 : 0
  const w = smooth(0, 1, coil),
    busy = coil > 0 || act > 0
  const turret = a === 'turret' && busy ? 1 : 0,
    spit = a === 'spit' && busy ? 1 : 0,
    rake = a === 'rake' && busy ? 1 : 0,
    pulse = a === 'pulse' && busy ? 1 : 0,
    call = a === 'call' && busy ? 1 : 0
  const beats = 2 + phase,
    thump = pulse && act > 0 ? 1 - ((act * beats) % 1) : 0,
    heave = pulse ? (coil > 0 ? w : thump * 0.6) : 0
  const lean = smooth(0.3, 1, dead),
    gone = smooth(0.8, 1, dead)
  const dull = stun || dead > 0.3,
    glow = dull ? 0x5a4a52 : lamp
  // The lattice stands still. It leans over from its feet when the mast dies.
  b.place(new V(e.p.x, e.p.y - 5, e.p.z), 0, lean * 0.25, lean * 0.6, 1 - gone * 0.85).translate(0, 5, 0)
  if (dead > 0.45) b.scatter(smooth(0.45, 1, dead), 3, 1, 5, e.p.y - 4.6)
  for (let i = 0; i < 3; i++) {
    const g = (i * TAU) / 3 + 0.5,
      dx = sin(g),
      dz = cos(g),
      nx = sin(g + TAU / 3),
      nz = cos(g + TAU / 3)
    b.rod(iron, dx * 4.4, -5, dz * 4.4, dx * 1.3, 10.5, dz * 1.3, 0.55)
    b.part('hex', enamel, dx * 4.5, -4.7, dz * 4.5, 1.9, 0.9, 1.9)
    for (let j = 0; j < 4; j++) {
      const y = -4 + j * 3.6,
        r0 = 4.4 - ((y + 5) / 15.5) * 3.1,
        r1 = 4.4 - ((y + 8.6) / 15.5) * 3.1
      b.rod(rust, dx * r0, y, dz * r0, nx * r1, y + 3.6, nz * r1, 0.26)
      b.rod(steel, dx * r0, y, dz * r0, nx * r0, y, nz * r0, 0.2)
    }
    b.wire(ink, new V(dx * 1.3, 9.5, dz * 1.3), new V(dx * 12, -5, dz * 12), 1.2, 0.1, 5)
    // Roots between the legs heave before each ground pulse.
    const rx = sin(g + PI / 3),
      rz = cos(g + PI / 3)
    b.wire(wine, new V(rx * 1.4, -3.6, rz * 1.4), new V(rx * 8.5, -5.3, rz * 8.5), -0.3 - heave * 1.6, 0.95, 5)
  }
  // The cap the top aerial stands on.
  b.part('cylinder', iron, 0, 10.35, 0, 3, 0.36, 3)
  b.rod(iron, 0, 10.5, 0, 1.8, 12.4, 0.6, 0.42)
  b.rod(iron, 1.8, 12.4, 0.6, 3.5, 11, 1, 0.32)
  b.box(steel, 0.9, 11.5, 0.3, 0.12, 0.12, 2.6, 0.3)
  b.box(steel, 2.7, 11.7, 0.8, 0.12, 0.12, 1.8, 0.3)
  b.wire(ink, new V(3.5, 11, 1), new V(3.5 + m.lagX, 8.2, 1 + m.lagZ), 0, 0.09, 3)
  // The growth swallows upward, faster with each phase.
  for (let j = 0; j < 8; j++) {
    const r = 2.5 - j * 0.14 + (0.3 + heave * 0.3) * sin(t * (2 + phase * 1.6) - j * 0.9) + hurt * 0.2
    b.part('orb', j % 2 ? wine : flesh, sin(j * 2.1) * 0.25, -4.6 + j * 1.75, cos(j * 1.7) * 0.25, r, 2.3, r)
    const lit = phase === 2 ? j % 2 === 1 : phase === 1 ? j % 3 === 1 : false
    const flow = rake ? j === 7 - (floor(t * 9) % 8) : false
    if (lit || flow) b.part('cylinder', glow, 0, -3.7 + j * 1.75, 0, r * 0.82, 0.16, r * 0.82, 0, 0, 0, !dull)
  }
  // The lantern at the foot turns with the sweeping ray.
  let sweep = t * 0.4
  if (a === 'rake') {
    const sign = e.cycle % 2 ? 1 : -1
    sweep = e.aim - sign * 0.81 + clamp((e.elapsed - e.windup - 0.88) / 2.21) * 1.94 * sign
  }
  b.part('cylinder', iron, 0, -3.78, 0, 3.5, 0.95, 3.5)
  for (let j = 0; j < (phase === 2 ? 2 : 1); j++) {
    const g = sweep + j * PI,
      sx = sin(g),
      sz = -cos(g),
      size = rake ? 0.7 + w * 0.6 + (act > 0 ? 0.6 : 0) : 0.5
    b.rod(steel, sx * 1.2, -3.78, sz * 1.2, sx * 2.3, -3.78, sz * 2.3, 0.9)
    b.part('orb', rake ? glow : hot, sx * 2.4, -3.78, sz * 2.4, size, size, size, 0, 0, 0, !dull)
  }
  // The crown: panels fold out further with each phase, and beat when it calls its drones.
  const flap = call ? (coil > 0 ? w * 0.5 : 0.5 + 0.35 * sin(act * PI * 6)) : 0,
    spread = [0.1, 0.7, 1.25][phase] + flap - stun * 0.2 + hurt * 0.08
  b.part('cylinder', iron, 0, 6.2, 0, 3.1, 0.8, 3.1)
  for (let i = 0; i < 3; i++) {
    const g = (i * TAU) / 3 + 0.5 + PI / 3,
      dx = sin(g),
      dz = cos(g)
    b.push(dx * 1.4, 6.5, dz * 1.4, atan2(dx, -dz), -spread)
    b.box(iron, 0, 2.3, 0, 1.9, 4.6, 0.3)
    b.rod(steel, 0, 0, 0.5, 0, 2.6, 0.2, 0.2)
    for (let j = 0; j < 3; j++) {
      const on = j <= phase && !dull
      b.part('box', on ? hot : 0x706067, 0, 1.1 + j * 1.2, -0.2, 1.5, 0.26, 0.12, 0, 0, 0, on)
    }
    b.pop()
  }
  const heart = [0.7, 1.1, 1.7][phase] * (1 + (call ? 0.3 * sin(t * 25) : 0))
  b.part('oct', glow, 0, 7.6 + heart * 0.5, 0, heart, heart * 1.7, heart, t, 0, 0, !dull)
  // The head turns to follow. Its lids say what is coming: wide for the guns, pinched to a
  // slit before it spits, lowered for the sweep, raised for the pulse, shut when it reels.
  b.place(
    plus5(e, dead),
    e.yaw,
    m.gaze * 0.85 * (1 - rake) +
      pulse * 0.4 * (coil > 0 ? w : 1) +
      call * 0.35 -
      rake * 0.45 -
      stun * 0.55 -
      smooth(0, 0.4, dead) * 0.9 +
      hurt * 0.05,
    stun * 0.15 * sin(t * 2.2) + lean * 0.5,
    1 - gone * 0.85,
  )
  if (dead > 0.35) b.scatter(smooth(0.35, 1, dead), 4, 2, 8, e.p.y - 4.6)
  const lid = dull
    ? 0.06
    : clamp(
        (e.alert ? 0.6 : 0.2) +
          turret * 0.4 +
          pulse * 0.4 +
          (spit ? (coil > 0 ? -0.5 * w : 0.4 * pop - 0.1) : 0) -
          call * (coil > 0 ? 0.55 * w : 0.3) -
          hurt * 0.4 +
          0.05 * sin(t * 1.1),
      )
  b.part('orb', ink, 0, 0, 0, 6.2, 6.2, 6.2)
  b.push(0, 0, 0, 0, -0.95 + lid * 0.85)
  b.part('dome', shell, 0, 1.7, 0, 6.7, 3.4, 6.7)
  b.part('arc', rust, 0, 0.1, -0.2, 7.6, 7.4, 5, 0, 0, -PI / 2)
  b.pop()
  b.push(0, 0, 0, 0, 0.95 - lid * 0.85)
  b.part('dome', skin, 0, -1.7, 0, 6.7, 3.4, 6.7, 0, PI)
  b.part('arc', wine, 0, -0.1, -0.2, 7.6, 7.4, 5, 0, PI, PI / 2)
  b.pop()
  b.part('ring', steel, 0, 0, -2.85, 4.5, 4.5, 3.4, 0, t * (0.3 + phase * 0.2))
  // The lens shows only between the lids: a full disc for the guns, a slit before it spits, all but shut
  // while it calls.
  const lens = 3 + m.charge * 0.7 + pop * 0.4,
    slit = 0.14 + 0.86 * lid
  b.part('orb', glow, 0, 0, -2.7, lens, lens * slit, 1.7, 0, 0, 0, !dull)
  b.part('oct', ink, 0, 0, -3.62, 0.55, (1.7 - m.charge * 0.9) * slit, 0.3)
  const spin = turret ? t * (4 + w * 12 + (act > 0 ? 12 : 0)) : t * 0.5
  // The gun arms: drawn in and levelled at the mark for the guns, thrown up for the pulse and brought down
  // on each beat, held low and out for the sweep, spread wide while it calls.
  const aimGuns = turret ? (coil > 0 ? w : 1) : 0,
    up = pulse ? (coil > 0 ? w : 0.6 * (1 - thump)) : 0,
    low = rake ? (coil > 0 ? w : 1) : 0,
    wide = call ? (coil > 0 ? w : 1) : 0
  for (const k of sides) {
    const sag = stun * 0.9
    const ax = k * (4.3 - aimGuns * 0.7 + wide * 0.8 + low * 0.3),
      ay = 0.1 - sag * 0.3 + up * 2.2 - low * 1.1 + wide * 0.6,
      az = -1.2 - aimGuns * 0.8 + up * 0.6
    b.limb(ink, k * 2.6, -0.3, 0, ax, ay, az, 0.85, rust)
    b.push(
      ax,
      ay + 0.1,
      az - 0.4,
      k * (aimGuns * 0.12 - wide * 0.3),
      -sag * 0.6 - smooth(0, 0.4, dead) * 0.5 + up * 0.9 - low * 0.4,
    )
    b.part('cylinder', rust, 0, 0, 0, 1.9, 3, 1.9, 0, 0, PI / 2)
    const kick = pop * 0.6
    for (let j = 0; j < 3; j++) {
      const g = spin * k + (j * TAU) / 3,
        x = cos(g) * 0.5,
        y = sin(g) * 0.5
      b.rod(iron, x, y, -1.4, x, y, -3.9 + kick, 0.5)
    }
    const hotMuzzle = !!(turret || spit) && !dull
    b.part('ring', hotMuzzle ? lamp : steel, 0, 0, -3.8 + kick, 1.7, 1.7, 1.4, 0, 0, 0, hotMuzzle)
    b.pop()
  }
}
const plus5 = (e: Enemy, dead: number) => new V(e.p.x, e.p.y - smooth(0.5, 1, dead) * 3, e.p.z)

export function islander(b: Brush, e: Enemy, m: Motion) {
  const r = b as Rig
  switch (e.type) {
    case 'Sea':
      leviathan(r, e, m)
      break
    case 'Dweller':
      dweller(r, e, m)
      break
    case 'Wraith':
      signal(r, e, m)
      break
    case 'Mast':
      mast(r, e, m)
      break
  }
}
