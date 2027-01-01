import { Area, Bot, Up } from './ids'
import { recall } from './blight'
import { bots, exclusive, relic, upgrades } from './catalog'
import { mind } from './elite'
import { BITE, FULL } from './oddities'
import { TOP } from './levels'
import { GROWN, type Strain, strains } from './strains'
import type { Counter } from './market'
import type { Camp, Kind, Landscape } from '../ui/map'
import { cos, hypot, sin, TAU, V } from './math'
import { bodies, type Drone, type Enemy, type Loot, Run, TOUGH } from './session'

// The run in play, kept in the browser so that closing the tab does not lose it. It holds one run and only while that
// run lasts: a death, the ending or Start over removes it (main.ts), so nothing carries over from one run to the next.
// What is gone in a moment anyway (shots in the air, blasts, an attack half made) is left out.

export const KEY = 'final-swarm-run'
/** Raised when an older save could no longer be read rightly, such as when the catalog's order changes. */
const VERSION = 1

/** What a run needs kept that the run itself does not hold. */
export interface Beside {
  // The crossings shopped at, and the shop's wares while it is open.
  seen: number[]
  visit?: Counter
  // The tutorial's step, and whether it has been taught to the end.
  lesson?: number
  practice?: number
  taught: boolean
}
export interface Kept extends Beside {
  g: Run
}

const scalars = ['t', 'local', 'hp', 'shield', 'cells', 'scrap', 'wave', 'pack', 'ward', 'lanceCd'] as const
// Optional so a run from before these were kept is still playable.
const condition = ['spare', 'stamina', 'heat', 'dodgeCd', 'shieldDelay', 'chill', 'jam', 'reach', 'pitch'] as const
const traits = [
  'yaw',
  'life',
  'max',
  'alert',
  'hidden',
  'guard',
  'swarm',
  'roused',
  'floor',
  'cd',
  'cool',
  'phase',
  'cycle',
  'seed',
] as const
type Data = Record<string, unknown>

const cut = (n: number) => Math.round(n * 1000) / 1000
// Rounding a living actor down to zero would make the whole save unreadable.
const life = (n: number) => Math.max(0.001, cut(n))
const spot = (p: V) => [cut(p.x), cut(p.y), cut(p.z)]
// Enough of a place to tell that an update has rebuilt it since.
const sign = (m: Landscape) => [cut(m.length), m.stock.length, m.camps.length, m.blocks.length].join()
// A run is carried through two kinds of rebuilding rather than begun again. One is a single new find: the
// Retriever's wreck, on the moor and in the halls.
const ADDED: [area: number, from: string, to: string][] = [
  [Area.Moor, '615.234,45,47,743', '615.234,46,47,743'],
  [Area.Halls, '413.312,31,20,365', '413.312,32,20,365'],
]
const added = (s: Data, m: Landscape) =>
  ADDED.some(([area, from, to]) => m.area === area && s.sign === from && sign(m) === to)
const wreck = (m: Landscape) => m.stock.find(([, , kind, n]) => kind === 'Repair' && n === Bot.Retriever)!
// The other is the moor's: its three harvesters became six, with nothing that stood there before moved. Both ends are
// named, so once either is not this moor the rule for any other rebuilt place holds. `camps` and `rigs` are how many there were: the new ones come after them.
const GREW = { area: 1, from: '615.234,45,44,736', to: '615.234,46,47,743', camps: 44, rigs: 3 }
const grew = (s: Data, m: Landscape) => m.area === GREW.area && s.sign === GREW.from && sign(m) === GREW.to

