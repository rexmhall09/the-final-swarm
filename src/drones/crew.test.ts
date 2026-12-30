import { expect, test } from 'bun:test'
import { Vector3 } from 'three'
import { bots } from '../game/catalog'
import { companion } from './crew'
import type { BotPose } from '../game/rig'

// Every friendly drone is drawn from primitives each frame: check each one draws something finite, near itself,
// within its part budget and nothing like another, in every state it can be in.
interface Part {
  shape: string
  color: number
  lit: boolean
  at: Vector3
  // the lowest point of the part's bounding box
  low: number
}
const AT = new Vector3(5, 3, -2)
function sketch(type: number, o: Partial<BotPose> = {}) {
  const parts: Part[] = []
  companion(
    (shape, m, color, unlit) => {
      const e = m.elements
      for (const x of e)
        if (!Number.isFinite(x)) throw new Error(`${bots[type]}: ${shape} has a matrix that is not finite`)
      if (!Number.isFinite(color)) throw new Error(`${bots[type]}: ${shape} has a colour that is not finite`)
      parts.push({
        shape,
        color,
        lit: !!unlit,
        at: new Vector3(e[12], e[13], e[14]),
        low: e[13] - 0.5 * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])),
      })
    },
    { at: AT, type, yaw: 0.4, pitch: 0.1, bank: 0.1, t: 3.2, pulse: 0, hurt: 0, offline: false, death: 0, ...o },
  )
  const far = Math.max(0, ...parts.map((p) => p.at.distanceTo(AT)))
  return { count: parts.length, far, parts, shapes: parts.map((p) => `${p.shape}:${p.color}`) }
}

const STATES: Partial<BotPose>[] = [
  {},
  { pulse: 1 },
  { pulse: 0.5, hurt: 1 },
  { hurt: 1, pulse: 1, pitch: 1.2, bank: -0.5 },
  { offline: true },
  { offline: true, t: 1e5 },
  { death: 0.3 },
  { death: 0.6 },
  { death: 1 },
  { t: 0 },
  { t: 1e5, pulse: 1 },
  { t: 3.7e6, pulse: 0.02 },
  { scale: 0.6 },
]

test('every drone draws in every state, within its budget and its size', () => {
  for (let type = 0; type < bots.length; type++) {
    const rest = sketch(type)
    expect(rest.count).toBeGreaterThanOrEqual(12)
    // about sixty parts a drone, so a fleet of twenty-four stays cheap
    expect(rest.count).toBeLessThanOrEqual(66)
    expect(rest.far).toBeLessThan(1.45)
    for (const o of STATES) {
      const s = sketch(type, o)
      expect(s.count).toBeLessThanOrEqual(66)
      // a wreck is lifted onto its pad, so a tall one reaches a little higher
      expect(s.far).toBeLessThan(o.death ? 2.5 : o.offline ? 1.6 : 1.45)
    }
  }
  expect(bots.length).toBe(37)
  // A type past the catalog is drawn as the last one rather than as nothing.
  expect(sketch(40).count).toBe(sketch(36).count)
})

test('no two drones are made of the same parts, and acting changes every one', () => {
  const seen = new Map<string, string>()
  for (let type = 0; type < bots.length; type++) {
    const key = [...new Set(sketch(type).shapes)].sort().join()
    expect(seen.get(key)).toBeUndefined()
    seen.set(key, bots[type])
    const pose = (o: Partial<BotPose>) =>
      sketch(type, o)
        .parts.map((p) => `${p.shape}${p.at.x.toFixed(3)},${p.at.y.toFixed(3)},${p.at.z.toFixed(3)}`)
        .join()
    expect(pose({ pulse: 1 })).not.toBe(pose({}))
  }
})

test('guns point the way the drone faces', () => {
  // Facing +X (yaw pi/2), a firing gunner's muzzle flash is well out in front of it.
  for (const type of [0, 1, 2, 15, 16, 17, 18, 26, 30]) {
    const s = sketch(type, { yaw: Math.PI / 2, pitch: 0, bank: 0, pulse: 1 })
    const ahead = Math.max(...s.parts.filter((p) => p.lit).map((p) => p.at.x - AT.x))
    expect(ahead).toBeGreaterThan(0.25)
    const behind = Math.min(...s.parts.filter((p) => p.lit && p.shape === 'flare').map((p) => p.at.x - AT.x))
    expect(behind).toBeGreaterThan(-0.1)
  }
})

