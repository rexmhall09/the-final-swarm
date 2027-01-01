import { Bot } from '../game/ids'
import { Vector3 } from 'three'
import type { BotPose, Draw } from '../game/rig'
import {
  PI,
  begin,
  clamp,
  glow,
  grow,
  lerp,
  mix,
  model,
  part,
  pop,
  push,
  rod,
  shift,
  smooth,
  tint,
  turn,
  wear,
} from './crewParts'
import {
  COPPER,
  INNARD,
  IVORY,
  IVORY2,
  K,
  METAL,
  OCHRE,
  RUBBER,
  RUST,
  SLATE_DK,
  STEEL,
  STEEL_LT,
  TAU,
  aerial,
  body,
  cable,
  droop,
  eye,
  muzzle,
  pylon,
  rotor,
  skids,
  visor,
} from './crewKit'
import { more } from './crewMore'
import { elite } from './crewElite'

// The thirty-eight friendly drones, drawn from primitives each frame: the first fourteen here, the rest in
// crewMore.ts, the shop's ten in crewElite.ts, all from the parts in crewKit.ts. The scavenger is drawn in hero.ts.
// Nothing is kept between calls except where each one's skids rest (`footOf`): every pose is worked out from
// the pose it is given.
export { pilot } from '../hero/hero'

const { sin, cos, sqrt, max, min } = Math

// One light colour for each job; players who know the swarm know them by these.
const LAMPS = [
  0xffe27a, // gunner: pastel yellow
  0xffb443, // heavy gunner: amber
  0xfff3a8, // rapid gunner: pale lemon
  0x74ffb0, // repair: green
  0x3fe0c5, // mender: sea green
  0x6fc8ff, // shield: sky
  0x4f8dff, // barrier: azure
  0xc8f04a, // salvage: lime
  0x5ff2ff, // seeker: cyan
  0xb97bff, // EMP: violet
  0x7f8cff, // slow field: periwinkle
  0x39e0d0, // harpoon: turquoise
  0x9fe0a0, // anchor: sea foam
  0xd8f2ff, // lift: ice
  0x5fa8ff, // booster: jet blue
  0xffd27a, // splitter: gold
  0xff9440, // scatter: orange
  0xf4ffb0, // lancer: pale lime
  0xa8c8ff, // arc: electric blue
  0xff7a4a, // mortar: ember
  0xa8e63c, // mire: sickly green
  0xff3d3d, // beacon: signal red
  0x5fe8ff, // warden: cyan
  0x78fbd5, // echo: the scavenger's mint
  0xf6f0ff, // riposte: a blade's white
  0xff6f91, // thresher: rose
  0x9ef0ff, // picket: pale ice
  // The shop's own ten (crewElite.ts).
  0xfff6dc, // gannet: sea-spray white
  0xd9c8ff, // starling: lilac
  0xff5a1f, // kiln: coal
  0xf2d98a, // cairn: lichen
  0xc48cff, // lodestone: field violet
  0xffb35c, // hearth: fire
  0xa6e8ff, // bothy: lamplit blue
  0xe4fff4, // swift: wind
  0xcff4ff, // rime: frost
  0x6f9dff, // magpie: sheen
  0xc8f04a, // retriever: lime, as the salvage drone's
]
// The coat each drone's ducts, stripe and fins are painted in: its job's colour as enamel rather than light.
const COATS = [
  0xd8a437, 0xcf6f2c, 0xd9d24a, 0x4fae7c, 0x2f9f8d, 0x4c95c9, 0x3f6cc0, 0xa3b23a, 0x33a6b4, 0x8359b8, 0x6674c0,
  0x2a9d92, 0x5fa477, 0x86b4cc, 0x3b79c6, 0xd49c40, 0xcf6a2d, 0xa5b84a, 0x5a82c8, 0xbf5230, 0x5d7b3a, 0xb5382c,
  0x3c8a9c, 0x417a75, 0xb9b2cc, 0xc9607c, 0x73bccb, 0xe0a040, 0x7d6aa8, 0xa5452a, 0x8f8468, 0x8a5fb4, 0xc8902f,
  0x5c93b0, 0x7fb5a5, 0x9ec7d6, 0x3f62a0, 0x8fb02c,
]
// What a raised drone is trimmed in: brass fittings at level 2, its tools and mounts in gold with them at level 3, black
// enamel over a black frame at level 4, and gold enamel at level 5. Its own coat stays as it is, so it is still known by
// it.
const brass = new Map([
  [IVORY2, 0xc99a3e],
  [STEEL_LT, 0xb98a3a],
])
const gilt = new Map([...brass, [METAL, 0xd8a63c]])
const dark = new Map([...gilt, [STEEL, 0x14181b], [SLATE_DK, 0x14181b], [IVORY, 0x24282b]])
const trims = [undefined, brass, gilt, dark, new Map([...dark, [IVORY, 0xe2a92e]])]
export const lampOf = (type: number) => LAMPS[clamp(type | 0, 0, LAMPS.length - 1)]

