import { Bot, Up } from './ids'
// The first fifteen are the original swarm. Five more gunners follow, then the four that
// only guardians leave behind: those join for free, bring their own slot and cannot be lost.
// Then three that fill gaps the rest leave: one for a good dodge, one for a crowd, one
// against fire from every side. Last come the ten the shop alone offers, one taken free at each
// crossing (elite.ts). They need a slot like any other. The Retriever, last of all, is an ordinary drone that is only
// very hard to find.
export const bots =
  'Gunner|Heavy gunner|Rapid gunner|Healer|Fixer|Shield|Barrier|Salvage|Seeker|EMP|Slow field|Harpoon|Anchor|Lift|Booster|Splitter|Scatter|Lancer|Arc|Mortar|Mire|Beacon|Warden|Echo|Riposte|Thresher|Picket|Gannet|Starling|Kiln|Cairn|Lodestone|Hearth|Bothy|Swift|Rime|Magpie|Retriever'.split(
    '|',
  )
/** Drone slots a run starts with: how many may fly at once before any are bought, found or given. */
export const SLOTS = 3
const firstRelic = Bot.Mire
// What each guardian leaves: the bog, the mast, the halls and the Remnant.
export const relics = [-1, Bot.Mire, Bot.Beacon, Bot.Warden, Bot.Echo, -1]
// The shop's own drones: never found, built, traded, hacked or sold anywhere else.
export const firstExclusive = Bot.Gannet
export const exclusives = Array.from({ length: 10 }, (_, i) => firstExclusive + i)
export const exclusive = (n: number) => n >= firstExclusive && n < firstExclusive + exclusives.length
export const guardianDrone = (n: number) => n >= firstRelic && n <= Bot.Echo
// Kept drones, a guardian's or the shop's: they cannot be broken and are never hunted. A guardian's brings a slot too.
export const relic = (n: number) => guardianDrone(n) || exclusive(n)
// What each drone does, in a line, for a kiosk or a card.
export const roles = [
  'Shoots the nearest enemy.',
  'Slow, heavy shots that stagger.',
  'Fast, light shots that mark a foe for your gun.',
  'Slowly heals you.',
  'Repairs your other drones.',
  'A bubble that soaks up hits.',
  'Blocks shots from the front.',
  'Flies out and brings scrap back.',
  'Points to cells and crates.',
  'Stuns everything near you, except guardians.',
  'Slows enemies around you.',
  'Drags an enemy to you.',
  'Pins an enemy in place.',
  'Hold jump to be carried.',
  'You run faster.',
  'Shots split to two more.',
  'A close-range blast.',
  'A long beam through a line.',
  'Lightning that jumps between enemies.',
  'Lobs shells that burst.',
  'Lobs acid that slows.',
  'A beam that burns hotter the longer it holds.',
  'Shields the swarm and throws shards.',
  'Repeats your shots.',
  'Dash through a hit and it strikes back.',
  'Winds up when crowded, then flails them back.',
  'Shoots down shots coming at you.',
  'Dives through the toughest enemy near you.',
  'A flock of darts, each at a different enemy.',
  'Sets the ground on fire under a pack. Cannot hit flyers.',
  'Lands beside you in a fight and fires fast.',
  'Drags every enemy near you into one knot.',
  'Below a third of your health, pours half back.',
  'Raises a dome that stops all fire for a moment.',
  'Dashes recharge twice as fast and cut through foes.',
  'Your gun takes three times as long to overheat.',
  'Kills near you drop extra scrap, and sometimes a cell.',
  'Roams the whole area for scrap you missed.',
]
// How dear each drone is at a depot: helpers cost less, and the last three a little more.
// In catalog order: the fifteen originals, the five later gunners, the four kept drones, the last three.
const dear = [
  [0.8, 1, 0.9, 0.8, 0.8, 1, 1, 0.7, 0.7, 1, 0.9, 0.9, 0.9, 0.9, 0.8],
  [1, 1, 1, 1, 1],
  [1, 1, 1, 1],
  [1.1, 1.1, 1.1],
].flat()
export const upgrades =
  'Faster fire|More damage|Bigger shots|Piercing shots|Bouncing shots|Critical hits|Longer range|Less overheating|Aim assist|Drone damage|Drone health|More drone slots|Drones repair themselves|Drone fire rate|Cheaper drones|Stronger hacked drones|Drones get a small shield|Max health|Health regen|Move speed|Double jump|Faster dash recharge|Armour|Heal on kill|Longer sprint|More scrap from kills|More power cells|Cheaper hacks|Better crates|Bigger pickup range|Scrap when a drone dies|Stronger heavy shot|Kills explode|Two heavy shots|Stronger in the air|Burning shots'.split(
    '|',
  )
