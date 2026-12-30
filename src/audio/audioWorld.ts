// The world the scavenger walks through, as sound: weather, the sea, machines, the swarm overhead.
//
// None of it is a loop that can be caught repeating. What is continuous is noise steered by slow chance (a
// gust is never the same gust); what has grain (foam, shingle) is forged out of thousands of single
// drops and pebbles; and what happens once (a foghorn, a relay bank, the hull shifting) happens at times and
// places drawn afresh. Outdoors the wind has a left and a right that gust apart. Indoors every machine has a
// bearing, and turning the camera turns the room.
import type { Mood } from './audio'
import { type Kit, type Mode, ping, type Shot } from './audioForge'
import { degree, type Key, KEYS } from './audioScore'
import { Area } from '../game/ids'
import {
  type Bank,
  Bed,
  cos,
  exp,
  floor,
  max,
  min,
  PI,
  pick,
  random,
  type Rig,
  rnd,
  sin,
  smooth,
  sqrt,
  unit,
} from './audioVoice'

/** Each place's beds are set so that every place sounds about as loud as the next, whatever is in it. */
const TRIM = [0.88, 0.47, 0.43, 1, 1, 1]
/** And the same for what happens far off in each, which is meant to be heard only by someone listening. */
export const FAR = [0.5, 0.6, 0.5, 0.6, 0.6, 0.6]
/** When the game's last cut falls, in seconds after the core breaks. */
export const HUSH = 6.8

// ───────────────────────────── textures: forged once, then looped ─────────────────────────────

/**
 * Two channels of single small sounds, each somewhere of its own between the ears. A few dozen are made and
 * each is used many times over: nobody can tell one raindrop from another, only that there are thousands.
 */
function grains(
  k: Kit,
  seconds: number,
  count: number,
  grain: () => Float32Array,
  level: () => number,
): [Float32Array, Float32Array] {
  const l = k.buf(seconds),
    r = k.buf(seconds),
    n = l.length,
    pool = Array.from({ length: min(count, 56) }, grain)
  for (let i = 0; i < count; i++) {
    const g = pool[floor(random() * pool.length)],
      at = floor(random() * n),
      side = random() * (PI / 2),
      v = level(),
      gl = v * cos(side),
      gr = v * sin(side)
    // Each wraps round the end, so the loop has no seam to hear.
    for (let j = 0; j < g.length; j++) {
      const p = (at + j) % n
      l[p] += g[j] * gl
      r[p] += g[j] * gr
    }
  }
  return [l, r]
}
const TEXTURES: Record<string, (k: Kit) => Shot> = {
  // Foam: more bubbles than can be counted, bursting.
  foam(k) {
    return grains(
      k,
      5,
      15000,
      () => ping(k, rnd(2800, 9500), rnd(0.0006, 0.002), 0.2),
      () => 0.04 + 0.3 * random() ** 3,
    )
  },
  // Shingle: pebbles knocking as the water drags them back down.
  shingle(k) {
    return grains(
      k,
      5,
      1100,
      () => ping(k, rnd(1300, 4600), rnd(0.0012, 0.005), 0.9),
      () => 0.03 + 0.6 * random() ** 4,
    )
  },
}

// ───────────────────────────── what happens now and then, far off ─────────────────────────────

const knock = (k: Kit, hz: number, tau: number) => k.hit(k.bp(k.noise(tau * 7 + 0.004, 'pink'), hz, 1.2), tau, 0.0005)
const low = (k: Kit, from: number, to: number, tau: number) =>
  k.hit(k.osc(tau * 9, 'sine', [0, from, tau * 1.6, to], 0), tau, 0.004)
