import { Area } from '../game/ids'
import * as T from 'three'
import { GRID, Landscape, type Prop, SEA } from '../ui/map'
import { Lighting } from '../render/light'
import { meadow } from './meadow'
import { paving } from './slate'
import { blend, rgb } from '../render/paint'
import { abs, cos, floor, hypot, max, min, noise, round, sin, smooth } from '../game/math'
import { crown } from './crowns'
import { boulders } from './boulders'
import { quarry, tor } from './cave'
import { type Blade, paintBlade, readGrass } from './grass'
import { crag } from './crags'
import { bluff, type Corner, strata } from './bluffs'
import { bank, tarn } from './tarn'
import { Ribbons, shoreline, waterline, wades, wading } from './shore'
import { trodden } from './underfoot'
import { sheltered } from './weather'

const chunk = 32
const grass = [0x6c9a48, 0x7f9638, 0x4ea552]
const moss = [0x3d6a4c, 0x3e5f3a, 0x2f7052]

// Vertices carry their own normals. The ground's are taken from the height field so
// neighbouring tiles meet without a seam, and blades borrow the ground's so a
// meadow is lit as one soft surface, not as thousands of facets.
export class Mesh {
  pos: number[] = []
  tint: number[] = []
  normal: number[] = []
  flutter: number[] = []
  mark: number[] = []
  shore: number[] = []
  private color = new T.Color()
  // Only the terrain needs a third component. WebGL fills the missing z with zero on other meshes.
  constructor(private readonly terrain = false) {}
  vertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    c: number,
    mark: number,
    wind = 0,
    above = 99,
    sea = 0,
    shelter = 0,
  ) {
    this.pos.push(x, y, z)
    this.shore.push(above, sea)
    if (this.terrain) this.shore.push(shelter)
    this.normal.push(nx, ny, nz)
    rgb(c, this.color)
    this.tint.push(this.color.r, this.color.g, this.color.b)
    this.flutter.push(wind)
    this.mark.push(mark)
  }
  finish(light: Lighting, shadow: boolean) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.tint, 3))
    g.setAttribute('flutter', new T.Float32BufferAttribute(this.flutter, 1))
    g.setAttribute('mark', new T.Float32BufferAttribute(this.mark, 1))
    g.setAttribute('shore', new T.Float32BufferAttribute(this.shore, this.terrain ? 3 : 2))
    const m = new T.Mesh(g, light.field)
    m.frustumCulled = false
    if (shadow) m.layers.enable(1)
    return m
  }
}

interface Soil {
  color: number
  path: number
  /** How bare the rock is: 1 where the hill is far too steep for turf, 0 on turf and beside the road. */
  bare: number
}
function nearby(m: Landscape, left: number, back: number) {
  return m.props.filter((r) => abs(r.p.x - left - 16) < 26 && abs(r.p.z - back - 16) < 26 && r.h > 0.5)
}
function soil(m: Landscape, x: number, z: number, y: number, slope: number, props: Prop[]): Soil {
  const area = m.area,
    r = m.route(x, z)
  const local = noise(x * 0.12, z * 0.12),
    broad = noise(x * 0.047, z * 0.047)
  const wet = m.water(x, z),
    scar = m.drained(x, z)
  let color = blend(moss[area], grass[area], broad * 0.65 + local * 0.47)
  if (area === Area.Moor) color = blend(color, 0xa08a41, smooth(0.39, 0.82, broad) * 0.7)
  if (wet > SEA) color = blend(color, 0x4d382f, smooth(0.06, -0.12, y - wet) * 0.86)
  color = blend(color, 0x57565c, scar * (0.64 + 0.35 * local))
  let ao = 0
  for (const p of props) {
    const size = min(8, max(p.w, p.d) * 0.56 + 0.8)
    const d = (p.p.x - x) ** 2 + (p.p.z - z) ** 2
    if (d < size * size) ao = max(ao, 1 - d / (size * size))
    // Bare, trodden earth round a house, broken up by the grass coming back in patches, and dark where the eaves drip.
    if (p.kind === 'cottage' || p.kind === 'gutted' || p.kind === 'belfry') {
      const c = cos(p.yaw),
        s = sin(p.yaw),
        dx = x - p.p.x,
        dz = z - p.p.z
      const u = abs(dx * c - dz * s) - p.w / 2,
        v = abs(dx * s + dz * c) - p.d / 2,
        out = max(u, v)
      if (out > 0 && out < 3.2) {
        const worn = smooth(3.2, 0.2, out) * (0.45 + 0.55 * noise(x * 0.9 + 4, z * 0.9 - 2)) * smooth(0.25, 0.55, local)
        color = blend(color, blend(0x6a5a46, 0x4d382f, smooth(1.2, 0, out)), worn * 0.6)
      }
    }
  }
  color = blend(color, 0x17222d, ao * 0.4)
  // Heather and bracken lie in drifts across the moor and the island.
  if (area > Area.Village) {
    const bloom = noise(x * 0.031 + 50, z * 0.037 - 20),
      fern = noise(x * 0.043 - 9, z * 0.039 + 31)
    color = blend(color, 0x7a5a6a, smooth(0.5, 0.72, bloom) * 0.62 * (1 - smooth(0.4, 0.8, slope)))
    color = blend(color, 0x9a6a3a, smooth(0.62, 0.82, fern) * 0.42 * (1 - smooth(0.4, 0.8, slope)))
  }
  // The turf gives out raggedly along a lip, not in a line.
  const ragged = 0.5 + 0.75 * noise(x * 0.11 + 5, z * 0.11 + 3)
  return {
    color,
    path: trodden(m, x, z),
    bare: smooth(ragged, ragged + 0.36, slope) * smooth(r.width + 0.4, r.width + 3, r.dist),
  }
}