export const bosses = ['', 'Bog', 'Mast', 'Halls', 'Remnant', 'Core']
// What each drone is for, by type: its mark on a card and its place in a loadout's balance.
export type Family = 'gun' | 'care' | 'guard' | 'salvage' | 'control' | 'move'
export const kinds = 'gggccvvssxxxxmmgggggxgvggxv' + 'ggggxcvmgs' + 's'
const letters: Record<string, Family> = {
  g: 'gun',
  c: 'care',
  v: 'guard',
  s: 'salvage',
  x: 'control',
  m: 'move',
}
export const family = (n: number): Family => letters[kinds[n]] ?? 'gun'
// The family in a word, for a loadout.
export const families: Record<Family, string> = {
  gun: 'Attack',
  care: 'Healing',
  guard: 'Defence',
  control: 'Control',
  salvage: 'Salvage',
  move: 'Movement',
}
// How strong a drone is, so a better one can be told at a glance: the plain ones, those that hit or hold harder, the
// shop's own (and the Retriever, which is as hard to come by), and what only a guardian leaves. The names follow what they do in a fight, not what they cost.
export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary'
export const rarities: Record<Rarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  legendary: 'Legendary',
}
export const rarityOrder = Object.keys(rarities) as Rarity[]
const plain = new Set(['Gunner', 'Rapid gunner', 'Healer', 'Fixer', 'Salvage', 'Seeker', 'Slow field', 'Booster'])
export const rarity = (n: number): Rarity =>
  guardianDrone(n)
    ? 'legendary'
    : exclusive(n) || n === Bot.Retriever
      ? 'rare'
      : plain.has(bots[n])
        ? 'common'
        : 'uncommon'
/** A drone's rarity and type, as every card and prompt gives them: "Rare defence". */
export const standing = (n: number) => `${rarities[rarity(n)]} ${families[family(n)].toLowerCase()}`
// What one stack adds, for the scavenger's gun and for the drones alike, so neither side of the shop is the better
// buy by itself: a run's enemies harden whichever is chosen.
export const GROWTH = 0.32
// How far off the crosshair a shot still finds a foe: three degrees more a stack, and a lock-on with the fifth.
export const bend = (stacks: number) => Math.min(5, stacks) * 0.055 + (stacks >= 5 ? 0.42 : 0)
export const aimAssist = (stacks: number, range: number) => bend(stacks) * range
// Two upgrades run out: five Aim assist is a full lock-on and two Cheaper hacks make a hack cost one cell.
// A stand or crate for one that is full gives its neighbour instead, so no purchase is ever wasted.
const full: Record<number, [stacks: number, instead: number]> = {
  [Up.AimAssist]: [5, Up.LongerRange],
  [Up.CheaperHacks]: [2, Up.MorePowerCells],
}
export const given = (n: number, u: number[]) => (full[n] && u[n] >= full[n][0] ? full[n][1] : n)
// How much likelier each Better crates stack makes a free crate hand over one more stack.
export const crateBonus = 0.08
// Faster fire heats the beam a little less per shot, so its extra shots are not all lost to overheating.
export const coolShot = (fire: number) => 1 / Math.sqrt(1 + 0.175 * fire)
// How much further past a hit's own width each Bigger shots stack reaches.
export const reachPerStack = 0.1
// What an upgrade stand asks, by area: 3 cells on the moor and 4 on the island, then dearer indoors, where cells
// gather faster than there are stands to spend them on, so a depot still asks which upgrade to take. A scripted
// pilot that bought every stand it passed used to reach the mothership with 70 to 90 cells nothing could take;
// every depot from the halls on now offers three upgrades at these prices, and about a quarter of them go unbought.
const tune = [3, 3, 4, 6, 8, 10]
// Scrap pays for drones. Cells wake wrecks and, at a depot, pay for upgrades.
export function cost(kind: string, u: number[], area = 0, n = 0) {
  if (kind === 'Hack') return Math.max(1, 3 - u[Up.CheaperHacks])
  if (kind === 'Repair') return 2
  if (kind === 'Tune') return tune[Math.min(area, tune.length - 1)]
  if (kind === 'Slot') return 30 + 15 * u[Up.MoreDroneSlots]
  if (kind === 'Buy')
    return Math.max(1, Math.ceil(((22 + 6 * area) * (dear[n] ?? 1)) / (1 + 0.3 * u[Up.CheaperDrones])))
  return Math.max(1, Math.ceil((kind === 'Trade' ? 12 : 8) / (1 + 0.3 * u[Up.CheaperDrones])))
}
