// The music: understated, and one piece from the village to the core.
//
// There is a single theme, eight notes of a lament: a call that goes up a fourth and falls back, and an answer
// that walks home to the keynote. The village plays the call alone on a harp and leaves it unanswered. On the
// moor a low whistle takes it up and finishes it; on the island it opens out, a second strain over fuller
// chords. Inside, the harp and the whistle are gone: the same notes come back on glass, slower, and since the
// keys darken (Dorian, Aeolian, then Phrygian, then Locrian) the same steps of the scale no longer make the
// same tune. In the assembly room only its first two notes are left, turned over and over. In the mothership
// it is whole again, on a hollow voice, its opening fourth bent to a tritone, and this once it reaches home.
//
// Under it a bed of chords that melt into one another, about fifteen seconds each. A fight does not change
// the tune: it opens the chords, brings a frame drum in under them (a struck hull indoors), then a long high
// voice; a guardian adds weight below that. The tune itself stays out of a fight.
import type { Mood } from './audio'
import { crack, type Kit, type Mode, type Shot, struck, thud } from './audioForge'
import { type Bank, Bed, floor, max, min, PI, pick, random, type Rig, rnd, sin, smooth } from './audioVoice'

const DORIAN = [0, 2, 3, 5, 7, 9, 10],
  AEOLIAN = [0, 2, 3, 5, 7, 8, 10],
  PHRYGIAN = [0, 1, 3, 5, 7, 8, 10],
  LOCRIAN = [0, 1, 3, 5, 6, 8, 10]

type Voice = 'harp' | 'whistle' | 'glass' | 'hollow'
type Timbre = 'warm' | 'cold' | 'hollow'
type Note = [step: number, beats: number]

export interface Key {
  root: number
  mode: number[]
  cold: boolean
  /** Silence between phrases, in beats. */
  gap: number
  /** The chord's own notes, as scale steps above its root. */
  voicing: number[]
  /** Chord plans: the scale step each chord is built on. */
  plans: number[][]
  /** What the chords are made of, who carries the tune, and who answers it. */
  pad: Timbre
  lead: Voice
  echo?: Voice
  /** The octave the tune sits in, as a multiple of the keynote. */
  register: number
  /** The order the phrases of the theme come in here. */
  order: number[]
  /** How slowly: a multiple of the theme's own note lengths. */
  slow: number
}

/** A key and a colour for each area: warmer and older outside, colder inside, unsettled at the core. */
export const KEYS: Key[] = [
  // The village, in D: hardly any chords at all, and the call alone.
  {
    root: 293.66,
    mode: DORIAN,
    cold: false,
    gap: 15,
    voicing: [0, 4, 8],
    plans: [
      [0, 0, 3, 0],
      [0, -1, 0, 0],
    ],
    pad: 'warm',
    lead: 'harp',
    register: 1,
    order: [0, 0, 1],
    slow: 1.15,
  },
  // Bog, cliffs and hills: the whistle finishes what the harp began.
  {
    root: 293.66,
    mode: AEOLIAN,
    cold: false,
    gap: 12,
    voicing: [0, 4, 8],
    plans: [
      [0, -2, -1, 0],
      [0, 2, -2, -1],
      [0, -2, 2, -1],
    ],
    pad: 'warm',
    lead: 'whistle',
    echo: 'harp',
    register: 1,
    order: [0, 1, 0, 1, 2],
    slow: 1,
  },
  // The causeway and island, in A: the second strain, and the fullest it gets.
  {
    root: 220,
    mode: DORIAN,
    cold: false,
    gap: 10,
    voicing: [0, 4, 9],
    plans: [
      [0, 3, -1, 0],
      [0, -1, 3, 4],
      [0, 2, 3, 0],
    ],
    pad: 'warm',
    lead: 'whistle',
    echo: 'harp',
    register: 2,
    order: [2, 3, 0, 1, 2, 1],
    slow: 1,
  },
  // Server halls, in C sharp: the call on glass.
  {
    root: 277.18,
    mode: PHRYGIAN,
    cold: true,
    gap: 13,
    voicing: [0, 3, 7],
    plans: [
      [0, 1, 0, -1],
      [0, -1, 1, 0],
      [0, 1, 3, 0],
    ],
    pad: 'cold',
    lead: 'glass',
    register: 2,
    order: [0, 0, 1],
    slow: 1.3,
  },
  // The assembly room, in C: two notes of it, turned over.
  {
    root: 261.63,
    mode: PHRYGIAN,
    cold: true,
    gap: 9,
    voicing: [0, 4, 8],
    plans: [
      [0, 1, 0, -2],
      [0, -2, 1, 0],
      [0, 1, -1, 0],
    ],
    pad: 'cold',
    lead: 'glass',
    echo: 'hollow',
    register: 2,
    order: [4, 5, 4, 6],
    slow: 1.2,
  },
  // The mothership, in B, with no true fifth: the whole theme, bent, and then home.
  {
    root: 246.94,
    mode: LOCRIAN,
    cold: true,
    gap: 8,
    voicing: [0, 1, 4],
    plans: [
      [0, 1, 0, -2],
      [0, 1, -1, 0],
    ],
    pad: 'hollow',
    lead: 'hollow',
    echo: 'glass',
    register: 1,
    order: [0, 1, 2, 3],
    slow: 1.35,
  },
]

