// Dungeon moves (Dungeon v3, 2026-12-01, Paul: "give each pokemon four moves so that you can
// strategize your move choices ... more choice in picking super effective moves").
//
// Every Pokémon knows four moves in a dungeon, on keys 1 to 4. A move has a type, a power (a
// multiplier on the Pokémon's attack), a cooldown, a reach and a shape:
//   - jab: strikes one foe in reach;
//   - lane: hits everything in a line in front, out to its reach;
//   - burst: hits everything around the user, out to its reach;
//   - shot: a projectile that flies out to its reach and hits the first foe it meets. The bombs,
//     blasts, balls and pulses splash (SPLASH, 2026-12-07): every other foe within SPLASH_R of where
//     it lands takes SPLASH_K of the hit too.
// Reach is a word as well as a distance: Close (22 px), Mid (44 px) and Far (80 px). Close moves
// hit a little harder than far ones of the same rank, since you stand in harm's way to use them.
// A move may leave its type's status (STATUS) at a strength from 0 to 1, and a few heal the user
// by part of the damage (drain).
//
// Six to learn, four to use (Paul, 2026-12-01: "give them like six moves they can learn (three of
// which are their type and two additional coverage moves of other types, and maybe one
// status/support/healing move"). A Pokémon's six come from its types and level (`learnable`):
//   - three of its own type (a dual type takes two of its first and one of its second): its
//     quickest, then the newest it has learned by its level;
//   - two coverage moves of other types, chosen for its first type (COVER: a fire type gets rock
//     and dragon), each the strongest single-target move of that type it could know by its level;
//   - one support move (SUPPORT_OF, by its first type): a heal, a team-wide attack or guard for a
//     while, or a field that puts foes around it to sleep, paralyzes, burns, poisons or slows them.
// You choose four of the six at the dungeon door (`Mon.moves`). With none chosen, or some no
// longer in its six after it levels or evolves, the rest come from `defaultMoves`: its three
// own-type moves and its stronger coverage move.

/** A status a move can leave on an enemy (see applyStatus in dungeon/play.ts). */
export type Status = 'burn' | 'poison' | 'para' | 'freeze' | 'slow' | 'sleep' | 'stagger'
/** Each type's status; every other type staggers (knocks back and breaks a wind-up). */
export const STATUS: Record<string, Status> = {
  fire: 'burn', poison: 'poison', bug: 'poison', electric: 'para', ice: 'freeze', water: 'slow', grass: 'sleep', psychic: 'sleep', fairy: 'sleep',
}
export const statusOf = (type: string): Status => STATUS[type] ?? 'stagger'

export type Shape = 'jab' | 'lane' | 'burst' | 'shot' | 'support'
export type Reach = 'close' | 'mid' | 'far'
/** How far each reach goes, in pixels. */
export const REACH: Record<Reach, number> = { close: 22, mid: 44, far: 80 }
export const REACH_WORD: Record<Reach, string> = { close: 'Close', mid: 'Mid', far: 'Far' }
/**
 * What a support move does:
 * - heal: restores HEAL_SELF of the user's health;
 * - team-heal: restores HEAL_TEAM of the health of every Pokémon on your side within TEAM_REACH;
 * - power: your side within TEAM_REACH hits POWER_UP harder for BUFF_SEC;
 * - guard: your side within TEAM_REACH takes GUARD_K of the damage for BUFF_SEC;
 * - field: every foe within its reach gets its `field` status at full strength.
 */
export type Effect = 'heal' | 'team-heal' | 'power' | 'guard' | 'field'
export const HEAL_SELF = 0.4
export const HEAL_TEAM = 0.25
export const POWER_UP = 1.3
export const GUARD_K = 0.5
export const BUFF_SEC = 8
export const TEAM_REACH = 100
/** The word on a move's button: its reach, or Self or Team for a support move. */
export const reachWord = (m: Move) => (m.effect === 'heal' ? 'Self' : m.effect && m.effect !== 'field' ? 'Team' : REACH_WORD[m.reach])
/** A lane's half-width, in pixels. */
export const LANE_W = 7
/** Same-type attack bonus: a move of the Pokémon's own type hits this much harder. */
export const STAB = 1.2

