// How each of the game's sounds is made, and how loud it sits in the mix.
//
// A recipe forges a sound into a buffer (audioForge.ts), a few takes of each so that none is heard twice
// running. Nearly all are built the same way, in layers: a transient that says when, something low that gives
// it weight, a body with grain in it that says what it is, and a tail. None is a bare oscillator: a note on
// its own in a fight is a bleep, and an hour of bleeps is an arcade.
//
// What the scavenger does well is dry, close and made of struck things: plates, bolts, glass. What is coming
// at them is lower, rougher and swells towards the moment it lands, so that it can be heard coming and from where.
import type { Sound } from '../game/session'
import {
  type Buf,
  clink,
  crack,
  type Kit,
  max,
  min,
  type Mode,
  pick,
  ping,
  random,
  rnd,
  type Shot,
  struck,
  thud,
  vary,
} from './audioForge'
import { degree, type Key } from './audioScore'
import { classicCool, classicFire, classicHot } from './audioClassic'
import { Area } from '../game/ids'
import { type Family, recording } from './audioSamples'

/** What a recipe may know about the moment it is played in. */
export interface Ctx {
  area: number
  key: Key
  /** 0 to 1: the gun's heat. */
  heat: number
  /** Which foot, for steps. */
  foot: number
  /** The cue's own volume: a hard step is louder than a soft one, scrap is softer than a cell. */
  strength: number
}

export interface Recipe {
  /** How many different takes of each version are kept. */
  takes: number
  /** Which version the moment calls for: the ground underfoot, the key of the place, a hot gun. */
  version?: (x: Ctx) => string
  make: (k: Kit, version: string, x: Ctx) => Shot
  /** How far each playing is retuned at random, in octaves either way. */
  wander?: number
  /** The sound made from a recording (audioSamples.ts), once the recordings are in; undefined until then. */
  recorded?: (k: Kit, version: string, x: Ctx) => Shot | undefined
}

/** A recording of the family, brought to the same peak as the forged sounds, at `level` of it. */
function recorded(k: Kit, family: Family, level = 1) {
  const take = recording(k, family)
  return take && k.norm(take, 0.9 * level)
}

// ───────────────────────────── parts that many sounds share ─────────────────────────────

/** A soft struck note with a glassy start, like a thumb piano: the one voice the good news in the game is given. */
const chime = (k: Kit, hz: number, tau: number): Buf => {
  const x = k.modes(tau * 5, [
    [hz, 1, tau],
    [hz * 2, 0.22, tau * 0.6],
    [hz * 2.76, 0.16, tau * 0.22],
    [hz * 5.4, 0.07, tau * 0.1],
  ])
  return k.hit(x, tau * 4, 0.004)
}
/** A hollow knock at a pitch: noise let ring in a pipe. */
const tok = (k: Kit, hz: number, tau: number): Buf => k.hit(k.ring(k.noise(tau * 6 + 0.01, 'pink'), hz, 16), tau, 0.002)
/** Air pushed aside: noise in a band that sweeps, swelling and going. */
const whoosh = (
  k: Kit,
  seconds: number,
  hz: number[],
  q: number,
  rise: number,
  fall: number,
  colour: 'white' | 'pink' = 'pink',
) => k.swell(k.bp(k.noise(seconds, colour), hz, q), rise, fall)
/** Rotors: two saws a hair apart, chopped by the blades, as they spin from one speed to another. */
function rotors(k: Kit, seconds: number, hz: number[], chop: number[], top: number[]) {
  const a = k.osc(seconds, 'saw', hz),
    b = k.osc(
      seconds,
      'saw',
      hz.map((v, i) => (i & 1 ? v * 1.021 : v)),
    )
  k.add(a, b)
  return k.shake(k.lp(a, top, 1), chop, 0.5)
}
/** Breakpoints for a pitch that wanders: an animal's throat is never steady. */
function throat(seconds: number, hz: number[], jitter: number) {
  const pts: number[] = []
  for (let t = 0; t < seconds; t += 0.012) {
    let i = 0
    while (i + 2 < hz.length && t >= hz[i + 2]) i += 2
    const a = hz[i + 1],
      b = hz[min(hz.length - 1, i + 3)],
      span = (hz[min(hz.length - 2, i + 2)] ?? t) - hz[i],
      f = span > 0 ? a + (b - a) * min(1, (t - hz[i]) / span) : a
    pts.push(t, f * (1 + rnd(-jitter, jitter)))
  }
  return pts
}
/** A boot coming down: by the ground, and by how hard. */
function boot(k: Kit, ground: number, hard: boolean): Buf {
  const p = vary(0.09),
    T = 0.3,
    weight = hard ? 1.25 : 1
  if (ground === 0) {
    // Wet cobbles: heel, the scrape of grit under it, a little water let go as the sole rolls off.
    return k.sum(
      T,
      [thud(k, 150 * p, 72, 0.018), rnd(0, 0.003), 0.8 * weight * rnd(0.75, 1.1)],
      [crack(k, 800 * p, 0.012, 0.9, 'pink'), 0, 1],
      [k.hit(k.bp(k.noise(0.1), [0, 2200 * p, 0.07, 1200], 0.8), 0.02, 0.005), 0.006, 0.32],
      [k.hit(k.bp(k.noise(0.1, 'pink'), [0, 480, 0.06, 1500 * p], 3), 0.018, 0.012), rnd(0.03, 0.05), 0.2],
      [crack(k, 1350 * p, 0.007, 1.2, 'pink'), rnd(0.07, 0.095), 0.14],
    )
  }
  if (ground === 1) {
    // Peat and heather: a soft press, the wet letting go as the foot lifts, stems brushing the boot (a breath of
    // noise, not ticks: a hundred steps of ticks are a clatter).
    return k.sum(
      T,
      [thud(k, 98 * p * rnd(0.9, 1.12), 54, rnd(0.026, 0.04), 1.2, 0.008), rnd(0, 0.006), 0.9 * weight * rnd(0.7, 1.1)],
      [k.hit(k.lp(k.noise(0.12, 'brown'), [0, 520 * p, 0.1, 200]), 0.03, 0.012), 0, 1.6],
      [k.hit(k.bp(k.noise(0.2, 'pink'), [0, 270, 0.13, 880 * p], 3.2), 0.04, 0.03), rnd(0.03, 0.045), 0.5],
      [k.swell(k.bp(k.noise(0.16, 'pink'), rnd(2200, 3200), 0.8), 0.03, 0.11), 0.004, hard ? 0.22 : 0.15],
    )
  }
  // Wet stone and shingle: a heel, and the stones giving under it as one soft crunch.
  return k.sum(
    T,
    [thud(k, 172 * p, 80, 0.015), rnd(0, 0.003), 0.8 * weight * rnd(0.75, 1.1)],
    [crack(k, 1150 * p, 0.011, 0.9, 'pink'), 0, 1],
    [k.hit(k.bp(k.noise(0.14, 'pink'), [0, 1900 * p, 0.12, 1100], 0.9), 0.035, 0.004), 0.006, hard ? 0.5 : 0.36],
    [crack(k, 1500 * p, 0.006, 1.2, 'pink'), rnd(0.065, 0.09), 0.14],
  )
}
/** What the scavenger carries, shaken: buckles and bolts, very small. */
function gear(k: Kit, into: Buf, count: number, level: number, from = 0.01, to = 0.12) {
  return k.scatter(
    into,
    count,
    from,
    to,
    () => clink(k, rnd(2300, 4800), rnd(0.008, 0.016)),
    () => level * rnd(0.5, 1),
  )
}
/** A boot on metal: the floor answers with its own modes, by place. */
function plate(k: Kit, place: number, hard: boolean): Buf {
  const p = vary(0.05),
    w = hard ? 1.2 : 1
  if (place === 3) {
    // Raised floor plates in the server halls: a dull hollow tunk.
    return k.sum(
      0.34,
      [thud(k, 120, 68, 0.025), 0, 0.7 * w],
      struck(k, 0.3, [
        [188 * p, 0.5, 0.035],
        [331 * p, 0.42, 0.05],
        [706 * p, 0.26, 0.04],
        [1240 * p, 0.1, 0.02],
      ] as Mode[]),
      [crack(k, 1500, 0.007, 0.8, 'pink'), 0, 0.5],
      [crack(k, 1900, 0.005, 1, 'pink'), rnd(0.06, 0.085), 0.14],
    )
  }
  if (place === 4) {
    // Gratings over the assembly floor: brighter.
    return k.sum(
      0.36,
      [thud(k, 132, 74, 0.022), 0, 0.6 * w],
      struck(k, 0.34, [
        [412 * p, 0.3, 0.03],
        [1130 * p, 0.3, 0.055],
        [1940 * p, 0.22, 0.045],
        [2790 * p, 0.12, 0.03],
      ] as Mode[]),
      [crack(k, 1500, 0.008, 0.8, 'pink'), 0, 0.55],
    )
  }
  // The mothership's deck: deep and hollow, with a long way under it.
  return k.sum(
    0.6,
    [thud(k, 100, 54, 0.045), 0, 0.8 * w],
    struck(k, 0.6, [
      [98 * p, 0.6, 0.1],
      [233 * p, 0.34, 0.13],
      [412 * p, 0.2, 0.09],
      [655 * p, 0.08, 0.05],
    ] as Mode[]),
    [k.hit(k.lp(k.noise(0.06, 'pink'), 1100), 0.012, 0.001), 0, 1.2],
  )
}
/** The notes of the place's chord, low to high: what the good news in the game is tuned to. */
const chord = (key: Key) => [degree(key, 0), degree(key, 4), degree(key, 7), degree(key, 8)]
/** Something large coming down in pieces: a low blow, dirt, and metal that rings as it lands. */
function chunk(k: Kit, weight: number) {
  const f = rnd(58, 108),
    m = rnd(170, 520)
  return k.sum(
    0.9,
    [thud(k, f, f * 0.42, 0.11, 2), 0, weight],
    [k.hit(k.lp(k.noise(0.4, 'pink'), rnd(600, 1600)), 0.07, 0.004), 0, weight * 2.4],
    [
      struck(k, 0.8, [
        [m, 0.3, 0.22],
        [m * 1.71, 0.2, 0.16],
        [m * 2.63, 0.12, 0.1],
        [m * 4.2, 0.05, 0.05],
      ] as Mode[]),
      0.004,
      weight * 0.5,
    ],
  )
}

