// What a floor can hold besides enemies (docs/DUNGEON_V3.md, section C, 2026-12-01): packs with a
// leader, Kecleon's shop, switches that open the stairs, and Pokémon who just want to talk. This file
// is data and plain text only; gen.ts places these on a floor and play.ts runs them.

/**
 * Packs (Paul: "one fully evolved Pokémon and some minions, less evolved, e.g. Crobat and a bunch of
 * Golbat, or Golbat with a bunch of Zubat"): the leader is a miniboss of its own line, and its minions
 * come from earlier in that line. By dungeon, from the species already living there.
 */
export const PACKS: Record<string, { leader: number; minions: number[] }[]> = {
  'pier-hollow': [
    { leader: 169, minions: [42, 42, 41] }, // Crobat with Golbat and Zubat
    { leader: 42, minions: [41, 41, 41] }, // Golbat with Zubat
    { leader: 76, minions: [75, 74, 74] }, // Golem with Graveler and Geodude
    { leader: 94, minions: [93, 92] }, // Gengar with Haunter and Gastly
    { leader: 62, minions: [61, 61] }, // Poliwrath with Poliwhirl
    { leader: 45, minions: [44, 43, 43] }, // Vileplume with Gloom and Oddish
  ],
  'glacier-grotto': [
    { leader: 221, minions: [220, 220, 220] }, // Piloswine with Swinub
    { leader: 461, minions: [215, 215] }, // Weavile with Sneasel
    { leader: 362, minions: [361, 361] }, // Glalie with Snorunt
    { leader: 478, minions: [361, 361] }, // Froslass with Snorunt
    { leader: 365, minions: [364, 363, 363] }, // Walrein with Sealeo and Spheal
  ],
  'ember-crater': [
    { leader: 229, minions: [228, 228, 228] }, // Houndoom with Houndour
    { leader: 323, minions: [322, 322] }, // Camerupt with Numel
    { leader: 219, minions: [218, 218, 218] }, // Magcargo with Slugma
    { leader: 78, minions: [77, 77] }, // Rapidash with Ponyta
    { leader: 38, minions: [37, 37, 37] }, // Ninetales with Vulpix
    { leader: 105, minions: [104, 104] }, // Marowak with Cubone
  ],
  'sunken-ruins': [
    { leader: 356, minions: [355, 355, 355] }, // Dusclops with Duskull
    { leader: 354, minions: [353, 353] }, // Banette with Shuppet
    { leader: 437, minions: [436, 436] }, // Bronzong with Bronzor
    { leader: 344, minions: [343, 343, 343] }, // Claydol with Baltoy
    { leader: 709, minions: [708, 708] }, // Trevenant with Phantump
    { leader: 65, minions: [64, 63, 63] }, // Alakazam with Kadabra and Abra
  ],
  'weather-tower': [
    { leader: 310, minions: [309, 309, 309] }, // Manectric with Electrike
    { leader: 101, minions: [100, 100, 100] }, // Electrode with Voltorb
    { leader: 596, minions: [595, 595] }, // Galvantula with Joltik
    { leader: 334, minions: [333, 333] }, // Altaria with Swablu
    { leader: 279, minions: [278, 278, 278] }, // Pelipper with Wingull
  ],
  'coral-trench': [
    { leader: 121, minions: [120, 120, 120] }, // Starmie with Staryu
    { leader: 171, minions: [170, 170] }, // Lanturn with Chinchou
    { leader: 342, minions: [341, 341, 341] }, // Crawdaunt with Corphish
    { leader: 691, minions: [690, 690] }, // Dragalge with Skrelp
    { leader: 457, minions: [456, 456] }, // Lumineon with Finneon
  ],
  'blossom-meadow': [
    { leader: 189, minions: [188, 187, 187] }, // Jumpluff with Skiploom and Hoppip
    { leader: 181, minions: [180, 179, 179] }, // Ampharos with Flaaffy and Mareep
    { leader: 398, minions: [397, 397] }, // Staraptor with Staravia
    { leader: 12, minions: [11, 10, 10] }, // Butterfree with Metapod and Caterpie
    { leader: 182, minions: [44, 43, 43] }, // Bellossom with Gloom and Oddish
  ],
  'snowdrift-woods': [
    { leader: 460, minions: [459, 459, 459] }, // Abomasnow with Snover
    { leader: 221, minions: [220, 220, 220] }, // Piloswine with Swinub
    { leader: 461, minions: [215, 215] }, // Weavile with Sneasel
    { leader: 362, minions: [361, 361] }, // Glalie with Snorunt
  ],
  'palm-shore': [
    { leader: 232, minions: [231, 231, 231] }, // Donphan with Phanpy
    { leader: 78, minions: [77, 77] }, // Rapidash with Ponyta
    { leader: 105, minions: [104, 104] }, // Marowak with Cubone
    { leader: 323, minions: [322, 322] }, // Camerupt with Numel
  ],
}

