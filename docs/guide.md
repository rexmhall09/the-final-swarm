# The Final Swarm: how everything works

What the game does, from the menu to the last guardian, with the rules behind it. To run it, see the
[README](../README.md). To change it, start with [AGENTS.md](../AGENTS.md).

## Starting

The painted coast appears while the game loads. If the files fail to load, check your connection and press
**Try again**. The 3D view needs WebGL 2. If the browser interrupts the graphics during play, the game
pauses and tries to save the run on this device. When the picture returns, choose **Continue** to resume.
If the picture stays missing, **Reload game** returns to the main menu. If the game couldn't save, wait
for the picture to return. Reloading loses anything since the last successful save.

On the main menu, **New game** starts a run and captures the mouse. With a run kept, **Continue** comes
first and says where you left it. **Main menu** on the pause screen takes you back there and keeps your
run. You can also return to the main menu after a death or the ending.

Esc or the pause button freezes the picture. Choose **Controls**
to see or change the keys or **Continue** to resume. For a clean screenshot, press **H** during play or choose
**Hide menu** while paused. Tap the picture or press **H** again to bring the controls back. Dying shows
**You died** and **Begin again**, which starts a fresh run in the village. **Start over**, on the pause screen, does
the same without dying; it asks once more first.

**The run is saved as you play**, in that browser, every few seconds and as the tab closes. Open the page again and
**Continue** goes on from where you were: the same place, health, drones, finds and foes, with a guardian as hurt as you
left it, or the same shop page with your choice still highlighted. Purchases, trades and changes to the fleet save
straight away. The camera distance, gun heat, charged heavy shots, stamina and tutorial steps come back too.
**New game** on the main menu begins a new run instead, after asking. There is one
save, and dying, finishing or starting over removes it. A game update keeps it; if the update rebuilt the area you were
in, you go on from that area's start. The rules are in `save.ts`.

**An open page updates itself.** It looks for a newer game every two minutes. When there is one it waits for the fight to
end, saves the run and loads again, and the main menu says so beside **Continue**. It never does this during a guardian's
fight, over the results of a run, or when the run can't be saved. Machines saved before they were made tougher come back
as hurt as they were, with their new health. The rules are in `update.ts`.

**Settings** on the main menu and the pause screen remembers the sound level, crosshair, drone visibility,
tutorial and camera motion on this device. **Camera motion** cycles through Full, Reduced and Steady.
Steady takes out impact shake, roll and dash zoom. A device set to reduce motion starts on Steady.
The controls and aim stay the same in all three modes.

The pause screen shows the area and elapsed time. In play the heart shows current and maximum health,
with shield points in blue. Dash and the heavy shot count down in seconds until ready, including on the
touch pads. A guardian's bar shows the percentage of health left, and
says when it is raging, when its plating is torn and when it is reeling and open to hits.

The radio on the scavenger's back shows health even with the interface hidden. Each of its four bars
stands for a quarter of the health pool and the lights turn red below 30%. A blue lens means a shield
is up. When it takes a hit, a ripple spreads from the direction of the blow.

## The tutorial

The village teaches the game by having it played, one thing at a time: walk, jump and dash, shoot down a scout, break an
armoured one with a heavy shot, mend a drone with cells, build one with scrap, open the drones' screen, post them and call
them back, open a crate, send them at a hunter, bring down both, go through the gate. The scout and the armoured one do
not fight back. Each step is the keys themselves, drawn as they are under the hand and going down as they are pressed, a
few words and a yellow arrow over the thing it is about, which waits at the side of the screen when that is out of sight.
A stroke under the words fills as it is done. The story lines pass low on the screen by themselves. On a touch screen the
pads it asks for light up. Nothing is locked. **Tutorial**
on the main menu turns it off, remembered on that device; while it is on, every new run teaches, after
**Start over** and after dying too. The steps are in `lesson.ts`; the story lines between areas are `lore` in `market.ts`.

## Controls