function ground(m: Landscape, light: Lighting, left: number, back: number) {
  const out = new Mesh(true),
    props = nearby(m, left, back),
    n = chunk / GRID + 1
  const ys: number[] = [],
    nx: number[] = [],
    ny: number[] = [],
    nz: number[] = [],
    cs: number[] = [],
    marks: number[] = [],
    wets: number[] = [],
    seas: number[] = [],
    roofs: number[] = [],
    bares: number[] = []
  for (let b = 0; b < n; b++)
    for (let a = 0; a < n; a++) {
      const x = left + a * GRID,
        z = back + b * GRID,
        y = m.sample(x, z)
      const dx = (m.sample(x + GRID, z) - m.sample(x - GRID, z)) / (2 * GRID),
        dz = (m.sample(x, z + GRID) - m.sample(x, z - GRID)) / (2 * GRID)
      const len = hypot(dx, 1, dz)
      const s = soil(m, x, z, y, hypot(dx, dz), props)
      ys.push(y)
      nx.push(-dx / len)
      ny.push(1 / len)
      nz.push(-dz / len)
      cs.push(s.color)
      marks.push(s.path)
      bares.push(s.bare)
      const [level, sea] = waterline(m, x, z)
      wets.push(y - level)
      seas.push(sea)
      roofs.push(Number(s.path > 0 && sheltered(m, x, y + 0.15, z)))
    }
  const put = (a: number, b: number) => {
    const k = b * n + a
    out.vertex(
      left + a * GRID,
      ys[k],
      back + b * GRID,
      nx[k],
      ny[k],
      nz[k],
      cs[k],
      marks[k],
      0,
      wets[k],
      seas[k],
      roofs[k],
    )
  }
  const corner = (a: number, b: number): Corner => {
    const k = b * n + a,
      x = left + a * GRID,
      z = back + b * GRID
    return { x, y: ys[k], z, bed: strata(x, ys[k], z), bare: bares[k], turf: cs[k], nx: nx[k], ny: ny[k], nz: nz[k] }
  }
  const face = (...three: [number, number][]) => {
    if (three.every(([a, b]) => !bares[b * n + a])) return three.forEach(([a, b]) => put(a, b))
    const [p, q, r] = three.map(([a, b]) => corner(a, b))
    bluff(p, q, r, (x, y, z, nx, ny, nz, c, bare) => {
      const [level, sea] = waterline(m, x, z)
      out.vertex(x, y, z, nx, ny, nz, c, 4.6 + 0.8 * bare, 0, y - level, sea)
    })
  }
  for (let b = 0; b < n - 1; b++)
    for (let a = 0; a < n - 1; a++) {
      const k = b * n + a
      // Deep enough that even a trough between swells never shows it.
      if (max(ys[k], ys[k + 1], ys[k + n], ys[k + n + 1]) < SEA - 1.2) continue
      // The same diagonal as the collision surface.
      face([a, b], [a, b + 1], [a + 1, b])
      face([a, b + 1], [a + 1, b + 1], [a + 1, b])
    }
  const mesh = out.finish(light, true)
  bound(mesh, 0.5)
  return mesh
}
// Drawn only when some of it is in the picture.
function bound(mesh: T.Mesh, spare: number) {
  mesh.geometry.computeBoundingSphere()
  mesh.geometry.boundingSphere!.radius += spare
  mesh.frustumCulled = true
}

