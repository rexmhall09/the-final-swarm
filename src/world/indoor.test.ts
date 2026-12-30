import { Bot } from '../game/ids'
import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { chamber } from './chamber'
import { chamberPlan } from './chamberPlan'
import { halls } from './facility'
import { hallsPlan } from './hallsPlan'
import { ceilingAt, hanging, type Plan } from './indoor'
import type { Landscape, Rect } from '../ui/map'
import { move } from '../game/scavenger'
import { Run, idle } from '../game/session'

const maps: [string, () => Landscape, Plan, number, number][] = [
  ['halls', halls, hallsPlan, 380, 450],
  ['assembly', chamber, chamberPlan, 250, 325],
]

// How far a point on the floor is from a solid standing between the knees and the head, in metres.
function clearance(m: Landscape, x: number, z: number) {
  const g = m.ground(x, z)
  let near = Infinity
  for (const b of m.blocks) {
    if (b === m.seal || b.bottom > g + 1.9 || b.top < g + 0.35) continue
    const dx = x - b.x,
      dz = z - b.z,
      u = Math.abs(dx * b.c + dz * b.s) - b.w,
      v = Math.abs(-dx * b.s + dz * b.c) - b.d
    near = Math.min(near, Math.hypot(Math.max(u, 0), Math.max(v, 0)))
  }
  return near
}
// A wall standing at a point, or so near it that the scavenger (0.43 m round) could not get past.
const tall = (m: Landscape, x: number, z: number, from: number) =>
  m.blocks.some((b: Rect) => b.bottom <= from + 0.5 && b.top >= from + 3 && m.inside(b, x, z, 0.35))

