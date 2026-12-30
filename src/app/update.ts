// Finds out that a newer game has been put up while this page is open, so that nobody goes on with an old one. The
// build names its script after what is in it, so the page at this address naming another script is another game.

/** How often it looks, in milliseconds. */
const EVERY = 120_000
/** The script the page was last loaded again for, kept for the tab, and until the player has been told. */
const TRIED = 'final-swarm-updated'
const TOLD = 'final-swarm-update-told'

/** The game's script as a page names it, or nothing for a page that is not a built one. */
export const entryOf = (html: string) => /\/assets\/index-[\w-]+\.js/.exec(html)?.[0]

/** The script to load the page again for: one that is not running, and that loading again has not already failed to get. */
export function newer(running: string | undefined, html: string, tried: string | null) {
  const there = entryOf(html)
  return running && there && there !== running && there !== tried ? there : undefined
}

/** Looks for a newer game now and then. `ready` is asked every second once there is one: it saves the run and says
 *  whether the page may be loaded again. */
export function watchForUpdate(ready: () => boolean) {
  const running = entryOf(document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src ?? '')
  // Not a built page: nothing to compare.
  if (!running) return
  let found = false
  async function look() {
    if (found || document.hidden) return
    try {
      const page = await fetch(location.pathname + '?at=' + Date.now(), { cache: 'no-store' })
      const next = page.ok && newer(running, await page.text(), sessionStorage.getItem(TRIED))
      if (!next || found) return
      found = true
      const wait = setInterval(() => {
        if (!ready()) return
        clearInterval(wait)
        sessionStorage.setItem(TRIED, next)
        sessionStorage.setItem(TOLD, 'no')
        location.reload()
      }, 1000)
    } catch {
      // Offline, or no storage to keep a run in: it goes on as it is.
    }
  }
  setInterval(() => void look(), EVERY)
  document.addEventListener('visibilitychange', () => void look())
}

/** Whether this page was loaded again for an update. True once. */
export function updated() {
  try {
    const yes = sessionStorage.getItem(TOLD) !== null
    sessionStorage.removeItem(TOLD)
    return yes
  } catch {
    return false
  }
}
