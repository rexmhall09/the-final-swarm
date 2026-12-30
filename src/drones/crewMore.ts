import { Bot } from '../game/ids'
import { PI, glow, mix, model, part, pop, push, rod, shift, smooth, turn } from './crewParts'
import {
  COPPER,
  INNARD,
  IVORY,
  K,
  METAL,
  RUBBER,
  STEEL,
  STEEL_LT,
  TAU,
  body,
  cable,
  eye,
  flare,
  muzzle,
  pylon,
  rotor,
  strand,
  visor,
} from './crewKit'

// Friendly drones 14 to 26 (crew.ts draws the first fourteen): the Booster, the five later gunners, the four the
// guardians leave behind, and the three that fill gaps. Their bodies and tools are modelled in crewBodies.ts. Each reads
// `K` for how it is doing.

const { sin, cos } = Math

// What is left of the Remnant's kit on the Echo.
const TEAL = 0x2a5357
const VERMILION = 0xe0452b
const SAFFRON = 0xf0a630
const YELLOW_DK = 0xc9b160
const BEAM = 0xfff3a6

export function more(type: number) {
  switch (type) {
    case Bot.Booster:
      return booster()
    case Bot.Splitter:
      return splitter()
    case Bot.Scatter:
      return scatter()
    case Bot.Lancer:
      return lancer()
    case Bot.Arc:
      return arc()
    case Bot.Mortar:
      return mortar()
    case Bot.Mire:
      return mire()
    case Bot.Beacon:
      return beacon()
    case Bot.Warden:
      return warden()
    case Bot.Echo:
      return echo()
    case Bot.Riposte:
      return riposte()
    case Bot.Thresher:
      return thresher()
    default:
      return picket()
  }
}

// Booster: two jet engines with a spine between them and one duct on its back to hold it up; the flames lengthen as the
// scavenger runs.
function booster() {
  const p = K.p
  const t = K.t
  const live = K.live
  body('booster')
  visor(0.005, -0.235, 0.11, 0.035)
  rotor(0, 0.13, -0.04, 0.24, 0, 1, 0.04, 0)
  for (let k = -1; k <= 1; k += 2) {
    const x = k * 0.245
    const flame = live * (0.12 + 0.04 * sin(t * 43 + k) + 0.36 * p)
    body('jet', x, 0, 0.05)
    push()
    shift(x, 0, -0.13)
    turn(0, 0, live > 0 ? k * t * (6 + 20 * p) : 0.2)
    model('fan', STEEL_LT, 0, 0, 0, 0.87)
    pop()
    glow('cylinder', K.L, x, 0, 0.215, 0.13, 0.01, 0.13, PI / 2)
    if (flame > 0.01) {
      glow('cone', K.L, x, 0, 0.28 + flame / 2, 0.12, flame, 0.12, PI / 2)
      glow('cone', 0xffffff, x, 0, 0.28 + flame * 0.3, 0.07, flame * 0.6, 0.07, PI / 2)
    }
  }
}

// Splitter: a catamaran. A prism turns in the gap between its two bows, lit from a prong on each, and the prongs lean
// further out as it breaks one shot into three.
function splitter() {
  const p = K.p
  const t = K.t
  const live = K.live
  const open = 0.3 + 0.16 * p
  body('splitter')
  eye(0, 0.03, 0.02, 0.034)
  for (let k = -1; k <= 1; k += 2) {
    push()
    shift(k * 0.12, 0.0, -0.28)
    turn(0, -k * open)
    body('prong')
    glow('cylinder', K.L, 0, 0, -0.407, 0.036, 0.008, 0.036, PI / 2)
    pop()
    const tx = k * (0.12 + 0.4 * sin(open))
    const tz = -0.28 - 0.4 * cos(open)
    if (live > 0) rod('cylinder', mix(INNARD, K.L, 0.5 + 0.5 * p), tx, 0, tz, 0, 0.0, -0.2, 0.012, 0.012, true)
    pylon(k * 0.16, 0.02, 0.17, k * 0.3, 0.0, 0.17, 0.05)
    rotor(k * 0.4, 0.0, 0.17, 0.23, 2, k, 0.05, k * 0.08, IVORY, 4)
    glow('box', K.L, k * 0.12, 0.012, 0.403, 0.03, 0.02, 0.008)
  }
  push()
  shift(0, 0.0, -0.2)
  turn(live > 0 ? t * 1.5 + p * 6 : 0.4, live > 0 ? t * 0.9 : 0.3)
  const s = 0.1 + 0.05 * p
  glow('oct', mix(K.L, 0xffffff, 0.5 * p), 0, 0, 0, s * 1.1, s * 1.7, s * 1.1)
  pop()
  // the fork that holds it
  for (let k = -1; k <= 1; k += 2) rod('cylinder', METAL, k * 0.03, 0.01, -0.06, k * 0.075, 0, -0.2, 0.016)
}

