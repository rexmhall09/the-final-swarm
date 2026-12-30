import { Vector4 } from 'three'
import type { Run } from '../game/session'
import { roofed } from './cave'
import type { Landscape } from '../ui/map'
import { V, clamp, hash, max, mix, smooth } from '../game/math'

// A vertical cast from the sky stops at the top of a roof, including the hold of a wreck or
// the slab over a passage. The cave's rock skin fits its opening more closely than the blocks.
export function sheltered(m: Landscape, x: number, y: number, z: number) {
  return roofed(m, x, y, z) || y < m.floorBelow(x, Infinity, z) || y < m.water(x, z)
}

// The step sound in scavenger.ts and the animation in hero.ts strike a foot every half stride.
// Stamp the actual ankle in world space once. The water keeps moving after the foot lifts.
export class Footfalls {
  readonly rings = [new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0)]
  private step = -1
  private airborne = false
  mark(g: Pick<Run, 'stride' | 'grounded' | 'climbing' | 'landing'>, feet: V[], t: number, fresh: boolean) {
    const step = Math.floor(g.stride / Math.PI)
    if (fresh) {
      for (const r of this.rings) r.w = 0
    } else if (g.grounded && !g.climbing) {
      const landed = this.airborne && g.landing > 0
      for (let i = 0; i < 2; i++)
        if (landed || (step > this.step && i === step % 2))
          this.rings[i].set(feet[i].x, feet[i].z, t, landed ? 0.6 + g.landing : 1)
    }
    this.step = step
    this.airborne = !g.grounded && !g.climbing
  }
}

// The sky over each place outdoors changes as the scavenger goes along it, so no two stretches look alike: the village
// wakes in a pale dawn, the moor opens out under a break in the clouds and closes in to a storm over the bog, and the
// island clears from sea fog to a gold evening round the mast. Colours only: it changes nothing that can be fought.

/** One moment of weather: the haze, the top of the sky, the shade, the sun (and how strong), how thick the haze is, and
 * how hard it rains and storms, 0 to 1. */
export interface Weather {
  air: number[]
  high: number[]
  fill: number[]
  key: number[]
  power: number
  density: number
  rain: number
  storm: number
}
type Key = [
  at: number,
  air: number,
  high: number,
  fill: number,
  key: number,
  power: number,
  density: number,
  rain: number,
  storm: number,
]

const skies: Key[][] = [
  [
    [0, 0xe9ba92, 0x4485ba, 0x849ab9, 0xffd195, 0.96, 0.0146, 0, 0],
    [0.45, 0xb4cdc8, 0x5796c6, 0x8892ba, 0xffd894, 0.84, 0.0155, 0, 0],
    [1, 0xa3bcc0, 0x567c9e, 0x8590b8, 0xffdba0, 0.72, 0.0175, 0.45, 0],
  ],
  [
    [0, 0x93b4b8, 0x3f6a8a, 0x7f8ab4, 0xffd596, 0.72, 0.019, 0.7, 0],
    [0.22, 0xb0d0cc, 0x4a94c6, 0x8a96bd, 0xffdf9a, 0.92, 0.0145, 0.12, 0],
    [0.42, 0xc6d2ae, 0x5498c4, 0x8a92b8, 0xffd98a, 0.98, 0.0135, 0, 0],
    [0.66, 0x8fa8ac, 0x3d5f7a, 0x7c87ae, 0xe9d8b0, 0.7, 0.018, 0.7, 0.2],
    [0.86, 0x6c828b, 0x233a4e, 0x7682a8, 0xcfdbe0, 0.62, 0.02, 1, 1],
  ],
  [
    [0, 0x9db4ba, 0x4a7088, 0x7f8ab2, 0xdfe0d0, 0.66, 0.021, 0.5, 0],
    [0.2, 0x8cbdc6, 0x4a7da0, 0x7688b2, 0xffdca0, 0.78, 0.0165, 0.3, 0],
    [0.45, 0xa9c8c4, 0x5a90b0, 0x7f8db8, 0xffdc98, 0.92, 0.0145, 0, 0],
    [0.7, 0xdcc092, 0x5a86b6, 0x837fae, 0xffc67e, 1, 0.014, 0, 0],
    [0.9, 0xe89c70, 0x4e569c, 0x7d74a6, 0xffa858, 1.06, 0.0145, 0, 0],
  ],
]
const parts = (hex: number) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]
const between = (a: number, b: number, t: number) => {
  const q = parts(b)
  return parts(a).map((v, i) => mix(v, q[i], t))
}
/** The weather a share `u` of the way along an outdoor area. */
export function weather(area: number, u: number): Weather | undefined {
  const keys = skies[area]
  if (!keys) return
  let i = 0
  while (i < keys.length - 2 && u > keys[i + 1][0]) i++
  const a = keys[i],
    b = keys[i + 1],
    t = smooth(0, 1, clamp((u - a[0]) / (b[0] - a[0])))
  return {
    air: between(a[1], b[1], t),
    high: between(a[2], b[2], t),
    fill: between(a[3], b[3], t),
    key: between(a[4], b[4], t),
    power: mix(a[5], b[5], t),
    density: mix(a[6], b[6], t),
    rain: mix(a[7], b[7], t),
    storm: mix(a[8], b[8], t),
  }
}
const chest = new V(),
  upwind = new V()
/** How hard the air blows on someone standing at `p`: 1 is the light breeze of a fair day, near 3 the height of the
 * storm, and nothing at all in the sealed halls. A wall upwind takes half of it, a roof nearly half, and the two
 * together all but the draught. `motion` scales only what the weather adds to the breeze. */
export function breeze(m: Landscape, p: V, w?: Weather, motion = 1) {
  if (!w) return 0
  const blow = 1 + (0.7 * w.rain + 1.2 * w.storm) * motion
  chest.set(p.x, p.y + 1.2, p.z)
  if (roofed(m, chest.x, chest.y, chest.z)) return 0.12
  // From the south-west, as the grass leans (light.ts).
  const lee = m.trace(chest, upwind.set(chest.x - 5.6, chest.y, chest.z + 4.2)) < 1,
    roof = sheltered(m, chest.x, chest.y, chest.z)
  return roof ? (lee ? 0.12 : 0.55 * blow) : lee ? 0.5 * blow : blow
}
const GAP = 8.5
/** Lightning a long way off behind the cloud: how bright the sky is with it, now and then, never more than one soft
 * double beat in several seconds. */
export function lightning(t: number, storm: number) {
  if (storm < 0.3) return 0
  const n = Math.floor(t / GAP),
    at = t - n * GAP - 1.5 - 5 * hash(n, 5)
  if (at < 0 || at > 0.9) return 0
  const beat = (s: number, k: number) => max(0, 1 - (at - s) / k) * Number(at >= s)
  return storm * max(beat(0, 0.16) * 0.6, beat(0.24, 0.6))
}
