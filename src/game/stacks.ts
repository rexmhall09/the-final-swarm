import { bend, crateBonus, GROWTH, reachPerStack, SLOTS } from './catalog'

/** What a foe killed by the scavenger's own hand does to those round it, as a share of its health. */
export const blastShare = (s: number) => (s ? 1 - 0.8 * Math.pow(0.82, s) : 0)
/** How much harder the gun hits while its owner is off the ground, a stack. */
export const SKY = 0.35
/** What a foe fully alight takes each second, a stack. */
export const BURN = 40

// What each upgrade is worth at a given number of stacks, in a few words, so a stand can show the stack
// it holds and the next one: "Damage +24% → +47%". The numbers are the ones the simulation uses.
const pct = (x: number) => Math.round(x * 100 + 1e-6)
const plus = (x: number) => '+' + pct(x) + '%'
const one = (x: number) => (Math.round(x * 10) / 10).toString()
const per: [label: string, at: (s: number) => string][] = [
  ['Fire rate', (s) => plus(0.175 * s)],
  ['Damage', (s) => plus(GROWTH * s)],
  ['Shot width', (s) => '+' + pct(reachPerStack * s) + ' cm'],
  ['Hits', (s) => s + 1 + (s ? ' foes' : ' foe')],
  ['Bounces', (s) => '' + s],
  ['Crit chance', (s) => pct(1 - Math.pow(0.875, s)) + '%'],
  ['Range', (s) => 48 + 8 * s + ' m'],
  ['Heat per shot', (s) => '-' + pct(1 - 1 / (1 + 0.24 * s)) + '%'],
  ['Shots bend', (s) => Math.round((Math.atan(bend(s)) * 180) / Math.PI) + '°'],
  ['Damage', (s) => plus(GROWTH * s)],
  ['Health', (s) => '' + (58 + 18 * s)],
  ['Slots', (s) => '' + (SLOTS + s)],
  ['Repair', (s) => one(0.62 * s) + ' hp/s'],
  ['Fire rate', (s) => plus(0.16 * s)],
  ['Drone price', (s) => '-' + pct(1 - 1 / (1 + 0.3 * s)) + '%'],
  ['Hacked drones', (s) => plus(0.31 * s)],
  ['Drone shield', (s) => '' + 13 * s],
  ['Health', (s) => '' + (110 + 30 * s)],
  ['Regen', (s) => one(0.57 * s) + ' hp/s'],
  ['Speed', (s) => plus(0.09 * s)],
  ['Air jumps', (s) => '' + s],
  ['Dash recharge', (s) => (1.66 / (1 + 0.2 * s)).toFixed(2) + ' s'],
  ['Damage taken', (s) => '-' + pct(1 - 1 / (1 + 0.17 * s)) + '%'],
  ['Heal per kill', (s) => '' + 3 * s],
  ['Sprint time', (s) => plus(0.4 * s)],
  ['Scrap per pickup', (s) => '' + (1 + s)],
  ['Cells per pickup', (s) => '' + (1 + s)],
  ['Hack cost', (s) => `${Math.max(1, 3 - s)} ${s < 2 ? 'cells' : 'cell'}`],
  ['Extra upgrade chance', (s) => pct(crateBonus * s) + '%'],
  ['Pickup reach', (s) => one(3.45 + 2 * s) + ' m'],
  ['Scrap per lost drone', (s) => '' + 4 * s],
  ['Damage', (s) => plus(0.3 * s)],
  ['Blast damage', (s) => pct(blastShare(s)) + '%'],
  ['Heavy shots ready', (s) => '' + (1 + s)],
  ['Damage in the air', (s) => plus(SKY * s)],
  ['Fire damage', (s) => BURN * s + '/s'],
]
/** The effect in force, without the preview of the next stack. */
export function stackNow(n: number, stacks: number) {
  const [label, at] = per[n] ?? ['', () => '']
  // Nothing yet reads as plain 0%, not +0% or -0%.
  return `${label} ${at(stacks).replace(/^[+-]0( cm|%)/, '0$1')}`
}
// "Damage +24% → +47%": the stack a stand's buyer has, and the one after.
export function stackText(n: number, stacks: number, by = 1) {
  return `${stackNow(n, stacks)} → ${per[n]?.[1](stacks + by) ?? ''}`
}