/**
 * The theme, as steps of the scale above the keynote and beats. 0 and 1 are the call and its answer, 2 and 3
 * the second strain and its close; 4 to 6 are what is left of the call in the assembly room.
 */
const THEME: Note[][] = [
  [
    [4, 3],
    [7, 1],
    [6, 2],
    [4, 4],
  ],
  [
    [3, 1],
    [4, 1],
    [2, 2],
    [0, 5],
  ],
  [
    [4, 2],
    [5, 1],
    [7, 1],
    [8, 3],
    [7, 1],
    [4, 4],
  ],
  [
    [2, 2],
    [3, 1],
    [1, 1],
    [0, 6],
  ],
  [
    [4, 3],
    [7, 5],
  ],
  [
    [7, 3],
    [4, 5],
  ],
  [
    [4, 2],
    [7, 2],
    [6, 6],
  ],
]

export const degree = (k: Key, d: number) => k.root * 2 ** ((k.mode[((d % 7) + 7) % 7] + 12 * floor(d / 7)) / 12)

/** Beats in a chord, and seconds in a beat. Everything is placed on the half beat. */
const CHORD = 16,
  BEAT = 0.92

// ───────────────────────────── the instruments, forged ─────────────────────────────

/** A whole number of cycles of `hz` in a loop of `n` samples: a loop of it has no seam. */
const cycles = (k: Kit, n: number, hz: number) => max(1, Math.round((hz * n) / k.sr))