These are the keys as they come. **Controls**, on the main menu, the pause screen and in Settings, changes any of them: press
a place, then the key or mouse button it should have. Esc leaves it alone, Backspace empties it, and a key given to one
action is taken from the other. There too: aim speed, **Invert up and down**, on a touch screen which thumb has the stick,
and **Reset all**. Prompts and the tutorial name the keys you chose. The list and its rules are in `binds.ts`.

| | Keyboard and mouse | Touch |
|---|---|---|
| Move | W A S D | Floating stick: press anywhere on the left side |
| Sprint | Hold Shift | Push the stick past the ring |
| Aim | Move the mouse (you can aim while firing) | Drag the open glass; dragging on the Fire pad also aims |
| Fire | Hold left button | Hold the Fire pad |
| Jump | Space | Jump pad |
| Lift (hover) | Hold Space in the air | Hold the Jump pad in the air |
| Heavy shot | Right button or F | Heavy pad, above Jump |
| Dash | Q | Dash pad |
| Use (buy, hack, repair, open) | E | Use pad |
| Drones: attack what you aim at | 1 | Orders button, left of the drone button, with an enemy under the crosshair |
| Drones: guard the spot you aim at | 2 | Orders button, aimed at the ground |
| Drones: follow again | 3 | Orders button, while they are away |
| Drones (swap who flies) | Tab | Drone button, left of Pause |
| Field map and upgrades | M | Pause, then Field map |
| See-through, solid or hidden drones | G | Your drones, in Settings |
| Zoom | Mouse wheel | Pinch |
| Orbit the camera | Hold C or the middle button and move the mouse | Slide two fingers on the open glass |
| First person | V, or zoom all the way in | Tap the open glass twice; again to leave |
| Pause | Esc | Pause button |

**A game controller** works too, in play and in every menu, as soon as something on it is touched; the mouse, a key or a
finger takes over again. Prompts and the tutorial use the names on the pad (Xbox, PlayStation or Nintendo), and **Controls**
lists them. The rules are in `pad.ts`.

| Controller (Xbox names) | |
|---|---|
| Left stick, right stick | Move, aim (slower while the sight is on an enemy) |
| RT, LT | Fire, heavy shot |
| A | Jump, hold to fly |
| B or RB | Dash |
| X | Use |
| Y or View | Drones screen |
| Press the left stick | Sprint, until the stick is let go |
| Press the right stick | First person |
| LB | One order for the drones: attack or guard what you aim at, or come back |
| D-pad up, right, down | Attack, guard, follow |
| D-pad left | Field map and upgrades |
| Menu | Pause |

In a menu the D-pad or left stick moves, A presses, B goes back, and LB or RB changes tabs in the shop and field map. The arrow keys
move through every menu as well.

## Taking a photo

Choose **Photo mode** from Pause. The world stays frozen while you move the camera. Drag, use WASD or
move the right stick to orbit. Zoom with the wheel, a pinch or the − and + buttons. Raise or lower the
focus with Page Up and Page Down or the up and down buttons.

**G** toggles a grid. **F** moves the scavenger from the centre to the left third, then the right third,
and back. **R** resets the camera. **H** hides the tools for a preview. Tap the picture or press **H** or
**Esc** to leave the preview.

**Save PNG** downloads the picture without the tools, grid or game interface. Close Photo mode with **Esc**
or the back button to return to Pause with your original aim and zoom.

## Finding your way

**M** opens the field map and stops the clock. **M** or **Esc** takes you back. Opening it from Pause returns you to
Pause. The map is a traced outline: the coast outdoors, the walls indoors. The mint line is the main route, dashed ahead
and solid where you have been, and the arrow is where you are and which way you are looking. North is to the right on
wide screens.

The list beside the map has one row for all the harvesters left and one for the alarm posts; either picks the nearest.
Select a symbol or a row to pin it. An amber pointer and the straight-line distance appear on the compass
alongside the usual way forward. Select the same destination again to clear it, or walk there. The map remembers
your trail, visits and pin when you Continue. Each new area starts a fresh map. Zoom with the wheel, a pinch or the
plus and minus buttons. Drag to pan and press the four corners to see the whole area again.

