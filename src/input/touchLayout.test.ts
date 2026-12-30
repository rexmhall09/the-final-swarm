import { expect, test } from 'bun:test'
import { type Box, type Insets, apart, bottom, layout, least, right } from './touchLayout'

// [name, width, height, safe area]
const phones: [string, number, number, Insets][] = [
  ['iPhone 14 portrait', 390, 844, { t: 47, r: 0, b: 34, l: 0 }],
  ['iPhone 14 landscape', 844, 390, { t: 0, r: 47, b: 21, l: 47 }],
  ['iPhone 16 Pro portrait', 402, 874, { t: 62, r: 0, b: 34, l: 0 }],
  ['iPhone 16 Pro landscape', 874, 402, { t: 0, r: 62, b: 21, l: 62 }],
  ['iPhone Pro Max portrait', 430, 932, { t: 59, r: 0, b: 34, l: 0 }],
  ['iPhone Pro Max landscape', 932, 430, { t: 0, r: 59, b: 21, l: 59 }],
  ['iPhone SE portrait', 375, 667, { t: 20, r: 0, b: 0, l: 0 }],
  ['iPhone SE landscape', 667, 375, { t: 0, r: 0, b: 0, l: 0 }],
  ['small iPhone portrait', 320, 568, { t: 20, r: 0, b: 0, l: 0 }],
  ['small iPhone landscape', 568, 320, { t: 0, r: 0, b: 0, l: 0 }],
  ['Android portrait', 360, 800, { t: 24, r: 0, b: 0, l: 0 }],
  ['Android landscape', 800, 360, { t: 0, r: 0, b: 0, l: 24 }],
  ['wide Android portrait', 412, 915, { t: 32, r: 0, b: 16, l: 0 }],
  ['wide Android landscape', 915, 412, { t: 0, r: 16, b: 0, l: 32 }],
  ['tablet portrait', 768, 1024, { t: 24, r: 0, b: 20, l: 0 }],
  ['tablet landscape', 1024, 768, { t: 24, r: 0, b: 20, l: 0 }],
]

const named = (L: ReturnType<typeof layout>) =>
  ({
    fire: L.fire,
    jump: L.jump,
    dash: L.dash,
    heavy: L.heavy,
    use: L.use,
    pause: L.halt,
    drones: L.drones,
    order: L.order,
    stick: L.stick,
  }) as Record<string, Box>

