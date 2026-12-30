// Flat marks on the HUD's 16 unit grid for the shop and the loadout.
export const icons = {
  gun: 'M7.1 1h1.8v3.6H7.1zM7.1 11.4h1.8V15H7.1zM1 7.1h3.6v1.8H1zM11.4 7.1H15v1.8h-3.6zM8 5.8 10.2 8 8 10.2 5.8 8z',
  care: 'M6 1.5h4v4.5h4.5v4H10v4.5H6V10H1.5V6H6z',
  guard:
    'M8 1 14.2 3.4V8c0 3.6-2.6 6.1-6.2 7.1C4.4 14.1 1.8 11.6 1.8 8V3.4zM8 3.6v9.2c2.2-.9 3.6-2.6 3.6-4.8V5z',
  salvage:
    'M1.8 2h4.1v6.6a2.1 2.1 0 0 0 4.2 0V2h4.1v6.6a6.2 6.2 0 0 1-12.4 0zM1.8 3.6v1.5h4.1V3.6zM10.1 3.6v1.5h4.1V3.6z',
  control: 'M9.6 1 3 9.1h4.3L5.9 15l7.1-8.4H8.7z',
  move: 'M3 8.6V6l5-4.2L13 6v2.6L8 4.4zM3 14.2v-2.6l5-4.2 5 4.2v2.6L8 10z',
  ugun: 'M1 5.6h8.6l1.6-1.8H15v8.4h-3.8l-1.6-1.8H1zM3 7.4v1.2h5.4V7.4z',
  slot: 'M1 1h14v14H1zM2.8 2.8v10.4h10.4V2.8zM7 4.6h2V7h2.4v2H9v2.4H7V9H4.6V7H7z',
  uheavy: 'M1 6.6h7.2V4.2L15 8l-6.8 3.8V9.4H1zM1 3h4.6v1.6H1zM1 11.4h4.6V13H1z',
  // The powers: a kill that bursts, and burning shots.
  uburst: 'M8 1l1.6 4.1L14 3.4l-2 4 3 2.1-3.9.7.4 4.3L8 11.6l-3.5 2.9.4-4.3L1 9.5l3-2.1-2-4 4.4 1.7z',
  uburn:
    'M8.6 1c.4 2.6 4.4 4.3 4.4 8.4a5 5 0 0 1-10 .2c0-1.9 1-3.2 2.1-4.3.1 1.2.5 2 1.3 2.5C6.3 5.3 6.9 2.8 8.6 1zM8 9.2c-1 1-1.6 1.7-1.6 2.7a1.6 1.6 0 0 0 3.2 0c0-1-.6-1.7-1.6-2.7z',
  // The hold: a crate with its lid.
  hold: 'M1.5 5h13v9.5h-13zM3.2 6.7v6.1h9.6V6.7zM2.5 1.5h11L14.5 4h-13zM6 8.2h4V10H6z',
  // The field map: what has been destroyed, the buttons that move the sheet, and a way out.
  downed:
    'M7.8 1c4-.1 6.9 2.5 6.9 6.1 0 2-.8 3.4-2.2 4.4l.2 3.2-2.3.3-.3-1.7H8.9l-.1 1.8-1.7-.1-.1-1.7H5.8L5.6 15l-2.3-.2.1-3.3C2 10.5 1.3 9 1.3 7.1 1.3 3.6 4 1.1 7.8 1zM3.9 6.3l.4 2.8 2.5-.5.2-1.5zM12.2 6.2l-3 .9.1 1.5 2.5.4zM8 9.4l-.9 1.7 1.8-.1z',
  closer: 'M6.8 2.1l2.5-.2-.1 4.9 4.9-.1-.1 2.6-4.8-.1.1 4.8-2.6.1.1-4.9-4.9.1.2-2.6 4.8.1z',
  wider: 'M2 6.8l12.1-.2-.2 2.6-12 .1z',
  whole:
    'M1.4 1.5l5.1-.1-.1 2.1-3-.1.1 3.1-2-.1zM9.5 1.4l5.1.2-.1 5-2.1-.1.1-3.1-3 .1zM1.5 9.5l2.1.1-.1 3 3-.1-.1 2.1-5-.1zM12.5 9.4l2.1.1-.2 5.1-4.9-.1.1-2.1 3 .1z',
  me: 'M8.1.9 14.4 14.8 8 11.3 1.7 14.9z',
  shut: 'M3.4 1.7 8 6.2l4.5-4.4 1.8 1.7L9.8 8l4.5 4.6-1.8 1.7L8 9.8l-4.6 4.5-1.7-1.8L6.2 8 1.8 3.4z',
}
export const icon = (d: string) =>
  `<svg viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="${d}"/></svg>`
export const check = icon('M1.6 8.4 3.2 6.8l3 3 6.6-6.6 1.6 1.6-8.2 8.2z')
export const arrow = icon('M1 7h10.2L7.6 3.4 8.9 2.1 14.8 8l-5.9 5.9-1.3-1.3L11.2 9H1z')


// A drone seen from the front, small enough to leave room under it for what is raised.
const small =
  'M1 2h5v1.5H1zM10 2h5v1.5h-5zM3.4 3.5h1.5l1.7 1.5-1 1zM12.6 3.5h-1.5L9.4 5l1 1zM8 3.5l3 2.8L8 9.1 5 6.3z'
