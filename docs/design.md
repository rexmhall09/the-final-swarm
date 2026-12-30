# The Final Swarm: the design

What the game set out to be, written before and while it was built. Where it differs from the game, the game is right:
[guide.md](guide.md) describes that.

## In one line

A hooded scavenger, as far as they know the last human, crosses a stripped, misty land of bog, moor and sea cliffs,
with a growing swarm of drones to destroy the AI that ruined the world. About an hour, third person,
in the art style and vibe of Risk of Rain, with original assets.

## Story

- Civilisation has collapsed and almost nothing is left. The company, Anthracore, was a mining company that built an AI
  to dig faster. Now it is entirely AI. The growth in its halls is living matter the AI designed.
- The AI is stripping the world: mining and draining it, leaving the land grey and dead.
- The AI is afraid of being turned off. This is only hinted at, never explained.
- The scavenger worked for the company, helped build the AI and programmed the drones, which is why wrecked ones still
  follow them. They go after it out of guilt.
- The ending: the scavenger enters the drone mothership, destroys its power core and blows it up, and dies in
  the explosion, which ends humanity. Keep this subtle, never spelled out.
- The story is told mostly through the places. A few plain lines in the tutorial, at each crossing and at the end speak
  to the player as "you" (`lesson.ts`, `market.ts`, `interface.ts`). There is no dialogue and there are no signs or logs.
- The area 4 mini-boss, a cyborg that was once a person, quietly hints that the scavenger isn't the first.

## Structure

Small open-world areas, Risk of Rain–like, each with one obvious way on to the next, guarded by a mini-boss.
Difficulty rises with time and with each area. Dying restarts the whole game, and nothing carries over between runs.

| Part | Place | Mini-boss | Time |
|---|---|---|---|
| Start | Abandoned village: a quiet opening | none | short |
| 1 | Remote surface: bog, coast and cliffs, hills with stone walls | Bog monster wired with machine parts | ~15 min |
| 2 | The island, across a causeway or bridge: part steep rock (stone huts, steps, ruins built in), part low green land (fallen masts, wrecked machines, dead drones). Most drones are found here | Tower defence: an old mast turned living turret, with drones around it | ~15 min |
| 3 | Facility: endless server halls, half grown over by living matter the AI designed | The halls themselves: racks and walls that move and attack | shorter |
| 4 | The facility's main room | A twisted human: a cyborg that was once a person | shorter |
| 5 | Inside the drone mothership (holds the AI servers), with cyborg defenders | The power core: destroy it to blow up the ship | shorter |

Pacing: longer outside, quicker in the facility, so it gets tense near the end.

The surface looks old and new at once and isn't any real place, with no text or signs. It is never said
where or when it is. The land is bog, moor and sea cliffs, and very misty.

## The scavenger

- Hooded, with a long vermilion scarf. No mask: nothing shows inside the hood but the dark.
- Movement: sprint, jump, dodge/dash. Movement drones add lift/hover, speed, and carrying across gaps.
- Gun: high-tech but scrappy, a power gun that fires a pastel-yellow laser.

## Drones

- Fully automatic: they follow you and act on their own.
- The drone cap grows with upgrades but starts high, so it usually feels unlimited. Late runs are a big swarm.
- Types, each with variants: gunner/laser, repair/healing, shield, salvage/magnet, EMP/stun, harpoon/tether,
  movement (lift/hover, speed, carry across gaps).
- Ways to get them: hack enemy drones after you kill them, build from scrap, find and repair, buy or trade.

## Power-ups and economy

- Upgrades, not items: nothing to use or manage, each one just makes you, your gun or your drones better. They stack. No active gadgets.
- Scrap: to build and buy. Power cells: to hack and repair.
- Keep it simple and not too many: about 15 drone types and 30 or so upgrades, nothing too crazy.

### The first list

**15 drones**

