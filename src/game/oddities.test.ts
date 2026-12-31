import { Bot } from './ids'
import { expect, test } from 'bun:test'
import { distance, plus } from './math'
import { bots } from './catalog'
import { stow } from './loadout'
import { DIGEST, magnetic, odd, watched } from './oddities'
import type { Kind } from '../ui/map'
import { idle, type Intent, Run } from './session'
import { village } from './surface'
import { step, tick } from './tick'

// Each odd kind keeps its own rule, checked in the village street with nothing else about.
function met(kind: Kind, far = 10, side = 0) {
  const g = new Run(village(), 5)
  g.foes.length = g.stock.length = 0
  g.map.stock.length = 0
  g.local = 9
  const at = plus(g.p, side, 0, -far)
  at.y = g.map.ground(at.x, at.z)
  const e = g.spawn(kind, at)
  g.camera(1)
  return { g, e }
}
const run = (g: Run, s: number, i: Partial<Intent> = {}, each?: () => void) => {
  for (let k = 0; k < s / step; k++) {
    tick(g, { ...idle(), ...i }, step)
    each?.()
  }
}

test('a Cave listener does not notice a scavenger who stands still, and comes for a shot', () => {
  const { g, e } = met('Listener', 14)
  run(g, 3)
  expect(e.alert).toBe(false)
  run(g, 0.1, { fire: true })
  expect(e.alert).toBe(true)
  expect(e.heard!.distanceTo(g.chest)).toBeLessThan(1)
})
test('a Cave listener charges the sound, not the scavenger, and falls over what is not there', () => {
  const { g, e } = met('Listener', 12)
  run(g, 0.1, { fire: true })
  // Gone from the spot without a sound: moved there by hand.
  g.p.x += 7
  g.safe.copy(g.p)
  const hp = g.hp
  let fell = false
  run(g, 3, {}, () => (fell ||= e.stun > 1))
  expect(fell).toBe(true)
  expect(g.hp).toBe(hp)
})
test('a Cave listener hits whoever stays where the sound was', () => {
  const { g } = met('Listener', 12)
  const hp = g.hp
  run(g, 0.1, { fire: true })
  run(g, 3)
  expect(g.hp).toBeLessThan(hp)
})
test('the drones leave a Cave listener alone until the scavenger has struck it', () => {
  const { g, e } = met('Listener', 12)
  expect(g.nearest(g.chest, 30)).toBeUndefined()
  g.hit(e, 5, g.p, true)
  expect(g.nearest(g.chest, 30)).toBe(e)
})
test('a Walking stone stands while it is looked at and closes in when it is not', () => {
  const { g, e } = met('Stone', 8)
  run(g, 1)
  expect(e.hidden).toBe(false)
  const at = e.p.clone(),
    turned = e.yaw
  run(g, 2)
  expect(watched(g, e)).toBe(true)
  expect(e.p.distanceTo(at)).toBeLessThan(0.01)
  expect(e.yaw).toBe(turned)
  const hp = g.hp
  let near = 99
  run(g, 3.5, { yaw: Math.PI }, () => (near = Math.min(near, distance(e.p, g.p))))
  expect(near).toBeLessThan(3)
  expect(g.hp).toBeLessThan(hp)
})
test('a stone that is looked at shrugs off the gun, but not a heavy shot', () => {
  const { g, e } = met('Stone', 8)
  run(g, 1)
  let life = e.life
  g.hit(e, 50, g.p, true)
  expect(life - e.life).toBeCloseTo(15, 3)
  life = e.life
  e.cracked = true
  g.hit(e, 50, g.p, true)
  expect(life - e.life).toBeGreaterThan(50)
})
test('a Drone snapper swallows a drone, and killing it gives the drone back', () => {
  const { g, e } = met('Snapper', 9)
  const d = g.companion(Bot.Healer, g.chest)!
  run(g, 5)
  expect(e.belly).toEqual([d])
  expect(d.snared).toBe(true)
  g.immune = 9
  g.hit(e, 1e6, g.p, true)
  expect(d.snared).toBe(false)
  expect(d.hp).toBeGreaterThan(g.botHealth * 0.3)
  run(g, 1)
  expect(g.fleet).toContain(d)
})
test('a drone left inside a Drone snapper is lost', () => {
  const { g, e } = met('Snapper', 9)
  const d = g.companion(Bot.Healer, g.chest)!
  g.immune = 99
  run(g, 5 + DIGEST + 2)
  expect(d.hp).toBeLessThanOrEqual(0)
  expect(e.belly).toEqual([])
})