/** The run as text, or nothing if there is no run to go back to. */
export function keep(g: Run, beside: Beside): string | undefined {
  if (g.death || g.ending || g.hp <= 0 || !g.t) return undefined
  const m = g.map
  const flying = g.fleet.filter((d) => d.hp > 0)
  const drone = (d: Drone) => [
    d.type,
    life(d.hp),
    cut(d.shield),
    d.hacked ? 1 : 0,
    cut(d.cd),
    d.level,
    d.type === Bot.Fixer ? cut(mind(d).left) : 0,
  ]
  return JSON.stringify({
    version: VERSION,
    area: g.area,
    sign: sign(m),
    ...Object.fromEntries(scalars.map((k) => [k, cut(g[k])])),
    hp: life(g.hp),
    ...Object.fromEntries(condition.map((k) => [k, cut(g[k])])),
    tired: g.tired,
    hot: g.hot,
    trod: [...g.trod],
    survey: g.survey.keep(),
    met: [...g.met],
    kills: g.kills,
    clear: g.clear,
    tough: TOUGH,
    // In the air, on a ladder or dragged out over the sea, the last ground stood on is where the run goes on from.
    p: spot(g.grounded && !g.climbing && m.floorBelow(g.p.x, g.p.y + 0.4, g.p.z) > g.p.y - 0.6 ? g.p : g.safe),
    yaw: cut(g.yaw),
    u: g.u,
    offered: g.offered,
    claimed: g.claimed,
    fleet: flying.map(drone),
    hold: g.hold.map(drone),
    stock: g.stock.map((l) => [l.kind, l.n, spot(l.p), l.placed ? 1 : 0, cut(l.age)]),
    camps: g.camps.map((c: Camp) => m.camps.indexOf(c)),
    foes: g.foes
      .filter((e) => e.life > 0 && !e.tame)
      .map((e) => ({
        type: e.type,
        boss: e.boss,
        p: spot(e.p),
        home: spot(e.home),
        strain: e.strain,
        shell: e.shell && cut(e.shell),
        half: e.half,
        loot: e.loot,
        fled: e.fled,
        guise: e.guise,
        bare: e.bare,
        belly: e.belly?.filter((d) => d.snared && flying.includes(d)).map((d) => flying.indexOf(d)),
        ...Object.fromEntries(traits.map((k) => [k, typeof e[k] === 'number' ? cut(e[k] as number) : e[k]])),
        life: life(e.life),
      })),
    beside,
  })
}

const number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const whole = (v: unknown, below: number): v is number => number(v) && Number.isInteger(v) && v >= 0 && v < below
function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Unreadable save')
}
function list(v: unknown): unknown[] {
  check(Array.isArray(v))
  return v
}
function vector(v: unknown) {
  const [x, y, z] = list(v)
  check(number(x) && number(y) && number(z))
  return new V(x, y, z)
}
const indices = (v: unknown, below: number) =>
  list(v).map((n) => {
    check(whole(n, below))
    return n
  })

/** The run a save holds, or nothing if there is none or it cannot be read. */
export function restore(text: string | null, maps: (() => Landscape)[]): Kept | undefined {
  if (!text) return undefined
  try {
    return read(JSON.parse(text) as Data, maps)
  } catch {
    return undefined
  }
}

function read(s: Data, maps: (() => Landscape)[]): Kept {
  check(s && s.version === VERSION && whole(s.area, maps.length))
  const m = maps[s.area](),
    g = new Run(m)
  for (const k of scalars) {
    const n = s[k]
    check(number(n) && n >= (k === 'wave' ? -60 : 0))
    g[k] = n
  }
  check(g.hp > 0 && g.t > 0 && typeof s.clear === 'boolean' && number(s.yaw))
  const u = indices(s.u, 1000)
  // Upgrades added since are ones this run has none of yet.
  check(u.length <= upgrades.length)
  g.u = upgrades.map((_, n) => u[n] ?? 0)
  for (const k of condition) {
    const n = s[k]
    if (n === undefined) continue
    check(number(n) && (k === 'pitch' || k === 'shieldDelay' || n >= 0))
    g[k] = n
  }
  check(whole(g.spare, g.u[Up.TwoHeavyShots] + 1) && g.stamina <= 1 && g.reach <= 9 && Math.abs(g.pitch) <= 1.3)
  g.hot = s.hot === true
  g.tired = s.tired === true
  for (const kind of list(s.met ?? [])) {
    check(typeof kind === 'string' && (Object.hasOwn(bodies, kind) || Object.hasOwn(strains, kind)))
    g.met.add(kind as Strain | Kind)
  }
  g.offered = indices(s.offered, bots.length)
  g.claimed = indices(s.claimed, maps.length)
  // Not in saves from before it was counted.
  if (s.kills !== undefined) [g.kills] = indices([s.kills], 1e6)

  const drones = (v: unknown) =>
    list(v).map((d) => {
      // Saves from before drones had levels hold none.
      const [type, hp, shield, hacked, cd, level = 1, rescue = 0] = list(d)
      check(
        whole(type, bots.length) && number(hp) && number(shield) && number(cd) && whole(level, TOP + 1) && level > 0,
      )
      check(number(rescue) && rescue >= 0 && hp >= 0)
      return { type, hp: life(hp), shield, hacked: !!hacked, cd, level, rescue }
    })
  // The hold is filled by hand: a drone made while a slot is free would fly.
  const flying = drones(s.fleet),
    stowed = drones(s.hold)
  for (const { rescue, ...d } of [...flying, ...stowed]) {
    const made = g.companion(d.type, new V(g.p.x, g.p.y + 2, g.p.z), d.hacked)
    Object.assign(made, d)
    if (rescue && d.type === Bot.Fixer) mind(made).left = rescue
  }
  const all = [...g.fleet, ...g.hold].sort((a, b) => a.uid - b.uid)
  g.fleet = all.slice(0, flying.length)
  g.hold = all.slice(flying.length)
  g.counts = bots.map((_, n) => g.fleet.filter((d) => d.type === n).length)
  g.ward = s.ward as number

  g.clear = s.clear
  if (g.clear) {
    g.foes = []
    g.guardian = undefined
    g.door = 1
    if (m.seal) m.seal.top = m.seal.bottom - 1
  }
  // A place rebuilt by an update is begun again from its start, with everything the run owns.
  if (s.sign === sign(m)) place(g, m, s)
  else if (added(s, m)) {
    place(g, m, s)
    g.lay(wreck(m))
  } else if (grew(s, m)) {
    place(g, m, s, GREW.camps)
    enlarge(g, m)
  }
  recall(g)
  g.safe.copy(g.p)
  g.flightBase = g.p.y
  for (const d of g.fleet) if (!d.snared) d.p.copy(g.p).y += 2
  // A moment to find their feet, if they left in the middle of a fight.
  g.immune = 2
  g.camera(1)

  const b = s.beside as Data
  check(b && typeof b === 'object')
  return {
    g,
    seen: indices(b.seen, maps.length),
    visit: b.visit === undefined ? undefined : shop(b.visit as Data, g),
    lesson: b.lesson === undefined ? undefined : indices([b.lesson], 1000)[0],
    practice: b.practice === undefined ? undefined : indices([b.practice], 32)[0],
    taught: b.taught === true,
  }
}