test('the halls and the assembly are laid out by hand: no randomness, noise or loops in their plans', () => {
  for (const file of ['hallsPlan.ts', 'chamberPlan.ts', 'indoor.ts']) {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\/\/.*$/gm, '')
    expect(src).not.toMatch(/Math\.random|\bhash\(|\bnoise|\brand\(|\bseeded/)
    if (file !== 'indoor.ts') expect(src).not.toMatch(/\bfor\s*\(|\.map\(|\.forEach\(|Array\.from/)
  }
})

for (const [name, build, plan, shortest, longest] of maps) {
  const m = build()

  test(`${name}: the way through is ${shortest}–${longest} m, on floor all the way and clear of anything solid`, () => {
    expect(m.length).toBeGreaterThan(shortest)
    expect(m.length).toBeLessThan(longest)
    for (let a = 0; a < m.length - 3; a += 0.5) {
      const q = m.along(a)
      expect(m.ground(q.x, q.z)).toBeGreaterThanOrEqual(0)
      expect(clearance(m, q.x, q.z)).toBeGreaterThan(1.2)
    }
  })

  test(`${name}: every floor is walled in or opens onto another floor`, () => {
    for (const [x0, s0, x1, s1, y] of plan.floors) {
      const sides: [number, number, number, number][] = [
        [x0, s0, 1, 0],
        [x1, s0, 0, 1],
        [x1, s1, -1, 0],
        [x0, s1, 0, -1],
      ]
      for (const [ax, as, ux, us] of sides) {
        const len = Math.abs(ux ? x1 - x0 : s1 - s0)
        for (let t = 0.25; t < len; t += 0.5) {
          // Just outside the edge: the room is on the left of each side.
          const x = ax + ux * t + us * 0.3,
            s = as + us * t - ux * 0.3
          const beyond = m.ground(x, -s)
          if (beyond > -60) continue
          if (!tall(m, x, -s, y))
            throw new Error(`${name}: nothing walls the floor at ${x.toFixed(1)}, ${s.toFixed(1)}`)
        }
      }
    }
  })

  test(`${name}: supplies stand alone on open floor, well apart and away from the entrance`, () => {
    expect(m.stock.length).toBeGreaterThan(4)
    for (const [i, [x, n, kind, , up]] of m.stock.entries()) {
      expect(['Upgrade', 'Repair', 'Build', 'Scrap', 'Cell', 'Tune', 'Slot', 'Alarm']).toContain(kind)
      expect(m.ground(x, -n)).toBeGreaterThanOrEqual(0)
      // One that is up on something, or on a house's floor, has that under it.
      if (!up) expect(clearance(m, x, -n)).toBeGreaterThan(0.3)
      expect(Math.hypot(x - m.start.x, n + m.start.z)).toBeGreaterThan(20)
      for (const [x1, n1] of m.stock.slice(0, i)) expect(Math.hypot(x - x1, n - n1)).toBeGreaterThan(8)
    }
  })

  test(`${name}: each pack waits on open floor, mimics in a rack's empty slot`, () => {
    for (const [x, n, kind] of m.camps) {
      expect(m.ground(x, -n)).toBeGreaterThanOrEqual(0)
      if (kind !== 'Mimic') expect(clearance(m, x, -n)).toBeGreaterThan(0.6)
    }
  })

  test(`${name}: lamps hang over floor, under the ceiling and clear of anything tall`, () => {
    const all = [...(hanging(m)?.entries() ?? [])]
    expect(all.flatMap(([, l]) => l).length).toBe(plan.lamps.length)
    for (const [deck, list] of all)
      for (const l of list) {
        expect(l.y).toBeGreaterThan(deck.p.y + 3)
        expect(l.y).toBeLessThan(deck.p.y + deck.h - 0.6)
        expect(m.blocks.some((b) => m.inside(b, l.x, l.z, 0.6) && b.top > l.y - 1.2 && b.bottom < l.y + 0.5)).toBe(
          false,
        )
      }
  })

  test(`${name}: each ramp walks up to its deck`, () => {
    for (const [x0, s0, x1, s1, up, from, to] of plan.ramps) {
      const dir = { n: [0, 1], e: [1, 0], s: [0, -1], w: [-1, 0] }[up]
      // From a step short of its foot, on its centre line.
      const x = dir[0] ? (dir[0] > 0 ? x0 - 1 : x1 + 1) : (x0 + x1) / 2,
        s = dir[1] ? (dir[1] > 0 ? s0 - 1 : s1 + 1) : (s0 + s1) / 2
      const g = new Run(m, 4)
      g.foes = []
      g.guardian = undefined
      g.p.set(x, Math.max(m.ground(x, -s), from), -s)
      g.safe.copy(g.p)
      g.grounded = true
      const act = { ...idle(), forward: 1, yaw: Math.atan2(dir[0], dir[1]) }
      let top = -Infinity
      for (let t = 0; t < 4; t += 1 / 60) {
        g.local += 1 / 60
        g.t += 1 / 60
        move(g, act, 1 / 60)
        top = Math.max(top, g.p.y)
      }
      expect(top).toBeGreaterThan(to - 0.05)
    }
  })
}

test('indoors the ceiling is solid: carried up off the highest cover, the scavenger and the camera stay under it', () => {
  for (const make of [halls, chamber]) {
    const m = make()
    const g = new Run(m, 1)
    g.foes = []
    for (let k = 0; k < 3; k++) g.companion(Bot.Lift, g.p)
    const wrong: string[] = []
    for (const b of m.blocks) {
      const surf = m.floorBelow(b.x, b.top + 0.01, b.z),
        ceiling = ceilingAt(m, b.x, b.z, -999)
      if (ceiling < -900 || surf >= ceiling - 2 || m.floorBelow(b.x, 1e3, b.z) > surf + 0.05) continue
      g.p.set(b.x, surf, b.z)
      g.velocity.set(0, 0, 0)
      g.grounded = true
      g.hoverTime = g.jumpHeld = 0
      move(g, { ...idle(), jump: true, hover: true, reach: 9, pitch: 0.9 }, 1 / 60)
      let head = -Infinity,
        lens = -Infinity
      for (let k = 0; k < 60 * 6; k++) {
        move(g, { ...idle(), hover: true, reach: 9, pitch: 0.9 }, 1 / 60)
        head = Math.max(head, g.p.y + 1.92)
        if (ceilingAt(m, g.lens.x, g.lens.z, -999) === ceiling) lens = Math.max(lens, g.lens.y)
      }
      if (head > ceiling + 0.01 || lens > ceiling)
        wrong.push(
          `area ${m.area}: from ${b.x.toFixed(1)}, ${(-b.z).toFixed(1)} (${surf.toFixed(1)} m) the head reaches ${head.toFixed(1)} and the camera ${lens.toFixed(1)} under a ${ceiling} m ceiling`,
        )
    }
    expect(wrong).toEqual([])
  }
})
