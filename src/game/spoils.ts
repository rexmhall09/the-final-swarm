// What a kill leaves, by how tough the kind is: its base life against a hunter's. The commonest leave what they
// always did, one scrap and now and then a cell. Each tier up leaves more, so a big monster is worth the fight and
// its pile is seen from afar, without a field of small kills ever turning into a flood.
export interface Spoils {
  tier: number
  scrap: number
  // Cells it always leaves, and the chance of one more.
  cells: number
  chance: number
  // A free crate, for the few giants.
  crate: boolean
}
// [worth from, scrap, sure cells, chance of one more cell, crate]
const tiers: [number, number, number, number, boolean][] = [
  // Hunters and crawlers.
  [0, 1, 0, 0.16, false],
  // Soldiers, guards, nesters, wraiths, data swarms.
  [2.5, 2, 0, 0.25, false],
  // The lone monsters of each place: stalkers, wall crawlers, dwellers, mimics, harvesters, pipe things.
  [5.5, 3, 0, 0.5, false],
  // Scrap golems.
  [9, 5, 1, 0.4, false],
  // The sea monster.
  [30, 8, 3, 0, true],
]
export const HUNTER_LIFE = 82
export function spoils(life: number): Spoils {
  const worth = life / HUNTER_LIFE
  let tier = 0
  for (let i = 0; i < tiers.length; i++) if (worth >= tiers[i][0]) tier = i
  const [, scrap, cells, chance, crate] = tiers[tier]
  return { tier, scrap, cells, chance, crate }
}
// What a guardian leaves where it falls, beside its drone: a cache that grows with each area, scattered and marked
// like a monster's pile. The bog's is 8 scrap and 3 cells; the Remnant's 14 and 6.
export function cache(area: number): Spoils {
  return { tier: tiers.length - 1, scrap: 6 + 2 * area, cells: 2 + area, chance: 0, crate: false }
}