// Scatter: five short barrels side by side out of one wide breech, which slides back between its pistons when it fires.
function scatter() {
  const p = K.p
  const kick = 0.1 * p
  turn(0.12 * p)
  shift(0, 0, 0.04 * p)
  body('scatter')
  eye(0, 0.155, 0.0, 0.03)
  glow('box', K.L, 0, 0.02, 0.363, 0.09, 0.022, 0.008)
  push()
  shift(0, -0.005, -0.13 + kick)
  model('barrels', METAL)
  const s = 0.05 + 0.05 * p
  for (let i = -2; i <= 2; i++)
    glow('cylinder', mix(INNARD, K.L, 0.35 + 0.65 * p), i * 0.098, 0, -0.303, 0.048, 0.01, 0.048, PI / 2)
  if (p > 0.04) for (let i = -2; i <= 2; i++) flare(i * 0.098, 0, -0.33, s * (i % 2 ? 2 : 2.8))
  pop()
  for (let k = -1; k <= 1; k += 2) {
    pylon(k * 0.26, 0.02, 0.08, k * 0.36, 0.05, 0.1, 0.05)
    rotor(k * 0.46, 0.06, 0.11, 0.3, 0, k, 0.05, k * 0.12)
  }
}

// Lancer: all gun. Two very long rails with the light running down between them, behind them a small body on two ducts;
// the rails slide back when it fires.
function lancer() {
  const p = K.p
  const slide = 0.08 * p
  body('lancer')
  push()
  shift(0, 0, slide)
  body('rails')
  glow('box', mix(INNARD, K.L, 0.3 + 0.7 * p), 0, 0, -0.38, 0.014, 0.045, 0.88)
  pop()
  if (p > 0.04) muzzle(0, 0, -0.85 + slide, 0.03, 1.5)
  eye(0, 0.13, 0.1, 0.03)
  cable(RUBBER, 0.1, -0.09, 0.16, 0.03, -0.09, 0.0, 0.03, 0.018, 2)
  cable(RUBBER, -0.1, -0.09, 0.16, -0.03, -0.09, 0.0, 0.03, 0.018, 2)
  for (let k = -1; k <= 1; k += 2) {
    pylon(k * 0.13, 0.02, 0.34, k * 0.24, 0.05, 0.36, 0.045)
    rotor(k * 0.34, 0.06, 0.37, 0.28, 0, k, 0.05, k * 0.1)
  }
  glow('box', K.L, 0, 0.02, 0.553, 0.045, 0.024, 0.008)
}

