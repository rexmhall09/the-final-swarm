import { Bot, Up } from './ids'
import { expect, test } from 'bun:test'
import {
  bots,
  exclusive,
  exclusives,
  family,
  guardianDrone,
  kinds,
  rarity,
  relic,
  relics,
  SLOTS,
  standing,
} from './catalog'
import {
  balance,
  card,
  drawn,
  equip,
  keptLook,
  LOOKS,
  MEND,
  mend,
  nextLook,
  ranked,
  stow,
  stowAll,
  swap,
} from './loadout'
import { bubble } from './levels'
import { V } from './math'
import { fleet } from './scavenger'
import { type Drone, Run } from './session'
import { moor } from './surface'

const fresh = () => new Run(moor(), 7)
// Drone types that are neither a guardian's nor the shop's.
const plain = bots.map((_, n) => n).filter((n) => !relic(n))

test('a run starts with a few slots and each More drone slots stack adds one', () => {
  const g = fresh()
  expect(g.cap).toBe(SLOTS)
  expect(SLOTS).toBe(3)
  g.u[Up.MoreDroneSlots] = 2
  expect(g.cap).toBe(SLOTS + 2)
})

test('a drone found with every slot flying goes to the hold, and counts only once it flies', () => {
  const g = fresh()
  for (const n of plain.slice(0, SLOTS)) g.companion(n, g.p)
  expect(g.aloft).toBe(SLOTS)
  const extra = g.companion(plain[SLOTS], g.p)
  expect(g.fleet).not.toContain(extra)
  expect(g.hold).toContain(extra)
  expect(g.counts[extra.type]).toBe(0)
  // Still the run's own: the shop and the depots see it.
  expect(g.owned()[extra.type]).toBe(1)
})

test('stowing frees a slot for a drone from the hold, and the effects follow who flies', () => {
  const g = fresh()
  for (const n of plain.slice(0, SLOTS + 1)) g.companion(n, g.p)
  const [first] = g.fleet
  const waiting = g.hold[0]
  // Full: nothing comes out of the hold.
  expect(equip(g, waiting)).toBe(false)
  expect(stow(g, first)).toBe(true)
  expect(g.counts[first.type]).toBe(0)
  expect(g.hold).toContain(first)
  expect(equip(g, waiting)).toBe(true)
  expect(g.counts[waiting.type]).toBe(1)
  expect(g.fleet).toContain(waiting)
  expect(g.aloft).toBe(SLOTS)
  // It joins at the scavenger, not where it was last seen.
  expect(waiting.p.distanceTo(g.p)).toBeLessThan(3)
  // Only what is in the right place moves.
  expect(stow(g, first)).toBe(false)
  expect(equip(g, waiting)).toBe(false)
})

test('a downed drone cannot be stowed', () => {
  const g = fresh()
  const d = g.companion(plain[0], g.p)
  d.hp = 0
  expect(stow(g, d)).toBe(false)
  expect(g.fleet).toContain(d)
})

test("a guardian's drone brings its own slot, flying or stowed; the shop's does not", () => {
  const g = fresh()
  for (const n of plain.slice(0, SLOTS)) g.companion(n, g.p)
  const kept = relics[1]
  const d = g.companion(kept, g.p)
  // It flies even with every plain slot taken.
  expect(g.fleet).toContain(d)
  expect(g.cap).toBe(SLOTS + 1)
  // Stowed, its slot stays: there is still room for it to come back.
  expect(stow(g, d)).toBe(true)
  expect(g.cap).toBe(SLOTS + 1)
  expect(equip(g, d)).toBe(true)
  const bought = g.companion(exclusives[0], g.p)
  expect(g.hold).toContain(bought)
  expect(g.cap).toBe(SLOTS + 1)
})

test('a drone from the hold takes the very slot of the one it is swapped for', () => {
  const g = fresh()
  for (const n of plain.slice(0, SLOTS + 1)) g.companion(n, g.p)
  const [a, b, c] = g.fleet,
    d = g.hold[0]
  expect(swap(g, b, d)).toBe(true)
  expect(g.fleet).toEqual([a, d, c])
  expect(g.hold).toEqual([b])
  expect(g.counts[b.type]).toBe(0)
  expect(g.counts[d.type]).toBe(1)
  // Only a flying drone for a stowed one.
  expect(swap(g, b, a)).toBe(false)
  expect(g.fleet).toEqual([a, d, c])
})

test('stowed drones mend in the hold, and no further than full', () => {
  const g = fresh()
  for (const n of plain.slice(0, SLOTS + 1)) g.companion(n, g.p)
  const d = g.hold[0]
  d.hp = 10
  mend(g, 1)
  expect(d.hp).toBeCloseTo(10 + MEND)
  mend(g, 1000)
  expect(d.hp).toBe(g.botHealth)
})

