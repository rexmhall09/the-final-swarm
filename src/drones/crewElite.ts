import { Bot } from '../game/ids'
import { PI, glow, grow, mix, model, part, pop, push, shift, smooth, turn } from './crewParts'
import { COPPER, INNARD, IVORY2, K, METAL, STEEL_LT, TAU, body, eye, muzzle, pylon, rotor, visor } from './crewKit'

// The ten drones only the shop offers (crew.ts calls this for types from 27 on). Every one is plainly a machine, with its
// own outline taken from what it does, so it reads apart from the salvaged ones at a glance. Their bodies and tools are
// modelled in crewBodies.ts.

const { sin, cos } = Math

/** Draws shop drone `type` at the current transform, from how it is doing in `K`. */
export function elite(type: number) {
  switch (type) {
    case Bot.Gannet:
      return gannet()
    case Bot.Starling:
      return starling()
    case Bot.Kiln:
      return kiln()
    case Bot.Cairn:
      return cairn()
    case Bot.Lodestone:
      return lodestone()
    case Bot.Hearth:
      return hearth()
    case Bot.Bothy:
      return bothy()
    case Bot.Swift:
      return swift()
    case Bot.Rime:
      return rime()
    default:
      return magpie()
  }
}

// Gannet: a strike jet built round a lance, a duct let into each delta wing. When it dives the wings swing back, the lance
// runs out and the engines burn.
function gannet() {
  const p = K.p
  const fold = smooth(0, 1, p)
  const run = 0.14 * fold
  turn(-0.25 * p)
  body('gannet')
  model('lanceHead', STEEL_LT, 0, -0.02, -0.5 - run)
  part('cylinder', METAL, 0, -0.02, -0.44 - run / 2, 0.034, 0.12 + run, 0.034, PI / 2)
  glow('spike', mix(INNARD, K.L, 0.35 + 0.65 * p), 0, -0.02, -0.8 - run, 0.04, 0.16, 0.04, -PI / 2)
  for (let k = -1; k <= 1; k += 2) {
    push()
    shift(k * 0.11, 0.0, 0.0)
    turn(0, -k * (0.02 + 0.75 * fold), k < 0 ? PI : 0)
    body('deltaWing')
    glow('box', mix(INNARD, K.L, 0.4 + 0.6 * p), 0.553, 0.028, 0.23, 0.01, 0.024, 0.08)
    pop()
    push()
    shift(k * 0.11, 0.0, 0.0)
    turn(0, -k * (0.02 + 0.75 * fold))
    rotor(k * 0.15, 0.02, 0.07, 0.2, 0, k)
    pop()
    glow('cylinder', mix(INNARD, K.L, 0.4 + 0.6 * p), k * 0.06, 0, 0.5, 0.07, 0.02, 0.07, PI / 2)
    if (fold > 0.05) glow('cone', K.L, k * 0.06, 0, 0.52 + 0.14 * fold, 0.075, 0.28 * fold, 0.075, PI / 2)
  }
}

// Starling: a flying wing with six darts slung in a row beneath it. When it lets the flock go they slide off their rails
// one after another.
function starling() {
  const p = K.p
  const t = K.t
  body('starling')
  visor(0.02, -0.16, 0.14, 0.04)
  glow('box', mix(INNARD, K.L, 0.5 + 0.5 * p), 0, 0.025, 0.204, 0.1, 0.022, 0.008)
  for (let i = 0; i < 6; i++) {
    const k = i < 3 ? -1 : 1
    const n = i % 3
    const x = k * (0.17 + n * 0.145)
    const out = 0.34 * smooth(0.12 * n, 0.12 * n + 0.45, p)
    const back = -0.01 + n * 0.055
    push()
    shift(x, -0.055 + 0.006 * K.live * sin(t * 7 + i * 2.4), back - out)
    model('dart', IVORY2)
    glow('cylinder', mix(INNARD, K.L, 0.6 + 0.4 * p), 0, 0, 0.103, 0.024, 0.01 + 0.08 * p, 0.024, PI / 2)
    pop()
  }
  for (let k = -1; k <= 1; k += 2) rotor(k * 0.25, 0.075, 0.05, 0.21, 0, k, 0, k * 0.07)
}

