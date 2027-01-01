import { Area, Bot, Up } from './ids'
import { bonus, team } from './teams'
import { Survey } from './survey'
import { bots, upgrades, bosses, cost, crateBonus, given, guardianDrone, relic, relics, SLOTS } from './catalog'
import { close, handful, ring } from './alarm'
import { free, starved, type Rig, rigsOf } from './blight'
import { forget, mind } from './elite'
import { disgorge, glance, repay, slips } from './oddities'
import { fallen, named, shell, type Strain } from './strains'
import { better, FRAIL, mastered, spentOn, trick, weight } from './levels'
import type { Order, Press } from './orders'
import { astray, recallRetriever, type Trip } from './retriever'
import { blastShare } from './stacks'
import { cache, type Spoils, spoils } from './spoils'
import { FollowCamera } from '../render/follow'
import { ENTRANCE, remains } from './showdown'
import type { Spot } from './footing'
import type { Cache, Camp, Kind, Ladder, Landscape, Stock } from '../ui/map'
import { V, PI, max, min, cos, sin, distance, clamp, plus, bearing, seeded, heading, TAU } from './math'

// A guardian's ground: it wakes only for a scavenger within this far of its home and is only hurt from there.
// Once it wakes the ground closes round the fight until it falls (arena.ts).
export const GROUND = 57
// How hard the whole run is, set here in one place. How hard every enemy and guardian hits:
export const BITE = 2.4
// how much more health they have than `bodies` says:
export const TOUGH = 1.7
// and how much sooner an enemy that is no guardian attacks again.
export const EAGER = 1.5
// How long a run goes between one strengthening of the machines and the next, in seconds.
export const SURGE = 300
// How many times that happens.
const SURGES = 12

export interface Intent {
  x: number
  forward: number
  yaw: number
  pitch: number
  sprint: boolean
  jump: boolean
  hover: boolean
  dodge: boolean
  fire: boolean
  heavy: boolean // the lance, pressed
  order?: Press // an order to the drones, pressed
  interact: boolean
  touch: boolean
  reach: number // wanted camera distance; 0 is first person
  orbit: number // camera swung round the scavenger, radians from behind
  rise: number // and tilted, radians
}
// A flyer's body is a ball of its hit radius. Its centre is kept that far, and a margin for its hover's bob, above
// the ground under it and above the ground round it where a hillside rises beside it, and it is pushed out of
// solid cover as the scavenger is. Run at its spawn and after every frame's moves, whatever it is doing.
const airGap = 0.35
const airRings = [0.35, 0.7, 0.9, 1].map((s) => [s, Math.sqrt(1 - s * s)])
export function clearOfGround(m: Landscape, e: Enemy) {
  if (!e.flying) return
  const r = e.size,
    p = e.p
  const feet = plus(p, 0, -r)
  const top = m.resolve(feet, r, r * 2, r * 0.6)
  p.x = feet.x
  p.z = feet.z
  let floor = top,
    low = top + r
  for (const [s, rise] of airRings)
    for (let i = 0; i < 16; i++) {
      const a = i * (PI / 8) + s,
        ground = m.ground(p.x + cos(a) * s * r, p.z + sin(a) * s * r)
      floor = max(floor, ground)
      low = max(low, ground + rise * r)
    }
  e.floor = floor
  if (p.y < low + airGap) p.y = low + airGap
}
export function idle(yaw = 0): Intent {
  return {
    x: 0,
    forward: 0,
    yaw,
    pitch: -0.13,
    sprint: false,
    jump: false,
    hover: false,
    dodge: false,
    fire: false,
    heavy: false,
    interact: false,
    touch: false,
    reach: 5.07,
    orbit: 0,
    rise: 0,
  }
}

export type Sound =
  | 'step'
  | 'splash'
  | 'metal'
  | 'leap'
  | 'land'
  | 'dash'
  | 'ready'
  | 'hover'
  | 'fire'
  | 'hit'
  | 'crit'
  | 'armor'
  | 'hot'
  | 'cool'
  | 'hurt'
  | 'break'
  | 'fall'
  | 'pickup'
  | 'open'
  | 'online'
  | 'deny'
  | 'target'
  | 'explode'
  | 'blast'
  | 'burst'
  | 'alarm'
  | 'screech'
  | 'snarl'
  | 'swing'
  | 'shock'
  | 'grind'
  | 'freeze'
  | 'suck'
  | 'latch'
  | 'warp'
  | 'block'
  | 'heal'
  | 'lift'
  | 'lightShot'
  | 'heavyShot'
  | 'lance'
  | 'zap'
  | 'droneLost'
  | 'hack'
  | 'door'
  | 'shift'
  | 'collapse'
  | 'death'
  | 'breach'
  | 'silence'
export type Cue = { kind: Sound; p: V; volume: number }
export type Loot = {
  p: V
  kind: Stock
  n: number
  age: number
  uid: number /** Put there by the place itself, not dropped: it never fades. */
  placed?: boolean
  // Until when Retrievers leave it alone, having found no way to it.
  spurned?: number
}
type Beam = { a: V; b: V; via?: V; c: number; width: number; duration: number; life: number }
type Burst = { p: V; c: number; n: number; force: number }
type Ring = { p: V; c: number; radius: number; life: number; duration: number }
export type Round = {
  p: V
  v: V
  damage: number
  life: number
  radius: number
  style: 'heat' | 'ice' | 'acid' | 'shard'
  // Fired by a guardian: it wears a Barrier down twice as fast, and a Picket takes longer to recover.
  heavy?: boolean
  // Who fired it.
  by?: string
}
export type Hazard = {
  kind: 'blast' | 'ray' | 'wall' | 'wave' | 'sweep'
  from: V
  to: V
  radius: number
  power: number
  warn: number
  age: number
  duration: number
  hit: boolean
  angle: number
  // Whose it is, for the screen that says what ended the run.
  by?: string
  // A regular enemy's: no line is drawn before it fires.
  quiet?: boolean
  // Runs along the ground: a jump clears it.
  low?: boolean
}
export type Attack =
  | 'none'
  | 'volley'
  | 'bite'
  | 'drill'
  | 'lunge'
  | 'dive'
  | 'cut'
  | 'crush'
  | 'spray'
  | 'rebuild'
  | 'jam'
  | 'grip'
  | 'stomp'
  | 'leap'
  | 'spit'
  | 'burrow'
  | 'call'
  | 'turret'
  | 'rake'
  | 'close'
  | 'flood'
  | 'rush'
  | 'blades'
  | 'pulse'
  | 'nova'
