// The workshop the game's sounds are made in: plain arithmetic on arrays of samples, no Web Audio at all.
//
// A one-shot built out of live oscillators costs twenty nodes every time it is heard and can only be what an
// oscillator and a filter can be. Forged once into a buffer it can be anything that can be computed: struck
// plates and strings that ring by their own modes, a comb for a barrel, grains for rain and shingle, drive that
// glues the layers. Played back it is one source. The same samples come out in a browser and in the tests.
//
//   Kit     the tools, at one sample rate: sources, envelopes, filters, resonators, drive, mixing
//   Curve   a number, or breakpoints as a flat list (time, value, time, value) counted from the start of the sound
export const { abs, cos, exp, floor, max, min, PI, sin, sqrt, tanh, log2 } = Math
/** `Math.random`, looked up at each call so that a test can give every sound a fixed seed. */
export const random = () => Math.random()
export const rnd = (a: number, b: number) => a + random() * (b - a)
export const pick = <T>(list: readonly T[]) => list[floor(random() * list.length)]
/** A value a little off each time, by up to this many octaves either way. */
export const vary = (octaves: number) => 2 ** rnd(-octaves, octaves)

export type Buf = Float32Array
export type Curve = number | number[]
export type Colour = 'white' | 'pink' | 'brown'
export type Shape = 'sine' | 'saw' | 'square' | 'tri'
/** One sound: a single channel that the mix places, or two that are already a picture of their own. */
export type Shot = Buf | [Buf, Buf]
/** A ringing mode of something struck: its pitch, how hard, and the seconds it takes to fall by 1/e. */
export type Mode = [hz: number, level: number, tau: number]

export class Kit {
  constructor(readonly sr: number) {}

  n(seconds: number) {
    return max(1, floor(seconds * this.sr))
  }
  buf(seconds: number): Buf {
    return new Float32Array(this.n(seconds))
  }

  // ───────────────────────────── curves ─────────────────────────────

  /**
   * A curve as one value a sample. Between breakpoints pitch moves by ratio (`bend`), the way the ear hears
   * it, and level moves in a straight line. Before the first point and after the last it holds.
   */
  curve(n: number, c: Curve, bend = false): Buf {
    const out = new Float32Array(n)
    if (typeof c === 'number') return out.fill(c)
    // A segment at a time, each sample a step on from the last: nothing is raised to a power per sample.
    const sr = this.sr
    let i = 0
    for (const end = min(n, floor(c[0] * sr) + 1); i < end; i++) out[i] = c[1]
    for (let seg = 0; seg + 2 < c.length && i < n; seg += 2) {
      const t0 = c[seg],
        a = c[seg + 1],
        b = c[seg + 3],
        span = (c[seg + 2] - t0) * sr,
        end = min(n, max(i, Math.ceil(c[seg + 2] * sr))),
        k = (i - t0 * sr) / span
      if (end === i) continue
      if (bend && a > 0 && b > 0) {
        const step = (b / a) ** (1 / span)
        for (let v = a * (b / a) ** k; i < end; i++, v *= step) out[i] = v
      } else {
        const step = (b - a) / span
        for (let v = a + (b - a) * k; i < end; i++, v += step) out[i] = v
      }
    }
    for (const last = c[c.length - 1]; i < n; i++) out[i] = last
    return out
  }

  // ───────────────────────────── sources ─────────────────────────────

