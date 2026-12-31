import { Area } from '../game/ids'
import { ambience, mute, type Mood, play, soundOn, setVolume } from '../audio/audio'
import { actionOf, codeOf, keptSetup, type Setup } from '../input/binds'
import { chamber } from '../world/chamber'
import { Controls } from '../input/controls'
import { type Crosshair, keptCrosshair, nextCrosshair, type Part } from '../ui/crosshair'
import { halls } from '../world/facility'
import { Field } from '../ui/fieldGuide'
import { Bay } from '../ui/hangar'
import { outcome, shopDue, steering } from './flow'
import { keptMotion, motionScale, nextMotion } from '../render/follow'
import { Interface, type Mode } from '../ui/interface'
import { island } from '../world/island'
import { Lesson } from '../game/lesson'
import { type Landscape, SEA } from '../ui/map'
import { places } from '../game/market'
import { sighted } from '../game/orders'
import { Pace } from './pace'
import { updated, watchForUpdate } from './update'
import { Photo } from '../ui/photo'
import { V, clamp, hypot, max, min, smooth } from '../game/math'
import { idle, type Intent, Run } from '../game/session'
import { KEY, keep, type Kept, restore } from '../game/save'
import { BEST, keptBest, reckon } from '../game/record'
import { ship } from '../world/ship'
import { Shop } from '../ui/shop'
import { moor, village } from '../game/surface'
import { tempo } from '../game/showdown'
import { step, tick } from '../game/tick'
import { type Look, View } from '../render/view'
import { lightning, sheltered, weather } from '../world/weather'
import { keptLook, nextLook } from '../game/loadout'

// The way through: the village, the moor, the island past the causeway, the server
// halls, the assembly room and the mothership.
const maps: (() => Landscape)[] = [village, moor, island, halls, chamber, ship]

const canvas = document.querySelector('canvas')!
let mode: Mode = 'loading'
let g: Run
let view: View
let acc = 0
let last = 0
let redraw = false
let suspended = false

// Where the camera rides over the shoulder depends on the shape of the screen, so a tall phone keeps the
// whole scavenger in the picture. Set before every step: a turned screen, a new run and a new area follow.
const shape = (r: Run) => void (r.aspect = innerWidth / innerHeight)

const ui = new Interface(primary, pause, {
  drones: openBay,
  map: openMap,
  photo: () => {
    if (mode === 'pause') photo.open(g, view)
  },
  look: turnLook,
  motion: turnMotion,
  order: () => controls.command('smart'),
  teach: turnTeach,
  again,
  home,
  loud: turnLoud,
  cross: turnCross,
  controls: setControls,
})
const controls = new Controls(
  canvas,
  pause,
  (a) => {
    if (a === 'drones') openBay()
    else if (a === 'map') openMap()
    else if (a === 'look') turnLook()
    else {
      pause()
      if (mode === 'pause') ui.hide(true)
    }
  },
  (make) => ui.setPad(make),
)
const field = new Field(primary, store, (code) => actionOf(controls.setup, codeOf(code)) === 'map')
const photo = new Photo()
function openMap() {
  const playing = mode === 'play'
  if (playing) pause()
  if (mode === 'pause') field.open(g, playing)
}
// Between areas: opened at each crossing once the veil is drawn, left by Continue.
const shop = new Shop(leave, Math.random, store)
// The drones' own screen, over the stopped game: opened by its key or its pad in play, and closed by Done, Esc or the
// same key straight back into play. It has nothing to do with the pause screen.
const bay = new Bay(
  () => {
    if (mode !== 'bay') return
    acc = 0
    controls.begin(g)
    show('play')
  },
  (code) => actionOf(controls.setup, codeOf(code)) === 'drones',
  store,
)
function openBay() {
  if (mode !== 'play' || !g.active || bay.isOpen) return
  halt()
  show('bay')
  bay.open(g)
  lesson?.sawDrones()
  store()
}

