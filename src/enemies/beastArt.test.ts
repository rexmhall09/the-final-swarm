import { expect, test } from 'bun:test'
import { Matrix4, Vector3 } from 'three'
import { Landscape, type Kind } from '../ui/map'
import { V } from '../game/math'
import { type Attack, type Enemy, bodies, Run } from '../game/session'
import { motion, outdoor, Skin } from './beasts'
import { islander } from './islanders'
import { oddity } from './oddArt'
import { raider } from './raiderArt'
import { defenders } from './defenders'
import { finalists } from './finalists'
import { core } from '../world/shipHeart'
import { dress, temper } from '../game/strains'
import { moor } from '../world/moor'
import { type Piece, piece } from '../render/loose'
import { Scene } from 'three'
import { Lighting } from '../render/light'

// Every enemy is drawn from instanced parts by hand. This draws each kind through every state the simulation
// can put it in and checks what comes out: a finite matrix for every part, a body that stays round its own hit
// centre and above its own ground while it lives, and a part count a field of thirty can afford.

function field() {
  const m = new Landscape(
    3,
    [
      [0, 0, 0, 21],
      [0, 70, 0, 33],
      [0, 126, 0, 24],
    ],
    [0, 98],
  )
  m.room(0, 55, 100, 177)
  const g = new Run(m.finish(), 36)
  g.camps = []
  g.foes = []
  g.stock = []
  g.wave = 1e9
  return g
}

// The attacks each kind can make (encounters.ts and guardians.ts).
const moves: Record<Kind, Attack[]> = {
  Hunter: ['volley'],
  Crawler: ['bite', 'volley'],
  Soldier: ['volley'],
  Guard: ['volley'],
  Harvester: ['drill', 'volley'],
  Peat: ['bite', 'lunge'],
  Wall: ['bite', 'lunge'],
  Nester: ['dive'],
  Sea: ['grip'],
  Wraith: ['volley'],
  Dweller: ['bite', 'lunge'],
  Golem: ['crush', 'rebuild'],
  Mimic: ['volley'],
  Pipe: ['spray'],
  Swarm: [],
  Shrike: [],
  Claw: [],
  Leech: [],
  Listener: ['lunge'],
  Stone: ['crush'],
  Snapper: ['grip', 'volley'],
  Jammer: ['grip', 'crush'],
  Crate: ['lunge'],
  Double: [],
  Traitor: [],
  Bog: ['stomp', 'spit', 'leap', 'burrow', 'call'],
  Mast: ['turret', 'spit', 'rake', 'pulse', 'call'],
  Halls: ['volley', 'close', 'rake', 'flood', 'call'],
  Remnant: ['volley', 'blades', 'rake', 'rush', 'pulse'],
  Core: ['pulse', 'nova', 'rake', 'call', 'flood'],
}
const bosses: Kind[] = ['Bog', 'Mast', 'Halls', 'Remnant', 'Core']
// How many parts a kind may be drawn from in its busiest frame, a little over what it uses now. A field holds
// about thirty of the common ones, and every part is an instance: keep new detail inside these.
const budget: Record<Kind, number> = {
  Hunter: 100,
  Crawler: 100,
  Soldier: 80,
  Guard: 105,
  Harvester: 115,
  Peat: 60,
  Wall: 120,
  Nester: 76,
  Sea: 215,
  Wraith: 75,
  Dweller: 75,
  Golem: 100,
  Mimic: 75,
  Pipe: 66,
  Swarm: 80,
  Shrike: 50,
  Claw: 50,
  Leech: 40,
  Listener: 115,
  Stone: 100,
  Snapper: 190,
  Jammer: 100,
  Crate: 100,
  Double: 100,
  Traitor: 0,
  Bog: 150,
  Mast: 155,
  Halls: 175,
  Remnant: 245,
  Core: 115,
}
// How far past its hit sphere a living body may reach, in metres, and how far below its own ground. The sea
// monster rises out of the sea and the mast's lattice and roots are planted in the island. The core's
// mortar charges climb out of its crown towards the roof.
const reach: Partial<Record<Kind, number>> = {
  Mimic: 2,
  Core: 16,
  Sea: 26,
  Mast: 18,
  Halls: 22,
  Bog: 12,
  Harvester: 4,
  Nester: 5,
  Golem: 4,
  Remnant: 6,
  Pipe: 18,
  Wall: 6,
  // Its neck shoots out after a drone.
  Snapper: 12,
}
const sunk: Partial<Record<Kind, number>> = { Sea: 12, Mast: 1.2, Halls: 20, Pipe: 20, Mimic: 1 }