const INSTRUMENTS: Record<string, (k: Kit, hz: number) => Shot> = {
  // A small harp, wire strung: plucked with the nail, and the low strings ring longest.
  harp(k, hz) {
    const tau = 1.5 * (220 / hz) ** 0.35,
      string = k.pluck(min(4.5, tau * 3.2), hz, 0.34, tau)
    // The soundbox, knocked by the pluck.
    k.add(string, k.hit(k.bp(k.noise(0.05, 'pink'), 240, 2), 0.012, 0.001), 0, 0.25)
    // The nail leaves the string over a millisecond or two: a pluck, not a tick.
    return k.norm(k.edges(k.lp(string, 5200), 0.002), 0.9)
  },
  // A low whistle held: a loop, so that it can be held for any length. The breath in it is part of the note.
  whistle(k, hz) {
    const n = k.n(10 / 4.8),
      x = new Float32Array(n),
      f = (cycles(k, n, hz) * k.sr) / n,
      // Ten whole turns of the vibrato in the loop.
      vib = (2 * PI * 10) / n
    for (const [h, level] of [
      [1, 1],
      [2, 0.42],
      [3, 0.13],
      [4, 0.05],
      [5, 0.02],
    ]) {
      const w = (2 * PI * f * h) / k.sr,
        depth = (0.0035 * f * h) / 4.8
      for (let i = 0; i < n; i++) x[i] += level * sin(w * i + depth * sin(vib * i))
    }
    const fade = k.n(0.3),
      air = k.seamless(k.bp(k.noise((n + fade) / k.sr + 0.001, 'pink'), hz * 2, 2.5), 0.3)
    for (let i = 0; i < n; i++) x[i] += 0.8 * (air[i] ?? 0)
    return k.norm(x, 0.9)
  },
  // The start of a whistled note: the breath before the pipe speaks.
  chiff(k, hz) {
    return k.norm(k.hit(k.bp(k.noise(0.14, 'pink'), [0, hz * 2.6, 0.08, hz * 2], 2.5), 0.03, 0.008), 0.9)
  },
  // Glass, struck softly: two of each partial a hair apart, so that it shimmers as it dies.
  glass(k, hz) {
    const one = (f: number) =>
        k.modes(4.6, [
          [f, 1, 1.3],
          [f * 2.003, 0.3, 0.8],
          [f * 3.011, 0.13, 0.4],
          [f * 4.21, 0.05, 0.2],
        ] as Mode[]),
      x = k.add(one(hz), one(hz * 1.0026), 0, 0.7)
    return k.norm(k.hit(x, 6, 0.01), 0.9)
  },
  // The chords outside: something between a harmonium and bowed strings, three players never quite together.
  warm(k, hz) {
    const n = k.n(3),
      x = new Float32Array(n)
    for (let h = 1; h <= 9; h++)
      for (const cents of [-6, 0, 5])
        k.tone(x, cycles(k, n, hz * h * 2 ** (cents / 1200)), (h & 1 ? 1 : 0.55) / h ** 1.55)
    return k.norm(x, 0.9)
  },
  // The chords inside: nearly a sine, with one partial that belongs to no chord.
  cold(k, hz) {
    const n = k.n(3),
      x = new Float32Array(n)
    for (const [h, level] of [
      [1, 1],
      [2, 0.26],
      [3, 0.08],
      [2.76, 0.05],
      [0.5, 0.2],
    ])
      for (const cents of [-4, 3]) k.tone(x, cycles(k, n, hz * h * 2 ** (cents / 1200)), level)
    return k.norm(x, 0.9)
  },
  // The mothership: hollow, odd partials only, wide apart, with an octave under them.
  hollow(k, hz) {
    const n = k.n(3),
      x = new Float32Array(n)
    for (const h of [1, 3, 5, 7, 9])
      for (const cents of [-11, 0, 9]) k.tone(x, cycles(k, n, hz * h * 2 ** (cents / 1200)), 1 / h ** 1.25)
    for (const cents of [-5, 5]) k.tone(x, cycles(k, n, hz * 0.5 * 2 ** (cents / 1200)), 0.4)
    return k.norm(x, 0.9)
  },
}
const DRUMS: Record<string, (k: Kit) => Shot> = {
  // A frame drum, struck with the knuckle in the middle of the skin.
  doum(k) {
    const f = rnd(86, 96)
    return k.norm(
      k.sum(
        0.7,
        [thud(k, f * 1.25, f * 0.7, 0.11, 1.3, 0.004), 0, 1],
        [
          struck(
            k,
            0.5,
            [
              [f * 1.59, 0.3, 0.08],
              [f * 2.14, 0.2, 0.06],
              [f * 2.65, 0.1, 0.04],
            ] as Mode[],
            0.003,
          ),
          0,
          0.5,
        ],
        [k.hit(k.bp(k.noise(0.08, 'pink'), 520, 1.2), 0.014, 0.002), 0, 0.5],
      ),
      0.9,
    )
  },
  // And with the fingertips at its edge.
  tek(k) {
    const f = rnd(196, 220)
    return k.norm(
      k.sum(
        0.3,
        [thud(k, f, f * 0.8, 0.03, 1.1, 0.002), 0, 0.6],
        [crack(k, rnd(1500, 2100), 0.007, 1.4, 'pink'), 0, 0.8],
      ),
      0.9,
    )
  },
  // Indoors there is no drum: something strikes the hull, a long way down.
  hull(k) {
    const f = rnd(54, 62)
    return k.norm(
      k.sum(
        1.6,
        [thud(k, 72, 40, 0.12, 1.6, 0.004), 0, 1],
        [
          struck(
            k,
            1.5,
            [
              [f, 0.5, 0.3],
              [f * 2.41, 0.3, 0.26],
              [f * 4.02, 0.2, 0.18],
              [f * 7.2, 0.07, 0.09],
            ] as Mode[],
            0.004,
          ),
          0,
          0.8,
        ],
      ),
      0.9,
    )
  },
  // A rivet, ticking.
  rivet(k) {
    return k.norm(
      k.sum(
        0.3,
        [
          struck(k, 0.25, [
            [rnd(900, 1300), 0.4, 0.04],
            [rnd(2100, 2900), 0.2, 0.02],
          ] as Mode[]),
          0,
          1,
        ],
        [crack(k, 1600, 0.004, 2, 'pink'), 0, 0.5],
      ),
      0.9,
    )
  },
  // A guardian's weight under all of it.
  deep(k) {
    return k.norm(
      k.sum(0.9, [thud(k, 76, 34, 0.16, 2, 0.005), 0, 1], [k.hit(k.lp(k.noise(0.3, 'brown'), 220), 0.05, 0.004), 0, 2]),
      0.9,
    )
  },
}
/** How far apart the kept pitches of each instrument are, in semitones: a note is the nearest one, retuned. */
const SPAN: Record<string, number> = { harp: 4, whistle: 4, chiff: 12, glass: 5, warm: 6, cold: 6, hollow: 6 }

