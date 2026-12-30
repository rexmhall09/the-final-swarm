// Renders the game's synthesized sound offline, with a small Web Audio stand-in, and measures it.
// Bun has no Web Audio, so the stand-in below implements just the nodes `audio.ts` uses (gain, oscillator,
// looping buffers, biquads, waveshapers, a panner, a compressor, a convolver that is left out) at a low
// sample rate, one block at a time. Nothing here is a browser: levels are close, not exact, and the
// reverb tail is not rendered. `AUDIO_REPORT=1 bun test src/audio/audio.test.ts` prints the tables.
import { expect, test as bunTest } from 'bun:test'
import type { Vector3 } from 'three'
import { Mix, type Mood } from './audio'
import { LEVELS } from './audioCues'
import { Kit } from './audioForge'
import { clearRecordings, FAMILIES, type Family, setRecordings } from './audioSamples'
import { degree, KEYS } from './audioScore'
import { EVENTS } from './audioWorld'
import { Area } from '../game/ids'
import type { Cue, Sound } from '../game/session'

// The game's weather, waves, gusts and tune are chance (`Math.random`). Every test here starts from its own seed,
// taken from its name, so that it renders the same sound whatever ran before it and however often it is run.
// `AUDIO_SEED=7 bun test src/audio/audio.test.ts` shifts them all, to look for a limit that only one seed hits.
// Nothing is left behind: the real `Math.random` is put back when the test ends, and no default timeout is set.
const SEED = Number(process.env.AUDIO_SEED ?? 0) >>> 0
function sower(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const nameSeed = (name: string) =>
  [...name].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261 ^ SEED)
/** Run `fn` with chance fixed to `seed`, and give the real thing back after, whatever happens. */
function sown<T>(seed: number, fn: () => T): T {
  const real = Math.random
  Math.random = sower(seed)
  try {
    return fn()
  } finally {
    Math.random = real
  }
}
/**
 * Each render is a few seconds of sound one block at a time: two to six seconds alone, so a machine that is busy
 * can pass bun's five. These tests (and only these, not the rest of the suite) may take thirty.
 */
const test = (name: string, fn: () => void, limit = 240000) => bunTest(name, () => sown(nameSeed(name), fn), limit)

const SR = 22050,
  BLOCK = 128,
  REPORT = !!process.env.AUDIO_REPORT,
  FULL = !!process.env.AUDIO_FULL
const { abs, exp, log10, max, min, PI, sin, cos, sqrt, floor, pow } = Math
const random = () => Math.random()
const rnd = (a: number, b: number) => a + random() * (b - a)

type Frame = { l: Float32Array; r: Float32Array }
type Ev = { type: 'set' | 'lin' | 'exp' | 'target'; t: number; v: number; tc: number; from: number }

function finite(v: number, what: string) {
  if (!Number.isFinite(v)) throw new TypeError(`${what} must be finite, got ${v}`)
  return v
}

class FParam {
  events: Ev[] = []
  mods = new Set<FNode>()
  constructor(public intrinsic: number) {}
  get value() {
    return this.intrinsic
  }
  set value(v: number) {
    this.intrinsic = finite(v, 'value')
  }
  private add(e: Ev) {
    finite(e.v, 'value')
    finite(e.t, 'time')
    if (e.t < 0) throw new RangeError('negative time')
    let i = this.events.length
    while (i > 0 && this.events[i - 1].t > e.t) i--
    this.events.splice(i, 0, e)
    return this
  }
  setValueAtTime(v: number, t: number) {
    return this.add({ type: 'set', t, v, tc: 0, from: 0 })
  }
  linearRampToValueAtTime(v: number, t: number) {
    return this.add({ type: 'lin', t, v, tc: 0, from: 0 })
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    if (!(v > 0)) throw new RangeError('exponential ramp to ' + v)
    return this.add({ type: 'exp', t, v, tc: 0, from: 0 })
  }
  setTargetAtTime(v: number, t: number, tc: number) {
    if (!(tc >= 0)) throw new RangeError('time constant')
    return this.add({ type: 'target', t, v, tc: max(tc, 1e-4), from: this.at(t) })
  }
  cancelScheduledValues(t: number) {
    this.events = this.events.filter((e) => e.t < t)
    return this
  }
  at(t: number) {
    const ev = this.events
    let i = -1
    while (i + 1 < ev.length && ev[i + 1].t <= t) i++
    const prev = i >= 0 ? ev[i] : undefined,
      next = ev[i + 1]
    const base = !prev
      ? this.intrinsic
      : prev.type === 'target'
        ? prev.v + (prev.from - prev.v) * exp(-(t - prev.t) / prev.tc)
        : prev.v
    if (next && (next.type === 'lin' || next.type === 'exp')) {
      const t0 = prev ? prev.t : 0,
        k = next.t > t0 ? min(1, (t - t0) / (next.t - t0)) : 1
      if (next.type === 'lin') return base + (next.v - base) * k
      return base > 0 ? base * pow(next.v / base, k) : base
    }
    return base
  }
  render(b: number, out: Float32Array) {
    const t0 = (b * BLOCK) / SR,
      t1 = t0 + BLOCK / SR
    const quiet = !this.events.some((e) => e.t >= t0 - 1 / SR && e.t <= t1) && !this.moving(t0)
    if (quiet) out.fill(this.at(t0))
    else for (let i = 0; i < BLOCK; i++) out[i] = this.at(t0 + i / SR)
    for (const m of this.mods) {
      const f = m.pull(b)
      for (let i = 0; i < BLOCK; i++) out[i] += f.l[i]
    }
    return out
  }
  private moving(t: number) {
    const ev = this.events
    let i = -1
    while (i + 1 < ev.length && ev[i + 1].t <= t) i++
    if (i >= 0 && ev[i].type === 'target' && abs(ev[i].v - ev[i].from) > 1e-9) return true
    const next = ev[i + 1]
    return !!next && (next.type === 'lin' || next.type === 'exp')
  }
}

const frame = (): Frame => ({ l: new Float32Array(BLOCK), r: new Float32Array(BLOCK) })

class FNode {
  inputs = new Set<FNode>()
  targets = new Set<FNode | FParam>()
  private o?: Frame
  private i?: Frame
  get out() {
    return (this.o ??= frame())
  }
  get inp() {
    return (this.i ??= frame())
  }
  seen = -1
  channelCount = 2
  channelCountMode = 'max'
  connect<T extends FNode | FParam>(to: T) {
    this.targets.add(to)
    if (to instanceof FParam) to.mods.add(this)
    else to.inputs.add(this)
    return to
  }
  disconnect() {
    for (const t of this.targets) {
      if (t instanceof FParam) t.mods.delete(this)
      else t.inputs.delete(this)
    }
    this.targets.clear()
  }
  pull(b: number): Frame {
    if (this.seen !== b) {
      this.seen = b
      this.inp.l.fill(0)
      this.inp.r.fill(0)
      for (const n of this.inputs) {
        const f = n.pull(b)
        for (let i = 0; i < BLOCK; i++) {
          this.inp.l[i] += f.l[i]
          this.inp.r[i] += f.r[i]
        }
      }
      this.process(b)
    }
    return this.out
  }
  process(_b: number) {
    this.out.l.set(this.inp.l)
    this.out.r.set(this.inp.r)
  }
}

class FGain extends FNode {
  gain = new FParam(1)
  private g = new Float32Array(BLOCK)
  process(b: number) {
    this.gain.render(b, this.g)
    for (let i = 0; i < BLOCK; i++) {
      this.out.l[i] = this.inp.l[i] * this.g[i]
      this.out.r[i] = this.inp.r[i] * this.g[i]
    }
  }
}

