import { expect, test } from 'bun:test'
import { Landscape } from '../ui/map'
import { Bot, Up } from './ids'
import { V, bearing, distance, plus } from './math'
import { type Enemy, Run, idle } from './session'
import { move, weapon } from './scavenger'
import { fan, hazards, rounds, zone } from './ordnance'
import { odd, slips } from './oddities'
import { moor } from './surface'
import { tick } from './tick'

const dt = 1 / 60
/** A bare floor with nothing on it but what a test puts there. */
function box(area = 3) {
  const m = new Landscape(
    area,
    [
      [0, 0, 0, 21],
      [0, 70, 0, 33],
      [0, 126, 0, 24],
    ],
    [0, 98],
  )
  m.room(0, 55, 100, 177)
  const g = new Run(m.finish(), 36)
  g.stock = []
  g.foes = []
  g.camps = []
  g.guardian = undefined
  g.wave = 1e9
  return g
}
const aim = (g: Run, at: V) => ({ ...idle(bearing(g.eye, at)), pitch: Math.atan2(at.y - g.eye.y, distance(at, g.eye)) })
/** The heavy shot, let go this step at something. */
function heavy(g: Run, e: Enemy) {
  move(g, aim(g, e.p), dt)
  g.wind = dt / 2
  weapon(g, aim(g, e.p), dt)
}
const foe = (g: Run, kind: Enemy['type'], z: number) => {
  const e = g.spawn(kind, new V(0, 0, z))
  e.alert = true
  e.hidden = false
  e.life = e.max = 1e6
  return e
}

