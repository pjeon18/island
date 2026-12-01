# Dungeons v3: plan (2026-12-01)

**Built 2026-12-01**: all four sections. B is written up in `DUNGEON_V3_FIGHTS.md` and D in `DUNGEON_V3_ART.md`. C is in gen.ts `placeExtras`, `src/dungeon/content.ts` and play.ts (floor life). Kecleon sells Oran and Sitrus Berries, Max Elixirs and Reviver Seeds; the Escape Orb was left out, since the rowboat and Leave already take you home. Castform's sun reaches the island and the dungeons for an hour (Paul). CLAUDE.md (Dungeon v3) says where everything lives and VALIDATION.md what was checked.

Paul's round of 2026-12-01 asks for dungeons that are calmer, more strategic, prettier and fuller of things to do, plus a few bugs. His notes are kept below each step.

## A. Bugs first
- **Friends' islands still empty.** A party the server refused before stage 10 stayed empty until it changed. The game now sends its party again every two minutes. A friend's island with no party says why instead of looking broken.
- **Co-op black screen on Snorlax's floor, and no rejoin.** I couldn't reproduce it here. The guest's floor change will always fade back, with a message if the floor fails to load. A guest who reloads can rejoin a run already under way and takes back their own Pokémon.
- **Minimap not visible.** I'll check it at Paul's window sizes and make it always show in a fixed corner.
- **Choose who comes along.** A team picker at the dungeon door: three alone, two in co-op. The Friend Island gets one too: up to three Pokémon fly up with you.
- **Larvitar (and the other deep Pokémon).** The throw after the boss goes. Instead, each run hides the dungeon's special Pokémon in a cage on one of its floors, with a key in a chest elsewhere on that floor. Freeing it befriends it, and it joins your island. Once you have it, the rare caged Pokémon from v2 takes its place.

## B. Calmer, more strategic fights
- **Four moves per Pokémon.** Each knows four moves, chosen from what its type can learn at its level, with keys 1 to 4. Each move has its own cooldown, reach (close, mid, long) and shape:
  - a jab;
  - a line;
  - a burst around you;
  - a long shot.

  A Moves screen at the dungeon door, and the Pokémon card, let you choose the four. Picking the super-effective one becomes the point. Your steered Pokémon never attacks on its own. Followers use one move at a time, sensibly.
- **Every enemy attack is warned first.** A clear red outline shows the attack's reach for about half a second before it lands: a circle for a close blow, a lane for a charge or a shot. Stepping out of it dodges. Different moves reach different distances.
- **Fewer, smarter fights.** Fewer enemies per room, and enemies wait for their cooldowns instead of swarming.

## C. More to do on each floor
- **Pack fights.** A fully evolved leader with minions from its own line, such as Crobat with Golbat, or Golbat with Zubat. The leader is a miniboss.
- **Chest rooms.** More of them, including a treasure room with several chests.
- **Kecleon's shop.** On some floors, Kecleon sells run items for shells: Oran Berries, Sitrus Berries, Max Elixirs, Reviver Seeds and an Escape Orb. You talk to him to buy. Nothing that speeds up the island is sold, which keeps the game's pricing rule.
- **Switches.** On some floors the stairs are sealed until you step on a switch elsewhere on the floor.
- **Someone to talk to.** A wandering Pokémon now and then has a line or a small trade.
- **Castform.** It joins early and can make it sunny on request. The scope of that sunshine is Paul's choice.

## D. A prettier dungeon
- **Look.** Bright, vibrant floors in the spirit of Mystery Dungeon: richer wall and floor tiles, water with life in it, and plants. Each theme has its own colour story.
- **Pieces.** New chests, pots, spikes, traps, boulders, the stairs, the cage and the switch, all reading as real objects at island scale.
- **UI pass.** Clear move buttons with type colours and reach, readable warnings, the minimap, and the team and move screens. Plain copy throughout.

## Order
A first, then B with D's art in parallel (the art lives in its own files), then C. Each step is checked in the browser, with co-op tested in two tabs.