class FSource extends FNode {
  t0 = -1
  t1 = Infinity
  constructor(readonly home: FContext) {
    super()
    home.sources.add(this)
  }
  start(when = 0) {
    if (this.t0 >= 0) throw new Error('start twice')
    this.t0 = finite(when, 'when')
  }
  stop(when = 0) {
    this.t1 = finite(when, 'when')
  }
  on(i: number, b: number) {
    const t = (b * BLOCK + i) / SR
    return this.t0 >= 0 && t >= this.t0 && t < this.t1
  }
}

class FOsc extends FSource {
  type = 'sine'
  frequency = new FParam(440)
  detune = new FParam(0)
  phase = 0
  private f = new Float32Array(BLOCK)
  private d = new Float32Array(BLOCK)
  process(b: number) {
    this.frequency.render(b, this.f)
    this.detune.render(b, this.d)
    for (let i = 0; i < BLOCK; i++) {
      if (this.d[i]) this.f[i] *= pow(2, this.d[i] / 1200)
      let s = 0
      if (this.on(i, b)) {
        const p = this.phase
        s =
          this.type === 'sine'
            ? sin(2 * PI * p)
            : this.type === 'square'
              ? p < 0.5
                ? 1
                : -1
              : this.type === 'sawtooth'
                ? 2 * p - 1
                : 4 * abs(p - 0.5) - 1
        this.phase = (p + abs(this.f[i]) / SR) % 1
      }
      this.out.l[i] = this.out.r[i] = s
    }
  }
}

class FBuf {
  constructor(
    readonly numberOfChannels: number,
    readonly length: number,
    readonly sampleRate: number,
  ) {
    this.data = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
  }
  data: Float32Array[]
  get duration() {
    return this.length / this.sampleRate
  }
  getChannelData(c: number) {
    return this.data[c]
  }
}

class FBufferSource extends FSource {
  buffer: FBuf | null = null
  loop = false
  playbackRate = new FParam(1)
  offset = 0
  private pos = -1
  private rate = new Float32Array(BLOCK)
  start(when = 0, offset = 0) {
    super.start(when)
    this.offset = offset
    // A buffer that does not loop ends by itself, heard or not, as it does in a browser.
    if (this.buffer && !this.loop)
      this.t1 = min(this.t1, when + (this.buffer.duration - offset) / max(0.01, this.playbackRate.value))
  }
  stop(when = 0) {
    this.t1 = min(this.t1, finite(when, 'when'))
  }
  process(b: number) {
    const buf = this.buffer
    this.playbackRate.render(b, this.rate)
    for (let i = 0; i < BLOCK; i++) {
      let l = 0,
        r = 0
      if (buf && this.on(i, b)) {
        // A buffer has its own rate (the rumbles are forged at half the context's), and may be retuned.
        if (this.pos < 0) this.pos = this.offset * buf.sampleRate + ((b * BLOCK + i) / SR - this.t0) * buf.sampleRate
        const n = buf.length,
          k = floor(this.pos),
          f = this.pos - k,
          j0 = this.loop ? ((k % n) + n) % n : k,
          j1 = this.loop ? (j0 + 1) % n : k + 1,
          left = buf.data[0],
          right = buf.data[buf.numberOfChannels > 1 ? 1 : 0]
        if (j0 < n) {
          l = left[j0] + ((j1 < n ? left[j1] : 0) - left[j0]) * f
          r = right[j0] + ((j1 < n ? right[j1] : 0) - right[j0]) * f
        } else if (!this.loop) this.t1 = min(this.t1, (b * BLOCK + i) / SR)
        this.pos += (this.rate[i] * buf.sampleRate) / SR
      }
      this.out.l[i] = l
      this.out.r[i] = r
    }
  }
}

class FBiquad extends FNode {
  type = 'lowpass'
  frequency = new FParam(350)
  Q = new FParam(1)
  gain = new FParam(0)
  private z = [0, 0, 0, 0] // l1, l2, r1, r2
  process(b: number) {
    const f = min(this.frequency.render(b, new Float32Array(BLOCK))[0], SR * 0.45),
      qp = this.Q.render(b, new Float32Array(BLOCK))[0],
      w = (2 * PI * max(1, f)) / SR,
      cw = cos(w),
      sw = sin(w)
    const resonant = this.type === 'lowpass' || this.type === 'highpass',
      q = resonant ? pow(10, qp / 20) : max(0.0001, qp),
      alpha = sw / (2 * q)
    let b0 = 1,
      b1 = 0,
      b2 = 0,
      a0 = 1,
      a1 = 0,
      a2 = 0
    if (this.type === 'lowpass') {
      b0 = (1 - cw) / 2
      b1 = 1 - cw
      b2 = b0
      a0 = 1 + alpha
      a1 = -2 * cw
      a2 = 1 - alpha
    } else if (this.type === 'highpass') {
      b0 = (1 + cw) / 2
      b1 = -(1 + cw)
      b2 = b0
      a0 = 1 + alpha
      a1 = -2 * cw
      a2 = 1 - alpha
    } else if (this.type === 'bandpass') {
      b0 = alpha
      b2 = -alpha
      a0 = 1 + alpha
      a1 = -2 * cw
      a2 = 1 - alpha
    } else if (this.type === 'notch') {
      b0 = 1
      b1 = -2 * cw
      b2 = 1
      a0 = 1 + alpha
      a1 = -2 * cw
      a2 = 1 - alpha
    } else if (this.type === 'peaking') {
      const A = pow(10, this.gain.value / 40)
      b0 = 1 + alpha * A
      b1 = -2 * cw
      b2 = 1 - alpha * A
      a0 = 1 + alpha / A
      a1 = -2 * cw
      a2 = 1 - alpha / A
    } else if (this.type === 'highshelf' || this.type === 'lowshelf') {
      const A = pow(10, this.gain.value / 40),
        s = 2 * sqrt(A) * alpha,
        hi = this.type === 'highshelf',
        sg = hi ? 1 : -1
      b0 = A * (A + 1 + sg * (A - 1) * cw + s) * (hi ? 1 : 1)
      b1 = -sg * 2 * A * (A - 1 + sg * (A + 1) * cw)
      b2 = A * (A + 1 + sg * (A - 1) * cw - s)
      a0 = A + 1 - sg * (A - 1) * cw + s
      a1 = sg * 2 * (A - 1 - sg * (A + 1) * cw)
      a2 = A + 1 - sg * (A - 1) * cw - s
      if (!hi) {
        b0 = A * (A + 1 - (A - 1) * cw + s)
        b1 = 2 * A * (A - 1 - (A + 1) * cw)
        b2 = A * (A + 1 - (A - 1) * cw - s)
        a0 = A + 1 + (A - 1) * cw + s
        a1 = -2 * (A - 1 + (A + 1) * cw)
        a2 = A + 1 + (A - 1) * cw - s
      }
    }
    b0 /= a0
    b1 /= a0
    b2 /= a0
    a1 /= a0
    a2 /= a0
    const z = this.z
    for (let i = 0; i < BLOCK; i++) {
      const xl = this.inp.l[i],
        yl = b0 * xl + z[0]
      z[0] = b1 * xl - a1 * yl + z[1]
      z[1] = b2 * xl - a2 * yl
      const xr = this.inp.r[i],
        yr = b0 * xr + z[2]
      z[2] = b1 * xr - a1 * yr + z[3]
      z[3] = b2 * xr - a2 * yr
      this.out.l[i] = yl
      this.out.r[i] = yr
    }
  }
}

class FShaper extends FNode {
  curve: Float32Array | null = null
  oversample = 'none'
  process() {
    const c = this.curve
    for (const ch of ['l', 'r'] as const)
      for (let i = 0; i < BLOCK; i++) {
        const x = this.inp[ch][i]
        if (!c) {
          this.out[ch][i] = x
          continue
        }
        const p = max(0, min(1, (x + 1) / 2)) * (c.length - 1),
          j = min(c.length - 2, floor(p))
        this.out[ch][i] = c[j] + (c[j + 1] - c[j]) * (p - j)
      }
  }
}

