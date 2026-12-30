import { Area } from './ids'
import type { Landscape, PropKind } from '../ui/map'
import { distance, V } from './math'
import type { Run } from './session'

// Positions stay in world space. Neither the player's route through a level nor a compass pin
// influences the director's record of where packs can appear.
export type Bearing = 'gate' | 'place' | 'alarm' | 'rig'
export interface Site {
  key: string
  kind: Bearing
  name: string
  p: V
  radius: number
}
type Track = [east: number, z: number]
const limit = 640
const sights: Partial<Record<PropKind, string>> = {
  trawler: 'Harbour trawler',
  ringfort: 'Ring fort',
  tomb: 'Passage grave',
  cave: 'Cave pool',
  leviathan: 'Sea giant',
  hold: 'Carrier wreck',
  garden: 'Glass garden',
}

function landmarks(m: Landscape) {
  const sites: Site[] = []
  const add = (kind: Bearing, key: string, name: string, p: V, radius = 7) => sites.push({ kind, key, name, p, radius })
  add('gate', 'gate', m.area === Area.Ship ? 'Power core' : 'Exit gate', m.area === Area.Ship ? m.boss : m.goal, 9)
  for (const { kind, p } of m.props) {
    const name = sights[kind]
    if (name) add('place', kind, name, p, kind === 'leviathan' ? 19 : 11)
  }
  if (m.area === Area.Halls) add('place', 'plant', 'Cooling plant', m.at(76, 66), 15)
  if (m.area === Area.Chamber) add('place', 'street', 'Practice street', m.at(71, 35), 16)
  let i = 0
  for (const [x, s, kind] of m.stock)
    if (kind === 'Alarm') {
      ++i
      add('alarm', 'post' + i, 'Alarm post ' + i, m.at(x, s))
    }
  // A key is the harvester's place among the camps, which saves hold; on the moor the numbers shown run from the arrival
  // to the gate, whatever order they were added in.
  const rigs = m.camps.filter((c) => c[2] === 'Harvester').map(([x, s], n) => ({ key: 'rig' + (n + 1), p: m.at(x, s) }))
  if (m.area === Area.Moor) rigs.sort((a, b) => m.route(a.p.x, a.p.z).along - m.route(b.p.x, b.p.z).along)
  for (const [n, { key, p }] of rigs.entries()) add('rig', key, 'Harvester ' + (n + 1), p, 11)
  return sites
}

/** Only keep data for the current area. Old saves can start with just the player's position. */
export class Survey {
  sites: Site[]
  seen = new Set<string>()
  pin?: Site
  trail: Track[] = []

  constructor(m: Landscape) {
    this.sites = landmarks(m)
    this.walk(m.start)
  }

  walk(p: V) {
    const last = this.trail[this.trail.length - 1]
    if (last && (p.x - last[0]) ** 2 + (p.z - last[1]) ** 2 < 9) return
    this.trail.push([Math.round(p.x), Math.round(p.z)])
    if (this.trail.length > limit) this.trail.shift()
    for (const site of this.sites) {
      if (this.seen.has(site.key) && site !== this.pin) continue
      if (distance(p, site.p) > site.radius) continue
      this.seen.add(site.key)
      if (site === this.pin) this.pin = undefined
    }
  }

  keep() {
    return { trail: this.trail, seen: [...this.seen], pin: this.pin?.key }
  }

  restore(v: unknown, p: V) {
    // A missing or damaged sketch should never cost the player a run.
    this.trail.length = 0
    if (v && typeof v === 'object') {
      const { trail, seen, pin } = v as Record<string, unknown>
      if (Array.isArray(trail)) {
        for (const pt of trail.slice(-limit)) {
          if (Array.isArray(pt) && pt.length === 2 && pt.every((n) => Number.isInteger(n) && Math.abs(n) < 4096))
            this.trail.push([pt[0], pt[1]])
        }
      }
      for (const site of this.sites) {
        if (Array.isArray(seen) && seen.includes(site.key)) this.seen.add(site.key)
        if (pin === site.key && distance(p, site.p) > site.radius) this.pin = site
      }
    }
    this.walk(p)
  }
}

export function siteState(g: Run, site: Site) {
  if (site.kind === 'gate') return g.area === Area.Ship ? 'Final objective' : g.clear ? 'Open' : 'Guarded'
  if (site.kind === 'rig')
    return g.rigs.some((r) => r.x === site.p.x && r.z === site.p.z && r.freed < 0) ? 'Draining land' : 'Freed'
  if (site.kind === 'alarm') {
    const post = g.stock.find(
      (l) => (l.kind === 'Alarm' || l.kind === 'Siege' || l.kind === 'Pick') && distance(l.p, site.p) < 9,
    )
    return !post ? 'Cleared' : post.kind === 'Siege' ? 'Ringing' : post.kind === 'Pick' ? 'Claim reward' : 'Idle'
  }
  return g.survey.seen.has(site.key) ? 'Visited' : 'Unexplored'
}