// The keys, the aim and the thumbs, as chosen under Controls.
function setControls(s: Setup) {
  controls.setup = s
  try {
    localStorage.setItem('final-swarm-controls', JSON.stringify(s))
  } catch {
    // Kept for this visit only.
  }
}
try {
  controls.setup = keptSetup(localStorage.getItem('final-swarm-controls'))
} catch {
  // No storage: the keys as they come.
}
ui.setControls(controls.setup)

// How the drones are drawn: see-through unless the player chose otherwise, remembered between visits.
let look: Look = 'sheer'
try {
  look = keptLook(localStorage.getItem('final-swarm-drones'))
} catch {
  // No storage: see-through.
}
ui.setLook(look)
function turnLook() {
  look = nextLook(look)
  ui.setLook(look)
  if (view && !title) view.look = look
  redraw = true
  try {
    localStorage.setItem('final-swarm-drones', look)
  } catch {
    // Kept for this visit only.
  }
}

// The crosshair, as chosen in Settings.
let cross: Crosshair = keptCrosshair(null)
try {
  cross = keptCrosshair(localStorage.getItem('final-swarm-crosshair'))
} catch {
  // No storage: the plain one.
}
ui.setCrosshair(cross)
function turnCross(part: Part) {
  cross = nextCrosshair(cross, part)
  ui.setCrosshair(cross)
  try {
    localStorage.setItem('final-swarm-crosshair', JSON.stringify(cross))
  } catch {
    // Kept for this visit only.
  }
}

// The camera's jolt, roll and dash zoom. An explicit choice takes priority over the device preference.
let savedMotion = null
try {
  savedMotion = localStorage.getItem('final-swarm-motion')
} catch {
  // Follow the device if storage is blocked.
}
let motion = keptMotion(savedMotion, matchMedia('(prefers-reduced-motion: reduce)').matches)
ui.setMotion(motion)
function turnMotion() {
  motion = nextMotion(motion)
  ui.setMotion(motion)
  view.motion = motionScale[motion]
  redraw = true
  try {
    localStorage.setItem('final-swarm-motion', motion)
  } catch {
    // Kept for this visit only.
  }
}

// How loud it all is.
let loud = 0.8
try {
  const kept = parseFloat(localStorage.getItem('final-swarm-sound') ?? '')
  if (kept >= 0 && kept <= 1) loud = kept
} catch {
  // No storage: as it comes.
}
ui.setLoud(loud)
setVolume(loud)
function turnLoud(v: number) {
  loud = v
  ui.setLoud(v)
  setVolume(v)
  try {
    localStorage.setItem('final-swarm-sound', '' + v)
  } catch {
    // Kept for this visit only.
  }
}

// The village teaches unless the player turned that off, on the main menu and remembered between visits. While
// it is on, every new run is taught from the first step.
let lesson: Lesson | undefined
let teaching = true
let taught = false
try {
  teaching = localStorage.getItem('final-swarm-tutorial') !== 'off'
} catch {
  // No storage: it teaches.
}
ui.setTeach(teaching)
function turnTeach() {
  teaching = !teaching
  ui.setTeach(teaching)
  // Turned off in the village it waits where it was, and carries on from there if it is turned on again.
  taught = false
  if (!lesson && g.t) carryOn()
  try {
    localStorage.setItem('final-swarm-tutorial', teaching ? 'on' : 'off')
  } catch {
    // Kept for this visit only.
  }
}
const learn = () => void (lesson = teaching && !taught && !g.area ? new Lesson(g) : undefined)
// A run gone back to with the tutorial off keeps the step it was at, for when it is turned on again.
let left: Pick<Kept, 'lesson' | 'practice'> | undefined
function carryOn() {
  learn()
  if (!lesson || left?.lesson === undefined) return
  lesson.resume(g, left.lesson, left.practice)
  left = undefined
}
function instruct() {
  if (!lesson || !teaching) return
  if (lesson.update(g)) g.cue('ready', g.p, 0.6)
  if (lesson.over) {
    lesson = undefined
    taught = true
  }
}
window.addEventListener('keydown', (e) => {
  // In play the controls see to these themselves.
  if (e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || mode !== 'pause') return
  const a = actionOf(controls.setup, codeOf(e.code))
  if (a !== 'look' && a !== 'hide' && a !== 'map') return
  e.preventDefault()
  if (a === 'look') turnLook()
  else if (a === 'map') openMap()
  else ui.hide()
})