const num = (v: number) => (Number.isFinite(v) ? v : 0)

// How far below its centre a wreck's lowest part hangs, found once per type by drawing it into a ruler.
const FOOT: number[] = []
const ORIGIN = new Vector3()
function footOf(type: number) {
  let f = FOOT[type]
  if (f === undefined) {
    let low = 0
    rig(
      (_, m) => {
        const e = m.elements
        low = Math.min(low, e[13] - 0.5 * (Math.abs(e[1]) + Math.abs(e[5]) + Math.abs(e[9])))
      },
      { at: ORIGIN, type, yaw: 0, pitch: 0, bank: 0, t: 0, pulse: 0, hurt: 0, offline: true, death: 0 },
      type,
      0,
    )
    f = FOOT[type] = low
  }
  return f
}
// A wreck sits on its pad: effects.ts draws it 0.39 m over the pad's centre, whose top is about half a metre
// below, so its lowest part is brought down to there.
const PAD = -0.43

export function companion(draw: Draw, pose: BotPose): void {
  const type = clamp(num(pose.type) | 0, 0, LAMPS.length - 1)
  rig(draw, pose, type, pose.offline ? PAD - footOf(type) : 0)
}

function rig(draw: Draw, pose: BotPose, type: number, drop: number) {
  const t = num(pose.t)
  const death = clamp(num(pose.death))
  const hurt = clamp(num(pose.hurt))
  const off = !!pose.offline
  const live = off ? 0 : 1 - smooth(0, 0.35, death)
  const p = clamp(num(pose.pulse)) * live
  const lit = off
    ? sin(t * 2.6 + type) > 0.93
      ? 0.45
      : 0.04
    : death > 0
      ? (1 - death) * (sin(t * 43) > 0 ? 1 : 0.25)
      : 0.86 + 0.14 * sin(t * 3 + type)
  K.t = t
  K.type = type
  K.live = live
  K.off = off
  K.broke = false
  K.death = death
  K.p = p
  K.lit = lit
  K.L = mix(mix(mix(0x191e21, LAMPS[type], lit), 0xffffff, p * 0.4), 0xff2414, num(pose.malice ?? 0))
  K.load = clamp((type === Bot.Lift ? 1 : 0.45) * p + 0.4 * hurt) * live
  // the paint on a wreck has weathered and dulled
  K.C = off ? mix(COATS[type] ?? IVORY, 0x6a6458, 0.42) : (COATS[type] ?? IVORY)
  K.slack = off ? 1 : smooth(0.05, 0.6, death)

  // A hit knocks it over to one side and it rights itself as the hurt fades: a lurch, never a buzz.
  const shake = hurt * live * (type & 1 ? 1 : -1)
  const hold = type === Bot.Lift ? 1 - p : 1 // a Lift drone carrying the scavenger keeps still
  // a wreck aims at nothing
  const pitch = off ? 0 : num(pose.pitch)
  const bank = off ? 0 : clamp(num(pose.bank), -0.6, 0.6)

  K.lean = clamp(-pitch * 0.2, -0.22, 0.22) * live
  K.roll = -bank * 0.4 * live
  // A blink every few seconds, now and then two together, never while it is at work.
  const beat = (t * 0.27 + type * 0.37) % 1
  K.shut = off
    ? 0
    : live * (1 - p) * max(1 - Math.abs(beat - 0.03) / 0.03, type % 3 ? 0 : 1 - Math.abs(beat - 0.12) / 0.025, 0)
  // Between shots it looks about: a slow swing of the nose, and sometimes a quick glance to one side.
  const idle = hold * live * (1 - p),
    glance = sin(t * 0.31 + type * 2.3)

  begin(draw, pose.at, num(pose.yaw))
  shift(shake * 0.03, drop + live * hold * 0.04 * sin(t * 2.3 + type * 1.9) - 0.32 * death * death, 0.05 * hurt * live)
  turn(
    pitch * (1 - death) + death * 4.6 + (off ? -0.16 : 0) + 0.22 * hurt * live,
    idle * (0.09 * sin(t * 0.83 + type * 1.7) + 0.34 * (smooth(0.86, 0.93, glance) - smooth(0.86, 0.93, -glance))),
    idle * 0.035 * sin(t * 1.37 + type * 2.9) - bank * (1 - death) + death * 3.3 + shake * 0.2 + (off ? 0.27 : 0),
  )
  if (death > 0) grow(1 - 0.7 * smooth(0.55, 1, death))
  // Each level it has been raised makes it a little bigger.
  const level = clamp(num(pose.level ?? 1), 1, trims.length)
  const scale = num(pose.scale ?? 1) * (1 + 0.08 * min(level - 1, 2) + 0.04 * max(level - 3, 0))
  if (scale > 0 && scale !== 1) grow(scale)
  const trim = trims[level - 1]
  if (trim) wear(trim)
  tint(hurt * 0.55, off ? 0.3 : 0.5 * death, 0.9 * smooth(0.1, 1, death))

  switch (type) {
    case Bot.Gunner:
      return gunner()
    case Bot.HeavyGunner:
      return heavy()
    case Bot.RapidGunner:
      return rapid()
    case Bot.Healer:
      return repair()
    case Bot.Fixer:
      return mender()
    case Bot.Shield:
      return shield()
    case Bot.Barrier:
      return barrier()
    case Bot.Salvage:
      return salvage()
    case Bot.Seeker:
      return seeker()
    case Bot.EMP:
      return emp()
    case Bot.SlowField:
      return slowField()
    case Bot.Harpoon:
      return harpoon()
    case Bot.Anchor:
      return anchor()
    case Bot.Lift:
      return lift(pitch, bank)
    case Bot.Retriever:
      return retriever()
    default:
      if (type < Bot.Gannet) more(type)
      else elite(type)
  }
}

