import { CAVE } from './cave'
import { Landscape, type Knot } from '../ui/map'
import { atan2, hypot } from '../game/math'
import { moorEast, moorRows } from './moorPlan'
import { moorGrass } from './moorGrass'
import { verge } from './verge'

// The moor, past the village. Four places on one way north, each with its own fight:
//
// The flow: a wide bog crossed on a causeway of old turf a metre proud of it, black pools either side where the
// peat stalkers wait, the old peat banks along its west side, and on its east side a harvester at work beside the
// pump that drains the bog down a cut drain into the sea. A transport lies where it came down in the peat.
// The cutting: the old peat road cut down through the ridge north of the bog, steep banks on both sides.
// The headland: open heath on the cliffs over the sea. A tor to climb, a second pump whose pipe has broken where
// it runs out over the cliff, and a rake down the cliff face to a ledge where a Lift drone came down. Nesters.
// The fields: a head dyke, a walled lane through it into a fold of old fields, a ruined longhouse. Wall crawlers.
// The hollow: a round bog in the hills, the guardian's ground, and the gate in the notch beyond it.
//
// The company is stripping all of it. Six harvesters are at work, no two within seventy metres: at the foot of the
// droving road, at the bog pump, by the hollow tor, on the headland, in the in-field and on the hill over the fold.
//
// Heights are in moorPlan.ts, a survey station every four metres. Walls run between corners and gates; each run
// is laid as dry-stone courses of about three metres, as the island's are.
//
// The way in: a droving road over the hill from the village, and two side paths, each with something at its end.
const drove: Knot[] = [
  [10, -100, 10.4, 8],
  [20, -78, 10, 5],
  [10, -52, 7.9, 5],
  [-7, -30, 5.6, 5],
  [-2, -12, 3.8, 6],
  [0, 0, 2.1, 9],
]
// West off the droving road, down behind the hill to a drover's house.
const steading: Knot[] = [
  [17, -72, 9.6, 3.5],
  [-6, -76, 11.4, 3.5],
  [-28, -72, 11, 4],
  [-46, -60, 8.6, 10],
  [-58, -48, 8.2, 12],
]
// West off the flow, up a gully to an old turf bank under the hill.
const gully: Knot[] = [
  [-33, 28, 1.8, 3.5],
  [-52, 26, 3.6, 3.5],
  [-68, 12, 5.8, 4],
  [-80, 0, 6.4, 9],
]
export function moor() {
  const m = new Landscape(
    1,
    [
      ...drove.slice(0, -1),
      // Off the moraine onto the causeway.
      [0, 0, 3.2, 9],
      [0, 12, 1.5, 5],
      [-6, 38, 1.5, 4],
      [-3, 64, 1.5, 4],
      [8, 88, 1.5, 4],
      [14, 106, 2.4, 5],
      // Up the cutting.
      [16, 126, 4.6, 4],
      [22, 152, 9.6, 4],
      [30, 174, 12.6, 5],
      // Over the headland, and down to the head dyke.
      [38, 198, 13.2, 8],
      [40, 222, 13.5, 8],
      [26, 244, 12.4, 6],
      // Through the head dyke and along the walled lane, across the fold, through the march dyke.
      [10, 260, 10.3, 3.5],
      [-28, 292, 8.4, 3.5],
      [-36, 316, 7.4, 5],
      [-34, 338, 6.9, 3.5],
      // Down into the hollow, across it, and up the notch to the gate.
      [-28, 362, 4.5, 6],
      [-18, 386, 1.5, 9],
      [-8, 412, 1, 10],
      [-4, 438, 1, 9],
      [-2, 462, 3.4, 5],
    ],
    [-8, 412],
  )
  m.sculpt(moorEast, moorRows)
  m.cap = 19
  // The hollow is the end of the land: a headland on a neck, with the sea behind the gate.
  m.bounds = { from: 354, west: -122, south: -122, neck: 12, rim: 60 }
  m.spur(9, ...drove)
  m.spur(8, ...steading)
  m.spur(7, ...gully)
  // The floor of the notch is levelled from bank to bank, so the gate and the feet of its braces stand on it.
  m.spur(7, [-7, 462, 3.4, 6], [3, 462, 3.4, 6])
  // The levelled ground three of the crofts stand on.
  m.spur(5, [41, -64, 7.9, 5.6], [43, -64, 7.9, 5.6])
  m.spur(5, [-110, 35, 18.6, 5.6], [-108, 35, 18.6, 5.6], [-98, 37, 18.6, 3.5])
  m.spur(5, [-55, 157, 20.8, 5.6], [-53, 157, 20.8, 5.6])
  // Black water in the flow, and three pools on the hollow's floor. Each bed is cut in the survey.
  m.pools = [
    [-14, 24, 7, 8, 0.3],
    [14, 30, 10, 7, 0.3],
    [-12, 56, 6, 10, 0.3],
    [16, 58, 11, 9, 0.3],
    [-14, 84, 9, 7, 0.3],
    [26, 88, 6, 6, 0.3],
    [-42, 426, 9, 8, 0.7],
    [26, 400, 8, 9, 0.7],
    [20, 446, 7, 6, 0.7],
  ]
  // Turf stripped by the harvesters: round the bog pump, the headland pump, and in the field east of the lane.
  m.scars = [
    [30, 74, 12, 9, 1],
    [46, 204, 8, 7, 1],
    [6, 284, 10, 8, 1],
  ]

  // --- The flow ---
  // The old peat banks along the bog's west side, their faces to the causeway: [x, north, length, turn].
  for (const [x, s, w] of [
    [-27, 40, 16],
    [-28, 66, 14],
    [-29, 92, 12],
  ])
    m.prop('gouge', x, s, w, 0.25, 10, -1.5708)
  // The bog pump stands at the head of the drain it cut to the shore, beside the sump it draws. Its pipe runs
  // the length of the drain and ends over the shore, where it empties into the sea.
  m.prop('pump', 36, 82, 1.8, 4.2, 1.8, 0, true)
  m.prop('pipe', 48.25, 82, 1.1, 1.3, 22.5, 1.5708, true)
  // A transport came down in the peat west of the causeway and lies half sunk, its open side to the way.
  m.prop('crash', -18, 100, 8, 3.6, 16, 0.5, true, 0.2)

  // --- The cutting and the headland ---
  // Stones fallen from the cutting's banks, lying at their foot.
  m.prop('rock', 13, 131, 1.8, 1.1, 1.5, 0.4, true, footing(m, 13, 131, 1.5, 0.4))
  m.prop('rock', 27.4, 154.5, 2, 1.2, 1.6, 2.1, true, footing(m, 27.4, 154.5, 1.6, 2.1))
  // The tor, and the boulders at its east foot that make a way up it: each top a jump above the last.
  m.prop('rock', 13.6, 204, 2.4, 1.4, 2.2, 0.3, true)
  m.prop('rock', 10.2, 204.6, 2, 1, 2.4, 0, true)
  m.prop('rock', -4.6, 209, 3, 1.6, 2.4, 2.4, true)
  // Boulders out on the heath: the only cover from what flies off the cliffs.
  m.prop('rock', 26, 214, 3.4, 1.8, 2.6, 0.9, true)
  m.prop('rock', 50, 232, 3, 1.5, 2.4, 2.2, true)
  m.prop('rock', 22, 232, 2.6, 1.3, 2, 1.4, true)
  // The headland pump, and its pipe to the cliff: broken a metre and a half short of the edge, the outer length
  // hanging on over the drop.
  m.prop('pump', 47.6, 204, 1.6, 3.8, 1.6, 0, true)
  m.prop('pipe', 53.1, 204, 1, 1.2, 9, 1.5708, true)
  m.prop('pipe', 65, 204, 1, 1.2, 12, 1.5708, true)
  // A cairn on the cliff top, where the rake leaves it.
  m.prop('cairn', 62, 252, 1.4, 1.3, 1.4, 0.6)
  // Sea stacks off the headland: [x, north, width, height, turn].
  for (const [x, s, w, h, yaw] of [
    [80, 148, 7, 12, 1.2],
    [86, 186, 9, 16, 0.4],
    [96, 212, 12, 22, 1.7],
    [112, 230, 14, 26, 0.9],
    [92, 248, 8, 14, 2.6],
    [84, 274, 10, 15, 2.1],
    [104, 300, 9, 18, 0.3],
  ])
    m.prop('skerry', x, s, w, h, w * 0.78, yaw, false, -9)

  // --- The fields ---
  // Dry-stone walls, corner to corner, gate to gate: [x, north, to x, to north].
  const walls = [
    // The head dyke, west of the lane and east of it to the corner of the in-field.
    [4.2, 260.3, -58, 269.7],
    [17.4, 258.3, 36, 255.5],
    // The lane, between its two walls, from the head dyke to the fold.
    [4.2, 260.3, -30.2, 289.3],
    [17.4, 258.3, -23.4, 292.8],
    // The in-field east of the lane: its north wall (fallen in one place) and its east wall above the cliff.
    [-23.4, 292.8, 6, 295.3],
    [10.4, 295.7, 36, 297.8],
    [36, 297.8, 36, 255.5],
    // The field west of the lane: its north and west walls.
    [-30.2, 289.3, -58, 291.5],
    [-58, 291.5, -58, 269.7],
    // The march dyke along the lip of the hollow, either side of its gate.
    [-64, 335, -37.6, 337.6],
    [-30.4, 338.4, 16, 342],
  ]
  for (const [x, s, x1, s1] of walls) {
    const len = hypot(x1 - x, s1 - s),
      n = Math.round(len / 3),
      yaw = atan2(x1 - x, s1 - s)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n,
        cx = x + (x1 - x) * t,
        cs = s + (s1 - s) * t
      m.prop('dyke', cx, cs, 1.1, 1.3, len / n + 0.03, yaw, true, footing(m, cx, cs, len / n, yaw))
    }
  }
  // Stones slumped where a wall fell, and off its two open ends: [x, north, turn].
  for (const [x, s, yaw] of [
    [8.2, 295.5, 1.5],
    [-66.4, 334.8, 1.5],
    [18.4, 342.2, 1.5],
  ])
    m.prop('stones', x, s, 1, 1.1, 2.6, yaw)
  // The longhouse in the in-field, roofless, and the harvester stripping the ground beside it.
  m.prop('gutted', 18, 280, 9, 3.2, 5.6, -0.15, true)

  // Boulders and a wreck: cover on the guardian's ground, out of the way of its leaps.
  m.prop('rock', -30, 402, 4, 2.4, 3, 0.6, true)
  m.prop('rock', -24, 444, 3.6, 2, 2.8, 2.2, true)
  m.prop('rock', 8, 392, 3, 1.8, 2.4, 1.1, true)
  // The gate in the notch.
  m.prop('gate', -2, 462, 10, 6, 3, 0)

  // --- Trees: wind-bent thorns on dry ground, each clear of walls, rocks and banks ---
  for (const [x, s, h] of [
    // On the moraine where the moor begins.
    [-14, -4, 5.6],
    [17, 2, 6.4],
    // On the heather bank above the flow.
    [46, 36, 5.2],
    [47, 104, 6],
    // In the lee of the tor.
    [-12, 196, 5],
    // In the in-field's corner, and in the field west of the lane.
    [29, 289, 6.8],
    [-46, 281, 5.4],
    // On the lip of the hollow.
    [-52, 343, 6],
    [31, 346, 5.6],
  ])
    m.prop('tree', x, s, 0.6, h, 0.6, x * 0.3, true)

  // --- Low growth: heather on the dry ground and reeds at the pools: [x, north, width, height, turn] ---
  for (const [x, s, w, h, yaw] of [
    [-8, -6, 2.2, 0.7, 0.4],
    [10, -4, 1.8, 0.6, 2.1],
    [40, 20, 2, 0.7, 1.2],
    [48, 60, 2.4, 0.8, 0.3],
    [44, 92, 1.9, 0.7, 2.6],
    [-40, 52, 2.1, 0.7, 1.7],
    [-45, 84.5, 2.2, 0.8, 0.8],
    [-6, 182, 2, 0.7, 2.3],
    [18, 194, 2.3, 0.8, 0.5],
    [-4, 222, 1.9, 0.7, 1.9],
    [56, 226, 2.1, 0.7, 1.1],
    [32, 246, 1.8, 0.6, 2.8],
    [-34, 275, 2, 0.7, 0.9],
    [-12, 306, 2.2, 0.8, 1.4],
    [-50, 318, 2, 0.7, 2.5],
    [-6, 326, 1.9, 0.7, 0.2],
  ])
    m.prop('heather', x, s, w, h, w, yaw)
  for (const [x, s, w, h, yaw] of [
    [-20, 20, 1.4, 1.8, 0.5],
    [-8, 30, 1.3, 1.7, 2.3],
    [24, 28, 1.5, 2, 1.1],
    [10, 37, 1.3, 1.8, 2.9],
    [-17, 48, 1.4, 1.9, 0.2],
    [-7, 64, 1.5, 2, 1.7],
    [26, 54, 1.4, 1.9, 2.6],
    [12, 67, 1.3, 1.7, 0.9],
    [-22, 82, 1.5, 2, 2],
    [-6, 88, 1.3, 1.8, 1.3],
    [31, 92, 1.4, 1.9, 0.4],
    [-50, 422, 1.4, 1.9, 2.2],
    [-36, 432, 1.5, 2, 0.7],
    [32, 394, 1.3, 1.8, 1.6],
    [20, 408, 1.4, 1.9, 2.8],
    [26, 451, 1.3, 1.7, 0.3],
  ])
    m.prop('reeds', x, s, w, h, w, yaw)

  dress(m)

  // The machines' lookouts, each with a ladder: over the flow, on the headland, and above the fields.
  m.prop('lookout', -34, 20, 3.4, 5.4, 3.4, 2.2)
  m.prop('lookout', 42, 244, 3.4, 6.2, 3.4, -1.9)
  m.prop('lookout', -22, 316, 3.4, 5.6, 3.4, 2.6)

  // What can be found, each where it makes sense.
  // Alarm posts, out on open ground on the far side from the lane.
  m.cache([-34, 156, 'Alarm', 0], [-82, 272, 'Alarm', 0])
  m.cache(
    // A shield drone down at the edge of the causeway, a crate spilled from the transport, a cell by the pump.
    [4.4, 30, 'Repair', 5],
    [-11, 95, 'Upgrade', 1],
    [36, 83.35, 'Cell', 0, 3.4],
    // On the decks of the lookouts.
    [-34, 20, 'Upgrade', 19, 7],
    [42, 244, 'Upgrade', 9, 8],
    [-22, 316, 'Upgrade', 16, 7],
    // A cache on the cliff side of the cutting, and one in the lee of the head dyke.
    [58, 178, 'Upgrade', 24],
    [-20, 246, 'Cell', 0],
    // On top of the tor, and the Lift drone that came down on the cliff ledge.
    [4, 204, 'Upgrade', 20],
    [74, 222, 'Repair', 13],
    // A bench in the lee of the longhouse, and a crate on the longhouse's floor.
    [16, 274, 'Build', 9],
    [16, 280.4, 'Upgrade', 17, 3],
    // A repair drone at the lip of the hollow, and a cell inside the stone ring.
    [-44, 346, 'Repair', 3],
    [18, 424, 'Cell', 0],
  )
  // Heather and gorse on the dry ground by the flow's pools, where the peat stalkers lie as cushions among them.
  // Set last so the seeds of the props before them do not change.
  for (const [x, s, w, h, yaw] of [
    [-25.5, 22.5, 2.1, 0.7, 0.6],
    [-21.5, 31, 1.9, 0.66, 2.2],
    [-24.5, 28.5, 1.7, 0.6, 1.3],
    [9.5, 67.5, 2.2, 0.74, 2.9],
    [14.5, 72.5, 1.9, 0.68, 0.9],
    [10, 73, 2, 0.7, 1.8],
    [-14.5, 75, 2, 0.7, 0.3],
    [-11, 71.5, 2.2, 0.76, 2.6],
    [-7, 75, 1.8, 0.62, 1.5],
  ])
    m.prop('heather', x, s, w, h, w, yaw)
  m.camp(
    // The flow: stalkers in the peat beside the causeway, hunters over the bog, the harvester at the pump.
    [-23, 25, 'Peat'],
    [12, 70, 'Peat'],
    [-11, 76, 'Peat'],
    [-22, 66, 'Hunter', 3],
    [28, 70, 'Harvester'],
    [10, 102, 'Crawler', 3],
    // The cutting: a pack coming down it, and hunters on the ridge above.
    [21, 148, 'Crawler', 4],
    [0, 158, 'Hunter', 3],
    // The headland: nesters on the cliff and the ledge, hunters on the heath, crawlers at the tor.
    [62, 196, 'Nester', 2],
    [74, 216, 'Nester'],
    [30, 230, 'Hunter', 4],
    [16, 214, 'Crawler', 3],
    // The fields: crawlers in the walls of the lane and the fold, the harvester, a pack in the fold.
    [-3, 275.6, 'Wall', 1, -0.865],
    [-44, 290.4, 'Wall', 1, -1.492],
    [-10, 340, 'Wall', 1, 1.493],
    [4, 286, 'Harvester'],
    [-44, 324, 'Crawler', 4],
    // Two pockets off the way: hunters over a wreck by the cliff, crawlers at the back of the head dyke.
    [58, 182, 'Hunter', 3],
    [-24, 242, 'Crawler', 3],
    // The lip of the hollow.
    [-20, 352, 'Crawler', 3],
  )
  approach(m)
  barrow(m)
  cavern(m)
  strippings(m)
  m.grass = [...moorGrass, ...[drove, steading, gully].flatMap((way) => verge(m, moorGrass, way))]
  return m.finish()
}

