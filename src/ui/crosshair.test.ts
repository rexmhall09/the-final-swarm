import { expect, test } from 'bun:test'
import { colours, keptCrosshair, nextCrosshair, plainCrosshair, shapes, sizes } from './crosshair'

test('each press takes the next choice and comes back round', () => {
  for (const [part, set] of [
    ['shape', shapes],
    ['colour', colours],
    ['size', sizes],
  ] as const) {
    const n = Object.keys(set).length
    let c = { ...plainCrosshair }
    const seen = new Set<string>()
    for (let i = 0; i < n; i++) seen.add((c = nextCrosshair(c, part))[part])
    expect(seen.size).toBe(n)
    expect(c).toEqual(plainCrosshair)
  }
})

test('what is kept comes back, and nonsense gives the plain crosshair', () => {
  const c = { shape: 'Circle', colour: 'Teal', size: 'Large' }
  expect(keptCrosshair(JSON.stringify(c))).toEqual(c)
  for (const bad of [null, '', 'null', '7', '{"shape":"Skull"}', '{'])
    expect(keptCrosshair(bad)).toEqual(plainCrosshair)
})
