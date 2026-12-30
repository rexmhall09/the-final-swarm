import type { BufferGeometry } from 'three'
import { bodies } from './crewBodies'
import { BASE, SEAM, Shell } from './crewMesh'

// What the friendly drones are built from: each one's own body, and the ducts, propellers, guns and fittings they
// share (each one's own body and tools are in crewBodies.ts), modelled once as whole machined pieces (crewMesh.ts) and stretched to size by their matrix like any other
// form. Everything here is in metres, -Z ahead. A body is drawn in the drone's enamel and its `TRIM` in its coat;
// the rest of the colours are baked in.

const DARK = SEAM
const SLATE = 0x4f5d66
const SLATE_DK = 0x37434b
const STEEL = 0x2b343a
const STEEL_LT = 0x6d7d83
const METAL = 0x3b474d
const COPPER = 0xb5733c
const OCHRE = 0xc8902f
const RUBBER = 0x22272b
const GLASS = 0x0f1a22

const { sin, cos, PI } = Math
const TAU = PI * 2

// The pieces drones share.
const shared = {
  // A thin-walled duct one metre across: a rolled lip, a painted band, a bare skirt held by three clamps, and a dark
  // bore that narrows to its throat.
  duct: (s: Shell) => {
    s.turn(
      [
        [0.43, -0.15, SLATE_DK],
        [0.452, -0.15, SLATE],
        [0.468, -0.045, DARK],
        [0.472, -0.036, BASE],
        [0.488, 0.055, DARK],
        [0.489, 0.064, BASE],
        [0.5, 0.115, BASE],
        [0.492, 0.143, BASE],
        [0.468, 0.15, BASE],
        [0.444, 0.128, STEEL],
        [0.424, 0.06, DARK],
        [0.41, -0.05, DARK],
        [0.43, -0.15],
      ],
      32,
      (i, j) => (i === 1 && (j * 6) % 1 < 0.2 ? STEEL : undefined),
    )
    s.round(3, 0.5, () => s.block(0.475, -0.045, 0, 0.04, 0.12, 0.09, STEEL_LT, 0.01))
  },
  // A shallower guard for an open rotor.
  hoop: (s: Shell) => {
    s.turn(
      [
        [0.462, -0.05, DARK],
        [0.478, -0.05, SLATE],
        [0.488, -0.014, BASE],
        [0.5, 0.03, BASE],
        [0.488, 0.052, BASE],
        [0.468, 0.044, STEEL],
        [0.455, 0, DARK],
        [0.462, -0.05],
      ],
      32,
    )
    s.round(4, PI / 4, () => s.block(0.484, 0, 0, 0.035, 0.09, 0.06, STEEL_LT, 0.008))
  },
  // A thin flat hoop one metre across, for a ring of light.
  halo: (s: Shell) => {
    s.turn(
      [
        [0.478, -0.01, BASE],
        [0.5, -0.01, BASE],
        [0.5, 0.01, BASE],
        [0.478, 0.01, BASE],
        [0.478, -0.01],
      ],
      32,
    )
  },
  // The motor under a rotor and the vanes that hold it in its duct.
  stator: (s: Shell) => {
    s.turn(
      [
        [0, -0.17, STEEL],
        [0.05, -0.165, STEEL],
        [0.082, -0.12, METAL],
        [0.092, -0.06, DARK],
        [0.092, -0.05, METAL],
        [0.092, -0.012, COPPER],
        [0.092, 0.002, METAL],
        [0.07, 0.012, METAL],
        [0, 0.012],
      ],
      14,
    )
    s.round(3, 0.5, () => s.block(0.26, -0.075, 0, 0.36, 0.035, 0.055, METAL, 0.01, 0.3))
  },
  prop2: (s: Shell) => prop(s, 2),
  prop3: (s: Shell) => prop(s, 3),
  prop4: (s: Shell) => prop(s, 4),
  // A muzzle flash one long down -Z from its root: a long tongue and five short ones thrown out round it.
  flare: (s: Shell) => {
    const tongue = (a: number, lean: number, len: number, w: number) => {
      const tip: [number, number, number] = [
        Math.sin(lean) * cos(a) * len,
        Math.sin(lean) * sin(a) * len,
        -Math.cos(lean) * len,
      ]
      const ring = Array.from({ length: 4 }, (_, i): [number, number, number] => {
        const b = (i / 4) * TAU
        return [tip[0] * 0.3 + w * cos(b), tip[1] * 0.3 + w * sin(b), tip[2] * 0.3]
      })
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4
        s.tri(ring[j], ring[i], tip, BASE)
        s.tri(ring[i], ring[j], [0, 0, 0], BASE)
      }
    }
    tongue(0, 0, 1, 0.13)
    for (let i = 0; i < 5; i++) tongue((i / 5) * TAU + 0.3, i % 2 ? 0.95 : 0.75, i % 2 ? 0.42 : 0.55, 0.075)
  },
  // One end of a blade left on a wreck's hub.
  propStub: (s: Shell) => prop(s, 3, true),
  // A boom one metre long up Y: a flat aerofoil with a collar at its root, a cable run and a mount at its tip.
  arm: (s: Shell) => {
    s.at(0, 0, 0, -PI / 2, 0, 0, () =>
      s.loft(
        [
          [-0.5, 0.5, 0.5, -0.5],
          [-0.36, 0.5, 0.5, -0.5],
          [-0.34, 0.4, 0.4, -0.4],
          [0.4, 0.3, 0.36, -0.36],
          [0.42, 0.36, 0.44, -0.44],
          [0.5, 0.36, 0.44, -0.44],
        ],
        {
          shoulder: [0.45, 0.6],
          bilge: [0.45, 0.6],
          seam: 0.16,
          belt: 0.08,
          ink: (zone, z) => (z < -0.34 || z > 0.41 ? STEEL : zone === 'seam' ? DARK : BASE),
        },
      ),
    )
  },
  // A camera one metre in radius looking down -Z: a stepped barrel, a bezel with its bolts, and dark glass.
  lens: (s: Shell) => {
    s.bore(0, 0, 0, [
      [0, -0.62, GLASS],
      [0.72, -0.7, GLASS],
      [0.8, -0.86, STEEL_LT],
      [0.98, -0.86, BASE],
      [1.08, -0.7, BASE],
      [1.08, -0.36, DARK],
      [1.02, -0.32, STEEL],
      [1.02, 0.3, METAL],
      [0.8, 0.62, METAL],
      [0, 0.62],
    ])
    for (let i = 0; i < 6; i++)
      s.block(0.93 * cos((i * TAU) / 6 + 0.5), 0.93 * sin((i * TAU) / 6 + 0.5), -0.86, 0.12, 0.12, 0.08, DARK, 0.02)
  },
  // A sensor band across a nose, in a unit box: a dark faceted window in a thin frame.
  band: (s: Shell) => {
    const row = (y: number, r: number) =>
      Array.from({ length: 7 }, (_, i): [number, number, number] => {
        const a = PI + (i / 6) * PI
        return [0.5 * r * cos(a), y, 0.42 + 0.92 * r * sin(a)]
      })
    const lines = [row(-0.5, 0.94), row(-0.4, 1), row(-0.3, 0.96), row(0.3, 0.96), row(0.4, 1), row(0.5, 0.94)]
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 6; j++)
        s.quad(lines[i][j], lines[i + 1][j], lines[i + 1][j + 1], lines[i][j + 1], i === 2 ? GLASS : STEEL)
  },
  // A tail fin in a unit box: swept back, with a rudder cut into it and a bare tip.
  fin: (s: Shell) => {
    const at = (y: number, z: number, x: number): [number, number, number] => [x, y, z]
    const lead = (y: number) => -0.5 + (y + 0.5) * 0.62,
      trail = (y: number) => 0.34 + (y + 0.5) * 0.16
    for (const [y0, y1, ink] of [
      [-0.5, 0.26, BASE],
      [0.26, 0.31, DARK],
      [0.31, 0.5, STEEL],
    ] as const) {
      const zs = (y: number) => {
        const a = lead(y),
          b = trail(y)
        return [a, a + 0.12, a + (b - a) * 0.66, a + (b - a) * 0.7, b]
      }
      const w = (y: number) => [0.06, 0.5, 0.42, 0.42, 0.12].map((v) => v * (1 - 0.45 * (y + 0.5)))
      const a = zs(y0),
        b = zs(y1),
        u = w(y0),
        v = w(y1)
      for (let i = 0; i < 4; i++) {
        const c = i === 2 ? DARK : ink
        s.quad(at(y0, a[i], u[i]), at(y1, b[i], v[i]), at(y1, b[i + 1], v[i + 1]), at(y0, a[i + 1], u[i + 1]), c)
        s.quad(at(y0, a[i + 1], -u[i + 1]), at(y1, b[i + 1], -v[i + 1]), at(y1, b[i], -v[i]), at(y0, a[i], -u[i]), c)
        if (y1 === 0.5)
          s.quad(at(y1, b[i], v[i]), at(y1, b[i], -v[i]), at(y1, b[i + 1], -v[i + 1]), at(y1, b[i + 1], v[i + 1]), ink)
      }
      s.quad(at(y0, a[0], -u[0]), at(y1, b[0], -v[0]), at(y1, b[0], v[0]), at(y0, a[0], u[0]), ink)
      s.quad(at(y0, a[4], u[4]), at(y1, b[4], v[4]), at(y1, b[4], -v[4]), at(y0, a[4], -u[4]), ink)
    }
  },
  // Landing gear in a unit box: two runners turned up at the front on four braced legs.
  gear: (s: Shell) => {
    s.both((k) => {
      s.tube([k * 0.47, -0.46, -0.36], [k * 0.47, -0.46, 0.5], 0.035, RUBBER)
      s.tube([k * 0.47, -0.46, -0.36], [k * 0.45, -0.3, -0.5], 0.035, RUBBER, 0.02)
      for (const z of [-0.22, 0.26]) {
        s.tube([k * 0.47, -0.44, z], [k * 0.2, 0.5, z * 0.8], 0.028, BASE, 0.036)
        s.block(k * 0.47, -0.42, z, 0.07, 0.14, 0.09, STEEL_LT, 0.012)
      }
      s.tube([k * 0.36, -0.06, -0.2], [k * 0.36, -0.06, 0.24], 0.02, BASE)
    })
  },
}