**Upgrades** shows what you have in this run, how many times each upgrade has stacked, the effect you get now and
which drone teams or empty slots give you a bonus. It also shows your health, flying drones, scrap and cells.

A tap on Fire, with the mouse or the pad, is always one shot, even if it is over before the next game step; holding
it keeps firing, and a tap that a pause, a lost focus or a cancelled finger interrupts shoots nothing. Movement keys
still held after a pause or a lost focus carry on without pressing them again.

Look around while moving to check behind you. Release to swing back over your shoulder, or fire to turn and
shoot where you're looking. Near a post the camera tucks in. It slides back out when the way is clear.

The touch layout turns on by itself on a touch screen. The stick is on the left and
Fire, Jump, Dash, the heavy shot and Use are on the right. Turning the phone lets go of anything held, so nothing stays stuck.

Sprinting uses stamina, shown on the sprint bar. When it runs out you are tired until it refills. A jump taken at a
sprint keeps its pace through the air, and stamina is spent only on the ground.
Hover only works with a Lift drone in your fleet. Each Lift drone carries you for under five seconds; when it is
spent, shot down or snared the next one takes over, with a small dip as you change hands. The climb levels out at a
ceiling about seven metres over where you took off.

**Ladders** go up the lookouts, the pump and the gantries. Walk into one to climb, let go of the stick or keys to
hang on, pull back to slide down, and jump to let go. The gun is slung on your back while you climb and comes round in
one hand when you fire.

The **heavy shot** is the gun's whole charge at once: under a third of a second to charge, then a beam through
everything on its line for twelve times a normal shot. Each enemy it hits is stunned for over a second and thrown
back about three metres; the blast where it lands hits everyone close by for a third as much. A guardian is only
slowed. It takes six seconds to recharge, shown on the third small bar and on its pad. The **Stronger heavy shot** upgrade
makes it hit harder and recharge sooner.

Drones are see-through by default, so they never hide the way or an enemy. G (or **Your drones** in Settings) shows them all solid, then hides them, then back. A see-through drone is a faint shape in a dashed outline, and
turns solid while it shoots or carries you. Hidden drones still fight; only a Lift drone carrying you is drawn. The choice is remembered.

**Orders** go to every drone that attacks (the shop's Gannet, Starling, Kiln, Cairn and Lodestone and the Thresher among
them), the Harpoon and the Anchor; the rest stay beside you. **1** sends them all at the
enemy under the crosshair, past nearer ones, until it falls. **2** has them guard the spot under the crosshair, where they
shoot whatever comes in range. **3** calls them back. They go 26 metres from you at most and come back by themselves
when you walk off. An order adds no damage: it chooses where the shots go and where they come from. The rules are in `orders.ts`.

## The screen

- Bottom left: health, with a bar for the shield while you have one and for sprint while it is being used. The dash and the
  heavy shot appear at its end only while they recharge. A touch screen has them on their own pads.
- Top left: scrap, power cells, and how many drones fly out of how many can, with **Full** when no slot is free. Under it a
  tile for every kind of drone flying, with how many there are and the health of the worst off. No kind is ever left out:
  the more there are, the smaller the tiles, in the same corner (`flock.ts`). What the drones were sent to do shows
  under them only while they are away.
- Top right: what to do now and how far off it is.
- A yellow dot by the drone counter, or on its button on a touch screen, says there is scrap enough, or spares enough of its
  type, to upgrade a flying drone.
- While any drone in the air is damaged, a short bar for each shows under the drone counter, red when it is close to being lost.
- Status lines appear when they apply: Chilled, Drones jammed, Overheated, and Caught (dash to break free).
- After a fall the scavenger is put back on ground they walked, and movement held through the fall waits so a held
  key cannot walk straight back over the edge. **Release keys to move** (**Lift thumb to move** on a touch screen)
  shows while that is so, and goes when the keys or stick are let go or the camera is turned to steer another way. It
  shows only while playing, and sits beside any other status line without replacing it.