  noise(seconds: number, colour: Colour = 'white'): Buf {
    const x = this.buf(seconds)
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      walk = 0
    for (let i = 0; i < x.length; i++) {
      const w = random() * 2 - 1
      if (colour === 'white') x[i] = w
      else if (colour === 'pink') {
        b0 = 0.99765 * b0 + w * 0.099046
        b1 = 0.963 * b1 + w * 0.2965164
        b2 = 0.57 * b2 + w * 1.0526913
        x[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2
      } else x[i] = walk = (walk + 0.06 * w) / 1.02
    }
    return x
  }

  /**
   * An oscillator whose pitch may move. The saw and the square have their corners rounded (polyBLEP), so a
   * sweep through two or three kilohertz does not fold back down as grit that was never asked for.
   */
  osc(seconds: number, shape: Shape, hz: Curve, phase = random()): Buf {
    const x = this.buf(seconds),
      f = this.curve(x.length, hz, true),
      sr = this.sr
    let p = phase % 1
    const blep = (t: number, dt: number) => {
      if (t < dt) {
        const u = t / dt
        return u + u - u * u - 1
      }
      if (t > 1 - dt) {
        const u = (t - 1) / dt
        return u * u + u + u + 1
      }
      return 0
    }
    let tri = 0
    for (let i = 0; i < x.length; i++) {
      const dt = min(0.45, f[i] / sr)
      if (shape === 'sine') x[i] = sin(2 * PI * p)
      else if (shape === 'saw') x[i] = 2 * p - 1 - blep(p, dt)
      else {
        const sq = (p < 0.5 ? 1 : -1) + blep(p, dt) - blep((p + 0.5) % 1, dt)
        if (shape === 'square') x[i] = sq
        else {
          // A triangle is the square, summed.
          tri = 0.999 * tri + 4 * dt * sq
          x[i] = tri
        }
      }
      p += dt
      if (p >= 1) p -= 1
    }
    return x
  }

  /**
   * Something struck: each mode is a sine that dies away on its own. `bend` slides every mode by this ratio
   * over the first `over` seconds (a plate tightening, a shell cooling).
   */
  modes(seconds: number, list: Mode[], bend = 1, over = 0.05): Buf {
    const x = this.buf(seconds),
      sr = this.sr
    for (const [hz, level, tau] of list) {
      if (hz >= sr * 0.46) continue
      const len = min(x.length, floor(tau * 7 * sr))
      let p = random()
      for (let i = 0; i < len; i++) {
        const t = i / sr,
          k = bend === 1 ? 1 : bend ** max(0, 1 - t / over)
        x[i] += level * sin(2 * PI * p) * exp(-t / tau)
        p += (hz * k) / sr
      }
    }
    return x
  }

  /**
   * A plucked string (Karplus and Strong): a burst of noise going round a delay as long as one period, a
   * little duller each time round. `bright` is 0 to 1; `tau` is roughly how long it rings.
   */
  pluck(seconds: number, hz: number, bright = 0.5, tau = 1.2): Buf {
    const x = this.buf(seconds),
      sr = this.sr,
      // Loss a turn, from the time asked for; and the dulling, more of it for a darker string.
      keep = exp(-1 / (tau * hz)),
      blend = 0.5 + 0.5 * bright,
      // The dulling is itself a part of a sample of delay; the string is cut that much shorter to stay in tune.
      period = sr / hz - (1 - blend),
      len = Math.ceil(period),
      frac = len - period,
      line = new Float32Array(len + 2)
    let was = 0
    for (let i = 0; i < len; i++) {
      // The pluck itself: noise, smoothed more for a soft finger than for a nail.
      was += (random() * 2 - 1 - was) * (0.25 + 0.75 * bright)
      line[i] = was
    }
    let at = 0,
      prev = 0,
      all = 0
    for (let i = 0; i < x.length; i++) {
      const next = (at + 1) % len,
        // A fraction of a sample of delay keeps the string in tune (an all-pass would be truer; this is enough).
        s = line[at] * (1 - frac) + line[next] * frac
      x[i] = s
      const y = keep * (blend * s + (1 - blend) * prev)
      prev = s
      // Take out what would otherwise build up as a standing offset.
      all += (y - all) * 0.0005
      line[at] = y - all
      at = next
    }
    return x
  }

  /**
   * Add a pure tone into a buffer, cheaply (no sine is computed after the first two samples). Given a whole
   * number of `cycles` in the buffer, so that a loop of it has no seam.
   */
  tone(into: Buf, cycles: number, level: number, phase = random() * 2 * PI) {
    const w = (2 * PI * cycles) / into.length,
      c = 2 * cos(w)
    let y1 = sin(phase - w),
      y2 = sin(phase - 2 * w)
    for (let i = 0; i < into.length; i++) {
      const y = c * y1 - y2
      into[i] += level * y
      y2 = y1
      y1 = y
    }
    return into
  }

  // ───────────────────────────── shaping (each changes the buffer it is given and returns it) ─────────────────────────────

  gain(x: Buf, g: number) {
    for (let i = 0; i < x.length; i++) x[i] *= g
    return x
  }
  /** Multiply by a level curve. */
  env(x: Buf, c: Curve) {
    if (typeof c === 'number') return this.gain(x, c)
    const e = this.curve(x.length, c)
    for (let i = 0; i < x.length; i++) x[i] *= e[i]
    return x
  }
  /** The shape of anything struck: up in `attack` seconds from `at`, then dying by 1/e every `tau`. Silent before. */
  hit(x: Buf, tau: number, attack = 0.001, at = 0) {
    const sr = this.sr,
      a = floor(at * sr),
      up = max(1, attack * sr)
    for (let i = 0; i < x.length; i++) {
      const k = i - a
      x[i] *= k < 0 ? 0 : k < up ? k / up : exp(-(k - up) / (tau * sr))
    }
    return x
  }
  /** A swell and a fall: up over `rise` seconds on a curve, held, and down over `fall`. */
  swell(x: Buf, rise: number, fall: number, power = 2) {
    const sr = this.sr,
      n = x.length,
      up = rise * sr,
      down = fall * sr
    for (let i = 0; i < n; i++) {
      const a = i < up ? (i / up) ** power : 1,
        b = n - i < down ? ((n - i) / down) ** 1.5 : 1
      x[i] *= a * b
    }
    return x
  }
  /** Short fades at both ends, so that nothing starts or stops mid-wave. */
  edges(x: Buf, seconds = 0.004) {
    const k = min(floor(x.length / 2), this.n(seconds))
    for (let i = 0; i < k; i++) {
      x[i] *= i / k
      x[x.length - 1 - i] *= i / k
    }
    return x
  }

  /**
   * A state-variable filter (Zavalishin's), which stays well behaved while its pitch is swept. `q` is the
   * resonance: 0.7 is flat, 5 rings.
   */
  private svf(x: Buf, hz: Curve, q: number, take: 0 | 1 | 2) {
    const sr = this.sr,
      f = typeof hz === 'number' ? undefined : this.curve(x.length, hz, true),
      k = 1 / max(0.05, q)
    let ic1 = 0,
      ic2 = 0,
      g = 0,
      a1 = 0,
      a2 = 0,
      a3 = 0
    const set = (v: number) => {
      g = Math.tan((PI * min(v, sr * 0.46)) / sr)
      a1 = 1 / (1 + g * (g + k))
      a2 = g * a1
      a3 = g * a2
    }
    set(typeof hz === 'number' ? hz : hz[1])
    for (let i = 0; i < x.length; i++) {
      if (f && (i & 7) === 0) set(f[i])
      const v3 = x[i] - ic2,
        v1 = a1 * ic1 + a2 * v3,
        v2 = ic2 + a2 * ic1 + a3 * v3
      ic1 = 2 * v1 - ic1
      ic2 = 2 * v2 - ic2
      x[i] = take === 0 ? v2 : take === 1 ? v1 : x[i] - k * v1 - v2
    }
    return x
  }
  lp(x: Buf, hz: Curve, q = 0.7) {
    return this.svf(x, hz, q, 0)
  }
  /** A band: what gets through is as loud at its centre whatever the resonance. */
  bp(x: Buf, hz: Curve, q = 1) {
    return this.gain(this.svf(x, hz, q, 1), 1 / max(0.05, q))
  }
  /** A band that rings: its peak grows with the resonance, as a struck pipe does. */
  ring(x: Buf, hz: Curve, q = 8) {
    return this.svf(x, hz, q, 1)
  }
  hp(x: Buf, hz: Curve, q = 0.7) {
    return this.svf(x, hz, q, 2)
  }

  /** Soft saturation. `amount` 1 barely touches it; 6 is crushed. Level in is roughly level out. */
  drive(x: Buf, amount: number) {
    const k = 1 / tanh(amount)
    for (let i = 0; i < x.length; i++) x[i] = tanh(x[i] * amount) * k
    return x
  }
  /**
   * A comb: the sound fed back on itself one period later, duller each time. A barrel, a pipe, a hollow.
   * `feedback` under 1; `damp` 0 (bright) to 1 (dull).
   */
  comb(x: Buf, hz: number, feedback: number, damp = 0.3) {
    const len = max(2, Math.round(this.sr / hz)),
      line = new Float32Array(len)
    let at = 0,
      low = 0
    for (let i = 0; i < x.length; i++) {
      const back = line[at]
      low += (back - low) * (1 - damp)
      const y = x[i] + low * feedback
      line[at] = y
      x[i] = y
      at = (at + 1) % len
    }
    return x
  }
  /** Tremble: the level shaken at `hz`, by `depth` (0 to 1). A square shake is a judder. */
  shake(x: Buf, hz: Curve, depth: number, square = false) {
    const f = this.curve(x.length, hz, true),
      sr = this.sr
    let p = random()
    for (let i = 0; i < x.length; i++) {
      const s = sin(2 * PI * p),
        w = square ? (s > 0 ? 1 : -1) : s
      x[i] *= 1 - depth * (0.5 - 0.5 * w)
      p += f[i] / sr
    }
    return x
  }
  /** The loudest sample becomes `peak`. */
  norm(x: Buf, peak = 1) {
    let top = 0
    for (let i = 0; i < x.length; i++) top = max(top, abs(x[i]))
    return top > 0 ? this.gain(x, peak / top) : x
  }
  /** The tail folded over the head, so that a loop of it has no seam. Returns a buffer shorter by `seconds`. */
  seamless(x: Buf, seconds = 0.25) {
    const fade = min(floor(x.length / 3), this.n(seconds)),
      n = x.length - fade,
      out = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      if (i < fade) {
        const k = i / fade
        // Equal power: the two halves are not alike, so their powers add.
        out[i] = x[i] * sqrt(k) + x[n + i] * sqrt(1 - k)
      } else out[i] = x[i]
    }
    return out
  }

