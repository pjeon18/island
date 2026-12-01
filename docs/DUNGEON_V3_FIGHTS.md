# Dungeon v3, section B: calmer, more strategic fights (2026-12-01)

Paul (2026-12-01): "The dungeon becomes too much spamming and too much chaos, there should be some sort of way to strategically play, maybe we should give each pokemon four moves ... Also being able to dodge moves (should give you a really brief indicator/heads up when a wild pokemon is going to attack so that you can get out of range (some moves have farther range how about that)". Later the same day: six moves to learn per Pokémon (three of its type, two coverage, one support), and EXP from beaten Pokémon.

## What was built
- **Moves** live in a new file, `src/moves.ts`. Every Pokémon can learn six and uses four, on keys 1 to 4. Each move has its own cooldown.
- **The move strip** sits in the bottom-left corner, clear of the minimap (`syncMoves`, `.dg-move-b`).
  - Each button shows the type's colour as a bar, the move's name, its key and a reach word (Close, Mid, Far, or Self and Team for support moves).
  - A move cooling down darkens and fills back up from the left, with a gold line along the bottom.
  - Against the nearest awake enemy, a super-effective move gets a small gold mark pointing up and a weak one a grey mark pointing down.
  - A jab pressed with nobody in reach flashes red and says "Too far" over the Pokémon (at most once every 0.8 s).
  - The buttons are built once per lead and then only restyled, so a click never lands on a button that was just replaced.
- **Keys.** 1 to 4 use a move, and holding a key uses it each time it comes back, but only when something is in reach (a held key never fires into the air). Space dashes, Tab switches, Q, E and F are unchanged. The Pokémon you steer never attacks on its own; the old auto-attack is gone for everyone.
- **Followers** (`followPlan`, `supportWanted`, in the follower loop of `update`):
  - They use one move at a time, then rest 1.3 to 1.9 s (`FOLLOW_REST`).
  - They score each ready move by power, type matchup and same-type bonus, never pick a move with no effect, and use a burst only when two or more foes are near.
  - They keep their distance by the reach of the move they mean to use next, so a follower with a far move stays out of melee.
  - They use their support move at sensible moments: a heal when below 55% (or a teammate is, for Wish), a lift or guard once a fight is on, a field when two foes stand in it (or one big one, or one winding up).
  - They notice a red outline after 0.18 s (`FOLLOW_NOTICE`), so they don't dodge perfectly.
- **The Moves screen** at the dungeon door: a Moves row with Choose, under the Team row (`movesPicker`).
  - It shows the six a Pokémon can learn in two columns: its own three on the left, its two coverage moves and its support move on the right.
  - Each move has a type badge in the games' type colours, its name, its reach word and one plain line.
  - The four it uses carry their key number in gold. Tapping a numbered move drops it, and tapping another puts it in the free number.
  - Faces at the top switch between team members, and the dungeon's own types show at the bottom ("Pokémon here").
  - Each tap saves to the island save at once (`latest()`, `Mon.moves`, `game.persist()`), and the Pokémon standing at the door learn the change straight away. A guest's Done reloads the page, so the host gets a fresh hello with the new moves.