// Arc: an electrode shut in three long claws, wound with copper, that crackles when it fires.
function arc() {
  const p = K.p
  const t = K.t
  const jolt = p * (0.6 + 0.4 * sin(t * 67))
  // the bolt pushes it back a little while it fires
  shift(0, 0, 0.012 * p)
  body('arcCaster')
  eye(0, 0.145, 0.0, 0.034)
  for (let i = 0; i < 3; i++) {
    push()
    turn(0, 0, i * 2.094)
    shift(0, 0.075, -0.03)
    turn(-0.12 - 0.22 * p)
    model('claw', 0xcfc5a8)
    pop()
  }
  const s = 0.07 + 0.09 * jolt
  glow('orb', mix(K.L, 0xffffff, 0.5 * p), 0, 0, -0.37, s, s, s)
  if (p > 0.04)
    for (let i = 0; i < 3; i++) {
      if (sin(t * 83 + i * 2.1) < -0.2) continue
      const a = i * 2.094 + (Math.floor(t * 19) & 1)
      glow(
        'box',
        mix(K.L, 0xffffff, 0.6),
        cos(a) * 0.07,
        sin(a) * 0.07,
        -0.44 - 0.06 * i,
        0.014,
        0.014,
        0.2,
        sin(t * 59 + i),
        cos(t * 47 + i * 2),
      )
    }
  for (let k = -1; k <= 1; k += 2) {
    cable(COPPER, k * 0.06, 0.17, 0.1, k * 0.05, 0.06, -0.06, 0.0, 0.016, 2)
    pylon(k * 0.15, 0.04, 0.24, k * 0.26, 0.08, 0.26, 0.045)
    rotor(k * 0.36, 0.1, 0.27, 0.28, 0, k, 0.05, k * 0.2)
  }
  glow('box', K.L, 0, 0.015, 0.433, 0.05, 0.022, 0.008)
}

// Mortar: a fat tube on trunnions, tilted at the sky over a squat carriage with a rack of shells behind it; it rams
// the tube down and squats when it fires.
function mortar() {
  const p = K.p
  const kick = 0.13 * p
  shift(0, -0.05 * p, 0)
  body('mortar')
  visor(-0.075, -0.18, 0.26, 0.05)
  for (let i = -1; i <= 1; i++) glow('orb', K.L, i * 0.095, 0.155, 0.25, 0.03, 0.03, 0.03)
  push()
  shift(0, 0.12, 0.02)
  turn(-0.7)
  shift(0, 0.06 - kick, 0)
  body('mortarTube')
  glow('cylinder', mix(INNARD, K.L, 0.25 + 0.5 * p), 0, 0.27, 0, 0.17, 0.01, 0.17)
  if (p > 0.04) {
    push()
    turn(PI / 2)
    flare(0, 0, -0.32, 0.2 + 0.34 * p)
    pop()
  }
  pop()
  for (let k = -1; k <= 1; k += 2) {
    pylon(k * 0.24, -0.04, 0.13, k * 0.33, -0.01, 0.14, 0.05)
    rotor(k * 0.44, 0.0, 0.15, 0.32, 0, k, 0.04, k * 0.08)
  }
}

// Mire, left by the bog guardian: a three-fan tanker of old iron. A tank of acid sits in the middle of its hull under
// three hoops and a gun on the nose throws it. The bog has left moss on the plates.
function mire() {
  const L = K.L
  const p = K.p
  const t = K.t
  const live = K.live
  const slop = 0.05 * sin(t * 2.3) * live
  turn(-0.12 * p, 0, 0)
  body('mire')
  glow('dome', L, 0, 0.13, 0, 0.33, 0.19 + 0.03 * p, 0.33, slop, 0, slop)
  for (let i = 0; i < 3; i++) {
    const u = (t * 0.5 + i / 3) % 1
    const s = 0.045 * sin(PI * u) * (live + 0.2)
    glow('orb', mix(L, 0xffffff, 0.45), cos(i * 2.3 + 1) * 0.11, 0.06 + 0.12 * u, sin(i * 2.3 + 1) * 0.11, s, s, s)
  }
  for (let i = 0; i < 3; i++) {
    const a = PI / 2 + i * 2.094
    rotor(cos(a) * 0.45, 0.0, -sin(a) * 0.45, 0.3, 0, i ? 1 : -1, 0, 0)
  }
  push()
  shift(0, -0.05, -0.3 + 0.07 * p)
  turn(0.45)
  body('acidGun')
  // a bead of acid at the lip, then gobs of it flung out
  glow('orb', L, 0, 0, -0.21, 0.1, 0.1, 0.06)
  if (p > 0.04)
    for (let i = 0; i < 4; i++) {
      const u = (t * 2.2 + i / 4) % 1,
        g = 0.09 * p * (1 - 0.6 * u)
      glow('orb', L, 0.05 * sin(i * 2.4) * u, 0.05 * cos(i * 3.1) * u - 0.05 * u * u, -0.24 - 0.3 * u, g, g, g * 1.4)
    }
  pop()
  eye(0.11, 0.075, -0.215, 0.034)
}

