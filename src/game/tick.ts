import { Area } from './ids'
import { distance, max, min } from './math'
import { type Intent, clearOfGround, pull, Run } from './session'
import { move, weapon, fleet } from './scavenger'
import { awake, director, regular } from './encounters'
import { regrow } from './blight'
import { crossing, guardian } from '../enemies/guardians'
import { hazards, rounds } from './ordnance'
import { hold } from './arena'
import { command, keep as keepOrders } from './orders'

export const step = 1 / 60
export const finale = 16.5
export const deathLength = 2.42

// Simulation time belongs to the run. UI, rendering, audio and input may stop or
// change frequency without changing shot cadence, hits or actor behaviour.
export function tick(g: Run, i: Intent, dt = step) {
  pull(g.rings, dt)
  pull(g.beams, dt)
  g.shake = max(0, g.shake - dt * 0.78)
  // Counted through a death and the ending too, or the slow motion of a guardian's fall (`tempo`) would never let go.
  g.felled += dt
  if (g.death) {
    g.death += dt
    return
  }
  if (g.ending) {
    const last = g.ending
    g.ending += dt
    if (last < 2.18 && g.ending >= 2.18) g.cue('breach')
    if (last < 6.8 && g.ending >= 6.8) g.cue('silence')
    return
  }
  if (g.crossing) {
    g.crossing += dt
    if (g.crossing > 0.73) g.transition = true
    return
  }
  const surge = g.surge
  g.t += dt
  if (g.surge > surge) {
    g.tell('The machines have grown stronger')
    g.cue('target', g.p, 1)
  }
  g.local += dt
  g.hurt = max(0, g.hurt - dt * 2.52)
  g.shieldPulse = max(0, g.shieldPulse - dt * 2.4)
  g.chill = max(0, g.chill - dt)
  g.fight = max(0, g.fight - dt)
  g.immune = max(0, g.immune - dt)
  g.noticeLeft -= dt
  g.prizeLeft -= dt
  if (g.clear) g.door = min(1, g.door + dt * 0.68)
  regrow(g, dt)
  director(g, dt)
  const from = g.p.clone()
  // After a fall the scavenger is measured from where they were put back, not from the edge they went over.
  if (move(g, i, dt)) from.copy(g.p)
  hold(g, from, dt)
  if (!g.active) return
  g.survey.walk(g.p)
  weapon(g, i, dt)
  if (!g.active) return
  if (i.order) command(g, i.order)
  keepOrders(g)
  fleet(g, dt)
  if (!g.active) return
  let keep = 0
  // Newly summoned units enter the same world but never attack on their first frame.
  const end = g.foes.length
  for (let j = 0; j < end; j++) {
    const e = g.foes[j]
    if (awake(g, e, dt)) {
      if (e.type === 'Sea') crossing(g, e, dt)
      else if (e.boss) guardian(g, e, dt)
      else regular(g, e, dt)
    }
    if (e.died >= 1 || (!e.boss && e.type !== 'Sea' && e.type !== 'Harvester' && distance(e.p, g.p) > 140)) continue
    g.foes[keep++] = e
  }
  for (let j = end; j < g.foes.length; j++) g.foes[keep++] = g.foes[j]
  g.foes.length = keep
  rounds(g, dt)
  hazards(g, dt)
  // Whatever moved a flyer this frame (a chase, an attack, a knock, a fall), its body ends it clear of the ground.
  for (const e of g.foes) clearOfGround(g.map, e)
  if (!g.active) return
  g.collect(i, dt)
  if (g.area < Area.Ship && g.clear && g.door > 0.65 && g.p.distanceTo(g.map.goal) < 5.6) {
    g.crossing = 0.001
    g.cue('door')
  }
}
