import { seeded } from '../game/math'

// The picture behind the main menu: grey, with a little painted on it in a few broad strokes. A pale disc, two low
// hills, someone small with a red scarf, and the swarm as flicks of the brush. It is not drawn by the game: this paints
// it once into art/menu.webp and art/menu-tall.webp, which the menu shows (style.css). Open art/paint.html on the
// development server to paint them again.

type P = [x: number, y: number]
type Tone = [r: number, g: number, b: number]

export const grey: Tone = [92, 98, 101]
const pale: Tone = [150, 156, 157],
  deep: Tone = [62, 68, 72],
  dark: Tone = [44, 49, 53],
  red: Tone = [176, 72, 54]

type Pen = Pick<
  CanvasRenderingContext2D,
  | 'beginPath'
  | 'moveTo'
  | 'lineTo'
  | 'stroke'
  | 'fillRect'
  | 'strokeStyle'
  | 'fillStyle'
  | 'lineWidth'
  | 'lineCap'
  | 'lineJoin'
>

const ink = ([r, g, b]: Tone, by: number, a: number) =>
  `rgb(${Math.round(r + by)} ${Math.round(g + by)} ${Math.round(b + by)} / ${a.toFixed(3)})`

/** Paints the whole picture, `w` by `h` pixels. */
export function paintMenu(c: Pen, w: number, h: number, seed = 7) {
  const rnd = seeded(seed),
    u = Math.min(w, h),
    tall = h > w
  c.lineCap = 'butt'
  c.lineJoin = 'round'
  c.fillStyle = ink(grey, 0, 1)
  c.fillRect(0, 0, w, h)

  // One pull of a brush along a line: many bristles, each with its own load of paint, that run dry towards the end.
  const pull = (
    line: P[],
    wide: number,
    tone: Tone,
    load = 0.5,
    dry = 0.25,
    vary = 9,
    shape: (t: number) => number = () => 1,
  ) => {
    const n = Math.max(3, Math.min(90, Math.round(wide / (u * 0.0022))))
    for (let i = 0; i < n; i++) {
      const side = (i + rnd()) / n - 0.5,
        from = rnd() * dry * 0.3,
        to = 1 - Math.pow(rnd(), 2) * dry
      c.strokeStyle = ink(tone, (rnd() - 0.5) * 2 * vary, load * (0.45 + 0.55 * rnd()))
      c.lineWidth = (wide / n) * (1.1 + 1.3 * rnd())
      const wander = (rnd() - 0.5) * wide * 0.05
      c.beginPath()
      const steps = 14
      for (let k = 0; k <= steps; k++) {
        const way = from + (to - from) * (k / steps),
          t = way * (line.length - 1),
          out = side * wide * shape(way) + wander * way,
          j = Math.min(line.length - 2, Math.floor(t)),
          f = t - j,
          [ax, ay] = line[j],
          [bx, by] = line[j + 1],
          d = Math.hypot(bx - ax, by - ay) || 1
        const x = ax + (bx - ax) * f - ((by - ay) / d) * out,
          y = ay + (by - ay) * f + ((bx - ax) / d) * out
        if (k) c.lineTo(x, y)
        else c.moveTo(x, y)
      }
      c.stroke()
    }
  }
  // A curve through a few points, near enough.
  const bend = (...p: P[]) => {
    const out: P[] = []
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[Math.max(0, i - 1)],
        b = p[i],
        d = p[i + 1],
        e = p[Math.min(p.length - 1, i + 2)]
      for (let k = 0; k < 8; k++) {
        const t = k / 8
        out.push(
          [0, 1].map(
            (q) =>
              0.5 *
              (2 * b[q] +
                (d[q] - a[q]) * t +
                (2 * a[q] - 5 * b[q] + 4 * d[q] - e[q]) * t * t +
                (3 * b[q] - a[q] - 3 * d[q] + e[q]) * t * t * t),
          ) as P,
        )
      }
    }
    return [...out, p[p.length - 1]]
  }

  // The wash: wide level strokes, hardly lighter or darker than the grey they lie on.
  for (let i = 0; i < 26; i++) {
    const y = (i / 25) * h + (rnd() - 0.5) * u * 0.05,
      x = (rnd() - 0.4) * w * 0.7,
      long = w * (0.5 + 0.6 * rnd())
    pull(
      bend([x, y], [x + long * 0.5, y + (rnd() - 0.5) * u * 0.05], [x + long, y + (rnd() - 0.5) * u * 0.05]),
      u * (0.07 + 0.07 * rnd()),
      rnd() < 0.5 ? pale : deep,
      0.075,
      0.6,
      5,
    )
  }

  // The disc, laid on in level strokes.
  const sun: P = tall ? [w * 0.64, h * 0.2] : [w * 0.72, h * 0.34],
    r = u * (tall ? 0.15 : 0.16)
  for (let pass = 0; pass < 3; pass++)
    for (let k = 0; k < 74; k++) {
      const y = ((k + rnd()) / 74) * 2 - 1,
        half = r * Math.sqrt(Math.max(0, 1 - y * y)) * (0.97 + 0.05 * rnd() - 0.12 * Math.pow(rnd(), 6)),
        tilt = (rnd() - 0.5) * r * 0.05
      if (half < r * 0.05) continue
      pull(
        bend(
          [sun[0] - half, sun[1] + y * r + tilt],
          [sun[0], sun[1] + y * r - r * 0.02],
          [sun[0] + half, sun[1] + y * r - tilt],
        ),
        r * 0.045,
        pale,
        0.3,
        0.03,
        9,
      )
    }

  // The hills, the far one lighter.
  const foot = tall ? h * 0.455 : h * 0.79
  const hill = (points: P[], tone: Tone, load: number, rows: number) => {
    const edge = bend(...points)
    // From the ridge down, each stroke following the last and lying flatter.
    for (let k = 0; k < rows; k++) {
      const flat = Math.min(1, k / 8),
        low = edge.reduce((n, p) => Math.max(n, p[1]), 0)
      pull(
        edge.map(([x, y]) => [x, y + (low - y) * flat * 0.9 + u * (0.036 + 0.056 * k)] as P),
        u * 0.082,
        tone,
        load,
        0.02,
        6,
      )
    }
  }
  const crest = foot + u * 0.045,
    stand = tall ? 0.6 : 0.7
  hill(
    [
      [-0.06 * w, foot + u * 0.03],
      [w * 0.2, foot - u * 0.03],
      [w * 0.45, foot + u * 0.015],
      [w * 0.66, foot - u * 0.02],
      [w * 0.85, foot - u * 0.1],
      [w * 1.06, foot - u * 0.13],
    ],
    deep,
    0.36,
    10,
  )
  hill(
    [
      [-0.06 * w, foot + u * 0.2],
      [w * 0.25, foot + u * 0.17],
      [w * 0.5, foot + u * 0.09],
      [w * stand, crest],
      [w * 0.88, crest + u * 0.05],
      [w * 1.06, crest + u * 0.03],
    ],
    dark,
    0.62,
    tall ? 20 : 8,
  )

  // Someone on the near one, looking out: legs, coat, hood, and the scarf blown back.
  const at: P = [w * stand, crest + u * 0.006],
    s = u * 0.11
  const part = (x: number, y: number, X: number, Y: number, wide: number, tone: Tone, shape?: (t: number) => number) =>
    pull(
      [
        [at[0] + x * s, at[1] - y * s],
        [at[0] + X * s, at[1] - Y * s],
      ],
      wide * s,
      tone,
      0.95,
      0,
      5,
      shape,
    )
  part(-0.06, 0.4, -0.1, -0.04, 0.1, dark)
  part(0.07, 0.4, 0.1, -0.04, 0.1, dark)
  // The coat widens to its hem, and the hood is round.
  part(0, 0.86, 0.01, 0.24, 0.42, dark, (t) => 0.5 + 0.5 * t)
  part(0.01, 1.1, 0, 0.8, 0.25, dark, (t) => Math.sqrt(Math.max(0.05, 1 - Math.pow(2 * t - 0.95, 2))))
  const loose = bend([0.13, 0.85], [-0.12, 0.84], [-0.45, 0.97], [-0.8, 0.86], [-1.2, 0.97]).map(
    ([x, y]) => [at[0] + x * s, at[1] - y * s] as P,
  )
  pull(loose, 0.17 * s, red, 0.95, 0.25, 12, (t) => 0.8 + 0.5 * t)
  pull(
    loose.slice(6, 22).map(([x, y], i) => [x, y + i * 0.022 * s] as P),
    0.12 * s,
    red,
    0.9,
    0.3,
    14,
  )

  // The swarm: a dab for the body, thin arms, and a rotor over the end of each. The near ones are larger and darker.
  const field: P = tall ? [w * 0.5, h * 0.21] : [w * 0.74, h * 0.31]
  const placed: [number, number, number][] = []
  for (let i = 0; i < 200 && placed.length < (tall ? 15 : 17); i++) {
    const near = Math.pow(rnd(), 1.7),
      z = u * (0.01 + 0.027 * near),
      x = field[0] + (rnd() - 0.5) * (tall ? w * 0.92 : w * 0.5),
      y = field[1] + (rnd() - 0.5) * (tall ? h * 0.3 : h * 0.46)
    if (placed.some(([X, Y, Z]) => Math.hypot(X - x, (Y - y) * 1.5) < 2.6 * (z + Z))) continue
    placed.push([x, y, z])
    const tip = (rnd() - 0.5) * 0.3,
      tone = near > 0.3 ? dark : deep
    const dab = (a: number, b: number, A: number, B: number, wide: number, shape?: (t: number) => number) =>
      pull(
        [
          [x + (a - b * tip) * z, y + (b + a * tip) * z],
          [x + (A - B * tip) * z, y + (B + A * tip) * z],
        ],
        wide * z,
        tone,
        0.9,
        0.1,
        5,
        shape,
      )
    const oval = (t: number) => Math.sqrt(Math.max(0.1, 1 - Math.pow(2 * t - 1, 2)))
    dab(-0.45, 0.08, 0.45, 0.08, 0.62, oval)
    dab(-1.3, -0.02, 1.3, -0.02, 0.12)
    // The far pair of rotors, higher and smaller, then the near pair.
    for (const k of [-1, 1]) {
      dab(k * 0.8 - 0.42, -0.42, k * 0.8 + 0.42, -0.42, 0.15, oval)
      dab(k * 0.72, -0.4, k * 0.4, 0, 0.09)
      dab(k * 1.35 - 0.62, -0.2, k * 1.35 + 0.62, -0.2, 0.2, oval)
      dab(k * 1.3, -0.18, k * 1.3, 0.1, 0.12)
      dab(k * 0.3, 0.3, k * 0.42, 0.62, 0.09)
    }
  }
}
