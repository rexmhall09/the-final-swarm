// Moving between the buttons of a screen with the arrow keys or a game controller, as they are laid out.

/** The button that lies the way an arrow points from `here`: the nearest, and the most in line. */
export function toward(all: HTMLElement[], here: Element | null, code: string): HTMLElement | undefined {
  const i = all.indexOf(here as HTMLElement)
  if (i < 0) return all[0]
  const from = here!.getBoundingClientRect(),
    across = code === 'ArrowLeft' || code === 'ArrowRight',
    ahead = code === 'ArrowDown' || code === 'ArrowRight'
  let best: HTMLElement | undefined,
    score = Infinity
  for (const el of all) {
    if (el === here) continue
    const r = el.getBoundingClientRect()
    // How far it lies the way the arrow points, and how far off that line.
    const along = across
      ? ahead
        ? r.left - from.right
        : from.left - r.right
      : ahead
        ? r.top - from.bottom
        : from.top - r.bottom
    if (along < -2) continue
    const off = across
      ? Math.abs(r.top + r.height / 2 - (from.top + from.height / 2))
      : Math.abs(r.left + r.width / 2 - (from.left + from.width / 2))
    const s = along + off * (across ? 3 : 0.5)
    if (s < score) {
      score = s
      best = el
    }
  }
  // Off the end of a row, the next button in reading order.
  if (!best && across) best = all[(i + (ahead ? 1 : -1) + all.length) % all.length]
  return best
}

/** Presses a key for a menu, as if on a keyboard. */
export const strike = (code: string) =>
  (document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }),
  )