function rings(k: Kit, seconds: number, list: Mode[]) {
  const out = k.buf(seconds),
    blow = k.hit(k.noise(0.02), 0.002, 0.0003)
  for (const [hz, level, tau] of list) {
    const part = k.buf(min(seconds, tau * 7))
    part.set(blow.subarray(0, min(blow.length, part.length)))
    const q = max(2, PI * hz * tau)
    k.add(out, k.ring(part, hz, q), 0, (level * 14) / sqrt(q))
  }
  return out
}
export const EVENTS: Record<string, (k: Kit, key: Key) => Shot> = {
  // Thunder, miles off: a roll that tumbles over itself and runs out along the hills. The deep of it is felt on good
  // speakers; the rumble above that is what a laptop or a phone can play, so it has to carry the sound by itself.
  thunder(k) {
    const len = rnd(5, 7),
      out = k.env(k.lp(k.noise(len, 'brown'), [0, 170, 0.6, 210, len, 80]), [
        0,
        0,
        0.2,
        0.8,
        1,
        0.55,
        len * 0.5,
        0.3,
        len,
        0,
      ])
    k.norm(out, 0.6)
    for (let i = 0, t = 0.05; i < 7 && t < len - 1.8; i++, t += rnd(0.25, 0.75)) {
      const far = 1 / (1 + 0.28 * i),
        roll = k.hit(k.bp(k.noise(1.8, 'pink'), rnd(330, 560) * (0.55 + 0.45 * far), 0.6), rnd(0.25, 0.5), 0.07)
      k.add(out, k.norm(roll), t, rnd(0.55, 0.9) * far)
    }
    // Leaned on, so that it is loud by being dense rather than by its peaks.
    return k.norm(k.drive(out, 1.8), 0.9)
  },
  // The village: a loose pipe knocked by the wind against a wall, down the street.
  pipe(k) {
    const f = rnd(300, 520),
      out = k.buf(2.4)
    for (let i = 0, t = 0, n = pick([1, 2, 2, 3]); i < n; i++, t += rnd(0.22, 0.5))
      k.add(
        out,
        rings(k, 1.9, [
          [f, 0.5, 0.5],
          [f * 2.46, 0.3, 0.3],
          [f * 4.2, 0.18, 0.16],
          [f * 6.1, 0.08, 0.09],
        ] as Mode[]),
        t,
        1 / (1 + i),
      )
    return k.norm(out, 0.8)
  },
  // A foghorn, a long way out in the mist: two reeds a hair apart, and the valley holding the note after.
  foghorn(k, key) {
    const f = key.root / 4,
      T = 6.6,
      horn = k.osc(T, 'saw', f)
    k.add(horn, k.osc(T, 'saw', f * 1.006))
    k.add(horn, k.osc(T, 'sine', f * 2, 0), 0, 0.6)
    return k.norm(k.env(k.lp(horn, [0, 160, 2.4, 520, 3.6, 380, 6, 140], 1.2), [0, 0, 2.4, 1, 3.6, 1, 6.4, 0]), 0.8)
  },
  // The bog gives up a bubble or two.
  bubble(k) {
    const out = k.buf(1.2)
    for (let i = 0, t = 0, n = floor(rnd(1, 4)); i < n; i++, t += rnd(0.12, 0.35)) {
      const f = rnd(110, 260)
      k.add(out, k.hit(k.osc(0.12, 'sine', [0, f, 0.06, f * 2.4], 0), 0.02, 0.008), t, rnd(0.4, 1))
      k.add(out, knock(k, f * 4, 0.008), t + 0.05, 0.15)
    }
    return k.norm(out, 0.8)
  },
  // Gulls over the water, calling two or three times as they cross.
  gulls(k) {
    const out = k.buf(2.2)
    for (let i = 0, t = 0, n = floor(rnd(2, 5)); i < n; i++, t += rnd(0.25, 0.45)) {
      const f = rnd(1250, 1750),
        line = [0, f, 0.12, f * 1.45, 0.3, f * 0.95],
        cry = k.ring(k.noise(0.34, 'pink'), line, 26)
      k.add(cry, k.osc(0.34, 'saw', line), 0, 0.25)
      k.add(out, k.env(k.shake(k.lp(cry, 4200), 31, 0.4), [0, 0, 0.04, 1, 0.3, 0]), t, rnd(0.5, 1))
    }
    return k.norm(out, 0.8)
  },
  // A buoy's bell, tolled by the swell.
  buoy(k, key) {
    const f = degree(key, random() < 0.5 ? 0 : 2) * 1.5
    return k.norm(
      rings(k, 4, [
        [f, 0.5, 1.1],
        [f * 2.01, 0.3, 0.7],
        [f * 2.76, 0.24, 0.5],
        [f * 4.07, 0.12, 0.3],
        [f * 5.41, 0.06, 0.15],
      ] as Mode[]),
      0.8,
    )
  },
  // The server halls: a bank of drives seeking, somewhere among the racks. Ticks, not notes.
  drives(k) {
    const out = k.buf(1.4)
    for (let i = 0, t = 0, n = floor(rnd(4, 14)); i < n && t < 1.2; i++) {
      k.add(out, k.hit(k.ring(k.noise(0.03, 'pink'), rnd(1500, 4200), 7), 0.004, 0.0006), t, rnd(0.3, 1))
      t += pick([0.03, 0.04, 0.04, 0.07, 0.12, 0.2])
    }
    return k.norm(out, 0.8)
  },
  // A fan runs up as a rack takes a load, and settles again.
  fan(k) {
    const len = rnd(3, 5),
      air = k.bp(k.noise(len, 'pink'), [0, 380, len * 0.5, 820, len, 420], 2.2)
    k.add(air, k.lp(k.osc(len, 'saw', [0, 110, len * 0.5, 165, len, 120]), 700), 0, 0.05)
    return k.norm(k.swell(air, len * 0.5, len * 0.5, 1.4), 0.8)
  },
  // Relays clack in a bank, two or three in a hurry.
  relays(k) {
    const out = k.buf(0.5)
    for (let i = 0, t = 0, n = floor(rnd(2, 5)); i < n; i++, t += rnd(0.03, 0.09)) {
      k.add(out, knock(k, rnd(1400, 2400), 0.004), t, 1)
      k.add(out, low(k, 150, 90, 0.012), t, 0.5)
    }
    return k.norm(out, 0.8)
  },
  // The assembly room: a press comes down somewhere on the floor, and its frame rings.
  press(k) {
    const f = rnd(150, 230)
    return k.norm(
      k.sum(
        1.6,
        [low(k, 72, 34, 0.09), 0, 1],
        [k.hit(k.lp(k.noise(0.3, 'brown'), 420), 0.05, 0.004), 0, 2],
        [knock(k, 900, 0.01), 0, 0.5],
        [
          rings(k, 1.5, [
            [f, 0.4, 0.3],
            [f * 2.7, 0.22, 0.2],
            [f * 4.3, 0.1, 0.1],
          ] as Mode[]),
          0.008,
          0.5,
        ],
      ),
      0.8,
    )
  },
  // A servo runs up to its work and back.
  servo(k) {
    const len = rnd(1.2, 2.4),
      line = [0, 520, len * 0.5, 1050, len, 640],
      whine = k.ring(k.noise(len, 'pink'), line, 30)
    k.add(whine, k.lp(k.osc(len, 'saw', line), 1900), 0, 0.2)
    return k.norm(k.env(whine, [0, 0, 0.15, 1, len * 0.7, 1, len, 0]), 0.8)
  },
  // Steam let off from a line overhead.
  steam(k) {
    const len = rnd(0.9, 1.8)
    return k.norm(
      k.env(k.bp(k.noise(len + 0.8), [0, 3200, 0.1, 2300, len + 0.8, 1500], 0.9), [
        0,
        0,
        0.1,
        1,
        len,
        0.8,
        len + 0.8,
        0,
      ]),
      0.8,
    )
  },
  // The mothership: the hull creaks as something shifts its weight.
  creak(k) {
    const f = rnd(48, 72),
      len = rnd(1.2, 2.2),
      line: number[] = []
    // Stick and slip: the pitch holds, lets go, holds.
    for (let t = 0, g = f; t < len; t += rnd(0.08, 0.25)) {
      line.push(t, g)
      g *= rnd(1.01, 1.09)
    }
    const groan = k.ring(k.osc(len, 'saw', line), [0, 300, len, 520], 6)
    return k.norm(k.env(k.shake(groan, rnd(11, 17), 0.5, true), [0, 0, len * 0.4, 1, len, 0]), 0.8)
  },
  // A far-off knock on the hull, once, in a very large room.
  toll(k, key) {
    const f = degree(key, pick([0, 4, 7]))
    return k.norm(
      k.sum(
        3.4,
        [
          rings(k, 3.4, [
            [f, 0.5, 0.9],
            [f * 1.5, 0.2, 0.6],
            [f * 2.83, 0.16, 0.3],
            [f * 4.2, 0.06, 0.12],
          ] as Mode[]),
          0,
          1,
        ],
        [low(k, 80, 44, 0.05), 0, 0.5],
      ),
      0.8,
    )
  },
}