// `?dev` only: what happened to each run, so a script can tell one death from two and check that
// every restart starts clean. Nothing in the game reads it.
const dev = location.search.includes('dev')
const ledger = {
  runs: 1,
  deaths: 0,
  deathCues: 0,
  restarts: 0,
  ends: 0,
  events: [] as { kind: string; run: number; mode: Mode; t: number; hp: number; death: number }[],
}
function record(kind: string) {
  if (!dev) return
  const e = ledger.events
  e.push({ kind, run: ledger.runs, mode, t: g.t, hp: g.hp, death: g.death })
  if (e.length > 400) e.shift()
}

function show(next: Mode) {
  mode = next
  ui.show(next)
}
// The run is kept in the browser as it goes, so closing the tab does not lose it. A death, the ending or Start over
// removes it. Nothing is written from the start screen, so a second tab left there never touches the first one's run.
let kept: Kept | undefined
let keptAt = 0
let stored = false
// The save as this tab last read or wrote it, so it can tell when another tab has played on since.
let known: string | null = null
// Whether the run waiting at the main menu is in the browser as it is here.
let safe = false
// Only a fresh write can tell the recovery screen this particular pause is saved.
// There is no checkpoint to report on the title screen or after a run is over.
function store(): boolean | undefined {
  if (mode !== 'play' && mode !== 'pause' && mode !== 'shop' && mode !== 'bay') return
  keptAt = performance.now()
  if (g.death || g.ending) {
    settle()
    return
  }
  const text = keep(g, {
    seen: [...shop.visited],
    visit: shop.wares,
    ...lessonNow(),
    taught,
  })
  if (!text) return false
  try {
    localStorage.setItem(KEY, text)
    stored = true
    known = text
    return true
  } catch {
    // No storage, or none left: the run lasts as long as the tab.
    return false
  }
}
function discard() {
  kept = undefined
  if (!stored) return
  stored = false
  try {
    // One another tab has written since is that tab's run, not this one's.
    if (localStorage.getItem(KEY) === known) localStorage.removeItem(KEY)
    known = null
  } catch {
    // Nothing was kept.
  }
}
// Whether another tab has played on, or lost its run, since this one last looked.
function moved() {
  try {
    return localStorage.getItem(KEY) !== known
  } catch {
    return false
  }
}
// The step the tutorial is at, taught or waiting.
const lessonNow = () => (lesson ? { lesson: lesson.at, practice: lesson.practice } : left)
// What the run came to, and the best one yet kept for next time. Counted as the run is lost or won, not when its results
// come up, so that closing the page in between loses nothing.
let tallied = false
function tally(won: boolean) {
  tallied = true
  let old
  try {
    old = keptBest(localStorage.getItem(BEST))
  } catch {
    // No storage: only this run is shown.
  }
  const { results, best } = reckon(g, won, old)
  ui.setResults(results)
  try {
    localStorage.setItem(BEST, JSON.stringify(best))
  } catch {
    // The same.
  }
}
// A run that is lost or won: counted, and then no longer kept.
function settle() {
  if (!tallied) tally(!!g.ending)
  discard()
}
function halt() {
  controls.stop()
  // A shot still waiting for the gun is dropped with everything else that was held.
  g.tap = 0
  g.trigger = false
}
function pause() {
  if (mode !== 'play' || !g.active) return
  halt()
  ui.paused(g)
  show('pause')
  return store()
}
// Whether the sound has been started by a press: a browser lets it start from nothing else.
let heard = false
// The one button: Begin, Continue or Begin again.
function primary() {
  soundOn()
  heard = true
  if (mode === 'loading' || mode === 'play' || mode === 'shop' || mode === 'bay') return
  if (mode === 'death' || mode === 'end') {
    record('restart')
    ledger.restarts++
    ledger.runs++
    fresh()
  }
  start()
}
// Takes up what is in the browser now in place of what this tab had.
function reread() {
  stored = false
  fresh()
  prepare()
}
function start() {
  // Another tab has played on: Continue goes on from there. If that run is over, or there was none here before, the menu
  // shows how things stand and waits for another press.
  if (mode === 'start' && moved()) {
    const had = !!kept
    reread()
    if (!had || !kept) return menu()
  }
  // Off the main menu: a cut, and the run fades in.
  if (title) ui.cut()
  title = false
  view.look = look
  acc = 0
  const back = kept
  kept = undefined
  if (back) {
    ui.setKept()
    // Closed in the shop: back to the same wares, with what was bought still bought.
    if (back.visit) {
      g.crossing = 0.74
      g.transition = true
      return browse(back.visit)
    }
    // The tutorial goes on from its step, unless it is off or was turned off here.
    if (back.lesson !== undefined) {
      left = { lesson: back.lesson, practice: back.practice }
      carryOn()
    }
  } else if (!g.t) learn()
  controls.begin(g)
  show('play')
}
// Start over, from the pause screen, or from the start screen when there is a run to go back to.
function again() {
  if (mode !== 'pause' && !(mode === 'start' && kept)) return
  soundOn()
  heard = true
  // Not over a run this menu has never shown.
  if (mode === 'start' && moved()) {
    reread()
    return menu()
  }
  record('restart')
  ledger.restarts++
  ledger.runs++
  fresh()
  start()
}
// The main menu, over a painted picture of its own (art/). It is where the game opens, and where the pause screen, a death
// and the ending can go back to; a run left there is kept, and Continue goes on with it. Nothing is drawn while it is
// open but the one frame under it, so that the first frame of play finds its place built.
let title = false
// Whether the page was just loaded again for an update, so the menu can say why the run stopped.
let fresher = updated()
function menu() {
  title = true
  const u = view.post.final.uniforms
  u.fade.value = u.washAmount.value = u.grey.value = 0
  if (kept) ui.setKept((places[g.area] ?? 'Mothership') + (fresher ? '. The game was updated' : ''))
  fresher = false
  show('start')
  view.render(g, 0)
}
function home() {
  if (mode !== 'pause' && mode !== 'death' && mode !== 'end') return
  if (mode === 'pause') {
    safe = store() === true
    kept = { g, seen: [...shop.visited], ...lessonNow(), taught }
  } else {
    record('restart')
    ledger.restarts++
    ledger.runs++
    fresh()
  }
  lesson = undefined
  ui.cut()
  menu()
}
// The shop opens over the drawn veil: the run is not stepped, the gun lets go and the pointer is freed.
function browse(left?: Kept['visit']) {
  controls.stop()
  shop.open(g, left)
  show('shop')
  record('shop')
  store()
}
// Continue: the next place is built behind the veil and the run resumes in the same press, so on a computer the
// pointer is caught again.
function leave() {
  if (mode !== 'shop') return
  shop.close()
  g.enter(maps[min(maps.length - 1, g.area + 1)]())
  shape(g)
  acc = 0
  controls.begin(g)
  show('play')
  store()
}
function fresh() {
  discard()
  ui.setKept()
  lesson = left = undefined
  taught = tallied = false
  bay.close()
  g = new Run(maps[0]())
  shape(g)
  // Nothing of the last run is left in the screen, the camera, the fingers or the shop.
  ui.reset()
  shop.reset()
  controls.reset()
  const u = view.post.final.uniforms
  u.fade.value = u.washAmount.value = u.grey.value = 0
}

