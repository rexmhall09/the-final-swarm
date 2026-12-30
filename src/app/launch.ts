import '../ui/frames.css'
import '../ui/style.css'
import './launch.css'
import { watchGraphics } from './graphics'

const launch = document.querySelector<HTMLDialogElement>('#launch')!
const headline = launch.querySelector('h1')!
const detail = launch.querySelector('p')!
const retry = launch.querySelector('button')!
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!

// Attach before loading the menu, map and camera. A key for the recovery screen should
// never also unpause the run or operate a menu underneath it.
window.addEventListener(
  'keydown',
  (e) => {
    if (!launch.open) return
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault()
    e.stopImmediatePropagation()
  },
  true,
)
launch.addEventListener('cancel', (e) => e.preventDefault())

const messages = {
  files: ['Couldn’t load the game', 'Check your connection and try again.'],
  graphics: [
    'Couldn’t start the 3D view',
    'The game needs WebGL 2. Turn on graphics acceleration or try another browser.',
  ],
  world: ['Couldn’t open the game', 'Try loading the game again. If that fails, close other tabs to free up memory.'],
  lost: ['Graphics interrupted', 'Waiting for the 3D view to return. If this takes too long, you can reload the game.'],
}

let unsaved = false
function notice(kind: keyof typeof messages, saved?: boolean) {
  if (kind === 'lost') unsaved = saved === false
  launch.dataset.state = kind
  const [title, explanation] = messages[kind]
  headline.textContent = title
  detail.textContent = unsaved
    ? 'The game couldn’t save. Wait for the 3D view to return or risk losing progress.'
    : saved
      ? 'Your run is saved. Waiting for the 3D view to return.'
      : explanation
  retry.textContent = kind === 'lost' ? 'Reload game' : 'Try again'
  if (!launch.open) launch.showModal()
  retry.focus({ preventScroll: true })
}

// Give the browser a paint before building the terrain and compiling the first scene.
function paint() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
}

async function load() {
  let phase: keyof typeof messages = 'files'
  try {
    const game = await import('./main')
    headline.textContent = 'Starting the 3D view'
    await paint()
    phase = 'graphics'
    game.startGraphics()
    phase = 'world'
    const area = game.prepare()
    headline.textContent = 'Opening the ' + area.toLowerCase()
    const begin = watchGraphics(canvas, game, {
      interrupted: (saved) => notice('lost', saved),
      ready() {
        unsaved = false
        launch.close()
      },
      failed(error) {
        console.error(error)
        notice('graphics')
      },
    })
    await paint()
    begin()
  } catch (error) {
    console.error(error)
    notice(phase)
  }
}

// The entry stylesheet also lays out the menus and controls. Without it the game
// is unusable, so let the page show its retry prompt just as for a missing script.
if (getComputedStyle(launch).display === 'grid') {
  retry.addEventListener('click', () => {
    if (!unsaved || confirm('Reload the game and lose unsaved progress?')) location.reload()
  })
  retry.disabled = false
  void load()
}