interface Part {
  form: string
  m: Matrix4
  lit: boolean
  x: number
  y: number
  z: number
  ok: boolean
}
type State = { name: string; set: Partial<Enemy>; t?: number }
function states(kind: Kind) {
  const list: State[] = [
    { name: 'idle', set: {} },
    { name: 'asleep', set: { alert: false } },
    { name: 'hidden', set: { hidden: true, alert: false } },
    { name: 'long', set: {}, t: 86400 * 3 + 0.37 },
    { name: 'hurt', set: { hurt: 1, flash: 1 } },
    { name: 'stunned', set: { stun: 2 } },
  ]
  for (let s = 0; s <= 8; s++) list.push({ name: 'walk' + s, set: { move: 1, stride: s * 0.9 } })
  list.push({ name: 'stride-far', set: { move: 0.5, stride: 1e5 + 0.3 } })
  for (const d of [0.01, 0.2, 0.5, 0.8, 1, 1.4]) list.push({ name: 'dead' + d, set: { died: d, life: 0 } })
  for (const a of moves[kind])
    for (const phase of bosses.includes(kind) ? [0, 1, 2] : [0])
      for (const [k, u] of [
        [0, 0],
        [0, 0.3],
        [0, 0.7],
        [0, 0.99],
        [1, 0],
        [1, 0.1],
        [1, 0.5],
        [1, 0.9],
        [1, 1],
      ]) {
        const windup = 0.9,
          duration = 1.2
        list.push({
          name: `${a}/${phase}/${k ? 'act' : 'coil'}${u}`,
          set: {
            action: a,
            phase,
            windup,
            duration,
            elapsed: k ? windup + u * duration : u * windup,
            cycle: 1,
          },
        })
      }
  if (bosses.includes(kind))
    for (const phase of [0, 1, 2]) list.push({ name: 'phase' + phase, set: { phase, stun: phase === 2 ? 1 : 0 } })
  return list
}

function draw(kind: Kind, s: State) {
  const g = field()
  const e = g.spawn(kind, new V(0, 0, -20), bosses.includes(kind))
  e.alert = true
  e.hidden = false
  e.yaw = 0.6
  e.target = new V(2, 1.4, -2)
  Object.assign(e, s.set)
  // the mimic is drawn with its doors open, as it is once it has woken
  if (kind === 'Mimic' && !s.set.hidden) e.clock = 1
  if (kind === 'Wall') for (let j = 0; j < 19; j++) e.trail.push(new V(Math.sin(j) * 0.3, e.p.y, -20 + j * 0.36))
  const parts: Part[] = []
  const skin = new Skin((form, m: Matrix4, _c, lit) => {
    const el = m.elements
    parts.push({ form, m: m.clone(), lit: !!lit, x: el[12], y: el[13], z: el[14], ok: el.every(Number.isFinite) })
  })
  const t0 = s.t ?? 12.3
  // Two frames, so what the art remembers between frames (velocity, a trailing weight) is exercised.
  let m = motion(e, t0)
  for (let f = 0; f < 3; f++) {
    if (f === 2) parts.length = 0
    if (e.move) e.p.z -= 0.05
    m = motion(e, t0 + f / 60)
    const b = skin.frame(e, m)
    outdoor(b, e, m)
    islander(b, e, m)
    defenders(b, e, m)
    oddity(b, e, m)
    if (['Shrike', 'Claw', 'Leech'].includes(kind)) raider(b, e, m)
    finalists(b, e, m)
    if (kind === 'Core') core(b, e, m)
  }
  return { e, parts }
}

// (A Traitor is drawn as the drone it passes for, by crew.ts.)
const kinds = (Object.keys(bodies) as Kind[]).filter((k) => k !== 'Traitor')

test('every enemy draws in every state without a broken part, inside its budget', () => {
  const most: Record<string, number> = {},
    wrong: string[] = []
  for (const kind of kinds)
    for (const s of states(kind)) {
      const { parts } = draw(kind, s)
      const bad = parts.filter((p) => !p.ok)
      if (bad.length) wrong.push(`${kind} ${s.name}: ${bad.length} parts with a broken matrix`)
      most[kind] = Math.max(most[kind] ?? 0, parts.length)
      if (!s.set.hidden && (s.set.died ?? 0) < 1 && !parts.length) wrong.push(`${kind} ${s.name}: nothing drawn`)
      if (parts.length > budget[kind]) wrong.push(`${kind} ${s.name}: ${parts.length} parts`)
    }
  if (process.env.PARTS) console.log(most)
  expect(wrong.slice(0, 30)).toEqual([])
})

