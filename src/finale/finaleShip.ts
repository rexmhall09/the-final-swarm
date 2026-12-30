import * as T from 'three'
import { PI, TAU, V, atan2, clamp, cos, hash, hypot, max, min, sin, smooth } from '../game/math'
import { Brush, blend, rgb, sides } from '../render/paint'
import type { Draw, Form } from '../game/rig'
import type { Sprites } from './finaleFx'
import { WIND } from './finaleWorld'
import {
  CS,
  RIBS,
  azure,
  dome,
  ember,
  flank,
  gold,
  goldHot,
  navy0,
  navy1,
  navy2,
  navy3,
  slate,
} from '../world/shipPlan'

// The mothership from outside, life size, in metres around the floor of the core chamber: the
// ribbed nave running out to the mouth, the ribcage round the heart, plated over and lit along its
// decks. It is built from the same plan as the inside, so it is the place the player has just been.
// From the moment the core breaks it burns: bursts run from the heart along the spine, plates peel
// away burning, the back breaks behind the heart and the halves sag; then the last blast throws
// every piece out over the sea in long, slow arcs.
export const HUSH = 6.8
const white = 0xfff6dc,
  orange = 0xff8a3a,
  red = 0xc8442a,
  soot = 0x17161d

export interface Burst {
  t: number
  p: V
  r: number
  // Whether it is part of the run along the spine (lights its own patch) or a big one (shakes the land).
  big: boolean
}
// A section of the hull that goes down whole after the last blast: where its middle was, how it
// flies and turns, which of its pieces burn, and when it meets the sea.
interface Section {
  c: V
  v: V
  axis: V
  spin: number
  r: number
  fires: number[]
  hit: number
}
interface Light {
  p: V
  c: number
  power: number
  reach: number
}

const m4 = new T.Matrix4(),
  m5 = new T.Matrix4(),
  qa = new T.Quaternion(),
  qb = new T.Quaternion(),
  va = new V(),
  vb = new V(),
  vs = new V(),
  col = new T.Color()

export class Ship {
  n = 0
  private form: Form[] = []
  private tint: number[] = []
  private kind: number[] = []
  private group: number[] = []
  private pos: number[] = []
  private rot: number[] = []
  private scale: number[] = []
  // When a piece peels away burning before the end, how it then flies, and when its lights go out.
  private when: number[] = []
  private dir: number[] = []
  private speed: number[] = []
  private dark: number[] = []
  // At the end: the section each piece goes down with (-1: gone in the blast), or alone if shed.
  private chunk: number[] = []
  private shed: boolean[] = []
  private cache: (null | { p: V; q: T.Quaternion; v: V; hit: number; fall: number })[] = []
  private sections: Section[] = []
  private hushed = [new T.Matrix4(), new T.Matrix4(), new T.Matrix4()]
  bursts: Burst[] = []
  core = new V(0, 8, 0)
  private world = new T.Matrix4()
  private groups = [new T.Matrix4(), new T.Matrix4(), new T.Matrix4()]
  private at: V
  private yaw: number
  // The pieces that burn as they fall, with a trail of fire and smoke.
  private torches: number[] = []
  lights: Light[] = []
  private heart = new V()

  constructor(at: V, yaw: number) {
    this.at = at.clone()
    this.yaw = yaw
    this.build()
    this.place(this.heart, this.core, 0, HUSH)
    this.frame(HUSH, this.hushed)
    this.plan()
  }

  // The ship's frame at film time f: where it sits, sagging, and how each half has turned.
  private frame(f: number, out = this.groups) {
    const sink = 10 * smooth(2.6, 4.7, f) + 60 * smooth(4.7, 7.6, f) ** 1.4,
      crack = 0.035 * smooth(4.72, 4.86, f) + 0.17 * smooth(4.86, 7.4, f) ** 1.2
    this.world.makeRotationY(this.yaw).setPosition(this.at.x, this.at.y - sink, this.at.z)
    const hinge = (out: T.Matrix4, z: number, y: number, a: number) =>
      out
        .makeTranslation(0, y, z)
        .multiply(m4.makeRotationX(a))
        .multiply(m5.makeTranslation(0, -y, -z))
    hinge(out[0], 112, -40, -0.45 * crack)
    hinge(out[1], 112, -40, crack)
    hinge(this.fore, 252, -40, 0.7 * crack)
    out[2].copy(out[1]).multiply(this.fore)
    for (const g of out) g.premultiply(this.world)
  }
  private fore = new T.Matrix4()
  private spare = [new T.Matrix4(), new T.Matrix4(), new T.Matrix4()]
  // A point of the ship, in the world, at film time f.
  place(out: V, local: V, group: number, f: number) {
    this.frame(f, this.spare)
    return out.copy(local).applyMatrix4(this.spare[group])
  }

