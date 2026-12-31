import type { Action } from '../input/binds'
import { arrive } from './ordnance'
import { V, distance, max, min } from './math'
import { sent } from './orders'
import type { Enemy, Loot, Run } from './session'
import { temper } from './strains'

// The village teaches the game by having it played: one short prompt at a time, one thing to do in each, first by
// themselves and then with drones. The first two targets do not fight back. Nothing is locked, so a player who knows the
// way can walk past all of it, and a step done early is simply gone when its turn comes. Past the gate it is over.

type Mark = 'stick' | 'use' | 'fire' | 'heavy' | 'jump' | 'dash' | 'swarm' | 'hold'
export interface Step {
  /** What to do, in a few words: the keys beside it and the marker over the thing say the rest. */
  title: string
  /** A line of the story, on the steps that have one. It passes by itself. */
  lore?: string
  /** What to press, on a keyboard and mouse. */
  keys: Action[]
  /** The pads that do it, on a touch screen: they light up. */
  pads: Mark[]
}

const steps: Step[] = [
  {
    title: 'Walk',
    lore: 'The houses are empty. You may be the last one left.',
    keys: ['forward', 'left', 'back', 'right'],
    pads: ['stick'],
  },
  { title: 'Jump, then dash', keys: ['jump', 'dash'], pads: ['jump', 'dash'] },
  {
    title: 'Shoot the scout',
    lore: 'You worked for Anthracore. The company is all AI now.',
    keys: ['fire'],
    pads: ['fire'],
  },
  { title: 'Break its armour', keys: ['heavy'], pads: ['heavy'] },
  {
    title: 'Mend the drone',
    lore: 'The company left it to rust. You programmed it, so it still follows you.',
    keys: ['use'],
    pads: ['use'],
  },
  { title: 'Build a Healer', keys: ['use'], pads: ['use'] },
  { title: 'See your drones', keys: ['drones'], pads: ['swarm'] },
  { title: 'Post them, then call them back', keys: ['hold', 'follow'], pads: ['hold', 'hold'] },
  { title: 'Open the crate', keys: ['use'], pads: ['use'] },
  { title: 'Aim at a hunter and send them', lore: 'These ones shoot back.', keys: ['attack'], pads: ['hold'] },
  { title: 'Destroy the hunters', keys: ['fire', 'heavy', 'dash'], pads: ['fire', 'heavy', 'dash'] },
  { title: 'Go through the gate', lore: 'It is stripping the world bare. You helped build it.', keys: [], pads: [] },
]
export const lessons = steps.length
const [WALK, MOVE, SHOOT, HEAVY, WAKE, BUILD, DRONES, POST, CRATE, SEND, FIGHT, GATE] = steps.keys()
// Where the two hunters come from: the first of these well ahead of the scavenger, up the path.
const ambush: [x: number, along: number][] = [
  [-4.5, 50],
  [-6, 58],
  [-5, 67],
  [-2, 75],
]

export class Lesson {
  /** The step being taught, or as many as there are once all are done. */
  at = WALK
  private start: V
  private wreck?: Loot
  private build?: Loot
  private crate?: Loot
  private looked = false
  private posted = false
  private recalled = false
  private foes?: Enemy[]
  // What there is to practise on: a scout, and then an armoured one. Neither fights back.
  private scout?: Enemy
  private leapt = false
  private dashed = false

  constructor(g: Run) {
    this.start = g.map.start.clone()
    // Pick the same three places after Continue, even if one was taken early or a different find is nearer now.
    const first = (kind: string) => {
      const spot = g.map.stock.find(([x, s, k]) => k === kind && g.map.route(x, -s).dist < 12)
      return spot && g.stock.find((l) => l.kind === kind && Math.hypot(l.p.x - spot[0], l.p.z + spot[1]) < 0.01)
    }
    this.wreck = first('Repair')
    this.build = first('Build')
    this.crate = first('Upgrade')
  }

  get over() {
    return this.at >= lessons
  }
  get step(): Step | undefined {
    return steps[this.at]
  }

  /** Which of the step's keys have been pressed to effect, where it has more than one to do. */
  get got(): boolean[] {
    return this.at === MOVE ? [this.leapt, this.dashed] : this.at === POST ? [this.posted, this.recalled] : []
  }

  /** Parts done before the step they belong to, or only halfway through a step. */
  get practice() {
    return +this.leapt | (+this.dashed << 1) | (+this.looked << 2) | (+this.posted << 3) | (+this.recalled << 4)
  }

