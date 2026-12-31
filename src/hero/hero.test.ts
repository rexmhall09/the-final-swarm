import { expect, test } from 'bun:test'
import { BufferAttribute, Matrix4, Vector3 } from 'three'
import { joints, pilot } from './hero'
import { heroForms, type HeroForm } from './heroForms'
import { longTail, shortTail, type Silk } from './heroSilk'
import type { Form, PilotPose } from '../game/rig'

// The scavenger: a skeleton that keeps its hands on the gun, its feet on the ground and its head on its
// shoulders, in every pose the game asks for, and a muzzle that stays where the shot leaves from.

const AT = new Vector3(4, 2, -3)
const YAW = 0.6
function pose(o: Partial<PilotPose> = {}): PilotPose {
  return {
    at: AT.clone(),
    yaw: YAW,
    pitch: 0,
    t: 2.3,
    stride: 1,
    move: 0,
    strafe: 0,
    forth: 1,
    run: 0,
    airborne: false,
    fall: 0,
    land: 0,
    dash: 0,
    recoil: 0,
    hurt: 0,
    death: 0,
    carry: 0,
    first: false,
    ...o,
  }
}
type Drawn = { shape: Form | HeroForm; m: Matrix4; color: number }
function draw(p: PilotPose, muzzle = new Vector3()) {
  const parts: Drawn[] = []
  pilot(
    (shape, m, color) => {
      for (const x of m.elements) if (!Number.isFinite(x)) throw new Error(`${shape} has a matrix that is not finite`)
      parts.push({ shape, m: m.clone(), color })
    },
    p,
    muzzle,
  )
  return parts
}
// A world point in the scavenger's own frame: x to the right, y up from the feet, -z ahead.
function local(v: Vector3, p = pose()) {
  const d = v.clone().sub(p.at)
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  return new Vector3(d.x * c + d.z * s, d.y, -d.x * s + d.z * c)
}
const FORWARD = new Vector3(Math.sin(YAW), 0, -Math.cos(YAW))

// Where the shot leaves from in the world (follow.ts), for the same pose.
function worldMuzzle(p: PilotPose) {
  const aim = new Vector3(Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch))
  const m = p.at.clone().addScaledVector(aim, 1.31)
  m.x += Math.cos(p.yaw) * 0.47
  m.y += 1.34
  m.z += Math.sin(p.yaw) * 0.47
  return m
}

const ALIVE: [string, Partial<PilotPose>][] = [
  ['standing', {}],
  ['breathing later', { t: 7.9 }],
  ['walking', { move: 1, stride: 0.4 }],
  ['walking, other foot', { move: 1, stride: 3.6 }],
  ['running', { move: 1, run: 1, stride: 1.9 }],
  ['running, mid flight', { move: 1, run: 1, stride: 2.15 }],
  ['strafing right', { move: 1, strafe: 1, forth: 0, stride: 1.2 }],
  ['strafing left', { move: 1, strafe: -1, forth: 0, stride: 4.4 }],
  ['backing off', { move: 1, forth: -1, stride: 2.2 }],
  ['aiming high', { pitch: 1.2 }],
  ['aiming low', { pitch: -1.2 }],
  ['firing', { recoil: 1, heat: 0.8 }],
  ['jumping', { airborne: true, fall: 5, move: 0.5 }],
  ['falling', { airborne: true, fall: -9, move: 0.5 }],
  ['landing', { land: 1 }],
  ['dashing', { dash: 1, move: 1, run: 1 }],
  ['struck', { hurt: 1 }],
  ['gun drawn back from a wall', { tuck: 1 }],
]

test('every pose draws, close to the scavenger, and the death and first person too', () => {
  for (const [name, o] of [
    ...ALIVE,
    ['dying', { death: 0.4 }],
    ['dead', { death: 1 }],
    ['carried', { carry: 1, airborne: true }],
    ['first person', { first: true }],
  ] as const) {
    const parts = draw(pose(o))
    expect(parts.length, name).toBeGreaterThan(20)
    for (const { m } of parts) {
      const d = new Vector3().setFromMatrixPosition(m).distanceTo(AT)
      expect(d, name).toBeLessThan(2.8)
    }
  }
})