  private build() {
    const p = new V(),
      q = new T.Quaternion(),
      s = new V()
    let kind = 0,
      g = 0
    const b = new Brush((form, m, c, lit) => {
      m.decompose(p, q, s)
      this.form.push(form)
      this.tint.push(c)
      this.kind.push(lit ? 2 : kind)
      this.group.push(g >= 0 ? g : p.z < 112 ? 0 : p.z < 252 ? 1 : 2)
      this.pos.push(p.x, p.y, p.z)
      this.rot.push(q.x, q.y, q.z, q.w)
      this.scale.push(s.x, s.y, s.z)
      this.n++
    })
    b.place(new V())
    g = -1
    // The nave: a rib at every station, plated between, with the decks' lights in the gaps.
    for (let south = 56, n = 0; south <= 245; south += 21, n++) {
      const z = CS - south
      for (const k of sides) {
        kind = 0
        for (let j = 0; j < flank.length - 1; j++) {
          const [x0, y0] = flank[j],
            [x1, y1] = flank[j + 1]
          b.rod(j % 2 ? navy1 : navy2, k * x0, y0, z, k * x1, y1, z, 5.8 - j * 0.22, false, 'taper')
          if (j === 4 || j === 8) b.part('orb', navy3, k * x0, y0, z, 6.4, 6.4, 6.4)
          if (south >= 245) continue
          const gap = (j === 4 && n % 2 === 0) || (j === 7 && n % 3 === 1),
            mx = (k * (x0 + x1)) / 2,
            my = (y0 + y1) / 2,
            len = hypot(x1 - x0, y1 - y0),
            roll = atan2(-k * (x1 - x0), y1 - y0)
          kind = 1
          if (!gap && hash(n * 31 + j, k + 5) > 0.06)
            b.part('box', [navy0, navy1, navy0, navy2][(n + j) % 4], mx, my, z - 10.5, 2.2, len * 1.02, 19.6, 0, roll)
          else {
            kind = 0
            // A lit deck behind the gap.
            b.part('box', blend(gold, goldHot, 0.3), mx * 0.93, my, z - 10.5, 0.6, len * 0.6, 17, 0, roll, 0, true)
          }
          kind = 1
          // Armour ribs and fittings stand off the plates.
          if (j >= 3 && j <= 8 && hash(n, j + 40) < 0.4)
            b.part('box', navy3, mx * 1.06, my, z - 10.5 + (hash(n, j) - 0.5) * 8, 2, len * 0.5, 5, 0, roll)
        }
      }
      kind = 0
      // The spine: vertebrae with a fin on each, and the keel under.
      b.rod(navy2, 0, 40, z + 10.5, 0, 40, z - 10.5, 7, false, 'hex')
      b.part('orb', navy1, 0, 40, z, 10, 9, 10)
      b.part('spike', navy2, 0, 52, z - 3, 4, 20 + 10 * hash(n, 3), 9, 0, 0, -0.5)
      b.light(gold, 0, 46, z, 2, 2, 2)
      b.rod(navy1, 0, -44, z + 10.5, 0, -44, z - 10.5, 6, false, 'hex')
    }
    // The mouth: a long snout between two mandibles, its eyes still lit.
    g = 2
    b.box(navy0, 0, 4, 352, 24, 15, 66)
    b.box(navy1, 0, 14, 350, 18, 6, 60)
    for (const k of sides) {
      b.part('horn', navy1, k * 14, -14, 338, 10, 26, 92, PI, PI)
      b.part('horn', navy2, k * 9, 24, 338, 8, 24, 80, PI)
      b.part('orb', gold, k * 12, 6, 386, 3.4, 3.4, 3.4, 0, 0, 0, true)
    }
    // The ribcage round the heart, plated, with gaps that show the light inside.
    g = 0
    const upper = [120, 112, 99, 84, 67, 49, 31, 16],
      lower = [120, 106, 84, 58, 32, 16]
    for (let i = 0; i < RIBS; i++) {
      const a = ((i + 0.5) * TAU) / RIBS,
        x = -sin(a),
        z = cos(a)
      const open = i === 0 || i === RIBS - 1
      kind = 0
      if (!open)
        for (let j = 0; j < upper.length - 1; j++) {
          const r0 = upper[j],
            r1 = upper[j + 1]
          b.rod(j % 2 ? navy2 : navy1, r0 * x, dome(r0), r0 * z, r1 * x, dome(r1), r1 * z, 7 - j * 0.5, false, 'taper')
          if (j === 2 || j === 5) b.part('orb', gold, r0 * x, dome(r0), r0 * z, 3.4, 3.4, 3.4, 0, 0, 0, true)
        }
      if (!open)
        for (let j = 0; j < lower.length - 1; j++) {
          const r0 = lower[j],
            r1 = lower[j + 1]
          b.rod(navy1, r0 * x, dome(r0, true), r0 * z, r1 * x, dome(r1, true), r1 * z, 6 - j * 0.5, false, 'taper')
        }
      // Plates between this rib and the next.
      if (i >= RIBS - 1) continue
      const mid = a + PI / RIBS
      for (let j = 0; j < upper.length - 2; j++) {
        if (hash(i, j + 70) < 0.22) continue
        const r0 = upper[j],
          r1 = upper[j + 1],
          r = (r0 + r1) / 2,
          y = (dome(r0) + dome(r1)) / 2
        kind = 1
        b.part(
          'box',
          [navy0, navy1, navy0, navy2][(i + j) % 4],
          -r * sin(mid),
          y,
          r * cos(mid),
          2 * r * sin(PI / RIBS) * 0.97,
          2.2,
          hypot(r0 - r1, dome(r1) - dome(r0)) * 1.02,
          mid + PI,
          0,
          -atan2(dome(r1) - dome(r0), r0 - r1),
        )
      }
      for (let j = 0; j < lower.length - 2; j++) {
        if (hash(i, j + 90) < 0.15) continue
        const r0 = lower[j],
          r1 = lower[j + 1],
          r = (r0 + r1) / 2,
          y = (dome(r0, true) + dome(r1, true)) / 2
        kind = 1
        b.part(
          'box',
          [navy1, navy0][(i + j) % 2],
          -r * sin(mid),
          y,
          r * cos(mid),
          2 * r * sin(PI / RIBS) * 0.97,
          2.2,
          hypot(r0 - r1, dome(r1, true) - dome(r0, true)) * 1.02,
          mid + PI,
          0,
          atan2(dome(r1, true) - dome(r0, true), r0 - r1),
        )
      }
    }
    kind = 0
    b.part('ring', navy2, 0, 4, 0, 262, 262, 16, 0, 0, PI / 2)
    b.part('orb', navy0, 0, 60, 0, 40, 14, 40)
    // Masts on the crown, and the lens hanging under the heart.
    for (let i = 0; i < 5; i++) {
      const a = (i * TAU) / 5 + 0.3,
        r = 20 + 8 * (i % 2)
      b.rod(
        navy2,
        r * sin(a),
        58,
        r * cos(a),
        r * 1.3 * sin(a),
        120 + 30 * hash(i, 1),
        r * 1.3 * cos(a),
        3,
        false,
        'taper',
      )
      b.part('orb', goldHot, r * 1.3 * sin(a), 121 + 30 * hash(i, 1), r * 1.3 * cos(a), 2.4, 2.4, 2.4, 0, 0, 0, true)
    }
    b.part('dome', navy0, 0, -40, 0, 70, 16, 70, 0, PI)
    b.part('cone', navy1, 0, -66, 0, 22, 44, 22, 0, PI)
    b.part('dome', navy2, 0, -52, 0, 46, 9, 46, 0, PI)
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8
      b.rod(navy1, 30 * sin(a), -44, 30 * cos(a), 34 * sin(a), -92 - 20 * hash(i, 5), 34 * cos(a), 2.2, false, 'taper')
    }
    // The heart itself, seen through the ribs.
    kind = 3
    b.part('orb', goldHot, 0, 8, 0, 16, 16, 16, 0, 0, 0, true)
    // Pods and lamps scattered through the ribcage, as in the chamber.
    for (let i = 0; i < 30; i++) {
      const a = hash(i, 12) * TAU,
        r = 40 + 60 * hash(i, 11)
      b.part('hex', i % 6 ? gold : azure, r * sin(a), -6 + 30 * hash(i, 13), r * cos(a), 5.5, 8.5, 5.5, a, 0, 0, true)
    }
  }

  // The order of the fire: the heart, round the ribcage, then down the spine to the mouth; the
  // back breaking behind the heart; then everything at once.
  private plan() {
    const B = this.bursts
    B.push({ t: 2.42, p: new V(0, 8, 0), r: 120, big: true })
    for (let i = 0; i < 5; i++) {
      const a = 0.6 + i * 1.25
      B.push({
        t: 2.7 + 0.16 * i,
        p: new V(-90 * sin(a), 20 + 30 * hash(i, 2), 90 * cos(a)),
        r: 46 + 20 * hash(i, 3),
        big: false,
      })
    }
    for (let i = 0; i < 11; i++) {
      const z = 128 + 24 * i
      B.push({
        t: 3.25 + 0.2 * i + 0.06 * hash(i, 5),
        p: new V((i % 2 ? 1 : -1) * (14 + 16 * hash(i, 6)), i % 3 === 2 ? -30 : 34, z),
        r: 34 + 22 * hash(i, 7),
        big: false,
      })
    }
    B.push({ t: 4.76, p: new V(0, -4, 116), r: 115, big: true })
    B.push({ t: 5.55, p: new V(0, 6, 368), r: 80, big: true })
    B.push({ t: 6.05, p: new V(40, 30, -30), r: 90, big: false })
    B.push({ t: 6.3, p: new V(-30, -10, 40), r: 110, big: true })
    B.sort((a, b) => a.t - b.t)
    const n = this.n
    for (let i = 0; i < n; i++) {
      this.when.push(Infinity)
      this.dark.push(Infinity)
      this.dir.push(0, 1, 0)
      this.speed.push(0)
      this.cache.push(null)
    }
    // Each burst puts out the lights round it and tears a few of the nearest plates away.
    for (const [k, b] of B.entries()) {
      const near: [number, number][] = []
      for (let i = 0; i < n; i++) {
        const d = hypot(this.pos[i * 3] - b.p.x, this.pos[i * 3 + 1] - b.p.y, this.pos[i * 3 + 2] - b.p.z)
        if (d < b.r * 1.5) this.dark[i] = min(this.dark[i], b.t + 0.05 + 0.2 * hash(i, 3))
        if (this.kind[i] === 1 && d < b.r * 0.9 && this.when[i] === Infinity) near.push([d + 30 * hash(i, k), i])
      }
      near.sort((a, c) => a[0] - c[0])
      for (const [d, i] of near.slice(0, b.big ? 7 : 3)) {
        this.when[i] = b.t + 0.04 + 0.3 * hash(i, 5)
        const l = d || 1
        this.dir[i * 3] = (this.pos[i * 3] - b.p.x) / l
        this.dir[i * 3 + 1] = (this.pos[i * 3 + 1] - b.p.y) / l + 0.2
        this.dir[i * 3 + 2] = (this.pos[i * 3 + 2] - b.p.z) / l
        this.speed[i] = 6 + 12 * hash(i, 6) + (b.big ? 8 : 0)
        if (hash(i, 9) < 0.7) this.torches.push(i)
      }
    }
    // At the end the hull goes down in sections: the ribcage in wedges above and below its rim,
    // the nave in lengths, each side on its own, and the mouth whole.
    const ids: number[] = []
    for (let i = 0; i < n; i++) {
      const x = this.pos[i * 3],
        y = this.pos[i * 3 + 1],
        z = this.pos[i * 3 + 2]
      let c: number
      if (z < 112) {
        const a = (atan2(-x, z) + TAU) % TAU
        c = Math.floor(a / (TAU / 7)) * 2 + (y > 6 ? 0 : 1)
        if (hypot(x, y - 8, z) < 34) c = -1
      } else if (z < 330) c = 14 + Math.min(4, Math.floor((z - 112) / 45)) * 2 + (x > 0 ? 1 : 0)
      else c = 24
      ids.push(c)
      this.chunk.push(c)
      this.shed.push(this.kind[i] === 1 && hash(i, 31) < 0.1)
    }
    for (let c = 0; c < 25; c++) {
      const members = ids.map((k, i) => (k === c ? i : -1)).filter((i) => i >= 0)
      const mid = new V()
      for (const i of members) mid.add(va.fromArray(this.pos, i * 3).applyMatrix4(this.hushed[this.group[i]]))
      mid.multiplyScalar(1 / max(1, members.length))
      let r = 10
      for (const i of members)
        r = max(
          r,
          va
            .fromArray(this.pos, i * 3)
            .applyMatrix4(this.hushed[this.group[i]])
            .distanceTo(mid),
        )
      const out = mid.clone().sub(this.heart),
        d = out.length() || 1
      out.multiplyScalar(1 / d)
      out.y = out.y * 0.5 + 0.1
      const v = out.multiplyScalar(16 + 26 * hash(c, 3)).add(new V(0, 4 + 8 * hash(c, 4), 0))
      const fall = 52,
        y = mid.y - r * 0.3
      const fires = members
        .filter((i) => this.kind[i] !== 2)
        .sort((a, b) => hash(a, 41) - hash(b, 41))
        .slice(0, 3)
      this.sections.push({
        c: mid,
        v,
        axis: new V(hash(c, 5) - 0.5, (hash(c, 6) - 0.5) * 0.4, hash(c, 7) - 0.5).normalize(),
        spin: 0.08 + 0.22 * hash(c, 8),
        r: r * 0.6,
        fires,
        hit: (v.y + Math.sqrt(v.y * v.y + 2 * fall * max(0, y))) / fall,
      })
    }
  }
  // A section's place after the blast: `out` takes the matrix that carries a piece from where it was then.
  private section(out: T.Matrix4, s: Section, a: number) {
    out.makeRotationAxis(s.axis, s.spin * a)
    m5.makeTranslation(-s.c.x, -s.c.y, -s.c.z)
    out.multiply(m5)
    out.setPosition(
      out.elements[12] + s.c.x + s.v.x * a,
      out.elements[13] + s.c.y + s.v.y * a - 26 * a * a,
      out.elements[14] + s.c.z + s.v.z * a,
    )
    return out
  }
  private point(out: V, s: Section, i: number, a: number) {
    out.fromArray(this.pos, i * 3).applyMatrix4(this.hushed[this.group[i]])
    return out.applyMatrix4(this.section(m5.clone(), s, a))
  }

  // Where piece i flies from once loose, and how.
  private loose(i: number) {
    let c = this.cache[i]
    if (c) return c
    const alone = this.when[i] < HUSH,
      when = alone ? this.when[i] : HUSH
    this.frame(when, this.spare)
    const g = this.spare[this.group[i]]
    const p = new V().fromArray(this.pos, i * 3).applyMatrix4(g)
    const q = new T.Quaternion().fromArray(this.rot, i * 4)
    qa.setFromRotationMatrix(g)
    q.premultiply(qa)
    let v: V
    if (!alone) {
      v = p.clone().sub(this.heart)
      const d = v.length() || 1
      v.multiplyScalar(1 / d)
      v.y = v.y * 0.6 + 0.25 + 0.3 * hash(i, 7)
      v.multiplyScalar(40 + 70 * hash(i, 8))
    } else {
      v = new V()
        .fromArray(this.dir, i * 3)
        .normalize()
        .transformDirection(g)
        .multiplyScalar(this.speed[i])
      v.y += 3
    }
    const fall = alone ? 16 : 44,
      y = p.y + 3
    const hit = (v.y + Math.sqrt(v.y * v.y + 2 * fall * max(0, y))) / fall
    c = { p, q, v, hit, fall }
    this.cache[i] = c
    return c
  }

  // The fire's light at film time f: a list of lamps, brightest first.
  private fire(f: number) {
    const L = this.lights
    L.length = 0
    if (f < HUSH) {
      // Before the first burst the heart shows through the ribs, pulsing faster.
      const pre = 1 - smooth(2.42, 2.6, f)
      if (pre > 0)
        L.push({
          p: this.place(new V(), this.core, 0, f),
          c: goldHot,
          power: pre * (1.1 + 0.5 * sin(f * 40)),
          reach: 520,
        })
    }
    for (const b of this.bursts) {
      const age = f - b.t
      if (age < 0 || age > 3 || (f >= HUSH && b.t < HUSH)) continue
      const k = Math.exp(-age * 2.4) * (b.r / 90) * (age < 0.08 ? age / 0.08 : 1)
      if (k < 0.02) continue
      const g = b.p.z < 112 ? 0 : b.p.z < 252 ? 1 : 2
      L.push({
        p: this.place(new V(), b.p, g, min(f, b.t + 0.5)),
        c: age < 0.15 ? white : orange,
        power: k * 2.2,
        reach: 600 + 8 * b.r,
      })
    }
    if (f >= HUSH) {
      const age = f - HUSH
      L.push({
        p: this.heart.clone(),
        c: age < 0.5 ? white : blend(goldHot, ember, smooth(0.5, 3, age)),
        power: 6 * Math.exp(-age * 1.4) + 0.35 * (1 - smooth(2, 6, age)),
        reach: 2600,
      })
    }
    L.sort((a, b) => b.power * b.reach - a.power * a.reach)
    return L
  }
  // How much fire light falls on a point, as a colour in `out`.
  litAt(out: T.Color, p: V) {
    out.setRGB(0, 0, 0)
    for (const l of this.lights) {
      const d = l.p.distanceTo(p),
        k = l.power / (1 + (d / (l.reach * 0.35)) ** 2)
      rgb(l.c, col)
      out.r += col.r * k
      out.g += col.g * k
      out.b += col.b * k
    }
    return out
  }

  // Everything at film time f: the pieces into `draw`, light and smoke into the sprites.
  render(f: number, draw: Draw, glow: Sprites, smoke: Sprites, fog: (p: V) => number, t: number) {
    this.fire(f)
    this.frame(f)
    const m = m4,
      n = this.n,
      after = max(0, f - HUSH),
      moves = this.sections.map((s) => (after > s.hit + 1.5 ? null : this.section(new T.Matrix4(), s, after)))
    for (let i = 0; i < n; i++) {
      let c = this.tint[i],
        lit = this.kind[i] === 2 || this.kind[i] === 3
      if (this.kind[i] === 3) {
        // The heart: white, swelling, gone at the first burst.
        if (f > 2.5) continue
        const s = 1 + 0.4 * smooth(2.18, 2.45, f) + 0.12 * sin(f * 50)
        va.fromArray(this.pos, i * 3).applyMatrix4(this.groups[0])
        vs.fromArray(this.scale, i * 3).multiplyScalar(s)
        draw('orb', m.compose(va, qa.identity(), vs), white, true)
        continue
      }
      if (lit && f > this.dark[i]) {
        const out = f - this.dark[i]
        if (out < 0.4) c = sin(t * 47 + i) > 0 ? ember : red
        else {
          c = navy1
          lit = false
        }
      }
      const alone = this.when[i] <= f || (f >= HUSH && this.shed[i])
      if (!alone) {
        va.fromArray(this.pos, i * 3)
        qa.fromArray(this.rot, i * 4)
        vs.fromArray(this.scale, i * 3)
        m.compose(va, qa, vs)
        if (f < HUSH) m.premultiply(this.groups[this.group[i]])
        else {
          const k = this.chunk[i],
            move = k >= 0 ? moves[k] : null
          if (!move) continue
          m.premultiply(this.hushed[this.group[i]]).premultiply(move)
          c = blend(c, soot, smooth(0, 2, after) * 0.5)
        }
        draw(this.form[i], m, c, lit)
        continue
      }
      const l = this.loose(i),
        age = f - (this.when[i] < HUSH ? this.when[i] : HUSH)
      if (age > l.hit + 0.2) continue
      va.copy(l.p).addScaledVector(l.v, age)
      va.y -= 0.5 * l.fall * age * age
      qb.setFromAxisAngle(
        vb.set(hash(i, 21) - 0.5, hash(i, 22) - 0.5, hash(i, 23) - 0.5).normalize(),
        (0.25 + 0.9 * hash(i, 24)) * age,
      )
      qa.copy(l.q).premultiply(qb)
      vs.fromArray(this.scale, i * 3)
      // Scorched as it goes.
      c = blend(lit ? navy1 : c, soot, smooth(0, 1.5, age) * 0.6)
      draw(this.form[i], m.compose(va, qa, vs), c, false)
    }
    this.fires(f, glow, smoke, fog, t)
    if (f >= HUSH) this.wreck(f, glow, smoke, fog, t)
  }

  // Bursts, the fires they leave, the smoke, and the plates that peel away burning.
  private fires(f: number, glow: Sprites, smoke: Sprites, fog: (p: V) => number, t: number) {
    const p = va
    // Before the first burst: the heart's light seen through the ribs.
    if (f < 2.6) {
      this.place(p, this.core, 0, f)
      const k = 1 - smooth(2.42, 2.6, f),
        pulse = 0.75 + 0.25 * sin(f * (18 + 30 * smooth(2.18, 2.42, f)))
      const clear = 1 - fog(p) * 0.6
      glow.put(p.x, p.y, p.z, 220, 220, goldHot, 0.8 * k * pulse * clear, 2)
      glow.put(p.x, p.y, p.z, 700, 700, gold, 0.16 * k * clear, 0)
    }
    for (const [n, b] of this.bursts.entries()) {
      const age = f - b.t
      if (age < 0) continue
      const g = b.p.z < 112 ? 0 : b.p.z < 252 ? 1 : 2
      // Where it went off, carried with the ship until the end.
      this.place(p, b.p, g, f < HUSH ? f : HUSH)
      const clear = 1 - fog(p) * 0.65
      const R = b.r
      if (f < HUSH) {
        if (age < 0.1) glow.put(p.x, p.y, p.z, R * 2.6, R * 2.2, white, clear * (1 - age / 0.1), 2, n)
        const ball = smooth(0, 0.35, age),
          cool = smooth(0.05, 1.2, age)
        if (age < 1.3)
          for (let k = 0; k < 3; k++) {
            const s = R * (0.45 + 0.6 * ball) * (0.7 + 0.5 * hash(n, k + 40)),
              ox = (hash(n, k + 41) - 0.5) * R * 0.7 * ball,
              oy = (hash(n, k + 42) - 0.4) * R * 0.5 * ball
            glow.put(
              p.x + ox,
              p.y + oy,
              p.z,
              s,
              s * 0.9,
              blend(goldHot, orange, cool + 0.2 * k),
              clear * (1 - cool) * 0.9,
              2,
            )
          }
        if (age < 1) glow.put(p.x, p.y, p.z, R * 3, R * 3, orange, clear * 0.22 * (1 - age), 0)
        // The fire it leaves on the hull, flickering, until the end.
        if (age > 0.25)
          for (let k = 0; k < 2; k++) {
            const flick = 0.6 + 0.4 * sin(t * (9 + 3 * k) + n * 3 + k),
              x = p.x + (hash(n, k + 1) - 0.5) * R * 0.5,
              y = p.y + (hash(n, k + 2) - 0.3) * R * 0.3,
              z = p.z + (hash(n, k + 3) - 0.5) * R * 0.5
            glow.put(x, y, z, R * 0.35, R * 0.5, k ? orange : blend(orange, goldHot, 0.5), clear * 0.85 * flick, 2)
          }
      }
      // Its smoke: puffs that climb, swell and drift downwind for as long as we watch.
      this.place(vb, b.p, g, b.t + 0.2)
      for (let k = 0; k < 3 && age > 0.1; k++) {
        const a = age - 0.1 - 0.25 * k
        if (a <= 0) continue
        const rise = 10 * a + 3 * a * a,
          x = vb.x + WIND.x * (6 * a + 2 * a * a) + (hash(n, k + 9) - 0.5) * R * 0.6,
          y = vb.y + rise + R * 0.2 * k,
          z = vb.z + WIND.z * (6 * a + 2 * a * a),
          s = R * (0.7 + 0.4 * k) * (0.5 + 0.5 * smooth(0, 1, a) + 0.15 * a)
        vs.set(x, y, z)
        const heat = (1 - smooth(0, 1.4, a)) * (f < HUSH + 0.3 ? 1 : 0.3)
        smoke.put(
          x,
          y,
          z,
          s,
          s * 0.9,
          blend(soot, 0x2c3142, fog(vs)),
          0.7 * (1 - 0.4 * smooth(4, 9, a)),
          n * 3 + k + 0.37,
          a * 0.1,
          orange,
          heat * 0.7,
        )
      }
    }
    // Plates torn away: a tail of fire and smoke behind each, and a splash where it meets the sea.
    for (const i of this.torches) {
      if (f < this.when[i]) continue
      const l = this.loose(i)
      this.trail(
        f - this.when[i],
        l,
        i,
        max(this.scale[i * 3], this.scale[i * 3 + 1], this.scale[i * 3 + 2]),
        glow,
        smoke,
        fog,
      )
    }
  }
  private trail(
    age: number,
    l: { p: V; v: V; hit: number; fall: number },
    i: number,
    size: number,
    glow: Sprites,
    smoke: Sprites,
    fog: (p: V) => number,
  ) {
    const p = va
    const at = (out: V, a: number) => {
      out.copy(l.p).addScaledVector(l.v, a)
      out.y -= 0.5 * l.fall * a * a
      return out
    }
    if (age < l.hit) {
      const clear = 1 - fog(at(p, age)) * 0.6,
        heat = 1 - 0.5 * smooth(1, 5, age)
      for (let j = 0; j < 4; j++) {
        const a = age - j * 0.07
        if (a < 0) break
        at(p, a)
        const s = size * (0.9 - 0.15 * j)
        glow.put(p.x, p.y, p.z, s, s, j < 1 ? goldHot : j < 3 ? orange : red, clear * heat * (0.9 - 0.18 * j), 2)
      }
      for (let j = 1; j < 9; j++) {
        const a = age - j * 0.16
        if (a < 0) break
        at(p, a)
        p.x += WIND.x * j * 3
        p.z += WIND.z * j * 3
        p.y += j * 2.5
        const s = size * (0.5 + 0.3 * j)
        smoke.put(
          p.x,
          p.y,
          p.z,
          s,
          s,
          blend(0x1e1d25, 0x343848, fog(p)),
          0.6 * (1 - j / 9),
          i + j * 0.13,
          j,
          orange,
          j < 3 ? 0.5 : 0,
        )
      }
    } else this.splash(age - l.hit, at(p, l.hit), size, i, glow, smoke, fog)
  }
  // Where something burning meets the sea: a flash on the water, a column of spray, a ring, then
  // a column of steam and smoke leaning downwind for as long as we watch.
  private splash(a: number, at: V, size: number, i: number, glow: Sprites, smoke: Sprites, fog: (p: V) => number) {
    const x = at.x,
      z = at.z
    vs.set(x, 0, z)
    const clear = 1 - fog(vs) * 0.6
    if (a < 0.5) glow.put(x, size * 0.3, z, size * 4, size * 2, blend(goldHot, orange, a * 2), clear * (1 - a * 2), 2)
    if (a < 2.4) {
      const up = 1 - (1 - smooth(0, 0.7, a)) ** 2,
        down = smooth(0.9, 2.4, a)
      for (let j = 0; j < 4; j++) {
        const h = size * (2.4 + j * 0.9) * up * (1 - 0.6 * down),
          s = size * (1 + 0.45 * j) * (0.7 + 0.6 * smooth(0, 1.5, a))
        smoke.put(
          x + (hash(i, j) - 0.5) * size,
          h * (0.4 + 0.25 * j),
          z,
          s,
          s * 1.3,
          0xb6bfca,
          0.6 * (1 - smooth(0.7, 2.4, a)),
          i * 7 + j,
          0,
        )
      }
      glow.put(
        x,
        1,
        z,
        size * 6 * smooth(0, 1.4, a) + size,
        size * 1.2 * smooth(0, 1.4, a) + 2,
        goldHot,
        clear * 0.4 * (1 - a / 2.4),
        1.3,
      )
    }
    for (let j = 0; j < 7 && size > 10; j++) {
      const h = j * size * 1.4,
        lean = h * 0.6
      if (h > a * 50 + size) break
      const s = size * (1.1 + 0.5 * j)
      vs.set(x + WIND.x * lean, h + size * 0.5, z + WIND.z * lean)
      smoke.put(
        vs.x,
        vs.y,
        vs.z,
        s,
        s,
        blend(0x3b3f4c, 0x6a6f7e, fog(vs)),
        0.5 * smooth(0.3, 1.4, a) * (1 - j / 9),
        i * 3 + j,
        0,
      )
    }
  }
  // After the blast: the shed pieces and the great sections coming down, each burning and trailing
  // smoke, and the sea taking them.
  private wreck(f: number, glow: Sprites, smoke: Sprites, fog: (p: V) => number, t: number) {
    const a = f - HUSH,
      p = vb
    let n = 0
    for (let i = 0; i < this.n && n < 40; i++) {
      if (!this.shed[i] || this.when[i] < HUSH || hash(i, 51) > 0.4) continue
      if (this.chunk[i] < 0) continue
      n++
      this.trail(
        a,
        this.loose(i),
        i,
        max(this.scale[i * 3], this.scale[i * 3 + 1], this.scale[i * 3 + 2]) * 0.8,
        glow,
        smoke,
        fog,
      )
    }
    for (const [k, s] of this.sections.entries()) {
      if (a < s.hit) {
        for (const [j, i] of s.fires.entries()) {
          this.point(p, s, i, a)
          const clear = 1 - fog(p) * 0.6,
            flick = 0.75 + 0.25 * sin(t * (7 + j) + k)
          glow.put(
            p.x,
            p.y,
            p.z,
            s.r * 0.5,
            s.r * 0.6,
            j ? orange : blend(orange, goldHot, 0.5),
            clear * flick * 0.9,
            2,
          )
          glow.put(p.x, p.y, p.z, s.r * 1.6, s.r * 1.6, orange, clear * 0.15, 0)
          for (let q = 1; q < 7; q++) {
            const back = a - q * 0.2
            if (back < 0) break
            this.point(p, s, i, back)
            p.x += WIND.x * q * 4
            p.z += WIND.z * q * 4
            p.y += q * 4
            const size = s.r * (0.3 + 0.18 * q)
            smoke.put(
              p.x,
              p.y,
              p.z,
              size,
              size,
              blend(0x1e1d25, 0x343848, fog(p)),
              0.65 * (1 - q / 7),
              k * 9 + j + q * 0.1,
              q,
              orange,
              q < 2 ? 0.45 : 0,
            )
          }
        }
      } else {
        p.copy(s.c).addScaledVector(s.v, s.hit)
        this.splash(a - s.hit, p, s.r * 0.5, k + 500, glow, smoke, fog)
      }
    }
  }

  // The last blast, from the heart: the flash, the ball cooling to smoke, a ring of light out through
  // the cloud.
  blast(f: number, glow: Sprites, smoke: Sprites, fog: (p: V) => number, eye: V) {
    if (f < HUSH - 0.4) return
    const h = this.heart,
      clear = 1 - fog(h) * 0.5
    if (f < HUSH) {
      const k = smooth(HUSH - 0.4, HUSH, f)
      glow.put(h.x, h.y, h.z, 900 * k + 100, 900 * k + 100, goldHot, k * clear, 2)
      return
    }
    const a = f - HUSH
    glow.put(h.x, h.y, h.z, 3200, 3200, white, clear * (1 - smooth(0, 1.2, a)), 2)
    const R = 260 * (1 - Math.exp(-a * 1.1)),
      cool = smooth(0.2, 3, a)
    glow.put(h.x, h.y, h.z, R * 2.4, R * 2.2, blend(goldHot, ember, cool), clear * (1 - cool) * 0.8, 2)
    for (let i = 0; i < 24; i++) {
      const u = hash(i, 51) * TAU,
        w = hash(i, 52) * 1.6 - 0.5,
        r = R * (0.35 + 0.55 * hash(i, 53)),
        s = R * (0.55 + 0.35 * hash(i, 54)) + 40,
        x = h.x + r * cos(u) * cos(w) + WIND.x * a * 14,
        y = h.y + r * sin(w) * 0.8 + a * a * 6,
        z = h.z + r * sin(u) * cos(w) + WIND.z * a * 14
      vs.set(x, y, z)
      const heat = 1 - smooth(0.3 + 0.6 * hash(i, 55), 2.6 + hash(i, 56), a)
      smoke.put(
        x,
        y,
        z,
        s,
        s * 0.85,
        blend(0x1c1a22, 0x3a3d4c, fog(vs) * 0.8 + 0.1),
        0.9 * smooth(0.05, 0.4, a),
        i + 0.71,
        a * 0.05,
        blend(goldHot, ember, 1 - heat),
        heat * 0.9,
      )
    }
    // The ring through the cloud: flat, fast, fading as it widens.
    const ring = 120 + 820 * a,
      fade = 1 - smooth(0.2, 2.4, a),
      tilt = clamp(Math.abs(h.y - eye.y) / h.distanceTo(eye), 0.06, 1)
    glow.put(h.x, h.y, h.z, ring * 2, ring * 2 * tilt, 0xffe7c2, clear * fade * 0.8, 1.2)
    glow.put(h.x, h.y + 30, h.z, ring * 1.4, ring * 1.4 * tilt, 0xfff3dd, clear * fade * 0.4, 1.6)
  }

  // Long after: what is left burns low on the water, and its smoke stands in leaning columns.
  remains(f: number, glow: Sprites, smoke: Sprites, fog: (p: V) => number, t: number) {
    for (const [k, s] of this.sections.entries()) {
      if (s.r < 30 || k % 3 === 1) continue
      const p = vb.copy(s.c).addScaledVector(s.v, s.hit)
      p.y = 0
      const clear = 1 - fog(p) * 0.5
      glow.put(p.x, 3, p.z, s.r * 0.7, s.r * 0.25, orange, clear * (0.6 + 0.3 * sin(t * 5 + k)), 2)
      for (let j = 0; j < 24; j++) {
        const u = (f * 0.05 + j / 24 + hash(k, j) * 0.03) % 1,
          h = u * 520,
          lean = h * (0.5 + 0.5 * u)
        vs.set(p.x + WIND.x * lean, h + 20, p.z + WIND.z * lean)
        const size = 70 + 220 * u
        smoke.put(
          vs.x,
          vs.y,
          vs.z,
          size * 1.3,
          size * 0.8,
          blend(0x4a4e5c, 0x9a98a4, 0.3 + 0.5 * u),
          0.4 * smooth(0, 0.08, u) * (1 - u),
          k * 13 + j,
          u,
        )
      }
    }
  }

  // Rings that run out from the big bursts; the cloud gives way to them.
  shock(f: number, out: { p: V; r: number; k: number }[]) {
    out.length = 0
    for (const b of this.bursts)
      if (b.big && f > b.t) {
        const g = b.p.z < 112 ? 0 : b.p.z < 252 ? 1 : 2
        out.push({ p: this.place(new V(), b.p, g, b.t), r: (f - b.t) * 420, k: 0.35 })
      }
    if (f > HUSH) out.push({ p: this.heart.clone(), r: (f - HUSH) * 820 + 120, k: 1 })
    return out
  }
}