const heart = 'M8 14.6 2 8.4C.2 6.3 1 2.6 4 2c1.7-.3 3.1.5 4 1.9C8.9 2.5 10.3 1.7 12 2c3 .6 3.8 4.3 2 6.4z'
const cell = 'M5.4 1h5.2v1.7h2.6V15H2.8V2.7h2.6z'
// The mark on an upgrade, in the order of the catalog: a picture of what it does.
export const marks = [
  // The gun.
  'M5 1.8h6l2.6 1.7L11 5.2H5zM5 6.3h6L13.6 8 11 9.7H5zM5 10.8h6l2.6 1.7-2.6 1.7H5zM1 2.7h2.6v1.6H1zM1 7.2h2.6v1.6H1zM1 11.7h2.6v1.6H1z',
  'M8 .8c2.2 1.7 3.2 3.6 3.2 6v4.4H4.8V6.8c0-2.4 1-4.3 3.2-6zM4.8 12.5h6.4V15H4.8z',
  'M2.7 6.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6zM10.4 3.3a4.7 4.7 0 1 1 0 9.4 4.7 4.7 0 0 1 0-9.4z',
  'M6.2 1h3v4.6h-3zM6.2 10.4h3V15h-3zM1 7h9.4V4.4L15 8l-4.6 3.6V9H1z',
  'M1 13h14v1.9H1zM1.2 2.7l1.7-1.1 4.6 6.9 2.4-3.7-1.6-1L13.6 1.6l.5 5.7-1.7-1.1-4.9 7z',
  'M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1zM8 3a5 5 0 1 0 0 10A5 5 0 0 0 8 3zM8 5.4a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2z',
  'M1 3h1.9v10H1zM4.2 7h1.9v2H4.2zM7.3 7h3.1V4.2L15 8l-4.6 3.8V9H7.3z',
  'M4 3a2.4 2.4 0 0 1 4.8 0v5.7a3.9 3.9 0 1 1-4.8 0zM5.6 3.2v5.4h1.6V3.2zM10.8 3.2H15V5h-4.2z',
  'M1 1h4.6v1.9H2.9v2.7H1zM10.4 1H15v4.6h-1.9V2.9h-2.7zM1 10.4h1.9v2.7h2.7V15H1zM13.1 10.4H15V15h-4.6v-1.9h2.7zM8 4.7 11.3 8 8 11.3 4.7 8z',
  // The drones.
  small + 'M2.6 10.2h2v2.9l-1 2-1-2zM7 10.2h2v2.9l-1 2-1-2zM11.4 10.2h2v2.9l-1 2-1-2z',
  small + 'M8 15.4 5 12.6c-.9-1-.4-2.6 1-2.8.8-.1 1.5.2 2 .9.5-.7 1.2-1 2-.9 1.4.2 1.9 1.8 1 2.8z',
  icons.slot,
  small + 'M2.6 10.4 5 11.6h6l2.4-1.2v1.7l-1.2.7 1.2.7v1.7L11 14H5l-2.4 1.2v-1.7l1.2-.7-1.2-.7z',
  small + 'M4.2 10h2.3L8 11.3 9.5 10h2.3L8 13zM4.2 12.7h2.3L8 14l1.5-1.3h2.3L8 15.7z',
  small + 'M6.9 10h2.2v2.2h2L8 15.6l-3.1-3.4h2z',
  small + 'M8 9.9l3.1 3.4h-2v2.3H6.9v-2.3h-2z',
  'M1 9.2a7 7 0 0 1 14 0h-1.9a5.1 5.1 0 0 0-10.2 0zM3.6 8.4h3v1.4h-3zM9.4 8.4h3v1.4h-3zM8 9.6l3 2.8-3 2.8-3-2.8z',
  // The scavenger.
  heart,
  heart + 'M7 4.9V7H4.9v2H7v2.1h2V9h2.1V7H9V4.9z',
  'M3.4 1.4h5.3v6l4.8 2c1 .4 1.5 1.1 1.5 2.2v.9H3.4zM3.4 13.4H15v1.7H3.4z',
  icons.move,
  'M8 2.6a6.3 6.3 0 1 0 6.3 6.3h-2.1A4.2 4.2 0 1 1 8 4.7V7l4.3-3.4L8 .2z',
  icons.guard,
  'M7 .7h2v2.5H7zM7 12.8h2v2.5H7zM.7 7h2.5v2H.7zM12.8 7h2.5v2h-2.5zM8 12 4.6 8.5C3.4 7.2 4 5 5.7 4.7c1-.2 1.8.2 2.3 1 .5-.8 1.3-1.2 2.3-1C12 5 12.6 7.2 11.4 8.5z',
  'M.9 3h3.3l4.5 5-4.5 5H.9l4.5-5zM7.3 3h3.3l4.5 5-4.5 5H7.3l4.5-5z',
  // What a run gathers.
  'M4.7 1.8h6.6L15 8l-3.7 6.2H4.7L1 8zM6 6v4h4V6z',
  cell + 'M7 5.7v2.2H4.8v2H7v2.2h2V9.9h2.2v-2H9V5.7z',
  cell + 'M4.8 7.9v2h6.4v-2z',
  'M2.6 1.4h10.8l1.2 3H1.4zM1.5 5.6h13V15h-13zM8 7l-3.4 3.4h2.3v2.9h2.2v-2.9h2.3z',
  icons.salvage,
  small + 'M6.1 10h3.8l1.8 2.8-1.8 2.8H6.1l-1.8-2.8zM7.2 12v1.6h1.6V12z',
  // The powers.
  icons.uheavy,
  icons.uburst,
  'M1 2.8h6.2V.8L14 4.2 7.2 7.6v-2H1zM1 10.4h6.2v-2l6.8 3.4-6.8 3.4v-2H1z',
  'M8 .8l6 4.8v2.6L8 3.5 2 8.2V5.6zM1.8 9.8h8.8l3.6 2.4-3.6 2.4H1.8z',
  icons.uburn,
]