export interface Enemy {
  type: Kind
  uid: number
  boss: boolean
  p: V
  home: V
  size: number
  height: number
  yaw: number
  life: number
  max: number
  alert: boolean
  hidden: boolean
  mobile: boolean
  stun: number
  pin: number
  slow: number
  // What a guardian can still lose before its plating sheds the rest.
  guard: number
  // How far a guardian's life has been scaled to the swarm that woke it.
  swarm: number
  // Whether it has been roused before: its alarm sounds only the first time.
  roused: boolean
  hurt: number
  died: number
  flying: boolean
  // A flyer's highest ground under its body (clearOfGround): where it comes down when it dies.
  floor?: number
  stride: number
  move: number
  clock: number
  cd: number
  cool: number
  phase: number
  cycle: number
  action: Attack
  elapsed: number
  windup: number
  duration: number
  from: V
  target: V
  special: number
  dashHit: boolean
  locked?: Drone
  aim: number
  // How far up (or down) it looks to see the scavenger, in radians.
  look: number
  offset: number
  seed: number
  flash: number
  trail: V[]
  lastHit: number
  // A guardian's next strike on a scavenger who keeps far from it or out of its sight.
  reach: number
  // How fast its attack is going, 1 being as it began (encounters.ts).
  rate?: number
  // Still arriving: seconds until it is all here and can act (ordnance.ts).
  arriving?: number
  // Until when a Rapid gunner's mark makes the scavenger's gun hit it harder (run time).
  marked?: number
  mark?: number
  // Until when a level 3 Slow field or Mire makes everything hit it harder.
  frail?: number
  // How much harder, if not by FRAIL.
  brittle?: number
  // A stronger kind of itself (strains.ts), the armour it has left, whom it is healing, and whether it is half of one.
  strain?: Strain
  shell?: number
  tend?: Enemy
  half?: boolean
  // Thrown clear of the body it was half of: which way, and until when. Nothing touches it on the way.
  thrown?: V
  loose?: number
  // What only the kinds in oddities.ts have. The Listener: the last place it heard something, and until when it cares.
  heard?: V
  keen?: number
  // The Stone: whether it is being looked at, and whether a heavy shot is on its way into it.
  still?: boolean
  cracked?: boolean
  // The Snapper: the drones it has swallowed.
  belly?: Drone[]
  // The false crate: the scrap it has taken, and when it may hide again.
  loot?: number
  fled?: number
  // The Double: seconds left of its dash, and how high it is off the floor in a jump.
  dodge?: number
  hop?: number
  // The Traitor: which drone it passes for, and the seconds left in which it is seen for what it is.
  guise?: number
  bare?: number
  // Something to practise on (lesson.ts): it hovers where it is and never fights.
  tame?: boolean
  // How well it burns (0 to 1), and when the gun last fed the fire.
  blaze?: number
  lit?: number
}
export interface Drone {
  p: V
  uid: number
  type: number
  // 1 to 5 (levels.ts).
  level: number
  hp: number
  shield: number
  cd: number
  hacked: boolean
  yaw: number
  pitch: number
  bank: number
  hurt: number
  pulse: number
  death: number
  snared: boolean
  charge: number
  target?: Enemy
  // The scrap a Salvage drone or a Retriever has gone out for.
  fetch?: Loot
  // How long it has been after that piece, and a piece it gave up on and leaves alone for a while.
  fetching?: number
  left?: Loot
  // A Retriever's way there or back, the one it is still working out, and when it next looks for scrap (retriever.ts).
  trip?: Trip
  plan?: Generator<number, V[] | undefined>
  look?: number
  // A Lift drone's part in a flight: whether it has the scavenger now, and whether its stint is spent until they land.
  holding?: boolean
  spent?: boolean
}
/** How much harder the scavenger's gun hits a foe a Rapid gunner has marked. */
export const MARK = 1.3
// How much of a swarm's weight a guardian takes on. The bog is the first and meets a fleet that is still being
// built, so it takes half of it; every later guardian takes all.
const swarmWeight: Partial<Record<Kind, number>> = { Bog: 0.5 }
// Health, hit radius, centre above soil, detection distance. The attack rigs are
// built around the same centre used by projectiles and auto-targeting.
export const bodies: Record<Kind, [number, number, number, number]> = {
  Hunter: [82, 0.72, 3.6, 38],
  Crawler: [157, 0.88, 0.71, 29],
  Guard: [357, 1.06, 1.46, 41],
  Soldier: [252, 0.9, 1.29, 43],
  Harvester: [1182, 1.63, 1.98, 23],
  Peat: [495, 1.08, 0.98, 8],
  Nester: [351, 1.25, 5.4, 46],
  Wall: [517, 0.93, 0.85, 14],
  Sea: [3780, 3.9, 2.75, 55],
  Golem: [885, 1.76, 2.02, 30],
  Dweller: [460, 1.06, 1.22, 13],
  Wraith: [399, 1.19, 3.4, 38],
  Mimic: [463, 1.23, 2.01, 9],
  Pipe: [512, 1.3, 2.82, 25],
  Swarm: [333, 1.37, 2.9, 35],
  Shrike: [118, 0.74, 4.4, 40],
  Claw: [430, 1.16, 4.4, 38],
  Leech: [104, 0.66, 2.8, 38],
  Listener: [940, 1.2, 1.2, 30],
  Stone: [430, 1.1, 1.35, 9],
  Snapper: [980, 1.6, 2.3, 26],
  Jammer: [640, 1.15, 1.9, 34],
  Crate: [420, 0.8, 0.62, 3.4],
  Traitor: [820, 0.62, 0.46, 4.6],
  Double: [380, 0.85, 1.2, 34],
  Bog: [14500, 3.74, 3.19, 48],
  Mast: [24000, 3.34, 5, 54],
  Halls: [29000, 3.85, 3.45, 54],
  Remnant: [37000, 2.14, 2.58, 48],
  Core: [67000, 4.58, 5.87, 59],
}
// What each enemy is called, under the crosshair.
export const foeNames: Record<Kind, string> = {
  Hunter: 'Hunter',
  Crawler: 'Crawler',
  Guard: 'Cyborg guard',
  Soldier: 'Cyborg soldier',
  Harvester: 'Harvester',
  Peat: 'Peat stalker',
  Nester: 'Cliff nester',
  Wall: 'Wall crawler',
  Sea: 'Sea monster',
  Golem: 'Scrap golem',
  Dweller: 'Hut dweller',
  Wraith: 'Signal wraith',
  Mimic: 'Mimic rack',
  Pipe: 'Pipe lurker',
  Swarm: 'Data swarm',
  Shrike: 'Shrike',
  Claw: 'Loose crane',
  Leech: 'Leech',
  Listener: 'Cave listener',
  Stone: 'Walking stone',
  Snapper: 'Drone snapper',
  Jammer: 'Gun jammer',
  Crate: 'False crate',
  Traitor: 'Traitor drone',
  Double: 'Straw double',
  Bog: 'The bog',
  Mast: 'Living mast',
  Halls: 'Server halls',
  Remnant: 'Remnant',
  Core: 'Power core',
}
export const guardNames = ['', 'Bog monster', 'Living mast', 'Living racks', 'Remnant', 'Power core']
/** What the drones leave alone until the scavenger has struck it: it is blind, and sleeps through anyone quiet. */
export const spared = (e: Enemy) => e.type === 'Listener' && !e.roused
export function warning(e: Enemy) {
  return e.action !== 'none' && e.elapsed < e.windup ? e.elapsed / e.windup : 0
}
/** A guardian down to two thirds of its life rages: it hits, moves and attacks this many times as hard and fast. */
export const RAGE = 1.5
/** What a burst is made of. */
export type Stuff = 'fire' | 'mud' | 'dust' | 'spray' | 'arc'
export const enraged = (e: Enemy) => e.boss && e.life < (e.max * 2) / 3
/** In its last third a guardian's plating is torn: hits count this much more, so its fiercest stretch is its shortest. */
export const TORN = 1.5
// The most one hit may take in a guardian's fight, as a share of full health: from full, it always takes three hits to die.
const WORST = 0.45
export function release(e: Enemy) {
  return e.action !== 'none' && e.elapsed >= e.windup ? clamp((e.elapsed - e.windup) / e.duration) : 0
}
/** How a shot of the scavenger's own gun landed: on the body, twice as hard, turned by armour, or through it. */
export type Landed = 'hit' | 'crit' | 'block' | 'break'
// One shot can go through several bodies. It leaves one mark, for the best that came of it.
const worth: Record<Landed, number> = { block: 0, hit: 1, crit: 2, break: 3 }
// What turns a shot, and what to do about it instead.
const ways = {
  shell: 'Armour: a heavy shot breaks it',
  front: 'Its front is armoured. Hit its side or back',
  stone: 'It is stone while you watch it. A heavy shot cracks it',
  far: 'Too far away to hurt it. Get closer',
}
type Way = keyof typeof ways
export function pull<T extends { life: number }>(list: T[], dt: number) {
  let n = 0
  for (const a of list) if ((a.life -= dt) > 0) list[n++] = a
  list.length = n
}