/**
 * Kecleon's shop: run items for shells. Only things that help inside the dungeon, so nothing that
 * speeds up the island is ever for sale (docs/LOOP.md). Prices sit well under a session's shells.
 */
export const KECLEON = 352
export const SHOP: { id: 'oran' | 'sitrus' | 'elixir' | 'seed'; name: string; price: number; line: string }[] = [
  { id: 'oran', name: 'Oran Berry', price: 20, line: 'Heals a little.' },
  { id: 'sitrus', name: 'Sitrus Berry', price: 60, line: 'Heals a lot.' },
  { id: 'elixir', name: 'Max Elixir', price: 45, line: 'Your moves are ready again.' },
  { id: 'seed', name: 'Reviver Seed', price: 120, line: 'Wakes a fainted Pokémon by itself.' },
]
export const SHOP_LINES = {
  hello: 'Welcome! Kecleon has the finest things for a long walk. Take a look.',
  thanks: 'Thank you! Do come again.',
  short: "Oh dear, you're a few shells short.",
  bye: 'Come back if you need anything.',
}

/** Friendly Pokémon who wander a floor and have a line for you. By theme; they never fight. */
export const TALKERS: Record<string, number[]> = {
  cave: [194, 54, 183], // Wooper, Psyduck, Marill
  ice: [220, 363, 225], // Swinub, Spheal, Delibird
  volcano: [322, 218, 324], // Numel, Slugma, Torkoal
  forest: [43, 187, 179],
  meadow: [43, 187, 179], // Oddish, Hoppip, Mareep
  snowwood: [459, 220, 225], // Snover, Swinub, Delibird
  shore: [231, 77, 37], // Phanpy, Ponyta, Vulpix
  ruins: [177, 343, 46], // Natu, Baltoy, Paras
  tower: [309, 417, 311], // Electrike, Pachirisu, Plusle
  reef: [370, 170, 341], // Luvdisc, Chinchou, Corphish
}
/** What they say. `{dir}` becomes a direction to the switch or the stairs when there is one. */
export const TALK = {
  switch: ['The stairs here are sealed. I saw a switch somewhere {dir}.', 'Someone said the switch is {dir} of here. Step on it to open the stairs.'],
  stairs: ['The stairs are {dir} of here, I think.', 'I came up the stairs. They were {dir} of here.'],
  shop: ['Kecleon has a shop on this floor. Berries, if you need them.'],
  cage: ['A Pokémon is locked up on this floor. The key is in an iron chest somewhere.'],
  pack: ['A big one leads a whole group down here. Watch out for its friends.'],
  tip: [
    "If you see red on the ground, step out of it. That's where the hit lands.",
    'Water moves are strong against fire types. Fire moves melt ice.',
    'Each of your Pokémon knows four moves. Choose them at the door.',
    'Pots have berries in them sometimes.',
  ],
}
/** "north", "south-east" and so on, from one point toward another (screen y grows downward). */
export function direction(dx: number, dy: number) {
  const a = Math.atan2(-dy, dx)
  const names = ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east']
  return names[(Math.round(a / (Math.PI / 4)) + 8) % 8]
}

/** Castform's sunshine reaching the dungeons (Paul, 2026-12-01): brighter floors, fire stronger and water weaker. */
export const SUN = { fire: 1.5, water: 0.5 }
