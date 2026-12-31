import { Up } from './ids'
import { expect, test } from 'bun:test'
import { bots, cost, exclusive, relic } from './catalog'
import { fleet } from './scavenger'
import { bubble, combine, gains, levelPrice, parts, raise, spentOn, TOP, wards } from './levels'
import { equip, stow } from './loadout'
import { plus, V } from './math'
import { rounds } from './ordnance'
import { Run } from './session'
import { moor } from './surface'

const fresh = (seed = 7) => {
  const g = new Run(moor(), seed)
  g.foes.length = 0
  g.stock.length = 0
  g.u[Up.MoreDroneSlots] = 40
  return g
}
const at = (g: Run, type: number, level = 1) => {
  const d = g.companion(type, plus(g.p, 0, 2))
  d.level = level
  d.cd = 0
  return d
}
// How much a drone at a level takes off one crawler and off a pack of them, in ten seconds beside it.
function work(type: number, level: number, pack = 1, apart = 1.6) {
  const g = fresh(11)
  at(g, type, level)
  const foes = Array.from({ length: pack }, (_, i) => {
    const e = g.spawn('Crawler', plus(g.p, ((i % 4) - 1.5) * apart, 0, -6 - apart * Math.floor(i / 4)))
    e.alert = true
    e.life = e.max = 1e6
    return e
  })
  for (let i = 0; i < 600; i++) {
    g.t += 1 / 60
    g.fight = 3
    fleet(g, 1 / 60)
    g.beams.length = g.rings.length = g.bursts.length = g.sounds.length = 0
  }
  return foes.reduce((n, e) => n + 1e6 - e.life, 0)
}

test('every drone gains something of its own at each level, in a short line', () => {
  expect(gains.length).toBe(bots.length)
  for (const pair of gains)
    for (const line of pair) {
      expect(line.length).toBeLessThanOrEqual(64)
      expect(line).toMatch(/\.$/)
    }
  // What levels 3 and 5 bring is never the same for two of them.
  for (const l of [1, 3]) expect(new Set(gains.map((p) => p[l])).size).toBe(bots.length)
})

test('a level is paid for in scrap, each costs more than the one before, and there is no sixth', () => {
  const g = fresh(),
    d = at(g, 0)
  g.scrap = levelPrice(0, 1) - 1
  expect(raise(g, d)).toBe(false)
  expect(d.level).toBe(1)
  // Each level costs as many times the first as the level it starts from: 1 + 2 + 3 + 4.
  g.scrap = 10 * levelPrice(0, 1)
  expect(levelPrice(0, 4)).toBe(4 * levelPrice(0, 1))
  for (let i = 1; i < TOP; i++) expect(raise(g, d)).toBe(true)
  expect([d.level, g.scrap]).toEqual([TOP, 0])
  expect(spentOn(d)).toBe(10 * levelPrice(0, 1))
  g.scrap = 999
  expect(raise(g, d)).toBe(false)
  expect(g.scrap).toBe(999)
  // A better drone costs more to raise.
  expect(levelPrice(27, 1)).toBeGreaterThan(levelPrice(1, 1))
  expect(levelPrice(1, 1)).toBeGreaterThan(levelPrice(0, 1))
})

test('a level takes as many plain drones of its type as the level it starts from', () => {
  const g = fresh(),
    d = at(g, 0),
    other = at(g, 1),
    spares = [at(g, 0), at(g, 0), at(g, 0)]
  g.scrap = 0
  for (const s of spares) stow(g, s)
  // A level 1 takes one other, a level 2 takes two.
  expect(combine(g, d)).toEqual([spares[0]])
  expect([d.level, g.hold.length]).toEqual([2, 2])
  expect(combine(g, d)).toEqual(spares.slice(1))
  expect([d.level, g.hold.length, g.scrap]).toEqual([3, 0, 0])
  // Two are too few for level 4. There is no sixth level, and another type is no use.
  const more = [at(g, 0), at(g, 0)]
  expect(parts(g, d)).toBeUndefined()
  for (const s of more) s.level = 4
  d.level = TOP
  expect(parts(g, d)).toBeUndefined()
  expect(parts(g, other)).toBeUndefined()
  expect(combine(g, other)).toBeUndefined()
  expect(g.fleet.length).toBe(4)
})