export interface Move {
  id: string
  name: string
  type: string
  power: number
  cd: number // seconds before it can be used again
  reach: Reach
  shape: Shape
  status: number // 0 to 1: how much of its type's status it leaves
  level: number // learned from this level
  drain?: number // heals the user by this share of the damage
  effect?: Effect // a support move's effect (power 0)
  field?: Status // a field's status
  /** a shot that splashes where it lands */
  splash?: boolean
}
/** Paul, 2026-12-07: "some attacks should be splash damage". Lanes and bursts already hit several; these shots now do too. */
export const SPLASH = new Set(['fire-blast', 'sludge', 'sludge-bomb', 'shadow-ball', 'magnet-bomb', 'moonblast', 'dark-pulse', 'dragon-pulse', 'aura-sphere', 'rock-tomb'])
export const SPLASH_R = 20
export const SPLASH_K = 0.5

type Row = [id: string, name: string, shape: Shape, reach: Reach, power: number, cd: number, level: number, status: number, drain?: number]
/** The catalogue by type: a quick move or two from level 1, then stronger ones with longer waits. */
const BY_TYPE: Record<string, Row[]> = {
  normal: [
    ['tackle', 'Tackle', 'jab', 'close', 1.0, 0.8, 1, 0],
    ['quick-attack', 'Quick Attack', 'lane', 'mid', 0.9, 1.2, 1, 0],
    ['swift', 'Swift', 'shot', 'far', 0.9, 1.0, 8, 0],
    ['headbutt', 'Headbutt', 'jab', 'close', 1.8, 2.4, 14, 1],
    ['hyper-voice', 'Hyper Voice', 'burst', 'mid', 1.5, 5, 24, 0.6],
    ['body-slam', 'Body Slam', 'lane', 'mid', 2.4, 3.8, 30, 1],
    ['hyper-beam', 'Hyper Beam', 'lane', 'far', 3.6, 9, 48, 0],
  ],
  fire: [
    ['ember', 'Ember', 'shot', 'far', 0.9, 0.9, 1, 0.4],
    ['flame-wheel', 'Flame Wheel', 'lane', 'mid', 1.1, 1.4, 1, 0.4],
    ['fire-fang', 'Fire Fang', 'jab', 'close', 1.8, 2.2, 10, 1],
    ['fire-spin', 'Fire Spin', 'burst', 'mid', 1.4, 5, 18, 0.8],
    ['flamethrower', 'Flamethrower', 'lane', 'far', 2.4, 4, 26, 1],
    ['fire-blast', 'Fire Blast', 'shot', 'far', 3.6, 8.5, 44, 1],
  ],
  water: [
    ['water-gun', 'Water Gun', 'shot', 'far', 0.9, 0.9, 1, 0.4],
    ['aqua-jet', 'Aqua Jet', 'lane', 'mid', 1.0, 1.3, 1, 0],
    ['bubble-beam', 'Bubble Beam', 'lane', 'far', 1.6, 2.6, 10, 0.8],
    ['waterfall', 'Waterfall', 'jab', 'close', 2.2, 2.8, 20, 0.6],
    ['surf', 'Surf', 'burst', 'mid', 2.0, 5.5, 28, 0.6],
    ['hydro-pump', 'Hydro Pump', 'lane', 'far', 3.6, 8.5, 44, 1],
  ],
  grass: [
    ['vine-whip', 'Vine Whip', 'lane', 'mid', 1.0, 1.2, 1, 0],
    ['absorb', 'Absorb', 'jab', 'close', 0.9, 1.0, 1, 0, 0.5],
    ['razor-leaf', 'Razor Leaf', 'shot', 'far', 1.5, 2.2, 10, 0],
    ['mega-drain', 'Mega Drain', 'shot', 'far', 1.6, 2.8, 18, 0, 0.5],
    ['leaf-blade', 'Leaf Blade', 'jab', 'close', 2.6, 3.2, 26, 0],
    ['petal-blizzard', 'Petal Blizzard', 'burst', 'mid', 2.0, 5.5, 32, 0.7],
    ['solar-beam', 'Solar Beam', 'lane', 'far', 3.8, 9, 46, 0],
  ],
  electric: [
    ['thunder-shock', 'Thunder Shock', 'shot', 'far', 0.9, 0.9, 1, 0.4],
    ['spark', 'Spark', 'lane', 'mid', 1.1, 1.4, 1, 0.4],
    ['thunder-fang', 'Thunder Fang', 'jab', 'close', 1.8, 2.2, 12, 1],
    ['discharge', 'Discharge', 'burst', 'mid', 1.5, 5, 22, 0.8],
    ['thunderbolt', 'Thunderbolt', 'shot', 'far', 2.6, 4, 30, 1],
    ['thunder', 'Thunder', 'lane', 'far', 3.6, 8.5, 44, 1],
  ],
  ice: [
    ['ice-shard', 'Ice Shard', 'shot', 'far', 0.9, 0.9, 1, 0],
    ['powder-snow', 'Powder Snow', 'burst', 'close', 1.0, 2.4, 1, 0.4],
    ['ice-fang', 'Ice Fang', 'jab', 'close', 1.8, 2.2, 12, 0.8],
    ['aurora-beam', 'Aurora Beam', 'lane', 'far', 1.8, 3, 20, 0.6],
    ['ice-beam', 'Ice Beam', 'lane', 'far', 2.6, 4.2, 30, 1],
    ['blizzard', 'Blizzard', 'burst', 'mid', 2.8, 7, 44, 1],
  ],
  fighting: [
    ['karate-chop', 'Karate Chop', 'jab', 'close', 1.1, 0.8, 1, 0],
    ['vacuum-wave', 'Vacuum Wave', 'shot', 'far', 0.8, 1.0, 1, 0],
    ['low-sweep', 'Low Sweep', 'burst', 'close', 1.3, 3.5, 12, 1],
    ['brick-break', 'Brick Break', 'jab', 'close', 2.2, 2.6, 20, 0.6],
    ['aura-sphere', 'Aura Sphere', 'shot', 'far', 2.4, 3.8, 32, 0],
    ['close-combat', 'Close Combat', 'jab', 'close', 3.8, 7.5, 44, 1],
  ],
  poison: [
    ['poison-sting', 'Poison Sting', 'shot', 'far', 0.9, 0.9, 1, 0.4],
    ['smog', 'Smog', 'burst', 'close', 1.0, 2.4, 1, 0.6],
    ['poison-fang', 'Poison Fang', 'jab', 'close', 1.7, 2.2, 12, 1],
    ['sludge', 'Sludge', 'shot', 'far', 1.8, 2.8, 18, 1],
    ['poison-jab', 'Poison Jab', 'jab', 'close', 2.4, 2.8, 28, 1],
    ['sludge-bomb', 'Sludge Bomb', 'shot', 'far', 2.8, 4.5, 36, 1],
  ],
  ground: [
    ['mud-slap', 'Mud-Slap', 'shot', 'far', 0.9, 0.9, 1, 0],
    ['sand-tomb', 'Sand Tomb', 'burst', 'close', 1.0, 2.4, 1, 0],
    ['bulldoze', 'Bulldoze', 'burst', 'mid', 1.3, 4, 12, 0.6],
    ['dig', 'Dig', 'jab', 'close', 2.2, 2.8, 20, 0.6],
    ['earth-power', 'Earth Power', 'lane', 'far', 2.6, 4.2, 30, 0.6],
    ['earthquake', 'Earthquake', 'burst', 'mid', 3.0, 7, 42, 1],
  ],
  flying: [
    ['gust', 'Gust', 'shot', 'far', 0.9, 0.9, 1, 0],
    ['peck', 'Peck', 'jab', 'close', 1.0, 0.8, 1, 0],
    ['wing-attack', 'Wing Attack', 'lane', 'mid', 1.7, 2.2, 12, 0.5],
    ['air-slash', 'Air Slash', 'shot', 'far', 2.0, 3, 22, 0.5],
    ['drill-peck', 'Drill Peck', 'jab', 'close', 2.6, 3, 30, 0],
    ['hurricane', 'Hurricane', 'burst', 'mid', 2.8, 7, 44, 1],
  ],
  psychic: [
    ['confusion', 'Confusion', 'shot', 'far', 0.9, 0.9, 1, 0],
    ['psybeam', 'Psybeam', 'lane', 'far', 1.0, 1.4, 1, 0.3],
    ['extrasensory', 'Extrasensory', 'shot', 'far', 1.6, 2.4, 12, 0.4],
    ['zen-headbutt', 'Zen Headbutt', 'jab', 'close', 2.2, 2.6, 20, 0],
    ['psychic', 'Psychic', 'burst', 'mid', 2.0, 5.5, 28, 0.6],
    ['psyshock', 'Psyshock', 'shot', 'far', 2.8, 4.5, 36, 0],
  ],
  bug: [
    ['bug-bite', 'Bug Bite', 'jab', 'close', 1.0, 0.8, 1, 0],
    ['struggle-bug', 'Struggle Bug', 'burst', 'close', 1.0, 2.4, 1, 0.4],
    ['pin-missile', 'Pin Missile', 'shot', 'far', 1.5, 2.2, 12, 0],
    ['signal-beam', 'Signal Beam', 'lane', 'far', 1.8, 2.8, 20, 0.5],
    ['x-scissor', 'X-Scissor', 'jab', 'close', 2.6, 3, 28, 0],
    ['bug-buzz', 'Bug Buzz', 'burst', 'mid', 2.4, 6, 36, 0.6],
  ],
  rock: [
    ['rock-throw', 'Rock Throw', 'shot', 'far', 0.9, 0.9, 1, 0],
    ['rollout', 'Rollout', 'lane', 'mid', 1.0, 1.4, 1, 0.3],
    ['rock-tomb', 'Rock Tomb', 'shot', 'far', 1.6, 2.4, 12, 0.6],
    ['rock-slide', 'Rock Slide', 'burst', 'mid', 1.6, 5, 20, 0.6],
    ['power-gem', 'Power Gem', 'shot', 'far', 2.4, 3.8, 28, 0],
    ['stone-edge', 'Stone Edge', 'lane', 'mid', 3.6, 7, 40, 1],
  ],
  ghost: [
    ['lick', 'Lick', 'jab', 'close', 1.0, 0.8, 1, 0],
    ['night-shade', 'Night Shade', 'shot', 'far', 0.9, 1.0, 1, 0],
    ['shadow-sneak', 'Shadow Sneak', 'lane', 'mid', 1.6, 2.2, 12, 0.5],
    ['shadow-claw', 'Shadow Claw', 'jab', 'close', 2.3, 2.6, 22, 0],
    ['shadow-ball', 'Shadow Ball', 'shot', 'far', 2.6, 4.2, 30, 0.6],
    ['ominous-wind', 'Ominous Wind', 'burst', 'mid', 2.0, 5.5, 36, 0.6],
  ],
  dragon: [
    ['twister', 'Twister', 'burst', 'close', 1.0, 2.4, 1, 0.3],
    ['dragon-rage', 'Dragon Rage', 'shot', 'far', 0.9, 1.0, 1, 0],
    ['dragon-breath', 'Dragon Breath', 'lane', 'mid', 1.7, 2.4, 12, 0.6],
    ['dragon-claw', 'Dragon Claw', 'jab', 'close', 2.4, 2.6, 24, 0],
    ['dragon-pulse', 'Dragon Pulse', 'shot', 'far', 2.8, 4.5, 32, 0],
    ['outrage', 'Outrage', 'burst', 'mid', 3.0, 7.5, 44, 1],
  ],
  dark: [
    ['bite', 'Bite', 'jab', 'close', 1.0, 0.8, 1, 0],
    ['pursuit', 'Pursuit', 'lane', 'mid', 0.9, 1.2, 1, 0],
    ['feint-attack', 'Feint Attack', 'lane', 'mid', 1.7, 2.4, 12, 0],
    ['snarl', 'Snarl', 'burst', 'mid', 1.4, 4.5, 18, 0.6],
    ['crunch', 'Crunch', 'jab', 'close', 2.6, 3, 28, 0.6],
    ['dark-pulse', 'Dark Pulse', 'shot', 'far', 2.8, 4.5, 36, 0.5],
  ],
  steel: [
    ['metal-claw', 'Metal Claw', 'jab', 'close', 1.0, 0.8, 1, 0],
    ['bullet-punch', 'Bullet Punch', 'lane', 'mid', 1.0, 1.3, 1, 0],
    ['magnet-bomb', 'Magnet Bomb', 'shot', 'far', 1.5, 2.2, 12, 0],
    ['iron-head', 'Iron Head', 'jab', 'close', 2.4, 2.8, 24, 0.7],
    ['flash-cannon', 'Flash Cannon', 'lane', 'far', 2.6, 4.2, 32, 0],
    ['meteor-mash', 'Meteor Mash', 'jab', 'close', 3.6, 6.5, 44, 1],
  ],
  fairy: [
    ['fairy-wind', 'Fairy Wind', 'shot', 'far', 0.9, 0.9, 1, 0],
    ['disarming-voice', 'Disarming Voice', 'burst', 'close', 1.0, 2.4, 1, 0.3],
    ['draining-kiss', 'Draining Kiss', 'jab', 'close', 1.5, 2.2, 12, 0, 0.5],
    ['dazzling-gleam', 'Dazzling Gleam', 'burst', 'mid', 1.8, 5, 24, 0.5],
    ['play-rough', 'Play Rough', 'jab', 'close', 2.6, 3, 30, 0],
    ['moonblast', 'Moonblast', 'shot', 'far', 2.8, 4.5, 38, 0.5],
  ],
}
/**
 * Support moves: [id, name, type, effect, cooldown, field status]. Each must do something real in
 * a real-time fight (Paul, 2026-12-01): heal, lift the team's attack or guard for a while, or lay
 * a status on every foe around you.
 */
