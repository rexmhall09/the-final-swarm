import { expect, test } from 'bun:test'
import { every } from './binds'
import { makeOf, padKey, pads, SMART, START, stick, turn } from './pad'

test('no button of a controller does two things, and all that play needs has one', () => {
  const used = [...Object.values(pads).flat(), SMART, START]
  expect(new Set(used).size).toBe(used.length)
  const without = every.filter((a) => !padKey('xbox', a))
  // Only what the menus also offer, and looking round without aiming, which the right stick makes needless.
  expect(without.sort()).toEqual(['hide', 'look', 'orbit'])
})

test('buttons go by the names printed on them', () => {
  expect(makeOf('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')).toBe('sony')
  expect(makeOf('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)')).toBe('nintendo')
  expect(makeOf('Xbox 360 Controller (XInput STANDARD GAMEPAD)')).toBe('xbox')
  expect([padKey('xbox', 'use'), padKey('sony', 'use'), padKey('nintendo', 'use')]).toEqual(['X', '□', 'Y'])
  expect(padKey('sony', 'forward')).toBe('Left stick')
})

test('a stick has slack in the middle, reaches full before its rim, and aims finely near the middle', () => {
  expect(stick(0.1, 0.1)).toEqual({ x: 0, y: 0 })
  expect(stick(0.96, 0).x).toBe(1)
  // A corner is no faster than straight on.
  const c = stick(1, 1)
  expect(Math.hypot(c.x, c.y)).toBeCloseTo(1)
  expect(turn(0.5, 0)[0]).toBeLessThan(0.5 * turn(1, 0)[0])
  expect(turn(0, 0)).toEqual([0, 0])
})
