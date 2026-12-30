// Every sound in the game is synthesized: no files, no libraries. The one-shots, the textures and the
// instruments are forged into buffers by plain arithmetic; the weather, the machines and the mix are a Web
// Audio graph.
//
//   audioForge.ts  the workshop: sources, filters, resonators, drive, on arrays of samples
//   audioVoice.ts  the rig, the bank of forged sounds, a bed that leaves the graph when silent, the two rooms
//   audioCues.ts   how each of the 49 cues is made, and how loud it sits
//   audioWorld.ts  the weather, the sea, the machines, the swarm, and what happens far off
//   audioScore.ts  the music: the theme, the keys, the chords, the drum
//   audio.ts       this file: the mix, and what the game calls
//
//   one-shots ─► sfx ──┬───────────────────► world ─► muffle ─► duck ─┐
//   beds, far-off sounds ─► bedDuck ─┘   send ─► room ─┘               ├─► hush ─► master ─► limiter ─► out
//   the scavenger's own (hood, lift drone) ─► own ─► world             │             ▲
//   music ─► musicOut ─► musicDuck ───────────────────────────────────┤             │
//   death, breach, heartbeat ─► direct ───────────────────────────────┘             │
//   the ringing after the blast, the last faint wind, two notes ─► after ───────────┘
//
// `muffle` and `duck` are low health and death. `bedDuck` and `musicDuck` make room for a blow or a kill.
// `room` is open country outdoors and a hall of steel indoors. `hush` is the cut at the end of the game.
import type { Vector3 } from 'three'
import type { Cue, Sound } from '../game/session'
import { thud } from './audioForge'
import {
  Bank,
  ceiling,
  cos,
  exp,
  floor,
  hall,
  hypot,
  max,
  min,
  openAir,
  random,
  Rig,
  sin,
  smooth,
  unit,
  vary,
} from './audioVoice'
import {
  BIG,
  CROWD,
  type Ctx,
  DENSITY,
  DUCK,
  FEET,
  LATE,
  LEVELS,
  type Recipe,
  RECIPES,
  ROOM,
  SPACE,
  UNPLACED,
} from './audioCues'
import type { Kit } from './audioForge'
import { loadRecordings } from './audioSamples'
import { KEYS, Score } from './audioScore'
import { Area } from '../game/ids'
import { FAR, HUSH, World } from './audioWorld'

export interface Mood {
  area: number
  indoors: boolean
  rain: number
  /** Whether there is a roof or rock overhead: the rain and the wind are outside it. */
  roof?: boolean
  /** How bright the sky is with lightning this moment. The thunder comes after. */
  flash?: number
  sea: number
  fight: number
  boss: boolean
  health: number
  heat: number
  hover: boolean
  speed: number
  swarm: number
  death: number
  ending: number
  menu: boolean
  /** Where the camera faces, as `play` is given it. Without it the mix uses the yaw of the last cue played. */
  yaw?: number
}

/** How long the whole mix takes to fade out before it is stopped, and in after it starts again, in seconds. */
const FADE = 0.06
// Bus levels. One-shots sit well above the beds, and the music just under them.
const SFX = 0.62,
  BEDS = 0.3,
  MUSIC = 0.22,
  ROOMS = 0.55
/** How much of everything is sent to the room, by place: almost none in the street, a great deal in the ship. */
/** How much the world's sounds ease back for each one, past six, that has been in the air for a while. */
const THICK = 0.035
/** How much quieter each sound of the world is for every sound already in the air past five. */
const BUSY = 0.045
const SEND = [0.2, 0.26, 0.26, 0.5, 0.56, 0.66]
/** How long after the cut the harp is heard, once, and how loud. Set the level to 0 to leave the end to the wind. */
const FAREWELL = { after: 4.6, level: 0.05 }
/** Sounds made mostly of rumble, forged at half the rate. */
const HALF: Partial<Record<Sound, true>> = {
  breach: true,
  collapse: true,
  death: true,
  shift: true,
  door: true,
  blast: true,
  shock: true,
}
/** The order sounds are made ready in: what is heard first and most, first. */
const FIRST: Sound[] = [
  'fire',
  'hit',
  'step',
  'metal',
  'lightShot',
  'crit',
  'explode',
  'pickup',
  'hurt',
  'burst',
  'leap',
  'land',
  'dash',
]

