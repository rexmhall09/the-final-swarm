import { expect, test } from 'bun:test'
import { HEARD, awake, sight } from './encounters'
import { Landscape } from '../ui/map'
import { island } from '../world/island'
import { V, distance, max } from './math'
import { DRAWN, within } from './range'
import { type Enemy, bodies, GROUND, idle, Run } from './session'
import { cache, HUNTER_LIFE, spoils } from './spoils'
import { moor, village } from './surface'
import { tick } from './tick'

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
  g.camps = []
  g.foes = []
  g.stock = []
  g.wave = 1e9
  return g
}
const look = (g: Run, ...list: Enemy[]) => {
  for (const e of list) awake(g, e, 1 / 60)
}

test('an enemy in plain sight sees the scavenger from further than its own alarm, and cover still hides them', () => {
  const g = box()
  expect(sight(g, g.spawn('Crawler', new V(0, 0, -5)))).toBe(DRAWN)
  const seen = g.spawn('Crawler', new V(0, 0, -33))
  expect(33).toBeGreaterThan(bodies.Crawler[3])
  look(g, seen)
  expect(seen.alert).toBe(true)
  // Seen to notice, with a moment before it acts.
  expect(seen.cd).toBeGreaterThanOrEqual(0.4)
  expect(g.rings.length).toBeGreaterThan(0)
  const h = box()
  h.map.block(0, 15, 6, 4, 0.6, 0, 0)
  const hidden = h.spawn('Crawler', new V(0, 0, -33))
  look(h, hidden)
  expect(hidden.alert).toBe(false)
  const o = new Run(moor(), 4)
  expect(sight(o, o.spawn('Hunter', o.p.clone()))).toBe(DRAWN)
})

test('the gun is heard round cover nearby, a pack wakes together, and what lies in wait keeps waiting', () => {
  const g = box()
  g.map.block(0, 10, 6, 4, 0.6, 0, 0)
  const near = g.spawn('Crawler', new V(0, 0, -(HEARD - 4))),
    far = g.spawn('Crawler', new V(0, 0, -(HEARD + 8)))
  look(g, near, far)
  expect(near.alert).toBe(false)
  g.recoil = 1
  look(g, near, far)
  expect(near.alert).toBe(true)
  // The one it called is near it; the one round cover beyond the gun's reach also hears its call.
  expect(far.alert).toBe(true)

  const p = box()
  const first = p.spawn('Soldier', new V(0, 0, -30)),
    // Beyond sight, but in the first one's pack.
    behind = p.spawn('Soldier', new V(4, 0, -44)),
    alone = p.spawn('Soldier', new V(-30, 0, -90)),
    mimic = p.spawn('Mimic', new V(3, 0, -36)),
    harvester = p.spawn('Harvester', new V(-3, 0, -38))
  look(p, first)
  expect(first.alert).toBe(true)
  expect(behind.alert).toBe(true)
  expect(behind.cd).toBeGreaterThanOrEqual(0.45)
  expect(alone.alert).toBe(false)
  expect(mimic.alert).toBe(false)
  expect(mimic.hidden).toBe(true)
  // Nor does a call: the harvester has yet to look up.
  expect(harvester.alert).toBe(false)
  // A blow on a sleeping one wakes its pack too.
  const q = box()
  const struck = q.spawn('Crawler', new V(0, 0, -60)),
    mate = q.spawn('Crawler', new V(5, 0, -66))
  q.hit(struck, 1, q.p)
  expect(mate.alert).toBe(true)
  // A stalker in the peat still waits for the scavenger to walk right up.
  const s = box()
  const peat = s.spawn('Peat', new V(0, 0, -12))
  s.recoil = 1
  look(s, peat)
  expect(peat.alert).toBe(false)
  expect(peat.hidden).toBe(true)
})

