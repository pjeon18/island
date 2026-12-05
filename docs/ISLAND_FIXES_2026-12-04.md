# Island fixes, 2026-12-04

Paul's five bug reports and requests from 2026-12-04. Nothing under `src/dungeon/` was touched.

---

## 1. Level 100 EXP went negative

A Pokémon at level 100 kept adding EXP it could never spend, so its card counted down to a level
that never comes.

- `src/game.ts`: new `MAX_LEVEL` (100) beside `expToNext`. `addExp` returns at once for a level 100
  Pokémon and sets its `exp` to 0, and it zeroes `exp` again after any climb that reaches 100.
- `src/game.ts`: `feed` refuses a level 100 Pokémon before it spends the berry.
- `src/game.ts`: `loadSave` zeroes `exp` on every saved Pokémon already at level 100, so a broken
  save heals on the next load.
- `src/hud.ts`: new `expPct(m)` helper reads 100% at the top level and is used by the party tiles,
  the Pokémon rows and the card. The card's EXP line says "At its highest level." instead of
  "N to Lv101", the Feed button is disabled, and a line under it reads "A Pokémon at level 100 does
  not eat berries."
- `src/styles.css`: `.compact-acts .act-why` spans both grid columns so that reason sits under the
  buttons rather than in the label column.

## 2. Home Island things reacted on the Friend Island

`landmarkAt` only checked `save.island !== 'home'`, and the Friend Island keeps `save.island` as
home, so the lighthouse (and the hut and pier spots) answered taps up there.

In `src/main.ts`:

- `landmarkAt` returns null in `friendMode`.
- `onBoat` is false in `friendMode`.
- New `onGate(x, y)` helper, false in `friendMode`, used by both the click path and the cursor.
- The sea (`scene.seaAt`), the mail bottle (`scene.mailAt`) and the signpost (`decorAt` id `sign`)
  are all skipped in `friendMode`, in the click path and in the cursor check.

Checked by clicking a 24 x 18 grid over the whole canvas on `?friend=1`: the only things that
answered were the Friend Island's own lamps (the stone lantern and the campfire), which is existing
behaviour. Those lamps write to the shared `save.lamps`, which is how they already worked.

## 3. All dialogue is clickable through

One rule now, in `src/hud.ts`:

- New `Dialog.must`. New `Hud.canDismiss(d)`, which is true unless the line is `must` or `task`.
- `advance()` and the host-wide click handler both use `canDismiss`, so a line with buttons can be
  clicked through anywhere that is not one of its buttons. The buttons keep working while it shows.
- `must: true` is set on exactly three lines: the "Still studying?" check-in (`src/main.ts`), the
  wild visitor's Befriend prompt (`src/main.ts`, it holds the creature on the island until it is
  answered) and the tour's "I'll help / Skip the tour" choice (`src/tutorial.ts`). Tour instructions
  were already protected by `task`.
- The tour's plain lines are not `must`: a click on them is how you advance the tour, and that is
  unchanged.
- Dismissing the evolution line does not cancel the evolution. The line is only closed; `Stop it`
  is the only thing that cancels. `finishEvolution` still calls `hud.close(e.line)`, which is a
  no-op once the line is gone.

Checked in the browser: the evolution line is dismissed by a click on the island and the Pokémon
still evolves 5 s later; the check-in and the visitor prompt both survive a click and `advance()`.

## 4. Tasks, habitats, trips and landmarks open per island

Paul's split: Home gets the berry bush, the Day Care and the Shore trip, plus the tall grass and
pond habitats. Frost Isle gets the Lookout, the Campfire and the Ice Shelf trip, plus rocks and the
cave. Ember Cove gets digging, the garden, fortune, the forge and the Old Ruins trip, plus the hot
spring and rocks.

**Reading taken:** a job or far trip *opens on* an island and then stays open everywhere, which is
what "you unlock more tasks as you go to more islands" asks for and what keeps anyone already on a
job from being stranded. Habitats are genuinely per-island, since they are built things on a
particular island, so each habitat lists the islands it can be built on.

**Kelp Bed was not in Paul's list.** Home was to have only the Shore trip and the other two far
trips were named, so Kelp Bed (Lv15) went to Frost Isle. That is my call, not Paul's.

In `src/game.ts`:

