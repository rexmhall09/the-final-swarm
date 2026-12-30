import { expect, test } from 'bun:test'
import * as T from 'three'
import { Brush, geometry, Scenery, Tape } from '../render/paint'
import { V } from '../game/math'

const wall = (x: number, z = -5) => new Tape((draw) => new Brush(draw).box(0x845432, x, 0, z, 1, 2, 1))
const ortho = (x = 0) => new T.Matrix4().makeOrthographic(x - 5, x + 5, 4, -4, 0.1, 30)
const batch = (shadow = false) => new Scenery(new T.Scene(), new T.ShaderMaterial(), shadow)

test('scenery bounds enclose every transformed vertex, including a roof that reaches past its foot', () => {
  const house = new Tape((draw) => {
    const b = new Brush(draw).place(new V(9, 0, -8), 0.2)
    b.part('plaster', 0xffffff, 0, 1, 0, 3, 2, 2)
    b.part('slate', 0x484443, 0, 3, 0, 11, 0.4, 3, 0.15, -0.45)
    b.part('spire', 0x343843, 0, 6, 1, 1.2, 3, 1.2, 0, -0.04)
  })
  const box = house.bounds.clone().expandByScalar(1e-5)
  for (const [form, { at }] of house.reels) {
    const pos = geometry[form].getAttribute('position')
    for (let i = 0; i < at.length; i += 16) {
      const m = new T.Matrix4().fromArray(at, i)
      for (let j = 0; j < pos.count; j++)
        expect(box.containsPoint(new V().fromBufferAttribute(pos, j).applyMatrix4(m))).toBe(true)
    }
  }
  const scene = batch()
  scene.add(house)
  scene.show(ortho())
  expect(scene.meshes.get('slate')!.count).toBe(1)
})

test('a wall behind the lens can throw a shadow, and a distant visible one can miss the shadow map', () => {
  const scene = batch(),
    sun = batch(true)
  for (const t of [wall(0, 8), wall(0, -4), wall(0, -42)]) {
    scene.add(t)
    sun.add(t)
  }
  scene.show(new T.PerspectiveCamera(60, 1, 0.05, 100).projectionMatrix)
  sun.show(ortho().multiply(new T.Matrix4().makeTranslation(0, 0, -10)))
  const visible = scene.meshes.get('box')!,
    shade = sun.meshes.get('box')!
  const depths = (m: T.InstancedMesh) => Array.from({ length: m.count }, (_, i) => m.instanceMatrix.array[i * 16 + 14])
  expect(depths(visible)).toEqual([-4, -42])
  expect(depths(shade)).toEqual([8, -4])
  expect(visible.layers.mask).toBe(1)
  expect(shade.layers.mask).toBe(2)
})

test('scenery enters before the edge, stays through small camera movements and clears on an empty map', () => {
  const scene = batch()
  scene.add(wall(0))
  scene.add(wall(7))
  scene.show(ortho())
  const walls = scene.meshes.get('box')!
  expect(walls.count).toBe(1)
  scene.show(ortho(1.25))
  expect(walls.count).toBe(2)
  const version = walls.instanceMatrix.version
  for (const x of [1.33, 1.6, 0, 1.4, 1.55, 0.4]) scene.show(ortho(x))
  expect(walls.instanceMatrix.version).toBe(version)
  scene.show(ortho(-2))
  expect(walls.count).toBe(1)
  scene.reset()
  scene.add(new Tape(() => {}))
  scene.show(ortho())
  expect(walls.visible).toBe(false)
  expect(walls.count).toBe(0)
})

test('growing a batch keeps all its instances on the intended pass', () => {
  for (const shadow of [false, true]) {
    const scene = batch(shadow)
    const fencing = new Tape((draw) => {
      const b = new Brush(draw)
      for (let i = 0; i < 600; i++) b.box(0x64452f, i / 100, 0, -2, 0.01, 1, 0.1)
    })
    scene.add(fencing)
    scene.show(ortho())
    const mesh = scene.meshes.get('box')!
    expect(mesh.count).toBe(600)
    expect(mesh.layers.mask).toBe(shadow ? 2 : 1)
    expect(mesh.instanceMatrix.array[599 * 16 + 12]).toBeCloseTo(5.99)
  }
})