/** One note of a chord, sounding: two copies of its loop, one each side, that never line up. */
interface Held {
  g: GainNode
  sources: AudioBufferSourceNode[]
}

export class Score {
  private readonly pad: Bed
  private readonly tone: BiquadFilterNode
  private held: Held[] = []
  // The half-beat clock and the tune.
  private at = 0
  private half = 0
  private rest = 10
  private queue: Note[] = []
  private turn = 0
  // Where we are in the harmony.
  private area = -1
  private plan = 0
  private chord = 0

  constructor(
    private readonly rig: Rig,
    private readonly out: AudioNode,
    private readonly bank: Bank<string>,
  ) {
    this.pad = new Bed(rig, out)
    this.tone = rig.biquad('lowpass', 700, 0.6, this.pad.out)
  }

  /** A pitch of an instrument: the nearest of the pitches kept for it, and how far to retune that. */
  private voice(name: string, hz: number): [AudioBuffer, number] {
    const span = SPAN[name],
      steps = 12 * Math.log2(hz / 110),
      base = 110 * 2 ** ((Math.round(steps / span) * span) / 12)
    return [
      this.bank.take('music.' + name, base.toFixed(1), 1, () => INSTRUMENTS[name](this.bank.kit(true), base), true),
      hz / base,
    ]
  }
  private drum(name: string) {
    return this.bank.take('drum.' + name, '', 3, () => DRUMS[name](this.bank.kit(true)), true)
  }
  /** Have what a place's music is made of ready before its first note. */
  prepare(area: number) {
    const key = KEYS[area],
      want = (name: string, hz: number) => {
        const span = SPAN[name],
          base = 110 * 2 ** ((Math.round((12 * Math.log2(hz / 110)) / span) * span) / 12)
        this.bank.want('music.' + name, base.toFixed(1), 1, () => INSTRUMENTS[name](this.bank.kit(true), base), true)
      }
    for (const root of new Set(key.plans.flat())) for (const hz of this.notes(key, root)) want(key.pad, hz)
    for (const voice of [key.lead, key.echo]) {
      if (!voice) continue
      const name = voice === 'hollow' ? 'whistle' : voice,
        reg = key.register * (voice === 'hollow' ? 0.5 : voice === 'glass' ? 1 : 1)
      for (const phrase of key.order) for (const [step] of THEME[phrase]) want(name, degree(key, step) * reg)
    }
    for (const d of key.cold ? ['hull', 'rivet', 'deep'] : ['doum', 'tek', 'deep'])
      this.bank.want('drum.' + d, '', 3, () => DRUMS[d](this.bank.kit(true)), true)
  }

