import { Bot, Up } from '../game/ids'
import { cradleContacts } from './cradle'
import { bank } from './facility'
import { Landscape, type Knot, type Prop, type PropKind } from '../ui/map'
import { PI, TAU, abs, atan2, cos, hash, hypot, max, min, seeded, sin } from '../game/math'
import { CEILING, CS, CX, EQUATOR, INLET, NAVE, OUTER, RIBS, SPAN, SPINE, dome, ringAt, vault } from './shipPlan'
import { inlays } from './shipHull'

export { shipProp } from './shipHull'
export { core, shipLamps, shipMotion } from './shipHeart'

// Area 5. A causeway runs up the nave to an overlook, turns along three quarters
// of a ring around the core and comes in over one bridge from the east. Nothing
// encloses the decks: each one hangs in the hull with a drop on both flanks.
export function ship() {
  const knots: Knot[] = [
    [0, -OUTER, 0, 9],
    [0, 46 - OUTER, 0, 7],
    [0, 0, 0, 7],
    [0, 170, 0, 7],
    ...[0, 45, 90, 135, 180, 225, 270].map((a): Knot => [...ringAt(a), 0, 7]),
    [30, CS, 0, 6],
    [13, CS, 0, 6],
  ]
  const m = new Landscape(5, knots, [CX, CS])
  const decks: number[][] = []
  const floors: Prop[] = []
  // Distances along the way are measured from the head of the outer nave.
  const at = (n: number, off = 0) => m.along(n + OUTER, off)
  const facing = (n: number) => {
    const d = n + OUTER
    const l = m.path.find((l) => l.start + l.len >= d) ?? m.path[m.path.length - 1]
    return atan2(l.dx, -l.dz)
  }
  // `guard` is the share of an edge that carries a parapet. The rest is a bare kerb.
  function deck(x: number, s: number, w: number, d: number, yaw = 0, guard = 0.78, style = 0) {
    m.room(x, s, w, d, yaw)
    m.prop('deck', x, s, w, CEILING + style, d, yaw, false, 0)
    decks.push([x, s, w, d, yaw, guard])
    floors.push(m.props[m.props.length - 1])
  }
  function pad(d: number, off: number, w: number, len: number, guard = 0.78, style = 0) {
    const q = at(d, off)
    deck(q.x, -q.z, w, len, facing(d), guard, style)
  }
  function put(
    kind: PropKind,
    d: number,
    off: number,
    w: number,
    h: number,
    depth: number,
    turn = 0,
    solid = true,
    base = 0,
  ) {
    const q = at(d, off)
    m.prop(kind, q.x, -q.z, w, h, depth, facing(d) + turn, solid, base)
  }
  const cache = (d: number, off: number, kind: 'Upgrade' | 'Repair' | 'Build' | 'Trade', n: number) => {
    const q = at(d, off)
    m.cache([q.x, -q.z, kind, n])
  }
  const camp = (d: number, off: number, kind: 'Soldier' | 'Guard' | 'Leech' | 'Hunter' | 'Pipe', n = 1) => {
    const q = at(d, off)
    m.camp([q.x, -q.z, kind, n, facing(d) + PI])
  }
  const octagon = (x: number, s: number, size: number, yaw: number, guard = 0.78, style = 1) => {
    deck(x, s, size, size, yaw, guard, style)
    deck(x, s, size, size, yaw + PI / 4, guard)
  }

  // The dock throat and the nave.
  deck(0, 20 - OUTER, 18, 60, 0, -1)
  deck(0, 173, 14, 254)
  deck(0, 64, 30, 22, 0, 0.78, 1)
  deck(0, 64, 22, 30)
  deck(-17, 112, 20, 8)
  deck(-27, 112, 10, 20, 0, 0.9, 1)
  deck(0, 170, 38, 30, 0, 0.78, 1)
  deck(0, 170, 26, 42)
  deck(15.5, 228, 17, 8)
  deck(28, 228, 10, 30, 0, 0.9, 1)
  deck(0, 296, 34, 22, 0, 0.6, 1)
  deck(0, 296, 24, 24, PI / 4, 0.6)
  // The ring. Narrow through the rookery, broad where the garrison stands.
  const lanes = [13, 13, 9, 9, 17, 17]
  for (let i = 0; i < 6; i++) {
    const l = m.path[4 + i]
    deck(l.x + l.dx / 2, -(l.z + l.dz / 2), lanes[i], l.len + 2, atan2(l.dx, -l.dz), i === 2 || i === 3 ? 0.55 : 0.78)
  }
  const [sw, west, nw, north, ne, east] = [45, 90, 135, 180, 225, 270].map((a) => ringAt(a))
  octagon(sw[0], sw[1], 20, PI / 8)
  deck(-90, 380, 30, 34, 0, 0.78, 1)
  deck(west[0], west[1], 22, 22, PI / 4)
  octagon(nw[0], nw[1], 18, PI / 8, 0.55)
  deck(0, 468, 36, 26, 0, 0.7, 1)
  deck(north[0], north[1], 24, 24, PI / 4, 0.7)
  octagon(ne[0], ne[1], 28, PI / 8)
  deck(88, 380, 30, 32, 0, 0.85, 1)
  deck(east[0], east[1], 24, 24, PI / 4, 0.85)
  pad(328, -13, 14, 22, 0.9, 1)
  pad(392, 9.5, 8, 14, 1, 1)
  pad(457, -10, 12, 16, 0.6, 1)
  pad(521, 0, 20, 18, 0.55, 1)
  pad(585, -15, 14, 24, 0.9, 1)
  pad(650, -14, 12, 20, 0.9, 1)
  // The bridge and the floor under the core.
  deck(57, CS, 60, 11, 0, 1)
  deck(68, CS, 10, 20, 0, 1, 1)
  deck(CX, CS, 60, 60, 0, 1, 2)
  deck(CX, CS, 60, 60, PI / 4, 1, 2)
  // The outer nave. A gallery runs up each flank, off the way and back beside it, to a deck at its far end.
  deck(0, -28.5, 14, 149)
  deck(0, -70, 30, 20, 0, 0.78, 1)
  deck(0, -10, 32, 22, 0, 0.78, 1)
  deck(-19, -70, 10, 8)
  deck(-27, -70, 7, 14)
  deck(-27, -43, 7, 40, 0, 0.6)
  deck(-26, -14, 14, 20, 0, 0.9, 1)
  deck(17, -36, 22, 8)
  deck(27, -34, 7, 14)
  deck(27, -6.5, 7, 41, 0, 0.6)
  deck(26, 24, 14, 22, 0, 0.9, 1)

  // The glass garden's deck, eight-sided, hung out between two ribs west of the nave, and the short way across to it.
  const [gx, gs] = [-22, 213.5]
  for (let i = 0; i < 4; i++) deck(gx, gs, 10.77, 26, (i * PI) / 4, 0.9, 2)
  deck(-8, gs, 4, 5, 0, 1, 2)

  // A deck's two gold lines stop where another deck covers them, so none runs across a platform or another line.
  const covered = (x: number, z: number, self: number) =>
    decks.some(([a, b, w, d, yaw], i) => {
      const u = (x - a) * cos(yaw) + (z + b) * sin(yaw),
        v = (z + b) * cos(yaw) - (x - a) * sin(yaw)
      return i !== self && abs(u) < w / 2 - 0.05 && abs(v) < d / 2 - 0.05
    })
  decks.forEach(([x, s, w, d, yaw], i) => {
    const c = cos(yaw),
      sn = sin(yaw),
      half = (d - 1.4) / 2,
      runs: [x: number, from: number, to: number][] = []
    for (const lx of [-(w / 2 - 1.15), w / 2 - 1.15]) {
      let from: number | undefined
      for (let t = -half; ; t = min(half, t + 0.25)) {
        const bare = !covered(x + lx * c - t * sn, -s + lx * sn + t * c, i)
        if (bare) from ??= t
        if (from !== undefined && (!bare || t === half)) {
          if (t - from > 1) runs.push([lx, from, t])
          from = undefined
        }
        if (t === half) break
      }
    }
    inlays.set(floors[i], runs)
  })

  // Every edge over the drop gets a kerb, an outrigger and, mostly, a parapet.
  // Finding them from the floor itself keeps a rail out of every doorway.
  let edges = 0
  for (const [x, s, w, d, yaw, guard] of decks) {
    if (guard < 0) continue
    const c = cos(yaw),
      sn = sin(yaw)
    for (const [ex, ez, half, len] of [
      [c, sn, w / 2, d],
      [-c, -sn, w / 2, d],
      [-sn, c, d / 2, w],
      [sn, -c, d / 2, w],
    ]) {
      // (ex, ez) points out of the deck. The edge runs along (-ez, ex).
      const px = x + ex * half,
        pz = -s + ez * half
      const open = (t: number) => m.ground(px - ez * t + ex * 0.75, pz + ex * t + ez * 0.75) < -5
      let from: number | undefined
      for (let t = -len / 2 + 0.25; t < len / 2 + 0.5; t += 0.5) {
        const free = t < len / 2 && open(t)
        if (free && from === undefined) from = t - 0.25
        if (free || from === undefined) continue
        const run = t - 0.25 - from,
          n = max(1, Math.round(run / 6.4))
        for (let i = 0; i < n && run > 0.9; i++) {
          const u = from + ((i + 0.5) * run) / n,
            size = run / n
          const rx = px - ez * u,
            rz = pz + ex * u,
            turn = atan2(ex, -ez)
          const high = hash(edges, 5) < guard && size > 1.4 ? 1.05 : 0
          // Width, parapet height and the reach of a hanger, if it carries one. In the
          // nave the hangers from both edges meet under the spine, so only an edge that faces out
          // from it carries one: from any other it would cross the walkway.
          const tip = abs(rx + ex * 2.7)
          const hanger =
            edges % 4 || -rz < 54 - OUTER ? 0 : -rz >= INLET - 8 ? 0.8 : tip < 24 && ex * Math.sign(rx) > 0.7 ? tip : 0
          m.prop('rail', rx, -rz, size, high, hanger, turn, false, 0)
          if (high) m.block(rx - ex * 0.22, -(rz - ez * 0.22), size - 0.06, high, 0.44, turn, 0)
          edges++
        }
        from = undefined
      }
    }
  }

  // Throat. The scavenger arrives through the docking ring at its sealed end.
  for (const k of [-1, 1]) {
    for (const s of [-5, 5, 15, 25, 35, 45]) m.prop('dock', k * 10, s - OUTER, 10, 11, 2, (k * PI) / 2, true, 0)
    put('blade', 31 - OUTER, k * 5.6, 1.3, 6.4, 3.2, k * 0.2)
  }
  m.prop('dock', 0, -11 - OUTER, 18, 11, 2, PI, true, 0)
  m.prop('dock', 0, 20 - OUTER, 22, 11, 60, 0, false, 11)
  m.prop('iris', 0, 50.6 - OUTER, 26, 6, 2.6, 0, false, 0)
  for (const k of [-1, 1]) m.block(k * 9.2, 50.6 - OUTER, 4.6, 5, 3, 0, 0)

  // Hull. Ribs straddle the nave; a second set meets over the core.
  for (let s = NAVE[0] - OUTER; s <= NAVE[1]; s += SPAN) {
    m.prop('ship', 0, s, 76, 53, 4, 0, false, 0)
    m.prop('spine', 0, s + SPAN / 2, 8, SPINE, SPAN, 0, false, 0)
  }
  m.prop('spine', 0, NAVE[0] - OUTER - SPAN / 2, 8, SPINE, SPAN, 0, false, 0)
  m.prop('iris', 0, INLET, 84, 6, 5, 0, false, 0)
  for (let i = 0; i < RIBS; i++) {
    // Two ribs are left out where the nave enters, and their bays have no vault.
    const a = ((i + 0.5) * TAU) / RIBS
    if (i === 0 || i === RIBS - 1) continue
    m.prop('arch', CX - EQUATOR * sin(a), CS - EQUATOR * cos(a), 150, i === RIBS - 2 ? 0 : 1, 150, a, false, 0)
  }
  m.prop('cradle', CX, CS, 60, 56, 60, 0, false, 0)
  cradleContacts(m)

  // Dormant hunters hang in ranks along the first half of the nave.
  for (const k of [-1, 1])
    for (const s of [87, 108, 129]) {
      for (const x of [13, 21, 29]) {
        if (k < 0 && x > 13 && s > 98 && s < 126) continue
        if (x === 29 && s === 129) continue
        m.prop('wings', k * x, s + (x === 21 ? 5 : 0), 5, x === 13 ? 9.5 : 12.6, 17, 0, false, x === 13 ? 3.6 : 0.5)
      }
    }

  // Server arks. Some hang low beside the decks and a few far overhead.
  const rnd = seeded(5150)
  const clear = (x: number, s: number, r: number) => {
    for (let i = 0; i < 8; i++) if (m.ground(x + r * cos(i * 0.785), -s + r * sin(i * 0.785)) > -5) return false
    return m.ground(x, -s) < -5
  }
  const arks: number[][] = []
  const ark = (x: number, s: number, w: number, h: number, base: number, top: number) => {
    if (arks.some((a) => hypot(a[0] - x, a[1] - s) < (a[2] + w) * 0.5 + 3)) return
    arks.push([x, s, w])
    m.prop('pod', x, s, w, h, max(2, top - base - h), rnd() * TAU, false, base)
  }
  // Fixed great arks frame the overlook, the terrace and the bridge.
  for (const [x, s, w, h, base] of [
    [-25, 282, 9, 24, -7],
    [25, 282, 9, 24, -7],
    [-105, 356, 10, 26, -8],
    [-109, 398, 9, 22, -4],
    [-22, 492, 10, 26, -9],
    [24, 490, 9, 22, -5],
    [98, 350, 9, 22, -6],
    [100, 410, 10, 26, -9],
    [62, 359, 8, 20, -13],
    [50, 401, 8, 20, -13],
  ])
    ark(x, s, w, h, base, s < INLET + 12 ? vault(x) - 3 : dome(hypot(x - CX, s - CS)) - 2)
  for (let i = 0; i < 90; i++) {
    const x = (rnd() < 0.5 ? -1 : 1) * (13 + rnd() * 16),
      s = 62 + rnd() * 190
    const w = 4.6 + rnd() * 2.6,
      h = 9 + rnd() * 9,
      base = -12 + rnd() * 20
    if (s > 78 && s < 142 && base > -16) continue
    if (clear(x, s, w * 0.5 + 2.4)) ark(x, s, w, h, base, vault(x) - 3)
  }
  for (let i = 0; i < 260; i++) {
    const a = rnd() * TAU,
      inner = rnd() < 0.42,
      rho = inner ? 47 + rnd() * 23 : 95 + rnd() * 17
    const x = CX + rho * sin(a),
      s = CS + rho * cos(a)
    const w = 4.6 + rnd() * 3,
      h = 9 + rnd() * 10,
      base = (inner ? -18 : -12) + rnd() * 22
    if (s < INLET + 8 && abs(x) < 40) continue
    if (clear(x, s, w * 0.5 + 2.6)) ark(x, s, w, h, base, dome(rho) - 2)
  }
  // More of them down the outer nave.
  const lead = seeded(6151)
  for (let i = 0; i < 80; i++) {
    const x = (lead() < 0.5 ? -1 : 1) * (13 + lead() * 17),
      s = -86 + lead() * 146,
      w = 4.6 + lead() * 2.6,
      h = 9 + lead() * 9,
      base = -12 + lead() * 20
    if (clear(x, s, w * 0.5 + 2.4)) ark(x, s, w, h, base, vault(x) - 3)
  }
  // Nests of the data swarm hang along the rookery, under its edges and overhead.
  for (let d = 430, i = 0; d < 550; d += 6.5, i++) {
    const high = i % 3 === 1,
      side = i % 2 ? 1 : -1
    const q = at(d, side * (high ? 10 + rnd() * 5 : 5.6 + rnd() * 1.6))
    if (m.ground(q.x, q.z) > -5) continue
    m.prop('husk', q.x, -q.z, 3 + rnd() * 2, 5 + rnd() * 4, 34, rnd() * TAU, false, high ? 7 + rnd() * 7 : -1.5)
  }

  // Cover. Low plinths break the long sightlines; fins hide a standing figure.
  const plinth = (d: number, off: number, turn = 0, w = 3.4) => put('slab', d, off, w, 1.5, 1.25, turn)
  const fin = (d: number, off: number, turn = 0) => put('blade', d, off, 1.3, 6.4, 3.2, turn)
  for (const k of [-1, 1]) {
    plinth(61, k * 8)
    fin(71, k * 11, k * 0.5)
    fin(160, k * 10.5, -k * 0.4)
    plinth(178, k * 6.5)
    put('glass', 170, k * 15.5, 6, 7, 0.5, PI / 2)
    fin(290, k * 12.5, k * 0.6)
    fin(359, k * 7, k * 0.3)
    plinth(521, k * 6.5, PI / 2)
    plinth(570, k * 5.2, 0, 4.2)
    plinth(600, k * 5.2, 0, 4.2)
    fin(616, k * 10, k * 0.4)
    plinth(636, k * 5.2, 0, 4.2)
    plinth(668, k * 5.2, 0, 4.2)
    plinth(711, k * 3.3, PI / 2, 2.6)
  }
  for (const [d, off] of [
    [92, -4.3],
    [104, 4.4],
    [128, -4.4],
    [141, 4.2],
    [204, 4.4],
    [222, -4.4],
    [244, 4.4],
    [258, -4.2],
    [271, 4.4],
    [312, 4],
    [341, -4.2],
    [376, 4.2],
    [411, -4.2],
    [441, 2.6],
    [474, -2.6],
    [504, 2.6],
    [539, -2.6],
  ])
    plinth(d, off, PI / 2, abs(off) < 3 ? 2.6 : 3.4)
  m.prop('blade', -95, 367.5, 1.3, 6.4, 3.2, 0.5, true, 0)
  m.prop('blade', -96, 392.5, 1.3, 6.4, 3.2, 2.5, true, 0)
  fin(553, -8, 0.4)
  fin(542.5, -15, -0.3)
  put('glass', 545, -17, 7, 8, 0.5, 0.2)
  fin(595, -17.3, 0.2)
  put('glass', 654, -17, 6, 7, 0.5)
  fin(682, -9, 0.3)
  fin(682, 9, -0.3)
  put('glass', 685.6, -12.4, 7, 8, 0.5, 0.3)
  // Moon gates mark the ring, the bridge and the last step.
  // The tube of a gate only lands on the floor where the deck is wide enough.
  put('iris', 303, 0, 26, 6, 0, 0, false)
  put('iris', 733, 0, 22, 5, 0, 0, false)
  put('iris', 691, 0, 26, 6, 2.6, 0, false)
  for (const k of [-1, 1]) {
    const q = at(691, k * 9.2)
    m.block(q.x, -q.z, 4.6, 5, 3, facing(691), 0)
  }
  // Rack banks, two with one cabinet too many.
  {
    // Along the back of its side deck, clear of the way onto it.
    const q = at(228, 30.5)
    bank(m, q.x, -q.z, 7, PI / 2, 4)
    const r = at(328, -17.5)
    bank(m, r.x, -r.z, 7, facing(328) - PI / 2, 2)
    bank(m, -102.5, 380, 9, -PI / 2)
    bank(m, 0, 478.2, 9, 0)
    const t = at(585, -20)
    bank(m, t.x, -t.z, 7, facing(585) - PI / 2)
  }
  // Coolant mains cross above the ring where the two siphons hang.
  put('pipe', 392, -2, 3, 9.4, 46, PI / 2, false)
  put('pipe', 553, -6, 3, 9.4, 44, 0.2, false)

  // The inner claws are ringed by low plinths and tall fins.
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6
    m.prop('slab', CX + 17.5 * sin(a), CS - 17.5 * cos(a), 3.8, 1.5, 1.25, a + PI / 2, true, 0)
    const b = a + PI / 6 + (i === 1 ? 0.16 : 0)
    if (i !== 1) m.prop('blade', CX + 25 * sin(b), CS - 25 * cos(b), 1.3, 6.4, 3.2, b, true, 0)
  }

  // The outer nave: cover on its decks, and what lies at the ends of its galleries.
  for (const k of [-1, 1]) {
    plinth(-72, k * 8)
    fin(-10, k * 11.5, k * 0.4)
    plinth(-16, k * 6)
  }
  for (const [d, off] of [
    [-86, 4.3],
    [-52, -4.3],
    [-24, 4.3],
    [16, -4.3],
    [34, 4.3],
  ])
    plinth(d, off, PI / 2)
  put('glass', -14, -32.4, 6, 7, 0.5, PI / 2)
  put('glass', 24, 32.4, 6, 7, 0.5, PI / 2)
  m.cache(
    [-28, -9, 'Upgrade', Up.CheaperDrones],
    [-23, -20, 'Repair', Bot.SlowField],
    [28, 31, 'Upgrade', Up.HealOnKill],
    [23, 20, 'Build', Bot.Anchor],
  )
  camp(-80, 0, 'Soldier', 3)
  camp(-45, -27, 'Leech')
  camp(-14, -26, 'Guard')
  camp(-34, 1, 'Hunter', 3)
  camp(-8, 3, 'Soldier', 3)
  camp(24, 26, 'Guard', 2)
  camp(30, 0, 'Hunter', 3)

  // The piece of living land the company keeps (garden.ts). The best of it is up on the ring beam, past the length that fell.
  m.prop('garden', gx, gs, 26, 10, 26, -PI / 2, false, 0)
  m.cache(
    [gx - 9.7, gs - 4.1, 'Upgrade', Up.MoreDroneSlots, 3.4],
    [gx - 1.4, gs - 0.6, 'Upgrade', Up.HealthRegen, 0.88],
    [gx - 3.5, gs + 8.7, 'Repair', Bot.Healer],
  )
  m.camp([gx + 2.6, gs + 4.9, 'Snapper', 1, PI / 2], [gx + 7.5, gs - 5, 'Guard', 1, PI / 2])

  cache(10 - OUTER, 2, 'Upgrade', Up.MaxHealth)
  cache(64, -11, 'Upgrade', Up.FasterFire)
  cache(112, -20, 'Upgrade', Up.DroneDamage)
  cache(170, -13, 'Repair', Bot.Healer)
  cache(185, 9, 'Upgrade', Up.MoreDamage)
  cache(228, 17, 'Upgrade', Up.CriticalHits)
  cache(298, 12, 'Build', Bot.Gunner)
  cache(328, -10.5, 'Upgrade', Up.Armour)
  cache(392, 10.5, 'Upgrade', Up.AimAssist)
  m.cache([-94, 380, 'Build', Bot.EMP], [80, 408, 'Alarm', 0])
  // Benches that sell, off to the sides.
  m.cache(
    [-26, -74, 'Tune', Up.HealthRegen],
    [28, -26, 'Slot', 0],
    [-27, 119, 'Tune', Up.MoreDamage],
    [26, 216, 'Tune', Up.StrongerInTheAir],
    [15, 294, 'Tune', Up.DroneDamage],
    [-101, 366, 'Tune', Up.MaxHealth],
    [27, 2, 'Cell', 1],
    [-26, 105, 'Cell', 1],
    [27, 230, 'Scrap', 0],
    [-9, 291, 'Cell', 1],
  )
  cache(457, -11, 'Upgrade', Up.DoubleJump)
  cache(515, 7, 'Upgrade', Up.DroneHealth)
  cache(553, -12, 'Trade', Bot.Lift)
  cache(585, -15, 'Upgrade', Up.DroneFireRate)
  cache(650, -14, 'Repair', Bot.Shield)
  cache(680, -11, 'Upgrade', Up.FasterDashRecharge)
  cache(698, 7, 'Upgrade', Up.HealthRegen)

  camp(72, 4, 'Soldier', 3)
  camp(98, 0, 'Hunter', 4)
  camp(112, -21, 'Leech', 2)
  camp(138, 1, 'Hunter', 3)
  camp(172, 7, 'Guard', 2)
  camp(183, -8, 'Soldier', 3)
  camp(208, -1, 'Leech', 2)
  camp(250, 2, 'Guard')
  camp(289, -5, 'Soldier', 4)
  camp(322, 3, 'Hunter', 3)
  camp(360, 2, 'Guard', 2)
  camp(392, -3, 'Pipe')
  camp(405, 1, 'Soldier', 3)
  camp(424, -9, 'Soldier', 3)
  camp(452, 0, 'Leech', 2)
  camp(489, 1, 'Hunter', 4)
  camp(521, -4, 'Hunter', 4)
  camp(553, -4, 'Guard')
  camp(553, -7, 'Pipe')
  camp(549, 3, 'Guard')
  camp(585, 2, 'Soldier', 4)
  camp(617, -3, 'Guard', 2)
  camp(629, 3, 'Soldier', 3)
  camp(648, -2, 'Leech', 3)
  camp(664, 3, 'Guard', 2)
  camp(681, -5, 'Soldier', 4)
  camp(694, -1, 'Soldier', 3)
  return m.finish()
}
