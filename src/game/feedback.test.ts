import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { blowShown, charged, gunJammed, marks, seized } from './feedback'
import { pilot } from '../hero/hero'
import { bearing, plus, V } from './math'
import { LANCE, weapon } from './scavenger'
import { type Enemy, type Intent, idle, type Landed, Run } from './session'
import type { Kind } from '../ui/map'
import { temper } from './strains'
import { moor, village } from './surface'
import { tick } from './tick'

// The village street with nothing in it but one enemy, ahead of the scavenger and facing them.
function met(kind: Kind, far = 9) {
  const g = new Run(village(), 5)
  g.foes.length = g.stock.length = 0
  g.map.stock.length = 0
  g.local = 9
  const at = plus(g.p, 0, 0, -far)
  at.y = g.map.ground(at.x, at.z)
  const e = g.spawn(kind, at)
  e.life = e.max = 1e5
  e.yaw = bearing(e.p, g.p)
  g.camera(1)
  return { g, e }
}
// One shot of the gun at it, from wherever it is said to come, a moment after the last.
function shot(g: Run, e: Enemy, critical = false, from = g.muzzle, n = 30) {
  g.t += 0.184
  weapon(g, idle(), 0.184)
  g.hit(e, n, from, true, critical)
  return g.landed
}

test('a critical hit on the body never colours the next shot, which armour turns', () => {
  const { g, e } = met('Hunter')
  expect(shot(g, e, true)).toBe('crit')
  temper(e, 'armoured')
  const life = e.life
  expect(shot(g, e)).toBe('block')
  expect(shot(g, e, true)).toBe('block')
  expect(e.life).toBe(life)
  // The blow that takes the last of it is told from both, and then hits are hits again.
  e.shell = 1
  expect(shot(g, e, true)).toBe('break')
  expect(e.life).toBeLessThan(life)
  expect(shot(g, e)).toBe('hit')
  expect(shot(g, e, true)).toBe('crit')
  expect(shot(g, e)).toBe('hit')
})

test('the front of a Guard turns a shot, and its back, its open moments and its death do not', () => {
  const { g, e } = met('Guard')
  e.alert = true
  e.cycle = 0
  const behind = e.p.clone().multiplyScalar(2).sub(g.muzzle)
  expect(shot(g, e)).toBe('block')
  expect(shot(g, e, true)).toBe('block')
  expect(shot(g, e, false, behind)).toBe('hit')
  e.stun = 1
  expect(shot(g, e)).toBe('hit')
  e.stun = 0
  expect(shot(g, e)).toBe('block')
  e.life = 1
  expect(shot(g, e)).toBe('hit')
  expect(e.life).toBeLessThanOrEqual(0)
})

test('a Walking stone turns shots while it is watched, and a heavy shot cracks it', () => {
  const { g, e } = met('Stone')
  e.hidden = false
  e.still = true
  expect(shot(g, e)).toBe('block')
  e.cracked = true
  expect(shot(g, e)).toBe('break')
  expect(shot(g, e)).toBe('block')
  e.still = false
  expect(shot(g, e)).toBe('hit')
})

test('a guardian shot at from off its ground turns the shot, and from on it does not', () => {
  const g = new Run(moor(), 5),
    e = g.guardian!
  g.foes = [e]
  g.p.copy(e.home).z += 200
  const life = e.life
  expect(shot(g, e, true)).toBe('block')
  expect(g.strike).toBe(1)
  expect(e.life).toBe(life)
  g.p.copy(e.home).z += 12
  expect(shot(g, e)).toBe('hit')
})

test('one shot through several bodies leaves one mark, for the best of it', () => {
  const { g, e } = met('Hunter'),
    plated = g.spawn('Hunter', plus(e.p, 0, 0, -3))
  temper(plated, 'armoured')
  for (const pair of [
    [e, plated],
    [plated, e],
  ]) {
    g.strike = 0
    for (const o of pair) g.hit(o, 30, g.muzzle, true, true)
    expect(g.landed).toBe('crit')
  }
  // Drones' own shots leave none.
  g.strike = 0
  g.hit(e, 30, g.p)
  g.hit(plated, 30, g.p)
  expect(g.strike).toBe(0)
})

test('what turns the shots is explained to someone who keeps at it, once in a while and never over other news', () => {
  const { g, e } = met('Guard')
  e.alert = true
  e.cycle = 0
  const many = (n: number) => {
    for (let k = 0; k < n; k++) shot(g, e)
  }
  g.noticeLeft = 0
  g.notice = ''
  many(4)
  expect(g.notice).toBe('')
  many(1)
  expect(g.notice).toContain('front')
  g.notice = ''
  g.noticeLeft = 0
  many(60)
  expect(g.notice).toBe('')
  // A shot that gets through starts the count again, and other news is left up.
  g.t += 60
  many(1)
  e.stun = 1
  many(1)
  e.stun = 0
  many(4)
  expect(g.notice).toBe('')
  g.tell('Drone joined')
  many(3)
  expect(g.notice).toBe('Drone joined')
})

test('the charge climbs steadily to the shot and is nothing before and after it', () => {
  const { g } = met('Hunter')
  const i: Intent = idle()
  expect(charged(g)).toBe(0)
  weapon(g, { ...i, heavy: true }, 1 / 60)
  let last = charged(g),
    steps = 0
  expect(g.wind).toBe(LANCE.wind)
  while (g.wind > 0 && steps++ < 40) {
    weapon(g, i, 1 / 60)
    if (!g.wind) break
    expect(charged(g)).toBeGreaterThan(last)
    last = charged(g)
  }
  expect(last).toBeGreaterThan(0.9)
  expect(charged(g)).toBe(0)
  // A press the gun cannot answer charges nothing.
  weapon(g, { ...i, heavy: true }, 1 / 60)
  expect(charged(g)).toBe(0)
})

