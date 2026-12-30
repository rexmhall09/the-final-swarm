import { Area } from '../game/ids'
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { shopDue } from '../app/flow'
import { crossings, rewards, take, visit } from '../game/market'
import { seeded } from '../game/math'
import { idle, Run } from '../game/session'
import { ARM, brief, Gate } from './shop'
import { upgrades } from '../game/catalog'
import { stackText } from '../game/stacks'
import { moor, village } from '../game/surface'
import { tick } from '../game/tick'

const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8')
const main = read('../app/main.ts')
const css = read('./shop.css')
const shopSource = read('./shop.ts')

// Walks the run through its open gate and steps it until the veil is drawn, as the frame loop would.
function cross(g: Run) {
  g.clear = true
  g.door = 1
  g.crossing = 0.001
  for (let i = 0; i < 120 && !g.transition; i++) tick(g, idle(g.yaw))
  return g.transition
}

test('leaving the village opens the shop once, before the moor; the run waits while it is open', () => {
  const g = new Run(village(), 21)
  const seen = new Set<number>()
  expect(shopDue('play', g, seen)).toBe(false)
  expect(cross(g)).toBe(true)
  expect(g.area).toBe(0)
  expect(shopDue('play', g, seen)).toBe(true)
  // Only from play: not over a pause, a death or the shop itself.
  for (const mode of ['pause', 'death', 'end', 'shop'] as const) expect(shopDue(mode, g, seen)).toBe(false)
  seen.add(g.area)
  expect(shopDue('play', g, seen)).toBe(false)

  // Shopping: the frame loop steps nothing, so time, the timer and every fight stand still.
  const t = g.t,
    hp = g.hp
  g.cells = 0
  const v = visit(g, seeded(3))
  const drone = v.choice[0]
  expect(take(g, v, drone)).toBeTruthy()
  expect(g.t).toBe(t)
  expect(g.hp).toBe(hp)
  // Leaving the village paid what it pays, and the drone was free.
  expect(g.scrap).toBe(30 + rewards[0][0])
  expect(g.cells).toBe(rewards[0][1])

  // Continue builds the moor; the drone taken comes along, next to the scavenger.
  g.enter(moor())
  expect(g.area).toBe(1)
  expect(g.transition).toBe(false)
  expect(g.crossing).toBe(0)
  expect(g.fleet.length).toBe(1)
  expect(g.fleet[0].type).toBe(drone)
  expect(g.fleet[0].p.distanceTo(g.p)).toBeLessThan(3)
  expect(shopDue('play', g, seen)).toBe(false)
})

test('every crossing up to the mothership has its shop, and the ship’s end has none', () => {
  const seen = new Set<number>()
  const g = new Run(village(), 4)
  for (let area = 0; area <= Area.Ship; area++) {
    g.area = area
    g.transition = true
    expect(shopDue('play', g, seen)).toBe(area < crossings)
    seen.add(area)
    expect(shopDue('play', g, seen)).toBe(false)
  }
  g.transition = false
  g.area = Area.Village
  expect(shopDue('play', g, new Set())).toBe(false)
})

test('the gate: nothing before it is armed, no key repeat, and no key held from before it opened', () => {
  const k = new Gate()
  k.open(1000)
  expect(k.armed(1000 + ARM - 1)).toBe(false)
  expect(k.press('Enter', false, 1000 + ARM - 1)).toBe(false)
  expect(k.armed(1000 + ARM)).toBe(true)
  // Enter held through the crossing only ever repeats: it never buys or leaves.
  expect(k.press('Enter', true, 5000)).toBe(false)
  // Space held from the fight is let go in the shop: that release presses nothing.
  expect(k.lift('Space')).toBe(false)
  // Space pressed while still arming: its release presses nothing either.
  k.open(10000)
  expect(k.press('Space', false, 10100)).toBe(false)
  expect(k.lift('Space')).toBe(false)
  // A fresh press once armed acts, on the way down and (for Space) on the way up, once.
  expect(k.press('Space', false, 10000 + ARM)).toBe(true)
  expect(k.lift('Space')).toBe(true)
  expect(k.lift('Space')).toBe(false)
  // Opening again forgets presses from the last visit.
  expect(k.press('Enter', false, 20000)).toBe(true)
  k.open(30000)
  expect(k.lift('Enter')).toBe(false)
})