  // ───────────────────────────── putting together ─────────────────────────────

  /** Add `part` into `into`, starting `at` seconds in, at `level`. What runs past the end is dropped. */
  add(into: Buf, part: Buf, at = 0, level = 1) {
    const a = floor(at * this.sr),
      n = min(part.length, into.length - a)
    for (let i = max(0, -a); i < n; i++) into[a + i] += part[i] * level
    return into
  }
  /** A buffer of `seconds` with these parts in it: each is a buffer, or `[buffer, at, level]`. */
  sum(seconds: number, ...parts: (Buf | [Buf, number?, number?])[]) {
    const out = this.buf(seconds)
    for (const p of parts) {
      if (p instanceof Float32Array) this.add(out, p)
      else this.add(out, p[0], p[1] ?? 0, p[2] ?? 1)
    }
    return out
  }
  /**
   * A scatter of tiny sounds: `count` of them between `from` and `to` seconds, each made by `grain` (given how
   * far through the scatter it falls, 0 to 1) and added at its own level.
   */
  scatter(
    into: Buf,
    count: number,
    from: number,
    to: number,
    grain: (k: number) => Buf,
    level: (k: number) => number = () => 1,
    early = 1,
  ) {
    for (let i = 0; i < count; i++) {
      // `early` above 1 crowds them towards the start, as bits falling after a blast do.
      const k = random() ** early
      this.add(into, grain(k), from + (to - from) * k, level(k))
    }
    return into
  }
}