export class Run {
  t = 0
  local = 0
  area = 0
  map: Landscape
  survey!: Survey
  // Actor state survives area changes. Acquisitions only ever live inside this run.
  p = new V()
  safe = new V()
  // The ground walked on lately, a step apart, newest last: where a fall can put the scavenger back.
  trail: Spot[] = []
  // Movement held through a fall, as a direction. It is ignored until let go or steered, so a held key cannot walk
  // the scavenger straight back over the edge. Anything drawing the screen may show that they are steadying.
  held?: V
  velocity = new V()
  eye = new V()
  // Where the picture is taken from. It leaves `eye`, which the gun aims by, only
  // while the camera is swung round the scavenger.
  lens = new V()
  readonly follow = new FollowCamera()
  aspect = 16 / 9
  viewYaw = 0
  viewPitch = 0
  reach = 5.07
  orbit = 0
  rise = 0
  first = false
  aim = new V()
  muzzle = new V()
  facing = new V()
  dodgeDir = new V()
  kick = new V()
  yaw = 0
  pitch = -0.12
  zoom = 5.22
  shoulder = 1.44
  pose = 0
  run = 0
  stride = 0
  // Which way the feet are going, from the way the scavenger faces: to the right, and ahead. Each eases to the next.
  strafe = 0
  forth = 1
  grounded = true
  // On a ladder's rungs; and how long since they were let go of, so a jump off is not caught again at once.
  climbing = false
  // The ladder last climbed, for how the scavenger is drawn on it and leaving it.
  ladder?: Ladder
  unhand = 0
  wet = false
  landing = 0
  jumps = 0
  coyote = 0
  buffered = 0
  // Sprint at takeoff belongs to the jump, independent of the visual run blend.
  runningLeap = false
  jumpHeld = 0
  hoverTime = 0
  // How long the Lift drone holding the scavenger now has had them.
  stint = 0
  flightBase = 0
  flying = false
  carry = 0
  dash = 0
  dodgeCd = 0
  // A dash pressed before it was ready, waiting this much longer.
  dodgeHeld = 0
  fireCd = 0
  // The lance: seconds until it can be fired again, a press waiting for that, and the charge before it leaves.
  lanceCd = 0
  lanceHeld = 0
  // Extra heavy shots ready behind the first, and the beat burning foes are hurt on.
  spare = 0
  ember = 0
  // How long the scavenger has been up out of reach of what runs along the ground (ordnance.ts).
  up = 0
  wind = 0
  // How often the scavenger has changed hands between Lift drones this flight, and how long since the last took hold.
  lifter = 0
  grip = 1
  // Whether the trigger was down last step, and how much longer a fresh press waits to fire.
  trigger = false
  tap = 0
  heat = 0
  hot = false
  stamina = 1
  tired = false
  recoil = 0
  hp = 110
  shield = 0
  shieldDelay = 0
  shieldPulse = 0
  shieldHit = new V()
  hurt = 0
  chill = 0
  immune = 0
  shake = 0
  strike = 0
  landed: Landed = 'hit'
  // Shots turned one after another by the same thing, and when each was last explained.
  private turned: { by?: Way; n: number; at: number } = { n: 0, at: 0 }
  private told: Partial<Record<Way, number>> = {}
  // What the last blow reached, the body or only the shield, and the way it came from. Empty for one from no side at
  // all, like a fall.
  taken: '' | 'body' | 'shield' = ''
  source = 0
  cells = 2
  // Starting scrap is available at the first crossing, even if the village repair used both cells.
  scrap = 30
  // The shop's choices this run has seen, and the crossings whose clearing has been paid (market.ts).
  offered: number[] = []
  /** Enemies destroyed so far, by whatever hand. */
  kills = 0
  claimed: number[] = []
  progress = 0
  clear = false
  u = upgrades.map(() => 0)
  counts = bots.map(() => 0)
  foes: Enemy[] = []
  // The drones flying with the scavenger, and the ones owned but stowed in the hold (loadout.ts).
  fleet: Drone[] = []
  hold: Drone[] = []
  stock: Loot[] = []
  camps: Camp[] = []
  // The harvesters of this area and whether their land has been freed (blight.ts).
  rigs: Rig[] = []
  projectiles: Round[] = []
  hazards: Hazard[] = []
  beams: Beam[] = []
  rings: Ring[] = []
  bursts: Burst[] = []
  /** Bursts to be drawn (booms.ts): where, how big in metres, and of what. */
  booms: { p: V; r: number; of: Stuff }[] = []
  sounds: Cue[] = []
  near?: Loot
  seek?: Loot
  focus?: Enemy
  // What the drones that fight have been told to do (orders.ts), and at whom or where.
  order: Order = 'follow'
  prey?: Enemy
  post?: V
  // The Remnant, while there is no drone to set on it: the first that flies is sent at it.
  quarry?: Enemy
  guardian?: Enemy
  anchor?: Enemy
  // Where the last hit the scavenger dashed through came from, until the swarm answers it.
  evaded?: V
  evades = 0
  // How many rounds the Barriers can still stop: three each, refilling. A guardian's take two.
  ward = 0
  jam = 0
  fight = 0
  // How much longer pressing on a closed guardian's ground is told, and how far out of it the scavenger may be
  // while coming back in (arena.ts).
  walled = 0
  outer = Infinity
  // When a regular enemy last called out on seeing the scavenger, so a pack waking together sounds once.
  called = -1
  // The stronger kinds met so far, each explained once.
  met = new Set<Strain | Kind>()
  // Seconds the scavenger's gun stays dead (a Gun jammer).
  hush = 0
  notice = ''
  noticeLeft = 0
  // A guardian's waking, in seconds left, and how long since one fell (showdown.ts).
  entrance = 0
  felled = 99
  // What the last guardian to fall gave: its drone, scrap and cells, on the card for as long as prizeLeft lasts.
  prize?: { type: number; scrap: number; cells: number }
  prizeLeft = 0
  wave = 0
  // The 20-metre squares of this area walked on so far: new ground is what brings the next pack (encounters.ts).
  trod = new Set<string>()
  pack = 0
  shelter = 0
  vibration = 0
  death = 0
  ending = 0
  crossing = 0
  door = 0
  transition = false
  uid = 0
  rnd: () => number
  constructor(m: Landscape, seed = Math.random() * 2147483647) {
    this.map = m
    this.rnd = seeded(seed)
    this.enter(m)
  }
  get maxHP() {
    return 110 + 30 * this.u[Up.MaxHealth]
  }
  get botHealth() {
    return 58 + 18 * this.u[Up.DroneHealth]
  }
  /** Drone slots: how many may fly at once. A few to start, one for each More drone slots stack, and one more
   * for each drone a guardian left, flying or stowed. */
  get cap() {
    let kept = 0
    for (const d of this.fleet) if (d.hp > 0 && guardianDrone(d.type)) kept++
    for (const d of this.hold) if (guardianDrone(d.type)) kept++
    return SLOTS + this.u[Up.MoreDroneSlots] + kept
  }
  /** Drones flying now. */
  get aloft() {
    let n = 0
    for (const d of this.fleet) if (d.hp > 0) n++
    return n
  }
  /** How many of each type the run owns, flying or stowed. */
  owned() {
    const n = bots.map(() => 0)
    for (const d of this.fleet) if (d.hp > 0) n[d.type]++
    for (const d of this.hold) n[d.type]++
    return n
  }
  // Every five minutes of the run the company sends stronger machines, up to an hour in.
  get surge() {
    return min(SURGES, Math.floor(this.t / SURGE))
  }
  /** Seconds until the next strengthening, or nothing once they are as strong as they get. */
  get respite() {
    return this.surge < SURGES ? SURGE * (this.surge + 1) - this.t : undefined
  }
  // How the run hardens: three tenths more for each area past the moor, and a little more with time.
  get pressure() {
    return 1.03 + max(this.area - 1, 0) * 0.3 + this.t / 4300
  }
  // How hard enemies and guardians hit.
  get strength() {
    return this.pressure * BITE * (this.boss ? 1 : 1 + 0.04 * this.surge)
  }
  get severity() {
    // Health rises more slowly past the crossing. Damage and wave pressure
    // keep rising, but a long detour shouldn't make the aisles impassable.
    const t = this.t / 1580
    return 1 + min(max(this.area - 1, 0), 1) * 0.7 + max(0, this.area - 2) * 0.6 + min(t, 1) + max(0, t - 1) * 0.55
  }
  get recover() {
    return 1.66 / (1 + 0.2 * this.u[Up.FasterDashRecharge]) / bonus(this, 'move', 1.3)
  }
  get active() {
    return !this.death && !this.ending && !this.crossing
  }
  get forward() {
    return heading(this.yaw)
  }
  get chest() {
    return plus(this.p, 0, 1.04)
  }
  get boss() {
    return this.guardian?.alert && this.guardian.life > 0 ? this.guardian : undefined
  }
  get goal() {
    if (this.boss) return this.boss.p
    if (!this.clear && this.guardian && this.progress > this.map.length - 84) return this.guardian.p
    if (this.area === Area.Island && -this.p.z > 77 && -this.p.z < 104)
      return this.map.along(this.progress + min(8, 104 + this.p.z))
    const r = this.map.route(this.p.x, this.p.z)
    const reach = clamp(38 - r.dist * 0.68, 12, 38)
    // Inside, follow the lit cable up to the next visible turn. A bearing
    // straight through the banks is particularly misleading in the galleries.
    if (this.area >= Area.Halls) {
      for (let n = reach; n > 1; n -= 4) {
        const q = this.map.along(r.along + n)
        if (this.map.trace(this.chest, plus(q, 0, 1.04), 0.21) > 0.98) return q
      }
      return this.map.along(r.along + 1)
    }
    return this.map.along(r.along + reach)
  }
  enter(m: Landscape) {
    this.map = m
    this.survey = new Survey(m)
    this.walled = 0
    this.outer = Infinity
    if (m.seal) m.seal.top = m.seal.bottom + 9.4
    this.area = m.area
    this.local = this.progress = this.door = this.crossing = 0
    this.p.copy(m.start)
    this.flightBase = this.p.y
    this.runningLeap = false
    this.jumpHeld = this.carry = 0
    this.buffered = this.coyote = this.landing = this.strafe = this.strike = 0
    this.forth = 1
    this.safe.copy(m.start)
    this.trail = []
    this.held = undefined
    this.velocity.setScalar(0)
    this.kick.setScalar(0)
    this.orbit = this.rise = 0
    this.pitch = -0.128
    this.yaw = m.route(m.start.x, m.start.z).yaw
    this.foes = []
    this.projectiles = []
    this.hazards = []
    this.beams = []
    this.rings = []
    this.bursts = []
    this.booms = []
    this.camps = m.camps.slice()
    this.rigs = rigsOf(m.camps)
    this.stock = []
    this.clear = !m.area
    this.order = 'follow'
    this.prey = this.post = this.quarry = undefined
    this.near = this.seek = this.focus = this.guardian = this.anchor = this.evaded = undefined
    this.shake =
      this.chill =
      this.jam =
      this.fight =
      this.shieldPulse =
      this.hurt =
      this.pose =
      this.hush =
      this.up =
      this.recoil =
      this.heat =
      this.fireCd =
      this.tap =
      this.dash =
        0
    this.stamina = 1
    this.hot = this.tired = this.flying = this.transition = this.wet = false
    this.grounded = true
    this.climbing = false
    this.unhand = 0
    this.hoverTime =
      this.stint =
      this.dodgeCd =
      this.dodgeHeld =
      this.lanceCd =
      this.lanceHeld =
      this.wind =
      this.lifter =
      this.jumps =
      this.noticeLeft =
      this.shieldDelay =
      this.immune =
      this.run =
        0
    this.wave = 21
    this.entrance = 0
    this.felled = 99
    this.trod.clear()
    this.pack = 0
    this.shelter = 0
    for (const find of m.stock) this.lay(find)
    for (const d of [...this.fleet, ...this.hold]) forget(d)
    for (const d of this.fleet) {
      d.p.copy(this.p).y += 2
      d.snared = false
      d.target = d.fetch = d.left = undefined
      d.fetching = 0
      recallRetriever(d)
    }
    if (this.area) this.guardian = this.spawn(bosses[m.area] as Kind, m.boss, true)
    this.camera(1)
  }
  camera(dt: number) {
    this.follow.track(this, dt)
  }
  spawn(type: Kind, base: V, boss = false, yaw = PI): Enemy {
    const [health, size, height] = bodies[type]
    const life = health * TOUGH * (boss ? 1 + this.t / 15500 : this.severity * (1 + 0.05 * this.surge))
    const p = plus(base, 0, height)
    const e: Enemy = {
      type,
      uid: ++this.uid,
      boss,
      p,
      home: p.clone(),
      size,
      height,
      yaw,
      life,
      max: life,
      alert: false,
      hidden: ['Peat', 'Mimic', 'Dweller', 'Wall', 'Stone', 'Crate', 'Traitor'].includes(type),
      mobile: !['Harvester', 'Snapper', 'Mast', 'Mimic', 'Pipe', 'Core', 'Halls', 'Sea'].includes(type),
      stun: 0,
      pin: 0,
      slow: 0,
      guard: life * 0.05,
      swarm: 1,
      roused: false,
      hurt: 0,
      died: 0,
      flying: ['Hunter', 'Nester', 'Wraith', 'Swarm', 'Shrike', 'Claw', 'Leech', 'Traitor'].includes(type),
      stride: 0,
      move: 0,
      clock: 0,
      cd: 0.62 + this.rnd() * 0.85,
      cool: 0,
      phase: 0,
      cycle: 0,
      action: 'none',
      elapsed: 0,
      windup: 0,
      duration: 0,
      from: p.clone(),
      target: p.clone(),
      special: 0,
      dashHit: false,
      aim: yaw,
      look: 0,
      offset: 0,
      seed: this.rnd() * TAU,
      flash: 0,
      trail: [],
      lastHit: 0,
      reach: 2.5,
    }
    clearOfGround(this.map, e)
    this.foes.push(e)
    return e
  }
  cue(kind: Sound, p = this.p, volume = 1) {
    if (this.sounds.length < 42) this.sounds.push({ kind, p: p.clone(), volume })
  }
  sparks(p: V, c: number, n = 7, force = 4.5) {
    if (this.bursts.length < 80) this.bursts.push({ p: p.clone(), c, n, force })
  }
  boom(p: V, r: number, of: Stuff = 'fire') {
    if (this.booms.length < 24) this.booms.push({ p: p.clone(), r, of })
  }
  beam(a: V, b: V, c = 0xfff3a6, width = 0.063, life = 0.097, via?: V) {
    this.beams.push({ a: a.clone(), b: b.clone(), via, c, width, life, duration: life })
  }
  ring(p: V, c: number, radius: number, life = 0.42) {
    this.rings.push({ p: p.clone(), c, radius, duration: life, life })
  }
  tell(s: string, long = 2.65) {
    this.notice = s
    this.noticeLeft = long
  }
  drop(at: V, kind: Stock, n = 0, placed = false) {
    // Scrap and cells come to the scavenger. Anything else has to be reached, and what is laid out by hand can be.
    const p = placed || kind === 'Scrap' || kind === 'Cell' ? at.clone() : this.open(at)
    p.y = max(this.map.ground(p.x, p.z), this.map.water(p.x, p.z)) + 0.58
    this.stock.push({ p, kind, n, age: 0, uid: ++this.uid })
  }
  /** Puts out one of the finds a place is laid out with. It waits to be found. */
  lay([x, s, kind, n, up]: Cache) {
    const m = this.map
    this.drop(m.at(x, s), kind, n, true)
    const l = this.stock[this.stock.length - 1]
    l.placed = true
    if (up) l.p.y = m.floorBelow(x, m.ground(x, -s) + up, -s) + 0.58
  }
  /** The nearest place to `at` with room to stand, so that what is dropped there can be picked up. */
  open(at: V) {
    for (let r = 0; r < 8; r += 0.4)
      for (let i = 0, n = max(1, Math.ceil(r * 8)); i < n; i++) {
        const q = plus(at, cos((i * TAU) / n) * r, 0, sin((i * TAU) / n) * r)
        q.y = this.map.ground(q.x, q.z)
        if (q.y < -5) continue
        const { x, z } = q
        this.map.resolve(q, 0.43, 1.92, 0.33)
        if (q.x === x && q.z === z) return q
      }
    return at.clone()
  }
  /** A new drone: it flies if a slot is free (a guardian's brings its own) and is stowed if not. */
  companion(type: number, at: V, hacked = false) {
    const room = this.aloft < this.cap + (guardianDrone(type) ? 1 : 0)
    const d: Drone = {
      p: at.clone(),
      uid: ++this.uid,
      type,
      level: 1,
      hp: this.botHealth,
      shield: this.u[Up.DronesGetASmallShield] * 13,
      cd: this.rnd() * 0.42,
      hacked,
      yaw: this.yaw,
      pitch: 0,
      bank: 0,
      hurt: 0,
      pulse: 0,
      death: 0,
      snared: false,
      charge: 0,
    }
    if (!room) {
      this.hold.push(d)
      return d
    }
    this.fleet.push(d)
    this.counts[type]++
    if (type === 6) this.ward += 3
    return d
  }
  // A free crate can hand over more than one stack, with Better crates. A depot sale never does, and
  // Better crates itself is only ever taken one at a time. Each stack is handed over on its own, so
  // one that would fill Aim assist or Cheaper hacks past full goes to its neighbour instead.
  private grant(want: number, at: V, crate = false, times = 1) {
    const bonus =
      crate && given(want, this.u) !== Up.BetterCrates
        ? this.u[Up.BetterCrates] * crateBonus + trick(mastered(this, Bot.Seeker) ?? { level: 1 }, 0, 1 / 3, 2 / 3)
        : 0
    const gain = times + Math.floor(bonus) + (this.rnd() < bonus % 1 ? 1 : 0)
    const got: number[] = []
    for (let i = 0; i < gain; i++) {
      const n = given(want, this.u)
      this.u[n]++
      if (!got.includes(n)) got.push(n)
      if (n === Up.MaxHealth) this.hp += 30
      if (n === Up.DroneHealth) for (const d of [...this.fleet, ...this.hold]) if (d.hp > 0) d.hp += 18
      if (n === Up.DronesGetASmallShield) for (const d of [...this.fleet, ...this.hold]) if (d.hp > 0) d.shield += 13
    }
    this.tell(got.map((n) => upgrades[n] + '  ×' + this.u[n]).join(', '))
    this.cue('open', at)
    this.ring(at, 0xffda77, 3.6)
  }
  acquire(l: Loot) {
    const { kind, n } = l
    if (kind === 'Alarm') {
      ring(this, l)
      return true
    }
    if (kind === 'Upgrade') this.grant(n, l.p, true)
    else if (kind === 'Pick') {
      this.grant(n, l.p, false, handful(n))
      close(this, l)
    } else {
      const power = kind === 'Hack' || kind === 'Repair' || kind === 'Tune',
        gear = kind === 'Tune' || kind === 'Slot',
        price = cost(kind, this.u, this.area, n)
      if ((power ? this.cells : this.scrap) < price) {
        this.tell(power ? 'Need more cells' : 'Need more scrap')
        this.cue('deny')
        return false
      }
      if (power) this.cells -= price
      else this.scrap -= price
      if (gear) this.grant(kind === 'Slot' ? 11 : n, l.p)
      else {
        const d = this.companion(n, l.p, kind === 'Hack')
        this.tell(bots[n] + (this.hold.includes(d) ? ' waits with your spares' : ' joined'))
        this.cue(kind === 'Hack' ? 'hack' : 'online', l.p)
        this.ring(l.p, 0x72ffcf, 3)
      }
    }
    this.sparks(
      l.p,
      kind === 'Upgrade' || kind === 'Pick' || kind === 'Tune' || kind === 'Slot' ? 0xffda77 : 0x6bffcb,
      24,
      6,
    )
    this.stock.splice(this.stock.indexOf(l), 1)
    this.near = undefined
    return true
  }
  collect(input: Intent, dt: number) {
    const sight =
      54 *
      max(1, min(max(1.5, ...this.fleet.map((d) => (d.type === Bot.Seeker ? better(d) : 1))), weight(this, Bot.Seeker)))
    let near = 3.45,
      seek = sight
    this.near = this.seek = undefined
    const center = this.chest
    const magnet = this.counts[Bot.Salvage]
    for (let i = this.stock.length - 1; i >= 0; i--) {
      const l = this.stock[i],
        raw = l.kind === 'Scrap' || l.kind === 'Cell',
        scrap = l.kind === 'Scrap'
      if (l.kind !== 'Siege') l.age += dt
      const d = center.distanceTo(l.p)
      if (raw || l.kind === 'Hack') {
        // Scrap lies for as long as there is a Retriever to go and get it.
        if (l.age > 135 && d > 75 && !l.placed && !(scrap && this.counts[Bot.Retriever])) {
          this.stock.splice(i, 1)
          continue
        }
      }
      if (d > max(sight + 1, 14 * magnet + 5 + this.u[Up.BiggerPickupRange] * 2)) continue
      if (raw && d < 3.45 + this.u[Up.BiggerPickupRange] * 2) {
        if (d < 1.45) {
          if (scrap) this.scrap += 1 + this.u[Up.MoreScrapFromKills] + (team(this, 'salvage') ? 1 : 0)
          else this.cells += 1 + this.u[Up.MorePowerCells]
          this.cue('pickup', l.p, scrap ? 0.65 : 1)
          this.sparks(l.p, scrap ? 0xffb55f : 0x74fcdb, 5, 2.7)
          this.stock.splice(i, 1)
        } else l.p.lerp(center, min(1, dt * (3.2 + 5 / d)))
        continue
      }
      if (!raw && l.kind !== 'Siege' && d < near && this.map.trace(center, l.p) > 0.94) {
        this.near = l
        near = d
      }
      if (this.counts[Bot.Seeker] && (l.kind === 'Cell' || l.kind === 'Upgrade') && d < seek) {
        this.seek = l
        seek = d
      }
    }
    if (input.interact && this.near) this.acquire(this.near)
  }
  /** What ended the run, by name. */
  slayer = ''
  // The nearest thing alive to where a blow came from.
  private culprit(source: V) {
    let best = '',
      near = 26
    for (const e of this.foes) {
      const d = e.p.distanceTo(source) - e.size * (e.boss ? 3 : 1)
      if (e.life > 0 && !e.hidden && d < near) {
        near = d
        best = named(e)
      }
    }
    return best
  }
  damage(n: number, source: V, cold = false, by = '') {
    if (this.dash > 0 && this.immune <= 0 && this.hp > 0 && this.active) {
      // A hit dashed through: a Riposte answers the first of each dash.
      if (!this.evades++) this.evaded = source.clone()
      return false
    }
    if (this.immune > 0 || this.dash > 0 || this.hp <= 0 || !this.active) return false
    // A raging guardian attacks so often that each hit buys a longer moment to get clear.
    const b = this.boss
    this.immune = !b || !enraged(b) ? 0.34 : b.life < b.max / 3 ? 1 : 0.85
    n *= bonus(this, 'guard', 0.8) / (1 + this.u[Up.Armour] * 0.17)
    if (this.boss) n = min(n, this.maxHP * WORST)
    if (this.shield > 0) for (const d of this.fleet) if (d.type === Bot.Shield) d.pulse = 1
    // A guardian's blows carry through a shield: it holds only part of each.
    const held = min(this.shield, this.boss ? n * 0.6 : n),
      left = n - held
    this.shield -= held
    if (held > 0) {
      this.shieldHit.subVectors(source, this.chest).normalize()
      if (!this.shieldHit.lengthSq()) this.shieldHit.copy(this.facing)
      this.shieldPulse = 1
    }
    if (held > 0 && this.shield <= 0 && mastered(this, Bot.Shield))
      this.shatter(trick(mastered(this, Bot.Shield)!, 1, 1, 2))
    this.shieldDelay = 3.45
    this.taken = distance(this.p, source) < 0.05 ? '' : left > 0 ? 'body' : 'shield'
    this.source = bearing(this.p, source)
    if (left > 0) {
      this.hp = max(0, this.hp - left)
      this.hurt = 1
      this.shake = max(this.shake, min(0.22, n * 0.009))
      this.cue('hurt')
      if (cold) this.chill = 2.55
      if (this.hp <= 0) {
        this.death = 0.001
        this.slayer = by || this.culprit(source)
        this.cue('death')
      }
    } else {
      this.cue('block')
      this.ring(this.chest, 0x66ffce, 1.96, 0.17)
    }
    return true
  }
  // The bubble bursts outward: a level 3 Shield's last push, twice as far and as long at level 5.
  private shatter(k: number) {
    this.ring(this.chest, 0x89d7ff, 7 * k, 0.5)
    this.cue('shock', this.p, 0.8)
    for (const e of this.foes)
      if (e.life > 0 && !e.hidden && !e.boss && e.p.distanceTo(this.chest) < 7 * k + e.size) {
        e.stun = max(e.stun, 1.8 * k)
        this.sparks(e.p, 0x89d7ff, 6, 4)
      }
  }
  damageBot(d: Drone, power: number) {
    // What a guardian leaves behind cannot be broken.
    if (d.hp <= 0 || relic(d.type) || !this.fleet.includes(d) || astray(this, d)) return
    // Each level makes it a quarter tougher.
    power /= 1 + 0.25 * (d.level - 1)
    d.hp -= max(0, power - d.shield)
    d.shield = max(0, d.shield - power)
    d.hurt = 1
    this.sparks(d.p, 0xff9a53, 3)
    if (d.hp <= 0) {
      // A level 3 Fixer catches it, if it is ready to.
      const fixer = this.fleet.find(
        (o) => o !== d && o.type === Bot.Fixer && o.level > 2 && o.hp > 0 && mind(o).left <= this.t,
      )
      if (fixer) {
        mind(fixer).left = this.t + trick(fixer, 40, 40, 20)
        d.hp = this.botHealth * 0.5
        // Pulled out of whatever had hold of it, or it would only be lost again.
        if (d.snared) {
          for (const e of this.foes) {
            if (e.locked === d) e.locked = undefined
            if (e.belly?.includes(d)) e.belly.splice(e.belly.indexOf(d), 1)
          }
          d.snared = false
          d.p.copy(this.chest).y += 1.6
        }
        fixer.pulse = 1
        this.beam(fixer.p, d.p, 0x72fdd4, 0.07, 0.6)
        this.ring(d.p, 0x72fdd4, 1.8, 0.5)
        this.cue('heal', d.p, 0.9)
        return
      }
      // Half of what its levels cost comes back.
      const back = Math.floor(spentOn(d) / 2)
      if (back) this.tell(`${bots[d.type]} lost, ${back} scrap back`)
      this.scrap += this.u[Up.ScrapWhenADroneDies] * 4 + back
      this.counts[d.type]--
      d.death = 0.001
      this.cue('droneLost', d.p)
      this.sparks(d.p, 0xfbc587, 15, 4)
    }
  }
  // Wakes an enemy. A guardian sounds its alarm the first time only, however often it is woken. However it is woken,
  // by the scavenger's approach or by the first blow on its own ground, it measures the swarm that has come for it,
  // the bigger the more it takes, so two fleets of one size meet a guardian of one size. Measured again on a later
  // wake it keeps the share of life and plating it had, never a fresh store of either.
  rouse(e: Enemy) {
    e.alert = true
    if (!e.boss) return
    if (!e.roused) {
      e.roused = true
      this.cue('alarm', e.p, 1.5)
      this.entrance = ENTRANCE
      e.cd = max(e.cd, ENTRANCE)
    }
    // A drone's levels count towards the swarm it is measured against.
    let n = 0
    for (const d of this.fleet) if (d.hp > 0) n += 1 + 0.35 * (d.level - 1)
    // The land it draws on holds it up: every harvester gone takes some of that away.
    const swarm = (1 + (swarmWeight[e.type] ?? 1) * (0.02 * n + 0.0004 * n * n)) * starved(this),
      k = swarm / e.swarm
    e.swarm = swarm
    e.life *= k
    e.max *= k
    e.guard = min(e.max * 0.05, e.guard * k)
  }
  // Marks how the gun's shot landed. `strike` is full only until the next step, so whatever lands while it is came of
  // the same shot, and any later shot takes the mark over.
  private land(how: Landed, by?: Way) {
    const shot = this.strike < 1
    if (shot || worth[how] > worth[this.landed]) this.landed = how
    this.strike = 1
    const w = this.turned
    if (!by || w.by !== by || this.t - w.at > 1.5) w.n = 0
    w.by = by
    w.at = this.t
    // Said to someone who keeps at it, never over another notice, and not again for a good while.
    if (!by || !shot || ++w.n < 5 || this.noticeLeft > 0 || this.t - (this.told[by] ?? -1e9) < 45) return
    this.told[by] = this.t
    this.tell(ways[by], 3.4)
  }
  hit(e: Enemy, n: number, origin: V, gun = false, critical = false, mine = gun) {
    if (e.life <= 0 || e.hidden || this.ending || this.death || (e.loose ?? 0) > this.t || slips(e)) return
    // Told apart from the drones' own shots: a Listener they leave alone until the scavenger has struck it.
    if (mine && e.type === 'Listener') e.roused = true
    // A guardian answers only on its own ground. Struck from beyond it, with nothing to fight back with, it
    // shrugs the blow off: it neither wakes nor takes harm, so a long shot is no way round its attacks. The blow
    // is seen to glance off, so a shot that does nothing never looks like a guardian ignoring the fight.
    if (e.boss) {
      // Once it is awake the barrier holds them in at that very distance, so with their back to it they still count as inside.
      if (distance(e.home, this.p) >= GROUND + (e.alert ? 0.6 : 0)) {
        if (gun) this.land('block', 'far')
        if (this.t - e.lastHit > 0.3) {
          e.lastHit = this.t
          this.sparks(e.p, 0x9de8ff, 7, 3.2)
          if (gun) this.cue('armor', e.p, 0.8)
        }
        return
      }
      if (!e.alert) this.rouse(e)
    } else if (!e.alert) {
      e.alert = true
      this.call(e)
    }
    let by: Way | undefined,
      broke = false
    if (
      e.type === 'Guard' &&
      e.action !== 'volley' &&
      (e.cycle === 0 || e.cd < 1.62) &&
      e.stun <= 0 &&
      // What bursts on it or burns it comes from no side at all.
      distance(e.p, origin) > 0.05 &&
      cos(bearing(e.p, origin) - e.yaw) > 0.44
    ) {
      n *= 0.2
      by = 'front'
      this.cue('armor', e.p)
      this.sparks(e.p, 0x96eeff, 7)
    }
    // A Rapid gunner's mark: the scavenger's own gun hits a marked foe harder.
    if (gun && (e.marked ?? 0) > this.t) n *= e.mark ?? MARK
    if ((e.frail ?? 0) > this.t) n *= e.brittle ?? FRAIL
    if (e.slow > 0 || e.pin > 0 || (e.stun > 0 && !e.boss)) n *= bonus(this, 'control', 1.3)
    // The Remnant's back is bare, and drones over the shelving look straight down on it.
    if (e.type === 'Remnant' && !gun && !mine) n *= 2.2
    if (e.type === 'Stone' && e.still) {
      if (e.cracked) broke = true
      else by = 'stone'
    }
    n = glance(this, e, n)
    if (e.shell) {
      this.fight = 3.7
      e.lastHit = this.t
      e.hurt = 0.35
      n = shell(this, e, n)
      if (e.shell) {
        if (gun) this.land('block', 'shell')
        return
      }
      broke = true
      if (n <= 0) {
        if (gun) this.land('break')
        return
      }
    }
    // A guardian caught reeling after its heaviest moves is open.
    if (e.boss) {
      if (e.stun > 0) n *= 1.5
      if (e.life < e.max / 3) n *= TORN
      // However big the swarm, a guardian is only worn down so fast: its plating sheds the rest.
      n = min(n, e.guard)
      e.guard -= n
    }
    e.life -= n
    e.hurt = 1
    e.lastHit = this.t
    e.alert = true
    this.fight = 3.7
    if (gun) {
      if (broke) this.land('break')
      else if (by && e.life > 0) this.land('block', by)
      else this.land(critical ? 'crit' : 'hit')
      this.cue(critical ? 'crit' : 'hit', this.p)
    }
    if (e.life > 0) return
    this.hp = min(this.maxHP, this.hp + this.u[Up.HealOnKill] * 3)
    e.died = 0.001
    this.kills++
    if (mine && this.u[Up.KillsExplode] && !e.boss) this.blow(e)
    if (e.locked) e.locked.snared = false
    if (e.belly) disgorge(this, e)
    repay(this, e)
    if (e === this.anchor) this.anchor = undefined
    const living = remains(e) !== 'fire' || e.type === 'Bog',
      beast = e.type === 'Bog' || e.type === 'Sea'
    // The two great beasts fall in their own time (showdown.ts), with no burst and no blast.
    if (!beast) {
      this.cue(e.boss ? 'collapse' : 'explode', e.p, e.boss ? 1 : living ? 0.4 : 0.78)
      this.sparks(e.p, living ? 0xb5a68c : 0xff7c45, e.boss ? 80 : living ? 9 : 14, e.boss ? 15 : living ? 4 : 6)
      this.ring(e.p, living ? 0xd8ccb0 : 0xffac76, e.size * 2.9)
    }
    if (!e.boss && !beast) this.boom(e.p, 0.35 + 0.75 * min(e.size, 2.6), remains(e))
    if (e.boss) {
      this.clear = true
      this.projectiles.length = this.hazards.length = 0
      this.shake = beast ? 0.08 : 0.32
      this.felled = this.entrance = 0
      if (this.area === Area.Ship) {
        this.ending = 0.001
        return
      }
      if (this.map.seal) this.map.seal.top = this.map.seal.bottom - 1
      this.cue('door', this.map.goal)
      // Something of the guardian wakes in the wreck and follows.
      const kept = relics[this.area]
      if (kept >= 0) {
        this.companion(kept, e.p)
        // What it gives is handed over at once and shown on a card, not left on the ground to be found.
        const { scrap, cells } = cache(this.area),
          got = {
            type: kept,
            scrap: scrap * (1 + this.u[Up.MoreScrapFromKills]),
            cells: cells * (1 + this.u[Up.MorePowerCells]),
          }
        this.scrap += got.scrap
        this.cells += got.cells
        this.prize = got
        this.prizeLeft = 7
        this.cue('online', e.p, 1.3)
        if (!beast) this.ring(e.p, 0xfff0a8, 9, 1.1)
      }
    }
    // The sea monster dies over the water: its spoils come down on the deck nearest where it fell.
    const q = (e.type === 'Sea' && this.map.footing(e.p)) || e.p
    if (this.map.ground(q.x, q.z) < -5) return
    if (e.boss) return
    if (e.type === 'Harvester') free(this, e)
    if (!fallen(this, e)) return
    this.spill(q, spoils(bodies[e.type][0]))
    if (e.type === 'Hunter' && this.rnd() < 0.19)
      this.drop(plus(q, -0.67, 0, -0.45), 'Hack', Math.floor(this.rnd() * 3))
  }
  // Kills explode: what the scavenger's own hand kills bursts, and takes a share of its health out of whatever is
  // near. A burst kills without setting off another.
  private blow(e: Enemy) {
    const s = this.u[Up.KillsExplode],
      r = 4 + 0.6 * s
    this.ring(e.p, 0xffc45c, r, 0.4)
    this.sparks(e.p, 0xffc45c, 26, 9)
    this.boom(e.p, 1.9)
    this.cue('blast', e.p, 0.7)
    for (const o of [...this.foes])
      if (o !== e && o.life > 0 && o.p.distanceTo(e.p) < r + o.size) this.hit(o, e.max * blastShare(s), e.p)
  }
  // A kill's spoils, scattered round where it fell so a bigger pile is seen as one: from the tier of lone monsters
  // up it is marked by a gold flash.
  spill(q: V, s: Spoils) {
    const cells = s.cells + (this.rnd() < s.chance ? 1 : 0),
      n = s.scrap + cells,
      turn = this.rnd() * TAU
    for (let i = 0; i < n; i++) {
      const a = turn + (i * TAU) / n,
        r = i || n > 1 ? 0.75 + 0.22 * n : 0
      let at = plus(q, cos(a) * r, 0, sin(a) * r)
      if (this.map.ground(at.x, at.z) < -5) at = q
      this.drop(at, i < s.scrap ? 'Scrap' : 'Cell')
    }
    if (s.crate) this.drop(q, 'Upgrade', Math.floor(this.rnd() * upgrades.length))
    if (s.tier >= 2) {
      this.ring(q, 0xffd27a, 2 + s.tier * 0.8, 0.9)
      this.sparks(plus(q, 0, 0.8, 0), 0xffd27a, 10 + 6 * s.tier, 5)
    }
  }
  // A pack wakes together: an enemy roused by sight, by the gun or by a blow rouses the sleeping ones near it,
  // a moment apart so they do not all fire at once. Whatever lies in wait (stalkers, mimics, dwellers, wall
  // crawlers) stays hidden, and a harvester still minds its work until it sees the scavenger for itself.
  call(e: Enemy, r = 17) {
    for (const o of this.foes) {
      if (o === e || o.alert || o.boss || o.hidden || o.life <= 0 || o.type === 'Harvester' || o.type === 'Sea')
        continue
      if (distance(o.p, e.p) > r) continue
      o.alert = true
      o.cd = max(o.cd, 0.45 + this.rnd() * 0.6)
      this.ring(plus(o.p, 0, o.size + 0.5), 0xffa34d, 0.9, 0.45)
    }
  }
  nearest(p: V, r: number, except?: Enemy | readonly Enemy[], visible = true) {
    const but = except && ('length' in except ? except : [except])
    let found: Enemy | undefined
    for (const e of this.foes) {
      if (but?.includes(e) || e.life <= 0 || e.hidden || (!e.alert && e.type === 'Harvester') || spared(e)) continue
      const d = p.distanceTo(e.p)
      if (d < r && (!visible || this.map.trace(p, e.p) > 0.985)) {
        found = e
        r = d
      }
    }
    return found
  }
}
