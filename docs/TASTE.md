# Paul's taste

These are the design and writing rules Paul has given while reviewing Island and his other projects. Each one came from something he rejected. Follow them by default. If a rule seems wrong for a case, ask him rather than quietly breaking it.

## How Paul reviews

- He looks at the running game, not the code. Check every visual change in the browser and include a screenshot or a short clip in the pull request.
- He describes changes by feel, with words like "gentler", "messy", "feels cheap" or "looks off". Turn that into a concrete change, and don't ask him to specify pixel values.
- He makes the final call on anything a player will see or read. Give two or three options with a recommendation, then wait.
- Story, theme and names are his to decide, on his timing. When he says something comes later, build with neutral placeholders and don't invent a world.

## The look

- **It is a GBA game.** The interface is FireRed/LeafGreen: white windows with a two-tone blue border drawn in CSS, gold primary buttons, a navy icon strip, and Press Start 2P on an 8 px grid with the game's own digits. Don't bring in web-app chrome, rounded cards, gradients or modern UI kit styling.
- **The page is the game.** There is no header, no landing page and no explainer panels. The island fills the window.
- **Pixels stay whole.** Every canvas and the HUD use whole-number scales. Never scale a sprite by a fraction. Big sprites that must shrink use area-majority colour, never nearest-neighbour.
- **Outlines are never flat black.** Use the darkest tone of the object's own colour.
- **Use real game art.** Use the games' own item sprites and PMD sprites, not hand-drawn stand-ins. A hand-drawn item set was called "awful". Colour comes from the game's world: grass, water, balls, items. Don't use a restrained "tasteful" palette.
- **Show, don't tell.** Prefer the thing itself over a list describing it. For example, the eggs are three big eggs in a nest, not three rows with meters.
- **Keep it uncrowded.** Too many ground plants, too many Pokémon or too many menu choices at once read as messy. Space things out, and open features gradually.

## Motion and light

- Ambient motion is calm: slow drift, feathered light and soft edges. Fast flashes and hard glowing bands feel anxious to him.
- Light rises over about half a second and settles over about two seconds.
- Snappy feedback is only for direct presses and drags.
- Opening effects must never be the focus. The intro clouds were cut back twice because they were "too defined and too many".
- Hit sounds and UI sounds are "very minimal and quiet".

## Words

- **Use plain full sentences.** "Use your mouse to look around and WASD to move" is right. "Mouse aims. WASD flies." is wrong.
- **Keep copy short.** One line per message, with no explainer paragraphs and no rules sections. Labels and buttons can be short.
- **Avoid AI-sounding structure.** No "X, so Y" explanations, no colon lists or semicolons in player-facing text, no exclamation-point cheerleading and no winking lines. "No Lantern charge yet, so chests stay shut" is the example he flagged.
- **Don't build eyebrow and tagline cards.** That means a faint uppercase label, then a slogan title, then subtext. The title should be the thing itself, followed by something concrete: art, a real number or the result.
- **Don't build stat-tile rows.** A big number in a grey tile with a small label reads as generated UI. Put numbers next to the thing they describe, as trainer-card rows.
- **Write numbers clearly.** Use "x of y", not "x/y", because the slash is hard to read in the pixel font. Don't mix big and small digits in one figure.
- **Headings have no trailing period.**
- **No emoji anywhere in the game.**

## The interface

- **One thing open at a time.** Opening a new menu, card or dialog closes the current one.
- **Confirm with Yes or No.** Anything that sends a Pokémon away or spends something asks a plain Yes or No question first.
- **No long scrolling menus.** Use sub-tabs and grids so a menu fits in its window.
- **Make shortcuts obvious.** Double-click a decoration to move it, and use a one-tap sound button with muted, low and loud.
- **Never break the small window.** At 240 px wide the HUD switches to the compact layout. Check both sizes.

## The rules of the game

- **Focus is the core unit.** Focused minutes drive the game, and nothing bought can speed up focus rewards.
- **Be gentle on quitting.** Leaving a session early is never punished harshly.
- **No monetisation.** The sprite licence forbids it: no ads, donations or paid features.
- **Credits stay complete.** That covers `CREDITS.md` and the in-game credits.
- **Balance comes from measurement.** Odds and pacing are checked by simulation, with the numbers written in `CLAUDE.md`, so the copy stays true. Re-measure after changing the roster or the odds.
