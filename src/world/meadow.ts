import type { Painter } from './crowns'
import { DRAIN, rigsOf } from '../game/blight'
import type { Landscape } from '../ui/map'
import { cos, hash, hypot, noise, sin, TAU } from '../game/math'
import { blend } from '../render/paint'

// What comes up when a harvester's land is freed: tufts and flowers that lie folded in the ground until the life has
// come back to where they stand. The shader raises them (light.ts): each corner carries how far over its root it stands.
const petals = [0xf4f1e2, 0xf6cf5a, 0xe58aa8, 0xf4f1e2, 0x9fa8e8]

export function meadow(m: Landscape, out: Painter, left: number, back: number, size: number) {
  for (const [n, r] of rigsOf(m.camps).entries()) {
    if (r.x < left - DRAIN || r.x > left + size + DRAIN || r.z < back - DRAIN || r.z > back + size + DRAIN) continue
    // Set out along a spiral, so none crowd, then drawn into drifts with bare turf between.
    for (let i = 6; i < 620; i++) {
      const a = i * 2.39996 + n,
        far = DRAIN * 0.93 * Math.sqrt(i / 620),
        x = r.x + cos(a) * far + (hash(i, n) - 0.5) * 0.9,
        z = r.z + sin(a) * far + (hash(n + 7, i) - 0.5) * 0.9
      if (x < left || x >= left + size || z < back || z >= back + size) continue
      if (noise(x * 0.21 + 3, z * 0.21) < 0.42 || m.worn(x, z) < 2.6) continue
      const y = m.ground(x, z)
      if (y < m.water(x, z) + 0.12 || hypot(m.ground(x + 0.6, z) - y, m.ground(x, z + 0.6) - y) > 0.45) continue
      if (m.props.some((p) => p.h > 0.3 && hypot(p.p.x - x, p.p.z - z) < Math.max(p.w, p.d) * 0.55 + 0.2)) continue
      const flower = i % 3 > 0,
        tall = (flower ? 0.34 : 0.5) + 0.26 * hash(i, 3)
      const corner = (px: number, up: number, pz: number, c: number) =>
        out.vertex(px, y + up - 0.02, pz, 0, 1, 0, c, 2, up * 0.6, up, 2)
      // Three or four blades to a tuft, leaning out from its foot.
      for (let j = 0; j < (flower ? 2 : 4); j++) {
        const b = a + j * 1.7,
          h = tall * (flower ? 0.7 : 0.75 + 0.25 * hash(j, i)),
          wx = 0.035 * cos(b + 1.57),
          wz = 0.035 * sin(b + 1.57)
        corner(x - wx, 0, z - wz, 0x3d6b34)
        corner(x + wx, 0, z + wz, 0x3d6b34)
        corner(x + cos(b) * 0.16, h, z + sin(b) * 0.16, 0xa9cf5c)
      }
      if (!flower) continue
      const lx = x + 0.05 * cos(a),
        lz = z + 0.05 * sin(a),
        c = petals[Math.floor(noise(x * 0.09 + 20, z * 0.09) * 9) % petals.length],
        w = 0.085 + 0.03 * hash(i, 9)
      corner(x - 0.012, 0, z, 0x3d6b34)
      corner(x + 0.012, 0, z, 0x3d6b34)
      corner(lx, tall, lz, 0x6d9a44)
      // Five petals round a gold eye, cupped a little.
      for (let j = 0; j < 5; j++) {
        const b = (j * TAU) / 5 + i,
          d = b + 0.62
        corner(lx, tall, lz, blend(c, 0xd99a2b, 0.75))
        corner(lx + cos(b) * w, tall + 0.035, lz + sin(b) * w, c)
        corner(lx + cos(d) * w, tall + 0.035, lz + sin(d) * w, c)
      }
    }
  }
}