- `JOBS` entries carry `island`. `TASK_ISLAND` holds the two tasks that are not jobs (trips and the
  Day Care, both Home), and `taskIsland(id)` reads either.
- `DESTINATIONS` entries carry `island` (kelp and shelf on Frost, ruins on Ember).
- `HABITATS` entries carry `islands: IslandId[]`, replacing the old `only` / `not` pair.
- `RESTORE`'s lighthouse carries `island: 'frost'`.
- New `Game.reached(island)`: home always, else the island you are on or one you have a stash for.
- `taskOpen(id)` now needs `reached(taskIsland(id))` as well as `TASK_HOURS`. Because `canDoJob`,
  `assign` (Day Care) and `sendExpedition` (trips) all go through it, the refusal is in the store,
  not only the UI. `sendExpedition` also refuses a destination whose island is not reached, and
  `buildHabitat` refuses a habitat that is not on this island.
- New `Game.habitatHere(id)` and `Game.destinations`.
- New `Game.landmarkOpen(id)`. `restoreProgress` returns `island` and folds it into `ready`, and
  `nextLandmark` skips a landmark that waits for an island. `restore` was already gated on
  `nextLandmark`, so it refuses the lighthouse on its own.
- New `landmarkName(id)` so the hut, the lighthouse and the old pier are spoken about the same way
  in both files.

In `src/hud.ts`:

- The Helpers tab's locked rows say "Opens on Frost Isle" / "Opens on Ember Cove" before they fall
  back to the hours lock.
- The Pokémon card and the Helpers trip picker only offer far trips from `g.destinations`.
- The Habitats page lists only what this island has, plus anything already built here.
- The Goals landmark rows say "Waits until you sail to Frost Isle" for the lighthouse, and
  otherwise "After the Pokémon Center hut" (named from `nextLandmark`, not an array index).
- The Guide's "How things work" lists only the jobs and far trips you have opened.

In `src/main.ts`: tapping the ruined lighthouse before Frost Isle says "The storm wrecked the
lighthouse too. It will wait until we have sailed to Frost Isle." The "after the one before it"
branch now names `nextLandmark` instead of indexing `RESTORE`.

Copy updated in `src/guide.ts` (the jobs, trips, habitats and landmarks tips) and `src/intros.ts`
(`mons:helpers`, `island:habitats`, `goals:restore`).

**Nobody is stranded.** `work()` never checked `taskOpen`, so a Pokémon already on a job that has
moved island keeps working and paying out. It can be taken off and put elsewhere at any time; it
just cannot be put back on until that island is reached.

A habitat already built on an island that no longer sells it stays built and keeps luring. The
Habitats page still lists it, marked Built.

Checked in the browser on an `endgame` save: Home opens with Berry bush, Trips and Day Care, and
the other six rows read "Opens on Frost Isle" or "Opens on Ember Cove". `g.destinations` is empty
on Home and the card offers only Shore and Far shore. `buildHabitat('rocks')` is refused on Home.
`nextLandmark` is hut, then the pier once the hut is rebuilt; `restore('lighthouse')` is refused.
After sailing to Frost Isle the lighthouse becomes next, the Lookout, Campfire and Generator open,
and Kelp Bed and Ice Shelf appear.

## 5. The study party is the EXP party

Already true, nothing changed. `Game.giveExp` adds `n * EXP_PER_MIN` to every Pokémon in
`this.party` (the island's residents) and half, with a carried remainder, to `workers` (Day Care,
jobs and the one away on a trip). Nothing in the UI says otherwise: the Party intro says "These
Pokémon live on this island. They grow while you focus", the Box intro says "They don't grow here",
and the Focusing tip says "Each focused minute gives your party EXP and you a shell." Dungeon teams
were not touched.

---

## Not verified

- The `endgame` cheat was the only save state exercised. A real save grown from the prologue was
  not played through, so the pacing of Home's three opening tasks is unproven in play.
- Ember Cove was never reached in the browser. Its tasks, the Old Ruins trip and the hot spring
  were checked through the store only.
- `npx tsc --noEmit` reports two errors in `src/dungeon/play.ts` (lines 2374 and 2378) from the
  in-flight dungeon work. No errors in any file touched here. `npm run build` passes.

## Nothing needed from the dungeon side

No change under `src/dungeon/` is required for any of this.
