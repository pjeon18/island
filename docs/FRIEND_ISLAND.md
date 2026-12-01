# Friend Island: plan (2026-11-30)

**Built 2026-11-30 to 12-01**: F1, F2 and F3 as planned below. CLAUDE.md (The Friend Island) has where everything lives, and VALIDATION.md what was checked.

Paul's request: a bigger island for friends and studying together. You invite a friend over, their party comes with them, and you focus together. You can decorate it. It opens early. Its items and options show only while you are on it, so the rest of the UI stays as it is. It is for friends, socialising and studying, not the story.

## Paul's choices (2026-11-30)

1. **Visits are live, by invite.** A friend joins your Friend Island while you are both online, their party walks around it, and you focus on one shared timer.
2. **Rewards are the same as at home, plus the Together egg.** Your Pokémon earn EXP and you earn shells as usual. The session's visitor and berries wait for you back home.
3. **Mythical Pokémon** can be met there, rarely. A caught one stays on the Friend Island for good and never goes home. Mew is just a rare natural spawn. The others come through quests or special decorations.
4. **The look is dreamy:** an island floating in the sky, with a light pink sky.
5. **It has its own social decorations,** sold only there.
6. **It opens when you add your first friend.**

## What I'd build, in three steps

### F1. The place
- **The island.**
  - A bigger island than Home, floating in a soft pink sky. Its rocky underside tapers away below it, slow clouds drift behind it and beneath it, and the grass is pastel.
  - It has a pink blossom tree in the middle.
  - It has no habitats, landmarks, dungeon door, boat, finds, wild visitors or story.
  - At night the sky turns lavender, with a few stars.
- **Getting there.**
  - Once you have a friend, Wooper says once that an island in the sky is waiting for the two of you.
  - Friends gets a "Fly to the Friend Island" button.
  - The trip rises into the pink, the same way sailing slides across the sea, and a Home tile on the island brings you back.
- **You bring your party.**
  - The Pokémon from the island you came from come along and walk around.
  - Nothing about who lives where changes.
- **Focusing works as usual.**
  - EXP, shells, check-ins and the end-of-session chime all work as normal.
  - What a session brings (its visitor, berries and anything washed ashore) is waiting at home. A line says so.
- **Its own menu.** On the Friend Island, the Island button opens Friend Island pages instead of Habitats, Decor, Shop and Journal:
  - **Decor,** the social set;
  - **Wishes,** the mythical quests from F3.

  Everywhere else the menus stay exactly as they are.
- **The social set**, bought with shells and placed with the same arrange mode, double-click included:
  - a picnic blanket;
  - a long table;
  - a bonfire with log seats;
  - string lights between two posts;
  - a garden swing;
  - a cloud bench;
  - paper lanterns;
  - a flower arch.

  The lights and the bonfire use lamp reach. Prices sit between 120 and 400 shells.

### F2. Live visits
- **Inviting.**
  - Invite a friend from Friends, or from the Friend Island itself, with a list of friends and Invite buttons like the dungeon room.
  - It uses the same invites and room codes as the co-op dungeons, so the stage 10 SQL is enough and no new SQL is needed.
  - Invites are offered at breaks.
- **When a friend joins:**
  - They see your Friend Island, with your decorations and your mythicals.
  - Their party walks around it next to yours.
  - A small name tag shows who is here.
  - Up to four people can be there.
- **Focusing together.**
  - When anyone presses Start, the others get "Mina started focusing for 1 hour. Join?" Join starts your own session, ending at the same moment.
  - While two or more of you are focusing, the Together egg warms, as it does now.
- Leaving or closing the tab sends a guest home. If the host leaves, the guests get a line saying so and fly home.

### F3. Mythicals and wishes
- They stay on the Friend Island as its residents and wander there. Visiting friends see them too.
- They can't join a party, go to the Box, be traded or be gifted.
- **Mew** appears rarely, about once in 40 sessions finished on the Friend Island, and more often with friends there. There's no quest, and it is caught with the normal ball throw.
- **Each other mythical has a wish.** The wish is a goal, and meeting it unlocks a special decoration. With that decoration placed, the mythical can appear after a session there. It is still rare, about one session in 12, and it stays until caught or until it breaks free three times. It can come back later.

| Mythical | Wish (the goal) | Decoration it unlocks |
|---|---|---|
| Jirachi | Focus 10 hours together with friends | Wishing star lamp |
| Meloetta | Have three friends on your Friend Island at once | Music stage |
| Shaymin | Send 10 gifts to friends | Gracidea bed |
| Victini | Clear a dungeon in co-op with a friend | Victory flag |
| Hoopa | Invite three different friends over | Ring arch |
| Celebi | Visit the Friend Island on seven different days | Time shrine |
| Diancie | Focus 20 hours on the Friend Island | Crystal garden |

The wishes are about studying together and being kind to friends, so the island rewards what it is for. The list can change once we see which mythicals have walking, idle and sleeping sprites in the sprite set.

## What it needs
- **Sprites:** the mythicals have to be added to the roster, and `npm run sprites` has to fetch them from PokéAPI and SpriteCollab. That is a download, the same pipeline as every other species, and needs Paul's go-ahead. Big ones that don't fit at island scale are left out.
- **Saved data:** a new `save.friendIsland` holds the island's decorations, wish progress and resident mythicals.
- **Server:** no new SQL. Visits use the stage 10 invites. Gifts count toward Shaymin's wish on your own save.

## Build order
1. F1 first, checked in the browser.
2. F2 next, tested with two tabs, as the dungeon co-op was.
3. F3 last, after the sprites are pulled.

Each step gets its own VALIDATION.md entry.