// What stands and grows on each tile, sorted out once for a place rather than looked through for every tile.
interface Lot {
  props: Prop[]
  blades: Blade[]
}
const lots = new WeakMap<Landscape, Map<number, Lot>>()
const plot = (x: number, z: number) => floor(x / chunk) * 10000 + floor(z / chunk)
function lot(m: Landscape, left: number, back: number): Lot {
  let all = lots.get(m)
  if (!all) {
    lots.set(m, (all = new Map()))
    const at = (x: number, z: number) => {
      const id = plot(x, z)
      let l = all!.get(id)
      if (!l) all!.set(id, (l = { props: [], blades: [] }))
      return l
    }
    for (const p of m.props) at(p.p.x, p.p.z).props.push(p)
    for (const b of readGrass(m.grass)) at(b.x, b.z).blades.push(b)
  }
  return all.get(plot(left, back)) ?? { props: [], blades: [] }
}

function growth(m: Landscape, light: Lighting, left: number, back: number, touch: boolean) {
  const leaf = new Mesh()
  const { props, blades } = lot(m, left, back)
  for (const p of props) if (p.kind === 'tree') crown(m, p, leaf, !touch)
  // Sea stacks stand in the tile that holds their centre, and so do the boulders of each outcrop.
  for (const p of props) {
    if (p.kind === 'skerry') crag(m, p, leaf)
    else if (p.kind === 'rock' || p.kind === 'slab') boulders(m, p, leaf, !touch)
    else if (p.kind === 'cave') tor(p, leaf, !touch)
  }
  const sward = new Mesh()
  paving(m, sward, left, back, chunk)
  for (const blade of blades) paintBlade(m, sward, blade, !touch)
  meadow(m, sward, left, back, chunk)
  // Only the village has no harvesters. Elsewhere flowers can be folded
  // underground by the field shader and must cast no shadow until they rise.
  const grass = sward.pos.length ? sward.finish(light, !touch && m.area === Area.Village) : undefined
  if (grass) bound(grass, 0.7)
  const crowns = leaf.pos.length ? leaf.finish(light, true) : undefined
  if (crowns) bound(crowns, 1)
  const wet = new Ribbons()
  shoreline(m, left, back, chunk / GRID, wet)
  for (const p of props) if (wades(p)) wading(p, wet)
  let foam: T.Mesh | undefined
  if (wet.pos.length) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(wet.pos, 3))
    g.setAttribute('foam', new T.Float32BufferAttribute(wet.foam, 3))
    g.computeBoundingSphere()
    g.boundingSphere!.radius += 4
    foam = new T.Mesh(g, light.foam)
    foam.renderOrder = 2
  }
  return { crowns, foam, grass }
}