| # | Drone | What it does |
|---|---|---|
| 1 | Gunner | Shoots a small yellow laser at the nearest enemy. |
| 2 | Heavy gunner | Slow, big, hard-hitting shots. |
| 3 | Rapid gunner | Fast, weak shots. |
| 4 | Repair | Slowly heals you. |
| 5 | Mender | Repairs your other drones. |
| 6 | Shield | Keeps a bubble around you that soaks up some hits. |
| 7 | Barrier | Blocks shots coming at you from the front. |
| 8 | Salvage | Picks up scrap for you. |
| 9 | Seeker | Finds power cells and crates and points to them. |
| 10 | EMP | Now and then stuns enemies near you. |
| 11 | Slow field | Slows enemies around it. |
| 12 | Harpoon | Pulls an enemy in towards you. |
| 13 | Anchor | Pins an enemy in place for a few seconds. |
| 14 | Lift | Hold jump to hover; carries you up ledges and across gaps. |
| 15 | Booster | Makes you run faster. |

**31 upgrades** (each stacks)

| Group | Items |
|---|---|
| Gun (9) | Faster fire · More damage · Wider beam · Piercing shots · Bouncing shots · Critical hits · Longer range · Less overheating · Targeting |
| Drones (8) | Drone damage · Drone health · More drone slots · Drones repair themselves · Drone fire rate · Cheaper drones · Stronger hacked drones · Drones get a small shield |
| Scavenger (8) | Max health · Health regen · Move speed · Extra jump · Faster dodge cooldown · Armour · Heal on kill · Longer sprint |
| Scrap and cells (6) | More scrap from kills · More power cells · Cheaper hacks · Better crates · Bigger pickup range · Scrap when a drone dies |

**Targeting:** each one makes your shots curve slightly towards enemies. With 5 of them you get lock-on, which is really strong.

## Enemies

- Hunter drones: small, fast, swarming.
- Crawlers: living monsters, some with machine parts.
- Cyborg soldiers: tougher, with guns or shields.
- Strippers/harvesters: machines stripping the land that fight back when you come close.

### Unique monsters

Each area has one or more unique monsters of its own: stronger than regular enemies, but not mini-bosses.

- **Crossing to the island:** a sea monster at the bridge/causeway. Its tentacles or cables grab drones, or you,
  and drag them into the sea.
- **Area 1 (bog, cliffs, hills):**
  - Peat stalker: hides half buried in the bog and lunges up when you walk past.
  - Cliff nester: a winged cyborg creature that nests on the cliffs and swoops down.
  - Wall crawler: something long that moves along the stone walls and bursts out of them.
- **Area 2 (the island):**
  - Scrap golem: wrecked drones and machines piled into a walking body that rebuilds itself.
  - Hut dweller: lives in the old stone huts and comes out when you get close.
  - Signal wraith: a flickering thing that haunts the fallen masts and makes your drones misfire.
- **Facility (server halls, main room, mothership):**
  - Mimic rack: looks like an ordinary server rack until it opens up and attacks.
  - Cooling-pipe thing: lives in the cooling pipes and sprays freezing coolant.
  - Data swarm: a cloud of tiny machines that eats drones.

## Look and sound

- Risk of Rain art style and vibe, with original models, names and music.
- Mostly ambience (wind, rain, sea, machine hum), with a little quiet music that rises a bit in fights.

## After the first playtest (17 December)

Notes from playing the first full version:

- Name: **The Final Swarm**.
- Drone capacity should be easier and more common to raise.
- The two currencies need a point: a shop for other kinds of drones and upgrades between the zones.
- Slightly harder overall. Boss fights much harder, with attack patterns you can learn.
- Each boss drops a special kind of drone that joins for free, adds one to the fleet size, equips itself and looks cool.
- More types of gunner drone, like a splitter.
- Stamina and speed upgrades. Walking takes too much time.
- The camera zooms in and out and rotates around the character. Zoomed in a lot it becomes first person.
- Flying is a drone actually holding you.
- The walking legs should move at the right speed.
- The tall towers dotted around the moor and island made no sense and are gone.
- More polish everywhere: environment, animations, everything.
