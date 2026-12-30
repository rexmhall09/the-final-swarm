import { Area } from '../game/ids'
import { expect, test } from 'bun:test'
import { Scene, Vector3 } from 'three'
import { skylight } from './cave'
import { island } from './island'
import { Lighting } from '../render/light'
import { HOLD } from './places'
import { moor } from '../game/surface'
import { breeze, Footfalls, lightning, sheltered, weather } from './weather'

test('the sky over each place outdoors changes without a jump, and always lets the way be seen', () => {
  for (let area = 0; area < Area.Halls; area++) {
    let last = weather(area, 0)!
    const seen = new Set<string>()
    for (let i = 1; i <= 500; i++) {
      const w = weather(area, i / 500)!
      for (const k of ['air', 'high', 'fill', 'key'] as const)
        w[k].forEach((v, j) => {
          expect(v).toBeWithin(0, 1.0001)
          expect(Math.abs(v - last[k][j])).toBeLessThan(0.02)
        })
      expect(w.density).toBeWithin(0.012, 0.0215)
      expect(w.rain).toBeWithin(0, 1.0001)
      if (i % 100 === 0) seen.add(w.air.map((v) => v.toFixed(1)).join())
      last = w
    }
    expect(seen.size).toBeGreaterThan(1)
  }
  expect(weather(3, 0.5)).toBeUndefined()
})

test('lightning is seldom and soft, and only comes in a storm', () => {
  let flashes = 0,
    was = 0
  for (let t = 0; t < 600; t += 1 / 60) {
    expect(lightning(t, 0)).toBe(0)
    const b = lightning(t, 1)
    expect(b).toBeWithin(0, 1.0001)
    if (b > 0 && !was) flashes++
    was = b
  }
  // At most one double beat in each stretch of eight and a half seconds.
  expect(flashes).toBeLessThan(160)
  expect(flashes).toBeGreaterThan(30)
})

test('water and bare earth follow the same rain, and returning indoors leaves the outside storm behind', () => {
  const light = new Lighting(new Scene(), false)
  for (const [area, along] of [
    [1, 0.86],
    [2, 0.15],
    [0, 0],
    [1, 0.9],
  ]) {
    const w = weather(area, along)!
    light.grade(area)
    light.sky(w, 0.6)
    for (const surface of [light.lake, light.sea, light.field]) expect(surface.uniforms.rain.value).toBe(w.rain)
  }
  light.grade(3)
  expect(light.params.rain.value).toBe(0)
})

test('the broken roof of the carrier lets rain through the opening and keeps the rest of the hold dry', () => {
  const m = island(),
    ship = m.props.find((p) => p.kind === 'hold')!
  const under = (z: number, h: number) =>
    sheltered(m, ship.p.x - z * Math.sin(ship.yaw), ship.p.y + h, ship.p.z + z * Math.cos(ship.yaw))
  const opening = (HOLD.hole[0] + HOLD.hole[1]) / 2
  expect(under(opening, 1)).toBe(false)
  expect(under(0, 1)).toBe(true)
  expect(under(0, ship.h + 0.01)).toBe(false)
  expect(under(opening, HOLD.floor - 0.02)).toBe(true)
})

test('rain reaches the moor and the light shaft in the cave, but stops at the roof of the tomb and the bog surface', () => {
  const m = moor(),
    hole = skylight(m)!
  expect(sheltered(m, m.start.x, m.start.y + 0.01, m.start.z)).toBe(false)
  expect(sheltered(m, hole.x, m.ground(hole.x, hole.z) + 0.5, hole.z)).toBe(false)
  for (const kind of ['tomb', 'cave']) {
    const { x, y, z } = m.props.find((p) => p.kind === kind)!.p
    expect(sheltered(m, x, y + 1, z)).toBe(true)
    expect(sheltered(m, x, y + 20, z)).toBe(false)
  }
  const [x, s, , , level] = m.pools[0]
  expect(sheltered(m, x, level - 0.05, -s)).toBe(true)
  expect(sheltered(m, x, level + 0.05, -s)).toBe(false)
})

test('each boot disturbs the water at contact once, then the ring stays where it started through a pause', () => {
  const falls = new Footfalls()
  const boots = [new Vector3(-0.12, 1, 1), new Vector3(0.12, 1, 1)]
  const g = { stride: 0, grounded: true, climbing: false, landing: 0 }
  falls.mark(g, boots, 0, true)
  expect(falls.rings.every((r) => r.w === 0)).toBe(true)
  g.stride = Math.PI
  falls.mark(g, boots, 1, false)
  expect(falls.rings[0].w).toBe(0)
  expect(falls.rings[1].toArray()).toEqual([0.12, 1, 1, 1])
  boots[1].z -= 0.8
  falls.mark(g, boots, 1, false)
  falls.mark(g, boots, 1.1, false)
  expect(falls.rings[1].toArray()).toEqual([0.12, 1, 1, 1])
  g.stride *= 2
  falls.mark(g, boots, 1.2, false)
  expect(falls.rings[0].toArray()).toEqual([-0.12, 1, 1.2, 1])
  g.grounded = false
  falls.mark(g, boots, 2, false)
  g.landing = 0.9
  g.grounded = true
  falls.mark(g, boots, 2.4, false)
  expect(falls.rings.every((r) => r.z === 2.4 && r.w > 1)).toBe(true)
  falls.mark(g, boots, 2.55, true)
  expect(falls.rings.every((r) => r.w === 0)).toBe(true)
})

test('the wind follows the weather outdoors, drops in shelter and never enters the sealed halls', () => {
  const m = moor(),
    fair = weather(1, 0.45)!,
    wild = weather(1, 1)!,
    out = m.at(0, 330),
    tomb = m.props.find((p) => p.kind === 'tomb')!.p,
    hut = m.props.find((p) => p.kind === 'lookout')!
  expect(breeze(m, out, undefined)).toBe(0)
  expect(breeze(m, out, fair)).toBeCloseTo(1, 1)
  expect(breeze(m, out, wild)).toBeCloseTo(2.9, 1)
  // with motion turned off in the settings a storm blows no harder than a fair day
  expect(breeze(m, out, wild, 0)).toBe(1)
  expect(breeze(m, tomb, wild)).toBeLessThan(0.2)
  // a lookout has a roof and no walls: less wind, not none
  const deck = hut.p.clone()
  deck.y += hut.h
  expect(breeze(m, deck, wild)).toBeWithin(1, 2)
})

test('lights that stand together count as the brightest of them, and ones apart all count', () => {
  const light = new Lighting(new Scene(), false)
  const eye = new Vector3(0, 2, 6)
  const total = () =>
    light.params.lampAt.value.reduce((n, at, i) => n + (at.w ? light.params.lampTint.value[i].r : 0), 0)
  light.lamp(new Vector3(0, 0, 0), 0xffffff, 6, 1)
  light.settle(eye)
  const one = total()
  expect(one).toBeGreaterThan(0)
  // What a heavy shot offers where it lands: three beams, a ring and its sparks.
  for (let i = 0; i < 5; i++) light.lamp(new Vector3(0.06 * i, 0, 0), 0xffffff, 6, 1)
  light.settle(eye)
  expect(total()).toBeCloseTo(one, 5)
  for (let i = 0; i < 5; i++) light.lamp(new Vector3(4 * i, 0, 0), 0xffffff, 6, 1)
  light.settle(eye)
  expect(total()).toBeCloseTo(5 * one, 5)
})