// Kiln: a fire bomber. Two fat fuel tanks slung under a flat deck, vents that glow, and a stubby thrower tipped up out of
// the front between them.
function kiln() {
  const p = K.p
  const heat = mix(INNARD, K.L, 0.35 + 0.65 * p)
  body('kiln')
  for (let k = -1; k <= 1; k += 2) {
    // heat showing through a grille along the outside of each tank
    for (let i = 0; i < 3; i++) glow('box', heat, k * 0.249, 0.02, 0.01 + i * 0.045, 0.012, 0.07, 0.018)
    pylon(k * 0.26, 0.1, 0.06, k * 0.38, 0.14, 0.06, 0.05)
    rotor(k * 0.5, 0.16, 0.06, 0.34, 0, k, 0, k * 0.1)
    // bay doors under the hopper, dropping open as it lobs
    push()
    shift(k * 0.055, -0.125, 0)
    turn(0, 0, k * smooth(0, 0.5, p))
    part('box', STEEL_LT, -k * 0.025, 0, 0, 0.055, 0.016, 0.3)
    pop()
  }
  glow('box', heat, 0, -0.118, 0, 0.07, 0.012, 0.26)
  glow('cylinder', heat, 0.06, 0.262, 0.22, 0.045, 0.008, 0.045)
  push()
  shift(0, 0.0, -0.22)
  turn(0.45)
  body('thrower')
  muzzle(0, 0, -0.215, 0.05)
  pop()
  eye(0, 0.11, -0.235, 0.034)
}

// Cairn: a sentry gun that flies. A low armoured foot on three hinged legs that fold down to stand it, and a turret with
// twin barrels that looks about by itself and kicks when it fires.
function cairn() {
  const p = K.p
  const kick = 0.09 * p
  body('cairn')
  glow('box', K.L, 0, -0.075, -0.236, 0.14, 0.022, 0.008)
  for (let i = 0; i < 3; i++) {
    push()
    turn(0, PI / 2 + (i * TAU) / 3)
    shift(0.24, -0.09, 0)
    turn(0, 0, 0.05 * sin(K.t * 1.7 + i * 2) * K.live)
    body('leg')
    pop()
  }
  push()
  shift(0, 0.17, 0)
  turn(0.06 * p, 0.5 * K.live * (1 - p) * sin(K.t * 0.6))
  body('turret')
  eye(0.055, 0.055, -0.13, 0.028)
  push()
  shift(0, -0.012, -0.06 + kick)
  model('gunSentry', METAL)
  for (let k = -1; k <= 1; k += 2) muzzle(k * 0.042, 0, -0.525, 0.022)
  pop()
  pop()
  for (let k = -1; k <= 1; k += 2) {
    pylon(k * 0.2, 0.0, 0.08, k * 0.4, 0.1, 0.06, 0.05)
    rotor(k * 0.55, 0.13, 0.06, 0.38, 0, k, 0, k * 0.16)
  }
}

// Lodestone: a crane magnet. Three wound magnets hang under a round carrier on three ducts and lean in towards one point;
// they splay as it hauls, and rings of its field close up into the gap.
function lodestone() {
  const p = K.p
  const t = K.t
  shift(0, 0.02, 0)
  body('lodestone')
  eye(0, 0.17, -0.185, 0.034)
  for (let i = 0; i < 3; i++) {
    push()
    turn(0, PI / 6 + (i * TAU) / 3)
    rotor(0.42, 0.17, 0, 0.27, 0, 1, 0, -0.12)
    shift(0.16, 0.04, 0)
    turn(0, 0, 0.4 * smooth(0, 0.7, p) + 0.02 * sin(t * 23 + i) * p)
    model('jaw', METAL)
    pop()
  }
  glow('orb', mix(K.L, 0xffffff, 0.3 * p), 0, -0.24, 0, 0.09 + 0.08 * p, 0.09 + 0.08 * p, 0.09 + 0.08 * p)
  glow('cylinder', mix(INNARD, K.L, 0.5 + 0.5 * p), 0, 0.055, 0, 0.14, 0.012, 0.14)
  // rings of pull run up into its jaws while it drags things in
  if (p > 0.04)
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.9 + i / 3) % 1
      const s = (0.7 + 0.4 * p) * (1 - u) + 0.14
      glow('halo', mix(INNARD, K.L, 0.35 + 0.65 * u), 0, -0.38 + 0.1 * u, 0, s, 0.012, s)
    }
}