/** A drop, a pebble, a spark: one tiny ping that dies in a few thousandths of a second. */
export function ping(k: Kit, hz: number, tau: number, grit = 0): Buf {
  const n = k.n(tau * 6),
    x = new Float32Array(n),
    sr = k.sr
  let p = random()
  for (let i = 0; i < n; i++) {
    x[i] = (sin(2 * PI * p) + grit * (random() * 2 - 1)) * exp(-i / (tau * sr)) * min(1, i / 3)
    p += min(hz, sr * 0.45) / sr
  }
  return x
}

// ───────────────────────────── parts that many sounds share ─────────────────────────────

/** The edge of an impact: a few thousandths of a second of noise in one band. */
export const crack = (k: Kit, hz: number, tau: number, q = 1, colour: 'white' | 'pink' = 'white') =>
  k.hit(k.bp(k.noise(tau * 7 + 0.004, colour), hz, q), tau, 0.0004)
/** The weight of one: a low note that drops as it dies. */
export const thud = (k: Kit, from: number, to: number, tau: number, drive = 1.4, attack = 0.0015) =>
  k.drive(k.hit(k.osc(tau * 10 + 0.01, 'sine', [0, from, tau * 1.6, to], 0), tau, attack), drive)
/**
 * Something hard, struck: a tap of noise let ring in each of its modes. Unlike a sum of sines every blow is a
 * little different, and the start of it is a knock and not a note.
 */
export function struck(k: Kit, seconds: number, list: Mode[], tap = 0.0015): Buf {
  const out = k.buf(seconds),
    blow = k.hit(k.noise(tap * 8 + 0.002), tap, 0.0002)
  for (const [hz, level, tau] of list) {
    if (hz > k.sr * 0.42) continue
    const part = k.buf(min(seconds, tau * 7))
    part.set(blow.subarray(0, min(blow.length, part.length)))
    // A band that rings for `tau` seconds is this sharp.
    k.add(out, k.ring(part, hz, max(2, PI * hz * tau)), 0, (level * 14) / max(2, PI * hz * tau) ** 0.5)
  }
  return out
}
/** A small piece of metal: a bolt, a buckle, a plate. Its modes are not a chord, which is what makes it metal. */
export const clink = (k: Kit, hz: number, tau: number, level = 1): Buf =>
  struck(k, tau * 6, [
    [hz, level, tau],
    [hz * rnd(1.4, 1.53), level * 0.6, tau * 0.7],
    [hz * rnd(2.0, 2.2), level * 0.45, tau * 0.5],
    [hz * rnd(2.5, 2.75), level * 0.3, tau * 0.4],
    [hz * rnd(3.7, 4.1), level * 0.15, tau * 0.25],
  ])
