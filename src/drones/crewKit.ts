import type { CrewForm } from './crewForms'
import { PI, clamp, glow, mix, model, part, pop, push, rod, shift, smooth, turn } from './crewParts'

// The parts every friendly drone is built from: rotors in ducts or guards, sensor eyes, pylons, skids, cables,
// plates and muzzles. Each works in the current space of the matrix stack (crewParts.ts), with -Z ahead and +Y up,
// and reads how the drone is doing (`K`) so a rotor slows as it dies and an eye goes dark when it is a wreck.

const { sin, cos, sqrt } = Math
export const TAU = PI * 2

// Hulls: warm enamel over slate works, with salvaged plates in rust. Lights come from the drone's own lamp colour.
export const IVORY = 0xcfc5a8
export const IVORY2 = 0xbdb293
export const BONE = 0xe9e0c6
export const SLATE = 0x4f5d66
export const SLATE_DK = 0x37434b
export const INNARD = 0x1d2227
export const METAL = 0x3b474d
export const STEEL = 0x2b343a
export const STEEL_LT = 0x5a6a70
export const RUST = 0x8a5a3c
export const RUST_LT = 0xa8653f
export const COPPER = 0xb5733c
export const OCHRE = 0xc8902f
export const RUBBER = 0x22272b
export const BLUR = 0x8c969a

// Phones skip the smallest details (bolts, the second strut of a rotor).
export const fine = !(typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)

// How the drone being drawn is doing. companion() fills this in before it draws a type.
export const K = {
  t: 0,
  type: 0,
  L: 0, // lamp colour, already dimmed or flashed
  live: 1, // 1 flying, 0 dead or a wreck
  off: false, // a wreck on a pad
  broke: false, // whether the wreck being drawn has had its bent rotor
  death: 0,
  p: 0, // how hard it is acting, 0 to 1
  load: 0, // how hard its rotors work, 0 to 1
  slack: 0, // how limp its loose parts hang: 1 on a wreck, rising as it dies
  lit: 1,
  C: 0xd9a63a, // its coat: the paint on its ducts, stripe and fins
  lean: 0, // how far its ducts tip with the way it flies
  roll: 0,
  shut: 0, // its eye, 0 open to 1 closed
}

// The angle of a rotor's blades: steady and fast in flight, winding down when it dies, still on a wreck.
function bladeAngle(dir: number, phase: number) {
  if (K.off) return phase + 0.5
  if (K.death > 0) return phase + dir * 9 * sqrt(K.death)
  return phase + dir * K.t * (24 + 16 * K.load)
}

/**
 * A rotor lying flat at (x, y, z), `d` across. `kind` 0 is a deep duct, 1 an open rotor in a flat guard on a motor
 * pod, 2 a bare open rotor. `tilt` leans it forward (+) or back, `roll` to the side.
 */
export function rotor(
  x: number,
  y: number,
  z: number,
  d: number,
  kind = 0,
  dir = 1,
  tilt = 0,
  roll = 0,
  shroud = IVORY,
  blades = 3,
) {
  push()
  shift(x, y, z)
  // Each duct hunts a little on its gimbal, and tips into the turn the drone is making.
  const own = x * 5 + z * 3
  // The first rotor of a wreck took the fall: its mount is bent, its duct hangs and its blades are gone.
  const bent = K.off && !K.broke
  if (bent) {
    K.broke = true
    turn(0.3, 0, x ? -Math.sign(x) * 0.62 : 0.5)
  }
  turn(
    tilt + K.lean + 0.05 * K.live * sin(K.t * 1.9 + own),
    0,
    roll + K.roll + 0.05 * K.live * sin(K.t * 1.5 + own * 1.7),
  )
  if (shroud === IVORY || (K.type > 26 && shroud === IVORY2)) shroud = K.C
  const reach = kind === 0 ? 0.41 * d : 0.46 * d
  if (kind === 0) model('duct', shroud, 0, 0, 0, d)
  else if (kind === 1) model('hoop', shroud, 0, 0, 0, d * 1.04)
  // the motor and the vanes that hold it, then the propeller, a stub of a blade missing from a wreck's
  if (kind === 2) part('cylinder', STEEL, 0, -0.05 * d, 0, d * 0.17, d * 0.12, d * 0.17)
  else model('stator', IVORY2, 0, 0, 0, kind === 0 ? d * 0.97 : d * 1.06)
  const whole = blades === 2 ? 'prop2' : blades === 4 ? 'prop4' : 'prop3'
  if (!bent) model(K.off ? 'propStub' : whole, STEEL_LT, 0, 0, 0, reach / 0.455, 0, bladeAngle(dir, x * 7 + z * 5))
  // a running light on the outer lip of a duct
  if (kind === 0 && (x || z)) {
    const ax = Math.abs(x) >= Math.abs(z)
    const o = 0.488 * d
    glow(
      'box',
      K.L,
      ax ? Math.sign(x) * o : 0,
      0.02 * d,
      ax ? 0 : Math.sign(z) * o,
      ax ? 0.035 * d : 0.13 * d,
      0.035 * d,
      ax ? 0.13 * d : 0.035 * d,
    )
  }
  pop()
}