// Hearth: a reactor slung under an armoured arch with a heat tank each side. Its core turns in a gimbal between four
// doors that stand open like petals; when it pours life back they fall right back and the core swells.
function hearth() {
  const p = K.p
  const t = K.t
  const bloom = 0.5 + 0.8 * smooth(0, 0.6, p),
    pulse = 0.5 + 0.5 * sin(t * 2.6)
  shift(0, 0.02, 0)
  body('hearth')
  const s = 0.16 + 0.02 * pulse + 0.07 * p
  glow('ico', mix(K.L, 0xffffff, 0.15 + 0.5 * p), 0, -0.03, 0.02, s, s, s, t * 0.7, t)
  part('ring', STEEL_LT, 0, -0.03, 0.02, 0.27, 0.27, 0.45, K.live * t * 0.9)
  part('ring', COPPER, 0, -0.03, 0.02, 0.31, 0.31, 0.35, PI / 2, K.live * t * 0.6)
  part('cylinder', METAL, 0, 0.13, 0.02, 0.05, 0.12, 0.05)
  for (let i = 0; i < 2; i++) {
    push()
    shift(0, 0, 0.02)
    turn(0, i * PI)
    shift(0, -0.17, -0.15)
    turn(0, PI)
    turn(PI + bloom)
    body('shutter', -0.07, 0, 0)
    body('shutter', 0.07, 0, 0)
    for (let k = -1; k <= 1; k += 2)
      glow('box', mix(INNARD, K.L, 0.55 + 0.45 * p), k * 0.07, -0.1, -0.04, 0.02, 0.08, 0.008)
    pop()
  }
  for (let k = -1; k <= 1; k += 2) {
    glow('cylinder', mix(INNARD, K.L, 0.5 + 0.5 * p), k * 0.27, -0.09, 0.02, 0.183, 0.05, 0.183, PI / 2)
    rotor(k * 0.52, 0.06, 0.02, 0.32, 0, k, 0, k * 0.1)
  }
  eye(0, 0.26, -0.165, 0.032)
  // the nozzle it sends it out by
  part('taper', METAL, 0, -0.21, 0.02, 0.13, 0.07, 0.13, PI)
  glow('cylinder', mix(INNARD, K.L, 0.4 + 0.6 * p), 0, -0.248, 0.02, 0.08, 0.01, 0.08)
}

// Bothy: a flying umbrella. Six ribbed panels hang half shut round a stout pole. When it shelters the scavenger they
// spring open and a dome of light swells out round it.
function bothy() {
  const p = K.p
  const open = smooth(0, 0.5, p)
  body('bothy')
  for (let i = 0; i < 6; i++) {
    push()
    turn(0, (i * TAU) / 6 + PI / 6)
    shift(0, 0.2, -0.09)
    turn(-0.5 + 0.5 * open - 0.25 * K.slack)
    body('rib', 0, 0, 0, 0.8)
    glow('box', mix(INNARD, K.L, 0.4 + 0.6 * p), 0, -0.03, -0.339, 0.28, 0.012, 0.012)
    pop()
  }
  glow('orb', mix(K.L, 0xffffff, 0.4 * p), 0, 0.37, 0, 0.05, 0.05, 0.05)
  glow('orb', mix(K.L, 0xffffff, 0.4 * p), 0, -0.31, 0, 0.12 + 0.05 * p, 0.08, 0.12 + 0.05 * p)
  eye(0, -0.18, -0.135, 0.036)
  for (let k = -1; k <= 1; k += 2) rotor(k * 0.4, -0.19, 0.03, 0.28, 0, k, 0, k * 0.1)
  if (p > 0.05) {
    // two thin rims of light run down from the canopy to where the shelter stops
    for (let i = 0; i < 2; i++) {
      const u = (K.t * 0.8 + i / 2) % 1,
        s = 0.72 + 0.5 * sin((PI / 2) * u)
      glow('halo', mix(INNARD, K.L, 0.5 + 0.5 * p), 0, 0.16 - 0.5 * u, 0, s, 0.018, s)
    }
  }
}