test('a raised drone counts for all that went into it, and no more are used up than are needed', () => {
  // The drone's level, its spares' levels, and which of them go (none: too few).
  const cases: [number, number[], number[]][] = [
    [1, [1, 1], [1]],
    [2, [1, 2], [2]],
    [2, [1, 1, 2], [1, 1]],
    [3, [1, 1], []],
    [3, [1, 1, 1], [1, 1, 1]],
    [3, [1, 1, 2], [1, 2]],
    [3, [2, 2], [2, 2]],
    [3, [3, 4], [3]],
    [4, [1, 3], [3]],
    [4, [1, 1, 1, 1, 3], [1, 1, 1, 1]],
    [4, [5], []],
    [5, [5, 1, 1, 1, 1, 1], []],
  ]
  for (const [level, spares, used] of cases) {
    const g = fresh(),
      d = at(g, 0, level)
    for (const l of spares) stow(g, at(g, 0, l))
    const went = parts(g, d) ?? []
    expect([level, spares, went.map((o) => o.level)]).toEqual([level, spares, used])
    expect(!!combine(g, d)).toBe(!!used.length)
    expect([d.level, g.hold.length]).toEqual([level + (used.length ? 1 : 0), spares.length - used.length])
  }
})

test('a level 2 drone takes another level 2 when there are not two plain ones, and a plain one never uses it up', () => {
  const g = fresh(),
    plain = at(g, 0),
    d = at(g, 0, 2),
    twin = at(g, 0, 2)
  stow(g, twin)
  stow(g, plain)
  expect(parts(g, plain)).toBeUndefined()
  expect(combine(g, d)).toEqual([twin])
  expect([d.level, plain.level, g.hold]).toEqual([3, 1, [plain]])
})

test('spares are used up before flying drones, one in an enemy’s grip never, and the counts keep true', () => {
  const g = fresh(),
    d = at(g, 6),
    flying = at(g, 6),
    spare = at(g, 6)
  stow(g, spare)
  expect(parts(g, d)).toEqual([spare])
  g.hold.length = 0
  flying.snared = true
  expect(parts(g, d)).toBeUndefined()
  flying.snared = false
  g.ward = 6
  expect(combine(g, d)).toEqual([flying])
  expect([g.fleet, g.counts[6], g.hold.length]).toEqual([[d], 1, 0])
  // What two Barriers held is more than the one that is left can.
  expect(g.ward).toBeLessThanOrEqual(wards(g) + 1.5)
})

test('a level costs more in scrap than the drones that would do instead', () => {
  const g = fresh()
  for (const n of bots.keys())
    if (!relic(n)) {
      expect(levelPrice(n, 1)).toBeGreaterThan(cost('Trade', g.u, 0, n))
      expect(levelPrice(n, 2)).toBeGreaterThan(2 * cost('Trade', g.u, 0, n))
    }
})

test('a level stays with its drone as a spare, and a lost drone gives back half of what was spent', () => {
  const g = fresh(),
    d = at(g, 0, 3)
  stow(g, d)
  equip(g, d)
  expect(d.level).toBe(3)
  g.scrap = 0
  d.shield = 0
  g.damageBot(d, 1e6)
  expect(d.hp).toBeLessThanOrEqual(0)
  expect(g.scrap).toBe(Math.floor(spentOn(d) / 2))
  // A drone at level 1 gives nothing back.
  const plain = at(g, 0)
  g.scrap = 0
  g.damageBot(plain, 1e6)
  expect(g.scrap).toBe(0)
})

