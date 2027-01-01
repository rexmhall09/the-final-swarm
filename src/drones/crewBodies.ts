import { BASE, type Ink, type P, SEAM, type Shell, TRIM } from './crewMesh'

// Each friendly drone's own body, and the guns and tools that move on it: crew.ts, crewMore.ts and crewElite.ts put
// them together. Every one is drawn to be known by its outline alone, from what it does: the part that does the job is
// the biggest thing on it. In metres, -Z ahead, +Y up. `BASE` is the drone's enamel and `TRIM` its coat; one panel on
// most of them is a salvaged one that never matched.

const DARK = SEAM
const SLATE = 0x4f5d66
const SLATE_DK = 0x37434b
const STEEL = 0x2b343a
const STEEL_LT = 0x6d7d83
const METAL = 0x3b474d
const BRIGHT = 0x93a0a3
const COPPER = 0xb5733c
const RUST = 0x8a5a3c
const OCHRE = 0xc8902f
const PALE = 0xa9a084
const RUBBER = 0x22272b
const MOSS = 0x5d7b3a
const RED = 0xb5382c
const FROST = 0xbfdce4

const { sin, cos, PI } = Math
const TAU = PI * 2
type Profile = [number, number, Ink?][]

// A closed drum: flat ends with a stepped rim. Along Y, or Z through `s.bore`.
const drumOf = (r: number, h: number, side: Ink, end: Ink = STEEL): Profile => [
  [0, -h / 2, end],
  [r * 0.72, -h / 2, DARK],
  [r * 0.74, -h / 2 + 0.004, end],
  [r * 0.93, -h / 2 + 0.004, side],
  [r, -h / 2 + 0.014, side],
  [r, h / 2 - 0.014, side],
  [r * 0.93, h / 2 - 0.004, end],
  [r * 0.74, h / 2 - 0.004, DARK],
  [r * 0.72, h / 2, end],
  [0, h / 2],
]
// A pressure tank with round ends and two straps.
const tankOf = (r: number, h: number, side: Ink, strap: Ink = STEEL): Profile => {
  const e = r * 0.62,
    at = (u: number) => -h / 2 + e + (h - 2 * e) * u
  return [
    [0, -h / 2, STEEL_LT],
    [r * 0.3, -h / 2 + 0.004, side],
    [r * 0.72, -h / 2 + e * 0.36, side],
    [r, at(0), side],
    [r, at(0.16), strap],
    [r * 1.06, at(0.16) + 0.002, strap],
    [r * 1.06, at(0.27), strap],
    [r, at(0.27) + 0.002, side],
    [r, at(0.73), strap],
    [r * 1.06, at(0.73) + 0.002, strap],
    [r * 1.06, at(0.84), strap],
    [r, at(0.84) + 0.002, side],
    [r, at(1), side],
    [r * 0.72, h / 2 - e * 0.36, side],
    [r * 0.3, h / 2 - 0.004, STEEL_LT],
    [0, h / 2],
  ]
}
// Wire wound in `n` turns between two cheeks.
const coilOf = (r: number, h: number, n: number, wire: Ink = COPPER, cheek: Ink = STEEL): Profile => {
  const line: Profile = [
    [0, -h / 2, cheek],
    [r * 1.18, -h / 2, cheek],
    [r * 1.18, -h / 2 + h * 0.08, cheek],
    [r * 0.86, -h / 2 + h * 0.08, wire],
  ]
  for (let i = 0; i < n; i++) {
    const y = -h / 2 + h * 0.08 + (h * 0.84 * i) / n,
      d = (h * 0.84) / n
    line.push([r, y + d * 0.28, wire], [r, y + d * 0.72, wire], [r * 0.86, y + d, i === n - 1 ? cheek : wire])
  }
  line.push([r * 1.18, h / 2 - h * 0.08, cheek], [r * 1.18, h / 2, cheek], [0, h / 2])
  return line
}
// A jet along Z: a rolled intake, a bulging case with its access panels, and a petalled nozzle.
const jetOf = (r: number, len: number, side: Ink = BASE, ring: Ink = TRIM): Profile => [
  [r * 0.2, -len * 0.42, DARK],
  [r * 0.72, -len * 0.4, DARK],
  [r * 0.78, -len * 0.47, STEEL],
  [r * 0.86, -len * 0.5, ring],
  [r * 0.96, -len * 0.47, ring],
  [r, -len * 0.33, DARK],
  [r, -len * 0.32, side],
  [r * 1.03, -len * 0.05, DARK],
  [r * 1.03, -len * 0.04, side],
  [r * 0.95, len * 0.2, STEEL],
  [r * 0.88, len * 0.22, METAL],
  [r * 0.68, len * 0.5, STEEL_LT],
  [r * 0.6, len * 0.5, DARK],
  [r * 0.56, len * 0.34, DARK],
  [0, len * 0.34],
]
function brake(s: Shell, x: number, y: number, z: number, r: number, len: number, bore: number) {
  s.bore(
    x,
    y,
    z,
    [
      [bore * 0.5, len * -0.3, DARK],
      [bore, len * -0.5, STEEL_LT],
      [r * 0.9, len * -0.5, STEEL_LT],
      [r, len * -0.38, METAL],
      [r, len * -0.2, DARK],
      [r * 0.8, len * -0.17, DARK],
      [r * 0.8, len * 0.02, DARK],
      [r, len * 0.05, METAL],
      [r, len * 0.3, METAL],
      [bore * 1.1, len * 0.5],
    ],
    12,
  )
}
/** A barrel along -Z from `z0` to `z1`: a jacket pierced along its sides, and a brake at the muzzle. */
function barrel(s: Shell, z0: number, z1: number, r: number, jacket: number, long = 0.62) {
  const len = z0 - z1
  s.bore(
    0,
    0,
    z1,
    [
      [r * 0.7, 0, DARK],
      [r, 0, METAL],
      [r, len, METAL],
    ],
    10,
  )
  s.bore(
    0,
    0,
    z0 - len * long,
    [
      [r, 0, METAL],
      [jacket * 0.9, 0.004, STEEL_LT],
      [jacket, 0.014, METAL],
      [jacket, len * long, METAL],
    ],
    12,
    (i, j) => (i === 2 && (j * 6) % 1 < 0.45 ? DARK : undefined),
  )
  for (const u of [0.02, 0.3, 0.6])
    s.bore(
      0,
      0,
      z0 - len * u * (long / 0.62),
      [
        [r, -0.007, STEEL_LT],
        [jacket * 1.14, -0.007, STEEL_LT],
        [jacket * 1.14, 0.007, STEEL_LT],
        [r, 0.007],
      ],
      12,
    )
  brake(s, 0, 0, z1 + 0.03, r * 1.9, 0.07, r * 0.9)
}
// A ring in the level, `r` to its middle, square in section with cut corners.
function hoop(s: Shell, r: number, w: number, h: number, ink: Ink | ((u: number) => Ink), sides = 28, y = 0) {
  const c = Math.min(w, h) * 0.28,
    a = r - w / 2,
    b = r + w / 2
  const of = (u: number) => (typeof ink === 'function' ? ink(u) : ink)
  s.at(0, y, 0, 0, 0, 0, () =>
    s.turn(
      [
        [a + c, -h / 2],
        [b - c, -h / 2],
        [b, -h / 2 + c],
        [b, h / 2 - c],
        [b - c, h / 2],
        [a + c, h / 2],
        [a, h / 2 - c],
        [a, -h / 2 + c],
        [a + c, -h / 2],
      ],
      sides,
      (_, u) => of(u),
    ),
  )
}
// A tall swept fin standing on (x, y, z), leaning out by `lean`, with its root faired in and a bare tip.
function tail(s: Shell, x: number, y: number, z: number, h: number, chord: number, lean: number, ink: Ink = TRIM) {
  s.at(x, y, z, 0, 0, lean, () => {
    const cut = (u: number): P[] => {
      const lead = -chord / 2 + chord * 0.75 * u,
        c = chord * (1 - 0.45 * u),
        w = 0.011 * (1 - 0.4 * u)
      return [
        [0, h * u, lead],
        [w, h * u, lead + c * 0.3],
        [w * 0.8, h * u, lead + c * 0.7],
        [0, h * u, lead + c],
        [-w * 0.8, h * u, lead + c * 0.7],
        [-w, h * u, lead + c * 0.3],
      ]
    }
    const bands: [number, number, Ink][] = [
      [0, 0.68, ink],
      [0.68, 0.74, DARK],
      [0.74, 1, STEEL_LT],
    ]
    for (const [u, v, c] of bands) {
      const a = cut(u),
        b = cut(v)
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6
        s.quad(a[j], a[i], b[i], b[j], (i === 2 || i === 3) && c === ink ? STEEL : c)
      }
      if (v === 1) for (let i = 1; i < 5; i++) s.tri(b[0], b[i + 1], b[i], c)
    }
    s.block(0, 0.002, 0, 0.035, 0.022, chord * 0.9, STEEL, 0.008)
  })
}
// A strut with a shoe under it.
function foot(s: Shell, x: number, y: number, z: number, down: number, out: number, w = 0.03) {
  s.tube([x, y, z], [x + out, y - down, z], w * 0.42, METAL, w * 0.34, 6)
  s.block(x + out, y - down, z, w, w * 0.6, w * 3, RUBBER, 0.006)
}

