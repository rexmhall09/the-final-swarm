import { Bot, Up } from './ids'
import { expect, test } from 'bun:test'
import { awake, director } from './encounters'
import { guardian } from '../enemies/guardians'
import { bots, cost, relic, relics, roles } from './catalog'
import { chamber } from '../world/chamber'
import { halls } from '../world/facility'
import { island } from '../world/island'
import { V, bearing, cos, plus } from './math'
import { GROUND, idle, Run } from './session'
import { fleet, move } from './scavenger'
import { hazards, rounds, zone } from './ordnance'
import { ship } from '../world/ship'
import { moor, village } from './surface'
import { tick } from './tick'

// How much a guardian that takes all of a swarm's weight is measured up for n drones.
const swarmOf = (n: number) => 1 + 0.02 * n + 0.0004 * n * n

test('the only supplies placed on arrival are the ones in the authored map', () => {
  for (const make of [village, moor, island, halls, chamber, ship]) {
    const m = make()
    for (const seed of [7, 28]) {
      const g = new Run(m, seed)
      expect<unknown[]>(g.stock.map((l) => [l.p.x, -l.p.z, l.kind, l.n])).toEqual(m.stock.map((l) => l.slice(0, 4)))
      // The village only teaches. Past it, every area has upgrades off the way and room for one more drone.
      expect(m.stock.filter((l) => l[2] === 'Tune').length).toBeGreaterThanOrEqual(m.area ? 4 : 0)
      expect(m.stock.filter((l) => l[2] === 'Slot').length).toBe(m.area ? 1 : 0)
    }
  }
})
test('scrap buys drones and cells buy upgrades', () => {
  const g = new Run(moor(), 5)
  g.drop(g.p, 'Buy', Bot.Shield)
  g.drop(g.p, 'Tune', Up.LessOverheating)
  g.drop(g.p, 'Slot')
  const buy = g.stock.find((l) => l.kind === 'Buy')!,
    tune = g.stock.find((l) => l.kind === 'Tune' && l.n !== 11)!,
    slot = g.stock.find((l) => l.kind === 'Slot')!
  g.cells = 0
  g.scrap = 0
  expect(g.acquire(buy)).toBe(false)
  expect(g.acquire(tune)).toBe(false)
  g.scrap = cost('Buy', g.u, 1, buy.n) + cost('Slot', g.u)
  g.cells = cost('Tune', g.u, 1, tune.n)
  expect(g.acquire(buy)).toBe(true)
  expect(g.fleet.length).toBe(1)
  expect(g.acquire(tune)).toBe(true)
  expect(g.u[tune.n]).toBe(1)
  const cap = g.cap
  expect(g.acquire(slot)).toBe(true)
  expect(g.cells).toBe(0)
  expect(g.scrap).toBe(0)
  expect(g.cap).toBe(cap + 1)
  // Each slot bought makes the next dearer.
  expect(cost('Slot', g.u)).toBeGreaterThan(30)
})
test('a fallen guardian leaves a drone that joins for free, brings its own slot and cannot be lost', () => {
  const g = new Run(moor(), 9)
  const cap = g.cap,
    boss = g.guardian!
  boss.alert = true
  g.p.copy(boss.home).x += 12
  // One blow never fells a guardian: its plating lets through a twentieth of its life at a time.
  g.hit(boss, boss.life + 1, g.p)
  expect(boss.life).toBeCloseTo(boss.max * 0.95)
  boss.guard = Infinity
  g.hit(boss, boss.life + 1, g.p)
  expect(g.clear).toBe(true)
  const kept = g.fleet.find((d) => d.type === relics[1])!
  expect(bots[kept.type]).toBe('Mire')
  expect(g.cap).toBe(cap + 1)
  g.damageBot(kept, 1e6)
  expect(kept.hp).toBeGreaterThan(0)
  expect(relics.filter((n) => n >= 0).length).toBe(4)
})
test('all four kept drones and the last three live side by side: ids apart, only the three can be lost', () => {
  const g = quiet()
  const cap = g.cap
  const kept = relics.filter((n) => n >= 0)
  expect(kept).toEqual([20, 21, 22, 23])
  const all = [...kept, 24, 25, 26].map((n) => g.companion(n, g.chest))
  expect(g.cap).toBe(cap + 4)
  for (const d of all) g.damageBot(d, 1e6)
  expect(all.map((d) => d.hp > 0)).toEqual([true, true, true, true, false, false, false])
  expect(g.counts.slice(20, 27)).toEqual([1, 1, 1, 1, 0, 0, 0])
  // Swarm packs hunt the ones that can be lost, never what a guardian left or the shop gave.
  expect(bots.filter((_, n) => relic(n)).length).toBe(14)
})
test('the later gunners all hurt what they fire at', () => {
  for (const type of [15, 16, 17, 18, 19, 20, 21, 22]) {
    const g = new Run(moor(), 11)
    g.foes.length = 0
    const d = g.companion(type, plus(g.p, 0, 2))
    d.cd = 0
    const e = g.spawn('Crawler', plus(g.p, 0, 0, -8)),
      other = g.spawn('Crawler', plus(g.p, 2, 0, -9))
    e.alert = other.alert = true
    g.fight = 3
    const before = e.life + other.life
    for (let i = 0; i < 30; i++) fleet(g, 1 / 60)
    expect(e.life + other.life).toBeLessThan(before)
  }
})
test('zooming right in puts the camera behind the eyes, and swinging it round leaves the aim alone', () => {
  const g = new Run(village(), 2)
  const i = idle(g.yaw)
  for (let k = 0; k < 40; k++) tick(g, i)
  expect(g.first).toBe(false)
  expect(g.lens.distanceTo(g.eye)).toBe(0)
  const aim = g.aim.clone()
  i.orbit = 1.4
  for (let k = 0; k < 10; k++) tick(g, i)
  expect(g.aim.distanceTo(aim)).toBeLessThan(1e-9)
  expect(g.lens.distanceTo(g.eye)).toBeGreaterThan(2)
  i.orbit = 0
  i.reach = 0
  for (let k = 0; k < 10; k++) tick(g, i)
  expect(g.first).toBe(true)
  expect(g.eye.distanceTo(plus(g.p, 0, 1.68))).toBeLessThan(0.2)
})
test('a Lift drone takes the scavenger by the pack while hovering', () => {
  const g = new Run(village(), 4)
  const d = g.companion(Bot.Lift, plus(g.p, 3, 2, 0))
  const i = { ...idle(g.yaw), hover: true }
  move(g, { ...i, jump: true }, 1 / 60)
  for (let k = 0; k < 50; k++) {
    move(g, i, 1 / 60)
    fleet(g, 1 / 60)
  }
  expect(g.flying).toBe(true)
  expect(g.carry).toBeGreaterThan(0.9)
  expect(d.p.distanceTo(plus(g.p, 0, 2.45))).toBeLessThan(0.3)
})