test('getting clear of a sleeping snapper never strands the drone out of play', () => {
  const { g, e } = met('Snapper', 9)
  const d = g.companion(Bot.Healer, g.chest)
  run(g, 5)
  expect(d.snared).toBe(true)
  e.p.z -= 160
  run(g, 0.1)
  expect(g.foes).not.toContain(e)
  expect(d.snared).toBe(false)
})
test('the gun is dead in sight of a Gun jammer, and works while its magnet cools', () => {
  const { g, e } = met('Jammer', 12)
  g.immune = 99
  run(g, 0.5)
  const heat = () => {
    g.heat = 0
    run(g, 0.4, { fire: true })
    return g.heat
  }
  expect(magnetic(e)).toBe(true)
  expect(heat()).toBe(0)
  let cooled = false
  run(g, 10, {}, () => {
    if (!cooled && (e.special ?? 0) < -0.3) {
      cooled = true
      expect(g.hush).toBe(0)
    }
  })
  expect(cooled).toBe(true)
})
test('drones can kill a Gun jammer', () => {
  const { g, e } = met('Jammer', 12)
  g.immune = 99
  for (let i = 0; i < 4; i++) g.companion(Bot.Gunner, g.chest)
  const life = e.life
  run(g, 4)
  expect(e.life).toBeLessThan(life)
})
test('a False crate waits, bites off scrap, runs, and pays back double', () => {
  const { g, e } = met('Crate', 6)
  g.scrap = 100
  run(g, 1.5)
  expect(e.hidden).toBe(true)
  g.p.z -= 3.2
  run(g, 1.6)
  expect(e.loot).toBe(40)
  expect(g.scrap).toBe(60)
  const near = distance(e.p, g.p)
  run(g, 1.5)
  expect(distance(e.p, g.p)).toBeGreaterThan(near + 4)
  g.hit(e, 1e6, g.p, true)
  expect(g.scrap).toBe(140)
})
test('a Straw double never fires first, and answers a shot with a shot', () => {
  const { g } = met('Double', 12)
  let shots = 0
  const count = () => (shots = Math.max(shots, g.projectiles.length))
  run(g, 4, {}, count)
  expect(shots).toBe(0)
  run(g, 0.05, { fire: true }, count)
  run(g, 1, {}, count)
  expect(shots).toBe(1)
})

test('a Traitor drone lies wrecked until it is come to, joins the swarm, and shoots from behind', () => {
  const { g, e } = met('Traitor', 12)
  run(g, 1)
  expect([e.alert, e.hidden]).toEqual([false, true])
  g.p.copy(plus(e.p, 0, 0, 3))
  run(g, 0.5)
  expect([e.alert, e.hidden]).toEqual([true, true])
  // With the swarm, out of the drones' sights, and as whole as they are.
  run(g, 4)
  expect(distance(e.p, g.p)).toBeLessThan(5)
  expect(g.nearest(g.chest, 30)).toBeUndefined()
  let shots = 0
  run(g, 5, {}, () => (shots = Math.max(shots, g.projectiles.length)))
  expect(shots).toBeGreaterThan(0)
  expect(g.met.has('Traitor')).toBe(true)
  // Seen for what it is, for a while; then one of the swarm again.
  let hid = 0
  g.hp = 1e6
  run(g, 9, {}, () => (hid += +e.hidden))
  expect(hid).toBeGreaterThan(0)
})

test('a Traitor drone that is seen through can be shot before it turns', () => {
  const { g, e } = met('Traitor', 3)
  run(g, 1.5)
  expect([e.alert, e.hidden]).toEqual([true, true])
  // Looked straight at, and fired on.
  const was = e.life
  g.viewYaw = Math.atan2(e.p.x - g.eye.x, g.eye.z - e.p.z)
  g.viewPitch = Math.atan2(e.p.y - g.eye.y, Math.hypot(e.p.x - g.eye.x, e.p.z - g.eye.z))
  g.recoil = 1
  odd(g, e, step)
  expect(e.hidden).toBe(false)
  expect(e.life).toBeLessThan(was)
})

test('no drone of any kind picks out a Cave listener the scavenger has not struck', () => {
  for (const type of bots.keys()) {
    const { g, e } = met('Listener', 12)
    e.life = e.max = 1e6
    g.companion(type, g.chest)
    // In a fight, which is when some of them act.
    run(g, 6, {}, () => {
      g.fight = 3
      g.immune = 1
    })
    expect([bots[type], e.max - e.life]).toEqual([bots[type], 0])
  }
}, 240000)
test('a drone taken out as a Snapper reels it in is not swallowed', () => {
  const { g, e } = met('Snapper', 9),
    d = g.companion(0, g.chest)
  let held = false
  run(g, 12, {}, () => {
    g.immune = 1
    if (held || !d.snared || e.locked !== d) return
    held = true
    g.notice = ''
    stow(g, d)
    g.hold.length = 0
  })
  expect(held).toBe(true)
  expect(g.notice).not.toContain('swallowed')
  expect(e.belly?.length ?? 0).toBe(0)
})
