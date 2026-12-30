import type { Landscape, Prop } from '../ui/map'
import { Brush, blend, ink, iron, mint, rust, sides, steel } from '../render/paint'
import { PI, V, abs, cos, max, min, seeded, sin, smooth } from '../game/math'

// The causeway, as the sea has left it. A cast-concrete deck laid in panels of its own size, each settled a
// little differently, crazed with cracks and tarred over; the edge kerb chipped and knocked out where the
// swell has been at it, with salt dried white on whatever faces the weather; steel plates bolted over the
// expansion joints; a cable trunk down one side and a conduit down the other, both torn loose towards the
// washed-out span, where the deck ends in rebar and a hanging flap of slab. The posts are mooring bollards
// that carry a pipe rail, now bent, now missing. Nothing here is solid beyond the posts the map already
// stands, and nothing lies in the middle lane the scavenger runs down.

const slabs = [0x8d8b80, 0x7e837f, 0x9b988b, 0x73787a, 0x868479, 0x6d7274, 0x93908a]
const salt = 0xd2cfbd,
  tar = 0x1b232a,
  grime = 0x4a5256,
  plate = 0x506069,
  weed = 0x364a36,
  driftwood = 0x7b6a58,
  bolt = 0x8a949a,
  crete = 0x5e6468

// How far gone the deck is at this distance from the shore: sound near the land, wrecked at the washed-out span.
export function storm(s: number) {
  return s < 101 ? 0.16 + 0.84 * smooth(18, 98, s) ** 1.4 : 1 - 0.65 * smooth(102, 150, s)
}

