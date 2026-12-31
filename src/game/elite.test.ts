import { Bot, Up } from './ids'
import { expect, test } from 'bun:test'
import { exclusives } from './catalog'
import { distance, heading, plus, V } from './math'
import { Run } from './session'
import { fleet } from './scavenger'
import { village } from './surface'

// The ten shop drones each do their own thing, checked in the village street with nothing else about.
function quiet(seed = 11) {
  const g = new Run(village(), seed)
  g.foes.length = 0
  g.stock.length = 0
  g.fight = 3
  return g
}
const steps = (g: Run, n: number) => {
  for (let i = 0; i < n; i++) {
    g.fight = 3
    fleet(g, 1 / 60)
  }
}
const pack = (g: Run, n = 4, far = 8) =>
  Array.from({ length: n }, (_, i) => {
    const e = g.spawn('Crawler', plus(g.p, (i - n / 2) * 1.2, 0, -far))
    e.alert = true
    return e
  })

test('the ten are numbered in the catalog’s order', () => {
  expect([
    Bot.Gannet,
    Bot.Starling,
    Bot.Kiln,
    Bot.Cairn,
    Bot.Lodestone,
    Bot.Hearth,
    Bot.Bothy,
    Bot.Swift,
    Bot.Rime,
    Bot.Magpie,
  ]).toEqual(exclusives)
})

test('the fighters hurt what is near: Gannet, Starling, Kiln, Cairn and Lodestone', () => {
  for (const type of [Bot.Gannet, Bot.Starling, Bot.Kiln, Bot.Cairn, Bot.Lodestone]) {
    const g = quiet()
    g.companion(type, plus(g.p, 0, 2)).cd = 0
    const foes = pack(g)
    const before = foes.reduce((n, e) => n + e.life, 0)
    steps(g, 240)
    expect(foes.reduce((n, e) => n + e.life, 0)).toBeLessThan(before)
  }
})

test('a Gannet dives on the toughest, a Starling spreads over many', () => {
  const g = quiet()
  g.companion(Bot.Gannet, plus(g.p, 0, 2)).cd = 0
  const small = g.spawn('Crawler', plus(g.p, 2, 0, -6)),
    big = g.spawn('Guard', plus(g.p, -2, 0, -7))
  small.alert = big.alert = true
  steps(g, 2)
  expect(big.life).toBeLessThan(big.max)
  expect(small.life).toBe(small.max)
  const h = quiet()
  h.companion(Bot.Starling, plus(h.p, 0, 2)).cd = 0
  const foes = pack(h, 5)
  steps(h, 2)
  expect(foes.filter((e) => e.life < e.max).length).toBe(5)
})

test('a Lodestone drags a scattered pack into one knot', () => {
  const g = quiet()
  g.companion(Bot.Lodestone, plus(g.p, 0, 2)).cd = 0
  const f = heading(g.yaw),
    side = heading(g.yaw + Math.PI / 2)
  const foes = [-3.5, 3.5].map((x) => {
    const e = g.spawn('Crawler', plus(g.p, f.x * 8 + side.x * x, 0, f.z * 8 + side.z * x))
    e.alert = true
    return e
  })
  const apart = distance(foes[0].p, foes[1].p)
  steps(g, 2)
  expect(distance(foes[0].p, foes[1].p)).toBeLessThan(apart * 0.5)
  for (const e of foes) expect(e.pin).toBeGreaterThan(0)
})

test('a Hearth pours half the health back below a third, then waits', () => {
  const g = quiet()
  g.companion(Bot.Hearth, plus(g.p, 0, 2)).cd = 0
  g.hp = g.maxHP * 0.6
  steps(g, 60)
  expect(g.hp).toBe(g.maxHP * 0.6)
  g.hp = g.maxHP * 0.25
  steps(g, 100)
  expect(g.hp).toBeCloseTo(g.maxHP * 0.75, 3)
  g.hp = g.maxHP * 0.2
  steps(g, 100)
  expect(g.hp).toBe(g.maxHP * 0.2)
})

test('a Bothy raises a dome that stops what is fired at the scavenger', () => {
  const g = quiet()
  g.companion(Bot.Bothy, plus(g.p, 0, 2)).cd = 0
  const shoot = () => {
    const from = plus(g.chest, 0, 0, -8)
    g.projectiles.push({
      p: from,
      v: g.chest.clone().sub(from).normalize().multiplyScalar(14),
      damage: 10,
      life: 3,
      radius: 0.3,
      style: 'heat',
    })
  }
  shoot()
  // The round flies in, as rounds() would move it.
  for (let i = 0; i < 40; i++) {
    for (const b of g.projectiles) b.p.addScaledVector(b.v, 1 / 60)
    steps(g, 1)
  }
  expect(g.projectiles.every((b) => b.life <= 0)).toBe(true)
})

test('a Swift brings the dash back twice as fast and cuts what the dash passes', () => {
  const g = quiet()
  g.companion(Bot.Swift, plus(g.p, 0, 2))
  g.dodgeCd = 1
  fleet(g, 0.1)
  expect(g.dodgeCd).toBeCloseTo(0.9)
  const e = g.spawn('Crawler', plus(g.p, 1, 0, 0))
  e.alert = true
  g.dash = 0.2
  fleet(g, 1 / 60)
  fleet(g, 1 / 60)
  expect(e.life).toBe(e.max - 40)
})

