import { BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Vector3 } from 'three'
import { dye } from './cloth'

// The game has one pilot. Each tail and its contrasting end own a vertex buffer,
// just like the pilot owns one set of joints. Only the points change at runtime.
// Store cross sections in world space until the whole strip has been laid out,
// then fit the same unit box as the other forms for instancing.
const section = [
  [-0.5, 0],
  [-0.46, -0.4],
  [-0.19, -0.24],
  [0.12, -0.54],
  [0.47, -0.32],
  [0.5, 0],
  [0.47, 0.32],
  [0.15, 0.09],
  [-0.18, 0.39],
  [-0.46, 0.25],
]
const N = section.length
const across = new Vector3()
const normal = new Vector3()
const pt = new Vector3()

export class Silk {
  readonly mesh = new BufferGeometry()
  private positions: Float32BufferAttribute
  readonly center = new Vector3()
  readonly size = new Vector3()

  constructor(
    readonly spans: number,
    hem = false,
  ) {
    const count = (spans + 1) * N
    const indices: number[] = []
    this.positions = new Float32BufferAttribute(new Float32Array((count + 2) * 3), 3)
    this.positions.setUsage(DynamicDrawUsage)
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N
      for (let k = 0; k < spans * N; k += N) indices.push(k + i, k + i + N, k + j + N, k + i, k + j + N, k + j)
      indices.push(count, i, j, count + 1, spans * N + j, spans * N + i)
    }
    this.mesh.setIndex(indices)
    this.mesh.setAttribute('position', this.positions)
    // A sun-bleached selvedge, dark in the pleat. The last few rows of
    // each streamer turn gold with a narrow stripe of the red doubled back.
    dye(this.mesh, (i) => {
      if (i >= count) return [0x912b24, 0.25]
      const j = i % N
      if (hem) return Math.floor(i / N) === 2 ? [0xc8391d, 0.92] : [0xffda75, 0.72]
      if (j === 0 || j === 5) return [0xffaf4b, 0.92]
      if (j === 2 || j === 7) return [0x972229, 0.55]
      return [0xff5726, 0.57]
    })
    this.mesh.setAttribute(
      'normal',
      new Float32BufferAttribute(new Float32Array((count + 2) * 3), 3).setUsage(DynamicDrawUsage),
    )
    const up = new Vector3(0, 1, 0),
      x = new Vector3(1, 0, 0),
      start = new Vector3()
    for (let i = 0; i <= spans; i++) this.row(i, start.set(0, i, 0), up, x, 1)
    this.finish()
  }

  row(i: number, at: Vector3, tangent: Vector3, hint: Vector3, width: number, notch = 0) {
    normal.crossVectors(hint, tangent).normalize()
    across.crossVectors(tangent, normal).normalize()
    for (let j = 0; j < N; j++) {
      const [x, z] = section[j]
      pt.copy(at)
        .addScaledVector(across, width * x)
        .addScaledVector(normal, 0.029 * z)
        .addScaledVector(tangent, notch * (x + Math.abs(x) - 0.5))
      this.positions.setXYZ(i * N + j, pt.x, pt.y, pt.z)
    }
    if (!i || i === this.spans) this.positions.setXYZ((this.spans + 1) * N + (i ? 1 : 0), at.x, at.y, at.z)
  }

  finish() {
    const p = this.positions
    this.mesh.computeBoundingBox()
    this.mesh.boundingBox!.getCenter(this.center)
    this.mesh.boundingBox!.getSize(this.size)
    const c = this.center,
      s = this.size
    for (let i = 0; i < p.count; i++)
      p.setXYZ(i, (p.getX(i) - c.x) / s.x, (p.getY(i) - c.y) / s.y, (p.getZ(i) - c.z) / s.z)
    p.needsUpdate = true
    this.mesh.computeVertexNormals()
    this.mesh.boundingBox!.min.setScalar(-0.5)
    this.mesh.boundingBox!.max.setScalar(0.5)
    this.mesh.boundingSphere = null
  }
}

export const longTail = new Silk(13)
export const shortTail = new Silk(10)
export const longHem = new Silk(3, true)
export const shortHem = new Silk(3, true)