function prop(s: Shell, n: number, broken = false) {
  s.turn(
    [
      [0, 0.0, STEEL],
      [0.075, 0.002, STEEL_LT],
      [0.078, 0.03, BASE],
      [0.06, 0.066, BASE],
      [0.024, 0.09, BASE],
      [0, 0.094],
    ],
    12,
  )
  // each blade: broad near its root, twisted less towards a tip cut square and marked
  for (let b = 0; b < n; b++)
    s.at(0, 0.022, 0, 0, (b * TAU) / n, 0, () => {
      const cut = broken && !b
      const keys = [
        [0.06, 0.03, 0.62, 0.02],
        [0.14, 0.066, 0.56, 0.018],
        [0.26, 0.062, 0.38, 0.012],
        [0.36, 0.05, 0.27, 0.009],
        [0.4, 0.045, 0.24, 0.008],
        [0.455, 0.03, 0.2, 0.005],
      ].slice(0, cut ? 3 : 6)
      const ring = ([x, c, a, t]: number[]): [number, number, number][] =>
        [
          [c, 0],
          [0.2 * c, t],
          [-c, 0],
          [0.2 * c, -t * 0.4],
        ].map(([z, y]) => [x, y * cos(a) - z * sin(a), y * sin(a) + z * cos(a)])
      for (let i = 0; i + 1 < keys.length; i++) {
        const p = ring(keys[i]),
          q = ring(keys[i + 1])
        for (let j = 0; j < 4; j++) {
          const k = (j + 1) % 4
          s.quad(p[j], q[j], q[k], p[k], i === 4 ? OCHRE : METAL)
        }
      }
      const e = ring(keys[keys.length - 1])
      s.quad(e[0], e[3], e[2], e[1], cut ? DARK : OCHRE)
    })
}

const recipes = { ...shared, ...bodies }
type Name = keyof typeof recipes
export type CrewForm = Name | `${Name}Trim`

/** How big each form is and where its middle sits, for `model` in crewParts.ts to put it back to size. */
export const FIT = new Map<string, { size: [number, number, number]; mid: [number, number, number] }>()
let made: Record<CrewForm, BufferGeometry> | undefined
/** Every form, made once. `fine` is false on phones, with fewer sides to the round ones. */
export function crewForms(fine: boolean) {
  if (made) return made
  const all: Partial<Record<CrewForm, BufferGeometry>> = {}
  for (const name of Object.keys(recipes) as Name[]) {
    const s = new Shell(fine)
    recipes[name](s)
    const { body, trim, size, mid } = s.build()
    all[name] = body
    FIT.set(name, { size, mid })
    if (trim) {
      all[`${name}Trim`] = trim
      FIT.set(name + 'Trim', { size, mid })
    }
  }
  return (made = all as Record<CrewForm, BufferGeometry>)
}
crewForms(!(typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0))