const SUPPORT: [string, string, string, Effect, number, Status?][] = [
  ['work-up', 'Work Up', 'normal', 'power', 16],
  ['wish', 'Wish', 'normal', 'team-heal', 16],
  ['will-o-wisp', 'Will-O-Wisp', 'fire', 'field', 12, 'burn'],
  ['aqua-ring', 'Aqua Ring', 'water', 'heal', 14],
  ['sleep-powder', 'Sleep Powder', 'grass', 'field', 13, 'sleep'],
  ['thunder-wave', 'Thunder Wave', 'electric', 'field', 12, 'para'],
  ['aurora-veil', 'Aurora Veil', 'ice', 'guard', 16],
  ['bulk-up', 'Bulk Up', 'fighting', 'power', 16],
  ['poison-gas', 'Poison Gas', 'poison', 'field', 12, 'poison'],
  ['shore-up', 'Shore Up', 'ground', 'heal', 14],
  ['roost', 'Roost', 'flying', 'heal', 14],
  ['light-screen', 'Light Screen', 'psychic', 'guard', 16],
  ['string-shot', 'String Shot', 'bug', 'field', 10, 'slow'],
  ['wide-guard', 'Wide Guard', 'rock', 'guard', 16],
  ['hypnosis', 'Hypnosis', 'psychic', 'field', 13, 'sleep'],
  ['dragon-dance', 'Dragon Dance', 'dragon', 'power', 16],
  ['nasty-plot', 'Nasty Plot', 'dark', 'power', 16],
  ['iron-defense', 'Iron Defense', 'steel', 'guard', 16],
]
/** Each type's support move (a dual type uses its first type's). Ghosts know Hypnosis, as Gengar's line does. */
const SUPPORT_OF: Record<string, string> = {
  normal: 'work-up', fire: 'will-o-wisp', water: 'aqua-ring', grass: 'sleep-powder', electric: 'thunder-wave', ice: 'aurora-veil', fighting: 'bulk-up', poison: 'poison-gas', ground: 'shore-up',
  flying: 'roost', psychic: 'light-screen', bug: 'string-shot', rock: 'wide-guard', ghost: 'hypnosis', dragon: 'dragon-dance', dark: 'nasty-plot', steel: 'iron-defense', fairy: 'wish',
}
/**
 * Coverage: the other types each type reaches for, best first (a fire type gets rock and dragon,
 * a water type ice and ground). A Pokémon takes the first two that aren't its own types.
 */
