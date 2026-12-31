// Every screen of the game fits the window it is in, whatever its size, without scrolling. The stylesheet lays a sheet
// out for the window's shape; this closes what gap is left: first by the sheet's own tighter settings (data-fit 1 and
// 2 in the stylesheets), then by drawing the whole sheet a little smaller.

const SMALLEST = 0.6
const over = (el: HTMLElement) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1

/** Fits a sheet, one with a height it may not pass and overflow of its own, to the room it has. */
export function fit(el: HTMLElement) {
  el.style.setProperty('zoom', '')
  el.classList.remove('long')
  for (const level of ['0', '1', '2']) {
    el.dataset.fit = level
    if (!over(el)) return
  }
  shrink(el, () => !over(el))
  if (!over(el)) return
  // More drones than any size of theirs has room for: the spares scroll by themselves, and everything else stays put.
  el.style.setProperty('zoom', '')
  el.classList.add('long')
  shrink(el, () => !over(el))
}

/** Draws an element smaller, a little at a time, until it fits. */
export function shrink(el: HTMLElement, fits: () => boolean) {
  el.style.setProperty('zoom', '')
  if (fits()) return
  for (let z = 0.96; z > SMALLEST - 0.001; z -= 0.04) {
    el.style.setProperty('zoom', z.toFixed(2))
    if (fits()) return
  }
}
