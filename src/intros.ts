// Tab intros (Paul, 2026-11-18: "each tab, window, button, feature ... should be explained").
// The first time you open a menu view, Wooper's card sits at the top of it and says what the view
// is for and what its buttons do. "Got it" puts it away for good (save.tips gets `tab:<key>`).
// The key is `tab:sub` for views with sub-tabs, else the tab.
export const INTROS: Record<string, string> = {
  'mons:party': 'These Pokémon live on this island. They grow while you focus. Tap one to see what it can do. More, under Guide, explains each job and trip.',
  'mons:helpers': 'Helpers work or go on trips while you focus. Open a task and tap a face to send someone. More tasks open as you reach new islands.',
  'mons:box': 'The rest of your Pokémon wait in the Box. They don\'t grow here. Tap one to bring it back.',
  'mons:eggs': 'Eggs hatch while you focus. The meter under each one fills as it warms.',
  bag: 'This is everything you\'re carrying. Stones, balls and lures all live here.',
  dex: 'This is every Pokémon that visits this island. Tap one to see what it likes.',
  'island:habitats': 'A habitat brings new kinds of Pokémon. Each one shows the types it draws. Each island has its own habitats to build.',
  'island:fdecor': 'These decorations are sold only up here, for your Friend Island.',
  'island:wishes': 'Each wish is a goal for studying with friends. When one comes true, its decoration may bring a mythical Pokémon.',
  'friends:mail': 'Gifts, trades and messages from friends come here. A bottle on the beach means a new one.',
  'island:decor': 'Some Pokémon love certain decorations and come more often. Double-click one on the island to move it.',
  'island:journal': 'This is everything that happened on the island. New lines are marked in gold.',
  shop: 'Kecleon keeps the shop. Tap anything on his shelf and he will tell you what it does and what it costs. The Sell shelf buys back what you do not need.',
  'goals:islands': 'Each island has its own Pokémon and a guardian at the bottom of its dungeon. Beat the guardian to sail on. The arrows at the sides of the screen take you between islands.',
  'goals:restore': 'The storm put the lighthouse out. Rebuilding it opens the Generator, makes the Lookout work twice as hard at night, and lets you sail on to Ember Cove.',
  'goals:milestones': 'Filling in the Pokédex earns a reward at a quarter, a half, three quarters and all of it.',
  friends: 'Sign in with your Studdy email to add friends. If you study at the same time, you warm a Together egg.',
  'more:focus': 'Pick how long a session runs. With idle detection on, the clock pauses when your screen locks. Otherwise I check in every hour.',
  'more:guide': 'This explains how things work and keeps every tip I\'ve told you.',
  'more:settings': 'Pop out keeps the island in a small window on top of your work.',
}

/** Views that moved (2026-11-18): a card already put away under the old key stays away. */
export const OLD_INTRO: Record<string, string> = { bag: 'mons:bag', 'island:journal': 'log', shop: 'island:shop' }

export const introKey = (tab: string, sub: string) => (sub ? `${tab}:${sub}` : tab)
