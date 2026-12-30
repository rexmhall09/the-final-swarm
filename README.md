# The Final Swarm

![The scavenger in the village with a swarm of repaired drones overhead](docs/swarm.jpg)

This is a simple vibe coded game. It took me quite a bit of back and forth to make it good and interesting. It's still
slop, but maybe someone will find it fun. Hope you guys enjoy it.

Go fork it and use it for your own thing, or do whatever you want with it.

**[Play it in your browser](https://rexmhall.com/the-final-swarm/)**

You're a scavenger crossing a land stripped bare by the company you used to work for. Repair wrecked drones, build a swarm and take it to the mothership.
A run is about an hour. It works with a keyboard and mouse, a controller, or on a phone.

## Run it

You need [Node](https://nodejs.org) 22 or newer.

```sh
git clone https://github.com/rexmhall09/the-final-swarm.git
cd the-final-swarm
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the game with live reload |
| `npm run build` | Builds the site into `dist/`: plain files, for any static host, at a root or in a folder |
| `npm run check` | Type-checks, and finds code nothing uses |
| `npm run format` | Formats everything with Prettier |
| `npm test` | Runs the tests (needs [Bun](https://bun.sh); they simulate whole fights, so they take a few minutes) |

Add `?dev` to the address and `window.drone` can skip ahead: `drone.cross()` walks through the area's gate.

## How it's made

TypeScript, three.js and Vite, with no other libraries. There are no model files: the drones, monsters, land and
buildings are all written out in code, and so are nearly all the sounds and the music.

- [AGENTS.md](AGENTS.md): how the code fits together and how to change it. Point your coding agent at the repo and it
  will find this by itself.
- [docs/guide.md](docs/guide.md): how everything in the game works. It has spoilers.
- [docs/design.md](docs/design.md): what it set out to be.

## Fork it

`npm run build` needs no settings. To put your fork on GitHub Pages, choose **GitHub Actions** under **Settings → Pages**,
and every push to `main` publishes it. `index.html` has this copy's address in its preview tags; change those to yours.

## Licence

The code is [MIT](LICENSE). The fonts are Texturina and Alegreya Sans, under the
[SIL Open Font License](src/art/fonts/LICENSE.txt). The recorded footsteps, impacts and explosions are by
[Kenney](https://kenney.nl), public domain (CC0).