// Beacon, left by the living mast: a tall drone on two big rotors, one above the other, banded red and white like the
// mast. The great lamp slung in its yoke holds one beam, and burns brighter the longer it does.
function beacon() {
  const L = K.L
  const p = K.p
  const t = K.t
  const live = K.live
  turn(0.03 * sin(t * 0.7) * live, 0, 0)
  body('beacon')
  rotor(0, 0.36, 0, 0.84, 2, 1, 0, 0, 0xcfc5a8, 3)
  rotor(0, 0.52, 0, 0.84, 2, -1, 0, 0, 0xcfc5a8, 3)
  glow('orb', mix(INNARD, L, K.lit * (0.6 + 0.4 * sin(t * 4))), 0, 0.62, 0, 0.08, 0.08, 0.08)
  for (let k = -1; k <= 1; k += 2) {
    glow('box', L, k * 0.185, 0.1, -0.058, 0.055, 0.02, 0.01)
    rod('cylinder', STEEL, k * 0.21, 0.14, 0.09, k * 0.27, 0.36, 0.13, 0.012)
  }
  push()
  shift(0, -0.21, 0)
  turn(0.04 * sin(t * 1.3) * live * (1 - p))
  body('searchlight')
  const s = 0.18 + 0.04 * p
  glow('cylinder', mix(L, 0xffffff, 0.3 * p), 0, 0, -0.155, s, 0.012, s, PI / 2)
  glow('orb', mix(L, 0xffffff, 0.4 + 0.4 * p), 0, 0, -0.16, 0.07 + 0.06 * p, 0.07 + 0.06 * p, 0.05)
  if (p > 0.05)
    for (let i = 0; i < 3; i++) {
      const r = (0.22 + 0.07 * i) * (0.4 + 0.6 * p)
      glow('halo', L, 0, 0, -0.24 - 0.07 * i, r, 0.012, r, PI / 2)
    }
  pop()
  glow('box', L, 0, 0.095, 0.524, 0.02, 0.018, 0.008)
}

// Warden, left by the halls: a small bright core in a ring of five heavy plates, which open round it like a flower when
// it throws its shield over the swarm, with racks of shards standing between them.
function warden() {
  const L = K.L
  const p = K.p
  const t = K.t
  const live = K.live
  body('warden')
  rotor(0, 0.21, 0, 0.42, 0, 1, 0, 0, 0xcfc5a8, 4)
  eye(0, -0.02, -0.165, 0.04)
  glow('halo', L, 0, 0.015, 0, 0.37 + 0.05 * p, 0.03, 0.37 + 0.05 * p)
  push()
  turn(0, live > 0 ? t * 0.22 : 0.2)
  for (let i = 0; i < 5; i++) {
    push()
    turn(0, PI / 10 + (i * TAU) / 5)
    shift(0.27 + 0.13 * p, -0.04 + 0.03 * p, 0)
    turn(0, 0, 0.1 - 0.75 * p)
    body('petal')
    glow('box', L, 0.066, 0.02, 0, 0.008, 0.12, 0.02)
    pop()
    part(
      'box',
      METAL,
      cos(PI / 10 + (i * TAU) / 5) * (0.21 + 0.06 * p),
      -0.045,
      -sin(PI / 10 + (i * TAU) / 5) * (0.21 + 0.06 * p),
      0.16 + 0.12 * p,
      0.03,
      0.04,
      0,
      PI / 10 + (i * TAU) / 5,
    )
  }
  pop()
  // the shards, standing in their racks
  for (let i = 0; i < 5; i++) {
    const a = PI / 10 + PI / 5 + (i * TAU) / 5
    glow('spike', mix(L, 0xffffff, 0.3), cos(a) * 0.19, 0.085 + 0.05 * p, -sin(a) * 0.19, 0.035, 0.12, 0.035)
  }
  glow('orb', L, 0, -0.23, 0, 0.12 + 0.1 * p, 0.08 + 0.1 * p, 0.12 + 0.1 * p)
  glow('halo', L, 0, -0.27 - 0.03 * sin(t * 2) * live, 0, 0.32 + 0.3 * p, 0.012, 0.32 + 0.3 * p)
}

