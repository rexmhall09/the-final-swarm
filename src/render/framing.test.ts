import { expect, test } from 'bun:test'
import { lens, shoulder } from './framing'
import { clamp, max, PI } from '../game/math'

// The shoulder as it was before the nearest zoom was looked at: the same share of the picture whatever the reach.
function before(aspect: number, reach: number) {
  const d = max(reach, 3.4)
  const half = d * Math.tan((lens(aspect) * PI) / 360) * aspect
  return clamp(0.8 * half - 0.7, 0.6, 1.44)
}
// What session.ts does with it: the camera sits `side` metres right of the scavenger's middle and `reach` behind.
const side = (aspect: number, reach: number) => shoulder(aspect, reach) * clamp(reach / 3.4)
// The scavenger's far left edge (the arm and the scarf) is 0.43 m from the middle, measured on the rendered
// model at the nearest zoom; where it falls across the picture, as a share of the half-width (-1 is the edge).
const LEFT = 0.43
const arm = (aspect: number, reach: number, s = side(aspect, reach)) =>
  -(s + LEFT) / (reach * Math.tan((lens(aspect) * PI) / 360) * aspect)

const screens: [string, number, number][] = [
  ['small phone portrait', 320, 568],
  ['Android portrait', 360, 800],
  ['iPhone portrait', 390, 844],
  ['wide Android portrait', 412, 915],
  ['tablet portrait', 768, 1024],
  ['phone landscape', 844, 390],
  ['desktop', 1440, 900],
  ['wide desktop', 2560, 1080],
]

test('the nearest zoom keeps the left arm inside the picture on a compact phone', () => {
  // The closest third person is 1.3 m behind; wheel and pinch stop there and go to first person.
  const aspect = 320 / 568
  expect(arm(aspect, 1.3, shoulder(aspect, 3.4) * clamp(1.3 / 3.4))).toBeLessThan(-1) // it clipped before
  expect(arm(aspect, 1.3)).toBeGreaterThan(-0.98)
  expect(arm(aspect, 1.3)).toBeLessThan(-0.8)
  // The crosshair is the middle of the picture whatever the shoulder: the camera looks along the aim.
  expect(side(aspect, 1.3)).toBeGreaterThanOrEqual(0)
})

test('every other view keeps the shoulder it had', () => {
  for (const [name, w, h] of screens) {
    const aspect = w / h
    // Usual and far zooms, and first person, never change.
    for (const reach of [0, 3.4, 4, 5.07, 6.5, 9])
      expect(shoulder(aspect, reach), `${name} ${reach}`).toBe(before(aspect, reach))
    // Closer in it changes only where the arm would have left the picture, and then only to bring it back in.
    for (let reach = 1.3; reach < 3.4; reach += 0.05) {
      const old = before(aspect, reach),
        now = shoulder(aspect, reach)
      expect(now, `${name} ${reach}`).toBeLessThanOrEqual(old)
      if (arm(aspect, reach, old * clamp(reach / 3.4)) >= -0.97) expect(now, `${name} ${reach}`).toBe(old)
      else if (now > 0) expect(arm(aspect, reach)).toBeGreaterThanOrEqual(-0.97 - 1e-9)
      // On the very narrowest pictures the arm is wider than the room even with the camera on the scavenger's line.
      else expect(arm(aspect, reach)).toBeGreaterThan(-1.05)
    }
  }
})

test('zooming in or out moves the camera smoothly', () => {
  for (const [name, w, h] of screens) {
    const aspect = w / h
    let last = side(aspect, 1.3)
    for (let reach = 1.35; reach <= 9; reach += 0.05) {
      const now = side(aspect, reach)
      // Never a jump: a tenth of a metre of shoulder for a twentieth of a metre of zoom at most.
      expect(Math.abs(now - last), `${name} ${reach}`).toBeLessThan(0.1)
      last = now
    }
  }
})

test('the normal views keep the whole body in the picture as before', () => {
  for (const [name, w, h] of screens) {
    const aspect = w / h
    expect(arm(aspect, 5.07), name).toBeGreaterThan(-0.85)
  }
})