/** Which far-off sounds each place has. */
const HERE = [
  ['pipe'],
  ['foghorn', 'bubble', 'thunder'],
  ['foghorn', 'gulls', 'buoy'],
  ['drives', 'fan', 'relays'],
  ['press', 'servo', 'steam'],
  ['creak', 'toll'],
]

/** Something with a place in the room: where it is heard from changes as the camera turns. */
interface Placed {
  bearing: number
  pan: StereoPannerNode
  dull: BiquadFilterNode
  bright: number
}

/** A sound from far off: the mix plays it, places it, and takes it out of the graph when it has ended. */
type Far = (buffer: AudioBuffer, pan: number, dull: number, level: number, drift?: number) => void

export class World {
  private readonly n: ReturnType<World['build']>
  private readonly farAt: number[] = Array.from({ length: 16 }, () => 0)
  // sea
  private rolling = 0
  private lit = false
  private bolt = 0
  private wave = random()
  private period = 9
  private height = 0.8
  private dir = 1
  // the mothership
  private surgeAt = 0
  private surge = 0

  constructor(
    private readonly rig: Rig,
    private readonly beds: AudioNode,
    private readonly after: AudioNode,
    /** The scavenger's own: dry, close, never ducked by a blow. */
    private readonly near: AudioNode,
    private readonly bank: Bank<string>,
  ) {
    this.n = this.build()
  }

  /** A forged loop, made the first time it is wanted. */
  private texture(name: string) {
    return this.bank.take('texture.' + name, '', 1, () => TEXTURES[name](this.rig.kit))
  }
  /** One far-off sound: three takes of each are kept for a place, made at half the rate (they are dulled by the way). */
  event(name: string, area: number) {
    return this.bank.take('far.' + name, 'a' + area, 3, () => EVENTS[name](this.bank.kit(true), KEYS[area]), true)
  }
  /** Have a place's far-off sounds made ahead of the first time one is due. */
  prepare(area: number) {
    // Outside, the sea is on its way: its loops are made before the first wave.
    if (area < Area.Halls)
      for (const name of ['foam', 'shingle'])
        this.bank.want('texture.' + name, '', 1, () => TEXTURES[name](this.rig.kit))
    for (const name of HERE[area])
      this.bank.want('far.' + name, 'a' + area, 3, () => EVENTS[name](this.bank.kit(true), KEYS[area]), true)
  }

  private placed(bearing: number, bright: number, to: AudioNode): Placed {
    const pan = this.rig.pan(0, to),
      dull = this.rig.biquad('lowpass', bright, 0.5, pan)
    return { bearing, pan, dull, bright }
  }

