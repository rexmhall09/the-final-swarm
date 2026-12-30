import { expect, test } from 'bun:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { exclusives } from '../game/catalog'
import { frame, reach, stage, TURN } from './shopScenes'
import type { Draw } from '../game/rig'

test('each shop card shows only its drone, turning once round every few seconds, framed whole', () => {
  for (const type of exclusives) {
    const at = (t: number) => {
      const xs: number[] = []
      const take: Draw = (_, m) => void xs.push(m.elements[12], m.elements[14])
      stage(take, take, type, t)
      return xs
    }
    // It draws something, the same at the same moment, and turned at another.
    expect(at(1).length).toBeGreaterThan(0)
    expect(at(1)).toEqual(at(1))
    expect(at(TURN / 4)).not.toEqual(at(0))
    const cloud = reach(type)
    // Small enough to be a drone, not a scene round it.
    expect(Math.max(...cloud.map((p) => p.length()))).toBeLessThan(2)
    // The whole turn sits inside the picture and fills it one way or the other.
    for (const aspect of [0.8, 1.4]) {
      const f = frame(cloud, aspect, 30, new Vector3(0.38, 0.5, 1), 1)
      const camera = new PerspectiveCamera(30, aspect, 0.05, 60)
      camera.position.copy(f.eye)
      camera.lookAt(f.target)
      camera.updateMatrixWorld()
      const seen = cloud.map((p) => p.clone().project(camera))
      const x = Math.max(...seen.map((p) => Math.abs(p.x))),
        y = Math.max(...seen.map((p) => Math.abs(p.y)))
      expect(Math.max(x, y)).toBeCloseTo(1, 2)
    }
  }
})