- On a device that falls behind, the picture is drawn with fewer pixels until it runs smoothly, and sharpens again when
  it can (`pace.ts`). Nothing else changes.
- When a run ends, the screen shows how far it got, how long it took, how many enemies it destroyed, what killed
  you and which drones were flying. From the second run on it also says how that measures against your best, which the browser keeps (`record.ts`).
  Six brush strokes show how far along the route it got, and if a guardian won, how much health it had left.
- On a touch screen the Jump pad stays drawn with a Lift drone. Its rim turns teal and it drains as the drone carries you.
- The arrow at the top points along the route. Near a guardian it turns to the guardian, and once that is down
  it points to the open gate. In the server halls and the assembly room, light also runs along the floor to the gate.

## The route

The village (the start), then the moor, the causeway and the island, the server halls, the main room, and the
mothership. Each area is a route with one way on, guarded by its guardian. The difficulty rises as you go. How hard the
whole run is (`BITE`, `TOUGH` and `EAGER`) is set at the top of `session.ts`.

Every area also has side ways that end somewhere, always with something to find and usually something guarding it: a
croft over the village, a drover's house and a gully on the moor, the ferrymen's houses, a point and a sand spit on the
island, rooms off the halls and the main room, and two galleries down the mothership's nave.

**Places off the way**, each with its best find somewhere you have to climb, jump or look for:

- **Village**: a harbour under the cliff with a trawler tied up, and a ring fort above the croft with a tunnel under its bank.
- **Moor**: a passage grave in a ring of standing stones, and a cave with ledges round its pool and a way up on to its roof.
- **Island**: the hold of a carrier that broke up on the shore, and the bones of a sea giant. Two fallen ribs are the way up on to its back.
- **Server halls**: the cooling plant.
- **Main room**: the practice street, the village built again indoors to rehearse on.
- **Mothership**: the glass garden, a piece of living land the company keeps under a dome.

From the moor on, benches out there sell **upgrades** for cells and one of them sells a **drone slot**. The village has
none yet, and no enemies either.

The moor and the island end in cliffs over the sea, not mountains.

**Exploring brings them out.** New enemies come sooner while you walk ground you have not walked yet, and slowly while you
stay where you have been.