// A strut from the hull out to a rotor or a limb, with a collar where it meets the hull.
export function pylon(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, w: number, c = METAL) {
  rod('arm', c, x1, y1, z1, x2, y2, z2, w * 0.9, w * 1.9)
}

/**
 * A sensor eye looking down -Z: a socket, a rim, a lens in the lamp colour and a pupil that wanders while it
 * idles and holds still on what it aims at.
 */
export function eye(x: number, y: number, z: number, r: number, rim = METAL) {
  const t = K.t
  const idle = K.live * (1 - K.p)
  // the whole camera glances about while it idles, and holds still on what it aims at
  const ry = (sin(t * 0.73 + K.type) * 0.6 + sin(t * 2.1) * 0.15) * 0.3 * idle
  const rx = sin(t * 0.51 + K.type * 2) * 0.16 * idle
  push()
  shift(x, y, z)
  turn(rx, ry)
  model('lens', rim, 0, 0, 0, r)
  glow('cylinder', K.L, 0, 0, -r * 0.74, r * 1.02, r * 0.1, r * 1.02 * (1 - 0.9 * K.shut), PI / 2)
  part('cylinder', INNARD, 0, 0, -r * 0.78, r * 0.62, r * 0.1, r * 0.62 * (1 - 0.9 * K.shut), PI / 2)
  glow(
    'cylinder',
    mix(K.L, 0xffffff, 0.7),
    -r * 0.2,
    r * 0.2,
    -r * 0.84,
    r * 0.2,
    r * 0.04,
    r * 0.2 * (1 - 0.9 * K.shut),
    PI / 2,
  )
  pop()
}

/** A drone's own body, in its enamel, with what is painted in its coat laid over it. */
export function body(form: CrewForm, x = 0, y = 0, z = 0, s = 1, rx = 0, ry = 0, rz = 0, c = IVORY) {
  model(form, c, x, y, z, s, rx, ry, rz)
  model((form + 'Trim') as CrewForm, K.C, x, y, z, s, rx, ry, rz)
}

// A hull in two halves: an enamel shell over a slate belly, with a dark seam where they meet at height `y`.
export function pod(w: number, h: number, d: number, y: number, z: number, top = IVORY, belly = SLATE) {
  part('dome', top, 0, y + h * 0.25, z, w, h * 0.5, d)
  part('dome', belly, 0, y - h * 0.2, z, w * 0.94, h * 0.4, d * 0.94, PI)
  part('ring', INNARD, 0, y, z, w * 1.02, d * 1.02, 0.25, PI / 2)
  // a painted stripe from nose to tail, a touch proud of the shell
  if (top === IVORY) part('dome', K.C, 0, y + h * 0.25 + 0.004, z, w * 0.34, h * 0.5 + 0.012, d * 0.985)
}

// A tail fin or a small wing: a thin blade, tall at the back and sloping away to the front, leaning out by `rz`.
export function fin(x: number, y: number, z: number, h: number, d: number, rz = 0, c = K.C, w = 0.026) {
  part('fin', c, x, y, z, w * 1.5, h, d * 1.15, 0, 0, rz)
}

// A visor: a dark band across a round nose with one wide light in it.
export function visor(y: number, z: number, w: number, h: number) {
  part('band', METAL, 0, y, z - w * 0.18, w, h * 1.15, w * 0.44)
  // the light in it slides about while it idles
  const look = w * 0.1 * K.live * (1 - K.p) * sin(K.t * 0.7 + K.type)
  glow('box', K.L, look, y, z - w * 0.385, w * 0.3, h * 0.3 * (1 - 0.85 * K.shut), w * 0.04)
}

// Two landing skids: legs from the belly to runners at height `y`, `half` out to each side, from `z0` to `z1`.
export function skids(y: number, half: number, z0: number, z1: number, top: number, c = METAL) {
  part('gear', c, 0, (y + top) / 2, (z0 + z1) / 2, half * 2.1, top - y, (z1 - z0) * 1.15)
}

