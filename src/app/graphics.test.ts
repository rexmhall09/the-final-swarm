import { expect, test } from 'bun:test'
import { watchGraphics } from './graphics'

function setup(saved?: boolean) {
  const canvas = new EventTarget()
  const calls: string[] = []
  const game = {
    begin: () => calls.push('begin'),
    suspendGraphics: () => {
      calls.push('pause')
      return saved
    },
    resumeGraphics: () => calls.push('redraw'),
  }
  const begin = watchGraphics(canvas, game, {
    interrupted: (ok) => calls.push(ok === undefined ? 'interrupted' : ok ? 'saved' : 'unsaved'),
    ready: () => calls.push('ready'),
    failed: (error) => calls.push(String(error)),
  })
  const lose = () => {
    const event = new Event('webglcontextlost', { cancelable: true })
    canvas.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  }
  const restore = () => canvas.dispatchEvent(new Event('webglcontextrestored'))
  return { begin, calls, game, lose, restore }
}

test('a lost canvas delays the first frame until restoration', () => {
  const { begin, calls, lose, restore } = setup()
  lose()
  begin()
  expect(calls).toEqual(['interrupted'])
  restore()
  expect(calls).toEqual(['interrupted', 'begin', 'ready'])
})

test('a quick loss and restoration before the first paint cannot start a second loop', () => {
  const { begin, calls, lose, restore } = setup()
  lose()
  restore()
  begin()
  expect(calls).toEqual(['interrupted', 'begin', 'ready'])
})

test('each interruption pauses once and redraws before revealing the original game', () => {
  const { begin, calls, lose, restore } = setup()
  begin()
  restore()
  for (let i = 0; i < 2; i++) {
    lose()
    lose()
    restore()
    restore()
  }
  const cycle = ['pause', 'interrupted', 'redraw', 'ready']
  expect(calls).toEqual(['begin', 'ready', ...cycle, ...cycle])
})

test('a failed redraw leaves the retry screen up', () => {
  const { begin, calls, game, lose, restore } = setup()
  begin()
  lose()
  game.resumeGraphics = () => {
    throw new Error('no context')
  }
  restore()
  begin()
  expect(calls).toEqual(['begin', 'ready', 'pause', 'interrupted', 'Error: no context'])
})

test('the interruption reports the latest save result, including a failed write', () => {
  const { begin, calls, lose, restore, game } = setup(true)
  begin()
  lose()
  restore()
  game.suspendGraphics = () => false
  lose()
  expect(calls).toEqual(['begin', 'ready', 'pause', 'saved', 'redraw', 'ready', 'unsaved'])
})