- **Warned enemy attacks.** Every enemy attack is drawn first as a red outline of exactly where it lands, and only lands inside it.
  - The outline is laid down pixel by pixel from the same test that lands the hit (`warnShape`, `drawWarnings`). It has a dark edge (#5c1408), a FireRed red line inside it (#f04028), a faint red body, and a stronger red that fills out from the attacker (a lane) or the middle (a circle) as it charges. When the fill reaches the edge, it lands.
  - Every hurting warning is red now, bosses and traps included. The Perish Song's safe ring keeps its green.
  - An enemy that is staggered, frozen, put to sleep, curls up or faints takes its outline with it (`Warning.from`, `dropWarnings`), so a stagger can break an attack.
  - The old wind-up (`Actor.wind`, `windUp`) still drives the sprite's tell and keeps the enemy standing still; the outline does the landing.
- **Calmer fights.**
  - Generated floors hold fewer enemies (gen.ts). The old random draws are kept, so the rest of a floor lays out exactly as before, and a fourth stream picks which enemies are really there. A junction is empty, a room holds one (none in about one room in five, and from B2 down a second about 30% of the time), and a monster house holds one fewer. B1 used to hold about 10; now it holds about 5 plus a house when there is one.
  - An attack token (`mayStrike`): at most two enemies wind up at once within 150 px of the one they are after. Bosses and minibosses never wait, but they count, so their helpers hold back while they wind up.
  - Between attacks, a melee enemy waits at its reach plus 16 px and steps in again when its cooldown is up, so a fight reads as dodge, then strike.
  - Nothing strikes the instant it wakes (0.8 to 1.6 s first).
  - Rings were never pruned before; they are now, so a long run no longer keeps every one.
- **Support moves** (`support`): heals, team-wide lifts and guards, and fields.
  - A heal restores 40% of the user's health.
  - A team heal restores 25% to your side within 100 px.
  - A lift makes your side within 100 px hit 1.3 times harder for 8 s.
  - A guard makes your side within 100 px take half damage for 8 s.
  - A field lays its status at full strength on every foe within Mid reach (bosses still can't be put to sleep).
  - A lift and a guard show as small orange and pale blue marks over your Pokémon, as statuses do over enemies.
- **Fewer words in a fight.** Move names no longer pop over your Pokémon (the button shows what went). Support moves still say their name. A status word shows only when the status is new. The steered Pokémon's hits say "Super effective!", "Not very effective" or "No effect" once per move.
- **EXP from fights** (`award`, `gainExp`, `expInto`, `levelUp`). Each foe beaten gives EXP to your side, see the numbers below. A level-up raises the Pokémon's level and stats in the run, refills its health, shows "Lv up" with a gold ring, plays a soft confirm sound, and writes a Journal line ("Ivysaur reached level 28 in Pier Hollow."). Nothing evolves down here; the island evolves it later through its usual `evolutionDue` path.
- **Co-op.**
  - Guests send keys 1 to 4 as acts, and a held key as `h1` to `h4`, which the host uses only if something is in reach.
  - `TeamMon.moves` and `TeamMon.exp` ride in the hello. `Start.moves` tells a guest the four each of its Pokémon knows.
  - The snapshot keeps its format and adds two fields: `mc` (each party Pokémon's four cooldowns) and `bm` (your side's lane streaks). The party slots that carried the old two cooldowns now carry moves 1 and 2.
  - Two new flag bits: 131072 (a lift) and 262144 (a guard).
  - A guest's EXP comes as an `exp` event and is written to the guest's own save. The host tracks the guest's EXP into its level from the hello, so the guest's level-ups show for everyone.
  - Warnings already rode in the snapshot. A guest's client now advances their fill between snapshots so they fill smoothly.

## The catalogue (src/moves.ts)
- **128 moves.** There are 110 damaging moves, six or seven per type with real names, plus 18 support moves.
- **A move** is `{ id, name, type, power, cd, reach, shape, status, level, drain?, effect?, field? }`.
  - **Shapes:**
    - jab: one foe in reach;
    - lane: everything in a line out to its reach, 7 px either side (`LANE_W`);
    - burst: everything around you, out to its reach;
    - shot: a projectile at 230 px a second that hits the first foe;
    - support: see above.
  - **Reach:** Close 22 px, Mid 44 px, Far 80 px (`REACH`). A foe's body adds 4 px (a miniboss 8, a boss 12).
  - **Power** multiplies the Pokémon's attack. A move of its own type hits 1.2 times harder (`STAB`).
  - **Ranks:** each type has two Lv1 moves (power about 0.9 to 1.1, back in 0.8 to 1.4 s), then moves from about Lv10 to Lv46 rising to power 3.6 to 3.8 with an 8.5 to 9 s wait. A close move hits a little harder than a far one of the same rank.
  - **Status** is the share of its type's status the move leaves (0 to 1). Quick moves leave none, so nothing is stun-locked by a spam move. Stagger (knock-back and a broken wind-up) is a chance equal to the share.
  - **Drain:** Absorb, Mega Drain and Draining Kiss heal the user by half the damage.
- **The six a Pokémon can learn** (`learnable(types, level)`):
  - Three of its own type: its quickest, then the newest it knows by its level. A dual type takes two of its first type and one of its second. A Pokémon too young to know three takes the next it would learn.
  - Two coverage moves (`COVER`, by its first type, skipping its own types): fire gets rock and dragon, water ice and ground, grass poison, ground and fairy, and so on. Each is the strongest single-target move of that type it could know by its level.
  - One support move (`SUPPORT_OF`, by its first type):

    | Type | Support move |
    |---|---|
    | normal | Work Up |
    | fire | Will-O-Wisp |
    | water | Aqua Ring |
    | grass | Sleep Powder |
    | electric | Thunder Wave |
    | ice | Aurora Veil |
    | fighting | Bulk Up |
    | poison | Poison Gas |
    | ground | Shore Up |
    | flying | Roost |
    | psychic | Light Screen |
    | bug | String Shot |
    | rock | Wide Guard |
    | ghost | Hypnosis |
    | dragon | Dragon Dance |
    | dark | Nasty Plot |
    | steel | Iron Defense |
    | fairy | Wish |

  - Checked over all 335 roster species at Lv1, 5, 15, 25, 40, 60 and 100: always exactly six, all different, the first three of its own types, the next two not.
- **The default four** (`defaultMoves`): its three own-type moves and the stronger of its two coverage moves. `movesFor` keeps the chosen ones that are still in its six (a level or an evolution can change the six) and tops up from the defaults.
- **Examples:**
  - Charizard Lv36: Ember, Flamethrower, Drill Peck, Power Gem, Dragon Pulse, Will-O-Wisp.
  - Vaporeon Lv52: Water Gun, Hydro Pump, Surf, Ice Beam, Earth Power, Aqua Ring.
  - Snorlax Lv26: Tackle, Hyper Voice, Headbutt, Feint Attack, Dig, Work Up.

## Enemy attacks (play.ts `roleBrain`, `foeBlow`, `foeShot`, `foeBurst`, `slam`)

| Who | Attack | Outline | Reach | Warning | Power |
|---|---|---|---|---|---|
| Fighter | blow | circle r16, centred 10 px toward you | about 26 | 0.5 s | 1 |
| Fighter | Take Down (every 5.5 to 7.5 s) | lane | 60 | 0.55 s | 1.3, then it charges down it |
| Brute | blow | circle r20 | about 32 | 0.6 s | 1.2 |
| Brute | Rollout after curling | lane | up to 110 | 0.65 s | 1.5 |
| Caster | shot | lane 6 wide, a streak runs down it as it lands | 84 | 0.5 s | 1 |
| Caster | charged shot | lane 9 wide | 112 | 0.7 s | 1.7 |
| Caster | burst when you crowd it (under 36 px) | circle r34 | 34 | 0.65 s | 1.4 |
| Phantom | shot | same as a caster's | | | |
| Phantom | Lick after fading | circle r15 | | 0.55 s | 1.4 |
| Flier | Wing Attack dive | lane | up to 100 | 0.55 s | 1.1 |
| Hunter | bite | circle r16 | | | |
| Hunter | Feint Attack pounce | lane | up to 100 | 0.55 s | 1.3 |
| Miniboss | plain blow | circle r20 | | 0.6 s | 0.6 |
| Boss | plain blow | circle r26 | | 0.6 s | 0.6 |

- Waits after an attack (`ROLE_CD`): fighter 2.1 s, hunter 2.3 s, flier 2.4 s, caster 2.5 s, brute and phantom 2.7 s, plus up to 0.4 s.
- The bosses' own warned moves keep their 0.8 to 1.0 s, now drawn red. Their lanes stop at the first wall, as the charge does.

## Constants
- `GCD` 0.3: a short lockout after any move.
- `SHOT_SPEED` 230: your shots, in px a second.
- `FOLLOW_REST` 1.3 to 1.9 s, and `FOLLOW_NOTICE` 0.18 s.
- `TOKENS` 2, `TOKEN_NEAR` 150 px, `HOLD_BACK` 16 px.
- `WIND` 0.5 s.
- `FOE_HP` 6 (was 3) and `FOE_ATK` 1.2 (new), for ordinary enemies.
- `BOSS_HP` 15 (was 19) and `MINI_HP` 30 (unchanged).
- `PARTY_HP` 1.6. The old melee bonus (`MELEE_ATK` 1.4, `MELEE_HP` 1.2) is gone, since reach now lives in the moves.
- Support moves: `HEAL_SELF` 0.4, `HEAL_TEAM` 0.25, `POWER_UP` 1.3, `GUARD_K` 0.5, `BUFF_SEC` 8, `TEAM_REACH` 100.
- The red outline: body alpha 0.14, filled alpha 0.5. It redraws in 48 steps of its charge, cached per shape.

## EXP numbers
- **An ordinary foe** gives a tenth of its level, at least 1 (`foeExp`). A miniboss gives a third of its level, and a boss its whole level.
- **Who gets it:** the Pokémon that landed the last hit gets all of it, and every other standing Pokémon on your side half, rounded up. A fainted Pokémon gets none.
- **About one level a clear.** Pier Hollow cleared at about Lv22 comes to roughly 40 EXP a Pokémon. That is about one level (`expToNext(22)` is 41), or twenty focused minutes at 2 EXP a minute. Ember Crater at Lv70 comes to roughly 140, about half a level.
- **Deep floors** (B5 to B7) and test plays give none, which keeps the existing "They hold chests but give no EXP" line true.
- **A defeat keeps everything earned.** EXP is written to the save the moment each foe falls, so EXP and levels stay.
- **Same rule as the island.** EXP fills levels by `expToNext`, exactly as `Game.addExp` does; it is copied in play.ts because `addExp` is private and game.ts was off limits. It never evolves.
- **Checked in the pane:** Ivysaur at one EXP short of Lv28 reached 28 on the first kill, went from half health to full (166/166, attack 62 to 64), and a Journal line appeared. Vaporeon and Venusaur each gained 2 from two kills.

## Balance (autopilot in the browser, stepped at 30 frames a second)
The autopilot plays carefully. It reacts to a red outline after 0.25 to 0.4 s, misses 20% of outlines entirely, steps out (dashing if it would not make it), uses the best ready move for the matchup, holds back while everything cools, and walks to the stairs. It doesn't open pots or bring berries.

- **Before tuning** (FOE_HP 3.4, followers resting 0.9 to 1.4 s, BOSS_HP 19): a Lv22 party of Charmeleon, Wartortle and Ivysaur took no damage at all through Pier Hollow. Floors took 23 to 42 s and Snorlax 57 s. Enemies died before they could attack twice.
- **After:**
  - **Pier Hollow, the same party at Lv22, careful:**
    - Run 1, BOSS_HP 19: B1 32 s, B2 35 s, B3 66 s, Snorlax 88 s. Won, the lead down to 7% at worst.
    - Run 2, BOSS_HP 15: B1 43 s, B2 60 s, B3 76 s, Snorlax 65 s. Won, no faints. A follower fell to 3% once on B2.
  - **Pier Hollow, Lv22, careless** (never dodges): won barely. The lead fainted on B2, and two fainted on Snorlax's floor.
  - **Pier Hollow, Lv18, careful:** won, with one faint on Snorlax's floor and two berries on B3.
  - **Pier Hollow, a poor matchup at Lv22** (Pikachu, Pidgeotto, Charmeleon), careful: won, no faints, lowest 25%.
  - **Glacier Grotto, careful:** Lv50 (Charizard, Blastoise, Venusaur) lost to Lapras Lv58. Lv55 won, with one faint on B2 and the lowest at 3%.
  - **Ember Crater, Lv70, careful:** won, no faints, Arcanine about 82 s.
  - **Blossom Meadow, Lv18, careful:** won, lowest 64%.
- **The token held.** In every run, at most two ordinary enemies wound up at once near the lead, and usually one.
- A whole run is about four minutes at the intended level.

## How it was checked
- `npx tsc --noEmit` and `npm run build` pass.
- **In the pane at 1280 by 720** (the HUD at Paul's 2x):
  - The move strip reads at a glance: type bars, names, Close, Mid and Far, the gold up marks on Ice Beam against a Zubat, and the grey down marks on water moves against a Gloom.
  - The Moves screen shows six in two columns with no scrolling.
  - A Zubat's Wing Attack lane and a Gloom's blow circle read clearly. The fill is visibly stronger from the attacker's end.
- **Two tabs in co-op** (host and guest, room QZ7K):
  - The guest's Ice Beam and Surf, pressed on the guest, started those cooldowns on the host's copy of the guest's Vaporeon, and came back to the guest through `mc`. The guest's button showed the cooldown filling.
  - A Geodude's Rollout outline reached the guest and drew on its screen.
  - The guest's strip showed its own four moves with gold marks against the Geodude.
- **Not checked:**
  - real hand play with a keyboard (the pane is hidden, so the loop was stepped by hand);
  - a guest's level-up across two machines;
  - touch;
  - the Pokémon card's Moves (hud.ts was off limits; see below).

## For Paul to decide
- **Where the move strip sits.** It moved to the bottom-left so four buttons with reach words never run under the minimap. It could go back to the middle if names are shortened or the minimap moves up.
- **Boss warnings** keep their 0.8 to 1.0 s (big lanes and bursts). The brief asked for about 0.4 to 0.7 s for every enemy attack, and ordinary enemies use 0.5 to 0.7 s. Shortening the bosses would make them much harder.
- **The Pokémon card.** docs/DUNGEON_V3.md says the Pokémon card should also let you choose the four. That needs hud.ts (another session's file). `learnable`, `movesFor` and `moveLine` are ready for it.
- **The coverage table** is by type, not by species. A few iconic species could get their own (`COVER` could take a dex override): Snorlax with Earthquake, Gengar with Thunderbolt.
- **EXP amounts:** about one level a Pier Hollow clear at Lv22. Halve `foeExp` if that feels like too much next to focus.
- **Deep floors give no EXP**, to match the current copy. They could give a little.
- **Glacier Grotto** needs about Lv55 to win carefully (Lapras is Lv58). That may be right, or Lapras may want a little less HP.