test('a living enemy stays round its own hit centre and on or above its own ground', () => {
  const wrong: string[] = []
  for (const kind of kinds)
    for (const s of states(kind)) {
      // the bog digs its fists into its own ground on purpose
      if ((s.set.died ?? 0) > 0 || s.name.startsWith('burrow')) continue
      const { e, parts } = draw(kind, s)
      const ground = e.p.y - e.height,
        far = bodies[kind][1] * 2.6 + 1.2 + (reach[kind] ?? 0),
        under = 0.25 + (sunk[kind] ?? 0)
      for (const p of parts) {
        const d = Math.hypot(p.x - e.p.x, p.y - e.p.y, p.z - e.p.z)
        if (d > far) {
          wrong.push(`${kind} ${s.name}: a ${p.form} ${d.toFixed(2)} m from its centre`)
          break
        }
        if (p.y < ground - under) {
          wrong.push(`${kind} ${s.name}: a ${p.form} ${(ground - p.y).toFixed(2)} m under its ground`)
          break
        }
      }
    }
  if (process.env.PARTS) console.log(wrong.join('\n'))
  expect(wrong.slice(0, 40)).toEqual([])
})

test('the same state draws the same body every time', () => {
  for (const kind of kinds) {
    const s = { name: 'walk', set: { move: 1, stride: 2.2 } }
    const a = draw(kind, s).parts.length,
      b = draw(kind, s).parts.length
    expect(a).toBe(b)
  }
})

// How far the drawn body reaches from the hit centre along a line out of it: the farthest point on that line
// inside any part, each part taken as the box its matrix spans. 0 when the line meets nothing.
const inv = new Matrix4(),
  o = new Vector3(),
  u = new Vector3()
function depth(parts: Part[], from: Vector3, dir: Vector3, far: number) {
  let best = 0
  for (const p of parts) {
    if (p.form === 'ring' || p.form === 'arc') continue
    inv.copy(p.m).invert()
    o.copy(from).applyMatrix4(inv)
    u.copy(from).addScaledVector(dir, far).applyMatrix4(inv).sub(o)
    // slab test against the unit box, along s in [0, 1] of the segment
    let lo = 0,
      hi = 1
    for (const a of ['x', 'y', 'z'] as const) {
      if (Math.abs(u[a]) < 1e-9) {
        if (Math.abs(o[a]) > 0.5) hi = -1
        continue
      }
      let s0 = (-0.5 - o[a]) / u[a],
        s1 = (0.5 - o[a]) / u[a]
      if (s0 > s1) [s0, s1] = [s1, s0]
      lo = Math.max(lo, s0)
      hi = Math.min(hi, s1)
    }
    if (hi >= lo) best = Math.max(best, hi * far)
  }
  return best
}
// The body each kind is drawn with, seen from its hit centre: how far it reaches front, back, left, right, up
// and down, and how far ahead of the centre its foremost light (an eye, a lens, a lit throat) sits.
export function reachOut(kind: Kind) {
  // the mimic is seen with its doors open
  const { e, parts } = draw(kind, { name: 'idle', set: kind === 'Mimic' ? { clock: 1 } : {} })
  const c = new Vector3(e.p.x, e.p.y, e.p.z),
    f = new Vector3(Math.sin(e.yaw), 0, -Math.cos(e.yaw)),
    r = new Vector3(Math.cos(e.yaw), 0, Math.sin(e.yaw)),
    far = bodies[kind][1] * 4 + 4
  const d = (v: Vector3) => depth(parts, c, v.clone().normalize(), far)
  const ahead = (p: Part) => (p.x - c.x) * f.x + (p.z - c.z) * f.z
  return {
    size: bodies[kind][1],
    front: d(f),
    back: d(f.clone().negate()),
    left: d(r.clone().negate()),
    right: d(r),
    up: d(new Vector3(0, 1, 0)),
    down: d(new Vector3(0, -1, 0)),
    eyes: Math.max(-9, ...parts.filter((p) => p.lit).map(ahead)),
  }
}
// These hang from a stalk or a cable overhead, which does not count as body.
const hangs: Kind[] = ['Pipe', 'Core']
// A person's frame is no deeper than a person's, though its sphere is sized for its long arms.
const slim: Partial<Record<Kind, number>> = { Remnant: 0.2, Stone: 0.3 }
// These have no face that turns: they look every way at once, or, being stone, have no light in it.
const round: Kind[] = ['Swarm', 'Core', 'Mast', 'Stone']
// The halls' heart hangs its two long arms out of step with each other, so seen square from the side one reaches
// further than the other.
const sway: Partial<Record<Kind, number>> = { Halls: 1 }

