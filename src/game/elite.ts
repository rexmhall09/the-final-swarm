import { Bot, Up } from './ids'
import { GROWTH } from './catalog'
import { V, PI, atan2, bearing, clamp, cos, distance, heading, max, min, plus, sin } from './math'
import { haul } from './encounters'
import { better, master, trick } from './levels'
import { hub, LEASH } from './orders'
import { bonus } from './teams'
import { type Drone, type Enemy, type Run, spared } from './session'

// The ten drones only the shop offers, one taken free at each crossing. Each does one thing no ordinary drone
// does, or does it far harder: strong enough to be worth the choice, never enough to play the run alone. They are
// kept like a guardian's drone: their own slot, never broken, never hunted. fleet() in scavenger.ts calls elite()
// once a step for each of them, after it has moved them in formation.

const white = 0xfff7e0,
  starling = 0xd9c8ff,
  ember = 0xff7a3a,
  stone = 0xf2e2b0,
  lode = 0xc48cff,
  mint = 0x72fdd4,
  dome = 0x9fe6ff,
  wind = 0xe8fbff,
  frost = 0xbdf4ff,
  magpie = 0x8ab4ff

// How hard a shop drone hits: Drone damage counts, as for every drone. They are never hacked.
const might = (g: Run, d: Drone) => bonus(g, 'gun', 1.25) * (1 + g.u[Up.DroneDamage] * GROWTH) * better(d)
// And how often: Drone fire rate counts too.
const rate = (g: Run) => 1 + 0.16 * g.u[Up.DroneFireRate]
const sight = (g: Run, from: V, e: Enemy) => g.map.trace(from, e.p) > 0.985
// The enemy the drones were sent at, if this one can reach it from where it is.
const ordered = (g: Run, d: Drone) => (g.prey && g.prey.life > 0 && sight(g, d.p, g.prey) ? g.prey : undefined)
// Where one looks for a fight, and how far round it: near the scavenger, or close about wherever it was sent.
const beat = (g: Run, r: number) => {
  const at = hub(g)
  return { at: at ?? g.p, r: at ? min(r, 12) : r }
}
// Everything alive within `r` of a point, nearest first.
function around(g: Run, at: V, r: number) {
  const found: Enemy[] = []
  for (const e of g.foes) if (e.life > 0 && !e.hidden && distance(e.p, at) < r + e.size) found.push(e)
  return found.sort((a, b) => a.p.distanceToSquared(at) - b.p.distanceToSquared(at))
}
// A jam spoils most of what a drone tries, as it does every other drone's fire.
function jammed(g: Run, d: Drone) {
  if (g.jam <= 0 || g.rnd() >= 0.6) return false
  g.beam(d.p, plus(d.p, g.rnd() * 12 - 6, 4, -6), 0xff7cac)
  g.cue('zap', d.p, 0.4)
  d.cd = 0.6
  return true
}
function face(d: Drone, at: V) {
  d.pulse = 1
  d.yaw = bearing(d.p, at)
  d.pitch = atan2(at.y - d.p.y, distance(at, d.p))
}

// What a drone keeps between steps: a Cairn's landing, a Kiln's fire, a Hearth's or a Bothy's time left, a dash a
// Swift is cutting through, and the kills a Magpie has already picked over.
interface Mind {
  at?: V
  from?: V
  hop: number
  yaw: number
  settle: number
  left: number
  tick: number
  dashing: boolean
  cut: WeakSet<Enemy>
  seen: WeakSet<Enemy>
}
const minds = new WeakMap<Drone, Mind>()
/** A new place: nothing a drone left burning, standing or half done in the last one comes along. */
export const forget = (d: Drone) => void minds.delete(d)
export function mind(d: Drone) {
  let m = minds.get(d)
  if (!m)
    minds.set(
      d,
      (m = { hop: 0.35, yaw: 0, settle: 0, left: 0, tick: 0, dashing: false, cut: new WeakSet(), seen: new WeakSet() }),
    )
  return m
}

/** How long a Kiln's fire burns, how far it reaches, and the fires burning now: where, and how long each has left. */
export const BLAZE = 4
const fire = (d: Drone) => trick(d, 4, 6, 8)
export const blazes = (g: Run) =>
  g.fleet.flatMap((d) => {
    const m = d.type === Bot.Kiln && d.hp > 0 ? minds.get(d) : undefined
    return m?.at && m.left > 0 ? [{ at: m.at, left: m.left, reach: fire(d) }] : []
  })

