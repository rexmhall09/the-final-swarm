import { Bot, Up } from './ids'
import { expect, test } from 'bun:test'
import { Landscape } from '../ui/map'
import { V, plus } from './math'
import { type Intent, Run, idle } from './session'
import { village, moor } from './surface'
import { tick } from './tick'
import { fleet, GUN, lancePower, lanceWait, move, weapon } from './scavenger'
import { rounds, hazards, zone } from './ordnance'
import { crossing, guardian } from '../enemies/guardians'
import { upgrades } from './catalog'
import { alone } from './teams'

function box() {
  const m = new Landscape(
    3,
    [
      [0, 0, 0, 21],
      [0, 70, 0, 33],
      [0, 126, 0, 24],
    ],
    [0, 98],
  )
  m.room(0, 55, 100, 177)
  const g = new Run(m.finish(), 36)
  g.scrap = 0
  // The depot's kiosks are tested on their own.
  g.stock = g.stock.filter((l) => l.kind !== 'Buy' && l.kind !== 'Tune' && l.kind !== 'Slot')
  return g
}
test('a fresh run has only the opening cells; area changes retain a working fleet and upgrades', () => {
  const g = new Run(village(), 16)
  expect(g.cells).toBe(2)
  // A loose cell is walked over, not used.
  for (const l of [...g.stock]) if (l.kind !== 'Cell') g.acquire(l)
  expect(g.cells).toBe(0)
  expect(g.u[Up.AimAssist]).toBe(1)
  const fleet = g.counts[Bot.Gunner]
  expect(fleet).toBeGreaterThan(0)
  g.enter(moor())
  expect(g.counts[Bot.Gunner]).toBe(fleet)
  expect(g.u[Up.MoreDamage]).toBe(1)
  expect(g.clear).toBe(false)
  expect(g.guardian?.type).toBe('Bog')
  const fresh = new Run(village(), 16)
  expect(fresh.fleet.length).toBe(0)
  expect(fresh.u.every((x) => !x)).toBe(true)
  expect(fresh.cells).toBe(2)
})
test('hitscan stops at cover from the shoulder and drone shots respect the same wall', () => {
  const g = box()
  g.map.block(0, 8, 8, 7, 0.27, 0.25)
  const target = g.spawn('Hunter', new V(0, 0, -16))
  g.companion(Bot.HeavyGunner, g.chest).cd = 0
  g.u[Up.AimAssist] = 5
  const i = { ...idle(), fire: true, pitch: 0.066 }
  move(g, i, 0.016)
  weapon(g, i, 0.016)
  fleet(g, 0.016)
  expect(target.life).toBe(target.max)
  expect(g.beams[0].b.z).toBeGreaterThan(-10)
  g.p.z = -10
  move(g, i, 0.016)
  g.fireCd = 0
  weapon(g, i, 0.016)
  expect(target.life).toBeLessThan(target.max)
})
test('piercing, bounce and the fifth stack affect separate targets', () => {
  const g = box()
  const targets = [
    g.spawn('Crawler', new V(1, 0, -11)),
    g.spawn('Crawler', new V(1, 0, -15)),
    g.spawn('Hunter', new V(6, 0, -16)),
  ]
  const i = { ...idle(), pitch: -0.07, fire: true }
  g.u[Up.PiercingShots] = g.u[Up.BouncingShots] = 1
  g.u[Up.AimAssist] = 5
  move(g, i, 0.016)
  weapon(g, i, 0.016)
  expect(targets.every((e) => e.life < e.max)).toBe(true)
  expect(g.beams.some((b) => b.via)).toBe(true)
})
test('a shield strike ripples from the hit, even when the last point of shield breaks', () => {
  const g = box()
  g.shield = 15
  g.damage(10, plus(g.chest, 3, 4, 0))
  expect(g.shieldPulse).toBe(1)
  expect(g.shieldHit.distanceTo(new V(0.6, 0.8, 0))).toBeLessThan(0.0001)
  expect(g.hurt).toBe(0)
  expect(g.hp).toBe(g.maxHP)
  // An ignored hit does not move the ripple.
  g.damage(5, plus(g.chest, -5))
  expect(g.shieldHit.x).toBeGreaterThan(0)
  for (let i = 0; i < 30; i++) tick(g, idle(), 1 / 60)
  expect(g.shieldPulse).toBe(0)
  g.damage(10, plus(g.chest, 0, 0, -2))
  expect(g.shieldPulse).toBe(1)
  expect(g.shieldHit.z).toBe(-1)
  expect(g.shield).toBe(0)
  expect(g.hp).toBe(g.maxHP - 5)
  g.enter(g.map)
  expect(g.shieldPulse).toBe(0)
})

