import { expect, test } from 'bun:test'
import { bots, cost, upgrades } from './catalog'
import { offer } from './offer'

const purse = (over: Partial<Parameters<typeof offer>[1]> = {}) => ({
  u: upgrades.map(() => 0),
  area: 1,
  scrap: 0,
  cells: 0,
  cap: 18,
  ...over,
})

test('a drone is offered in one line: what pressing does and its name', () => {
  const words: Record<string, string> = {
    Build: 'Build',
    Trade: 'Trade',
    Hack: 'Hack',
    Repair: 'Repair',
    Buy: 'Buy',
  }
  for (const kind of Object.keys(words))
    for (let n = 0; n < bots.length; n++) {
      const o = offer({ kind, n }, purse({ scrap: 999, cells: 99 }), 0)
      expect(o.text).toBe(`${words[kind]} ${bots[n]}`)
      expect(o.verb).toBe(words[kind])
      expect(o.short).toBe(false)
      // Nothing to explain when a press would work.
      expect(o.why).toBe('')
    }
})

test('scrap pays to build and trade, cells to hack and repair, and a shortfall says how much more', () => {
  const g = purse({ scrap: 5, cells: 1 })
  const build = offer({ kind: 'Build', n: 0 }, g, 0)
  expect(build.currency).toBe('scrap')
  expect(build.price).toBe(cost('Build', g.u, g.area, 0))
  expect(build.short).toBe(true)
  expect(build.why).toBe(`Need ${build.price - 5} more`)
  expect(offer({ kind: 'Trade', n: 3 }, g, 0).currency).toBe('scrap')
  const hack = offer({ kind: 'Hack', n: 2 }, g, 0)
  expect(hack.currency).toBe('cell')
  expect(hack.have).toBe(1)
  expect(hack.why).toBe(`Need ${hack.price - 1} more`)
  g.cells = hack.price
  expect(offer({ kind: 'Hack', n: 2 }, g, 0).why).toBe('')
  expect(offer({ kind: 'Repair', n: 2 }, g, 0).currency).toBe('cell')
})

test('with every slot flying a drone is still taken, to the hold, and says so; an upgrade never mentions it', () => {
  const g = purse({ scrap: 999, cells: 99 })
  const full = offer({ kind: 'Build', n: 1 }, g, g.cap)
  expect(full.crowded).toBe(true)
  expect(full.short).toBe(false)
  expect(full.why).toBe('Goes to your spares')
  // Short of scrap as well: the shortfall is what is said.
  expect(offer({ kind: 'Build', n: 1 }, purse({ scrap: 0 }), g.cap).why).toMatch(/^Need/)
  for (const kind of ['Tune', 'Slot', 'Upgrade']) {
    const o = offer({ kind, n: 3 }, g, g.cap)
    expect(o.crowded).toBe(false)
    expect(o.why).toBe('')
  }
})

test('an upgrade is named by itself; a free crate costs nothing and needs no counter', () => {
  const g = purse({ cells: 50 })
  const crate = offer({ kind: 'Upgrade', n: 4 }, g, 0)
  expect(crate.text).toBe(upgrades[4])
  expect(crate.verb).toBe('Take')
  expect(crate.free).toBe(true)
  expect(crate.price).toBe(0)
  expect(crate.short).toBe(false)
  expect(crate.currency).toBe('none')
  const stand = offer({ kind: 'Tune', n: 0 }, g, 0)
  expect(stand.text).toBe(upgrades[0])
  expect(stand.currency).toBe('cell')
  const slot = offer({ kind: 'Slot', n: 2 }, purse({ scrap: 500 }), 7)
  expect(slot.text).toBe('Drone slots')
  expect(slot.currency).toBe('scrap')
  // One short line, always.
  for (let n = 0; n < upgrades.length; n++)
    expect(offer({ kind: 'Upgrade', n }, g, 0).text.length).toBeLessThan(30)
})

test('a full Aim assist or Cheaper hacks find gives its neighbour, under the neighbour’s name', () => {
  const g = purse({ cells: 50 })
  const lock = upgrades.indexOf('Aim assist'),
    hacks = upgrades.indexOf('Cheaper hacks')
  expect(offer({ kind: 'Upgrade', n: lock }, g, 0).text).toBe('Aim assist')
  g.u[lock] = 5
  expect(offer({ kind: 'Upgrade', n: lock }, g, 0).text).toBe('Longer range')
  g.u[hacks] = 2
  expect(offer({ kind: 'Upgrade', n: hacks }, g, 0).text).toBe('More power cells')
})
