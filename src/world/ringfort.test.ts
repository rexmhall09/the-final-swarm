import { expect, test } from 'bun:test'
import { V } from '../game/math'
import { FORT, ROOM, WAY } from './ringfort'
import { village } from '../game/surface'

const m = village(),
  fort = m.props.find((p) => p.kind === 'ringfort')!,
  c = Math.cos(fort.yaw),
  sn = Math.sin(fort.yaw),
  base = fort.p.y
/** A spot in the fort's own axes, on the map. */
const at = (u: number, v: number, y = 0) => new V(fort.p.x + u * c - v * sn, base + y, fort.p.z + u * sn + v * c)
/** A spot so far round (0 is the gate) and so far out, from the middle of the yard or of the round room. */
const round = (a: number, r: number, y = 0, [u, v] = [0, 0]) =>
  at(u + Math.sin((a * Math.PI) / 180) * r, v + Math.cos((a * Math.PI) / 180) * r, y)

/** Everywhere that can be got to from a spot in half-metre steps, rising no more than `jump` in one. */
function roam(first: V, jump: number, keep: (p: V) => boolean = () => true) {
  const got = new Map<string, V>(),
    key = (p: V) => `${Math.round(p.x * 2)},${Math.round(p.z * 2)},${Math.round(p.y * 2)}`,
    queue = [first]
  got.set(key(first), first)
  for (const p of queue)
    for (const [dx, dz] of [
      [0.5, 0],
      [-0.5, 0],
      [0, 0.5],
      [0, -0.5],
    ]) {
      const q = new V(p.x + dx, p.y, p.z + dz)
      if (Math.hypot(q.x - fort.p.x, q.z - fort.p.z) > 32 || !keep(q)) continue
      // Slides along what it brushes, as a scavenger does.
      const top = m.resolve(q, 0.43, 1.92, jump)
      if (Math.hypot(q.x - p.x, q.z - p.z) > 0.9 || top > p.y + jump || top < p.y - 6 || top < 0) continue
      // Not up against the underside of anything.
      if (m.headroom(new V(q.x, top, q.z), 0.43, 1.92) < top - 0.01) continue
      q.y = top
      if (got.has(key(q))) continue
      got.set(key(q), q)
      queue.push(q)
    }
  return (to: V, by = 0.7) =>
    [...got.values()].some((p) => Math.hypot(p.x - to.x, p.z - to.z) < by && Math.abs(p.y - to.y) < 0.35)
}
const gate = round(0, 16)
gate.y = m.ground(gate.x, gate.z)

test('the track leads through the gate, and the steps up on to the wall', () => {
  // On foot: nothing here has to be jumped.
  const got = roam(gate, 0.36)
  expect(got(at(0, 0))).toBe(true)
  for (const a of [30, -40, -150]) expect(got(round(a, 11.6, FORT.walk))).toBe(true)
  // Over the gate, from one side to the other.
  expect(got(at(0, 11.6, FORT.over))).toBe(true)
  // The croft's track gets there.
  expect(roam(new V(-54.5, m.ground(-54.5, -42), -42), 0.6)(at(0, 9))).toBe(true)
})

test('the covered way goes from the yard, through the round room, to the heather outside', () => {
  const under = (p: V) => p.y < base + 0.6
  const [u, v] = ROOM,
    out = round(45, 13, 0, [u, v])
  const got = roam(at(0, 0), 0.36, under)
  expect(got(at(u, v))).toBe(true)
  out.y = m.ground(out.x, out.z)
  expect(got(out)).toBe(true)
  // And that is by way of the room: with it stopped up, what is beyond it is out of reach from the leg.
  const mouth = round(WAY.at, 5)
  const leg = roam(
    mouth,
    0.36,
    (p) =>
      under(p) &&
      Math.hypot(p.x - at(u, v).x, p.z - at(u, v).z) < 11 &&
      Math.hypot(p.x - at(u, v).x, p.z - at(u, v).z) > 2,
  )
  expect(leg(round(45, 6, 0, [u, v]))).toBe(false)
})

test('its walls and roofs hold', () => {
  const [u, v] = ROOM,
    mid = at(u, v, 1.4)
  // Shots from the middle of the room meet stone, but for the two ways out of it.
  for (let a = 0; a < 360; a += 15) {
    const open = WAY.legs.some(([l]) => Math.abs(((a - l + 540) % 360) - 180) < 24),
      far = m.trace(mid, round(a, 9, 1.4, ROOM)) * 9
    if (!open) expect(far).toBeLessThan(3.2)
  }
  expect(m.trace(mid, at(u, v, 9))).toBeLessThan(0.4)
  // The parapet cannot be jumped from outside; the broken places can be got over.
  for (const a of [30, 45, -40, -120, 150, 180])
    expect(m.trace(round(a, 15, 1.2), round(a, 9.5, 1.2))).toBeLessThan(0.6)
  const yard = (p: V) => Math.hypot(p.x - gate.x, p.z - gate.z) > 4.5
  const from = round(78.75, 16)
  expect(roam(from, 1.4, yard)(at(0, 0))).toBe(true)
  // The bank is a way up on to the wall and the mound.
  expect(roam(at(0, 0), 1.4)(at(u, v, WAY.dome + 0.95))).toBe(true)
})

test('what was left there can be reached', () => {
  const finds = m.stock.filter(
    ([x, s]) => Math.hypot(x - fort.p.x, s + fort.p.z) < 28 && Math.hypot(x + 49, s - 42) > 9,
  )
  expect(finds.map((l) => l[2]).sort()).toEqual(['Cell', 'Scrap', 'Upgrade'])
  const got = roam(gate, 0.36)
  for (const [x, s, , , up] of finds) {
    const p = m.at(x, s)
    if (up) p.y = m.floorBelow(x, p.y + up, -s)
    expect(got(p)).toBe(true)
  }
  for (const [x, s] of m.camps.filter(([x, s]) => Math.hypot(x - fort.p.x, s + fort.p.z) < 28)) {
    const p = m.at(x, s),
      q = p.clone()
    m.resolve(q, 0.6, 1.8, 0.36)
    expect(q.distanceTo(p)).toBeLessThan(0.1)
  }
})