// Gunner: a lean gunship on two ducts, its one long gun on a ball under the chin, kicking back when it fires, fed
// from a box on its cheek.
function gunner() {
  const p = K.p
  const kick = 0.07 * p
  turn(0.1 * p)
  body('gunner')
  eye(0, -0.012, -0.36, 0.026)
  glow('box', K.L, 0, 0.041, 0.468, 0.03, 0.03, 0.012)
  aerial(-0.05, 0.11, 0.2, 0.13, 0.55)
  push()
  shift(0, -0.13, -0.09 + kick)
  model('gunLight', METAL)
  glow('box', K.L, 0, 0.063, -0.02, 0.014, 0.006, 0.1)
  part('cylinder', K.C, 0, 0, -0.17, 0.092, 0.035, 0.092, PI / 2)
  muzzle(0, 0, -0.625, 0.024)
  pop()
  cable(OCHRE, -0.1, -0.13, 0.0, -0.04, -0.13, -0.06, 0.02, 0.026, 2)
  for (let k = -1; k <= 1; k += 2) {
    pylon(k * 0.15, 0.03, 0.07, k * 0.31, 0.05, 0.08, 0.045)
    rotor(k * 0.42, 0.06, 0.08, 0.29, 0, k, 0.05, k * 0.1)
  }
}

// Heavy gunner: a broad armoured back with a drum of shells sunk in it and a chute down to the cannon, which runs out
// well past the nose on its recoil rams. The whole drone is thrown back when it fires.
function heavy() {
  const p = K.p
  const kick = 0.13 * p
  turn(0.13 * p)
  shift(0, 0, 0.05 * p)
  body('heavy')
  visor(0.01, -0.22, 0.26, 0.05)
  body('drum', 0, 0.15, 0.17)
  for (let k = -1; k <= 1; k += 2) {
    glow('box', mix(INNARD, K.L, 0.25 + 0.75 * p), k * 0.08, 0.122, 0.34, 0.09, 0.004, 0.045, 0.45)
    glow('box', K.L, k * 0.09, 0.02, 0.417, 0.05, 0.022, 0.008)
    rotor(k * 0.53, 0.01, 0.08, 0.35, 0, k, 0.04, 0)
  }
  aerial(0.19, 0.12, 0.28, 0.17, 0.5)
  // the cannon, sliding back between its rams
  push()
  shift(0, -0.2, -0.08)
  for (let k = -1; k <= 1; k += 2) rod('cylinder', STEEL_LT, k * 0.085, 0.07, 0.08, k * 0.07, 0.06, -0.3 + kick, 0.026)
  shift(0, 0, kick)
  body('gunHeavy')
  muzzle(0, 0, -0.78, 0.058, 1.6)
  pop()
}

// Rapid gunner: a nose-heavy wedge on four swept booms, a rotary gun as long as its hull under each cheek that spins
// up and blurs when it fires.
function rapid() {
  const p = K.p
  const t = K.t
  // it leans into the guns, and sits down a little into their kick
  shift(0, -0.012 * p, 0)
  turn(-0.08)
  body('rapid')
  visor(-0.012, -0.24, 0.12, 0.03)
  glow('box', K.L, 0, 0.012, 0.303, 0.045, 0.02, 0.008)
  aerial(0.03, 0.05, 0.2, 0.12, 0.6)
  for (let k = -1; k <= 1; k += 2) {
    rotor(k * 0.37, 0.045, -0.21, 0.24, 1, k, 0.04, 0, IVORY, 2)
    rotor(k * 0.37, 0.045, 0.3, 0.24, 1, -k, 0.04, 0, IVORY, 2)
    push()
    shift(k * 0.155, -0.075, 0.0)
    turn(0, 0, K.live > 0 ? k * t * (2 + 30 * p) : 0.4)
    model('gunSpin', METAL)
    pop()
    muzzle(k * 0.155, -0.075, -0.445, 0.026)
  }
}

