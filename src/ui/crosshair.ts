// The crosshair the player chose in Settings: its shape, colour and size, remembered between visits.
// Shapes are drawn on the reticle's own grid, centred on nothing: only Dot marks the middle.

export const shapes: Record<string, string> = {
  Ticks: 'M-1-14h2v6h-2zM-1 8h2v6h-2zM-14-1h6v2h-6zM8-1h6v2H8z',
  Cross: 'M-1-12h2v9h-2zM-1 3h2v9h-2zM-12-1h9v2h-9zM3-1h9v2H3z',
  Circle: 'M0-11A11 11 0 0 1 0 11A11 11 0 0 1 0-11zM0-9A9 9 0 0 0 0 9A9 9 0 0 0 0-9z',
  Corners: 'M-11-11h7v2h-5v5h-2zM11-11h-7v2h5v5h2zM-11 11h7v-2h-5v-5h-2zM11 11h-7v-2h5v-5h2z',
  Dot: 'M0-3.2A3.2 3.2 0 0 1 0 3.2A3.2 3.2 0 0 1 0-3.2z',
}
export const colours: Record<string, string> = {
  Ivory: '#efe8d2',
  White: '#ffffff',
  Teal: '#6fe3d2',
  Green: '#a4f06c',
  Pink: '#ff9ad5',
}
export const sizes: Record<string, number> = { Small: 0.75, Medium: 1, Large: 1.4 }

const sets = { shape: Object.keys(shapes), colour: Object.keys(colours), size: Object.keys(sizes) }
export type Part = keyof typeof sets
export type Crosshair = Record<Part, string>
export const plainCrosshair: Crosshair = { shape: 'Ticks', colour: 'Ivory', size: 'Medium' }

/** What was kept, with anything missing or unknown back to the plain one. */
export function keptCrosshair(text: string | null): Crosshair {
  const out = { ...plainCrosshair }
  try {
    const kept = JSON.parse(text ?? '{}') as Partial<Crosshair> | null
    for (const part of Object.keys(sets) as Part[])
      if (sets[part].includes(kept?.[part] ?? '')) out[part] = kept![part]!
  } catch {
    // Not something this game wrote.
  }
  return out
}
/** The next choice for one part, round to the first after the last. */
export function nextCrosshair(c: Crosshair, part: Part): Crosshair {
  const all = sets[part]
  return { ...c, [part]: all[(all.indexOf(c[part]) + 1) % all.length] }
}