// ───────────────────────────── the recipes ─────────────────────────────

const byArea = (x: Ctx) => 'a' + x.area
/** The gun's heat is heard in this many steps, and its two barrels take turns. */
const HEAT = 5
let barrel = 0
const hardStep = (x: Ctx) => x.strength > 0.75

// How loud each recording sits against the forged sound it stands in for (set by measuring both, audio.test.ts).
const STEP_LEVEL = 2.45,
  LAND_LEVEL = 1.13,
  HIT_LEVEL = 0.65,
  ARMOR_LEVEL = 3.7,
  EXPLODE_LEVEL = 1.06,
  BLAST_LEVEL = 0.9

export const RECIPES: Record<Sound, Recipe> = {
  // A boot on the ground, by place: wet cobbles in the village, peat and heather on the moor, wet stone and
  // shingle on the causeway and the island. A sprinting step is heavier.
  step: {
    takes: 5,
    version: (x) => `${min(2, x.area)}${hardStep(x) ? 'h' : ''}`,
    make: (k, v) => k.norm(boot(k, Number(v[0]), v.length > 1), 0.9),
    // Recorded boots: on the moor's peat and heather, grass; on the village's cobbles and the island's stone, stone.
    recorded: (k, v) => recorded(k, v[0] === '1' ? 'grass' : 'stone', STEP_LEVEL),
  },
  // The same boot in water: a soft slap and the water pushed aside, falling back as a short wash. No drops
  // ringing: wading is a step every third of a second, and a note in each is a xylophone.
  splash: {
    takes: 4,
    make(k) {
      const p = vary(0.1)
      return k.norm(
        k.sum(
          0.4,
          [thud(k, 150 * p, 64, 0.026, 1.2, 0.004), 0, 0.45],
          [k.hit(k.lp(k.noise(0.2, 'pink'), [0, 1100 * p, 0.15, 280]), 0.05, 0.006), 0, 1.6],
          [k.swell(k.bp(k.noise(0.34, 'pink'), [0, 700 * p, 0.06, 1500 * p, 0.3, 800], 0.8), 0.025, 0.2), 0.01, 0.45],
        ),
        0.9,
      )
    },
  },
  // A boot on a floor of metal, by place: plates in the server halls, gratings in the assembly room, a hollow
  // deck in the mothership.
  metal: {
    takes: 5,
    version: (x) => `${max(3, min(5, x.area))}${hardStep(x) ? 'h' : ''}`,
    make: (k, v) => k.norm(plate(k, Number(v[0]), v.length > 1), 0.9),
  },
  // The push off the ground: the sole scraping, the coat going up through the air.
  leap: {
    takes: 4,
    make(k) {
      const p = vary(0.08),
        out = k.sum(
          0.34,
          [crack(k, 900 * p, 0.018, 0.8, 'pink'), 0, 0.8],
          [thud(k, 118, 150, 0.04, 1.2, 0.006), 0, 0.5],
          [whoosh(k, 0.26, [0, 320 * p, 0.17, 1250 * p], 1.4, 0.05, 0.16), 0.01, 1.3],
        )
      return k.norm(out, 0.9)
    },
    wander: 0.03,
  },
  // And coming down: two feet a moment apart, the ground giving, the pack settling.
  land: {
    takes: 4,
    version: (x) => (x.area >= Area.Halls ? 'deck' : 'ground'),
    recorded: (k, v) => recorded(k, v === 'deck' ? 'deck' : 'thump', LAND_LEVEL),
    make(k) {
      const p = vary(0.07),
        gap = rnd(0.018, 0.03),
        out = k.sum(
          0.5,
          [thud(k, 150 * p, 50, 0.06, 1.8), 0, 1],
          [thud(k, 136 * p, 48, 0.055, 1.8), gap, 0.8],
          [crack(k, 1000 * p, 0.012, 0.8, 'pink'), 0, 0.8],
          [crack(k, 850 * p, 0.012, 0.8, 'pink'), gap, 0.6],
          [k.hit(k.lp(k.noise(0.25, 'pink'), [0, 1500, 0.1, 280]), 0.05, 0.004), 0.004, 2.2],
          // The pack lands a moment after the feet do.
          [k.hit(k.lp(k.noise(0.2, 'brown'), 320), 0.045, 0.008), 0.05, 2.4],
          [whoosh(k, 0.16, [0, 1400, 0.14, 500], 1.2, 0.02, 0.12), 0.03, 0.25],
        )
      return k.norm(out, 0.9)
    },
    wander: 0.03,
  },
  // A dash: the coat snaps, the air goes past the hood, and something low goes by with it.
  dash: {
    takes: 4,
    make(k) {
      const p = vary(0.08),
        rush = k.shake(whoosh(k, 0.36, [0, 450 * p, 0.09, 2600 * p, 0.32, 600], 2, 0.05, 0.24, 'white'), 23, 0.25)
      return k.norm(
        k.sum(
          0.4,
          [k.hit(k.hp(k.noise(0.04), 2500), 0.006, 0.0005), 0, 0.5],
          [rush, 0, 1],
          [whoosh(k, 0.34, [0, 300 * p, 0.1, 900, 0.3, 240], 1, 0.04, 0.24), 0, 0.9],
          [k.swell(k.osc(0.3, 'sine', [0, 165, 0.26, 68], 0), 0.03, 0.2), 0, 0.35],
        ),
        0.9,
      )
    },
    wander: 0.03,
  },
  // The dash is back: a breath drawn in and the coat settling. No note: it is felt more than announced.
  ready: {
    takes: 3,
    make(k) {
      return k.norm(
        k.sum(
          0.3,
          [whoosh(k, 0.2, [0, 480, 0.14, 1800], 2, 0.11, 0.05), 0, 1],
          [tok(k, 1180 * vary(0.03), 0.018), 0.145, 0.5],
          [crack(k, 2600, 0.004, 2, 'pink'), 0.15, 0.25],
        ),
        0.9,
      )
    },
  },
  // The lift drone takes the weight: its clamp closing on the harness, the rotors run up, a strap creaking.
  // The whirr that follows is a bed.
  hover: {
    takes: 3,
    make(k) {
      const out = k.sum(
        0.62,
        [crack(k, 2100, 0.004, 4, 'pink'), 0, 0.6],
        [thud(k, 170, 92, 0.03), 0.004, 0.5],
        [
          k.env(
            rotors(k, 0.55, [0, 64, 0.38, 148], [0, 16, 0.38, 74], [0, 420, 0.38, 1500]),
            [0, 0, 0.06, 0.6, 0.38, 0.55, 0.55, 0],
          ),
          0.02,
          0.5,
        ],
        [whoosh(k, 0.55, [0, 500, 0.38, 1500], 1, 0.15, 0.2), 0.02, 0.7],
        [k.shake(k.swell(k.ring(k.noise(0.3, 'pink'), [0, 470, 0.26, 560], 22), 0.05, 0.1), 31, 0.7), 0.12, 0.05],
      )
      return k.norm(out, 0.9)
    },
  },
  // The power gun, as it first sounded (audioClassic.ts): soft-edged and a little different every shot, the two
  // barrels fired in turn. As it heats its pitch sags, it dulls, and a strained buzz comes in before it cuts out.
  fire: {
    takes: 3,
    version: (x) => `${Math.round(min(1, max(0, x.heat)) * HEAT)}${(barrel ^= 1)}`,
    make: (k, v) => k.gain(classicFire(k, Number(v.slice(0, -1)) / HEAT, Number(v.slice(-1))), 0.88),
    wander: 0,
  },
  // A shot landed: the bolt meeting armour. A tick, a short knock, and plate that rings for a moment and stops.
  // It comes a hair after the gun, as the bolt takes that long to get there.
  hit: {
    takes: 6,
    recorded: (k) => recorded(k, 'plate', HIT_LEVEL),
    make(k) {
      const p = vary(0.07),
        f = rnd(880, 1500),
        // Plate, not a bell: its modes fall where they like, and the high ones are gone at once.
        plate: Mode[] = [1, rnd(1.3, 1.7), rnd(2, 2.6), rnd(2.9, 3.6), rnd(4, 5.2)].map((r, i) => [
          f * r,
          0.34 - 0.05 * i,
          0.03 / (1 + 0.6 * i),
        ])
      return k.norm(
        k.sum(
          0.2,
          [crack(k, 2500 * p, 0.005, 1.2), 0, 1],
          [thud(k, 430 * p, 250, 0.016, 1.3), 0, 0.8],
          [struck(k, 0.18, plate), 0.001, 0.55],
          [crack(k, 5200, 0.012, 0.8), 0.004, 0.18],
        ),
        0.9,
      )
    },
    wander: 0.02,
  },
  // A critical hit: something inside gave way. A harder crack, a punch under it, and glass that shatters and
  // goes on falling for a moment.
  crit: {
    takes: 5,
    make(k) {
      const p = vary(0.05),
        // Shards: eight modes anywhere between one and six kilohertz, none of them a chord with another.
        glass: Mode[] = Array.from({ length: 8 }, (_, i) => [
          rnd(1200, 1700) * (1 + i * rnd(0.42, 0.58)),
          0.34 - 0.03 * i,
          rnd(0.05, 0.11) / (1 + 0.25 * i),
        ]),
        out = k.sum(
          0.6,
          [k.hit(k.hp(k.noise(0.05), 2200), 0.006, 0.0003), 0, 1.1],
          [thud(k, 170 * p, 58, 0.036, 2.4), 0, 1.2],
          [thud(k, 520 * p, 240, 0.02, 1.5), 0, 0.7],
          [struck(k, 0.55, glass, 0.002), 0.002, 0.5],
        )
      k.scatter(
        out,
        9,
        0.02,
        0.3,
        () => ping(k, rnd(3200, 7600), rnd(0.006, 0.016), 0.4),
        (u) => 0.16 * (1 - 0.7 * u),
        1.6,
      )
      return k.norm(out, 0.9)
    },
    wander: 0.02,
  },
  // A shot glancing off a shield: a hard ping, and the bolt whining away somewhere else.
  armor: {
    takes: 4,
    recorded: (k) => recorded(k, 'clang', ARMOR_LEVEL),
    make(k) {
      const p = vary(0.07),
        whine = k.ring(k.noise(0.34, 'pink'), [0, 2700 * p, 0.3, 1300 * p], 28)
      k.add(whine, k.osc(0.34, 'sine', [0, 2700 * p, 0.3, 1300 * p]), 0, 0.5)
      return k.norm(
        k.sum(
          0.38,
          [crack(k, 1400, 0.007, 1.2, 'pink'), 0, 1],
          [
            struck(k, 0.3, [
              [1870 * p, 0.5, 0.06],
              [2790 * p, 0.36, 0.045],
              [4310 * p, 0.18, 0.025],
            ] as Mode[]),
            0,
            0.7,
          ],
          [k.env(whine, [0, 0, 0.03, 0.5, 0.33, 0]), 0.015, 0.4],
        ),
        0.9,
      )
    },
  },
  // The gun overheats, and works again, as they first sounded.
  hot: { takes: 2, make: (k) => k.norm(classicHot(k), 0.9), wander: 0.02 },
  cool: { takes: 2, make: (k) => k.norm(classicCool(k), 0.62), wander: 0.02 },
  // The scavenger is hit: a blunt blow to the body, the coat and plates taking it, and a short sour weight
  // that sinks. No voice.
  hurt: {
    takes: 4,
    make(k) {
      const p = vary(0.07),
        sour = k.osc(0.3, 'saw', [0, 233 * p, 0.22, 140])
      k.add(sour, k.osc(0.3, 'saw', [0, 247 * p, 0.22, 147]))
      k.add(sour, k.osc(0.3, 'saw', [0, 165 * p, 0.22, 98]), 0, 0.6)
      const out = k.sum(
        0.48,
        [thud(k, 185 * p, 46, 0.09, 2.6), 0, 1.3],
        [k.hit(k.drive(k.bp(k.noise(0.3, 'pink'), [0, 640 * p, 0.12, 270], 2.2), 4), 0.05, 0.002), 0, 0.55],
        [crack(k, 2300, 0.007, 1.3), 0, 0.5],
        [k.hit(k.lp(sour, [0, 1700, 0.2, 500]), 0.075, 0.004), 0.004, 0.2],
        [k.hit(k.lp(k.noise(0.2, 'brown'), 300), 0.05, 0.006), 0.03, 1.5],
      )
      return k.norm(gear(k, out, 4, 0.06, 0.02, 0.18), 0.9)
    },
    wander: 0.02,
  },
  // A tether snaps: the crack, the cable singing as it goes slack, the loose end whipping back.
  break: {
    takes: 3,
    make(k) {
      const cable = k.pluck(0.4, rnd(190, 240), 0.95, 0.1)
      return k.norm(
        k.sum(
          0.42,
          [k.hit(k.hp(k.noise(0.05), 3600), 0.006, 0.0003), 0, 1],
          [thud(k, 300, 110, 0.02, 2), 0, 0.6],
          [k.shake(cable, 38, 0.4), 0.002, 0.8],
          [whoosh(k, 0.24, [0, 2600, 0.2, 700], 2, 0.03, 0.18), 0.01, 0.9],
        ),
        0.9,
      )
    },
  },
  // Falling a long way: the air going past the hood, lower and lower.
  fall: {
    takes: 2,
    make(k) {
      const air = k.bp(k.noise(1, 'pink'), [0, 2200, 0.85, 320], 2.2),
        whistle = k.ring(k.noise(1, 'pink'), [0, 1500, 0.85, 300], 20)
      return k.norm(k.sum(1, [k.swell(air, 0.15, 0.3), 0, 1], [k.swell(whistle, 0.2, 0.35), 0, 0.1]), 0.9)
    },
  },
  // Scrap is a handful of bolts dropped in a tin. A power cell is taken with a soft charge and two small
  // chimes from the chord of the place: the game's one sound of plain good fortune.
  pickup: {
    takes: 6,
    version: (x) => (x.strength < 0.85 ? 'scrap' : 'cell' + x.area),
    make(k, v, x) {
      if (v === 'scrap') {
        const f = rnd(1750, 2700)
        return k.norm(
          k.sum(
            0.2,
            [crack(k, 3400, 0.003, 1.5), 0, 0.5],
            [clink(k, f, rnd(0.022, 0.034)), 0, 0.6],
            [clink(k, f * rnd(1.2, 1.38), 0.016), rnd(0.022, 0.04), 0.3],
            [thud(k, 320, 210, 0.008, 1), 0, 0.3],
          ),
          0.9,
        )
      }
      const [, fifth, octave] = chord(x.key)
      return k.norm(
        k.sum(
          0.6,
          [thud(k, 150, 96, 0.02, 1.2), 0, 0.4],
          [whoosh(k, 0.12, [0, 900, 0.1, 3200], 2.5, 0.08, 0.03), 0, 0.14],
          [chime(k, fifth * 2, 0.085), 0.012, 0.75],
          [chime(k, octave * 2, 0.11), 0.085, 0.7],
        ),
        0.9,
      )
    },
    wander: 0.012,
  },
  // An upgrade crate: the catch, the lid's seal letting air go, and the chord of the place opening out of it,
  // low to high.
  open: {
    takes: 2,
    version: byArea,
    make(k, _v, x) {
      const [root, fifth, octave, ninth] = chord(x.key),
        out = k.sum(
          1.6,
          [thud(k, 140, 62, 0.035, 1.6), 0, 0.9],
          [crack(k, 1100, 0.012, 1.5, 'pink'), 0, 0.8],
          [
            struck(k, 0.2, [
              [410, 0.3, 0.05],
              [960, 0.2, 0.04],
            ] as Mode[]),
            0.002,
            0.4,
          ],
          [k.swell(k.bp(k.noise(0.5), [0, 1500, 0.45, 5200], 1.4), 0.08, 0.36), 0.05, 0.14],
        )
      ;[root, fifth, octave, ninth].forEach((f, i) =>
        k.add(out, chime(k, f * 2, 0.26 - 0.03 * i), 0.13 + i * 0.075, 0.42 - 0.04 * i),
      )
      return k.norm(out, 0.9)
    },
  },
  // A drone joins: its rotors run up, and it answers with two hollow knocks, a fifth and the note above.
  online: {
    takes: 2,
    version: byArea,
    make(k, _v, x) {
      const [, fifth, octave] = chord(x.key)
      return k.norm(
        k.sum(
          0.9,
          [
            k.env(
              rotors(k, 0.4, [0, 90, 0.32, 250], [0, 22, 0.32, 125], [0, 600, 0.32, 2200]),
              [0, 0, 0.05, 0.5, 0.32, 0.4, 0.4, 0],
            ),
            0,
            0.45,
          ],
          [whoosh(k, 0.38, [0, 700, 0.32, 2000], 1.2, 0.16, 0.08), 0, 0.5],
          [tok(k, fifth * 2, 0.05), 0.37, 0.9],
          [chime(k, fifth * 2, 0.06), 0.37, 0.3],
          [tok(k, octave * 2, 0.07), 0.48, 0.9],
          [chime(k, octave * 2, 0.09), 0.48, 0.35],
        ),
        0.9,
      )
    },
  },
  // Not enough scrap or cells: the machine shuts on it twice, low and dull.
  deny: {
    takes: 2,
    make(k) {
      const buzz = (hz: number) => k.hit(k.lp(k.drive(k.osc(0.12, 'saw', hz), 2), 620), 0.035, 0.004)
      return k.norm(
        k.sum(
          0.34,
          [thud(k, 150, 100, 0.02), 0, 0.7],
          [buzz(98), 0, 0.8],
          [crack(k, 800, 0.006, 2, 'pink'), 0, 0.5],
          [thud(k, 130, 84, 0.022), 0.13, 0.7],
          [buzz(82.4), 0.13, 0.8],
          [crack(k, 700, 0.006, 2, 'pink'), 0.13, 0.5],
        ),
        0.9,
      )
    },
  },
  // Something has seen the scavenger, or is taking aim: a lens winding into focus on them, thin and cold,
  // and the catch as it locks.
  target: {
    takes: 3,
    make(k) {
      const p = vary(0.05),
        focus = k.ring(k.noise(0.5, 'pink'), [0, 720 * p, 0.42, 2150 * p], 30)
      k.add(focus, k.osc(0.5, 'saw', [0, 360 * p, 0.42, 1075 * p]), 0, 0.12)
      k.lp(focus, 3200)
      return k.norm(
        k.sum(
          0.62,
          [crack(k, 1700, 0.004, 3, 'pink'), 0, 0.5],
          [k.shake(k.swell(focus, 0.34, 0.03, 1.5), 34, 0.3), 0.01, 0.55],
          [k.swell(k.osc(0.46, 'sine', 88 * p, 0), 0.3, 0.05), 0.01, 0.35],
          [crack(k, 2400, 0.004, 3, 'pink'), 0.45, 1],
          [thud(k, 210, 120, 0.016), 0.45, 0.7],
        ),
        0.9,
      )
    },
  },
  // An enemy dies: the crack, the body of it going up, metal tearing, whatever drove it running down, and
  // pieces coming back to the ground. Heavy enough to be worth the shots it took.
  explode: {
    takes: 5,
    // The recorded blast, and what is left of it landing after, as the forged one has.
    recorded(k) {
      const take = recording(k, 'blast')
      if (!take) return
      const out = k.sum(1.1, [take, 0, 1])
      k.scatter(
        out,
        9,
        0.12,
        0.85,
        () => clink(k, rnd(1300, 4200), rnd(0.012, 0.03)),
        (u) => 0.06 * (1 - 0.75 * u),
        1.5,
      )
      return k.norm(out, 0.9 * EXPLODE_LEVEL)
    },
    make(k) {
      const p = vary(0.12),
        tear = k.shake(k.bp(k.noise(0.4, 'pink'), [0, 900 * p, 0.3, 380], 0.9), [0, 85, 0.3, 40], 0.7),
        down = k.lp(k.osc(0.45, 'saw', [0, 1150 * p, 0.4, 150]), [0, 2400, 0.4, 500]),
        out = k.sum(
          1.1,
          [k.hit(k.hp(k.noise(0.05), 1500), 0.007, 0.0003), 0, 1],
          [thud(k, 142 * p, 36, 0.14, 2.6), 0, 1.4],
          [k.hit(k.drive(k.lp(k.noise(0.8, 'pink'), [0, 3400 * p, 0.45, 160]), 3), 0.16, 0.004), 0, 1],
          [k.hit(k.drive(tear, 2), 0.09, 0.004), 0.004, 1.1],
          [k.env(k.shake(down, [0, 48, 0.4, 14], 0.5), [0, 0, 0.02, 0.5, 0.42, 0]), 0.03, 0.1],
        )
      // What is left of it lands: fewer and smaller as they go.
      k.scatter(
        out,
        11,
        0.09,
        0.85,
        () => clink(k, rnd(1300, 4200), rnd(0.012, 0.03)),
        (u) => 0.11 * (1 - 0.75 * u),
        1.5,
      )
      k.scatter(
        out,
        5,
        0.12,
        0.6,
        () => crack(k, rnd(500, 1300), 0.012, 1.2, 'pink'),
        (u) => 0.5 * (1 - 0.6 * u),
        1.4,
      )
      return k.norm(out, 0.9)
    },
    wander: 0.04,
  },
  // A guardian's shell going off: bigger, lower and longer than `explode`, and earth coming down after it.
  blast: {
    takes: 3,
    // The recorded low boom under the crunch of the shell, and the earth coming down after both.
    recorded(k) {
      const low = recording(k, 'boom'),
        shell = recording(k, 'blast')
      if (!low || !shell) return
      const out = k.sum(1.5, [k.norm(low, 0.9), 0, 1], [k.norm(shell, 0.9), 0, 0.55])
      k.scatter(
        out,
        14,
        0.2,
        1.2,
        () => crack(k, rnd(600, 2600), rnd(0.004, 0.012), 1.5, 'pink'),
        (u) => 0.12 * (1 - 0.7 * u),
        1.3,
      )
      return k.norm(out, 0.9 * BLAST_LEVEL)
    },
    make(k) {
      const out = k.sum(
        1.5,
        [k.hit(k.hp(k.noise(0.06), 1100), 0.01, 0.0003), 0, 1],
        [thud(k, 98, 27, 0.28, 3), 0, 1.4],
        [k.hit(k.drive(k.lp(k.noise(1.3, 'brown'), [0, 2500, 0.8, 90]), 4), 0.3, 0.008), 0, 2.4],
        [k.hit(k.drive(k.osc(1, 'tri', [0, 62, 0.7, 31], 0), 4), 0.3, 0.01), 0, 0.4],
        [k.swell(k.bp(k.noise(1.3, 'pink'), [0, 520, 1.1, 180], 0.9), 0.2, 0.9), 0.05, 0.9],
      )
      k.scatter(
        out,
        14,
        0.2,
        1.2,
        () => crack(k, rnd(600, 2600), rnd(0.004, 0.012), 1.5, 'pink'),
        (u) => 0.22 * (1 - 0.7 * u),
        1.3,
      )
      return k.norm(out, 0.9)
    },
  },
  // An enemy's shot: darker and rougher than the scavenger's gun, a growl where theirs is a crack.
  burst: {
    takes: 5,
    make(k) {
      const p = vary(0.08),
        body = k.osc(0.26, 'saw', [0, 340 * p, 0.17, 104])
      k.add(body, k.osc(0.26, 'saw', [0, 351 * p, 0.17, 109]))
      k.add(body, k.osc(0.26, 'square', [0, 170 * p, 0.17, 52]), 0, 0.5)
      k.lp(body, [0, 1700 * p, 0.17, 380], 2)
      k.shake(body, 64 * p, 0.55)
      return k.norm(
        k.sum(
          0.32,
          [crack(k, 1700, 0.006, 1, 'pink'), 0, 0.7],
          [k.hit(k.drive(body, 2.4), 0.07, 0.002), 0, 0.5],
          [thud(k, 128, 48, 0.05, 2), 0, 0.8],
          [k.hit(k.lp(k.noise(0.2, 'pink'), 900), 0.05, 0.01), 0.01, 0.6],
        ),
        0.9,
      )
    },
    wander: 0.04,
  },
  // A guardian wakes or winds up: a horn out of something's chest, swelling up a minor third as it comes.
  alarm: {
    takes: 2,
    make(k) {
      const p = vary(0.03),
        up = (f: number) => [0, f * p, 0.14, f * p, 0.55, f * 1.189 * p],
        horn = k.osc(0.95, 'saw', up(98))
      k.add(horn, k.osc(0.95, 'saw', up(98.8)))
      k.add(horn, k.osc(0.95, 'saw', up(147.3)), 0, 0.6)
      k.add(horn, k.osc(0.95, 'saw', up(196.6)), 0, 0.5)
      k.lp(horn, [0, 340, 0.5, 1900, 0.85, 700], 1.6)
      const mouth = k.ring(Float32Array.from(horn), [0, 520, 0.55, 700], 5)
      k.add(horn, mouth, 0, 0.18)
      k.shake(horn, 9, 0.28)
      return k.norm(
        k.sum(
          0.98,
          [k.env(k.drive(k.gain(horn, 0.5), 2.2), [0, 0, 0.07, 0.7, 0.6, 1, 0.8, 0.65, 0.93, 0]), 0, 1],
          [
            k.env(
              k.osc(0.95, 'sine', [0, 49 * p, 0.14, 49 * p, 0.55, 58.3 * p], 0),
              [0, 0, 0.1, 0.7, 0.7, 0.9, 0.93, 0],
            ),
            0,
            0.6,
          ],
          [whoosh(k, 0.9, [0, 600, 0.6, 1500], 0.9, 0.5, 0.3), 0, 0.5],
        ),
        0.9,
      )
    },
  },
  // A creature about to lunge or dive: a torn cry with a throat under it. Kept below the band that hurts.
  screech: {
    takes: 3,
    make(k) {
      const p = vary(0.08),
        line = [0, 1450 * p, 0.14, 2500 * p, 0.5, 2200 * p, 0.72, 1400 * p],
        cry = k.ring(k.noise(0.76, 'pink'), throat(0.76, line, 0.04), 16)
      k.add(
        cry,
        k.osc(
          0.76,
          'saw',
          throat(
            0.76,
            line.map((v, i) => (i & 1 ? v / 2 : v)),
            0.03,
          ),
        ),
        0,
        0.5,
      )
      k.shake(cry, [0, 24, 0.7, 33], 0.75, true)
      const low = k.shake(k.ring(k.noise(0.76, 'pink'), [0, 430 * p, 0.5, 720 * p, 0.72, 380], 5), 57, 0.6)
      return k.norm(
        k.lp(
          k.sum(
            0.78,
            [k.swell(k.drive(k.hp(cry, 700), 2), 0.04, 0.14), 0, 0.8],
            [k.swell(k.drive(low, 2), 0.05, 0.14), 0, 0.5],
          ),
          5200,
        ),
        0.9,
      )
    },
    wander: 0.03,
  },
  // A low growl from the throat of something half machine, rising as it gathers itself.
  snarl: {
    takes: 4,
    make(k) {
      const p = vary(0.1),
        T = 0.62,
        glottis = k.osc(T, 'saw', throat(T, [0, 70 * p, 0.2, 92 * p, 0.56, 60 * p], 0.07))
      k.add(glottis, k.osc(T, 'saw', throat(T, [0, 105 * p, 0.2, 139 * p, 0.56, 88 * p], 0.07)), 0, 0.5)
      k.add(glottis, k.noise(T, 'pink'), 0, 0.5)
      const mouth = k.ring(Float32Array.from(glottis), [0, 380, 0.25, 640, 0.56, 300], 4),
        teeth = k.ring(glottis, [0, 1150, 0.25, 1550, 0.56, 900], 5)
      k.add(mouth, teeth, 0, 0.55)
      k.shake(mouth, [0, 26, 0.56, 40], 0.5, true)
      return k.norm(k.env(k.drive(k.gain(mouth, 0.5), 3), [0, 0, 0.05, 0.8, 0.34, 1, 0.56, 0.5, 0.6, 0]), 0.9)
    },
    wander: 0.04,
  },
  // A limb or blade through the air: heavier and lower than the dash, with an edge on it.
  swing: {
    takes: 4,
    make(k) {
      const p = vary(0.1)
      return k.norm(
        k.sum(
          0.4,
          [whoosh(k, 0.36, [0, 240 * p, 0.13, 1400 * p, 0.34, 380], 2.6, 0.1, 0.2), 0, 1],
          [k.swell(k.osc(0.34, 'sine', [0, 88, 0.13, 150, 0.32, 70], 0), 0.09, 0.2), 0, 0.3],
          [k.swell(k.ring(k.noise(0.34, 'pink'), [0, 900 * p, 0.13, 2700 * p, 0.32, 1000], 10), 0.1, 0.18), 0, 0.05],
        ),
        0.9,
      )
    },
    wander: 0.05,
  },
  // A wave through the ground: felt more than heard, rolling outward, loose stones jumping as it passes.
  shock: {
    takes: 3,
    make(k) {
      const roll = k.shake(k.lp(k.noise(1.05, 'brown'), [0, 220, 0.3, 600, 0.95, 140]), 17, 0.4),
        out = k.sum(
          1.1,
          [crack(k, 850, 0.014, 0.8, 'pink'), 0, 0.9],
          [thud(k, 74, 28, 0.3, 2.4, 0.01), 0, 1.3],
          [k.hit(k.osc(0.7, 'tri', [0, 146, 0.5, 44], 0), 0.2, 0.01), 0, 0.4],
          [k.swell(roll, 0.08, 0.7), 0, 3],
        )
      k.scatter(
        out,
        8,
        0.08,
        0.8,
        () => ping(k, rnd(320, 900), rnd(0.008, 0.02), 0.8),
        (u) => 0.12 * (1 - 0.6 * u),
      )
      return k.norm(out, 0.9)
    },
  },
  // Racks and walls dragging themselves across the floor: steel on steel, sticking and slipping.
  grind: {
    takes: 3,
    make(k) {
      const T = 0.92,
        scrape = k.buf(T)
      for (const [f, q, l] of [
        [310, 10, 1],
        [765, 14, 0.8],
        [1160, 18, 0.6],
        [1890, 22, 0.35],
        [2650, 24, 0.2],
      ] as const) {
        const g = f * vary(0.04)
        k.add(scrape, k.ring(k.noise(T, 'pink'), [0, g, T, g * rnd(1.03, 1.12)], q), 0, l * 0.2)
      }
      const low = k.lp(k.osc(T, 'saw', [0, 52, 0.85, 62]), 480),
        squeal = k.shake(k.ring(k.noise(T, 'pink'), [0, 1850, 0.45, 2300, 0.8, 1700], 40), 11, 0.5)
      k.add(scrape, low, 0, 0.5)
      k.shake(scrape, [0, 19, 0.85, 28], 0.65, true)
      k.add(scrape, k.env(squeal, [0, 0, 0.1, 0, 0.3, 0.05, 0.8, 0]))
      return k.norm(k.env(k.drive(scrape, 2.2), [0, 0, 0.06, 1, 0.6, 0.8, 0.88, 0]), 0.9)
    },
    wander: 0.04,
  },
  // Coolant spray: a thin hiss, and ice forming in small glassy cracks.
  freeze: {
    takes: 3,
    make(k) {
      const out = k.sum(
        0.62,
        [k.swell(k.hp(k.noise(0.56), [0, 3400, 0.4, 6800]), 0.03, 0.42), 0, 0.3],
        [k.swell(k.bp(k.noise(0.56, 'pink'), [0, 2200, 0.4, 1200], 1.2), 0.03, 0.42), 0, 0.5],
        [k.swell(k.shake(k.ring(k.noise(0.5, 'pink'), [0, 950, 0.4, 1500], 22), 41, 0.7), 0.05, 0.3), 0.02, 0.05],
      )
      k.scatter(
        out,
        9,
        0.04,
        0.5,
        () => clink(k, rnd(2900, 5600), rnd(0.012, 0.03)),
        () => rnd(0.08, 0.16),
      )
      return k.norm(k.lp(out, 7500), 0.9)
    },
  },
  // Something drawing breath, or pulling everything in: it swells and stops dead, and the stop is a blow.
  suck: {
    takes: 2,
    make(k) {
      const e = [0, 0, 0.2, 0.2, 0.44, 1, 0.462, 0],
        air = k.env(k.bp(k.noise(0.5, 'pink'), [0, 2400, 0.45, 280], 2.6), e),
        tone = k.env(k.osc(0.5, 'sine', [0, 320, 0.45, 70], 0), e),
        rasp = k.env(k.lp(k.osc(0.5, 'saw', [0, 640, 0.45, 140]), 1200), e)
      return k.norm(
        k.sum(0.6, [air, 0, 1.6], [tone, 0, 0.4], [rasp, 0, 0.25], [thud(k, 64, 38, 0.035, 1.5), 0.46, 0.6]),
        0.9,
      )
    },
  },
  // A cable or a harpoon takes hold: a ratchet running up, then the bite.
  latch: {
    takes: 3,
    make(k) {
      const out = k.buf(0.4)
      ;[2100, 1750, 1500, 1300].forEach((f, i) =>
        k.add(out, crack(k, f * vary(0.03), 0.004, 4, 'pink'), [0, 0.05, 0.085, 0.115][i], 0.6),
      )
      k.add(out, thud(k, 172, 88, 0.03, 1.8), 0.13, 0.9)
      k.add(
        out,
        struck(k, 0.25, [
          [312, 0.4, 0.05],
          [824, 0.3, 0.04],
          [1910, 0.12, 0.02],
        ] as Mode[]),
        0.13,
        0.6,
      )
      k.add(out, crack(k, 1100, 0.008, 1.5, 'pink'), 0.13, 0.8)
      return k.norm(out, 0.9)
    },
  },
  // The signal wraith flickers somewhere else: a tone that is not quite there, cut up and put back wrong.
  warp: {
    takes: 3,
    make(k) {
      const line = [0, 300, 0.2, 1800, 0.5, 190],
        ghost = k.ring(k.noise(0.56, 'pink'), line, 14)
      k.add(ghost, k.osc(0.56, 'sine', line), 0, 0.4)
      k.shake(ghost, 63, 1)
      k.shake(ghost, rnd(9, 13), 0.85, true)
      return k.norm(
        k.sum(
          0.58,
          [k.env(ghost, [0, 0, 0.04, 0.8, 0.4, 0.6, 0.54, 0]), 0, 1],
          [k.swell(k.bp(k.noise(0.54), [0, 5200, 0.5, 900], 6), 0.2, 0.3), 0, 0.25],
        ),
        0.9,
      )
    },
    wander: 0.06,
  },
  // The bubble shield takes a hit: rubbery, rising, a little glassy.
  block: {
    takes: 3,
    make(k) {
      const p = vary(0.06)
      return k.norm(
        k.sum(
          0.34,
          [k.hit(k.osc(0.3, 'sine', [0, 290 * p, 0.07, 540 * p, 0.2, 470 * p], 0), 0.07, 0.004), 0, 1],
          [k.hit(k.osc(0.2, 'sine', [0, 1740 * p, 0.1, 2300 * p], 0), 0.035, 0.003), 0, 0.12],
          [k.hit(k.ring(k.noise(0.15), [0, 900, 0.1, 2400], 5), 0.03, 0.003), 0, 0.25],
          [crack(k, 700, 0.008, 1, 'pink'), 0, 0.5],
        ),
        0.9,
      )
    },
    wander: 0.03,
  },
  // A repair drone at work: a warm breath that rises a fifth, in the chord of the place. Heard often, so it is
  // hardly there.
  heal: {
    takes: 2,
    version: byArea,
    make(k, _v, x) {
      const [root, fifth] = chord(x.key),
        line = [0, root, 0.3, fifth],
        tone = k.osc(0.46, 'sine', line)
      k.add(
        tone,
        k.osc(
          0.46,
          'sine',
          line.map((v, i) => (i & 1 ? v * 2 : v)),
        ),
        0,
        0.12,
      )
      k.add(
        tone,
        k.ring(
          k.noise(0.46, 'pink'),
          line.map((v, i) => (i & 1 ? v * 2 : v)),
          9,
        ),
        0,
        0.3,
      )
      return k.norm(k.swell(tone, 0.14, 0.26), 0.9)
    },
  },
  // Carried up a ledge: air pushed down, the rotors' note climbing as they take the load.
  lift: {
    takes: 2,
    make(k) {
      return k.norm(
        k.sum(
          0.62,
          [
            k.env(
              rotors(k, 0.58, [0, 98, 0.46, 196], [0, 49, 0.46, 98], [0, 700, 0.46, 1700]),
              [0, 0, 0.08, 0.6, 0.5, 0.5, 0.58, 0],
            ),
            0,
            0.5,
          ],
          [whoosh(k, 0.58, [0, 500, 0.5, 1700], 1.3, 0.12, 0.2), 0, 0.8],
        ),
        0.9,
      )
    },
  },
  // A gunner drone's small laser: a spit, not a note. Twenty drones can fire at once.
  lightShot: {
    takes: 6,
    make(k) {
      const p = vary(0.1),
        zip = k.osc(0.07, 'saw', [0, 2100 * p, 0.035, 760 * p])
      k.add(zip, k.noise(0.07), 0, 0.5)
      k.ring(zip, [0, 2900 * p, 0.04, 1150 * p], 3)
      return k.norm(
        k.lp(
          k.sum(
            0.1,
            [crack(k, 2700 * p, 0.0028, 2), 0, 0.5],
            [k.hit(zip, 0.013, 0.0006), 0, 0.5],
            [thud(k, 330 * p, 170, 0.011, 1), 0, 0.4],
          ),
          5200,
        ),
        0.9,
      )
    },
    wander: 0.08,
  },
  // The lance: the gun's whole charge at once. A fifth of a second of the capacitor winding up, a whine climbing
  // with the mains in it, then everything leaves: a crack wider than the gun's, a blow low in the chest, the
  // bolt tearing down through two octaves along a barrel that goes on ringing, and the air it went through.
  lance: {
    takes: 3,
    make(k) {
      const p = vary(0.03),
        W = 0.2,
        T = 1.25
      const wind = k.osc(W + 0.02, 'saw', [0, 240 * p, W, 1500 * p])
      k.add(wind, k.osc(W + 0.02, 'square', [0, 362 * p, W, 2260 * p]), 0, 0.4)
      k.add(wind, k.noise(W + 0.02, 'pink'), 0, 0.5)
      k.ring(wind, [0, 700, W, 3800], 2.4)
      k.shake(wind, [0, 60, W, 170], 0.5)
      k.env(wind, [0, 0, 0.02, 0.25, W - 0.01, 1, W + 0.02, 0])
      const bolt = k.osc(0.6, 'saw', [0, 2600 * p, 0.02, 1300 * p, 0.12, 520 * p, 0.5, 170 * p])
      k.add(bolt, k.osc(0.6, 'square', [0, 1300 * p, 0.02, 650 * p, 0.12, 260 * p, 0.5, 85 * p]), 0, 0.6)
      k.add(bolt, k.noise(0.6), 0, 0.9)
      k.ring(bolt, [0, 4200 * p, 0.03, 2000 * p, 0.2, 800, 0.5, 420], 1.5)
      k.shake(bolt, 96 * p, 0.5)
      k.hit(bolt, 0.13, 0.0008)
      k.comb(bolt, 610 * p, 0.9, 0.34)
      const out = k.sum(
        T,
        [wind, 0, 0.5],
        [k.hit(k.hp(k.noise(0.05), 1500), 0.004, 0.0002), W, 1.5],
        [k.hit(k.bp(k.noise(0.07), 2300 * p, 0.6), 0.011, 0.0003), W, 1.3],
        [thud(k, 150 * p, 40, 0.09, 2.6), W, 1.5],
        [thud(k, 380 * p, 120, 0.03, 1.6), W, 0.8],
        [bolt, W, 2],
        [k.hit(k.drive(k.lp(k.noise(0.9, 'brown'), [0, 1900, 0.6, 140]), 3), 0.2, 0.006), W, 0.9],
        [k.hit(k.bp(k.noise(0.7, 'pink'), [0, 5600, 0.5, 1500], 0.9), 0.16, 0.02), W + 0.015, 0.9],
        [
          struck(k, 0.7, [
            [610 * p, 0.6, 0.16],
            [1650 * p, 0.4, 0.11],
            [2840 * p, 0.18, 0.06],
          ] as Mode[]),
          W + 0.003,
          0.4,
        ],
      )
      k.scatter(
        out,
        5,
        W + 0.08,
        W + 0.5,
        () => crack(k, rnd(1200, 2400), 0.004, 2.4, 'pink'),
        (u) => 0.12 * (1 - 0.6 * u),
      )
      return k.norm(k.drive(k.norm(out, 0.85), 1.3), 0.9)
    },
  },
  // The heavy gunner: slow, deep, with a thump behind it.
  heavyShot: {
    takes: 4,
    make(k) {
      const p = vary(0.06),
        body = k.osc(0.34, 'square', [0, 270 * p, 0.26, 62])
      k.add(body, k.osc(0.34, 'saw', [0, 540 * p, 0.2, 110]), 0, 0.5)
      k.lp(body, [0, 2000, 0.25, 420], 1.5)
      k.shake(body, 47, 0.35)
      return k.norm(
        k.sum(
          0.4,
          [crack(k, 1700, 0.01, 0.8, 'pink'), 0, 0.8],
          [thud(k, 108, 42, 0.075, 2.2), 0, 1.2],
          [k.hit(k.drive(body, 2), 0.085, 0.003), 0, 0.4],
          [k.hit(k.lp(k.noise(0.25, 'pink'), 1300), 0.06, 0.01), 0.01, 0.5],
        ),
        0.9,
      )
    },
    wander: 0.04,
  },
  // An arc from the EMP, slow-field or anchor drones: not a tone, a crackle.
  zap: {
    takes: 5,
    make(k) {
      const p = vary(0.1),
        n = k.n(0.22),
        sparks = new Float32Array(n)
      // Sparks: now and then a single sample, and silence between.
      for (let i = 0; i < n; i++) sparks[i] = random() < 0.035 ? rnd(-1, 1) * 4 : 0
      k.add(sparks, k.noise(0.22), 0, 0.25)
      k.bp(sparks, [0, 4300 * p, 0.18, 2400], 2.4)
      k.shake(sparks, rnd(85, 120), 0.8, true)
      const buzz = k.shake(
        k.lp(k.osc(0.2, 'saw', [0, 1150 * p, 0.03, 700, 0.06, 1300, 0.1, 600, 0.17, 900]), 3000),
        97,
        0.8,
        true,
      )
      return k.norm(
        k.lp(
          k.sum(
            0.24,
            [k.hit(sparks, 0.06, 0.001), 0, 1],
            [k.hit(buzz, 0.05, 0.002), 0, 0.12],
            [thud(k, 240, 120, 0.012), 0, 0.3],
          ),
          6500,
        ),
        0.9,
      )
    },
    wander: 0.06,
  },
  // One of the swarm is gone: its rotors winding down, a last spark, and it hits the ground.
  droneLost: {
    takes: 3,
    make(k) {
      const out = k.sum(
        0.75,
        [
          k.env(
            rotors(k, 0.5, [0, 260, 0.45, 55], [0, 130, 0.45, 27], [0, 2200, 0.45, 400]),
            [0, 0, 0.01, 0.6, 0.45, 0.3, 0.5, 0],
          ),
          0,
          0.5,
        ],
        [whoosh(k, 0.45, [0, 1800, 0.4, 500], 1.2, 0.02, 0.4), 0, 0.5],
        [crack(k, 2400, 0.008, 1.5), 0.44, 0.7],
        [thud(k, 180, 60, 0.03, 1.8), 0.445, 0.8],
      )
      k.scatter(
        out,
        4,
        0.46,
        0.68,
        () => clink(k, rnd(1500, 3600), rnd(0.012, 0.025)),
        () => rnd(0.06, 0.12),
      )
      return k.norm(out, 0.9)
    },
  },
  // A wreck is hacked: its relays chattering as they are tried one after another, then it takes, and answers.
  hack: {
    takes: 2,
    version: byArea,
    make(k, _v, x) {
      const [, fifth, octave] = chord(x.key),
        out = k.buf(0.9)
      for (let i = 0, t = 0; i < 13; i++) {
        k.add(out, k.hit(k.ring(k.noise(0.03, 'pink'), rnd(900, 2600), 9), 0.006, 0.001), t, rnd(0.25, 0.5))
        k.add(out, crack(k, rnd(1800, 3200), 0.002, 3, 'pink'), t, 0.2)
        t += pick([0.022, 0.03, 0.03, 0.044])
      }
      k.add(out, thud(k, 170, 96, 0.02, 1.6), 0.4, 0.7)
      k.add(out, crack(k, 1200, 0.008, 2, 'pink'), 0.4, 0.7)
      k.add(out, tok(k, fifth * 2, 0.05), 0.43, 0.8)
      k.add(out, chime(k, octave * 2, 0.1), 0.43, 0.4)
      return k.norm(out, 0.9)
    },
  },
  // The way on opens: hydraulics taking the strain, seals letting go, and the door coming home in its frame.
  door: {
    takes: 2,
    make(k) {
      const strain = k.lp(k.osc(1, 'saw', [0, 44, 0.85, 52]), [0, 160, 0.85, 330], 2)
      k.add(strain, k.lp(k.noise(1, 'brown'), 420), 0, 2.2)
      return k.norm(
        k.sum(
          1.5,
          [k.env(strain, [0, 0, 0.12, 0.8, 0.8, 0.7, 0.95, 0]), 0, 1],
          [k.env(k.hp(k.noise(0.6), [0, 6200, 0.5, 2800]), [0, 0, 0.04, 0.2, 0.5, 0]), 0, 0.5],
          [k.env(k.ring(k.noise(0.9, 'pink'), [0.1, 900, 0.8, 760], 24), [0, 0, 0.3, 0.02, 0.8, 0]), 0.05, 1],
          [thud(k, 132, 48, 0.07, 2.4), 0.86, 1.4],
          [
            struck(k, 0.6, [
              [210, 0.4, 0.14],
              [488, 0.3, 0.11],
              [1130, 0.14, 0.06],
            ] as Mode[]),
            0.862,
            0.5,
          ],
          [crack(k, 720, 0.016, 1.2, 'pink'), 0.86, 1],
        ),
        0.9,
      )
    },
  },
  // A guardian changes phase: a roar that climbs a fifth, shaking faster, and lands.
  shift: {
    takes: 2,
    make(k) {
      const T = 1.34,
        roar = k.osc(T, 'saw', [0, 55, 1.05, 82.4])
      k.add(roar, k.osc(T, 'saw', [0, 55.6, 1.05, 83.6]))
      k.add(roar, k.osc(T, 'saw', [0, 110, 1.05, 164.8]), 0, 0.5)
      k.lp(roar, [0, 240, 1.05, 3200, 1.3, 400], 2.5)
      k.shake(roar, [0, 5, 1.1, 22], 0.4)
      return k.norm(
        k.sum(
          1.9,
          [k.env(k.drive(k.gain(roar, 0.5), 3), [0, 0, 0.2, 0.5, 1.05, 1, 1.3, 0]), 0, 1],
          [k.env(k.bp(k.noise(T, 'pink'), [0, 300, 1.05, 3600], 1.4), [0, 0, 1.05, 0.8, 1.3, 0]), 0, 0.8],
          [thud(k, 112, 36, 0.12, 2.6), 1.05, 1.6],
          [crack(k, 900, 0.016, 0.9, 'pink'), 1.05, 1],
          [k.hit(k.lp(k.noise(0.6, 'brown'), 500), 0.14, 0.006), 1.05, 3],
        ),
        0.9,
      )
    },
  },
  // A guardian dies: the blow, then it comes down in pieces, each one ringing as it lands, groaning as it goes.
  collapse: {
    takes: 1,
    make(k) {
      const groan = k.shake(
          k.ring(k.osc(2.6, 'saw', throat(2.6, [0, 230, 2.2, 44], 0.025)), [0, 700, 2.2, 160], 5),
          6,
          0.3,
        ),
        out = k.sum(
          3.6,
          [k.hit(k.hp(k.noise(0.08), 900), 0.012, 0.0003), 0, 1],
          // The blast: the whole width of hearing at once, and gone.
          [k.hit(k.bp(k.noise(0.9, 'pink'), [0, 2600, 0.5, 520], 0.5), 0.16, 0.002), 0, 2.4],
          [thud(k, 112, 24, 0.4, 3), 0, 1.3],
          [
            k.env(
              k.drive(k.lp(k.noise(3.2, 'brown'), [0, 2800, 1.2, 240, 3, 90]), 4),
              [0, 0, 0.01, 1, 1.4, 0.4, 3.1, 0],
            ),
            0,
            1.5,
          ],
          // What comes down after it, sliding.
          [
            k.env(k.bp(k.noise(3.2, 'pink'), [0, 2000, 1.2, 760, 3, 320], 0.7), [0, 0, 0.02, 1, 0.8, 0.5, 3.1, 0]),
            0,
            1.5,
          ],
          // Its shell tearing: plates that ring long, no two in tune.
          [
            struck(
              k,
              2.6,
              Array.from({ length: 7 }, () => [rnd(180, 1900), rnd(0.3, 1), rnd(0.25, 0.9)]) as Mode[],
              0.004,
            ),
            0.03,
            0.9,
          ],
          [k.env(k.drive(groan, 2), [0, 0, 0.3, 0.3, 1.6, 0.25, 2.5, 0]), 0.2, 0.7],
        )
      for (let i = 0; i < 6; i++) k.add(out, chunk(k, 1 - 0.12 * i), 0.32 + i * 0.4 + rnd(0, 0.2), 0.75)
      k.scatter(
        out,
        18,
        0.4,
        3.2,
        () => clink(k, rnd(900, 3400), rnd(0.015, 0.04)),
        (u) => 0.1 * (1 - 0.7 * u),
      )
      return k.norm(out, 0.9)
    },
  },
  // The scavenger dies: they fall, what they carried falls with them, and one held breath of sound sinks and
  // goes out. Nothing more.
  death: {
    takes: 1,
    make(k) {
      const side = (detune: number) => {
        const held = k.osc(2.5, 'tri', [0, 220 * detune, 0.5, 220 * detune, 2.3, 164.8 * detune])
        k.add(held, k.osc(2.5, 'tri', [0, 329.6 * detune, 0.5, 329.6 * detune, 2.3, 196 * detune]), 0, 0.7)
        k.add(held, k.osc(2.5, 'saw', [0, 110 * detune, 0.5, 110 * detune, 2.3, 82.4 * detune]), 0, 0.35)
        k.lp(held, [0, 1500, 2.3, 220])
        const out = k.sum(
          2.7,
          [k.env(held, [0, 0, 0.5, 0.42, 2.45, 0]), 0.1, 1],
          [k.env(k.bp(k.noise(2.5, 'pink'), [0, 900, 2.4, 250], 1), [0, 0, 0.6, 0.6, 2.45, 0]), 0.1, 1],
        )
        return out
      }
      const fallen = k.sum(
        0.6,
        [thud(k, 132, 46, 0.08, 2.2), 0, 1],
        [k.hit(k.lp(k.noise(0.3, 'brown'), 480), 0.06, 0.005), 0, 2.4],
        [crack(k, 900, 0.012, 0.9, 'pink'), 0, 0.6],
      )
      gear(k, fallen, 6, 0.08, 0.02, 0.3)
      const l = side(1),
        r = side(1.004)
      k.add(l, fallen)
      k.add(r, fallen)
      const top = max(...[l, r].map((x) => x.reduce((a, b) => max(a, Math.abs(b)), 0)))
      return [k.gain(l, 0.9 / top), k.gain(r, 0.9 / top)]
    },
  },
  // The ship comes apart: the first blow, then a roll that never stops growing, bulkheads tearing one after
  // another, closer together each time, and the core running away upward under all of it. It is still
  // climbing when `silence` cuts it off, 4.6 s in.
  breach: {
    takes: 1,
    make(k) {
      const T = 5.6
      const side = (seed: number) => {
        const roll = k.lp(k.noise(T, 'brown'), [0, 2200, 1.4, 600, 4.6, 1700], 1)
        k.shake(roll, 0.9 + 0.2 * seed, 0.25)
        k.shake(roll, 2.3 - 0.3 * seed, 0.15)
        const out = k.sum(
          T,
          [k.env(k.drive(roll, 4), [0, 0, 0.05, 1, 2.4, 0.75, 4.6, 1, 5.5, 0]), 0, 1.3],
          // The pressure in the air, rising all the way to the cut.
          [
            k.env(k.bp(k.noise(T, 'pink'), [0.8, 300, 4.6, 2600], 0.7), [0, 0, 0.8, 0, 2.6, 0.5, 4.6, 1, 5.5, 0]),
            0,
            2.4,
          ],
        )
        return out
      }
      const l = side(0),
        r = side(1),
        // What is the same in both ears: the first blow, the blows after it, and the core.
        mid = k.sum(
          T,
          [k.hit(k.hp(k.noise(0.15), 600), 0.02, 0.0003), 0, 1],
          [k.hit(k.bp(k.noise(1.1, 'pink'), [0, 2200, 0.6, 420], 0.5), 0.2, 0.002), 0, 1.6],
          [
            k.env(
              k.drive(k.osc(T, 'sine', [0, 62, 1.5, 30, 4.6, 24], 0), 2),
              [0, 0, 0.01, 1, 1.2, 0.7, 4.6, 0.9, 5.5, 0],
            ),
            0,
            0.6,
          ],
          [k.env(k.drive(k.osc(T, 'tri', [0, 46, 4.6, 33], 0), 5), [0, 0, 0.4, 0.5, 4.6, 0.7, 5.5, 0]), 0, 0.4],
          [
            k.env(
              k.lp(k.osc(T, 'saw', [2.2, 110, 4.6, 520]), [2.2, 300, 4.6, 2200]),
              [0, 0, 2.2, 0, 4.6, 0.12, 5.5, 0],
            ),
            0,
            1,
          ],
        )
      for (const at of [0.9, 1.9, 2.6, 3.2, 3.7, 4.05, 4.35]) k.add(mid, chunk(k, 1), at, 0.6)
      k.add(l, mid)
      k.add(r, mid)
      // Bulkheads: each a groan that falls as it gives, now on one side, now on the other.
      ;[0.5, 1.6, 2.6, 3.3, 3.9].forEach((at, i) => {
        const f = rnd(130, 240),
          len = 1.1,
          groan = k.env(
            k.drive(k.ring(k.osc(len, 'saw', throat(len, [0, f, 1, f * 0.35], 0.03)), [0, f * 4, 1, f * 1.2], 6), 4),
            [0, 0, 0.15, 0.3, 0.8, 0.2, len, 0],
          )
        k.add(l, groan, at, i & 1 ? 0.55 : 0.2)
        k.add(r, groan, at + rnd(0.004, 0.012), i & 1 ? 0.2 : 0.55)
      })
      const top = max(...[l, r].map((x) => x.reduce((a, b) => max(a, Math.abs(b)), 0)))
      return [k.gain(l, 0.9 / top), k.gain(r, 0.9 / top)]
    },
  },
  // Everything stops. What is left is the pressure going out of the air and a thin ringing in the ears, a
  // little different in each, that fades.
  silence: {
    takes: 1,
    make(k) {
      // No tone in it: a thread of air, narrow enough to be nearly a pitch, that wavers as it thins.
      const ear = (hz: number) =>
        k.sum(
          3.6,
          [thud(k, 90, 30, 0.05, 1.2), 0, 0.5],
          [k.env(k.norm(k.ring(k.noise(3.5, 'pink'), hz, 70), 0.09), [0, 0, 0.3, 1, 1.2, 0.4, 3.4, 0]), 0.02, 1],
        )
      return [ear(2780), ear(2791)]
    },
  },
}

