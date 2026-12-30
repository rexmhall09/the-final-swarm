// What the mix is built on, between the workshop (audioForge.ts) and the Web Audio graph.
//   Rig    the context with its noise and the small helpers that build and steer nodes
//   Bank   every forged sound, made when it is first wanted, kept, and handed out one take at a time
//   Bed    a continuous layer that is taken out of the graph while it is silent
//   rooms  the two spaces a sound can ring in: open country, and a hall of steel
import { abs, type Buf, exp, floor, Kit, max, min, random, rnd, type Shot, sqrt, tanh } from './audioForge'

export { abs, exp, floor, max, min, random, rnd, sqrt, tanh }
export { pick, vary, PI, sin, cos } from './audioForge'
export const { hypot } = Math
export const unit = (x: number) => max(0, min(1, x))
export const smooth = (a: number, b: number, x: number) => {
  const t = unit((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export type Colour = 'white' | 'pink' | 'brown'

/** Noise that loops without a seam, two channels that have nothing to do with each other. */
export function noise(c: BaseAudioContext, colour: Colour, seconds: number) {
  const k = new Kit(c.sampleRate),
    n = k.n(seconds),
    buffer = c.createBuffer(2, n, c.sampleRate)
  for (let ch = 0; ch < 2; ch++)
    buffer.getChannelData(ch).set(k.norm(k.seamless(k.noise(seconds + 0.1, colour), 0.1), 0.98).subarray(0, n))
  return buffer
}

/** Put a forged sound into a buffer the context can play. Its last few thousandths of a second are faded. */
export function toBuffer(c: BaseAudioContext, shot: Shot, rate = c.sampleRate) {
  const sides = shot instanceof Float32Array ? [shot] : shot,
    n = sides[0].length,
    buffer = c.createBuffer(sides.length, n, rate),
    fade = min(n, floor(0.005 * rate))
  sides.forEach((x, ch) => {
    for (let i = 0; i < fade; i++) x[n - 1 - i] *= i / fade
    buffer.getChannelData(ch).set(x)
  })
  return buffer
}

/**
 * Open country: nothing comes back at first, then the land answers, late, dull and from all round, with the
 * face of a hill or a cliff heard as a slap or two in it. It is what makes a shot outdoors a shot outdoors.
 */
export function openAir(c: BaseAudioContext) {
  const rate = c.sampleRate,
    seconds = 1.9,
    n = floor(rate * seconds),
    buffer = c.createBuffer(2, n, rate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch),
      slaps = [0.19 + 0.03 * ch, 0.33 - 0.04 * ch, 0.52 + 0.05 * ch].map((t) => t * rnd(0.92, 1.08))
    let low = 0
    for (let i = 0; i < n; i++) {
      const t = i / rate
      // The farther the echo has come, the less of its top is left: from five kilohertz down to under one.
      low += (random() * 2 - 1 - low) * (0.11 + 0.5 * exp(-t * 4))
      let level = smooth(0.05, 0.2, t) * exp(-t / 0.36)
      for (const s of slaps) level += 1.6 * exp(-(((t - s) / 0.012) ** 2)) * exp(-s * 2)
      data[i] = low * level
    }
  }
  return buffer
}

/**
 * A hall of steel and concrete: the walls answer at once, one after another from either side, and then the
 * room goes on for three seconds, darker as it goes.
 */
export function hall(c: BaseAudioContext) {
  const rate = c.sampleRate,
    seconds = 3.2,
    n = floor(rate * seconds),
    buffer = c.createBuffer(2, n, rate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch)
    let low = 0
    for (let i = 0; i < n; i++) {
      const t = i / rate
      low += (random() * 2 - 1 - low) * (0.14 + 0.8 * exp(-t * 2.2))
      data[i] = low * exp(-t / 0.46) * smooth(0.012, 0.09, t) * 0.5
    }
    // The first walls: single returns, each a little duller and from the other side.
    for (let k = 0, t = 0.011 + 0.006 * ch; k < 9; k++) {
      const at = floor(t * rate),
        level = 0.9 * exp(-t * 16) * ((k + ch) & 1 ? 1 : 0.45)
      for (let i = 0; i < 40 && at + i < n; i++) data[at + i] += level * (random() * 2 - 1) * exp(-i / (4 + 2 * k))
      t += rnd(0.006, 0.016)
    }
  }
  return buffer
}

/** Straight up to 0.6, then bending over to a ceiling just under full scale. Input is halved first. */
export function ceiling() {
  const n = 4097,
    curve = new Float32Array(n),
    knee = 0.6,
    top = 0.97
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * 2,
      a = abs(x)
    curve[i] = Math.sign(x) * (a <= knee ? a : knee + (top - knee) * tanh((a - knee) / (top - knee)))
  }
  return curve
}

/** The context, its noise, and the small helpers that build and steer nodes. */
export class Rig {
  readonly noises: Record<Colour, AudioBuffer>
  readonly kit: Kit
  private readonly aims = new Map<AudioParam, number>()
  constructor(readonly ctx: BaseAudioContext) {
    this.kit = new Kit(ctx.sampleRate)
    this.noises = {
      white: noise(ctx, 'white', 3),
      pink: noise(ctx, 'pink', 5),
      brown: noise(ctx, 'brown', 5),
    }
  }

