import { expect, test } from 'bun:test'
import { Pace, STEPS } from './pace'

// Runs a screen for some seconds on a machine whose frame takes `fixed` plus `pixels` at full sharpness.
function run(p: Pace, seconds: number, cost: (scale: number) => number, floor = 1 / 60) {
  let changes = 0
  for (let t = 0; t < seconds; ) {
    const dt = Math.max(floor, cost(p.scale))
    if (p.frame(dt)) changes++
    t += dt
  }
  return changes
}

test('a machine that keeps up is always drawn at full sharpness', () => {
  const p = new Pace()
  expect(run(p, 120, () => 0.009)).toBe(0)
  expect(p.scale).toBe(1)
})

test('a slow machine is drawn with fewer pixels until it runs smoothly, and then left alone', () => {
  const p = new Pace(),
    cost = (s: number) => 0.004 + 0.026 * s * s
  run(p, 20, cost)
  expect(p.scale).toBeLessThan(1)
  expect(cost(p.scale)).toBeLessThan(1 / 46)
  // It may try a sharper picture now and then, but ever more seldom.
  expect(run(p, 600, cost)).toBeLessThan(12)
  expect(cost(STEPS[p.at])).toBeLessThan(1 / 40)
})

test('where fewer pixels do not help, the picture stays sharp', () => {
  for (const cost of [() => 1 / 30, () => 0.05]) {
    const p = new Pace()
    run(p, 60, cost)
    expect(p.scale).toBe(1)
    expect(run(p, 200, cost)).toBe(0)
  }
})

test('once a heavy stretch is over the picture sharpens again', () => {
  const p = new Pace()
  run(p, 30, (s) => 0.03 * s * s)
  expect(p.scale).toBeLessThan(1)
  run(p, 200, () => 0.006)
  expect(p.scale).toBe(1)
})

test('a hitch now and then is not slow drawing', () => {
  const p = new Pace()
  for (let i = 0; i < 3000; i++) expect(p.frame(i % 40 ? 1 / 60 : 0.3)).toBe(false)
})

test('a tab left for a while does not count as slow', () => {
  const p = new Pace()
  for (let i = 0; i < 2000; i++) expect(p.frame(i % 5 ? 1 / 60 : 3)).toBe(false)
})

test('a screen that shows frames at its own beat does not hide that fewer pixels help', () => {
  // 31 ms of work shows at 30 a second, and still does at 26 ms: it takes two steps to reach the next beat.
  const p = new Pace(),
    cost = (s: number) => Math.ceil((0.002 + 0.028 * s * s) * 60) / 60
  run(p, 30, cost)
  expect(cost(p.scale)).toBeCloseTo(1 / 60)
})

test('one slow spell that was not the drawing’s doing does not stop it adjusting for good', () => {
  const p = new Pace(),
    // As a 60 Hz screen shows them: each frame at the next beat after the script and the picture are both done.
    beat = (x: number) => Math.ceil(x * 60 - 1e-9) / 60,
    screen = (script: number, picture: number) => (s: number) => beat(Math.max(script, picture * s * s))
  run(p, 60, screen(0.008, 0.02))
  run(p, 30, screen(0.03, 0.02))
  run(p, 600, screen(0.008, 0.008))
  expect(p.scale).toBe(1)
  // A heavier place further on, where fewer pixels are what it takes.
  const heavy = screen(0.008, 0.025)
  run(p, 60, heavy)
  expect(heavy(p.scale)).toBeLessThan(1 / 57)
})