test('each kind is drawn round its own hit sphere: about as big, centred on it, facing its way', () => {
  const wrong: string[] = []
  for (const kind of kinds) {
    // Its middle is the collar between its trap and the cage under it, and the sphere takes in both.
    if (kind === 'Snapper') continue
    const b = reachOut(kind)
    if (process.env.PARTS) console.log(kind, Object.fromEntries(Object.entries(b).map(([k, v]) => [k, +v.toFixed(2)])))
    // The body fills the sphere: a shot at its rim strikes something drawn, and the sphere is not a small
    // thing lost in a big body. Bodies are narrower than they are long, and limbs reach past the sphere.
    const up = hangs.includes(kind) ? b.down : b.up,
      across = (b.left + b.right) / 2,
      along = (b.front + b.back) / 2,
      tall = (up + b.down) / 2
    for (const [name, v, lo, hi] of [
      ['across', across, 0.45, 2.2],
      ['along', along, slim[kind] ?? 0.4, 2.6],
      ['tall', tall, 0.45, 2.6],
    ] as const)
      if (v < b.size * lo || v > b.size * hi + 1)
        wrong.push(`${kind}: ${name} ${v.toFixed(2)} m for a ${b.size} m sphere`)
    // The centre is well inside the body, and neither side reaches much further than the other.
    const inside = Math.min(0.3, b.size * 0.2)
    for (const k of ['front', 'back', 'left', 'right', 'up', 'down'] as const)
      if (b[k] < inside) wrong.push(`${kind}: only ${b[k].toFixed(2)} m of body ${k} of its centre`)
    if (Math.abs(b.left - b.right) > b.size * 0.6 + 0.3 + (sway[kind] ?? 0))
      wrong.push(`${kind}: ${b.left.toFixed(2)} left, ${b.right.toFixed(2)} right`)
    // It looks the way it faces.
    if (!round.includes(kind) && b.eyes < b.size * 0.3)
      wrong.push(`${kind}: its foremost light sits ${b.eyes.toFixed(2)} m ahead of its centre`)
  }
  expect(wrong).toEqual([])
})

// The view draws the islanders on the island alone, so whatever else walks the moor has to come from the kinds
// that are drawn everywhere. An armoured golem here was once its armour and nothing under it.
test('everything that stands on the moor has a body there', () => {
  const odd: Kind[] = ['Listener', 'Stone']
  const met = new Set([...moor().camps.map((c) => c[2]), 'Hunter', 'Crawler', 'Nester', 'Bog'] as Kind[])
  expect(met.has('Golem')).toBe(true)
  for (const kind of met) {
    if (odd.includes(kind)) continue
    const e = field().spawn(kind, new V(0, 0, -20), kind === 'Bog')
    e.hidden = false
    let n = 0
    const m = motion(e, 12.3)
    outdoor(new Skin(() => n++).frame(e, m), e, m)
    expect(`${kind} ${n > 20}`).toBe(`${kind} true`)
  }
})

// How deep `b` goes into the box round `a`: above nought when they meet.
const overlap = (a: Piece, b: Piece) =>
  Math.min(...(['x', 'y', 'z'] as const).map((k) => Math.min(a.hi[k], b.hi[k]) - Math.max(a.lo[k], b.lo[k])))
function armoured(kind: Kind, set: Partial<Enemy>) {
  const e = field().spawn(kind, new V(0, 0, -20))
  temper(e, 'armoured')
  Object.assign(e, { alert: true, hidden: false, yaw: 0, target: new V(2, 1.4, -2), windup: 0.9, duration: 1.2 }, set)
  let to: { p: Piece; m: Matrix4 }[] = []
  const skin = new Skin((form, m: Matrix4, c) => to.push({ p: piece(form, m, c), m: m.clone() }))
  const m = motion(e, 12.3),
    b = skin.frame(e, m)
  outdoor(b, e, m)
  const body = to
  to = []
  dress(b, e, m)
  return { body, worn: to }
}