test('drones that fight hit harder at level 2 and do more again to a pack at level 3', () => {
  for (const type of [0, 1, 2, 15, 16, 17, 18, 19, 20, 21, 22, 25, 27, 28, 29, 30, 31]) {
    const one = work(type, 1, 8),
      two = work(type, 2, 8),
      // A wider burst or fire shows on a pack that is not packed tight.
      wide = type === 19 || type === 29,
      spread = wide ? 4 : 1.6,
      three = work(type, 3, 8, spread) * (wide ? two / work(type, 2, 8, spread) : 1)
    expect([bots[type], two / one > 1.2]).toEqual([bots[type], true])
    // What level 3 gives these is not damage of their own, and a Scatter throws its targets out of its reach.
    if ([2, 16, 17, 20, 30].includes(type)) expect(three / two).toBeGreaterThan(0.6)
    else expect([bots[type], three / two > 1.15]).toEqual([bots[type], true])
  }
}, 240000)

test('drones that fight hit harder again at levels 4 and 5', () => {
  // Those whose trick at level 5 is damage to a pack, beside what they did before it.
  for (const type of [0, 1, 15, 18, 20, 21, 22, 24, 25, 27, 28, 29, 31]) {
    if (type === 24) continue
    const wide = [20, 25, 29].includes(type),
      apart = wide ? 5 : 1.6,
      three = work(type, 3, 24, apart),
      four = work(type, 4, 24, apart),
      five = work(type, 5, 24, apart)
    // A Lodestone pulls more often and crushes as hard.
    expect([bots[type], four / three > 1.15]).toEqual([bots[type], true])
    expect([bots[type], five / four > 1.1]).toEqual([bots[type], true])
  }
}, 240000)

test('what is not damage grows at levels 4 and 5 too', () => {
  const g = fresh(),
    shield = at(g, 5, 4),
    foe = g.spawn('Crawler', plus(g.p, 0, 0, -10))
  expect(bubble(g)).toBe(56)
  // The breaking bubble reaches twice as far.
  g.shield = 1
  g.damage(20, foe.p)
  expect(foe.stun).toBe(0)
  shield.level = 5
  g.shield = 1
  g.immune = 0
  g.damage(20, foe.p)
  expect(foe.stun).toBeGreaterThan(3)
  // A level 5 Slow field makes enemies take more than a level 3 one does, and the stronger of two holds.
  const hurt = (...levels: number[]) => {
    const g = fresh()
    for (const l of levels) at(g, 10, l)
    const e = g.spawn('Crawler', plus(g.p, 0, 0, -5))
    e.life = e.max = 1e6
    fleet(g, 1 / 60)
    g.hit(e, 1000, g.p)
    return 1e6 - e.life
  }
  expect(hurt(3) / hurt(1)).toBeCloseTo(1.2)
  expect(hurt(5) / hurt(1)).toBeCloseTo(1.4)
  expect([hurt(5, 3), hurt(3, 5)]).toEqual([hurt(5), hurt(5)])
  // The best Fixer flying is the one that counts, and a level 5 one is ready again in half the time.
  const h = fresh(),
    fixer = at(h, 4, 5),
    d = at(h, 0)
  h.t = 100
  h.damageBot(d, 1e6)
  h.t += 21
  h.damageBot(d, 1e6)
  expect([d.hp > 0, fixer.hp > 0]).toEqual([true, true])
})

test('a Gannet dives once, twice at level 3 and three times at level 5 before it rests', () => {
  for (const [level, dives] of [
    [1, 1],
    [3, 2],
    [5, 3],
  ]) {
    const g = fresh(),
      d = at(g, 27, level),
      e = g.spawn('Crawler', plus(g.p, 0, 0, -6))
    e.life = e.max = 1e6
    let n = 0,
      was = e.life
    for (let i = 0; i < 60 * 2.4; i++) {
      g.t += 1 / 60
      fleet(g, 1 / 60)
      if (e.life < was) n++
      was = e.life
    }
    expect([level, n, d.hp > 0]).toEqual([level, dives, true])
  }
})

test('Shields and Barriers hold half as much again at level 2, and the drones count for what they are', () => {
  const g = fresh()
  const s = at(g, 5),
    b = at(g, 6)
  expect([bubble(g), wards(g)]).toEqual([28, 3])
  s.level = b.level = 2
  expect([bubble(g), wards(g)]).toEqual([42, 4.5])
  for (let i = 0; i < 60 * 30; i++) fleet(g, 1 / 60)
  expect(g.shield).toBeCloseTo(42)
  expect(g.ward).toBeCloseTo(4.5)
})