// A row of bolt heads or rivets.
function rivets(b: Brush, x: number, y: number, z: number, n: number, gap: number, along: 'x' | 'z', size = 0.12) {
  for (let i = 0; i < n; i++) {
    const o = (i - (n - 1) / 2) * gap
    b.part('cylinder', bolt, x + (along === 'x' ? o : 0), y, z + (along === 'z' ? o : 0), size, size * 0.5, size)
  }
}
// A crack running across a slab, in a few straight runs.
function crack(b: Brush, rnd: () => number, x: number, z: number, len: number) {
  let yaw = (rnd() - 0.5) * 2.4
  for (let i = 0; i < 3; i++) {
    const l = len / 3
    b.box(grime, x, 0.003, z, 0.03, 0.02, l * 1.12, yaw)
    x += sin(yaw) * l * 0.95
    z -= cos(yaw) * l * 0.95
    yaw += (rnd() - 0.5) * 1.3
  }
}
// The end of a deck where the span was torn out: the slab stops in steps and bent rebar, and a flap of deck
// hangs from it into the gap.
function fracture(b: Brush, rnd: () => number, r: number, z: number, out: number) {
  for (let i = 0; i < 7; i++) {
    const x = -r + 0.7 + (i * (2 * r - 1.4)) / 6 + (rnd() - 0.5) * 0.8,
      l = 0.7 + rnd() * 1.4
    b.rod(
      i % 2 ? rust : iron,
      x,
      -0.3,
      z,
      x + (rnd() - 0.5) * 0.9,
      -0.3 - rnd() * 0.8,
      z + out * l,
      0.045 + 0.02 * (i % 3),
    )
  }
  for (const k of sides) {
    b.box(
      slabs[(k + 3) % 6],
      k * (r * 0.5),
      -0.4,
      z + out * 0.45,
      r - 0.3,
      0.7,
      0.9 + rnd() * 0.5,
      0,
      0,
      out * 0.14 + (rnd() - 0.5) * 0.1,
    )
    b.box(crete, k * (r * 0.55), -0.85, z + out * 0.65, r - 0.9, 0.5, 1.2, 0.1 * k)
  }
  // The flap: deck still joined at the far side, hanging down into the gap.
  b.box(slabs[1], -r * 0.28, -0.7, z + out * 1.35, r * 0.88, 0.5, 2.6, 0.04, 0, out * 0.5)
  b.box(tar, -r * 0.28, -0.44, z + out * 1.4, 0.04, 0.02, 2.5, 0.04, 0, out * 0.5)
}
// A fishing boat the swell threw up on the deck and left on its back: a rounded hull, its keel and strakes
// showing, the paint gone to the primer, and a snapped outboard still on the stern.
function lifeboat(b: Brush, x: number, z: number, yaw: number) {
  const hull = 0xa9553f,
    primer = 0x8a6f60
  // The hull is a long, low dome lying on its deck, the stem stood up out of its bow, strakes down its flanks.
  b.part('dome', hull, x, 0.46, z, 2.5, 0.95, 4.5, yaw, 0.03, 0.03)
  b.part('dome', blend(hull, primer, 0.55), x + 0.2, 0.5, z - 0.3, 1.5, 0.7, 3.2, yaw + 0.03, 0.03, 0.03)
  b.box(blend(hull, ink, 0.3), x, 0.06, z, 2.55, 0.12, 4.65, yaw)
  b.box(iron, x, 0.96, z - 0.1, 0.14, 0.16, 4.0, yaw, 0, 0.03)
  b.part('wedge', hull, x, 0.5, z - 2.4, 0.2, 1.0, 1.1, yaw, 0, PI / 2 + 0.1)
  for (const k of sides) {
    for (const [dx, y] of [
      [1.0, 0.28],
      [0.72, 0.58],
    ])
      b.box(blend(hull, ink, 0.4), x + k * dx, y, z + 0.1, 0.06, 0.07, 3.8 - (y - 0.28) * 2, yaw)
    b.box(salt, x + k * 0.5, 0.82, z + 0.4, 0.06, 0.05, 2.4, yaw)
  }
  b.box(rust, x + 0.1, 0.3, z + 2.45, 0.5, 0.55, 0.4, yaw + 0.3)
  b.rod(steel, x + 0.1, 0.45, z + 2.55, x + 0.4, 0.1, z + 3.3, 0.1)
  b.wire(0x7a6d52, new V(x - 0.9, 0.3, z - 2.2), new V(x - 2.8, 0.03, z - 3.6), 0.12, 0.06, 6)
}
function bridge(b: Brush, p: Prop) {
  const { w, d, seed } = p,
    r = w * 0.5,
    f = d * 0.5,
    rnd = seeded(seed * 41 + 17),
    s0 = -p.p.z
  const hurt = (z: number) => storm(s0 - z)
  // The strip left of the deck beside the gap: ragged, narrow, joined to nothing.
  if (w < 4) {
    b.box(0x3b4149, 0, -1.45, 0, w, 1.93, d)
    b.box(slabs[1], 0, -0.37, 0, w - 0.08, 0.72, d - 0.07, 0, 0.012)
    b.box(plate, 0, 0.0, 0.2, w - 0.2, 0.06, 0.9, 0.05)
    rivets(b, 0, 0.05, 0.2, 5, 0.3, 'x')
    for (const k of sides) b.light(0xffcf72, k * 0.89, 0.039, 0, 0.15, 0.09, 2.57)
    crack(b, rnd, 0.2, -0.7, 1.4)
    for (let i = 0; i < 4; i++)
      b.rod(
        i % 2 ? rust : iron,
        -r + 0.2 + i * 0.28,
        -0.4,
        -f,
        -r + 0.1 + i * 0.3,
        -0.9 - rnd() * 0.4,
        -f - 0.7 - rnd() * 0.4,
        0.045,
      )
    b.part('ico', salt, r - 0.3, 0.0, -0.6, 0.6, 0.06, 0.8, rnd())
    return
  }
  // The body: a dark deck girder the panels sit on, with a rib down each side at every joint.
  b.box(0x3b4149, 0, -1.45, 0, w, 1.93, d)
  b.box(0x2f353c, 0, -2.0, 0, w - 0.6, 1.1, d + 0.05)
  let z = f,
    n = 0
  while (z > -f + 0.4) {
    const len = min(z + f, 3.1 + rnd() * 1.8),
      c = z - len * 0.5,
      bad = hurt(c)
    // Panels: three lanes, but the lane joints wander from course to course.
    const a = -1.6 + (rnd() - 0.5) * 0.9,
      e = 1.6 + (rnd() - 0.5) * 0.9
    const lanes = [-r, a, e, r]
    for (let j = 0; j < 3; j++) {
      const x0 = lanes[j],
        x1 = lanes[j + 1],
        cx = (x0 + x1) * 0.5,
        pw = x1 - x0 - 0.06
      const pick = slabs[Math.floor(rnd() * slabs.length)]
      // Edge panels may be gone altogether where the sea has had the deck: bare girder and rebar.
      if (j !== 1 && rnd() < 0.09 * bad) {
        b.box(0x252c33, cx, -0.62, c, pw, 0.3, len - 0.08)
        for (let q = 0; q < 5; q++)
          b.rod(
            q % 2 ? rust : iron,
            cx - pw * 0.45 + q * pw * 0.225,
            -0.45,
            c - len * 0.4,
            cx - pw * 0.45 + q * pw * 0.225 + 0.05,
            -0.45,
            c + len * 0.4,
            0.04,
          )
        for (let q = 0; q < 3; q++)
          b.part(
            'ico',
            slabs[(q + n) % 6],
            cx + (q - 1) * pw * 0.28,
            -0.42,
            c + (rnd() - 0.5) * len * 0.6,
            0.7,
            0.28,
            0.5,
            rnd() * 3,
            0.2,
            0.15,
          )
        continue
      }
      const sink = rnd() * 0.045 * (0.5 + bad)
      b.box(
        pick,
        cx,
        -0.37 - sink,
        c,
        pw,
        0.72,
        len - 0.06,
        0,
        (rnd() - 0.5) * 0.012 * bad,
        (rnd() - 0.5) * 0.012 * bad,
      )
      if (rnd() < 0.3 + 0.5 * bad)
        crack(b, rnd, cx + (rnd() - 0.5) * pw * 0.5, c + (rnd() - 0.5) * 0.7, 1.1 + rnd() * 1.1)
      // A repair: a rectangle of tarred patch, squarer than the slab round it, and the damp dark along the kerb.
      if (rnd() < 0.2 + 0.2 * bad)
        b.box(
          blend(tar, pick, 0.66),
          cx + (rnd() - 0.5) * pw * 0.5,
          0.0,
          c + (rnd() - 0.5) * len * 0.5,
          0.5 + rnd() * 0.8,
          0.02,
          0.4 + rnd() * 0.6,
          (rnd() - 0.5) * 0.3,
        )
      if (j !== 1) {
        const out = j === 0 ? x0 : x1
        b.box(blend(pick, 0x2f383d, 0.22 + 0.2 * bad), out + (j === 0 ? 0.55 : -0.55), 0.0, c, 1.1, 0.012, len - 0.15)
        // Salt, dried white in the lee of the kerb where the spray lands.
        if (rnd() < 0.3 + 0.4 * bad) {
          const sx = out + (j === 0 ? 0.6 : -0.6) + (rnd() - 0.5) * 0.5,
            sz = c + (rnd() - 0.5) * len * 0.5
          for (let q = 0; q < 4; q++)
            b.part(
              'ico',
              blend(pick, salt, 0.2 + 0.2 * rnd()),
              sx + (rnd() - 0.5) * 0.9,
              0.0,
              sz + (rnd() - 0.5) * 0.8,
              0.14 + rnd() * 0.3,
              0.035,
              0.12 + rnd() * 0.3,
              rnd() * 3,
            )
        }
      }
    }
    // A bolted steel plate over the joint between courses, now and then.
    if (n % 3 === 1 && z < f - 1) {
      const pw = 3.1 + rnd() * 2.4,
        px = (rnd() - 0.5) * (w - pw - 1.5)
      b.box(plate, px, 0.008, z, pw, 0.05, 0.95, 0.02 * (rnd() - 0.5))
      b.box(blend(plate, rust, 0.4), px, 0.012, z + 0.46, pw, 0.045, 0.05)
      rivets(b, px, 0.055, z + 0.3, max(3, Math.floor(pw / 0.55)), 0.5, 'x')
      rivets(b, px, 0.055, z - 0.3, max(3, Math.floor(pw / 0.55)), 0.5, 'x')
    }
    // The kerb, in lengths of its own: chipped, knocked out, salted along the top.
    for (const k of sides) {
      const gone = rnd() < 0.12 * bad,
        high = 0.28 + rnd() * 0.1
      if (gone) {
        for (let q = 0; q < 3; q++)
          b.rod(
            q % 2 ? rust : iron,
            k * (r - 0.15),
            -0.1,
            c - len * 0.3 + q * len * 0.3,
            k * (r + 0.1 + rnd() * 0.3),
            -0.5 - rnd() * 0.5,
            c - len * 0.3 + q * len * 0.3 + (rnd() - 0.5) * 0.4,
            0.045,
          )
        b.part('ico', slabs[(n + 2) % 6], k * (r - 0.2), 0.02, c + (rnd() - 0.5) * len * 0.5, 0.6, 0.3, 0.5, rnd() * 3)
      } else {
        b.box(
          blend(0x4c5357, slabs[(n + 1) % 7], 0.35),
          k * (r - 0.15),
          -0.02 + (high - 0.32) * 0.5,
          c,
          0.32,
          high,
          len - 0.07,
          0,
          (rnd() - 0.5) * 0.03,
        )
        if (rnd() < 0.5)
          b.part(
            'ico',
            salt,
            k * (r - 0.15),
            0.15 + (high - 0.32) * 0.5,
            c + (rnd() - 0.5) * len * 0.4,
            0.34,
            0.06,
            len * (0.2 + rnd() * 0.4),
            0,
          )
      }
      // A rib under the kerb at the joint, crusted white at the waterline and bearded with weed.
      b.box(crete, k * (r + 0.02), -1.35, z, 0.22, 1.7, 0.42)
      b.box(salt, k * (r + 0.1), -1.52, z, 0.06, 0.22, len * 0.9, 0, 0, 0)
      if (rnd() < 0.6)
        b.rod(
          weed,
          k * (r + 0.1),
          -1.5,
          c + (rnd() - 0.5) * len * 0.6,
          k * (r + 0.15),
          -2.1,
          c + (rnd() - 0.5) * len * 0.6,
          0.05,
        )
      // The lane lights down the edge, every so often one out.
      b.box(ink, k * (r - 0.82), -0.022, c, 0.15, 0.045, len - 0.046)
      if ((n + 2 * k) % 2 === 0 && rnd() < 0.85 - 0.3 * bad)
        b.light(0xffd07c, k * (r - 0.5), 0.096, c, 0.16, 0.09, 0.81)
    }
    z -= len
    n++
  }
  // The utility runs. West side: a cable trunk with its lid, lifted off in places so the bundle shows. East
  // side: a conduit on standoffs. Both are torn loose, and trail into the sea, towards the gap.
  const tray = -(r - 0.42),
    pipe = r - 0.42
  for (let zz = f - 0.2; zz > -f + 0.6; zz -= 1.8) {
    const bad = hurt(zz),
      cut = rnd() < 0.2 + 0.4 * bad
    b.box(iron, tray, 0.1, zz - 0.9, 0.5, 0.2, 1.7)
    if (!cut) b.box(blend(steel, 0x7d8288, 0.3), tray, 0.22, zz - 0.9, 0.46, 0.05, 1.62, 0, 0.02 * (rnd() - 0.5))
    else
      for (let q = 0; q < 3; q++)
        b.rod(
          q === 1 ? 0x2a4d5c : ink,
          tray - 0.15 + q * 0.15,
          0.18,
          zz - 0.1,
          tray - 0.15 + q * 0.15 + (rnd() - 0.5) * 0.12,
          0.18,
          zz - 1.7,
          0.07,
        )
    b.rod(steel, pipe, 0.22, zz - 0.9, pipe, 0.22, zz - 0.9 - (rnd() < 0.15 * bad ? 0.4 : 1.7), 0.15)
    b.box(iron, pipe, 0.1, zz - 0.4, 0.3, 0.2, 0.12)
    b.box(iron, pipe, 0.1, zz - 1.4, 0.3, 0.2, 0.12)
    b.box(bolt, pipe, 0.265, zz - 0.4, 0.2, 0.025, 0.1)
  }
  // Where the cable goes over the side.
  for (let i = 0; i < 3; i++) {
    const zz = f - 6 - (i + rnd()) * (d / 3.4),
      bad = hurt(zz)
    if (bad < 0.35) continue
    const k = i % 2 ? 1 : -1
    b.wire(ink, new V(k * (r - 0.5), 0.25, zz), new V(k * (r + 1.1), -2.6, zz - 1.2), 0.5, 0.075, 8)
    b.wire(0x2a4d5c, new V(k * (r - 0.6), 0.25, zz - 0.2), new V(k * (r + 0.7), -2.4, zz - 1.8), 0.4, 0.06, 8)
  }
  // Storm wrack lodged along the edges: a log, a heap of weed, a coil of rope, a buoy.
  const wrack = 3 + Math.floor(5 * hurt(0))
  for (let i = 0; i < wrack; i++) {
    const zz = f - 3 - rnd() * (d - 6),
      bad = hurt(zz),
      k = rnd() < 0.5 ? -1 : 1,
      x = k * (r - 1.0 - rnd() * 0.8)
    if (rnd() > 0.3 + bad) continue
    const kind = i % 4
    if (kind === 0) b.box(driftwood, x, 0.07, zz, 0.2, 0.17, 1.6 + rnd() * 1.4, (rnd() - 0.5) * 0.9, 0, 0.03)
    else if (kind === 1)
      for (let q = 0; q < 5; q++)
        b.part(
          'ico',
          q % 2 ? weed : blend(weed, 0x5a5a3e, 0.5),
          x + (rnd() - 0.5) * 0.9,
          0.04,
          zz + (rnd() - 0.5) * 0.9,
          0.5 + rnd() * 0.4,
          0.09,
          0.4 + rnd() * 0.3,
          rnd() * 3,
        )
    else if (kind === 2) b.part('ring', 0x9a8760, x, 0.06, zz, 0.9, 0.9, 0.9, 0, PI / 2 + 0.05)
    else {
      b.part('orb', 0xc0553a, x, 0.2, zz, 0.42)
      b.part('ring', iron, x, 0.42, zz, 0.2, 0.2, 0.2)
      b.wire(0x7a6d52, new V(x, 0.4, zz), new V(x + k * 1.3, 0.05, zz - 0.6), 0.1, 0.05, 5)
    }
  }
  // One boat, on the west edge a little before the gap.
  if (s0 - f < 0 && s0 + f > 90) lifeboat(b, -r + 1.55, s0 - 84, 0.12)
  // The ends of the deck at the washed-out span.
  const sa = s0 - f,
    sb = s0 + f
  if (abs(sa - 99) < 4) fracture(b, rnd, r, -f, -1)
  if (abs(sb - 102) < 4) fracture(b, rnd, r, f, 1)
}