interface Tile {
  ground?: T.Mesh
  grown?: boolean
  crowns?: T.Mesh
  foam?: T.Mesh
  grass?: T.Mesh
}
export class Field {
  private tiles = new Map<number, Tile>()
  // Tiles still to be laid, the nearest last.
  private due: { i: number; j: number; far: number; id: number }[] = []
  private sea: T.Mesh
  private group = new T.Group()
  private x = Infinity
  private z = Infinity
  constructor(
    scene: T.Scene,
    private light: Lighting,
    private touch = false,
  ) {
    scene.add(this.group)
    // Fine enough to carry the swell; it follows the scavenger in whole cells so the waves stay put.
    const cells = touch ? 72 : 120
    this.sea = new T.Mesh(new T.PlaneGeometry(360, 360, cells, cells), light.sea)
    this.sea.rotation.x = -Math.PI / 2
    this.cell = 360 / cells
  }
  private cell: number
  private drop(t: Tile) {
    for (const mesh of [t.ground, t.crowns, t.foam, t.grass])
      if (mesh) {
        this.group.remove(mesh)
        mesh.geometry.dispose()
      }
  }
  reset(m: Landscape) {
    for (const t of this.tiles.values()) this.drop(t)
    this.tiles.clear()
    this.due = []
    // What is left is the water of the place before, its banks and its falls. The sea is kept.
    for (const o of this.group.children) if (o !== this.sea && o instanceof T.Mesh) o.geometry.dispose()
    this.group.clear()
    this.x = this.z = Infinity
    if (m.area > Area.Island) return
    if (m.props.some((p) => p.kind === 'cave')) quarry(!this.touch)
    this.group.add(this.sea)
    for (const pool of m.pools) this.group.add(...this.pool(m, pool))
    for (const p of m.props) if (p.kind === 'pipe') for (const end of [-1, 1]) this.pour(m, p, end)
  }
  // A pipe whose mouth hangs over a drop pours: a sheet of water arcs off the lip of the mouth and falls to the
  // water or the ground below, and churns white where it lands.
  private pour(m: Landscape, p: Prop, end: number) {
    const dx = sin(p.yaw) * end,
      dz = cos(p.yaw) * end,
      half = p.d / 2,
      mx = p.p.x + dx * half,
      mz = p.p.z + dz * half,
      my = p.p.y + p.h * 0.42,
      below = (x: number, z: number) => max(m.ground(x, z), m.area < Area.Halls ? SEA : -99)
    if (my - below(mx + dx * 1.5, mz + dz * 1.5) < 3) return
    const w = p.w * 0.36,
      steps = 28,
      pos: number[] = [],
      uv: number[] = [],
      index: number[] = []
    // Thrown out at a metre and a half a second, then falling: x out from the mouth, y down.
    let land = 0
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * 2.4,
        out = 1.5 * t,
        y = my - 0.1 - 4.9 * t * t,
        x = mx + dx * out,
        z = mz + dz * out,
        floor = below(x, z)
      const yy = max(y, floor),
        spread = w * (1 + 0.5 * (i / steps))
      pos.push(x - dz * spread, yy, z + dx * spread, x + dz * spread, yy, z - dx * spread)
      uv.push(0, i / steps, 1, i / steps)
      if (i > 0) {
        const a = (i - 1) * 2
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
      }
      if (y <= floor) {
        land = i
        break
      }
    }
    if (!land) return
    // The churn where it lands: a ring of white round the foot, on the surface.
    const base = pos.length / 3,
      [fx, fy, fz] = [pos[pos.length - 6] + dz * w, pos[pos.length - 5] + 0.05, pos[pos.length - 4] - dx * w],
      ring = 24
    pos.push(fx, fy, fz)
    uv.push(0.5, 1)
    for (let j = 0; j <= ring; j++) {
      const a = (j / ring) * Math.PI * 2
      pos.push(fx + cos(a) * w * 4, fy, fz + sin(a) * w * 4)
      uv.push(j / ring, 2)
      if (j > 0) index.push(base, base + j, base + j + 1)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(index)
    const mesh = new T.Mesh(g, this.light.pour)
    mesh.renderOrder = 3
    this.group.add(mesh)
  }
  // A pool's surface out to its smooth edge, and the bank that runs round it.
  private pool(m: Landscape, pool: number[]) {
    const t = tarn(m, pool),
      g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(t.pos, 3))
    g.setAttribute('deep', new T.Float32BufferAttribute(t.deep, 1))
    g.setIndex(t.index)
    const water = new T.Mesh(g, this.light.lake)
    water.renderOrder = 1
    const sides = new Mesh()
    bank(
      m,
      pool,
      t,
      (x, z, y) => soil(m, x, z, y, 0, []).color,
      (x, y, z, nx, ny, nz, c) => sides.vertex(x, y, z, nx, ny, nz, c, 0),
    )
    const turf = sides.finish(this.light, true)
    turf.geometry.computeBoundingSphere()
    turf.frustumCulled = true
    return [water, turf]
  }
  update(m: Landscape, p: T.Vector3) {
    if (m.area > Area.Island) return
    this.sea.position.set(round(p.x / this.cell) * this.cell, SEA, round(p.z / this.cell) * this.cell)
    const x = floor(p.x / chunk),
      z = floor(p.z / chunk)
    if (x !== this.x || z !== this.z) {
      // A place just come to, or a leap across it, is laid whole behind the veil; walking lays a little each frame.
      const fresh = abs(x - this.x) > 1 || abs(z - this.z) > 1
      this.x = x
      this.z = z
      const keep = new Set<number>()
      this.due = []
      for (let i = x - 4; i <= x + 4; i++)
        for (let j = z - 4; j <= z + 4; j++) {
          const far = (i - x) ** 2 + (j - z) ** 2
          if (far > 20) continue
          const id = i * 10000 + j
          keep.add(id)
          if (!this.tiles.get(id)?.grown) this.due.push({ i, j, far, id })
        }
      for (const [id, t] of this.tiles)
        if (!keep.has(id)) {
          this.drop(t)
          this.tiles.delete(id)
        }
      this.due.sort((a, b) => b.far - a.far)
      while (this.due.length && (fresh || this.due[this.due.length - 1].far < 5)) this.lay(m)
    } else if (this.due.length) this.lay(m)
  }
  // Lays the ground of the nearest tile still due, or grows what stands on it: half a tile's work.
  private lay(m: Landscape) {
    const { i, j, id } = this.due[this.due.length - 1]
    let t = this.tiles.get(id)
    if (!t) {
      this.tiles.set(id, (t = { ground: ground(m, this.light, i * chunk, j * chunk) }))
      this.group.add(t.ground!)
      return
    }
    const { crowns, foam, grass } = growth(m, this.light, i * chunk, j * chunk, this.touch)
    Object.assign(t, { crowns, foam, grass, grown: true })
    for (const mesh of [crowns, foam, grass]) if (mesh) this.group.add(mesh)
    this.due.pop()
  }
}