// Healer: a flying ambulance. A long tank of green in an open cradle under a spine, a rotor over each end, a cross on
// its back and its cheeks, and a sprayer under its chin that mists the scavenger.
function repair() {
  const p = K.p
  const t = K.t
  shift(0, -0.02, 0)
  turn(0.04 * sin(t * 1.1) * K.live, 0, 0.03 * sin(t * 1.3) * K.live)
  rotor(0, 0.32, -0.3, 0.46, 1, 1, 0.04, 0, IVORY, 3)
  rotor(0, 0.32, 0.33, 0.46, 1, -1, 0.04, 0, IVORY, 3)
  body('healer')
  visor(-0.0, -0.4, 0.13, 0.045)
  // the tank, its light rising and falling as it pours
  glow('cylinder', K.L, 0, -0.01, -0.03, 0.2, 0.48, 0.2, PI / 2)
  glow('cylinder', mix(K.L, 0xffffff, 0.45), 0, 0.055 - 0.03 * p, -0.03, 0.12, 0.47, 0.1, PI / 2)
  // the smaller flask it is topped up from
  glow('cylinder', K.L, 0.2, -0.025, 0.07, 0.07, 0.13, 0.07, PI / 2)
  part('cylinder', IVORY2, 0.2, -0.025, -0.005, 0.082, 0.025, 0.082, PI / 2)
  part('cylinder', IVORY2, 0.2, -0.025, 0.145, 0.082, 0.025, 0.082, PI / 2)
  const cross = mix(K.L, 0xffffff, 0.3)
  glow('box', cross, 0, 0.182, 0.0, 0.026, 0.006, 0.12)
  glow('box', cross, 0, 0.182, 0.0, 0.1, 0.006, 0.03)
  for (let k = -1; k <= 1; k += 2) {
    glow('box', cross, k * 0.117, 0.0, -0.285, 0.008, 0.024, 0.07)
    glow('box', cross, k * 0.117, 0.0, -0.285, 0.008, 0.07, 0.024)
  }
  cable(RUBBER, 0, -0.1, -0.1, 0, -0.14, -0.38, 0.05, 0.02, 3)
  glow('cylinder', K.L, 0, -0.165, -0.585, 0.075, 0.008, 0.075, PI / 2)
  if (p > 0.02)
    for (let i = 0; i < 3; i++) {
      const u = (t * 1.6 + i / 3) % 1
      const r = (0.03 + 0.05 * (1 - u)) * p
      glow('orb', K.L, 0.03 * sin(i * 2.4), -0.18 - 0.05 * u, -0.61 - 0.22 * u, r, r, r)
    }
}

// Fixer: a low crab of a shell that mends the other drones. A tank of green gel in a guard on its back, two eyes on
// stalks, and four jointed arms (a torch, a gripper, two drivers) that set to work on a pulse.
function mender() {
  const p = K.p
  const t = K.t
  const live = K.live
  body('fixer')
  glow('dome', K.L, 0, 0.165, 0.06, 0.19, 0.08, 0.19)
  glow('box', K.L, 0, 0.0, -0.274, 0.08, 0.022, 0.01)
  for (let k = -1; k <= 1; k += 2) {
    rod('cylinder', METAL, k * 0.07, 0.06, -0.17, k * 0.095, 0.17, -0.22, 0.028)
    eye(k * 0.095, 0.19, -0.23, 0.04, IVORY2)
    pylon(k * 0.23, 0.0, 0.03, k * 0.33, 0.04, 0.04, 0.045)
    rotor(k * 0.44, 0.05, 0.04, 0.28, 0, k, 0.04, k * 0.08)
  }
  for (let i = 0; i < 4; i++) {
    const k = i & 1 ? 1 : -1
    const front = i < 2
    const work = front ? p : p * 0.4
    const a = sin(t * (front ? 2.1 : 1.6) + i * 1.7) * 0.25 * live + sin(t * 23 + i * 2) * 0.3 * work
    push()
    shift(k * 0.13, -0.095, front ? -0.12 : 0.13)
    turn(droop((front ? 0.5 + 0.5 * work : -0.45) + a * 0.5, front ? 0.2 : -0.2), 0, k * droop(0.35 + a * 0.4, 0.1))
    model('toolArm', K.C)
    shift(0, -0.18, 0)
    turn(droop((front ? 0.6 : -0.3) + a, 0), 0, -k * droop(0.5, 0.1))
    model('toolArm', IVORY, 0, 0, 0, 0.86)
    if (i === 0) {
      const s = 0.04 + 0.08 * work * (0.5 + 0.5 * sin(t * 67))
      part('cone', COPPER, 0, -0.18, 0, 0.055, 0.08, 0.055, PI)
      glow('orb', mix(K.L, 0xffffff, work * 0.5), 0, -0.235, 0, s, s, s)
    } else if (i === 1) {
      for (const q of [-1, 1])
        part(
          'box',
          STEEL_LT,
          q * (0.02 + 0.016 * (1 - work)),
          -0.195,
          0,
          0.016,
          0.09,
          0.034,
          0,
          0,
          q * 0.3 * (1 - work),
        )
    } else part('cylinder', STEEL_LT, 0, -0.19, 0, 0.02, 0.1, 0.02)
    pop()
  }
}