test('directional barrier passes rear fire, shield soaks damage, dash avoids hits', () => {
  const g = box()
  const send = (z: number) => {
    g.projectiles.push({
      p: new V(0, 1, z),
      life: 1,
      damage: 10,
      radius: 0.2,
      style: 'heat',
      v: new V(0, 0, -z * 60),
    })
    rounds(g, 1 / 60)
  }
  g.companion(Bot.Barrier, new V(4, 1, 0))
  send(-3)
  expect(g.hp).toBe(g.maxHP)
  send(3)
  expect(g.hp).toBe(g.maxHP - 10)
  g.shield = 11
  g.immune = 0
  send(3)
  expect(g.shield).toBe(1)
  g.immune = 0
  g.dash = 0.15
  send(3)
  expect(g.hp).toBe(g.maxHP - 10)
  // A lone Barrier stops three rounds, then lets the next through until it has refilled.
  g.dash = g.shield = 0
  g.hp = g.maxHP
  g.ward = 3
  for (let i = 0; i < 3; i++) send(-3)
  expect(g.hp).toBe(g.maxHP)
  g.immune = 0
  send(-3)
  expect(g.hp).toBe(g.maxHP - 10)
  for (let i = 0; i < 90; i++) fleet(g, 1 / 60)
  g.immune = 0
  send(-3)
  expect(g.hp).toBe(g.maxHP - 10)
})
test('drones actually mend, shield, salvage, point out crates, stun, slow, pull, pin and lift', () => {
  const g = box()
  g.u[Up.MoreDroneSlots] = 20
  const d = g.companion(Bot.Gunner, g.chest)
  for (let n = 1; n < 15; n++) g.companion(n, g.chest).cd = 0
  const e = g.spawn('Soldier', new V(0, 0, -9))
  g.hp -= 10
  d.hp -= 20
  g.drop(new V(9, 0, 0), 'Scrap')
  g.drop(new V(8, 0, 0), 'Upgrade', Up.BiggerShots)
  for (let j = 0; j < 75; j++) {
    g.collect(idle(), 1 / 60)
    fleet(g, 1 / 60)
  }
  expect(g.hp).toBeGreaterThan(g.maxHP - 10)
  expect(d.hp).toBeGreaterThan(g.botHealth - 20)
  expect(g.shield).toBeGreaterThan(0)
  expect(g.scrap).toBe(1)
  expect(g.seek?.kind).toBe('Upgrade')
  expect(e.stun).toBeGreaterThan(1)
  expect(e.slow).toBeGreaterThan(0)
  expect(e.pin).toBeGreaterThan(1)
  expect(e.p.z).toBeGreaterThan(-8)
  g.foes = [] // Remove the pinned soldier from the landing path.
  const input = { ...idle(), forward: 1, hover: true }
  for (let i = 0; i < 100; i++) move(g, { ...input, jump: i === 0 }, 1 / 60)
  expect(g.p.y).toBeGreaterThan(2)
  expect(g.p.z).toBeLessThan(-8)
})
test('an unaffordable hack never consumes a wreck; hacked units get an independent shield', () => {
  const g = box()
  g.drop(g.p, 'Hack', Bot.HeavyGunner)
  const h = g.stock[0]
  expect(g.acquire(h)).toBe(false)
  expect(g.stock.length).toBe(1)
  g.u[Up.CheaperHacks] = 1
  g.u[Up.DronesGetASmallShield] = 1
  expect(g.acquire(h)).toBe(true)
  const d = g.fleet[0]
  expect(d.hacked).toBe(true)
  g.damageBot(d, 12)
  expect(d.hp).toBe(g.botHealth)
  g.u[Up.ScrapWhenADroneDies] = 2
  g.damageBot(d, 1000)
  g.damageBot(d, 1000)
  expect(g.scrap).toBe(8)
  expect(g.counts[d.type]).toBe(0)
})
test('the sea tether can be evaded and a caught drone can be freed with gunfire', () => {
  const g = box()
  g.p.z = -80
  const e = g.spawn('Sea', new V(10, 0, -80))
  e.cd = 0
  crossing(g, e, 0.016)
  expect(e.action).toBe('grip')
  g.dash = 0.19
  e.elapsed = e.windup
  crossing(g, e, 0.016)
  expect(g.anchor).toBeUndefined()
  const d = g.companion(Bot.Fixer, g.chest)
  e.cd = 0
  g.dash = 0
  crossing(g, e, 0.016)
  e.elapsed = e.windup
  crossing(g, e, 0.016)
  expect(d.snared).toBe(true)
  g.hit(e, 180, g.chest)
  crossing(g, e, 0.016)
  expect(d.snared).toBe(false)
})
test('a telegraphed payload only deals damage after its warning and only once', () => {
  const g = box()
  zone(g, 'blast', g.p, g.p, 3, 10, 0.8, 0.5)
  hazards(g, 0.64)
  expect(g.hp).toBe(g.maxHP)
  hazards(g, 0.17)
  const hp = g.hp
  expect(hp).toBeLessThan(g.maxHP)
  g.immune = 0
  hazards(g, 0.33)
  expect(g.hp).toBe(hp)
})
test('each guardian changes phase twice, death seals a run and the core starts the ending', () => {
  for (const [i, name] of (['Bog', 'Mast', 'Halls', 'Remnant', 'Core'] as const).entries()) {
    const g = box()
    g.area = i + 1
    const e = g.spawn(name, new V(0, 0, -21), true)
    e.alert = true
    for (const phase of [1, 2]) {
      e.guard = Infinity
      g.hit(e, e.max * 0.35, g.chest, true)
      guardian(g, e, 0.016)
      expect(e.phase).toBe(phase)
    }
    g.hit(e, e.max, g.chest)
    expect(g.clear).toBe(true)
    expect(g.ending > 0).toBe(i === 4)
  }
  const g = box()
  g.damage(999, new V(3, 0, 0))
  tick(g, { ...idle(), forward: 1 })
  expect(g.death).toBeGreaterThan(0)
  expect(g.p.z).toBeCloseTo(0)
})
test('a marked rack wall pushes once, while a dash through it avoids the impact', () => {
  for (const dash of [true, false]) {
    const g = box()
    zone(g, 'wall', new V(-18, 1.2, 0), new V(18, 1.2, 0), 5.36, 10, 1.66, 4.18)
    hazards(g, 1.65)
    expect(g.hp).toBe(g.maxHP)
    expect(g.kick.length()).toBe(0)
    g.dash = dash ? 0.15 : 0
    hazards(g, 0.7)
    expect(g.hp < g.maxHP).toBe(!dash)
    expect(g.kick.x > 1).toBe(!dash)
    expect(g.hazards[0].hit).toBe(true)
    g.immune = g.dash = 0
    const after = g.hp
    hazards(g, 0.03)
    expect(g.hp).toBe(after)
  }
})
test('Better crates adds stacks only to a free crate, never to a depot sale, a slot or itself', () => {
  const g = box()
  // Twelve stacks: a free crate always hands over a second stack, and a third one time in three.
  g.u[Up.BetterCrates] = 12
  g.drop(g.p, 'Upgrade', Up.MoreDamage)
  g.acquire(g.stock[0])
  expect(g.u[Up.MoreDamage]).toBeGreaterThanOrEqual(2)
  g.drop(g.p, 'Upgrade', Up.BetterCrates)
  g.acquire(g.stock[0])
  expect(g.u[Up.BetterCrates]).toBe(13)
  g.cells = 99
  g.drop(g.p, 'Tune', Up.FasterFire)
  g.acquire(g.stock[0])
  expect(g.u[Up.FasterFire]).toBe(1)
  g.scrap = 999
  g.drop(g.p, 'Slot', 0)
  g.acquire(g.stock[0])
  expect(g.u[Up.MoreDroneSlots]).toBe(1)
  // A crate for a full Aim assist stack gives Longer range instead, with the bonus.
  g.u[Up.AimAssist] = 5
  g.drop(g.p, 'Upgrade', Up.AimAssist)
  g.acquire(g.stock[0])
  expect(g.u[Up.AimAssist]).toBe(5)
  expect(g.u[Up.LongerRange]).toBeGreaterThanOrEqual(2)
})
test('a crate whose extra stacks would fill Aim assist or Cheaper hacks past full hands the rest to the neighbour', () => {
  const g = box()
  // Thirteen Better crates: every free crate gives at least two stacks.
  g.u[Up.BetterCrates] = 13
  for (const [kind, limit, neighbour] of [
    [8, 5, 6],
    [27, 2, 26],
  ]) {
    g.u[kind] = limit - 1
    g.u[neighbour] = 0
    g.drop(g.p, 'Upgrade', kind)
    g.acquire(g.stock[0])
    expect(g.u[kind]).toBe(limit)
    expect(g.u[neighbour]).toBeGreaterThanOrEqual(1)
    expect(g.notice).toContain(upgrades[neighbour])
  }
})
test('Faster fire shoots faster and heats less per shot, and Bigger shots reach off the line', () => {
  const g = box()
  const i = { ...idle(), fire: true }
  const heat = (fire: number) => {
    g.u[Up.FasterFire] = fire
    g.heat = 0
    g.fireCd = 0
    weapon(g, i, 0.016)
    return { shot: g.heat, wait: g.fireCd }
  }
  const slow = heat(0),
    quick = heat(5)
  expect(quick.wait).toBeLessThan(slow.wait / 1.8)
  expect(quick.shot).toBeLessThan(slow.shot)
  // Heat per second still climbs, so Less overheating stays worth taking beside it.
  expect(quick.shot / quick.wait).toBeGreaterThan(slow.shot / slow.wait)
  // A target just wider than the beam and the lock-on lets through is missed, then hit with Bigger shots.
  const aim = { ...idle(), pitch: -0.07, fire: true }
  g.u[Up.FasterFire] = 0
  const target = g.spawn('Crawler', new V(g.p.x + 3, 0, -12))
  move(g, aim, 0.016)
  g.u[Up.BiggerShots] = 0
  g.fireCd = 0
  weapon(g, aim, 0.016)
  expect(target.life).toBe(target.max)
  g.u[Up.BiggerShots] = 6
  g.fireCd = 0
  weapon(g, aim, 0.016)
  expect(target.life).toBeLessThan(target.max)
})

