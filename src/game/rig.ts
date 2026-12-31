import type { CrewForm } from '../drones/crewForms'
import type { HeroForm } from '../hero/heroForms'
import type { Matrix4, Vector3 } from 'three'

// Unit dimensions. Round primitives fit a diameter-one box, points face +Y.
// The renderer consumes each matrix immediately, so rigs can reuse their scratch space.
export type Form =
  | 'box'
  | 'orb'
  | 'ico'
  | 'cylinder'
  | 'cone'
  | 'ring'
  | 'wedge'
  | 'oct'
  | 'taper'
  | 'dome'
  | 'horn'
  | 'arc'
  | 'hex'
  | 'spike'
  | 'half'
  | 'plaster'
  | 'render'
  | 'gable'
  | 'slate'
  | 'spire'
  | HeroForm
  | CrewForm
export type Draw = (shape: Form, matrix: Matrix4, color: number, unlit?: boolean) => void
// 'ring' = torus in XY, OD 1, tube radius .075. 'wedge' = triangular prism:
// triangular side in YZ from (-.5,-.5) to (-.5,.5) to (.5,.5), extruded along X.
// 'taper' = round limb, radius .5 at the bottom and .33 at the top. 'dome' = half ball, flat
// base at y -.5, top at y .5. 'horn' = a claw: thick root at (0,-.5,0) curling up and
// forward to a point at (0,.5,-.5). 'arc' = half of 'ring', the half above y 0, ends at
// x -.425 and .425. 'hex' = six-sided bar along Y with flat faces. 'spike' = four-sided
// pyramid. 'half' = cylinder along Y cut in half: the flat cut faces -Z, the round side +Z.
// Round forms ('orb', 'ico', 'cylinder', 'cone', 'ring', 'taper', 'dome', 'horn', 'arc')
// are smooth shaded; the rest have flat faces, and 'box' gets a soft bevelled edge. The scavenger's sculpted
// forms ('hood', 'trunk', 'limb', 'boot', 'block', 'cowl', 'flap', 'mask') are described in heroForms.ts,
// and the friendly drones' own in crewForms.ts.
/** How the scavenger is on a ladder. Its hands and feet are placed on the rungs from where it is, so nothing slips. */
export interface ClimbPose {
  on: number // 0..1: how far the ladder has the body
  still: number // 0..1: hanging there, every hand and foot on a rung
  slide: number // 0..1: sliding down the rails
  armed: number // 0..1: the gun out in the right hand; at 0 it is slung and both hands climb
  x: number // the middle of the rungs' plane
  z: number
  yaw: number // facing it
  rung: number // the height of one rung
  top: number // the floor it leads to; above that there are only the rails to hold
}
export interface PilotPose {
  at: Vector3 // feet, faces -Z at yaw 0, +X at yaw pi/2
  yaw: number
  pitch: number // positive = aiming up
  t: number
  stride: number // accumulated walk cycle, radians
  move: number // 0..1
  strafe: number // -1..1: how far to the right the feet are going
  forth: number // -1..1: how far ahead; the two pass through nothing when the way is reversed
  run: number // 0..1
  airborne: boolean
  fall: number // Y velocity
  land: number // 1 at landing to 0
  dash: number // 0 normally, 1 at dash start to 0
  recoil: number // 1 at shot to 0
  hurt: number // 1 when struck to 0
  death: number // 0 alive to 1 dead
  carry: number // 0..1: hanging under a Lift drone that grips the pack; the drone's centre is 2.45 m above `at`
  first: boolean // first person: the eye is inside the head, so draw only the forearms and the gun
  heat?: number // 0..1: how hot the gun has run; the coil glows ember as it climbs
  charge?: number // 0..1: a heavy shot charging; its light fills the three rings of the coil towards the muzzle
  health?: number // 0..1: four lamps on the radio show how much health remains
  shielded?: boolean // the lens above the radio turns blue under a shield
  climb?: ClimbPose // on a ladder, or just off one
  wind?: number // how hard the air blows: 0 in a sealed hall, 1 (if unset) a light breeze, near 3 in a storm
  spin?: number // how fast the body turns, radians a second to the right; the cloth trails behind it
  tuck?: number // 0..1: a wall is in the way of the muzzle; the gun is drawn back, so it never pokes through
}
export interface BotPose {
  at: Vector3 // centre
  type: number // 0..26 in catalog order: 15 originals, 5 more gunners, 4 left by guardians, 3 more
  yaw: number // faces -Z at 0, +X at pi/2
  pitch: number
  bank: number // -0.5..0.5 radians
  level?: number // 1 to 3: a raised drone is trimmed in brass, then gilt, and a little bigger
  t: number
  pulse: number // action / firing 1 to 0; a Lift drone holds 1 for as long as it carries the scavenger
  hurt: number // 1 to 0
  offline: boolean // awaiting repair
  malice?: number // how far its light has turned red, 0 to 1: a traitor's (oddities.ts)
  death: number // 0 alive to 1 dead
  scale?: number // drawn smaller than life, for a drone close to the lens in a crowded fleet; 1 if unset
}