/**
 * Per sound: its level in the mix, the least time between two of them, and how hard it is to drop when the mix
 * is full. The levels are set by measuring (`AUDIO_CALIBRATE=1 bun test src/audio/audio.test.ts -t calibrate`),
 * to the loudness each is given in the test's table.
 */
export const LEVELS: Record<Sound, [level: number, gap: number, rank: 0 | 1 | 2]> = {
  step: [1.03, 0.1, 0],
  splash: [1.07, 0.1, 0],
  metal: [0.98, 0.1, 0],
  leap: [0.41, 0.1, 1],
  land: [0.85, 0.1, 1],
  dash: [0.62, 0.12, 1],
  ready: [0.35, 0.2, 1],
  hover: [0.35, 0.2, 1],
  fire: [1.21, 0.045, 2],
  hit: [1.14, 0.05, 0],
  crit: [1.74, 0.07, 1],
  armor: [0.69, 0.07, 1],
  hot: [0.82, 0.3, 2],
  cool: [0.56, 0.3, 1],
  hurt: [1.2, 0.12, 2],
  break: [1.6, 0.1, 1],
  fall: [0.32, 0.5, 1],
  pickup: [0.38, 0.05, 0],
  open: [0.57, 0.2, 1],
  online: [0.64, 0.2, 1],
  deny: [0.65, 0.25, 1],
  target: [0.61, 0.25, 1],
  explode: [1.2, 0.07, 1],
  blast: [1.58, 0.12, 1],
  burst: [1.02, 0.06, 1],
  alarm: [0.6, 0.2, 2],
  screech: [0.48, 0.15, 1],
  snarl: [0.4, 0.15, 1],
  swing: [0.68, 0.12, 1],
  shock: [1.02, 0.15, 1],
  grind: [0.51, 0.2, 1],
  freeze: [0.77, 0.1, 1],
  suck: [0.64, 0.15, 1],
  latch: [0.91, 0.1, 1],
  warp: [0.64, 0.12, 1],
  block: [0.74, 0.08, 1],
  heal: [0.1, 0.25, 0],
  lift: [0.36, 0.2, 1],
  lightShot: [0.69, 0.06, 0],
  heavyShot: [0.49, 0.1, 0],
  lance: [1.277, 0.3, 2],
  zap: [0.86, 0.09, 0],
  droneLost: [0.8, 0.12, 1],
  hack: [0.656, 0.2, 1],
  door: [1.01, 0.4, 2],
  shift: [1.59, 0.5, 2],
  collapse: [2.92, 0.5, 2],
  death: [1.13, 1, 2],
  breach: [2.4, 2, 2],
  silence: [0.28, 2, 2],
}