class FPanner extends FNode {
  pan = new FParam(0)
  private p = new Float32Array(BLOCK)
  process(b: number) {
    this.pan.render(b, this.p)
    for (let i = 0; i < BLOCK; i++) {
      const x = (this.p[i] + 1) * (PI / 4),
        m = (this.inp.l[i] + this.inp.r[i]) / 2
      this.out.l[i] = m * cos(x)
      this.out.r[i] = m * sin(x)
    }
  }
}

/** Static curve with a soft knee, smoothed attack and release, and Chrome's makeup gain. */
class FCompressor extends FNode {
  threshold = new FParam(-24)
  knee = new FParam(30)
  ratio = new FParam(12)
  attack = new FParam(0.003)
  release = new FParam(0.25)
  reduction = new FParam(0)
  private env = 0
  private makeup = -1
  process() {
    const T = this.threshold.value,
      K = this.knee.value,
      R = this.ratio.value
    const curve = (db: number) =>
      db < T - K / 2 ? db : db > T + K / 2 ? T + (db - T) / R : db + ((1 / R - 1) * (db - T + K / 2) ** 2) / (2 * K)
    if (this.makeup < 0) this.makeup = pow(1 / pow(10, (curve(0) - 0) / 20), 0.6)
    const a = exp(-1 / (max(0.0005, this.attack.value) * SR)),
      r = exp(-1 / (max(0.001, this.release.value) * SR))
    for (let i = 0; i < BLOCK; i++) {
      const lvl = max(abs(this.inp.l[i]), abs(this.inp.r[i]))
      this.env = lvl > this.env ? a * this.env + (1 - a) * lvl : r * this.env + (1 - r) * lvl
      const db = 20 * log10(max(1e-6, this.env)),
        g = pow(10, (curve(db) - db) / 20) * this.makeup
      this.out.l[i] = this.inp.l[i] * g
      this.out.r[i] = this.inp.r[i] * g
    }
  }
}

class FConvolver extends FNode {
  buffer: FBuf | null = null
  normalize = true
  process() {
    // The reverb tail is not rendered.
    this.out.l.fill(0)
    this.out.r.fill(0)
  }
}

class FDestination extends FNode {}

class FContext {
  /** Sources that have not finished; the ones that have are let go, as a browser lets them go. */
  sources = new Set<FSource>()
  sampleRate = SR
  currentTime = 0
  state = 'running'
  destination = new FDestination()
  createGain = () => new FGain()
  createOscillator = () => new FOsc(this)
  createBufferSource = () => new FBufferSource(this)
  createBiquadFilter = () => new FBiquad()
  createWaveShaper = () => new FShaper()
  createStereoPanner = () => new FPanner()
  createDynamicsCompressor = () => new FCompressor()
  createConvolver = () => new FConvolver()
  createBuffer = (c: number, n: number, rate: number) => new FBuf(c, n, rate)
}

/**
 * How loud each cue should be, in dB (the loudest 300 ms, weighted, three metres away, volume 1). The order
 * is the point: what happens all the time is quiet; what the scavenger does well is clear; what is coming at
 * them is clearer still; and the rare, large things are the loudest.
 */
const TARGET: Record<Sound, number> = {
  step: -33,
  metal: -33,
  splash: -31,
  leap: -31,
  land: -28,
  dash: -28,
  ready: -36,
  hover: -30,
  fire: -25,
  hit: -28,
  crit: -23,
  armor: -26,
  hot: -26,
  cool: -29,
  hurt: -20,
  break: -25,
  fall: -29,
  pickup: -29,
  open: -25,
  online: -26,
  deny: -30,
  target: -26,
  explode: -21,
  blast: -19,
  burst: -25,
  alarm: -22,
  screech: -24,
  snarl: -24,
  swing: -26,
  shock: -21,
  grind: -25,
  freeze: -27,
  suck: -26,
  latch: -27,
  warp: -27,
  block: -25,
  heal: -37,
  lift: -30,
  lightShot: -35,
  heavyShot: -30,
  zap: -35,
  lance: -21.5,
  droneLost: -27,
  hack: -28,
  door: -22,
  shift: -19,
  collapse: -15.5,
  death: -21,
  breach: -16,
  silence: -39,
}
/** The volume the game gives each cue, where it is not 1. */
const VOLUME: Partial<Record<Sound, number>> = { step: 0.61, metal: 0.61, splash: 0.61 }
const LONG: Sound[] = ['breach', 'silence', 'collapse', 'death', 'shift']

// ───────────────────────────────── rendering and measuring ─────────────────────────────────

const ear = { x: 0, y: 0, z: 0 } as Vector3
const at = (x: number, z: number, y = 0) => ({ x, y, z }) as Vector3

function calm(over: Partial<Mood> = {}): Mood {
  return {
    area: 0,
    indoors: false,
    rain: 0,
    sea: 0,
    fight: 0,
    boss: false,
    health: 1,
    heat: 0,
    hover: false,
    speed: 0,
    swarm: 0,
    death: 0,
    ending: 0,
    menu: false,
    ...over,
  }
}

type Take = { l: Float32Array; r: Float32Array; seconds: number }
type Timed = { t: number; cue: Cue }

/**
 * Run a mix for `seconds`. `mood` gives the mood at a time; `cues` are played at the times given.
 * `ambience` is called every sixtieth of a second, as the game does, unless `ambient` is off.
 */
function run(
  mix: Mix,
  ctx: FContext,
  seconds: number,
  mood: (t: number) => Mood,
  cues: Timed[] = [],
  ambient = true,
  render = true,
  calls: { t: number; call: () => void }[] = [],
): Take {
  const blocks = Math.ceil((seconds * SR) / BLOCK),
    l = new Float32Array(render ? blocks * BLOCK : 0),
    r = new Float32Array(render ? blocks * BLOCK : 0),
    pending = [...cues].sort((a, b) => a.t - b.t),
    later = [...calls].sort((a, b) => a.t - b.t)
  let frameAt = 0
  for (let b = 0; b < blocks; b++) {
    const t = (b * BLOCK) / SR
    ctx.currentTime = t
    while (frameAt <= t) {
      if (ambient) mix.ambience(mood(frameAt), 1 / 60)
      frameAt += 1 / 60
    }
    while (later.length && later[0].t <= t) later.shift()!.call()
    const due: Cue[] = []
    while (pending.length && pending[0].t <= t) due.push(pending.shift()!.cue)
    if (due.length) mix.play(due, ear, 0)
    if (render) {
      const f = ctx.destination.pull(b)
      l.set(f.l, b * BLOCK)
      r.set(f.r, b * BLOCK)
    }
  }
  return { l, r, seconds }
}

const cue = (kind: Sound, p: Vector3 = at(0, 3), volume = 1): Cue => ({ kind, p, volume })
const db = (x: number) => 20 * log10(max(1e-9, x))

/** A rough ear: the low rumble and the very top count for less. */
function weigh(x: Float32Array) {
  const y = new Float32Array(x.length),
    hp = exp(-2 * PI * (190 / SR)),
    lp = 1 - exp(-2 * PI * (7000 / SR))
  let a = 0,
    c = 0
  for (let i = 0; i < x.length; i++) {
    a = hp * (a + x[i] - (i ? x[i - 1] : 0))
    c += (x[i] - c) * lp
    y[i] = a * 0.7 + c * 0.3
  }
  return y
}