// Shield: a tall hoop that stands facing ahead, the emitter of its bubble, round a pressure vessel with a bright
// heart; a second ring turns inside the first. A duct at each side holds it up.
function shield() {
  const p = K.p
  const t = K.t
  const live = K.live
  body('shieldCore')
  glow('cylinder', K.L, 0, 0, -0.153, 0.075 + 0.03 * p, 0.012, 0.075 + 0.03 * p, PI / 2)
  glow('ring', K.L, 0, 0, 0, 0.29, 0.29, 0.3)
  eye(0, 0, -0.15, 0.028)
  push()
  turn(0, 0, live > 0 ? t * 0.35 + p * 0.8 : 0.3)
  if (p > 0) grow(1 + 0.12 * p)
  body('shieldHoop')
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU - 0.26
    glow('box', K.L, cos(a) * 0.402, sin(a) * 0.402, -0.043, 0.055, 0.03, 0.012, 0, 0, a)
  }
  pop()
  push()
  turn(live > 0 ? t * 1.3 : 0.5, 0.4)
  part('ring', STEEL_LT, 0, 0, 0, 0.56, 0.56, 0.4)
  glow('orb', K.L, 0.235, 0, 0, 0.055, 0.055, 0.055)
  glow('orb', K.L, -0.235, 0, 0, 0.055, 0.055, 0.055)
  pop()
  for (let k = -1; k <= 1; k += 2) {
    pylon(k * 0.13, 0, 0.02, k * 0.52, 0, 0.02, 0.035)
    rotor(k * 0.6, 0.0, 0.02, 0.24, 0, k, 0, k * 0.08)
  }
}

// Barrier: a low flying bulldozer. Overlapping plates canted ahead of its shoulders, and one more on a hinge at each
// side that swings out flat to block.
function barrier() {
  const p = K.p
  const fold = droop(0.62 * (1 - p), 0.95)
  body('barrier')
  glow('box', K.L, 0, 0.02, -0.316, 0.2, 0.02, 0.008)
  eye(0, 0.235, -0.02, 0.04, IVORY2)
  part('cylinder', METAL, 0, 0.16, 0.0, 0.05, 0.12, 0.05)
  for (let k = -1; k <= 1; k += 2) {
    push()
    shift(k * 0.2, -0.05, -0.24)
    turn(0, -k * fold, k < 0 ? PI : 0)
    body('barrierWing')
    glow('box', K.L, 0.19, 0, -0.042, 0.13, 0.014, 0.01)
    pop()
    pylon(k * 0.15, 0.05, 0.14, k * 0.29, 0.18, 0.16, 0.05)
    rotor(k * 0.41, 0.22, 0.16, 0.33, 0, k, 0.04, k * 0.12)
    glow('box', K.L, k * 0.05, 0.0, 0.333, 0.05, 0.02, 0.008)
  }
}

// Salvage: a flying truck on four bare rotors: a cab, an open bed of scrap behind it, two arms with hooked hands that
// close on what they find, and a magnet swinging on a line underneath.
function salvage() {
  const p = K.p
  const t = K.t
  const live = K.live
  const g = smooth(0, 0.6, p)
  body('salvage')
  visor(0.05, -0.19, 0.2, 0.07)
  glow('box', K.L, 0, 0.06, 0.41, 0.14, 0.02, 0.008, -0.18)
  part('box', RUST, -0.07, 0.07, 0.17, 0.12, 0.12, 0.14, 0.4, 0.6, 0.2)
  part('oct', STEEL_LT, 0.07, 0.08, 0.28, 0.16, 0.16, 0.16, 0.3)
  part('cylinder', COPPER, 0.03, 0.12, 0.15, 0.05, 0.24, 0.05, 0.9, 0.3, 0.4)
  part('hex', OCHRE, -0.07, 0.07, 0.3, 0.11, 0.05, 0.11, 0.5, 0.2, 0.3)
  for (let i = 0; i < 4; i++) {
    const x = i & 1 ? 1 : -1
    const z = i & 2 ? 0.36 : -0.26
    rotor(x * 0.41, 0.12, z, 0.32, 2, x * (z > 0 ? 1 : -1), 0, 0, IVORY, 2)
    part('cylinder', K.C, x * 0.41, 0.06, z, 0.08, 0.05, 0.08)
  }
  for (let k = -1; k <= 1; k += 2) {
    const reach = sin(t * 1.4 + k) * 0.015 * live
    const ex = k * 0.2,
      ey = droop(-0.1, -0.16),
      ez = -0.34
    const wx = k * lerp(0.13, 0.06, g),
      wy = droop(lerp(-0.14, -0.12, g) + reach, -0.24),
      wz = droop(lerp(-0.5, -0.46, g) - reach, -0.44)
    rod('box', METAL, k * 0.12, -0.05, -0.2, ex, ey, ez, 0.05, 0.05)
    rod('box', IVORY2, ex, ey, ez, wx, wy, wz, 0.04, 0.045)
    part('cylinder', OCHRE, ex, ey, ez, 0.075, 0.06, 0.075, 0, 0, PI / 2)
    push()
    shift(wx, wy, wz)
    turn(0, k > 0 ? PI * 0 : 0, k > 0 ? PI : 0)
    turn(0, droop(0.35 * (1 - g), 0.6))
    model('hook', METAL, 0.0, 0, 0, 0.8)
    pop()
  }
  const held = smooth(0.15, 0.5, p)
  if (held > 0) part('box', RUST, 0, -0.13, -0.55, 0.09 * held, 0.07 * held, 0.08 * held, 0.4, 0.6)
  push()
  shift(0, -0.09, 0.16)
  turn(sin(t * 2.1) * 0.2 * live, 0, cos(t * 1.7) * 0.15 * live)
  const line = K.off ? 0.05 : droop(0.14, 0.2)
  part('cylinder', INNARD, 0, -line / 2, 0, 0.016, line, 0.016)
  part('cylinder', SLATE_DK, 0, -line - 0.02, 0, 0.17, 0.05, 0.17)
  part('cylinder', COPPER, 0, -line - 0.055, 0, 0.13, 0.03, 0.13)
  glow('cylinder', K.L, 0, -line - 0.073, 0, 0.14, 0.01, 0.14)
  pop()
}