export function elite(g: Run, d: Drone, dt: number) {
  const m = mind(d)
  switch (d.type) {
    case Bot.Gannet:
      return gannet(g, d)
    case Bot.Starling:
      return flock(g, d)
    case Bot.Kiln:
      return kiln(g, d, m, dt)
    case Bot.Cairn:
      return cairn(g, d, m, dt)
    case Bot.Lodestone:
      return lodestone(g, d)
    case Bot.Hearth:
      return hearth(g, d, m, dt)
    case Bot.Bothy:
      return bothy(g, d, m, dt)
    case Bot.Swift:
      return swift(g, d, m, dt)
    case Bot.Rime:
      return rime(g, d, dt)
    case Bot.Magpie:
      return pick(g, d, m)
  }
}

// Gannet: folds and drops through the enemy it was sent at, or whatever near the scavenger or its post has the most
// life left, out the far side, and climbs back. A guardian loses a share of its life to each dive.
function gannet(g: Run, d: Drone) {
  if (d.cd > 0) return
  const { at, r } = beat(g, 32)
  let e = ordered(g, d)
  if (!e)
    for (const o of g.foes)
      if (o.life > 0 && !o.hidden && !spared(o) && distance(o.p, at) < r && (!e || o.life > e.life) && sight(g, d.p, o))
        e = o
  if (!e) {
    d.cd = 0.25
    return
  }
  if (jammed(g, d)) return
  // At level 3 it turns and comes straight back through before it rests, and at level 5 once more.
  const m = mind(d)
  m.tick = m.tick + 1 < trick(d, 1, 2, 3) ? m.tick + 1 : 0
  d.cd = m.tick ? 0.4 : 2.6 / rate(g)
  const start = d.p.clone(),
    toward = e.p.clone().sub(start).normalize(),
    end = e.p.clone().addScaledVector(toward, e.size + 1)
  // Through and out, but never so far that it cannot fall back in beside the scavenger, unless it was sent away.
  const far = hub(g) ? LEASH + 6 : 12
  const reach = end.clone().sub(g.chest)
  if (reach.length() > far) end.copy(g.chest).addScaledVector(reach.normalize(), far)
  end.lerpVectors(start, end, g.map.trace(start, end, 0.2))
  face(d, e.p)
  d.p.copy(end)
  g.beam(start, e.p, white, 0.12, 0.2)
  g.beam(e.p, end, white, 0.07, 0.16)
  g.hit(e, (e.boss ? e.max * 0.0025 : 85) * might(g, d), start)
  g.sparks(e.p, white, 18, 7)
  g.ring(e.p, white, 1.2 + e.size, 0.3)
  g.cue('swing', d.p, 0.9)
}

// Starling: lets go a flock of six darts, each to a different enemy near the scavenger; with fewer than six about,
// the rest go round again, no more than two to any one. Sent at an enemy, all six go for it.
function flock(g: Run, d: Drone) {
  if (d.cd > 0) return
  const { at, r } = beat(g, 28),
    prey = ordered(g, d)
  const list = prey
    ? [prey]
    : around(g, at, r)
        .filter((e) => !spared(e) && sight(g, d.p, e))
        .slice(0, trick(d, 6, 9, 12))
  if (!list.length) {
    d.cd = 0.2
    return
  }
  if (jammed(g, d)) return
  d.cd = 1.3 / rate(g)
  const k = might(g, d),
    darts = trick(d, 6, 9, 12)
  face(d, list[0].p)
  for (let i = 0; i < (prey ? darts : min(darts, list.length * (darts / 3))); i++) {
    const e = list[i % list.length],
      via = d.p
        .clone()
        .lerp(e.p, 0.5)
        .add(new V(sin(i * 1.9 + g.t) * 2.2, 1.2 + (i % 3) * 0.7, cos(i * 2.3 + g.t) * 2.2))
    g.beam(d.p, e.p, starling, 0.03, 0.17, via)
    g.hit(e, 9 * k, d.p)
  }
  g.cue('lightShot', d.p, 0.75)
}