/** A second-order high-pass (a Butterworth one), as the browser's biquad makes it. Twice over is 24 dB an octave. */
function highpass(x: Float32Array, hz: number) {
  const w = (2 * PI * hz) / SR,
    alpha = sin(w) / (2 * sqrt(0.5)),
    a0 = 1 + alpha,
    b0 = (1 + cos(w)) / 2 / a0,
    b1 = -(1 + cos(w)) / a0,
    a1 = (-2 * cos(w)) / a0,
    a2 = (1 - alpha) / a0,
    y = new Float32Array(x.length)
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0
  for (let i = 0; i < x.length; i++) {
    y[i] = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2
    x2 = x1
    x1 = x[i]
    y2 = y1
    y1 = y[i]
  }
  return y
}

type Gauge = { peak: number; loud: number; mean: number; end: number; onset: number }
const mono = (t: Take) => {
  const m = new Float32Array(t.l.length)
  for (let i = 0; i < m.length; i++) m[i] = (t.l[i] + t.r[i]) / 2
  return m
}
/** Peak, the loudest 300 ms (weighted, in dBFS), the mean over the whole stretch, and when it fell silent. */
function gauge(t: Take, from = 0, to = t.seconds): Gauge {
  const m = mono(t),
    w = weigh(m),
    win = floor(0.3 * SR),
    a = floor(from * SR),
    z = min(m.length, floor(to * SR))
  let peak = 0,
    sum = 0,
    best = 0,
    run = 0,
    end = from,
    onset = -1
  for (let i = a; i < z; i++) {
    peak = max(peak, abs(t.l[i]), abs(t.r[i]))
    sum += w[i] * w[i]
    run += w[i] * w[i]
    if (i - a >= win) run -= w[i - win] * w[i - win]
    if (i - a >= win - 1) best = max(best, run / win)
    if (abs(m[i]) > 0.0006) {
      end = i / SR
      if (onset < 0) onset = i / SR
    }
  }
  if (z - a < win) best = sum / max(1, z - a)
  return { peak, loud: db(sqrt(best)), mean: db(sqrt(sum / max(1, z - a))), end: end - from, onset: onset - from }
}

const tables = new Map<number, [Float64Array, Float64Array]>()
/** The strongest frequency and the centre of mass of what is heard between `lo` and `hi` hertz. */
function spectrum(x: Float32Array, from: number, N = 2048, lo = 100, hi = 9000) {
  if (!tables.has(N))
    tables.set(N, [
      Float64Array.from({ length: N }, (_, i) => cos((2 * PI * i) / N)),
      Float64Array.from({ length: N }, (_, i) => sin((2 * PI * i) / N)),
    ])
  const [COS, SIN] = tables.get(N)!,
    a = floor(from * SR),
    top = floor((hi / SR) * N)
  let best = 0,
    peak = 0,
    mass = 0,
    sum = 0
  const power: number[] = [],
    first = floor((lo / SR) * N)
  for (let k = first; k < top; k++) {
    let re = 0,
      im = 0
    for (let i = 0; i < N; i++) {
      const w = 0.5 - 0.5 * COS[i],
        s = (x[a + i] ?? 0) * w,
        j = (k * i) % N
      re += s * COS[j]
      im -= s * SIN[j]
    }
    const mag = Math.hypot(re, im),
      hz = (k * SR) / N
    if (mag > best) {
      best = mag
      peak = hz
    }
    mass += mag * hz
    sum += mag
    power.push(mag * mag)
  }
  // How much of it is its one strongest pitch: near 1 for a held note, a few hundredths for a blow.
  const at = floor((peak / SR) * N + 0.5) - first,
    all = power.reduce((a, b) => a + b, 0)
  let note = 0
  for (let k = max(0, at - 2); k <= min(power.length - 1, at + 2); k++) note += power[k]
  return { peak, centroid: sum ? mass / sum : 0, share: all ? note / all : 0 }
}

function fresh(volume = 1) {
  const ctx = new FContext(),
    mix = new Mix(ctx as unknown as BaseAudioContext, volume),
    n = (mix as unknown as { n: Record<string, FNode> }).n
  return { ctx, mix, n }
}

/** A mix with only the one-shots in it: the beds, the far-off sounds and the music are taken out. */
function scene(mood: Mood = calm(), volume = 1) {
  const s = fresh(volume)
  for (const k of ['beds', 'events', 'musicOut']) s.n[k].disconnect()
  s.mix.ambience(mood, 1 / 60)
  return s
}

/** One cue on its own, a few metres away, at full master volume. */
function solo(kind: Sound, distance = 3, volume = 1, mood?: Mood, seconds = 1.2) {
  const { ctx, mix } = scene(mood)
  const take = run(
    mix,
    ctx,
    seconds,
    () => mood ?? calm(),
    [{ t: 0.2, cue: cue(kind, at(0, distance), volume) }],
    false,
  )
  return { take, ...gauge(take, 0.1) }
}

const SOUNDS = Object.keys(TARGET) as Sound[]
const f1 = (x: number) => x.toFixed(1).padStart(6)

const measure = (kind: Sound, distance = 3) =>
  solo(kind, distance, VOLUME[kind] ?? 1, undefined, LONG.includes(kind) ? 7 : 2)

test('every cue renders, finite, under the ceiling and at its place in the mix', () => {
  if (REPORT) console.log('cue            peak   loud   target   mean   end')
  for (const kind of SOUNDS) {
    const g = measure(kind)
    if (REPORT)
      console.log(`${kind.padEnd(12)} ${f1(db(g.peak))} ${f1(g.loud)} ${f1(TARGET[kind])} ${f1(g.mean)} ${f1(g.end)}`)
    expect(Number.isFinite(g.loud)).toBe(true)
    expect(g.peak).toBeLessThan(0.99)
    expect(g.peak).toBeGreaterThan(0.002)
    // Every cue has several takes, no two alike, so one of them is within a few decibels of its place; the
    // ones made of chance (stones, drips, pings) are allowed to wander a little more.
    // The breach is the one sound set by ear in the ending as a whole: most of it is rumble, which this
    // measure counts for little, and it leans on the limiter. Here it only has to be over any ordinary kill.
    if (kind === 'breach') expect(g.loud).toBeGreaterThan(TARGET.explode)
    else expect(abs(g.loud - TARGET[kind])).toBeLessThan(['step', 'metal', 'splash', 'freeze'].includes(kind) ? 4.5 : 3)
  }
})

// `AUDIO_CALIBRATE=1 bun test src/audio/audio.test.ts -t calibrate` prints the levels that put every cue on its target.
test('calibrate', () => {
  if (!process.env.AUDIO_CALIBRATE) return
  // Each cue has several takes; the level is set from the mean of a few of them.
  for (let pass = 0; pass < 3; pass++)
    for (const kind of SOUNDS) {
      if (kind === 'breach') continue
      let loud = 0
      for (let i = 0; i < 4; i++) loud += measure(kind).loud / 4
      LEVELS[kind][0] *= 10 ** ((TARGET[kind] - loud) / 20)
    }
  for (const kind of SOUNDS)
    console.log(`  ${kind}: [${LEVELS[kind][0].toFixed(3)}, ${LEVELS[kind][1]}, ${LEVELS[kind][2]}],`)
})

test('the targets themselves keep the order the mix is for', () => {
  const T = TARGET
  // The gun is the scavenger's own weight. A shot landing is a confirmation just under it, never a bell over
  // it; a critical is over both, and a kill over that.
  expect(T.fire).toBeGreaterThan(T.hit)
  expect(T.fire - T.hit).toBeLessThan(5)
  expect(T.crit).toBeGreaterThan(T.fire + 1)
  expect(T.explode).toBeGreaterThan(T.crit)
  // What is coming at them is as clear as their own gun, and a blow is clearer than anything small.
  expect(T.burst).toBeGreaterThan(T.fire - 1)
  expect(T.hurt).toBeGreaterThan(T.burst)
  // What goes on all the time is quieter than what happens once.
  for (const k of ['step', 'metal', 'lightShot', 'zap', 'heal'] as Sound[]) expect(T[k]).toBeLessThan(T.fire + 1)
  expect(T.collapse).toBeGreaterThan(T.explode)
})

