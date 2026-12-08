# Validation

## Duplicates, goodbye, release (2026-12-07, docs/FIXES_2026-12-07.md)
- With four Pokémon waiting, 3,000 `pickVisitor` draws never picked a waiting species. Eight forced passers-by on a fresh island gave four different species.
- Goodbye on the catch bar (real clicks): Squirtle walked off and left `save.wild`. Release on Vaporeon's card, then Yes: it left the party, paid 7 shells and stayed caught in the Pokédex. The partner and both guardians report `canRelease` false.
- `npx tsc --noEmit` and `npm run build` pass. The save was restored with the endgame cheat.

## Three new islands (2026-12-07, docs/FIXES_2026-12-07.md)
- Sunken Ruins, Weather Tower and Coral Trench boss floors loaded through the map test (`dungeon.html?map=play`) in their new looks. With the other foes cleared and the party kept alive, each guardian dropped to 29% and used its desperation move: Spiritomb's Phantom Force turned the room dark with only the Shadow Ball warnings showing, Magnezone's Thunder marked two full columns, and Kingdra's Draco Meteor marked a wall-to-wall X.
- On a test save, sailing to Ruin Isle, Storm Peak and Coral Atoll showed each island's palette, tree, habitats and (on Ruin Isle) the empty plinth, by day and by night. The Goals page listed all six islands with their requirements.
- Every species in roster.json has a sprite in the manifest. `npx tsc --noEmit` and `npm run build` pass. The save was restored with the endgame cheat afterwards.
- Not checked: reaching the islands through their real requirements, a full run from the first floor, or tuning by play.

## Second list of 2026-12-07 (docs/feedback-2026-12-07/FEEDBACK.md)
- Lapras: original, nearest-neighbour and two other shrinks drawn side by side at 8x. The area-majority shrink keeps one-pixel outlines and the palette. In Pier Hollow, Lapras reads cleanly beside Charizard and Pidgeot.
- Habitats: a save with all four habitats on Home, sailed to Frost Isle and reloaded, moved the rocks and cave to Frost Isle. Home kept the pond and tall grass, with no refund since both had a home.
- Nest: a real tap on the nest opened Eggs; Move the nest opened arrange mode; a real drag moved it to the lawn right of the pond, and it stayed there with its eggs after a reload.
- Bosses: Snorlax and Arcanine set to 29% health on their boss floors marked three rows and one full-width row, with their lines. The Earthquake row hit Charizard and missed the two who stepped out.
- Requests: berry, meeting, pat, focus, food and Star Piece asks each paid their shells and EXP and took the item; bubbles and the card checked by screenshot.
- `npx tsc --noEmit` and `npm run build` pass.

## Huge fixes round (2026-12-07, docs/FIXES_2026-12-07.md)
- Shop: tapping each good leaves the menu where it was; every good's details fit the fixed 92 px box; Back sits beside the name.
- Habitats: dragged the pond in arrange mode on Home; it saved as `hab:pond` and the ground rebuilt around it. A drop on another thing is refused ("It doesn't fit there.").
- Habitats, second pass (after "we cant rearrange habitats at all?"): with real clicks, Island → Habitats → Move opened arrange mode with the pond chosen; the pond then dragged beside the tree and the cave into the pond's old place, both on the full endgame save (seven decorations, four habitats). A grid of test drops shows where the pond can go and what blocks the rest. From an emptied position list, settle moved the umbrella off the berry bush and the tall grass out of its way, with nothing overlapping.
- Ground plants: counted per island in the browser after the change (empty Home 37, Frost Isle 25, Ember Cove 25, Friend Island 35) with screenshots of each; none touch.
- Dungeon sizes: in Pier Hollow, Lapras now stands about Charizard's size beside Pidgeot.
- Overlaps: from the default layout, settle moved the sign out of the windmill's sails and nothing was stored. Screenshots of Home, Ember Cove (volcano clear, umbrella moved off it), Frost Isle (every habitat plus eight decorations) and the Friend Island show nothing standing in anything else.
- Waterfall: two frames on the Friend Island show the streaks moving down, the ribbon thinning below the rock and the mist.
- Friend Island: two tabs in one room each saw the other's Pokémon; a session started in the host tab started a 30-minute session in the guest tab. Both tabs share one save, so two real accounts are still to try.
- Invites: with a stubbed friends list, the invite shows at the top of Friends with Join and Not now, and Not now calls `dropInvite`.
- Dungeon: Pier Hollow's door reads "3, then Snorlax Lv23" and levels 10 to 19, and a run starts with no errors. The guest picker, spectator heartbeat, splash and loot were not played through.
- `npx tsc --noEmit` and `npm run build` pass.

## Buildings repainted (2026-12-01)
- Each piece was drawn alone on grass at 6x and in place on Home at 13:00 and 22:00 at 5x. The hut reads as a Pokémon Center (the Poké Ball sign needed a dark ring to read), its windows and door glow at night, the windmill's sails turn and read as cloth, the stone lantern's window glows, the doorway sits in the cliff, and the cave matches the other rocks after its tones were darkened once.
- `npx tsc --noEmit` and `npm run build` pass. Not checked on Frost Isle, Ember Cove or the sky island, where the stone takes their colours.

## Shop button and real item sprites (2026-12-05)
- The Shop is its own button on the menu strip between Bag and Pokédex, opening straight to the store with its own title. The Island menu is back to Habitats, Decor and Journal. Eight strip buttons fit in 189 px at a 420 px window, with no overflow.
- The goods were drawn by hand first. Paul: "THose sprites look awful: plenty of good sprites online of items." He is right, so `src/item-art.ts` is deleted and the shelf shows the games' own item sprites from `public/items`.
- Checked every shelf in the browser. Balls, the seven lures and the four island upgrades are all crisp at 24 px with nothing clipped: the sprite is 30 px shown at its own size and the slot clips the transparent border, and every sprite's art measures 22 px or less. The Ultra Ball's detail panel shows it at 60, an exact double.
- The upgrades read as what they are at a glance: an egg, a pouch of sand, a coil of rope, a plush.
- At a 420 px window the compact layout fits five goods a board, including the ten on the Sell shelf. A shelf laid out before a resize keeps the wide measurements until the view is drawn again, which is how the HUD has always worked.
- `npx tsc --noEmit` and `npm run build` pass.

## Kecleon's shop (2026-12-05)
- Checked all four sections myself at full width and at 420 px. The shop reads as a place: awning, a legible Poké Ball sign, Kecleon behind a counter, and stocked boards. Balls (3 goods) and Island (4) look as deliberate as Lures (7) now that the leftover board space carries painted stock. The first pass did not, and went back for an art round: the goods were 15 px on bare plank with gold price blocks louder than the items, and Kecleon stood in a corner with no counter.
- Tapping the Cheri Berry opened its detail with Kecleon's line, type badges, price, how many you own, the stepper and Buy, Put out and Back. Selling one Great Ball took it from 25 to 24 and paid 7 shells, with "A fair price. Thank you."
- At 420 px the four section tabs fit one row and nothing is clipped, now that the island arrows hide behind an open menu.
- `npx tsc --noEmit` and `npm run build` pass.
- **Not verified:** the shop in a real picture-in-picture window, since the pane refuses `requestWindow`.