// Where a wall course is set: on the ground at its middle, or lower where the ground falls away under one end,
// so its footing (0.45 m deep) still meets the ground all along it. The stones themselves are laid to the ground.
function footing(m: Landscape, x: number, s: number, len: number, yaw: number) {
  let low = Infinity
  for (const t of [-0.5, -0.25, 0, 0.25, 0.5])
    for (const k of [-0.55, 0.55])
      low = Math.min(
        low,
        m.ground(x + Math.sin(yaw) * t * len + Math.cos(yaw) * k, -(s + Math.cos(yaw) * t * len - Math.sin(yaw) * k)),
      )
  return Math.min(m.ground(x, -s), low + 0.4)
}
// A run of dry-stone wall from one point to another, one course of about three metres for each height given; a
// height of 0 is a course that has fallen, and a spill of its stones lies where it stood.
function wall(m: Landscape, x: number, s: number, x1: number, s1: number, heights: number[]) {
  const len = hypot(x1 - x, s1 - s),
    n = heights.length,
    yaw = atan2(x1 - x, s1 - s)
  heights.forEach((h, i) => {
    const t = (i + 0.5) / n,
      cx = x + (x1 - x) * t,
      cs = s + (s1 - s) * t
    if (h) m.prop('dyke', cx, cs, 1.1, h, len / n + 0.03, yaw, true, footing(m, cx, cs, len / n, yaw))
    else m.prop('stones', cx, cs, 1, 1.1, 2.6, yaw)
  })
}
// The old grave on the west moor, in its ring of stones, its door to the road. The company's surveyors have pinned it
// out, and what they sent to open it has not got in.
function barrow(m: Landscape) {
  const [x, s] = [-92, -78]
  m.prop('tomb', x, s, 15, 3.5, 15, -1.5708)
  for (let i = 0; i < 9; i++) {
    const a = 0.35 + (i / 9) * 6.283,
      u = x + Math.cos(a) * 14.5,
      v = s + Math.sin(a) * 14.5
    // Every third is not one of the ring at all.
    if (i % 3 === 2) m.camp([u, v, 'Stone', 1, Math.atan2(-Math.cos(a), -Math.sin(a))])
    else m.prop('menhir', u, v, 1.3, 2.3 + ((i * 7) % 5) * 0.28, 0.75, 1.5708 - a, true)
  }
  m.prop('stake', x + 17, s + 7, 1, 1.6, 5, 0.4)
  m.prop('stake', x + 18, s - 7, 1, 1.6, 5, 2.6)
  m.cache([x - 1.6, s, 'Upgrade', 11], [x - 11, s + 2, 'Cell', 0])
  m.camp([x + 21, s, 'Golem'], [x + 4, s - 18, 'Hunter', 3])
}
// The hollow tor out on the level ground over the sea (cave.ts), its mouth to the road and a narrow way out behind.
// The ground is levelled under it, and trodden to the mouth and from the back.
function cavern(m: Landscape) {
  const [x, s, yaw] = [-88, 175, -1.45],
    at = (u: number, v: number) =>
      [x + u * Math.cos(yaw) - v * Math.sin(yaw), s - u * Math.sin(yaw) - v * Math.cos(yaw)] as const,
    // As surveyed, before the high ground is levelled off (`cap`).
    high = (u: number, v: number, x = at(u, v)[0], y = m.ground(x, -at(u, v)[1])) =>
      y > m.cap ? m.cap + (y - m.cap) / 0.14 : y,
    y = high(0, 0),
    knot = (u: number, v: number, r: number, h = y): Knot => [...at(u, v), h, r]
  m.spur(6, knot(-10, 0, 19), knot(10, 0, 19))
  m.spur(
    5,
    knot(9, 34, 3, high(9, 34)),
    knot(8.6, 20, 4),
    knot(3, 0, 4),
    knot(12.3, -19, 3),
    knot(13, -27, 3, high(13, -27)),
  )
  m.prop('cave', x, s, CAVE.w, CAVE.h, CAVE.d, yaw)
  m.cache(
    [...at(-11.3, -1.8), 'Upgrade', 4, CAVE.shelf + 0.05],
    [...at(1.4, 1.6), 'Upgrade', 14, CAVE.h + 0.1],
    [...at(3.2, -10.7), 'Cell', 0],
  )
  m.camp([...at(-2, -1), 'Listener'], [...at(4, 25), 'Hunter', 3])
}
// The company's newer workings, each off the way with open ground all round it, its cut peat stacked ready to be taken
// (cover from what it throws) and its marker lamps out over the next ground. Set last: the camps and the seeds of the
// props before them do not change.
function strippings(m: Landscape) {
  const blocks = (x: number, s: number, yaw: number) => m.prop('turf', x, s, 1.8, 1.2, 1.8, yaw, true)
  const stakes = (...at: [number, number][]) => at.forEach(([x, s]) => m.prop('stake', x, s, 0.2, 1.5, 1.2, x * 0.7))

  // The drover's grazing, where the road comes down to the bog: the first one met. The brow of the hill stands between
  // it and the arrival, and it comes into view as the road goes over. Its lamps run on down to the old field wall.
  m.scars.push([-18, -14, 11, 9, 1])
  blocks(-10.5, -19, 0.4)
  blocks(-25, -19.5, -0.5)
  stakes([-22, -4], [-27, -1], [-20, 1])
  // The headland, inside the ground staked out beyond the pump.
  m.scars.push([53, 220, 10, 9, 1])
  blocks(47, 214.5, 0.2)
  blocks(60, 227.5, -0.6)
  // The hill over the fold. The fields' own turf bank is up here, and the harvester has cut on from it; the lamps run
  // down towards the sheepfold. It stands far enough back for the brow to hide the guardian's ground from it.
  m.scars.push([-94, 312, 13, 11, 1])
  m.prop('gouge', -107, 314, 12, 0.25, 10, -1.5708)
  blocks(-99, 302.5, 0.3)
  blocks(-98, 321.5, -0.3)
  blocks(-86.5, 318, 0.7)
  stakes([-81, 311], [-74, 315], [-67, 312], [-61, 314])
  m.camp([-18, -14, 'Harvester'], [53, 220, 'Harvester'], [-94, 312, 'Harvester'])
}
// The droving road, the drover's house and the gully.
function approach(m: Landscape) {
  // The road's walls, and what was left beside it.
  wall(m, 1, -98, 11, -76, [1.2, 1.2, 1, 0, 1.1, 1.2, 0.8, 0])
  wall(m, 28.5, -80, 18, -53, [0.9, 1.2, 1.2, 1.1, 0, 0, 1.2, 1, 0.8])
  m.prop('cart', 23, -96, 1.8, 1.25, 3.4, 0.7, true)
  m.prop('rock', 17.5, -44, 2.6, 1.6, 2.2, 0.8, true)
  m.prop('turf', 0.5, -29, 1.2, 1, 3, 0.4, true)
  // The house and its yard wall.
  m.prop('gutted', -62, -52, 9, 3.2, 5.6, 0.5, true)
  wall(m, -52, -40, -62, -39, [1.2, 1.1, 0.8])
  wall(m, -44, -69, -38, -64, [1.1, 0, 1])
  m.prop('cart', -50, -46, 1.8, 1.25, 3.4, 1.2, true)
  m.prop('well', -46, -56, 3, 1.08, 3, 0.2, true)
  // At the head of the gully: cut turf, bones and a wreck half in the bank.
  m.prop('turf', -84, 2, 1.2, 1, 3, 0.2, true)
  m.prop('turf', -81, 6, 1.2, 0.9, 2.6, 0.7, true)
  m.prop('bones', -76, -5, 1.2, 0.6, 3.2, 2)
  for (const [x, s, w] of [
    [-20, -80, 2],
    [-36, -60, 2.2],
    [26, -64, 1.9],
    [-60, 34, 2.1],
    [6, -74, 1.8],
  ])
    m.prop('heather', x, s, w, 0.7, w, x)
  m.cache([-62.2, -51.6, 'Upgrade', 12, 3], [-52, -55, 'Repair', 2], [-84, -4, 'Upgrade', 6], [-86, 8, 'Cell', 0])
  m.camp([-2, -50, 'Hunter', 2], [-50, -52, 'Crawler', 4], [-60, -44, 'Hunter', 2], [-78, 2, 'Crawler', 3])

  // The open moor, for whoever leaves the road: something to see from the way at every stretch, and something at it.
  // The machines' own watch, out where the road cannot see it.
  m.prop('lookout', -100, -106, 3.4, 6, 3.4, 0.6)
  m.prop('lookout', -114, 55, 3.4, 5.6, 3.4, -1.1)
  m.prop('lookout', -82, 242, 3.4, 6.2, 3.4, -1.4)
  // Crofts nobody has lived in since.
  m.prop('gutted', 42, -64, 9, 3.4, 6, 0.8, true)
  m.prop('gutted', -109, 35, 9, 3.5, 6, 2, true)
  m.prop('gutted', -54, 157, 9, 3.4, 6, 2.4, true)
  m.prop('well', -98, 37, 3, 1.08, 3, 0.2, true)
  m.prop('cart', -44, 163, 1.8, 1.25, 3.4, 0.5, true)
  m.prop('cart', -57, -90, 1.8, 1.25, 3.4, 0, true)
  // Transports that never got as far as the road.
  m.prop('crash', 35, -93, 7, 3, 12, 0, true)
  m.prop('crash', -109, 138, 7, 3, 12, 0.8, true)
  m.prop('crash', -111, 272, 7, 3, 12, 2.4, true)
  m.prop('hulk', -90, 214, 3.2, 1.75, 3.2, 0, true)
  m.prop('boat', -44, 14, 1.7, 0.9, 4.6, 2.8, true)
  for (const [x, s, yaw] of [
    [-119, -19, 0.4],
    [-51, 85, 1.2],
    [46, 146, 2],
    [49, 34, 0.9],
    [-119, 298, 1.6],
    [30, 322, 0.3],
    [23, 86, 1.1],
  ])
    m.prop('cairn', x, s, 1.5, 1.4, 1.4, yaw)
  m.cache(
    [-100, -106, 'Upgrade', 13, 7],
    [-114, 55, 'Upgrade', 21, 7],
    [-82, 242, 'Upgrade', 5, 8],
    [42, -64, 'Upgrade', 25, 3],
    [-54, 157, 'Upgrade', 10, 3],
    [-109, 35, 'Scrap', 0, 3],
    [41.5, -92, 'Repair', 0],
    [-100, 137, 'Repair', 11],
    [-102, 273, 'Repair', 15],
    [-114, -19, 'Cell', 0],
    [-37, 9, 'Cell', 0],
    [-55, 85, 'Scrap', 0],
    [-84, 209, 'Cell', 0],
    [-114, 298, 'Scrap', 0],
    // Benches that sell: an upgrade for cells, room for a drone for scrap.
    [-60, -84, 'Tune', 0],
    [49, 29, 'Tune', 18],
    [-98, 26, 'Slot', 0],
    [47, 141, 'Tune', 2],
    [-92, 224, 'Tune', 31],
    [50, 305, 'Tune', 9],
  )
  m.camp(
    [-92, -100, 'Hunter', 3],
    [44, -100, 'Crawler', 3],
    [48, -54, 'Hunter', 2],
    [-62, -92, 'Crawler', 3],
    [-104, 48, 'Hunter', 3],
    [-112, 24, 'Crawler', 4],
    [-62, 150, 'Crawler', 4],
    [-98, 146, 'Harvester'],
    [-84, 200, 'Crawler', 3],
    [-74, 236, 'Hunter', 4],
    [-98, 266, 'Crawler', 4],
    [-110, 292, 'Hunter', 3],
    [44, 300, 'Nester'],
  )
}