// Echo, left by the Remnant: a long-tailed hunter built from its kit, with its broken mask for a face and its light gun
// under the chin, a strip of the scarf still tied behind.
function echo() {
  const L = K.L
  const p = K.p
  const t = K.t
  const live = K.live
  const kick = 0.08 * p
  body('echo', 0, 0, 0, 1, 0, 0, 0, TEAL)
  model('echoMask', 0xd8ceb4, 0, 0.0, -0.31)
  // one lens, behind the mask's good eye
  model('lens', STEEL_LT, 0.06, 0.03, -0.34, 0.036)
  const e = 0.052 + 0.02 * p
  glow('cylinder', L, 0.06, 0.03, -0.37, e, 0.008, e * (1 - 0.85 * K.shut), PI / 2)
  for (let k = -1; k <= 1; k += 2) rotor(k * 0.41, 0.06, -0.08, 0.3, 0, k, 0.05)
  rotor(0, 0.12, 0.56, 0.22, 0, 1, 0.12)
  rod('box', METAL, 0, 0.07, 0.48, 0, 0.12, 0.56, 0.03, 0.05)
  // two short tatters of old cloth tied round its tail
  for (let k = -1; k <= 1; k += 2)
    strand(k * 0.05, 0.03, 0.42, 2, 0.09, 0.05, 0.014, VERMILION, SAFFRON, t, 0.35 * live, k)
  push()
  shift(0, -0.18, -0.12 + kick)
  model('gunRelic', METAL)
  glow('cylinder', mix(YELLOW_DK, BEAM, 0.5 + 0.5 * p), 0, 0, -0.34, 0.03, 0.2, 0.03, PI / 2)
  if (p > 0.04) flare(0, 0, -0.44, 0.12 + 0.24 * p)
  pop()
}

// Riposte: a fencer. A needle of a hull with a sabre folded along each flank. When it answers a dodged hit it sweeps the
// blades wide, edges forward, dips its nose and drives a point of light out ahead.
function riposte() {
  const L = K.L
  const p = K.p
  const open = smooth(0, 1, p)
  const lunge = 0.18 * p
  turn(-0.22 * p)
  shift(0, 0, -lunge * 0.5)
  body('riposte')
  visor(0.01, -0.29, 0.1, 0.03)
  part('cylinder', STEEL_LT, 0, 0, -0.47 - lunge * 0.5, 0.022, 0.16 + lunge, 0.022, PI / 2)
  glow('spike', mix(INNARD, L, 0.35 + 0.65 * p), 0, 0, -0.6 - lunge, 0.035, 0.12 + 0.1 * p, 0.035, -PI / 2)
  for (let k = -1; k <= 1; k += 2) {
    push()
    shift(k * 0.11, 0.02, -0.02)
    // swept back at rest, spread to strike; the left blade is the right one turned over
    turn(0, k * (0.12 + 1.15 * open), k < 0 ? PI : 0)
    body('sabre')
    glow('box', mix(INNARD, L, 0.4 + 0.6 * p), 0.03, 0.026, 0.0, 0.03, 0.008, 0.06)
    pop()
    glow('cylinder', L, k * 0.055, -0.01, 0.43, 0.04 + 0.02 * p, 0.03 + 0.1 * p, 0.04 + 0.02 * p, PI / 2)
  }
  part('cylinder', METAL, 0, 0.11, 0.04, 0.05, 0.08, 0.05)
  rotor(0, 0.17, 0.04, 0.32, 0, 1, 0.04)
}

