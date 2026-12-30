import { expect, test } from 'bun:test'
import { Landscape } from './map'
import { V, PI } from '../game/math'
import { PhotoLens } from './photoLens'
import { Run } from '../game/session'
import { moor, village } from '../game/surface'
import { island } from '../world/island'
import { halls } from '../world/facility'
import { chamber } from '../world/chamber'
import { ship } from '../world/ship'

function floor() {
  const map = new Landscape(
    3,
    [
      [0, 0, 0, 21],
      [0, 70, 0, 33],
      [0, 126, 0, 24],
    ],
    [0, 98],
  )
  map.room(0, 55, 100, 177)
  return { map: map.finish(), chest: new V(0, 1.04, 0), viewYaw: 0 }
}

test('the photo lens orbits the player without touching their position or aim', () => {
  const subject = floor()
  const lens = new PhotoLens(subject)
  const first = lens.frame(16 / 9)
  expect(first.from.z).toBeGreaterThan(4)
  expect(first.at.y).toBeCloseTo(1.12)
  lens.turn(PI, 0)
  const behind = lens.frame(16 / 9)
  expect(behind.from.z).toBeCloseTo(-first.from.z)
  expect(behind.at).toEqual(first.at)
  expect(lens.frame(0.5).fov).toBeGreaterThan(behind.fov)
  lens.turn(PI, 0)
  expect(lens.frame(16 / 9).from.distanceTo(first.from)).toBeLessThan(1e-6)
  expect(subject.chest.toArray()).toEqual([0, 1.04, 0])
  expect(subject.viewYaw).toBe(0)
})

test('the zoom factor describes the size in the frame, even if the camera meets a wall', () => {
  const subject = floor()
  const lens = new PhotoLens(subject)
  const scale = () => {
    const { from, at, fov } = lens.frame(16 / 9)
    return 1 / (from.distanceTo(at) * Math.tan((fov * PI) / 360))
  }
  const wide = scale()
  lens.magnify(2)
  expect(scale()).toBeCloseTo(wide * 2)
  subject.map.block(0, -2.6, 15, 4, 0.4)
  expect(lens.frame(16 / 9).from.z).toBeLessThan(2.4)
  expect(scale()).toBeCloseTo(wide * 2)
  for (const input of [0, NaN, Infinity, -4]) lens.magnify(input)
  expect(lens.zoom).toBe(2)
  lens.magnify(1000)
  expect(lens.zoom).toBe(3)
  lens.magnify(0.0001)
  expect(lens.zoom).toBe(0.6)
})

test('a first-person player with their back to a corner can still be photographed', () => {
  const subject = floor()
  subject.map.block(0, -0.8, 20, 6, 0.5)
  subject.map.block(0.8, 0, 0.5, 6, 20)
  const lens = new PhotoLens(subject)
  for (const up of [-5, 0, 5]) {
    lens.lift(up)
    lens.turn(0, up)
    for (let i = 0; i < 45; i++) {
      const { from, at } = lens.frame(1.5)
      expect(subject.map.trace(at, from, 0.19)).toBeCloseTo(1)
      expect(from.distanceTo(at)).toBeGreaterThan(1)
      expect(from.y).toBeGreaterThan(0.19)
      lens.turn(0.14, 0)
    }
  }
})

test('photos from every arrival point stay clear of buildings and terrain on portrait and wide screens', () => {
  for (const make of [village, moor, island, halls, chamber, ship]) {
    const g = new Run(make(), 5)
    const before = g.lens.clone(),
      yaw = g.yaw,
      pitch = g.pitch
    const lens = new PhotoLens(g)
    for (let i = 0; i < 36; i++) {
      lens.turn(PI / 18, Math.sin(i) * 0.55)
      lens.magnify(i % 2 ? 0.45 : 2.3)
      for (const aspect of [0.46, 2.1]) {
        const { from, at, fov } = lens.frame(aspect)
        expect(g.map.trace(at, from, 0.18)).toBeCloseTo(1)
        expect(from.y - g.map.ground(from.x, from.z)).toBeGreaterThan(0.18)
        expect(at.distanceTo(from)).toBeGreaterThan(1)
        expect(fov > 10 && fov <= 94).toBe(true)
      }
    }
    expect(g.lens).toEqual(before)
    expect([g.yaw, g.pitch]).toEqual([yaw, pitch])
  }
})