const COVER: Record<string, string[]> = {
  normal: ['dark', 'ground', 'fighting'], fire: ['rock', 'dragon', 'ground'], water: ['ice', 'ground', 'psychic'], grass: ['poison', 'ground', 'fairy'],
  electric: ['steel', 'grass', 'fighting'], ice: ['water', 'ground', 'fighting'], fighting: ['rock', 'dark', 'ground'], poison: ['dark', 'ground', 'grass'],
  ground: ['rock', 'steel', 'fire'], flying: ['steel', 'dark', 'ground'], psychic: ['ghost', 'fairy', 'fighting'], bug: ['rock', 'flying', 'fighting'],
  rock: ['ground', 'steel', 'fighting'], ghost: ['dark', 'psychic', 'fairy'], dragon: ['fire', 'ground', 'steel'], dark: ['fighting', 'ghost', 'fire'],
  steel: ['ground', 'rock', 'electric'], fairy: ['psychic', 'fire', 'fighting'],
}

export const MOVES: Record<string, Move> = {}
for (const [type, rows] of Object.entries(BY_TYPE))
  for (const [id, name, shape, reach, power, cd, level, status, drain] of rows) MOVES[id] = { id, name, type, power, cd, reach, shape, status, level, ...(drain ? { drain } : {}), ...(SPLASH.has(id) ? { splash: true } : {}) }