  /** Glide a parameter to a value, unless it is already on its way there. */
  aim(p: AudioParam, v: number, glide = 0.2) {
    const last = this.aims.get(p)
    if (last !== undefined && abs(last - v) <= 0.01 * abs(v) + 1e-5 && (v !== 0 || last === 0)) return
    this.aims.set(p, v)
    p.setTargetAtTime(v, this.ctx.currentTime, glide)
  }
  gain(v: number, to?: AudioNode) {
    const g = this.ctx.createGain()
    g.gain.value = v
    if (to) g.connect(to)
    return g
  }
  biquad(type: BiquadFilterType, f: number, q: number, to: AudioNode) {
    const b = this.ctx.createBiquadFilter()
    b.type = type
    b.frequency.value = f
    b.Q.value = q
    b.connect(to)
    return b
  }
  /** A buffer going round for good, from somewhere in the middle of it. */
  loop(buffer: AudioBuffer, to: AudioNode | AudioParam, rate = 1) {
    const s = this.ctx.createBufferSource()
    s.buffer = buffer
    s.loop = true
    s.playbackRate.value = rate
    s.connect(to as AudioNode)
    s.start(0, random() * (buffer.duration - 0.1))
    return s
  }
  osc(type: OscillatorType, f: number, to: AudioNode | AudioParam) {
    const o = this.ctx.createOscillator()
    o.type = type
    o.frequency.value = f
    o.connect(to as AudioNode)
    o.start()
    return o
  }
  /** A slow wobble on a parameter that runs for good. */
  sway(rate: number, depth: number, target: AudioParam, type: OscillatorType = 'sine') {
    return this.osc(type, rate, this.gain(depth, target as unknown as AudioNode))
  }
  /**
   * A parameter moved by chance and not by a wave: noise slowed right down. Nothing made with it ever comes
   * round again, which is the difference between weather and a loop.
   */
  drift(hz: number, depth: number, target: AudioParam) {
    const slow = this.biquad('lowpass', hz, 0.5, this.gain(depth, target as unknown as AudioNode))
    return this.loop(this.noises.white, slow)
  }
  pan(x: number, to: AudioNode) {
    const p = this.ctx.createStereoPanner()
    p.pan.value = x
    p.connect(to)
    return p
  }
  /** A forged sound as a buffer of this context. */
  buffer(shot: Shot, rate = this.ctx.sampleRate) {
    return toBuffer(this.ctx, shot, rate)
  }
}

/**
 * Every forged sound. One is made the first time it is wanted and kept; the mix can also ask for sounds ahead
 * of time (`want`) and have them made a take at a time while nothing else needs doing (`work`).
 */
export class Bank<Key extends string> {
  private readonly kept = new Map<string, AudioBuffer[]>()
  private readonly turn = new Map<string, number>()
  private queue: [Key, string, () => Shot, number, boolean][] = []
  private readonly half: Kit
  constructor(private readonly rig: Rig) {
    this.half = new Kit(rig.ctx.sampleRate / 2)
  }
  /** Sounds made of rumble can be made at half the rate, for half the work, and nobody can tell. */
  kit(half: boolean) {
    return half && this.rig.ctx.sampleRate >= 40000 ? this.half : this.rig.kit
  }
  private forge(id: string, make: () => Shot, half: boolean) {
    const list = this.kept.get(id) ?? [],
      buffer = this.rig.buffer(make(), this.kit(half).sr)
    list.push(buffer)
    this.kept.set(id, list)
    return buffer
  }
  /** One take of a sound, and never the same take twice running. `takes` is how many there should be in all. */
  take(kind: Key, version: string, takes: number, make: () => Shot, half = false) {
    const id = kind + ':' + version,
      list = this.kept.get(id)
    if (!list) {
      // Wanted now and not made yet: make the one, and leave the rest for later.
      const first = this.forge(id, make, half)
      for (let i = 1; i < takes; i++) this.queue.push([kind, version, make, takes, half])
      return first
    }
    let i = floor(random() * list.length)
    if (list.length > 1 && i === this.turn.get(id)) i = (i + 1) % list.length
    this.turn.set(id, i)
    return list[i]
  }
  /** Let go of every take of a kind, and any still waiting to be made, so the next is made afresh. */
  forget(kind: Key) {
    for (const id of [...this.kept.keys()]) if (id.startsWith(kind + ':')) this.kept.delete(id)
    this.queue = this.queue.filter((q) => q[0] !== kind)
  }
  /** Ask for a sound ahead of the moment it is needed. */
  want(kind: Key, version: string, takes: number, make: () => Shot, half = false) {
    const id = kind + ':' + version
    if (this.kept.has(id) || this.queue.some((q) => q[0] === kind && q[1] === version)) return
    for (let i = 0; i < takes; i++) this.queue.push([kind, version, make, takes, half])
  }
  /** Make one of the sounds that were asked for. True while there are more. */
  work() {
    const next = this.queue.shift()
    if (next) {
      const [kind, version, make, takes, half] = next,
        id = kind + ':' + version
      if ((this.kept.get(id)?.length ?? 0) < takes) this.forge(id, make, half)
    }
    return this.queue.length > 0
  }
  get waiting() {
    return this.queue.length
  }
}

/** A continuous layer. It is taken out of the graph while it is silent, so it costs nothing. */
export class Bed {
  readonly out: GainNode
  private on = false
  private quiet = 0
  constructor(
    private readonly rig: Rig,
    private readonly to: AudioNode,
  ) {
    this.out = rig.ctx.createGain()
    this.out.gain.value = 0
  }
  level(v: number, glide: number, dt: number) {
    if (v > 0.0005) {
      if (!this.on) this.out.connect(this.to)
      this.on = true
      this.quiet = 0
    } else if (this.on && (this.quiet += dt) > glide * 7 + 0.5) {
      this.out.disconnect()
      this.on = false
    }
    this.rig.aim(this.out.gain, v, glide)
  }
}

export type { Buf, Shot }