test('both hands close round their handles whenever the gun is held', () => {
  for (const [name, o] of ALIVE) {
    draw(pose(o))
    for (const s of [0, 1]) {
      expect(joints.hand[s].distanceTo(joints.grip[s]), `${name}: ${s ? 'right' : 'left'} hand`).toBeLessThan(0.012)
      // and the arm is bent at the elbow, never locked straight nor folded flat
      const reach = joints.shoulder[s].distanceTo(joints.hand[s])
      expect(reach, name).toBeLessThan(0.66)
      expect(reach, name).toBeGreaterThan(0.3)
      // elbows point down and out, never up over the shoulder
      expect(joints.elbow[s].y, name).toBeLessThan(Math.max(joints.shoulder[s].y, joints.hand[s].y) + 0.05)
    }
  }
})

test('under the Lift drone the left hand holds its claw', () => {
  const p = pose({ carry: 1, airborne: true, move: 0.4 })
  draw(p)
  const claw = p.at.clone()
  claw.y += 1.95
  expect(joints.hand[0].distanceTo(claw)).toBeLessThan(0.05)
  // and the right hand keeps the gun
  expect(joints.hand[1].distanceTo(joints.grip[1])).toBeLessThan(0.012)
})

test('the knees bend forward over the feet and the legs are never pulled straight past their length', () => {
  for (const [name, o] of ALIVE) {
    if (o.airborne || o.dash) continue
    draw(pose(o))
    for (const s of [0, 1]) {
      const hip = joints.hip[s],
        knee = joints.knee[s],
        ankle = joints.ankle[s]
      const bend = knee.clone().sub(hip.clone().lerp(ankle, 0.5))
      expect(bend.dot(FORWARD), `${name}: knee`).toBeGreaterThan(-0.005)
      // some give in the knee, so the leg reads as carrying weight
      expect(hip.distanceTo(ankle), name).toBeLessThan(0.45 + 0.44 - 0.003)
      // a running stride kicks the heel up behind, past the knee; otherwise the knee stands over the ankle
      if (!o.run) expect(knee.y, name).toBeGreaterThan(ankle.y)
      expect(knee.y, name).toBeLessThan(hip.y)
    }
  }
})

test('a planted foot stays put on the ground while the body walks over it', () => {
  for (const run of [0, 1]) {
    const stance = run ? 1.05 : 1.3
    // the left foot strikes at stride 0 and is planted until `stance`; the body moves 1/1.5 m per radian
    let first: Vector3 | undefined
    // from just after the heel strikes until the heel starts to lift
    for (let ph = 0.25; ph < stance * 0.58; ph += 0.05) {
      const p = pose({ move: 1, run, stride: ph, yaw: 0 })
      p.at = new Vector3(0, 0, -ph / 1.5)
      draw(p)
      const foot = joints.ankle[0].clone()
      expect(foot.y, `run ${run}, stride ${ph}`).toBeLessThan(0.14)
      expect(foot.y).toBeGreaterThan(0.1)
      if (!first) first = foot
      else expect(foot.distanceTo(first), `run ${run}, stride ${ph.toFixed(2)}`).toBeLessThan(0.01)
    }
  }
  // standing, both soles are on the ground
  draw(pose())
  for (const s of [0, 1]) expect(local(joints.ankle[s]).y).toBeCloseTo(0.12, 2)
})

test('the head sits on the shoulders, and the hood is the size of a head', () => {
  for (const [name, o] of ALIVE) {
    const parts = draw(pose(o))
    expect(joints.head.distanceTo(joints.neck), name).toBeLessThan(0.16)
    expect(joints.neck.distanceTo(joints.chest), name).toBeLessThan(0.3)
    const hood = parts.find((p) => p.shape === 'stormHood')!
    const size = new Vector3().setFromMatrixScale(hood.m)
    const top = new Vector3().setFromMatrixPosition(hood.m).y + size.y / 2 - AT.y
    expect(top, name).toBeLessThan(1.95)
    // the hood is no wider than two fifths of the span of the shoulders and arms at rest
    const span = joints.shoulder[0].distanceTo(joints.shoulder[1]) + 0.26
    expect(size.x / span, name).toBeLessThan(0.62)
  }
  const parts = draw(pose())
  const hood = parts.find((p) => p.shape === 'stormHood')!
  const top = new Vector3().setFromMatrixPosition(hood.m).y + new Vector3().setFromMatrixScale(hood.m).y / 2 - AT.y
  // standing height: a grown person, the hood under a fifth of it across
  expect(top).toBeGreaterThan(1.7)
  expect(new Vector3().setFromMatrixScale(hood.m).x / top).toBeLessThan(0.2)
})