for (const [name, w, h, ins] of phones) {
  const L = layout(w, h, ins)
  const pads = named(L)
  const centre: Box = { x: w / 2 - 60, y: h / 2 - 60, w: 120, h: 120 }

  test(`${name}: every target is thumb-sized, inside the safe area and apart from the rest`, () => {
    for (const [what, b] of Object.entries(pads)) {
      if (what !== 'stick')
        expect(Math.min(b.w, b.h)).toBeGreaterThanOrEqual(
          what === 'pause' || what === 'drones' || what === 'order' ? 44 : least,
        )
      expect(b.x).toBeGreaterThanOrEqual(Math.max(ins.l, 0))
      expect(right(b)).toBeLessThanOrEqual(w - ins.r + 0.001)
      expect(b.y).toBeGreaterThanOrEqual(ins.t)
      expect(bottom(b)).toBeLessThanOrEqual(h - ins.b + 0.001)
    }
    expect(L.fire.w).toBeGreaterThan(L.jump.w) // the thumb's home is the biggest
    const names = Object.keys(pads)
    for (let i = 0; i < names.length; i++)
      for (let j = i + 1; j < names.length; j++) expect(apart(pads[names[i]], pads[names[j]])).toBeGreaterThanOrEqual(8)
  })

  test(`${name}: the middle of the screen, where the aim is, is left clear`, () => {
    for (const [what, b] of Object.entries(pads)) expect(apart(b, centre), what).toBeGreaterThan(0)
    expect(apart(L.zone, centre)).toBeGreaterThan(0)
    // The stick's zone is the left thumb's: it ends before the right thumb's targets begin.
    for (const b of [L.fire, L.jump, L.dash, L.heavy, L.use]) expect(right(L.zone)).toBeLessThanOrEqual(b.x)
    expect(L.zone.w).toBeGreaterThan(Math.min(w, h) * 0.3)
    // Where the stick rests it sits inside its zone's reach.
    expect(L.stick.x).toBeLessThan(right(L.zone))
  })

  test(`${name}: the top bars keep to their own rows and clear of the thumbs`, () => {
    const rows = {
      vital: L.hud.vital,
      store: L.hud.store,
      way: L.hud.way,
      pause: L.halt,
      drones: L.drones,
      order: L.order,
    }
    const keys = Object.keys(rows) as (keyof typeof rows)[]
    for (let i = 0; i < keys.length; i++)
      for (let j = i + 1; j < keys.length; j++)
        expect(apart(rows[keys[i]], rows[keys[j]]), `${keys[i]} / ${keys[j]}`).toBeGreaterThanOrEqual(0)
    expect(apart(L.hud.guard, L.hud.way)).toBeGreaterThanOrEqual(0)
    expect(apart(L.hud.guard, L.hud.store)).toBeGreaterThanOrEqual(0)
    expect(apart(L.hud.guard, L.halt)).toBeGreaterThanOrEqual(0)
    for (const b of Object.values(L.hud)) {
      expect(b.x).toBeGreaterThanOrEqual(ins.l - 0.001)
      expect(right(b)).toBeLessThanOrEqual(w - ins.r + 0.001)
    }
    for (const b of [L.fire, L.jump, L.dash, L.heavy, L.use]) {
      expect(apart(b, L.hud.vital)).toBeGreaterThan(0)
      expect(apart(b, L.hud.store)).toBeGreaterThan(0)
      expect(apart(b, L.hud.way)).toBeGreaterThan(0)
      expect(apart(b, L.hud.guard)).toBeGreaterThan(0)
    }
  })

  test(`${name}: notes and prompts have room and stay off the pads`, () => {
    expect(L.calls.width).toBeGreaterThanOrEqual(150)
    expect(L.calls.width).toBeLessThanOrEqual(w - ins.l - ins.r)
    const half = L.calls.width / 2
    const note: Box = { x: w / 2 - half, y: h - L.calls.bottom - 72, w: L.calls.width, h: 72 }
    for (const b of [L.fire, L.jump, L.dash, L.heavy, L.use]) expect(apart(note, b)).toBeGreaterThanOrEqual(0)
    expect(note.y).toBeGreaterThan(L.hud.guard.y)
  })
}

test('the targets stay as big as the screen allows, and bigger on bigger phones', () => {
  const small = layout(320, 568, { t: 20, r: 0, b: 0, l: 0 }),
    big = layout(430, 932, { t: 59, r: 0, b: 34, l: 0 })
  expect(small.dash.w).toBeGreaterThanOrEqual(least)
  expect(big.fire.w).toBeGreaterThan(small.fire.w)
  expect(big.fire.w).toBeLessThanOrEqual(100)
})
test('the same phone turned round puts the right thumb in the right corner both ways', () => {
  for (const [w, h, ins] of [
    [390, 844, { t: 47, r: 0, b: 34, l: 0 }],
    [844, 390, { t: 0, r: 47, b: 21, l: 47 }],
  ] as const) {
    const L = layout(w, h, ins)
    expect(L.fire.x).toBeGreaterThan(w / 2)
    expect(L.fire.y).toBeGreaterThan(h / 2)
    expect(L.jump.y).toBeLessThan(L.fire.y)
    expect(L.dash.x).toBeLessThan(L.fire.x)
    expect(L.stick.x).toBeLessThan(w / 3)
  }
})
test('with the sides changed the stick is under the right thumb, and nothing meets the top edge', () => {
  for (const [name, w, h, ins] of phones) {
    const L = layout(w, h, ins, true),
      was = layout(w, h, ins)
    expect(L.stick.x).toBeGreaterThan(w / 2)
    expect(right(L.fire)).toBeLessThan(w / 2)
    expect(L.halt).toEqual(was.halt)
    const pads = [L.fire, L.jump, L.dash, L.heavy, L.use]
    for (const b of pads) {
      expect(b.x).toBeGreaterThanOrEqual(ins.l)
      expect(right(b)).toBeLessThanOrEqual(L.zone.x)
      for (const [what, t] of Object.entries({ ...L.hud, halt: L.halt, drones: L.drones, order: L.order }))
        expect(apart(b, t), `${name}: ${what}`).toBeGreaterThan(0)
    }
    expect(right(L.stick)).toBeLessThanOrEqual(w - ins.r + 0.001)
  }
})