for (const [id, name, type, effect, cd, field] of SUPPORT) MOVES[id] = { id, name, type, power: 0, cd, reach: 'mid', shape: 'support', status: 0, level: 1, effect, ...(field ? { field } : {}) }

const ofType = (t: string) => (BY_TYPE[t] ?? []).map((r) => MOVES[r[0]])
/** Its quickest move of type t it knows by this level (or the first it would learn). */
function quickest(t: string, level: number) {
  const all = ofType(t)
  const known = all.filter((m) => m.level <= level)
  return [...(known.length ? known : all)].sort((a, b) => a.cd - b.cd || b.power - a.power)[0]
}
/** The newest move of type t it knows by this level and hasn't got yet (or the next it would learn). */
function newest(t: string, level: number, not: Move[]) {
  const all = ofType(t).filter((m) => !not.includes(m))
  const known = all.filter((m) => m.level <= level).sort((a, b) => b.level - a.level || b.power - a.power)
  return known[0] ?? all.sort((a, b) => a.level - b.level)[0]
}
/** The strongest single-target move of type t it could know by this level (a coverage move). */
function coverMove(t: string, level: number) {
  const all = ofType(t).filter((m) => m.shape !== 'burst')
  const known = all.filter((m) => m.level <= level).sort((a, b) => b.power - a.power)
  return known[0] ?? all.sort((a, b) => a.level - b.level)[0]
}