test('a wreck rests on its pad and a carrying Lift drone holds the hand below it', () => {
  // effects.ts draws a wreck 0.39 m over its pad, whose top is about half a metre below that.
  for (let type = 0; type < bots.length; type++) {
    const s = sketch(type, { offline: true, yaw: 1.1 })
    const low = Math.min(...s.parts.map((p) => p.low)) - AT.y
    expect(low).toBeGreaterThan(-0.46)
    expect(low).toBeLessThan(-0.4)
  }
  // The scavenger's hand grips 0.5 m under the drone's centre (hero.ts GRIP): the claw closes round it.
  const grip = AT.clone().add(new Vector3(0, -0.5, 0))
  const lift = sketch(13, { pulse: 1, pitch: 0, bank: 0 })
  const near = lift.parts.filter((p) => p.at.distanceTo(grip) < 0.12)
  expect(near.length).toBeGreaterThanOrEqual(3)
  const rest = sketch(13, { pitch: 0, bank: 0 })
  expect(rest.parts.filter((p) => p.at.distanceTo(grip) < 0.12).length).toBe(0)
})

// Every solid part of a flying drone touches the rest of it: wings, arms, ducts and guns meet their mounts in every
// pose it flies in, at any moment. Parts are compared by their bounding boxes, so this finds a part standing clear
// of everything else, not a part that only looks thin where it joins. A lit part (a lamp, a vial) joins what it
// touches, but a light standing on its own is not counted: a glow may float.
test('no part of a flying drone stands apart from its body, in any pose', () => {
  const POSES: Partial<BotPose>[] = [
    {},
    { pulse: 1 },
    { bank: 0.6, pitch: -0.4 },
    { bank: -0.6, pitch: 1.2, pulse: 1 },
    { hurt: 1, pulse: 0.5 },
    { death: 0.2 },
  ]
  const apart: string[] = []
  for (let type = 0; type < bots.length; type++)
    for (const pose of POSES)
      for (const t of [0.4, 3.2, 7.95, 41.3]) {
        const boxes: { name: string; lit: boolean; lo: Vector3; hi: Vector3 }[] = []
        companion(
          (shape, m, _c, unlit) => {
            const e = m.elements
            const half = new Vector3(
              0.5 * (Math.abs(e[0]) + Math.abs(e[4]) + Math.abs(e[8])),
              0.5 * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])),
              0.5 * (Math.abs(e[2]) + Math.abs(e[6]) + Math.abs(e[10])),
            )
            const c = new Vector3(e[12], e[13], e[14])
            boxes.push({ name: shape, lit: !!unlit, lo: c.clone().sub(half), hi: c.clone().add(half) })
          },
          { at: AT, type, yaw: 0.4, pitch: 0, bank: 0, t, pulse: 0, hurt: 0, offline: false, death: 0, ...pose },
        )
        const root = boxes.map((_, i) => i)
        const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])))
        const gap = 0.004
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i],
              b = boxes[j]
            if (
              a.lo.x <= b.hi.x + gap &&
              b.lo.x <= a.hi.x + gap &&
              a.lo.y <= b.hi.y + gap &&
              b.lo.y <= a.hi.y + gap &&
              a.lo.z <= b.hi.z + gap &&
              b.lo.z <= a.hi.z + gap
            )
              root[find(i)] = find(j)
          }
        const groups = new Map<number, number[]>()
        boxes.forEach((_, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), i]))
        if (groups.size > 1) {
          const main = Math.max(...[...groups.values()].map((g) => g.length))
          const loose = [...groups.values()]
            .filter((g) => g.length < main)
            .map((g) =>
              g
                .filter((i) => !boxes[i].lit)
                .map((i) => boxes[i].name)
                .sort()
                .join('+'),
            )
            .filter(Boolean)
          if (loose.length) apart.push(`${bots[type]} ${JSON.stringify(pose)} t=${t}: ${loose.join(', ')}`)
        }
      }
  expect(apart).toEqual([])
})
