# Dungeons v3, section D: the art pass (2026-12-01)

Paul asked for dungeon pieces that look "a little better and realer", dungeons "prettier like from Mystery Dungeon", and a polished, bug-free dungeon overall. This is what was built for section D of `docs/DUNGEON_V3.md`, and what the next step can use.

## The ground (`src/dungeon/map.ts`)
- **Indoors the whole ground is painted pixel by pixel** (`paintIndoor`, called by `bakeMap`). Before, each 16 px tile was painted on its own, so walls could not see their neighbours and solid rock away from the rooms was left black.
  - The walls and water masks are smoothed first (`smooth`), so room corners, cavern edges and ponds are rounded instead of stair-stepped. Walking is still by tile; only the picture is rounded.
  - Distance fields (`distance`) tell each pixel how far it is from the floor, a wall or the water.
  - **Walls** are a heap of rounded lumps lit from the top left (`wallTex`, a pattern that repeats every 128 px), with a dark outline and a lit rim where they meet the floor. The rim is brighter where it faces the light. Deep in the rock the lumps lose their highlights, so the mass stays calm behind the rooms.
  - A wall with open ground below it shows a **face** (`FACE`, 7 px): a bright lip, the place's pattern (strata, ice streaks, basalt columns or trunks) and a dark foot. The face's normals lean toward the viewer, as before.
  - **Floors** are clean-edged patches of two or three tones (`floorTex`, repeating every 256 px), with shade along the walls and a soft cast shadow where a wall stands to the north or west.
  - **Water and lava** (`paintLiquid`) run from a foam edge (lava: a cooled crust) through a shallow band to a deep middle, with still wave marks (lava: crust plates and white-hot seams). The bank beside them is a tone darker.
  - **Details are placed on purpose** (`DETAILS`): pebbles and weed by the walls and shells and cracks in the open (cave), ice cracks, snow and shards (ice), ember cracks, cinders and ash (volcano), flowers, clover and mushrooms (forest). Icicles hang from the glacier's lips. None of it is noise.
  - Tall grass indoors is the island's tall grass recoloured to each place (`recolor`), flipped on every other tile.
- **Each place has its own colour story** (`LOOKS`):
  - Pier Hollow (`cave`) is a sea cave: warm sand floor, cool slate-blue rock, turquoise tide pools.
  - Glacier Grotto (`ice`): a pale blue-white floor, faceted glacier walls with icicles, deep blue water.
  - Ember Crater (`volcano`): a warm ash-brown floor with ember cracks, dark basalt with the odd glowing seam, bright lava.
  - `forest` (editor only for now): bright grass under hedges of leaves, trunks in shade below them.
