# Working on The Final Swarm

A third-person browser game in TypeScript, three.js and Vite. No framework, no other libraries, no model files.

Run `npm run format`, `npm run check`, `npm test` and `npm run build` before you finish. The whole suite takes minutes, so
run the files near your change first (`bun test src/drones`). `bun test --shard=1/3` runs a third of it.

## How it fits together

A run is plain data that a fixed step moves on, and everything on the screen is drawn from it. So the rules can be tested
without a browser, and a change to the picture can't change a fight.

1. `src/app/main.ts` owns the page: the frame loop, the modes (menu, play, pause, shop) and what joins the parts.
2. `src/input/` turns keys, mouse, touch or a controller into an `Intent`: where to go, where to aim, what to press.
3. `src/game/tick.ts` steps a `Run` (`src/game/session.ts`) by a 60th of a second with that intent. All rules live here.
4. `src/render/view.ts` draws the `Run`: once a frame, from primitives, into instanced batches (`paint.ts`).
5. `src/ui/` draws the HUD and menus as HTML over the canvas. `src/audio/` plays what the step put in `run.sounds`.

| Folder | What's in it |
| --- | --- |
| `src/app` | Start-up, the frame loop, and drawing less sharply when frames are slow |
| `src/game` | The rules: the run, the scavenger's movement, drones' jobs, enemies, shop prices, upgrades, saves |
| `src/world` | The six areas and what stands on them. One file per place, laid out by hand |
| `src/drones` | How the 38 friendly drones look |
| `src/hero` | How the scavenger looks and moves |
| `src/enemies` | How enemies and guardians look, and the guardians' attacks |
| `src/render` | The shaders, light, camera and effects |
| `src/ui` | HUD, menus, map, shop, photo mode and all the CSS |
| `src/input` | Key bindings, touch layout, controllers |
| `src/audio` | Every sound, made from arithmetic, and the music |
| `src/finale` | The ending |
| `src/art` | Fonts, the icon, and the menu picture with the script that paints it (`paint.html`) |

Tests sit beside what they test. [docs/guide.md](docs/guide.md) says how everything in the game behaves: keep it true when
you change a rule.

## Common changes

**Tune something.** Drone, upgrade and price numbers are in `src/game/catalog.ts` and `market.ts`. Enemy health, speed and
damage are in `session.ts`. The tests in `fair.test.ts`, `combat.test.ts` and `swarm.test.ts` guard the balance.

**Add a drone.**

1. Its name, role and family in `src/game/catalog.ts`, and its name in `Bot` in `src/game/ids.ts`. Drones, upgrades and
   areas are kept in saves as numbers, so add at the end, and write `Bot.Lancer` or `Up.DoubleJump`, never the number.
2. What it does in `src/game/session.ts`, or `elite.ts` if only the shop has it.
3. Its body in `src/drones/crewBodies.ts`, modelled with `Shell` (`crewMesh.ts`), and its moving parts in `crewElite.ts`.
   `crew.test.ts` checks that it's in one piece, near its size and unlike the others.

**Add an enemy.** Its kind, size and name in `session.ts`, how it's drawn in `src/enemies`, and where it stands in the area's
file in `src/world`.

**Add an area.** A function that returns a `Landscape` (`src/ui/map.ts`), listed in `maps` in `main.ts`. `village.ts` is the
smallest one to copy.

**See it.** `?dev` on the address gives `window.drone`: `drone.g` is the run, `drone.cross()` leaves the area. `survey.html`
looks at any place or model by itself: `go(area, metresAlongTheRoute)` in the console.

## The look

- Flat colour and clear shapes: painted, not shiny. Every drone and enemy is known by its outline alone.
- Friendly drones are machines. The part that does the job is the biggest part.
- Only machines explode. Living things fall and vanish.
- The screen in play stays nearly empty. Few words, plain ones; show the key rather than explain it.
- Menus are torn dark panels with paint, not cards, glows or tiny grey text.
- Everything works on a phone, with touch, at every screen size, without scrolling.

## Rules worth keeping

- Never read the clock in the rules: use the run's own time. Chance comes from the run's seed, or from an `rnd` passed in,
  so tests can play the same fight twice.
- A save must survive an update. If its shape changes, teach `save.ts` to read the old one and add a test.
- Draw through the batches in `paint.ts`. A new mesh for each thing is what makes it slow.
- Phones skip the smallest details (`fine`). Check both.