  private build() {
    const r = this.rig,
      { white, pink, brown } = r.noises,
      beds = this.beds

    // Wind: two bodies of air, one each side, that gust apart; a rumble under them; the hiss of it in heather
    // and grass; and in the hardest gusts a howl round stone, never on one note. Where there are wires and
    // rigging, they sing.
    const wind = new Bed(r, beds),
      side = (x: number) => {
        const g = r.gain(0, r.pan(x, wind.out)),
          tone = r.biquad('bandpass', 480, 0.8, g)
        r.loop(pink, tone)
        return { g, tone }
      },
      windA = side(-0.6),
      windB = side(0.6),
      windLow = r.gain(0.25, wind.out),
      grass = r.gain(0, wind.out),
      howlPan = r.pan(0, wind.out),
      howl = r.gain(0, howlPan),
      howlA = r.biquad('bandpass', 760, 24, howl),
      howlB = r.biquad('bandpass', 1010, 28, r.gain(0.6, howl)),
      wires = r.gain(0, wind.out),
      wireA = r.biquad('bandpass', 470, 40, wires),
      wireB = r.biquad('bandpass', 700, 40, wires)
    r.loop(brown, r.biquad('lowpass', 170, 0.7, windLow))
    r.loop(white, r.biquad('bandpass', 4300, 0.6, grass))
    r.drift(7, 0.5, grass.gain)
    r.loop(pink, howlA)
    r.loop(pink, howlB)
    r.loop(pink, wireA).connect(wireB)
    r.sway(0.071, 0.5, howlPan.pan)
    // Wind in the hood: low buffeting that comes with speed.
    const hood = new Bed(r, beds),
      hoodFlap = r.gain(0.7, hood.out)
    r.loop(brown, r.biquad('lowpass', 340, 0.7, hoodFlap))
    r.loop(pink, r.biquad('bandpass', 900, 0.7, r.gain(0.25, hoodFlap)))
    r.drift(9, 2.2, hoodFlap.gain)
    // What is left at the very end.
    const last = new Bed(r, this.after),
      lastTone = r.biquad('bandpass', 430, 0.9, last.out)
    r.loop(pink, lastTone)

    // Rain: the same recipe as the rain on rexmhall.com. A steady hiss
    // over a low rumble of it on the ground, the level breathing very slowly. No single drops, which ticked. Under
    // a roof it is only a dull patter overhead.
    const rain = new Bed(r, beds),
      rainRoof = r.biquad('lowpass', 15000, 0.5, rain.out),
      sheet = r.gain(0, rainRoof),
      rainBus = r.gain(1, sheet)
    r.loop(pink, r.biquad('highpass', 400, 0.7, r.biquad('lowpass', 8000, 0.5, r.gain(0.4, rainBus))))
    r.loop(brown, r.biquad('bandpass', 250, 0.8, r.gain(0.6, rainBus)))
    r.sway(0.07, 0.12, rainBus.gain)

    // Sea: the weight of the swell, the wave coming down, and what it leaves: spray that hangs and thins as
    // the water draws back, and shingle rattling after it, higher and fainter as the last of it runs out.
    // Each wave runs along the shore from one side to the other; the farther away, the duller and the narrower.
    const seaDull = r.biquad('lowpass', 16000, 0.5, beds),
      seaPan = r.pan(0, seaDull),
      sea = new Bed(r, seaPan),
      seaLow = r.gain(0.5, sea.out),
      seaWash = r.gain(0.3, sea.out),
      seaWashTone = r.biquad('bandpass', 600, 0.7, seaWash),
      sprayPan = r.pan(0, sea.out),
      spray = r.gain(0, sprayPan),
      sprayTone = r.biquad('lowpass', 9000, 0.5, spray),
      drag = r.gain(0, sprayPan),
      dragTone = r.biquad('bandpass', 2000, 0.8, drag)
    r.loop(brown, r.biquad('lowpass', 210, 0.7, seaLow))
    r.loop(pink, seaWashTone)
    r.loop(white, r.biquad('highpass', 3200, 0.7, r.gain(0.12, sprayTone)))

    // Server halls. A mains hum that beats slowly, felt more than heard and from nowhere; the air of a very
    // large room; and three things with a place in it: a bank of fans, a second farther off, and coolant
    // moving in a pipe.
    const servers = new Bed(r, beds),
      // The air of a big room: a body of it on each side, never the same, so that the room has width.
      air = (to: AudioNode, level: number, hz = 900) => {
        for (const x of [-0.85, 0.85]) r.loop(pink, r.biquad('lowpass', hz, 0.5, r.gain(level * 0.75, r.pan(x, to))))
      },
      fansA = this.placed(-1.1, 5200, servers.out),
      fansB = this.placed(2.0, 3200, servers.out),
      pipe = this.placed(0.55, 4200, servers.out),
      fansAg = r.gain(0.5, fansA.dull),
      fansBg = r.gain(0.42, fansB.dull),
      pipeG = r.gain(0.3, pipe.dull)
    r.osc('sine', 59.4, r.gain(0.085, servers.out))
    r.osc('sine', 59.93, r.gain(0.085, servers.out))
    r.osc('sawtooth', 118.9, r.biquad('lowpass', 300, 0.7, r.gain(0.04, servers.out)))
    air(servers.out, 0.6, 1500)
    r.loop(pink, r.biquad('bandpass', 520, 0.8, fansAg))
    r.loop(pink, r.biquad('bandpass', 1150, 1.4, r.gain(0.6, fansAg)))
    r.loop(white, r.biquad('bandpass', 3400, 1.1, r.gain(0.05, fansAg)))
    r.osc('sawtooth', 172, r.biquad('lowpass', 520, 0.7, r.gain(0.02, fansAg)))
    r.drift(0.35, 0.12, fansAg.gain)
    r.loop(pink, r.biquad('bandpass', 380, 0.9, fansBg))
    r.loop(pink, r.biquad('bandpass', 900, 1.2, r.gain(0.4, fansBg)))
    r.osc('sawtooth', 141, r.biquad('lowpass', 420, 0.7, r.gain(0.025, fansBg)))
    r.drift(0.27, 0.1, fansBg.gain)
    r.loop(brown, r.biquad('bandpass', 240, 1.4, pipeG))
    r.loop(pink, r.biquad('bandpass', 2300, 1.6, r.gain(0.3, pipeG)))
    r.drift(3.6, 0.25, pipeG.gain)

    // The assembly room. A compressor's slow throb from under the floor; the furnace ahead, roaring and
    // flickering; a line of rollers off to one side; the air of the place.
    const foundry = new Bed(r, beds),
      throb = r.gain(0.13, foundry.out),
      throbTone = r.biquad('lowpass', 240, 1.2, throb),
      furnace = this.placed(0.3, 4500, foundry.out),
      furnaceG = r.gain(0.6, furnace.dull),
      line = this.placed(-1.45, 3000, foundry.out),
      lineG = r.gain(0.3, line.dull)
    r.sway(1.35, 0.14, throb.gain)
    r.osc('sawtooth', 41.2, throbTone)
    r.osc('sawtooth', 41.45, throbTone)
    r.osc('sine', 82.4, r.gain(0.3, throb))
    r.loop(brown, r.biquad('lowpass', 440, 0.7, furnaceG))
    r.loop(pink, r.biquad('bandpass', 760, 0.8, r.gain(0.9, furnaceG)))
    // The fire itself: it spits.
    const spit = r.gain(0.12, furnaceG)
    r.loop(white, r.biquad('bandpass', 2600, 0.9, spit))
    r.drift(11, 0.12, spit.gain)
    r.drift(1.7, 0.3, furnaceG.gain)
    r.osc('sawtooth', 88, r.biquad('lowpass', 340, 0.7, lineG))
    r.loop(pink, r.biquad('bandpass', 1300, 2, r.gain(1.3, lineG)))
    r.sway(7.3, 0.1, lineG.gain)
    air(foundry.out, 0.55, 1700)

    // The mothership. The core: a low tone that never holds still, and something like breathing over it.
    // And the hull itself, which sings very faintly in the key of the place, as a bottle does in a wind.
    const reactor = new Bed(r, beds),
      flutter = r.gain(0.26, reactor.out),
      reactorTone = r.biquad('lowpass', 240, 4, flutter),
      reactorA = r.osc('sawtooth', 36.7, reactorTone),
      reactorB = r.osc('sawtooth', 55.1, r.gain(0.6, reactorTone)),
      reactorC = r.osc('sine', 73.4, r.gain(0.3, flutter)),
      flutterRate = r.sway(5, 0.1, flutter.gain),
      breathPan = r.pan(0, reactor.out),
      breath = r.gain(0.3, breathPan),
      breathAir = r.biquad('bandpass', 900, 0.8, r.gain(0.07, breath)),
      breathA = r.biquad('bandpass', 400, 6, breath),
      breathB = r.biquad('bandpass', 1400, 8, r.gain(0.8, breath)),
      hullPan = r.pan(0, reactor.out),
      hull = r.gain(1.1, hullPan),
      hullA = r.biquad('bandpass', 247, 34, hull),
      hullB = r.biquad('bandpass', 349, 38, r.gain(0.7, hull))
    r.loop(pink, breathA)
    r.loop(pink, breathB)
    r.loop(pink, breathAir)
    r.sway(0.05, 0.6, breathPan.pan)
    r.loop(pink, hullA)
    r.loop(pink, hullB)
    r.drift(0.3, 0.5, hull.gain)
    r.sway(0.037, 0.7, hullPan.pan)
    air(reactor.out, 0.5, 1100)

    // The swarm: the hum of propellers, a pair of blades for every five drones or so, the two of each pair a
    // little apart so that they beat and whir as real rotors do, each pair drifting on its own and tuned loosely
    // to the key of the place so that forty of them hum together and never grate. And the air they move.
    const swarm = new Bed(r, beds),
      swarmTone = r.biquad('highpass', 120, 0.7, r.biquad('lowpass', 520, 0.6, swarm.out)),
      rotors = [0, 4, 7, 8, 11, 14, 2, 9].map((step, i) => {
        const pan = r.pan([0.2, -0.35, 0.5, -0.6, 0.7, -0.2, 0.35, -0.5][i], swarmTone),
          g = r.gain(0, pan),
          o = r.osc('sawtooth', 150, r.gain(0.55, g)),
          twin = r.osc('sawtooth', 152, r.gain(0.45, g))
        r.sway(0.03 + 0.011 * i, 0.3, pan.pan)
        r.drift(1.2, 0.012, g.gain)
        return { step, g, o, twin }
      }),
      swarmAir = r.gain(0.05, swarm.out)
    r.loop(pink, r.biquad('bandpass', 1900, 0.8, swarmAir))
    r.drift(5, 0.025, swarmAir.gain)

    // The gun close to overheating: metal ticking and a thin whistle of air through it, not a tone.
    const heat = new Bed(r, beds),
      sizzle = r.gain(0.5, heat.out),
      whistle = r.biquad('bandpass', 2300, 30, r.gain(1.4, heat.out))
    r.loop(white, r.biquad('bandpass', 4200, 0.8, sizzle))
    r.drift(18, 2, sizzle.gain)
    r.loop(pink, whistle)

    // The lift drone carrying the scavenger: four rotors a little apart, so that they beat, and the wash
    // coming down round the hood. It works harder the longer it holds.
    const hover = new Bed(r, this.near),
      hoverTone = r.biquad('lowpass', 880, 0.9, r.gain(0.5, hover.out)),
      blades = [94, 96.4, 99.1, 101.7].map((f, i) => ({
        f,
        o: r.osc('sawtooth', f, r.gain(i < 2 ? 1 : 0.8, hoverTone)),
      })),
      wash = r.gain(0.5, hover.out)
    r.loop(pink, r.biquad('bandpass', 950, 0.7, wash))
    r.osc('sine', 97, r.gain(0.3, wash.gain as unknown as AudioNode))
    r.drift(4, 0.2, wash.gain)

    return {
      wind,
      windA,
      windB,
      grass,
      howl,
      howlA,
      howlB,
      wires,
      wireA,
      wireB,
      hood,
      last,
      lastTone,
      rain,
      rainRoof,
      sheet,
      sea,
      seaPan,
      seaDull,
      seaLow,
      seaWash,
      seaWashTone,
      sprayPan,
      spray,
      sprayTone,
      drag,
      dragTone,
      servers,
      fansA,
      fansB,
      pipe,
      foundry,
      furnace,
      line,
      reactor,
      reactorTone,
      reactorA,
      reactorB,
      reactorC,
      flutterRate,
      breath,
      breathA,
      breathB,
      hullA,
      hullB,
      swarm,
      rotors,
      heat,
      whistle,
      hover,
      blades,
      started: { sea: false },
    }
  }