test('a guardian that loses sight of the scavenger and wakes again is no tougher than before', () => {
  const g = new Run(moor(), 9),
    boss = g.guardian!
  g.u[Up.MoreDroneSlots] = 60
  for (let i = 0; i < 12; i++) g.companion(Bot.Gunner, g.chest)
  g.p.copy(boss.p).x += 12
  const base = boss.max
  awake(g, boss, 1 / 60)
  const woken = boss.max
  expect(boss.alert).toBe(true)
  expect(woken).toBeGreaterThan(base)
  boss.guard = Infinity
  g.hit(boss, woken * 0.5, g.p)
  for (let i = 0; i < 4; i++) {
    boss.alert = false
    awake(g, boss, 1 / 60)
  }
  expect(boss.max).toBeCloseTo(woken)
  expect(boss.life / boss.max).toBeCloseTo(0.5)
})

function quiet(make = moor, seed = 11) {
  const g = new Run(make(), seed)
  g.foes.length = 0
  g.stock.length = 0
  return g
}
// The first stretch of the way where nothing stands within eight metres.
function open(g: Run) {
  for (let d = 20; d < 400; d += 4) {
    const p = g.map.along(d)
    let clear = true
    for (let a = 0; a < 8 && clear; a++) {
      const q = plus(p, 8 * Math.cos(a * 0.785), 0.6, 8 * Math.sin(a * 0.785))
      clear = g.map.trace(plus(p, 0, 0.6, 0), q, 0.3) >= 1 && Math.abs(g.map.ground(q.x, q.z) - p.y) < 1.2
    }
    if (clear) return p
  }
  return g.p.clone()
}
test('the last three drones are ordinary: bought, lost, and kept out of the guardian list', () => {
  expect(bots.slice(24, 27)).toEqual(['Riposte', 'Thresher', 'Picket'])
  expect(roles.length).toBe(bots.length)
  const g = quiet()
  const cap = g.cap
  for (const n of [24, 25, 26]) {
    expect(relic(n)).toBe(false)
    const d = g.companion(n, g.chest)
    g.damageBot(d, 1e6)
    expect(d.hp).toBeLessThanOrEqual(0)
    expect(g.counts[n]).toBe(0)
  }
  expect(g.cap).toBe(cap)
  // Helpers cost less at a depot than the specialists.
  expect(cost('Buy', g.u, 2, 7)).toBeLessThan(cost('Buy', g.u, 2, 0))
  expect(cost('Buy', g.u, 2, 0)).toBeLessThan(cost('Buy', g.u, 2, 24))
})
test('a Riposte answers a hit dashed through, and hands back part of the dodge', () => {
  const g = quiet()
  const d = g.companion(Bot.Riposte, plus(g.p, 2, 2, 0))
  d.cd = 0
  const e = g.spawn('Soldier', plus(g.p, 0, 0, -7))
  e.alert = true
  // Standing still, the blast lands: no answer.
  zone(g, 'blast', g.p, g.p, 3, 10, 0, 0.3)
  hazards(g, 1 / 60)
  fleet(g, 1 / 60)
  expect(e.life).toBe(e.max)
  expect(g.hp).toBeLessThan(g.maxHP)
  g.immune = 0
  // Dashing through the next one, the Riposte lunges at the soldier and the dodge comes back sooner.
  move(g, { ...idle(g.yaw), dodge: true }, 1 / 60)
  const hp = g.hp,
    cooldown = g.dodgeCd
  zone(g, 'blast', g.p, g.p, 3, 10, 0, 0.3)
  hazards(g, 1 / 60)
  fleet(g, 1 / 60)
  expect(g.hp).toBe(hp)
  expect(e.life).toBeLessThan(e.max - 60)
  expect(e.stun).toBeGreaterThan(0.5)
  expect(g.dodgeCd).toBeLessThan(cooldown * 0.6)
  // Only the first hit of a dash is answered.
  d.cd = 0
  const life = e.life
  zone(g, 'blast', g.p, g.p, 3, 10, 0, 0.3)
  hazards(g, 1 / 60)
  fleet(g, 1 / 60)
  expect(e.life).toBe(life)
})
test('a Thresher winds up only as enemies crowd round, then throws them back', () => {
  const g = quiet()
  // Out on open ground, with room to be thrown across.
  g.p.copy(open(g))
  const d = g.companion(Bot.Thresher, plus(g.p, 2, 2, 0))
  g.spawn('Crawler', plus(g.p, 0, 0, -30)).alert = true
  for (let i = 0; i < 60; i++) fleet(g, 1 / 60)
  expect(d.charge).toBe(0)
  const crowd = [0, 1, 2, 3].map((i) => {
    const e = g.spawn('Crawler', plus(g.p, 3 * Math.cos(i * 1.6), 0, 3 * Math.sin(i * 1.6)))
    e.alert = true
    return e
  })
  let frames = 0
  while (d.pulse < 1 && frames < 600) {
    fleet(g, 1 / 60)
    frames++
  }
  // Four crawlers close in wind it up in under two seconds.
  expect(frames).toBeLessThan(120)
  for (const e of crowd) {
    expect(e.life).toBeLessThan(e.max)
    expect(e.p.distanceTo(g.p)).toBeGreaterThan(4.5)
  }
})
test('a Picket shoots down the round that would reach the scavenger first, slower against a guardian', () => {
  const g = quiet()
  const d = g.companion(Bot.Picket, plus(g.p, 2, 2, 0))
  d.cd = 0
  const aim = (heavy: boolean) => {
    const from = plus(g.chest, 0, 0, -8),
      v = g.chest.clone().sub(from).normalize().multiplyScalar(14)
    g.projectiles.push({
      p: from,
      v,
      damage: 10,
      life: 3,
      radius: 0.2,
      style: 'heat',
      heavy,
    })
  }
  aim(false)
  fleet(g, 1 / 60)
  for (let i = 0; i < 60; i++) rounds(g, 1 / 60)
  expect(g.hp).toBe(g.maxHP)
  expect(d.cd).toBeLessThan(0.7)
  // A round going wide is left alone.
  d.cd = 0
  g.projectiles.push({
    p: plus(g.chest, 6, 0, -8),
    v: new V(0, 0, 14),
    damage: 10,
    life: 3,
    radius: 0.2,
    style: 'heat',
  })
  fleet(g, 1 / 60)
  expect(g.projectiles.length).toBe(1)
  g.projectiles.length = 0
  d.cd = 0
  aim(true)
  fleet(g, 1 / 60)
  rounds(g, 1 / 60)
  expect(g.projectiles.length).toBe(0)
  expect(d.cd).toBeGreaterThan(1.5)
})
test('dashing through a wall the halls throw counts as a dodge a Riposte answers', () => {
  const g = new Run(halls(), 4)
  g.foes.length = 0
  const d = g.companion(Bot.Riposte, plus(g.p, 2, 2, 0))
  d.cd = 0
  const e = g.spawn('Soldier', plus(g.p, 0, 0, -8))
  e.alert = true
  move(g, { ...idle(g.yaw), dodge: true }, 1 / 60)
  zone(g, 'wall', plus(g.p, -6, 0, 0), plus(g.p, 6, 0, 0), 5.36, 10, 0, 1)
  for (let i = 0; i < 8; i++) hazards(g, 1 / 60)
  expect(g.hp).toBe(g.maxHP)
  fleet(g, 1 / 60)
  expect(e.life).toBeLessThan(e.max)
})
test('past the bog a big swarm meets bigger packs that call down fire, and indoors they come from both ends', () => {
  const sizes = (drones: number) => {
    let most = 0,
      behind = 0,
      strikes = 0
    for (let seed = 1; seed <= 6; seed++) {
      const g = new Run(halls(), seed)
      g.foes.length = 0
      g.camps.length = 0
      // Out in the middle of an aisle, not with the door at its back.
      g.p.copy(g.map.along(130 + 40 * seed))
      g.yaw = g.map.route(g.p.x, g.p.z).yaw
      g.u[Up.MoreDroneSlots] = 60
      for (let i = 0; i < drones; i++) g.companion(Bot.Salvage, g.chest)
      g.wave = 0
      director(g, 1 / 60)
      const pack = g.foes.filter((e) => e.alert)
      strikes += g.hazards.filter((h) => h.kind === 'blast' && h.warn > 1).length
      most = Math.max(most, pack.length)
      for (const e of pack) if (cos(bearing(g.p, e.p) - g.yaw) < -0.3) behind++
    }
    return { most, behind, strikes }
  }
  const small = sizes(0),
    big = sizes(45)
  expect(small.most).toBeLessThanOrEqual(5)
  expect(big.most).toBeGreaterThan(small.most)
  expect(big.behind).toBeGreaterThan(0)
  // and calls down fire, with a warning, where the scavenger stands
  expect(small.strikes).toBe(0)
  expect(big.strikes).toBeGreaterThan(0)
})
test("a big swarm's packs bring the place's own: a wraith or golem on the island, a guard indoors", () => {
  const kinds = (make: typeof island, drones: number, from: number) => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 6; seed++) {
      const g = new Run(make(), seed)
      g.foes.length = 0
      g.camps.length = 0
      g.p.copy(g.map.along(from + 40 * seed))
      g.yaw = g.map.route(g.p.x, g.p.z).yaw
      g.u[Up.MoreDroneSlots] = 60
      for (let i = 0; i < drones; i++) g.companion(Bot.Salvage, g.chest)
      g.wave = 0
      director(g, 1 / 60)
      for (const e of g.foes) seen.add(e.type)
    }
    return seen
  }
  const small = kinds(island, 0, 400)
  expect(small.size).toBeGreaterThan(0)
  for (const k of small) expect(['Hunter', 'Crawler']).toContain(k)
  const big = kinds(island, 40, 400)
  expect(big.has('Wraith') || big.has('Golem')).toBe(true)
  expect(kinds(halls, 45, 130).has('Guard')).toBe(true)
})
test('however big the swarm, a guardian stands long enough to run its rounds', () => {
  for (const [make, least] of [
    // Its last third goes faster than the rest: the plating is torn by then, and it attacks three times as fast.
    [moor, 70],
    [island, 80],
    [halls, 88],
    [chamber, 96],
    [ship, 98],
  ] as const) {
    const g = new Run(make(), 5),
      e = g.guardian!
    e.alert = true
    g.p.copy(e.home).x += 12
    let t = 0
    while (e.life > 0 && t < 400) {
      awake(g, e, 1 / 60)
      g.hit(e, 1e7, g.p)
      t += 1 / 60
    }
    expect(e.life).toBeLessThanOrEqual(0)
    expect(t).toBeGreaterThan(least)
  }
})

