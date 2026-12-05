# Dungeon round, 2026-12-04

Paul's report: "Dungeons is fun, but there a lot of bugs and just bad UX design choices." These are
the dungeon-side fixes. The island-side ones (level 100 EXP, the Friend Island's lighthouse,
dialogue you can click through, tasks and habitats per island) are in `ISLAND_FIXES_2026-12-04.md`.

## Why people were being kicked out

Three separate causes, all of them now gone.

1. **Changing your team reloaded the page.** `teamPicker` and `movesPicker` both ended in
   `location.reload()`, because that was how the new team became actors. A reload drops the WebRTC
   room. So the host changing its Pokémon after inviting someone showed that friend "The host left
   and the run ended", and a guest changing theirs left its Pokémon behind on the host's screen.
   Neither picker reloads any more: `onTeamChanged` is a hook the open lobby sets, and
   `rebuildOwnTeam` builds the new actors in place. The host swaps a guest's Pokémon when their
   next hello carries a different team.
2. **Redrawing the door joined the room again.** The door's `entrance()` calls `hostLobby()`, which
   began with `net = connectRoom(...)`. Every redraw opened a second connection to the same room,
   so guests watched peers come and go. It is `net ??= connectRoom(...)` now: one room per page.
3. **A quiet line ended the run.** Ten seconds without a snapshot called `hostLeft()`, which set
   the state to 'lost' and offered only "Back to the island". A hiccup, a hidden tab or a slow
   relay was enough. Losing the host is no longer the end of anything:
   - the guest keeps saying hello from `QUIET_SOFT` (8 s), so the host takes them back by `cid`;
   - the panel only appears at `QUIET_HARD` (25 s), and it offers Keep trying, Rejoin and Back;
   - a second `start` from the host while a run is open is a rejoin: the guest takes its Pokémon
     back on whatever floor the run has reached;
   - on the host, a guest has `GUEST_QUIET` (25 s, was 10) before their Pokémon fight on as AI, and
     the line says they can rejoin;
   - if the host goes back to its door, the guest is told that plainly instead of sitting there.

## Ready up

Paul: "when you play with friends, it prompts both people to set their party, ready up, starts once
both people are ready."

Both lobbies now show the same list of players, their teams and whether each is ready
(`lobbyList`, the `lobby` event, `Hello.ready`). Everyone sets their team and presses Ready, and the
run starts the moment the last person readies. Changing your team un-readies you.

## The rest

- **Pick from every Pokémon you own.** `canGo()` is every Pokémon except one away on a trip, so a
  dungeon invite accepted on another island still offers your strongest. The picker lists them
  strongest first with the chosen ones pinned to the top, and scrolls.
- **A health bar over the Pokémon you steer** (`drawLeadHealth`): 22 px, green to amber to red,
  with a pale sliver of the damage just taken draining away. Only yours has one, so the floor stays
  calm.
- **Levels in the party panel**, beside each name.
- **Reviver Seeds are usable.** They were the only run item with no key, which is why they looked
  broken. R wakes a fainted team member, nearest first. A seed still wakes one by itself when it
  faints.
- **The way back up.** The spot you came in on is a staircase up from B2 down, drawn with a gold
  chevron. You have to step away from a staircase before it works, in both directions, so arriving
  never sends you straight back. Enemies you have beaten stay beaten (`Run.beaten`, by floor and
  entity), so walking back up is not a way to farm EXP, and chests stay opened as before.

## Checked

See VALIDATION.md.