function place(g: Run, m: Landscape, s: Data, camps = m.camps.length) {
  for (const cell of list(s.trod ?? [])) {
    check(typeof cell === 'string' && /^-?\d+,-?\d+$/.test(cell))
    g.trod.add(cell)
  }
  g.p.copy(vector(s.p))
  g.survey.restore(s.survey, g.p)
  g.yaw = s.yaw as number
  g.progress = m.route(g.p.x, g.p.z).along
  g.camps = indices(s.camps, camps).map((i) => m.camps[i])
  g.stock = list(s.stock).map((l) => {
    const [kind, n, p, placed, age] = list(l)
    check(
      [
        'Upgrade',
        'Repair',
        'Build',
        'Trade',
        'Hack',
        'Scrap',
        'Cell',
        'Buy',
        'Slot',
        'Tune',
        'Alarm',
        'Siege',
        'Pick',
      ].includes(kind as string) &&
        number(n) &&
        number(age),
    )
    // What it gives, for those that give one thing out of a list.
    if (kind === 'Upgrade' || kind === 'Pick' || kind === 'Buy') check(whole(n, upgrades.length))
    if (kind === 'Build' || kind === 'Hack') check(whole(n, bots.length))
    return { kind: kind as Loot['kind'], n, p: vector(p), age, uid: ++g.uid, placed: !!placed || undefined }
  })
  const tough = s.tough ?? 1
  check(number(tough) && tough > 0)
  if (tough < TOUGH) g.tell('The machines are tougher now', 5)
  g.foes = []
  g.guardian = undefined
  for (const v of list(s.foes)) {
    const f = v as Data
    check(f && Object.hasOwn(bodies, f.type as string) && typeof f.boss === 'boolean')
    const e = g.spawn(f.type as Kind, vector(f.home), f.boss)
    e.p.copy(vector(f.p))
    e.home.copy(vector(f.home))
    for (const k of traits) {
      const was = e[k as keyof Enemy],
        now = f[k]
      if (k === 'floor' ? now === undefined : false) continue
      check(k === 'floor' ? number(now) : typeof now === typeof was && (typeof now !== 'number' || number(now)))
      ;(e as unknown as Data)[k] = now
    }
    if (f.strain !== undefined) {
      check(Object.hasOwn(strains, f.strain as string))
      e.strain = f.strain as Strain
      e.size *= GROWN
      if (number(f.shell)) e.shell = f.shell
    }
    if (f.half === true) {
      e.half = true
      e.size *= 0.7
    }
    if (e.type === 'Crate' && f.loot !== undefined) {
      check(whole(f.loot, BITE + 1) && number(f.fled))
      e.loot = f.loot
      e.fled = f.fled
    }
    if (e.type === 'Traitor' && f.guise !== undefined) {
      check(whole(f.guise, bots.length) && number(f.bare))
      e.guise = f.guise
      e.bare = f.bare
    }
    if (e.type === 'Snapper' && f.belly !== undefined) {
      const slots = indices(f.belly, g.fleet.length)
      check(slots.length <= FULL)
      e.belly = slots.map((i) => {
        const d = g.fleet[i]
        check(!d.snared && !relic(d.type))
        d.snared = true
        d.p.copy(e.p)
        return d
      })
    }
    // Left before an update made the machines tougher: as hurt as they were, with the health they would have now.
    const more = (TOUGH / tough) * (e.type === 'Core' && s.tough === undefined ? bodies.Core[0] / 48000 : 1)
    for (const k of ['life', 'max', 'guard'] as const) e[k] *= more
    check(e.life > 0)
    e.aim = e.yaw
    // A guardian caught in the middle of a leap comes down where it was: the leap itself is not kept.
    if (e.boss && e.mobile && !e.flying) {
      const floor = m.floorBelow(e.p.x, e.p.y, e.p.z)
      if (floor > -4 && e.p.y - e.height > floor + 0.5) e.p.y = floor + e.height
    }
    e.from.copy(e.p)
    e.target.copy(e.p)
    if (e.boss) g.guardian = e
  }
  // An area is either cleared or its guardian lives; anything else could never be left.
  check(g.clear || g.guardian)
}