// Retriever: the Salvage truck grown into a hauler on four ducts: a tall cab, a skip heaped with what it has found, and a
// crane that reaches out over the cab. The claw hanging from it drops, closes and comes up full.
function retriever() {
  const p = K.p
  const t = K.t
  const live = K.live
  const shut = smooth(0, 0.6, p)
  body('retriever')
  visor(0.1, -0.35, 0.27, 0.1)
  for (let k = -1; k <= 1; k += 2) {
    glow('box', K.L, k * 0.12, -0.05, -0.475, 0.07, 0.045, 0.012)
    rotor(k * 0.5, 0.08, -0.25, 0.4, 0, k, 0.03, k * 0.05)
    rotor(k * 0.5, 0.08, 0.43, 0.4, 0, -k, 0.03, k * 0.05)
  }
  glow('box', K.L, 0, 0.09, 0.57, 0.24, 0.03, 0.012, -0.16)
  // What it has gathered so far.
  part('box', RUST, -0.1, 0.13, 0.12, 0.18, 0.17, 0.2, 0.4, 0.6, 0.2)
  part('oct', STEEL_LT, 0.09, 0.15, 0.2, 0.24, 0.24, 0.24, 0.3)
  part('hex', OCHRE, -0.08, 0.15, 0.36, 0.2, 0.09, 0.2, 0.5, 0.2, 0.3)
  part('cylinder', COPPER, 0.06, 0.2, 0.34, 0.07, 0.36, 0.07, 0.9, 0.3, 0.4)
  push()
  shift(0, 0.22, -0.05)
  turn(0, 0.12 * sin(t * 0.7) * live * (1 - p))
  model('crane', IVORY)
  model('craneTrim', K.C)
  glow('orb', sin(t * 4) > 0.2 && live > 0 ? K.L : mix(INNARD, K.L, 0.3), 0, 0.37, 0.08, 0.05, 0.05, 0.05)
  shift(0, 0.32, -0.56)
  turn(sin(t * 1.9) * 0.1 * live, 0, cos(t * 1.5) * 0.1 * live)
  const line = droop(0.2, 0.26) + 0.24 * sin(Math.PI * min(1, p * 1.2)) * live
  part('cylinder', INNARD, 0, -line / 2, 0, 0.018, line, 0.018)
  shift(0, -line, 0)
  part('cylinder', METAL, 0, -0.02, 0, 0.13, 0.07, 0.13)
  glow('cylinder', K.L, 0, -0.02, 0, 0.14, 0.02, 0.14)
  for (let i = 0; i < 3; i++) {
    push()
    turn(0, (i * TAU) / 3)
    shift(0, -0.04, -0.045)
    turn(-PI / 2 + lerp(0.55, 0.12, shut), 0, PI / 2)
    model('hook', METAL, 0, 0, 0, 0.95)
    pop()
  }
  if (shut > 0.3 && live > 0) part('box', RUST, 0, -0.13, 0, 0.1 * shut, 0.1 * shut, 0.1 * shut, 0.4, 0.6)
  pop()
}