const ear = new V()
const mood: Mood = {
  area: 0,
  indoors: false,
  rain: 0,
  sea: 0,
  fight: 0,
  boss: false,
  health: 1,
  heat: 0,
  hover: false,
  speed: 0,
  swarm: 0,
  death: 0,
  ending: 0,
  menu: true,
}
function sound(dt: number) {
  if (title) {
    // At the main menu: the sea under the cliff, some rain, and nothing of the run left there.
    Object.assign(mood, {
      area: 0,
      indoors: false,
      yaw: 0,
      rain: 0.5,
      roof: false,
      flash: 0,
      sea: 0.8,
      fight: 0,
      boss: false,
      health: 1,
      heat: 0,
    })
    Object.assign(mood, { hover: false, speed: 0, swarm: 5, death: 0, ending: 0, menu: true })
    ambience(mood, dt)
    g.sounds.length = 0
    return
  }
  const m = mood,
    outside = g.area < Area.Halls
  m.area = g.area
  m.yaw = g.viewYaw
  m.indoors = !outside
  const sky = weather(g.area, clamp(g.progress / g.map.length))
  m.rain = sky?.rain ?? 0
  m.flash = sky ? lightning(g.t, sky.storm) : 0
  m.roof = outside && sheltered(g.map, g.p.x, g.p.y + 1.6, g.p.z)
  // The sea is loud on the causeway and at the island's edge, and faint from the moor.
  m.sea = outside
    ? clamp(1 - (g.p.y - SEA) / (g.area === Area.Island ? 26 : 12)) * (g.area === Area.Island ? 1 : 0.5)
    : 0
  m.fight = min(1, g.fight / 1.6)
  m.boss = !!g.boss
  m.health = g.hp / g.maxHP
  m.heat = g.heat
  m.hover = g.flying
  m.speed = hypot(g.velocity.x, g.velocity.z) / 9
  m.swarm = g.fleet.length
  m.death = g.death
  m.ending = g.ending
  m.menu = mode !== 'play' && mode !== 'death' && mode !== 'end'
  ambience(m, dt)
  if (g.sounds.length) {
    if (dev) for (const c of g.sounds) if (c.kind === 'death') ledger.deathCues++
    ear.copy(view.camera.position)
    play(g.sounds, ear, g.viewYaw)
    // Felt in the hands as well, on a controller: being hit, the heavy shot and the end.
    for (const c of g.sounds) {
      if (c.kind === 'hurt') controls.shake(0.5, 0.7, 160)
      else if (c.kind === 'lance') controls.shake(0.8, 0.5, 220)
      else if (c.kind === 'death') controls.shake(1, 1, 600)
    }
    g.sounds.length = 0
  }
}