// Takes a run placed on the moor of three harvesters into the moor of six. With all three freed it is finished there:
// the new ones count as freed too, so the crate is not paid twice and the guardian stays as weak as it was. Otherwise
// the new ones are still to come.
function enlarge(g: Run, m: Landscape) {
  g.lay(wreck(m))
  recall(g)
  const fresh = g.rigs.slice(GREW.rigs)
  const working = g.rigs.slice(0, GREW.rigs).some((r) => r.freed < 0)
  if (working) g.camps.push(...m.camps.slice(GREW.camps))
  // A find where a stack of cut peat now stands lies on top of it.
  for (const l of g.stock)
    if (fresh.some((r) => hypot(r.x - l.p.x, r.z - l.p.z) < 14))
      l.p.y = Math.max(l.p.y, m.floorBelow(l.p.x, l.p.y + 1.3, l.p.z) + 0.58)
  // Nobody is left inside a stack, or under the feet of a harvester. Anyone else stays exactly where they stood.
  const near = working ? fresh : []
  const open = (p: V) => {
    const q = p.clone(),
      top = m.resolve(q, 0.43, 1.92, 0.33)
    return hypot(q.x - p.x, q.z - p.z) < 0.01 && top < p.y + 0.33 && near.every((r) => hypot(r.x - p.x, r.z - p.z) > 6)
  }
  if (!fresh.some((r) => hypot(r.x - g.p.x, r.z - g.p.z) < 14) || open(g.p)) return
  for (let out = 0.5; out < 16; out += 0.5)
    for (let i = 0; i < 24; i++) {
      const x = g.p.x + out * cos((i * TAU) / 24),
        z = g.p.z + out * sin((i * TAU) / 24),
        q = new V(x, m.ground(x, z), z)
      if (q.y < m.water(x, z) || Math.abs(q.y - g.p.y) > 0.6 + out * 0.5 || !open(q)) continue
      g.p.copy(q)
      g.progress = m.route(x, z).along
      return
    }
}

function shop(v: Data, g: Run): Counter {
  check(v && v.at === g.area && number(v.taken) && number(v.kept))
  const choice = indices(v.choice, bots.length)
  check(choice.length <= 3 && choice.every(exclusive) && (v.taken === -1 || choice.includes(v.taken)))
  const [scrap, cells] = indices(v.paid, 1000)
  check(cells !== undefined)
  const shelf = list(v.shelf).map((x) => {
    const t = x as Data
    check(t && whole(t.n, upgrades.length) && whole(t.price, 1000) && whole(t.bought, 1000) && number(t.got))
    return { n: t.n, price: t.price, repeat: t.repeat === true, bought: t.bought, got: t.got }
  })
  const visit: Counter = { at: g.area, choice, taken: v.taken, shelf, paid: [scrap, cells], kept: v.kept }
  // A bad or old page must never let a visit skip the choice, or take it twice.
  if (v.taken >= 0 || !choice.length) {
    if (v.page === 'bay' || v.page === 'wares') visit.page = v.page
  } else if (v.page === 'drone' || v.page === 'story') {
    visit.page = v.page
    if (v.page === 'drone' && whole(v.want, choice.length)) visit.want = v.want
  }
  return visit
}