## One landmark, islands and NPCs (2026-12-05)
- **Landmarks:** Goals shows one, the Lighthouse, with its requirements and what it opens. The island draws only the lighthouse on its rock; the hut and the old pier ruin are gone from the lawn and the shore. Ember Cove's requirements now read "Rebuild the lighthouse".
- **Moving between islands:** the card's Island row showed Home Island marked and Frost Isle beside it. Moving Pidgeot to Frost took it out of Home's party into Frost's residents with the toast "Pidgeot lives on Frost Isle now.", its card then read "Lives on Frost Isle", and moving it back restored it. The row only appears once you have reached a second island.
- **Level 100:** the card no longer carries the second line, the Feed button is greyed but clickable, and clicking it says "Charizard is at its highest level."
- **Dungeon NPCs:** Marill on B2 of Pier Hollow wears a cream speech box with three dots and a tail pointing at its head.
- **Breadth over time:** with Frost and Ember unreached, Helpers shows Berry bush, Trips and Day Care open, and Digging, Garden and Fortune reading "Opens on Ember Cove", Lookout and Campfire "Opens on Frost Isle", and the Generator "After the lighthouse". Home has two habitats, Frost adds rocks and cave with two trips, Ember adds the hot spring with one.
- `npx tsc --noEmit` and `npm run build` pass.
- **Not verified:** a save that had already rebuilt the hut or the pier, and how Home's pace feels across a real run up to Snorlax.

## Lures and the level 100 bar (2026-12-04)
- A level 100 Pokémon with 9000 leftover EXP was written straight into the save. On load the EXP healed to 0, its tile bar read 100%, and the tile clips, so the bar stayed inside its 22 px square instead of running across the top of the screen.
- The shop's Lures section shows each lure's types as badges, says what putting one out does, and names the one that is out. Putting out Honey disabled Put out on the rest, and `baitDrew` was true for a bug type and false for a fire type.
- `npx tsc --noEmit` and `npm run build` pass.
- **Not verified:** the "The lure drew it." line at the end of a real session, and how the 2-hour gate feels in a new game.