// The mooring bollards that line the deck, and the pipe rail they carry.
const piers = new WeakMap<Landscape, Prop[]>()
function neighbour(m: Landscape, p: Prop) {
  let all = piers.get(m)
  if (!all) piers.set(m, (all = m.props.filter((q) => q.kind === 'pier')))
  let best: Prop | undefined
  for (const q of all)
    if (q !== p && Math.sign(q.p.x) === Math.sign(p.p.x) && q.p.z < p.p.z && (!best || q.p.z > best.p.z)) best = q
  return best
}
function pier(m: Landscape, p: Prop, b: Brush) {
  const { h, seed } = p,
    rnd = seeded(seed * 53 + 5),
    k = p.p.x > 0 ? 1 : -1
  if (h > 4) {
    // A pylon: a flanged foot, a riveted column in plated lengths, a cable saddle at the head.
    b.box(0x43484c, 0, 0.06, 0, 1.5, 0.14, 1.5)
    for (const x of sides) for (const z of sides) b.part('cylinder', bolt, x * 0.58, 0.18, z * 0.58, 0.16, 0.1, 0.16)
    b.box(iron, 0, h * 0.45, 0, 0.8, h * 1.0, 0.82)
    for (const x of sides) b.box(steel, x * 0.36, h * 0.46, 0, 0.12, h, 0.9)
    for (let y = 1.2; y < h - 0.4; y += 1.3) {
      b.box(blend(iron, steel, 0.5), 0, y, 0, 0.9, 0.1, 0.92)
      rivets(b, 0, y + 0.01, 0.47, 4, 0.2, 'x', 0.1)
      rivets(b, 0, y + 0.01, -0.47, 4, 0.2, 'x', 0.1)
    }
    b.box(rust, 0.2 * k, h * 0.5, 0.42, 0.14, h * 0.8, 0.04)
    b.box(rust, 0, h + 0.04, 0, 1.17, 0.36, 1.19)
    b.part('cylinder', steel, 0, h + 0.3, 0, 0.5, 1.0, 0.5, 0, PI / 2)
    b.part('ico', salt, -0.2, h + 0.24, 0.2, 0.7, 0.1, 0.6, rnd())
    b.rod(steel, 0, h * 0.83, 0, k * 0.79, -1.32, 8, 0.46)
    b.wire(ink, new V(0, h, 0), new V(k * 0.4, 0.15, -18), 2.71, 0.116)
    // The second stay has parted: it hangs from the head, frayed, and swings clear of the deck.
    b.wire(ink, new V(0, h * 0.73, 0), new V(k * 0.4, 0.15, -12), 1.21, 0.085)
    b.rod(ink, 0, h * 0.73, -0.3, k * 0.5, h * 0.73 - 2.2, -0.9, 0.085)
    b.light(mint, 0, h + 0.11, 0, 0.41, 0.24, 0.41)
    return
  }
  // A cast bollard on a bolted plate: tapering body, a ring for the mooring line, a rust cap salted white.
  b.box(0x474c50, 0, 0.04, 0, 1.28, 0.09, 1.28)
  for (const x of sides) for (const z of sides) b.part('cylinder', bolt, x * 0.5, 0.11, z * 0.5, 0.13, 0.07, 0.13)
  b.part('taper', iron, 0, h * 0.45, 0, 0.8, h * 0.84, 0.82)
  b.part('cylinder', blend(rust, 0x3a2e2a, 0.25), 0, h * 0.8, 0, 0.98, 0.16, 1.0)
  b.part('cylinder', rust, 0, h * 0.9, 0, 0.74, 0.12, 0.76)
  b.part('ico', salt, 0.05, h * 0.97, -0.05, 0.62, 0.1, 0.6, rnd() * 3)
  b.part('ring', steel, k * 0.4, h * 0.55, 0, 0.5, 0.5, 0.5, PI / 2)
  b.box(rust, -0.18 * k, h * 0.42, 0.37, 0.1, h * 0.55, 0.03)
  b.part('ico', salt, 0, 0.14, 0, 1.0, 0.16, 1.0, rnd() * 3)
  if (seed % 3 === 0) b.part('ring', 0x9a8760, k * 0.1, h * 0.7, 0, 0.88, 0.88, 0.88, 0, PI / 2 - 0.15)
  // The rail runs to the next post: a pipe with a cable under it, whole, bent down at one end, or gone.
  const q = neighbour(m, p)
  if (!q) return
  const dz = q.p.z - p.p.z,
    x = k * 0.4,
    hi = h * 0.84 + 0.1,
    bad = storm(-p.p.z),
    roll = rnd()
  // The nearer the gap, the less rail there is.
  const state = roll < 0.6 - 0.45 * bad ? 0 : roll < 0.72 ? 3 : roll < 0.86 ? 2 : 4
  if (state === 0) {
    // Whole.
    b.rod(steel, x, hi, -0.4, x, hi, dz + 0.4, 0.085)
    b.wire(0x2b3037, new V(x, hi - 0.35, -0.4), new V(x, hi - 0.35, dz + 0.4), 0.18, 0.045, 6)
    b.box(iron, x, hi - 0.2, dz * 0.5, 0.05, 0.4, 0.07)
  } else if (state === 2) {
    // Bent: it has fallen from the far post and lies on the deck edge.
    b.rod(steel, x, hi, -0.4, x - k * 0.1, hi - 0.25, dz * 0.55, 0.085)
    b.rod(steel, x - k * 0.1, hi - 0.25, dz * 0.55, x - k * 0.25, 0.1, dz * 0.88, 0.085)
    b.wire(0x2b3037, new V(x, hi - 0.35, -0.4), new V(x - k * 0.3, 0.05, dz * 0.92), 0.12, 0.045, 6)
  } else if (state === 3) {
    // Only the cable is left, sagging.
    b.wire(0x2b3037, new V(x, hi - 0.1, -0.4), new V(x, hi - 0.1, dz + 0.4), 0.45, 0.05, 8)
  } else {
    // A stub, snapped off, and the bracket for the rest.
    b.rod(steel, x, hi, -0.4, x, hi - 0.1, dz * 0.28, 0.085)
    b.part('ring', iron, x, hi, dz * 0.28, 0.2, 0.2, 0.2, PI / 2)
  }
}

export { bridge, pier }