// Aims the crosshair, the ray from the eye, at a point. The eye moves with the aim, so it settles over a few steps.
function sight(g: Run, q: V, extra: Partial<Intent> = {}) {
  let i: Intent = { ...idle(), fire: true, ...extra }
  for (let k = 0; k < 30; k++) {
    move(g, i, 1 / 60)
    const d = q.clone().sub(g.eye)
    i = { ...i, yaw: Math.atan2(d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) }
  }
  move(g, i, 1 / 60)
  g.fireCd = 0
  return i
}
test('a waist-high wall is cover to fire over, in both views, and a tall one still stops the shot', () => {
  for (const reach of [5.07, 0])
    for (const [kind, high, lift] of [
      ['Soldier', 1.2, 0],
      ['Hunter', 1.2, 0],
      ['Crawler', 1.2, 0.75],
      ['Soldier', 7, 0],
    ] as const) {
      const g = box()
      // The scavenger stands right against the wall's face.
      g.map.block(0, 0.93, 6, high, 1, 0, 0)
      const e = g.spawn(kind, new V(0, 0, kind === 'Crawler' ? -12 : -15))
      weapon(g, sight(g, plus(e.p, 0, lift), { reach }), 1 / 60)
      expect(e.life < e.max).toBe(high < 2)
      if (high > 2) expect(g.beams.at(-1)!.b.z).toBeGreaterThan(-1)
    }
  // Pressed against a thin tall wall, the muzzle reaching past it never fires through.
  const g = box()
  g.map.block(0, 0.6, 6, 7, 0.27, 0, 0)
  const e = g.spawn('Soldier', new V(0, 0, -10))
  weapon(g, sight(g, e.p), 1 / 60)
  expect(e.life).toBe(e.max)
})
test('the target under the crosshair takes the shot before a near miss, with or without Aim assist', () => {
  for (const [stacks, touch] of [
    [0, false],
    [2, false],
    [5, false],
    [5, true],
  ] as const) {
    const g = box()
    g.u[Up.AimAssist] = stacks
    const far = g.spawn('Soldier', new V(0, 0, -30))
    const i = sight(g, far.p, { touch })
    // A crawler just off the line of fire, much nearer.
    const t = (g.eye.z + 8) / (g.eye.z - far.p.z)
    const near = g.spawn(
      'Crawler',
      g.eye
        .clone()
        .lerp(far.p, t)
        .add(new V(1, -0.71, 0)),
    )
    weapon(g, i, 1 / 60)
    expect(far.life).toBeLessThan(far.max)
    expect(near.life).toBe(near.max)
    if (!stacks) continue
    // With nothing under the crosshair, Aim assist still bends the shot onto the near miss.
    far.life = 0
    g.fireCd = 0
    weapon(g, i, 1 / 60)
    expect(near.life).toBeLessThan(near.max)
  }
})
test('a tap of the trigger always fires once, and a held trigger keeps its pace', () => {
  const g = box()
  const e = g.spawn('Soldier', new V(0, 0, -15))
  const i = sight(g, e.p)
  weapon(g, i, 1 / 60)
  const shot = e.max - e.life
  expect(shot).toBeGreaterThan(0)
  // Let go, then tap for two steps while the gun is still cycling.
  weapon(g, { ...i, fire: false }, 1 / 60)
  let life = e.life
  for (let k = 0; k < 2; k++) weapon(g, i, 1 / 60)
  expect(e.life).toBe(life)
  for (let k = 0; k < 20; k++) weapon(g, { ...i, fire: false }, 1 / 60)
  expect(e.life).toBeLessThan(life)
  // One tap is one shot, however short the cycle.
  life = e.life
  g.u[Up.FasterFire] = 9
  for (let k = 0; k < 40; k++) weapon(g, { ...i, fire: false }, 1 / 60)
  expect(life - e.life).toBeLessThan(shot * 2.1)
})
test('a sprint carries through a jump, and a dash pressed a moment early still happens', () => {
  const leap = (sprint: boolean) => {
    const g = box()
    const i = { ...idle(), forward: 1, sprint }
    for (let k = 0; k < 60; k++) move(g, i, 1 / 60)
    const from = g.p.z,
      stamina = g.stamina
    move(g, { ...i, jump: true }, 1 / 60)
    for (let k = 0; k < 90 && !g.grounded; k++) move(g, i, 1 / 60)
    expect(g.stamina).toBeGreaterThan(stamina - 0.02)
    return from - g.p.z
  }
  expect(leap(true)).toBeGreaterThan(leap(false) * 1.45)
  const g = box()
  move(g, { ...idle(), dodge: true }, 1 / 60)
  while (g.dodgeCd > 0.1) move(g, idle(), 1 / 60)
  move(g, { ...idle(), dodge: true }, 1 / 60)
  expect(g.dash).toBe(0)
  for (let k = 0; k < 8; k++) move(g, idle(), 1 / 60)
  expect(g.dash).toBeGreaterThan(0)
  // Pressed too early, it is simply missed, not saved up.
  const h = box()
  move(h, { ...idle(), dodge: true }, 1 / 60)
  for (let k = 0; k < 10; k++) move(h, idle(), 1 / 60)
  move(h, { ...idle(), dodge: true }, 1 / 60)
  for (let k = 0; k < 120; k++) move(h, idle(), 1 / 60)
  expect(h.dash).toBe(0)
})
test('a dash down a hillside keeps to the ground instead of sailing off and landing hard', () => {
  const m = moor(),
    g = new Run(m, 5)
  g.foes = []
  let tried = 0
  for (let s = 40; s < 900 && tried < 4; s += 3)
    for (const side of [-14, -9, 9, 14, -18, 18, -24, 24]) {
      const q = m.along(s, side)
      const gx = m.ground(q.x + 0.5, q.z) - m.ground(q.x - 0.5, q.z),
        gz = m.ground(q.x, q.z + 0.5) - m.ground(q.x, q.z - 0.5)
      const slope = Math.hypot(gx, gz)
      if (slope < 0.55 || slope > 0.9 || m.water(q.x, q.z) > m.ground(q.x, q.z)) continue
      if (m.resolve(q.clone(), 0.43, 1.9, 0.33) > m.ground(q.x, q.z) + 0.01) continue
      // A hillside all the way down, not the head of a drop.
      const drop = (k: number) => m.ground(q.x - (gx / slope) * k, q.z - (gz / slope) * k)
      if ([0, 1, 2, 3, 4, 5].some((k) => drop(k) - drop(k + 1) > 1.4)) continue
      g.p.set(q.x, m.ground(q.x, q.z), q.z)
      g.velocity.setScalar(0)
      g.grounded = true
      g.dodgeCd = g.dash = 0
      const i = { ...idle(), yaw: Math.atan2(-gx, gz) }
      move(g, { ...i, dodge: true, forward: 1 }, 1 / 60)
      let air = 0
      for (let k = 0; k < 60; k++) {
        move(g, i, 1 / 60)
        if (!g.grounded) air++
      }
      expect(air).toBe(0)
      expect(g.sounds.some((c) => c.kind === 'land')).toBe(false)
      tried++
      break
    }
  expect(tried).toBe(4)
})
test('a walker sent round a long wall keeps going round it instead of rocking at its face', () => {
  for (const [kind, uid] of [
    ['Soldier', 8],
    ['Guard', 8],
    ['Crawler', 8],
    ['Golem', 7],
  ] as const) {
    const g = box()
    g.map.block(2, 10, 14, 3, 0.6, 0, 0)
    g.map.block(-4, 12, 0.6, 3, 4, 0, 0)
    g.camps = []
    g.wave = 1e9
    g.hp = 1e9
    const e = g.spawn(kind, new V(0, 0, -16))
    e.alert = true
    e.uid = uid
    let seen = false
    for (let k = 0; k < 60 * 12 && !seen; k++) {
      tick(g, idle())
      g.p.set(0, g.p.y, 0)
      seen = g.map.trace(e.p, g.chest) > 0.98
    }
    expect(seen).toBe(true)
  }
})