// What steers when nobody does.
const still = idle()
// A script may steer in place of the controls (`?dev` only), to soak-test a whole run.
let pilot: ((g: Run, dt: number) => Intent) | undefined
// A machine that falls behind draws fewer pixels. Left out of `?dev`, so a script's pictures stay sharp.
const pace = dev && !location.search.includes('pace') ? undefined : new Pace()
function frame(now: number) {
  requestAnimationFrame(frame)
  const took = (now - last) / 1000,
    dt = min(0.1, max(0, took))
  last = now
  if (mode === 'loading' || suspended) return
  controls.poll()
  // Keep exactly the last painted frame for a screenshot, even in a gust or a firefight.
  if (mode === 'pause' || mode === 'bay') {
    sound(dt)
    if (photo.active) photo.frame(dt, controls.cameraStick)
    else if (redraw) view.render(g, 0)
    redraw = false
    return
  }
  redraw = false
  if (pace && mode !== 'shop' && !title && pace.frame(took)) {
    view.scale = pace.scale
    view.resize()
  }
  if (mode === 'play' || mode === 'death' || mode === 'end') {
    acc += dt
    let n = 0
    for (; acc >= step && n < 5; n++, acc -= step) {
      // Once the scavenger is down or the ship is gone nothing is steering: the sampler and any
      // script are left alone, so one death is one death however long the fall lasts.
      shape(g)
      if (controls.padded) controls.slow = !!sighted(g)
      tick(g, steering(mode, g) ? (pilot?.(g, step) ?? controls.sample()) : still, step * tempo(g))
      instruct()
      if (shopDue(mode, g, shop.visited)) {
        browse()
        acc = 0
        break
      }
      if (g.transition) {
        // The veil is fully drawn by now, so building the next place is not seen.
        g.enter(maps[min(maps.length - 1, g.area + 1)]())
        controls.sync(g)
        acc = 0
        break
      }
    }
    if (n === 5) acc = 0
    if (n === 0 && mode === 'play' && !pilot) controls.lookBetweenSteps(g)
    const over = outcome(mode, g)
    if (over) {
      controls.stop()
      show(over)
      record(over)
      if (over === 'death') ledger.deaths++
      else ledger.ends++
    }
  }
  if (g.death || g.ending) settle()
  else if (now - keptAt > 4000) store()
  view.post.final.uniforms.grey.value = g.death ? smooth(0.2, 2.2, g.death) * 0.82 : 0
  const aimed = teaching && mode === 'play' ? lesson?.target(g) : undefined
  ui.teach(g, teaching ? lesson : undefined, aimed, view.camera)
  view.guide = aimed
  ui.update(g, dt)
  sound(dt)
  // The shop's veil hides the place left behind, and the menu has its own picture, so neither is drawn.
  if (mode !== 'shop' && !title) view.render(g, dt)
}

