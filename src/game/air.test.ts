import { expect, test } from 'bun:test'
import { upgrades } from './catalog'
import { Landscape } from '../ui/map'
import { V } from './math'
import { GUN, lancePower, move, weapon } from './scavenger'
import { type Enemy, idle, Run } from './session'
import { BURN, blastShare, SKY } from './stacks'
import { tick } from './tick'

// An open yard with nothing in it, so a fight is only what a test puts there.
function yard() {
  const m = new Landscape(
    3,
    [
      [0, 0, 0, 40],
      [0, 126, 0, 40],
    ],
    [0, 98],
  )
  m.room(0, 55, 120, 177)
  const g = new Run(m.finish(), 36)
  g.foes.length = g.stock.length = g.projectiles.length = 0
  return g
}
// Holds the scavenger in the air, as a Lift drone does, and lets the enemy have at them.
function hang(g: Run, height: number, seconds: number) {
  const ground = g.map.ground(g.p.x, g.p.z)
  let hurt = 0
  for (let t = 0; t < seconds; t += 1 / 60) {
    g.p.set(0, ground + height, -10)
    g.velocity.set(0, 0, 0)
    g.grounded = false
    g.hp = 1000
    tick(g, idle(g.yaw))
    hurt += Math.max(0, 1000 - g.hp)
  }
  return hurt
}

test('every ordinary enemy can hurt a scavenger who hangs in the air over it', () => {
  for (const type of ['Hunter', 'Crawler', 'Peat', 'Wall', 'Dweller', 'Guard', 'Golem'] as Enemy['type'][]) {
    const g = yard()
    const e = g.spawn(type, new V(1.5, g.map.ground(1.5, -18), -18))
    e.alert = true
    e.life = e.max = 1e9
    expect(hang(g, 4.5, 14), type).toBeGreaterThan(0)
  }
}, 240000)

const power = (name: string) => upgrades.indexOf(name)
test('Kills explode: what the scavenger kills hurts what stands by it, and what a drone kills does not', () => {
  const near = (mine: boolean) => {
    const g = yard()
    g.u[power('Kills explode')] = 1
    const a = g.spawn('Hunter', new V(0, 0, -16)),
      b = g.spawn('Hunter', new V(1.5, 0, -16)),
      far = g.spawn('Hunter', new V(20, 0, -16))
    for (const e of g.foes) e.alert = true
    g.hit(a, 1e6, g.p, mine)
    expect(far.life).toBe(far.max)
    return (b.max - b.life) / a.max
  }
  expect(near(true)).toBeGreaterThan(0.9 * blastShare(1))
  expect(near(false)).toBe(0)
})

test('Two heavy shots: a second heavy shot is ready at once, and a third is not', () => {
  const fired = (stacks: number) => {
    const g = yard()
    g.u[power('Two heavy shots')] = stacks
    for (let t = 0; t < 12; t += 1 / 60) tick(g, idle(g.yaw))
    let n = 0,
      was = g.lanceCd + g.spare * -100
    for (let t = 0; t < 2.4; t += 1 / 60) {
      tick(g, { ...idle(g.yaw), heavy: true })
      const now = g.lanceCd + g.spare * -100
      if (now > was + 0.5) n++
      was = now
    }
    return n
  }
  expect(fired(0)).toBe(1)
  expect(fired(1)).toBe(2)
})

test('Stronger in the air: the gun hits harder off the ground and no harder on it', () => {
  const shot = (up: boolean, stacks: number) => {
    const g = yard()
    g.u[power('Stronger in the air')] = stacks
    const e = g.spawn('Golem', new V(0, 0, -14))
    e.life = e.max = 1e6
    e.alert = true
    g.u[power('Aim assist')] = 5
    const i = { ...idle(), fire: true, pitch: 0 }
    move(g, i, 1 / 60)
    g.grounded = !up
    g.fireCd = 0
    g.rnd = () => 0.99
    weapon(g, i, 1 / 60)
    return e.max - e.life
  }
  expect(shot(false, 0)).toBeGreaterThan(0)
  expect(shot(false, 2)).toBeCloseTo(shot(false, 0))
  expect(shot(true, 2) / shot(true, 0)).toBeCloseTo(1 + 2 * SKY)
  expect(GUN).toBeLessThan(lancePower(upgrades.map(() => 0)))
})

test('Burning shots: a foe that was hit goes on losing health for a moment, then stops', () => {
  const g = yard()
  g.u[power('Burning shots')] = 1
  const e = g.spawn('Golem', new V(0, 0, -14))
  e.life = e.max = 1e6
  e.alert = true
  g.u[power('Aim assist')] = 5
  move(g, idle(), 1 / 60)
  g.fireCd = 0
  for (let n = 0; n < 40; n++) weapon(g, { ...idle(), fire: true, pitch: 0 }, 1 / 60)
  const after = e.life
  for (let t = 0; t < 1; t += 1 / 60) (weapon(g, idle(), 1 / 60), (g.t += 1 / 60))
  expect(e.life).toBeLessThan(after)
  expect(after - e.life).toBeLessThan(BURN * 1.2)
  for (let t = 0; t < 8; t += 1 / 60) (weapon(g, idle(), 1 / 60), (g.t += 1 / 60))
  const cold = e.life
  for (let t = 0; t < 2; t += 1 / 60) (weapon(g, idle(), 1 / 60), (g.t += 1 / 60))
  expect(e.life).toBe(cold)
})