// Kiln: lobs a coal onto the enemy it was sent at, or the thickest pack near the scavenger or its post, and the ground there burns for four seconds,
// hurting everything standing in it. What flies is over it and is neither aimed at nor hurt. One fire at a time.
function kiln(g: Run, d: Drone, m: Mind, dt: number) {
  if (m.left > 0 && m.at) {
    m.left -= dt
    m.tick -= dt
    if (m.tick <= 0) {
      m.tick = 0.25
      const k = might(g, d) * 0.25
      for (const e of around(g, m.at, fire(d)))
        if (!e.flying && Math.abs(e.p.y - m.at.y) < 4.5) g.hit(e, (e.boss ? 11 : 22) * k, m.at)
    }
    return
  }
  if (d.cd > 0) return
  const { at, r } = beat(g, 30)
  let best = ordered(g, d),
    most = best && !best.flying ? 1e9 : 0
  if (best?.flying) best = undefined
  for (const e of around(g, at, r)) {
    if (e.flying || spared(e) || !sight(g, d.p, e)) continue
    let n = 0
    for (const o of g.foes) if (!o.flying && o.life > 0 && !o.hidden && distance(o.p, e.p) < fire(d)) n++
    if (n > most) {
      most = n
      best = e
    }
  }
  if (!best) {
    d.cd = 0.3
    return
  }
  if (jammed(g, d)) return
  d.cd = 5 / rate(g)
  m.at = best.p.clone()
  m.left = BLAZE
  m.tick = 0
  face(d, m.at)
  g.beam(
    d.p,
    m.at,
    ember,
    0.11,
    0.32,
    d.p
      .clone()
      .lerp(m.at, 0.5)
      .add(new V(0, 5, 0)),
  )
  g.ring(m.at, ember, fire(d), 0.5)
  g.sparks(m.at, ember, 18, 6)
  g.cue('blast', m.at, 0.7)
}

// The start of a Cairn's hop to a new place.
function settle(d: Drone, m: Mind, at: V) {
  m.from = d.p.clone()
  m.hop = clamp(0.5 + distance(m.from, at) / 14, 0.5, 1.5)
  if (!m.at) m.yaw = d.yaw
  m.at = at
  m.settle = 0
}

// Cairn: in a fight it sets itself down on the ground at the scavenger's side and fires fast from there. Once they
// move away it hops after them: up off the ground, across and back down, never sliding along it. On the ground it
// sits level and turns only to aim; it fires at a third of the pace while it is in the air. Sent somewhere, it lands
// there instead: on the spot, or a few steps short of the enemy.
function cairn(g: Run, d: Drone, m: Mind, dt: number) {
  const away = hub(g)?.clone()
  if (away && g.prey) {
    const short = g.p.clone().sub(away).setY(0)
    away.addScaledVector(short.normalize(), min(distance(g.p, away) * 0.6, g.prey.size + 5))
  }
  if (g.fight > 0 && away && (!m.at || distance(m.at, away) > 5)) {
    away.y = g.map.floorBelow(away.x, away.y + 1.5, away.z)
    if (away.y >= -4.8) settle(d, m, plus(away, 0, 0.55))
  } else if (g.fight > 0 && !away && (!m.at || distance(m.at, g.p) > 11)) {
    const side = heading(g.yaw + PI / 2),
      at = plus(g.p, side.x * 2.6, 0, side.z * 2.6)
    const under = (p: V) => g.map.floorBelow(p.x, g.p.y + 1, p.z)
    // Never off an edge: beside the scavenger, or where they stand, and it stays as it is while they are over a drop.
    if (g.map.trace(g.chest, plus(at, 0, 1.04), 0.2) < 0.98 || under(at) < max(-4.8, g.p.y - 2)) at.copy(g.p)
    if (under(at) >= -4.8) {
      at.y = under(at) + 0.55
      settle(d, m, at)
    }
  }
  if (g.fight <= 0) m.at = m.from = undefined
  const landed = !!m.at && m.settle >= m.hop
  if (m.at && m.from) {
    m.settle += dt
    const s = clamp(m.settle / m.hop),
      across = s * s * (3 - 2 * s),
      // the top of the hop clears both ends and grows with the distance
      top = max(m.from.y, m.at.y) + 1.6 + distance(m.from, m.at) * 0.12
    d.p.lerpVectors(m.from, m.at, across)
    d.p.y =
      s < 1
        ? (1 - s) * (1 - s) * m.from.y + 2 * s * (1 - s) * (2 * top - (m.from.y + m.at.y) / 2) + s * s * m.at.y
        : m.at.y
    d.p.y = max(d.p.y, g.map.ground(d.p.x, d.p.z) + 0.55)
    // Level all the way: it is a stack of stones, not a flier leaning into a turn.
    d.bank = d.pitch = 0
    d.yaw = m.yaw
    if (!landed && m.settle >= m.hop) {
      g.ring(m.at, stone, 1.6, 0.4)
      g.cue('land', m.at, 0.5)
      if (master(d)) {
        const r = trick(d, 5, 5, 10)
        g.ring(m.at, stone, r, 0.45)
        g.cue('shock', m.at, 0.5)
        for (const e of around(g, m.at, r)) if (!e.boss) e.stun = max(e.stun, 1.6)
      }
    }
  }
  if (d.cd > 0) return
  const e = ordered(g, d) ?? g.nearest(d.p, hub(g) ? 18 : 34)
  if (!e) {
    d.cd = 0.2
    return
  }
  if (jammed(g, d)) return
  d.cd = (landed ? 0.3 : 0.9) / rate(g)
  face(d, e.p)
  if (m.at) {
    m.yaw = d.yaw
    d.pitch = 0
  }
  g.beam(d.p, e.p, stone, 0.05, 0.08)
  g.hit(e, 7 * might(g, d), d.p)
  g.sparks(e.p, stone, 3)
  g.cue('lightShot', d.p, 0.55)
}