// Seeker: a scout. A small round hull that is mostly the dish on its back, which sweeps, and spins when it finds
// something; and rings of signal sent out ahead.
function seeker() {
  const p = K.p
  const t = K.t
  const live = K.live
  body('seeker')
  eye(0, -0.0, -0.215, 0.062, IVORY2)
  glow('box', K.L, 0, 0.03, 0.282, 0.05, 0.024, 0.01)
  push()
  shift(0, 0.3, 0.08)
  turn(0, live > 0 ? sin(t * 1.3) * 1.1 + p * PI * 4 : 0.8)
  turn(0.3)
  body('dish', 0, 0.03, -0.04)
  glow('orb', K.L, 0, 0.03, -0.29, 0.04, 0.04, 0.04)
  pop()
  for (let k = -1; k <= 1; k += 2) {
    aerial(k * 0.07, 0.06, -0.12, 0.2, -0.45, k * 0.4)
    pylon(k * 0.13, 0.0, 0.08, k * 0.25, 0.02, 0.09, 0.04)
    rotor(k * 0.35, 0.03, 0.09, 0.26, 0, k, 0.05, k * 0.08)
  }
  for (let i = 0; i < 2; i++) {
    const u = 1 - p - i * 0.3
    if (p > 0.02 && u > 0 && u < 1) {
      const s = 0.2 + u * 0.5
      glow('ring', K.L, 0, 0, -0.32 - u * 0.5, s, s, s * 0.5 * (1 - u))
    }
  }
}

// EMP: a tall stack of insulators on a heavy foot, crowned with a ring of bare metal that lifts and arcs on a pulse;
// three coils round it and three ducts under them. The whole drone turns slowly.
function emp() {
  const p = K.p
  const t = K.t
  const live = K.live
  const ext = 0.09 * p
  turn(0, live > 0 ? t * 0.5 + p * 2.094 : 0.2)
  body('emp')
  glow('cylinder', K.L, 0, -0.304, 0, 0.12, 0.01, 0.12)
  part('cylinder', METAL, 0, 0.17 + ext / 2, 0, 0.06, 0.1 + ext, 0.06)
  model('empCrown', IVORY, 0, 0.25 + ext, 0)
  glow('orb', K.L, 0, 0.33 + ext, 0, 0.1 + 0.08 * p, 0.12 + 0.08 * p, 0.1 + 0.08 * p)
  part('cone', IVORY2, 0, 0.42 + ext, 0, 0.03, 0.12, 0.03)
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.4
    part(
      'cone',
      STEEL_LT,
      cos(a) * (0.29 + ext * 0.5),
      0.25 + ext,
      sin(a) * (0.29 + ext * 0.5),
      0.045,
      0.14 + ext,
      0.045,
      0,
      -a,
      -PI / 2,
    )
  }
  if (p > 0.04)
    for (let i = 0; i < 3; i++) {
      if (sin(t * 83 + i * 2.1) < -0.2) continue
      const a = (i * 2 + (Math.floor(t * 17) & 1)) * 1.047 + 0.52
      glow(
        'box',
        mix(K.L, 0xffffff, 0.5),
        cos(a) * 0.4,
        0.22 + sin(t * 71 + i) * 0.1,
        sin(a) * 0.4,
        0.014,
        0.014,
        0.42,
        0.6 * sin(t * 59 + i),
        -a,
      )
    }
  for (let i = 0; i < 3; i++) {
    push()
    turn(0, i * 2.094 + PI / 6)
    glow('orb', mix(INNARD, K.L, 0.4 + 0.6 * p), 0.155, 0.095, 0, 0.04, 0.04, 0.04)
    rotor(0.43, -0.13, 0, 0.25, 0, 1, 0, -0.22, IVORY, 3)
    pop()
  }
}

// Slow field: a small carrier with a great lattice ring hung under it, which turns, and quickens as it works.
function slowField() {
  const p = K.p
  const t = K.t
  const live = K.live
  body('slow')
  visor(0.2, -0.17, 0.14, 0.05)
  glow('box', K.L, 0, 0.215, 0.254, 0.05, 0.02, 0.008)
  for (let k = -1; k <= 1; k += 2) rotor(k * 0.31, 0.24, 0.02, 0.27, 0, k, 0.04, k * 0.08)
  push()
  shift(0, -0.1, 0)
  turn(0.05 * sin(t * 1.1) * live, live > 0 ? t * 0.45 + p * 1.5 : 0.3, 0.05 * cos(t * 0.9) * live + 0.12 * K.slack)
  body('lattice')
  for (let i = 0; i < 4; i++)
    glow('box', K.L, cos(i * 1.571) * 0.5, -0.045, sin(i * 1.571) * 0.5, 0.05, 0.02, 0.08, 0, -i * 1.571)
  glow('halo', mix(INNARD, K.L, 0.45 + 0.55 * p), 0, 0.004, 0, 0.84, 0.03 + 0.02 * p, 0.84)
  const swell = 1 + 0.05 * sin(t * 1.2) * live + 0.25 * p
  glow('orb', K.L, 0, 0.04, 0, 0.12 * swell, 0.09 * swell, 0.12 * swell)
  pop()
  part('cylinder', METAL, 0, 0.02, 0, 0.05, 0.14, 0.05)
  if (live > 0)
    for (let i = 0; i < 2; i++) {
      const u = (t * 0.22 + i / 2) % 1
      const s = (0.6 + u * 0.5) * (1 + 0.25 * p)
      glow('halo', mix(K.L, INNARD, 0.45 - 0.45 * p), 0, -0.16 - u * 0.12, 0, s, 0.02 * (1 - u), s)
    }
}