type Live = { end: number; nodes: number; out: AudioNode; tail: AudioNode }

/** The whole mix on one context: the live one, or an offline one for rendering it to check it. */
/** A cue from its recording when there is one, forged otherwise. */
function forge(recipe: Recipe, k: Kit, version: string, x: Ctx) {
  return recipe.recorded?.(k, version, x) ?? recipe.make(k, version, x)
}

export class Mix extends Rig {
  private readonly n: ReturnType<Mix['build']>
  private readonly heard: Partial<Record<Sound, number>> = {}
  private readonly dense: Partial<Record<Sound, { n: number; t: number }>> = {}
  private readonly bank: Bank<string>
  private readonly world: World
  private readonly score: Score
  private live: Live[] = []
  private nodes = 0
  private mood: Mood | undefined
  private foot = 0
  private clock = random() * 100
  private since = 1
  private hushed = false
  private parted = false
  private lift = 0
  private thick = 0
  private yaw = 0
  private heartAt = 0
  private ready = -1
  private room = -1

  constructor(ctx: BaseAudioContext, volume = 0.8) {
    super(ctx)
    this.bank = new Bank(this)
    this.n = this.build()
    this.n.master.gain.value = unit(volume) ** 2
    this.world = new World(this, this.n.beds, this.n.after, this.n.own, this.bank)
    this.score = new Score(this, this.n.music, this.bank)
    Object.assign(this.n, this.world.beds$)
  }

