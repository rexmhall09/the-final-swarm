import { expect, test } from 'bun:test'
import { bots } from '../game/catalog'
import { companion } from '../drones/crew'
import { motion, outdoor, Skin } from '../enemies/beasts'
import { raider } from '../enemies/raiderArt'
import { defenders } from '../enemies/defenders'
import { finalists } from '../enemies/finalists'
import { islander } from '../enemies/islanders'
import { apart, loose, piece } from './loose'
import { V } from '../game/math'
import { bodies, Run } from '../game/session'
import { village } from '../game/surface'

type Piece = ReturnType<typeof piece>

/** How far the worst loose group of parts hangs from everything else. */
const gap = (all: Piece[]) => {
  let worst = 0
  for (const group of loose(all)) {
    let near = Infinity
    for (const p of group) for (const q of all) if (!group.includes(q)) near = Math.min(near, apart(p, q, 0.001))
    worst = Math.max(worst, near)
  }
  return worst
}

test('every drone is in one piece', () => {
  for (let type = 0; type < bots.length; type++) {
    const all: Piece[] = []
    const at = new V(5, 3, -2)
    companion((form, m, color) => all.push(piece(form, m, color)), {
      at,
      type,
      yaw: 0,
      pitch: 0,
      bank: 0,
      t: 3.2,
      pulse: 0,
      hurt: 0,
      offline: false,
      death: 0,
    } as Parameters<typeof companion>[1])
    expect(`${bots[type]} ${gap(all) < 0.12}`).toBe(`${bots[type]} true`)
  }
}, 240000)

test('every enemy and guardian is in one piece, standing and walking', () => {
  const guardians = ['Bog', 'Mast', 'Halls', 'Remnant', 'Core']
  // The sea monster's arms come up out of the water apart from it, and a swarm is many small bodies.
  const kinds = (Object.keys(bodies) as (keyof typeof bodies)[]).filter((k) => k !== 'Sea' && k !== 'Swarm')
  for (const kind of kinds)
    for (const move of [0, 1]) {
      const g = new Run(village())
      g.foes = []
      g.map.ground = () => 0
      const boss = guardians.includes(kind)
      const e = g.spawn(kind, new V(0, 0, -20), boss)
      Object.assign(e, { alert: true, hidden: false, yaw: 0, target: new V(2, 1.4, -2), move, stride: move * 2 })
      if (kind === 'Mimic') e.clock = 1
      if (kind === 'Wall') for (let j = 0; j < 19; j++) e.trail.push(new V(0, e.p.y, -20 + j * 0.36))
      let all: Piece[] = []
      const skin = new Skin((form, m, color) => all.push(piece(form, m, color)))
      for (let f = 0; f < 2; f++) {
        all = []
        const m = motion(e, 12.3 + f / 60)
        const b = skin.frame(e, m)
        outdoor(b, e, m)
        islander(b, e, m)
        defenders(b, e, m)
        if (['Shrike', 'Claw', 'Leech'].includes(kind)) raider(b, e, m)
        if (boss) finalists(b, e, m)
      }
      const far = gap(all)
      expect(`${kind} ${far < 0.2 ? 'whole' : far.toFixed(2)}`).toBe(`${kind} whole`)
    }
}, 240000)