## Dungeon and island round (2026-12-04)
- **Co-op, two tabs.** The host changed its team with a guest connected: the guest was not kicked, its page never reloaded, and the host's party became its new two plus the guest's two. Both lobbies showed the same players and ready states, each labelling its own row "You". The guest readied, the host readied, and the run started by itself with all four. The guest reloaded mid-run: the host said "Your friend dropped out. Their Pokémon fight on with you until they rejoin.", then "Your friend is back." one second later, and the party stayed at four throughout. The guest came back steering its own Pokémon on the same floor with no error panel.
- **A bug found while testing:** hellos arrive every 1.5 s and the host redrew its lobby on each one, which wiped any screen the host had open. It now redraws only on a real change and never over a picker.
- **The team picker** offered all 147 Pokémon in the test save, strongest first, chosen pinned to the top, and Done rebuilt the party with no reload. The door reads the team fresh on every redraw.
- **Solo run:** the health bar sits over the Pokémon you steer and turns amber at 42%; levels show in full in the party panel. R said "No Reviver Seeds left." with none, revived the fainted Cloyster at half health and spent one, then said "Nobody has fainted."
- **Stairs both ways:** beat B1's seven enemies, went down, walked away from the arrival point and back, and was asked "Go back up to B1?". B1 came back with none of its enemies and no way up from floor 1, and standing on the down stairs on arrival did not send the party back down. Stepping away and returning went down again to a B2 with its enemies intact.
- **Level 100:** the card reads "At its highest level." with Feed disabled and "A Pokémon at level 100 does not eat berries." under it; `feed()` returns false; a save with 4000 leftover EXP healed to 0 on reload.
- **The Friend Island** ignores taps on the lighthouse, pier, hut and doorway spots. On Home the ruined lighthouse now says it will wait until you have sailed to Frost Isle.
- `npx tsc --noEmit` and `npm run build` pass.
- **Not verified:** a guest changing its team mid-lobby (the host's own path was tested), a real two-account room, Ember Cove's tasks in play, and how Home's three opening tasks pace in a real new game.

## Dungeon v3 (2026-12-01, docs/DUNGEON_V3.md)
- **Fights and art** were built and checked by two helper agents; their notes and numbers are in `docs/DUNGEON_V3_FIGHTS.md` (autopilot runs, EXP, two-tab co-op) and `docs/DUNGEON_V3_ART.md` (before and after shots of every place).
- **Floor generation:** 600 Pier Hollow floors had a pack on 72%, the shop on 33%, a switch on 31% and a talker on 57%; all six packs and all three talkers came up evenly. The stall is only placed where it cuts nothing off (a flood fill from the start with its tiles shut).
- **Seed 11, B2 of Pier Hollow, solo:** Kecleon stands behind the counter with the rug in front. F opened the shop, which paused the run; an Oran Berry took 20 shells from the save and went into the run, and Done resumed with Kecleon's goodbye. Marill said "The stairs here are sealed. I saw a switch somewhere west." Before the switch the stairs had a stone slab and said they were sealed; stepping on the switch opened them and saved `2:switch`. Walking up to Gengar woke Haunter and Gastly with it ("Gengar and its pack are coming!"), and Gengar left a chest that held a Poké Ball.
- **Seed 11 in co-op (two tabs, stepped by hand):** the guest built the same floor (the shop on the same tile, the switch, the sealed stairs, Marill). The guest stepping on the switch opened it on the host and the guest saw it open. The guest's F on the rug opened the shop, a Sitrus Berry took 60 shells from the guest's save, and the host's run got it.
- **Sun:** with Castform's sunshine on, the door shows "Weather: Sunny for 4 min" and B1's title card adds "Castform's sunshine reaches down here."; the cave is brighter and warmer.
- **Island moves editor:** Charizard's card listed its four with Change; the picker showed six on one line each, refused a fifth, took Power Gem in Ember's place, and saved it to the Pokémon.
- **End screen:** a defeat with shells, balls, berries, a Star Piece, honey and a freed Larvitar showed each as a picture with its count and Larvitar's face. The line under it now says the EXP is kept.
- `npx tsc --noEmit` and `npm run build` pass.
- **Not verified:** a full hand-played run with a keyboard, packs and shops on Glacier Grotto, Ember Crater and the explorations, and the shop and talkers at phone size.

## The Friend Island (2026-11-30 to 12-01, docs/FRIEND_ISLAND.md)
- **The place:** `?friend=1` with the island open shows the sky island: pink sky with cloud banks and drifting clouds, a pastel lawn with a cream rim, lavender rock with cracks, crystals and vines, the blossom tree, the Home arrow, your party, Wooper's two first lines. At 22:00 the sky turns lavender and fire types glow. A first try showed the rock as stripes and a ghostly lawn patch; both were repainted.
- **Menus:** the Island button up here says Friend Island with Decor and Wishes; Friends has Fly home. All eight social pieces were bought and placed from Decor, the seven wish pieces placed after the wishes cheat, and all 15 draw (a first try drew none, because the scene only walked Home's spots).
- **Live visits:** a host tab and a guest tab joined by room code. Each saw the other's three Pokémon; the host counted the crowd; the guest got "A friend started focusing for 30 minutes. Focus together?" and the Together list filled; closing the guest tab removed its Pokémon after the 15-second timeout. Both tabs shared one save, so a join with two real accounts is still to try.
- **Mythicals:** Mew appeared from the cheat, was caught with an Ultra Ball (the roll forced), and lives on the island as a resident and in the Pokédex. Victini appeared from the cheat. A finished session up here, with the roll forced, counted the session, said two Pokémon were waiting at home, and brought Diancie. The Wishes page shows each goal, a meter and silhouettes for unseen mythicals; the wishes cheat granted all seven with a line each.
- **Not verified:** invites between two signed-in accounts (needs stage 10), Victini's co-op clear counted from a real co-op run, and the odds over many sessions.
- `npx tsc --noEmit` and `npm run build` pass.

## UI/UX round (2026-11-30)
- **Mail and bottles:** the gift cheat and the holiday tree made four unread letters, a toast, a gold dot on Friends and a bottle on the sand east of the doorway. Tapping the bottle opened Mail with the four marked new, and the bottle went away. Place it on the tree's letter placed it and opened arrange mode, and the gold dot cleared.
- **One card:** an island tap, the Box and an opened row show the same card. Day Care from the island card asked first, and closing the card closed the question.
- **Questions over tips:** with a tip waiting, a tapped question showed at once and the tip came back after the card closed.
- **Helpers faces, Box sort, strip names:** checked on screen. The Box sorted by level; long-press labels show above the icons.
- **Hut:** a double-click opened arrange mode on it with Done and no Put away. A drag onto the bench was refused, and a short drag right saved `hutAt` 143,61.
- `npx tsc --noEmit` and `npm run build` pass.

## Feedback round (2026-11-30)
- **Room codes:** host in one tab, guest in another typed "test" and pressed Enter. The guest got "You're in." and the host listed the friend. Before the fix the same steps said the code was wrong every time.
- **Friend's island:** a visit with a party of Snivy, Pikachu and Sprigatito showed all three (before, the client dropped everything past #493). The server half needs stage 10.
- **Stage 10 SQL** (`npm run test:sql10`, PGlite with Studdy stubbed, applied twice and without stage 7): all checks pass. Covered: publishing #906 and #495, refusing #1026, a Lillipup gift, a Floragato and another region's starter refused, a Dawn Stone, petting a Sprigatito, invites, a signpost message cleaned and cut to 40 characters, the full offer, counter, accept and collect, refusing, calling off from either side, an unanswered counter after seven days, and an older one-step trade still finishing. Stage 8's test still passes.
- **Questions:** closing the menu closed a Trip question; a second Pokémon's question replaced the first instead of queueing (queue length 0).
- **Pokémon card, Helpers, Eggs:** checked on screen. The card fits without scrolling. A Trip from Helpers asks "Send Pidgeot to the shore for 30 focused minutes?". The eggs stand in the nest with a meter and minutes left each.
- **Sound tile:** loud, off, low, loud in turn; muted saves `settings.muted` and the master level reads 0.
- **Hut:** with the hut marked rebuilt it stands between the bench and the tree; the tree's crown covers its right wall.
- **Christmas tree:** the gift line came after the tips with Place it and Later; Place it put the tree on the lawn and opened arrange mode. Its lights twinkle at night.
- **Lamp reach:** the stone lantern at Far lights a much wider circle at 22:00.
- **Double-click:** on the windmill, arrange mode opened with it chosen; the stored decorations show as pictures along the bottom.
- **Dungeon minimap and cage** (built by a helper agent, which checked solo, Blossom Meadow, Glacier Grotto, a two-tab co-op room and three window sizes, and placement over 4,500 generated floors; notes in `docs/feedback-2026-11-30/DUNGEON_NOTES.md`). Checked again here: with `&prisoner=1` the cage stood in a room, the minimap filled in and its big view showed rooms, chests and the stairs, and standing beside the cage with the key freed Tandemaus into the save with its Journal line.
- **Not verified:** the invite list with a signed-in account (the pane isn't signed in; it shows the sign-in line), a real visit, gift or trade between two accounts, and stage 10 on the live project.

## Daylight in the explorations (2026-11-18)
- Palm Shore, Blossom Meadow and Snowdrift Woods render with no lantern glow, fire glow or cave tint; the shore is warm and bright, the meadow clear, the snow bright and cool (checked on screen). Generated outdoor floors roll only Restless, Echo or Rich. The corner label reads "Clearing 1".

## Visual polish, the lighthouse, the sea (2026-11-18)
- **Reviewed on screen, day and 21:30, on the late-game save:** the tall grass rises from the ground as a soft mound with ragged tops (no flat box edges); the ground's darker green follows the light toward the south-east with a middle tone between, instead of random blobs; the umbrella stands on a pole with a shadow (its sand disc is gone); the lighthouse stands about 54 px on its own rock in the south-east sea, ruined (broken at the gallery) or restored (gallery, glass lamp room, red dome; warm glass when lit). The old pier ruin is posts beside the dock.
- **Decoration spots:** every one of the 18 decorations fits on land at all nine spots, and no spot hides another's foot even with the tallest decoration in front (measured). Arrange mode refuses a spot that would hide or be hidden.
- **The sea:** the "Bubbles and flotsam" cheat put a Poliwag and a Psyduck under bubbles and a bottle and a crate in the water, each in its own spot in the island's light water, off the north strip, the pier, the boat, the lighthouse, the sea rocks and the HUD's corners. Tapping the bubbles brought Poliwag ashore at the nearest beach as a waiting wild Pokémon (the wild list went from 0 to 1); tapping the bottle gave an Oran Berry.
- `npx tsc --noEmit` and `npm run build` pass.
- **Not checked:** how often the sea fills over real sessions (45% bubbles, 50% an item per finished session, up to 2 and 3), and catching a sea visitor by hand.

## Feedback round: guide, arrange mode, explorations, loot (2026-11-18)
- **Fixed:** an evolution's "is evolving" line could stay up for good. The swap closed whatever line was showing instead of its own, so a line queued behind another was left with only Stop it. It now closes its own line, at the swap and whenever the evolution ends.
- **Measured in the browser (the late-game save):**
  - Arrange mode: the island shows with no Pokémon. Dragging the umbrella to open lawn kept it there (gold ring); dragging it into the sea showed a faded red ghost, said "It doesn't fit there." and put it back. Positions save in `save.decor.pos` and go to friends as `pos`.
  - The Pokémon menu shows Care, Where it stays and Send on a trip, each with one sentence per choice. Trips read "Shore, 30 min", "Far shore, 90 min" and the furthest destination with its minutes.
  - The Party view showed Wooper's card the first time; Got it puts it away for good.
  - Pier Hollow B1 had two wooden crates; both opened with no charge and paid 12 and 13 shells and a Poké Ball each. The sealed chest stayed shut. The day's dungeon shells counted 25 of 120.
  - Blossom Meadow, Snowdrift Woods and Palm Shore each load in daylight with their own trees, ground, tall grass, flowers and woods; the entrance says "3, then the heart of it". The rowboat by the pier offers Row over on Home.
  - The sea's rings now wander instead of forming ellipses.
  - `npx tsc --noEmit` and `npm run build` pass; no console errors on the exploration pages.
- **Not checked:** a full exploration run by hand (the heart's exit, the end message), arrange mode by touch and in the small window, the guide's two-tips-a-break pacing over real sessions, and a friend seeing an arranged island (`supabase/island_stage9.sql` is live since 2026-11-19, when Paul ran it; a signed-out probe can't tell the new version from the old, so the real check is a friend's visit).

## Flurmimon's pieces and a bigger island (2026-11-18)
- **Measured in the browser (the late-game save):**
  - Every decoration at every one of the nine spots stands fully on land: for each of the 18 decorations, every column of its art meets the island's top at its ground row. Before the spots were re-solved, three spots failed (d, f, g), and the umbrella would have hung 7 to 13 columns over the beach.
  - The tree, bush and habitats pass the same check. The lighthouse stands on its own rock in the sea and the pier at the shore, both on purpose.
  - Spots never overlap each other, the tree's canopy, a habitat, the nest, the tall grass or the pier steps (solved, not hand-placed).
  - Day, dusk and 22:00 render with the night lighting and the lantern glow on the new pieces.
  - Frost Isle, Ember Cove and Home in spring, summer and winter painted from fresh scenes: the tree, grass tiles, tufts and tall grass change with each.
  - `npx tsc --noEmit` and `npm run build` pass (build target es2022, for the top-level await that loads the atlas).
- **Not checked:** hand play on the bigger island (walking paths, catching near the new tall grass), the pop-out window, and the live site.

## Playtest round (2026-11-17)
- **In the browser (local test saves):**
  - A click on an empty part of the prologue moved the text on; a click during a question did nothing.
  - Night at 23:00 is readable.
  - The summary's evolution line reads as one paragraph.
  - Picking a Pokémon in the Box opened its choices over the bottom of the Box, with its own close button.
  - Goals shows Islands, Landmarks and Pokédex milestones; the Island tab shows Habitats, Decor and Shop.
  - Custom went 1 h 30, then 1 h 45, and stopped at 6 hours.
  - Wooper told the catching tip 8 s after loading, then said where the Guide is.
  - The Guide lists what has been told.
  - Friend cards were shown with stand-in data, since the dev copy isn't signed in. A studying friend sorts first with "Study together", More opens the rest, and the Friends button gets a green dot.
  - A running 30-minute session showed "29:59 · Island" in the title, and finishing it added a Poké Ball.
  - At 480×360 nothing runs past any menu's edge, and "Close the small window" shows when the island is in one.
- **Not checked:**
  - picture-in-picture itself (the pane can't open it), so the friend's blank, cut-off small window is fixed only on reading;
  - the system notification and the alarm by ear;
  - friend cards with real friends.

## Landmarks, small window, volume, move choices (2026-11-12)
- **Landmarks:**
  - Island shots with and without Pokémon show both ruins on grass, with shadows. The hut reads as a broken Pokémon Center (doorway, red roof slabs, Poké Ball sign).
  - Tapping the hut showed what it takes, and "See progress" opened Landmarks. Tapping the lighthouse said it comes after the hut.
- **Small window at 480×360:** every menu page was checked for anything past the menu's edge, and nothing was.
  - Sub-tabs sit beside the close button.
  - The Box shows four columns.
- **Grass:** the fix (one clock for the frame timer) is from reading the code. The small window can't be opened in the Claude pane, so it isn't checked there.
- **Move choices (test arena, Pier Hollow B1, party Lv26):**
  - Rooms of 3 or 4 last about 4 to 6.5 seconds and cost about 9% to 27% of the party's health.
  - Burn and slow were seen on enemies during fights.
  - Before tuning, rooms with fliers cost 46% to 60%, so fliers now circle at 36 px (was 46) and dive at 1.1× (was 1.3×).
  - Bots that only use move 1, only bursts, or bursts when two enemies are close all finish. Fliers favour move 1 and packs favour bursts.
- **Not checked:** hand play, sleep, freeze, paralysis and poison in a fight (no party with those types was tested), and the volume buttons by ear.

## Sound and music (2026-11-12)
- **The files.** The music loop's seam differs from its start by encoder noise only (about 23 dB below the music), and its level holds steady through the crossfade (−17 to −27 dB a second, with no dip).
- **In Chrome:**
  - After one real click, the context ran, the sprite and music loaded, and the encoder delay measured 0 (Chrome trims AAC's delay).
  - The music faded in to 0.32. Music off faded it to 0, and on brought it back.
  - Opening More played only the open sound (the plain click was replaced). Settings played the tab sound, the Music button the click, and closing the menu the close sound.
  - In the dungeon, Esc played the pause sound, and there was no music.
- **Not checked:**
  - how it sounds, by ear (levels are set from measured loudness);
  - Safari;
  - the small window;
  - the desktop app.

## Enemy roles (2026-11-12)
- **Arena runs in the browser.** A scripted party of Charizard, Pidgeot and Vaporeon fought rooms of 3 or 4 real floor enemies in an open room, stepped by hand.
  - Before the roles, a B1 room at Lv30 lasted 2 seconds and cost 1% of the party's health.
  - With `FOE_HP` 3, Pier Hollow B1 rooms at Lv26 last about 4 to 6.5 seconds.
  - A lead that stands still loses about 10% to 25% of its health a room. A lead that moves and dashes out of lanes and wind-ups loses about 3% to 10%. Followers lose about 10% to 25% either way.
  - Ember Crater B1 at Lv66 lasts about 4 seconds, because Vaporeon is strong against every type there.
- **Every role used its move:**
  - brutes curled up and rolled out;
  - fliers dived;
  - Houndoom pounced, about once a fight (after a fix: it had stood too close to ever pounce);
  - Gastly faded and came back with Lick;
  - casters charged shots.
- **The Gastly room was too hard at first.** A still lead fainted in most fights, so Lick went from 1.6 to 1.4, the charged shot from 1.9 to 1.7, and Gastly shoots every 1.9 seconds.
- **Co-op:** a guest tab received the curled-up, faded and winding states through the snapshot flags.
- **A screenshot** showed the curled-up tint and the faded Gastly.
- **Not checked:**
  - real-time hand play;
  - a guest seeing the tells drawn on screen (the pane was hidden, so the guest was stepped by hand);
  - Glacier Grotto's Sneasel in a room.

## Content pass (2026-11-12, docs/CONTENT_PLAN.md)
- **Island, in the browser on a local test save:**
  - Rare visitors in short sessions: 6.9% on a 3-day streak, 0% without one.
  - Landmarks restored through `restore()`, drawn ruined and restored, by day and at night. The hut added a third Day Care spot.
  - The Landmarks tab fits at 1280 px.
  - Pokédex milestones paid 25% (a rock pool) and 50% (an egg) with Wooper's line.
  - A shiny Pidgey drew in its other colours with a sparkle.
  - The tide was announced once at a break: Electric types and Eevee.
  - Autumn leaves show on Home.
  - Sailing to Ember Cove took the pier, Lapras, 60% of Frost's Pokédex and 50 hours. On Ember Cove:
    - it has its own colours, crater, hot spring and an extra lobe;
    - passers-by were Numel, Phanpy, Ponyta, Cubone and Torkoal at Lv14–19.
  - The sailor turned a Haunter into Gengar, and refused a second trade that week.
  - Ten hours together gave ten Together eggs and lit the festival lanterns.
  - Residents walked toward the pier after an 8-hour gap.
- **Stage 8 SQL** on PGlite (`npm run test:sql8`): all checks pass.
  - Ember Cove scenes are cleaned.
  - A trade is offered, accepted and claimed, and claiming twice gives nothing.
  - A declined shiny comes back.
  - Guardians and non-friends are refused.
  - Each visit mark is allowed once a day, and marks are seen once.
- **Dungeons**, from the helper's report and checked here:
  - A generator sweep of 1,596 floors: stairs, vault gates and levers are always reachable, and there are no spore vents on ice.
  - In the browser: the lever, shrine, monster house, boulders, slick ice and dark room all worked.
  - Go deeper reached B5, and Continue resumed on B5.
  - Co-op guests build the same floors and fire key 3.
  - Here: Ember Crater loads with the volcano theme, a modifier and a vault, and Arcanine on the fourth floor.
- **Not checked:**
  - Anything by hand in real time.
  - Trading and visit marks against the live database (stage 8 has not been run).
  - Perish Song and monster-house doors on a co-op guest.
  - The Fog, Flooded and Echo modifiers in play.
  - The lead's 45-minute nap, the dusk lantern flicker, the forge and the Fortune silhouettes on a real session.

## Review 2: bugs and balance (2026-11-12)
- Island, in the browser at 1280×800:
  - 20,000 finds gave about 2% stones, 3.8% Star Pieces and 2.7% eggs; before, stones never came.
  - The partner can't be picked as a gift.
  - Short sessions: no rare visitors without a streak. With a 3-day streak they made 6.9% of visitors, against 26.4% in 50-minute sessions.
  - The Pokémon sub-tabs (Party, Helpers 3, Box 16, Eggs, Bag) sit on one line, and the open-row arrow sits inside the window. Feed shows a berry's level-scaled EXP.
- Dungeon, solo (stepped by hand; the hidden pane runs no animation frames):
  - The entrance's "Light a charge" toggle flips without closing the message.
  - A chest and a pot opened, the tab reloaded, and Continue kept both open with the same items and Lantern count.
  - Start over kept the lit charge and the 2 brought berries without spending another.
  - Stairs healed a Pokémon at 20% to 70%. Three pots appeared on the boss floor. Snorlax is Lv36.
  - Snorlax stood still through its 0.9 s burst warning and its 1 s Body Slam warning, then charged 120 px down the warned lane.
- Co-op, a host and two guests in the same pane:
  - Each brought two Pokémon. Enemies had 2× HP for 6 Pokémon.
  - The host's Tab cycled only its own two Pokémon.
  - A guest with a lit charge walked onto a chest the host could not open (the host had no charge). It opened, and only that guest got loot; the other guest was told to light a charge.
  - Closing one guest's tab: the host kept the run and the other guest played on (it used to end the other guest's run).
  - The host's Esc opened a menu while the game kept running.
  - A guest was told "You're in" once the host had it, and "The host left the room" when the host left the lobby.
- Not checked:
  - The "room full", "already started" and "different versions" refusals end to end: the late tab never reached the host here.
  - A hidden host's catch-up speed, a guest switching to its second Pokémon, and a frozen guest rejoining.
  - The editor's play test leaving a real run alone.
  - The special catch surviving a closed tab.

## Dungeon invites and four players (2026-11-11)
- `island_stage7.sql` on PGlite with Studdy stubbed (`npm run test:sql7`), 20 checks passed: invites only between friends, bad codes and dungeon ids refused, a new invite replaces the old, the invitee sees only the newest and can clear it, others and signed-out callers see nothing, invites expire after ten minutes; gifts of evolved, legendary or deep species are refused, two stones at once are refused, and a second stone within a week is refused.
- Three tabs (a host and two guests) in room MULT: both hellos reached the host, each player brought one Pokémon, enemy HP doubled for three players, and both guests drew the run and controlled their own Pokémon.
- Not checked: invites against the live database (the SQL has not been run there yet), four players, and players on different networks.

## Co-op dungeons (2026-11-11)
- Two tabs on one machine, room TEST, over the public relays: the guest's hello reached the host, its two Pokémon replaced the host's third, and Enter started both on the same seeded floor. The guest received about 15 snapshots a second and drew all 4 party Pokémon and the floor's enemies; its own lead moved locally and the host saw the same position; its Hyper Voice ran on the host. Stairs moved both to the same B2 and, after a fix, placed the guest at the new start. A guest in a background tab stayed connected (heartbeat); closing the guest's tab was noticed by the host within about 12 seconds and its Pokémon fought on.
- Not checked: two different machines or networks (campus Wi-Fi may block peer-to-peer; there is no relay fallback yet), the host leaving mid-run on the guest's side, loot and the special catch on the guest's save, and lag on a slow connection.

## Dungeon v2 (2026-11-11)
- Generated floors render in both themes (Glacier Grotto ice, Pier Hollow cave) with torches or crystals, ponds, grass, rocks, traps that show only in light, pots and chests. Stairs from B1 to B3 and into the hand-made boss floor worked; the run state survives as `island-dungeon-run`.
- An autopilot (stairs-seeking, fights what is awake, eats berries) at the intended level: Glacier Grotto at Lv48 cleared B1 (20 to 35 s) and B2 (34 to 52 s) and reached the boss floor once in 2.5 simulated minutes; Lapras at Lv48 against a full-health Lv48 party got down to 17% before the party fell. Pier Hollow at Lv30 cleared B1 and B2. Losses came from undodged telegraphs (the bot dashes poorly); after that, minibosses were eased (5× HP, softer burst, one helper, no level bonus) and stairs heal fully.
- Chests: with a charge, a floor chest gave an island Oran Berry and miniboss chests Ultra Balls; without one they stay sealed.
- Not checked: the special catch screen end to end, a full hand-played run, the boss's lane and rock phases by eye, and touch controls (there are none yet).

## The corner window (2026-11-11)
- At 480×360 (`?popout`) the island and HUD are both at a clean 2x, the compact layout shows the clock, Start, the lead and the strip, and the Pokémon menu fills the window and scrolls. At 1440×900 the HUD stays at 2x, and the strip ends with the pop-out button.
- Not checked: Document Picture-in-Picture itself (the embedded browser refuses it; test in real Chrome, including 10+ minutes with the opener tab in the background), the popup's clock handover, and the desktop app (needs Rust).

## Review fixes, residents and balance (2026-11-11)
- The balance simulation (the real `game.ts` on a fake clock, 20 runs a schedule, 30 days) after the changes: home Pokédex at day 30 about 57 of 58 (was stuck at 53), one 2-hour Open session a day now gets 13.5 passers-by a day (was 3), shells banked by day 14 about 1,700 (was 3,000+) before the new Frost decorations and upgrades. 200 zero-minute Open sessions now give nothing (they took a starter to Lv63 before).
- In the browser: an old save got its partner (Charmeleon) put on the current island; sailing home left only the partner there while the Frost residents showed "Lives on Frost Isle"; moving one to Home and sailing back restored each island's own residents. Six residents show as two columns of chips. Eevee's summary is one line. The shop shows Upgrades, and the Frost decorations appear once Frost Isle is open.
- Not checked by hand: a rare Pokémon running off after 3 break-frees, the stone find art, the boxed evolution toast, and the 30-minute abandoned-session ending.

## Check-ins and the 3-hour cap (2026-11-11)
- Driven with a fake clock in the browser. In an Open session, "Still studying?" came at 60 and 120 minutes; answering 3 minutes later credited those 3 minutes. The session ended itself at 180 minutes as complete (`capped`), with Wooper's line about taking a real break.
- An unanswered check-in paused the clock after 10 minutes, with no time taken back.
- A 30-minute gap (a sleeping computer) paused the session on wake, with none of the gap credited.
- Not checked on real hardware: lid-close sleep and the lock screen with idle detection.

## The new-player opening and Wooper's tour (2026-11-11)
- **Prologue.** A fresh save starts on the black screen with no island or clouds showing. The time question shows the real clock ("It's 14:40.") and "No idea."; both replies continue. The four starters sit on one row at a 720 px window, with no name overflowing. Choosing Charmander, Squirtle or Pikachu made it the only party member; the black faded into the held clouds, which then parted.
- **Tour, full path.** Wooper walked out of the tall grass and spoke. "I'll help" sent in a Pidgey, and the "Tap it" instruction sat top left, clear of the island. The throw caught it, and the game's "Gotcha!" line finished before Wooper went on. The gift gave exactly 100 shells and 3 Star Pieces, the Pond's price. The pulse moved map button → Habitats → Pond, and the pond was built. The focus widget appeared at the 'focus' step, the pulse moved to Start focusing and then the Journal, and Wooper joined as the third party member: one Wooper on the island, adopted rather than duplicated. The Journal recorded the passer-by, the catch, the pond and Wooper.
- **Resume.** Reloads at 'catch' (with the Pidgey waiting) and at 'build' each resumed at that step's first line.
- **Skip.** "Skip the tour" ended it at once with the gift and Wooper in the party; Enter and Space advanced both the black screen and Wooper's lines.
- **Existing saves** (no tutorial field) load as 'done' with no prologue.
- Not checked: the desktop pet (float mode) on a brand-new save, and phones.

## The opening haze and the journal (2026-11-11)
- **Opening.** Every load starts behind a pale dithered haze with three soft clouds a side. It holds 0.3 s, opens from the middle, and is clear by about 1.3 s; the clouds thin out as they leave. Frames checked at 0.1, 0.6, 0.9 and 1.2 s by day, and in real time at night, where the haze is dimmed by the hour's light (multiplied, then cut back to one mask). Replay with `__island.replayIntro()`.
- **Journal.** Driven through the cheats (session, finish, passer-by, find, egg, hatch, expedition): every one wrote a line with the right portrait, level-ups merged per Pokémon, and the gold dot appeared on the strip button and cleared on opening. The summary tiles stay on one row with no overflow, including a 12h30 focus total. Cheats for weather, stones and waves bypass the events, so they do not log; the real events do.
- **Readability.** The Island page shows "Pokédex 8 of 31" and "Focused 30 hours" as one-size rows, label left, value right; all other fractions read "x of y".
- **Clock.** The bare outlined clock was checked on the day sea and at 22:00; both read clearly.

## Stage 6, lighting, dungeons and the editor (2026-11-11)

- **Night lighting:**
  - Before: a flat blue tint, with Pidgeotto right beside the campfire unlit.
  - After: the campfire lights the ground and Pidgeotto's near side warm, the tree's near face catches the light, the pier lantern lights Vaporeon and the water, and the stone lantern lights Psyduck. Normal maps come from each sprite's silhouette.
  - A night frame costs about 12 ms (day about 2 ms), so night frames draw at 30 fps.
- **Editor:**
  - Pieces, props and Pokémon dropped from the palette land where dropped. Caverns get ragged edges, and the pond fills with water.
  - The live check caught an exit dropped on a wall.
  - The lit preview showed torch and crystal light in the dark.
  - Pier Hollow opened from "In the game" with "Ready to play."
- **Dungeon:**
  - The intro window lists the Pokémon, their levels and the boss.
  - Fights showed auto-attacks, a Water Gun, "It's super effective!", HP bars and damage numbers.
  - The boss bar appears once Snorlax wakes. A partner fainted.
  - After the boss, walking onto the exit cleared the dungeon.
  - First clear (guardian reset in the save): "Snorlax joins you. 3 Star Pieces. One step closer to Frost Isle." Snorlax joined at level 21, and `guardians` gained "home".
- **Glacier Grotto:** loads in the ice theme with 6 Pokémon at levels 32 to 35 and Lapras (level 40, 1840 HP before the boss change; 2.5× now).
- **Balance:** autopilot through Pier Hollow's four rooms with a 10-second rest between rooms.
  - Level 18 lost with Snorlax at 49/800.
  - Level 20 cleared with 0/0/2 HP left.
  - Level 22 cleared with 0/57/30.
- **Island:** the doorway sits in the cliff right of the pier steps, and tapping it offers to enter, or to go back in once cleared. The Town Map menu shows the guardian with an Enter button.
- **Not checked:** playing by hand with a keyboard in a visible window (the pane was hidden for part of the testing, so the loop was stepped by hand), and phone or touch controls (the dungeon needs a keyboard for now).

## What Paul needs to do for stage 5

Run `supabase/island_stage5.sql` in Studdy's Supabase SQL editor (after `island.sql`, which is already live).

## Stage 5, friends (2026-11-11)

- **SQL:** `npm run test:sql` now also applies `supabase/island_stage5.sql` twice and checks it.
  - Scenes are cleaned: an unknown habitat, slot and item were dropped.
  - Only friends can read a scene.
  - A level-90 Snorlax gift was clamped to level 8, the most the sender's verified minutes could earn.
  - Refused: a Master Ball, 9 Star Pieces, dex 9999, and gifts to non-friends.
  - Gifts are claimed once.
  - The 11th gift in a day says "too many".
  - Direct inserts, updates and truncates on gifts are denied, and so are signed-out calls.
- **In the browser, with debug controls standing in for a friend:**
  - Studying together doubled shells (10 for 5 minutes), and the clock read "With Mina".
  - Mina's Pikachu walked up the pier and wandered.
  - Three gifts arrived with messages: an Eevee at level 12 into the box, a Piplup egg in the nest, and 2 Ultra Balls.
- **Friends menu (with a faked signed-in friend):** each row shows Wave, Visit and Send. Send lists your spare Pokémon, eggs and items.
- **Visit mode (with a faked scene):**
  - Mina's island loaded in the Frost palette with her pond, rocks, windmill, lantern and bench, and her party wandering.
  - The banner read "Mina's island · Studying now". Go home returned to the home island and cleared the visit.
- **Not checked live:** the real round trip to Supabase. Paul has to run `supabase/island_stage5.sql` first. Until then the island reports "Visiting is not set up yet." and "Gifts are not set up yet." and everything else works.

## Stage 4, guardians, growth and Frost Isle (2026-11-11)

- **Roster:** 79 species. Every Frost Isle species, Zubat's line, Snorlax and Lapras have PMD sprites.
- **Snorlax** sleeps at the end of the pier (with z's). The lookout helper stands mid-pier. Tapping Snorlax asks to battle.
- **Battle balance:** sampled 300 battles per setup.
  - Party at level 28 or 31: 0% wins.
  - Level 33: 56%. Level 35: 99%. Level 38: 100%.
  - Three Poliwrath (Water/Fighting) at level 30: 100%.
- **The battle window** played through with move names, HP bars (green, yellow, red) and hit shakes. Skip worked. The win gave +3 Star Pieces, and "Snorlax joined you and went to your box." (party full; it joined at level 30).
- **Islands menu:**
  - It shows the island, its Pokédex and hours, the guardian, growth milestones with checkboxes, and Frost Isle's three conditions.
  - Sail stays disabled until all three are met (checked before and after filling them with debug controls).
- **Sailing** faded out and loaded Frost Isle: snow palette, Lapras by the pier, a 31-species Pokédex, and an empty set of habitats. Sailing back restored Home Island's habitats and decorations, and Snorlax stayed gone.
- **Growth:** spots g and h open at 3 hours. The cave is built from the menu at 10 hours, sits on the south-west shore, and draws Zubat (3.2% with all lures as they were).
- **Font:** Press Start 2P has no ✓ glyph, so milestone checks are drawn checkboxes.

## Stage 3, eggs and helpers (2026-11-11)

Checked in the browser with `?debug` and `__island.step()`:

- **Roles:**
  - The Day Care took two Pokémon, the Berry bush a Water type (Psyduck) and the Lookout a Flying type (Pidgey).
  - A 30-minute expedition set off down the pier.
  - A non-Fire Pokémon could not take the campfire job, and none of the job buttons appear for types that cannot do them.
- **A 50-minute open session:**
  - Psyduck watered the bush twice (+2 berries), and Pidgey brought an extra passer-by.
  - Caterpie came back at 30 minutes with its haul in a message.
  - The Day Care pair (Geodude and Wooper) left a Wooper egg at 45 minutes.
  - Helpers gained about half EXP (Psyduck went from level 10 to 12).
- **Hatching:** eggs set one minute from hatching hatched together. The first went into a free party slot at the nest with a white glow that fades, and the second went to the box, with "An egg hatched. It is Wooper!".
- **Island:** the nest sits east of the windmill, with the Day Care pair beside it. The bush helper stays by the bush and the lookout stands at the end of the pier. Helpers do not join the party's play.
- **Pokémon menu:** eggs with progress bars, Party, Helpers (Day Care status and each job: who and how often, or which types it needs), and the Box. Each Pokémon's actions move it between roles.

## Stage 2, lures and habitats (2026-11-11)

- **Roster:** 54 species with types from PokéAPI. Poliwag, Geodude, Hoothoot and Gastly were added; all have PMD sprites, and none is too big for the island.
- **Spawn odds:** sampled 4,000 draws per setup.
  - Nothing built, at midday: no Poliwag, Geodude, night Pokémon or rares.
  - All habitats plus a Pecha Berry: Poliwag 11.6%, Geodude 10.9%, Psyduck 18.9%, Wooper 18.3%.
  - At 10 pm: Hoothoot 11.3%, Gastly 5.9%.
  - Long session: Eevee 3.4% and the starters about 3% each at a ×1 boost. Passers-by in long sessions also get the ×3.3 boost.
- **Habitats:** built from the Island menu with Star Pieces and shells. The pond, rocks and second tall grass are drawn and block walking. Water types arrive out of the pond.
- **Food:** bought and set out from the Island menu. A dish appears on the island, and the food is eaten when the session ends (checked).
- **Star Pieces:** a new species gave +1 (checked).
- **Pokédex hints:** each species shows its rarity and lures, with decoration names.
- **A 50-minute session** with the pond and a Pecha Berry brought Psyduck, Wooper, Squirtle and Psyduck.

## Stage 1, catching (2026-11-11)

Built from `docs/GAME_DESIGN.md`. Checked in the browser with `?debug` and `__island.step()`.

- **Passers-by:** one arrives every 12 focused minutes, from the tall grass or up the pier, with a short toast. At most 5 wait at once and 24 a day. A full 25-minute session brought 2. The odds favour rare Pokémon after a 50-minute session (`RARE_50`) and are cut to 0.6x after a step-away. Weather doubles the weight of the species it draws.
- **Waiting:** while you focus, tapping one says it is waiting for your break. When the session ends, a "!" appears over each, and a message says how many are waiting. Starting the next session sends the ones still waiting away (checked: 2 left at the start).
- **Catching:**
  - Tapping a waiting Pokémon opens the catch window: its portrait and level, the three balls with counts, Throw and Run.
  - The ring breathes between 22 and 6 island pixels. Its colour shows the odds with the chosen ball at that moment.
  - Throw works by button, by clicking the island, or with Space or Enter. Escape runs.
  - Checked frame by frame: the ball arcs in, the Pokémon glows and goes inside, the ball drops and wobbles. A catch shows three stars and "Gotcha!", into the party if there is room, otherwise the box. A break-free (forced) shows it popping back out and "Oh no! … broke free!".
- **Odds:** base by rarity (common 0.7, uncommon 0.5, rare 0.35, starter 0.3), plus 0.08 per earlier miss. Then ×1, ×1.5 or ×2 for Poké, Great or Ultra Ball, then ×0.7 to ×1.3 for the throw. Capped at 0.97.
- **Shop:** Poké 8, Great 25, Ultra 60 shells, ×1 or ×5, at the top of the Island menu. Locked during focus. New and old saves start with 5 Poké Balls.
- **Finds:** every 9 focused minutes there is a 60% chance a party Pokémon walks over and digs something up: shells (5 to 15), an Oran Berry, a Poké Ball, or a Star Piece (5%). Each is a tiny pixel item that twinkles now and then. Tap to pick it up, any time. At most 6 lie on the island.
- **Weather:** checked every 15 focused minutes, with a 45% chance of rain, fog or sun for 10 to 25 minutes. It fades in and out over about 4 seconds, with no flashes or lightning. Rain darkens the island and adds streaks and splashes, fog adds a wash and drifting bands, and sun adds warmth and slow light shafts. It is drawn inside the float mask.
- **Party life:** every 25 to 55 seconds two awake party Pokémon either run over and hop together or nap side by side under the tree. Checked: both happened over 150 simulated seconds.
- **Visitors:** the old end-of-session visitor now comes after only 25% of full sessions.
- **Star Pieces** show in the bag and the Island menu. They buy nothing yet (stage 2: habitats).

**Not checked:** catching in the Tauri desktop pet. The canvas is a drag region there, so a click may start a window drag instead of a throw; it needs a real Rust build.

## The loop pass, T2 and T3 (2026-11-11)

**How it was checked:**
- Browser checks ran in the Claude pane, with the `?debug` controls and `window.__island`.
- The SQL was checked on PGlite (Postgres 16 compiled to WebAssembly), with stubbed Supabase auth and Supabase's real default privileges. The harness is `npm run test:sql`.
- `npx tsc -b` and `npm run build` pass.

### The loop (`docs/LOOP.md`)
- **A finished 50-minute session** gave 2 berries and 50 shells, and started a 5-minute break shown as "Break 04:59" beside Start focusing. The toast read "You focused for 50 minutes. Two berries ripened on the bush."
- **Visitor odds, measured over 20,000 draws on a fresh save:**
  - A normal session gives common 75.2%, uncommon 16.4%, rare 4.3%, and other starters 4.1%.
  - After a 50-minute session it gives rare 10.7%, which is 2.49 times as likely. The copy says two and a half times.
  - I retuned the odds after the first measurement showed rare visitors at only 0.5%.
- **Visitor cap:** after the 12th visitor of the day, the next finished session raises `visitCapped`. The island says that visitors come back tomorrow.
- **Feeding:** a berry gave Charmeleon 10 EXP, taking it from Lv 20 to Lv 21. Feeding is refused during a session.
- **Stones:**
  - Eevee's sheet lists all seven routes: five stones, plus friendship by day and by night.
  - Giving it a Water Stone made it hold the stone. The evolution played when the next session started (Eevee became Vaporeon), and the stone was used up.
- **Friendship:** an Eevee with 10 hours of bond evolved at the start of a session at 3 a.m. local time into Umbreon, which is correct for night.
- **Pokédex:**
  - It shows 45 species. Seen-only species are greyed, and unseen ones show their number.
  - Tapping one says how to get it, for example "It evolves from another Pokémon with a Leaf Stone."
  - A save from T1 is backfilled, so owned Pokémon and their earlier forms count.
- **Decorations:**
  - Buying six items with 2,000 debug shells placed them on the six spots.
  - In daylight the windmill's sails turn. At night the lantern and campfire glow with feathered light, and the rest of the island takes the night grade.
  - Pokémon stop wandering into placed decorations.

### T2: online (Studdy accounts)
- **`supabase/island.sql`** applies and re-applies cleanly. These behaviours were verified on PGlite:
  - Beats credit real wall-clock time, capped at 90 s. A beat that comes too soon earns nothing.
  - Ending a session turns off "studying".
  - A published level-80 Charizard is clamped to level 8 by the verified minutes. Bad entries and bad shapes are rejected.
  - Direct inserts, updates and truncates are refused on all three tables. A wave cannot be inserted or redirected directly. The private helper cannot be called.
  - `island_friends()` shows only accepted friends, with their clamped party, minutes from the last day, and "studying". A block hides you both ways.
  - Waves work once, then report "already waved". Strangers and blocked users get "not friends".
  - Signed-out (anon) callers can't reach anything.
- **The client in the browser:** with `.env` present and no session, the Friends tab shows the sign-in form. There is no anonymous sign-in and no network write.
- **Not verified, because it needs Paul:**
  - Running the SQL on the live project.
  - A real magic-link sign-in.
  - Friends with real accounts, a live verified session, and a wave arriving at a break.

### T3: desktop pet
- **`?float` at 480×360:**
  - The island and a dithered lagoon ring sit on a transparent background.
  - The night tint stays on the island, cut back to the scene's alpha, and the lantern and campfire still glow.
  - The HUD works unchanged.
- **`src-tauri/`:** the config, the Rust entry point (`idle_seconds` from user-idle, start in the bottom-right corner), permissions and icons are written, and `npx tauri --version` reports 2.12.4.
- **Not built yet:** Rust isn't installed on this Mac.

### What Paul needs to do to switch everything on
1. **Run the SQL.** Done 2026-11-11, confirmed by probing the live project as a signed-out visitor: every island table and function exists and refuses the call. Run `supabase/island.sql` in the Studdy project's SQL editor. It is additive and changes nothing of Studdy's. Running `npm run test:sql` first re-runs the checks above.
2. **Allow the redirect URLs.** In Supabase, go to Auth, then URL Configuration, and add the island's URLs to the redirect allow-list: `http://localhost:5600/**` and `https://pauljeon.org/island/**`. The site is served from pauljeon.org (pjeon18.github.io redirects there), so the Turnstile widget must also allow pauljeon.org.
3. **Check Turnstile.** Confirm the Turnstile widget allows `localhost` and `pjeon18.github.io`. Studdy already uses the same hostnames.
4. **Build the desktop app.** Install Rust (https://rustup.rs), then run `npm run desktop`.

## T1, the playable slice (2026-11-11)

**How it was checked:** in the Claude browser pane, by clicking the real UI and using the `?debug` controls and `window.__island`.
- `npx tsc -b` and `npm run build` pass.
- Real Chrome checks are still open (see below).

### Verified
- **Starter.** On first run, the three starters wander the island behind the picker.
  - Choosing Charmander keeps it on the island, and the other two walk back into the tall grass.
  - The dialog reads "Charmander will study with you."
- **Focus session.** Start focusing begins a 25-minute countdown.
  - The party chip shows the level and an EXP bar.
  - Session length is 25 min, 50 min or Open, set in the HUD and in Settings.
- **EXP.**
  - 10 focused minutes took Charmander from Lv 5 / 0 EXP to Lv 6 / 5 EXP, since level L costs L EXP.
  - The day total recorded 10 minutes.
- **Evolution.** At level 16 a dialog appears: "Charmander is evolving."
  - The sprite fills with white light over 1.6 s behind a feathered halo, holds, and becomes Charmeleon.
  - It then settles over 2.2 s and the new form hops.
  - The dialog reads "Charmander evolved into Charmeleon."
  - "Stop it" sets `noEvolve`, and "Let it evolve" in the Pokémon sheet clears it.
- **Visitor.**
  - When a session finishes: the toast reads "You focused for 25 minutes.", the grass rustles, and a wild Pidgey walks out and hops.
  - The dialog shows its portrait: "A wild Pidgey came out of the tall grass. It is level 5 and wants to come along."
  - Befriend adds it to the party when there is room. Otherwise it walks down the dock to the box.
  - Let it go sends it back into the grass.
- **Ending early.** End session asks to confirm. An early end keeps the minutes but brings no visitor.
- **Idle question ignored (idle detection).**
  - The ask moves the session to `asking`. After 2 minutes without an answer it becomes `away`.
  - The 10 idle minutes are taken back: 720 s credited became 120 s.
  - EXP dropped but never de-leveled (Lv 17 / 10 EXP became Lv 17 / 0 EXP).
  - The party lay down and slept, with z's.
- **Coming back.** Activity, or "I am back", resumes the session. The toast reads "Welcome back. The clock is running again."
- **Gap.** A 10-minute wall-clock gap (laptop asleep or window closed) moves the session to `away`, and that time is not credited.
- **Party.**
  - "Rest in the box" walks the Pokémon off down the dock, and "Add to party" brings it back up.
  - Party changes are refused during a session.
  - The sheet totals reconcile: Charmeleon shows 27 minutes (25 + 12 − 10 retracted).
- **Persistence.** A running session survives a reload and keeps crediting real time (300 s became 302 s after a 3 s reload).
- **Two windows.** With the page and a plain pop-out open together, a Web Lock lets only one run the focus clock (one held, one pending), and credit advances 1 s per second. The other window mirrors the save through `storage` events.
- **Pop-out view.** `?popout` at 480×360 renders the island at 2× with the HUD scaled as one piece, and the pixel art stays crisp.
- **Credits.** The Credits tab and `CREDITS.md` are generated from the manifest for all 35 species: CC BY-NC 4.0, Chunsoft attribution, the PokéAPI source, and the fan-project disclaimer.

### Not yet verified (needs real Chrome)
- **Document Picture-in-Picture.** The Claude pane refuses `requestWindow`, so the always-on-top window and the frame rate behind a hidden opener tab are untested.
- **Idle Detection permission prompt.** The `presence.ts` paths were exercised through the debug hooks (`ask('idle')`, `goAway('locked')`, `presence.active()`), not the real API.

## T0, the motion study (2026-11-11)
- The island, wandering, the visitor, sleep, and day/night were verified by capture. Paul: "looks brilliant".
