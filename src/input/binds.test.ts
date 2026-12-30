import { expect, test } from 'bun:test'
import { actionOf, actions, allowed, bind, codeOf, every, keptSetup, keyFor, plainSetup, spell } from './binds'

const used = (s = plainSetup()) => every.flatMap((a) => s.keys[a].filter(Boolean))

test('every action starts with a key of its own', () => {
  const s = plainSetup()
  for (const a of every) expect(s.keys[a][0]).toBeTruthy()
  expect(new Set(used()).size).toBe(used().length)
  for (const c of used()) expect(allowed(c!)).toBe(true)
})
test('giving a key to one action takes it from the other, and the first setup is left alone', () => {
  const s = plainSetup(),
    t = bind(s, 'dash', 0, 'KeyE')
  expect(actionOf(t, 'KeyE')).toBe('dash')
  expect(t.keys.use[0]).toBeUndefined()
  expect(actionOf(t, 'KeyQ')).toBeUndefined()
  expect(actionOf(s, 'KeyE')).toBe('use')
  expect(new Set(used(t)).size).toBe(used(t).length)
  // Emptied, and mouse buttons too.
  expect(actionOf(bind(s, 'heavy', 0), 'Mouse2')).toBeUndefined()
  expect(actionOf(bind(s, 'jump', 1, 'Mouse4'), 'Mouse4')).toBe('jump')
})
test('Escape and the keys the system owns cannot be given away', () => {
  const s = plainSetup()
  for (const c of ['Escape', 'MetaLeft', 'ControlLeft', 'AltRight', 'F5', 'CapsLock', '<b>', '']) {
    if (c) expect(allowed(c)).toBe(false)
    if (c) expect(bind(s, 'jump', 0, c)).toBe(s)
  }
  expect(codeOf('ShiftRight')).toBe(codeOf('ShiftLeft'))
})
test('what was kept comes back, and anything else is as it comes', () => {
  let s = bind(plainSetup(), 'use', 0, 'KeyR')
  s = { ...s, aim: 1.4, flip: true, lefty: true }
  expect(keptSetup(JSON.stringify(s))).toEqual(s)
  for (const bad of [null, '', 'null', '[]', '{', '{"aim":99,"keys":{"use":["<script>","Escape"]}}', '{"keys":3}']) {
    const k = keptSetup(bad)
    expect(k.aim).toBe(1)
    expect(actionOf(k, 'KeyW')).toBe('forward')
    expect(used(k).every((c) => allowed(c!))).toBe(true)
  }
})
test('prompts name the key that does it now', () => {
  const s = bind(plainSetup(), 'dash', 0, 'ArrowUp')
  expect(spell((a) => keyFor(s, a), '{dash} dashes, {heavy} is heavy, {nothing}')).toBe(
    '↑ dashes, Right button is heavy, {nothing}',
  )
  expect(keyFor(bind(s, 'dash', 0), 'dash')).toBe('?')
  expect(Object.keys(actions)).toEqual(every)
})
