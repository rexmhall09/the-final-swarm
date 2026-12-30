// The drones flying, laid out for the screen in play. However many there are, every kind is shown and none is lumped in
// with "the rest": drones of one kind share a tile with their number on it, and the more kinds there are the smaller the
// tiles, so the whole swarm stays in the same corner of the screen.

export type Tile = {
  /** The drone's type. */
  type: number
  /** The highest level among them: the picture is of that one. */
  level: number
  n: number
}
/** The tiles, and for each drone in turn which tile is its own. */
export function flock(drones: readonly { type: number; level: number }[]): { tiles: Tile[]; seats: number[] } {
  const tiles: Tile[] = [],
    seats = drones.map(({ type, level }) => {
      let i = tiles.findIndex((t) => t.type === type)
      if (i < 0) i = tiles.push({ type, level, n: 0 }) - 1
      tiles[i].n++
      tiles[i].level = Math.max(tiles[i].level, level)
      return i
    })
  return { tiles, seats }
}
/** How many tiles stand side by side: one row for a few kinds, and never more than four rows for all of them. */
export const abreast = (kinds: number) => (kinds <= 12 ? 6 : kinds <= 24 ? 8 : 10)
