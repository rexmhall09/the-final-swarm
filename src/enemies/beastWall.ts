import { V, PI, arc, atan2, clamp, cos, hash, max, mix, sin, smooth } from '../game/math'
import type { Enemy } from '../game/session'
import { bone } from '../render/paint'
import { type Rig, bump, snap } from './beastKit'
import type { Motion } from './beasts'

const slab = 0x67666b,
  slabDark = 0x4f4d56,
  edge = 0xb3ad92,
  lichen = 0xc28a36,
  moss = 0x7f8644,
  flesh = 0xc4573f,
  gum = 0x93402f,
  face = 0x2a2230

const at = new V(),
  prev = new V()

// Wall crawler: a millipede as long as a cottage, its back a row of high arched plates the grey of dry-stone
// wall, edged pale and spotted with lichen, so that lying in a wall it is taken for one. Under the plates it is
// raw red, with a lit breathing hole on each side of every ring and a pair of arched legs. The head is a
// horned shield with four lit eyes over a pair of hooked venom claws, and two long feelers.
//
// The bite: it draws its head back with the claws spread over the wind-up, then jabs and snaps them shut. The
// lunge: it rears its front third into the air, claws wide, and throws itself down on the blow. Dying, it rolls
// onto its side and curls into a ring, belly in, its legs folding, and sinks.
export function wallCrawler(b: Rig, e: Enemy, m: Motion) {
  const { t, coil, act, lamp, dead, hurt } = m
  const hid = e.hidden,
    n = hid ? 5 : 9,
    lunge = e.action === 'lunge',
    bite = e.action === 'bite',
    stun = e.stun > 0 && dead <= 0 ? 1 : 0,
    w = smooth(0, 1, coil)
  const rear = lunge ? (coil > 0 ? w : 1 - smooth(0.05, 0.35, act)) : 0,
    slam = lunge && act > 0 ? bump(act, 0.1, 0.6) : 0,
    draw = bite ? (coil > 0 ? w : 1 - smooth(0, 0.2, act)) : 0,
    jab = bite && act > 0 ? snap(act * 3.4) * (1 - smooth(0.4, 1, act)) : 0
  const open = clamp(
    lunge
      ? coil > 0
        ? smooth(0, 0.7, coil)
        : 1 - smooth(0.25, 0.45, act)
      : bite
        ? coil > 0
          ? smooth(0, 0.8, coil)
          : 1 - smooth(0, 0.15, act)
        : 0.15 + 0.08 * sin(t * 2.3) + hurt * 0.4 + stun * 0.5,
  )
  const curl = smooth(0, 0.55, dead),
    sink = smooth(0.62, 1, dead),
    ph = e.stride * 2.4,
    mv = e.move * (1 - stun * 0.7),
    side = e.uid % 2 ? 1 : -1,
    c = cos(e.yaw),
    s = sin(e.yaw)
  let yaw0 = e.yaw
  prev.copy(e.p)
  for (let j = 0; j < n; j++) {
    const head = j === 0,
      tail = j === n - 1,
      f = j / (n - 1)
    // ----- where this ring lies: the head on the hit centre, the rest on the trail it has crawled, or in a line
    // behind when it has none, swaying a little
    let yaw = e.yaw,
      tilt = m.pitch
    if (head) at.copy(e.p)
    else {
      // The trail is a point every 0.36 m; between two of them the ring slides, so the body flows round a bend.
      const q = e.trail[j * 2]
      if (q && q.distanceTo(prev) < 1.6) at.lerpVectors(q, e.trail[j * 2 - 1], clamp(e.trail[0].distanceTo(e.p) / 0.36))
      else {
        const sway = sin(t * 0.9 - j * 0.8) * 0.05 * (1 - mv)
        at.set(
          prev.x - Math.sin(yaw0 + sway) * 0.72,
          prev.y - Math.tan(m.pitch) * 0.72,
          prev.z + Math.cos(yaw0 + sway) * 0.72,
        )
      }
      yaw = atan2(prev.x - at.x, at.z - prev.z)
      tilt = clamp(atan2(prev.y - at.y, 0.72), -0.8, 0.8)
    }
    // dying, it curls into a ring round a point beside its head, belly in
    if (curl > 0) {
      const R0 = 1.15,
        R = R0 * (1 - j * 0.05),
        a = j * 0.7
      const lx = side * (R0 - R * cos(a)),
        lz = R * sin(a)
      const ax = side * R * sin(a),
        az = R * cos(a)
      const cx = e.p.x + c * lx - s * lz,
        cz = e.p.z + s * lx + c * lz
      at.x = mix(at.x, cx, curl)
      at.z = mix(at.z, cz, curl)
      at.y = mix(at.y, e.p.y, curl)
      yaw += arc(yaw, e.yaw + atan2(-ax, az)) * curl
      tilt *= 1 - curl
    }
    prev.copy(at)
    yaw0 = yaw
    // how far up this ring is thrown when it rears: the head most, fading down the first third
    const lift = max(0, 1 - j / 3.5) ** 1.5,
      br = sin(t * 2.2 - j * 0.7) * 0.016
    const y =
      (hid ? -0.32 : 0) +
      lift * (rear * 1.25 - slam * 0.18 + hurt * 0.12) +
      sin(t * 3.1 - j) * 0.03 * mv -
      stun * (0.12 + 0.04 * sin(t * 3 - j)) -
      curl * 0.24 -
      sink * 0.45
    const k = (1 - 0.045 * j) * (1 - sink * 0.85)
    b.place(
      at.setY(at.y + y),
      yaw,
      tilt + lift * (rear * 0.85 - slam * 0.35 + hurt * 0.25),
      side * curl * PI * 0.5 + stun * sin(t * 2.6 - j * 0.9) * 0.14 + hurt * 0.16 * sin(j * 2.1),
      k,
    )
    // the ground under this ring, in its own frame, for its feet
    const ground = clamp((-e.height - y) / max(0.1, k), -1.2, -0.3)
    // ----- the soft red underbody, and the arched plate over it, its back edge raised over the next ring
    b.part('orb', flesh, 0, -0.22, 0, head ? 0.84 : 0.92, 0.5, 0.86)
    if (!head) {
      // each plate a stone of its own: a little higher or lower, a little askew
      const rough = hash(e.uid * 7 + j) - 0.5,
        hi = 1.56 * (1 + rough * 0.16) * (j < 4 ? 1.04 : 1)
      b.aim(
        'half',
        j % 2 ? slab : slabDark,
        0,
        -0.12 + br,
        0.02,
        rough * 0.1,
        0.14,
        1,
        rough * 0.12,
        -1,
        0,
        1.36,
        0.84,
        hi,
      )
      b.part('arc', edge, 0, -0.07 + br, 0.42, 1.4, hi * 1.02, 0.55, 0, rough * 0.12)
      // a stone knob on every other ring, lichen on every third
      if (j % 2) b.aim('spike', edge, 0, 0.62 + br, 0.12, 0, 1, 0.7, 0, 0, 1, 0.2, 0.36, 0.16)
      if (j % 3 === 1) {
        const k2 = j % 2 ? 1 : -1
        b.part('dome', j % 6 === 1 ? lichen : moss, k2 * 0.3, 0.5 + br, -0.06, 0.56, 0.14, 0.5, 0, -k2 * 0.5)
        b.part('dome', moss, -k2 * 0.42, 0.4 + br, 0.18, 0.3, 0.1, 0.28, 0, k2 * 0.8)
      }
      // pointed side plates hanging over the legs, and a lit breathing hole under each
      for (const k3 of [-1, 1]) {
        b.aim('spike', slabDark, k3 * 0.74, -0.27, 0.04, k3 * 0.55, -1, 0, 0, 0, -1, 0.12, 0.42, 0.6)
        if (!tail) b.part('orb', lamp, k3 * 0.46, -0.27, -0.12, 0.1, 0.1, 0.1, 0, 0, 0, true)
      }
    }
    // ----- legs: an arch from the hip up over the knee and down to a pointed foot, in a wave along the body;
    // stunned they splay, dying they fold in under the belly
    if (!head)
      for (const k3 of [-1, 1]) {
        const a = ph - j * 1.15 + (k3 > 0 ? 0 : PI),
          sw = sin(a) * mv * 0.28 + sin(t * 0.7 + j + k3) * 0.03,
          up = max(0, cos(a)) * mv * 0.2
        let kx = k3 * (0.98 + stun * 0.12),
          ky = 0.02 + up + lift * rear * 0.3,
          fx = k3 * (1.12 + stun * 0.25),
          fy = ground + up * 1.4,
          fz = sw
        if (hid) {
          kx = k3 * 1.08
          ky = -0.12
          fx = k3 * 1.26
          fz = 0
        }
        // a ring reared off the ground draws its feet up under it
        fy = mix(fy, -0.62, clamp(lift * rear * 1.4))
        kx = mix(kx, k3 * 0.62, curl)
        ky = mix(ky, -0.35, curl)
        fx = mix(fx, k3 * 0.2, curl)
        fy = mix(fy, -0.5, curl)
        b.rod(bone, k3 * 0.4, -0.3, 0.05, kx, ky, sw * 0.5, 0.13, false, 'taper')
        b.rod(bone, kx, ky, sw * 0.5, fx, fy, fz, 0.12, false, 'cone')
      }
    if (tail)
      for (const k3 of [-1, 1])
        b.claw(bone, k3 * 0.22, -0.05, 0.38, k3 * 0.35, 0.18 + m.lagY * 0.2, 1, 0, -1, 0, 0.72, 0.12)
    if (!head) continue
    // ----- the head: drawn back and up for the bite, jabbing forward on it; thrown up by a hit; drooping when
    // stunned; looking round when it stands
    const look = sin(t * 0.8 + e.seed) * 0.22 * (1 - mv) * (1 - w) * (1 - stun)
    b.push(
      0,
      draw * 0.12 + hurt * 0.06 - stun * 0.05,
      draw * 0.28 - jab * 0.55,
      look + hurt * 0.25 * side + stun * sin(t * 1.7) * 0.25,
      draw * 0.32 - jab * 0.3 + hurt * 0.3 - stun * 0.3,
      stun * 0.2 * side,
    )
    // a horned shield, lower at the front, its edge pale
    b.aim('half', slab, 0, -0.14, 0.0, 0, 0.32, 1, 0, -1, 0, 1.4, 0.92, 1.4)
    b.part('arc', edge, 0, -0.27, -0.44, 1.42, 1.26, 0.6, 0, 0, -0.3)
    for (const k3 of [-1, 1]) b.claw(edge, k3 * 0.34, 0.4, 0.05, k3 * 0.35, 1, 0.45, 0, 0, 1, 0.46, 0.2)
    b.part('orb', face, 0, -0.2, -0.4, 0.82, 0.44, 0.5)
    // four eyes, the outer pair big; they swell as it winds up
    const r = 0.14 + m.charge * 0.04
    for (const k3 of [-1, 1]) {
      b.part('orb', lamp, k3 * 0.25, -0.1, -0.6, r, r * 0.85, r, 0, 0, 0, true)
      b.part('orb', lamp, k3 * 0.1, -0.02, -0.66, 0.08, 0.08, 0.08, 0, 0, 0, true)
    }
    // feelers: up and forward, then curling back, swept back when it rears and trailing as it moves
    const sweep = rear * 0.5 + draw * 0.3 + curl * 0.6
    for (const k3 of [-1, 1]) {
      const mx = k3 * 0.5 + m.lagX * 0.25,
        my = 0.55 - sweep * 0.2 + sin(t * 2.7 + k3) * 0.05,
        mz = -1.0 + sweep * 0.6 + m.lagZ * 0.2
      b.rod(bone, k3 * 0.18, 0.02, -0.6, mx, my, mz, 0.06)
      b.rod(
        bone,
        mx,
        my,
        mz,
        k3 * 0.85 + m.lagX * 0.5,
        0.82 - sweep * 0.1 + sin(t * 3.3 + k3 * 2) * 0.08,
        -0.66 + sweep * 0.9 + m.lagZ * 0.4,
        0.04,
        false,
        'cone',
      )
    }
    // the venom claws: hooked, red at the root, spreading with the mouth and closing on the bite
    for (const k3 of [-1, 1]) {
      b.part('orb', gum, k3 * 0.28, -0.4, -0.42, 0.24, 0.18, 0.26)
      b.claw(bone, k3 * 0.3, -0.42, -0.46, k3 * (0.12 + open * 0.85), -0.12, -1, -k3, 0, 0, 0.72, 0.16, 0.32)
    }
    if (open > 0.3) b.part('orb', lamp, 0, -0.34, -0.56, 0.2, 0.12, 0.12, 0, 0, 0, true)
    b.pop()
  }
}
