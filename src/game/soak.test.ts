import { Area } from './ids'
import { expect, test } from 'bun:test'
import { sealed } from './arena'
import { bots, relics } from './catalog'
import { chamber } from '../world/chamber'
import { halls } from '../world/facility'
import { outcome } from '../app/flow'
import { island } from '../world/island'
import type { Landscape } from '../ui/map'
import { buy, state, take, visit } from './market'
import { V, atan2, bearing, distance, heading, hypot, plus } from './math'
import { GROUND, type Intent, Run, idle } from './session'
import { ship } from '../world/ship'
import { moor, village } from './surface'
import { deathLength, finale, tick } from './tick'

// A headless player: it walks each area's route from its start to its gate with a working fleet, fights what it
// meets, dashes and is carried by its Lift drones when it is stuck, wakes and fights each guardian, and goes on
// through the shop to the next area, as main.ts does. Every step it checks what must always hold.

const maps: (() => Landscape)[] = [village, moor, island, halls, chamber, ship]
const fleetOf = [
  'Gunner',
  'Gunner',
  'Heavy gunner',
  'Lift',
  'Lift',
  'Salvage',
  'Healer',
  'Harpoon',
  'Scatter',
  'Shield',
]
const finite = (v: V) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)
const at = (v: V) =>
  v
    .toArray()
    .map((n) => n.toFixed(1))
    .join(', ')
const R = 0.43,
  H = 1.92

// How far the scavenger could walk from where they stand along a heading, up to `len` metres: until a wall stops
// them, the ground climbs too steeply, the floor gives way to a drop, or a closed guardian's ground ends.
function feel(g: Run, a: number, len = 3.2) {
  const m = g.map,
    dir = heading(a),
    q = g.p.clone()
  let y = g.p.y
  for (let d = 0.4; d <= len; d += 0.4) {
    const x = q.x + dir.x * 0.4,
      z = q.z + dir.z * 0.4
    const c = new V(x, y, z)
    const top = m.resolve(c, R, H, 0.33)
    if (hypot(c.x - x, c.z - z) > 0.05 || top > y + 0.5) return d - 0.4
    if (m.ground(x, z) < -4.5 && m.water(x, z) < -5.5) return d - 0.4
    if (top < y - 3) return d - 0.4
    const e = sealed(g)
    if (e && hypot(x - e.home.x, z - e.home.z) > Math.min(g.outer, GROUND) - 0.5) return d - 0.4
    q.set(x, top, z)
    y = top
  }
  return len
}
// The heading that takes them nearest the target within a few metres.
function steer(g: Run, target: V) {
  const want = bearing(g.p, target)
  let best = want,
    score = Infinity
  for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, 3.14]) {
    const a = want + turn,
      far = feel(g, a)
    const end = g.p.clone().addScaledVector(heading(a), far)
    const s = distance(end, target) + (far < 0.5 ? 50 : 0) + Math.abs(turn) * 0.3
    if (s < score) {
      score = s
      best = a
    }
  }
  return best
}

interface Report {
  wrong: string[]
  areas: { area: number; seconds: number; fought: number }[]
  ended: boolean
}