export const bodies = {
  // Gunner: a lean gunship, sharp in the nose, an intake on each shoulder and tall twin tails.
  gunner: (s: Shell) => {
    s.loft(
      [
        [-0.37, 0.03, -0.005, -0.045],
        [-0.31, 0.066, 0.03, -0.07],
        [-0.17, 0.108, 0.085, -0.1],
        [0, 0.125, 0.115, -0.1],
        [0.14, 0.114, 0.11, -0.078],
        [0.27, 0.07, 0.085, -0.02],
        [0.42, 0.036, 0.064, 0.012],
        [0.47, 0.034, 0.06, 0.016],
      ],
      {
        belt: 0.005,
        cuts: [-0.2, 0.07, 0.25],
        marks: [-0.31, 0.42],
        ink: (zone, z, k) =>
          z > 0.42 || zone === 'tail'
            ? STEEL
            : z < -0.31 || zone === 'nose'
              ? STEEL_LT
              : zone === 'deck' && z < 0.07 && z > -0.2
                ? TRIM
                : zone === 'shoulder' && k > 0 && z > 0.07 && z < 0.25
                  ? RUST
                  : undefined,
      },
    )
    s.both((k) => {
      s.block(k * 0.13, 0.06, 0.05, 0.075, 0.085, 0.2, [BASE, BASE, BASE, SLATE, STEEL, DARK], 0.014, 0, k * 0.07)
      s.block(k * 0.137, 0.062, -0.052, 0.055, 0.062, 0.02, DARK, 0.004)
      s.block(k * 0.167, 0.03, 0.07, 0.03, 0.05, 0.1, STEEL, 0.01)
      s.block(k * 0.111, -0.03, -0.12, 0.02, 0.055, 0.14, BASE, 0.006, 0, k * -0.16)
      tail(s, k * 0.034, 0.055, 0.39, 0.2, 0.14, -k * 0.5)
      foot(s, k * 0.05, -0.085, 0.02, 0.12, k * 0.05)
    })
    s.vent(0, 0.1, 0.16, 0.085, 0.1, 5, STEEL_LT, -0.16)
    s.bore(
      0,
      0.04,
      0.475,
      [
        [0, -0.012, DARK],
        [0.022, -0.012, DARK],
        [0.026, 0.02, STEEL_LT],
        [0.03, 0.02, STEEL_LT],
        [0.034, -0.02],
      ],
      10,
    )
    s.bore(
      0,
      -0.095,
      -0.1,
      [
        [0, -0.07, STEEL],
        [0.055, -0.06, METAL],
        [0.064, 0.03, METAL],
        [0.04, 0.07, METAL],
        [0, 0.07],
      ],
      12,
    )
    // the ammunition box on its left cheek
    s.block(-0.115, -0.085, 0.02, 0.07, 0.09, 0.15, SLATE_DK, 0.014)
    s.block(-0.115, -0.085, 0.02, 0.076, 0.02, 0.156, OCHRE, 0.005)
  },
  gunLight: (s: Shell) => {
    s.block(0, 0, -0.04, 0.085, 0.09, 0.22, STEEL, 0.016)
    s.block(0, 0.05, -0.02, 0.035, 0.022, 0.15, STEEL_LT, 0.007)
    s.block(0, -0.052, -0.09, 0.04, 0.03, 0.09, METAL, 0.01)
    barrel(s, -0.14, -0.62, 0.022, 0.04, 0.6)
  },
  // Heavy gunner: a broad armoured back with its drum sunk into it, ducts shut in armoured cowls, and short thick feet.
  heavy: (s: Shell) => {
    s.loft(
      [
        [-0.31, 0.13, 0.03, -0.05],
        [-0.26, 0.2, 0.07, -0.09],
        [-0.1, 0.27, 0.125, -0.115],
        [0.12, 0.28, 0.135, -0.115],
        [0.32, 0.22, 0.11, -0.08],
        [0.4, 0.16, 0.08, -0.04],
      ],
      {
        belt: 0.02,
        shoulder: [0.32, 0.6],
        bilge: [0.4, 0.6],
        cuts: [-0.18, 0.02, 0.3],
        ink: (zone, z, k) =>
          zone === 'shoulder' && z < 0.3 && z > 0.02
            ? k > 0
              ? TRIM
              : RUST
            : zone === 'nose'
              ? STEEL
              : zone === 'tail'
                ? SLATE_DK
                : undefined,
      },
    )
    s.loft(
      [
        [-0.22, 0.13, 0.11, 0.05],
        [-0.13, 0.17, 0.17, 0.05],
        [0.02, 0.17, 0.18, 0.05],
        [0.05, 0.16, 0.16, 0.05],
      ],
      { belt: 0.07, shoulder: [0.25, 0.4], cuts: [-0.05], ink: () => BASE },
    )
    s.both((k) => {
      s.at(k * 0.24, 0.045, -0.13, 0, -k * 0.34, -k * 0.42, () =>
        s.plate(
          [
            [-0.07, -0.13],
            [0.07, -0.13],
            [0.075, 0.13],
            [-0.075, 0.13],
          ],
          0.034,
          BASE,
          SLATE,
        ),
      )
      // a stub wing, and an eight-sided armoured cowl round each duct
      s.block(k * 0.33, 0.0, 0.08, 0.16, 0.09, 0.24, BASE, 0.022)
      s.at(k * 0.53, 0.0, 0.08, 0, PI / 8, 0, () =>
        hoop(
          s,
          0.207,
          0.034,
          0.12,
          (u) => ((u * 8 + (k > 0 ? 0 : 4)) % 8 < 1 ? RUST : (u * 8) % 2 < 1 ? TRIM : BASE),
          8,
        ),
      )
      s.vent(k * 0.08, 0.108, 0.34, 0.11, 0.06, 4, STEEL_LT, 0.45)
      s.block(k * 0.09, 0.02, 0.4, 0.075, 0.05, 0.03, DARK, 0.006)
      for (const z of [-0.12, 0.22]) {
        s.block(k * 0.2, -0.13, z, 0.07, 0.1, 0.08, METAL, 0.014, 0, 0, k * 0.35)
        s.block(k * 0.225, -0.2, z, 0.1, 0.04, 0.14, RUBBER, 0.012)
      }
    })
    s.block(0, -0.12, 0.02, 0.24, 0.07, 0.36, METAL, 0.018)
    // the chute that feeds the cannon, down its right side
    const chute: P[] = [
      [0.13, 0.2, 0.18],
      [0.21, 0.17, 0.1],
      [0.27, 0.05, 0.02],
      [0.23, -0.09, -0.02],
      [0.12, -0.16, -0.03],
    ]
    for (let i = 0; i + 1 < chute.length; i++) s.tube(chute[i], chute[i + 1], 0.034, i % 2 ? OCHRE : SLATE_DK, 0.034, 6)
  },
  drum: (s: Shell) => {
    s.at(0, 0, 0, 0, 0, PI / 2, () => {
      s.turn(
        [
          [0, -0.15, STEEL],
          [0.05, -0.15, STEEL_LT],
          [0.06, -0.135, STEEL],
          [0.105, -0.135, SLATE_DK],
          [0.115, -0.12, SLATE_DK],
          [0.115, -0.02, OCHRE],
          [0.115, 0.02, SLATE_DK],
          [0.115, 0.12, SLATE_DK],
          [0.105, 0.135, STEEL],
          [0.06, 0.135, STEEL_LT],
          [0.05, 0.15, STEEL],
          [0, 0.15],
        ],
        18,
      )
      s.round(6, 0, () => s.block(0.115, 0, 0, 0.018, 0.22, 0.022, METAL, 0.004))
    })
  },
  gunHeavy: (s: Shell) => {
    s.block(0, 0, 0.04, 0.2, 0.17, 0.3, SLATE_DK, 0.034)
    s.block(0, 0.02, 0.02, 0.21, 0.05, 0.2, TRIM, 0.012)
    s.block(0, 0, -0.14, 0.17, 0.15, 0.08, METAL, 0.03)
    s.bore(
      0,
      0,
      -0.18,
      [
        [0.062, -0.5, METAL],
        [0.066, -0.5, METAL],
        [0.066, -0.22, METAL],
        [0.074, -0.21, STEEL_LT],
        [0.082, -0.2, METAL],
        [0.094, 0.02, METAL],
      ],
      14,
      (i, j) => (i === 4 && (j * 5) % 1 < 0.4 ? DARK : undefined),
    )
    brake(s, 0, 0, -0.7, 0.104, 0.17, 0.062)
  },
  // Rapid gunner: a nose-heavy wedge on four swept booms.
  rapid: (s: Shell) => {
    s.loft(
      [
        [-0.36, 0.02, -0.02, -0.04],
        [-0.27, 0.07, 0.02, -0.055],
        [-0.12, 0.105, 0.062, -0.066],
        [0.04, 0.1, 0.07, -0.06],
        [0.19, 0.06, 0.052, -0.035],
        [0.3, 0.032, 0.036, -0.012],
      ],
      {
        belt: -0.01,
        shoulder: [0.45, 0.8],
        cuts: [-0.2, 0.0, 0.17],
        ink: (zone, z, k) =>
          z < -0.2
            ? zone === 'seam'
              ? undefined
              : TRIM
            : zone === 'shoulder' && k < 0 && z < 0
              ? RUST
              : zone === 'tail'
                ? STEEL
                : undefined,
      },
    )
    s.both((k) => {
      s.tube([k * 0.06, 0.02, -0.09], [k * 0.33, 0.03, -0.19], 0.022, SLATE, 0.018, 6)
      s.tube([k * 0.06, 0.02, 0.06], [k * 0.33, 0.03, 0.27], 0.022, SLATE, 0.018, 6)
      s.block(k * 0.2, 0.0, -0.13, 0.05, 0.055, 0.045, STEEL_LT, 0.01, 0, k * -0.35)
      // the ammunition drum behind each gun
      s.bore(k * 0.155, -0.075, 0.07, drumOf(0.055, 0.13, SLATE_DK), 12)
      s.bore(
        k * 0.155,
        -0.075,
        0.07,
        [
          [0.0565, -0.02, OCHRE],
          [0.058, -0.018, OCHRE],
          [0.058, 0.018, OCHRE],
          [0.0565, 0.02],
        ],
        12,
      )
      s.block(k * 0.12, -0.05, -0.06, 0.1, 0.03, 0.07, METAL, 0.008)
    })
    s.vent(0, 0.071, -0.06, 0.09, 0.08, 4, STEEL_LT, -0.05)
    s.block(0, 0.075, 0.09, 0.075, 0.03, 0.12, SLATE_DK, 0.01, 0.1)
  },
  gunSpin: (s: Shell) => {
    s.bore(
      0,
      0,
      0,
      [
        [0, -0.42, DARK],
        [0.012, -0.42, STEEL],
        [0.012, 0, STEEL],
      ],
      6,
    )
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6
      s.bore(
        cos(a) * 0.031,
        sin(a) * 0.031,
        0,
        [
          [0, -0.43, DARK],
          [0.008, -0.44, DARK],
          [0.012, -0.44, BRIGHT],
          [0.012, 0, METAL],
        ],
        6,
      )
    }
    for (const [z, r] of [
      [-0.38, 0.046],
      [-0.22, 0.046],
      [-0.03, 0.054],
    ])
      s.bore(
        0,
        0,
        z,
        [
          [0, -0.012, STEEL],
          [r, -0.012, STEEL_LT],
          [r, 0.012, STEEL],
          [0, 0.012],
        ],
        12,
      )
  },
  // Healer: a flying ambulance: one long tank lying in an open cradle under a spine, with a rotor over each end.
  healer: (s: Shell) => {
    s.loft(
      [
        [-0.42, 0.03, 0.14, 0.09],
        [-0.36, 0.06, 0.165, 0.085],
        [-0.1, 0.075, 0.18, 0.1],
        [0.12, 0.075, 0.18, 0.1],
        [0.37, 0.06, 0.165, 0.09],
        [0.43, 0.03, 0.145, 0.1],
      ],
      {
        belt: 0.13,
        shoulder: [0.4, 0.6],
        cuts: [-0.24, 0.24],
        ink: (zone, z, k) =>
          zone === 'side' && k > 0 && z > 0.24
            ? RUST
            : zone === 'deck' && (z < -0.24 || z > 0.24)
              ? TRIM
              : zone === 'keel' || zone === 'low'
                ? SLATE
                : undefined,
      },
    )
    // the nose, low and blunt, with the sprayer under it
    s.loft(
      [
        [-0.44, 0.045, 0.055, -0.06],
        [-0.4, 0.085, 0.085, -0.09],
        [-0.3, 0.115, 0.105, -0.11],
        [-0.26, 0.115, 0.105, -0.11],
      ],
      {
        belt: -0.01,
        shoulder: [0.4, 0.6],
        ink: (zone, z) => (zone === 'tail' ? STEEL : z < -0.42 ? STEEL : undefined),
      },
    )
    s.loft(
      [
        [0.2, 0.1, 0.095, -0.1],
        [0.27, 0.1, 0.095, -0.1],
        [0.36, 0.06, 0.07, -0.05],
      ],
      {
        belt: 0,
        shoulder: [0.4, 0.6],
        ink: (zone) => (zone === 'nose' ? STEEL : zone === 'tail' ? SLATE_DK : undefined),
      },
    )
    for (const z of [-0.3, 0.33]) {
      s.turn([[0, 0, STEEL]], 6)
      s.at(0, 0.23, z, 0, 0, 0, () =>
        s.turn(
          [
            [0.055, -0.07, SLATE],
            [0.042, 0, METAL],
            [0.034, 0.05, METAL],
            [0, 0.05],
          ],
          12,
        ),
      )
    }
    // the cradle's ribs
    for (const z of [-0.12, 0.03, 0.17])
      s.bore(
        0,
        -0.01,
        z,
        [
          [0.108, -0.013, STEEL],
          [0.124, -0.013, PALE],
          [0.124, 0.013, STEEL],
          [0.108, 0.013, STEEL],
          [0.108, -0.013],
        ],
        16,
      )
    s.both((k) => {
      s.block(k * 0.118, -0.02, -0.03, 0.022, 0.05, 0.46, METAL, 0.008)
      // the smaller flask on its flank
      if (k > 0) s.block(0.17, -0.03, 0.07, 0.03, 0.05, 0.1, METAL, 0.01)
      foot(s, k * 0.09, -0.09, -0.16, 0.12, k * 0.05)
      foot(s, k * 0.09, -0.09, 0.2, 0.12, k * 0.05)
    })
    s.tube([0, -0.09, -0.3], [0, -0.15, -0.4], 0.018, STEEL, 0.018)
    s.tube([0, -0.15, -0.4], [0, -0.165, -0.55], 0.018, STEEL_LT, 0.014)
    s.bore(
      0,
      -0.165,
      -0.56,
      [
        [0, -0.022, DARK],
        [0.05, -0.03, DARK],
        [0.056, -0.028, TRIM],
        [0.03, 0.03, STEEL],
        [0, 0.03],
      ],
      12,
    )
  },
  // Fixer: a low crab of a shell on two ducts, with a tool rack round its rim.
  fixer: (s: Shell) => {
    s.turn(
      [
        [0, -0.11, STEEL],
        [0.12, -0.11, SLATE_DK],
        [0.19, -0.075, SLATE],
        [0.225, -0.02, DARK],
        [0.228, -0.008, BASE],
        [0.215, 0.04, BASE],
        [0.165, 0.085, DARK],
        [0.158, 0.09, TRIM],
        [0.12, 0.105, STEEL],
        [0, 0.105],
      ],
      12,
      (i, j) => (i === 5 && (j * 12) % 12 < 1 ? RUST : undefined),
    )
    s.loft(
      [
        [-0.27, 0.07, 0.03, -0.05],
        [-0.23, 0.11, 0.055, -0.07],
        [-0.12, 0.13, 0.075, -0.08],
      ],
      { belt: -0.01, ink: (zone, z) => (zone === 'nose' ? STEEL : z < -0.25 ? STEEL_LT : undefined) },
    )
    s.at(0, 0.11, 0.06, 0, 0, 0, () =>
      s.turn(
        [
          [0.12, -0.02, STEEL],
          [0.12, 0.012, STEEL_LT],
          [0.1, 0.02, DARK],
          [0, 0.02],
        ],
        14,
      ),
    )
    s.round(3, 0.4, () => s.tube([0.105, 0.12, 0], [0.02, 0.215, 0], 0.01, STEEL_LT))
    s.both((k) => {
      s.block(k * 0.19, -0.02, 0.02, 0.09, 0.07, 0.13, METAL, 0.016)
      for (const z of [-0.12, 0.13]) s.bore(k * 0.13, -0.085, z, drumOf(0.04, 0.07, METAL), 10)
      // spanners and a reel of wire clipped to its back
      s.block(k * 0.13, 0.055, 0.16, 0.03, 0.03, 0.13, k > 0 ? OCHRE : COPPER, 0.008, 0.35, k * 0.6)
    })
  },
  toolArm: (s: Shell) => {
    s.block(0, -0.09, 0, 0.032, 0.18, 0.044, BASE, 0.01)
    s.block(0, -0.09, 0.027, 0.014, 0.13, 0.014, STEEL_LT, 0.004)
    s.at(0, 0, 0, 0, 0, PI / 2, () => s.turn(drumOf(0.036, 0.06, METAL, STEEL_LT), 10))
  },
  // Shield: a tall hoop that stands facing ahead, the emitter, with a pressure vessel held in the middle of it.
  shieldHoop: (s: Shell) => {
    s.at(0, 0, 0, PI / 2, 0, 0, () => {
      hoop(s, 0.4, 0.05, 0.075, (u) => ((u * 6) % 1 < 0.16 ? STEEL : (u * 6) % 1 > 0.78 ? SLATE : TRIM), 36)
      s.round(6, 0.26, () => s.block(0.405, 0, 0, 0.09, 0.12, 0.075, BASE, 0.018))
      s.round(6, 0.26, () => s.block(0.352, 0, 0, 0.02, 0.05, 0.05, DARK, 0.004))
    })
  },
  shieldCore: (s: Shell) => {
    s.bore(
      0,
      0,
      0,
      [
        [0, -0.15, STEEL],
        [0.05, -0.15, STEEL_LT],
        [0.065, -0.135, BASE],
        [0.12, -0.085, BASE],
        [0.135, -0.035, DARK],
        [0.13, -0.028, DARK],
        [0.13, 0.028, DARK],
        [0.135, 0.035, BASE],
        [0.115, 0.1, BASE],
        [0.06, 0.14, STEEL],
        [0, 0.14],
      ],
      14,
      (i, j) => (i === 8 && j < 0.14 ? RUST : undefined),
    )
    for (let i = 0; i < 3; i++) {
      const a = PI / 2 + (i * TAU) / 3
      s.tube([cos(a) * 0.11, sin(a) * 0.11, 0], [cos(a) * 0.37, sin(a) * 0.37, 0], 0.026, SLATE, 0.018, 6)
    }
    s.both((k) => s.block(k * 0.42, 0, 0, 0.16, 0.06, 0.09, METAL, 0.018))
  },
  // Barrier: a low flying bulldozer, its hull all shoulders behind the plates it pushes ahead.
  barrier: (s: Shell) => {
    s.loft(
      [
        [-0.1, 0.19, 0.08, -0.1],
        [0.02, 0.21, 0.11, -0.11],
        [0.18, 0.18, 0.1, -0.09],
        [0.33, 0.1, 0.06, -0.04],
      ],
      {
        belt: 0,
        shoulder: [0.35, 0.6],
        cuts: [0.0, 0.2],
        ink: (zone, z, k) =>
          zone === 'deck' && z < 0.2
            ? TRIM
            : zone === 'shoulder' && k < 0 && z > 0 && z < 0.2
              ? RUST
              : zone === 'tail'
                ? STEEL
                : undefined,
      },
    )
    // the middle of the wall: one thick slab with cut corners, a slit to see through and a bent, scarred foot
    s.at(0, -0.05, -0.27, -PI / 2, 0, 0, () =>
      s.plate(
        [
          [-0.2, -0.3],
          [-0.13, -0.36],
          [0.13, -0.36],
          [0.2, -0.3],
          [0.2, 0.27],
          [0.14, 0.33],
          [-0.14, 0.33],
          [-0.2, 0.27],
        ],
        0.055,
        BASE,
        SLATE,
      ),
    )
    s.block(0, 0.07, -0.302, 0.27, 0.06, 0.02, DARK, 0.006)
    s.block(0, 0.21, -0.305, 0.24, 0.07, 0.026, TRIM, 0.01)
    s.block(0.02, -0.13, -0.306, 0.25, 0.2, 0.026, RUST, 0.01, 0, 0, 0.05)
    s.block(0, -0.33, -0.29, 0.29, 0.06, 0.05, STEEL_LT, 0.014)
    s.both((k) => {
      s.tube([k * 0.12, 0.04, -0.05], [k * 0.14, 0.13, -0.24], 0.024, STEEL_LT)
      s.tube([k * 0.12, -0.05, -0.05], [k * 0.14, -0.2, -0.24], 0.024, STEEL_LT)
      s.bore(k * 0.12, 0.0, -0.13, drumOf(0.05, 0.14, METAL), 10)
      s.vent(k * 0.07, 0.092, 0.24, 0.06, 0.09, 4, STEEL_LT, 0.32)
    })
  },
  barrierWing: (s: Shell) => {
    // one leaf of the wall, hinged down its inner edge and running out along +X: thick, tapering, its far corners cut
    s.at(0, 0, 0, -PI / 2, 0, 0, () =>
      s.plate(
        [
          [0.0, -0.31],
          [0.24, -0.27],
          [0.36, -0.15],
          [0.36, 0.13],
          [0.25, 0.24],
          [0.0, 0.29],
        ],
        0.05,
        BASE,
        SLATE,
      ),
    )
    // armour laid over it in two laps, and hazard bars along its outer edge
    s.at(0, 0, -0.034, -PI / 2, 0, 0, () =>
      s.plate(
        [
          [0.04, -0.27],
          [0.2, -0.235],
          [0.29, -0.14],
          [0.29, -0.03],
          [0.04, -0.03],
        ],
        0.022,
        TRIM,
      ),
    )
    s.at(0, 0, -0.034, -PI / 2, 0, 0, () =>
      s.plate(
        [
          [0.04, 0.03],
          [0.29, 0.03],
          [0.29, 0.11],
          [0.22, 0.19],
          [0.04, 0.235],
        ],
        0.022,
        TRIM,
      ),
    )
    for (let i = 0; i < 4; i++)
      s.block(0.33, 0.11 - i * 0.07, -0.03, 0.05, 0.034, 0.016, i % 2 ? DARK : OCHRE, 0.004, 0, 0, 0.5)
    for (const y of [-0.18, 0.18]) s.block(0.16, y, 0.034, 0.28, 0.04, 0.03, STEEL_LT, 0.008, 0, 0, y * -0.4)
    s.block(0.2, 0, 0.034, 0.05, 0.34, 0.026, STEEL, 0.008)
    s.at(0, 0, 0.01, 0, 0, 0, () => s.turn(drumOf(0.036, 0.48, METAL, STEEL_LT), 10))
  },
  // Salvage: a flying truck: a small cab, and an open bed with ribbed sides behind it.
  salvage: (s: Shell) => {
    s.loft(
      [
        [-0.27, 0.09, 0.02, -0.07],
        [-0.24, 0.12, 0.05, -0.09],
        [-0.12, 0.13, 0.12, -0.1],
        [0.02, 0.13, 0.12, -0.1],
        [0.05, 0.12, 0.09, -0.09],
      ],
      {
        belt: -0.01,
        shoulder: [0.3, 0.5],
        cuts: [-0.09],
        ink: (zone, z) =>
          zone === 'nose' ? STEEL : zone === 'deck' && z < -0.12 ? DARK : zone === 'shoulder' ? TRIM : undefined,
      },
    )
    s.block(0, -0.06, 0.18, 0.26, 0.05, 0.4, SLATE_DK, 0.012)
    s.block(0, 0.09, 0.06, 0.34, 0.2, 0.03, SLATE, 0.008)
    s.block(0, 0.06, 0.39, 0.34, 0.14, 0.03, [SLATE, SLATE, STEEL_LT, STEEL, TRIM, SLATE_DK], 0.008, -0.18)
    s.both((k) => {
      s.block(k * 0.17, 0.05, 0.225, 0.028, 0.17, 0.34, k > 0 ? BASE : RUST, 0.008)
      s.block(k * 0.17, 0.142, 0.225, 0.04, 0.025, 0.36, OCHRE, 0.007)
      for (const z of [0.1, 0.19, 0.28, 0.36]) s.block(k * 0.188, 0.045, z, 0.018, 0.15, 0.022, STEEL_LT, 0.005)
      s.tube([k * 0.12, 0.02, -0.12], [k * 0.4, 0.07, -0.26], 0.024, METAL, 0.018, 6)
      s.tube([k * 0.14, 0.0, 0.3], [k * 0.4, 0.07, 0.36], 0.024, METAL, 0.018, 6)
      s.block(k * 0.12, -0.05, -0.2, 0.06, 0.08, 0.08, METAL, 0.014)
    })
    s.block(0, -0.06, 0.1, 0.34, 0.03, 0.05, STEEL, 0.008)
  },
  // Retriever: the Salvage truck grown into a hauler: a tall cab, a deep skip behind it on a heavy frame, and the post
  // its crane turns on between the two.
  retriever: (s: Shell) => {
    s.loft(
      [
        [-0.47, 0.13, 0.0, -0.1],
        [-0.43, 0.17, 0.05, -0.13],
        [-0.3, 0.185, 0.19, -0.14],
        [-0.12, 0.185, 0.2, -0.14],
        [-0.08, 0.17, 0.16, -0.12],
      ],
      {
        belt: -0.01,
        shoulder: [0.28, 0.45],
        cuts: [-0.25],
        ink: (zone, z) =>
          zone === 'nose' ? STEEL : zone === 'deck' && z < -0.3 ? DARK : zone === 'shoulder' ? TRIM : undefined,
      },
    )
    // The bumper, the frame under it all, and the skip: sides that lean out, a tailgate, a rim in hazard ochre.
    s.block(0, -0.11, -0.47, 0.36, 0.06, 0.05, OCHRE, 0.012)
    s.both((k) => s.block(k * 0.12, -0.14, 0.12, 0.06, 0.07, 0.9, SLATE_DK, 0.014))
    s.block(0, -0.09, 0.25, 0.42, 0.05, 0.56, SLATE_DK, 0.012)
    s.block(0, 0.06, -0.03, 0.46, 0.28, 0.035, SLATE, 0.008)
    s.block(0, 0.05, 0.54, 0.46, 0.25, 0.035, [SLATE, SLATE, STEEL_LT, STEEL, TRIM, SLATE_DK], 0.008, -0.16)
    s.both((k) => {
      s.block(k * 0.235, 0.05, 0.25, 0.034, 0.27, 0.56, k > 0 ? TRIM : RUST, 0.01, 0, 0, k * -0.12)
      s.block(k * 0.253, 0.19, 0.25, 0.05, 0.032, 0.6, OCHRE, 0.009)
      for (const z of [0.03, 0.18, 0.33, 0.48])
        s.block(k * 0.258, 0.045, z, 0.024, 0.25, 0.034, STEEL_LT, 0.006, 0, 0, k * -0.12)
      // The arms its four ducts hang on.
      s.tube([k * 0.14, -0.02, -0.18], [k * 0.38, 0.06, -0.24], 0.036, METAL, 0.028, 6)
      s.tube([k * 0.2, -0.04, 0.38], [k * 0.38, 0.06, 0.42], 0.036, METAL, 0.028, 6)
    })
    s.at(0, 0.2, -0.05, 0, 0, 0, () => s.turn(drumOf(0.075, 0.07, METAL, STEEL_LT), 12))
  },
  // Its crane, from the post forward: an arm up, a jib out over the cab, and the ram that lifts it.
  crane: (s: Shell) => {
    s.tube([0, 0, 0], [0, 0.3, 0.08], 0.042, TRIM, 0.036, 6)
    s.block(0, 0.3, 0.08, 0.1, 0.09, 0.1, METAL, 0.016)
    s.block(0, 0.325, -0.24, 0.06, 0.075, 0.64, TRIM, 0.012, 0.06)
    for (const z of [-0.1, -0.26, -0.42]) s.block(0, 0.328, z, 0.066, 0.034, 0.05, DARK, 0.006, 0.06)
    s.tube([0, 0.08, 0], [0, 0.3, -0.16], 0.02, BRIGHT, 0.02, 6)
    s.block(0, 0.34, -0.56, 0.08, 0.07, 0.07, OCHRE, 0.014)
  },
  hook: (s: Shell) => {
    const line: P[] = [
      [0, 0, 0],
      [0.05, 0, -0.05],
      [0.055, 0, -0.12],
      [0.02, 0, -0.18],
      [-0.02, 0, -0.19],
    ]
    const w = [0.026, 0.024, 0.02, 0.014, 0.004]
    for (let i = 0; i < 4; i++) s.tube(line[i], line[i + 1], w[i], i ? STEEL_LT : METAL, w[i + 1], 6)
  },
  // Seeker: a small round hull that is mostly the big dish on its back.
  seeker: (s: Shell) => {
    s.loft(
      [
        [-0.2, 0.06, 0.045, -0.06],
        [-0.16, 0.1, 0.08, -0.09],
        [0, 0.125, 0.1, -0.1],
        [0.14, 0.1, 0.085, -0.07],
        [0.28, 0.04, 0.05, -0.01],
      ],
      {
        belt: 0,
        smooth: 2,
        steps: 2,
        shoulder: [0.6, 0.7],
        bilge: [0.6, 0.7],
        cuts: [-0.09, 0.13],
        ink: (zone, z, k) =>
          zone === 'nose'
            ? STEEL
            : z < -0.09 && zone !== 'seam'
              ? TRIM
              : zone === 'side' && k > 0 && z < 0.13
                ? RUST
                : undefined,
      },
    )
    s.at(0, 0.13, 0.07, 0, 0, 0, () =>
      s.turn(
        [
          [0.07, -0.05, SLATE],
          [0.06, 0, STEEL],
          [0.045, 0.03, METAL],
          [0.03, 0.1, METAL],
          [0, 0.1],
        ],
        12,
      ),
    )
    s.both((k) => {
      s.block(k * 0.12, 0, 0.08, 0.05, 0.06, 0.1, METAL, 0.012)
      foot(s, k * 0.05, -0.08, 0.02, 0.12, k * 0.05)
    })
  },
  dish: (s: Shell) => {
    // facing -Z
    s.bore(
      0,
      0,
      0,
      [
        [0.04, 0.0, SLATE],
        [0.12, -0.022, BASE],
        [0.2, -0.062, BASE],
        [0.262, -0.112, TRIM],
        [0.27, -0.12, TRIM],
        [0.27, -0.106, STEEL],
        [0.205, -0.045, METAL],
        [0.12, 0.005, METAL],
        [0.05, 0.03, METAL],
        [0.045, 0.08, STEEL],
        [0, 0.08],
      ]
        .map(([r, z, c]) => [r, z, c] as [number, number, Ink])
        .reverse()
        .map(([r, z], i, all) => [r, z, all[i + 1]?.[2]]) as Profile,
      20,
    )
    for (let i = 0; i < 3; i++) {
      const a = PI / 2 + (i * TAU) / 3
      s.tube([cos(a) * 0.2, sin(a) * 0.2, -0.065], [cos(a) * 0.015, sin(a) * 0.015, -0.22], 0.008, STEEL_LT, 0.008, 6)
    }
    s.bore(0, 0, -0.22, drumOf(0.032, 0.05, METAL, DARK), 10)
    s.round(1, 0, () => s.block(0, -0.0, 0.06, 0.1, 0.07, 0.06, METAL, 0.014))
  },
  // EMP: a tall stack of insulators on a heavy foot, crowned with a bare metal ring.
  emp: (s: Shell) => {
    s.turn(
      [
        [0, -0.3, STEEL],
        [0.09, -0.3, SLATE_DK],
        [0.17, -0.24, SLATE],
        [0.2, -0.17, DARK],
        [0.202, -0.16, TRIM],
        [0.2, -0.12, BASE],
        [0.14, -0.08, STEEL],
        [0.1, -0.075, STEEL],
      ],
      12,
      (i, j) => (i === 5 && j > 0.5 && j < 0.6 ? RUST : undefined),
    )
    const stack: Profile = []
    for (let i = 0; i < 4; i++)
      stack.push(
        [0.05, -0.075 + i * 0.06, PALE],
        [0.105 - i * 0.008, -0.06 + i * 0.06, PALE],
        [0.1 - i * 0.008, -0.048 + i * 0.06, PALE],
        [0.05, -0.035 + i * 0.06, STEEL],
      )
    s.turn([...stack, [0.05, 0.17, METAL], [0, 0.17]], 14)
    s.round(3, PI / 6, () => {
      s.block(0.24, -0.15, 0, 0.2, 0.045, 0.07, METAL, 0.014)
      s.bore(0.13, 0.02, 0, coilOf(0.03, 0.001, 1), 6)
      s.at(0.155, 0.0, 0, 0, 0, 0, () => s.turn(coilOf(0.034, 0.17, 6), 10))
    })
  },
  empCrown: (s: Shell) => {
    hoop(s, 0.21, 0.075, 0.085, (u) => ((u * 4) % 1 < 0.12 ? COPPER : BRIGHT), 24)
    s.turn(
      [
        [0, -0.05, METAL],
        [0.07, -0.05, METAL],
        [0.07, 0.05, STEEL_LT],
        [0, 0.05],
      ],
      12,
    )
    s.round(4, 0, () => s.block(0.12, 0, 0, 0.16, 0.03, 0.04, METAL, 0.008))
  },
  // Slow field: a small carrier from which a great lattice ring hangs, turning.
  slow: (s: Shell) => {
    s.loft(
      [
        [-0.23, 0.06, 0.24, 0.16],
        [-0.18, 0.1, 0.28, 0.13],
        [0, 0.13, 0.31, 0.12],
        [0.16, 0.1, 0.28, 0.14],
        [0.25, 0.05, 0.25, 0.17],
      ],
      {
        belt: 0.21,
        shoulder: [0.4, 0.6],
        cuts: [-0.1, 0.1],
        ink: (zone, z, k) =>
          zone === 'nose'
            ? STEEL
            : zone === 'deck' && z > -0.1 && z < 0.1
              ? TRIM
              : zone === 'side' && k < 0 && z > 0.1
                ? RUST
                : undefined,
      },
    )
    s.turn(
      [
        [0, 0.02, STEEL],
        [0.05, 0.02, STEEL],
        [0.075, 0.06, METAL],
        [0.06, 0.13, METAL],
      ],
      12,
    )
    s.both((k) => s.block(k * 0.16, 0.21, 0.02, 0.1, 0.05, 0.1, METAL, 0.012))
  },
  lattice: (s: Shell) => {
    hoop(s, 0.5, 0.035, 0.05, (u) => ((u * 8) % 1 < 0.5 ? TRIM : BASE), 32)
    hoop(s, 0.36, 0.025, 0.04, SLATE, 28)
    s.round(16, 0, (i) =>
      s.at(0, 0, 0, 0, 0, 0, () =>
        s.tube(
          [0.37, 0, 0],
          [0.49 * cos((i % 2 ? 1 : -1) * 0.196), 0, 0.49 * sin((i % 2 ? 1 : -1) * 0.196)],
          0.01,
          STEEL_LT,
          0.01,
          5,
        ),
      ),
    )
    s.round(4, 0, () => {
      s.block(0.5, 0, 0, 0.075, 0.085, 0.11, METAL, 0.016)
      s.tube([0.355, 0.01, 0], [0.06, 0.09, 0], 0.011, STEEL, 0.011, 5)
    })
    s.at(0, 0.09, 0, 0, 0, 0, () => s.turn(drumOf(0.07, 0.06, METAL, STEEL_LT), 12))
  },
  // Harpoon: a crossbow: a slim stock with two swept limbs at its head.
  harpoon: (s: Shell) => {
    s.loft(
      [
        [-0.42, 0.035, 0.05, -0.035],
        [-0.36, 0.06, 0.06, -0.06],
        [-0.1, 0.07, 0.07, -0.075],
        [0.12, 0.1, 0.08, -0.08],
        [0.3, 0.08, 0.075, -0.05],
        [0.42, 0.035, 0.05, -0.01],
      ],
      {
        belt: 0,
        shoulder: [0.35, 0.6],
        cuts: [-0.2, 0.06, 0.28],
        ink: (zone, z, k) =>
          zone === 'nose' || zone === 'tail'
            ? STEEL
            : zone === 'side' && k > 0 && z > 0.06 && z < 0.28
              ? RUST
              : zone === 'shoulder' && z < -0.2
                ? TRIM
                : undefined,
      },
    )
    s.block(0, 0.085, -0.06, 0.05, 0.03, 0.72, METAL, 0.008)
    s.both((k) => {
      s.block(k * 0.05, 0.045, -0.34, 0.07, 0.07, 0.1, STEEL, 0.016)
      // the limb: three lengths, each thinner and swept further back
      s.tube([k * 0.07, 0.05, -0.36], [k * 0.24, 0.065, -0.4], 0.05, TRIM, 0.044, 6)
      s.tube([k * 0.24, 0.065, -0.4], [k * 0.4, 0.075, -0.33], 0.042, BASE, 0.032, 6)
      s.tube([k * 0.4, 0.075, -0.33], [k * 0.5, 0.08, -0.2], 0.03, STEEL_LT, 0.018, 6)
      s.bore(k * 0.5, 0.08, -0.2, drumOf(0.022, 0.03, METAL, STEEL_LT), 8)
      s.block(k * 0.24, 0.065, -0.4, 0.045, 0.075, 0.055, METAL, 0.01, 0, -k * 0.1)
      s.block(k * 0.12, 0, 0.2, 0.07, 0.06, 0.12, METAL, 0.014)
      foot(s, k * 0.06, -0.06, 0.02, 0.13, k * 0.05)
    })
  },
  lance: (s: Shell) => {
    s.bore(
      0,
      0,
      0,
      [
        [0, -0.42, STEEL_LT],
        [0.017, -0.4, METAL],
        [0.017, 0.26, STEEL],
        [0.026, 0.27, COPPER],
        [0.026, 0.31, STEEL],
        [0, 0.31],
      ],
      8,
    )
    // a four-sided head with two barbs
    const tip: P = [0, 0, -0.68],
      base: P[] = [
        [0.085, 0, -0.42],
        [0, 0.045, -0.42],
        [-0.085, 0, -0.42],
        [0, -0.045, -0.42],
      ]
    for (let i = 0; i < 4; i++) s.tri(base[(i + 1) % 4], base[i], tip, i % 2 ? BRIGHT : BASE)
    s.quad(base[0], base[1], base[2], base[3], METAL)
    s.both((k) => {
      s.block(k * 0.085, 0, -0.37, 0.028, 0.026, 0.14, BRIGHT, 0.007, 0, k * -0.35)
      s.block(k * 0.03, 0, 0.2, 0.045, 0.006, 0.1, TRIM, 0.002)
    })
  },
  reel: (s: Shell) =>
    s.at(0, 0, 0, 0, 0, PI / 2, () => {
      s.turn(
        [
          [0, -0.055, STEEL],
          [0.03, -0.055, STEEL_LT],
          [0.035, -0.045, TRIM],
          [0.125, -0.045, TRIM],
          [0.125, -0.03, STEEL],
          [0.08, -0.028, PALE],
          [0.08, 0.028, STEEL],
          [0.125, 0.03, TRIM],
          [0.125, 0.045, TRIM],
          [0.035, 0.045, STEEL_LT],
          [0.03, 0.055, STEEL],
          [0, 0.055],
        ],
        16,
        (i, j) => ((i === 3 || i === 8) && (j * 4) % 1 < 0.35 ? DARK : undefined),
      )
      s.block(0.085, 0.07, 0, 0.025, 0.05, 0.025, METAL, 0.006)
    }),
  // Anchor: a pile driver: two upright rails in an open frame between two ducts.
  anchor: (s: Shell) => {
    s.both((k) => {
      s.block(k * 0.085, 0.09, 0, 0.045, 0.62, 0.06, [BASE, BASE, STEEL, STEEL, SLATE, SLATE], 0.012)
      s.block(k * 0.085, 0.09, -0.033, 0.02, 0.58, 0.012, DARK, 0.003)
      s.block(k * 0.19, 0.08, 0.02, 0.18, 0.08, 0.13, k > 0 ? BASE : RUST, 0.018)
      s.tube([k * 0.21, 0.1, 0.02], [k * 0.1, 0.34, 0], 0.02, SLATE, 0.018, 6)
      s.tube([k * 0.21, 0.05, 0.02], [k * 0.1, -0.16, 0], 0.02, SLATE, 0.018, 6)
    })
    s.block(0, 0.405, 0, 0.26, 0.07, 0.11, TRIM, 0.018)
    s.block(0, -0.2, 0, 0.27, 0.07, 0.13, METAL, 0.018)
    s.bore(0, 0.1, 0.13, tankOf(0.075, 0.26, SLATE, OCHRE), 12)
    s.at(0, 0.45, 0, 0, 0, 0, () => s.turn(drumOf(0.045, 0.07, STEEL, STEEL_LT), 10))
    // the motor and its sensor plate ahead
    s.block(0, 0.09, -0.075, 0.1, 0.15, 0.07, STEEL, 0.016)
  },
  pile: (s: Shell) => {
    s.turn(
      [
        [0, -0.72, BRIGHT],
        [0.016, -0.68, STEEL_LT],
        [0.042, -0.5, METAL],
        [0.042, -0.42, OCHRE],
        [0.045, -0.419, OCHRE],
        [0.045, -0.38, METAL],
        [0.042, -0.379, METAL],
        [0.042, -0.1, STEEL_LT],
        [0.055, -0.095, STEEL_LT],
        [0.055, 0.0, STEEL],
        [0, 0.0],
      ],
      10,
    )
    s.block(0, 0.09, 0, 0.15, 0.18, 0.12, SLATE_DK, 0.022)
    s.block(0, 0.09, 0, 0.158, 0.035, 0.128, TRIM, 0.008)
    s.round(3, 0.5, () => s.block(0.05, -0.56, 0, 0.05, 0.09, 0.012, STEEL_LT, 0.004, 0, 0, 0.35))
  },
  spreader: (s: Shell) => {
    s.tube([0, 0, 0], [0, -0.21, 0], 0.024, SLATE, 0.018, 6)
    s.block(0, -0.225, -0.02, 0.05, 0.035, 0.11, STEEL_LT, 0.01, 0.3)
    s.bore(0, 0, 0, drumOf(0.032, 0.05, METAL), 8)
  },
  // Lift: the strong one: a thick square body on an X of beams, a motor at each end.
  lift: (s: Shell) => {
    s.loft(
      [
        [-0.27, 0.13, 0.05, -0.07],
        [-0.21, 0.19, 0.1, -0.11],
        [-0.05, 0.22, 0.13, -0.12],
        [0.15, 0.22, 0.13, -0.12],
        [0.26, 0.17, 0.09, -0.08],
      ],
      {
        belt: 0,
        shoulder: [0.35, 0.6],
        cuts: [-0.14, 0.08],
        ink: (zone, z, k) =>
          zone === 'nose' || zone === 'tail'
            ? STEEL
            : zone === 'shoulder' && z > -0.14 && z < 0.08
              ? TRIM
              : zone === 'side' && k > 0 && z > 0.08
                ? RUST
                : undefined,
      },
    )
    s.both((k) => {
      for (const z of [-1, 1]) {
        const a: P = [k * 0.15, 0.02, z * 0.13],
          b: P = [k * 0.45, 0.04, z * 0.41]
        s.tube(a, b, 0.05, SLATE, 0.036, 6)
        s.at(b[0], b[1], b[2], 0, 0, 0, () => s.turn(drumOf(0.07, 0.13, METAL, STEEL_LT), 12))
        s.tube([k * 0.17, 0.09, z * 0.15], [k * 0.4, 0.09, z * 0.36], 0.012, OCHRE, 0.012, 5)
      }
      s.vent(k * 0.09, 0.132, 0.02, 0.12, 0.14, 5, STEEL_LT)
    })
    // the winch: a fat drum of cable slung right across its belly
    s.at(0, -0.17, 0, 0, 0, PI / 2, () => s.turn(coilOf(0.085, 0.36, 7, PALE, OCHRE), 14))
    s.both((k) => s.block(k * 0.2, -0.14, 0, 0.035, 0.17, 0.17, METAL, 0.014))
  },
  finger: (s: Shell) => {
    s.block(0, -0.03, -0.03, 0.07, 0.11, 0.055, METAL, 0.012, 0.35)
    s.block(0, -0.115, -0.06, 0.062, 0.12, 0.045, BASE, 0.011, -0.1)
    s.block(0, -0.185, -0.025, 0.055, 0.09, 0.032, RUBBER, 0.009, -0.85)
  },
  // Booster: hardly a drone at all, two engines and a spine between them.
  booster: (s: Shell) => {
    s.loft(
      [
        [-0.3, 0.02, 0.03, -0.02],
        [-0.22, 0.06, 0.06, -0.045],
        [-0.05, 0.085, 0.085, -0.065],
        [0.15, 0.075, 0.075, -0.055],
        [0.3, 0.04, 0.05, -0.02],
      ],
      {
        belt: 0.0,
        shoulder: [0.4, 0.6],
        cuts: [-0.14, 0.1],
        ink: (zone, z, k) =>
          zone === 'deck' && z < 0.1
            ? TRIM
            : zone === 'tail'
              ? STEEL
              : zone === 'side' && k > 0 && z > 0.1
                ? RUST
                : undefined,
      },
    )
    tail(s, 0, 0.055, 0.21, 0.19, 0.16, 0)
    s.both((k) => {
      s.at(k * 0.15, 0.0, 0.05, 0, 0, k * 0.1, () =>
        s.plate(
          [
            [-0.08, -0.13],
            [0.08, -0.09],
            [0.08, 0.12],
            [-0.08, 0.12],
          ],
          0.04,
          BASE,
          SLATE,
        ),
      )
      foot(s, k * 0.05, -0.05, 0, 0.13, k * 0.04)
    })
  },
  jet: (s: Shell) => {
    s.bore(0, 0, 0, jetOf(0.118, 0.48), 20, (i, j) =>
      i === 7 && (j * 4) % 1 < 0.08 ? DARK : i === 11 && (j * 10) % 1 < 0.2 ? DARK : undefined,
    )
    s.block(0, 0.114, -0.02, 0.05, 0.03, 0.2, STEEL, 0.01)
  },
  fan: (s: Shell) => {
    s.bore(
      0,
      0,
      0,
      [
        [0, -0.07, BASE],
        [0.02, -0.05, STEEL_LT],
        [0.034, 0.0, STEEL],
        [0, 0.0],
      ],
      10,
    )
    for (let i = 0; i < 9; i++)
      s.at(0, 0, 0, 0, 0, (i * TAU) / 9, () => s.block(0.062, 0, 0, 0.075, 0.03, 0.006, STEEL_LT, 0, 0.7))
  },
  // Splitter: a catamaran: two long hulls with a prism held in the gap between their bows.
  splitter: (s: Shell) => {
    s.both((k) => {
      s.at(k * 0.12, 0, 0, 0, 0, 0, () => {
        s.loft(
          [
            [-0.3, 0.028, 0.025, -0.03],
            [-0.22, 0.045, 0.045, -0.045],
            [0.05, 0.052, 0.06, -0.055],
            [0.26, 0.046, 0.055, -0.04],
            [0.4, 0.024, 0.03, -0.005],
          ],
          {
            belt: 0,
            shoulder: [0.4, 0.6],
            cuts: [-0.12, 0.12],
            ink: (zone, z) =>
              zone === 'tail' || zone === 'nose'
                ? STEEL
                : zone === 'deck' && z < -0.12
                  ? TRIM
                  : zone === 'side' && k > 0 && z > 0.12
                    ? RUST
                    : undefined,
          },
        )
      })
      foot(s, k * 0.12, -0.05, 0.05, 0.12, k * 0.02)
      s.block(k * 0.19, 0.01, 0.17, 0.08, 0.05, 0.12, METAL, 0.012)
    })
    // the yoke across its back that makes the fork, and the one cell that feeds both prongs standing in it
    s.block(0, 0.02, 0.26, 0.22, 0.09, 0.12, TRIM, 0.022)
    s.at(0, 0.02, 0.12, 0, 0, 0, () => s.turn(tankOf(0.062, 0.26, OCHRE), 12))
    s.block(0, 0.01, -0.06, 0.18, 0.03, 0.04, STEEL_LT, 0.008)
  },
  // One of the two prongs that lean out from the bows, wound with copper.
  prong: (s: Shell) => {
    s.tube([0, 0, 0], [0, 0, -0.36], 0.03, BASE, 0.014, 6)
    s.bore(0, 0, -0.1, coilOf(0.036, 0.11, 4), 10)
    s.bore(
      0,
      0,
      -0.36,
      [
        [0, -0.045, DARK],
        [0.02, -0.045, STEEL_LT],
        [0.026, -0.03, STEEL_LT],
        [0.026, 0.02, STEEL],
        [0, 0.02],
      ],
      10,
    )
    s.bore(0, 0, 0, drumOf(0.04, 0.07, METAL), 10)
  },
  // Scatter: five short barrels side by side out of one wide breech.
  scatter: (s: Shell) => {
    s.loft(
      [
        [-0.12, 0.27, 0.07, -0.08],
        [-0.05, 0.27, 0.1, -0.1],
        [0.12, 0.22, 0.13, -0.1],
        [0.3, 0.12, 0.09, -0.05],
        [0.36, 0.07, 0.06, -0.02],
      ],
      {
        belt: 0.0,
        shoulder: [0.22, 0.6],
        bilge: [0.25, 0.6],
        cuts: [0.02, 0.2],
        ink: (zone, z, k) =>
          zone === 'nose'
            ? STEEL
            : zone === 'tail'
              ? STEEL
              : zone === 'deck' && z < 0.02
                ? TRIM
                : zone === 'shoulder' && k < 0 && z > 0.02 && z < 0.2
                  ? RUST
                  : undefined,
      },
    )
    s.block(0, 0.13, 0.1, 0.16, 0.05, 0.16, SLATE_DK, 0.014)
    s.vent(0, 0.106, 0.25, 0.14, 0.08, 4, STEEL_LT, 0.28)
    s.both((k) => {
      s.block(k * 0.26, 0.02, 0.07, 0.07, 0.09, 0.14, METAL, 0.016)
      foot(s, k * 0.12, -0.09, 0.08, 0.11, k * 0.04, 0.036)
    })
  },
  barrels: (s: Shell) => {
    for (let i = -2; i <= 2; i++)
      s.bore(
        i * 0.098,
        0,
        0,
        [
          [0.026, -0.3, DARK],
          [0.034, -0.33, BRIGHT],
          [0.044, -0.33, STEEL_LT],
          [0.046, -0.27, METAL],
          [0.04, -0.265, METAL],
          [0.04, -0.02, OCHRE],
          [0.047, -0.018, OCHRE],
          [0.047, 0.06, STEEL],
          [0, 0.06],
        ],
        12,
      )
    // one brace across all five muzzles, slotted along its top
    s.block(0, 0.052, -0.24, 0.53, 0.024, 0.13, BASE, 0.008)
    s.block(0, -0.052, -0.24, 0.53, 0.024, 0.13, SLATE_DK, 0.008)
    s.both((k) => s.block(k * 0.26, 0, -0.24, 0.024, 0.12, 0.13, TRIM, 0.008))
    for (let i = -4; i <= 4; i++) s.block(i * 0.054, 0.063, -0.24, 0.02, 0.008, 0.08, DARK, 0.002)
    s.block(0, 0, -0.06, 0.51, 0.06, 0.04, SLATE_DK, 0.014)
    s.both((k) =>
      s.bore(
        k * 0.275,
        0,
        -0.09,
        [
          [0, -0.12, STEEL],
          [0.02, -0.12, BRIGHT],
          [0.02, 0.0, METAL],
          [0.03, 0.0, METAL],
          [0.03, 0.12, METAL],
          [0, 0.12],
        ],
        10,
      ),
    )
  },
  // Lancer: all gun: a small tail-heavy body behind two very long rails.
  lancer: (s: Shell) => {
    s.loft(
      [
        [0.06, 0.07, 0.06, -0.06],
        [0.13, 0.1, 0.1, -0.09],
        [0.3, 0.11, 0.115, -0.095],
        [0.45, 0.075, 0.09, -0.05],
        [0.55, 0.035, 0.055, -0.01],
      ],
      {
        belt: 0,
        shoulder: [0.4, 0.6],
        cuts: [0.17, 0.38],
        ink: (zone, z, k) =>
          zone === 'nose' || zone === 'tail'
            ? STEEL
            : zone === 'deck' && z > 0.17 && z < 0.38
              ? TRIM
              : zone === 'side' && k < 0 && z > 0.17 && z < 0.38
                ? RUST
                : undefined,
      },
    )
    tail(s, 0, 0.08, 0.45, 0.2, 0.17, 0)
    s.both((k) => {
      s.bore(k * 0.1, -0.09, 0.28, tankOf(0.04, 0.24, COPPER, STEEL), 10)
      s.block(k * 0.11, 0.02, 0.34, 0.08, 0.05, 0.1, METAL, 0.012)
    })
    s.block(0, 0, 0.05, 0.12, 0.16, 0.1, SLATE_DK, 0.02)
  },
  rails: (s: Shell) => {
    for (const k of [-1, 1]) {
      s.block(0, k * 0.058, -0.38, 0.055, 0.034, 0.92, k > 0 ? BASE : SLATE, 0.01)
      s.block(0, k * 0.036, -0.38, 0.022, 0.012, 0.9, BRIGHT, 0.003)
    }
    for (let i = 0; i < 4; i++) {
      const z = -0.02 - i * 0.22
      s.both((k) => s.block(k * 0.038, 0, z, 0.022, 0.15, 0.05, i === 3 ? STEEL_LT : TRIM, 0.007))
      s.block(0, 0.085, z, 0.095, 0.022, 0.05, STEEL, 0.006)
      s.block(0, -0.085, z, 0.095, 0.022, 0.05, STEEL, 0.006)
      if (i < 3) s.bore(0, -0.105, z - 0.11, tankOf(0.022, 0.13, COPPER, STEEL), 8)
    }
  },
  // Arc: a stubby body behind an electrode of three long claws.
  arcCaster: (s: Shell) => {
    s.loft(
      [
        [-0.04, 0.09, 0.08, -0.08],
        [0.02, 0.125, 0.115, -0.115],
        [0.18, 0.135, 0.125, -0.12],
        [0.32, 0.1, 0.095, -0.08],
        [0.43, 0.04, 0.05, -0.02],
      ],
      {
        belt: 0,
        shoulder: [0.4, 0.6],
        cuts: [0.09, 0.26],
        ink: (zone, z, k) =>
          zone === 'nose' || zone === 'tail'
            ? STEEL
            : zone === 'shoulder' && z < 0.09
              ? TRIM
              : zone === 'side' && k > 0 && z > 0.09 && z < 0.26
                ? RUST
                : undefined,
      },
    )
    s.bore(0, 0, -0.13, coilOf(0.085, 0.2, 6), 16)
    s.bore(
      0,
      0,
      -0.27,
      [
        [0, -0.06, BRIGHT],
        [0.025, -0.05, STEEL_LT],
        [0.035, 0.0, METAL],
        [0.035, 0.06, METAL],
      ],
      10,
    )
    s.both((k) => {
      s.block(k * 0.13, 0.03, 0.24, 0.07, 0.06, 0.11, METAL, 0.014)
      s.at(k * 0.06, 0.13, 0.15, 0, 0, 0, () => s.turn(tankOf(0.035, 0.12, SLATE_DK, STEEL_LT), 10))
      foot(s, k * 0.06, -0.1, 0.18, 0.1, k * 0.05)
    })
  },
  claw: (s: Shell) => {
    // one long bent claw, growing out along +Y then ahead
    s.block(0, 0.045, 0.01, 0.045, 0.11, 0.075, SLATE, 0.014, -0.2)
    s.block(0, 0.105, -0.1, 0.038, 0.045, 0.2, BASE, 0.012, 0.22)
    s.block(0, 0.105, -0.245, 0.03, 0.034, 0.14, BASE, 0.01, -0.3)
    s.bore(
      0,
      0.075,
      -0.33,
      [
        [0, -0.05, BRIGHT],
        [0.014, -0.01, BRIGHT],
        [0.016, 0.03, STEEL_LT],
        [0, 0.03],
      ],
      8,
    )
    s.block(0, 0.132, -0.09, 0.02, 0.014, 0.14, COPPER, 0.004, 0.22)
  },
  // Mortar: a squat gun carriage with a rack of shells behind.
  mortar: (s: Shell) => {
    s.loft(
      [
        [-0.24, 0.14, -0.02, -0.12],
        [-0.18, 0.19, 0.0, -0.15],
        [0.05, 0.22, 0.02, -0.16],
        [0.26, 0.18, 0.01, -0.13],
        [0.33, 0.12, -0.02, -0.1],
      ],
      {
        belt: -0.06,
        shoulder: [0.3, 0.6],
        cuts: [-0.1, 0.15],
        ink: (zone, z, k) =>
          zone === 'nose' || zone === 'tail'
            ? STEEL
            : zone === 'shoulder' && z > -0.1 && z < 0.15
              ? TRIM
              : zone === 'side' && k < 0 && z < -0.1
                ? RUST
                : undefined,
      },
    )
    s.both((k) => {
      s.block(k * 0.155, 0.08, 0.02, 0.05, 0.2, 0.16, SLATE, 0.02)
      s.at(k * 0.155, 0.12, 0.02, 0, 0, PI / 2, () => s.turn(drumOf(0.055, 0.07, METAL, STEEL_LT), 12))
      s.block(k * 0.24, -0.05, 0.13, 0.09, 0.06, 0.13, METAL, 0.016)
      for (const z of [-0.15, 0.22]) s.block(k * 0.17, -0.18, z, 0.09, 0.06, 0.12, RUBBER, 0.014)
    })
    for (let i = -1; i <= 1; i++)
      s.at(i * 0.095, 0.06, 0.25, 0, 0, 0, () =>
        s.turn(
          [
            [0, -0.07, STEEL],
            [0.036, -0.07, OCHRE],
            [0.036, -0.05, PALE],
            [0.036, 0.04, SLATE_DK],
            [0.026, 0.075, SLATE_DK],
            [0.008, 0.095, SLATE_DK],
            [0, 0.095],
          ],
          10,
        ),
      )
    s.block(0, 0.015, 0.25, 0.32, 0.04, 0.1, STEEL, 0.01)
  },
  mortarTube: (s: Shell) => {
    s.turn(
      [
        [0, -0.2, STEEL],
        [0.07, -0.195, METAL],
        [0.115, -0.14, METAL],
        [0.12, -0.03, STEEL_LT],
        [0.132, -0.028, STEEL_LT],
        [0.132, 0.02, METAL],
        [0.118, 0.022, SLATE],
        [0.112, 0.27, TRIM],
        [0.128, 0.275, TRIM],
        [0.132, 0.35, STEEL_LT],
        [0.122, 0.365, STEEL_LT],
        [0.098, 0.365, DARK],
        [0.092, 0.24, DARK],
        [0, 0.24],
      ],
      18,
    )
    s.both((k) => s.tube([k * 0.09, -0.1, 0.09], [k * 0.075, 0.2, 0.095], 0.016, BRIGHT, 0.016, 6))
    s.block(0, 0.12, -0.12, 0.05, 0.12, 0.03, STEEL, 0.008)
  },
  // Mire: a six-sided tanker of old iron, its glass tank under three hoops, moss on its plates.
  mire: (s: Shell) => {
    s.turn(
      [
        [0, -0.2, STEEL],
        [0.15, -0.2, 0x6b4633],
        [0.2, -0.13, 0x34383a],
        [0.26, -0.09, 0x34383a],
        [0.27, -0.02, 0x42484a],
        [0.23, 0.03, METAL],
        [0.17, 0.035, DARK],
        [0, 0.035],
      ],
      10,
      (i, j) => (i === 4 && (j * 10) % 3 < 1 ? 0x6b4633 : i === 3 && j > 0.6 && j < 0.72 ? MOSS : undefined),
    )
    s.round(3, 0, () => {
      const pts: P[] = [
        [0.185, 0.03, 0],
        [0.18, 0.12, 0],
        [0.13, 0.2, 0],
        [0.05, 0.235, 0],
      ]
      for (let i = 0; i < 3; i++) s.tube(pts[i], pts[i + 1], 0.014, STEEL_LT, 0.014, 6)
    })
    s.at(0, 0.245, 0, 0, 0, 0, () => s.turn(drumOf(0.065, 0.05, TRIM, STEEL_LT), 12))
    s.round(3, PI / 2, () => s.block(0.29, -0.03, 0, 0.14, 0.055, 0.08, METAL, 0.014))
    s.block(-0.16, 0.035, 0.12, 0.13, 0.03, 0.11, MOSS, 0.014, 0.1, 0.5)
    s.block(0.17, -0.0, 0.13, 0.09, 0.03, 0.08, 0x86a14a, 0.014, 0.3, -0.4)
    s.both((k) => foot(s, k * 0.14, -0.17, 0.05, 0.1, k * 0.08, 0.036))
    s.tube([0, -0.02, -0.18], [0, -0.05, -0.28], 0.05, 0x6b4633, 0.045)
  },
  acidGun: (s: Shell) => {
    s.bore(0, 0, 0, [[0, 0.06, STEEL]], 6)
    s.bore(
      0,
      0,
      0,
      [
        [0.05, -0.2, DARK],
        [0.07, -0.26, BRIGHT],
        [0.095, -0.26, 0x34383a],
        [0.098, -0.2, 0x34383a],
        [0.072, -0.17, 0x6b4633],
        [0.075, 0.04, STEEL],
        [0, 0.05],
      ],
      14,
    )
    s.block(0, 0.075, -0.05, 0.04, 0.035, 0.12, STEEL_LT, 0.01)
  },
  // Beacon: a mast of a drone, banded red and white, with its two rotors one above the other.
  beacon: (s: Shell) => {
    s.turn(
      [
        [0.05, -0.1, STEEL],
        [0.13, -0.095, STEEL],
        [0.145, -0.06, RED],
        [0.14, 0.0, PALE],
        [0.128, 0.09, RED],
        [0.115, 0.18, PALE],
        [0.1, 0.25, STEEL],
        [0.06, 0.28, METAL],
        [0.026, 0.29, METAL],
        [0.022, 0.57, METAL],
        [0, 0.57],
      ],
      8,
    )
    s.both((k) => {
      s.block(k * 0.185, 0.05, 0.03, 0.1, 0.2, 0.17, SLATE, 0.02)
      s.block(k * 0.24, 0.05, 0.03, 0.014, 0.15, 0.12, k > 0 ? TRIM : RUST, 0.004)
      s.block(k * 0.165, -0.16, 0, 0.03, 0.2, 0.09, METAL, 0.01)
      s.at(k * 0.165, -0.21, 0, 0, 0, PI / 2, () => s.turn(drumOf(0.045, 0.05, STEEL, STEEL_LT), 10))
      foot(s, k * 0.1, -0.09, 0.12, 0.33, k * 0.1, 0.034)
    })
    s.loft(
      [
        [0.1, 0.05, 0.13, 0.05],
        [0.3, 0.035, 0.12, 0.06],
        [0.52, 0.02, 0.105, 0.075],
      ],
      { belt: 0.09, ink: (zone) => (zone === 'tail' ? STEEL : zone === 'seam' ? undefined : BASE) },
    )
    tail(s, 0, 0.09, 0.5, 0.17, 0.12, 0, RED)
  },
  searchlight: (s: Shell) => {
    s.bore(
      0,
      0,
      0,
      [
        [0, -0.13, DARK],
        [0.095, -0.15, DARK],
        [0.105, -0.2, RED],
        [0.13, -0.2, RED],
        [0.135, -0.14, DARK],
        [0.13, -0.135, METAL],
        [0.14, -0.06, METAL],
        [0.135, 0.02, STEEL],
        [0.09, 0.09, STEEL],
        [0.04, 0.12, STEEL_LT],
        [0, 0.12],
      ],
      18,
    )
    for (let i = 0; i < 4; i++)
      s.at(0, 0, 0, 0, 0, (i - 1.5) * 0.5, () => s.block(0, 0.135, 0.0, 0.012, 0.05, 0.13, STEEL_LT, 0.003))
  },
  // Warden: a small bright core and a ring of armour that opens round it like a flower.
  warden: (s: Shell) => {
    s.turn(
      [
        [0, -0.21, STEEL],
        [0.07, -0.21, METAL],
        [0.13, -0.15, 0x1b262f],
        [0.165, -0.07, DARK],
        [0.166, -0.06, BASE],
        [0.165, 0.01, DARK],
        [0.166, 0.02, 0x33444f],
        [0.13, 0.09, METAL],
        [0.07, 0.11, STEEL],
        [0.045, 0.15, STEEL],
        [0, 0.15],
      ],
      10,
      (i, j) => (i === 6 && (j * 5) % 1 < 0.5 ? TRIM : undefined),
    )
    s.round(5, PI / 10, () => {
      s.block(0.2, -0.03, 0, 0.09, 0.05, 0.05, METAL, 0.012)
      // a rack of shards between each two plates
      s.at(0, 0, 0, 0, PI / 5, 0, () => s.block(0.19, -0.02, 0, 0.06, 0.13, 0.05, SLATE, 0.012))
    })
  },
  petal: (s: Shell) => {
    // an armour plate standing across +X, its foot at the origin
    const rows: [number, number, number][] = [
      [-0.16, 0.07, 0.0],
      [-0.08, 0.13, 0.02],
      [0.12, 0.15, 0.03],
      [0.24, 0.07, -0.01],
    ]
    for (let i = 0; i < 3; i++) {
      const [y0, w0, x0] = rows[i],
        [y1, w1, x1] = rows[i + 1]
      const ink = i === 1 ? BASE : i ? TRIM : SLATE
      const p = (x: number, y: number, z: number): P => [x, y, z]
      s.quad(
        p(x0 + 0.03, y0, -w0 * 0.55),
        p(x1 + 0.03, y1, -w1 * 0.55),
        p(x1 + 0.03, y1, w1 * 0.55),
        p(x0 + 0.03, y0, w0 * 0.55),
        ink,
      )
      for (const k of [-1, 1]) {
        const a = p(x0 + 0.03, y0, k * w0 * 0.55),
          b = p(x1 + 0.03, y1, k * w1 * 0.55),
          c = p(x1, y1, k * w1),
          d = p(x0, y0, k * w0)
        const e = p(x1 - 0.02, y1, k * w1 * 0.9),
          f = p(x0 - 0.02, y0, k * w0 * 0.9)
        if (k > 0) {
          s.quad(a, b, c, d, i === 1 ? 0x33444f : STEEL)
          s.quad(d, c, e, f, STEEL_LT)
        } else {
          s.quad(d, c, b, a, i === 1 ? 0x33444f : STEEL)
          s.quad(f, e, c, d, STEEL_LT)
        }
      }
      s.quad(
        p(x0 - 0.02, y0, w0 * 0.9),
        p(x1 - 0.02, y1, w1 * 0.9),
        p(x1 - 0.02, y1, -w1 * 0.9),
        p(x0 - 0.02, y0, -w0 * 0.9),
        METAL,
      )
    }
    s.block(0.045, 0.23, 0, 0.04, 0.03, 0.12, STEEL_LT, 0.008)
    s.block(0.02, -0.155, 0, 0.055, 0.03, 0.12, STEEL_LT, 0.008)
    s.block(-0.05, 0.0, 0, 0.09, 0.05, 0.06, METAL, 0.012)
  },
  // Echo: a hunter built from the Remnant's kit: its teal, a long tail, and its broken mask for a face.
  echo: (s: Shell) => {
    s.loft(
      [
        [-0.28, 0.07, 0.05, -0.08],
        [-0.2, 0.12, 0.1, -0.1],
        [0, 0.15, 0.125, -0.105],
        [0.2, 0.11, 0.11, -0.07],
        [0.4, 0.055, 0.085, -0.015],
        [0.62, 0.026, 0.07, 0.025],
      ],
      {
        belt: 0.0,
        shoulder: [0.4, 0.6],
        cuts: [-0.12, 0.08, 0.3],
        ink: (zone, z, k) =>
          zone === 'deck'
            ? 0xe0452b
            : zone === 'seam'
              ? undefined
              : zone === 'nose' || zone === 'tail'
                ? STEEL
                : zone === 'keel' || zone === 'bilge' || zone === 'low'
                  ? 0x1c3940
                  : zone === 'side' && k < 0 && z > -0.12 && z < 0.08
                    ? 0x8a5a3c
                    : undefined,
      },
    )
    s.both((k) => {
      s.at(k * 0.2, 0.03, 0.02, 0, 0, k * 0.08, () =>
        s.plate(
          [
            [-k * 0.08, -0.12],
            [k * 0.12, -0.17],
            [k * 0.12, -0.02],
            [-k * 0.08, 0.16],
          ],
          0.03,
          BASE,
          0x1c3940,
        ),
      )
      s.block(k * 0.12, -0.04, -0.13, 0.03, 0.08, 0.15, 0xf0a630, 0.008, 0, -k * 0.15)
      foot(s, k * 0.07, -0.09, 0.1, 0.12, k * 0.06)
    })
    s.vent(0, 0.1, 0.24, 0.07, 0.1, 5, STEEL_LT, -0.14)
  },
  echoMask: (s: Shell) => {
    // the Remnant's face plate, one side broken away
    const m: P[] = [
      [0, 0.17, -0.02],
      [0.12, 0.13, 0.03],
      [0.135, 0, 0.05],
      [0.07, -0.13, 0.03],
      [0, -0.17, -0.01],
      [-0.075, -0.12, 0.03],
      [-0.13, -0.02, 0.05],
      [-0.09, 0.05, 0.035],
      [-0.12, 0.09, 0.045],
      [-0.07, 0.15, 0.02],
    ]
    const ridge: P[] = [
      [0, 0.08, -0.055],
      [0, -0.06, -0.06],
    ]
    const n = m.length
    for (let i = 0; i < n; i++) {
      const a = m[i],
        b = m[(i + 1) % n],
        r = a[1] + b[1] > 0 ? ridge[0] : ridge[1]
      s.tri(a, b, r, 0xd8ceb4)
      const back = (p: P): P => [p[0] * 0.94, p[1] * 0.94, p[2] + 0.035]
      s.quad(b, a, back(a), back(b), 0x9c937a)
      s.tri(back(b), back(a), [0, 0, 0.08], STEEL)
    }
    s.tri(ridge[0], [0.135, 0, 0.05], ridge[1], 0xd8ceb4)
    s.tri(ridge[1], [-0.13, -0.02, 0.05], ridge[0], 0xd8ceb4)
    s.block(-0.065, 0.02, -0.022, 0.07, 0.024, 0.02, DARK, 0.004, 0, 0.4)
    s.block(-0.05, 0.1, -0.03, 0.022, 0.1, 0.016, 0xe0452b, 0.003, 0.2, 0.3)
  },
  gunRelic: (s: Shell) => {
    s.block(0, 0.04, 0.05, 0.06, 0.1, 0.16, 0x1c3940, 0.014)
    s.bore(
      0,
      0,
      0.02,
      [
        [0, -0.15, STEEL],
        [0.045, -0.15, 0xe9d27f],
        [0.056, -0.12, 0xe9d27f],
        [0.056, 0.1, 0xc9b160],
        [0.045, 0.15, STEEL],
        [0, 0.15],
      ],
      6,
    )
    s.bore(
      0,
      0,
      -0.2,
      [
        [0.012, -0.24, DARK],
        [0.022, -0.24, METAL],
        [0.022, 0.08, METAL],
      ],
      8,
    )
    for (const z of [-0.27, -0.33, -0.39])
      s.bore(
        0,
        0,
        z,
        [
          [0.02, -0.009, COPPER],
          [0.044, -0.009, COPPER],
          [0.044, 0.009, COPPER],
          [0.02, 0.009],
        ],
        12,
      )
  },
  // Riposte: a fencer: a needle of a hull with a blade folded along each side.
  riposte: (s: Shell) => {
    s.loft(
      [
        [-0.42, 0.018, 0.012, -0.018],
        [-0.3, 0.055, 0.045, -0.045],
        [-0.08, 0.085, 0.075, -0.065],
        [0.14, 0.08, 0.075, -0.055],
        [0.34, 0.045, 0.055, -0.025],
        [0.42, 0.03, 0.04, -0.01],
      ],
      {
        belt: 0.0,
        shoulder: [0.5, 0.75],
        cuts: [-0.2, 0.05, 0.27],
        ink: (zone, z, k) =>
          z < -0.2 && zone !== 'seam'
            ? STEEL_LT
            : zone === 'deck' || (zone === 'shoulder' && z > -0.2 && z < 0.05)
              ? TRIM
              : zone === 'side' && k < 0 && z > 0.05
                ? RUST
                : zone === 'tail'
                  ? STEEL
                  : undefined,
      },
    )
    tail(s, 0, 0.055, 0.32, 0.19, 0.17, 0)
    s.both((k) => {
      s.at(k * 0.09, 0.02, -0.02, 0, 0, 0, () => s.turn(drumOf(0.045, 0.075, METAL, STEEL_LT), 12))
      s.bore(k * 0.055, -0.01, 0.38, jetOf(0.034, 0.14, METAL, STEEL_LT), 10)
      foot(s, k * 0.04, -0.05, 0.05, 0.12, k * 0.05)
    })
  },
  // A sabre, its back to the hull: hinged at the origin, running back along +Z, the edge out along +X.
  sabre: (s: Shell) => {
    const cut = (u: number): P[] => {
      const z = -0.05 + 0.72 * u,
        x = 0.16 * sin(u * 1.75) * (1 - 0.25 * u),
        w = 0.085 * (1 - u) ** 0.6 + 0.003,
        t = 0.016 * (1 - u * 0.7)
      return [
        [x + w, 0, z],
        [x + w * 0.35, t, z],
        [x - w * 0.2, t * 0.6, z],
        [x - w * 0.2, -t * 0.6, z],
        [x + w * 0.35, -t, z],
      ]
    }
    const n = 8
    for (let i = 0; i < n; i++) {
      const a = cut(i / n),
        b = cut((i + 1) / n)
      for (let j = 0; j < 5; j++) {
        const k = (j + 1) % 5
        s.quad(a[j], a[k], b[k], b[j], j === 0 || j === 4 ? BRIGHT : j === 2 ? STEEL : i < 2 ? SLATE : METAL)
      }
    }
    const r = cut(0)
    s.tri(r[2], r[1], r[0], STEEL)
    s.tri(r[3], r[2], r[0], STEEL)
    s.tri(r[4], r[3], r[0], STEEL)
    s.block(0.01, 0, 0, 0.07, 0.045, 0.1, TRIM, 0.012)
  },
  // Thresher: a mine flail: a wide gantry carrying a spinning axle, a duct at each end.
  thresher: (s: Shell) => {
    s.loft(
      [
        [-0.12, 0.2, 0.2, 0.1],
        [-0.07, 0.25, 0.24, 0.08],
        [0.1, 0.25, 0.24, 0.08],
        [0.2, 0.18, 0.19, 0.1],
      ],
      {
        belt: 0.15,
        shoulder: [0.25, 0.6],
        cuts: [0.02],
        ink: (zone, z, k) =>
          zone === 'nose' || zone === 'tail'
            ? STEEL
            : zone === 'deck' && z < 0.02
              ? TRIM
              : zone === 'shoulder' && k > 0 && z > 0.02
                ? RUST
                : undefined,
      },
    )
    s.both((k) => {
      // the arms down to the axle
      s.block(k * 0.3, 0.08, 0.02, 0.05, 0.27, 0.12, BASE, 0.016, 0, 0, k * 0.12)
      s.at(k * 0.315, -0.06, 0.02, 0, 0, PI / 2, () => s.turn(drumOf(0.075, 0.06, METAL, OCHRE), 14))
      s.block(k * 0.36, 0.17, 0.02, 0.14, 0.05, 0.1, METAL, 0.014)
      s.vent(k * 0.1, 0.225, 0.14, 0.1, 0.07, 4, STEEL_LT, 0.35)
    })
  },
  flailAxle: (s: Shell) => {
    s.at(0, 0, 0, 0, 0, PI / 2, () => {
      s.turn(
        [
          [0.05, -0.29, STEEL],
          [0.05, -0.27, RUST],
          [0.06, -0.265, RUST],
          [0.06, 0.265, STEEL],
          [0.05, 0.27, STEEL],
          [0.05, 0.29, STEEL],
        ],
        10,
      )
      for (const y of [-0.21, -0.07, 0.07, 0.21])
        s.at(0, y, 0, 0, 0, 0, () => s.turn(drumOf(0.085, 0.03, 0x34383a, STEEL_LT), 10))
    })
  },
  chain: (s: Shell) => {
    for (let i = 0; i < 4; i++)
      s.block(
        0,
        -0.03 - i * 0.045,
        0,
        i % 2 ? 0.012 : 0.034,
        0.052,
        i % 2 ? 0.034 : 0.012,
        i % 2 ? STEEL_LT : METAL,
        0.004,
      )
    s.block(0, -0.225, 0, 0.075, 0.08, 0.075, 0x34383a, 0.024)
    s.block(0, -0.225, 0, 0.083, 0.02, 0.083, TRIM, 0.008)
  },
  // Picket: a gun platform ringed with launch tubes standing like a fence.
  picket: (s: Shell) => {
    s.turn(
      [
        [0, -0.19, STEEL],
        [0.12, -0.19, SLATE_DK],
        [0.2, -0.14, SLATE],
        [0.22, -0.08, DARK],
        [0.221, -0.07, BASE],
        [0.215, 0.0, BASE],
        [0.17, 0.045, STEEL],
        [0.11, 0.05, STEEL_LT],
        [0.1, 0.09, STEEL],
        [0, 0.09],
      ],
      10,
      (i, j) => (i === 5 && j > 0.3 && j < 0.4 ? RUST : undefined),
    )
    s.round(10, PI / 10, (i) =>
      s.at(0.265, -0.06, 0, 0, 0, -0.12, () =>
        s.turn(
          [
            [0, -0.1, STEEL],
            [0.034, -0.1, i % 2 ? BASE : TRIM],
            [0.036, 0.1, STEEL_LT],
            [0.026, 0.104, DARK],
            [0.024, 0.06, DARK],
            [0, 0.06],
          ],
          8,
        ),
      ),
    )
    hoop(s, 0.27, 0.075, 0.022, METAL, 20, -0.1)
    hoop(s, 0.262, 0.075, 0.022, METAL, 20, -0.01)
  },
  gunTwin: (s: Shell) => {
    s.block(0, 0, 0.03, 0.13, 0.13, 0.2, BASE, 0.026)
    s.both((k) => {
      s.block(k * 0.09, 0, 0.02, 0.06, 0.1, 0.16, SLATE_DK, 0.016)
      s.at(k * 0.09, 0, 0, 0, 0, 0, () => barrel(s, -0.05, -0.42, 0.014, 0.027, 0.5))
    })
    s.block(0, 0.075, 0.03, 0.08, 0.03, 0.13, TRIM, 0.01)
    s.block(0, 0.02, 0.14, 0.17, 0.08, 0.05, METAL, 0.014)
  },
  radar: (s: Shell) => {
    s.block(0, 0.05, 0, 0.02, 0.1, 0.02, METAL, 0.005)
    s.block(0, 0.12, 0, 0.24, 0.07, 0.018, [STEEL, STEEL, STEEL, STEEL, METAL, SLATE], 0.006)
    for (let i = -2; i <= 2; i++) s.block(i * 0.043, 0.12, -0.012, 0.008, 0.06, 0.008, BRIGHT, 0)
  },
  // Gannet: a strike jet: a deep-shouldered dart with two engines at the tail.
  gannet: (s: Shell) => {
    s.loft(
      [
        [-0.5, 0.022, 0.0, -0.04],
        [-0.4, 0.05, 0.035, -0.06],
        [-0.2, 0.085, 0.095, -0.085],
        [0, 0.12, 0.11, -0.09],
        [0.22, 0.13, 0.095, -0.08],
        [0.38, 0.1, 0.07, -0.05],
      ],
      {
        belt: 0.0,
        shoulder: [0.45, 0.7],
        cuts: [-0.28, -0.05, 0.18],
        ink: (zone, z, k) =>
          z < -0.4 && zone !== 'seam'
            ? STEEL_LT
            : zone === 'deck' && z > -0.05
              ? TRIM
              : zone === 'shoulder' && k > 0 && z > -0.05 && z < 0.18
                ? RUST
                : zone === 'tail'
                  ? STEEL
                  : undefined,
      },
    )
    // the canopy: a dark sensor blister on the nose
    s.loft(
      [
        [-0.33, 0.012, 0.055, 0.03],
        [-0.25, 0.04, 0.105, 0.04],
        [-0.14, 0.045, 0.125, 0.05],
        [-0.04, 0.02, 0.112, 0.06],
      ],
      { belt: 0.05, shoulder: [0.6, 0.8], ink: () => 0x12202a },
    )
    s.both((k) => {
      s.block(k * 0.125, 0.0, -0.03, 0.05, 0.1, 0.2, [BASE, BASE, BASE, SLATE, STEEL, DARK], 0.014)
      s.bore(k * 0.06, 0.0, 0.42, jetOf(0.062, 0.2, METAL, STEEL_LT), 14)
      tail(s, k * 0.09, 0.075, 0.33, 0.2, 0.18, -k * 0.32)
    })
  },
  // Its right wing, hinged at the origin; the left is this one turned over.
  deltaWing: (s: Shell) => {
    s.plate(
      [
        [0, -0.16],
        [0.26, 0.03],
        [0.26, 0.2],
        [0, 0.22],
      ],
      0.034,
      BASE,
      SLATE,
    )
    s.at(0.26, 0, 0, 0, 0, 0.1, () =>
      s.plate(
        [
          [0, 0.03],
          [0.27, 0.19],
          [0.27, 0.27],
          [0, 0.2],
        ],
        0.024,
        TRIM,
      ),
    )
    s.block(0.54, 0.028, 0.23, 0.02, 0.02, 0.14, STEEL, 0.006)
    s.bore(0.27, -0.03, 0.1, tankOf(0.024, 0.2, STEEL_LT, STEEL), 8)
  },
  lanceHead: (s: Shell) => {
    s.bore(
      0,
      0,
      0,
      [
        [0.016, -0.24, BRIGHT],
        [0.02, -0.22, STEEL_LT],
        [0.02, 0, METAL],
        [0.036, 0.0, METAL],
        [0.036, 0.1, STEEL],
        [0, 0.1],
      ],
      8,
    )
  },
  // Starling: a flying wing, with its darts slung in a row underneath.
  starling: (s: Shell) => {
    s.loft(
      [
        [-0.22, 0.05, 0.05, -0.02],
        [-0.15, 0.09, 0.075, -0.035],
        [0.05, 0.12, 0.085, -0.035],
        [0.2, 0.08, 0.055, -0.015],
      ],
      {
        belt: 0.02,
        shoulder: [0.5, 0.7],
        cuts: [-0.06, 0.1],
        ink: (zone, z) =>
          zone === 'nose' || zone === 'tail'
            ? STEEL
            : zone === 'deck' && z > -0.06 && z < 0.1
              ? TRIM
              : zone === 'keel' || zone === 'low' || zone === 'bilge'
                ? SLATE_DK
                : undefined,
      },
    )
    s.both((k) => {
      s.at(k * 0.08, 0.025, 0, 0, 0, k * 0.07, () => {
        s.plate(
          [
            [0, -0.15],
            [k * 0.52, 0.13],
            [k * 0.52, 0.24],
            [0, 0.15],
          ],
          0.045,
          k > 0 ? BASE : BASE,
          SLATE,
          0.014,
          0.16,
        )
        s.at(k * 0.52, 0, 0, 0, 0, k * 0.5, () =>
          s.plate(
            [
              [0, 0.13],
              [k * 0.13, 0.21],
              [k * 0.13, 0.28],
              [0, 0.24],
            ],
            0.026,
            TRIM,
          ),
        )
        // the rail the darts hang from
        s.block(k * 0.26, -0.035, 0.07, 0.48, 0.022, 0.035, METAL, 0.006, 0, -k * 0.35)
      })
      s.block(k * 0.1, 0.05, -0.08, 0.05, 0.05, 0.08, DARK, 0.01)
    })
  },
  dart: (s: Shell) => {
    s.bore(
      0,
      0,
      0,
      [
        [0, -0.15, STEEL_LT],
        [0.016, -0.09, 0x23282c],
        [0.022, 0.04, PALE],
        [0.022, 0.06, 0x23282c],
        [0.014, 0.1, STEEL],
        [0, 0.1],
      ],
      8,
    )
    for (const a of [0, PI / 2, PI, -PI / 2])
      s.at(0, 0, 0, 0, 0, a + PI / 4, () => s.block(0.035, 0, 0.07, 0.04, 0.005, 0.06, PALE, 0.001))
  },
  // Kiln: a fire bomber: two fat fuel tanks under a flat deck, and a chute between them.
  kiln: (s: Shell) => {
    s.both((k) => {
      s.tube([k * 0.2, -0.02, 0.05], [k * 0.05, -0.09, -0.2], 0.02, COPPER, 0.02, 6)
      s.at(k * 0.285, 0.0, 0.12, 0, 0, PI / 2, () => s.turn(drumOf(0.045, 0.03, OCHRE, STEEL_LT), 10))
      s.block(k * 0.27, 0.1, 0.06, 0.12, 0.045, 0.13, METAL, 0.012)
      for (const z of [-0.06, 0.16]) s.block(k * 0.18, -0.12, z, 0.05, 0.06, 0.07, METAL, 0.012)
      s.block(k * 0.18, -0.165, 0.05, 0.045, 0.025, 0.34, RUBBER, 0.008)
    })
    // the fuel: one fat strapped drum lying across it
    s.at(0, 0.0, 0.12, 0, 0, PI / 2, () => s.turn(tankOf(0.15, 0.56, TRIM, STEEL), 18))
    s.block(0, 0.12, 0.05, 0.34, 0.05, 0.36, BASE, 0.016)
    s.block(0, 0.15, 0.13, 0.18, 0.04, 0.13, RUST, 0.012)
    s.vent(0, 0.148, -0.03, 0.2, 0.1, 5, STEEL_LT)
    s.block(0, -0.02, -0.08, 0.3, 0.2, 0.22, SLATE_DK, 0.03)
    s.block(0, 0.06, -0.19, 0.11, 0.1, 0.08, STEEL, 0.018)
    s.at(0.06, 0.16, 0.22, 0, 0, 0, () =>
      s.turn(
        [
          [0, 0.0, STEEL],
          [0.03, 0.0, STEEL_LT],
          [0.03, 0.1, STEEL],
          [0.022, 0.1, DARK],
          [0.022, 0.03, DARK],
          [0, 0.03],
        ],
        10,
      ),
    )
  },
  thrower: (s: Shell) => {
    s.bore(
      0,
      0,
      0,
      [
        [0.05, -0.2, DARK],
        [0.066, -0.27, COPPER],
        [0.085, -0.27, COPPER],
        [0.09, -0.21, METAL],
        [0.066, -0.17, METAL],
        [0.07, 0.05, STEEL],
        [0, 0.06],
      ],
      14,
    )
    for (let i = 0; i < 5; i++)
      s.bore(
        0,
        0,
        -0.13 + i * 0.03,
        [
          [0.06, -0.005, STEEL_LT],
          [0.08, -0.005, STEEL_LT],
          [0.08, 0.005, STEEL_LT],
          [0.06, 0.005],
        ],
        12,
      )
  },
  // Cairn: a sentry gun on three legs that happens to fly.
  cairn: (s: Shell) => {
    s.turn(
      [
        [0, -0.15, STEEL],
        [0.17, -0.15, SLATE_DK],
        [0.25, -0.1, SLATE],
        [0.26, -0.05, DARK],
        [0.26, -0.043, BASE],
        [0.24, 0.0, BASE],
        [0.15, 0.04, STEEL],
        [0.09, 0.045, METAL],
        [0.085, 0.13, STEEL_LT],
        [0, 0.13],
      ],
      6,
      (i, j) => (i === 5 && j < 0.1 ? RUST : i === 5 && (j * 3) % 1 < 0.4 ? TRIM : undefined),
    )
    s.round(3, PI / 2, () => s.bore(0.24, -0.09, 0, drumOf(0.055, 0.1, METAL, STEEL_LT), 10))
  },
  leg: (s: Shell) => {
    // out along +X from the hip, a knee, and down to a broad foot
    s.block(0.09, -0.02, 0, 0.2, 0.06, 0.07, TRIM, 0.016, 0, 0, -0.35)
    s.block(0.19, -0.18, 0, 0.045, 0.26, 0.05, BASE, 0.012, 0, 0, -0.12)
    s.tube([0.12, -0.06, 0], [0.175, -0.2, 0], 0.013, BRIGHT, 0.013, 6)
    s.bore(0.185, -0.06, 0, drumOf(0.036, 0.075, METAL, STEEL_LT), 8)
    s.at(0.175, -0.31, 0, 0, 0, 0, () =>
      s.turn(
        [
          [0.07, -0.02, RUBBER],
          [0.07, 0.0, RUBBER],
          [0.03, 0.03, METAL],
          [0, 0.03],
        ],
        10,
      ),
    )
  },
  turret: (s: Shell) => {
    s.loft(
      [
        [-0.16, 0.08, 0.04, -0.06],
        [-0.1, 0.115, 0.075, -0.07],
        [0.08, 0.125, 0.095, -0.07],
        [0.18, 0.1, 0.07, -0.06],
      ],
      {
        belt: 0,
        shoulder: [0.35, 0.6],
        cuts: [0.02],
        ink: (zone, z, k) =>
          zone === 'nose'
            ? STEEL
            : zone === 'deck'
              ? TRIM
              : zone === 'tail'
                ? STEEL
                : zone === 'side' && k < 0 && z > 0.02
                  ? RUST
                  : undefined,
      },
    )
    s.at(0.15, -0.01, 0.07, 0, 0, PI / 2, () => s.turn(drumOf(0.075, 0.09, SLATE_DK, OCHRE), 12))
    s.block(-0.135, 0, 0.0, 0.05, 0.09, 0.16, STEEL, 0.014)
  },
  gunSentry: (s: Shell) => {
    s.both((k) => s.at(k * 0.042, 0, 0, 0, 0, 0, () => barrel(s, -0.08, -0.52, 0.018, 0.033, 0.55)))
    s.block(0, 0, -0.08, 0.15, 0.08, 0.1, METAL, 0.018)
    s.block(0, 0, -0.3, 0.13, 0.035, 0.03, STEEL_LT, 0.008)
  },
  // Lodestone: a crane with no crab: a round carrier with three magnets hung under it, leaning in.
  lodestone: (s: Shell) => {
    s.turn(
      [
        [0, 0.06, STEEL],
        [0.1, 0.06, STEEL],
        [0.17, 0.09, SLATE],
        [0.19, 0.13, DARK],
        [0.191, 0.137, BASE],
        [0.18, 0.2, BASE],
        [0.12, 0.245, TRIM],
        [0.07, 0.25, STEEL_LT],
        [0.06, 0.28, STEEL],
        [0, 0.28],
      ],
      12,
      (i, j) => (i === 5 && j > 0.55 && j < 0.64 ? RUST : undefined),
    )
    s.round(3, PI / 6, () => {
      s.block(0.24, 0.15, 0, 0.16, 0.06, 0.09, METAL, 0.016)
      s.block(0.17, 0.05, 0, 0.09, 0.07, 0.09, STEEL, 0.014)
    })
  },
  jaw: (s: Shell) => {
    // one magnet: a bent iron arm hanging from the origin, wound with copper, its bright face turned in along -X
    s.block(0.02, -0.05, 0, 0.085, 0.13, 0.085, SLATE, 0.018, 0, 0, 0.18)
    s.at(0.045, -0.16, 0, 0, 0, 0.1, () => s.turn(coilOf(0.062, 0.14, 5), 12))
    s.block(0.035, -0.27, 0, 0.1, 0.1, 0.1, RED, 0.018, 0, 0, -0.3)
    s.block(-0.02, -0.315, 0, 0.06, 0.07, 0.11, BRIGHT, 0.01, 0, 0, -0.75)
  },
  // Hearth: a reactor slung under an armoured arch, a heat tank at each side.
  hearth: (s: Shell) => {
    // the arch, in five plates
    const arch: [number, number][] = [
      [-0.3, 0.02],
      [-0.22, 0.17],
      [-0.08, 0.25],
      [0.08, 0.25],
      [0.22, 0.17],
      [0.3, 0.02],
    ]
    for (let i = 0; i < 5; i++) {
      const [x0, y0] = arch[i],
        [x1, y1] = arch[i + 1]
      const len = Math.hypot(x1 - x0, y1 - y0)
      s.block(
        (x0 + x1) / 2,
        (y0 + y1) / 2,
        0.02,
        len + 0.02,
        0.05,
        0.34,
        i === 1 ? RUST : i === 2 ? TRIM : BASE,
        0.014,
        0,
        0,
        Math.atan2(y1 - y0, x1 - x0),
      )
      s.block(
        (x0 + x1) / 2,
        (y0 + y1) / 2 + 0.005,
        0.02,
        len,
        0.065,
        0.05,
        STEEL,
        0.01,
        0,
        0,
        Math.atan2(y1 - y0, x1 - x0),
      )
    }
    s.both((k) => {
      s.bore(k * 0.27, -0.09, 0.02, tankOf(0.085, 0.44, SLATE, OCHRE), 14)
      s.tube([k * 0.2, -0.09, 0.1], [k * 0.08, -0.07, 0.05], 0.02, COPPER, 0.02, 6)
      s.tube([k * 0.2, -0.09, -0.06], [k * 0.08, -0.07, -0.02], 0.02, COPPER, 0.02, 6)
      s.block(k * 0.36, 0.03, 0.02, 0.1, 0.05, 0.1, METAL, 0.012)
    })
    s.vent(0, 0.278, 0.1, 0.1, 0.1, 5, STEEL_LT)
    s.at(0, 0.2, 0.0, 0, 0, 0, () =>
      s.turn(
        [
          [0.03, -0.09, STEEL],
          [0.05, -0.07, METAL],
          [0.05, 0.03, METAL],
        ],
        10,
      ),
    )
  },
  shutter: (s: Shell) => {
    // one of the four doors round the core, hinged at its top edge
    s.block(0, -0.105, -0.02, 0.13, 0.2, 0.026, BASE, 0.009)
    s.block(0, -0.19, -0.022, 0.135, 0.045, 0.034, TRIM, 0.01)
    s.block(0, -0.1, -0.034, 0.05, 0.1, 0.008, DARK, 0.002)
    s.at(0, 0, 0, 0, 0, PI / 2, () => s.turn(drumOf(0.02, 0.14, METAL, STEEL_LT), 8))
  },
  // Bothy: an umbrella: a stout pole and hub, with ribs that open.
  bothy: (s: Shell) => {
    s.turn(
      [
        [0, -0.3, STEEL],
        [0.09, -0.3, SLATE_DK],
        [0.13, -0.24, SLATE],
        [0.135, -0.16, DARK],
        [0.136, -0.153, TRIM],
        [0.13, -0.11, BASE],
        [0.08, -0.07, STEEL],
        [0.045, -0.06, METAL],
        [0.04, 0.16, STEEL_LT],
        [0.11, 0.17, STEEL],
        [0.11, 0.215, STEEL_LT],
        [0.07, 0.24, TRIM],
        [0.02, 0.27, STEEL_LT],
        [0.012, 0.36, STEEL_LT],
        [0, 0.36],
      ],
      12,
      (i, j) => (i === 5 && j > 0.2 && j < 0.32 ? RUST : undefined),
    )
    s.both((k) => s.block(k * 0.2, -0.19, 0.02, 0.18, 0.05, 0.09, METAL, 0.014))
  },
  rib: (s: Shell) => {
    // one panel of the canopy, hinged at the origin and running out along -Z, wider at its hem
    const edge = (z: number, w: number, y: number): P[] => [
      [-w, y, z],
      [0, y + 0.02, z],
      [w, y, z],
    ]
    const rows = [edge(-0.02, 0.05, 0), edge(-0.24, 0.15, 0.0), edge(-0.42, 0.225, -0.05)]
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        const [a, b, c, d] = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]]
        const ink = i ? TRIM : BASE
        s.quad(a, b, c, d, ink)
        const low = (p: P): P => [p[0], p[1] - 0.012, p[2]]
        s.quad(low(d), low(c), low(b), low(a), SLATE)
        if (i) s.quad(d, c, low(c), low(d), STEEL_LT)
      }
    s.tube([0, 0.012, -0.0], [0, 0.026, -0.24], 0.011, STEEL, 0.01, 5)
    s.tube([0, 0.026, -0.24], [0, -0.024, -0.43], 0.01, STEEL, 0.008, 5)
    s.tube([0, -0.13, -0.05], [0, 0.0, -0.22], 0.008, STEEL_LT, 0.008, 5)
  },
  // Swift: a racer: a long needle with its wings swept forward and one big engine.
  swift: (s: Shell) => {
    s.loft(
      [
        [-0.56, 0.012, -0.005, -0.025],
        [-0.4, 0.038, 0.03, -0.04],
        [-0.12, 0.066, 0.07, -0.055],
        [0.1, 0.08, 0.085, -0.06],
        [0.24, 0.08, 0.08, -0.06],
      ],
      {
        belt: 0,
        shoulder: [0.5, 0.75],
        cuts: [-0.36, -0.02, 0.14],
        ink: (zone, z, k) =>
          z < -0.36 && zone !== 'seam'
            ? TRIM
            : zone === 'deck' && z > -0.02
              ? TRIM
              : zone === 'side' && k > 0 && z > -0.02 && z < 0.14
                ? RUST
                : zone === 'tail'
                  ? STEEL
                  : undefined,
      },
    )
    s.loft(
      [
        [-0.28, 0.01, 0.045, 0.02],
        [-0.2, 0.034, 0.085, 0.03],
        [-0.08, 0.038, 0.105, 0.04],
        [0.02, 0.014, 0.095, 0.05],
      ],
      { belt: 0.04, shoulder: [0.6, 0.8], ink: () => 0x12202a },
    )
    s.bore(0, 0.012, 0.33, jetOf(0.095, 0.32), 18)
    tail(s, 0, 0.09, 0.3, 0.2, 0.18, 0)
    s.both((k) => {
      s.block(k * 0.085, 0.01, 0.0, 0.04, 0.07, 0.16, [BASE, BASE, BASE, SLATE, STEEL, DARK], 0.012)
      s.at(k * 0.04, 0, -0.36, 0, 0, k * -0.05, () =>
        s.plate(
          [
            [0, -0.03],
            [k * 0.13, 0.03],
            [k * 0.13, 0.06],
            [0, 0.05],
          ],
          0.012,
          TRIM,
        ),
      )
    })
  },
  racerWing: (s: Shell) => {
    // the right one, swept forward from the hinge
    s.plate(
      [
        [0, -0.06],
        [0.36, -0.36],
        [0.36, -0.29],
        [0, 0.14],
      ],
      0.026,
      BASE,
      SLATE,
    )
    s.block(0.37, 0.0, -0.33, 0.02, 0.05, 0.17, TRIM, 0.007)
  },
  // Rime: a radiator: a compressor between two tall banks of fins.
  rime: (s: Shell) => {
    s.bore(0, -0.02, 0.02, tankOf(0.095, 0.4, BASE, STEEL_LT), 14)
    s.block(0, 0.09, 0.02, 0.1, 0.07, 0.22, SLATE, 0.018)
    s.block(0, -0.13, 0.02, 0.09, 0.04, 0.26, METAL, 0.012)
    s.both((k) => {
      s.tube([k * 0.07, 0.03, 0.12], [k * 0.21, 0.09, 0.12], 0.02, FROST, 0.02, 6)
      s.tube([k * 0.07, -0.05, -0.1], [k * 0.21, -0.11, -0.1], 0.02, COPPER, 0.02, 6)
      s.block(k * 0.16, 0, 0.02, 0.14, 0.035, 0.08, METAL, 0.01)
      foot(s, k * 0.05, -0.14, 0.02, 0.1, k * 0.05)
    })
    s.at(0, 0.15, 0.02, 0, 0, 0, () => s.turn(drumOf(0.04, 0.08, METAL, STEEL_LT), 10))
  },
  radiator: (s: Shell) => {
    // a bank of fins standing in the plane of Y and Z, facing out along +X
    // a dark core with a comb of fins on both faces, so it is a solid slab and not a cage
    s.block(0, 0, 0, 0.03, 0.42, 0.45, 0x26343c, 0.004)
    for (let i = 0; i < 15; i++)
      s.block(0, 0, -0.206 + i * 0.0295, 0.07, 0.42, 0.009, i % 5 === 2 ? FROST : STEEL_LT, 0.001)
    for (const y of [-0.22, 0.22]) s.block(0, y, 0, 0.1, 0.045, 0.47, TRIM, 0.014)
    for (const y of [-0.1, 0.0, 0.1]) s.tube([0.036, y, -0.22], [0.036, y, 0.22], 0.012, COPPER, 0.012, 6)
    for (const z of [-0.23, 0.23]) s.block(0, 0, z, 0.085, 0.42, 0.024, SLATE, 0.008)
    s.block(0.02, 0.246, 0.05, 0.07, 0.018, 0.2, 0xeaf6fa, 0.008)
    s.block(0.0, 0.246, -0.14, 0.06, 0.014, 0.1, 0xeaf6fa, 0.006)
  },
  // Magpie: black and white, long in the jaw, with a net of scrap slung under it.
  magpie: (s: Shell) => {
    s.loft(
      [
        [-0.22, 0.08, 0.06, -0.06],
        [-0.16, 0.11, 0.095, -0.085],
        [0, 0.125, 0.115, -0.09],
        [0.16, 0.09, 0.09, -0.06],
        [0.42, 0.03, 0.055, 0.005],
        [0.5, 0.026, 0.05, 0.01],
      ],
      {
        belt: -0.005,
        shoulder: [0.45, 0.65],
        cuts: [-0.1, 0.06, 0.24],
        ink: (zone, z, k) =>
          zone === 'seam'
            ? undefined
            : zone === 'nose'
              ? STEEL
              : z < -0.1 || z > 0.24
                ? 0x20262b
                : zone === 'deck'
                  ? 0x20262b
                  : zone === 'shoulder' && z < 0.06
                    ? TRIM
                    : zone === 'side' && k < 0 && z > 0.06
                      ? RUST
                      : zone === 'keel' || zone === 'low' || zone === 'bilge'
                        ? SLATE_DK
                        : undefined,
      },
    )
    s.both((k) => {
      s.block(k * 0.13, 0.03, 0.04, 0.07, 0.06, 0.12, METAL, 0.014)
      s.at(k * 0.026, 0.03, 0.44, 0, 0, k * 0.2, () =>
        s.plate(
          [
            [0, -0.09],
            [k * 0.15, 0.02],
            [k * 0.15, 0.09],
            [0, 0.07],
          ],
          0.014,
          0x20262b,
          TRIM,
        ),
      )
    })
  },
  beak: (s: Shell) => {
    // the upper half of the pincer, hinged at the origin; the lower is this one turned over
    s.block(0, 0.02, -0.03, 0.1, 0.05, 0.1, METAL, 0.014)
    s.loft(
      [
        [-0.42, 0.008, 0.0, -0.02],
        [-0.36, 0.022, 0.025, -0.012],
        [-0.2, 0.036, 0.05, -0.0],
        [0, 0.044, 0.05, 0.0],
      ],
      {
        belt: 0.012,
        shoulder: [0.45, 0.7],
        ink: (zone, z) =>
          zone === 'seam'
            ? undefined
            : z < -0.34
              ? BRIGHT
              : zone === 'keel' || zone === 'bilge' || zone === 'low'
                ? STEEL
                : BASE,
      },
    )
    for (let i = 0; i < 4; i++) s.block(0, -0.006, -0.31 + i * 0.07, 0.034 + i * 0.006, 0.02, 0.022, STEEL_LT, 0.004)
  },
  net: (s: Shell) => {
    s.turn(
      [
        [0.05, 0.03, STEEL],
        [0.07, 0, STEEL],
        [0.02, -0.0, STEEL],
      ],
      8,
    )
    // the scrap in it, and the cords round the scrap
    s.block(-0.03, -0.09, 0.02, 0.11, 0.09, 0.1, RUST, 0.016, 0.4, 0.5, 0.2)
    s.block(0.045, -0.07, -0.02, 0.08, 0.08, 0.08, COPPER, 0.016, 0.2, 1, 0.5)
    s.block(0.01, -0.14, 0, 0.1, 0.07, 0.09, STEEL_LT, 0.016, 0.9, 0.2, 0.1)
    s.round(6, 0, () => {
      const pts: P[] = [
        [0.05, 0.02, 0],
        [0.105, -0.05, 0],
        [0.11, -0.12, 0],
        [0.065, -0.185, 0],
        [0, -0.205, 0],
      ]
      for (let i = 0; i < 4; i++) s.tube(pts[i], pts[i + 1], 0.006, PALE, 0.006, 4)
    })
    hoop(s, 0.11, 0.012, 0.012, PALE, 14, -0.08)
    hoop(s, 0.095, 0.012, 0.012, PALE, 14, -0.15)
  },
}