  /** The beds by name, for a test to listen to one alone. */
  get beds$() {
    return this.n
  }

  /** The forged loops are only made, and only started, when the place first has sea in it. */
  private start(m: Mood) {
    const n = this.n,
      r = this.rig
    if (m.sea > 0.02 && !n.started.sea) {
      n.started.sea = true
      r.loop(this.texture('foam'), n.sprayTone)
      r.loop(this.texture('shingle'), n.dragTone)
    }
  }

  /**
   * Set every bed for the moment, some twenty times a second. `T` is the world's own clock, `step` the time
   * since the last call, `yaw` where the camera faces.
   */
  update(m: Mood, step: number, T: number, area: number, over: boolean, calm: boolean, yaw: number, level: AudioParam) {
    const n = this.n,
      r = this.rig,
      dead = m.death > 0,
      ending = m.ending > 0,
      key = KEYS[area]
    this.start(m)
    r.aim(level, TRIM[area], 1.5)

    // Wind. Each side has its own gusts over a swell they share. Outside it drifts across the field; in the
    // server halls a trace of it comes through the vents.
    const swell = 0.5 + 0.24 * sin(T * 0.21) + 0.14 * sin(T * 0.53 + 1.3),
      gustA = unit(swell + 0.12 * sin(T * 1.31 + 4) + 0.07 * sin(T * 2.9) + 0.06 * sin(T * 0.83)),
      gustB = unit(swell + 0.12 * sin(T * 1.13 + 1) + 0.07 * sin(T * 3.3 + 2) - 0.06 * sin(T * 0.83)),
      gust = (gustA + gustB) / 2,
      airs = [0.75, 1, 1.1, 0.22, 0, 0][area],
      vent = area === Area.Halls
    // Under a roof, or in the cave, the weather is outside.
    const under = m.roof && !m.indoors
    n.wind.level(over ? 0 : 0.62 * airs * (under ? 0.3 : 1), 0.6, step)
    r.aim(n.windA.g.gain, 0.25 + 0.75 * gustA ** 1.6, 0.4)
    r.aim(n.windB.g.gain, 0.25 + 0.75 * gustB ** 1.6, 0.4)
    r.aim(n.windA.tone.frequency, (vent ? 820 : 300) + 520 * gustA, 0.4)
    r.aim(n.windB.tone.frequency, (vent ? 760 : 330) + 560 * gustB, 0.4)
    r.aim(n.grass.gain, [0.05, 0.11, 0.09, 0, 0, 0][area] * gust * gust, 0.5)
    r.aim(n.howl.gain, [3, 6, 7, 5, 0, 0][area] * unit((gust - 0.6) / 0.4) ** 2, 0.5)
    r.aim(n.howlA.frequency, 560 + 420 * gustA, 0.6)
    r.aim(n.howlB.frequency, 760 + 520 * gustB, 0.7)
    const sing = [0.9, 0, 1, 0, 0, 0][area]
    r.aim(n.wires.gain, 1.5 * sing * unit((gust - 0.45) / 0.55) ** 2, 0.4)
    r.aim(n.wireA.frequency, (area === Area.Island ? 352 : 470) * (1 + 0.03 * gust), 0.5)
    r.aim(n.wireB.frequency, (area === Area.Island ? 528 : 700) * (1 + 0.04 * gust), 0.5)
    n.hood.level(m.indoors || calm ? 0 : 0.2 * unit(m.speed) ** 1.5 + (m.hover ? 0.1 : 0), 0.25, step)
    n.last.level(over ? 0.05 * (1 - 0.6 * smooth(14, 16.5, m.ending)) * (0.6 + 0.4 * gust) : 0, 1.6, step)
    r.aim(n.lastTone.frequency, 330 + 260 * gust, 0.8)

    // Rain: steady, and only as loud as it is heavy.
    const wet = unit(m.rain)
    n.rain.level(over ? 0 : wet > 0 ? (m.indoors || under ? 0.5 : 1) : 0, under ? 0.5 : 1.2, step)
    r.aim(n.sheet.gain, 0.42 * sqrt(wet), 1)
    r.aim(n.rainRoof.frequency, m.indoors || under ? 1100 : 15000, under ? 0.3 : 0.8)

    // Sea: each wave gathers, breaks, and draws back. No two are the same size, and each runs along the
    // shore, across the field. The nearer the water, the brighter and wider it is.
    this.wave += step / this.period
    if (this.wave >= 1) {
      this.wave -= 1
      this.period = rnd(7, 11.5)
      this.height = rnd(0.55, 1)
      this.dir = random() < 0.5 ? -1 : 1
    }
    const p = this.wave,
      near = unit(m.sea),
      h = this.height,
      breaking = p >= 0.42,
      wash = h * max(breaking ? exp(-(p - 0.42) * 7) : 0, 0.55 * min(1, p / 0.42) ** 2),
      // Spray is thrown up by the break and hangs, thinning; the drag starts as the water turns.
      thrown = breaking ? h * smooth(0.42, 0.47, p) * exp(-(p - 0.47) * 4.2) : 0.06 * h * (p / 0.42) ** 2,
      back = breaking ? unit((p - 0.47) / 0.5) : 0,
      dragging = breaking ? h * smooth(0.5, 0.6, p) * exp(-(p - 0.6) * 3.4) : 0,
      along = this.dir * (p * 1.1 - 0.55) * (0.25 + 0.75 * near)
    n.sea.level(over ? 0 : 0.55 * near, 1.2, step)
    r.aim(n.seaPan.pan, along, 0.3)
    r.aim(n.seaDull.frequency, 1800 + 14000 * near * near, 0.6)
    r.aim(n.seaWash.gain, 0.2 + 0.8 * wash, 0.18)
    r.aim(n.seaWashTone.frequency, 400 + 1500 * wash, 0.18)
    r.aim(n.seaLow.gain, 0.35 + 0.35 * wash, 0.4)
    // The spray recedes: quieter, duller and farther along the shore as it goes.
    r.aim(n.spray.gain, (0.25 + 0.6 * near) * thrown, 0.12)
    r.aim(n.sprayTone.frequency, 11000 - 8200 * back, 0.25)
    r.aim(n.sprayPan.pan, max(-1, min(1, this.dir * 0.5 * back * near)), 0.4)
    r.aim(n.drag.gain, (0.15 + 0.5 * near) * dragging, 0.15)
    r.aim(n.dragTone.frequency, 1500 + 3200 * back, 0.3)

    // The machines, each at its bearing from the camera: to one side, or duller behind.
    n.servers.level(area === Area.Halls && !over ? 0.2 : 0, 1.2, step)
    n.foundry.level(area === Area.Chamber && !over ? 0.16 : 0, 1.2, step)
    n.reactor.level(area === Area.Ship && !over ? 0.2 : 0, 1.2, step)
    const here = area === Area.Halls ? [n.fansA, n.fansB, n.pipe] : area === Area.Chamber ? [n.furnace, n.line] : []
    for (const s of here) {
      const rel = s.bearing - yaw,
        front = cos(rel)
      r.aim(s.pan.pan, 0.85 * sin(rel), 0.12)
      r.aim(s.dull.frequency, s.bright * (front < 0 ? 0.45 + 0.55 * (1 + front) : 1), 0.15)
    }
    if (area === Area.Ship) {
      // It breathes, and now and then it lurches. Once the core breaks it runs away.
      if (T > this.surgeAt) {
        this.surge = 1
        this.surgeAt = T + rnd(5, 13)
      }
      this.surge = max(ending ? min(1, m.ending / 2) : 0, this.surge * exp(-step * 1.2))
      // The nearer the fight with the core, the harder it works.
      const strain = m.boss ? 0.5 + 0.5 * unit(m.fight) : 0,
        lung = 0.5 + 0.5 * sin(T * (0.83 + 0.5 * strain) + 1.3 * sin(T * 0.11)),
        wander = 0.02 * sin(T * 0.37) + 0.008 * sin(T * 1.13) + 0.07 * this.surge,
        climb = (ending ? 1 + 0.11 * min(m.ending, HUSH) : 1) * (1 + 0.06 * strain)
      r.aim(n.reactorA.frequency, 36.7 * (1 + wander) * climb, 0.15)
      r.aim(n.reactorB.frequency, 55.1 * (1 + 1.6 * wander - 0.03 * this.surge) * climb, 0.15)
      r.aim(n.reactorC.frequency, 73.4 * (1 - 0.5 * wander) * climb, 0.15)
      r.aim(n.reactorTone.frequency, (150 + 300 * lung + 500 * this.surge + 160 * strain) * climb, 0.2)
      r.aim(n.flutterRate.frequency, 4 + 5 * (0.5 + 0.5 * sin(T * 0.19)) + 14 * this.surge + 4 * strain, 0.2)
      r.aim(n.breath.gain, 0.25 + 0.75 * lung, 0.3)
      r.aim(n.breathA.frequency, 320 + 380 * lung, 0.3)
      r.aim(n.breathB.frequency, 1300 + 700 * sin(T * 0.23), 0.3)
      r.aim(n.hullA.frequency, key.root * climb, 0.5)
      r.aim(n.hullB.frequency, degree(key, 3) * climb, 0.5)
    }

    // The swarm, retuned when the place changes.
    const drones = max(0, min(40, m.swarm))
    n.swarm.level(over || dead ? 0 : drones > 0 ? 0.11 * (0.45 + 0.55 * sqrt(drones / 40)) : 0, 0.8, step)
    n.rotors.forEach((v, i) => {
      r.aim(v.g.gain, 0.2 * unit((drones + 2 - i * 5) / 5), 0.6)
      const f = degree(key, v.step) / 2
      const hz = f * (1 + 0.012 * sin(T * (0.31 + 0.07 * i) + i * 1.7) + 0.005 * sin(T * (1.9 + 0.3 * i)))
      r.aim(v.o.frequency, hz, 0.25)
      // The twin runs a few cycles a second faster: the whir.
      r.aim(v.twin.frequency, hz + 3 + 1.5 * sin(T * (0.23 + 0.05 * i)), 0.25)
    })

    // Gun heat, and the lift drone.
    n.heat.level(calm ? 0 : 0.14 * smooth(0.6, 1, m.heat) ** 1.5, 0.12, step)
    r.aim(n.whistle.frequency, 1700 + 1100 * unit(m.heat), 0.1)
    const up = m.hover && !calm
    n.hover.level(up ? 0.26 : 0, up ? 0.07 : 0.16, step)
    // Under load the rotors run fast; let go, they sag as they fall away.
    for (const b of n.blades) r.aim(b.o.frequency, b.f * (up ? 1 + 0.03 * sin(T * 2.3 + b.f) : 0.74), up ? 0.12 : 0.2)
  }