// ───────────────────────────────── feet, hits, danger ─────────────────────────────────

const start = 0.2 + 0.006

test('footsteps sound different on each kind of ground, and never the same twice', () => {
  // What a ground sounds like is its brightness and how long it lasts: the centroid of the heel and the time by
  // which nine tenths of its energy has gone.
  const feel = (kind: Sound, area: number) => {
    let c = 0,
      d = 0
    for (let i = 0; i < 4; i++) {
      const t = mono(solo(kind, 0.5, 0.61, calm({ area }), 0.8).take)
      c += spectrum(t, start).centroid
      let total = 0
      for (let k = floor(start * SR); k < t.length; k++) total += t[k] ** 2
      let run = 0,
        k = floor(start * SR)
      for (; k < t.length && run < 0.9 * total; k++) run += t[k] ** 2
      d += k / SR - start
    }
    return { c: c / 4, d: d / 4 }
  }
  for (const [kind, areas] of [
    ['step', [0, 1, 2]],
    ['metal', [3, 4, 5]],
  ] as const) {
    const f = areas.map((a) => feel(kind, a))
    if (REPORT) console.log(kind, f.map((x) => `${x.c.toFixed(0)}Hz/${(x.d * 1000).toFixed(0)}ms`).join(' '))
    for (let i = 0; i < f.length; i++)
      for (let j = i + 1; j < f.length; j++) {
        const bright = abs(f[i].c - f[j].c) / min(f[i].c, f[j].c),
          long = abs(f[i].d - f[j].d) / min(f[i].d, f[j].d)
        expect(max(bright / 0.1, long / 0.25)).toBeGreaterThan(1)
      }
  }
  // Six steps in one place are six different sounds.
  const heels = Array.from({ length: 6 }, () => {
    const s = scene(calm({ area: 1 }))
    return mono(run(s.mix, s.ctx, 0.4, () => calm(), [{ t: 0.01, cue: cue('step', at(0, 0.5), 0.61) }], false))
  })
  for (let i = 0; i < heels.length; i++)
    for (let j = i + 1; j < heels.length; j++) {
      let dot = 0,
        a = 0,
        b = 0
      for (let k = 0; k < heels[i].length; k++) {
        dot += heels[i][k] * heels[j][k]
        a += heels[i][k] ** 2
        b += heels[j][k] ** 2
      }
      // (A boot in peat is a soft thump every time: what differs is how hard, how low and what gives under it.)
      expect(abs(dot / sqrt(a * b))).toBeLessThan(0.9)
    }
})

test('the left foot and the right foot are told apart a little', () => {
  const { ctx, mix } = scene(calm({ area: 0 })),
    take = run(
      mix,
      ctx,
      1.2,
      () => calm(),
      [0.1, 0.5].map((t) => ({ t, cue: cue('step', at(0, 0), 0.61) })),
      false,
    )
  const side = (from: number) => {
    let l = 0,
      r = 0
    for (let i = floor(from * SR); i < floor((from + 0.2) * SR); i++) {
      l += take.l[i] ** 2
      r += take.r[i] ** 2
    }
    return (r - l) / (r + l)
  }
  expect(abs(side(0.1))).toBeGreaterThan(0.02)
  expect(side(0.1) * side(0.5)).toBeLessThan(0)
})

/** How the energy of a sound is shared out: below 250 Hz, above 2 kHz, and in its one strongest pitch. */
function shape(x: Float32Array, from: number, seconds = 0.4) {
  const y = x.subarray(floor(from * SR), floor((from + seconds) * SR)),
    over = (hz: number) => highpass(highpass(y, hz), hz).reduce((a, b) => a + b * b, 0),
    all = y.reduce((a, b) => a + b * b, 0)
  return { low: 1 - over(250) / all, top: over(2000) / all, note: spectrum(x, from, 2048, 60).share }
}
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length

test('the gun is the old one, kept: a soft falling note with a thump under it, lower as it heats', () => {
  const cold = Array.from({ length: 5 }, () => shape(mono(solo('fire', 0, 1, calm(), 0.8).take), start)),
    hot = Array.from({ length: 5 }, () => shape(mono(solo('fire', 0, 1, calm({ heat: 0.95 }), 0.8).take), start))
  if (REPORT)
    console.log(
      'gun',
      cold.map((x) => `low ${x.low.toFixed(2)} top ${x.top.toFixed(2)} note ${x.note.toFixed(2)}`).join(' | '),
    )
  // A thump in the chest under every shot, and little hiss over it.
  expect(mean(cold.map((x) => x.low))).toBeGreaterThan(0.05)
  expect(mean(cold.map((x) => x.top))).toBeLessThan(0.2)
  // Heat dulls it: less on top than when it is cold.
  expect(mean(hot.map((x) => x.top))).toBeLessThanOrEqual(mean(cold.map((x) => x.top)) + 0.01)
})

test('a shot that lands is heard landing a moment after the gun, as struck metal and never twice the same', () => {
  const { ctx, mix } = scene(calm({ area: 0 })),
    one = gauge(
      run(mix, ctx, 1, () => calm(), [{ t: 0.2, cue: cue('hit', at(0, 1)) }], false),
      0.2,
    )
  // The gun starts 6 ms after its cue; the hit some 34 ms after that.
  expect(one.onset).toBeGreaterThan(0.03)
  expect(one.onset).toBeLessThan(0.06)
  for (const kind of ['hit', 'crit'] as Sound[]) {
    const hits = Array.from({ length: 6 }, () => spectrum(mono(solo(kind, 1).take), start + 0.034, 2048, 300))
    if (REPORT) console.log(kind, hits.map((x) => `${x.peak.toFixed(0)}Hz ${x.share.toFixed(2)}`).join(' '))
    // Plate has many voices: no one pitch is most of it, and no two hits ring alike.
    for (const x of hits) expect(x.share).toBeLessThan(0.6)
    expect(new Set(hits.map((x) => Math.round(x.peak / 25))).size).toBeGreaterThan(3)
  }
})

test('a guardian coming down is as loud across its ground as beside it; a small kill fades with distance', () => {
  const big = [3, 20].map((d) => solo('collapse', d, 1, undefined, 4).loud),
    small = [3, 20].map((d) => solo('explode', d, 0.78).loud)
  if (REPORT) console.log('collapse near/far', f1(big[0]), f1(big[1]), 'explode', f1(small[0]), f1(small[1]))
  expect(big[0] - big[1]).toBeLessThan(3)
  expect(small[0] - small[1]).toBeGreaterThan(4)
})

test('good news is high and bright; danger is low and dark', () => {
  const success: Sound[] = ['hit', 'crit', 'pickup'],
    danger: Sound[] = ['hurt', 'burst', 'blast', 'shock', 'swing', 'snarl']
  const bright = (list: Sound[]) =>
    list.map((k) => spectrum(mono(solo(k, 3, VOLUME[k] ?? 1, undefined, 0.8).take), start).centroid)
  const a = bright(success),
    d = bright(danger)
  if (REPORT)
    console.log(
      'centroid success',
      a.map((x) => x.toFixed(0)).join(' '),
      'danger',
      d.map((x) => x.toFixed(0)).join(' '),
    )
  expect(mean(a)).toBeGreaterThan(mean(d) * 1.35)
  // And every blow that lands on the scavenger is louder than everything they do well.
  expect(TARGET.hurt).toBeGreaterThan(TARGET.crit)
})

