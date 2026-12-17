# How Island got here

This file tells the story of the game so far: what was built, what Paul kept, what he turned down, and why. It is the background for every decision. Read it before proposing a change, because a lot of "obvious" ideas have already been tried and rejected. `CLAUDE.md` describes how the code works today, and this file explains how it got that way.

Add a dated entry at the bottom whenever Paul makes a call that changes direction.

## The idea

Island is a Pokémon collecting and levelling game that lives in a small always-on-top window while you study. Your party gains EXP and evolves only during focus sessions you start yourself. Focused minutes are the only unit, and nothing can be bought that speeds anything up. It is a sibling of Studdy, Paul's study café game, and uses Studdy's accounts and friends list.

These are the original calls (Paul, 2026-11-11), and they still hold:
- It is a web app with a Picture-in-Picture pop-out first, and a Tauri desktop pet later.
- Accounts and friends come from Studdy's Supabase project.
- Visitors can always be befriended. The party has three slots.
- The roster started at Gens 1 to 4 and opened to all nine generations on 2026-11-19.
- Sprites come from the PMD Collab SpriteCollab repository (CC BY-NC 4.0). That licence is why the game can never be monetised.

`docs/PLAN.md` has the original plan and decision log. `docs/GAME_DESIGN.md` has the game loop from Paul's interview.

## 2026-11-11: the first day

Most of the game was built on the first day, one stage at a time.

**The motion study (T0).** This was a hand-drawn pixel island at 240×180 with a cliff, foam, tall grass, a tree, a berry bush and a dock lantern. PMD sprites wander, eat and sleep on it. Paul said it "looks brilliant", and that look set the direction.

**The UI went through three looks in one day.**
1. The first HUD copied Studdy's UI. Paul said not to work from the Studdy UI.
2. The second was a PokéMAPs-style page with white chrome and rounded type. Paul called it "pretty bad", said to "ditch the white UI stuff", and said "the whole thing should feel way more RPG".
3. He pointed at PokéDesk (manolloz.itch.io/pokedesk) and picked **FireRed/LeafGreen GBA style** over Mystery Dungeon style. This one stayed: CSS-drawn white windows with a two-tone blue border, gold buttons, a navy strip of real item icons, and Press Start 2P. Pixelify Sans was tried first and dropped because its numbers were confusing.

**The page is the game.** There is no header, no cards and no page sprites. The island fills the window at a whole-number scale over a page coloured like the open sea. A route band along the top was removed because it "feels weird".

**The game-loop interview.** Paul set the shape of the game:
- Focus is the core, with small optional moments during a session.
- The goals are the Pokédex, the team and the island.
- Catching is the main activity. Passers-by wait for the break, and balls cost shells.
- Lures include session length, time of day, habitats, food, decor and weather.
- There are eggs, island jobs and expeditions.
- Islands are gated by a guardian.
- Friends get every feature.
- Quitting a session is treated gently.

The stages were built in that order: catching, lures, eggs and jobs, guardians and Frost Isle, friends, then real-time gate dungeons with a map editor.

**Other first-day calls:**
- **Menus.** Paul disliked long scrolling menus, so every menu became sub-tabs and grids.
- **The opening clouds.** The first version was "too defined and too many" and must never be the focus. They became a pale haze with a few soft clouds.
- **Mixed number sizes.** A big digit next to a small "of 58" was rejected. Stats read as trainer-card rows, and fractions are written "x of y" because a slash between digits is hard to read in Press Start 2P.
- **The clock.** It has no window. It is white text with a hard dark outline, which was Paul's idea.
- **Balance.** The first full review (`docs/REVIEW.md`) set 2 EXP a minute, a level cost of L + L²/25, and per-island residents, where only residents earn EXP.

## 2026-11-12: content and the second review

`docs/REVIEW2.md` listed bugs and balance issues. Paul picked which balance changes to apply, and every confirmed bug was fixed.

Five content passes added:
- 30 and 60 minute sessions, and Pokédex milestones and shinies.
- Weekly tides, seasons, meteor weeks and trip destinations.
- Ember Cove, the third island.
- Trading, the sailor, Together eggs and the festival.

The dungeons got bosses that last, sneaking and enemy roles. Sound effects and island music were added, and sign-in on pauljeon.org was confirmed working.

## 2026-11-17 to 11-19: playtest round and the clean look

**The playtest round.** A friend played it. Paul chose four design calls from that feedback: custom session time, a session ring, a Goals tab and a Guide.

**Readable digits.** Press Start 2P's 8 has one-pixel holes and read as an S. The game now uses its own 0 to 9 on the same grid (`src/fonts/island-digits.ttf`, built by `scripts/build-digits.py`).

**The clean look.** Paul said the dithered ground "felt rasterized, no charm". He picked ground and sea from mock-ups, then chose Flurmimon's nature tileset ("I do like this visual aesthetic"). The island got bigger, and Flurmimon is credited in `CREDITS.md`.

**Lantern charges were removed.** Chests used to need a charge earned by focusing. Paul dropped it. Every chest now opens, and the message "No Lantern charge yet, so chests stay shut" was called out as reading like AI.