/**
 * The six moves a Pokémon of these types can learn at this level, in order: three of its own
 * type, two coverage moves, one support move.
 */
export function learnable(types: string[], level: number): Move[] {
  const [t0, t1] = [types[0] ?? 'normal', types[1]]
  const own: Move[] = [quickest(t0, level)]
  own.push(newest(t0, level, own))
  own.push(t1 && BY_TYPE[t1] ? newest(t1, level, own) : newest(t0, level, own))
  const coverTypes = [...(COVER[t0] ?? []), ...(t1 ? COVER[t1] ?? [] : []), 'normal'].filter((t, i, xs) => !types.includes(t) && xs.indexOf(t) === i).slice(0, 2)
  const cover = coverTypes.map((t) => coverMove(t, level))
  return [...own, ...cover, MOVES[SUPPORT_OF[t0] ?? 'work-up']].filter(Boolean)
}

/** Its usual four: its three own-type moves and the stronger of its two coverage moves. */
export function defaultMoves(types: string[], level: number): string[] {
  const six = learnable(types, level)
  const [a, b] = [six[3], six[4]]
  const cover = !b || (a && a.power >= b.power) ? a : b
  return [six[0], six[1], six[2], cover].filter(Boolean).map((m) => m.id)
}

/** The four moves a Pokémon uses: its chosen ones that it can still learn, topped up from its defaults. */
export function movesFor(types: string[], level: number, chosen?: string[]): Move[] {
  const can = new Set(learnable(types, level).map((m) => m.id))
  const ids = [...new Set((chosen ?? []).filter((id) => can.has(id)))].slice(0, 4)
  for (const id of defaultMoves(types, level)) if (ids.length < 4 && !ids.includes(id)) ids.push(id)
  return ids.map((id) => MOVES[id])
}