test('every drone belongs to one family, and the loadout says how it leans', () => {
  expect(kinds.length).toBe(bots.length)
  const g = fresh()
  for (const n of plain.slice(0, SLOTS)) g.companion(n, g.p)
  const lean = balance(g.fleet)
  expect(Object.values(lean).reduce((a, b) => a + b, 0)).toBe(SLOTS)
  for (const d of g.fleet) {
    expect(lean[family(d.type)]).toBeGreaterThan(0)
    expect(card(d).name).toBe(bots[d.type])
  }
})

test('the drones can be see-through, solid or hidden, see-through first and in that order', () => {
  expect(LOOKS).toEqual(['sheer', 'solid', 'hidden'])
  expect(nextLook('sheer')).toBe('solid')
  expect(nextLook('solid')).toBe('hidden')
  expect(nextLook('hidden')).toBe('sheer')
  // A choice is remembered between visits; anything else is see-through.
  expect(keptLook('hidden')).toBe('hidden')
  expect(keptLook('solid')).toBe('solid')
  expect(keptLook(null)).toBe('sheer')
  expect(keptLook('glass')).toBe('sheer')
})

test('hidden drones are not drawn, except a Lift drone carrying the scavenger', () => {
  const free = { holding: false },
    lifting = { holding: true }
  for (const look of ['sheer', 'solid'] as const) {
    expect(drawn(look, free, 0)).toBe(true)
    expect(drawn(look, lifting, 1)).toBe(true)
  }
  expect(drawn('hidden', free, 0)).toBe(false)
  expect(drawn('hidden', lifting, 0)).toBe(false)
  expect(drawn('hidden', lifting, 1)).toBe(true)
})

test('take out all stows every drone in order, and they can go straight back', () => {
  const g = fresh()
  for (const n of [0, 3, 5]) g.companion(n, g.p)
  const was = [...g.fleet]
  expect(stowAll(g)).toBe(3)
  expect(g.fleet.length).toBe(0)
  expect(g.hold).toEqual(was)
  expect(g.counts.every((n) => !n)).toBe(true)
  for (const d of was) expect(equip(g, d)).toBe(true)
  expect(g.fleet).toEqual(was)
})

test('every drone has a rarity that follows where it comes from, and the hold lists the rarest first', () => {
  for (const n of bots.keys()) {
    const r = rarity(n)
    expect(r === 'legendary').toBe(guardianDrone(n))
    expect(r === 'rare').toBe(exclusive(n) || n === Bot.Retriever)
  }
  expect(standing(bots.indexOf('Healer'))).toBe('Common healing')
  const hold = [0, 27, 1, 21, 3].map((type) => ({ type }) as Drone)
  expect(ranked(hold).map((d) => rarity(d.type))).toEqual(['legendary', 'rare', 'uncommon', 'common', 'common'])
  expect(hold[0].type).toBe(0)
})

test('a Salvage team’s extra scrap comes with what its drones bring in, too', () => {
  const fetched = (n: number) => {
    const g = new Run(moor(), 7)
    g.p.copy(g.map.along(60))
    g.camps = []
    g.foes = []
    g.stock = []
    g.scrap = 0
    for (let i = 0; i < n; i++) g.companion(Bot.Salvage, g.chest)
    g.drop(g.p.clone().add(new V(7, 0, 0)), 'Scrap')
    for (let i = 0; i < 240 && g.stock.length; i++) {
      for (const l of g.stock) l.age += 1 / 60
      fleet(g, 1 / 60)
    }
    return g.scrap
  }
  expect([fetched(1), fetched(3)]).toEqual([1, 2])
})

test('a bubble goes with the Shields that held it, but for what a Warden may have added', () => {
  const filled = (...others: number[]) => {
    const g = new Run(moor(), 7)
    g.u[Up.MoreDroneSlots] = 9
    const shields = [1, 2, 3].map(() => g.companion(Bot.Shield, g.chest))
    for (const n of others) g.companion(n, g.chest)
    g.shield = bubble(g)
    return { g, shields }
  }
  const { g, shields } = filled()
  expect(g.shield).toBe(84)
  stow(g, shields[0])
  expect(g.shield).toBe(56)
  stow(g, shields[1])
  stow(g, shields[2])
  expect(g.shield).toBe(0)
  const w = filled(Bot.Warden)
  stowAll(w.g)
  // The Warden went last: what it might have added was still there as the Shields went.
  expect(w.g.shield).toBe(40)
})
