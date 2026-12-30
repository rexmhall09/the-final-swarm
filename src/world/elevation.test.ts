import { expect, test } from 'bun:test'
import { Landscape } from '../ui/map'
import { V, plus } from '../game/math'
import { aimFoot, hazardLine, hazards, rounds, zone } from '../game/ordnance'
import { Run } from '../game/session'

function testRoom() {
  const m = new Landscape(
    3,
    [
      [0, 0, 0, 12],
      [0, 88, 0, 12],
    ],
    [0, 65],
  )
  m.room(0, 27, 60, 100)
  const g = new Run(m.finish(), 27)
  g.foes = []
  return g
}

test('a warning lands on the surface occupied by the runner, or below a bridge when underneath', () => {
  const g = testRoom()
  g.map.block(0, 0, 4, 0.28, 6, 0.4, 5)
  g.p.y = 5.28
  const onTop = aimFoot(g, g.p)
  expect(onTop.y).toBeCloseTo(5.38)
  expect(aimFoot(g, plus(g.p, 0, 1.5)).y).toBeCloseTo(5.38)
  zone(g, 'blast', onTop, onTop, 2, 4, 0.2, 0.5)
  hazards(g, 0.23)
  expect(g.hp).toBeLessThan(g.maxHP)
  g.p.y = 0
  expect(aimFoot(g, g.p).y).toBeCloseTo(0.1)
})

test('a visible ray and a sweep pass below a high jump but still catch the boots at beam height', () => {
  for (const kind of ['ray', 'sweep'] as const) {
    const g = testRoom()
    g.p.y = 5
    zone(g, kind, new V(0, 1.2, -9), new V(0, 1.2, 9), 0.56, 7, 0, 0.7)
    hazards(g, 1 / 60)
    expect(g.hp).toBe(g.maxHP)
    g.p.y = 1.4
    hazards(g, 1 / 60)
    expect(g.hp).toBeLessThan(g.maxHP)
  }
})

test('clipping a warning beam for the camera never edits its simulated endpoint', () => {
  const g = testRoom()
  const wall = g.map.block(0, 4, 3, 4, 0.45)
  const target = new V(0, 1.2, 11)
  zone(g, 'ray', new V(0, 1.2, -12), target, 0.7, 6, 0, 0.6)
  const h = g.hazards[0]
  const [, end] = hazardLine(h, g.map)
  expect(end.z).toBeLessThan(-3.85)
  expect(h.to.equals(target)).toBe(true)
  hazards(g, 1 / 60)
  expect(g.hp).toBe(g.maxHP)
  wall.top = wall.bottom - 1
  expect(hazardLine(h, g.map)[1].equals(target)).toBe(true)
  hazards(g, 1 / 60)
  expect(g.hp).toBeLessThan(g.maxHP)
})

test('a skimming hit at an angle catches a boot, but a clear miss under it stays a miss', () => {
  function graze(y: number) {
    const g = testRoom()
    g.p.y = 5
    g.projectiles.push({
      p: new V(0, y, -0.35),
      v: new V(0, 51, 42),
      radius: 0.16,
      damage: 7,
      life: 2,
      style: 'heat',
    })
    rounds(g, 1 / 60)
    return g.hp < g.maxHP
  }
  expect(graze(4.74)).toBe(true)
  expect(graze(3.62)).toBe(false)
})