  /**
   * The pad and its breath, set some twenty times a second. `lift` is how much of a fight there is (0 to 1,
   * eased); `loud` is the level of the whole bed.
   */
  shape(step: number, area: number, lift: number, loud: number) {
    const key = KEYS[area],
      slow = 0.5 + 0.5 * sin(this.rig.ctx.currentTime * 0.021)
    this.pad.level(loud * (0.7 + 0.3 * slow + 0.35 * lift), 2.2, step)
    this.rig.aim(this.tone.frequency, (key.cold ? 1400 : 1050) + 1300 * lift + 300 * slow, 1.6)
  }

  /** The beat clock, the chords and the tune: called every frame so that nothing is late. */
  tick(m: Mood, now: number, area: number, calm: boolean, lift: number) {
    const boss = m.boss && !calm,
      length = (boss ? BEAT * 0.87 : BEAT) / 2
    if (this.at < now - 0.3) this.at = now + 0.05
    if (this.at > now + 0.15) return
    const at = this.at,
      key = KEYS[area]
    let h = this.half++
    this.at += length
    if (m.death > 0 || m.ending > 0) {
      this.release(at, 0.4)
      this.area = -1 // whatever comes next starts its music from the top
      return
    }
    if (area !== this.area) {
      // A new place: its own key, a chord plan picked afresh, and the theme from where this place begins it.
      this.area = area
      this.plan = floor(rnd(0, key.plans.length))
      this.chord = -1
      this.queue = []
      this.turn = 0
      this.rest = 8
      this.half = 1
      h = 0
      this.prepare(area)
    }
    const beat = h >> 1,
      on = (h & 1) === 0
    if (on && beat % CHORD === 0) this.rechord(at, key, beat === 0 && this.chord < 0)
    const root = key.plans[this.plan][max(0, this.chord)]

    // The tune, a note at a time. It waits out a fight: nobody plays a lament over gunfire.
    if (on && --this.rest <= 0) {
      if (!this.queue.length && lift < 0.3) {
        const phrase = THEME[key.order[this.turn++ % key.order.length]]
        this.queue = phrase.map(([s, b]) => [s, max(1, Math.round(b * key.slow))])
      }
      const note = this.queue.shift()
      if (note) {
        const [step, beats] = note,
          hz = degree(key, step) * key.register,
          hold = beats * length * 2
        this.sing(key.lead, at, hz, hold, 0.8, this.queue.length === 0 ? 0.1 : -0.1)
        // The answering voice: the end of a phrase, said again an octave down, or its keynote laid under it.
        if (key.echo && !this.queue.length)
          this.sing(key.echo, at + length * 2, degree(key, step) * key.register * 0.5, hold, 0.42, 0.3)
        else if (key.echo && beats >= 3 && random() < 0.5)
          this.sing(key.echo, at + length, degree(key, root) * key.register * 0.5, hold, 0.3, -0.3)
        this.rest = beats + (this.queue.length ? 0 : floor(rnd(0.8, 1.3) * key.gap))
      } else this.rest = 4
    }

    // A fight: the drum, at first only its two low strokes in a bar, then the fingers between them.
    if (lift > 0.12) {
      const bar = h % 8,
        push = smooth(0.12, 0.7, lift),
        low = key.cold ? 'hull' : 'doum',
        high = key.cold ? 'rivet' : 'tek'
      if (bar === 0) this.strike(low, at, 0.3 * push, 0)
      else if (bar === 5 && lift > 0.3) this.strike(low, at, 0.24 * push, 0.1)
      else if ((bar === 3 || bar === 6 || bar === 7) && lift > 0.5)
        this.strike(high, at, 0.2 * smooth(0.5, 0.9, lift) * (bar === 7 ? 0.7 : 1), bar === 3 ? -0.25 : 0.25)
      if (boss && (bar === 0 || bar === 4)) this.strike('deep', at, 0.25, 0)
    }
    // A long voice over it, coming in from nothing on a note of the chord.
    if (lift > 0.45 && on && beat % 8 === 4) {
      const hz = degree(key, root + pick([4, 7, 8])) * (key.cold ? 2 : 2),
        level = 0.1 + 0.16 * smooth(0.45, 0.9, lift)
      this.swell(key.cold ? 'cold' : 'whistle', at, hz, length * 12, level)
    }
    // And a guardian's own: the chord's root, two octaves down, leaned on every other bar.
    if (boss && h % 16 === 0) this.swell(key.pad, at, degree(key, root) / 4, length * 14, 0.5, 260)
  }