test('the gun strains as it heats, and does not get louder', () => {
  // The pitch of each shot is a little chance. Shot i is the same chance, hot or cool, so the two sets differ only in the heat.
  const shots = (heat: number) =>
    Array.from({ length: 4 }, (_, i) => sown(7000 + i + SEED, () => solo('fire', 3, 1, calm({ heat }))))
  const cool = shots(0),
    hot = shots(0.95),
    c = mean(cool.map((g) => spectrum(mono(g.take), start).centroid)),
    h = mean(hot.map((g) => spectrum(mono(g.take), start).centroid))
  if (REPORT) console.log('fire centroid cool/hot', c.toFixed(0), h.toFixed(0))
  expect(h).toBeLessThan(c * 0.985)
  expect(mean(hot.map((g) => g.loud))).toBeLessThan(mean(cool.map((g) => g.loud)) + 1.5)
})

test('a crowd of drones is never a wall: twenty shots in a moment are not twenty times one', () => {
  const one = solo('lightShot', 6, 1),
    { ctx, mix } = scene(),
    crowd = run(
      mix,
      ctx,
      1.2,
      () => calm(),
      Array.from({ length: 20 }, (_, i) => ({ t: 0.2 + i * 0.011, cue: cue('lightShot', at(rnd(-8, 8), rnd(-8, 8))) })),
      false,
    )
  const g = gauge(crowd, 0.1)
  if (REPORT) console.log('one drone', f1(one.loud), 'twenty', f1(g.loud))
  expect(g.loud - one.loud).toBeLessThan(8)
  expect(g.peak).toBeLessThan(0.7)
})

// ───────────────────────────────── the world around ─────────────────────────────────

test('a blow makes room: the beds and the music dip, then come back', () => {
  const mood = calm({ area: 1, rain: 1 }),
    { ctx, mix, n } = fresh()
  n.sfx.disconnect()
  n.send.disconnect()
  const take = run(mix, ctx, 9, () => mood, [{ t: 6, cue: cue('hurt', at(0, 0.5)) }])
  const before = gauge(take, 4.4, 5.9).mean,
    during = gauge(take, 6.1, 6.5).mean,
    after = gauge(take, 8.2, 9).mean
  if (REPORT) console.log('duck', f1(before), f1(during), f1(after))
  expect(during).toBeLessThan(before - 2.5)
  expect(abs(after - before)).toBeLessThan(3)
})

test('the sea comes across the field, wider and brighter the nearer you are', () => {
  const heard = (sea: number) => {
    const { ctx, mix, n } = fresh()
    n.musicOut.disconnect()
    n.events.disconnect()
    // Only the sea: every other bed is kept out of the graph.
    for (const k of ['wind', 'hood', 'rain', 'servers', 'foundry', 'reactor', 'swarm', 'heat', 'hover', 'last'])
      (n[k] as unknown as { level: () => void }).level = () => {}
    const take = run(mix, ctx, 22, () => calm({ area: 2, sea }), [])
    // Where the sea sits across the field, a second at a time; and how much of it is above 4 kHz.
    const pans: number[] = []
    for (let i = floor(6 * SR); i + SR < take.l.length; i += SR) {
      let l = 0,
        r = 0
      for (let k = i; k < i + SR; k++) {
        l += take.l[k] ** 2
        r += take.r[k] ** 2
      }
      pans.push((r - l) / (r + l + 1e-12))
    }
    const m = pans.reduce((a, b) => a + b, 0) / pans.length,
      x = mono(take).subarray(floor(6 * SR)),
      top = highpass(highpass(x, 4000), 4000)
    let hi = 0,
      all = 0
    for (let i = 0; i < x.length; i++) {
      hi += top[i] ** 2
      all += x[i] ** 2
    }
    return {
      sd: sqrt(pans.reduce((a, b) => a + (b - m) ** 2, 0) / pans.length),
      air: hi / all,
      loud: gauge(take, 6).mean,
    }
  }
  const far = heard(0.15),
    near = heard(1)
  if (REPORT) console.log('sea far', far, 'near', near)
  expect(near.sd).toBeGreaterThan(far.sd * 1.4)
  expect(near.air).toBeGreaterThan(far.air * 10)
  expect(near.loud).toBeGreaterThan(far.loud + 3)
})

test('the water, wind, rain and machines each have their own place in the mix', () => {
  const all: [string, Mood][] = [
    ['village', calm({ area: 0 })],
    ['moor', calm({ area: 1, rain: 1 })],
    ['causeway', calm({ area: 2, rain: 1, sea: 1 })],
    ['halls', calm({ area: 3, indoors: true })],
    ['assembly', calm({ area: 4, indoors: true })],
    ['ship', calm({ area: 5, indoors: true })],
  ]
  const rows = FULL ? all : [all[0], all[2], all[3], all[5]]
  const levels = rows.map(([name, m]) => {
    const { ctx, mix, n } = fresh()
    n.musicOut.disconnect()
    // The gusts and the waves are chance; a fixed start gives every place the same weather.
    ;(mix as unknown as { clock: number }).clock = 40
    const g = gauge(
      run(mix, ctx, FULL ? 20 : 11, () => m),
      4,
    )
    if (REPORT) console.log('bed', name.padEnd(9), f1(db(g.peak)), f1(g.mean), f1(g.loud))
    // A bed is a bed: it never nears the ceiling, and nothing in it is louder than a hit.
    expect(g.peak).toBeLessThan(0.35)
    expect(g.loud).toBeLessThan(TARGET.hit - 1)
    return g.loud
  })
  // Every place is about as loud as the next.
  expect(max(...levels) - min(...levels)).toBeLessThan(6)
})

test('indoors the machines have a place: turn round, and they cross to the other side', () => {
  const side = (yaw: number) => {
    const { ctx, mix, n } = fresh()
    n.musicOut.disconnect()
    n.events.disconnect()
    ;(mix as unknown as { clock: number }).clock = 40
    const take = run(mix, ctx, 9, () => calm({ area: 4, indoors: true, yaw }))
    let l = 0,
      r = 0
    for (let i = floor(4 * SR); i < take.l.length; i++) {
      l += take.l[i] ** 2
      r += take.r[i] ** 2
    }
    return (r - l) / (r + l)
  }
  // The furnace is ahead and a little right, the line of rollers hard left; facing the other way, they swap.
  const ahead = side(0),
    behind = side(PI)
  if (REPORT)
    console.log('assembly room, right minus left: facing in', ahead.toFixed(3), 'facing out', behind.toFixed(3))
  expect(abs(ahead - behind)).toBeGreaterThan(0.04)
  expect(ahead * behind).toBeLessThan(0)
})

test('what a place needs is made ahead of time: once it is ready, a fight forges nothing', () => {
  const { mix } = fresh()
  mix.ambience(calm({ area: 1 }), 1 / 60)
  mix.ambience(calm({ area: 1 }), 1 / 10)
  let turns = 0
  while (mix.load.waiting && turns++ < 4000) mix.idle()
  expect(mix.load.waiting).toBe(0)
  const bank = (mix as unknown as { bank: { forge: (...a: unknown[]) => unknown } }).bank,
    forge = bank.forge.bind(bank)
  let forged = 0
  bank.forge = (...a: unknown[]) => {
    forged++
    if (REPORT) console.log('forged late:', a[0])
    return forge(...a)
  }
  for (const heat of [0, 1]) {
    mix.ambience(calm({ area: 1, heat, fight: 1 }), 1 / 60)
    // (The end of the game is only made in the place it happens.)
    for (const kind of SOUNDS)
      if (kind !== 'breach') for (const volume of [0.61, 1]) mix.play([cue(kind, at(0, 3), volume)], ear, 0)
  }
  if (REPORT) console.log('made ahead in', turns, 'turns; forged in the fight:', forged)
  expect(forged).toBe(0)
})