function journey(seed: number): Report {
  const wrong: string[] = []
  const once = new Set<string>()
  const say = (key: string, text: string) => {
    if (once.has(key) || wrong.length > 40) return
    once.add(key)
    wrong.push(text)
  }
  const g = new Run(maps[0](), seed)
  for (const s of fleetOf) g.companion(bots.indexOf(s), g.chest)
  const areas: Report['areas'] = []
  let ended = false
  for (let area = 0; area < 6; area++) {
    const m = g.map
    expect(g.area).toBe(area)
    const e = g.guardian
    let best = g.progress,
      since = 0,
      way = g.yaw,
      fought = 0,
      fight = 0,
      woke = false,
      k = 0,
      seen = 0
    for (; k < 60 * 300; k++) {
      // Keep the scavenger and the fleet standing: the run is a walk through, not a test of skill.
      g.hp = Math.max(g.hp, 70)
      for (const d of g.fleet) if (d.hp > 0) d.hp = Math.max(d.hp, 40)
      const r = m.route(g.p.x, g.p.z)
      const onGround = e && e.life > 0 && !g.clear && distance(e.home, g.p) < GROUND - 6
      let target: V,
        aim: V | undefined,
        fire = false
      if (onGround && e) {
        // Round the guardian, neither on top of it nor far out, firing all the while.
        const out = g.p.clone().sub(e.p).setY(0)
        const far = out.length()
        out.normalize()
        target =
          far > 20
            ? e.p.clone()
            : far < 11
              ? g.p.clone().addScaledVector(out, 6)
              : g.p.clone().add(new V(-out.z * 6, 0, out.x * 6))
        aim = e.p
        fire = true
      } else {
        target =
          g.progress > m.length - 12 && (g.clear || !e)
            ? m.goal.clone()
            : // Caught in a corner, they look only as far as the next step of the way.
              m
                .along(Math.min(m.length, g.progress + (since > 2 ? 2.5 : 6)))
                .add(new V(r.x - g.p.x, 0, r.z - g.p.z).multiplyScalar(r.dist > 2 ? 1.5 : 0))
        const foe = g.nearest(g.chest, 28)
        if (foe) {
          aim = foe.p
          fire = true
        }
      }
      if (k % 8 === 0) way = steer(g, target)
      const yaw = aim ? bearing(g.eye, aim) : way
      const look = heading(yaw),
        right = new V(-look.z, 0, look.x),
        wish = heading(way)
      const stuck = since > 1.5
      const i: Intent = {
        ...idle(yaw),
        pitch: aim ? atan2(aim.y - g.eye.y, hypot(aim.x - g.eye.x, aim.z - g.eye.z)) : -0.13,
        forward: wish.dot(look),
        x: wish.dot(right),
        sprint: true,
        fire,
        jump: stuck && k % 40 === 0,
        hover: stuck,
        dodge: (stuck && k % 70 === 35) || (!!onGround && k % 150 === 0),
        heavy: !!aim && k % 200 === 0,
        // Every zoom from first person out to the farthest, and now and then a look round.
        reach: [5.07, 0, 1.4, 9][Math.floor(k / 420) % 4],
        orbit: Math.floor(k / 300) % 3 === 2 ? 1.4 * Math.sin(k / 50) : 0,
        rise: Math.floor(k / 300) % 3 === 2 ? 0.6 * Math.sin(k / 70) : 0,
      }
      const lifeBefore = e?.life ?? 0
      tick(g, i)
      if (e && e.life < lifeBefore) fought += lifeBefore - e.life
      // What must always hold.
      if (!finite(g.p) || !finite(g.velocity))
        say(`nan${area}`, `area ${area}: the scavenger's position is not a number`)
      if (g.death) {
        say(`death${area}`, `area ${area}: the scavenger died at ${at(g.p)}`)
        break
      }
      const floor = m.ground(g.p.x, g.p.z)
      if (g.p.y < floor - 0.05) say(`under${area}`, `area ${area}: under the ground at ${at(g.p)}`)
      if (g.grounded) {
        const q = g.p.clone()
        m.resolve(q, R, H, 0.33)
        if (hypot(q.x - g.p.x, q.z - g.p.z) > 0.05)
          say(
            `solid${area}${Math.round(g.p.x)},${Math.round(g.p.z)}`,
            `area ${area}: standing inside something solid at ${at(g.p)}`,
          )
      }
      // The camera is never inside a wall, a ceiling or the ground.
      const lens = g.lens
      if (m.trace(lens, plus(lens, 0, 0.01, 0), 0, true) < 1 && m.ground(lens.x, lens.z) > -5)
        say(
          `lens${area}${Math.round(lens.x / 4)},${Math.round(lens.z / 4)}`,
          `area ${area}: the camera is inside something at ${at(lens)} (scavenger at ${at(g.p)}, reach ${i.reach}, orbit ${i.orbit.toFixed(2)})`,
        )
      for (const f of g.foes) {
        if (!finite(f.p)) say(`nanfoe${area}${f.type}`, `area ${area}: a ${f.type}'s position is not a number`)
        if (f.life <= 0 || f.flying || f.boss || f.type === 'Sea' || f.hidden) continue
        const under = m.ground(f.p.x, f.p.z)
        if (under < -5 && m.water(f.p.x, f.p.z) < -5.5)
          say(`void${area}${f.type}`, `area ${area}: a ${f.type} stands over the void at ${at(f.p)}`)
        else if (f.p.y < m.floorBelow(f.p.x, f.p.y, f.p.z) + f.height - 0.6)
          say(
            `sunk${area}${f.type}`,
            `area ${area}: a ${f.type} is sunk into the ground at ${at(f.p)} (floor ${m.floorBelow(f.p.x, f.p.y, f.p.z).toFixed(2)}, centre ${f.height})`,
          )
        const foot = new V(f.p.x, f.p.y - f.height, f.p.z)
        m.resolve(foot, f.size * 0.5, f.height, 0.4)
        const into = hypot(foot.x - f.p.x, foot.z - f.p.z)
        // A wall crawler hides in the stones of its wall and lunges out of them as it wakes.
        if (into > 0.25 && !(f.type === 'Wall' && f.clock < 1.5))
          say(
            `solidfoe${area}${f.type}`,
            `area ${area}: a ${f.type} is ${into.toFixed(2)} m inside something solid at ${at(f.p)}`,
          )
      }
      for (const d of g.fleet) if (!finite(d.p)) say(`nand${area}`, `area ${area}: a drone's position is not a number`)
      for (const l of g.stock) if (!finite(l.p)) say(`nanl${area}`, `area ${area}: a pickup's position is not a number`)
      if (e) {
        if (e.alert && e.life > 0 && !woke) {
          woke = true
          if (sealed(g) !== e) say(`seal${area}`, `area ${area}: the guardian woke but its ground did not close`)
        }
        // A while of real fighting shows it can be hurt; then it is finished off so the run goes on.
        if (woke && e.life > 0) {
          fight += 1 / 60
          if (fight > 20) {
            e.guard = Infinity
            g.hit(e, e.life + 1, g.p)
          }
        }
      }
      if (g.ending) {
        ended = true
        break
      }
      if (g.transition) break
      // Stuck: pushing on along the route and getting nowhere.
      if (g.progress > best + 0.5 || onGround || g.crossing) {
        best = Math.max(best, g.progress)
        since = 0
      } else since += 1 / 60
      if (since > 8)
        say(
          `stuck${area}`,
          `area ${area}: stuck for 8 s at ${at(g.p)}, ${g.progress.toFixed(0)} of ${m.length.toFixed(0)} m along`,
        )
      seen = Math.max(
        seen,
        g.beams.length + g.rings.length + g.bursts.length + g.sounds.length + g.projectiles.length + g.hazards.length,
      )
      // main.ts plays and empties the sounds each frame.
      g.sounds.length = 0
    }
    areas.push({ area, seconds: k / 60, fought })
    if (g.death) break
    if (e) {
      if (!woke) say(`asleep${area}`, `area ${area}: the guardian never woke`)
      if (e.life > 0) say(`alive${area}`, `area ${area}: the guardian was never brought down`)
      else if (area < Area.Ship) {
        if (!g.clear) say(`clear${area}`, `area ${area}: the guardian fell but the area is not clear`)
        if (sealed(g)) say(`open${area}`, `area ${area}: its ground stayed closed after it fell`)
        if (m.seal && m.seal.top > m.seal.bottom) say(`gate${area}`, `area ${area}: the gate stayed shut`)
        if (relics[area] >= 0 && !g.counts[relics[area]])
          say(`relic${area}`, `area ${area}: no guardian's drone joined`)
      }
      if (fought <= 0) say(`hurt${area}`, `area ${area}: twenty seconds of fighting never hurt the guardian`)
    }
    if (seen > 900)
      say(`lists${area}`, `area ${area}: ${seen} beams, rings, bursts, sounds, rounds and hazards at once`)
    if (area === Area.Ship) break
    if (!g.transition) {
      say(
        `gate${area}x`,
        `area ${area}: never went through the gate (${g.progress.toFixed(0)} of ${m.length.toFixed(0)} m)`,
      )
      break
    }
    // The shop, as main.ts opens it: take a drone and what the cells buy, then on to the next area.
    const v = visit(g, () => 0.37)
    if (v.choice.length) take(g, v, v.choice[0])
    for (const t of v.shelf) if (state(t, g) === 'ready') buy(g, v, t)
    const alive = g.fleet.filter((d) => d.hp > 0).length,
      u = g.u.slice()
    g.enter(maps[area + 1]())
    if (g.fleet.filter((d) => d.hp > 0).length !== alive)
      say(`carry${area}`, `area ${area + 1}: the fleet was not carried in`)
    if (g.u.join() !== u.join()) say(`ups${area}`, `area ${area + 1}: upgrades were not carried in`)
    if (g.fleet.some((d) => d.p.distanceTo(g.p) > 4)) say(`left${area}`, `area ${area + 1}: a drone was left behind`)
  }
  if (ended) {
    for (let k = 0; k < 60 * (finale + 1) && outcome('play', g) !== 'end'; k++) tick(g, idle())
    if (outcome('play', g) !== 'end') wrong.push('the ending never ended the run')
  } else wrong.push('the core never fell')
  return { wrong, areas, ended }
}

test('a scripted run walks every area start to gate, fights each guardian and ends, and nothing breaks on the way', () => {
  // SOAK_SEEDS=1,2,3 runs others.
  for (const seed of (process.env.SOAK_SEEDS ?? '11,29').split(',').map(Number)) {
    const r = journey(seed)
    if (process.env.SOAK_SEEDS) console.log(seed, r.wrong, r.areas.map((a) => a.seconds.toFixed(0)).join(' '))
    else expect(r.wrong).toEqual([])
    expect(r.ended).toBe(true)
    expect(r.areas.map((a) => a.area)).toEqual([0, 1, 2, 3, 4, 5])
  }
}, 240000)

test('death ends the run and a new run starts clean', () => {
  const g = new Run(moor(), 3)
  g.damage(1e6, g.p)
  expect(g.death).toBeGreaterThan(0)
  for (let k = 0; k < 60 * (deathLength + 0.5); k++) tick(g, idle())
  expect(outcome('play', g)).toBe('death')
  const h = new Run(village(), 3)
  expect(h.area).toBe(0)
  expect(h.fleet.length).toBe(0)
  expect(h.death).toBe(0)
  expect(h.hp).toBe(h.maxHP)
})