  /**
   * What happens in each place now and then, far off. Nothing happens in a fight, so as not to cover it,
   * nor at the end: the last of the world is kept silent.
   */
  places(m: Mood, now: number, area: number, over: boolean, far: Far) {
    // Thunder answers the lightning a few seconds on, in a fight or out of one, and is louder as the storm comes over.
    const flash = m.flash ?? 0,
      lit = flash > 0.15
    if (lit && !this.lit && !this.rolling) {
      this.rolling = now + rnd(1.6, 3.2)
      this.bolt = 0
    }
    this.lit = lit
    if (this.rolling) this.bolt = max(this.bolt, flash)
    if (this.rolling && now > this.rolling) {
      this.rolling = 0
      const loud = (2.4 + 3.2 * unit(this.bolt)) * (m.roof ? 0.6 : 1)
      if (!over && !m.death && !m.ending && !m.menu && area === Area.Moor)
        far(this.event('thunder', area), rnd(-0.6, 0.6), m.roof ? 420 : 1100, loud, rnd(-0.8, 0.8))
    }
    if (over || m.death > 0 || m.ending > 0 || m.fight > 0.35 || m.boss) return
    const at = this.farAt,
      // The first time round only starts the clock, so that nothing sounds the moment a place is entered.
      due = (i: number, lo: number, hi: number) => {
        if (at[i] > now) return false
        const first = at[i] === 0
        at[i] = now + rnd(lo, hi)
        return !first
      },
      side = () => rnd(-0.85, 0.85),
      play = (name: string, dull: number, level: number, drift?: number) =>
        far(this.event(name, area), side(), dull, level, drift)

    if (area === Area.Village && due(0, 24, 60)) play('pipe', 1500, 0.5)
    if ((area === Area.Moor || area === Area.Island) && due(1, 70, 140)) play('foghorn', 420, 0.7)
    if (area === Area.Moor && due(2, 3.5, 9)) play('bubble', 900, 0.4)
    if (area === Area.Island && m.sea > 0.2 && due(3, 9, 26)) play('gulls', 3600, 0.3, side())
    if (area === Area.Island && due(4, 28, 70)) play('buoy', 2600, 0.5)
    if (area === Area.Halls) {
      if (due(5, 0.8, 4)) play('drives', 6000, rnd(0.1, 0.25))
      if (due(6, 10, 24)) {
        const from = random() < 0.5 ? -0.8 : 0.8
        far(this.event('fan', area), from, 2800, 0.5, -from)
      }
      if (due(7, 7, 18)) play('relays', 3200, 0.5)
    }
    if (area === Area.Chamber) {
      if (due(8, 5, 11)) play('press', 1800, 0.9)
      if (due(9, 9, 22)) play('servo', 3000, 0.2, side())
      if (due(12, 5, 12)) play('steam', 5000, rnd(0.25, 0.5))
    }
    if (area === Area.Ship) {
      if (due(10, 6, 15)) play('creak', 1500, 0.6)
      if (due(11, 14, 32)) play('toll', 3400, 0.5)
    }
  }
}