test('the drawn muzzle stays where the shot leaves from', () => {
  for (const [name, o] of ALIVE) {
    const p = pose(o)
    const muzzle = new Vector3()
    draw(p, muzzle)
    const off = muzzle.distanceTo(worldMuzzle(p))
    // a wall in front draws the gun back on purpose (the shot is stopped at the wall in scavenger.ts)
    if (o.tuck) continue
    expect(off, name).toBeLessThan(name === 'standing' || name === 'breathing later' ? 0.08 : 0.4)
  }
  // first person draws the gun in the same place as third person
  const a = new Vector3(),
    b = new Vector3()
  draw(pose(), a)
  draw(pose({ first: true }), b)
  expect(a.distanceTo(b)).toBeLessThan(1e-6)
})

test('first person draws only the forearms, hands and gun', () => {
  const shapes = new Set(draw(pose({ first: true })).map((p) => p.shape))
  const bodyForms = [
    'hood',
    'trunk',
    'boot',
    'flap',
    'mask',
    'cowl',
    'stormHood',
    'binding',
    'shoe',
    'longTail',
    'shortTail',
    'longHem',
    'shortHem',
    'wrap',
  ] as const
  for (const body of bodyForms) expect(shapes.has(body)).toBe(false)
  expect(shapes.has('limb')).toBe(true)
  expect(shapes.has('block')).toBe(true)
})

test('the left arm and scarf stay inside the framing margin, the gun stays on the right', () => {
  for (const [name, o] of ALIVE) {
    if (o.dash || o.strafe) continue
    const p = pose(o)
    const parts = draw(p)
    for (const { m } of parts) {
      const x = local(new Vector3().setFromMatrixPosition(m), p).x
      expect(x, name).toBeGreaterThan(-0.43)
      expect(x, name).toBeLessThan(0.72)
    }
  }
})

test('dead, the scavenger lies on the ground and not under it', () => {
  const p = pose({ death: 1 })
  const parts = draw(p)
  for (const { m, shape } of parts) {
    const y = new Vector3().setFromMatrixPosition(m).y - AT.y
    expect(y, shape).toBeLessThan(0.8)
    expect(y, shape).toBeGreaterThan(-0.05)
  }
})

test('no more parts than the old scavenger, and few kinds of form', () => {
  for (const [name, o] of ALIVE) {
    const parts = draw(pose(o))
    expect(parts.length, name).toBeLessThan(140)
    expect(new Set(parts.map((p) => p.shape)).size, name).toBeLessThanOrEqual(22)
  }
  expect(draw(pose({ first: true })).length).toBeLessThan(40)
})

test('the radio shows health in quarters independently of the shield lens', () => {
  const lamps = (health: number, shielded = false, first = false) => {
    const bars: number[] = []
    let shield = false
    pilot(
      (form, _m, colour, lit) => {
        if (lit && form === 'box' && (colour === 0x8affe1 || colour === 0xff6044)) bars.push(colour)
        if (lit && form === 'cylinder' && colour === 0x66caff) shield = true
      },
      pose({ health, shielded, first }),
      new Vector3(),
    )
    return { bars, shield }
  }
  for (const n of [0, 1, 2, 3, 4]) expect(lamps(n / 4).bars).toHaveLength(n)
  expect(lamps(0.1, true)).toEqual({ bars: [0xff6044], shield: true })
  expect(lamps(0.28).bars).toEqual([0xff6044, 0xff6044])
  expect(lamps(0.31).bars).toEqual([0x8affe1, 0x8affe1])
  expect(lamps(0.72, true, true)).toEqual({ bars: [], shield: false })
})