// Lodestone: every few seconds in a fight it hauls every enemy near the scavenger that can be moved into one knot a
// few steps ahead of them, or where it was sent, and holds it there a moment. A guardian is only dragged at.
function lodestone(g: Run, d: Drone) {
  if (d.cd > 0) return
  const { at, r } = beat(g, 16)
  const near = around(g, at, r).filter((e) => e.alert && !spared(e) && sight(g, d.p, e))
  if (near.length < 2) {
    d.cd = 0.3
    return
  }
  if (jammed(g, d)) return
  d.cd = 6 / rate(g) / better(d)
  const ahead = heading(g.yaw),
    knot = plus(g.p, ahead.x * 6, 0, ahead.z * 6)
  if (hub(g)) knot.copy(at)
  else knot.lerpVectors(g.p, knot, g.map.trace(g.chest, plus(knot, 0, 1.04), 0.3))
  for (const e of near) {
    g.beam(d.p, e.p, lode, 0.05, 0.4)
    if (e.boss || !e.mobile) {
      e.slow = max(e.slow, 1.2)
      continue
    }
    haul(g, e, new V(knot.x, e.p.y, knot.z), 0.7)
    e.pin = max(e.pin, 1.4)
    e.stun = max(e.stun, 0.6)
    // Its strength goes into how often it pulls, not how hard, until level 3 crushes the knot.
    g.hit(e, (trick(d, 10, 70, 140) * might(g, d)) / better(d), d.p)
  }
  face(d, knot)
  g.ring(plus(knot, 0, g.map.ground(knot.x, knot.z) - knot.y + 0.2), lode, 4.5, 0.6)
  g.cue('suck', d.p, 0.9)
}

// Hearth: when the scavenger falls below a third of their health it pours half of it back over a second and a
// half, then needs forty-five seconds to fill again.
function hearth(g: Run, d: Drone, m: Mind, dt: number) {
  if (m.left > 0) {
    g.hp = min(g.maxHP, g.hp + (min(dt, m.left) * g.maxHP * bonus(g, 'care', 1.5) * (master(d) ? 1 : 0.5)) / 1.5)
    m.left -= dt
    d.pulse = 1
    if (m.left % 0.3 < dt) g.beam(d.p, g.chest, mint, 0.07, 0.3)
    return
  }
  if (d.cd > 0 || g.hp <= 0 || g.hp >= g.maxHP / trick(d, 3, 3, 2)) return
  m.left = 1.5
  d.cd = d.level > 3 ? 20 : d.level > 1 ? 30 : 45
  g.ring(g.chest, mint, 3, 0.7)
  g.sparks(g.chest, mint, 20, 4)
  g.cue('heal', d.p, 1)
}

