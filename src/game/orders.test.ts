import { Bot } from './ids'
import { expect, test } from 'bun:test'
import { V, bearing, distance } from './math'
import { equip, stow } from './loadout'
import { command, keep, LEASH, sighted, suggested, unleash } from './orders'
import { type Enemy, idle, type Intent, Run } from './session'
import { moor } from './surface'
import { tick } from './tick'

const open = (...types: number[]) => {
  const g = new Run(moor(), 7)
  g.enter(moor())
  g.p.copy(g.map.along(60))
  g.camps = []
  g.immune = 1e9
  for (const n of types) g.companion(n, g.chest)
  tick(g, idle(g.map.route(g.p.x, g.p.z).yaw))
  g.foes.length = 0
  return g
}
const foe = (g: Run, ahead: number, side: number, kind: Enemy['type'] = 'Crawler') => {
  const f = g.forward,
    q = g.p.clone().add(new V(f.x * ahead - f.z * side, 0, f.z * ahead + f.x * side))
  q.y = g.map.ground(q.x, q.z)
  const e = g.spawn(kind, q)
  e.alert = true
  e.life = e.max = 1e6
  return e
}
// Turn the camera until the crosshair is on something.
const point = (g: Run, at: V, extra: Partial<Intent> = {}) => {
  let i = idle(g.yaw)
  for (let n = 0; n < 40; n++) {
    i = { ...i, yaw: bearing(g.eye, at), pitch: Math.atan2(at.y - g.eye.y, distance(at, g.eye)) }
    tick(g, i)
  }
  return { ...i, ...extra }
}
const quiet = (g: Run, e: Enemy[], i: Intent, n: number) => {
  const at = e.map((x) => x.p.clone())
  for (let k = 0; k < n; k++) {
    e.forEach((x, j) => (x.p.copy(at[j]), (x.stun = 1)))
    tick(g, i)
    g.foes = g.foes.filter((x) => e.includes(x))
    g.wave = 1e9
  }
}

test('the name shown is the one under the crosshair, not the one beside it', () => {
  const g = open(),
    a = foe(g, 14, -4),
    b = foe(g, 14, 5)
  a.stun = b.stun = 1e3
  point(g, a.p)
  expect(sighted(g)).toBe(a)
  point(g, b.p)
  expect(sighted(g)).toBe(b)
})

test('1 sends the drones that shoot at the enemy aimed at, past a nearer one, and it ends when that one falls', () => {
  const g = open(0, 0, 3),
    near = foe(g, 7, 5),
    far = foe(g, 17, -3)
  near.stun = far.stun = 1e3
  const i = point(g, far.p)
  tick(g, { ...i, order: 'attack' })
  expect(g.order).toBe('attack')
  expect(g.prey).toBe(far)
  const was = [near.life, far.life]
  quiet(g, [near, far], i, 240)
  expect(far.life).toBeLessThan(was[1])
  expect(near.life).toBe(was[0])
  const [a, b, healer] = g.fleet
  for (const d of [a, b]) expect(distance(d.p, far.p)).toBeLessThan(9)
  expect(distance(healer.p, g.p)).toBeLessThan(6)
  far.life = 0
  tick(g, i)
  expect(g.order).toBe('follow')
})

test('2 posts them at a spot they keep while the scavenger walks, 3 calls them back, and they never stay behind', () => {
  const g = open(0, 0)
  const f = g.forward,
    spot = g.p.clone().add(new V(f.x * 12, 0, f.z * 12))
  spot.y = g.map.ground(spot.x, spot.z)
  const i = point(g, spot)
  tick(g, { ...i, order: 'hold' })
  expect(g.post!.distanceTo(spot)).toBeLessThan(3)
  const post = g.post!.clone()
  for (let n = 0; n < 200; n++) tick(g, i)
  for (const d of g.fleet) expect(distance(d.p, post)).toBeLessThan(3)
  g.foes.length = 0
  tick(g, { ...i, order: 'follow' })
  for (let n = 0; n < 200; n++) tick(g, i)
  for (const d of g.fleet) expect(distance(d.p, g.p)).toBeLessThan(6)
  tick(g, { ...i, order: 'hold' })
  g.p.copy(g.map.along(130))
  tick(g, i)
  expect(g.order).toBe('follow')
})

test('no order without a drone to take it or an enemy to go for, and the button offers what makes sense', () => {
  const g = open(3)
  command(g, 'hold')
  expect(g.order).toBe('follow')
  expect(g.notice).toBe('No drone to send')
  g.companion(Bot.Gunner, g.chest)
  command(g, 'attack')
  expect(g.order).toBe('follow')
  expect(suggested(g)).toBe('hold')
  command(g, 'smart')
  expect(g.order).toBe('hold')
  expect(g.post!.distanceTo(g.chest)).toBeLessThanOrEqual(LEASH + 1)
  expect(suggested(g)).toBe('follow')
  command(g, 'smart')
  expect(g.order).toBe('follow')
  command(g, 'hold')
  g.enter(moor())
  expect(g.order).toBe('follow')
})

test('the ones that dive, flock, burn, land, drag and flail go where they are sent like the guns', () => {
  for (const type of [25, 27, 28, 29, 30, 31]) {
    const g = open(type),
      near = foe(g, 6, 5),
      far = foe(g, 18, -3),
      by = foe(g, 18, -1)
    for (const e of [near, far, by]) e.stun = 1e3
    const i = point(g, far.p)
    g.fight = 9
    tick(g, { ...i, order: 'attack' })
    for (const e of [near, far, by]) e.life = e.max
    quiet(g, [near, far, by], i, 420)
    expect([type, far.life < far.max]).toEqual([type, true])
    expect([type, near.life]).toEqual([type, near.max])
    tick(g, { ...i, order: 'hold' })
    const post = g.post!.clone()
    for (const e of [near, far, by]) e.life = e.max
    quiet(g, [near, far, by], i, 420)
    expect([type, near.life]).toEqual([type, near.max])
    expect([type, distance(g.fleet[0].p, post) < 14]).toEqual([type, true])
  }
})

test('a drone flown after the Remnant has woken goes after it, unless it has been called back', () => {
  for (const called of [false, true]) {
    const g = open()
    const e = foe(g, 12, 0, 'Remnant')
    unleash(g, e)
    keep(g)
    expect(g.order).toBe('follow')
    if (called) command(g, 'follow')
    const d = g.companion(Bot.Gunner, g.chest)
    keep(g)
    expect([g.order, g.prey === e]).toEqual(called ? ['follow', false] : ['attack', true])
    if (called) continue
    // Taken out and flown again, it goes back to it.
    stow(g, d)
    keep(g)
    expect(g.order).toBe('follow')
    equip(g, d)
    keep(g)
    expect(g.order).toBe('attack')
  }
})
