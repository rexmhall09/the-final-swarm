import { Area, Bot, Up } from '../game/ids'
import type { Plan } from './indoor'

const PI = Math.PI

// The server halls, drawn by hand. Metres east (x) and north (s) of the door the scavenger comes in by.
//
// The way in is over the goods dock, where the racks came in by the lorry load and some still stand uncrated, with
// the cage store beside it. Side rooms open off the halls: a battery store east of the Cold Rows, a spent annex the
// growth has filled west of the Taken Rows, and the watch room off the corridor.
//
// A low intake opens on the Cold Rows: a tall hall of racks in clean lineups, a catwalk along its east wall, and
// along its west side a wall of glass onto a farm of racks that runs on into the dark. The way turns west at the
// far end through the low chiller gallery, where the glass looks down the farm's aisles and the first growth has
// come up through the floor. North of it the Taken Rows: the same lineups eaten through, racks pushed over, a
// breach in the floor the growth rises out of, and the old battery bay on its plinth. A short corridor leads into
// the Heart Hall, where the halls themselves wait on their rails before the way out.
export const hallsPlan: Plan = {
  area: Area.Halls,
  route: [
    [-42, -53, 0, 8],
    [-10, -53, 0, 8],
    [0, -43, 0, 7],
    [0, 0, 0, 7],
    [0, 82, 0, 9],
    [-3, 92, 0, 7],
    [-48, 95.5, 0, 7],
    [-57, 104, 0, 7],
    [-58, 118, 0, 9],
    [-46, 134, 0, 9],
    [-52, 152, 0, 9],
    [-62, 166, 0, 8],
    [-62, 270, 0, 12],
  ],
  boss: [-62, 246],
  floors: [
    [-52, -72, 6, -34, 0, 14], // the goods dock
    [8, -66, 30, -40, 0, 10], // the cage store
    [6, -56, 8, -50, 0, 4.6], // its doorway
    [-6, -34, 6, -8, 0, 10], // the passage up from the dock
    [-6, -8, 6, 14, 0, 10], // intake
    [28, 40, 58, 72, 0, 10], // the battery store
    [26, 54, 28, 60, 0, 4.4], // its doorway
    [58, 62, 60, 68, 0, 4.4], // through to the cooling plant
    [60, 48, 96, 84, 0, 18], // the cooling plant
    [-118, 110, -94, 138, 0, 12], // the spent annex
    [-94, 119, -92, 125, 0, 5], // its doorway
    [-54, 174, -36, 194, 0, 10], // the watch room
    [-56, 181, -54, 187, 0, 4.6], // its doorway
    [-26, 14, 26, 86, 0, 16], // the Cold Rows
    [-6, 86, 6, 88, 0, 11], // through to the gallery
    [-66, 88, 6, 102, 0, 11], // the chiller gallery
    [-64, 102, -50, 104, 0, 11], // through to the Taken Rows
    [-92, 104, -32, 170, 0, 16, false], // the Taken Rows, drawn round its breach and its plinth
    [-44, 140, -32, 170, 1.4, 16], // the battery bay's plinth
    [-68, 170, -56, 198, 0, 13], // the corridor
    [-96, 198, -28, 262, 0, 20], // the Heart Hall
    [-68, 262, -56, 278, 0, 12], // the way out
    [-74, 10, -28, 86, 0, 16], // the farm behind the glass, seen and never reached
  ],
  tiles: [
    [-92, 104, -32, 116, 0, 16],
    [-92, 116, -86, 130, 0, 16],
    [-76, 116, -32, 130, 0, 16],
    [-92, 130, -32, 140, 0, 16],
    [-92, 140, -44, 170, 0, 16],
  ],
  pits: [[-86, 116, -76, 130]],
  walls: [
    // The goods dock, with the shutter it was entered by down behind.
    [-52, -72, 6, -72, '.v.rv', 14],
    [6, -72, 6, -56, 'r', 14, 0, 1],
    [6, -56, 6, -50, '.', 14, 4.6, 1],
    [6, -50, 6, -34, 'v', 14, 0, 1],
    [6, -34, -6, -34, '.', 14, 10],
    [-6, -34, -52, -34, '.r.v', 14],
    [-52, -34, -52, -72, '.d.', 14],
    [6, -34, 6, -8, '.r', 10],
    [-6, -8, -6, -34, 'v.', 10],
    // The cage store.
    [8, -66, 30, -66, '.v', 10],
    [30, -66, 30, -40, 'r.', 10],
    [30, -40, 8, -40, '..', 10],
    [8, -40, 8, -50, '.', 10, 0, 1],
    [8, -50, 8, -56, '.', 10, 4.6, 1],
    [8, -56, 8, -66, '.', 10, 0, 1],
    // Intake.
    [6, -8, 6, 14, 'v.', 10],
    [-6, 14, -6, -8, '.r', 10],
    [-6, 14, 6, 14, '.', 16, 10],
    // The Cold Rows.
    [-26, 14, -6, 14, '.v', 16],
    [6, 14, 26, 14, 'v.', 16],
    [26, 14, 26, 54, '.r.', 16, 0, 1],
    [26, 54, 26, 60, '.', 16, 4.4, 1],
    [26, 60, 26, 86, 'v.', 16, 0, 1],
    // The battery store.
    [28, 40, 58, 40, '.v.', 10],
    [58, 40, 58, 62, 'r.', 10, 0, 1],
    [58, 62, 58, 68, '.', 10, 4.4, 1],
    [58, 68, 58, 72, 'v', 10, 0, 1],
    [58, 72, 28, 72, '.r.', 10],
    [28, 72, 28, 60, '.', 10, 0, 1],
    [28, 60, 28, 54, '.', 10, 4.4, 1],
    [28, 54, 28, 40, '.', 10, 0, 1],
    // The cooling plant.
    [60, 48, 96, 48, '.v.r', 18],
    [96, 48, 96, 84, 'v.r.', 18],
    [96, 84, 60, 84, '.r.v', 18],
    [60, 84, 60, 68, 'v.', 18, 0, 1],
    [60, 68, 60, 62, '.', 18, 4.4, 1],
    [60, 62, 60, 48, '.r', 18, 0, 1],
    [26, 86, 6, 86, 'r.', 16],
    [6, 86, -6, 86, '.', 16, 11],
    [-6, 86, -26, 86, 'g.', 16, 0, 1],
    [-26, 86, -26, 14, 'wwwwww', 16],
    // The chiller gallery: glass onto the farm, and its back wall the growth has started on.
    [-66, 88, -28, 88, 'wwww', 11],
    [-28, 88, -6, 88, '..', 11, 0, 1],
    [6, 88, 6, 102, '.', 11],
    [6, 102, -32, 102, 'o..', 11],
    [-32, 102, -50, 102, '.', 11, 0, 1],
    [-64, 102, -66, 102, '.', 11, 0, 1],
    [-66, 102, -66, 88, 'g', 11],
    // The Taken Rows.
    [-92, 104, -64, 104, '.g', 16],
    [-64, 104, -50, 104, '.', 16, 11],
    [-50, 104, -32, 104, 'g', 16, 0, 1],
    [-32, 104, -32, 170, 'g.r.g', 16],
    [-32, 170, -56, 170, 'g.', 16],
    [-56, 170, -68, 170, '.', 16, 13],
    [-68, 170, -92, 170, '.g', 16],
    [-92, 170, -92, 125, 'g.gv', 16, 0, 1],
    [-92, 125, -92, 119, 'b', 16, 5, 1],
    [-92, 119, -92, 104, 'g', 16, 0, 1],
    // The spent annex.
    [-118, 110, -94, 110, 'gb', 12],
    [-94, 110, -94, 119, 'g', 12, 0, 1],
    [-94, 119, -94, 125, 'b', 12, 5, 1],
    [-94, 125, -94, 138, 'g', 12, 0, 1],
    [-94, 138, -118, 138, 'bg', 12],
    [-118, 138, -118, 110, 'gbg', 12],
    // The corridor.
    [-56, 170, -56, 181, 'g', 13, 0, 1],
    [-56, 181, -56, 187, 'b', 13, 4.6, 1],
    [-56, 187, -56, 198, 'b', 13, 0, 1],
    // The watch room.
    [-54, 174, -36, 174, 'o.', 10, 0, 1],
    [-36, 174, -36, 194, '.r', 10],
    [-36, 194, -54, 194, 'o.', 10, 0, 1],
    [-54, 194, -54, 187, '.', 10, 0, 1],
    [-54, 187, -54, 181, '.', 10, 4.6, 1],
    [-54, 181, -54, 174, '.', 10, 0, 1],
    [-68, 198, -68, 170, 'bg', 13],
    [-68, 198, -56, 198, '.', 20, 13],
    // The Heart Hall, its near corners cut off so its ground ends at its walls.
    [-90, 198, -68, 198, 'g.', 20],
    [-56, 198, -34, 198, '.g', 20],
    [-34, 198, -28, 204, 'g', 20, 0, 4.4],
    [-28, 204, -28, 262, 'g.bg', 20],
    [-28, 262, -56, 262, 'b.', 20],
    [-56, 262, -68, 262, 'b', 20, 12],
    [-68, 262, -96, 262, '.b', 20],
    [-96, 262, -96, 204, 'gb.g', 20],
    [-96, 204, -90, 198, 'g', 20, 0, 4.4],
    // The way out.
    [-56, 262, -56, 278, 'b', 12],
    [-56, 278, -68, 278, 'd', 12],
    [-68, 278, -68, 262, 'b', 12],
    // The farm.
    [-74, 10, -28, 10, '...', 16],
    [-28, 10, -28, 14, '.', 16],
    [-28, 86, -66, 86, '..', 16, 11, 1],
    [-66, 86, -74, 86, '.', 16],
    [-74, 86, -74, 10, '.....', 16],
  ],
  lamps: [
    // The goods dock, the cage store and the passage.
    [-40, -58, 0],
    [-26, -46, 3],
    [-22, -62, 0],
    [-6, -53, 1],
    [0, -28, 0, 8.4],
    [0, -16, 1, 8.4],
    [16, -53, 0, 7.4],
    [25, -46, 1, 7.4],
    // The side rooms.
    [34, 57, 0, 7.4],
    [44, 48, 3, 7.4],
    [50, 64, 1, 7.4],
    [-100, 122, 2],
    [-111, 122, 3],
    [-45, 184, 1, 6.6],
    [0, -2, 3, 8.4],
    [0, 8, 0, 8.4],
    // The cooling plant: over the floor on either side, and one over the head of its stair.
    [66, 72, 0, 13.4],
    [70, 56, 1, 13.4],
    [86, 74, 0, 13.4],
    [89, 56, 0, 13.4],
    [78, 57, 0, 15],
    // The Cold Rows: down the main aisle, the first side aisle, the floor by the glass, and the catwalk's lane.
    [0, 20, 0],
    [0, 29, 0],
    [0, 40, 3],
    [0, 49, 0],
    [0, 57, 0],
    [0, 67.9, 1],
    [0, 76, 0],
    [0, 83, 0],
    [8.7, 26, 0],
    [8.7, 44.6, 0],
    [8.7, 56, 3],
    [8.7, 67.9, 0],
    [8.7, 80, 1],
    [-12, 22, 0],
    [-19, 33, 0],
    [-12, 44, 1],
    [-19, 52, 0],
    [-12, 58, 0],
    [-19, 68, 3],
    [-12, 78, 0],
    [-19, 84, 0],
    [24, 40, 0],
    [24, 72, 1],
    // The gallery, along its glass.
    [-4, 91.5, 0, 8.4],
    [-20, 91.5, 0, 8.4],
    [-34, 91.5, 3, 8.4],
    [-48, 91.5, 0, 8.4],
    [-57, 101, 2, 8.4],
    // The farm: a few still lit down its aisles, most gone.
    [-34.7, 40, 3],
    [-34.7, 64, 1],
    [-42, 52, 0],
    [-42, 76, 3],
    [-49.3, 44, 1],
    [-49.3, 70, 0],
    [-56.6, 58, 3],
    [-56.6, 80, 1],
    [-66, 50, 3],
    // The Taken Rows: what is still lit has mostly gone over to the growth.
    [-58, 110, 2],
    [-48, 122, 0],
    [-64, 128, 3],
    [-52, 140, 2],
    [-64, 150, 1],
    [-57, 160, 2],
    [-84, 140, 3],
    [-80, 162, 2],
    [-38, 150, 0],
    [-38, 164, 1],
    [-88, 110, 3],
    [-40, 108, 1],
    [-76, 108, 0],
    // The corridor, the Heart Hall and the way out.
    [-62, 176, 2, 8.4],
    [-62, 190, 3, 8.4],
    [-76, 212, 2],
    [-48, 212, 2],
    [-62, 224, 0],
    [-86, 226, 3],
    [-38, 226, 2],
    [-74, 236, 1],
    [-50, 236, 2],
    [-62, 266, 0, 8.4],
  ],
  lineups: [
    // The goods dock: racks stood along its walls, waiting to be wheeled in.
    [-46, -70.9, 'n', 'RrR-RhR--rRR-R'],
    [-46, -35.1, 's', 'rR-RRd-RrR'],
    // The battery store, the annex and the watch room.
    [36, 70.9, 's', 'RrhRRdR'],
    [36, 41.1, 'n', 'rRRcR-R'],
    [-116.9, 113, 'e', 'GgG-gRGg'],
    // The cooling plant: the controls for it, back to back either side of the tower.
    [68, 57, 'w', 'RchRRr'],
    [69.74, 57, 'e', 'rRRcRd'],
    [86.3, 57, 'w', 'RrRhcR'],
    [88.04, 57, 'e', 'RRcrRR'],
    [-52, 192.9, 's', 'RrRdR'],
    // The Cold Rows: three back-to-back pairs east of the main aisle, one west of it. Two cross aisles run the
    // width of the hall, and one rack in the first lineup is not a rack.
    [4.2, 20, 'w', 'RrcRrRhRr--RRcMRRo--rRcRr'],
    [5.94, 20, 'e', 'RRrRcRRrR--rRRhRRrR--RRrRR'],
    [11.5, 20, 'w', 'rRRcRrRRh--RrRRRcR--RrRRd'],
    [13.24, 20, 'e', 'RRhRRrRcR--RRrRdRR--rRRcR'],
    [18.8, 20, 'w', 'RcRRrRRRr--hRRrRRc--RRrRR'],
    [20.54, 20, 'e', 'dRRrRRcRR--RrRRRhR--RRrdR'],
    [-4.2, 20, 'e', 'RRrRcRRhR--RrRRoRR--RcRrR'],
    [-5.94, 20, 'w', 'rRRRrdRRc--RRrRRRr--RRhRr'],
    // The farm, fronts to the glass in the first row.
    [-30.2, 34, 'e', 'RRcRrRRhRRrRcRRdRrR'],
    [-31.94, 34, 'w', 'rRRRcRrRRRhRRrRcRRR'],
    [-37.5, 34, 'e', 'RrRRdRRcRrRRRhRrRRc'],
    [-39.24, 34, 'w', 'RRcRRrRR-RRrRcRRdRr'],
    [-44.8, 34, 'e', 'cRRrRRhRRdRrRRcRRrR'],
    [-46.54, 34, 'w', 'RrRRcRRrRRRd-RrRRhR'],
    [-52.1, 34, 'e', 'RRdRrRRcR-RRrRRRcRr'],
    [-53.84, 34, 'w', 'rRcRRRrRdRRhRRrR-RR'],
    [-59.4, 34, 'e', 'dRR-RrRdR-RRcRd-RRd'],
    // The Taken Rows: the farm's lineups carry on here, eaten through.
    [-70.4, 108, 'e', 'RgdRG-gRM-dGg--RgGdg'],
    [-72.14, 108, 'w', 'dGgR-gRdG--gRGd-RggG'],
    [-90.1, 134, 'e', 'GgdR-Ggd-RgG'],
    // The Heart Hall: its own banks, along the walls and either side of the way out.
    [-95.03, 214, 'e', 'GgRhR-gGRd-gRG'],
    [-28.97, 214, 'w', 'gRGh-dRgGR-hgG'],
    [-94, 261, 's', 'GhRgRhGgR'],
    [-51.3, 261, 's', 'RgGhRgRhG'],
  ],
  items: [
    // The dock: crated units, a rack that fell off its trolley, and the cable drums' cabinets by the passage.
    ['cabinet', -30, -57, 9, 3.1, 3.6, 0, true, 0],
    ['cabinet', -20, -45, 4.6, 1.3, 1.5, 0.3, true, 1],
    ['cabinet', -14, -62, 4.6, 1.3, 1.5, -0.2, true, 1],
    ['cabinet', -36, -44, 4.6, 1.3, 1.5, 0, true, 1],
    ['rack', -8, -44, 2.52, 1.8, 4.25, 0.6, true, 9],
    ['truss', -23, -53, 58, 13, 3, 0, false, 5],
    // The cage store.
    ['cabinet', 20, -60, 9, 3.1, 3.6, 0, true, 0],
    ['cabinet', 20, -44, 4.6, 1.3, 1.5, 0, true, 1],
    // The battery store: its banks in two low rows.
    ['cabinet', 40, 52, 4.6, 1.3, 1.5, 0, true, 1],
    ['cabinet', 48, 52, 4.6, 1.3, 1.5, 0, true, 1],
    ['cabinet', 40, 61, 4.6, 1.3, 1.5, 0, true, 1],
    ['cabinet', 48, 61, 9, 3.1, 3.6, 0, true, 0],
    // The cooling plant: the tower the platform stands on, and the chillers round its foot.
    ['column', 78, 62.5, 2.6, 10.05, 2.6, 0.3, true, 0],
    ['cabinet', 78, 71, 9, 3.1, 3.6, 0, true, 0],
    ['cabinet', 78, 55, 9, 3.1, 3.6, 0, true, 0],
    ['cabinet', 82.6, 64, 4.6, 1.3, 1.5, 1.5, true, 1],
    ['tubes', 91, 66, 1.84, 15, 34, 0, false, 4],
    ['tubes', 65, 66, 1.84, 15, 34, 0, false, 9],
    // The annex: the growth has the most of it.
    ['vein', -112, 134, 5, 11, 5, 0.7, true, 2],
    ['vein', -99, 114, 4.8, 11, 4.8, 1.9, true, 0],
    ['rack', -104, 127, 2.52, 1.8, 4.25, 0.9, true, 9],
    // The watch room's desk.
    ['cabinet', -44, 180, 4.6, 1.3, 1.5, 0, true, 1],
    // Gantries over the Cold Rows and the Taken Rows, wall to wall.
    ['truss', 0, 36, 52, 15, 3, 0, false, 7],
    ['truss', 0, 62, 52, 15, 3, 0, false, 12],
    ['truss', -62, 147, 60, 15, 3, 0, false, 23],
    // Chiller runs: over the second side aisle, along the glass, and down the gallery to its far wall.
    ['tubes', 16, 50, 1.84, 9.5, 72, 0, false, 4],
    ['tubes', -24, 50, 1.84, 10, 72, 0, false, 9],
    ['tubes', -30, 97, 1.84, 9.2, 72, PI / 2, false, 15],
    // Columns on the floor by the glass, and one the growth has climbed.
    ['column', -11.5, 41, 2.6, 16, 2.6, 0.3, true, 0],
    ['column', -11.5, 63, 2.6, 16, 2.6, 0.3, true, 0],
    ['column', -45, 160, 2.6, 16, 2.6, 0.2, true, 1],
    // Cooling units and the low battery cabinets that make cover.
    ['cabinet', -17, 28, 9, 3.1, 3.6, 0, true, 0],
    ['cabinet', -18, 77, 9, 3.1, 3.6, 0, true, 0],
    ['cabinet', -14, 52, 4.6, 1.3, 1.5, 0.25, true, 1],
    ['cabinet', -21, 58, 4.6, 1.3, 1.5, -0.12, true, 1],
    ['cabinet', -14, 99.6, 9, 3.1, 3.6, 0, true, 0],
    ['cabinet', -38, 99.6, 9, 3.1, 3.6, 0, true, 0],
    ['cabinet', -34.5, 146, 4.6, 1.3, 1.5, PI / 2, true, 1],
    ['cabinet', -34.5, 153.5, 4.6, 1.3, 1.5, PI / 2, true, 1],
    ['cabinet', -34.5, 161, 4.6, 1.3, 1.5, PI / 2, true, 1],
    ['cabinet', -71, 214, 4.6, 1.3, 1.5, 0.2, true, 1],
    ['cabinet', -52, 220, 4.6, 1.3, 1.5, -0.15, true, 1],
    ['cabinet', -80, 232, 4.6, 1.3, 1.5, 0.1, true, 1],
    ['cabinet', -44, 234, 4.6, 1.3, 1.5, -0.25, true, 1],
    // Racks pushed over.
    ['rack', -42, 90.5, 2.52, 1.8, 4.25, 0, true, 9],
    ['rack', -63, 127, 2.52, 1.8, 4.25, 0.5, true, 9],
    ['rack', -57, 145, 2.52, 1.8, 4.25, -0.3, true, 9],
    ['rack', -80.5, 112, 2.52, 1.8, 4.25, 1.2, true, 9],
    // The growth: its first mass in the gallery's corner, then through the Taken Rows, up out of the breach, and
    // round the Heart Hall.
    ['vein', -60, 92.5, 5.6, 10, 5.6, 0.4, true, 0],
    ['vein', -48, 112, 5, 13, 5, 1.1, true, 1],
    ['vein', -64, 142, 7, 15, 7, 0.3, true, 0],
    ['vein', -82, 150, 9, 15, 9, 2.2, true, 2],
    ['vein', -36, 118, 4.8, 12, 4.8, 0.8, true, 1],
    ['vein', -81, 123, 6, 23, 6, 0.6, true, 2, -9],
    ['vein', -88, 254, 8, 19, 8, 1.4, true, 1],
    ['vein', -36, 254, 8, 18, 8, 0.2, true, 0],
    ['vein', -90, 207, 5, 12, 5, 2.6, true, 2],
    ['vein', -34, 207, 5, 12, 5, 0.9, true, 1],
    // The breach's broken rim.
    ['gouge', -81, 123, 10, 16, 14, 0, false, 0],
    // The heart's gantry: two rails hung from the Heart Hall's roof along its east and west walls. A bridge runs
    // along them and the heart's carriage along the bridge (hallsHeart.ts, GANTRY in guardians.ts).
    ['rail', -92, 230, 58, 15, 1.4, PI / 2, false, 0],
    ['rail', -32, 230, 58, 15, 1.4, PI / 2, false, 0],
    ['gate', -62, 270, 12.4, 9, 4.5, 0, false, 0],
  ],
  walks: [
    [22, 26, 26, 84, 5.2, 'wn'],
    // Round the cooling plant's walls, up a second ramp, and out over the middle to the top of the tower.
    [74, 48, 92, 52, 5.2, 'n'],
    [92, 48, 96, 52, 5.2, ''],
    [92, 52, 96, 71, 5.2, 'w'],
    [92, 81, 96, 84, 10.4, ''],
    [80, 80, 92, 84, 10.4, 's'],
    [76, 80, 80, 84, 10.4, ''],
    [64, 80, 76, 84, 10.4, 'sw'],
    [76, 67, 80, 80, 10.4, 'we'],
    [73.5, 58.5, 82.5, 67, 10.4, 'wes'],
  ],
  ramps: [
    [22, 16, 26, 26, 'n', 0, 5.2, 'w'],
    [64, 48, 74, 52, 'e', 0, 5.2, 'n'],
    [92, 71, 96, 81, 'n', 5.2, 10.4, 'w'],
    [-42.5, 133.5, -38.5, 140, 'n', 0, 1.4, 'we'],
  ],
  cables: [
    [
      [-42, -51.4],
      [-10, -51.4],
      [1.6, -41],
      [1.6, -7],
      [1.6, 83],
      [-1.5, 90],
      [-8, 93.6],
      [-47, 93.6],
      [-55.6, 102.6],
      [-56.4, 117],
      [-44.8, 133],
      [-50.6, 151.4],
      [-60.4, 165],
      [-60.4, 240],
    ],
    // From the cooling unit by the glass to the column it feeds.
    [
      [-15, 30.2],
      [-15, 38.6],
      [-12.9, 40],
    ],
  ],
  stock: [
    [32, 56, 'Alarm', 0],
    // The dock, the cage store and the side rooms.
    [26, -61, 'Upgrade', Up.StrongerHackedDrones],
    [25, -50, 'Repair', Bot.EMP],
    [-14, -39, 'Cell', 1],
    [54, 68, 'Upgrade', Up.CheaperDrones],
    [54, 45, 'Build', Bot.Shield],
    // The top of the tower, the end of the high walk, and a drone left on the floor under it.
    [75.4, 60.6, 'Upgrade', Up.TwoHeavyShots, 10.9],
    [66, 82, 'Cell', 1, 10.9],
    [90.4, 78, 'Repair', Bot.SlowField],
    [-114, 126, 'Upgrade', Up.BiggerShots],
    [-104, 134, 'Cell', 1],
    [-39, 190, 'Upgrade', Up.DronesRepairThemselves],
    [-22, 40, 'Upgrade', Up.MoreDroneSlots],
    [16, 44.6, 'Upgrade', Up.DroneDamage],
    [8.7, 67.9, 'Repair', Bot.Fixer],
    [-22, 91, 'Repair', Bot.Shield],
    [-52, 100, 'Build', Bot.Lancer],
    [-40, 110, 'Repair', Bot.Healer],
    [-74.5, 135, 'Cell', 1],
    [-39, 166, 'Upgrade', Up.MoreDamage],
    [-65, 184, 'Build', Bot.Splitter],
    // Benches that sell, each at the end of an aisle that leads nowhere else.
    [12, -64, 'Tune', Up.MoreDamage],
    [24, 72, 'Tune', Up.PiercingShots],
    [-114, 117, 'Slot', 0],
    [-83, 114, 'Tune', Up.KillsExplode],
    [-87, 153, 'Tune', Up.DroneDamage],
    [-22, 65, 'Upgrade', Up.CheaperHacks],
    [24, 30, 'Cell', 1],
    [56, 56, 'Cell', 1],
    [-88, 168, 'Upgrade', Up.BetterCrates],
    [-34, 137, 'Scrap', 0],
    // A Retriever left in the far corner of the annex.
    [-102, 114, 'Repair', Bot.Retriever],
  ],
  camps: [
    [-14, -52, 'Soldier', 2],
    [-2, -20, 'Hunter', 2],
    [15, -52, 'Guard', 1],
    [44, 57, 'Soldier', 3],
    [73.5, 66, 'Jammer', 1],
    [90.5, 72, 'Hunter', 4],
    [64, 75, 'Soldier', 2],
    [-106, 121, 'Swarm', 1],
    [-46, 187, 'Guard', 1],
    [0, 68, 'Hunter', 2],
    [-18, 62, 'Soldier', 2],
    [8.7, 80, 'Guard', 1],
    [-30, 90.2, 'Pipe'],
    [-55, 98.5, 'Soldier', 2],
    [-66, 121, 'Swarm', 1],
    [-78, 142, 'Hunter', 3],
    [-39, 156, 'Guard', 2],
    [-60, 162, 'Soldier', 2],
  ],
}