test('the heavy shot charges, goes through everything on its line, staggers and throws back, and takes six seconds', () => {
  const g = box()
  const near = g.spawn('Soldier', plus(g.p, 0, 0, -8)),
    far = g.spawn('Soldier', plus(g.p, 0, 0, -14)),
    aside = g.spawn('Soldier', plus(g.p, 9, 0, -8))
  for (const e of [near, far, aside]) e.life = e.max = 1000
  const before = near.p.clone()
  const i = sight(g, near.p, { fire: false })
  g.rnd = () => 1 // no critical
  weapon(g, { ...i, heavy: true }, 1 / 60)
  // Nothing leaves until the charge is done, and the ordinary trigger waits for it.
  expect(g.wind).toBeGreaterThan(0)
  expect(near.life).toBe(1000)
  let steps = 0
  while (g.wind > 0 && steps++ < 40) weapon(g, { ...i, fire: true }, 1 / 60)
  expect(steps).toBeGreaterThan(14)
  expect(steps).toBeLessThan(22)
  // Twelve ordinary shots in one, to everything on the line.
  expect(near.life).toBeCloseTo(1000 - GUN * 12 * alone(g), 3)
  expect(far.life).toBeCloseTo(1000 - GUN * 12 * alone(g), 3)
  expect(aside.life).toBe(1000)
  // What it hits reels and is thrown back along the shot; the scavenger is shoved back the other way.
  expect(near.stun).toBeGreaterThan(1)
  expect(near.p.distanceTo(g.p)).toBeGreaterThan(before.distanceTo(g.p) + 1)
  expect(g.kick.z).toBeGreaterThan(1)
  // A second press now does nothing; one just before it is ready fires as soon as it is.
  weapon(g, { ...i, heavy: true }, 1 / 60)
  expect(g.wind).toBe(0)
  for (let k = 0; k < 60 * 5.6; k++) weapon(g, i, 1 / 60)
  expect(g.lanceCd).toBeGreaterThan(0)
  weapon(g, { ...i, heavy: true }, 1 / 60)
  expect(g.wind).toBe(0)
  for (let k = 0; k < 30 && !g.wind; k++) weapon(g, i, 1 / 60)
  expect(g.wind).toBeGreaterThan(0)
  // A wall between them stops it.
  const h = box()
  const hidden = h.spawn('Soldier', plus(h.p, 0, 0, -12))
  hidden.life = hidden.max = 500
  h.map.block(h.p.x, -h.p.z + 6, 8, 4, 0.4)
  const j = sight(h, hidden.p, { fire: false })
  weapon(h, { ...j, heavy: true }, 1 / 60)
  for (let k = 0; k < 20; k++) weapon(h, j, 1 / 60)
  expect(h.wind).toBe(0)
  expect(hidden.life).toBe(500)
})