test('the village stays a quiet opening', () => {
  const g = new Run(village(), 2)
  expect(g.foes.length + g.camps.length).toBe(0)
  const e = g.spawn('Crawler', g.p.clone().setZ(g.p.z - 35))
  expect(sight(g, e)).toBe(bodies.Crawler[3])
})

test('tougher monsters leave more, and more valuable, spoils, and no more than they did for the commonest', () => {
  const kinds = (Object.keys(bodies) as (keyof typeof bodies)[]).filter(
    (k) => !['Bog', 'Mast', 'Halls', 'Remnant', 'Core'].includes(k),
  )
  kinds.sort((a, b) => bodies[a][0] - bodies[b][0])
  let scrap = 0,
    cells = 0
  for (const k of kinds) {
    const s = spoils(bodies[k][0])
    expect(s.scrap).toBeGreaterThanOrEqual(scrap)
    expect(s.cells + s.chance).toBeGreaterThanOrEqual(cells)
    scrap = s.scrap
    cells = s.cells + s.chance
  }
  // What a hunter and a crawler always left, they still leave.
  for (const k of ['Hunter', 'Crawler'] as const)
    expect(spoils(bodies[k][0])).toMatchObject({ scrap: 1, cells: 0, chance: 0.16 })
  expect(spoils(HUNTER_LIFE * 2.5).scrap).toBe(2)
  expect(spoils(bodies.Golem[0])).toMatchObject({ scrap: 5, cells: 1 })
  expect(spoils(bodies.Sea[0]).crate).toBe(true)
  // Proportionate: a golem is worth about eleven hunters, and leaves about five times the scrap.
  expect(spoils(bodies.Golem[0]).scrap).toBeLessThan(bodies.Golem[0] / HUNTER_LIFE)
})

test('a big kill leaves a pile scattered where it fell and marked in gold; a guardian hands its own over', () => {
  const g = box()
  const golem = g.spawn('Golem', new V(0, 0, -20))
  g.hit(golem, 1e9, g.p)
  const scrap = g.stock.filter((l) => l.kind === 'Scrap'),
    cells = g.stock.filter((l) => l.kind === 'Cell')
  expect(scrap.length).toBe(5)
  expect(cells.length).toBeGreaterThanOrEqual(1)
  const at = [...scrap, ...cells].map((l) => l.p)
  for (let i = 0; i < at.length; i++)
    for (let j = i + 1; j < at.length; j++) expect(at[i].distanceTo(at[j])).toBeGreaterThan(0.4)
  for (const p of at) expect(new V(p.x, 0, p.z).distanceTo(new V(golem.p.x, 0, golem.p.z))).toBeLessThan(3.5)
  expect(g.rings.some((r) => r.c === 0xffd27a)).toBe(true)
  // A hunter leaves one scrap, a cell now and then and sometimes a drone to hack, as before.
  let pieces = 0
  for (let i = 0; i < 200; i++) {
    const h = box()
    h.hit(h.spawn('Hunter', new V(0, 0, -20)), 1e9, h.p)
    expect(h.stock.filter((l) => l.kind === 'Scrap').length).toBe(1)
    expect(h.rings.some((r) => r.c === 0xffd27a)).toBe(false)
    pieces += h.stock.filter((l) => l.kind === 'Scrap' || l.kind === 'Cell').length
  }
  expect(pieces / 200).toBeLessThan(1.3)
  // A guardian's grows with each area (spoils.ts) and goes straight to the scavenger.
  const b = box()
  const boss = b.guardian!
  boss.alert = true
  boss.guard = Infinity
  b.p.copy(boss.home).x += 10
  const had = [b.scrap, b.cells]
  b.hit(boss, 1e9, b.p)
  expect(b.scrap - had[0]).toBe(cache(b.area).scrap)
  expect(b.cells - had[1]).toBe(cache(b.area).cells)
})