// short enough that most lines fit on one row of the Moves screen
const SHAPE_LINE: Record<Shape, Partial<Record<Reach, string>>> = {
  jab: { close: 'Hits one foe.', mid: 'Hits one foe nearby.', far: 'Hits one foe far off.' },
  lane: { close: 'Hits just in front.', mid: 'Hits a short line.', far: 'Hits a long line.' },
  burst: { close: 'Hits all beside you.', mid: 'Hits all around you.', far: 'Hits a wide ring.' },
  shot: { close: 'Fires a short shot.', mid: 'Fires a shot.', far: 'Fires a long shot.' },
  support: {},
}
const EFFECT_LINE: Record<Effect, string> = {
  heal: 'It heals itself a lot.',
  'team-heal': 'It heals your team a little.',
  power: 'Your team hits harder for a while.',
  guard: 'Your team takes less damage for a while.',
  field: '',
}
const FIELD_LINE: Partial<Record<Status, string>> = {
  sleep: 'Foes around it fall asleep.',
  para: 'Foes around it are paralyzed.',
  burn: 'Foes around it are burned.',
  poison: 'Foes around it are poisoned.',
  slow: 'Foes around it slow down.',
}
const STATUS_LINE: Record<Status, string> = {
  burn: 'It can burn.',
  poison: 'It can poison.',
  para: 'It can paralyze.',
  freeze: 'It can freeze.',
  slow: 'It can slow foes.',
  sleep: 'It can make foes sleep.',
  stagger: 'It knocks foes back.',
}
/** One plain line for the Moves screen: what it hits, then what it leaves or how often it comes back. */
export function moveLine(m: Move): string {
  if (m.effect) return m.effect === 'field' ? FIELD_LINE[m.field ?? 'slow'] ?? '' : EFFECT_LINE[m.effect]
  const second = m.drain ? 'It heals itself a little.' : m.status >= 0.5 ? STATUS_LINE[statusOf(m.type)] : m.cd <= 1 ? 'It comes back fast.' : m.cd >= 6 ? 'It is slow to come back.' : ''
  const splash = m.splash ? 'It splashes the foes around where it lands.' : ''
  return `${SHAPE_LINE[m.shape][m.reach] ?? ''} ${splash || second}`.trim()
}