test('a Rime draws the heat off the gun', () => {
  const g = quiet()
  g.heat = 0.8
  steps(g, 60)
  expect(g.heat).toBe(0.8)
  g.companion(Bot.Rime, plus(g.p, 0, 2))
  steps(g, 60)
  expect(g.heat).toBeCloseTo(0.8 - 0.21, 2)
})

test('a Magpie leaves one more scrap at each kill near the scavenger', () => {
  const count = (g: Run) => g.stock.filter((l) => l.kind === 'Scrap').length
  const kill = (g: Run) => {
    for (let i = 0; i < 10; i++) {
      const e = g.spawn('Hunter', plus(g.p, 3 + i, 0, -8))
      e.alert = true
      g.hit(e, 1e6, g.p)
    }
    steps(g, 2)
    return count(g)
  }
  const plain = kill(quiet(3)),
    g = quiet(3)
  g.companion(Bot.Magpie, plus(g.p, 0, 2))
  expect(kill(g)).toBe(plain + 10)
  // Each kill only once.
  steps(g, 30)
  expect(count(g)).toBe(plain + 10)
})

test('a Cairn sets down beside the scavenger in a fight and stays while they do', () => {
  const g = quiet()
  const d = g.companion(Bot.Cairn, plus(g.p, 0, 2))
  pack(g, 1, 20)
  steps(g, 60)
  const at = d.p.clone()
  expect(Math.abs(at.y - (g.map.ground(at.x, at.z) + 0.55))).toBeLessThan(0.05)
  steps(g, 60)
  expect(d.p.distanceTo(at)).toBeLessThan(0.01)
  // Once the scavenger walks off it follows.
  g.p.add(new V(0, 0, -14))
  steps(g, 60)
  expect(d.p.distanceTo(at)).toBeGreaterThan(5)
})

test('a landed Cairn sits level, and to move it hops up and back down', () => {
  const g = quiet()
  const d = g.companion(Bot.Cairn, plus(g.p, 0, 2))
  pack(g, 1, 20)
  steps(g, 90)
  const at = d.p.clone()
  // While it sits, the scavenger turns and strafes beside it; it neither leans nor swings round with them.
  const yaw = d.yaw
  for (let i = 0; i < 60; i++) {
    g.yaw += 0.03
    steps(g, 1)
    expect(d.bank).toBe(0)
    expect(d.pitch).toBe(0)
  }
  expect(Math.abs(d.yaw - yaw) < 1e-9 || d.pulse > 0).toBe(true)
  // Walk off: it rises well clear of the ground on the way and comes down level at the far side.
  g.p.add(new V(0, 0, -14))
  let top = -Infinity
  for (let i = 0; i < 120; i++) {
    steps(g, 1)
    top = Math.max(top, d.p.y - g.map.ground(d.p.x, d.p.z))
    expect(d.bank).toBe(0)
    expect(d.pitch).toBe(0)
  }
  expect(top).toBeGreaterThan(2)
  expect(d.p.distanceTo(at)).toBeGreaterThan(5)
  expect(Math.abs(d.p.y - (g.map.ground(d.p.x, d.p.z) + 0.55))).toBeLessThan(0.05)
})

test('an EMP does nothing to a guardian: it stuns only what comes with one, and waits when nothing does', () => {
  const g = quiet()
  g.companion(Bot.EMP, plus(g.p, 0, 2)).cd = 0
  const boss = g.spawn('Bog', plus(g.p, 0, 0, -9), true)
  boss.alert = true
  steps(g, 60)
  expect([boss.stun > 0, boss.slow > 0, boss.life]).toEqual([false, false, boss.max])
  expect(g.fleet[0].cd).toBeLessThan(0.2)
  const [small] = pack(g, 1, 6)
  steps(g, 30)
  expect(small.stun).toBeGreaterThan(1)
  expect([boss.stun > 0, boss.slow > 0]).toEqual([false, false])
})

test('what a Kiln burns down is no kill of the scavenger’s own', () => {
  const g = quiet()
  g.u[Up.KillsExplode] = 1
  g.companion(Bot.Kiln, plus(g.p, 0, 2)).cd = 0
  const [e, other] = pack(g, 2)
  e.life = 1
  other.life = other.max = 1e6
  other.p.copy(plus(e.p, 5.2, 0, 0))
  const before = other.life
  for (let i = 0; i < 240 && e.life > 0; i++) steps(g, 1)
  expect(e.life).toBeLessThanOrEqual(0)
  expect(g.booms.some((b) => b.r === 1.9)).toBe(false)
  expect(before - other.life).toBeLessThan(e.max * 0.1)
})

test('the Harpoon never cuts a stun short', () => {
  const g = quiet(),
    e = g.spawn('Soldier', plus(g.p, 0, 0, -12))
  e.alert = true
  e.stun = 2.3
  const d = g.companion(Bot.Harpoon, g.chest)
  d.cd = 0
  const was = distance(e.p, g.p)
  fleet(g, 1 / 60)
  expect(distance(e.p, g.p)).toBeLessThan(was - 1)
  expect(e.stun).toBeGreaterThan(2)
})