// What grows where, stretch by stretch, for the grass planted in moorGrass.ts:
//   0–45 m, the moraine: short grass on the verges, tussock and rush round the two black pools, heather up the
//     moraine to either side, the drowned cart's pool bare to its bank.
//   45–100 m, the cut banks: rush and tussock on the causeway's verges and at every pool's bank; short grass on
//     the bank tops round the clamps and the shieling; the cut faces themselves bare peat.
//   100–135 m, the pump and the drain: bare peat where the harvester stripped it; long grass on the drain's
//     banks and round the boat; rush where the transport lies in the wet.
//   135–185 m, the cutting: short grass along the road's two verges, heather and bent grass on the rim, the
//     banks too steep to hold more than a fringe at their foot.
//   185–260 m, the headland: heather and short wind-cut grass over the heath, tufts at the feet of the tor's
//     boulders and the cairn; thrift-pink at the cliff edge.
//   260–345 m, the fields: long grass in the lane at the feet of its walls, meadow in the old fields, bare grey
//     ground where the in-field is stripped.
//   345–405 m, the march and the lip: tussock along the march dyke, short grass on the
//     way down.
//   405–505 m, the hollow: rush at the pools, but the guardian's floor is bare black peat, grey where it is
//     stripped; only the edges of the hollow and the notch to the gate keep a little grass.
export const moorCover = [
  [0, 45, 'short grass on the verges, tussock and rush at the pools, heather on the moraine'],
  [45, 100, 'rush and tussock at the pools and causeway, short grass on the bank tops, bare cut faces'],
  [100, 135, 'bare stripped peat, long grass on the drain banks and round the boat'],
  [135, 185, 'short grass verges, heather on the rim'],
  [185, 260, 'heather and short grass on the heath, tufts at the stones'],
  [260, 345, 'long grass at the walls, meadow in the fields, bare where stripped'],
  [345, 405, 'tussock along the march dyke and at the lip'],
  [405, 505, 'rush at the pools, bare black peat on the floor, a little grass at the edges'],
] as const