  /** The notes of a chord on this root, low to high. Outside, the chord has its third as well. */
  private notes(key: Key, root: number) {
    const [a, b, c] = key.voicing,
      list = [
        degree(key, root + a) / 4,
        degree(key, root + a) / 2,
        degree(key, root + b) / 2,
        degree(key, root + c) / 2,
      ]
    if (!key.cold) list.push(degree(key, root + 2))
    return list
  }

  /** The next chord: its notes come in as the old ones go, and nothing is ever cut. */
  private rechord(at: number, key: Key, first: boolean) {
    const plans = key.plans
    if (++this.chord >= plans[this.plan].length) {
      // At the end of a plan, usually a different one, so that the round is never the same.
      this.chord = 0
      if (plans.length > 1) this.plan = (this.plan + 1 + floor(rnd(0, plans.length - 1))) % plans.length
    }
    const root = plans[this.plan][this.chord],
      c = this.rig.ctx,
      t = max(at, c.currentTime),
      swap = first ? 1.2 : 2.6,
      // The lowest note is felt, not leaned on: the chord's weight is an octave above it.
      levels = [0.2, 0.42, 0.36, 0.32, 0.24]
    this.release(t, swap)
    this.notes(key, root).forEach((hz, i) => {
      const [buffer, rate] = this.voice(key.pad, hz),
        g = this.rig.gain(0, this.tone),
        sources = [-0.7, 0.7].map((side) => {
          const s = c.createBufferSource()
          s.buffer = buffer
          s.loop = true
          s.playbackRate.value = rate * (1 + side * 0.0012)
          s.connect(this.rig.pan(side * (i === 0 ? 0.2 : 1), g))
          s.start(t, random() * (buffer.duration - 0.1))
          return s
        })
      g.gain.setValueAtTime(0, t)
      g.gain.setTargetAtTime(levels[i] * 0.5, t, swap)
      this.held.push({ g, sources })
    })
  }
  /** Let go of the chord that is sounding. */
  private release(t: number, over: number) {
    for (const v of this.held) {
      v.g.gain.cancelScheduledValues(t)
      v.g.gain.setTargetAtTime(0, t, over)
      for (const s of v.sources) s.stop(t + over * 7)
    }
    this.held = []
  }