test('every vertex in a dyed panel has a stitch that stays in place through motion', () => {
  for (const fine of [true, false]) {
    const forms = heroForms(fine)
    for (const g of [
      forms.flap,
      forms.stormHood,
      forms.binding,
      forms.longTail,
      forms.shortTail,
      forms.longHem,
      forms.shortHem,
    ]) {
      const dye = g.getAttribute('dye')
      expect(dye.count).toBe(g.getAttribute('position').count)
      expect(dye.itemSize).toBe(4)
      expect(dye.normalized).toBe(true)
      const before = Array.from(dye.array)
      draw(pose({ dash: 1, t: 6.5 }))
      expect(Array.from(g.getAttribute('dye').array)).toEqual(before)
    }
  }
})

test('the sculpted forms are closed, face outwards and fit their unit box', () => {
  for (const fine of [true, false]) {
    for (const [name, g] of Object.entries(heroForms(fine))) {
      const p = g.getAttribute('position') as BufferAttribute
      const n = g.getAttribute('normal') as BufferAttribute
      const index = g.index!.array
      let volume = 0
      const a = new Vector3(),
        b = new Vector3(),
        c = new Vector3()
      for (let i = 0; i < index.length; i += 3) {
        a.fromBufferAttribute(p, index[i])
        b.fromBufferAttribute(p, index[i + 1])
        c.fromBufferAttribute(p, index[i + 2])
        volume += a.dot(b.clone().cross(c)) / 6
      }
      expect(volume, `${name} ${fine}`).toBeGreaterThan(0.01)
      for (let i = 0; i < p.count; i++) {
        for (const v of [p.getX(i), p.getY(i), p.getZ(i)]) expect(Math.abs(v), name).toBeLessThanOrEqual(0.52)
        expect(Number.isFinite(n.getX(i) + n.getY(i) + n.getZ(i)), name).toBe(true)
      }
      // every edge is shared by exactly two faces, so nothing is open to the inside
      const edges = new Map<string, number>()
      const r = (v: number) => (Math.round(v * 1e4) / 1e4 + 0).toFixed(4)
      const key = (i: number) => `${r(p.getX(i))},${r(p.getY(i))},${r(p.getZ(i))}`
      for (let i = 0; i < index.length; i += 3)
        for (let k = 0; k < 3; k++) {
          const u = key(index[i + k]),
            w = key(index[i + ((k + 1) % 3)])
          if (u === w) continue
          const e = u < w ? `${u}|${w}` : `${w}|${u}`
          edges.set(e, (edges.get(e) ?? 0) + 1)
        }
      const open = [...edges.values()].filter((v) => v % 2).length
      expect(open, `${name} ${fine}: open edges`).toBe(0)
    }
  }
})

test('the side grip stays ahead of the chest as the gun comes back at a wall', () => {
  for (let step = 0; step <= 20; step++) {
    const p = pose({ tuck: step / 20 })
    draw(p)
    const forward = joints.hand[0].clone().sub(joints.chest).dot(FORWARD)
    expect(forward).toBeGreaterThan(0.14)
    for (const s of [0, 1]) expect(joints.hand[s].distanceTo(joints.grip[s])).toBeLessThan(0.012)
  }
})

test('the sculpted surfaces clear the floor throughout the fall, including the tips of the scarf', () => {
  const forms = heroForms(true)
  const vertex = new Vector3()
  for (let step = 0; step <= 60; step++) {
    const death = step / 60
    const parts = draw(pose({ death }))
    for (const { shape, m } of parts) {
      if (!(shape in forms)) continue
      const positions = forms[shape as HeroForm].getAttribute('position')
      let low = Infinity
      for (let i = 0; i < positions.count; i++)
        low = Math.min(low, vertex.fromBufferAttribute(positions, i).applyMatrix4(m).y)
      expect(low - AT.y, shape + ' at ' + death).toBeGreaterThan(-0.001)
    }
  }
})

test('the support hand stays on the gun during a sideways dash into an upward shot', () => {
  for (const strafe of [-0.96, 0.96]) {
    for (let stride = 0; stride < 2 * Math.PI; stride += Math.PI / 12) {
      draw(pose({ strafe, forth: 0.28, stride, pitch: 1.2, dash: 1, move: 1, run: 1, recoil: 1 }))
      for (const s of [0, 1]) expect(joints.hand[s].distanceTo(joints.grip[s])).toBeLessThan(0.012)
    }
  }
})