test('the heavy shot bursts where it lands, and each Heavy shot stack hits harder and recharges sooner', () => {
  const g = box()
  const target = g.spawn('Soldier', plus(g.p, 0, 0, -10)),
    by = g.spawn('Crawler', plus(g.p, 2.2, 0, -10.5))
  for (const e of [target, by]) e.life = e.max = 1000
  const i = sight(g, target.p, { fire: false })
  g.rnd = () => 1
  weapon(g, { ...i, heavy: true }, 1 / 60)
  for (let k = 0; k < 30 && g.wind > 0; k++) weapon(g, i, 1 / 60)
  expect(target.life).toBeCloseTo(1000 - lancePower(g.u) * alone(g), 3)
  expect(by.life).toBeLessThan(1000)
  expect(by.life).toBeGreaterThan(1000 - lancePower(g.u) * 0.5)
  const u = g.u.slice()
  u[upgrades.indexOf('Stronger heavy shot')] = 2
  expect(lancePower(u)).toBeCloseTo(lancePower(g.u) * 1.6, 5)
  expect(lanceWait(u)).toBeLessThan(lanceWait(g.u))
})

test('a Salvage drone flies out to scrap, brings it in and comes back; scrap no longer drifts in by itself', () => {
  const g = box()
  g.foes.length = 0
  const at = plus(g.p, 9, 0.4, -6)
  const far = () => g.fleet[0].p.distanceTo(g.p)
  // Without the drone, scrap nine metres off stays where it fell.
  g.drop(at, 'Scrap')
  const piece = g.stock[g.stock.length - 1]
  for (let k = 0; k < 120; k++) {
    g.collect(idle(), 1 / 60)
    fleet(g, 1 / 60)
  }
  expect(g.stock.includes(piece)).toBe(true)
  expect(piece.p.distanceTo(at)).toBeLessThan(1)
  expect(g.scrap).toBe(0)
  g.companion(Bot.Salvage, g.chest)
  let reach = 0,
    jump = 0,
    steps = 0
  for (; steps < 240 && g.stock.includes(piece); steps++) {
    const before = g.fleet[0].p.clone()
    g.collect(idle(), 1 / 60)
    fleet(g, 1 / 60)
    reach = Math.max(reach, far())
    jump = Math.max(jump, before.distanceTo(g.fleet[0].p))
  }
  expect(g.scrap).toBe(1)
  expect(reach).toBeGreaterThan(8)
  // It flies there: no step longer than a fast drone covers in a sixtieth of a second.
  expect(jump).toBeLessThan(0.32)
  expect(steps).toBeGreaterThan(25)
  for (let k = 0; k < 150; k++) fleet(g, 1 / 60)
  expect(far()).toBeLessThan(4.5)
})

test('a Salvage drone gives up on scrap it cannot reach and comes back', () => {
  const g = box()
  g.foes.length = 0
  g.companion(Bot.Salvage, g.chest)
  const d = g.fleet[0]
  g.drop(plus(g.p, 9, 0.4, 0), 'Scrap')
  const piece = g.stock[g.stock.length - 1]
  for (let k = 0; k < 25; k++) {
    g.collect(idle(), 1 / 60)
    fleet(g, 1 / 60)
  }
  expect(d.fetch).toBe(piece)
  // A wall comes between them once it has set out.
  g.map.block(g.p.x + 4, -g.p.z, 0.5, 6, 14)
  let held = 0
  for (let k = 0; k < 60 * 9; k++) {
    g.collect(idle(), 1 / 60)
    fleet(g, 1 / 60)
    if (d.fetch === piece) held++
  }
  expect(g.stock.includes(piece)).toBe(true)
  expect(held).toBeLessThan(60 * 4.5)
  expect(d.fetch).toBeUndefined()
  expect(d.p.distanceTo(g.p)).toBeLessThan(4.5)
})