  /** Takes the lesson up at a step again, in a run gone back to. */
  resume(g: Run, at: number, practice = 0) {
    this.at = at
    this.leapt = !!(practice & 1)
    this.dashed = !!(practice & 2)
    this.looked = !!(practice & 4)
    this.posted = !!(practice & 8)
    this.recalled = !!(practice & 16)
    // Back from the main menu the run still has the one that was hanging there; a saved one does not.
    this.scout = g.foes.find((e) => e.tame && e.life > 0)
    if (at !== FIGHT && at !== SEND) return
    // The hunters it sent are among the foes the run was kept with, already awake.
    const sent = g.foes.filter((e) => e.type === 'Hunter' && e.alert)
    if (at === FIGHT || sent.length) this.foes = sent
  }

  /** The player has had their drones' screen open. */
  sawDrones() {
    this.looked = true
  }

  /** Where the marker points for this step, when that is not simply the way on. */
  target(g: Run): V | undefined {
    if (this.at === SHOOT || this.at === HEAVY) return this.scout && this.scout.life > 0 ? this.scout.p : undefined
    if (this.at <= WAKE) return this.wreck?.p
    if (this.at === BUILD) return this.build?.p
    if (this.at === CRATE) return this.crate?.p
    if (this.at !== SEND && this.at !== FIGHT) return undefined
    const left = this.foes?.filter((e) => e.life > 0) ?? []
    return left.sort((a, b) => distance(a.p, g.p) - distance(b.p, g.p))[0]?.p
  }

  /** How much of the step is done, 0 to 1, where that can be seen coming. */
  progress(g: Run): number | undefined {
    if (this.at === WALK) return min(1, distance(g.p, this.start) / 5)
    if (this.at === SHOOT || this.at === HEAVY) return this.scout ? 1 - max(0, this.scout.life / this.scout.max) : 0
    if (this.at === FIGHT && this.foes?.length)
      return this.foes.reduce((sum, e) => sum + 1 - max(0, e.life / e.max), 0) / this.foes.length
    return undefined
  }

  /** One step of the run. Says whether a prompt was just carried out. */
  update(g: Run) {
    if (this.over) return false
    if (g.area) {
      this.at = lessons
      return false
    }
    const was = this.at
    if (g.order === 'hold') this.posted = true
    else if (this.posted && g.order === 'follow') this.recalled = true
    if (this.at === MOVE) {
      this.leapt ||= !g.grounded && g.velocity.y > 1
      this.dashed ||= g.dash > 0
    }
    while (!this.over && this.done(g)) {
      this.at++
      this.scout = undefined
    }
    if ((this.at === SHOOT || this.at === HEAVY) && !this.scout) this.scout = this.hang(g)
    // Past them, neither is left hanging there.
    else if (this.at > HEAVY && was <= HEAVY) for (const e of g.foes) if (e.tame && e.life > 0) e.life = 0
    if (this.at === SEND && !this.foes) this.send(g)
    if (this.at === GATE && was !== GATE) g.tell('Be quick: the machines get stronger every 5 minutes', 7)
    return this.at !== was
  }

  private done(g: Run) {
    const taken = (l?: Loot) => !l || !g.stock.includes(l)
    switch (this.at) {
      case WALK:
        return distance(g.p, this.start) > 5
      case MOVE:
        return (this.leapt && this.dashed) || taken(this.wreck)
      case SHOOT:
      case HEAVY:
        // Whoever has gone on to the wreck needs no practice.
        return taken(this.wreck) || (!!this.scout && this.scout.life <= 0)
      case WAKE:
        return taken(this.wreck)
      case BUILD:
        return taken(this.build)
      case DRONES:
        return this.looked
      case POST:
        // Done once they have been posted and called back; with no drone to post there is nothing to teach.
        return this.recalled || !g.fleet.some(sent)
      case CRATE:
        return taken(this.crate)
      case SEND:
        return !!this.foes && (g.order === 'attack' || !g.fleet.some(sent) || this.foes.some((e) => e.life <= 0))
      case FIGHT:
        return !!this.foes && this.foes.every((e) => e.life <= 0)
      case GATE:
        return g.crossing > 0
    }
    return true
  }

  // A target up the lane, a little way ahead: it hovers, looks, and does nothing else.
  private hang(g: Run) {
    const s = min(-(this.wreck?.p.z ?? -11) - 1, max(-this.start.z, -g.p.z) + 13),
      e = g.spawn('Hunter', g.map.at(this.at === HEAVY ? 1.6 : 0.2, s), false, 0)
    e.tame = true
    if (this.at === HEAVY) temper(e, 'armoured')
    arrive(g, e)
    return e
  }

  // Two hunters, seen coming and slow to start, for a first fight that is hard to lose.
  private send(g: Run) {
    const s = max(0, -g.p.z),
      [x, along] = ambush.find((a) => a[1] > s + 14) ?? ambush[ambush.length - 1]
    this.foes = [-1.8, 1.8].map((off, i) => {
      const e = g.spawn('Hunter', g.map.at(x + off, along + i * 2), false, 0)
      e.alert = true
      arrive(g, e)
      e.cd = 2 + i
      return e
    })
    g.cue('target', this.foes[0].p, 0.8)
  }
}