test('the gun is told jammed only while it is, apart from the drones, and not while a heavy shot is leaving', () => {
  const { g } = met('Hunter')
  g.foes.length = 0
  g.jam = 2
  expect(gunJammed(g)).toBe(false)
  g.jam = 0
  g.hush = 0.25
  expect(gunJammed(g)).toBe(true)
  tick(g, { ...idle(), fire: true, heavy: true })
  expect(gunJammed(g)).toBe(true)
  expect(g.wind).toBe(0)
  for (let k = 0; k < 20; k++) tick(g, idle())
  expect(gunJammed(g)).toBe(false)
  tick(g, { ...idle(), heavy: true })
  g.hush = 0.25
  expect(g.wind).toBeGreaterThan(0)
  expect(gunJammed(g)).toBe(false)
})

test('a blow the shield takes whole shows where it came from and that it did no harm', () => {
  const { g } = met('Hunter')
  g.foes.length = 0
  g.shield = 40
  const behind = plus(g.chest, 0, 0, 6),
    left = plus(g.chest, -6, 0, 0)
  g.damage(10, behind)
  expect([g.taken, g.hurt, g.hp]).toEqual(['shield', 0, g.maxHP])
  expect(blowShown(g)).toBe(1)
  expect(Math.abs(g.source)).toBeCloseTo(Math.PI, 5)
  // One that draws blood takes the mark over, even though the shield held part of it.
  g.immune = 0
  g.shield = 5
  g.damage(20, left)
  expect(g.taken).toBe('body')
  expect(g.source).toBeCloseTo(-Math.PI / 2, 5)
  expect(blowShown(g)).toBe(g.hurt)
  // And back again, while the last hurt is still fading: the new side at full strength, no new hurt.
  tick(g, idle())
  const hurt = g.hurt
  g.immune = 0
  g.shield = 40
  g.damage(10, plus(g.chest, 0, 0, 6))
  expect(g.taken).toBe('shield')
  expect(g.hurt).toBe(hurt)
  expect(blowShown(g)).toBe(1)
  for (let k = 0; k < 40; k++) tick(g, idle())
  expect(blowShown(g)).toBe(0)
  // A hit with no side to it, like a fall, points nowhere. One dodged changes nothing.
  g.immune = 0
  g.damage(10, g.p)
  expect(g.taken).toBe('')
  expect(blowShown(g)).toBe(0)
})

test('each mark is its own shape, sits round the aim and stays inside the gauges', () => {
  const kinds: Landed[] = ['hit', 'crit', 'block', 'break']
  expect(new Set(kinds.map((k) => marks[k])).size).toBe(4)
  for (const d of [...kinds.map((k) => marks[k]), seized]) {
    const n = [...d.matchAll(/-?\d+\.\d+/g)].map(Number)
    expect(n.length % 2).toBe(0)
    for (let i = 0; i < n.length; i += 2) {
      const r = Math.hypot(n[i], n[i + 1])
      expect(r).toBeGreaterThan(6)
      expect(r).toBeLessThan(27.5)
    }
  }
})

test('the gun in hand fills its coil as it charges, with no muzzle jet until it fires', () => {
  const lit = (charge: number, recoil: number) => {
    const out: string[] = []
    pilot(
      (form, _m, _c, unlit) => unlit && out.push(form),
      {
        at: new Vector3(),
        yaw: 0,
        pitch: 0,
        t: 1,
        stride: 0,
        move: 0,
        strafe: 0,
        backward: false,
        run: 0,
        airborne: false,
        fall: 0,
        land: 0,
        dash: 0,
        recoil,
        hurt: 0,
        death: 0,
        carry: 0,
        first: true,
        charge,
      },
      new V(),
    )
    return { rings: out.filter((f) => f === 'ring').length, jet: out.includes('cone') }
  }
  const idleRings = lit(0, 0).rings
  expect(lit(0.2, 0.4)).toEqual({ rings: idleRings + 1, jet: false })
  expect(lit(0.5, 0.6)).toEqual({ rings: idleRings + 2, jet: false })
  expect(lit(1, 0.8)).toEqual({ rings: idleRings + 3, jet: false })
  expect(lit(0, 1).jet).toBe(true)
})

test('the page has a style for every mark, and words for a jammed gun of its own', () => {
  const css = readFileSync(new URL('../ui/style.css', import.meta.url), 'utf8'),
    page = readFileSync(new URL('../ui/interface.ts', import.meta.url), 'utf8')
  for (const k of ['crit', 'block', 'break']) expect(css).toContain(`.strike[data-mark='${k}']`)
  expect(css).not.toContain('.strike.crit')
  // The last line of the status lines, after the one for held movement, so the others keep their places.
  const lines = /<p class="states">([\s\S]*?)<\/p>/.exec(page)![1]
  expect(lines).toEndWith('<span class="gun-jam">Gun jammed</span>')
  expect(lines.match(/<span/g)).toHaveLength(7)
  expect(page).toContain(`flag('gunJamState', this.states[6], 'on', jammed)`)
  for (const s of ['.jammed .seized', '.pad.jammed .seize', '.from.warded i', '.reticle .charge.on'])
    expect(css).toContain(s)
})
