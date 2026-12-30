import { Bot, Up } from '../game/ids'
import { laneFlowers, villageGrass } from './villageGrass'
import { Landscape, type Knot } from '../ui/map'
import { verge } from './verge'

// The road down from the hill, and the lane up to the croft above the village.
const road: Knot[] = [
  [3, -22, 3.3, 9],
  [1.5, -10, 2, 10],
  [0, 0, 1.2, 12],
]
const upper: Knot[] = [
  [-27, 51, 3.6, 2.5],
  [-30, 50, 4, 3],
  [-35, 47, 5.4, 3.5],
  [-47, 42, 7.2, 12],
]
// The track from the croft's door up to the old ring fort, and the ground levelled for it and for its covered way.
const track: Knot[] = [
  [-54.5, 42.5, 7.2, 2],
  [-58.5, 43.8, 9, 2],
  [-60.5, 47, 25.3, 2.6],
  [-62, 51, 25.3, 3],
]
// The slip down to the harbour, off the grass south of the houses.
const slip: Knot[] = [
  [25, 3, 1.9, 3],
  [27.5, -8, 1.7, 2.6],
  [28, -17, -0.9, 2.6],
  [30.5, -25, -3.7, 3],
  [34, -29, -3.95, 4],
]

// The old fishing village. The bell is visible over the right roofs on the
// way in. Past the well, the path bends west into the lee of the church
// before climbing up the cutting. The eastern cliff edge is a second view
// of the harbour, while the burn behind the two western houses ends in a tarn.
export function village() {
  const m = new Landscape(
    0,
    [
      ...road.slice(0, -1),
      [0, 0, 1.2, 17],
      [0, 12, 1, 20],
      [1.4, 21, 0.92, 22],
      [3.2, 32, 0.85, 25],
      [1.5, 39, 0.98, 29],
      [-4.5, 48, 1.5, 26],
      [-6.3, 57, 2.2, 23],
      [-5.8, 65, 2.4, 22],
      [-3, 73, 3.35, 17],
      [0.4, 84, 5.2, 12],
      [1, 94, 6.1, 8],
    ],
    [1, 94],
  )

  // Each section is measured west to east. Level, wide shelves under the
  // crofts. The steepest part of the harbour cliff faces the broken gable.
  // prettier-ignore
  m.sculpt(
    [-132,-108,-84,-56,-42,-34,-30,-24,-18,-16,-10, -6,  0,  6, 12, 18, 22, 26, 30, 34, 38, 42, 48, 64],
    [
      // The land is an island: past the mountains it falls to the sea on every side.
      [-92, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14],
      [-74,-14,-14, 18, 28, 29, 30, 26, 21, 18, 15, 12,  8,  5,  7, 10, 12,  9,  3, -4,-12,-14,-14,-14,-14],
      [-48,-14,-14, 18, 28, 29, 30, 26, 21, 18, 15, 12,  8,  5,  7, 10, 12,  9,  3, -4,-12,-14,-14,-14,-14],
      [-26,-14,-14, 32, 18, 23, 14, 12, 13,  8,  7,  4,3.8,  3,4.2,5.6,6.2,  6,1.2, -5,-10,-14,-14,-14,-14],
      [-14,-14,-14, 26, 27, 16, 10,  9,7.8,4.4,3.8,2.9,2.5,2.2,  2,2.6,3.6,4.1,2.4,  1, -4,-12,-14,-14,-14],
      [-4,-14,-14, 24, 29, 12,6.2,5.4,2.8,1.8,1.7,1.5,1.4,1.5,1.4,1.3,1.6,1.8,2.1,2.3,1.5, -5,-14,-14,-14],
      [2,-14,-14, 30, 34, 16,5.8,3.3,2.3,1.4,1.3,1.3,1.2,1.2,1.3,1.2,1.4,1.6,2.3,  3,2.6,1.5,-11,-14,-14],
      [8,-14,-14, 21, 31, 17,5.3,2.1,1.4,1.1,1.2,1.2,1.2,1.1,1.1,1.2,1.2,1.7,2.1,2.4,1.4,0.4, -7,-14,-14],
      [12,-14,-14, 18, 28, 13,4.7,1.5,0.5,0.9,1.1,1.2,1.1,  1,1.1,1.2,1.2,1.4,1.6,1.7,1.2,0.3, -6,-14,-14],
      [18,-14,-14, 22, 22, 11,3.7,0.5,-.7,0.4,  1,  1,  1,0.9,1.1,1.2,1.2,1.5,2.2,1.6,0.7, -2,-10,-14,-14],
      [24,-14,-14, 27, 18,9.2,4.1,1.4,0.3,0.9,  1,  1,  1,0.9,  1,1.1,1.3,1.6,1.8,1.3,0.2, -7,-13,-14,-14],
      [30,-14,-14, 34, 17,8.2,4.6,2.4,1.6,1.2,1.1,  1,  1,0.9,0.8,  1,  1,1.3,1.6,1.4,0.5, -5,-13,-14,-14],
      [36,-14,-14, 38, 22,8.9,3.2,1.9,1.4,1.4,1.3,1.1,  1,0.9,0.9,  1,  1,1.1,1.3,1.9,0.9,0.6, -9,-14,-14],
      [42,-14,-14, 42, 21, 12,4.3,2.1,1.4,1.4,1.4,1.3,1.2,1.2,1.1,  1,1.1,1.6,  2,1.7,  1, -1,-10,-14,-14],
      [48,-14,-14, 41, 29, 13,6.3,3.3,1.5,1.5,1.5,1.7,1.5,1.6,1.7,1.7,1.7,  2,2.3,1.3, -6,-12,-14,-14,-14],
      [54,-14,-14, 31, 28, 14,5.5,4.7,2.9,2.3,2.3,2.3,2.1,1.9,1.8,1.8,1.8,2.1,1.6,0.5,-10,-14,-14,-14,-14],
      [60,-14,-14, 25, 23, 17,9.5,6.7,3.3,2.4,2.4,2.4,2.2,2.3,2.4,  2,  2,2.9,2.1,0.2, -7,-14,-14,-14,-14],
      [66,-14,-14, 28, 31, 24, 12,8.9,4.4,2.5,2.5,2.5,2.5,2.5,2.5,2.5,3.3,4.1,1.8, -7,-11,-14,-14,-14,-14],
      [70,-14,-14, 36, 35, 19, 14,  8,5.4,3.8,3.7,3.3,2.8,2.6,2.6,2.7,5.4,3.5, -3,-12,-14,-14,-14,-14,-14],
      [76,-14,-14, 42, 29, 23, 11,  9,5.8,4.9,4.7,4.3,3.9,3.5,3.4,3.9,7.8,5.9, -5,-14,-14,-14,-14,-14,-14],
      [84,-14,-14, 39, 27, 31, 18, 11,7.1,6.8,6.4,5.6,5.2,5.1,5.3,6.3, 13, 10,3.2, -9,-14,-14,-14,-14,-14],
      [90,-14,-14, 31, 37, 25, 17, 16, 11,9.5,8.8,6.5,6.1,  6,6.1,7.9, 20, 14,3.3,-11,-14,-14,-14,-14,-14],
      [96,-14,-14, 37, 40, 26, 24, 21, 19, 15, 12,7.4,6.2,6.1,6.2,8.1, 23, 19,7.3, -7,-14,-14,-14,-14,-14],
      [104,-14,-14, 29, 33, 36, 31, 25, 22, 22, 15, 10,7.3,6.8,7.2, 13, 18, 24, 11,  5, -7,-14,-14,-14,-14],
      [118,-14,-14, 30, 35, 25, 16, 19, 17, 18, 20, 12, 10,9.4, 11, 19, 13, 15, 18, 12,  5,-10,-14,-14,-14],
      [148,-14,-14, 33, 25, 22, 26, 24, 22, 29, 22, 28, 32, 21, 18, 23, 22, 17, 15, 11,  5, -2,-12,-14,-14],
      [156,-14,-14, 33, 25, 22, 26, 24, 22, 29, 22, 28, 32, 21, 18, 23, 22, 17, 15, 11,  5, -2,-12,-14,-14],
      [178, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14, -14],
    ],
  )
  // An island with the sea on every side: a level heath over the village to the west, cliffs all round, and the gate out
  // on a head of its own.
  m.cap = 7.4
  m.bounds = { from: 89, west: -80, south: -30, neck: 12 }
  m.spur(5, ...road)
  m.spur(4, ...upper)
  m.spur(5, ...slip)
  m.spur(3, [-66, 62, 25.3, 15], [-65, 63, 25.3, 15])
  m.spur(6, [-56, 73.9, 25.3, 7.5], [-43.5, 68, 25.3, 5])
  m.spur(2.4, ...track)
  // The ground the gate stands on is levelled from flank to flank.
  m.spur(4, [-5, 94, 6.1, 3], [7, 94, 6.1, 3])
  m.pools = [[-24, 18, 9.8, 10.6, 0.51]]
  m.scars = [[7, 91, 20, 21, 1]]
  m.cliffs = [
    [-14, 36],
    [10, 40],
    [25, 36],
    [39, 41],
    [52, 32],
    [76, 24],
    [96, 29],
    [118, 37],
  ]

  // The crofts look into the lane. Leave their thresholds and the cart shafts open.
  m.prop('cottage', -10.6, 7.5, 8.3, 4.25, 6.8, -0.48, true)
  m.prop('cottage', 11.6, 13.2, 8.4, 4.55, 6.4, 0.64, true)
  m.prop('cottage', -10.7, 24.2, 7.7, 3.9, 6.1, -1.05, true)
  m.prop('cottage', 14.4, 35.7, 9.3, 4.4, 7.4, 0.72, true)
  m.prop('gutted', -19.3, 42.7, 9, 3.5, 6, -0.78, true)
  m.prop('cottage', -15.9, 59.6, 9.2, 4.2, 7, -1.13, true)
  m.prop('gutted', 12.5, 53.1, 10.4, 4.1, 6.8, 0.36, true)
  m.prop('belfry', 4.6, 65.4, 6.6, 14.3, 6.6, 0.21, true)
  m.prop('well', -2.35, 32.7, 3, 1.08, 3, 0.25, true)
  m.prop('cart', 7.6, 23.7, 1.78, 1.22, 3.74, 0.17, true)
  m.prop('cart', -11.5, 40.7, 2.1, 1.3, 3.18, -0.19, true)
  // Wind off the inlet has taken the crown of the last tree in the cut.
  m.prop('tree', -5.7, -3.5, 0.55, 6.3, 0.55, -0.6, true)
  m.prop('tree', 6.8, -1.2, 0.67, 6.8, 0.67, 0.31, true)
  m.prop('tree', -21.6, 3.4, 0.48, 5.2, 0.48, 0, true)
  m.prop('tree', -6.9, 15.6, 0.42, 5.15, 0.42, 0, true)
  m.prop('tree', -17.5, 32.7, 0.52, 6.4, 0.52, 0, true)
  m.prop('tree', 21.4, 24, 0.6, 7.6, 0.6, 0, true)
  m.prop('tree', 6.7, 41.2, 0.54, 6.15, 0.54, 0, true)
  m.prop('tree', -15, 49.6, 0.48, 4.55, 0.48, 0, true)
  m.prop('tree', 14.7, 63.4, 0.45, 5, 0.45, 0, true)
  m.prop('tree', -12.9, 71.5, 0.49, 7.8, 0.49, 0, true)
  m.prop('tree', -6.3, 83.6, 0.39, 5.6, 0.39, 0, true)

  // Broken sheepfold west of the lane and a paddock with an open gate
  // below the bell. Each run ends short of a path, a foundation or the shore.
  m.prop('rail', 4.4, 6.3, 0.18, 0.99, 4.4, 0.14, true)
  m.prop('rail', 5.02, 10.7, 0.2, 1.08, 4.5, 0.14, true)
  m.prop('dyke', -22.2, 30.95, 0.97, 1.23, 4.1, -0.14, true)
  m.prop('dyke', -22.95, 35, 1.03, 1.1, 4.2, -0.22, true)
  m.prop('dyke', -9.1, 33.2, 0.92, 0.95, 4.8, 0.04, true)
  m.prop('dyke', 22.3, 33.8, 1.06, 1.17, 6, 0.018, true)
  m.prop('dyke', 22.1, 39.8, 1.03, 1.22, 6.1, -0.085, true)
  m.prop('dyke', 19.7, 43.1, 1.01, 1.24, 4.67, -1.47, true)
  m.prop('dyke', 12.4, 43.47, 1.06, 1.16, 5.1, -1.52, true)
  m.prop('dyke', 1.7, 54.4, 0.98, 0.98, 4.6, -0.1, true)
  m.prop('dyke', 1.25, 58.9, 1.05, 1.09, 4.5, -0.1, true)
  m.prop('dyke', 7.2, 72.4, 0.91, 1.08, 6.3, -1.46, true)
  m.prop('dyke', 0.87, 72.75, 0.92, 0.92, 2.6, -1.56, true)
  m.prop('rail', -10.8, 76.5, 0.2, 1.05, 4.5, 0.19, true)
  m.prop('rail', -9.65, 81, 0.2, 1, 5, 0.31, true)
  m.prop('rock', -28.8, 6, 4.9, 2.4, 3.9, 0.61, true)
  m.prop('rock', -32.2, 18, 2.3, 1.05, 3.2, -0.18, true)
  m.prop('slab', 28.5, 10, 4.4, 2.1, 4.4, -0.9, true)
  m.prop('rock', 31, 31.7, 3, 1.42, 3.9, 0.7, true)
  m.prop('rock', -25.5, 56, 3.1, 1.8, 4, -0.6, true)
  m.prop('slab', -17.9, 77.7, 4.6, 2.2, 4, -0.24, true)
  m.prop('rock', 10.1, 80, 4.4, 1.8, 3.2, -0.69, true)
  m.prop('cairn', 24.9, 50, 1.58, 1.49, 1.32, -0.14)
  m.prop('heather', -23.7, 8.6, 2.7, 0.62, 1.7, 0.4)
  m.prop('heather', -17.6, 27, 1.8, 0.43, 1.9, -0.7)
  m.prop('heather', 6.2, 29.8, 1.65, 0.43, 1.5, -0.2)
  m.prop('heather', 25.3, 37.2, 2.8, 0.71, 2.3, 0.4)
  m.prop('heather', 16.6, 44.9, 1.41, 0.32, 1.92, -0.18)
  m.prop('heather', -21.7, 65.9, 2.3, 0.68, 2.1, 0.7)
  m.prop('heather', 9.5, 75.5, 2.15, 0.65, 1.4, -0.34)
  m.prop('heather', -7.6, 87.8, 2.55, 0.76, 2.22, -0.96)
  m.prop('skerry', 55, 47, 7.6, 16, 8.1, 0.66)
  m.prop('skerry', 50, 69, 4.7, 11.2, 6.3, -0.32)
  m.prop('skerry', 45, 73, 3.2, 8.4, 4.26, 0.3)
  m.prop('gate', 1, 94, 10, 6, 3, 0.06)
  m.cache(
    [0.86, 11.4, 'Repair', Bot.Gunner],
    [-2.4, 21.5, 'Build', Bot.Healer],
    [3.8, 35.9, 'Upgrade', Up.AimAssist],
    [-6.9, 68.7, 'Upgrade', Up.MoreDamage],
    // On the floors of the two houses that lost their roofs.
    [10.8, 54.8, 'Upgrade', Up.CriticalHits, 3],
    [-21.2, 41.9, 'Cell', 0, 3],
  )
  // The croft above the village: its house, its wall and the cart it never took down.
  m.prop('gutted', -50, 45, 9, 3.5, 6, 1.2, true)
  m.prop('cart', -40, 37.4, 1.78, 1.22, 3.74, 0.9, true)
  m.prop('dyke', -39, 49.5, 0.97, 1.2, 4.4, 1.3, true)
  m.prop('dyke', -45, 34.6, 0.97, 1.1, 4.4, 1.6, true)
  m.prop('cairn', -30, 50.5, 1.5, 1.4, 1.4, 0.3)
  m.prop('heather', -36, 41.5, 2.2, 0.66, 1.9, 0.4)
  m.cache([-46, 39, 'Upgrade', Up.BouncingShots], [-49.6, 45, 'Scrap', 0, 3])
  // Out along the shore on either side: a cart gone off the track with what it carried.
  m.prop('cart', -70, 14, 1.78, 1.22, 3.74, 2.1, true)
  m.prop('cairn', -66, -8, 1.5, 1.4, 1.4, 0.8)
  m.cache([-72, 18, 'Upgrade', Up.BetterCrates], [-68, -14, 'Cell', 0], [21, 15, 'Scrap', 0])
  // The harbour, under the cliff: the landing stage, and the one boat that did not get away.
  m.prop('jetty', 47.5, -29, 3, 0.3, 21, -1.5708, false, -3.85)
  m.prop('trawler', 50, -24.6, 4.8, 2.2, 13, 1.5708, false, -3.7)
  m.prop('boat', 33.2, -31, 1.7, 0.9, 4.6, 1.5, true)
  // At the foot of the slip, its shafts to the hill: it has to stand on the shelf, clear of the cliff.
  m.prop('cart', 29.5, -28.25, 1.78, 1.22, 3.74, 2.88, true)
  m.prop('cairn', 24, -3.5, 1.5, 1.4, 1.4, 0.8)
  m.cache([54.5, -24.6, 'Upgrade', Up.FasterFire, 10.4], [36, -27, 'Cell', 0])
  // The ring fort above the croft, its gate looking down at the track. The best of what is in it is in the round room under
  // the bank; there is a cell left on the wall-walk, and scrap on the floor of the bigger house.
  m.prop('ringfort', -66, 62, 27, 0.5, 27, -0.35)
  m.cache([-56.75, 75.3, 'Upgrade', Up.BiggerShots], [-77.6, 62, 'Cell', 0, 2.2], [-71.7, 60.1, 'Scrap', 0])
  m.grass = [...laneFlowers, ...villageGrass, ...[road, upper, slip].flatMap((way) => verge(m, villageGrass, way))]
  return m.finish()
}