// Bothy: when fire comes at the scavenger in a fight it raises a dome over them for three seconds that stops every
// round reaching in, then rests for fourteen.
function bothy(g: Run, d: Drone, m: Mind, dt: number) {
  const chest = g.chest
  if (m.left > 0) {
    m.left -= dt
    m.tick -= dt
    d.pulse = 1
    if (master(d) && g.hp > 0)
      g.hp = min(g.maxHP, g.hp + dt * g.maxHP * trick(d, 0, 0.04, 0.08) * bonus(g, 'care', 1.5))
    for (const b of g.projectiles)
      if (b.life > 0 && b.p.distanceTo(chest) < 4.6) {
        b.life = -1
        g.sparks(b.p, dome, 6, 3)
      }
    if (m.tick <= 0) {
      m.tick = 0.3
      g.ring(chest, dome, 4.6, 0.32)
    }
    return
  }
  if (d.cd > 0 || g.fight <= 0) return
  const coming = g.projectiles.some((b) => {
    if (b.life <= 0) return false
    const rel = chest.clone().sub(b.p)
    return rel.length() < 10 && rel.dot(b.v) > 0
  })
  if (!coming) return
  m.left = 3 * better(d)
  m.tick = 0
  d.cd = 14
  g.cue('block', d.p, 1)
}

// Swift: the dash comes back twice as fast, and each dash cuts everything it passes close to, once.
function swift(g: Run, d: Drone, m: Mind, dt: number) {
  if (g.dodgeCd > 0) {
    g.dodgeCd = max(0, g.dodgeCd - dt)
    if (!g.dodgeCd) g.cue('ready', g.p, 0.35)
  }
  if (g.dash <= 0) {
    m.dashing = false
    return
  }
  if (!m.dashing) {
    m.dashing = true
    m.cut = new WeakSet()
  }
  for (const e of around(g, g.p, 2.6)) {
    if (m.cut.has(e) || Math.abs(e.p.y - g.p.y) > 3) continue
    m.cut.add(e)
    g.hit(e, (e.boss ? e.max * 0.001 : 40) * might(g, d), g.p)
    if (master(d) && !e.boss) e.stun = max(e.stun, trick(d, 0, 1.2, 2.4))
    g.beam(g.chest, e.p, wind, 0.05, 0.14)
    g.sparks(e.p, wind, 10, 5)
    face(d, e.p)
    g.cue('swing', g.p, 0.6)
  }
}

// Rime: cools the gun while it fires, so it takes about three times as long to overheat, and twice as fast to
// come back once it has.
function rime(g: Run, d: Drone, dt: number) {
  if (g.heat <= 0) return
  g.heat = max(0, g.heat - dt * (g.hot ? 0.37 : 0.21) * better(d))
  if (g.heat > 0.3 && d.pulse < 0.3) d.pulse = 0.5
  if (g.heat > 0.5 && g.rnd() < dt * 6) g.sparks(plus(d.p, 0, -0.2, 0), frost, 2, 1.5)
}

// Magpie: every kill near the scavenger leaves one more scrap, and one in five a cell as well. Guardians and the
// sea monster leave what they leave.
function pick(g: Run, d: Drone, m: Mind) {
  for (const e of g.foes) {
    if (e.life > 0 || !e.died || e.boss || e.type === 'Sea' || m.seen.has(e)) continue
    m.seen.add(e)
    if (distance(e.p, g.p) > 30 || g.map.ground(e.p.x, e.p.z) < -5) continue
    g.drop(plus(e.p, 0.5, 0, -0.4), 'Scrap')
    for (let i = trick(d, 0, 1, 2); i > 0; i--) g.drop(plus(e.p, 0.8 - 0.4 * i, 0, 0.6), 'Scrap')
    if (g.rnd() < (d.level > 3 ? 0.6 : d.level > 1 ? 0.4 : 0.2)) g.drop(plus(e.p, -0.5, 0, 0.4), 'Cell')
    g.beam(d.p, e.p, magpie, 0.025, 0.25)
    d.pulse = 1
  }
}