// The middle of each row of a tail as it was last drawn, in the world.
function rows(silk: Silk, parts: Drawn[], name: HeroForm) {
  const m = parts.find((p) => p.shape === name)!.m,
    at = silk.mesh.getAttribute('position')
  return Array.from({ length: silk.spans + 1 }, (_, r) => {
    const mid = new Vector3()
    for (let j = 0; j < 10; j++) mid.add(new Vector3().fromBufferAttribute(at, r * 10 + j))
    return mid.divideScalar(10).applyMatrix4(m)
  })
}
const tails = [
  [longTail, 'longTail'],
  [shortTail, 'shortTail'],
] as const

test('no wind, storm or turn takes the scarf off its knot or puts it through the back', () => {
  const inverse = new Matrix4(),
    size = new Vector3()
  for (const [name, o] of ALIVE) {
    // aiming hard up or down bends the pack itself; the dash is held against its own pose in light air
    if (o.pitch || o.dash) continue
    const knots = new Map<string, Vector3>()
    for (const wind of [0, 1, 2.9])
      for (const spin of [-7, 0, 7])
        for (let k = 0; k < 4; k++) {
          const parts = draw(pose({ ...o, wind, spin, yaw: (k * Math.PI) / 2 }))
          const body = parts.filter(
            ({ shape, m }) => shape === 'trunk' || (shape === 'block' && size.setFromMatrixScale(m).x > 0.28),
          )
          for (const [silk, form] of tails) {
            const line = rows(silk, parts, form),
              key = `${form} ${k}`
            if (!knots.has(key)) knots.set(key, line[0])
            expect(line[0].distanceTo(knots.get(key)!), `${name}: ${key}`).toBeLessThan(0.005)
            for (const p of line.slice(3))
              for (const { m } of body) {
                size.setFromMatrixScale(m)
                const q = p.clone().applyMatrix4(inverse.copy(m).invert())
                const deep = Math.max(
                  (Math.abs(q.x) - 0.5) * size.x,
                  (Math.abs(q.y) - 0.5) * size.y,
                  (Math.abs(q.z) - 0.5) * size.z,
                )
                expect(deep, `${name}: ${form}, wind ${wind}, spin ${spin}`).toBeGreaterThan(-0.012)
              }
          }
        }
  }
})

test('the scarf hangs quiet in a sealed hall, streams in a storm, and still answers a sprint and a turn', () => {
  const tip = (o: Partial<PilotPose>) => {
    const p = pose({ yaw: 0, ...o })
    return rows(longTail, draw(p), 'longTail').at(-1)!.sub(AT)
  }
  const travel = (o: Partial<PilotPose>) => {
    let far = 0,
      last = tip({ ...o, t: 0 })
    for (let t = 0.05; t < 6; t += 0.05) {
      const at = tip({ ...o, t })
      far += at.distanceTo(last)
      last = at
    }
    return far
  }
  const calm = travel({ wind: 0 }),
    light = travel({ wind: 1 }),
    storm = travel({ wind: 2.9 })
  expect(calm).toBeGreaterThan(0.1)
  expect(calm).toBeLessThan(light * 0.6)
  expect(storm).toBeGreaterThan(light)
  // the wind is from the south-west: facing north it carries the tail to the right
  expect(tip({ wind: 2.9 }).x).toBeGreaterThan(tip({ wind: 0 }).x + 0.08)
  // indoors a sprint still lifts it out behind, and a turn to the right leaves it to the right
  const run = { move: 1, run: 1, stride: 1.9 }
  expect(tip({ wind: 0, ...run }).y).toBeGreaterThan(tip({ wind: 0 }).y + 0.2)
  expect(tip({ wind: 0, spin: 5 }).x).toBeGreaterThan(tip({ wind: 0 }).x + 0.06)
  expect(tip({ wind: 0, spin: -5 }).x).toBeLessThan(tip({ wind: 0 }).x - 0.06)
  // unset, it is the light breeze it has always been
  expect(tip({}).distanceTo(tip({ wind: 1, spin: 0 }))).toBe(0)
})