  volume(master: number) {
    const v = unit(master)
    this.n.master.gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.03)
  }
  /** Take the whole mix to nothing in a few hundredths of a second, ready for the context to be suspended. */
  fadeOut() {
    const g = this.n.gate.gain,
      now = this.ctx.currentTime
    g.cancelScheduledValues(now)
    g.setTargetAtTime(0, now, FADE / 4)
  }
  /** And bring it back, after the context is running again. */
  fadeIn() {
    const g = this.n.gate.gain,
      now = this.ctx.currentTime
    g.cancelScheduledValues(now)
    g.setTargetAtTime(1, now, FADE / 4)
  }
  /** How much is going on: the voices and nodes of the one-shots still sounding, and sounds not yet made. */
  get load() {
    return { voices: this.live.length, nodes: this.nodes, waiting: this.bank.waiting }
  }

  private build() {
    const c = this.ctx

    // The way out: master volume, the lowest rumble and the harshest top taken off, a limiter that only the
    // loudest moments reach (a gun must keep its edge: one that is squashed every shot is a tired gun), and a
    // ceiling nothing can pass.
    // `gate` is the last stop before the speakers: it fades the whole mix out before the context is suspended,
    // and in after it is resumed, since a stream that is cut or started mid-wave is heard as a click.
    const gate = this.gain(1, c.destination),
      top = c.createWaveShaper()
    top.curve = ceiling()
    top.connect(gate)
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -7
    limiter.knee.value = 6
    limiter.ratio.value = 10
    limiter.attack.value = 0.002
    limiter.release.value = 0.14
    // The browser's compressor makes up what it expects to take off; this gives that back.
    limiter.connect(this.gain(0.33, top))
    const ease = this.biquad('highshelf', 7000, 0.7, limiter)
    ease.gain.value = -2
    const master = this.gain(0, this.biquad('highpass', 32, 0.7, ease)),
      hush = this.gain(1, master),
      after = this.gain(1, master),
      direct = this.gain(SFX, hush),
      duck = this.gain(1, hush),
      muffle = this.biquad('lowpass', 20000, 0.5, duck),
      world = this.gain(1, muffle)
    // The two rooms. Only the one the scavenger is in is in the graph. Neither gives back anything low: an
    // echo of a thump is mud, and the thump is better left as it was.
    const rooms = this.biquad('highpass', 240, 0.6, this.gain(ROOMS, world)),
      open = c.createConvolver(),
      steel = c.createConvolver()
    open.buffer = openAir(c)
    steel.buffer = hall(c)
    const send = this.gain(0.2),
      sfx = this.gain(SFX, world),
      bedDuck = this.gain(1, world),
      beds = this.gain(BEDS, bedDuck),
      own = this.gain(BEDS, world),
      events = this.gain(0.1, bedDuck),
      musicDuck = this.gain(1, hush),
      musicOut = this.gain(0, musicDuck),
      music = this.gain(1, musicOut)
    events.connect(this.gain(0.7, send))
    direct.connect(this.gain(0.25, send))
    musicOut.connect(this.gain(0.45, send))
    // The heartbeat is the scavenger's own, so the muffling of the world leaves it alone.
    const heart = this.gain(1, direct)

    return {
      gate,
      master,
      hush,
      after,
      direct,
      duck,
      muffle,
      world,
      bedDuck,
      musicDuck,
      send,
      rooms,
      open,
      steel,
      sfx,
      beds,
      own,
      events,
      musicOut,
      music,
      heart,
    }
  }

  // ───────────────────────────── one-shots ─────────────────────────────

  /** A cue's forged sound, as the moment calls for it. */
  private shot(kind: Sound, x: Ctx) {
    const recipe = RECIPES[kind],
      version = recipe.version?.(x) ?? '',
      half = !!HALF[kind]
    return this.bank.take(kind, version, recipe.takes, () => forge(recipe, this.bank.kit(half), version, x), half)
  }

  play(cues: Cue[], ear: Vector3, yaw: number) {
    const c = this.ctx,
      now = c.currentTime
    this.yaw = yaw
    this.tidy(now)
    for (const cue of cues) {
      const spec = LEVELS[cue.kind]
      if (!spec) continue
      const [level, gap, rank] = spec
      if (now - (this.heard[cue.kind] ?? -9) < gap || this.live.length >= ROOM[rank]) continue
      if (cue.kind === 'silence') this.hushNow()
      else if (this.hushed) continue
      const placed = !UNPLACED[cue.kind]
      let volume = level * cue.volume,
        pan = 0,
        cutoff = 20000,
        wet = 0
      if (placed) {
        const dx = cue.p.x - ear.x,
          dz = cue.p.z - ear.z,
          d = hypot(dx, cue.p.y - ear.y, dz)
        // Full within a few metres (the camera trails the scavenger), then falling away to nothing past 70 m.
        const near = BIG[cue.kind] ? 24 : 7
        volume *= (d < near ? 1 : (1 + (d - near) / 11) ** -1.25) * (1 - smooth(46, 72, d))
        if (volume < 0.004) continue
        pan = ((dx * cos(yaw) + dz * sin(yaw)) / max(d, 0.001)) * 0.85 * min(1, d / 5)
        if (d > 10) cutoff = max(700, 16000 * exp(-(d - 10) / 16))
        // Behind the camera sounds a little duller.
        const behind = -(dx * sin(yaw) - dz * cos(yaw)) / max(d, 0.001)
        if (behind > 0.3 && d > 3) cutoff = min(cutoff, 10000 - 5000 * behind)
        // The farther it is, the more of it is the room's echo and the less the thing itself.
        wet = smooth(7, 46, d)
        volume *= 1 - 0.25 * wet
      }
      // In the thick of it the fleet's fire and the enemy's step back a little, so that forty drones at work are
      // a place to stand in and not a wall. The scavenger's own gun, what it hits and what warns them do not.
      if (CROWD[cue.kind] || cue.kind === 'burst') volume /= 1 + BUSY * max(0, this.live.length - 5)
      // Of one kind in a crowd, each is quieter; of all of them together, never a wall.
      const crowd = DENSITY[cue.kind]
      if (crowd) {
        const was = this.dense[cue.kind],
          n = was ? was.n * exp(-(now - was.t) / 0.5) : 0
        volume /= 1 + crowd * n
        this.dense[cue.kind] = { n: n + 1, t: now }
      }
      this.heard[cue.kind] = now
      if (FEET[cue.kind]) {
        this.foot ^= 1
        pan += this.foot ? 0.07 : -0.07
      }
      const x = this.context(cue),
        buffer = this.shot(cue.kind, x),
        rate = vary(RECIPES[cue.kind].wander ?? 0.02),
        start = now + 0.006 + (LATE[cue.kind] ?? 0) + (CROWD[cue.kind] ? random() * 0.03 : 0),
        source = c.createBufferSource(),
        out = c.createGain(),
        to = cue.kind === 'silence' ? this.n.after : placed ? this.n.sfx : this.n.direct
      source.buffer = buffer
      source.playbackRate.value = rate
      source.connect(out)
      out.gain.value = cue.kind === 'silence' ? volume * SFX : volume
      let tail: AudioNode = out,
        nodes = 2
      if (cutoff < 19000) {
        const far = c.createBiquadFilter()
        far.frequency.value = cutoff
        far.Q.value = 0.5
        tail = tail.connect(far)
        nodes++
      }
      if (placed) {
        // One channel into the panner, so that a sound sits exactly where it is.
        const place = c.createStereoPanner()
        place.pan.value = max(-1, min(1, pan))
        place.channelCount = 1
        place.channelCountMode = 'explicit'
        tail = tail.connect(place)
        nodes++
      }
      tail.connect(to)
      // What of it goes to the room: its own share, and more the farther off it is.
      const space = cue.kind === 'silence' ? 0 : min(1, (SPACE[cue.kind] ?? 0.2) + 0.7 * wet)
      if (space > 0.02 && placed) {
        tail.connect(this.gain(space, this.n.send))
        nodes++
      }
      source.start(start)
      this.nodes += nodes
      this.live.push({ end: start + buffer.duration / rate + 0.05, nodes, out, tail })
      const duck = DUCK[cue.kind]
      if (duck) this.duckBeds(...duck)
    }
  }

  /** Take the sounds that have finished out of the graph. */
  private tidy(now: number) {
    let keep = 0
    for (const voice of this.live) {
      if (voice.end > now) this.live[keep++] = voice
      else {
        voice.out.disconnect()
        voice.tail.disconnect()
        this.nodes -= voice.nodes
      }
    }
    this.live.length = keep
  }

  /** What a recipe may know about the moment: where we are, the gun's heat, the foot, how hard. */
  private context(cue: Cue): Ctx {
    const m = this.mood,
      area = m ? max(0, min(5, floor(m.area))) : 0
    return { area, key: KEYS[area], heat: m?.heat ?? 0, foot: this.foot, strength: cue.volume }
  }

  /** The beds and the music give way for a moment so that a blow, or a kill, is heard. */
  private duckBeds(amount: number, hold: number, release: number) {
    const now = this.ctx.currentTime
    for (const [g, k] of [
      [this.n.bedDuck.gain, 1],
      [this.n.musicDuck.gain, 0.6],
    ] as const) {
      g.cancelScheduledValues(now)
      g.setTargetAtTime(1 - amount * k, now, 0.02)
      g.setTargetAtTime(1, now + hold, release)
    }
  }

  /** The cut at the end: everything but the `after` bus goes, at once. */
  private hushNow() {
    if (this.hushed) return
    this.hushed = true
    this.n.hush.gain.cancelScheduledValues(this.ctx.currentTime)
    this.n.hush.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02)
  }

  /** A sound from far off, in its own place, dulled by the length of the way and left to the room to echo. */
  private far = (buffer: AudioBuffer, pan: number, dull: number, level: number, drift?: number) => {
    const c = this.ctx,
      now = c.currentTime + 0.02,
      dist = this.biquad('lowpass', dull, 0.5, this.n.events),
      place = this.pan(pan, dist),
      source = c.createBufferSource()
    place.pan.setValueAtTime(pan, now)
    if (drift !== undefined) place.pan.linearRampToValueAtTime(drift, now + buffer.duration)
    source.buffer = buffer
    source.connect(this.gain(level, place))
    source.start(now)
    this.nodes += 4
    this.live.push({ end: now + buffer.duration + 0.05, nodes: 4, out: place, tail: dist })
  }

  // ───────────────────────────── beds and music ─────────────────────────────

  ambience(m: Mood, dt: number) {
    const n = this.n,
      now = this.ctx.currentTime
    this.mood = m
    dt = max(0, min(0.1, dt))
    this.clock += dt
    const T = this.clock,
      area = max(0, min(5, floor(m.area))),
      dead = m.death > 0,
      ending = m.ending > 0,
      over = m.ending >= HUSH,
      calm = m.menu || dead || ending
    if (m.yaw !== undefined) this.yaw = m.yaw

    if (over) this.hushNow()
    else if (this.hushed) {
      this.hushed = this.parted = false
      n.hush.gain.cancelScheduledValues(now)
      n.hush.gain.setTargetAtTime(1, now, 0.25)
    }
    // Long after the cut, the first two notes the game began with, once.
    if (over && !this.parted && m.ending >= HUSH + FAREWELL.after && FAREWELL.level > 0) {
      this.parted = true
      this.score.farewell(now + 0.05, this.gain(FAREWELL.level, n.after))
    }

    // The schedulers keep time every frame. The slow layers only need setting some twenty times a second.
    this.heartbeat(m, now, calm)
    this.score.tick(m, now, area, calm, this.lift)
    this.since += dt
    if (this.since < 0.05) return
    const step = min(this.since, 0.25)
    this.since = 0
    this.tidy(now)
    if (area !== this.ready) this.prepare((this.ready = area))
    this.world.places(m, now, area, over, this.far)

    // Low health closes in; death takes most of the world away.
    const h = unit(m.health / 0.3),
      weak = !dead && !m.menu && m.health < 0.3
    this.aim(n.muffle.frequency, dead ? 380 : weak ? 1800 + 16000 * h * h : 20000, dead ? 0.5 : 0.25)
    this.aim(n.duck.gain, (dead ? 0.22 : weak ? 0.7 + 0.3 * h : 1) * (m.menu ? 0.55 : 1), dead ? 0.6 : 0.3)
    this.aim(n.send.gain, SEND[area], 0.8)
    this.aim(n.events.gain, FAR[area] * 0.1, 1.5)
    // The room: open country or a hall. The one not in use is taken out of the graph.
    const inside = area > Area.Island ? 1 : 0
    if (inside !== this.room) {
      this.room = inside
      const [use, rest] = inside ? [n.steel, n.open] : [n.open, n.steel]
      n.send.disconnect()
      rest.disconnect()
      n.send.connect(use)
      use.connect(n.rooms)
    }
    this.world.update(m, step, T, area, over, calm, this.yaw, n.beds.gain)
    this.aim(n.own.gain, BEDS, 1)
    // A long fight with a big swarm is many sounds for minutes on end. The world's sounds ease back as it
    // thickens, slowly enough that nothing is heard to move, so that what is loud for a moment stays a moment.
    this.thick += (this.live.length - this.thick) * (1 - exp(-step / 1.5))
    this.aim(n.sfx.gain, SFX / (1 + THICK * max(0, this.thick - 6)), 0.5)

    // Music: under the weather outside and a little closer indoors. The lift of a fight comes on in a second
    // or so and goes in several, so that a lull between two hits does not drop it. It stops for death and the end.
    const boss = m.boss && !m.menu,
      want = calm ? 0 : unit(m.fight) * 0.85 + (boss ? 0.3 : 0)
    this.lift += (want - this.lift) * (1 - exp(-step / (want > this.lift ? 1.1 : 7)))
    this.aim(n.musicOut.gain, dead || ending ? 0 : MUSIC * (1 + 0.35 * this.lift), dead ? 0.7 : 0.5)
    this.score.shape(step, area, this.lift, dead || ending ? 0 : 1)
  }

  /** Ask for everything a place will need to be made ahead of the moment it is first heard. */
  private prepare(area: number) {
    const key = KEYS[area],
      kinds = [...FIRST, ...(Object.keys(RECIPES) as Sound[]).filter((k) => !FIRST.includes(k))]
    for (const kind of kinds) {
      const recipe = RECIPES[kind],
        half = !!HALF[kind],
        // The versions a place can call for: a soft step and a hard one, the gun at each heat, scrap and a cell.
        seen = new Set<string>()
      // (Each step of the gun's heat, and both its barrels: they take turns, call by call.)
      for (const heat of [0, 0.2, 0.4, 0.6, 0.8, 1])
        for (const strength of [0.61, 1]) {
          const x: Ctx = { area, key, heat, foot: 0, strength },
            version = recipe.version?.(x) ?? ''
          if (seen.has(version)) continue
          seen.add(version)
          // The end of the game is only made in the place it happens.
          if (kind === 'breach' && area < Area.Ship) continue
          this.bank.want(kind, version, recipe.takes, () => forge(recipe, this.bank.kit(half), version, x), half)
        }
    }
    this.world.prepare(area)
    this.score.prepare(area)
  }
  /** The recordings are in: let go of every take forged without them, so the next is made from a recording. */
  recordingsIn() {
    for (const kind of Object.keys(RECIPES) as Sound[]) if (RECIPES[kind].recorded) this.bank.forget(kind)
    if (this.ready >= 0) this.prepare(this.ready)
  }
  /** Make one of the sounds that have been asked for. The game calls this when a frame has time to spare. */
  idle() {
    return this.bank.work()
  }

  /** Below a third of health the scavenger's pulse comes up, faster as it gets worse. */
  private heartbeat(m: Mood, now: number, calm: boolean) {
    if (calm || m.health >= 0.3 || m.health <= 0) return
    if (this.heartAt > now + 0.12) return
    const need = 1 - m.health / 0.3,
      at = max(this.heartAt, now + 0.02),
      beat = this.bank.take(
        'heart',
        '',
        2,
        () => {
          const k = this.bank.kit(true)
          // Two strokes, the second softer: felt in the chest, not heard in the room.
          return k.norm(
            k.sum(
              0.6,
              [thud(k, 64, 40, 0.07, 1.4, 0.012), 0, 1],
              [k.hit(k.lp(k.noise(0.15, 'brown'), 130), 0.04, 0.01), 0, 1.5],
              [thud(k, 56, 38, 0.06, 1.3, 0.012), 0.19, 0.7],
            ),
            0.9,
          )
        },
        true,
      ),
      source = this.ctx.createBufferSource()
    source.buffer = beat
    source.connect(this.gain(0.34 + 0.3 * need, this.n.heart))
    source.start(at)
    this.heartAt = at + 60 / (68 + 46 * need)
  }
}

