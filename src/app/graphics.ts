// Three.js installs its own listeners when it acquires the context. Attach these
// afterwards so the renderer has rebuilt its resources before the first redraw.
interface Screen {
  interrupted(saved?: boolean): void
  ready(): void
  failed(error: unknown): void
}

type Game = Pick<typeof import('./main'), 'begin' | 'suspendGraphics' | 'resumeGraphics'>

export function watchGraphics(canvas: EventTarget, game: Game, screen: Screen) {
  let started = false
  let lost = false

  // Loss and restoration can both arrive while we wait for the launch screen to
  // paint. Only one of the paint callback and the restoration may start the loop.
  function begin() {
    if (lost || started) return
    game.begin()
    started = true
    screen.ready()
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault() // Ask the browser to restore this context when possible.
    if (lost) return
    lost = true
    screen.interrupted(started ? game.suspendGraphics() : undefined)
  })
  canvas.addEventListener('webglcontextrestored', () => {
    if (!lost) return
    lost = false
    try {
      if (!started) return begin()
      game.resumeGraphics()
      screen.ready()
    } catch (error) {
      lost = true
      screen.failed(error)
    }
  })

  return begin
}