test('the frame loop opens the shop at the crossing and stops the controls first; Continue picks them up again', () => {
  const open = main.slice(main.indexOf('function browse('), main.indexOf('function leave()'))
  expect(open.indexOf('controls.stop()')).toBeGreaterThan(-1)
  expect(open.indexOf('controls.stop()')).toBeLessThan(open.indexOf("show('shop')"))
  const leave = main.slice(main.indexOf('function leave()'), main.indexOf('function fresh()'))
  expect(leave).toContain("if (mode !== 'shop') return")
  // The next place is entered before the controls begin, inside the press, so the pointer lock is asked for then.
  expect(leave.indexOf('g.enter(')).toBeLessThan(leave.indexOf('controls.begin(g)'))
  expect(leave.indexOf('controls.begin(g)')).toBeLessThan(leave.indexOf("show('play')"))
  // The shop is checked before the next place is built, in the same step loop.
  const loop = main.slice(main.indexOf('function frame('))
  expect(loop.indexOf('shopDue(mode, g, shop.visited)')).toBeLessThan(loop.indexOf('if (g.transition)'))
  // Nothing is drawn behind the shop's veil, and a new run forgets the crossings shopped at.
  expect(main).toContain("if (mode !== 'shop' && !title) view.render(g, dt)")
  // The camera can orbit in pause. Resizing and composing a photo both redraw at zero elapsed time.
  const pause = loop.slice(loop.indexOf("if (mode === 'pause' || mode === 'bay')"), loop.indexOf('if (pace &&'))
  expect(pause).toContain('sound(dt)')
  expect(pause).toMatch(
    /if \(photo\.active\) photo\.frame\(dt, controls\.cameraStick\)\s+else if \(redraw\) view\.render\(g, 0\)/,
  )
  expect(pause).toMatch(/redraw = false\s+return/)
  expect(pause).not.toMatch(/tick\(|view\.render\(g, dt\)/)
  expect(read('./photo.ts')).toContain('view.render(g, 0)')
  expect(main.slice(main.indexOf('function fresh()'))).toContain('shop.reset()')
  // The one button never acts while the shop is open.
  expect(main).toMatch(/mode === 'loading' \|\| mode === 'play' \|\| mode === 'shop' \|\| mode === 'bay'\) return/)
  // Continue is pressed once.
  expect(shopSource).toMatch(/this\.leaving = true\s+this\.leave\.disabled = true\s+this\.onLeave\(\)/)
})

test('the shop fits a phone either way up, scrolls only itself, and shows the keyboard focus', () => {
  expect(css).toMatch(/@media \(max-width: 620px\)/)
  expect(css).toMatch(/@media \(orientation: landscape\) and \(max-height: 500px\)/)
  // The game stops the page from panning; the sheet alone may scroll under a finger.
  expect(css).toMatch(/\.shop-sheet,\s*\.shop-sheet \* \{\s*touch-action: pan-y;/)
  expect(css).toMatch(/\.shop-sheet \{[^}]*overflow-y: auto/)
  for (const s of ['pick', 'tune', 'swap']) expect(css).toMatch(new RegExp(`\\.${s}:focus-visible`))
  expect(css).toMatch(/\.leave:focus-visible/)
  expect(css).toMatch(/prefers-reduced-motion/)
  // Selectors a scripted playthrough uses to take, buy, trade and leave.
  for (const s of ['class="pick"', 'data-pick=', 'class="tune"', 'data-tune=', 'data-way=', 'class="leave"'])
    expect(shopSource).toContain(s)
  expect(shopSource).toContain('el.dataset.state = s')
  // Nothing small to read: no hint line, no picks, no giving back.
  for (const s of ['shop-hint', 'picks left', 'Return', 'giveBack']) expect(shopSource).not.toContain(s)
})

test('an upgrade says what it is worth once, in a few words', () => {
  expect(brief('Fire rate 0% → +18%', 'Faster fire')).toBe('+18% fire rate')
  expect(brief('Damage 0% → +32%', 'Drone damage')).toBe('+32%')
  expect(brief('Slots 6 → 7', 'Drone slot')).toBe('6 → 7')
  expect(brief('Air jumps 0 → 1', 'Double jump')).toBe('')
  for (let n = 0; n < upgrades.length; n++)
    for (const s of [0, 1, 4]) expect(brief(stackText(n, s), upgrades[n])).not.toMatch(/undefined|NaN/)
})