// The scavenger at the near end of a long open room, with nothing in it but what a test puts there.
const run = (g: Run, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) {
    g.immune = 9
    tick(g, idle(0))
  }
}
const open = [
  'Hunter',
  'Crawler',
  'Soldier',
  'Guard',
  'Golem',
  'Nester',
  'Wraith',
  'Swarm',
  'Shrike',
  'Claw',
  'Leech',
  'Jammer',
  'Double',
] as const

test('whatever walks or flies comes for the scavenger from the very edge of where it is drawn', () => {
  for (const kind of open) {
    const g = box(),
      e = g.spawn(kind, new V(0, 0, g.p.z - DRAWN))
    expect(within(e.p, g.p), kind).toBe(true)
    run(g, 1 / 60)
    expect(e.alert, kind).toBe(true)
    run(g, 2)
    expect(distance(e.p, g.p), kind).toBeLessThan(DRAWN - 2)
    // Awake already and met again at the edge, as after a retreat, it does not stand there either.
    e.p.z = g.p.z - DRAWN + 1
    run(g, 2)
    expect(distance(e.p, g.p), kind).toBeLessThan(DRAWN - 3)
  }
})

// Stands still in the open and counts the rounds that hit, without falling.
const stand = (g: Run, seconds: number) => {
  let hits = 0
  for (let i = 0; i < seconds * 60; i++) {
    g.immune = g.hurt = 0
    g.wave = 1e9
    const hp = (g.hp = g.maxHP),
      at = g.p.clone()
    tick(g, idle(0))
    g.p.copy(at)
    g.velocity.set(0, 0, 0)
    if (g.hp < hp) hits++
  }
  return hits
}

test('what is fixed in place hits a scavenger who stands at the edge of where it is drawn, after its warning', () => {
  for (const kind of ['Pipe', 'Harvester', 'Mimic', 'Snapper'] as const) {
    const g = box(),
      e = g.spawn(kind, new V(0, 0, g.p.z - DRAWN))
    // The mimic is a hidden thing until it is walked up to; found out, it fights like the rest.
    if (kind === 'Mimic') {
      e.hidden = false
      e.alert = true
    }
    let warned = 0
    for (let i = 0; i < 600 && !g.projectiles.length; i++) {
      run(g, 1 / 60)
      // From there it is always something to be dodged, never the drill's beam.
      expect(g.hazards.length, kind).toBe(0)
      if (!g.projectiles.length && e.action !== 'none') warned++
    }
    expect(e.alert, kind).toBe(true)
    expect(warned, kind).toBeGreaterThan(30)
    expect(stand(g, 5), kind).toBeGreaterThan(0)

    // Behind a wall, wherever along the way it stands, nothing is even begun.
    for (const off of [5, 40, 74]) {
      const h = box(),
        blind = h.spawn(kind, new V(0, 0, h.p.z - DRAWN + 1))
      h.map.block(0, off - h.p.z, 30, 9, 0.6, 0, 0)
      blind.hidden = false
      blind.alert = true
      run(h, 4)
      expect([kind, off, blind.action, h.projectiles.length]).toEqual([kind, off, 'none', 0])
    }
  }
})

test('every harvester sees and hits a scavenger in the open far out on its own land', () => {
  for (const make of [moor, island]) {
    const g = new Run(make(), 4)
    g.camps = []
    g.stock = []
    for (const r of g.rigs) {
      g.foes = []
      g.projectiles = []
      const e = g.spawn('Harvester', g.map.at(r.x, -r.z))
      // The farthest open place to stand from which nothing is in the way.
      let far = 0
      for (let a = 0; a < 64; a++)
        for (let d = DRAWN - 0.5; d > max(far, 40); d -= 2) {
          const q = new V(r.x + Math.sin(a * 0.098) * d, 0, r.z + Math.cos(a * 0.098) * d)
          q.y = g.map.ground(q.x, q.z)
          if (q.y < -1 || g.map.water(q.x, q.z) > q.y) continue
          const c = q.clone()
          if (g.map.resolve(c, 0.43, 1.9, 0.3) > q.y + 0.3 || distance(c, q) > 0.01) continue
          if (g.map.trace(e.p, new V(q.x, q.y + 1.04, q.z), 0.3) < 0.999) continue
          far = d
          g.p.copy(q)
        }
      const name = `${g.area} ${r.x} ${r.z} from ${far}`
      expect(far, name).toBeGreaterThan(60)
      const hits = stand(g, 8)
      expect(e.alert, name).toBe(true)
      expect(hits, name).toBeGreaterThan(0)
    }
  }
})