test('the music is quiet, and a fight or a guardian lifts it only a little', () => {
  const take = (m: Mood, s = FULL ? 40 : 22) => {
    const { ctx, mix, n } = fresh()
    n.beds.disconnect()
    n.events.disconnect()
    const t = run(mix, ctx, s, () => m)
    return { ...gauge(t, 6), take: t }
  }
  const out = (
    FULL
      ? [
          [0, false],
          [1, false],
          [2, false],
          [3, true],
          [4, true],
          [5, true],
        ]
      : [[0, false]]
  ).map(([area, indoors]) => {
    const m = calm({ area: area as number, indoors: indoors as boolean }),
      quiet = take(m),
      fight = take({ ...m, fight: 1 }),
      boss = take({ ...m, fight: 1, boss: true })
    if (REPORT) console.log('music', area, f1(quiet.loud), f1(fight.loud), f1(boss.loud), 'peak', f1(db(quiet.peak)))
    // Under the weather, but there: a tune nobody can hear is not understated, it is absent.
    expect(quiet.loud).toBeLessThan(-28)
    expect(quiet.loud).toBeGreaterThan(-38)
    expect(fight.loud - quiet.loud).toBeGreaterThan(1)
    expect(fight.loud - quiet.loud).toBeLessThan(7)
    expect(boss.loud).toBeGreaterThan(fight.loud - 1.5)
    expect(boss.peak).toBeLessThan(0.3)
    return quiet
  })
  // Chords melt into one another and nothing is cut: the largest step from one sample to the next is the
  // first turn of a plucked string, well under half of the music's own peak.
  for (const q of out) {
    const m = mono(q.take)
    let jump = 0
    for (let i = 1; i < m.length; i++) jump = max(jump, abs(m[i] - m[i - 1]))
    expect(jump).toBeLessThan(0.06)
  }
})

test('a lull between two hits does not drop the music, and a fight does not start it with a bang', () => {
  const { ctx, mix, n } = fresh(),
    state = mix as unknown as { lift: number }
  n.beds.disconnect()
  const log: [number, number][] = []
  const take = (t: number) => (t < 14 ? calm({ fight: 1 }) : calm())
  run(
    mix,
    ctx,
    28,
    (t) => {
      log.push([t, state.lift])
      return take(t)
    },
    [],
    true,
    false,
  )
  const at = (t: number) => log.find(([x]) => x >= t)![1]
  if (REPORT) console.log('lift', [1, 3, 6, 13, 15, 18, 22, 27].map((t) => at(t).toFixed(2)).join(' '))
  expect(at(1)).toBeLessThan(0.6)
  expect(at(6)).toBeGreaterThan(0.7)
  // Four seconds after the last blow most of it is still there; twelve seconds after, it has gone.
  expect(at(18)).toBeGreaterThan(0.3)
  expect(at(27)).toBeLessThan(0.15)
})

test('the music has chords: it moves from one to the next, and stays in its key', () => {
  for (const area of FULL ? [0, 1, 2, 3, 4, 5] : [0]) {
    const { ctx, mix, n } = fresh()
    n.beds.disconnect()
    n.events.disconnect()
    const take = run(mix, ctx, 52, () => calm({ area, indoors: area > Area.Island })),
      m = mono(take),
      key = KEYS[area],
      scale = Array.from({ length: 7 }, (_, d) => degree(key, d)),
      found = new Set<string>()
    for (let t = 6; t < 48; t += 4) {
      const hz = spectrum(m, t, 4096, 90, 520).peak,
        cents = Math.min(
          ...scale.flatMap((f) => [-2, -1, 0, 1, 2].map((o) => abs(1200 * Math.log2(hz / (f * 2 ** o))))),
        )
      expect(cents).toBeLessThan(60)
      found.add(hz.toFixed(0))
    }
    if (REPORT) console.log('area', area, 'roots heard', [...found].join(' '))
    expect(found.size).toBeGreaterThanOrEqual(2)
  }
})

// ───────────────────────────────── the end, the volume, the long run ─────────────────────────────────

test('the end is silent: after the cut, nothing but a faint wind is left, and no cue gets through', () => {
  const { ctx, mix } = fresh()
  const mood = (t: number) => calm({ area: 5, indoors: true, fight: 1, boss: true, ending: max(0, t - 2) })
  const take = run(mix, ctx, 15.5, mood, [
    { t: 8.85, cue: cue('silence', at(0, 0)) },
    { t: 14, cue: cue('hit', at(0, 1)) },
    { t: 14.2, cue: cue('explode', at(0, 3)) },
    { t: 14.4, cue: cue('pickup', at(0, 1)) },
  ])
  // The ringing of the cue itself is over by 13.5 s; what is left is the wind, and the cues are dropped.
  const before = gauge(take, 3, 6),
    late = gauge(take, 13.6, 15.5)
  if (REPORT) console.log('ending', f1(db(before.peak)), f1(db(late.peak)), f1(late.mean))
  // The wind that is left is a hush, a long way below the fight before it; the breath of it only peaks as noise does.
  expect(late.mean).toBeLessThan(-45)
  expect(db(late.peak)).toBeLessThan(-26)
  expect(db(before.peak) - db(late.peak)).toBeGreaterThan(12)
  // A hit, a kill and a pickup after the cut are not heard at all.
  expect(db(gauge(take, 14, 14.9).peak)).toBeLessThan(-26)
})

test('a mute fades the mix out before the stop and in after the start, so that neither is a click', () => {
  const { ctx, mix } = fresh(0.8),
    mood = calm({ area: 1, rain: 1, fight: 0.6, speed: 0.6, swarm: 12 }),
    cues: Timed[] = []
  // A fight, then a lull with only the weather and the music, which is when a pause is felt; then the fight again.
  for (let t = 0.3; t < 9; t += 0.17)
    if (t < 3.2 || t > 6.8) cues.push({ t, cue: cue('fire', at(0, 0)) }, { t: t + 0.05, cue: cue('hit', at(0, 4)) })
  const take = run(mix, ctx, 10, () => mood, cues, true, true, [
    { t: 4, call: () => mix.fadeOut() },
    { t: 6, call: () => mix.fadeIn() },
  ])
  const m = mono(take)
  // The biggest jump from one sample to the next in a stretch, and the biggest in the lull just before the mute.
  const step = (a: number, b: number) => {
    let big = 0
    for (let i = floor(a * SR); i < floor(b * SR); i++) big = max(big, abs(m[i] - m[i - 1]))
    return big
  }
  const lull = step(3.5, 4),
    out = step(4, 4.4),
    back = step(6, 6.4)
  if (REPORT) console.log('mute steps lull/out/back', lull.toFixed(4), out.toFixed(4), back.toFixed(4))
  // It is quiet by the time a real mute would stop the context, 60 ms after, and stays so until it is asked back.
  expect(gauge(take, 4.1, 5.9).peak).toBeLessThan(0.001)
  expect(gauge(take, 3, 4).mean - gauge(take, 4.1, 5.9).mean).toBeGreaterThan(40)
  // Nothing in the fade is a bigger jump than the sound itself makes (a cut from this level to nothing would be
  // several times as big), and the sound is whole again after it.
  expect(out).toBeLessThan(lull * 1.5)
  expect(back).toBeLessThan(lull * 1.5)
  expect(abs(gauge(take, 7, 9).mean - gauge(take, 2, 4).mean)).toBeLessThan(3)
})