// For checking the game by hand or by script: `?dev` exposes the run and a way to skip ahead.
if (dev)
  Object.assign(window, {
    drone: {
      ledger,
      get g() {
        return g
      },
      get view() {
        return view
      },
      get mode() {
        return mode
      },
      get shop() {
        return shop
      },
      // Walks through the open gate of this area at once, so the shop for this crossing opens.
      cross() {
        if (mode !== 'play') return
        g.clear = true
        g.door = 1
        g.crossing ||= 0.001
      },
      enter(area: number) {
        g.enter(maps[area]())
        controls.sync(g)
      },
      set pilot(f: typeof pilot) {
        pilot = f
      },
    },
  })

window.addEventListener('pagehide', store)
window.addEventListener('resize', () => {
  view?.resize()
  redraw = true
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    store()
    mute()
  } else if (heard && !suspended && mode !== 'loading') soundOn()
})

export function startGraphics() {
  view = new View(canvas, controls.touch)
  view.look = look
  view.motion = motionScale[motion]
}

// The launch screen can paint between opening the save and drawing the first frame.
export function prepare() {
  try {
    known = localStorage.getItem(KEY)
    kept = restore(known, maps)
  } catch {
    // No storage: a new run.
  }
  stored = safe = !!kept
  g = kept?.g ?? new Run(maps[0]())
  if (kept) {
    shop.reset(kept.seen)
    taught = kept.taught
    controls.restoreZoom(g.reach)
  }
  shape(g)
  still.yaw = g.yaw
  return places[g.area] ?? 'Mothership'
}

// A newer game is up: whether the page may be loaded again for it now. Never in the middle of a fight, over the
// results of a run, or when the run could not be saved.
function ready() {
  if (suspended || photo.active) return false
  if (mode === 'start') return !kept || safe
  if (mode === 'play') return g.active && !g.boss && g.fight <= 0 && store() === true
  if (mode === 'pause' && (g.boss || g.fight > 0)) return false
  return (mode === 'pause' || mode === 'shop') && store() === true
}

export function begin() {
  menu()
  watchForUpdate(ready)
  last = performance.now()
  requestAnimationFrame(frame)
}

// A browser may drop the canvas while a phone is in the background. Keep the run here
// until Three.js has rebuilt the context. Leave an active player safely in pause.
export function suspendGraphics() {
  suspended = true
  const saved = mode === 'play' && g.active ? pause() : store()
  mute()
  return saved
}

export function resumeGraphics() {
  view.resize()
  view.render(g, 0)
  last = performance.now()
  suspended = false
  if (heard && !document.hidden) soundOn()
}