// A sagging length of cable in a few straight pieces, swaying a little while the drone flies.
export function cable(
  c: number,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  sag: number,
  w = 0.018,
  n = 3,
) {
  const sway = 0.012 * K.live * sin(K.t * 2.3 + x1 * 9)
  let px = x1,
    py = y1,
    pz = z1
  for (let i = 1; i <= n; i++) {
    const u = i / n
    const s = 4 * u * (1 - u)
    const qx = x1 + (x2 - x1) * u + sway * s
    const qy = y1 + (y2 - y1) * u - sag * s
    const qz = z1 + (z2 - z1) * u
    rod('cylinder', c, px, py, pz, qx, qy, qz, w)
    px = qx
    py = qy
    pz = qz
  }
}

// A muzzle at the end of a barrel pointing -Z: the bore's own light, and the flash when it fires.
export function muzzle(x: number, y: number, z: number, r: number, kick = 1) {
  const p = K.p
  glow('cylinder', mix(INNARD, K.L, 0.35 + 0.65 * p), x, y, z + 0.004, r * 1.3, 0.012, r * 1.3, PI / 2)
  if (p > 0.04) {
    flare(x, y, z, r * (3 + 6 * p * kick))
  }
}

/** A flash `len` long thrown out ahead of (x, y, z): a hot core inside a star in the drone's own colour. */
export function flare(x: number, y: number, z: number, len: number) {
  const roll = Math.floor(K.t * 30) * 1.7
  model('flare', mix(K.L, K.C, 0.45), x, y, z, len, 0, 0, roll, true)
  model('flare', mix(K.L, 0xffffff, 0.75), x, y, z, len * 0.55, 0, 0, roll + 0.6, true)
}

// A bolted plate laid over a hull, a touch proud of it; salvaged ones sit a little askew.
export function plate(
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rx = 0,
  ry = 0,
  rz = 0,
) {
  part('box', c, x, y, z, w, h, d, rx, ry, rz)
}

// A small bolt head, only where it will be seen up close.
export function bolt(x: number, y: number, z: number, s = 0.022) {
  if (fine) part('orb', STEEL_LT, x, y, z, s, s, s)
}

// A whip antenna with a lamp at its tip that blinks now and then.
export function aerial(x: number, y: number, z: number, h: number, lean = 0, side = 0) {
  const whip = 0.09 * h * K.live
  const tx = x + side * h + whip * sin(K.t * 5.1 + x * 9) - 0.5 * h * K.roll,
    ty = y + h * cos(lean) * (1 - 0.3 * K.slack),
    tz = z + h * sin(lean) + 0.15 * h * K.slack + whip * sin(K.t * 3.7 + z * 7)
  rod('cylinder', STEEL, x, y, z, tx, ty, tz, 0.012)
  glow('orb', sin(K.t * 3.1 + K.type) > 0.6 && K.live > 0 ? K.L : mix(INNARD, K.L, 0.25), tx, ty, tz, 0.03, 0.03, 0.03)
}

// A hazard band in ochre and slate, wrapped round a round part along Y.
export function hazard(x: number, y: number, z: number, w: number, h: number) {
  part('cylinder', OCHRE, x, y, z, w, h, w)
  part('cylinder', STEEL, x, y, z, w * 1.02, h * 0.35, w * 1.02)
}

// A hanging chain of lengths that sways from its top, each a little later than the one above, ending in a
// small light.
export function strand(
  x: number,
  y: number,
  z: number,
  n: number,
  len: number,
  w: number,
  d: number,
  color: number,
  tip: number,
  t: number,
  amp: number,
  phase: number,
  lamp = 0,
) {
  push()
  shift(x, y, z)
  for (let i = 0; i < n; i++) {
    turn(sin(t * 1.7 + phase - i * 0.9) * amp, 0, cos(t * 1.3 + phase * 1.7 - i * 0.7) * amp * 0.7)
    const last = i === n - 1
    const k = 1 - (0.4 * i) / n
    part(last && !lamp ? 'cone' : 'cylinder', last ? tip : color, 0, -len / 2, 0, w * k, len * 1.1, d * k, PI)
    shift(0, -len, 0)
  }
  if (lamp) glow('orb', lamp, 0, 0, 0, w * 1.8, w * 1.8, w * 1.8)
  pop()
}

// How much a loose part droops: limp on a wreck, falling away as the drone dies.
export const droop = (rest: number, limp: number) => rest + (limp - rest) * K.slack

// The flinch and strain helpers some rigs share.
export const ease = smooth
export { push, pop, shift, turn, part, glow, model, rod, mix, clamp, PI }