**Copy tone.** Guide cards, tips and prompts were rewritten as short plain sentences. Avoid the "X, so Y" explanation, colon lists and semicolons in player-facing text.

**The HUD.** The large HUD was "way too messy at this size". The party became a strip of small portrait tiles.

**The Helpers tab.** There were too many choices at the start, so island tasks now open with focused hours.

**Other changes:**
- All nine generations, pixel cursors, a new menu order, and dungeon controls.
- Fog read as a faded screen with nothing saying what it was. A weather tile now names the weather.
- Hit sounds must be "very minimal and quiet".
- Night and dungeon music.

## 2026-11-30 to 12-01: the feedback round, the Friend Island and Dungeon v3

Paul's notes are in `docs/feedback-2026-11-30/FEEDBACK.md`, with screenshots.

**Fixes from that round:**
- Friends' islands showed empty.
- The signpost couldn't take a message.
- Room codes didn't join.
- Invites didn't work.

**Ideas from that round:**
- **The sound button.** A three-step sound button: muted, low and loud.
- **One thing open at a time.** Opening something new closes what is open.
- **Yes or No confirms.** Every send or assign action asks Yes or No.
- **The eggs.** "Show don't tell": the eggs are three big eggs in a nest instead of a list with meters.
- **Decorating.** Double-click to move a decoration, and the decor list runs along the bottom so the island stays visible.
- **Lamp reach.** Lamps light Near, Wide or Far ("just keep it free").
- **The Christmas tree.** A free Christmas tree arrives as a gift.
- **Trades.** A trade gets one counter-offer before it goes through.
- **Dungeon prisoners.** A rare Pokémon is locked in a cage and freed with a key found in the same run.

**Dungeon v3.** Paul said the dungeon "becomes too much spamming and too much chaos". Fights now use four chosen moves (from six learnable), warned attacks you can dodge, fewer and smarter enemies, and EXP from beaten Pokémon. See `docs/DUNGEON_V3.md`, `docs/DUNGEON_V3_FIGHTS.md` and `docs/DUNGEON_V3_ART.md`. The dungeons were also made brighter.

**The Friend Island.** This is a shared island with its own menu. See `docs/FRIEND_ISLAND.md`.

**Buildings repainted.** Paul said the "pc hub, sand castle, etc. looks off", so the Pokémon Center hut and windmill were repainted.

## 2026-12-04 to 12-05: lures, the level 100 bar and Kecleon's shop

**Lures and the level 100 bar.**
- Lures were reworked.
- Pokémon at level 100 stop eating berries. A card that said both "At its highest level" and "does not eat berries" was confusing.

**One landmark on Home.** Islands each have tasks and NPCs.

**Kecleon's shop.** The shop is a place, not three lists. It is its own button on the menu strip ("a separate button that you just click and it opens up that page, not another tab in island"). The goods are the games' own item sprites. A hand-drawn set "looks awful", because there are plenty of good item sprites online.

## 2026-12-07 to 12-08: habitats, requests and three new islands

The notes are in `docs/feedback-2026-12-07/FEEDBACK.md`, and what was built is in `docs/FIXES_2026-12-07.md`.

**Movable habitats.** Habitats can be moved, and nothing may stand on anything else. Ground plants were thinned out because they were "too dense". The Friend Island got a waterfall and shared study sessions.

**Lapras.** The Lapras sprite looked "too pixelated and glitchy". Big sprites are now shrunk by area-majority colour, not nearest-neighbour.

**The egg nest.** It can be tapped and moved.

**Boss desperation moves.** Every guardian uses a big move at 30% health.

**Pokémon requests.** A Pokémon sometimes asks for a berry, a pat, an item or to meet a species. Answering pays shells and EXP.

**Three new islands.** Ruin Isle (Spiritomb), Storm Peak (Magnezone) and Coral Atoll (Kingdra), each opened from the one before. The roster grew to 405 species. The proposal is in `docs/feedback-2026-12-07/NEXT_ISLANDS.md`.

**No duplicate visitors.** A player had three Psyducks. A species already waiting can't arrive again, and lines you own come a quarter as often.

**Goodbye and release.**
- **Goodbye.** You can send a wild visitor off without catching it.
- **Release.** You can release your own Pokémon, which pays a small thank-you in shells.

**Deliberately not built yet.** Paul said, "Do not implement anything past the Pokémon requests". That rules out the following:
- Wishing stones
- Plates
- Arceus
- The Jirachi fountain and the "super island"
- Any story lines

Ruin Isle's empty stone plinth is waiting for that fountain. These are his ideas for later, and he will say when.

## Still open

- `supabase/island_stage10.sql` has to be run by Paul. See the top of `CLAUDE.md`.
- These features haven't been tried between two real accounts or across networks:
  - Trades and invites
  - The Friend Island
- Picture-in-Picture and the Tauri desktop app have not been tested by hand. The desktop app needs Rust.
- The three new islands have no rowboat exploration place and no special deep-floor catch yet.
- The game is still called Island as a working title. On the portfolio it is called PokéIsland.