/** These are about the scavenger or the whole world, so they are neither placed nor dimmed by distance. */
/** The very large things are as loud across a guardian's whole ground as beside it: they only fall away beyond. */
export const BIG: Partial<Record<Sound, true>> = { collapse: true, shift: true }
export const UNPLACED: Partial<Record<Sound, true>> = { death: true, breach: true, silence: true }
/** How many sounds may be going at once before one of a given rank is dropped. */
export const ROOM = [18, 28, 40]

/** Sounds of the scavenger's own feet: the left and the right are told apart a little. */
export const FEET: Partial<Record<Sound, true>> = { step: true, metal: true, splash: true }
/** Sounds that come in crowds, from a swarm of drones: each starts a hair late or early, and none stacks up. */
export const CROWD: Partial<Record<Sound, true>> = { lightShot: true, heavyShot: true, zap: true, heal: true }
/**
 * A shot that lands is heard landing a moment after the gun, never on top of it: the bolt takes that long to
 * get there, and two transients at once are only one.
 */
export const LATE: Partial<Record<Sound, number>> = { hit: 0.034, crit: 0.034, armor: 0.03 }
/** How much louder crowding makes a sound quieter: the more of one kind in the last half second, the less each. */
export const DENSITY: Partial<Record<Sound, number>> = {
  fire: 0.08,
  hit: 0.07,
  lightShot: 0.22,
  heavyShot: 0.16,
  zap: 0.18,
  burst: 0.18,
  explode: 0.16,
  heal: 0.15,
  droneLost: 0.1,
  splash: 0.05,
  pickup: 0.06,
}
/** What the world gives way to for a moment: the beds and the music dip by this much, hold, then return. */
export const DUCK: Partial<Record<Sound, [amount: number, hold: number, release: number]>> = {
  hurt: [0.5, 0.3, 0.5],
  blast: [0.35, 0.3, 0.6],
  shock: [0.3, 0.25, 0.6],
  explode: [0.18, 0.12, 0.4],
  crit: [0.12, 0.08, 0.3],
  lance: [0.22, 0.3, 0.5],
  alarm: [0.25, 0.4, 0.8],
  screech: [0.2, 0.3, 0.6],
  target: [0.15, 0.25, 0.6],
  collapse: [0.55, 0.9, 1.4],
  shift: [0.4, 0.8, 1.2],
  door: [0.2, 0.4, 0.8],
}
/** How much of each sound is sent to the room it is in: a gun rings in a hall, a footstep hardly does. */
export const SPACE: Partial<Record<Sound, number>> = {
  // The gun is dry near by, as it always was; feet and water are too, so that every step is not answered.
  fire: 0,
  step: 0,
  metal: 0,
  splash: 0,
  leap: 0.05,
  lance: 0.75,
  hit: 0.25,
  crit: 0.45,
  explode: 0.7,
  blast: 0.8,
  burst: 0.5,
  alarm: 0.7,
  screech: 0.7,
  snarl: 0.4,
  shock: 0.6,
  collapse: 0.9,
  shift: 0.8,
  door: 0.7,
  land: 0.08,
  heavyShot: 0.4,
  hurt: 0.15,
  grind: 0.5,
  armor: 0.5,
  target: 0.4,
}