// The moor walked scene by scene. Each stretch has something in front, something to look at, and a reason to
// step off the way. The old life of the place, the turf-cutters' and the farmers', is wall and clamp and
// shieling; over it lies the machines' work: their marker lamps round the next ground to be stripped, all
// of it running in towards the hollow.
function dress(m: Landscape) {
  const stake = (x: number, s: number, yaw = 0) => m.prop('stake', x, s, 0.2, 1.5, 1.2, yaw)

  // --- 1. Where the moor begins, 0–45 m. ---
  // An old field wall across the foot of the moraine, broken where the way goes through it, each run sinking
  // lower as it goes out onto the wet, its ends slumped into spills of stone.
  wall(m, -34, 2, -7.5, 9.5, [0.8, 1, 1.2, 1.25, 1.2, 1.2, 1.1, 0.9, 0])
  wall(m, 7.5, 10, 30, 4, [0, 0.9, 1.1, 1.2, 1.2, 1.1, 0, 0.7])
  // A fence that once kept stock off the bog runs from the moraine down to the east pool and stops at its edge,
  // its posts leaning and its wire down: the rest of it is under the water.
  m.prop('fence', 32, 16.5, 0.3, 0.5, 15, atan2(26 - 38, 21 - 12))
  // A cart that went into the west pool with its load and stayed there.
  m.prop('cart', -17, 26, 1.8, 1.25, 3.4, 0.9, true, m.ground(-17, -26) - 0.2)
  // A stag lay down between the pools and was not moved.
  m.prop('bones', 9, 45, 1.2, 0.6, 3.2, 0.5)

  // --- 2. The cut banks, 45–100 m. ---
  // Clamps of turf left drying on the bank tops behind the faces they were cut from.
  m.prop('turf', -37, 40, 1.2, 1, 3, 0.1, true)
  m.prop('turf', -38, 63, 1.2, 1.1, 3.4, -0.1, true)
  m.prop('turf', -36.5, 93, 1.2, 0.9, 2.6, 0.15, true)
  // The cutters' shieling between the banks: roofless, its gable still standing to the west, a door to the
  // flow. From the stub of the door jamb to the north wall, to the gable's shoulder, to its head.
  m.prop('dyke', -41.55, 77.3, 0.9, 1.9, 1.6, 0, true)
  m.prop('dyke', -41.55, 79, 0.9, 2.9, 1.8, 0, true)
  m.prop('dyke', -41.55, 80.7, 0.9, 1.9, 1.6, 0, true)
  m.prop('dyke', -39.9, 81.05, 0.9, 1.4, 2.2, 1.5708, true)
  m.prop('dyke', -38.2, 81.05, 0.9, 0.8, 1.2, 1.5708, true)
  m.prop('dyke', -39.5, 76.95, 0.9, 1.1, 3.2, 1.5708, true)
  m.prop('dyke', -37.95, 77.9, 0.9, 0.9, 1.9, 0, true)
  m.prop('dyke', -37.95, 80.6, 0.9, 0.6, 0.9, 0, true)
  m.prop('stones', -36.3, 81.4, 1, 0.9, 2.2, 1.5708)
  m.prop('turf', -35, 84, 1.2, 0.9, 2.4, 0.4, true)
  // What is left of the posts that marked the causeway's edge for the carts, on its west side.
  m.prop('fence', -2, 78.1, 0.3, 0.5, hypot(11, 24), atan2(11, 24))
  // The machines have staked out the east side of the flow, round the pools, from where they are stripping now.
  for (const [x, s] of [
    [24, 42],
    [29, 46],
    [33, 51],
    [35, 57],
    [34, 63],
  ])
    stake(x, s, x * 0.7)

  // --- 3. The pump and the drain, 100–135 m. ---
  // The bog was a lough; the pump has drunk it. A boat lies where its shore was.
  m.prop('boat', 46, 72, 1.7, 0.9, 5, 0.3, true)
  // A harvester that stopped in the peat north of the flow and sank to its rim, the black blocks it cut still
  // stacked beside it on their skid: up the blocks and onto its back.
  m.prop('hulk', 26, 104, 3.2, 1.75, 3.2, 0.5, true)
  m.prop('turf', 26 + 3 * Math.cos(0.5), 104 - 3 * Math.sin(0.5), 1.8, 1.2, 1.8, 0.5, true)
  // The machines' marker lamps, straight from the bog pump over the ridge to the headland pump.
  for (const s of [110, 134, 158, 182]) stake(37 + ((s - 85.5) * 10) / 115.3 + 1.1, s, 0.09)

  // --- 4. The cutting, 135–185 m. ---
  // Boulders on the west rim, each a jump above the last: from the top, the whole flow behind.
  m.prop('rock', 6, 127.5, 2.4, 1.3, 2.2, 0, true)
  m.prop('rock', 3.4, 127.8, 2.2, 2.5, 2.2, 0, true)
  m.prop('rock', 0.6, 128.1, 2.4, 3.7, 2.4, 0, true)
  m.prop('tree', -6, 123.5, 0.5, 4.6, 0.5, -0.9, true)
  m.prop('heather', -2, 131, 2, 0.7, 2, 1.1)
  // A clamp of turf at the foot of the cutting, never carted home; the cart that should have taken it stands
  // at the cutting's head. Stones down off the bank, and two drones that fell in the last fight up the road.
  m.prop('turf', 7, 117, 1.2, 1, 3.2, 0.2, true)
  m.prop('cart', 21, 183, 1.8, 1.25, 3.4, 0.3, true)
  m.prop('rock', 14.8, 143, 1.2, 0.7, 1, 0.5, true, footing(m, 14.8, 143, 1, 0.5))

  // --- 5. The headland, 185–260 m. ---
  // A head wall up the heath to the west, dying out into the hill.
  wall(m, -36, 214, -14, 226, [1.2, 1.2, 1.1, 0, 1, 0.8, 0, 0])
  // The old cliff fence, leaning out over the drop.
  m.prop('fence', 66, 215, 0.3, 0.5, 48, 0.02)
  // The next ground to be stripped round the headland pump, staked.
  for (const [x, s] of [
    [54, 212],
    [57, 220],
    [53, 228],
    [45, 229],
  ])
    stake(x, s, s * 0.1)

  // --- 6. The fields, 260–345 m. ---
  // The stones cleared from the west field, piled where its walls meet: the top looks over the whole fold.
  m.prop('rock', -50, 275, 3.2, 1.3, 2.6, 0.3, true)
  m.prop('rock', -52.8, 277.8, 2.6, 2.3, 2.4, 0.9, true)
  // A cart left by the west field's wall, and a clamp of turf by the longhouse door.
  m.prop('cart', -40, 285.5, 1.8, 1.25, 3.4, 1.5, true)
  m.prop('turf', 10.5, 278, 1.2, 1, 3, -0.15, true)
  // The west field is next: staked round, inside its walls.
  for (const [x, s] of [
    [-33, 272],
    [-36, 285],
    [-48, 288],
    [-55, 285],
    [-55, 274],
  ])
    stake(x, s, x * 0.3)

  // A round sheepfold out in the fold, its mouth to the way and one length of it down.
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      x = -50 + 4.2 * Math.cos(a),
      s = 310 + 4.2 * Math.sin(a),
      yaw = atan2(-Math.sin(a), Math.cos(a))
    if (i === 0) continue
    if (i === 5) m.prop('stones', x, s, 1, 1.1, 2.6, yaw)
    else m.prop('dyke', x, s, 1, 1.25, 3.25, yaw, true, footing(m, x, s, 3.25, yaw))
  }

  // --- 8. The hollow, 405–505 m. ---
  // The floor stripped grey round where the guardian lies.
  m.scars.push([-8, 412, 12, 10, 1], [-30, 440, 8, 6, 1])
  stake(-50, 405.5, 1.4)
  stake(38, 415, 1.6)
  stake(26, 385, 0.9)
  stake(-32, 443, 2.4)
  // A harvester gone down in the west pool, and what came here before: bones on the floor of the hollow.
  m.prop('hulk', -44, 428, 3.2, 1.75, 3.2, 2, true)
  m.prop('bones', -34, 392, 1.3, 0.6, 3.4, 1.2)
}