// Harpoon: a flying crossbow. A barbed lance lies along the stock between two swept limbs, drawn on a cord, and leaps
// out on its line from the reel at its flank.
function harpoon() {
  const p = K.p
  const shot = 0.5 * sqrt(p)
  body('harpoon')
  eye(0, -0.015, -0.425, 0.032)
  glow('box', K.L, 0, 0.02, 0.424, 0.04, 0.022, 0.008)
  push()
  shift(0, 0.12, -0.14 - shot)
  model('lance', IVORY)
  model('lanceTrim', K.C)
  glow('cylinder', K.L, 0, 0, 0.312, 0.035, 0.008, 0.035, PI / 2)
  pop()
  // the cord, from the tip of each limb to the back of the lance, slack once it has gone
  const nock = p > 0.02 ? -0.2 + 0.12 * (1 - p) : 0.14
  for (let k = -1; k <= 1; k += 2) {
    rod('cylinder', STEEL_LT, k * 0.5, 0.09, -0.2, 0, 0.12, nock, 0.012)
    pylon(k * 0.13, 0.0, 0.2, k * 0.25, 0.03, 0.23, 0.045)
    rotor(k * 0.36, 0.04, 0.25, 0.29, 0, k, 0.05, k * 0.08)
  }
  rod('cylinder', INNARD, 0.16, 0.06, 0.02, 0, 0.12, 0.14 - shot, 0.012)
  push()
  shift(0.14, -0.02, 0.02)
  turn(p * PI * 4)
  body('reel')
  pop()
}

// Anchor: a pile driver. A spike in an open frame between two ducts; it drops the spike, and three stabilisers splay
// round it to hold what it has pinned.
function anchor() {
  const p = K.p
  const drive = 0.3 * p + 0.04 * K.slack
  shift(0, 0.08, 0)
  body('anchor')
  eye(0, 0.1, -0.13, 0.036)
  glow('box', K.L, 0, 0.405, -0.058, 0.13, 0.02, 0.008)
  part('cylinder', IVORY2, 0, 0.46, 0, 0.05, 0.03, 0.05)
  push()
  shift(0, 0.12 - drive, 0)
  body('pile')
  glow('ring', K.L, 0, -0.2, 0, 0.13, 0.13, 0.35, PI / 2)
  pop()
  for (let i = 0; i < 3; i++) {
    push()
    turn(0, i * 2.094 + PI / 2)
    shift(0.115, -0.2, 0)
    turn(0, 0, droop(0.2 + 0.75 * smooth(0, 0.6, p), 0.9))
    model('spreader', METAL, 0, 0, 0, 1)
    pop()
  }
  for (let k = -1; k <= 1; k += 2) rotor(k * 0.42, 0.09, 0.02, 0.33, 0, -k, 0, k * 0.08)
}

// Lift: the strong one. A thick body on an X of beams with four big guarded rotors, and a winch under its belly that
// lowers a three-fingered claw on its cable. Carrying the scavenger, it closes the claw on their hand half a metre
// below it, pulls the cable taut, leans its rotors out and runs them hard.
function lift(pitch: number, bank: number) {
  const p = K.p
  const t = K.t
  const strain = p * K.live
  const quiver = strain * 0.006 * sin(t * 21)
  shift(quiver, -0.015 * strain, 0)
  body('lift')
  visor(0.0, -0.21, 0.24, 0.055)
  glow('box', K.L, 0, 0.0, 0.264, 0.14, 0.024, 0.008)
  for (let i = 0; i < 4; i++) {
    const x = i & 1 ? 1 : -1
    const z = i & 2 ? 1 : -1
    rotor(x * 0.46, 0.14, z * 0.42, 0.46, 1, x * z, z * 0.12 * strain, -x * 0.12 * strain, IVORY, 3)
  }
  skids(-0.25, 0.22, -0.24, 0.24, -0.09)
  // the cable and the claw; the claw hangs true whatever way the drone leans
  push()
  turn(-pitch * (1 - K.death) * (1 - strain) * 0.5, 0, bank * (1 - K.death) * (1 - strain) * 0.5)
  // a wreck has wound its claw up under the winch; a dying one lets it drop
  const drop = K.off ? 0.17 : lerp(0.25, 0.4, strain) + 0.1 * K.slack
  rod('cylinder', INNARD, 0, -0.17, 0, 0, -drop + 0.06, 0, 0.03)
  shift(0, -drop, 0)
  part('cylinder', SLATE_DK, 0, 0.035, 0, 0.2, 0.09, 0.2)
  part('cylinder', OCHRE, 0, 0.015, 0, 0.21, 0.028, 0.21)
  glow('ring', K.L, 0, 0.08, 0, 0.15, 0.15, 0.35, PI / 2)
  const close = droop(lerp(0.55, -0.2, strain), 0.9)
  for (let i = 0; i < 3; i++) {
    push()
    turn(0, i * 2.094 + 0.5)
    shift(0, 0.0, -0.08)
    turn(close)
    model('finger', OCHRE)
    pop()
  }
  pop()
}