// Thresher: a mine flail that flies. A gantry between two ducts carries an axle hung with weighted chains; when it
// lashes, the axle races and the weights whirl out round it.
function thresher() {
  const p = K.p
  const t = K.t
  const live = K.live
  const whirl = smooth(0, 1, p)
  turn(0, 0, 0.05 * sin(t * 1.3) * live)
  shift(0, -0.02, 0)
  body('thresher')
  visor(0.155, -0.1, 0.24, 0.05)
  const roll = live > 0 ? t * 17 * whirl : 0
  push()
  shift(0, -0.06, 0.02)
  push()
  turn(live > 0 ? t * (1.2 + 16 * p) : 0.3)
  model('flailAxle', METAL)
  pop()
  // three chains from each of the four hubs' gaps: hanging and swaying at rest, straight out as it spins
  for (let i = 0; i < 6; i++) {
    const x = ((i % 3) - 1) * 0.14 + (i > 2 ? 0.0 : 0)
    push()
    shift(x, 0, 0)
    turn(
      (i > 2 ? PI * whirl : 0) + roll + (1 - whirl) * ((i > 2 ? 0.28 : -0.28) + 0.16 * sin(t * 2.1 + i * 1.3) * live),
      0,
      (1 - whirl) * 0.08 * cos(t * 1.7 + i) * live,
    )
    shift(0, -0.05 - 0.02 * whirl, 0)
    body('chain')
    if (whirl > 0.1) glow('box', mix(INNARD, K.L, whirl), 0, -0.275, 0, 0.05, 0.014, 0.05)
    pop()
  }
  pop()
  for (let k = -1; k <= 1; k += 2) {
    glow('cylinder', mix(INNARD, K.L, 0.5 + 0.5 * p), k * 0.348, -0.06, 0.02, 0.07, 0.008, 0.07, 0, 0, PI / 2)
    rotor(k * 0.53, 0.18, 0.02, 0.31, 0, k, 0, k * 0.1)
  }
}

// Picket: a gun platform ringed with launch tubes that stand like a fence, a dish turning over it and a pair of long
// guns on a mount that snaps round to shoot down what is coming.
function picket() {
  const p = K.p
  const t = K.t
  const live = K.live
  const kick = 0.07 * p
  push()
  shift(0, -0.02, 0.04)
  turn(0, live > 0 ? t * 0.35 : 0.2)
  body('picket')
  for (let i = 0; i < 10; i++) {
    const a = PI / 10 + (i * TAU) / 10
    if (i & 1)
      glow('cylinder', mix(INNARD, K.L, 0.45 + 0.55 * p), cos(a) * 0.278, 0.035, -sin(a) * 0.278, 0.045, 0.012, 0.045)
  }
  pop()
  part('cylinder', METAL, 0, 0.1, 0.04, 0.17, 0.1, 0.17)
  push()
  shift(0, 0.19, 0.02)
  turn(0.08 * p, 0.35 * live * (1 - p) * sin(t * 0.7))
  shift(0, 0, kick)
  body('gunTwin')
  eye(0, 0.01, -0.085, 0.032)
  for (let k = -1; k <= 1; k += 2) muzzle(k * 0.09, 0, -0.425, 0.018)
  push()
  shift(0, 0.08, 0.07)
  turn(0, live > 0 ? t * 2.4 : 0.6)
  model('radar', METAL)
  pop()
  pop()
  for (let k = -1; k <= 1; k += 2) {
    pylon(k * 0.2, -0.06, 0.08, k * 0.42, 0.06, 0.08, 0.05)
    rotor(k * 0.5, 0.1, 0.08, 0.28, 0, k, 0, k * 0.1)
  }
}