  /** One note of the tune, by whoever carries it here. */
  private sing(voice: Voice, at: number, hz: number, hold: number, level: number, pan: number) {
    if (voice === 'harp') this.strum(at, hz, level, pan)
    else if (voice === 'glass') this.struck(at, hz, level, pan)
    else
      this.blown(
        at,
        voice === 'hollow' ? hz / 2 : hz,
        hold,
        level * (voice === 'hollow' ? 1.1 : 1),
        pan,
        voice === 'hollow',
      )
  }
  private once(buffer: AudioBuffer, at: number, rate: number, level: number, pan: number) {
    const c = this.rig.ctx,
      s = c.createBufferSource(),
      g = this.rig.gain(level, this.rig.pan(pan, this.out))
    s.buffer = buffer
    s.playbackRate.value = rate
    s.connect(g)
    s.start(at)
    return g
  }
  private strum(at: number, hz: number, level: number, pan: number) {
    const [buffer, rate] = this.voice('harp', hz)
    this.once(buffer, at, rate, level * 0.8, pan)
    // The octave string is brushed with it, a moment after.
    if (random() < 0.4) {
      const [low, r] = this.voice('harp', hz / 2)
      this.once(low, at + rnd(0.03, 0.06), r, level * 0.35, pan)
    }
  }
  private struck(at: number, hz: number, level: number, pan: number) {
    const [buffer, rate] = this.voice('glass', hz)
    this.once(buffer, at, rate, level * 0.55, pan)
  }
  /** A whistled note: it scoops up into its pitch, is held on the breath, and falls away. */
  private blown(at: number, hz: number, hold: number, level: number, pan: number, hollow: boolean) {
    const c = this.rig.ctx,
      [buffer, rate] = this.voice('whistle', hz),
      s = c.createBufferSource(),
      tone = this.rig.biquad('lowpass', hollow ? 900 : 3600, 0.5, this.rig.pan(pan, this.out)),
      g = this.rig.gain(0, tone),
      up = hollow ? 0.5 : 0.16
    s.buffer = buffer
    s.loop = true
    s.playbackRate.setValueAtTime(rate * 0.972, at)
    s.playbackRate.exponentialRampToValueAtTime(rate, at + 0.11)
    s.connect(g)
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(level * 0.42, at + up)
    g.gain.setTargetAtTime(level * 0.3, at + up, 0.5)
    g.gain.setTargetAtTime(0, at + hold, 0.35)
    s.start(at, random() * (buffer.duration - 0.1))
    s.stop(at + hold + 2.6)
    if (!hollow) {
      const [chiff, r] = this.voice('chiff', hz)
      this.once(chiff, at, r, level * 0.1, pan)
    }
  }
  /** A long note that comes from nothing and goes back to it. */
  private swell(name: string, at: number, hz: number, seconds: number, level: number, dull = 2400) {
    const c = this.rig.ctx,
      [buffer, rate] = this.voice(name, hz),
      s = c.createBufferSource(),
      g = this.rig.gain(0, this.rig.biquad('lowpass', dull, 0.5, this.out))
    s.buffer = buffer
    s.loop = true
    s.playbackRate.value = rate
    s.connect(g)
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(level * 0.3, at + seconds * 0.45)
    g.gain.linearRampToValueAtTime(level * 0.24, at + seconds * 0.7)
    g.gain.linearRampToValueAtTime(0, at + seconds)
    s.start(at, random() * (buffer.duration - 0.1))
    s.stop(at + seconds + 0.05)
  }
  private strike(name: string, at: number, level: number, pan: number) {
    this.once(this.drum(name), at + rnd(0, 0.012), 1, level, pan)
  }

  /** The first two notes of the call, alone and far off: the mix plays them once, after everything has ended. */
  farewell(at: number, to: AudioNode) {
    const key = KEYS[0],
      c = this.rig.ctx
    ;[
      [4, 0],
      [7, BEAT * 3.4],
    ].forEach(([step, wait]) => {
      const [buffer, rate] = this.voice('harp', degree(key, step)),
        s = c.createBufferSource()
      s.buffer = buffer
      s.playbackRate.value = rate
      s.connect(this.rig.gain(0.5, this.rig.biquad('lowpass', 2200, 0.5, to)))
      s.start(at + wait)
    })
  }
}