test('a guardian sounds its alarm once and is measured once, however it is woken, and never sleeps again', () => {
  for (const make of [moor, island, halls, chamber, ship]) {
    const g = new Run(make(), 12),
      e = g.guardian!
    g.u[Up.MoreDroneSlots] = 60
    for (let i = 0; i < 30; i++) g.companion(Bot.Gunner, g.chest)
    const base = e.max,
      alarms = () => g.sounds.filter((s) => s.kind === 'alarm').length
    // A shot from beyond its ground wakes nothing and hurts nothing, however hard.
    g.p.copy(e.home).x += GROUND + 3
    g.hit(e, 1e6, g.p, true)
    expect(e.alert).toBe(false)
    expect(e.life).toBe(base)
    awake(g, e, 1 / 60)
    expect(e.alert).toBe(false)
    // A first shot on its ground wakes it with its alarm, measured to the swarm as walking up would measure it.
    g.p.copy(e.home).x += GROUND - 4
    g.hit(e, 1, g.p, true)
    expect(e.alert).toBe(true)
    const measured = e.max
    expect(measured).toBeGreaterThan(base)
    expect(alarms()).toBe(1)
    // Wherever the scavenger is, it stays awake at that size, and nothing from beyond its ground hurts it.
    e.guard = Infinity
    g.hit(e, base * 0.4, g.p, true)
    e.guard = e.max * 0.01
    const share = e.life / e.max
    for (let i = 0; i < 6; i++) {
      g.p.copy(e.home).x += GROUND + 14
      e.action = 'none'
      guardian(g, e, 1 / 60)
      g.hit(e, 1e6, g.p, true)
      awake(g, e, 1 / 60)
      expect(e.alert).toBe(true)
      g.p.copy(e.home).x += 40
      awake(g, e, 1 / 60)
      expect(e.alert).toBe(true)
      expect(e.max).toBeCloseTo(measured)
    }
    expect(e.life / e.max).toBeCloseTo(share)
    expect(alarms()).toBe(1)
    const walked = new Run(make(), 12),
      w = walked.guardian!
    walked.u[Up.MoreDroneSlots] = 60
    for (let i = 0; i < 30; i++) walked.companion(Bot.Gunner, walked.chest)
    walked.p.copy(w.home).x += 40
    awake(walked, w, 1 / 60)
    expect(w.max).toBeCloseTo(measured)
  }
})
test('a guardian is the same size to a fleet whatever wakes it: the walk up, a shot, a drone, or a first light blow', () => {
  for (const make of [moor, island, halls, chamber, ship]) {
    const fleetOf = (g: Run) => {
      g.u[Up.MoreDroneSlots] = 60
      for (let i = 0; i < 30; i++) g.companion(Bot.Gunner, g.chest)
    }
    const walked = new Run(make(), 12),
      w = walked.guardian!
    fleetOf(walked)
    walked.p.copy(w.home).x += 40
    awake(walked, w, 1 / 60)
    expect(w.alert).toBe(true)
    const base = new Run(make(), 12).guardian!.max
    expect(w.max).toBeGreaterThan(base)
    expect(w.max).toBeLessThanOrEqual(base * swarmOf(30) + 1e-6)
    // Every guardian after the bog takes the whole of a swarm's weight; the bog takes half.
    expect(w.max / base).toBeCloseTo(make === moor ? 1 + 0.5 * (swarmOf(30) - 1) : swarmOf(30))
    for (const blow of [1e6, 1, 1e-3]) {
      const g = new Run(make(), 12),
        e = g.guardian!
      fleetOf(g)
      g.p.copy(e.home).x += 40
      g.hit(e, blow, g.p, true)
      // The same store of life and plating as the walk up, less only what the blow itself took.
      expect(e.max).toBe(w.max)
      expect(e.guard + (w.life - e.life)).toBeCloseTo(w.guard)
      expect(e.life).toBeLessThanOrEqual(w.life)
      expect(e.life).toBeGreaterThan(w.life * 0.9499)
    }
  }
})
test('a drone that shoots a sleeping guardian first measures it as the walk up would, and no blow resets it', () => {
  const build = () => {
    const g = new Run(moor(), 12),
      e = g.guardian!
    g.u[Up.MoreDroneSlots] = 60
    for (let i = 0; i < 12; i++) g.companion(Bot.Lancer, g.chest)
    return { g, e }
  }
  const walked = build()
  walked.g.p.copy(walked.e.home).x += 40
  awake(walked.g, walked.e, 1 / 60)
  const { g, e } = build()
  // Beyond the guardian's own sight but inside its ground, the long drones open fire first.
  g.p.copy(e.home).x += 49
  for (let i = 0; i < 60 && !e.alert; i++) {
    awake(g, e, 1 / 60)
    fleet(g, 1 / 60)
  }
  expect(e.alert).toBe(true)
  expect(e.life).toBeLessThan(e.max)
  expect(e.max).toBeCloseTo(walked.e.max)
  expect(e.swarm).toBeCloseTo(walked.e.swarm)
  // More fire, more drones lost and gained: the guardian is not measured again while it stays awake.
  const max = e.max
  for (let i = 0; i < 120; i++) {
    awake(g, e, 1 / 60)
    fleet(g, 1 / 60)
  }
  g.companion(Bot.Gunner, g.chest)
  g.hit(e, 50, g.p, true)
  expect(e.max).toBe(max)
  expect(g.sounds.filter((s) => s.kind === 'alarm').length).toBe(1)
})