// Swift: a racer. A needle with its wings swept forward, a small duct at the tip of each and one big engine at the tail.
// On a dash the wings swing back and the engine burns.
function swift() {
  const p = K.p
  const sweep = smooth(0, 1, p)
  const flame = K.live * (0.1 + 0.03 * sin(K.t * 47) + 0.42 * sweep)
  turn(-0.12 * p)
  body('swift')
  push()
  shift(0, 0.012, 0.22)
  turn(0, 0, K.live > 0 ? K.t * (7 + 25 * p) : 0.2)
  model('fan', STEEL_LT, 0, 0, 0, 0.72)
  pop()
  for (let k = -1; k <= 1; k += 2) {
    push()
    shift(k * 0.07, 0.0, 0.1)
    turn(0, -k * 0.8 * sweep, k * 0.08)
    push()
    turn(0, 0, k < 0 ? PI : 0)
    body('racerWing')
    glow('box', K.L, 0.384, 0, -0.33, 0.008, 0.02, 0.09)
    pop()
    rotor(k * 0.21, 0.02, -0.1, 0.19, 0, k, 0.08, 0)
    pop()
  }
  glow('cylinder', mix(INNARD, K.L, 0.6 + 0.4 * p), 0, 0.012, 0.445, 0.11, 0.01, 0.11, PI / 2)
  if (flame > 0.01) {
    glow('cone', K.L, 0, 0.012, 0.48 + flame / 2, 0.11, flame, 0.11, PI / 2)
    glow('cone', 0xffffff, 0, 0.012, 0.48 + flame * 0.3, 0.06, flame * 0.6, 0.06, PI / 2)
  }
}

// Rime: a radiator. A compressor hung between two tall banks of fins, white with frost along their tops, under one duct.
// While it draws the heat off the gun the banks open out and their pipes glow.
function rime() {
  const p = K.p
  const t = K.t
  const open = 0.3 * smooth(0, 1, p)
  body('rime')
  eye(0, -0.02, -0.205, 0.045)
  glow('box', K.L, 0, 0.09, 0.133, 0.06, 0.03, 0.008)
  rotor(0, 0.24, 0.02, 0.36, 0, 1)
  for (let k = -1; k <= 1; k += 2) {
    push()
    shift(k * 0.27, 0.01, 0.04)
    turn(0, -k * (0.42 + open), k < 0 ? PI : 0)
    turn(0, 0, (k < 0 ? -1 : 1) * 0.0 - 0.2 - 0.1 * open)
    grow(0.84)
    body('radiator')
    for (let i = 0; i < 3; i++)
      glow('cylinder', mix(INNARD, K.L, 0.45 + 0.55 * p), 0.045, (i - 1) * 0.1, 0, 0.016, 0.42, 0.016, PI / 2)
    pop()
    // breath coming off the fins
    if (p > 0.04)
      for (let i = 0; i < 2; i++) {
        const u = (t * 0.45 + i / 2 + (k > 0 ? 0.25 : 0)) % 1
        const s = (0.03 + 0.05 * p) * sin(PI * u)
        glow('orb', mix(K.L, 0xffffff, 0.4), k * (0.33 + 0.1 * u), -0.22 - 0.12 * u, 0.1 - i * 0.2, s, s, s)
      }
  }
}

// Magpie: a scrap thief in black and white. A long pincer for a mouth that snaps shut on what a kill leaves, and a net
// of finds slung under it.
function magpie() {
  const p = K.p
  const t = K.t
  const live = K.live
  const gape = 0.2 + 0.32 * sin(Math.min(1, p * 1.3) * PI) + 0.03 * sin(t * 2.3) * live
  turn(0.14 * p)
  body('magpie')
  part('cylinder', METAL, 0, 0, -0.22, 0.1, 0.07, 0.1, PI / 2)
  push()
  shift(0, 0.0, -0.24)
  push()
  turn(gape * 0.6)
  model('beak', 0x20262b)
  pop()
  turn(-gape * 0.6, 0, PI)
  model('beak', 0x20262b)
  pop()
  for (let k = -1; k <= 1; k += 2) {
    eye(k * 0.075, 0.075, -0.16, k > 0 ? 0.036 : 0.024, IVORY2)
    pylon(k * 0.14, 0.03, 0.04, k * 0.27, 0.06, 0.05, 0.045)
    rotor(k * 0.38, 0.07, 0.06, 0.29, 0, k, 0, k * 0.1)
  }
  push()
  shift(0, -0.1, 0.03)
  turn(sin(t * 1.9) * 0.12 * live, 0, cos(t * 1.5) * 0.12 * live)
  model('net', METAL)
  glow('oct', mix(K.L, 0xffffff, 0.6 * p), 0.02, -0.1, -0.085, 0.05, 0.07, 0.05, 0, t)
  pop()
  glow('box', K.L, 0, 0.03, 0.503, 0.03, 0.02, 0.008)
}