- **Outdoors** (meadow, snowwood, shore) keeps Flurmimon's tiles, trees and woods, and adds:
  - clean sand in patches with wind ripples, darker where the sea wets it (`paintSand`; the snowy woods' beach is snow);
  - water painted per pixel like indoors, from a foam edge to a deep middle, with rounder ponds;
  - tufts, small flowers and pebbles placed along the woods' edge and a few in the open;
  - a mix of bushes and small rocks along the edges, with gaps, so they no longer read as a fence.
- `paintTile` still exists (outdoor tiles, or an indoor tile previewed in a 3×3 patch); `bakeMap` returns the same fields as before.
- A floor bakes in about 100 to 200 ms (measured in the dev pane). The editor now repaints only when the map itself changes (`bakedSig`), not on every pointer move of a drag.

## The pieces (`src/dungeon/art.ts`, new)
Everything is pixel art at the island's scale, lit from the top left, outlined in the darkest tone of its own colour, and cached once per kind and place. Boxy pieces are letter templates, so each pixel is chosen; round ones are shaded from their shape and cut into a few clean tones.
- **Things** (`thingArt`, `drawThingArt`, used by `drawThing`): a clay pot with a cream band (broken into its base and shards once opened), the wooden chest with gold bands and a lock, the big chest in red lacquer with a gold trim and a gem lock, the pine supply crate with rope, and the iron key chest with a brass lock. Opened chests stand with their lids up. Each has a soft contact shadow.
- **Traps** (`trapArt`, `drawTrapArt`, used by `drawTrap`): spikes in a steel plate inside a stone rim (holes, then tips, then cones through the cycle); a cluster of violet puffballs that sags and greys while it recovers; the alarm as a round stone plate with a red gem that goes dull once tripped (it used to vanish); the boulder plate with a groove and arrowheads along the boulder's line. Slick ice is a glassy sheet with reflections, rimmed where the patch ends (`slickTile`).
- **Fixtures** (used by `drawFixtures`): a doorway's stone slab with block courses (`drawDoor`), the vault's iron gate (`drawGate`), the lever with a red or gold knob (`leverArt`), the shrine with its green orb (`shrineArt`), and the rolling boulder in eight turns of its cracks (`boulderFrame`, `drawBoulder`).
- **The stairs** (`stairsArt`, `drawStairs`, called from `render`): a stone frame round a stairwell whose treads step down into the dark, each one narrower and darker. Open stairs glow warm at the bottom and add a small light; guarded ones stay dark. Outdoors the frame and treads are logs and planks.
- **The cage** (`cageBox`, `drawCageBack`, `drawCageFront`, `drawCageLock`, used by `drawPrison`): the same box as before, with a shadow, worn stone or planks, cylinder bars with room between them to see the Pokémon, rivets or rope. Its tones (`cageTones`) moved here; map.ts re-exports them.
- **Props** baked into the floor (via `paintProp` in map.ts): rocks of each place's own stone with moss, weed, snow or an ember crack (`rockArt`); a standing torch with an iron bowl (`torchArt`), whose flame is drawn each frame in one of three calm frames (`flameFrame`); a cluster of three crystals (`crystalArt`); a stalagmite for the caves' and the crater's tall prop (`spireArt`); a snowy pine for the ice caves (`pineArt`). The forest's tree is Flurmimon's.
- **The ground's slow life** (`drawLiquidLife`, called from `drawGround`): glints drift across water, each fading in and out over about four seconds; lava swells slowly and now and then lets an ember rise. A Flooded floor's shallows are one see-through teal layer with a pale rim (`wetLayer`), with the same glints.

## New pieces for the next step
- **The floor switch.** `switchArt(theme, pressed)` returns `{ img, ax, ay }` (13×13, anchor at the plate's centre): a square stone plate in the place's own stone with a round blue button, raised; pressed, the button sits flush and turns green. `drawSwitch(g, x, y, pressed, theme, time)` draws it with (x, y) the tile's centre in view pixels (`tx * 16 + 8 - cx`, `ty * 16 + 8 - cy`); a pressed switch breathes a faint green light on a slow beat. Draw it in `drawFixtures` (before the light), so it is lit like the floor.
- **Kecleon's shop.**
  - `shopRug(w, h)` returns a canvas of w×16 by h×16 px covering w×h tiles exactly: a woven carpet in Kecleon's green with a purple border, a gold zig-zag, a diamond in the middle and cream fringes on the short ends. Draw it on the floor before items and Pokémon: `g.drawImage(shopRug(4, 3), tx * 16 - cx, ty * 16 - cy)`.
  - `shopStall()` returns `{ back, front, ax, ay }`, two 40×36 layers sharing the anchor at the counter's foot. Draw `back` (the striped green and cream awning on two poles), then Kecleon, then `front` (the wooden counter), each at `(x - ax, y - ay)`, so Kecleon stands behind the counter. Put the stall in the depth-sorted `items` list in `render` by its foot y.

## Light (`themeLight` in map.ts, used by `render` and the editor)
- The ambient is raised: `1 - dark × 0.42` (was `1 - dark × 0.92`), so Pier Hollow sits at about 0.67 instead of 0.28. Floors read bright; the rock away from the lantern keeps some mood.
- Each place tints its own light (`LIGHT`): a cool blue-green ambient under a warm amber lantern in the sea cave, cool and bright with a paler, softer lantern in the glacier (so it doesn't wash white), red-orange in the crater with a deeper amber lantern. Torches take the place's colour too, and crystals are softer in the glacier.
- The lantern reaches 128 px (was 110) at power 0.6 to 0.85 (was 1.25), so it lights a wide warm circle instead of a hot spot. A won fight still brightens it.
- Outdoors is unchanged: daylight through `sunlight()`, no light pass. A dark room is still lit only by the lantern and fire.

## The minimap (`drawTerrain`, `minimap`, `.dg-mini` in play.css)
- What is still unseen shows a faint grid every 8 px, fixed to the floor's tiles, so the map reads as a frame waiting to be filled rather than an empty dark box (Paul saw that on Snorlax's floor).
- The panel is a softer navy with a pale inner line, and the big map is lighter and less see-through.
- Seen ground is a brighter pale blue with a crisper dark edge; on the big map a lit line marks where the ground meets rock above it. The fog works as before.

## Checked
- Every place in the dungeon page with `__dungeon.shot()`: Pier Hollow (B1 with the cage and the key chest, a Flooded floor with a vault, the boss floor), Glacier Grotto (B1, a floor with slick ice and a pond), Ember Crater (B1, the boss floor with lava), and the three explorations' first clearings. Before and after shots are in `shots/before-*.png` and `shots/after-*.png` (gitignored).
- The minimap at 1440×900, small and big, before and after revealing the boss floor.
- The editor (`/editor.html`): Pier Hollow and Glacier Grotto drawn with the new ground and props, flat and with Lit preview.
- `npx tsc --noEmit` and `npm run build` pass.

## Open questions for Paul
- The walls deep in the rock are a calm dark tone of each place's colour. If the caves should feel brighter still, the next lever is `level` in `themeLight` or one step up in each `LOOKS[].wall`.
- The alarm now stays on the floor, dulled, after it is tripped. Before, it vanished. Keep it, or hide it again?
- The forest theme has a full look but no dungeon uses it yet.
- Not yet looked at in co-op from a guest's side or on a phone-sized window; nothing in the art depends on either.