**Being slow costs you.** Every five minutes of a run (the shop and the pause screen don't count) the machines get
stronger, and a line says so: 5% more health for those that come after it and 4% harder hits, up to an hour in.
Guardians are left out of it. The tutorial warns of it at its last step, and the pause screen counts down to the next time.

**The weather changes as you go.** Dawn over the village gives way to a break in the clouds on the moor,
a storm over the bog, sea fog at the crossing and a gold evening round the mast. Rain darkens the paths
and gathers in shallow puddles. Drops and footsteps send rings across the water. Roofs give shelter,
except where there is a hole overhead, and rain and wind sound muffled beneath them. On the moor, thunder follows
each flash of lightning. The weather leaves movement and combat unchanged.

## Freeing the land

Each **harvester** on the moor and the island drains the land for nineteen metres round it: the ground is grey and cracked, the
grass lies flat, and what is drawn out goes up into the sky in a pale column that can be seen from far off. Destroy it and the
life sweeps back out, with flowers. Standing there gives back about a third of your health. A line counts them (**Land freed: 1 of 3**), and the last of an area's brings
up a free crate. The rules are in `blight.ts`, the flowers in `meadow.ts`.
The area's guardian draws on that land: with all of it freed it has 15% less health, and a share of that for each harvester.

## The shop

The shop opens at every crossing, once the veil is drawn: leaving the village, the moor, the island, the server
halls and the main room. The run waits while it is open: the clock, every fight and the gun all stop.

It is four pages, one thing to decide on each, and one button that goes on to the next:

1. **The story.** What the place you cleared was, and what clearing it paid: eight cells after the village, then scrap and
   cells that grow with each crossing.
2. **Pick a drone.** Tap a card, then the button.
3. **Upgrades.** Tap one to buy it.
4. **Your drones.** Who flies and who waits, below. **Back** returns to the upgrades.

- **Take one drone, free.** Three are offered and one is taken. These ten drones come from the shop alone: they are
  never found, built or sold anywhere else. The one you take cannot be broken and is never lost, but it needs a slot:
  with none free it waits with your spares.
- **You or your drones.** The shelf has two sides at the same price, and clearing an area pays for two things or fewer
  out of six. **You**: a gun upgrade, a power and one for your body (Double jump at the first shop). **Your drones**: a
  drone slot, which can be bought again for 2 cells more each time, and two upgrades. One thing costs 3 cells at the
  first shop, then 6, 8, 10 and 12.
- **Trade**: eight scrap for a cell on the upgrades page, or a cell for four scrap on the drones page, as often as you like.
- The button is armed half a second after a page opens, and keys held or repeated from the fight never buy or leave.

## Scrap, cells and finds

- **Scrap** comes from kills. Walk over it, or let a Salvage drone or a Retriever bring it in. It pays for building and
  trading for drones, and for upgrading them.
- **Power cells** come from some kills, from guardians and from clearing an area. They pay for upgrades, hacks and
  repairs.
- Tougher enemies leave more: a lone monster leaves three scrap and often a cell, a golem five and a cell, the sea
  monster eight, three cells and a crate. A guardian gives you its scrap and cells at once, more at each one, on the
  same card that shows its drone.
- Scrap and cells are picked up on contact. Everything else needs **Use** (E, or the Use pad) while you stand next
  to it. There are no depots: finds are placed one by one along each area, some of them up on ledges and roofs.

What you find:

- **Wrecks** (cells): the broken drone you see on the pad is repaired and joins you.
- **Build and trade stations** (scrap): one specific drone, shown on the station.
- **Hacks** (cells): a hunter drone sometimes drops its shell; hacking it takes that drone.
- **Crates**: a free upgrade. Better crates can hand over more than one stack.
- **Alarm posts**: a pole with two horns and a red lamp, off the route in every area after the village, with a bell on the
  compass when one is within 120 metres. Ring it and two packs of machines come, the second led by a stronger one.
  Under the compass you can see the pack and how many machines are left. Walk away and that post waits for you,
  even if you start another fight elsewhere. A pack that stops coming at you for 45 seconds no longer
  holds the fight up. Beat them and three upgrades come up round the post, one for your gun, one for you and one for your drones. Take one, twice over
  (a drone slot comes singly), and the others close. Nothing makes you ring it. The rules are in `alarm.ts`.

A drone found with every slot flying is still yours: it goes to your spares (**Goes to your spares**). The prompt is one line:
what it is, what it costs, and why a press would fail when it would.

## Your fleet

- Only as many drones fly as you have slots: three to start, and one more for each slot bought or found in a crate
  (**More drone slots**).
- Each guardian's drone adds one slot of its own, flying or spare. A shop drone needs a slot like any other.
- Every other drone is a **spare**. Spares do nothing, are never hit, and mend while they wait.
  Choose which fly on the shop's last page, or press Tab (or the drone button on a touch screen) at any time; the run
  waits, and Done, Esc or the same key goes straight back to playing. Press a drone and one panel says what it does, with
  **Upgrade**, **Combine** when there are enough of the same drone, and **Fly** or **Take out** beside it. With every slot full, **Fly** asks which drone it should replace: press
  that one. **Take out all** empties every slot.
- **Every drone can be upgraded four times, to level 5**, on the Drones screen, for scrap or with more of the same drone.
  Press a drone to see what its next level does and what it costs. Level 2 makes it half as good again at its one job, and
  level 4 twice as good as it began. Level 3 gives it something new: the Gunner shoots two enemies at once, the Barrier
  sends shots back, the Fixer saves a drone from being destroyed, and so on. Level 5 makes that bigger. The
  Retriever is the exception: every level makes it faster, and nothing else.
  - **Upgrade** pays in scrap. Level 2 costs 15 for a Common drone, 20 Uncommon, 25 Rare and 30 Legendary; level 3 costs
    twice that, level 4 three times and level 5 four times.
  - **Combine** uses up others of the same type instead: one for level 2, two for level 3, three for level 4 and four for
    level 5. An upgraded one counts for every drone that went into it. Spares go before flying ones and plain ones
    before upgraded ones, none above the drone's own level is ever used, and the button says which will go. Finding or
    building the drones is cheaper than the scrap, by about a third.
  - A drone keeps its level as a spare, and each level makes it a quarter tougher. One that is lost gives back half of
    what its levels cost in scrap. A raised drone is a little bigger, trimmed in brass at level 2, with its tools and
    mounts in gold at level 3, black enamel at level 4 and gold enamel at level 5. Its tile says its level.
  - Prices, words and rules are in `levels.ts`.
- **Three flying drones of one type are a team**, and each type's team has its own bonus: Attack, drones hit 25% harder;
  Healing, healing is half as strong again; Defence, you take 20% less damage; Control, slowed, pinned and stunned enemies
  take 30% more damage; Salvage, one more scrap from every piece; Movement, you run 15% faster and dash more often.
- **Each empty slot makes your own gun hit 12% harder**, so flying few drones or none is a way to play too. The Drones screen
  says which bonuses are in force, and nothing about those that are not. The rules are in `teams.ts`.
- The Rapid gunner marks what it hits: your own gun does three tenths more to a marked enemy for two and a half
  seconds. The Heavy gunner's slow shots stagger.
- Drones are automatic, and each type has one job. Plain gunners, healers and shields stay at your shoulders. The
  long guns hang high and behind. Scatter, Arc, Harpoon and Anchor go out to meet the nearest enemy. EMP and Slow
  field circle you. The Seeker flies ahead toward the cell or crate it has found. Salvage flies out to scrap and
  brings it back.
- **The Retriever** leaves you and roams the whole area for scrap you missed. From wherever it is it goes to the nearest
  piece nobody else has gone for, then the next, and comes back when there is none left. The scrap is yours the moment
  it picks it up. Outdoors it flies over the hills, ruins and roofs; indoors it goes round the walls and through the
  doors. A piece it cannot get to it leaves alone for a minute. While one is flying, scrap never fades, however far off.
  Out of your sight nothing hunts it, hits it or wakes because of it, and orders don't reach it. At level 1 it covers
  six metres a second, at level 5 eighteen. It is Rare, and found only as a wreck, in two places far off the way: on the
  moor and in the halls. The rules are in `retriever.ts`.
- Every drone shows its **rarity** and its **type** wherever it is offered or listed. Rarity is how strong it is: Common,
  Uncommon, Rare (the shop's own, and the Retriever) and Legendary (what a guardian leaves). Types are Attack, Healing, Defence, Control,
  Salvage and Movement. The spares are listed rarest first.
- **The EMP** does nothing to a guardian.
- **The Kiln** sets the ground alight, so it goes for enemies on foot and never touches flyers.
- **38 drone types** in all: 24 ordinary, four left by guardians and ten from the shop.

## Enemies

- The enemy under the crosshair, or under fire, is named under its health bar, below the crosshair.
- Each shot leaves a mark at the crosshair for how it landed: a hit, a critical hit, one its armour turned, or armour broken.
  A ring closes round the crosshair while a heavy shot charges, and a stroke goes through it while a gun jammer holds the gun.
- They face you up and down as well as across, and aim where you are at any height.
- Their shots fly twice as fast in each area as in the one before, up to 110 metres a second (`pace` in `ordnance.ts`).
- Enemies sent after you arrive before they act, in just under a second: walkers climb out of the ground and flyers drop
  from above. You can shoot them while they do.
- Off the causeway the sea monster keeps shooting at you, as far as 77 metres, while it has a clear line.
- **Drone hunters** go for your drones, not for you, and are rare: one place in each area from the island on, and one pack
  in four. The island's Shrike dives on them, the halls' data swarm grinds one down, the main room's Loose crane carries one
  off, and the ship's Leech hangs on and drains. Shoot it and it lets go (`raiders.ts`).
- Out in the open an enemy sees you as soon as you can see it (78 metres, as far as enemies are drawn), harvesters
  included, and until then it walks about its ground, so
  none stands frozen in view. Those that lie in wait (peat stalkers, wall crawlers, mimics) stay hidden until you are close.
- **One of a pack is now and then a stronger kind of itself**, a quarter bigger, coloured, named under the crosshair and
  worth an extra cell and two scrap (`strains.ts`). **Armoured**: ordinary shots only wear the plates down, a heavy shot breaks them at once and leaves it reeling.
  **Splitting**: comes apart into two small ones, thrown out to either side. **Burning**: bursts where it dies, a second after. From the island on,
  **Freezing**: slows you inside its ring; and **Healing**: mends the others, so bring it down first. Never in the village, never two in a pack.
- A regular enemy draws no line before it shoots, bites, lunges or dives: its warning is its pose and the glow on it.
  Only a leap or a slam that lands on a spot marks the ground, and only a guardian's sweep draws a line.
- **Cliff nesters** dive the moment they are over you.
- **Wall crawlers** creep along inside the dry-stone walls: grit falls off the coping where one is. Close by it bursts out
  through the stones, runs a ring round you and turns in to lunge. A shot anywhere along its body counts.

### Odd ones

Each lives in one place off the way and nowhere else, and breaks a rule the rest keep (`oddities.ts`). A line says how it
works the first time you meet one.

- **Cave listener** (the cave): blind. It goes for the last thing it heard, so shoot, move, and let it leap at nothing.
- **Walking stone** (round the grave): moves only while you look away. Looked at, it is stone and hard to hurt; a heavy shot cracks it.
- **Traitor drone** (the bones): a wreck that comes online, joins your drones and shoots you in the back. Its light blinks
  red. Your drones do not shoot it until it has shown itself, but you can.
- **False crate** (the hold): bites off some of your scrap and runs. Kill it for twice as much back.
- **Gun jammer** (the cooling plant): your gun is dead near it, all but a few seconds at a time, so your drones have to fight it.
- **Straw double** (the practice street): moves when you move and shoots when you shoot.
- **Drone snapper** (the glass garden): eats your drones, up to three. Kill it soon and they come out alive.

## Guardians

- A shockwave is a clear dome growing from the guardian. Only the bright band along the ground hurts: jump it.
- The mast and the core sweep a beam along the ground. One jump clears it, as it does a shockwave.

- A guardian wakes for two and a half seconds before it attacks, with its name and one line on how to fight it (`showdown.ts`).
- When one falls, time slows for a breath, and each goes its own way: the bog monster falls on its side, breathes out and goes under, the mast is struck by lightning and
  topples, the halls' machine blows up, the Remnant is cut apart by its own light, and the sea monster rears up, falls across the water and sinks. Only machines burst into fire.
- Each area ends at its guardian. It repeats the same round of attacks each time. The round always ends with its
  heaviest move, and right after that the guardian stands open for a moment. Your hits do extra damage then.
- **Each guardian calls up machines of one kind**, thrown out of a column of light: the bog crawlers, the mast Shrikes
  that hunt your drones, the halls soldiers, the Remnant hunters and the core guards. More come at each stage of the
  fight, and another call as it passes from one stage to the next (`summons` in `ordnance.ts`).
- **The Remnant is hunted from hiding.** Its ground is a maze of shelving under a grid, so nothing can be jumped or flown
  over. It knows roughly where you are and runs the aisles after you. Close up its blades take most of a life. Your
  drones go for it over the shelves by themselves and do over twice their damage from up there, so keep corners between
  you. It rushes down an aisle when it sees you: step round a corner and it runs into the shelves and stands stunned for
  three seconds. Left far behind it leaps over and lands near you.
- Each guardian is harder than the last: longer to wear down however strong you are, harder hits and less rest between
  attacks. The power core is far harder than the rest: about 1.4 times the health and 1.4 times the damage that step would give.
- Down to two thirds of its life a guardian rages: it hits, moves and attacks 1.5 times as hard and fast. Down to one
  third it attacks three times as fast as it began, and the core five times. Marks on the ground, sweeps and shots keep
  their own pace, and it still stands open after its heaviest move.
- That is kept beatable: each new stage gives you back 25% of your health, no single hit takes more than 45% of it, the
  moment nothing can hurt you after a hit is longer while it rages, and in its last third it takes half as much damage
  again.
- A guardian that falls leaves a drone of its own. It joins for free, brings its own slot, cannot be damaged
  and is never lost. A card shows it, what it does and what else the guardian gave.
- Guardians leave no drone on the last area. Defeating the last guardian ends the run and destroys the company. The
  last scene shows what becomes of the scavenger, without a word.
- A guardian takes the measure of your fleet the first time it wakes: the more drones alive, and
  the higher their levels, the more life and plating it has. It makes no difference whether you walk up to it or a shot or a drone's fire reaches it first
  on its own ground, so two fleets of one size meet one guardian. The bog, the first, takes half as much of that
  as the others.
- Shots from outside a sleeping guardian's ground glance off. When it wakes, the posts rise and close a
  barrier around the fight. Even a Lift drone can't carry you across until the guardian falls.
- Keep moving if you back away. A column of light marks where the next strike will land.

## Upgrades

**36 upgrades**, and each one stacks. Gun (9), powers (5), drones (8), scavenger (8), and scrap and cells (6). A stack of
damage is worth the same to your gun as to your drones.

- **Aim assist** bends your shots towards enemies: up to 3° off the crosshair for each stack, and 35° with the fifth,
  which is a lock-on and the most it goes to. Once it is full, a crate or card that would add more Aim assist gives Longer range instead.
- **Faster fire** heats the beam less per shot, so its extra shots are not lost to overheating.
- **Bigger shots** (Wider beam in the design) reaches further past a hit's own width.
- **Cheaper hacks**: once a hack costs its minimum, the next stack gives More power cells instead.
- **Better crates** only adds extra stacks to free crates, not to the shop.
- **Stronger heavy shot**: three tenths more heavy-shot damage and a shorter recharge each stack.
- **Kills explode**: what you kill yourself bursts, and hurts enemies close by for a share of its health.
- **Two heavy shots**: one more heavy shot held ready each stack. The number ready is beside its bar and on its pad.
- **Stronger in the air**: your gun and heavy shot hit harder while you are off the ground.
- **Burning shots**: your hits set enemies alight.
- **Scrap when a drone dies** gives scrap for each drone you lose.

## Surviving

Your health and shield take damage. Health regen, Heal on kill, Armour and Max health help you last. If something
holds you, dash to break free. Dying restarts the whole run. Nothing hits you while you dash, nor for a moment after;
only falling still hurts.

- A dash pressed a moment before it is ready happens as soon as it is. On the ground it follows a slope down.
- A quick tap of Fire always fires once, even if let go before the gun is ready again.
- The shot goes to what the crosshair is on. Aim assist bends it onto a near miss only when the crosshair is on nothing.
- A waist-high wall is cover you can fire over, and anything showing over a wall or a crest can be hit.

## Checking it

`npm run check`, `npm test` and `npm run build`. `?dev` on the address exposes `window.drone` for skipping ahead, and
`survey.html` is a page for looking at any place or model. `drone.cross()` walks through the area's gate at once, so its
shop opens; a script then clicks a card to take a drone and **Continue** to go on (both wait half a second after the
shop opens).

The design is in [design.md](design.md).
