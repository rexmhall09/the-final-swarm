import { type BufferGeometry, Uint8BufferAttribute } from 'three'

// Colour and coverage, one sample at each stitch. These stay with the cut
// of the cloth when a streamer twists or a coat panel kicks up.
export type Stitch = [colour: number, coverage: number]

export function dye(g: BufferGeometry, stitch: (index: number) => Stitch) {
  const n = g.getAttribute('position').count
  const paint = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) {
    const [c, k] = stitch(i)
    paint.set([c >> 16, c >> 8, c, Math.round(k * 255)], i * 4)
  }
  g.setAttribute('dye', new Uint8BufferAttribute(paint, 4, true))
  return g
}