test('a level 3 Shield stuns what is close as its bubble breaks', () => {
  for (const level of [2, 3]) {
    const g = fresh()
    at(g, 5, level)
    g.shield = 5
    const e = g.spawn('Crawler', plus(g.p, 0, 0, -3))
    g.damage(20, e.p)
    expect(e.stun > 0).toBe(level > 2)
  }
})

test('a level 3 Barrier sends a shot back', () => {
  const g = fresh()
  at(g, 6, 3)
  g.ward = 4
  const e = g.spawn('Soldier', plus(g.p, 0, 0, -12))
  g.facing.set(0, 0, -1)
  g.projectiles.push({
    p: plus(g.chest, 0, 0, -4),
    v: new V(0, 0, 20),
    damage: 10,
    life: 3,
    radius: 0.2,
    style: 'heat',
  })
  for (let i = 0; i < 30; i++) rounds(g, 1 / 60)
  expect(g.hp).toBe(g.maxHP)
  expect(e.life).toBeLessThan(e.max)
})

test('a level 3 Fixer saves a drone once, then has to rest', () => {
  const g = fresh()
  at(g, 4, 3)
  const a = at(g, 0),
    b = at(g, 0)
  g.t = 100
  g.damageBot(a, 1e6)
  expect(a.hp).toBeGreaterThan(0)
  g.damageBot(b, 1e6)
  expect(b.hp).toBeLessThanOrEqual(0)
  g.t += 41
  g.damageBot(a, 1e6)
  expect(a.hp).toBeGreaterThan(0)
})

test('a guardian measures a raised swarm as a bigger one', () => {
  const size = (level: number) => {
    const g = new Run(moor(), 9)
    g.u[Up.MoreDroneSlots] = 40
    for (let i = 0; i < 5; i++) at(g, 0, level)
    g.rouse(g.guardian!)
    return g.guardian!.max
  }
  expect(size(3)).toBeGreaterThan(size(1))
  // But never by as much as the drones have gained.
  expect(size(3) / size(1)).toBeLessThan(1.25)
})

test('kept drones can be raised as well', () => {
  for (const n of bots.keys()) if (relic(n)) expect(levelPrice(n, 1)).toBe(exclusive(n) ? 25 : 30)
})

test('a shot sent back by a level 3 Barrier can bring a guardian down with more still in the air', () => {
  const g = fresh(7)
  at(g, 6, 3)
  g.ward = 3
  const boss = g.spawn('Bog', plus(g.p, 0, 0, -9))
  boss.boss = true
  boss.alert = true
  boss.life = 1
  const shot = (x: number, z: number) => {
    const p = plus(g.p, x, 1.2, z)
    g.projectiles.push({ p, v: new V(0, 0, 12), damage: 30, life: 3, radius: 0.1, style: 'red' } as never)
  }
  shot(8, -9)
  shot(0, -1.3)
  shot(8, -9)
  g.yaw = 0
  g.pitch = 0
  g.camera(1)
  for (let i = 0; i < 30 && boss.life > 0; i++) rounds(g, 1 / 60)
  expect(boss.life).toBeLessThanOrEqual(0)
  expect(g.projectiles.every(Boolean)).toBe(true)
  rounds(g, 1 / 60)
})

test('the drone a Fixer saves from the sea is out of its grip', () => {
  const g = fresh(7),
    fixer = at(g, 4, 3),
    d = at(g, 0)
  const foe = g.spawn('Sea', plus(g.p, 0, 0, -9))
  foe.locked = d
  d.snared = true
  d.p.y = -6
  g.damageBot(d, 1e4)
  expect(d.hp).toBeGreaterThan(0)
  expect([d.snared, d.p.y > g.p.y]).toEqual([false, true])
  expect(foe.locked).toBeUndefined()
  // It has been used now.
  g.damageBot(d, 1e4)
  expect([d.hp > 0, fixer.hp > 0]).toEqual([false, true])
})