test('armour keeps its crest seated and stays on a body that rears, folds and swings', () => {
  const poses: [Kind, Partial<Enemy>][] = []
  for (const kind of ['Hunter', 'Crawler', 'Golem'] as Kind[]) {
    poses.push([kind, {}], [kind, { stun: 2 }], [kind, { hurt: 1, flash: 1 }], [kind, { move: 1, stride: 2.2 }])
    for (const action of moves[kind]) for (const elapsed of [0.5, 0.89, 1, 1.4]) poses.push([kind, { action, elapsed }])
  }
  for (const [kind, set] of poses) {
    const { body, worn } = armoured(kind, set),
      name = `${kind} ${set.action ?? 'still'} ${set.elapsed ?? ''}`
    const dome = worn.find((q) => q.p.form === 'dome')!,
      spikes = worn.filter((q) => q.p.form === 'spike')
    expect(spikes.length).toBe(3)
    const into = new Matrix4().copy(dome.m).invert()
    for (const s of spikes)
      for (const [x, z] of [
        [-0.35, -0.35],
        [0.35, -0.35],
        [-0.35, 0.35],
        [0.35, 0.35],
      ]) {
        // Each corner of the foot, as the dome sees it: inside the half ball.
        const q = new Vector3(x, -0.5, z).applyMatrix4(s.m).applyMatrix4(into)
        expect(`${name} ${Math.hypot(q.x * 2, q.y + 0.5, q.z * 2) < 1}`).toBe(`${name} true`)
      }
    // The dome rides where it was fitted: the same place on the trunk whatever the pose.
    const trunk = (at: typeof body, d: typeof dome) =>
      new Vector3()
        .setFromMatrixPosition(d.m)
        .applyMatrix4(
          new Matrix4().copy(at[kind === 'Golem' ? at.findIndex((q) => q.p.form === 'trunk') : 0].m).invert(),
        )
    const rest = armoured(kind, {})
    expect(
      `${name} ${trunk(body, dome).distanceTo(trunk(rest.body, rest.worn.find((q) => q.p.form === 'dome')!)) < 0.02}`,
    ).toBe(`${name} true`)
    for (const w of worn.filter((q) => q.p.form === 'box'))
      expect(`${name} ${body.some((q) => overlap(q.p, w.p) > 0)}`).toBe(`${name} true`)
  }
})

test('a crawler has every length of its legs joined in every pose', () => {
  for (const s of states('Crawler')) {
    if ((s.set.died ?? 0) >= 1) continue
    const { parts } = draw('Crawler', s)
    // A leg is drawn in order: thigh, knee, shin, ankle, foot.
    const ends = (p: Part) => [-0.5, 0.5].map((y) => new Vector3(0, y, 0).applyMatrix4(p.m)),
      legs = parts
    const thighs = legs.flatMap((p, i) =>
      p.form === 'limb' && legs[i + 1]?.form === 'orb' && legs[i + 2]?.form === 'taper' ? [i] : [],
    )
    expect(`${s.name} ${thighs.length}`).toBe(`${s.name} 4`)
    for (const i of thighs) {
      const [, knee] = ends(legs[i]),
        ball = legs[i + 1],
        [top, foot] = ends(legs[i + 2]),
        ankle = legs.slice(i + 3).find((p) => p.form === 'orb')!,
        [cannon] = ends(legs.slice(i + 3).find((p) => p.form === 'taper')!)
      for (const [a, b] of [
        [knee, top],
        [knee, new Vector3(ball.x, ball.y, ball.z)],
        [foot, cannon],
        [foot, new Vector3(ankle.x, ankle.y, ankle.z)],
      ])
        expect(`${s.name} ${a.distanceTo(b) < 0.01}`).toBe(`${s.name} true`)
    }
  }
})

test('only scenery thins between the lens and the scavenger, so a close creature keeps its legs', () => {
  const light = new Lighting(new Scene(), false)
  const code = light.solid.vertexShader
  const rule = code.indexOf('p.xz*=smoothstep(1.1,2.3,gap)')
  expect(rule).toBeGreaterThan(0)
  const guard = code.lastIndexOf('#ifdef STAGE', rule)
  expect(guard).toBeGreaterThan(code.lastIndexOf('#endif', rule))
  expect(light.solid.defines.STAGE).toBeUndefined()
  expect(light.stage.defines.STAGE).toBe(1)
})