test('a harvester works on behind solid cover, and seeing the scavenger wakes nothing that cannot', () => {
  const g = box()
  g.map.block(0, -g.p.z + 5, 30, 9, 0.6, 0, 0)
  const shut = g.spawn('Harvester', new V(0, 0, g.p.z - 15))
  // Not even the gun rouses it round a wall.
  g.recoil = 1
  look(g, shut)
  expect(shut.alert).toBe(false)

  const h = box()
  const e = h.spawn('Harvester', new V(0, 0, h.p.z - 60)),
    mate = h.spawn('Crawler', new V(9, 0, h.p.z - 60))
  h.map.block(9, -h.p.z + 55, 7, 9, 0.6, 0, 0)
  look(h, e, mate)
  expect(e.alert).toBe(true)
  expect(mate.alert).toBe(false)
})

test('a harvester with only its top above cover shoots from its top, and drills only what is near and open', () => {
  const g = box(),
    e = g.spawn('Harvester', new V(0, 0, g.p.z - 24))
  g.map.block(0, -g.p.z + 21, 8, 2.1, 0.6, 0, 0)
  expect(g.map.trace(e.p, g.chest)).toBeLessThan(0.5)
  let beams = 0
  for (let i = 0; i < 480; i++) {
    run(g, 1 / 60)
    beams += g.hazards.length
  }
  expect(e.alert).toBe(true)
  expect(beams).toBe(0)
  expect(stand(g, 5)).toBeGreaterThan(0)

  const near = box()
  near.spawn('Harvester', new V(0, 0, near.p.z - 24))
  let drilled = false
  for (let i = 0; i < 300; i++) {
    run(near, 1 / 60)
    drilled ||= near.hazards.some((z) => z.kind === 'ray')
  }
  expect(drilled).toBe(true)
})

test('the sea monster wakes as soon as it is drawn', () => {
  const g = box(),
    e = g.spawn('Sea', new V(0, 0, g.p.z - DRAWN))
  look(g, e)
  expect(e.alert).toBe(true)
})

test('an enemy whose head shows over low cover sees the scavenger, and one wholly behind it does not', () => {
  for (const [tall, seen] of [
    [1.3, true],
    [4, false],
  ] as const) {
    const g = box()
    g.map.block(0, 57, 6, tall, 0.6, 0, 0)
    const e = g.spawn('Soldier', new V(0, 0, -60))
    expect(g.map.trace(e.p, g.chest)).toBeLessThan(0.976)
    look(g, e)
    expect(e.alert).toBe(seen)
  }
})

test('what has its own way of waking keeps to it in plain sight', () => {
  for (const kind of ['Peat', 'Mimic', 'Dweller', 'Wall', 'Stone', 'Crate', 'Traitor', 'Listener'] as const) {
    const g = box(),
      e = g.spawn(kind, new V(0, 0, g.p.z - 40))
    run(g, 1)
    expect(e.alert, kind).toBe(false)
  }
  // A practice target only hovers, however near.
  const g = box(),
    tame = g.spawn('Hunter', new V(0, 0, g.p.z - 13))
  tame.tame = true
  run(g, 4)
  expect([tame.alert, tame.action, g.projectiles.length]).toEqual([false, 'none', 0])
  // A guardian waits for its ground to be walked on.
  const m = new Run(moor(), 4),
    boss = m.guardian!
  m.p.copy(boss.home).x += GROUND + 3
  look(m, boss)
  expect(boss.alert).toBe(false)
})