test('death takes the world away and the pause only lowers it', () => {
  const level = (m: Mood) => {
    const { ctx, mix, n } = fresh()
    n.musicOut.disconnect()
    return gauge(
      run(mix, ctx, 7, () => m),
      4,
    ).mean
  }
  const play = level(calm({ area: 1, rain: 1, swarm: 12 })),
    paused = level(calm({ area: 1, rain: 1, swarm: 12, menu: true })),
    dead = level(calm({ area: 1, rain: 1, swarm: 12, death: 1 }))
  if (REPORT) console.log('play/paused/dead', f1(play), f1(paused), f1(dead))
  expect(paused).toBeLessThan(play - 3)
  expect(paused).toBeGreaterThan(play - 12)
  expect(dead).toBeLessThan(paused - 6)
})

test('the master volume is a real choice: half is a quarter, none is nothing', () => {
  const heard = (v: number) => {
    const { ctx, mix } = scene(calm(), 1)
    mix.volume(v)
    const t = run(mix, ctx, 1.5, () => calm(), [{ t: 0.3, cue: cue('hit', at(0, 1)) }], false)
    return gauge(t, 0.25, 1).peak
  }
  // The master gain glides over a few hundredths of a second; the cue is well after it.
  const full = heard(1),
    half = heard(0.5),
    none = heard(0)
  // The master follows a square: half the setting is a quarter of the level, which is 12 dB, not 6.
  expect(db(half) - db(full)).toBeGreaterThan(-15)
  expect(db(half) - db(full)).toBeLessThan(-9)
  expect(none).toBeLessThan(1e-4)
})

test('the worst fight the game can make stays under the ceiling and is still plain to hear', () => {
  const { ctx, mix } = fresh()
  const mood = calm({ area: 2, rain: 1, sea: 1, fight: 1, boss: true, swarm: 40, heat: 0.9, speed: 1 })
  const cues: Timed[] = []
  const kinds: Sound[] = [
    'lightShot',
    'heavyShot',
    'zap',
    'burst',
    'explode',
    'blast',
    'hurt',
    'shock',
    'screech',
    'droneLost',
  ]
  for (let t = 0.5; t < 7; t += 1 / 6)
    cues.push({ t, cue: cue('fire', at(0, 0)) }, { t, cue: cue(t % 1 < 0.2 ? 'crit' : 'hit', at(0, 0)) })
  for (let t = 0.5; t < 7; t += 0.04)
    cues.push({ t, cue: cue(kinds[floor(random() * kinds.length)], at(rnd(-25, 25), rnd(-25, 25))) })
  const take = run(mix, ctx, 8, () => mood, cues)
  const g = gauge(take, 3)
  if (REPORT) console.log('worst fight', f1(db(g.peak)), f1(g.loud), f1(g.mean), mix.load)
  expect(g.peak).toBeLessThan(0.98)
  expect(g.loud).toBeLessThan(-12)
  expect(mix.load.nodes).toBeLessThan(700)
  expect(mix.load.voices).toBeLessThanOrEqual(40)
})

/**
 * How many nodes can still carry a sound to the speakers: the ones with a path to the destination that can
 * be reached from a source that has not finished. A browser lets a finished source, and what only it fed, go.
 */
function reach(ctx: FContext) {
  for (const s of ctx.sources) if (s.t0 < 0 || s.t1 <= ctx.currentTime) ctx.sources.delete(s)
  const heard = new Set<FNode>(),
    stack: FNode[] = [ctx.destination]
  while (stack.length) {
    const n = stack.pop()!
    if (heard.has(n)) continue
    heard.add(n)
    for (const i of n.inputs) stack.push(i)
  }
  const live = new Set<FNode>()
  stack.push(...ctx.sources)
  while (stack.length) {
    const n = stack.pop()!
    if (live.has(n) || !heard.has(n)) continue
    live.add(n)
    for (const t of n.targets) if (t instanceof FNode) stack.push(t)
  }
  return live.size
}

test('a long run does not grow the graph, however busy or quiet it gets', () => {
  const { ctx, mix } = fresh()
  const moods = [
    calm({ area: 0 }),
    calm({ area: 2, rain: 1, sea: 1, fight: 1, swarm: 30 }),
    calm({ area: 4, indoors: true, fight: 1, boss: true }),
  ]
  // Twelve minutes of fighting and wandering, a frame at a time, without rendering a sample.
  const sizes: number[] = []
  let frame = 0
  for (let t = 0; t < 720; t += 1 / 60, frame++) {
    ctx.currentTime = t
    const m = moods[floor(t / 100) % 3]
    mix.ambience(m, 1 / 60)
    if (frame % 3 === 0) {
      const burst: Cue[] = [
        cue('fire', at(0, 0)),
        cue(frame % 9 ? 'hit' : 'crit', at(0, 0)),
        cue('lightShot', at(rnd(-9, 9), rnd(-9, 9))),
        cue('step', at(0, 0), 0.8),
      ]
      mix.play(burst, ear, 0)
    }
    if (frame % 600 === 0) {
      const n = reach(ctx)
      if (frame % 6000 === 0) sizes.push(n)
    }
  }
  // And a minute of quiet, for everything to be let go.
  for (let t = 720; t < 780; t += 1 / 60) {
    ctx.currentTime = t
    mix.ambience(calm({ area: 0 }), 1 / 60)
  }
  mix.play([], ear, 0)
  const rest = reach(ctx)
  if (REPORT) console.log('reachable nodes over time', sizes.join(' '), 'at rest', rest, mix.load)
  expect(max(...sizes)).toBeLessThan(1100)
  expect(rest).toBeLessThan(260)
  expect(mix.load.nodes).toBeLessThan(40)
}, 240000)

// The recordings (public/sfx) stand in for forged sounds once they load. Decoded here with ffmpeg where it is
// installed; each cue made from them has to sit where the forged cue sits in the mix.
const ffmpeg = Bun.which('ffmpeg')
function decode(name: string) {
  const out = Bun.spawnSync([
    ffmpeg!,
    '-loglevel',
    'error',
    '-i',
    `${import.meta.dir}/../../public/sfx/${name}.mp3`,
    '-f',
    'f32le',
    '-ac',
    '1',
    '-ar',
    '44100',
    '-',
  ])
  return {
    data: new Float32Array(
      out.stdout.buffer.slice(out.stdout.byteOffset, out.stdout.byteOffset + out.stdout.byteLength),
    ),
    sr: 44100,
  }
}
;(ffmpeg ? test : bunTest.skip)(
  'every recorded cue sits at the place in the mix of the forged one it stands in for',
  () => {
    for (const family of Object.keys(FAMILIES) as Family[]) setRecordings(family, FAMILIES[family].map(decode))
    try {
      const heard = (['step', 'land', 'hit', 'armor', 'explode', 'blast'] as Sound[]).map((kind) => {
        const g = measure(kind)
        if (REPORT) console.log(`recorded ${kind.padEnd(10)} ${f1(db(g.peak))} ${f1(g.loud)} ${f1(TARGET[kind])}`)
        return { kind, g }
      })
      for (const { kind, g } of heard) {
        expect(g.peak).toBeLessThan(0.99)
        expect(abs(g.loud - TARGET[kind])).toBeLessThan(kind === 'step' ? 4.5 : 3)
      }
    } finally {
      clearRecordings()
    }
  },
)

test('thunder rolls densely, and enough of it lies where a phone or a laptop can play it', () => {
  const k = new Kit(24000),
    rms = (x: Float32Array) => Math.sqrt(x.reduce((a, b) => a + b * b, 0) / x.length)
  for (let i = 0; i < 4; i++) {
    const x = EVENTS.thunder(k, KEYS[1]) as Float32Array,
      head = x.slice(0, 24000 * 2.5)
    expect(x.length / 24000).toBeGreaterThan(4.5)
    expect(rms(head)).toBeGreaterThan(0.2)
    expect(rms(k.bp(head.slice(), 600, 0.7))).toBeGreaterThan(0.08)
    // It dies away: nothing is cut off at the end.
    expect(rms(x.slice(-2400))).toBeLessThan(0.02)
  }
})