test('what a heavy shot throws out of a leap stays thrown', () => {
  for (const when of [-0.2, 0.12]) {
    const g = box(1),
      e = foe(g, 'Dweller', -9)
    e.cd = 0
    g.hp = 1e6
    let thrown = false,
      far = 0
    for (let k = 0; k < 400; k++) {
      if (!thrown && e.action === 'lunge' && e.elapsed > e.windup + when) {
        heavy(g, e)
        thrown = true
        continue
      }
      const was = e.p.clone()
      tick(g, idle())
      if (thrown) far = Math.max(far, e.p.distanceTo(was))
      if (thrown && e.stun <= 0 && e.action === 'none') break
    }
    expect(thrown).toBe(true)
    // No step carries it back to where it was hit.
    expect(far).toBeLessThan(1)
  }
})
test('a slowed enemy is thrown as far as any other', () => {
  const [plain, slowed] = [0, 1].map((slow) => {
    const g = box(2),
      e = foe(g, 'Soldier', -12)
    e.slow = slow
    heavy(g, e)
    return -12 - e.p.z
  })
  expect(plain).toBeGreaterThan(2)
  expect(slowed).toBeCloseTo(plain, 1)
})
test('fire and shells hurt a guard the same whichever way it faces', () => {
  const took = [0, Math.PI / 2, Math.PI].map((yaw) => {
    const g = box(),
      e = foe(g, 'Guard', -20)
    g.u[Up.BurningShots] = 1
    e.yaw = yaw
    e.blaze = 1
    e.lit = g.t
    weapon(g, idle(), dt)
    return 1e6 - e.life
  })
  expect(took[0]).toBeGreaterThan(0)
  expect(took[1]).toBeCloseTo(took[0])
  expect(took[2]).toBeCloseTo(took[0])
})
test('a tap of fire while the heavy shot winds up still fires', () => {
  const g = box()
  for (let k = 0; k < 5; k++) tick(g, idle())
  let shots = 0
  for (let k = 0; k < 90; k++) {
    g.sounds.length = 0
    tick(g, { ...idle(), heavy: k === 0, fire: k === 2 || k === 3 })
    shots += g.sounds.filter((s) => s.kind === 'fire').length
  }
  expect(shots).toBe(1)
})
test('a wall behind the scavenger does not swallow the shots that reach them first', () => {
  const hits = (wall: boolean) => {
    const g = box(4)
    if (wall) g.map.block(0, -0.78, 8, 5, 0.6)
    const e = foe(g, 'Hunter', -14)
    let hit = 0
    for (let n = 0; n < 200; n++) {
      g.hp = 100
      g.immune = 0
      g.projectiles = []
      e.p.set(0, 1.2, -14 - n * 0.0131)
      fan(g, e, 1, 0, 18, 1, 'heat', g.chest)
      for (let k = 0; k < 60 && g.projectiles.length; k++) rounds(g, dt)
      if (g.hp < 100) hit++
    }
    return hit
  }
  expect(hits(false)).toBe(200)
  expect(hits(true)).toBe(200)
})
test('a ladder starts the next Lift flight afresh', () => {
  const g = new Run(moor(), 5)
  const l = g.map.ladders.find((l) => l.top - l.bottom > 2)!
  g.foes = []
  g.p.set(l.x + l.nx * 0.55, (l.top + l.bottom) / 2, l.z + l.nz * 0.55)
  g.grounded = false
  g.stint = 4.2
  move(g, { ...idle(bearing(new V(l.nx, 0, l.nz), new V())), forward: 1 }, dt)
  expect(g.climbing).toBeTruthy()
  expect(g.stint).toBe(0)
})
test('a golem slam is seen, heard once and catches the drones in it', () => {
  const g = box(2),
    e = foe(g, 'Golem', -4),
    d = g.companion(Bot.Healer, g.chest)
  e.cd = 0
  g.hp = 1e6
  let slam = false
  for (let k = 0; k < 400 && !slam; k++) {
    g.sounds.length = g.booms.length = 0
    d.hp = 58
    tick(g, idle())
    g.p.set(0, 0, 0)
    d.p.set(0, 1.5, 0)
    slam = e.action === 'crush' && e.elapsed >= e.windup
  }
  // The blast itself comes with the step after.
  let blasts = g.sounds.filter((s) => s.kind === 'blast').length,
    booms = g.booms.length
  g.sounds.length = g.booms.length = 0
  tick(g, idle())
  blasts += g.sounds.filter((s) => s.kind === 'blast').length
  booms += g.booms.length
  expect(slam).toBe(true)
  expect(blasts).toBe(1)
  expect(booms).toBe(1)
  expect(d.hp).toBeLessThan(58)
})
test('the end screen names whose attack it was, not whoever stood nearest', () => {
  const g = box(1),
    c = foe(g, 'Crawler', -3)
  c.stun = 99
  g.hp = 1
  zone(g, 'blast', g.p, plus(g.p, 0, 9), 2.3, 10, 0.1, 0.39, 0, 'the Bog monster')
  for (let k = 0; k < 20 && !g.death; k++) hazards(g, dt)
  expect(g.death).toBeTruthy()
  expect(g.slayer).toBe('the Bog monster')
})
test('a heavy shot in the middle of a Double’s dash misses it, and the dash still ends', () => {
  const g = box(4),
    e = foe(g, 'Double', -10)
  e.cd = 9
  e.dodge = 0.1
  g.hp = 1e6
  heavy(g, e)
  expect(e.life).toBe(1e6)
  expect(e.stun).toBeLessThanOrEqual(0)
  // Stunned some other way, its dash runs out all the same.
  e.dodge = 0.1
  e.stun = 2
  for (let k = 0; k < 12; k++) tick(g, idle(bearing(g.eye, e.p)))
  expect(e.stun).toBeGreaterThan(1)
  expect(slips(e)).toBe(false)
})
test('a Traitor can be shot as it takes aim', () => {
  const g = box(2)
  g.hp = 1e6
  g.companion(Bot.Gunner, g.chest).cd = 1e9
  const e = g.spawn('Traitor', new V(1, 0, -2))
  for (let k = 0; k < 900 && !(e.action === 'volley' && e.elapsed > 0.3); k++) tick(g, idle())
  expect(e.action).toBe('volley')
  expect(e.elapsed).toBeLessThan(e.windup)
  g.viewYaw = bearing(g.eye, e.p)
  g.viewPitch = Math.atan2(e.p.y - g.eye.y, distance(e.p, g.eye))
  g.recoil = 1
  const life = e.life
  odd(g, e, dt)
  expect(e.life).toBeLessThan(life)
  expect(e.hidden).toBeFalsy()
  expect(e.action).not.toBe('volley')
})
test('a heavy shot at a Stone on the move leaves no crack behind for when it stands still', () => {
  const g = box(1),
    e = foe(g, 'Stone', -10)
  e.still = false
  heavy(g, e)
  expect(e.life).toBeLessThan(1e6)
  e.still = true
  const life = e.life
  g.hit(e, 30, g.p, true)
  expect(life - e.life).toBeCloseTo(9)
})