// ───────────────────────────────── what the game calls ─────────────────────────────────

let mix: Mix | undefined,
  level = 0.8,
  held = false,
  retry = 0,
  spare = 0,
  asked = false

/** Call from a user gesture: browsers only let sound start from one. */
export function soundOn() {
  held = false
  try {
    if (!mix) {
      const Context =
        window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const c = new Context({ latencyHint: 'interactive' })
      mix = new Mix(c, level)
      // The recordings come in behind the first sounds; each cue that has one is made again from it.
      const made = mix
      void loadRecordings(c, import.meta.env?.BASE_URL ?? '/').then((got) => {
        if (got.length) made.recordingsIn()
      })
      // On a phone the first sound has to start inside the touch: a silent one does it.
      const s = c.createBufferSource()
      s.buffer = c.createBuffer(1, 1, 22050)
      s.connect(c.destination)
      s.start(0)
    }
    void (mix.ctx as AudioContext).resume().catch(() => {})
    mix.fadeIn()
  } catch {
    // No sound on this device: the game plays on without it.
  }
}
export function mute() {
  held = true
  if (!mix) return
  const m = mix
  m.fadeOut()
  // Stopped only once it is quiet, and not at all if the sound was asked for again in the meantime.
  setTimeout(() => {
    if (held) void (m.ctx as AudioContext).suspend().catch(() => {})
  }, FADE * 1000)
}
export function setVolume(master: number) {
  level = unit(master)
  mix?.volume(level)
}
export function ambience(m: Mood, dt: number) {
  if (!mix) return
  // A phone call or a lock screen can stop the sound for good; try once in a while to start it again.
  const state = mix.ctx.state as string
  if (!held && (state === 'suspended' || state === 'interrupted') && (retry -= dt) <= 0) {
    retry = 2
    void (mix.ctx as AudioContext).resume().catch(() => {})
  }
  mix.ambience(m, dt)
  if (mix.load.waiting) ahead(dt)
}
/**
 * Sounds not yet made are made ahead of the moment they are wanted, and out of the frame's way: in the time
 * the browser says a frame has left over, a take or two at a time. Where it cannot say (Safari), one every
 * few frames, and none in a frame that is already late.
 */
function ahead(dt: number) {
  const idle = (
    globalThis as { requestIdleCallback?: (fn: (d: IdleDeadline) => void, o?: { timeout: number }) => number }
  ).requestIdleCallback
  if (!idle) {
    if (dt < 0.024 && (spare = (spare + 1) % 4) === 0) mix?.idle()
    return
  }
  if (asked) return
  asked = true
  idle(
    (d) => {
      asked = false
      // At least one now and then even on a machine with no time to spare: a sound made late is made in its frame.
      let turns = d.didTimeout ? 1 : 3
      while (mix?.load.waiting && turns-- > 0 && (d.didTimeout || d.timeRemaining() > 4)) mix.idle()
    },
    { timeout: 500 },
  )
}
export function play(cues: Cue[], ear: Vector3, yaw: number) {
  // While the context is suspended its clock stands still, and cues would pile up and all sound on resume.
  if (mix && mix.ctx.state === 'running') mix.play(cues, ear, yaw)
}
