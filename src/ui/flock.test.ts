import { expect, test } from 'bun:test'
import { bots } from '../game/catalog'
import { abreast, flock } from './flock'

const swarm = (n: number, kinds: number, levels = 1) =>
  Array.from({ length: n }, (_, i) => ({ type: i % kinds, level: 1 + (Math.floor(i / kinds) % levels) }))

test('every drone is in the tile of its own kind, however many there are', () => {
  for (const [n, kinds, levels] of [
    [0, 1, 1],
    [3, 3, 1],
    [12, 3, 2],
    [40, 1, 3],
    [63, 30, 3],
    [200, bots.length, 3],
  ]) {
    const drones = swarm(n, kinds, levels),
      { tiles, seats } = flock(drones)
    expect(tiles.length).toBe(Math.min(n, kinds))
    expect(new Set(tiles.map((t) => t.type)).size).toBe(tiles.length)
    expect(tiles.reduce((sum, t) => sum + t.n, 0)).toBe(n)
    tiles.forEach((t, i) => expect(seats.filter((s) => s === i).length).toBe(t.n))
    drones.forEach((d, i) => expect(tiles[seats[i]].type).toBe(d.type))
    for (const t of tiles)
      expect(t.level).toBe(Math.max(...drones.filter((d) => d.type === t.type).map((d) => d.level)))
  }
})

test('every kind there is fits in the same corner', () => {
  for (let kinds = 1; kinds <= bots.length; kinds++) {
    const across = abreast(kinds),
      rows = Math.ceil(kinds / across)
    expect(rows).toBeLessThanOrEqual(4)
    // The tiles get smaller as there are more of them, so the block grows no taller than two of the largest rows.
    expect((rows * 6) / across).toBeLessThanOrEqual(2.4)
  }
})
