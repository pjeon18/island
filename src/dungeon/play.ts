// The dungeon (dungeon.html), played in real time.
//
// A run is three generated floors (gen.ts) and then the dungeon's hand-made map,
// where the boss waits. You steer the lead with WASD or the arrow keys. Keys 1 to 4
// use its four moves (src/moves.ts), each with its own cooldown; it never attacks
// on its own. Space dashes, Q eats a berry, E uses an Elixir, Tab switches who you
// steer. The other two follow and use their moves one at a time, finding their way
// around walls. Every enemy attack is drawn first as a red outline of its reach
// (Dungeon v3, 2026-12-01), and only lands inside it.
//
// Stairs are checkpoints: they heal everyone, revive anyone fainted and save the run,
// so a run can be left and picked up at the next break. A miniboss guards the
// stairs on B2 and B3. Traps show only in the light. Pots hold healing for this
// run; chests and wooden crates hold loot for the island. Every chest opens: Lantern charges
// were removed (2026-11-18). Dungeons give no EXP; chests give shells up to DUNGEON_SHELLS_DAY a day.
// After a clear, a special Pokémon may appear for one throw.
//
// Content pass (2026-11-12, docs/REVIEW2.md section 6): bosses have twice the HP and
// open each phase with a guarded beat, a shake and their signature move; Lapras has
// its own kit. Auto-attack hits only awake enemies, so rooms can be sneaked past.
// Melee types hit harder and lunge; followers use move 1; 3 fires your second
// Pokémon's burst. Generated floors carry a modifier and may hold a special room.
// After a gate's first clear, a run can go deeper (B5 to B7).
//
// Opened as dungeon.html?id=<map>&gate=<island> from the island, or
// ?map=play from the editor's Play test (one floor, nothing is saved then).
import './play.css'
import { audioState, click, hitSound, initAudio, musicTrack, sfx, wantsMusic } from '../audio'
import { effectiveness, MOVES } from '../battle'
import { BALLS, Ball, DEEP, DUNGEON_SHELLS_DAY, Game, ISLANDS, IslandId, Mon, Roster, SAVE_KEY, dayKey, expToNext, loadSave } from '../game'
import { Light, applyLighting, normalMapFor } from '../lighting'
import { Species, dirFrom, drawFrame, frameAt, loadManifest, loadSpecies } from '../sprites'
import { generateFloor } from './gen'
import { BUFF_SEC, GUARD_K, HEAL_SELF, HEAL_TEAM, LANE_W, MOVES as MOVE_LIST, Move, POWER_UP, REACH, SPLASH_K, SPLASH_R, STAB, Status, TEAM_REACH, learnable, moveLine, movesFor, reachWord, statusOf } from '../moves'
import { loadNature } from '../nature'
import '../cursors'
import { DungeonMap, Entity, Modifier, OUTDOOR, T, TILE, TrapKind, bakeMap, cageTones, walkableTile } from './map'
// the dungeon's pieces and each place's light (2026-12-01 art pass; see docs/DUNGEON_V3_ART.md)
import { cageBox, drawBoulder, drawCageBack, drawCageFront, drawCageLock, drawDoor, drawGate, drawLiquidLife, drawStairs, drawSwitch, drawThingArt, drawTrapArt, flameFrame, leverArt, runItemIcon, shopRug, shopStall, shrineArt, slickTile, wetLayer } from './art'
import { KECLEON, PACKS, SHOP, SHOP_LINES, SUN as SUN_K, TALK, direction } from './content'
import { themeLight } from './map'
import { type Event as NetEvent, type Hello, type Input, type LobbyPlayer, type Net, type Snap, type Start, type TeamMon, connectRoom, makeRoomCode } from './net'
// the outdoor explorations draw Flurmimon's pieces, so the atlas loads before any floor is baked
await loadNature()

const VW = 320
const VH = 180
const BASE = import.meta.env.BASE_URL
const params = new URLSearchParams(location.search)
const portrait = (dex: number) => `${BASE}sprites/${String(dex).padStart(4, '0')}/Normal.png`
const RUN_KEY = 'island-dungeon-run'
const FLOORS = 4 // three generated floors, then the hand-made boss floor
const DEEP_LAST = FLOORS + 3 // after a gate's first clear, a run can go on to B5 to B7
const LAPRAS = 131 // Glacier Grotto's guardian has its own kit
const ARCANINE = 59 // and Ember Crater's
// the guardians of the islands past Ember Cove (2026-12-07): Ruin Isle, Storm Peak, Coral Atoll
const SPIRITOMB = 442
const MAGNEZONE = 462
const KINGDRA = 230
/**
 * A caged Pokémon (2026-11-30, Paul: "really rare, but also make it rare pokemon"): about one run
 * in twelve has one, on one of its three generated floors. An iron chest on the same floor holds
 * the key. The key is never saved, so leaving the dungeon loses it.
 */
const PRISON_CHANCE = 1 / 12
const PRISON_OPEN = 2.8 // seconds of the calm moment as the cage opens and it leaves for your island
/** The arrival line for each floor modifier. */
const MOD_LINE: Record<Modifier, string> = {
  fog: 'Fog hangs here. Your light reaches less far.',
  flooded: 'The floor is flooded. The water slows everyone down.',
  restless: 'Everything here is awake.',
  echo: 'An alarm here wakes the whole floor.',
  rich: 'There is an extra chest here.',
}
// a run item, weighted like pots (Oran most often)
function rollItem(): 'oran' | 'sitrus' | 'seed' | 'elixir' {
  const r = Math.random() * 0.65
  return r < 0.3 ? 'oran' : r < 0.5 ? 'elixir' : r < 0.6 ? 'seed' : 'sitrus'
}

// type flavour: which types shoot, and the names and colours of their moves
const RANGED = new Set(['fire', 'water', 'electric', 'grass', 'ice', 'psychic', 'ghost', 'poison', 'dragon', 'fairy'])
const STRONG: Record<string, string> = {
  normal: 'Body Slam', fire: 'Flamethrower', water: 'Surf', grass: 'Razor Leaf', electric: 'Thunderbolt', ice: 'Ice Beam', fighting: 'Brick Break', poison: 'Sludge',
  ground: 'Dig', flying: 'Wing Attack', psychic: 'Psybeam', bug: 'X-Scissor', rock: 'Rock Slide', ghost: 'Shadow Ball', dragon: 'Dragon Breath', dark: 'Crunch', steel: 'Iron Tail', fairy: 'Moonblast',
}
const BURST: Record<string, string> = {
  normal: 'Hyper Voice', fire: 'Fire Spin', water: 'Whirlpool', grass: 'Leaf Storm', electric: 'Discharge', ice: 'Blizzard', fighting: 'Low Sweep', poison: 'Poison Gas',
  ground: 'Earthquake', flying: 'Whirlwind', psychic: 'Psychic', bug: 'Struggle Bug', rock: 'Rock Tomb', ghost: 'Night Shade', dragon: 'Twister', dark: 'Snarl', steel: 'Flash Cannon', fairy: 'Dazzling Gleam',
}
const COL: Record<string, string> = {
  fire: '#ff8a3a', water: '#4aa8ff', grass: '#5ad04a', electric: '#ffe040', ice: '#9ae8ff', psychic: '#ff70c0', ghost: '#9a70ff', poison: '#c060e0',
  dragon: '#7a70ff', fairy: '#ffa0d8', normal: '#f0f0f0', fighting: '#e06040', ground: '#d8b060', flying: '#c0d8ff', bug: '#a8d040', rock: '#c8a868', dark: '#705848', steel: '#c0c8d8',
}

/**
 * How an ordinary enemy fights (enemy roles, 2026-11-12). Each one has a tell you can read and answer:
 * - fighter: walks up and winds up a blow you can step out of;
 * - caster: keeps its distance, shoots, and now and then charges a bigger shot;
 * - flier: circles out of reach, then dives down a warned lane;
 * - brute: curls up when hit (30% damage), then rolls down a warned lane;
 * - phantom: fades out, can't be hit, and comes back behind you with a wound-up Lick;
 * - hunter: goes for your weakest Pokémon, pounces down a warned lane, and bites harder below a third of its health.
 */
type Role = 'fighter' | 'caster' | 'flier' | 'brute' | 'phantom' | 'hunter'

/**
 * Four moves (Dungeon v3, 2026-12-01, Paul: "too much spamming and too much chaos"): every
 * Pokémon knows four moves from src/moves.ts, on keys 1 to 4 (hold a key to use it each time it
 * comes back), each with its own cooldown, reach and shape. The Pokémon you steer attacks only
 * when you press; the others use one move at a time (followerFight). A move leaves its type's
 * status at the move's own strength:
 * - burn (fire) and poison (poison, bug) hurt over time;
 * - paralysis (electric) and slow (water) halve how fast it moves and winds up;
 * - freeze (ice) stops it for a moment, then slows it;
 * - sleep (grass, psychic, fairy) stops it until something hits it;
 * - stagger (every other type) knocks it back and breaks what it was doing: a wind-up (its red
 *   outline goes with it), a brute's curl, a dive or pounce, and it pulls a faded ghost back into view.
 * Bosses and minibosses can't be put to sleep, frozen or staggered, and other statuses last half
 * as long on them.
 */
const STATUS_POP: Record<Status, [string, string]> = {
  burn: ['Burned', '#ff9a50'], poison: ['Poisoned', '#c070e8'], para: ['Paralyzed', '#ffe040'], freeze: ['Frozen', '#a8f0ff'], slow: ['Slowed', '#70b8ff'], sleep: ['Asleep', '#c8b8ff'], stagger: ['Staggered', '#f0f0f0'],
}
const GCD = 0.3 // after any move, a short lockout so one press never fires two
const SHOT_SPEED = 230 // your shots, px a second
/** A follower's rest after each move, so it uses one at a time and never spams. */
const FOLLOW_REST = [1.3, 1.9]
/** How long a follower takes to notice a red outline it stands in (it doesn't dodge perfectly). */
const FOLLOW_NOTICE = 0.18
/**
 * Calmer fights (Dungeon v3): an ordinary enemy needs an attack token to wind up, and at most
 * TOKENS enemies (bosses and minibosses count but never wait) wind up at once within TOKEN_NEAR of
 * the one it is after. The rest hold back at their reach plus HOLD_BACK until one lands.
 */
const TOKENS = 2
const TOKEN_NEAR = 150
const HOLD_BACK = 16
/** Leave a status on an enemy, `k` of its full length (a move's status strength). */
function applyStatus(from: Actor, to: Actor, type: string, k: number, st: Status = statusOf(type)) {
  if (to.side !== 'foe' || to.dead) return
  const big = to.boss || to.mini
  if (big && (st === 'sleep' || st === 'stagger' || st === 'freeze')) return
  // a knock-back has no length: a weaker move only sometimes staggers
  if (st === 'stagger' && Math.random() >= k) return
  // its word shows only when the status is new, not each time a move tops it up (v3: fewer words in a fight)
  const fresh = st === 'stagger' || !(st === 'burn' ? to.burn : st === 'poison' ? to.poison : st === 'para' ? to.para : st === 'slow' ? to.slow : st === 'freeze' ? to.frozen : to.sleep)
  const len = k * (big ? 0.5 : 1)
  if (st === 'burn') to.burn = Math.max(to.burn, 4 * len)
  if (st === 'poison') to.poison = Math.max(to.poison, 7 * len)
  if (st === 'burn' || st === 'poison') to.dotAtk = Math.max(to.dotAtk, from.atk)
  if (st === 'para') to.para = Math.max(to.para, 4 * len)
  if (st === 'slow') to.slow = Math.max(to.slow, 3 * len)
  if (st === 'freeze') {
    to.frozen = Math.max(to.frozen, 1.2 * len)
    to.slow = Math.max(to.slow, 3 * len)
  }
  if (st === 'sleep') to.sleep = Math.max(to.sleep, 3 * len)
  if (st === 'freeze' || st === 'sleep' || st === 'stagger') {
    // whatever it was doing stops, and the red outline it was drawing goes with it
    to.wind = 0
    to.windOn = undefined
    to.charge = undefined
    to.still = 0
    to.brace = 0
    if (to.hide > 0) to.hide = 0
    dropWarnings(to)
  }
  if (st === 'stagger') {
    const d = dist(from, to) || 1
    move(to, ((to.x - from.x) / d) * 10, ((to.y - from.y) / d) * 10)
    to.hop = 0.3
    to.trick = Math.max(to.trick, 1.5)
    to.cd = Math.max(to.cd, 0.8)
  }
  const [word, col] = STATUS_POP[st]
  if (fresh) pops.push({ x: to.x, y: to.y - 34, text: word, t: 0, col })
}
/** Burn and poison tick twice a second, scaled by the attack of whoever left them. */
function updateStatus(f: Actor, dt: number) {
  f.burn = Math.max(0, f.burn - dt)
  f.poison = Math.max(0, f.poison - dt)
  f.para = Math.max(0, f.para - dt)
  f.slow = Math.max(0, f.slow - dt)
  f.frozen = Math.max(0, f.frozen - dt)
  if (f.burn <= 0 && f.poison <= 0) return
  f.dotT -= dt
  if (f.dotT > 0) return
  f.dotT = 0.5
  const dmg = f.dotAtk * ((f.burn > 0 ? 0.12 : 0) + (f.poison > 0 ? 0.07 : 0))
  // a status tick doesn't wake a sleeper (only a real hit does)
  const asleep = f.sleep
  hurt(f, Math.max(1, Math.round(dmg)), f.burn > 0 ? '#ffb070' : '#d090f0')
  if (asleep > 0 && !f.dead) f.sleep = asleep
}
/** How fast it acts now: frozen stops it, paralysis and slow halve it. */
const pace = (f: Actor) => (f.frozen > 0 ? 0 : f.para > 0 || f.slow > 0 ? 0.5 : 1)
function roleOf(types: string[]): Role {
  if (types.includes('ghost')) return 'phantom'
  if (types.includes('flying')) return 'flier'
  if (types.includes('dark')) return 'hunter'
  if (types.some((t) => t === 'rock' || t === 'ground' || t === 'steel')) return 'brute'
  return types.some((t) => RANGED.has(t)) ? 'caster' : 'fighter'
}

interface Actor {
  id: number
  monId?: string // your Pokémon's id in the save (to carry HP between floors)
  side: 'you' | 'foe'
  dex: number
  name: string
  level: number
  types: string[]
  sp: Species
  x: number
  y: number
  dir: number
  hp: number
  maxHp: number
  atk: number
  cd: number
  cd1: number
  cd2: number
  moving: boolean
  t: number
  hurt: number
  hop: number
  awake: boolean
  boss: boolean
  mini: boolean
  dead: boolean
  fade: number
  sleep: number // seconds asleep (spore traps)
  dash: number // seconds left in a dash
  dashCd: number
  dashDir: [number, number]
  phase: number // boss phases 1..3
  summoned: boolean
  owner?: string // co-op: the guest's peer id for the guest's Pokémon
  reviveT: number // co-op: seconds a partner has stood beside this fainted one
  still: number // seconds left winding up a warned attack (it stands still, so the warning is honest)
  charge?: { dx: number; dy: number; left: number; speed?: number } // a Body Slam or Extreme Speed: it runs down the warned lane
  stuck: number // a follower's seconds far from its lead without getting closer
  guard: number // a boss's seconds of invulnerability as a new phase opens
  lunge: number // a melee attack's short lunge (drawn only)
  roam?: boolean // Restless: awake, but not chasing until someone comes near
  house?: boolean // one of a monster house's sleepers
  eid?: string // the map entity it came from ("<floor>:<index>"), so a cleared floor stays cleared
  pack?: number // v3: one of a pack (they wake together)
  leader?: boolean // v3: the pack's leader (stronger, drops a chest)
  alt: number // which move of its kit a boss or miniboss uses next
  ult?: number // a boss's desperation move: 0 not yet, 1 due now, 2+ the casts so far
  svx: number // momentum on slick ice
  svy: number
  role: Role // how an ordinary enemy fights (roleOf); your Pokémon and bosses ignore it
  shoots: boolean // fires shots rather than striking up close
  wind: number // seconds left winding up a plain blow (it lands only if you are still in reach)
  windOn?: Actor
  windMult: number
  windLabel?: string
  windClose?: boolean // a phantom's Lick: a strike up close even though it shoots
  brace: number // a brute's seconds curled up (it takes 30% damage)
  braceCd: number
  hide: number // a phantom's seconds faded out (it can't be hit or targeted)
  trick: number // seconds until its role move (dive, pounce, fade, charged shot) is ready
  moves: Move[] // your Pokémon's four moves (src/moves.ts); empty for enemies
  mcd: number[] // seconds until each of the four is ready again
  gcd: number // a short lockout after a move, so one press never fires twice (a follower's rest)
  miss: number // seconds of the "Too far" note, so a held key doesn't repeat it
  lastBy?: Actor // a foe: the last of your side to hit it (it gets the most EXP)
  expNow?: number // host: a friend's Pokémon's EXP into its level (TeamMon.exp), so its level-ups show here
  buff: number // seconds left of a support move's attack lift (Work Up, Bulk Up, Dragon Dance, Nasty Plot)
  ward: number // seconds left of a support move's guard (Aurora Veil, Light Screen, Wide Guard, Iron Defense)
  burn: number // status seconds left (see STATUS)
  poison: number
  para: number
  slow: number
  frozen: number
  dotT: number // seconds to the next burn or poison tick
  dotAtk: number // the attack of whoever burned or poisoned it
  tx?: number // guest: where the host says it is (drawn easing toward it)
  ty?: number
}
interface Shot {
  x: number
  y: number
  vx: number
  vy: number
  side: 'you' | 'foe'
  from: Actor
  mult: number
  type: string
  life: number
  status?: number // a move's status strength, applied where the shot lands
  drain?: number // a draining move heals its user by this share of the damage
  fx?: boolean // an enemy's shot streaking down its warned lane: drawn only (the lane did the hitting)
  splash?: boolean // bursts where it lands (moves.ts SPLASH)
}
interface Pop {
  x: number
  y: number
  text: string
  t: number
  col: string
}
/** A telegraphed attack: a warning shape, then it lands. */
interface Warning {
  kind: 'circle' | 'lane' | 'ring' | 'safe' // ring: hits between r0 and r; safe: hurts everyone outside it
  x: number
  y: number
  r: number // circle radius, or lane half-width
  r0?: number // a ring's inner radius
  x2?: number
  y2?: number
  t: number
  at: number // lands at this many seconds
  col: string
  land: () => void
  from?: Actor // whose attack it is: it goes if that one faints, or is staggered, frozen or put to sleep
}
interface Trap {
  kind: TrapKind
  x: number
  y: number
  t: number // phase clock
  cd: number
  hitThisCycle: Set<number>
  used: boolean
  dir?: 'h' | 'v' // boulders
}
interface Thing {
  kind: 'pot' | 'chest'
  x: number
  y: number
  open: boolean
  big?: boolean // the miniboss's or boss's chest
  free?: boolean // a wooden supply crate: shells and everyday things
  holdsKey?: boolean // the iron chest with the key to the floor's cage
  key: string // saved in the run once opened, so leaving and continuing can't refill it
}
type Items = { oran: number; sitrus: number; seed: number; elixir: number }
interface Run {
  dungeon: string
  gate: IslandId | null
  floor: number
  seed: number
  charged: boolean
  items: Items
  hp: Record<string, number> // HP fraction by save id
  found: string[] // loot lines, for the end screen
  got?: Record<string, number> // what the run found for the island, by item id: the end screen's pictures (2026-12-01)
  opened?: string[] // pots and chests already opened (Thing.key)
  beaten?: string[] // enemies already defeated, by floor and entity ("2:7"): a floor you walk back
  // up to is as you left it, so going back is never a way to farm EXP (2026-12-04)
  brought?: number // island berries brought in (Start over keeps them)
  deep?: number // a cleared run's special Pokémon, waiting for its one throw
  deepLevel?: number // the deep floors' level (the strongest party Pokémon's level minus 5)
  over?: boolean // the run has ended and only the special catch is left
  prison?: number // the generated floor with a caged Pokémon (0 or missing: none this run)
  prisonDex?: number // who is in the cage (the host chooses)
  freed?: boolean // it has been let out and has gone to the island
}

// ---------- page ----------
const root = document.getElementById('dungeon')!
root.innerHTML = `<div class="dg-wrap"><canvas></canvas><div class="dg-hud"></div></div>`
const view = root.querySelector('canvas')!
view.width = VW
view.height = VH
const vg = view.getContext('2d')!
const hud = root.querySelector<HTMLElement>('.dg-hud')!
const frame = document.createElement('canvas')
frame.width = VW
frame.height = VH
const fg = frame.getContext('2d', { willReadFrequently: true })!
const ncv = document.createElement('canvas')
ncv.width = VW
ncv.height = VH
const ng = ncv.getContext('2d', { willReadFrequently: true })!
// a dark room is lit a second time with no ambient light, then laid over its own rectangle
const dcv = document.createElement('canvas')
dcv.width = VW
dcv.height = VH
const dfg = dcv.getContext('2d', { willReadFrequently: true })!
const dncv = document.createElement('canvas')
dncv.width = VW
dncv.height = VH
const dng = dncv.getContext('2d', { willReadFrequently: true })!
let hs = 1
let hudW = VW // the HUD's width in its own pixels (the minimap picks its size from it)
let miniAt = -1 // when the minimap was last drawn (-1: redraw it now)
function fit() {
  const s = Math.max(1, Math.floor(Math.min(innerWidth / VW, innerHeight / VH)))
  view.style.width = `${VW * s}px`
  view.style.height = `${VH * s}px`
  hs = Math.max(1, Math.floor(s / 2))
  hudW = (VW * s) / hs
  miniAt = -1
  hud.style.width = `${(VW * s) / hs}px`
  hud.style.height = `${(VH * s) / hs}px`
  hud.style.transform = `scale(${hs})`
}
fit()
addEventListener('resize', fit)

// ---------- state ----------
let hand: DungeonMap // the hand-made map: the boss floor, and the source of the floors' Pokémon
let map: DungeonMap
let baked: ReturnType<typeof bakeMap>
let game: Game
let manifest: Awaited<ReturnType<typeof loadManifest>>
const species = new Map<number, Species>()
let party: Actor[] = []
let foes: Actor[] = []
let shots: Shot[] = []
let pops: Pop[] = []
let warnings: Warning[] = []
let traps: Trap[] = []
let things: Thing[] = []
let lead = 0
/** The floor's caged Pokémon (state 0 locked, 1 the cage opening, 2 gone to the island). */
interface Prison {
  x: number
  y: number
  dex: number
  level: number
  state: 0 | 1 | 2
  t: number // seconds since the cage began to open
  seen: boolean // someone has seen it (the key's line changes)
  near: boolean // our lead stands by it (its line shows once per visit)
}
let prison: Prison | null = null
let hasKey = false // the cage's key: held only on this floor, never saved
let keyWarned = false // "you still hold the key" by the stairs, once a floor
let state: 'intro' | 'play' | 'paused' | 'won' | 'lost' | 'busy' = 'intro'
let bossDown = false
let calm = 0 // seconds since the last fight
let exit: { x: number; y: number } | null = null
let time = 0
let shake = 0
const keys = new Set<string>()
let nextId = 1
const gate = params.get('gate') as IslandId | null
const test = params.get('map') === 'play'
let run: Run
// co-op by room code: the host runs the dungeon; the guest moves its own lead and draws the host's snapshots
const roomCode = params.get('room')
const mode: 'solo' | 'host' | 'guest' = roomCode ? (params.has('host') ? 'host' : 'guest') : 'solo'
let net: Net | null = null
// host: up to three guests (four players), each with their Pokémon (lead first)
interface Guest {
  team: TeamMon[]
  actors: Actor[]
  heard: number
  lead: number // the actor id the guest steers right now
  charged: boolean
  cid?: string // their browser (Hello.cid), to find them again after a reload
  ready: boolean // the ready-up lobby (2026-12-04)
  name: string
}
/** This browser's id for co-op, kept across reloads. */
const coopId = (() => {
  try {
    let c = localStorage.getItem('island-coop-id')
    if (!c) localStorage.setItem('island-coop-id', (c = Math.random().toString(36).slice(2, 10)))
    return c
  } catch {
    return ''
  }
})()
const guests = new Map<string, Guest>()
const gone = new Map<string, Guest>() // host: guests who went quiet; they rejoin if they speak again
const MAX_GUESTS = 3
let hostTeam: Actor[] = [] // host: your three, before guests take places
let guestLeadId = -1 // guest: your lead actor
let coop = false // host: guests started the run with you (enemies are tougher)
let coopGuests = 0 // host: how many
const mine = new Set<number>() // guest: actor ids you control
const guestMoves = new Map<number, string[]>() // guest: the four moves each of yours knows (Start.moves)
const guestMons = new Map<number, string>() // guest: your actor id → its id in your save (for EXP)
let guestActs: string[] = [] // guest: button presses to send
let heardAt = performance.now() // co-op: the last message from the other player (a closed tab can take a while to report)
let hostPeer = '' // guest: the host's peer id (only the host leaving ends the run)
// Losing the connection must never end a run (Paul, 2026-12-04: "You should be able to rejoin if you
// get randomly kicked out"). A quiet line is treated as a hiccup first: we keep saying hello, and the
// panel only comes up once it has been quiet a long time. Either way Rejoin is always offered.
const QUIET_SOFT = 8000 // start calling out again
const QUIET_HARD = 25000 // say so on screen
const GUEST_QUIET = 25000 // host: a guest this quiet fights on as AI until they come back
let starting = false // host or solo: Enter was pressed (a late join must not reopen the lobby)
let menuOpen = false // co-op: Esc opens a menu that doesn't stop the game
const isMine = (a: Actor) => (mode === 'host' ? hostTeam.includes(a) : mode === 'guest' ? mine.has(a.id) : true)
/** Every lead someone is steering: yours and each guest's. */
function leads(): Actor[] {
  const out: Actor[] = []
  if (party[lead]) out.push(party[lead])
  for (const g of guests.values()) {
    const a = g.actors.find((x) => x.id === g.lead) ?? g.actors[0]
    if (a && party.includes(a) && a.owner && !out.includes(a)) out.push(a)
  }
  return out
}
/** The camera: your lead, or a friend's while all of yours are down. */
function viewTarget(): Actor | undefined {
  const me = party[lead]
  if (me && !me.dead) return me
  return party.find((p) => !p.dead) ?? me
}
/** Review 2 D10: the island may have saved since this page opened (the corner window keeps running), so read it again before changing it. */
function latest() {
  game.save = loadSave()
  return game.save
}
addEventListener('storage', (e) => {
  if (game && e.key === SAVE_KEY) game.save = loadSave()
})

// a boss has five times a turn-based guardian's HP: in real time a whole party hits it at once,
// and it should last long enough to show all three phases (D-F3, about 40 seconds).
// A miniboss has eight times a normal enemy's HP and full attack (about 15 seconds).
// v3: the party's moves come one at a time now (the steered one only when you press, followers
// with a rest between), so the boss has a little less to last about a minute
const BOSS_HP = 15
const MINI_HP = 30
const statsFor = (level: number, boss: boolean, mini = false) =>
  boss ? { hp: Math.round((60 + level * 10) * BOSS_HP), atk: (10 + level * 2.2) * 0.75 } : mini ? { hp: (20 + level * 3) * MINI_HP, atk: 8 + level * 2 } : { hp: 20 + level * 3, atk: 8 + level * 2 }

// your Pokémon are outnumbered on every floor, so they take more to bring down. Since v3 the
// reach lives in the moves (a close move hits harder than a far one), not in the species, so the
// old melee bonus is gone
const PARTY_HP = 1.6
// ordinary enemies: before the roles a room melted in about a second, too fast for anything to
// read (2026-11-12). v3 has fewer of them a room and they wait out their cooldowns, so each lasts
// long enough to strike two or three times and hits a little harder (FOE_ATK)
const FOE_HP = 6
const FOE_ATK = 1.2
const shoots = (types: string[]) => types.some((t) => RANGED.has(t))
function makeActor(side: Actor['side'], dex: number, level: number, sp: Species, types: string[], name: string, x: number, y: number, boss = false, mini = false, chosen?: string[]): Actor {
  const st = statsFor(level, boss, mini)
  if (side === 'you') st.hp = Math.round(st.hp * PARTY_HP)
  const moves = side === 'you' ? movesFor(types, level, chosen) : []
  // an ordinary enemy fights by its role, and lasts long enough for the role to show
  const plain = side === 'foe' && !boss && !mini
  const role = plain ? roleOf(types) : 'fighter'
  if (plain) {
    st.hp = Math.round(st.hp * FOE_HP)
    st.atk *= FOE_ATK
  }
  return {
    role,
    shoots: plain ? role === 'caster' || role === 'phantom' : shoots(types),
    wind: 0,
    windMult: 1,
    brace: 0,
    braceCd: 0,
    hide: 0,
    trick: 1 + Math.random() * 2,
    moves,
    mcd: moves.map(() => 0),
    gcd: 0,
    miss: 0,
    buff: 0,
    ward: 0,
    burn: 0,
    poison: 0,
    para: 0,
    slow: 0,
    frozen: 0,
    dotT: 0,
    dotAtk: 0,
    id: nextId++, side, dex, name, level, types, sp, x, y, dir: 0, hp: st.hp, maxHp: st.hp, atk: st.atk, cd: Math.random() * 0.6, cd1: 0, cd2: boss ? 4 : mini ? 3 : 0, moving: false,
    t: Math.random() * 3, hurt: 0, hop: 0, awake: false, boss, mini, dead: false, fade: 0, sleep: 0, dash: 0, dashCd: 0, dashDir: [0, 1], phase: 1, summoned: false, reviveT: 0, still: 0, stuck: 0,
    guard: 0, lunge: 0, alt: 0, svx: 0, svy: 0,
  }
}

// ---------- movement and pathfinding ----------
function canStand(x: number, y: number) {
  for (const [dx, dy] of [[-4, -2], [4, -2], [-4, 2], [4, 2]]) {
    const tx = Math.floor((x + dx) / TILE)
    const ty = Math.floor((y + dy) / TILE)
    if (!walkableTile(baked.at(tx, ty))) return false
  }
  for (const s of baked.solid) if (Math.hypot(s.x - x, (s.y - y) * 1.4) < s.r + 3) return false
  return true
}
function move(a: Actor, dx: number, dy: number) {
  if (dx || dy) a.dir = dirFrom(dx, dy)
  if (canStand(a.x + dx, a.y)) a.x += dx
  if (canStand(a.x, a.y + dy)) a.y += dy
}
// ---------- the floor underfoot: slick ice and shallow water ----------
const slick = new Map<number, number>() // tile → when it melts (Infinity for an ice patch)
const tileOf = (x: number, y: number) => Math.floor(y / TILE) * map.w + Math.floor(x / TILE)
const onSlick = (a: { x: number; y: number }) => (slick.get(tileOf(a.x, a.y)) ?? -1) > time
function inWet(a: { x: number; y: number }) {
  const tx = Math.floor(a.x / TILE)
  const ty = Math.floor(a.y / TILE)
  return !!map.wet?.some((r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h)
}
/**
 * Walk by (dx, dy) this frame. Shallow water slows everyone; on slick ice you keep
 * sliding the way you were going and turn slowly. Call it with 0, 0 when standing.
 */
function walk(a: Actor, dx: number, dy: number, dt: number) {
  if (dt <= 0) return
  if (inWet(a)) {
    dx *= 0.6
    dy *= 0.6
  }
  if (onSlick(a)) {
    const k = Math.min(1, dt * 1.5)
    a.svx += (dx / dt - a.svx) * k
    a.svy += (dy / dt - a.svy) * k
    if (Math.hypot(a.svx, a.svy) < 2) return
    const bx = a.x
    const by = a.y
    const d = a.dir
    move(a, a.svx * dt, a.svy * dt)
    if (!dx && !dy) a.dir = d // sliding doesn't turn you
    if (a.x === bx) a.svx = 0
    if (a.y === by) a.svy = 0
  } else {
    a.svx = dx / dt
    a.svy = dy / dt
    if (dx || dy) move(a, dx, dy)
  }
}
// a shared path map toward the leads (yours and every guest's), rebuilt four times a second:
// anyone chasing a lead (followers, and enemies chasing the party) walks downhill on it instead of into walls
let field = new Int16Array(0)
let fieldAt = -1
function buildField() {
  const w = map.w
  const h = map.h
  if (field.length !== w * h) field = new Int16Array(w * h)
  field.fill(-1)
  // rocks and trees block their tile
  const solidTile = new Set(baked.solid.map((o) => Math.floor((o.y - 2) / TILE) * w + Math.floor(o.x / TILE)))
  const q: number[] = []
  for (const l of [...leads(), viewTarget()]) {
    if (!l || l.dead) continue
    const c = Math.floor(l.y / TILE) * w + Math.floor(l.x / TILE)
    if (c < 0 || c >= w * h || field[c] === 0) continue
    field[c] = 0
    q.push(c)
  }
  for (let i = 0; i < q.length; i++) {
    const c = q[i]
    const cx = c % w
    const cy = (c - cx) / w
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx
      const ny = cy + dy
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
      const n = ny * w + nx
      if (field[n] >= 0 || !walkableTile(baked.at(nx, ny)) || solidTile.has(n)) continue
      field[n] = field[c] + 1
      q.push(n)
    }
  }
}
/** Is the straight line to (tx, ty) clear enough to walk? */
function clearLine(a: { x: number; y: number }, tx: number, ty: number) {
  const d = Math.hypot(tx - a.x, ty - a.y)
  for (let s = 8; s < d; s += 8) if (!canStand(a.x + ((tx - a.x) * s) / d, a.y + ((ty - a.y) * s) / d)) return false
  return true
}
/** Walk toward a point: straight if the way is clear, else downhill on the path map (when chasing the lead's area). */
function seek(a: Actor, tx: number, ty: number, speed: number, dt: number, useField: boolean) {
  let gx = tx
  let gy = ty
  if (useField && !clearLine(a, tx, ty) && field.length) {
    const w = map.w
    const cx = Math.floor(a.x / TILE)
    const cy = Math.floor(a.y / TILE)
    let best = field[cy * w + cx]
    let bx = cx
    let by = cy
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cx + dx
      const ny = cy + dy
      if (nx < 0 || ny < 0 || nx >= w || ny >= map.h) continue
      const v = field[ny * w + nx]
      if (v >= 0 && (best < 0 || v < best)) {
        best = v
        bx = nx
        by = ny
      }
    }
    gx = bx * TILE + TILE / 2
    gy = by * TILE + TILE / 2 + 2
  }
  const d = Math.hypot(gx - a.x, gy - a.y)
  if (d < 1) return walk(a, 0, 0, dt)
  walk(a, ((gx - a.x) / d) * speed * dt, ((gy - a.y) / d) * speed * dt, dt)
}
const alive = (xs: Actor[]) => xs.filter((a) => !a.dead)
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)
function nearest(from: { x: number; y: number }, xs: Actor[], within = Infinity) {
  let best: Actor | null = null
  let bd = within
  for (const x of xs) {
    if (x.dead || x.hide > 0) continue
    const d = dist(from, x)
    if (d < bd) {
      bd = d
      best = x
    }
  }
  return best
}

// ---------- combat ----------
const ranged = (a: Actor) => a.shoots
// how close an enemy comes to strike: a blow is a circle just in front of it, a shot a long lane
const range = (a: Actor) => (a.boss ? 26 : a.mini ? 22 : ranged(a) ? 72 : 18)
const bestType = (a: Actor, d: Actor) => a.types.reduce((b, t) => (effectiveness(t, d.types) > effectiveness(b, d.types) ? t : b), a.types[0] ?? 'normal')
/** Land a hit; returns the damage (0 when it can't land: a dash, a guard, a faded ghost). */
function hit(from: Actor, to: Actor, mult: number, type: string): number {
  if (to.dead || to.dash > 0 || to.guard > 0 || to.hide > 0) return 0
  const eff = effectiveness(type, to.types)
  // a hunter bites harder at a Pokémon below a third of its health
  if (from.role === 'hunter' && from.side === 'foe' && to.hp < to.maxHp / 3) mult *= 1.5
  const braced = to.brace > 0
  if (braced) mult *= 0.3
  if (from.side === 'you' && to.side === 'foe') to.lastBy = from
  // a support move's lift and guard (v3)
  if (from.buff > 0) mult *= POWER_UP
  if (to.ward > 0) mult *= GUARD_K
  // Castform's sunshine (2026-12-01): fire moves are stronger and water moves weaker, for both sides
  if (sunny()) mult *= SUN_K[type as keyof typeof SUN_K] ?? 1
  const dmg = Math.max(1, Math.round(from.atk * 0.5 * mult * (eff || 0.25) * (0.9 + Math.random() * 0.2)))
  hurt(to, dmg, braced ? '#8a9ab8' : eff > 1 ? '#ffe040' : eff < 1 ? '#c8c8c8' : '#ffffff')
  // a soft knock when your side lands a hit: full for the Pokémon you steer, softer for the rest,
  // a little lower and fuller for a strong move or a super-effective one (2026-11-19, Paul)
  if (from.side === 'you') hitSound(from === party[lead] ? 1 : 0.45, mult >= 1.5 || eff > 1)
  // a brute curls up once it's hit, then rolls out when it uncurls
  if (to.role === 'brute' && to.side === 'foe' && !braced && to.braceCd <= 0 && !to.dead && !to.charge) {
    to.brace = 1.5
    to.braceCd = 6.5
    to.wind = 0
    pops.push({ x: to.x, y: to.y - 30, text: to.types.includes('steel') ? 'Harden' : 'Defense Curl', t: 0, col: '#c8d4ec' })
    dropWarnings(to)
  }
  return dmg
}
function hurt(to: Actor, dmg: number, col = '#ffffff') {
  if (to.dead || to.guard > 0) return
  // a boss can't skip a phase: one hit takes it at most into the next one (D-F3)
  const floor = to.boss ? (to.hp / to.maxHp > 0.66 ? Math.floor(to.maxHp * 0.33) + 1 : to.hp / to.maxHp > 0.33 ? 1 : 0) : 0
  dmg = Math.max(0, Math.min(dmg, to.hp - floor))
  to.hp = Math.max(0, to.hp - dmg)
  to.hurt = 0.22
  to.awake = true
  to.roam = false
  to.sleep = 0
  pops.push({ x: to.x + (Math.random() - 0.5) * 6, y: to.y - 24, text: String(dmg), t: 0, col })
  if (to.hp === 0) faint(to)
}
// ---------- your moves (src/moves.ts) ----------
/** How far past its feet a body still counts for reach: a boss is big. */
const body = (a: Actor) => (a.boss ? 12 : a.mini ? 8 : 4)
/** The nearest foe (not faded) within reach r of a, counting its body, `slack` px more for aiming. */
function inReach(a: Actor, r: number, slack = 0) {
  let best: Actor | null = null
  let bd = Infinity
  for (const f of foes) {
    if (f.dead || f.hide > 0) continue
    const d = dist(a, f)
    if (d <= r + body(f) + slack && d < bd) {
      bd = d
      best = f
    }
  }
  return best
}
/** Where a lane from (x, y) along (ux, uy) stops: at its length, or at the first wall (water lets it pass). */
function laneEnd(x: number, y: number, ux: number, uy: number, len: number) {
  let s = 0
  while (s < len) {
    const n = Math.min(len, s + 4)
    const tile = baked.at(Math.floor((x + ux * n) / TILE), Math.floor((y + uy * n) / TILE))
    if (!walkableTile(tile) && tile !== T.Water) break
    s = n
  }
  return { x: x + ux * s, y: y + uy * s }
}
/** A lane's streak, drawn for a moment over the light (yours and your friends'). */
let beams: { x: number; y: number; x2: number; y2: number; w: number; col: string; t: number }[] = []
const BEAM_LIFE = 0.28
/** Missed for want of reach: the move's button flashes, and a quiet note shows once in a while. */
let missAt = -10
let missSlot = -1
function tooFar(a: Actor, i: number) {
  if (a === party[lead]) {
    missAt = time
    missSlot = i
  }
  if (a.miss > 0) return
  a.miss = 0.8
  pops.push({ x: a.x, y: a.y - 30, text: 'Too far', t: 0, col: '#c8c8c8' })
}
/** The steered lead's hits name how well they landed, at the first one it hit. */
function effPop(a: Actor, to: Actor, type: string) {
  if (!leads().includes(a)) return
  const eff = effectiveness(type, to.types)
  if (eff === 1) return
  pops.push({ x: to.x, y: to.y - 40, text: eff > 1 ? 'Super effective!' : eff === 0 ? 'No effect' : 'Not very effective', t: 0, col: eff > 1 ? '#ffe040' : '#c8c8c8' })
}
/**
 * Use move i of a's four (keys 1 to 4, or a follower's choice): a jab strikes the nearest foe in
 * reach (nothing happens if none is), a lane and a shot go toward the nearest foe in reach or the
 * way it faces, a burst hits everything around it. Returns whether it was used.
 */
function useMove(a: Actor, i: number, pick?: Actor | null, held = false): boolean {
  const m = a.moves[i]
  if (!m || a.dead || a.sleep > 0 || (a.mcd[i] ?? 0) > 0 || a.gcd > 0) return false
  const R = REACH[m.reach]
  const t = pick && !pick.dead ? pick : inReach(a, R, m.shape === 'jab' || m.shape === 'burst' ? 0 : 24)
  if (m.shape === 'jab' && (!t || dist(a, t) > R + body(t) + 2)) {
    // a held key waits quietly until someone is in reach; a fresh press says it was too far
    if (!held) tooFar(a, i)
    return false
  }
  if (m.shape === 'support') return support(a, i, m, held)
  // a fresh press of a lane, shot or burst goes the way it faces; a held one waits for a target
  if (held && !t) return false
  const d = t ? dist(a, t) || 1 : 1
  const [ux, uy] = t ? [(t.x - a.x) / d, (t.y - a.y) / d] : DIRV[a.dir] ?? [0, 1]
  if (t) a.dir = dirFrom(ux, uy)
  a.mcd[i] = m.cd
  a.gcd = GCD
  a.hop = 0.3
  const col = COL[m.type] ?? '#fff'
  // no name over the Pokémon: the move's button already shows what went (it cools down), and fewer
  // words make a calmer fight. Its colour, and how well it landed, show where it hits
  const k = m.power * (a.types.includes(m.type) ? STAB : 1)
  let dealt = 0
  let first: Actor | null = null
  const strike = (f: Actor) => {
    const dmg = hit(a, f, k, m.type)
    if (!dmg) return
    dealt += dmg
    first ??= f
    if (m.status) applyStatus(a, f, m.type, m.status)
  }
  if (m.shape === 'jab') {
    a.lunge = 0.2
    rings.push({ x: t!.x, y: t!.y - 4, r: 0, max: 10, col, t: 0 })
    strike(t!)
  } else if (m.shape === 'burst') {
    rings.push({ x: a.x, y: a.y - 4, r: 0, max: R, col, t: 0 })
    for (const f of foes) {
      if (f.dead || !inOval(f, a.x, a.y, R + body(f))) continue
      if (f.hide > 0) f.hide = 0 // a burst reaches into a faded ghost and pulls it back into view
      strike(f)
    }
  } else if (m.shape === 'lane') {
    a.lunge = 0.2
    const end = laneEnd(a.x, a.y, ux, uy, R)
    beams.push({ x: a.x, y: a.y, x2: end.x, y2: end.y, w: LANE_W, col, t: 0 })
    for (const f of foes) if (!f.dead && f.hide <= 0 && distToSeg(f, a, end) <= LANE_W + body(f)) strike(f)
  } else shots.push({ x: a.x, y: a.y - 9, vx: ux * SHOT_SPEED, vy: uy * SHOT_SPEED, side: 'you', from: a, mult: k, type: m.type, life: R / SHOT_SPEED, status: m.status, drain: m.drain, splash: m.splash })
  if (first) effPop(a, first, m.type)
  if (m.drain && dealt && !a.dead) a.hp = Math.min(a.maxHp, a.hp + Math.round(dealt * m.drain))
  return true
}
/**
 * A follower's next move against `foe`: the one that hits hardest for its type matchup (a
 * super-effective move first, never one with no effect), a burst only when two or more are near,
 * and a move still cooling counts for less. `want` is the distance to keep for it.
 */
function followPlan(p: Actor, foe: Actor): { i: number; want: number } {
  let best = 0
  let score = -1
  p.moves.forEach((m, i) => {
    const eff = effectiveness(m.type, foe.types)
    if (eff === 0 || m.shape === 'support') return
    let s = m.power * eff * (p.types.includes(m.type) ? STAB : 1)
    if (m.shape === 'burst') {
      const n = foes.filter((f) => !f.dead && f.awake && f.hide <= 0 && inOval(f, p.x, p.y, REACH[m.reach] + 24)).length
      s *= n >= 2 ? 0.8 * n : 0.4
    }
    s /= 1 + p.mcd[i]
    if (s > score) {
      score = s
      best = i
    }
  })
  const m = p.moves[best]
  const R = m ? REACH[m.reach] : REACH.close
  return { i: best, want: !m || m.shape === 'support' ? 30 : m.shape === 'burst' ? R * 0.6 : m.reach === 'close' ? R - 2 : R * 0.75 }
}
/** Your side within TEAM_REACH of a: whoever a support move for the team reaches. */
const teamOf = (a: Actor) => party.filter((p) => !p.dead && dist(p, a) <= TEAM_REACH)
/**
 * Is a support move worth using now? A heal once it is hurt (or a teammate is, for a team heal),
 * a lift or a guard once a fight is on and it isn't up already, a field when two or more foes
 * stand in it (or one big one, or one winding up). Followers use them at these moments, and a
 * held key waits for them.
 */
function supportWanted(a: Actor, m: Move): boolean {
  const near = foes.filter((f) => !f.dead && f.awake && f.hide <= 0 && dist(f, a) < 120)
  if (m.effect === 'heal') return a.hp < a.maxHp * 0.55
  if (m.effect === 'team-heal') return teamOf(a).some((p) => p.hp < p.maxHp * 0.55)
  if (m.effect === 'power') return near.length > 0 && a.buff <= 0
  if (m.effect === 'guard') return near.length > 0 && a.ward <= 0
  const R = REACH[m.reach]
  const caught = near.filter((f) => inOval(f, a.x, a.y, R + body(f)) && !(m.field === 'sleep' && (f.boss || f.mini)) && f.sleep <= 0)
  return caught.length >= 2 || caught.some((f) => f.wind > 0 || f.boss || f.mini)
}
/** Use a support move (see Effect in src/moves.ts). */
function support(a: Actor, i: number, m: Move, held: boolean): boolean {
  if (held && !supportWanted(a, m)) return false
  a.mcd[i] = m.cd
  a.gcd = GCD
  a.hop = 0.3
  const col = COL[m.type] ?? '#fff'
  // a support move always says its name: it changes the fight for everyone
  pops.push({ x: a.x, y: a.y - 30, text: m.name, t: 0, col })
  if (m.effect === 'heal' || m.effect === 'team-heal') {
    for (const p of m.effect === 'heal' ? [a] : teamOf(a)) {
      const got = Math.max(0, Math.min(p.maxHp - p.hp, Math.round(p.maxHp * (m.effect === 'heal' ? HEAL_SELF : HEAL_TEAM))))
      p.hp += got
      if (got > 0) pops.push({ x: p.x, y: p.y - 22, text: `+${got}`, t: 0, col: '#a8f0a8' })
    }
    rings.push({ x: a.x, y: a.y - 4, r: 0, max: m.effect === 'heal' ? 18 : 40, col: '#a8f0a8', t: 0 })
  } else if (m.effect === 'power' || m.effect === 'guard') {
    for (const p of teamOf(a)) {
      if (m.effect === 'power') p.buff = BUFF_SEC
      else p.ward = BUFF_SEC
    }
    rings.push({ x: a.x, y: a.y - 4, r: 0, max: 40, col: m.effect === 'power' ? '#ff9a50' : '#80c8ff', t: 0 })
  } else {
    const R = REACH[m.reach]
    rings.push({ x: a.x, y: a.y - 4, r: 0, max: R, col, t: 0 })
    for (const f of foes) {
      if (f.dead || !inOval(f, a.x, a.y, R + body(f))) continue
      if (f.hide > 0) f.hide = 0
      applyStatus(a, f, m.type, 1, m.field)
    }
  }
  if (isMine(a)) hudKey = ''
  return true
}

// ---------- warned enemy attacks ----------
const rings: { x: number; y: number; r: number; max: number; col: string; t: number }[] = []
function warn(w: Omit<Warning, 't'>) {
  warnings.push({ ...w, t: 0 })
  hint('warn', 'Red marks an attack about to land. Step out of it, or dash with Space.')
}
/** Its red outlines go when it is staggered, frozen, put to sleep, curls up or faints. */
function dropWarnings(a: Actor) {
  if (warnings.some((w) => w.from === a)) warnings = warnings.filter((w) => w.from !== a)
}
/** Is p inside a drawn warning ellipse (the same shape render() draws: r wide, 0.6 r tall)? */
const inOval = (p: { x: number; y: number }, x: number, y: number, r: number) => ((p.x - x) / r) ** 2 + ((p.y - y) / (r * 0.6)) ** 2 < 1
/** Is someone standing in this warning (its drawn shape, with 2 px for the body)? */
function inWarning(w: Warning, p: { x: number; y: number }) {
  if (w.kind === 'lane') return distToSeg(p, w, { x: w.x2!, y: w.y2! }) < w.r + 2
  if (w.kind === 'ring') return inOval(p, w.x, w.y, w.r + 2) && !inOval(p, w.x, w.y, Math.max(1, (w.r0 ?? 0) - 2))
  return inOval(p, w.x, w.y, w.r + 2)
}
/** May f wind up on t now? At most TOKENS enemies wind up at once near the one they are after. */
function mayStrike(f: Actor, t: Actor) {
  if (f.boss || f.mini) return true
  let n = 0
  for (const o of foes) if (o !== f && !o.dead && (o.wind > 0 || o.still > 0 || o.charge) && dist(o, t) < TOKEN_NEAR) n++
  return n < TOKENS
}
/** A warned close blow: a circle between it and its target, landing on whoever is still inside. */
function foeBlow(f: Actor, t: Actor, r: number, sec: number, mult: number, label = '') {
  const d = dist(f, t) || 1
  const ahead = Math.min(d, r * 0.6)
  const x = f.x + ((t.x - f.x) / d) * ahead
  const y = f.y + ((t.y - f.y) / d) * ahead
  const type = bestType(f, t)
  windUp(f, t, sec, mult, label)
  if (f.boss || f.mini) f.still = sec
  warn({ kind: 'circle', x, y, r, at: sec, col: COL[type] ?? '#fff', from: f, land: () => {
    f.hop = 0.3
    f.lunge = 0.2
    if (label) pops.push({ x: f.x, y: f.y - 30, text: label, t: 0, col: COL[type] ?? '#fff' })
    rings.push({ x, y: y - 4, r: 0, max: r, col: COL[type] ?? '#fff', t: 0 })
    for (const p of party) if (!p.dead && inOval(p, x, y, r + 2)) hit(f, p, mult, type)
  } })
}
/** A warned shot: a lane toward its target out to its reach (or a wall). The shot streaks down it and hurts only inside. */
function foeShot(f: Actor, t: Actor, len: number, w: number, sec: number, mult: number, label = '') {
  const d = dist(f, t) || 1
  const ux = (t.x - f.x) / d
  const uy = (t.y - f.y) / d
  const x0 = f.x
  const y0 = f.y
  const end = laneEnd(x0, y0, ux, uy, len)
  const type = bestType(f, t)
  windUp(f, t, sec, mult, label)
  warn({ kind: 'lane', x: x0, y: y0, x2: end.x, y2: end.y, r: w, at: sec, col: COL[type] ?? '#fff', from: f, land: () => {
    f.hop = 0.3
    if (label) pops.push({ x: f.x, y: f.y - 30, text: label, t: 0, col: COL[type] ?? '#fff' })
    const n = Math.hypot(end.x - x0, end.y - y0)
    shots.push({ x: x0, y: y0 - 9, vx: ux * 420, vy: uy * 420, side: 'foe', from: f, mult: 0, type, life: n / 420, fx: true })
    for (const p of party) if (!p.dead && distToSeg(p, { x: x0, y: y0 }, end) < w + 2) hit(f, p, mult, type)
  } })
}
/** A warned burst around it (a caster cornered up close). */
function foeBurst(f: Actor, r: number, sec: number, mult: number, label: string) {
  const x = f.x
  const y = f.y
  const type = f.types[0] ?? 'normal'
  f.wind = sec
  f.windMult = mult
  warn({ kind: 'circle', x, y, r, at: sec, col: COL[type] ?? '#fff', from: f, land: () => {
    pops.push({ x, y: y - 30, text: label, t: 0, col: COL[type] ?? '#fff' })
    rings.push({ x, y: y - 4, r: 0, max: r, col: COL[type] ?? '#fff', t: 0 })
    for (const p of party) if (!p.dead && inOval(p, x, y, r + 2)) hit(f, p, mult, bestType(f, p))
  } })
}
// ---------- EXP from fights (Paul, 2026-12-01) ----------
/**
 * "Pokémon gaining EXP from defeating Pokémon in the dungeon is good, and if they level up they
 * should reach full health (wait for end of dungeon and back to island for evolution)." Each foe
 * beaten gives EXP to your side: the Pokémon that landed the last hit gets all of foeExp, every
 * other standing Pokémon on your side half (rounded up). An ordinary foe gives a tenth of its
 * level (at least 1), a miniboss a third, a boss its whole level. Pier Hollow cleared at about
 * Lv22 comes to roughly 40 EXP a Pokémon, about one level or twenty focused minutes, so focus
 * stays the main way to grow. The deep floors and test plays give none. A level-up raises the
 * Pokémon's level and stats here and refills its health; it never evolves down here (the island
 * does that later, through its usual evolutionDue path). Each player's Pokémon gain on their own
 * save: the host sends a guest's share as an `exp` event.
 */
const foeExp = (f: Actor) => (f.boss ? f.level : f.mini ? Math.round(f.level / 3) : Math.max(1, Math.round(f.level / 10)))
function award(f: Actor) {
  if (test || mode === 'guest' || !run || run.floor > FLOORS) return
  const n = foeExp(f)
  const last = f.lastBy && party.includes(f.lastBy) ? f.lastBy : null
  for (const p of party) if (!p.dead) gainExp(p, p === last ? n : Math.ceil(n / 2))
}
/** Add n EXP to one of your side: to this save for your own, by an event for a friend's. */
function gainExp(a: Actor, n: number) {
  if (a.owner) {
    // a friend's Pokémon: their save gets it; we track its level here so its stats rise with it
    net?.sendEvent({ kind: 'exp', id: a.id, n }, a.owner)
    a.expNow = (a.expNow ?? 0) + n
    let L = a.level
    while (L < 100 && a.expNow >= expToNext(L)) {
      a.expNow -= expToNext(L)
      L++
    }
    if (L > a.level) levelUp(a, L)
    return
  }
  if (!a.monId) return // a friend who left: nobody's save to write
  const mon = latest().mons.find((m) => m.id === a.monId)
  if (!mon) return
  const L = expInto(mon, n)
  game.persist()
  if (L > a.level) levelUp(a, L)
}
/** The same rule as the island's own (Game.addExp): EXP fills levels by expToNext. Never evolves. Returns the new level. */
function expInto(mon: Mon, n: number) {
  const was = mon.level
  mon.exp += n
  while (mon.level < 100 && mon.exp >= expToNext(mon.level)) {
    mon.exp -= expToNext(mon.level)
    mon.level++
  }
  if (mon.level > was) game.note('level', `${game.name(mon)} reached level ${mon.level} in ${hand?.name ?? 'a dungeon'}.`, { dex: mon.dex, n: 1, key: `lv:${mon.id}` })
  return mon.level
}
/** A level-up mid-run: new level and stats, full health, a small pop and a calm sound. Its four moves stay as chosen. */
function levelUp(a: Actor, L: number) {
  const st = statsFor(L, false)
  a.level = L
  a.maxHp = Math.round(st.hp * PARTY_HP)
  a.hp = a.maxHp
  a.atk = st.atk
  pops.push({ x: a.x, y: a.y - 36, text: 'Lv up', t: 0, col: '#f8d060' })
  rings.push({ x: a.x, y: a.y - 4, r: 0, max: 18, col: '#f8d060', t: 0 })
  if (isMine(a)) sfx('confirm', 0.6)
  hudKey = ''
}
// sim-time timers (the Perish Song's beats)
let timers: { at: number; fn: () => void }[] = []
const later = (sec: number, fn: () => void) => timers.push({ at: time + sec, fn })
function faint(a: Actor) {
  a.dead = true
  if (a.side === 'foe') {
    dropWarnings(a) // a fainted enemy's wind-up never lands
    award(a)
    // it stays beaten if you walk back up to this floor later (2026-12-04)
    if (a.eid && !(run.beaten ??= []).includes(a.eid)) run.beaten.push(a.eid)
  }
  if (a.side === 'you') {
    // a Reviver Seed brings them straight back
    if (run.items.seed > 0) {
      run.items.seed--
      a.dead = false
      a.hp = Math.round(a.maxHp * 0.5)
      pops.push({ x: a.x, y: a.y - 30, text: 'Reviver Seed!', t: 0, col: '#a8f0a8' })
      return
    }
    pops.push({ x: a.x, y: a.y - 30, text: `${a.name} fainted!`, t: 0, col: '#ff8070' })
    if (party.every((p) => p.dead)) return end(false)
    // you only ever steer your own; with none left, the camera follows a friend
    if (party[lead] === a) {
      const next = party.findIndex((p) => !p.dead && isMine(p))
      if (next >= 0) lead = next
      else if (mode === 'host') toast('Both of yours are down. You are watching your friend until the stairs or a Reviver Seed wakes them.', false, 5200)
    }
  } else if (a.leader) {
    // a pack's leader leaves a chest where it fell (v3), like a miniboss's but smaller
    toast(`${a.name} was defeated! It left a chest.`)
    const key = `${run.floor}:pack`
    things.push({ kind: 'chest', x: a.x, y: a.y + 4, open: !!run.opened?.includes(key), key })
  } else if (!a.boss && !a.mini && Math.random() < 0.12) {
    // a fainted enemy sometimes leaves a run item behind (D-F1)
    const got = rollItem()
    run.items[got]++
    pops.push({ x: a.x, y: a.y - 30, text: ITEM_SHORT[got], t: 0, col: '#a8f0a8' })
    hudKey = ''
    saveRun()
  } else if (a.boss || a.mini) {
    if (a.boss) bossDown = true
    toast(a.boss ? `${a.name} was defeated! The way out is open.` : `${a.name} was defeated! The stairs are open.`)
    const key = `${run.floor}:big`
    things.push({ kind: 'chest', x: a.x, y: a.y + 4, open: !!run.opened?.includes(key), big: true, key })
  }
}

// ---------- bosses and minibosses ----------
// review 2 D2: every warned attack lands exactly where it was drawn, and a boss stands still
// while it winds up (Actor.still, captured coordinates), so stepping out of a warning always works.
// D-F3: each new phase opens with a guarded beat (Actor.guard), a shake and its signature
// move: the first move of the phase's list below. The lists cycle after that.
type BossMove = 'burst' | 'slam' | 'rocks' | 'ring' | 'icelane' | 'perish' | 'flame' | 'speed' | 'pools' | 'quake' | 'sheercold' | 'inferno'
  | 'darkring' | 'shadowrain' | 'phantom' | 'bolts' | 'flash' | 'thunder' | 'hydro' | 'twister' | 'draco'
type BossId = 'snorlax' | 'lapras' | 'arcanine' | 'spiritomb' | 'magnezone' | 'kingdra'
const KITS: Record<BossId, BossMove[][]> = {
  snorlax: [['burst'], ['slam'], ['rocks', 'rocks', 'burst']],
  lapras: [['ring'], ['icelane', 'ring'], ['perish', 'icelane', 'ring']],
  arcanine: [['flame'], ['speed', 'flame'], ['pools', 'speed', 'flame']],
  // Spiritomb: rings of dark energy and Shadow Balls falling where you stand
  spiritomb: [['burst'], ['darkring', 'burst'], ['shadowrain', 'darkring', 'burst']],
  // Magnezone: Discharge round itself, lightning where you stand, a Flash Cannon down a lane
  magnezone: [['burst'], ['bolts', 'burst'], ['flash', 'bolts', 'burst']],
  // Kingdra: Water Pulse rings, a Hydro Pump lane and Twisters where you stand
  kingdra: [['ring'], ['hydro', 'ring'], ['twister', 'hydro', 'ring']],
}
const bossId = (f: Actor): BossId =>
  f.dex === LAPRAS ? 'lapras' : f.dex === ARCANINE ? 'arcanine' : f.dex === SPIRITOMB ? 'spiritomb' : f.dex === MAGNEZONE ? 'magnezone' : f.dex === KINGDRA ? 'kingdra' : 'snorlax'
const kitOf = (f: Actor) => KITS[bossId(f)]
/**
 * Each boss's desperation move (Paul, 2026-12-07: "arcanine at 30% health can start doing a strong
 * fire attack that attacks an entire horizontal row with a lot of damage ... to make it feel like
 * a boss fight"). At ULT_AT of its health it stops, says what is coming and uses it at once; after
 * that it comes back as one move in four. Each covers whole rows or columns of the room, so the
 * warning is longer than the rest and the way out is to step to a row it doesn't mark.
 */
const ULT_AT = 0.3
const ULT: Record<BossId, { mv: BossMove; name: string; line: string }> = {
  snorlax: { mv: 'quake', name: 'Earthquake', line: 'The ground shakes in rows. Stand between them.' },
  lapras: { mv: 'sheercold', name: 'Sheer Cold', line: 'Ice will sweep its row and column. Step out of both.' },
  arcanine: { mv: 'inferno', name: 'Inferno', line: 'Fire will fill whole rows. Get out of the marked ones.' },
  spiritomb: { mv: 'phantom', name: 'Phantom Force', line: 'The lights will go out. Only the warnings will show, so keep moving.' },
  magnezone: { mv: 'thunder', name: 'Thunder', line: 'Lightning will strike two whole columns. Step out of both.' },
  kingdra: { mv: 'draco', name: 'Draco Meteor', line: 'Meteors will cross the room in an X. Stand between the lines.' },
}
const ultOf = (f: Actor) => ULT[bossId(f)]
const ULT_WARN = 1.5
/** A boss's phase, checked every frame it is awake: at two thirds and one third. */
function bossPhase(f: Actor) {
  const hpk = f.hp / f.maxHp
  const phase = hpk > 0.66 ? 1 : hpk > 0.33 ? 2 : 3
  if (phase <= f.phase) return
  f.phase = phase
  f.guard = 0.8
  f.alt = 0
  f.cd2 = 0 // the signature move comes at once
  f.charge = undefined
  shake = 0.6
  toast(phase === 2 ? `${f.name} is getting serious!` : `${f.name} is furious!`)
  if (phase === 3 && !f.summoned) summon(f, 2)
}
/** At ULT_AT of its health a boss gathers itself for its desperation move, once. */
function bossUlt(f: Actor) {
  if (f.ult || f.hp / f.maxHp > ULT_AT) return
  f.ult = 1
  f.cd2 = Math.min(f.cd2, 0.6)
  f.charge = undefined
  shake = Math.max(shake, 0.5)
  toast(`${f.name} is gathering its strength for ${ultOf(f).name}! ${ultOf(f).line}`)
}
function bossBrain(f: Actor, t: Actor) {
  if (f.cd2 > 0 || f.still > 0 || f.charge) return
  const ult = ultOf(f).mv
  if (f.ult === 1) {
    f.ult = 2
    f.cd2 = bossMove(f, t, ult)
    return
  }
  // after its first use, the desperation move joins the last phase's three: one move in four
  const list = f.ult ? [...kitOf(f)[f.phase - 1], ult] : kitOf(f)[f.phase - 1]
  const mv = list[f.alt++ % list.length]
  if (mv === ult) f.ult = (f.ult ?? 1) + 1
  f.cd2 = bossMove(f, t, mv)
}
/** A warned band across the whole room through (x, y), wall to wall: a row (ux 1) or a column (uy 1). */
function band(f: Actor, x: number, y: number, ux: number, uy: number, w: number, mult: number, type: string, col: string, after?: (a: { x: number; y: number }, b: { x: number; y: number }) => void) {
  const a = laneEnd(x, y, -ux, -uy, 400)
  const b = laneEnd(x, y, ux, uy, 400)
  warn({ kind: 'lane', x: a.x, y: a.y, x2: b.x, y2: b.y, r: w, at: ULT_WARN, col, from: f, land: () => {
    if (f.dead) return
    beams.push({ x: a.x, y: a.y, x2: b.x, y2: b.y, w: w * 2, col, t: 0 })
    for (const p of party) if (!p.dead && distToSeg(p, a, b) < w + 2) hit(f, p, mult, type)
    after?.(a, b)
  } })
}
/** Start one warned move; returns the cooldown before the next. */
function bossMove(f: Actor, t: Actor, mv: BossMove): number {
  const col = COL[f.types[0]] ?? '#fff'
  const x0 = f.x
  const y0 = f.y
  const d = dist(f, t) || 1
  const ux = (t.x - f.x) / d
  const uy = (t.y - f.y) / d
  if (mv === 'burst') {
    f.still = 0.9
    warn({ kind: 'circle', x: x0, y: y0, r: 48, at: 0.9, col, land: () => warnedBurst(f, 1.2, 48, BURST[f.types[0]] ?? 'Hyper Voice', x0, y0) })
    return 7
  }
  if (mv === 'slam') {
    slam(f, ux, uy, 120, 11, 1.0, 2, 'Body Slam')
    return 6
  }
  if (mv === 'rocks') {
    // rocks fall where the party stands
    for (const p of alive(party)) {
      const x = p.x + (Math.random() - 0.5) * 16
      const y = p.y + (Math.random() - 0.5) * 10
      warn({ kind: 'circle', x, y, r: 15, at: 1.0, col: '#c8a868', land: () => {
        rings.push({ x, y: y - 4, r: 0, max: 15, col: '#c8a868', t: 0 })
        for (const q of party) if (!q.dead && inOval(q, x, y, 15)) hit(f, q, 1.8, 'rock')
        shake = Math.max(shake, 0.15)
      } })
    }
    return 5
  }
  if (mv === 'ring') {
    // a ring of water bursts out around it: right beside it, or well away, is safe
    f.still = 1.0
    warn({ kind: 'ring', x: x0, y: y0, r0: 22, r: 66, at: 1.0, col: '#4aa8ff', land: () => {
      pops.push({ x: x0, y: y0 - 34, text: 'Water Pulse', t: 0, col: '#4aa8ff' })
      rings.push({ x: x0, y: y0 - 4, r: 0, max: 66, col: '#4aa8ff', t: 0 })
      for (const p of party) if (!p.dead && inOval(p, x0, y0, 66) && !inOval(p, x0, y0, 22)) hit(f, p, 1.4, 'water')
    } })
    return 6
  }
  if (mv === 'flame') {
    // Flamethrower down a lane toward the lead
    f.still = 0.9
    const x2 = x0 + ux * 130
    const y2 = y0 + uy * 130
    warn({ kind: 'lane', x: x0, y: y0, x2, y2, r: 10, at: 0.9, col: '#ff8a3a', land: () => {
      pops.push({ x: x0, y: y0 - 34, text: 'Flamethrower', t: 0, col: '#ff8a3a' })
      for (const p of party) if (!p.dead && distToSeg(p, { x: x0, y: y0 }, { x: x2, y: y2 }) < 12) hit(f, p, 1.7, 'fire')
    } })
    return 5
  }
  if (mv === 'speed') {
    // Extreme Speed: a warned line across the room, then it runs the whole of it in a blink
    let len = 24
    while (len < 240 && canStand(x0 + ux * (len + 8), y0 + uy * (len + 8))) len += 8
    slam(f, ux, uy, len, 12, 0.9, 2.2, 'Extreme Speed', 520)
    return 5.5
  }
  if (mv === 'pools') {
    // fire falls where the party stands and burns there for a few seconds
    for (const p of alive(party)) {
      const x = p.x + (Math.random() - 0.5) * 14
      const y = p.y + (Math.random() - 0.5) * 8
      warn({ kind: 'circle', x, y, r: 16, at: 1.0, col: '#ff6a2a', land: () => {
        rings.push({ x, y: y - 4, r: 0, max: 16, col: '#ff8a3a', t: 0 })
        for (const q of party) if (!q.dead && inOval(q, x, y, 16)) hit(f, q, 1.3, 'fire')
        firePools.push({ x, y, r: 16, until: time + 4, tick: 0, from: f })
      } })
    }
    return 6
  }
  if (mv === 'inferno') {
    // a full-width row of fire on the lead's row; from the second time, a second row beside it
    f.still = ULT_WARN
    const rows = [t.y]
    if ((f.ult ?? 0) > 2) rows.push(t.y + (Math.random() < 0.5 ? -1 : 1) * 40)
    for (const y of rows) band(f, t.x, y, 1, 0, 13, 3.2, 'fire', '#ff6a2a', (a, b) => {
      // it leaves the row burning for a moment
      for (let k = 0.1; k < 1; k += 0.2) firePools.push({ x: a.x + (b.x - a.x) * k, y, r: 12, until: time + 2.5, tick: 0.5, from: f })
    })
    later(ULT_WARN, () => !f.dead && (pops.push({ x: x0, y: y0 - 36, text: 'Inferno', t: 0, col: '#ff8a3a' }), (shake = Math.max(shake, 0.5))))
    return 6
  }
  if (mv === 'sheercold') {
    // a full row and a full column crossing at the lead, and the ice stays slick
    f.still = ULT_WARN
    const tx = t.x
    const ty = t.y
    band(f, tx, ty, 1, 0, 12, 2.8, 'ice', '#9ae8ff', (a, b) => freezeLane(a.x, a.y, b.x, b.y, 5))
    band(f, tx, ty, 0, 1, 12, 2.8, 'ice', '#9ae8ff', (a, b) => freezeLane(a.x, a.y, b.x, b.y, 5))
    later(ULT_WARN, () => !f.dead && (pops.push({ x: x0, y: y0 - 36, text: 'Sheer Cold', t: 0, col: '#9ae8ff' }), (shake = Math.max(shake, 0.5))))
    return 6.5
  }
  if (mv === 'quake') {
    // three rows of shockwave with safe ground between them
    f.still = ULT_WARN
    for (const dy of [-44, 0, 44]) band(f, t.x, t.y + dy, 1, 0, 11, 2.8, 'ground', '#c8a868')
    later(ULT_WARN, () => !f.dead && (pops.push({ x: x0, y: y0 - 36, text: 'Earthquake', t: 0, col: '#e0c890' }), (shake = Math.max(shake, 0.7))))
    return 6
  }
  if (mv === 'darkring') {
    // Dark Pulse: a ring of dark energy around it; right beside it, or well away, is safe
    f.still = 1.0
    warn({ kind: 'ring', x: x0, y: y0, r0: 20, r: 70, at: 1.0, col: '#9a70ff', land: () => {
      pops.push({ x: x0, y: y0 - 34, text: 'Dark Pulse', t: 0, col: '#b89aff' })
      rings.push({ x: x0, y: y0 - 4, r: 0, max: 70, col: '#9a70ff', t: 0 })
      for (const p of party) if (!p.dead && inOval(p, x0, y0, 70) && !inOval(p, x0, y0, 20)) hit(f, p, 1.5, 'dark')
    } })
    return 6
  }
  if (mv === 'shadowrain' || mv === 'bolts' || mv === 'twister') {
    // something falls where each of the party stands: Shadow Balls, lightning, or Twisters
    const k = mv === 'shadowrain' ? { col: '#9a70ff', type: 'ghost', label: 'Shadow Ball', r: 16, mult: 1.8 } : mv === 'bolts' ? { col: '#ffe040', type: 'electric', label: 'Thunderbolt', r: 14, mult: 1.9 } : { col: '#7a70ff', type: 'dragon', label: 'Twister', r: 18, mult: 1.6 }
    for (const p of alive(party)) {
      const x = p.x + (Math.random() - 0.5) * 16
      const y = p.y + (Math.random() - 0.5) * 10
      warn({ kind: 'circle', x, y, r: k.r, at: 1.0, col: k.col, land: () => {
        rings.push({ x, y: y - 4, r: 0, max: k.r, col: k.col, t: 0 })
        for (const q of party) if (!q.dead && inOval(q, x, y, k.r)) hit(f, q, k.mult, k.type)
        shake = Math.max(shake, 0.15)
      } })
    }
    pops.push({ x: x0, y: y0 - 34, text: k.label, t: 0, col: k.col })
    return 5
  }
  if (mv === 'flash' || mv === 'hydro') {
    // Flash Cannon or Hydro Pump straight down a lane toward the lead, as far as the first wall
    f.still = 0.9
    const k = mv === 'flash' ? { col: '#c0c8d8', type: 'steel', label: 'Flash Cannon' } : { col: '#4aa8ff', type: 'water', label: 'Hydro Pump' }
    const e = laneEnd(x0, y0, ux, uy, 170)
    warn({ kind: 'lane', x: x0, y: y0, x2: e.x, y2: e.y, r: 11, at: 0.9, col: k.col, from: f, land: () => {
      if (f.dead) return
      pops.push({ x: x0, y: y0 - 34, text: k.label, t: 0, col: k.col })
      beams.push({ x: x0, y: y0, x2: e.x, y2: e.y, w: 20, col: k.col, t: 0 })
      for (const p of party) if (!p.dead && distToSeg(p, { x: x0, y: y0 }, e) < 13) hit(f, p, 1.7, k.type)
    } })
    return 5
  }
  if (mv === 'thunder') {
    // two whole columns of lightning, one on the lead and one beside it; from the second time, three
    f.still = ULT_WARN
    const side = Math.random() < 0.5 ? -1 : 1
    const cols = [t.x, t.x + side * 44]
    if ((f.ult ?? 0) > 2) cols.push(t.x - side * 44)
    for (const x of cols) band(f, x, t.y, 0, 1, 12, 3.0, 'electric', '#ffe040')
    later(ULT_WARN, () => !f.dead && (pops.push({ x: x0, y: y0 - 36, text: 'Thunder', t: 0, col: '#fff080' }), (shake = Math.max(shake, 0.6))))
    return 6
  }
  if (mv === 'draco') {
    // two diagonal lines crossing at the lead; the ground between the arms of the X is safe
    f.still = ULT_WARN
    const r2 = Math.SQRT1_2
    band(f, t.x, t.y, r2, r2, 12, 3.0, 'dragon', '#7a70ff')
    band(f, t.x, t.y, r2, -r2, 12, 3.0, 'dragon', '#7a70ff')
    later(ULT_WARN, () => !f.dead && (pops.push({ x: x0, y: y0 - 36, text: 'Draco Meteor', t: 0, col: '#b0a8ff' }), (shake = Math.max(shake, 0.6))))
    return 6
  }
  if (mv === 'phantom') {
    // the lights go out and it vanishes; three volleys of Shadow Balls fall where the party stands,
    // and only their warnings show in the dark
    f.still = 0.6
    blackout = Math.max(blackout, 5)
    for (let k = 0; k < 3; k++)
      later(0.6 + k * 1.3, () => {
        if (f.dead) return
        for (const p of alive(party)) {
          const x = p.x + (Math.random() - 0.5) * 12
          const y = p.y + (Math.random() - 0.5) * 8
          warn({ kind: 'circle', x, y, r: 17, at: 1.0, col: '#b89aff', land: () => {
            rings.push({ x, y: y - 4, r: 0, max: 17, col: '#9a70ff', t: 0 })
            for (const q of party) if (!q.dead && inOval(q, x, y, 17)) hit(f, q, 2.4, 'ghost')
          } })
        }
      })
    later(0.6, () => !f.dead && pops.push({ x: x0, y: y0 - 36, text: 'Phantom Force', t: 0, col: '#b89aff' }))
    return 6.5
  }
  if (mv === 'icelane') {
    // Ice Beam down a lane; the lane stays slick for a few seconds
    f.still = 1.0
    const x2 = x0 + ux * 140
    const y2 = y0 + uy * 140
    warn({ kind: 'lane', x: x0, y: y0, x2, y2, r: 11, at: 1.0, col: '#9ae8ff', land: () => {
      pops.push({ x: x0, y: y0 - 34, text: 'Ice Beam', t: 0, col: '#9ae8ff' })
      for (const p of party) if (!p.dead && distToSeg(p, { x: x0, y: y0 }, { x: x2, y: y2 }) < 13) hit(f, p, 1.6, 'ice')
      freezeLane(x0, y0, x2, y2, 5)
    } })
    return 5.5
  }
  // Perish Song: three warned beats, then everyone outside the safe ring is badly hurt
  f.still = 3.2
  const safe = safeSpot(f)
  toast(`${f.name} sings Perish Song. Stand in the ring.`)
  for (const [k, n] of [[0, '3'], [1, '2'], [2, '1']] as [number, string][]) later(k, () => !f.dead && pops.push({ x: f.x, y: f.y - 36, text: n, t: 0, col: '#d8c8ff' }))
  warn({ kind: 'safe', x: safe.x, y: safe.y, r: 20, at: 3.0, col: '#a8f0a8', land: () => {
    if (f.dead) return
    pops.push({ x: f.x, y: f.y - 36, text: 'Perish Song', t: 0, col: '#d8c8ff' })
    for (const p of party) if (!p.dead && !inOval(p, safe.x, safe.y, 20)) hurt(p, Math.round(p.maxHp * 0.45), '#d8c8ff')
    shake = Math.max(shake, 0.3)
  } })
  return 4.5
}
/** A warned burst at the captured spot, hitting exactly the drawn ellipse. */
function warnedBurst(f: Actor, mult: number, r: number, label: string, x: number, y: number) {
  const type = f.types[0] ?? 'normal'
  pops.push({ x, y: y - 30, text: label, t: 0, col: COL[type] ?? '#fff' })
  rings.push({ x, y: y - 4, r: 0, max: r, col: COL[type] ?? '#fff', t: 0 })
  for (const p of party) if (!p.dead && inOval(p, x, y, r)) hit(f, p, mult, bestType(f, p))
}
/** A charge down a warned lane: the whole lane is hit, then it runs down it. */
function slam(f: Actor, ux: number, uy: number, len: number, w: number, at: number, mult: number, label: string, speed = 260) {
  f.still = at
  const x0 = f.x
  const y0 = f.y
  // the lane stops at the first wall, as the charge does (v3: the outline is only where it can land)
  const { x: x2, y: y2 } = laneEnd(x0, y0, ux, uy, len)
  len = Math.hypot(x2 - x0, y2 - y0)
  warn({
    kind: 'lane', x: x0, y: y0, x2, y2, r: w, at, col: COL[f.types[0]] ?? '#fff', from: f,
    land: () => {
      if (f.dead) return
      pops.push({ x: x0, y: y0 - 34, text: label, t: 0, col: '#f0f0f0' })
      for (const p of party) if (!p.dead && distToSeg(p, { x: x0, y: y0 }, { x: x2, y: y2 }) < w + 2) hit(f, p, mult, f.types[0] ?? 'normal')
      f.charge = { dx: ux, dy: uy, left: len, speed }
      shake = Math.max(shake, 0.3)
    },
  })
}
// Arcanine's fire pools: they burn for a few seconds; standing in one hurts twice a second
/** Spiritomb's Phantom Force: seconds left with the lights out (only the warnings show). */
let blackout = 0
let firePools: { x: number; y: number; r: number; until: number; tick: number; from: Actor }[] = []
function updatePools(dt: number) {
  for (const fp of firePools) {
    fp.tick -= dt
    if (fp.tick > 0) continue
    fp.tick = 0.5
    for (const p of party) if (!p.dead && p.dash <= 0 && inOval(p, fp.x, fp.y, fp.r)) hurt(p, Math.max(1, Math.round(p.maxHp * 0.05)), '#ffb070')
  }
  firePools = firePools.filter((fp) => fp.until > time)
}
/** Where a follower standing in a warning should step to (null when it stands clear). */
function escapeFrom(p: Actor): { x: number; y: number } | null {
  for (const fp of firePools)
    if (inOval(p, fp.x, fp.y, fp.r + 3)) {
      const d = Math.hypot(p.x - fp.x, (p.y - fp.y) / 0.6) || 1
      return { x: fp.x + ((p.x - fp.x) / d) * (fp.r + 12), y: fp.y + ((p.y - fp.y) / 0.6 / d) * (fp.r + 12) * 0.6 }
    }
  for (const w of warnings) {
    // a follower needs a moment to notice a new outline, so it doesn't dodge perfectly
    if (w.kind === 'safe' || w.t < FOLLOW_NOTICE) continue
    if (w.kind === 'lane') {
      const ax = w.x2! - w.x
      const ay = w.y2! - w.y
      const k = Math.max(0, Math.min(1, ((p.x - w.x) * ax + (p.y - w.y) * ay) / (ax * ax + ay * ay || 1)))
      const cx = w.x + ax * k
      const cy = w.y + ay * k
      if (Math.hypot(p.x - cx, p.y - cy) > w.r + 4) continue
      const len = Math.hypot(ax, ay) || 1
      let nx = -ay / len
      let ny = ax / len
      if ((p.x - cx) * nx + (p.y - cy) * ny < 0) (nx = -nx), (ny = -ny)
      return { x: cx + nx * (w.r + 12), y: cy + ny * (w.r + 12) }
    }
    if (!inOval(p, w.x, w.y, w.r + 4)) continue
    if (w.kind === 'ring' && inOval(p, w.x, w.y, Math.max(1, (w.r0 ?? 0) - 4))) continue // inside a ring's calm middle
    const d = Math.hypot(p.x - w.x, (p.y - w.y) / 0.6) || 1
    const ux = (p.x - w.x) / d
    const uy = (p.y - w.y) / 0.6 / d
    return { x: w.x + ux * (w.r + 12), y: w.y + uy * (w.r + 12) * 0.6 }
  }
  return null
}
/** Open ground 56 to 90 px from the boss for the Perish Song's safe ring. */
function safeSpot(f: Actor) {
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2
    const r = 56 + Math.random() * 34
    const x = f.x + Math.cos(a) * r
    const y = f.y + Math.sin(a) * r * 0.7
    if (canStand(x, y) && canStand(x - 10, y) && canStand(x + 10, y)) return { x, y }
  }
  return openNear(f.x, f.y + 60)
}
/** Leave slick ice on the open tiles along a lane for some seconds. */
function freezeLane(x0: number, y0: number, x2: number, y2: number, sec: number) {
  for (let s = 0; s <= 1; s += 0.04) {
    const x = x0 + (x2 - x0) * s
    const y = y0 + (y2 - y0) * s
    for (const [dx, dy] of [[0, 0], [8, 0], [-8, 0], [0, 6], [0, -6]]) {
      const tx = Math.floor((x + dx) / TILE)
      const ty = Math.floor((y + dy) / TILE)
      if (!walkableTile(baked.at(tx, ty))) continue
      const k = ty * map.w + tx
      const was = slick.get(k) ?? -1
      if (was !== Infinity) slick.set(k, Math.max(was, time + sec))
    }
  }
}
function miniBrain(f: Actor, t: Actor) {
  if (!f.summoned && f.hp / f.maxHp < 0.5) {
    summon(f, 2)
    toast(`${f.name} called for help!`)
  }
  if (f.cd2 > 0 || f.still > 0 || f.charge) return
  f.cd2 = 5
  // two warned moves in turn: a burst around it, then a charge down a lane
  if (f.alt++ % 2 === 0) {
    f.still = 0.8
    const x0 = f.x
    const y0 = f.y
    warn({ kind: 'circle', x: x0, y: y0, r: 40, at: 0.8, col: COL[f.types[0]] ?? '#fff', land: () => warnedBurst(f, 0.9, 40, STRONG[f.types[0]] ?? 'Body Slam', x0, y0) })
  } else {
    const d = dist(f, t) || 1
    slam(f, (t.x - f.x) / d, (t.y - f.y) / d, 90, 10, 0.8, 1.4, 'Take Down')
  }
}
/**
 * Start winding up a blow or a shot: it stands still and shows the tell on its sprite while its
 * red outline (foeBlow, foeShot) fills. The outline does the landing.
 */
function windUp(f: Actor, t: Actor, sec: number, mult: number, label?: string) {
  f.wind = sec
  f.windOn = t
  f.windMult = mult
  f.windLabel = label
  f.dir = dirFrom(t.x - f.x, t.y - f.y)
}
/** Each role's wait after it attacks, in seconds (v3: they wait it out instead of swarming). */
const ROLE_CD: Record<Role, number> = { fighter: 2.1, caster: 2.5, flier: 2.4, brute: 2.7, phantom: 2.7, hunter: 2.3 }
/** How long a plain blow or shot is warned before it lands. */
const WIND = 0.5
/** Circle a target at radius r, in this actor's own direction. */
function orbit(f: Actor, t: Actor, r: number, speed: number, dt: number, near: boolean) {
  const s = f.id % 2 ? 1 : -1
  const a = Math.atan2((f.y - t.y) / 0.7, f.x - t.x) + 0.55 * s
  f.moving = true
  seek(f, t.x + Math.cos(a) * r, t.y + Math.sin(a) * r * 0.7, speed, dt, near && dist(f, t) > 90)
}
/** An ordinary enemy's turn, by its role (see Role). */
function roleBrain(f: Actor, t: Actor, dt: number, near: boolean) {
  // a hunter goes for the weakest Pokémon near it
  if (f.role === 'hunter') {
    const weak = party.filter((p) => !p.dead && dist(f, p) < 130).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
    if (weak) t = weak
  }
  const d = dist(f, t)
  const ux = (t.x - f.x) / (d || 1)
  const uy = (t.y - f.y) / (d || 1)
  const stand = () => {
    f.moving = false
    walk(f, 0, 0, dt)
  }
  const clear = () => clearLine(f, t.x, t.y)
  // an attack token: at most TOKENS enemies wind up at once near its target (v3, calmer fights)
  const free = mayStrike(f, t)
  // curled up: it holds still, then rolls out down a warned lane
  if (f.brace > 0) {
    f.brace -= dt
    stand()
    if (f.brace <= 0 && d < 120 && free && clear()) slam(f, ux, uy, Math.min(110, d + 30), 9, 0.65, 1.5, 'Rollout', 210)
    return
  }
  // faded out: it drifts round behind its target, then comes back winding up a Lick
  if (f.hide > 0) {
    f.hide -= dt
    const [bx, by] = DIRV[t.dir] ?? [0, 1]
    f.moving = true
    seek(f, t.x - bx * 16, t.y - by * 12, 72, dt, false)
    if (f.hide <= 0 && free) {
      foeBlow(f, t, 15, 0.55, 1.4, 'Lick')
      f.cd = Math.max(f.cd, ROLE_CD.phantom)
    }
    return
  }
  // winding up: it stands still while its red outline fills; the outline does the landing
  if (f.wind > 0) {
    f.wind -= dt
    return stand()
  }
  if (f.still > 0) return stand()
  if (f.role === 'flier') {
    // it never trades blows: it circles out of reach and dives down a warned lane
    if (f.trick <= 0 && free && d < 100 && clear()) {
      f.trick = 3 + Math.random()
      slam(f, ux, uy, Math.min(100, d + 20), 7, 0.55, 1.1, 'Wing Attack', 240)
      return
    }
    orbit(f, t, 40, 52, dt, near)
    return
  }
  if (f.role === 'hunter' && f.trick <= 0) {
    // ready to pounce: up close it backs off first, so the pounce always comes down a lane you can see
    if (d < 44) {
      f.moving = true
      seek(f, f.x - ux * 30, f.y - uy * 30, 70, dt, false)
      if (f.trick < -1.5) f.trick = 1 // cornered: it gives up and bites
      return
    }
    if (d < 110 && free && clear()) {
      f.trick = 4 + Math.random()
      slam(f, ux, uy, Math.min(100, d + 18), 8, 0.55, 1.3, 'Feint Attack', 260)
      return
    }
  }
  if (f.role === 'phantom' && f.trick <= 0 && d < 110) {
    f.trick = 4.5 + Math.random() * 1.5
    f.hide = 1.4
    return
  }
  if (f.role === 'caster' && f.trick <= 0 && free && d <= 104 && clear()) {
    // its strong move: a burst when you crowd it, else a long charged shot
    f.trick = 6 + Math.random() * 2
    f.cd = Math.max(f.cd, 1.2)
    if (d < 36) foeBurst(f, 34, 0.65, 1.4, BURST[f.types[0]] ?? 'Hyper Voice')
    else foeShot(f, t, 112, 9, 0.7, 1.7, STRONG[f.types[0]] ?? 'Hyper Beam')
    return
  }
  if (f.role === 'fighter' && f.trick <= 0 && free && d > 24 && d < 56 && clear()) {
    // a fighter's longer reach: it charges a short lane
    f.trick = 5.5 + Math.random() * 2
    f.cd = Math.max(f.cd, 1.2)
    slam(f, ux, uy, 60, 8, 0.55, 1.3, 'Take Down', 220)
    return
  }
  // between attacks it waits at a polite distance, then steps in to strike
  const ready = f.cd <= 0 && free
  const reach = range(f)
  const away = (speed: number) => {
    f.moving = true
    seek(f, f.x - ux * 30, f.y - uy * 30, speed, dt, false)
  }
  if (f.shoots) {
    if (d < 40) away(40) // too close: it backs away to shoot from range
    else if (d > reach - 4) {
      f.moving = true
      seek(f, t.x, t.y, 44, dt, near)
    } else stand()
  } else {
    const want = ready ? reach - 2 : reach + HOLD_BACK
    if (d > want + 4) {
      f.moving = true
      seek(f, t.x, t.y, f.role === 'brute' ? 34 : f.role === 'hunter' ? 50 : 44, dt, near)
    } else if (!ready && d < reach + 6) away(26)
    else stand()
  }
  if (ready && d <= reach && (!f.shoots || clear())) {
    f.cd = ROLE_CD[f.role] + Math.random() * 0.4
    if (f.shoots) foeShot(f, t, 84, 6, WIND, 1)
    else if (f.role === 'brute') foeBlow(f, t, 20, 0.6, 1.2)
    else foeBlow(f, t, 16, WIND, 1)
  }
}
function summon(f: Actor, n: number) {
  f.summoned = true
  const pool = hand.entities.filter((e) => e.kind === 'enemy' && e.dex).map((e) => e.dex!)
  for (let i = 0; i < n && pool.length; i++) {
    const dex = pool[Math.floor(Math.random() * pool.length)]
    const sp = species.get(dex)
    if (!sp) continue
    const a = makeActor('foe', dex, Math.max(1, f.level - 6), sp, game.species(dex)?.types ?? ['normal'], game.name(dex), f.x + (i ? 18 : -18), f.y + 6)
    if (!canStand(a.x, a.y)) {
      a.x = f.x
      a.y = f.y + 8
    }
    a.awake = true
    foes.push(a)
  }
}
const distToSeg = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - (a.x + dx * k), p.y - (a.y + dy * k))
}

// ---------- traps, pots, chests ----------
const SPIKE_CYCLE = 2.2
function updateTraps(dt: number) {
  const ls = leads().filter((l) => !l.dead)
  for (const tr of traps) {
    tr.t += dt
    tr.cd = Math.max(0, tr.cd - dt)
    if (tr.kind === 'spikes') {
      // up for 0.6 s of every cycle; anything standing on it is hurt once per cycle
      const ph = tr.t % SPIKE_CYCLE
      if (ph < dt) tr.hitThisCycle.clear()
      if (ph > SPIKE_CYCLE - 0.6)
        for (const a of [...party, ...foes])
          if (!a.dead && a.dash <= 0 && Math.abs(a.x - tr.x) < 8 && Math.abs(a.y - tr.y) < 7 && !tr.hitThisCycle.has(a.id)) {
            tr.hitThisCycle.add(a.id)
            hurt(a, Math.max(1, Math.round(a.maxHp * 0.1)), '#f0c0c0')
          }
    } else if (tr.kind === 'spores') {
      if (tr.cd > 0) continue
      const near = alive(party).find((a) => Math.hypot(a.x - tr.x, a.y - tr.y) < 10 && a.dash <= 0)
      if (near) {
        tr.cd = 7
        warn({ kind: 'circle', x: tr.x, y: tr.y, r: 18, at: 0.45, col: '#b8e070', land: () => {
          for (const a of party) if (!a.dead && Math.hypot(a.x - tr.x, a.y - tr.y) < 18) {
            a.sleep = 1.6
            pops.push({ x: a.x, y: a.y - 26, text: 'Asleep', t: 0, col: '#b8e070' })
          }
        } })
      }
    } else if (tr.kind === 'alarm' && !tr.used && ls.some((l) => Math.hypot(l.x - tr.x, l.y - tr.y) < 9)) {
      tr.used = true
      const echo = map.modifier === 'echo'
      for (const f of foes)
        if (!f.dead && (echo || dist(f, tr) < 150)) {
          f.awake = true
          f.roam = false
        }
      toast(echo ? 'An alarm! The whole floor woke up.' : 'An alarm! Everything nearby woke up.')
      rings.push({ x: tr.x, y: tr.y, r: 0, max: 60, col: '#ff6060', t: 0 })
    } else if (tr.kind === 'boulders' && tr.cd <= 0) {
      // a plate: a boulder rolls down a warned line across the room, toward whoever stepped on it
      const l = ls.find((l) => Math.hypot(l.x - tr.x, l.y - tr.y) < 9)
      if (!l) continue
      tr.cd = 6
      const ends = boulderLine(tr)
      const [a, b] = Math.hypot(ends[0].x - l.x, ends[0].y - l.y) > Math.hypot(ends[1].x - l.x, ends[1].y - l.y) ? ends : [ends[1], ends[0]]
      warn({ kind: 'lane', x: a.x, y: a.y, x2: b.x, y2: b.y, r: 8, at: 1.1, col: '#c8b088', land: () => {
        const d = Math.hypot(b.x - a.x, b.y - a.y) || 1
        boulders.push({ x: a.x, y: a.y, dx: (b.x - a.x) / d, dy: (b.y - a.y) / d, left: d, hit: new Set(), spin: 0 })
      } })
    }
  }
  // rolling boulders: anyone they pass over is hurt once (a dash goes through)
  for (const bo of boulders) {
    const step = Math.min(bo.left, 200 * dt)
    bo.x += bo.dx * step
    bo.y += bo.dy * step
    bo.left -= step
    bo.spin += step
    for (const a of [...party, ...foes])
      if (!a.dead && a.dash <= 0 && !bo.hit.has(a.id) && Math.hypot(a.x - bo.x, a.y - bo.y) < 10) {
        bo.hit.add(a.id)
        hurt(a, Math.max(1, Math.round(a.maxHp * 0.15)), '#e8d8b8')
      }
  }
  boulders = boulders.filter((b) => b.left > 0)
}
let boulders: { x: number; y: number; dx: number; dy: number; left: number; hit: Set<number>; spin: number }[] = []
/** A boulder plate's line: from wall to wall through it, along its direction (at most 10 tiles a side). */
function boulderLine(tr: Trap) {
  const tx = Math.floor(tr.x / TILE)
  const ty = Math.floor((tr.y - 2) / TILE)
  const [ux, uy] = tr.dir === 'v' ? [0, 1] : [1, 0]
  const reach = (s: number) => {
    let k = 0
    while (k < 10 && walkableTile(baked.at(tx + ux * s * (k + 1), ty + uy * s * (k + 1)))) k++
    return k
  }
  const lo = reach(-1)
  const hi = reach(1)
  const c = (k: number) => ({ x: (tx + ux * k) * TILE + 8, y: (ty + uy * k) * TILE + 10 })
  return [c(-lo), c(hi)]
}

// ---------- special rooms: the monster house's doors, the vault's gate and lever, the shrine ----------
interface Block {
  tiles: number[]
  closed: Set<number> // which of its tiles are shut right now
  kind: 'door' | 'gate'
  t: number // seconds since it last changed (drawn rising or sinking)
}
let blocks: Block[] = []
let lever: { x: number; y: number; on: boolean } | null = null
let shrine: { x: number; y: number; used: boolean; told: boolean } | null = null
let house: { tripped: boolean; done: boolean } | null = null
const blockAt = new Map<number, T>() // the tile under a shut door or gate, to put back
function setShut(b: Block, i: number, shut: boolean) {
  if (shut === b.closed.has(i)) return
  if (shut) {
    blockAt.set(i, baked.tiles[i] as T)
    baked.tiles[i] = T.Wall
    b.closed.add(i)
  } else {
    baked.tiles[i] = blockAt.get(i) ?? T.Floor
    b.closed.delete(i)
  }
  b.t = 0
  fieldAt = -1
}
const special = () => map.special
const insideRoom = (a: { x: number; y: number }, pad = 0) => {
  const sp = special()
  if (!sp) return false
  const tx = a.x / TILE
  const ty = a.y / TILE
  return tx >= sp.x + pad && tx < sp.x + sp.w - pad && ty >= sp.y + pad && ty < sp.y + sp.h - pad
}
/** Build the floor's extras from its map (host and guest alike, so both draw the same). */
function floorExtras(n: number) {
  slick.clear()
  boulders = []
  firePools = []
  blackout = 0
  blocks = []
  blockAt.clear()
  timers = []
  traps = map.entities
    .filter((e) => e.kind === 'trap')
    .map((e) => ({ kind: e.trap ?? 'spikes', x: e.x * TILE + 8, y: e.y * TILE + 10, t: e.phase ?? Math.random() * SPIKE_CYCLE, cd: 0, hitThisCycle: new Set<number>(), used: false, dir: e.dir }))
  // an ice patch is three tiles by two of slick floor
  for (const tr of traps)
    if (tr.kind === 'ice') {
      const tx = Math.floor(tr.x / TILE)
      const ty = Math.floor((tr.y - 2) / TILE)
      for (let y = ty; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) if (baked.at(x, y) === T.Floor) slick.set(y * map.w + x, Infinity)
    }
  const sp = map.special
  const done = (k: string) => !!run.opened?.includes(`${n}:${k}`)
  if (sp?.gate) {
    const b: Block = { tiles: sp.gate, closed: new Set(), kind: 'gate', t: 1 }
    blocks.push(b)
    if (!done('lever')) for (const i of sp.gate) setShut(b, i, true)
    b.t = 1 // shut from the start: drawn whole, not rising
  }
  if (sp?.doors) blocks.push({ tiles: sp.doors, closed: new Set(), kind: 'door', t: 1 })
  const lv = map.entities.find((e) => e.kind === 'lever')
  lever = lv ? { x: lv.x * TILE + 8, y: lv.y * TILE + 10, on: done('lever') } : null
  const sh = map.entities.find((e) => e.kind === 'shrine')
  shrine = sh ? { x: sh.x * TILE + 8, y: sh.y * TILE + 10, used: done('shrine'), told: false } : null
  house = sp?.kind === 'house' ? { tripped: false, done: false } : null
  // a caged Pokémon: the cage is solid, and the key is never carried to another floor
  const pz = map.entities.find((e) => e.kind === 'prison')
  prison = pz ? { x: pz.x * TILE + 8, y: pz.y * TILE + 12, dex: run.prisonDex ?? 0, level: pz.level ?? 10, state: run.freed ? 2 : 0, t: PRISON_OPEN, seen: false, near: false } : null
  if (prison) baked.solid.push({ x: prison.x, y: prison.y - 1, r: 9 })
  hasKey = false
  keyWarned = false
  // v3: the switch that opens sealed stairs, Kecleon's shop (its stall is solid), and the talkers
  const sw = map.entities.find((e) => e.kind === 'switch')
  floorSwitch = sw ? { x: sw.x * TILE + 8, y: sw.y * TILE + 8, on: done('switch') } : null
  shopSeen = false
  const sh2 = map.entities.find((e) => e.kind === 'shop')
  shop = sh2 ? { tx: sh2.x, ty: sh2.y, x: sh2.x * TILE + 8, y: sh2.y * TILE + 15, dex: sh2.dex ?? KECLEON, told: false } : null
  if (shop) {
    for (let y = shop.ty - 2; y <= shop.ty; y++) for (let x = shop.tx - 1; x <= shop.tx + 1; x++) if (x >= 0 && y >= 0 && x < map.w && y < map.h) baked.tiles[y * map.w + x] = T.Wall
    fieldAt = -1
  }
  talkers = map.entities
    .filter((e) => e.kind === 'talker' && e.dex)
    .map((e) => ({ dex: e.dex!, x: e.x * TILE + 8, y: e.y * TILE + 12, hx: e.x * TILE + 8, hy: e.y * TILE + 12, tx: e.x * TILE + 8, ty: e.y * TILE + 12, wait: 1 + Math.random() * 2, dir: 0, moving: false, said: 0, near: false }))
}
/** True while this floor's stairs are sealed (a switch somewhere opens them). */
const sealedNow = () => !!map.sealed && !!floorSwitch && !floorSwitch.on
/** Host: the monster house, the lever and the shrine. */
function updateRoom(dt: number) {
  for (const b of blocks) b.t += dt
  const ls = leads().filter((l) => !l.dead)
  if (house && !house.done) {
    const hs = foes.filter((f) => f.house && !f.dead)
    // when one wakes (or, on a Restless floor, notices you), they all do
    if (!house.tripped && hs.some((f) => f.awake && !f.roam)) {
      house.tripped = true
      for (const f of hs) {
        f.awake = true
        f.roam = false
        f.sleep = 0
      }
      toast("It's a monster house!")
    }
    const inside = hs.filter((f) => insideRoom(f))
    const door = blocks.find((b) => b.kind === 'door')
    if (house.tripped && door) {
      if (!inside.length) {
        // all down (or none left in the room): the doors open for good
        house.done = true
        const wasShut = door.closed.size > 0
        for (const i of door.tiles) setShut(door, i, false)
        if (wasShut) toast('The doors opened.')
      } else if (ls.some((l) => insideRoom(l, 1))) {
        if (!door.closed.size) {
          // the doors shut with everyone inside: bring the party's stragglers in beside their lead
          const L = ls.find((l) => insideRoom(l, 1))!
          for (const p of party)
            if (!p.dead && !insideRoom(p) && !ls.includes(p)) {
              const spot = openNear(L.x, L.y)
              p.x = spot.x
              p.y = spot.y
            }
          toast('The doors slammed shut!')
          shake = Math.max(shake, 0.2)
        }
        // a doorway shuts once nobody stands in it
        for (const i of door.tiles) if (![...party, ...foes].some((a) => !a.dead && tileOf(a.x, a.y) === i)) setShut(door, i, true)
      }
    }
  }
  // a pack wakes together (v3): once one of them comes for you, they all do
  const pk = foes.filter((f) => f.pack && !f.dead)
  if (pk.some((f) => f.awake && !f.roam) && pk.some((f) => !f.awake || f.roam)) {
    for (const f of pk) {
      f.awake = true
      f.roam = false
      f.sleep = 0
    }
    const L = pk.find((f) => f.leader)
    if (L) {
      toast(`${L.name} and its pack are coming!`)
      hint('pack', 'A pack leader is stronger than the rest. It leaves a chest when it falls.')
    }
  }
  if (floorSwitch && !floorSwitch.on && ls.some((l) => Math.hypot(l.x - floorSwitch!.x, l.y - floorSwitch!.y) < 8)) {
    floorSwitch.on = true
    sfx('unlock')
    shake = Math.max(shake, 0.15)
    toast(map.sealed ? 'The switch clicked. The stairs are open now.' : 'The switch clicked.')
    ;(run.opened ??= []).push(`${run.floor}:switch`)
    saveRun()
  }
  if (lever && !lever.on && ls.some((l) => Math.hypot(l.x - lever!.x, l.y - lever!.y) < 9)) {
    lever.on = true
    const gate = blocks.find((b) => b.kind === 'gate')
    if (gate) for (const i of gate.tiles) setShut(gate, i, false)
    toast('The lever opened a gate somewhere in this room.')
    ;(run.opened ??= []).push(`${run.floor}:lever`)
    saveRun()
  }
  if (shrine && !shrine.used) {
    const near = ls.some((l) => Math.hypot(l.x - shrine!.x, l.y - shrine!.y) < 12)
    if (near && !shrine.told) {
      shrine.told = true
      toast(run.items.oran >= 2 ? 'A shrine. Press F to trade 2 Oran Berries for a Reviver Seed.' : 'A shrine. It asks for 2 Oran Berries.')
    }
    if (!near) shrine.told = false
  }
}
/** F at the shrine: 2 Oran Berries for a Reviver Seed, once. */
function pray(me: Actor) {
  if (!shrine || shrine.used || Math.hypot(me.x - shrine.x, me.y - shrine.y) > 14) return
  if (run.items.oran < 2) return toast('The shrine asks for 2 Oran Berries.')
  run.items.oran -= 2
  run.items.seed++
  shrine.used = true
  pops.push({ x: shrine.x, y: shrine.y - 26, text: 'Reviver Seed', t: 0, col: '#a8f0a8' })
  toast('The shrine took 2 Oran Berries and gave a Reviver Seed.')
  ;(run.opened ??= []).push(`${run.floor}:shrine`)
  hudKey = ''
  saveRun()
}
function updateThings() {
  // any lead opens them: yours or a friend's (review 2 D6)
  const ls = leads().filter((l) => !l.dead)
  for (const th of things) {
    if (th.open || !ls.some((l) => Math.hypot(l.x - th.x, l.y - th.y) <= 11)) continue
    if (th.kind === 'pot') {
      th.open = true
      // Paul, 2026-12-07: "more berries, more shells". A pot is rarely empty now: a berry or a seed
      // for this run most of the time, and a handful of shells for the island the rest
      const r = Math.random()
      const got: keyof Items | null = r < 0.4 ? 'oran' : r < 0.55 ? 'elixir' : r < 0.65 ? 'seed' : r < 0.75 ? 'sitrus' : null
      const lines: string[] = []
      if (got) {
        run.items[got]++
        lines.push(`Found ${ITEM_NAME[got]}.`)
      }
      if (!test && (!got || Math.random() < 0.3)) {
        const sh = giveShells(latest(), Math.round((3 + lootTier() * 2) * (0.8 + Math.random() * 0.4)))
        if (sh) {
          lines.push(`Found ${sh.charAt(0).toLowerCase()}${sh.slice(1)}`)
          game.persist()
        }
      }
      if (lines.length) sfx('coin')
      hint('pot', 'Pots hold berries and seeds for this run, and sometimes shells for the island.')
      toast(lines.length ? lines.join(' ') : 'The pot was empty.')
    } else if (th.holdsKey) {
      // the iron chest: the key to this floor's cage, for the whole room to use
      th.open = true
      hasKey = true
      hudKey = ''
      sfx('unlock')
      toast(keyLine(ls.some((l) => isMine(l) && Math.hypot(l.x - th.x, l.y - th.y) <= 11)), false, 4200)
    } else if (th.free) {
      // a supply crate: each player rolls their own
      th.open = true
      sfx('coin')
      if (!test) {
        const lines = lootSupply()
        run.found.push(...lines)
        toast(lines.join(' '))
      } else toast('Test play: nothing inside.')
    } else {
      // every chest opens (2026-11-18, Paul: Lantern charges are gone); each player rolls their own loot
      if (test) {
        if (time - sealedToast > 4) {
          sealedToast = time
          toast('Test play: chests stay shut.')
        }
        continue
      }
      th.open = true
      sfx(th.big ? 'unlock' : 'coin')
      if (mode === 'host' && guests.size) net?.sendEvent({ kind: 'chest', big: !!th.big })
      const lines = lootChest(!!th.big)
      run.found.push(...lines)
      toast(lines.join(' '))
      hint('chest', 'Chests and crates hold things to take home to the island.')
    }
    // saved at once, so leaving and continuing can't refill it (review 2 D1)
    ;(run.opened ??= []).push(th.key)
    saveRun()
  }
}
let sealedToast = -10
/** Host or solo: a lead with the key beside the cage lets the Pokémon out. */
function updatePrison() {
  if (!prison || prison.state !== 0 || !hasKey || !prison.dex) return
  if (!leads().some((l) => !l.dead && Math.hypot(l.x - prison!.x, (l.y - prison!.y) * 1.2) < 26)) return
  prison.state = 1
  prison.t = 0
  hasKey = false
  run.freed = true
  hudKey = ''
  if (mode === 'host' && guests.size) net?.sendEvent({ kind: 'freed', dex: prison.dex, level: prison.level })
  welcomeFreed(prison.dex, prison.level)
  saveRun()
}
/**
 * Everyone, each frame: the cage's calm moment, and the lines for our own lead (the guest gets
 * the cage's state from the host and says its own lines).
 */
function tickPrison(dt: number) {
  if (!prison) return
  prison.t += dt
  if (prison.state === 1 && prison.t >= PRISON_OPEN && mode !== 'guest') prison.state = 2
  const me = mode === 'guest' ? actors.get(guestLeadId) : party[lead]
  if (!me || me.dead || state !== 'play') return
  if (!prison.seen && seenAt(prison.x, prison.y - 6)) {
    prison.seen = true
    if (prison.state === 0 && !hasKey) toast(keyGone() ? 'A Pokémon is locked in a cage, and its key is gone.' : 'A Pokémon is locked in a cage. The key must be somewhere on this floor.', false, 4200)
  }
  const d = Math.hypot(me.x - prison.x, (me.y - prison.y) * 1.2)
  if (prison.state === 0 && !hasKey && d < 26 && !prison.near) {
    prison.near = true
    if (prison.seen && time > 1) toast(keyGone() ? 'The cage is locked, and its key is gone.' : 'The cage is locked. Its key is somewhere on this floor.', true)
  }
  if (d > 44) prison.near = false
  // the key only opens this floor's cage: say so once if you walk toward the stairs with it
  if (hasKey && prison.state === 0 && exit && !keyWarned && dist(me, exit) < 44) {
    keyWarned = true
    toast('You still hold the key to the cage on this floor.', false, 3600)
  }
}
/** The line when the key turns up: yours, or a friend's in co-op. */
function keyLine(yours: boolean) {
  const who = yours ? 'You' : 'Your friend'
  return prison?.seen ? `${who} found the key to the cage.` : `${who} found a small key. Someone is locked up on this floor.`
}
/** The key chest is open but nobody holds the key: it was lost by leaving the dungeon. */
const keyGone = () => !hasKey && !!things.find((t) => t.holdsKey)?.open
/** The freed Pokémon joins this player's own island (each player in a co-op room gets it). */
function welcomeFreed(dex: number, level: number) {
  const name = game.name(dex)
  sfx('unlock')
  toast(`The cage is open. ${name} is free!`, false, 3200)
  if (test) return
  latest()
  const { star } = game.befriend(dex, level)
  game.note('catch', `Freed ${name} from a cage in ${hand.name}.`, { dex })
  run.found.push(`Freed ${name}.`)
  // a calm moment, then where it went (real time: a guest has no sim timers)
  setTimeout(() => {
    sfx('give')
    toast(`${name} will be waiting for you on your island.`, false, 3600)
  }, 2000)
  if (star) setTimeout(() => toast('A new species. You found a Star Piece!', false, 3000), 5800)
}
const ITEM_NAME: Record<keyof Items, string> = { oran: 'an Oran Berry', sitrus: 'a Sitrus Berry', seed: 'a Reviver Seed', elixir: 'a Max Elixir' }
const ITEM_SHORT: Record<keyof Items, string> = { oran: 'Oran Berry', sitrus: 'Sitrus Berry', seed: 'Reviver Seed', elixir: 'Max Elixir' }
/**
 * How rich a dungeon's chests are (2026-11-18, Paul: better loot and shells in some dungeons):
 * Pier Hollow 1, Glacier Grotto 2, Ember Crater 3; the deep floors one more.
 */
function lootTier() {
  const TIER: Record<string, number> = { 'glacier-grotto': 2, 'snowdrift-woods': 2, 'ember-crater': 3, 'palm-shore': 3, 'sunken-ruins': 4, 'weather-tower': 4, 'coral-trench': 5 }
  const t = TIER[run.dungeon] ?? 1
  return t + (run.floor > 4 ? 1 : 0)
}
/** Shells into the island's purse, within the day's cap. Returns the line to show, or ''. */
function giveShells(s: ReturnType<typeof latest>, n: number) {
  const day = dayKey()
  const got = s.dungeonShells?.day === day ? s.dungeonShells.n : 0
  const k = Math.max(0, Math.min(n, DUNGEON_SHELLS_DAY - got))
  s.dungeonShells = { day, n: got + k }
  if (!k) return ''
  s.shells += k
  tally('shoal-shell', k)
  return k < n ? `${k} shells, the last for today.` : `${k} shells.`
}
/** Count something the run found for the island, by item id (the end screen's pictures). */
function tally(id: string, n = 1) {
  if (!run) return
  const got = (run.got ??= {})
  got[id] = (got[id] ?? 0) + n
}
const LOOT_ORDER = ['shoal-shell', 'star-piece', 'poke-ball', 'great-ball', 'ultra-ball', 'oran-berry']
const LOOT_NAMES: Record<string, string> = {
  'shoal-shell': 'Shells', 'star-piece': 'Star Pieces', 'poke-ball': 'Poké Balls', 'great-ball': 'Great Balls', 'ultra-ball': 'Ultra Balls',
  'oran-berry': 'Oran Berries', honey: 'Honey', 'cheri-berry': 'Cheri Berries', 'pecha-berry': 'Pecha Berries', 'chesto-berry': 'Chesto Berries', 'razor-claw': 'Razor Claw',
}
/**
 * What the run brought home, as pictures with counts like the Bag (Paul, 2026-12-01: the list of
 * lines was "super messy"): a freed Pokémon by its face first, then each item once with how many.
 */
function foundHtml() {
  if (!run.got && run.found.length) return `<p class="dg-dim">Found: ${run.found.join(' ')}</p>` // an older saved run
  const rank = (id: string) => (LOOT_ORDER.includes(id) ? LOOT_ORDER.indexOf(id) : 50)
  const got = Object.entries(run.got ?? {})
    .filter(([, n]) => n > 0)
    .sort(([a], [b]) => rank(a) - rank(b))
  const freed = run.freed && run.prisonDex ? `<div class="dg-loot-it freed" title="${game.name(run.prisonDex)}"><img class="mon" src="${portrait(run.prisonDex)}" alt="" /><b>${game.name(run.prisonDex)}</b></div>` : ''
  if (!got.length && !freed) return ''
  const name = (id: string) => LOOT_NAMES[id] ?? (id.endsWith('-stone') ? 'Evolution stone' : id)
  return `<p class="dg-dim">You brought these home.</p><div class="dg-loot">${freed}${got.map(([id, n]) => `<div class="dg-loot-it" title="${name(id)}"><img src="${BASE}items/${id}.png" alt="${name(id)}" /><b>×${n}</b></div>`).join('')}</div>`
}
/** A supply crate: shells (within the day's cap) and something useful. */
function lootSupply(): string[] {
  const s = latest()
  const tier = lootTier()
  const out: string[] = []
  const sh = giveShells(s, Math.round((6 + tier * 6) * (0.8 + Math.random() * 0.4)))
  if (sh) out.push(sh)
  const r = Math.random()
  if (r < 0.35) {
    s.balls['poke-ball']++
    tally('poke-ball')
    out.push('A Poké Ball.')
  } else if (r < 0.55) {
    islandBerries(s, 1, out)
  } else if (r < 0.6 + tier * 0.03) {
    const f = ['honey', 'cheri-berry', 'pecha-berry', 'chesto-berry'][Math.floor(Math.random() * 4)]
    s.foods[f] = (s.foods[f] ?? 0) + 1
    tally(f)
    out.push('Some food for the island.')
  } else if (r < 0.62 + tier * 0.05) {
    s.balls['great-ball']++
    tally('great-ball')
    out.push('A Great Ball.')
  }
  if (!out.length) out.push('A few loose shells, but today’s are all found.')
  game.persist()
  return out
}
/** Loot for the island (no EXP). */
// review 2 B3, B4: chests poured out Ultra Balls and Star Pieces. A miniboss's chest now gives a
// Great Ball (10% a Star Piece); only the boss's gives an Ultra Ball, half the time (25% a Star Piece).
/** Oran Berries for the island, up to its basket of 9; any past that come as food instead. */
function islandBerries(s: ReturnType<typeof latest>, n: number, out: string[]) {
  const room = Math.max(0, 9 - s.berries)
  const k = Math.min(n, room)
  if (k) {
    s.berries += k
    tally('oran-berry', k)
    out.push(k > 1 ? `${k} Oran Berries for the island.` : 'An Oran Berry for the island.')
  }
  if (k < n) islandFood(s, out)
}
function islandFood(s: ReturnType<typeof latest>, out: string[]) {
  const f = ['honey', 'cheri-berry', 'pecha-berry', 'chesto-berry'][Math.floor(Math.random() * 4)]
  s.foods[f] = (s.foods[f] ?? 0) + 1
  tally(f)
  out.push('Some food for the island.')
}
function lootChest(big: boolean): string[] {
  const s = latest()
  const out: string[] = []
  const r = Math.random()
  const boss = map === hand
  if (big) {
    const ultra = boss && Math.random() < 0.5
    s.balls[ultra ? 'ultra-ball' : 'great-ball']++
    tally(ultra ? 'ultra-ball' : 'great-ball')
    out.push(ultra ? 'An Ultra Ball.' : 'A Great Ball.')
    if (Math.random() < (boss ? 0.25 : 0.1)) {
      s.starPieces++
      tally('star-piece')
      out.push('A Star Piece!')
    }
    if (boss && Math.random() < 0.05) {
      const st = game.pickStone()
      s.bag[st] = (s.bag[st] ?? 0) + 1
      tally(st)
      out.push('An evolution stone!')
    }
    if (boss && Math.random() < 0.1) {
      s.bag['razor-claw'] = (s.bag['razor-claw'] ?? 0) + 1
      tally('razor-claw')
      out.push('A Razor Claw!')
    }
    // a big chest always has berries too (2026-12-07)
    islandBerries(s, boss ? 3 : 2, out)
  } else {
    // a small chest: berries most of the time, and one more thing (2026-12-07: "more berries, more
    // shells"; the old "Only dust." roll is gone)
    if (r < 0.6) islandBerries(s, Math.random() < 0.35 ? 2 : 1, out)
    const r2 = Math.random()
    if (r2 < 0.35) {
      s.balls['poke-ball'] += 2
      tally('poke-ball', 2)
      out.push('Two Poké Balls.')
    } else if (r2 < 0.55) {
      s.balls['great-ball']++
      tally('great-ball')
      out.push('A Great Ball.')
    } else if (r2 < 0.85) islandFood(s, out)
    else if (r2 < 0.88) {
      s.starPieces++
      tally('star-piece')
      out.push('A Star Piece!')
    } else if (!out.length) islandBerries(s, 1, out)
  }
  // shells too (2026-11-18): more in the richer dungeons, most from the boss
  const tier = lootTier()
  const sh = giveShells(s, Math.round((big ? (boss ? 45 : 24) : 14) * tier * (0.8 + Math.random() * 0.4)))
  if (sh) out.push(sh)
  game.persist()
  return out
}

// ---------- items ----------
function useBerry() {
  const hurtMost = alive(party).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
  if (!hurtMost || hurtMost.hp >= hurtMost.maxHp) return toast('Everyone is at full health.')
  if (run.items.oran > 0) {
    run.items.oran--
    hurtMost.hp = Math.min(hurtMost.maxHp, hurtMost.hp + Math.round(hurtMost.maxHp * 0.3))
    pops.push({ x: hurtMost.x, y: hurtMost.y - 28, text: 'Oran Berry', t: 0, col: '#a8f0a8' })
  } else if (run.items.sitrus > 0) {
    run.items.sitrus--
    hurtMost.hp = hurtMost.maxHp
    pops.push({ x: hurtMost.x, y: hurtMost.y - 28, text: 'Sitrus Berry', t: 0, col: '#a8f0a8' })
  } else toast('No berries left.')
  hudKey = ''
  saveRun()
}
/**
 * R: a Reviver Seed on a fainted team member, nearest first. A seed still wakes one by itself when
 * it faints; this is for one that went down before you had a seed (Paul, 2026-12-04: seeds looked
 * unusable, because they were the only run item with no key).
 */
function useSeed(me: Actor) {
  if (run.items.seed <= 0) return toast('No Reviver Seeds left.')
  const down = party
    .filter((p) => p.dead && (mode === 'solo' || isMine(p) || !p.owner))
    .sort((a, b) => dist(me, a) - dist(me, b))[0]
  if (!down) return toast('Nobody has fainted.')
  run.items.seed--
  down.dead = false
  down.fade = 0
  down.hp = Math.round(down.maxHp * 0.5)
  const spot = openNear(me.x, me.y)
  down.x = spot.x
  down.y = spot.y
  pops.push({ x: down.x, y: down.y - 30, text: 'Reviver Seed', t: 0, col: '#a8f0a8' })
  sfx('coin')
  hudKey = ''
  saveRun()
}
function useElixir() {
  if (run.items.elixir <= 0) return toast('No Elixirs left.')
  run.items.elixir--
  for (const p of party) p.mcd = p.mcd.map(() => 0)
  pops.push({ x: party[lead].x, y: party[lead].y - 28, text: 'Max Elixir', t: 0, col: '#ffe080' })
  hudKey = ''
  saveRun()
}

// ---------- v3 floor life (2026-12-01, docs/DUNGEON_V3.md section C) ----------
// A pack's leader, the floor switch, Kecleon's shop and the Pokémon who only want to talk. gen.ts
// places them (placeExtras) and content.ts holds their numbers and lines.
const LEADER_HP = 2.6
const LEADER_ATK = 1.2
let floorSwitch: { x: number; y: number; on: boolean } | null = null
let shop: { tx: number; ty: number; x: number; y: number; dex: number; told: boolean } | null = null
let shopSeen = false // this floor's shop has been looked at (the talkers stop mentioning it)
interface Talker {
  dex: number
  x: number
  y: number
  hx: number // home: it wanders a little way from here
  hy: number
  tx: number // where it is walking to
  ty: number
  wait: number
  dir: number
  moving: boolean
  said: number // lines said so far (each talk moves on to the next)
  near: boolean
}
let talkers: Talker[] = []
/** Castform's sunshine reaches the dungeons for its hour (save.castformSun; test plays never). */
let sunUntil = 0
const sunny = () => !test && Date.now() < sunUntil
/** Our own lead, on the host or a guest. */
const ownLead = () => (mode === 'guest' ? actors.get(guestLeadId) : party[lead])
/** Everyone, each frame: the talkers wander and turn to whoever comes near; prompts for our own lead. */
function tickFloorLife(dt: number) {
  const me = ownLead()
  const ls = party.filter((p) => !p.dead)
  for (const t of talkers) {
    const close = ls.find((l) => Math.hypot(l.x - t.x, l.y - t.y) < 30)
    if (close) {
      // it stops and looks at you
      t.moving = false
      t.dir = dirFrom(close.x - t.x, close.y - t.y)
    } else if (t.wait > 0) {
      t.wait -= dt
      t.moving = false
    } else {
      const dx = t.tx - t.x
      const dy = t.ty - t.y
      const d = Math.hypot(dx, dy)
      if (d < 1.5) {
        // somewhere new nearby, on open ground, then a rest
        for (let i = 0; i < 8; i++) {
          const nx = t.hx + (Math.random() - 0.5) * 48
          const ny = t.hy + (Math.random() - 0.5) * 32
          if (canStand(nx, ny)) {
            t.tx = nx
            t.ty = ny
            break
          }
        }
        t.wait = 1.5 + Math.random() * 2.5
        t.moving = false
      } else {
        const step = Math.min(d, 16 * dt)
        const nx = t.x + (dx / d) * step
        const ny = t.y + (dy / d) * step
        if (canStand(nx, ny)) {
          t.x = nx
          t.y = ny
          t.moving = true
          t.dir = dirFrom(dx, dy)
        } else {
          t.tx = t.x
          t.ty = t.y
        }
      }
    }
    // walking up to one is enough for its first line
    if (me && !me.dead && state === 'play') {
      const near = Math.hypot(me.x - t.x, me.y - t.y) < 20
      if (near && !t.near && !t.said) talk(t)
      t.near = near
    }
  }
  if (shop && me && !me.dead && state === 'play') {
    const near = atShop(me)
    if (near && !shop.told) {
      toast(`Kecleon's shop. Press F to look.`)
      hint('shop', 'Kecleon sells berries and seeds for this run. You pay with your island shells.')
    }
    shop.told = near
  }
}
/** Standing on Kecleon's rug, in front of the counter. */
const atShop = (a: { x: number; y: number }) => !!shop && Math.abs(a.x - shop.x) < 40 && a.y > shop.y - 4 && a.y < shop.y + 50
/** F beside a talker: its next line. */
function nearTalker(a: { x: number; y: number }) {
  return talkers.find((t) => Math.hypot(a.x - t.x, a.y - t.y) < 22)
}
/** What a talker knows: the switch, the shop, the cage, a pack, the stairs, or a tip. */
function talk(t: Talker) {
  const lines: string[] = []
  const dir = (x: number, y: number) => direction(x - t.x, y - t.y)
  const fill = (xs: string[], to?: { x: number; y: number }) => xs[Math.floor(Math.random() * xs.length)].replace('{dir}', to ? dir(to.x, to.y) : 'ahead')
  if (sealedNow() && floorSwitch) lines.push(fill(TALK.switch, floorSwitch))
  if (shop && !shopSeen) lines.push(fill(TALK.shop))
  if (prison && prison.state === 0 && !hasKey) lines.push(fill(TALK.cage))
  if (foes.some((f) => f.leader && !f.dead)) lines.push(fill(TALK.pack))
  if (exit && !sealedNow()) lines.push(fill(TALK.stairs, exit))
  lines.push(fill(TALK.tip))
  const line = lines[t.said % lines.length]
  t.said++
  say(t.dex, line)
}
/** A Pokémon's line in the speech box: its face, its name and what it says. */
let sayTimer = 0
function say(dex: number, text: string) {
  let el = hud.querySelector<HTMLElement>('.dg-say')
  if (!el) {
    el = document.createElement('div')
    el.className = 'dg-say'
    hud.append(el)
  }
  el.innerHTML = `<img src="${portrait(dex)}" alt="" /><p><b>${game.name(dex)}</b>${text}</p>`
  el.classList.add('show')
  sfx('speak')
  window.clearTimeout(sayTimer)
  sayTimer = window.setTimeout(() => el!.classList.remove('show'), 5200)
}
/** F: the shop, a talker, or the shrine, whichever is beside you. Returns true when something answered. */
function useHere(me: Actor) {
  if (atShop(me)) {
    openShop()
    return true
  }
  const t = nearTalker(me)
  if (t) {
    talk(t)
    return true
  }
  return false
}
/**
 * Kecleon's shop: run items for island shells (content.ts SHOP). Each tap buys one; the shells
 * leave your own save at once, so a friend in co-op pays with theirs. Solo play pauses while it's open.
 */
function openShop() {
  if (!shop) return
  shopSeen = true
  const paused = mode === 'solo' && state === 'play'
  if (paused) state = 'paused'
  menuOpen = true
  let note = SHOP_LINES.hello
  const close = () => {
    hud.querySelectorAll('.dg-shop-panel').forEach((x) => x.remove())
    menuOpen = false
    if (paused && state === 'paused') state = 'play'
    say(shop!.dex, SHOP_LINES.bye)
  }
  const draw = () => {
    hud.querySelectorAll('.dg-shop-panel').forEach((x) => x.remove())
    const shells = latest().shells
    const shell = `<img class="dg-shell" src="${BASE}items/shoal-shell.png" alt="shells" />`
    const items = SHOP.map(
      (it) =>
        `<button class="dg-shop-it" data-buy="${it.id}" ${shells < it.price ? 'aria-disabled="true"' : ''}><img src="${runItemIcon(it.id, BASE)}" alt="" /><span class="nm">${it.name}<em>${it.line}</em></span><b>${shell}${it.price}</b><i>×${run.items[it.id]}</i></button>`,
    ).join('')
    message(`<div class="dg-shop-head"><img src="${portrait(shop!.dex)}" alt="" /><p>${note}</p></div><div class="dg-shop">${items}</div><p class="dg-shop-have">You have ${shell}${shells}</p>`, [{ label: 'Done', gold: true, run: close }])
    const panel = [...hud.querySelectorAll<HTMLElement>('.dg-msg')].pop()
    panel?.classList.add('dg-shop-panel')
    panel?.querySelectorAll<HTMLElement>('[data-buy]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation()
        const it = SHOP.find((x) => x.id === b.dataset.buy)
        if (!it) return
        const sv = latest()
        if (sv.shells < it.price) {
          note = SHOP_LINES.short
          sfx('fail', 0.5)
          return draw()
        }
        sv.shells -= it.price
        game.persist()
        // the run's items live with the host: a guest's purchase is sent there
        if (mode === 'guest') {
          guestActs.push(`buy:${it.id}`)
          run.items[it.id]++
        } else {
          run.items[it.id]++
          saveRun()
        }
        hudKey = ''
        note = SHOP_LINES.thanks
        sfx('coin')
        draw()
      }
    })
  }
  draw()
}
/** The rug, the stall and Kecleon behind its counter, and the talkers: added to the depth-sorted draw. */
function floorLifeItems(items: { y: number; draw: () => void }[], cx: number, cy: number) {
  if (shop && shop.x > cx - 48 && shop.x < cx + VW + 48 && shop.y > cy - 48 && shop.y < cy + VH + 64) {
    const s = shop
    items.push({
      y: s.y,
      draw: () => {
        const st = shopStall()
        const x = Math.round(s.x - cx - st.ax)
        const y = Math.round(s.y - cy - st.ay)
        fg.drawImage(st.back, x, y)
        ng.drawImage(normalMapFor(st.back), x, y)
        const sp = species.get(s.dex)
        if (sp) {
          // Kecleon stands behind the counter, facing you, and turns to whoever is shopping
          const me = viewTarget()
          const dir = me && dist(me, s) < 60 ? dirFrom(me.x - s.x, me.y - s.y + 14) : 0
          const anim = sp.anims.Idle
          const f = frameAt(anim, time)
          drawFrame(fg, anim, f, dir, s.x - cx, s.y - cy - 13)
          drawFrame(ng, { ...anim, img: normalMapFor(anim.img) as unknown as HTMLImageElement }, f, dir, s.x - cx, s.y - cy - 13)
        }
        fg.drawImage(st.front, x, y)
        ng.drawImage(normalMapFor(st.front), x, y)
      },
    })
  }
  for (const t of talkers) {
    if (t.x < cx - 40 || t.x > cx + VW + 40 || t.y < cy - 40 || t.y > cy + VH + 60) continue
    const sp = species.get(t.dex)
    if (!sp) continue
    items.push({
      y: t.y,
      draw: () => {
        const anim = t.moving ? sp.anims.Walk : sp.anims.Idle
        const f = frameAt(anim, time + t.hx * 0.01)
        const px = Math.round(t.x - cx)
        const py = Math.round(t.y - cy)
        fg.fillStyle = 'rgba(0,0,0,0.28)'
        fg.fillRect(px - 5, py - 1, 10, 2)
        drawFrame(fg, anim, f, t.dir, px, py)
        drawFrame(ng, { ...anim, img: normalMapFor(anim.img) as unknown as HTMLImageElement }, f, t.dir, px, py)
        drawTalkMark(fg, px, py - Math.min(30, sp.anims.Idle.ay + 4))
      },
    })
  }
}
/**
 * A small speech box over a Pokémon who only wants to talk (Paul, 2026-12-04: "give them a dialogue
 * box over their head as a small indicator that they are NPC and you should talk to them and not
 * fight"). Cream with a tail and three dots, breathing slowly so it reads as waiting, never flashing.
 */
function drawTalkMark(g: CanvasRenderingContext2D, x: number, y: number) {
  const bob = Math.round(Math.sin(time * 1.6 + x * 0.1) * 0.5 - 0.5)
  const W = 13
  const H = 9
  const bx = Math.round(x - W / 2)
  const by = Math.round(y - H - 2) + bob
  // the box, ringed in its own darkest tone, with a tail pointing down at its head
  g.fillStyle = '#6a5a3a'
  g.fillRect(bx - 1, by - 1, W + 2, H + 2)
  g.fillRect(bx + 4, by + H, 5, 1)
  g.fillRect(bx + 5, by + H + 1, 3, 1)
  g.fillRect(bx + 6, by + H + 2, 1, 1)
  g.fillStyle = '#fff6d8'
  g.fillRect(bx, by, W, H)
  g.fillRect(bx + 5, by + H, 3, 1)
  g.fillRect(bx + 6, by + H + 1, 1, 1)
  g.fillStyle = '#e8dcb8'
  g.fillRect(bx, by + H - 1, W, 1)
  // three dots, the nearest one brightening in turn
  const lit = Math.floor(time * 2) % 3
  for (let i = 0; i < 3; i++) {
    g.fillStyle = i === lit ? '#c08a28' : '#8a7a58'
    g.fillRect(bx + 2 + i * 4, by + 4, 2, 2)
  }
}

// ---------- update ----------
/**
 * The way back up (Paul, 2026-12-04: "You should be able to return to a previous floor ... the
 * stairs should not disappear after you leave"). The spot you arrived on is a staircase up, from B2
 * down. You have to step away from it first, so arriving never sends you straight back, and it asks
 * before it takes you. Enemies you beat stay beaten (`Run.beaten`), so this is not an EXP farm. The
 * host alone decides it, like the stairs down.
 */
let upAt: { x: number; y: number } | null = null
let leftUp = false
let leftDown = true // you must step away from a staircase before it works, in both directions
function upCheck() {
  if (!upAt || mode === 'guest' || state !== 'play' || stepping || hud.querySelector('.dg-msg')) return
  const me = party[lead]
  if (!me) return
  const d = Math.hypot(me.x - upAt.x, me.y - upAt.y)
  if (d > 44) leftUp = true
  if (!leftUp || d > 13) return
  leftUp = false
  const paused = mode === 'solo'
  if (paused) state = 'paused'
  message(`<p>Go back up to ${floorLabel(run.floor - 1)}?</p><p class="dg-dim">It is as you left it.</p>`, [
    { label: 'Go up', gold: true, run: () => void upstairs() },
    { label: 'Stay', run: () => (state = 'play') },
  ])
}
/** Back up one floor, to the stairs you came down. */
async function upstairs() {
  if (stepping || run.floor <= 1) return (state = 'play')
  stepping = true
  state = 'busy'
  run.floor--
  saveRun()
  if (mode === 'host' && guests.size) net?.sendEvent({ kind: 'floor', floor: run.floor, level: run.deepLevel, up: true })
  view.style.transition = 'opacity .35s ease'
  view.style.opacity = '0'
  await new Promise((r) => setTimeout(r, 380))
  if (!(await loadSafely(run.floor, true))) return
  view.style.opacity = '1'
  titleCard(run.floor)
  state = 'play'
  stepping = false
}
/** A coast floor's boat: walk away from it, then back, and it offers to row you home (2026-11-18). */
let leftDock = false
function dockCheck() {
  if (!map.dock || mode !== 'solo' || state !== 'play' || hud.querySelector('.dg-msg')) return
  const me = party[lead]
  if (!me) return
  const d = Math.hypot(me.x - (map.dock.x * TILE + 8), me.y - (map.dock.y * TILE + 8))
  if (d > 70) leftDock = true
  if (!leftDock || d > 46) return // the boat sits two tiles out; the water's edge is about 30 px from it
  leftDock = false
  state = 'paused'
  message(`<p>Row back to the island?</p><p class="dg-dim">Your place here is kept.</p>`, [
    { label: 'Row home', gold: true, run: home },
    { label: 'Stay', run: () => (state = 'play') },
  ])
}
function update(dt: number) {
  showHints()
  dockCheck()
  upCheck()
  // a held move key uses its move each time it comes back
  const held = party[lead]
  if (state === 'play' && held && !held.dead) for (let i = 0; i < 4; i++) if (keys.has(String(i + 1)) && held.mcd[i] <= 0 && held.gcd <= 0) useMove(held, i, null, true)
  time += dt
  shake = Math.max(0, shake - dt)
  for (const a of [...party, ...foes]) {
    a.t += dt
    a.hurt = Math.max(0, a.hurt - dt)
    a.hop = Math.max(0, a.hop - dt)
    a.cd -= dt
    a.cd1 -= dt
    a.cd2 -= dt
    a.dashCd -= dt
    a.dash = Math.max(0, a.dash - dt)
    a.sleep = Math.max(0, a.sleep - dt)
    a.still = Math.max(0, a.still - dt)
    a.guard = Math.max(0, a.guard - dt)
    a.lunge = Math.max(0, a.lunge - dt)
    a.braceCd -= dt
    a.trick -= dt
    a.gcd -= dt
    a.miss -= dt
    a.buff = Math.max(0, a.buff - dt)
    a.ward = Math.max(0, a.ward - dt)
    if (a.side === 'you' && !a.dead) for (let i = 0; i < a.mcd.length; i++) a.mcd[i] = Math.max(0, a.mcd[i] - dt)
    if (a.side === 'foe' && !a.dead) updateStatus(a, dt)
    if (a.dead) a.fade = Math.min(1, a.fade + dt * 1.5)
  }
  glow = Math.max(0, glow - dt)
  if (state !== 'play') return
  const me = party[lead]
  if (time - fieldAt > 0.25) {
    fieldAt = time
    buildField()
  }
  // the lead: WASD or arrows, Space to dash
  let mx = 0
  let my = 0
  if (keys.has('a') || keys.has('arrowleft')) mx--
  if (keys.has('d') || keys.has('arrowright')) mx++
  if (keys.has('w') || keys.has('arrowup')) my--
  if (keys.has('s') || keys.has('arrowdown')) my++
  if (me.sleep > 0 || me.dead) mx = my = 0
  if (me.dead) me.moving = false
  else if (me.dash > 0) {
    move(me, me.dashDir[0] * 230 * dt, me.dashDir[1] * 230 * dt)
    me.moving = true
  } else {
    me.moving = !!(mx || my)
    if (me.moving) {
      const k = (64 * dt) / Math.hypot(mx, my)
      walk(me, mx * k, my * k, dt)
      me.dashDir = [mx / Math.hypot(mx, my), my / Math.hypot(mx, my)]
    } else walk(me, 0, 0, dt)
  }
  // a Perish Song's safe ring: followers make for it
  const safe = warnings.find((w) => w.kind === 'safe')
  // followers keep near their own lead and fight what is close, finding their way around walls
  const guestLeads = leads().filter((a) => a !== me)
  const anchor = viewTarget() ?? me
  party.forEach((p, i) => {
    if (p === me || guestLeads.includes(p) || p.dead || p.sleep > 0) return
    const g = p.owner ? guests.get(p.owner) : undefined
    const own = g ? g.actors.find((a) => a.id === g.lead) : undefined
    const L = own && !own.dead ? own : me.dead ? anchor : me
    // what it fights: the nearest awake enemy near its lead (never a sleeper: sleep holds an enemy
    // out of the fight until someone chooses to hit it, and a sleeping room can be sneaked past)
    const foe = nearest(p, foes.filter((f) => f.awake && !f.dead && f.sleep <= 0 && !f.roam && dist(f, L) < 110), 110)
    const plan = foe ? followPlan(p, foe) : null
    let tx = L.x + (i % 2 ? -14 : 14)
    let ty = L.y + 10
    let toLead = true
    const out = safe ? null : escapeFrom(p)
    if (safe) {
      tx = safe.x + (i % 3) * 5 - 5
      ty = safe.y
      toLead = false
    } else if (out) {
      // followers step out of a warning they stand in, as you would
      tx = out.x
      ty = out.y
      toLead = false
    } else if (foe && plan) {
      // it keeps its distance by the reach of the move it means to use next
      const fd = dist(p, foe) || 1
      const off = fd > plan.want + 3 || fd < plan.want - 12
      tx = off ? foe.x + ((p.x - foe.x) / fd) * plan.want : p.x
      ty = off ? foe.y + ((p.y - foe.y) / fd) * plan.want : p.y
      toLead = false
    }
    const d = Math.hypot(tx - p.x, ty - p.y)
    p.moving = d > (safe || out ? 4 : foe ? 3 : 14)
    if (p.moving) seek(p, tx, ty, d > 80 ? 70 : 58, dt, toLead)
    else walk(p, 0, 0, dt)
    // one move at a time, then a rest (FOLLOW_REST): never a spray of every move at once. A support
    // move goes first when it is worth it (a heal when hurt, a lift or guard once a fight is on)
    const aid = p.gcd <= 0 && !safe ? p.moves.findIndex((m, k) => m.shape === 'support' && p.mcd[k] <= 0 && supportWanted(p, m)) : -1
    if (aid >= 0 && useMove(p, aid, null, true)) p.gcd = FOLLOW_REST[0] + Math.random() * (FOLLOW_REST[1] - FOLLOW_REST[0])
    else if (foe && plan && !out && !safe && p.gcd <= 0 && p.mcd[plan.i] <= 0 && useMove(p, plan.i, p.moves[plan.i].shape === 'burst' ? null : foe, true))
      p.gcd = FOLLOW_REST[0] + Math.random() * (FOLLOW_REST[1] - FOLLOW_REST[0])
    // a follower stuck far behind for a few seconds is brought back beside its lead (review 2 D11)
    const far = dist(p, L)
    p.stuck = far > 120 && !foe ? p.stuck + dt : 0
    if (p.stuck > 3) {
      p.stuck = 0
      const spot = openNear(L.x, L.y)
      p.x = spot.x
      p.y = spot.y
    }
  })
  // enemies wake when you come close, then chase and attack
  for (const f of foes) {
    if (f.dead) continue
    if (f.sleep > 0) continue
    if (f.roam) {
      // Restless: awake from the start, but it only comes for you once you're near
      if (!nearest(f, party, 130)) {
        f.moving = false
        walk(f, 0, 0, dt)
        continue
      }
      f.roam = false
      f.cd = Math.max(f.cd, 0.8 + Math.random() * 0.8)
    }
    if (f.boss && f.awake) {
      bossPhase(f)
      bossUlt(f)
    }
    const t = nearest(f, party, f.awake ? Infinity : f.boss ? 84 : f.mini ? 80 : 64)
    if (!f.awake && t) {
      f.awake = true
      // it takes a moment to get going: nothing strikes the instant it wakes
      f.cd = Math.max(f.cd, 0.8 + Math.random() * 0.8)
      if (f.boss || f.mini) toast(`${f.name} woke up!`)
    }
    if (!f.awake || !t) {
      f.moving = false
      walk(f, 0, 0, dt)
      continue
    }
    const d = dist(f, t)
    if (f.charge) {
      // the Body Slam's run down its lane, as far as the walls allow
      const step = Math.min(f.charge.left, (f.charge.speed ?? 260) * dt)
      const bx = f.x
      const by = f.y
      move(f, f.charge.dx * step, f.charge.dy * step)
      f.charge.left -= step
      f.moving = true
      if (f.charge.left <= 0 || (f.x === bx && f.y === by)) f.charge = undefined
      continue
    }
    const k = pace(f)
    if (k === 0) {
      f.moving = false
      continue
    }
    if (!f.boss && !f.mini) {
      roleBrain(f, t, dt * k, [me, ...guestLeads].some((l) => dist(t, l) < 30))
      continue
    }
    f.moving = f.still <= 0 && f.guard <= 0 && d > range(f) - 4
    if (f.moving) seek(f, t.x, t.y, (f.boss ? 30 : f.mini ? 36 : 44) * k, dt, [me, ...guestLeads].some((l) => dist(t, l) < 30))
    else walk(f, 0, 0, dt)
    if (f.cd <= 0 && d <= range(f) && f.guard <= 0 && f.still <= 0) {
      // bosses last four times longer now, so their plain blows are rarer and lighter:
      // the danger is in the warned moves, which can always be dodged (D-F3). Since v3 the plain
      // blow is warned too, a red circle in front of it
      f.cd = f.boss ? 2.6 : 2.4
      foeBlow(f, t, f.boss ? 26 : 20, 0.6, 0.6)
    }
    if (f.boss && d < 160) bossBrain(f, t)
    if (f.mini && d < 120) miniBrain(f, t)
  }
  // telegraphed attacks land, and timed beats fire (a warning can drop others as it lands)
  for (const w of [...warnings]) {
    w.t += dt
    if (w.t >= w.at && warnings.includes(w)) w.land()
  }
  warnings = warnings.filter((w) => w.t < w.at && !w.from?.dead)
  const due = timers.filter((x) => x.at <= time)
  timers = timers.filter((x) => x.at > time)
  for (const x of due) x.fn()
  updateTraps(dt)
  updatePools(dt)
  if (blackout > 0) blackout = Math.max(0, blackout - dt)
  updateThings()
  updatePrison()
  tickPrison(dt)
  tickFloorLife(dt)
  updateRoom(dt)
  // out of combat the party recovers a little; fainted partners wait for the stairs or a Reviver Seed
  const fighting = alive(foes).some((f) => f.awake && !f.roam && party.some((p) => !p.dead && dist(p, f) < 140))
  // a fight just ended: the lantern brightens for a few seconds (D-F1)
  if (fighting) fightT += dt
  else {
    if (fightT > 1) glow = GLOW
    fightT = 0
  }
  calm = fighting ? 0 : calm + dt
  if (calm > 3) for (const p of party) if (!p.dead) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.015 * dt)
  if (coop) {
    const ls = [me, ...guestLeads].filter((x) => !x.dead)
    for (const p of party) {
      if (!p.dead) continue
      const near = ls.some((l) => dist(l, p) < 16)
      p.reviveT = near ? p.reviveT + dt : 0
      if (p.reviveT > 3) {
        p.dead = false
        p.fade = 0
        p.reviveT = 0
        p.hp = Math.round(p.maxHp * 0.3)
        pops.push({ x: p.x, y: p.y - 26, text: `${p.name} is back up!`, t: 0, col: '#a8f0a8' })
      }
    }
  }

  // shots fly and hit the first body of the other side
  for (const s of shots) {
    s.x += s.vx * dt
    s.y += s.vy * dt
    s.life -= dt
    const tx = Math.floor(s.x / TILE)
    const ty = Math.floor((s.y + 9) / TILE)
    const tile = baked.at(tx, ty)
    if (!walkableTile(tile) && tile !== 2) s.life = 0
    if (s.fx) continue // an enemy's shot down its warned lane: the lane already hit
    for (const a of s.side === 'you' ? foes : party) {
      if (a.dead || a.hide > 0 || s.life <= 0) continue
      if (Math.hypot(a.x - s.x, a.y - 9 - s.y) < 8 + body(a) - 4) {
        const dmg = hit(s.from, a, s.mult, s.type)
        if (dmg && s.status) applyStatus(s.from, a, s.type, s.status)
        if (dmg && s.drain && !s.from.dead) s.from.hp = Math.min(s.from.maxHp, s.from.hp + Math.round(dmg * s.drain))
        if (dmg && s.side === 'you') effPop(s.from, a, s.type)
        rings.push({ x: s.x, y: s.y + 5, r: 0, max: 8, col: COL[s.type] ?? '#fff', t: 0 })
        s.life = 0
        // a splash: everyone else of that side near where it landed takes part of the hit
        if (s.splash) {
          rings.push({ x: s.x, y: s.y + 5, r: 0, max: SPLASH_R, col: COL[s.type] ?? '#fff', t: 0 })
          for (const b of s.side === 'you' ? foes : party) {
            if (b === a || b.dead || b.hide > 0 || Math.hypot(b.x - s.x, b.y - 9 - s.y) > SPLASH_R + body(b) - 4) continue
            const d2 = hit(s.from, b, s.mult * SPLASH_K, s.type)
            if (d2 && s.side === 'you') effPop(s.from, b, s.type)
          }
        }
      }
    }
  }
  shots = shots.filter((s) => s.life > 0)
  for (const b of beams) b.t += dt
  beams = beams.filter((b) => b.t < BEAM_LIFE)
  for (const r of rings) r.t += dt
  // spent rings go (they were never pruned before v3, so a long run kept every one)
  for (let i = rings.length - 1; i >= 0; i--) if (rings[i].t >= 0.5) rings.splice(i, 1)
  pops = pops.filter((p) => (p.t += dt) < 1.1)
  // stairs down (once the miniboss is down), or the exit (once the boss is down)
  const guarded = foes.some((f) => f.mini && !f.dead)
  if (exit && [me, ...guestLeads].some((l) => !l.dead && dist(l, exit!) > 44)) leftDown = true
  if (exit && leftDown && [me, ...guestLeads].some((l) => !l.dead && dist(l, exit!) < 12)) {
    if (map === hand) {
      if (bossDown) end(true)
    } else if (sealedNow()) {
      if (time - sealedToast > 4) {
        sealedToast = time
        toast('The stairs are sealed. A switch on this floor opens them.')
      }
    } else if (guarded) {
      if (time - sealedToast > 4) {
        sealedToast = time
        toast('Something guards the stairs.')
      }
    } else if (run.floor >= DEEP_LAST) end(true)
    else void downstairs()
  }
  // snapshots keep going to friends who went quiet too, so a frozen tab that wakes can rejoin
  if (mode === 'host' && (guests.size || gone.size) && !catchingUp && time - snapAt > 1 / 15) {
    snapAt = time
    snapsOut++
    net?.sendSnap(snapshot())
  }
  renderHud()
}
let fightT = 0 // seconds of the current fight
let glow = 0 // seconds left of the lantern's brighter light after a fight
const GLOW = 3
/** The brighter light's strength now: a half-second rise, then a slow settle. */
const glowK = () => {
  if (glow <= 0) return 0
  const k = glow > GLOW - 0.5 ? (GLOW - glow) / 0.5 : glow / (GLOW - 0.5)
  return k * k * (3 - 2 * k)
}
let snapAt = 0
let snapsOut = 0
let catchingUp = false // a hidden host catching up in fixed steps sends one snapshot at the end
/** Open ground near (x, y), for a follower brought back or a start spot inside a wall. */
function openNear(x: number, y: number) {
  for (let r = 0; r <= 48; r += 6)
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      const px = x + Math.cos(a) * r
      const py = y + Math.sin(a) * r * 0.7
      if (canStand(px, py)) return { x: px, y: py }
      if (r === 0) break
    }
  return { x, y }
}
/** What the guest needs to draw this moment (positions are whole pixels). */
function snapshot(): Snap {
  const flags = (a: Actor) => (a.moving ? 1 : 0) | (a.hop > 0 ? 2 : 0) | (a.hurt > 0 ? 4 : 0) | (a.dead ? 8 : 0) | (a.sleep > 0 ? 16 : 0) | (a.dash > 0 ? 32 : 0) | (a.lunge > 0.1 ? 64 : 0) | (a.guard > 0 ? 128 : 0) | (a.wind > 0 ? (a.windMult > 1.35 ? 2048 : 256) : 0) | (a.brace > 0 ? 512 : 0) | (a.hide > 0 ? 1024 : 0) | (a.burn > 0 ? 4096 : 0) | (a.poison > 0 ? 8192 : 0) | (a.para > 0 ? 16384 : 0) | (a.slow > 0 ? 32768 : 0) | (a.frozen > 0 ? 65536 : 0) | (a.buff > 0 ? 131072 : 0) | (a.ward > 0 ? 262144 : 0)
  return {
    a: [...party, ...foes].map((a) => [a.id, a.side === 'you' ? 1 : 0, a.dex, Math.round(a.x), Math.round(a.y), a.dir, Math.round(a.hp), Math.round(a.maxHp), flags(a), a.level, a.boss ? 1 : a.mini ? 2 : 0, a.name, +a.fade.toFixed(2), a.side === 'you' ? +(a.mcd[0] ?? 0).toFixed(1) : +a.cd1.toFixed(1), a.side === 'you' ? +(a.mcd[1] ?? 0).toFixed(1) : +a.cd2.toFixed(1), a.awake ? 1 : 0]),
    s: shots.map((x) => [Math.round(x.x), Math.round(x.y), x.type]),
    w: warnings.map((w) => [WKINDS.indexOf(w.kind), Math.round(w.x), Math.round(w.y), w.r, Math.round(w.x2 ?? 0), Math.round(w.y2 ?? 0), +w.t.toFixed(2), w.at, w.col, w.r0 ?? 0]),
    r: rings.filter((r) => r.t < 0.5).map((r) => [Math.round(r.x), Math.round(r.y), r.max, r.col, +r.t.toFixed(2)]),
    p: pops.map((p) => [Math.round(p.x), Math.round(p.y), p.text, +p.t.toFixed(2), p.col]),
    tr: traps.map((t) => [+t.t.toFixed(2), +t.cd.toFixed(1), t.used ? 1 : 0]),
    th: things.map((t) => [t.kind === 'pot' ? 0 : t.holdsKey ? 3 : t.free ? 2 : 1, t.open ? 1 : 0, t.big ? 1 : 0, Math.round(t.x), Math.round(t.y)]),
    // the caged Pokémon (the host's choice) and whether the room holds its key (2026-11-30)
    pz: prison ? [prison.dex, prison.state, prison.level] : 0,
    ky: hasKey ? 1 : 0,
    bd: bossDown ? 1 : 0,
    it: run.items,
    f: run.floor,
    sh: +shake.toFixed(2),
    // the content pass: shut doors and gates, the lever, the shrine, boulders, timed ice, the lantern's glow
    bk: blocks.map((b) => [...b.closed]),
    lv: lever?.on ? 1 : 0,
    sr: shrine?.used ? 1 : 0,
    sw: floorSwitch?.on ? 1 : 0,
    bo: boulders.map((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.spin)]),
    sl: [...slick].filter(([, at]) => at !== Infinity && at > time).map(([k, at]) => [k, +(at - time).toFixed(1)]),
    gl: +glow.toFixed(2),
    fp: firePools.map((p) => [Math.round(p.x), Math.round(p.y), p.r, +(p.until - time).toFixed(1)]),
    // v3 (2026-12-01): each party Pokémon's four cooldowns, and your side's lane streaks
    mc: party.map((a) => [a.id, ...a.mcd.map((c) => +c.toFixed(1))]),
    bm: beams.map((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.x2), Math.round(b.y2), b.w, b.col, +b.t.toFixed(2)]),
  } as unknown as Snap
}
const WKINDS: Warning['kind'][] = ['circle', 'lane', 'ring', 'safe']

// ---------- floors and the run ----------
function saveRun() {
  if (test || mode !== 'solo' || !run) return
  run.hp = {}
  for (const p of party) if (p.monId) run.hp[p.monId] = p.dead ? 0 : p.hp / p.maxHp
  try {
    localStorage.setItem(RUN_KEY, JSON.stringify(run))
  } catch {}
}
function clearRun() {
  if (mode !== 'solo' || test) return // co-op runs and test plays are never saved, so they never clear a real one
  try {
    localStorage.removeItem(RUN_KEY)
  } catch {}
}
/** Build floor n: generated for B1 to B3, the hand-made map for B4 (the boss), generated again for the deep floors. */
function floorMap(n: number): DungeonMap {
  if (test || n === FLOORS) return hand
  const enemies = hand.entities.filter((e) => e.kind === 'enemy' && e.dex)
  const dexes = [...new Set(enemies.map((e) => e.dex!))]
  const lo = Math.min(...enemies.map((e) => e.level ?? 10))
  // the strongest forms in the dungeon's own list guard the stairs
  const stage = (d: number) => game.species(d)?.stage ?? 1
  const top = Math.max(...dexes.map(stage))
  const mini = dexes.filter((d) => stage(d) === top)
  // the deep floors (L10) are at the level the run chose when it went deeper
  const deep = n > FLOORS ? run.deepLevel ?? lo : 0
  const base = deep ? deep - 1 : lo - 6 + (n - 1) * 2
  const prisoner = !!run.prison && run.prison === n && n < FLOORS
  return generateFloor({ seed: run.seed, floor: n, name: hand.name, theme: hand.theme, dark: hand.dark, species: dexes, mini, levels: [base, base + 2], miniboss: n >= 2, bigChest: n === DEEP_LAST, coast: isExplore() && n === 1, prisoner, packs: PACKS[run.dungeon] })
}
/**
 * Who is in the cage: a rare Pokémon of the island this dungeon belongs to, one you haven't
 * caught if there is one (2026-11-30). `prisoner=<dex>` in the address picks one for testing.
 */
function pickPrisonDex(): number | undefined {
  const forced = Number(params.get('prisoner'))
  if (forced > 1 && game.species(forced)) return forced
  const s = latest()
  const isl = ISLANDS.find((i) => i.dungeon === run.dungeon || i.explore?.id === run.dungeon)?.id ?? run.gate ?? s.island
  const rare = (here: boolean) =>
    Object.entries(game.roster)
      .filter(([, sp]) => sp.rarity === 'rare' && (here ? (sp.islands ?? ['home']).includes(isl) : sp.islands?.length !== 0))
      .map(([d]) => Number(d))
  const pool = rare(true).length ? rare(true) : rare(false)
  const fresh = pool.filter((d) => !s.caught.includes(d))
  const from = fresh.length ? fresh : pool
  return from.length ? from[Math.floor(Math.random() * from.length)] : undefined
}
/**
 * A new run's cage. The dungeon's own special Pokémon (Larvitar or Aron in Pier Hollow, Dratini in
 * Glacier Grotto, Gible in Ember Crater) is locked up on one of B1 to B3 every run until you have
 * freed it (Paul, 2026-12-01: rescued with a key and befriended, not thrown at after the boss).
 * After that, the rare caged Pokémon of v2 comes about one run in twelve.
 */
function rollPrison(r: Run) {
  if (test) return
  const special = (DEEP[r.dungeon] ?? []).filter((d) => !latest().caught.includes(d))
  if (special.length) {
    r.prison = 1 + Math.floor(Math.random() * (FLOORS - 1))
    r.prisonDex = special[Math.floor(Math.random() * special.length)]
    return
  }
  if (Math.random() >= PRISON_CHANCE) return
  r.prison = 1 + Math.floor(Math.random() * (FLOORS - 1))
}
/** The boss's name, for the boss floor's lines. */
const bossName = () => {
  const b = hand.entities.find((e) => e.kind === 'boss')
  return b?.dex ? game.name(b.dex) : 'the guardian'
}
/** "B2", or the boss floor by its guardian. */
/** A surface exploration (2026-11-18): an outdoor area whose last map has no guardian. */
const isExplore = () => !hand.entities.some((e) => e.kind === 'boss')
const floorLabel = (n: number) => (isExplore() ? (n === FLOORS ? 'the heart of it' : `clearing ${n}`) : n === FLOORS ? `${bossName()}'s floor` : `B${n}`)
/**
 * The title on arriving at a floor (2026-11-18, Paul: "like Legend of Zelda", not a box): the
 * dungeon's name small, the floor large, and one short line under it, fading in at the top of the
 * screen, holding, then fading away.
 */
function titleCard(n: number, extra = '') {
  const big = isExplore() && !test ? (n === FLOORS ? 'The heart' : `Clearing ${n}`) : n === FLOORS && !test ? `${bossName()}'s floor` : n > FLOORS ? `Deep B${n}` : `B${n}`
  const line = [extra.trim(), map.modifier ? MOD_LINE[map.modifier] : '', sunny() ? "Castform's sunshine reaches down here." : ''].filter(Boolean).join(' ')
  hud.querySelector('.dg-title')?.remove()
  const el = document.createElement('div')
  el.className = 'dg-title'
  el.innerHTML = `<p class="dg-title-name">${hand.name}</p><p class="dg-title-floor">${big}</p>${line ? `<p class="dg-title-line">${line}</p>` : ''}`
  hud.append(el)
  setTimeout(() => el.classList.add('show'), 30)
  setTimeout(() => el.classList.remove('show'), 3200)
  setTimeout(() => el.remove(), 4400)
  toastKeep = performance.now() + 3600 // hints wait until the title has gone
}
/** The line on arriving at floor n: its name, and its modifier. */
function arrival(n: number, extra = '') {
  if (isExplore() && !test) return n === FLOORS ? `${hand.name}: the heart of it.` : `${hand.name}, clearing ${n}.${extra}${map.modifier ? ` ${MOD_LINE[map.modifier]}` : ''}`
  if (n === FLOORS && !test) return `${hand.name}: ${bossName()}'s floor.`
  const mod = map.modifier ? ` ${MOD_LINE[map.modifier]}` : ''
  return `${hand.name} B${n}.${extra}${mod}`
}
async function loadFloor(n: number, atExit = false) {
  map = floorMap(n)
  baked = bakeMap(map)
  field = new Int16Array(0)
  fieldAt = -1
  const need = new Set<number>(map.entities.filter((e) => e.dex).map((e) => e.dex!))
  // the caged Pokémon is the host's choice, not the map's
  if (map.entities.some((e) => e.kind === 'prison') && run.prisonDex) need.add(run.prisonDex)
  await Promise.all([...need].filter((d) => !species.has(d)).map(async (d) => species.set(d, await loadSpecies(manifest, String(d).padStart(4, '0')))))
  const start = map.entities.find((e) => e.kind === 'start') ?? { x: 2, y: 2 }
  // the stairs you came down are the way back up; coming up, you step out of the stairs below
  const exitE = map.entities.find((e) => e.kind === 'exit' || e.kind === 'stairs')
  const arrive = atExit && exitE ? { x: exitE.x, y: exitE.y } : start
  upAt = n > 1 ? { x: start.x * TILE + 8, y: start.y * TILE + 10 } : null
  leftUp = atExit
  leftDown = !atExit
  party.forEach((p, i) => {
    // up to eight in co-op: two rows, each spot moved onto open ground
    const spot = openNear(arrive.x * TILE + 8 + ((i % 4) - 1.5) * 12, arrive.y * TILE + 10 + Math.floor(i / 4) * 10)
    p.x = spot.x
    p.y = spot.y
    p.sleep = 0
    p.dash = 0
    p.stuck = 0
  })
  const mk = (e: Entity) => {
    const a = makeActor('foe', e.dex!, e.level ?? 10, species.get(e.dex!)!, game.species(e.dex!)?.types ?? ['normal'], game.name(e.dex!), e.x * TILE + 8, e.y * TILE + 12, e.kind === 'boss', e.kind === 'miniboss')
    // a pack (v3): its members wake together, and the leader is a small miniboss of its own line
    if (e.pack) a.pack = e.pack
    if (e.leader) {
      a.leader = true
      a.hp = a.maxHp = Math.round(a.maxHp * LEADER_HP)
      a.atk *= LEADER_ATK
    }
    return a
  }
  const beaten = new Set(run.beaten ?? [])
  foes = map.entities
    .map((e, i) => ({ e, i }))
    .filter(({ e, i }) => (e.kind === 'enemy' || e.kind === 'boss' || e.kind === 'miniboss') && e.dex && species.get(e.dex) && !beaten.has(`${n}:${i}`))
    .map(({ e, i }) => {
      const a = mk(e)
      a.eid = `${n}:${i}`
      return a
    })
  // a monster house's sleepers; Restless: everything is up and about
  for (const f of foes) {
    if (map.special?.kind === 'house' && !f.boss && !f.mini && insideRoom(f)) f.house = true
    if (map.modifier === 'restless' && !f.boss) {
      f.awake = true
      f.roam = true
    }
  }
  // co-op (review 2 B7): enemies scale with how many Pokémon came in, not how many players;
  // three is a solo party. The boss gets 15% on top, since a crowd melts it fastest.
  if (coop) {
    const k = Math.max(1, party.length / 3)
    for (const f of foes) f.hp = f.maxHp = Math.round(f.maxHp * k * (f.boss ? 1.15 : 1))
  }
  const ex = map.entities.find((e) => e.kind === 'exit' || e.kind === 'stairs')
  exit = ex ? { x: ex.x * TILE + 8, y: ex.y * TILE + 8 } : null
  bossDown = !foes.some((f) => f.boss)
  floorExtras(n)
  const spots: { kind: 'pot' | 'chest'; x: number; y: number; big?: boolean; free?: boolean; holdsKey?: boolean }[] = map.entities
    .filter((e) => e.kind === 'pot' || e.kind === 'chest')
    .map((e) => ({ kind: e.kind as 'pot' | 'chest', x: e.x * TILE + 8, y: e.y * TILE + 10, big: e.big, free: e.free, holdsKey: e.holdsKey }))
  // review 2 B10: the boss floor gets a few pots of its own
  if (map === hand && !test) spots.push(...bossFloorPots(start), ...bossFloorSupplies(start))
  things = spots.map((t, i) => {
    const key = `${n}:${i}`
    return { ...t, key, open: !!run.opened?.includes(key) }
  })
  shots = []
  warnings = []
  hudKey = ''
}
/** Two supply chests on the boss floor, further in than the pots (2026-11-18). */
function bossFloorSupplies(start: { x: number; y: number }) {
  const pots = bossFloorPots(start)
  return bossFloorPots(start, 9)
    .filter((p) => pots.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > 24))
    .slice(0, 2)
    .map((p) => ({ ...p, kind: 'chest' as const, free: true }))
}
/** Three pots on the boss floor, on open ground a few steps from the start, the same each time for a run. */
function bossFloorPots(start: { x: number; y: number }, salt = 0) {
  const out: { kind: 'pot'; x: number; y: number }[] = []
  let seed = (run.seed + salt * 7919) % 2147483647 || 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let tries = 0; tries < 400 && out.length < 3; tries++) {
    const tx = start.x + Math.round((rnd() - 0.5) * 16)
    const ty = start.y + Math.round((rnd() - 0.5) * 12)
    const x = tx * TILE + 8
    const y = ty * TILE + 10
    if (Math.abs(tx - start.x) + Math.abs(ty - start.y) < 3 || !canStand(x, y)) continue
    if (out.some((o) => Math.hypot(o.x - x, o.y - y) < 40)) continue
    out.push({ kind: 'pot', x, y })
  }
  return out
}
/** Load a floor; if it fails, say so instead of freezing (the run is saved at the stairs). */
async function loadSafely(n: number, atExit = false) {
  try {
    await loadFloor(n, atExit)
    return true
  } catch (err) {
    console.error(err)
    state = 'busy'
    view.style.opacity = '1'
    message('<p>This floor could not load.</p><p class="dg-dim">Your run is saved at the last stairs.</p>', [
      { label: 'Try again', gold: true, run: () => location.reload() },
      { label: 'Back to the island', run: home },
    ])
    return false
  }
}
let stepping = false
async function downstairs() {
  if (stepping) return
  stepping = true
  state = 'busy'
  // the stairs (review 2 B10): heal everyone by half, wake anyone fainted (at a third), save the run
  for (const p of party) {
    if (p.dead) {
      p.dead = false
      p.fade = 0
      p.hp = Math.round(p.maxHp / 3)
    } else p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp / 2))
  }
  run.floor++
  saveRun()
  if (mode === 'host' && guests.size) net?.sendEvent({ kind: 'floor', floor: run.floor, level: run.deepLevel })
  view.style.transition = 'opacity .35s ease'
  view.style.opacity = '0'
  await new Promise((r) => setTimeout(r, 380))
  if (!(await loadSafely(run.floor))) return
  view.style.opacity = '1'
  titleCard(run.floor, run.floor === FLOORS + 1 ? `The deep floors, at about Lv${run.deepLevel}.` : mode === 'solo' ? 'The stairs saved your run.' : '')
  floorHints()
  state = 'play'
  stepping = false
}
/** After a clear of a gate already beaten once: three deeper floors (L10). No EXP. */
function goDeeper() {
  hud.querySelectorAll('.dg-msg').forEach((m) => m.remove())
  run.deepLevel = Math.max(1, Math.max(...party.map((p) => p.level)) - 5)
  run.over = false
  void downstairs()
}

// ---------- co-op: the guest ----------
const actors = new Map<number, Actor>() // guest: everyone the host has told us about
const loadingSp = new Set<number>()
function loadSp(dex: number) {
  if (species.has(dex) || loadingSp.has(dex)) return
  loadingSp.add(dex)
  void loadSpecies(manifest, String(dex).padStart(4, '0')).then((sp) => species.set(dex, sp))
}
/** The guest builds the same floor from the shared seed; the host's snapshots fill it. */
async function guestFloor(n: number, atExit = false) {
  run.floor = n
  map = floorMap(n)
  baked = bakeMap(map)
  upAt = null // only the host decides the stairs
  leftUp = atExit
  const need = new Set<number>(map.entities.filter((e) => e.dex).map((e) => e.dex!))
  await Promise.all([...need].filter((d) => !species.has(d)).map(async (d) => species.set(d, await loadSpecies(manifest, String(d).padStart(4, '0')))))
  const ex = map.entities.find((e) => e.kind === 'exit' || e.kind === 'stairs')
  exit = ex ? { x: ex.x * TILE + 8, y: ex.y * TILE + 8 } : null
  floorExtras(n)
  // the host's next snapshot moves everyone (our lead included) to the new floor
  const me = actors.get(guestLeadId)
  if (me) me.tx = undefined
  hudKey = ''
}
let snapsIn = 0
let snapsUsed = 0
function applySnap(raw: Snap) {
  snapsIn++
  heardAt = performance.now()
  const s = raw as unknown as {
    a: [number, number, number, number, number, number, number, number, number, number, number, string, number, number, number, number][]
    s: [number, number, string][]
    w: [number, number, number, number, number, number, number, number, string, number][]
    r: [number, number, number, string, number][]
    p: [number, number, string, number, string][]
    tr: [number, number, number][]
    th: [number, number, number, number, number][]
    bd: number
    it: Items
    f: number
    sh: number
    bk?: number[][]
    lv?: number
    sr?: number
    sw?: number
    bo?: [number, number, number][]
    sl?: [number, number][]
    gl?: number
    fp?: [number, number, number, number][]
    pz?: [number, number, number] | 0
    ky?: number
    mc?: number[][]
    bm?: [number, number, number, number, number, string, number][]
  }
  if (!map || !run || s.f !== run.floor) return
  snapsUsed++
  const seen = new Set<number>()
  for (const [id, you, dex, x, y, dir, hp, maxHp, fl, level, kind, name, fade, cd1, cd2, awake] of s.a) {
    let a = actors.get(id)
    if (!a) {
      const sp = species.get(dex)
      if (!sp) {
        loadSp(dex)
        continue
      }
      // our own Pokémon know the four we chose (Start.moves); a friend's draw no buttons here
      a = makeActor(you ? 'you' : 'foe', dex, level, sp, game.species(dex)?.types ?? ['normal'], name, x, y, kind === 1, kind === 2, guestMoves.get(id))
      a.id = id
      actors.set(id, a)
    }
    if (a.dex !== dex && species.get(dex)) {
      a.dex = dex
      a.sp = species.get(dex)!
    }
    const mineLead = id === guestLeadId
    // our own lead moves here; only a big jump (a new floor) comes from the host
    if (!mineLead || a.tx === undefined || Math.hypot(a.x - x, a.y - y) > 64) {
      if (mineLead || a.tx === undefined) {
        a.x = x
        a.y = y
      }
      a.tx = x
      a.ty = y
      if (!mineLead) a.dir = dir
    }
    a.hp = hp
    a.maxHp = maxHp
    if (!mineLead) a.moving = !!(fl & 1)
    if (fl & 2) a.hop = Math.max(a.hop, 0.15)
    if (fl & 4) {
      // a guest hears the host's hits as they arrive (one knock per hit, at a follower's level)
      if (a.hurt <= 0 && !you && !a.dead) hitSound(0.45)
      a.hurt = Math.max(a.hurt, 0.1)
    }
    a.dead = !!(fl & 8)
    a.sleep = fl & 16 ? 0.2 : 0
    if (!mineLead && fl & 32) a.dash = 0.05
    if (fl & 64) a.lunge = Math.max(a.lunge, 0.15)
    a.guard = fl & 128 ? 0.1 : 0
    a.wind = fl & (256 | 2048) ? 0.1 : 0
    a.windMult = fl & 2048 ? 2 : 1
    a.brace = fl & 512 ? 0.1 : 0
    a.hide = fl & 1024 ? 0.1 : 0
    a.fade = fade
    if (you) {
      // an older host sends only two cooldowns here; `mc` below carries all four
      a.mcd[0] = cd1
      if (a.mcd.length > 1) a.mcd[1] = cd2
    } else {
      a.cd1 = cd1
      a.cd2 = cd2
    }
    a.burn = fl & 4096 ? 0.1 : 0
    a.poison = fl & 8192 ? 0.1 : 0
    a.para = fl & 16384 ? 0.1 : 0
    a.slow = fl & 32768 ? 0.1 : 0
    a.frozen = fl & 65536 ? 0.1 : 0
    a.buff = fl & 131072 ? 0.1 : 0
    a.ward = fl & 262144 ? 0.1 : 0
    a.awake = !!awake
    seen.add(id)
  }
  for (const id of [...actors.keys()]) if (!seen.has(id)) actors.delete(id)
  for (const [id, ...cds] of s.mc ?? []) {
    const a = actors.get(id)
    if (a) cds.forEach((c, i) => i < a.mcd.length && (a.mcd[i] = c))
  }
  beams = (s.bm ?? []).map(([x, y, x2, y2, w, col, t]) => ({ x, y, x2, y2, w, col, t }))
  party = [...actors.values()].filter((a) => a.side === 'you')
  foes = [...actors.values()].filter((a) => a.side === 'foe')
  lead = Math.max(0, party.findIndex((a) => a.id === guestLeadId))
  const someone = party[0]
  shots = someone ? s.s.map(([x, y, type]) => ({ x, y, vx: 0, vy: 0, side: 'you' as const, from: someone, mult: 1, type, life: 1 })) : []
  warnings = s.w.map(([k, x, y, r, x2, y2, t, at, col, r0]) => ({ kind: WKINDS[k] ?? 'circle', x, y, r, r0, x2, y2, t, at, col, land: () => {} }))
  rings.length = 0
  for (const [x, y, max, col, t] of s.r) rings.push({ x, y, r: 0, max, col, t })
  pops = s.p.map(([x, y, text, t, col]) => ({ x, y, text, t, col }))
  s.tr.forEach(([t, cd, used], i) => {
    if (traps[i]) Object.assign(traps[i], { t, cd, used: !!used })
  })
  things = s.th.map(([chest, open, big, x, y], i) => ({ kind: chest ? ('chest' as const) : ('pot' as const), free: chest === 2, holdsKey: chest === 3, open: !!open, big: !!big, x, y, key: String(i) }))
  // the cage: who is in it, and its calm moment played here from its start
  if (prison && s.pz) {
    const [dex, st, level] = s.pz
    if (dex && dex !== prison.dex) {
      prison.dex = dex
      loadSp(dex)
    }
    prison.level = level
    if (st === 1 && prison.state === 0) prison.t = 0
    if (st > prison.state) prison.state = st as Prison['state']
  }
  const key = !!s.ky
  if (key && !hasKey) {
    const me = actors.get(guestLeadId)
    const chest = things.find((t) => t.holdsKey)
    toast(keyLine(!!me && !!chest && dist(me, chest) < 24), false, 4200)
  }
  hasKey = key
  bossDown = !!s.bd
  run.items = s.it
  shake = Math.max(shake, s.sh)
  // shut doors and gates block the guest's own lead too
  s.bk?.forEach((shut, i) => {
    const b = blocks[i]
    if (!b) return
    for (const t of b.tiles) setShut(b, t, shut.includes(t))
  })
  if (lever) lever.on = !!s.lv
  if (shrine) shrine.used = !!s.sr
  if (floorSwitch) floorSwitch.on = !!s.sw
  boulders = (s.bo ?? []).map(([x, y, spin]) => ({ x, y, dx: 0, dy: 0, left: 0, hit: new Set<number>(), spin }))
  for (const [k, at] of [...slick]) if (at !== Infinity) slick.delete(k)
  for (const [k, left] of s.sl ?? []) slick.set(k, time + left)
  glow = s.gl ?? 0
  firePools = someone ? (s.fp ?? []).map(([x, y, r, left]) => ({ x, y, r, until: time + left, tick: 1, from: someone })) : []
}
let inputAt = 0
let heldAt = 0 // guest: when a held move key was last sent
let watchingSaid = false // guest: told that all of ours are down
function guestUpdate(dt: number) {
  time += dt
  shake = Math.max(0, shake - dt)
  for (const a of actors.values()) {
    a.t += dt
    a.hurt = Math.max(0, a.hurt - dt)
    a.hop = Math.max(0, a.hop - dt)
    a.dash = Math.max(0, a.dash - dt)
    a.dashCd -= dt
    a.lunge = Math.max(0, a.lunge - dt)
    // our own cooldowns run down here between snapshots, so the move strip fills smoothly
    for (let i = 0; i < a.mcd.length; i++) a.mcd[i] = Math.max(0, a.mcd[i] - dt)
    if (a.id !== guestLeadId && a.tx !== undefined && a.ty !== undefined) {
      // others ease toward where the host says they are
      const k = Math.min(1, dt * 12)
      a.x += (a.tx - a.x) * k
      a.y += (a.ty! - a.y) * k
    }
  }
  for (const r of rings) r.t += dt
  for (const p of pops) p.t += dt
  for (const b of beams) b.t += dt
  for (const w of warnings) w.t = Math.min(w.at, w.t + dt)
  tickPrison(dt)
  tickFloorLife(dt)
  if (actors.get(guestLeadId)?.dead) switchGuestLead()
  const me = actors.get(guestLeadId)
  if (state !== 'play' || !me || me.dead) {
    // all of ours are down and we are watching: keep telling the host we are here. Going quiet
    // made the host decide we had left after 25 seconds and hand our Pokémon to its AI (Paul,
    // 2026-12-07: "said that they left the dungeon while they were actually watching")
    if (run && state === 'play' && me && time - inputAt > 1) {
      inputAt = time
      net?.sendInput({ id: me.id, floor: run.floor, x: Math.round(me.x), y: Math.round(me.y), dir: me.dir, moving: false, acts: [] }, hostPeer || undefined)
    }
    if (run && state === 'play' && me?.dead && !watchingSaid) {
      watchingSaid = true
      toast('Both of yours are down. You are watching your friend until the stairs or a Reviver Seed wakes them.', false, 5200)
    }
    renderHud()
    return
  }
  watchingSaid = false
  let mx = 0
  let my = 0
  if (keys.has('a') || keys.has('arrowleft')) mx--
  if (keys.has('d') || keys.has('arrowright')) mx++
  if (keys.has('w') || keys.has('arrowup')) my--
  if (keys.has('s') || keys.has('arrowdown')) my++
  if (me.sleep > 0) mx = my = 0
  if (me.dash > 0) {
    move(me, me.dashDir[0] * 230 * dt, me.dashDir[1] * 230 * dt)
    me.moving = true
  } else {
    me.moving = !!(mx || my)
    if (me.moving) {
      const k = (64 * dt) / Math.hypot(mx, my)
      walk(me, mx * k, my * k, dt)
      me.dashDir = [mx / Math.hypot(mx, my), my / Math.hypot(mx, my)]
    } else walk(me, 0, 0, dt)
  }
  // a held move key: ask the host again whenever that move is ready (it stays quiet if nothing is in reach)
  if (time - heldAt > 0.15)
    for (let i = 0; i < 4; i++)
      if (keys.has(String(i + 1)) && (me.mcd[i] ?? 0) <= 0) {
        guestActs.push(`h${i + 1}`)
        heldAt = time
      }
  // the shrine's prompt, for our own lead (the host runs the trade)
  if (shrine && !shrine.used) {
    const near = dist(me, shrine) < 12
    if (near && !shrine.told) toast(run.items.oran >= 2 ? 'A shrine. Press F to trade 2 Oran Berries for a Reviver Seed.' : 'A shrine. It asks for 2 Oran Berries.')
    shrine.told = near
  }
  // after a new floor, wait for the host to place us before sending positions again
  if (time - inputAt > 1 / 20 && me.tx !== undefined) {
    inputAt = time
    net?.sendInput({ id: guestLeadId, floor: run.floor, x: Math.round(me.x), y: Math.round(me.y), dir: me.dir, moving: me.moving, acts: guestActs.splice(0) }, hostPeer || undefined)
  }
  renderHud()
}

// ---------- drawing ----------
const scratch = document.createElement('canvas')
/**
 * How much smaller a big Pokémon is drawn down here (Paul, 2026-12-07: Lapras's sprite "was just
 * bigger than all of the other pokemon in the dungeon"). The sprites are drawn at their own size,
 * and a few, like Lapras at 43 px across, dwarf the rest at about 28. Anything wider than BIG_W is
 * drawn down to it. Bosses and minibosses keep their size: looming is their job.
 */
const BIG_W = 32
function sizeOf(a: Actor) {
  if (a.boss || a.mini) return 1
  const b = bodyBox(a.dex, a.sp.anims.Idle)
  const w = b.r - b.l
  return w > BIG_W ? BIG_W / w : 1
}
/**
 * One frame of a sheet shrunk by k, made once and kept. A nearest-neighbour shrink at a fraction
 * like 0.74 keeps some rows and columns of pixels and drops others, which doubled Lapras's outline
 * in places and broke it in others: "too pixelated and glitchy" (Paul, 2026-12-07). A smooth shrink
 * muddies the colours instead. Here each new pixel takes the one colour that covers most of its
 * area in the original, so the sprite keeps its own palette, its outline stays one pixel wide and
 * unbroken, and nothing is half see-through.
 */
const shrunk = new WeakMap<CanvasImageSource, Map<string, HTMLCanvasElement>>()
const readback = document.createElement('canvas')
function shrunkFrame(anim: Species['anims']['Idle'], f: number, row: number, k: number) {
  let byImg = shrunk.get(anim.img)
  if (!byImg) shrunk.set(anim.img, (byImg = new Map()))
  const key = `${f},${row},${k},${anim.w},${anim.h}`
  const hit = byImg.get(key)
  if (hit) return hit
  const sw = anim.w
  const sh = anim.h
  readback.width = sw
  readback.height = sh
  const rg = readback.getContext('2d', { willReadFrequently: true })!
  rg.clearRect(0, 0, sw, sh)
  rg.drawImage(anim.img, f * sw, row * sh, sw, sh, 0, 0, sw, sh)
  const sd = rg.getImageData(0, 0, sw, sh).data
  const c = document.createElement('canvas')
  const w = (c.width = Math.max(1, Math.round(sw * k)))
  const h = (c.height = Math.max(1, Math.round(sh * k)))
  const cg = c.getContext('2d')!
  const out = cg.createImageData(w, h)
  const fx = sw / w
  const fy = sh / h
  const weight = new Map<number, number>()
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      weight.clear()
      const x0 = x * fx
      const x1 = x0 + fx
      const y0 = y * fy
      const y1 = y0 + fy
      for (let sy = Math.floor(y0); sy < Math.min(sh, Math.ceil(y1)); sy++) {
        const oy = Math.min(y1, sy + 1) - Math.max(y0, sy)
        for (let sx = Math.floor(x0); sx < Math.min(sw, Math.ceil(x1)); sx++) {
          const ox = Math.min(x1, sx + 1) - Math.max(x0, sx)
          const i = (sy * sw + sx) * 4
          // clear counts a touch less, so a thin part of the body is not eaten away
          const clear = sd[i + 3] < 128
          const key = clear ? -1 : (sd[i] << 16) | (sd[i + 1] << 8) | sd[i + 2]
          weight.set(key, (weight.get(key) ?? 0) + ox * oy * (clear ? 0.9 : 1))
        }
      }
      let best = -1
      let most = -1
      for (const [kk, v] of weight) if (v > most) (most = v), (best = kk)
      const j = (y * w + x) * 4
      if (best >= 0) {
        out.data[j] = (best >> 16) & 255
        out.data[j + 1] = (best >> 8) & 255
        out.data[j + 2] = best & 255
        out.data[j + 3] = 255
      }
    }
  cg.putImageData(out, 0, 0)
  byImg.set(key, c)
  return c
}
/** drawFrame at a scale, foot point fixed. */
function drawFrameAt(g: CanvasRenderingContext2D, anim: Species['anims']['Idle'], f: number, dir: number, x: number, y: number, k: number) {
  if (k === 1) return drawFrame(g, anim, f, dir, x, y)
  const row = anim.rows === 1 ? 0 : dir % anim.rows
  g.imageSmoothingEnabled = false
  g.drawImage(shrunkFrame(anim, f, row, k), Math.round(x - anim.ax * k), Math.round(y - anim.ay * k))
}
function drawActor(g: CanvasRenderingContext2D, a: Actor, cx: number, cy: number) {
  const k = sizeOf(a)
  const A = a.sp.anims
  const anim = a.dead || a.sleep > 0 ? A.Sleep ?? A.Idle : a.hop > 0 && A.Hop ? A.Hop : a.moving ? A.Walk : A.Idle
  const t = a.hop > 0 ? 0.3 - a.hop : a.moving ? a.t * (a.dash > 0 ? 2 : 0.8) : a.t
  const f = frameAt(anim, t, a.hop <= 0)
  // a melee lunge: a short step toward where it faces, and back
  // a wind-up draws it back a step before it lets go (the tell)
  const lk = a.lunge > 0 ? Math.sin((1 - a.lunge / 0.2) * Math.PI) * 5 : a.wind > 0 ? -2 : 0
  const [ux, uy] = DIRV[a.dir] ?? [0, 1]
  const x = a.x - cx + Math.round(ux * lk)
  const y = a.y - cy + Math.round(uy * lk * 0.7)
  // a faded phantom is only a faint shape
  g.globalAlpha = a.hide > 0 ? 0.14 : 1 - a.fade * 0.85
  g.fillStyle = 'rgba(0,0,0,0.35)'
  g.fillRect(Math.round(x - 6), Math.round(y - 1), 12, 2)
  if (a.hurt > 0 || a.dash > 0 || a.guard > 0 || a.wind > 0 || a.brace > 0 || a.frozen > 0) {
    scratch.width = Math.max(1, Math.round(anim.w * k))
    scratch.height = Math.max(1, Math.round(anim.h * k))
    const sg = scratch.getContext('2d')!
    drawFrameAt(sg, anim, f, a.dir, anim.ax * k, anim.ay * k, k)
    sg.globalCompositeOperation = 'source-atop'
    sg.fillStyle =
      a.hurt > 0
        ? 'rgba(255,255,255,0.8)'
        : a.dash > 0
          ? 'rgba(200,230,255,0.5)'
          : a.frozen > 0
            ? 'rgba(180,235,255,0.6)'
            : a.brace > 0
            ? 'rgba(150,175,225,0.45)'
            : a.wind > 0
              ? a.windMult > 1.35
                ? 'rgba(255,200,120,0.5)' // a charged shot or a Lick: a stronger glow
                : 'rgba(255,170,130,0.32)'
              : 'rgba(255,236,190,0.35)'
    sg.fillRect(0, 0, anim.w, anim.h)
    g.imageSmoothingEnabled = false
    g.drawImage(scratch, Math.round(x - anim.ax * k), Math.round(y - anim.ay * k))
  } else drawFrameAt(g, anim, f, a.dir, x, y, k)
  // a status shows as a small mark over its head, in the status's colour, pulsing slowly
  // your side shows a support move's lift (orange) and guard (pale blue) the same way (v3)
  if (!a.dead) {
    const marks = (a.side === 'foe' ? [a.burn > 0 && '#ff9a50', a.poison > 0 && '#c070e8', a.para > 0 && '#ffe040', (a.slow > 0 || a.frozen > 0) && '#80c8ff'] : [a.buff > 0 && '#ff8a40', a.ward > 0 && '#a8d8ff']).filter(Boolean) as string[]
    const top = Math.round(y - anim.ay * k - 3)
    marks.forEach((c, i) => {
      g.globalAlpha = 0.65 + 0.35 * Math.sin(a.t * 3 + i)
      g.fillStyle = c
      g.fillRect(Math.round(x - marks.length * 2 + i * 4), top, 3, 3)
    })
  }
  g.globalAlpha = 1
  return { anim, f, k }
}
/**
 * A health bar over the head of the Pokémon you steer (Paul, 2026-12-04: "easy to know how much
 * health your pokemon that you are using has"). Only yours has one, so the floor stays calm: 22 px
 * wide, ringed in its own darkest tone, green to amber to red, with a pale sliver of the damage
 * just taken that drains away.
 */
const HP_TONES: [string, string, string][] = [
  ['#1c4a18', '#3f9c34', '#8ce06a'], // healthy
  ['#5a4408', '#d8a018', '#ffe070'], // hurt
  ['#5a1410', '#d03028', '#ff8878'], // low
]
let ghostHp = 1 // the pale sliver behind the bar, easing down toward the real value
function drawLeadHealth(g: CanvasRenderingContext2D, cx: number, cy: number) {
  const me = ownLead()
  if (!me || me.dead || state === 'intro') return
  const k = Math.max(0, Math.min(1, me.hp / me.maxHp))
  ghostHp = k > ghostHp ? k : Math.max(k, ghostHp - 0.012)
  const W = 22
  const H = 3
  // just above the sprite's head, clamped so it never leaves the view
  const x = Math.round(me.x - cx - W / 2)
  const y = Math.max(2, Math.round(me.y - cy - Math.min(34, me.sp.anims.Idle.ay + 4)))
  const tone = HP_TONES[k > 0.5 ? 0 : k > 0.2 ? 1 : 2]
  g.fillStyle = 'rgba(12,16,24,0.55)'
  g.fillRect(x - 1, y - 1, W + 2, H + 2)
  g.fillStyle = tone[0]
  g.fillRect(x, y, W, H)
  if (ghostHp > k) {
    g.fillStyle = 'rgba(255,245,230,0.6)'
    g.fillRect(x, y, Math.round(W * ghostHp), H)
  }
  g.fillStyle = tone[1]
  g.fillRect(x, y, Math.round(W * k), H)
  g.fillStyle = tone[2]
  g.fillRect(x, y, Math.round(W * k), 1)
}
// sprite rows: 0 down, 1 down-right, 2 right … 7 down-left
const DIRV: [number, number][] = [[0, 1], [0.7, 0.7], [1, 0], [0.7, -0.7], [0, -1], [-0.7, -0.7], [-1, 0], [-0.7, 0.7]]
/**
 * A trap, painted in art.ts (2026-12-01): spikes in a steel plate that rise through their cycle,
 * a puffball cluster that sags while it recovers, a red gem that goes dull once tripped, and a
 * grooved plate showing the boulder's line. Slick ice is drawn with the ground (drawGround).
 */
function drawTrap(g: CanvasRenderingContext2D, tr: Trap, cx: number, cy: number) {
  const x = Math.round(tr.x - cx)
  const y = Math.round(tr.y - cy)
  if (tr.kind === 'spikes') {
    const ph = tr.t % SPIKE_CYCLE
    const up = ph > SPIKE_CYCLE - 0.6
    const rising = !up && ph > SPIKE_CYCLE - 1.0
    drawTrapArt(g, 'spikes', up ? 'up' : rising ? 'rise' : 'down', map.theme, x, y)
  } else if (tr.kind === 'spores' || tr.kind === 'boulders') drawTrapArt(g, tr.kind, tr.cd > 0 ? 'spent' : 'ready', map.theme, x, y, tr.dir)
  else if (tr.kind === 'alarm') drawTrapArt(g, 'alarm', tr.used ? 'spent' : 'ready', map.theme, x, y)
}
/**
 * The floor underfoot, drawn before the light: the slow life of water and lava (drifting glints,
 * swells and the odd ember), the torches' flames, a Flooded floor's shallows, fire pools and
 * slick ice. All of it moves slowly; nothing flashes.
 */
function drawGround(g: CanvasRenderingContext2D, cx: number, cy: number) {
  const x0 = Math.floor(cx / TILE)
  const y0 = Math.floor(cy / TILE)
  const x1 = x0 + Math.ceil(VW / TILE)
  const y1 = y0 + Math.ceil(VH / TILE)
  drawLiquidLife(g, x0, y0, x1, y1, cx, cy, (tx, ty) => baked.at(tx, ty) === T.Water, map.theme === 'volcano', time)
  // each torch's flame leans and settles on its own beat (the post and bowl are in the floor)
  for (const p of map.props) {
    if (p.kind !== 'torch' || p.x < x0 - 1 || p.x > x1 || p.y < y0 - 1 || p.y > y1 + 1) continue
    g.drawImage(flameFrame(Math.floor(time * 4.5 + p.x * 1.7 + p.y * 2.3)), p.x * TILE + 5 - cx, p.y * TILE - 3 - cy)
  }
  if (map.wet?.length) {
    const inWet = (tx: number, ty: number) => (walkableTile(baked.at(tx, ty)) || baked.at(tx, ty) === T.Water) && map.wet!.some((r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h)
    g.drawImage(wetLayer(map, map.w, map.h, inWet), cx, cy, VW, VH, 0, 0, VW, VH)
    drawLiquidLife(g, x0, y0, x1, y1, cx, cy, inWet, false, time + 1.7)
  }
  for (const fp of firePools) {
    // a burning patch: a dark scorch with a slow orange shimmer, fading out at the end
    const k = Math.min(1, (fp.until - time) / 0.8)
    const x = fp.x - cx
    const y = fp.y - cy - 2
    g.globalAlpha = 0.55 * k
    g.fillStyle = '#5a1a08'
    g.beginPath()
    g.ellipse(x, y, fp.r, fp.r * 0.6, 0, 0, Math.PI * 2)
    g.fill()
    g.globalAlpha = (0.45 + 0.15 * Math.sin(time * 4 + fp.x)) * k
    g.fillStyle = '#ff7a2a'
    g.beginPath()
    g.ellipse(x, y, fp.r * 0.75, fp.r * 0.45, 0, 0, Math.PI * 2)
    g.fill()
    g.globalAlpha = 1
  }
  for (const [k, at] of slick) {
    if (at <= time) continue
    const tx = k % map.w
    const ty = (k - tx) / map.w
    if (tx < x0 - 1 || ty < y0 - 1 || tx > x0 + VW / TILE + 1 || ty > y0 + VH / TILE + 1) continue
    const px = tx * TILE - cx
    const py = ty * TILE - cy
    const fade = at === Infinity ? 1 : Math.min(1, (at - time) / 1.5)
    // a glassy sheet with reflections, rimmed where the patch ends, so it reads on any floor
    const on = (x: number, y: number) => (slick.get(y * map.w + x) ?? 0) > time
    const edges = (on(tx, ty - 1) ? 0 : 1) | (on(tx + 1, ty) ? 0 : 2) | (on(tx, ty + 1) ? 0 : 4) | (on(tx - 1, ty) ? 0 : 8)
    g.globalAlpha = fade
    g.drawImage(slickTile(edges), px, py)
    g.globalAlpha = 1
  }
}
/** Shut doors and gates, the lever, the shrine and rolling boulders: drawn over traps, before the light. */
function drawFixtures(g: CanvasRenderingContext2D, cx: number, cy: number) {
  // shut doors (stone slabs) and gates (iron bars), rising as they close
  for (const b of blocks)
    for (const i of b.closed) {
      const tx = i % map.w
      const ty = (i - tx) / map.w
      const px = tx * TILE - cx
      const py = ty * TILE - cy
      const h = Math.round(TILE * Math.min(1, b.t / 0.3))
      if (b.kind === 'door') drawDoor(g, px, py, h, map.theme)
      else drawGate(g, px, py, h)
    }
  if (lever) {
    const a = leverArt(map.theme, lever.on)
    g.drawImage(a.img, Math.round(lever.x - cx - a.ax), Math.round(lever.y - cy - a.ay))
  }
  if (shrine) {
    const a = shrineArt(map.theme, shrine.used)
    g.drawImage(a.img, Math.round(shrine.x - cx - a.ax), Math.round(shrine.y - cy - a.ay))
  }
  // a boulder's cracks turn as it rolls
  for (const b of boulders) drawBoulder(g, Math.round(b.x - cx), Math.round(b.y - cy), b.spin / 7, map.theme)
}
/**
 * A pot, chest, big chest, supply crate or the iron key chest (art.ts, 2026-12-01): clay with a
 * cream band, wood with gold bands and a lock, a red-lacquered big chest with a gem, pine with rope,
 * steel with a brass lock. Opened, a pot lies broken and a chest stands with its lid up.
 */
function drawThing(g: CanvasRenderingContext2D, th: Thing, cx: number, cy: number) {
  const kind = th.kind === 'pot' ? 'pot' : th.holdsKey ? 'iron' : th.free ? 'crate' : th.big ? 'big' : 'chest'
  drawThingArt(g, kind, th.open, Math.round(th.x - cx), Math.round(th.y - cy))
}
/** How far a Pokémon's body reaches from its foot (left, right, top), from its first Idle frame. */
const bodyBoxes = new Map<number, { l: number; r: number; t: number }>()
function bodyBox(dex: number, a: Species['anims']['Idle']) {
  const known = bodyBoxes.get(dex)
  if (known) return known
  const c = document.createElement('canvas')
  c.width = a.w
  c.height = a.h
  const g = c.getContext('2d', { willReadFrequently: true })!
  drawFrame(g, a, 0, 0, a.ax, a.ay)
  const d = g.getImageData(0, 0, a.w, a.h).data
  let x0 = a.w
  let x1 = -1
  let y0 = a.h
  for (let y = 0; y < a.h; y++)
    for (let x = 0; x < a.w; x++)
      if (d[(y * a.w + x) * 4 + 3] > 40) {
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
      }
  if (x1 < 0) return { l: -8, r: 8, t: -16 } // not decoded yet: try again next frame
  const b = { l: x0 - a.ax, r: x1 + 1 - a.ax, t: y0 - a.ay }
  bodyBoxes.set(dex, b)
  return b
}
const ease = (k: number) => {
  const c = Math.max(0, Math.min(1, k))
  return c * c * (3 - 2 * c)
}
/**
 * The caged Pokémon (2026-11-30): iron bars on a stone slab in the caves, lashed poles outdoors,
 * in the theme's own tones with a brass lock. It never fights. Freed, the bars slide up into the
 * top beam, it hops, then fades away toward the island with a few slow sparkles.
 */
function drawPrison(g: CanvasRenderingContext2D, p: Prison, cx: number, cy: number) {
  const sp = species.get(p.dex)
  const px = Math.round(p.x - cx)
  const py = Math.round(p.y - cy)
  // a box seen from above and in front, sized to the Pokémon (art.ts draws its layers)
  const cage = cageBox(px, py, sp ? bodyBox(p.dex, sp.anims.Idle) : { l: -8, r: 8, t: -16 })
  const hw = cage.W / 2
  const k = p.state === 0 ? 0 : p.state === 2 ? 1 : ease(p.t / 0.6) // the front bars sliding up
  const rect = (c: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  drawCageBack(g, cage, map.theme)
  // the Pokémon: it watches whoever comes near, hops when the cage opens, then fades away
  const me = viewTarget()
  if (sp && p.state !== 2) {
    const A = sp.anims
    const near = me && dist(me, p) < 90
    const dir = near ? dirFrom(me!.x - p.x, me!.y - p.y) : 0
    // two small hops of its own (PMD's Hop leaps far too high for a cage), then it rises and fades
    const hop = p.state === 1 && p.t > 0.6 && p.t < 1.4 ? Math.round(Math.abs(Math.sin(((p.t - 0.6) / 0.8) * Math.PI * 2)) * 3) : 0
    const anim = A.Idle
    const f = frameAt(anim, time + p.x * 0.01)
    const lift = p.state === 1 ? hop + Math.round(ease((p.t - 1.3) / 1.5) * 6) : 0
    const alpha = p.state === 1 ? 1 - ease((p.t - 1.3) / 1.5) : 1
    g.globalAlpha = alpha
    ng.globalAlpha = alpha
    g.fillStyle = 'rgba(0,0,0,0.3)'
    g.fillRect(px - 6, py - 1, 12, 2)
    drawFrame(g, anim, f, dir, px, py - lift)
    drawFrame(ng, { ...anim, img: normalMapFor(anim.img) as unknown as HTMLImageElement }, f, dir, px, py - lift)
    g.globalAlpha = 1
    ng.globalAlpha = 1
  }
  // the roof, the front bars (sliding up into the beam as it opens), rails, posts, rope or rivets
  drawCageFront(g, cage, map.theme, k)
  // the brass padlock hanging on the bottom rail, dropping away as it opens
  if (p.state === 0 || (p.state === 1 && p.t < 0.45)) drawCageLock(g, px, cage.Fb, p.state === 1 ? ease(p.t / 0.45) : 0)
  // a few slow sparkles rising as it leaves
  if (p.state === 1)
    for (let i = 0; i < 7; i++) {
      const ph = (p.t - 1.1 - i * 0.16) / 1.3
      if (ph <= 0 || ph >= 1) continue
      g.globalAlpha = 1 - ph
      rect(i % 2 ? '#fff4c8' : '#f8f8f8', Math.round(px + Math.sin(i * 2.3) * (hw - 3)), Math.round(py - 10 - Math.cos(i * 1.7) * 6 - ph * 16), 1, 1)
      g.globalAlpha = 1
    }
}
function render() {
  const me = viewTarget()
  if (!me || !baked) return
  minimap()
  const sx = shake > 0 ? Math.round((Math.random() - 0.5) * 4) : 0
  const sy = shake > 0 ? Math.round((Math.random() - 0.5) * 3) : 0
  const cx = Math.round(Math.max(0, Math.min(map.w * TILE - VW, me.x - VW / 2))) + sx
  const cy = Math.round(Math.max(0, Math.min(map.h * TILE - VH, me.y - VH / 2))) + sy
  fg.globalCompositeOperation = 'source-over'
  fg.fillStyle = '#07080a'
  fg.fillRect(0, 0, VW, VH)
  fg.drawImage(baked.color, cx, cy, VW, VH, 0, 0, VW, VH)
  ng.drawImage(baked.normal, cx, cy, VW, VH, 0, 0, VW, VH)
  // the way on: stairs on B1 to B3 (glowing once unguarded), the exit on the last floor (once the boss is down)
  const exitOpen = !!exit && !sealedNow() && (map === hand ? bossDown : !foes.some((f) => f.mini && !f.dead))
  if (exit) drawStairs(fg, Math.round(exit.x - cx), Math.round(exit.y - cy), exitOpen, map.theme)
  // sealed stairs (v3): a stone slab lies over them until the switch is pressed
  if (exit && sealedNow()) drawDoor(fg, Math.round(exit.x - cx - 8), Math.round(exit.y - cy - 8), 16, map.theme)
  // the way back up (2026-12-04): the same stone stairwell, marked with a gold chevron pointing up
  if (upAt) {
    const ux = Math.round(upAt.x - cx)
    const uy = Math.round(upAt.y - cy)
    drawStairs(fg, ux, uy - 2, true, map.theme)
    fg.fillStyle = '#c08a28'
    for (let r = 0; r < 4; r++) fg.fillRect(ux - r, uy - 14 + r, 1, 1), fg.fillRect(ux + r, uy - 14 + r, 1, 1)
    fg.fillStyle = '#f8d060'
    for (let r = 0; r < 4; r++) fg.fillRect(ux - r, uy - 15 + r, 1, 1), fg.fillRect(ux + r, uy - 15 + r, 1, 1)
  }
  // Kecleon's rug lies on the floor in front of the stall
  if (shop) fg.drawImage(shopRug(5, 3), (shop.tx - 2) * TILE - cx, (shop.ty + 1) * TILE - cy)
  // traps and things are lit like the floor, so in the dark you only see them near light
  drawGround(fg, cx, cy)
  for (const tr of traps) drawTrap(fg, tr, cx, cy)
  for (const th of things) drawThing(fg, th, cx, cy)
  if (floorSwitch) drawSwitch(fg, floorSwitch.x - cx, floorSwitch.y - cy, floorSwitch.on, map.theme, time)
  drawFixtures(fg, cx, cy)
  // Pokémon and trees in one depth order, so you walk behind a tree rather than over it; a tree
  // that hides one of your Pokémon turns see-through (2026-11-18, Paul)
  const items: { y: number; draw: () => void }[] = []
  for (const a of [...foes, ...party]) {
    if (a.dead && a.fade >= 1) continue
    if (a.x < cx - 40 || a.x > cx + VW + 40 || a.y < cy - 40 || a.y > cy + VH + 60) continue
    items.push({
      y: a.y,
      draw: () => {
        const { anim, f, k } = drawActor(fg, a, cx, cy)
        drawFrameAt(ng, { ...anim, img: normalMapFor(anim.img) as unknown as HTMLImageElement }, f, a.dir, a.x - cx, a.y - cy, k)
      },
    })
  }
  const pz = prison
  if (pz && pz.x > cx - 40 && pz.x < cx + VW + 40 && pz.y > cy - 20 && pz.y < cy + VH + 60) items.push({ y: pz.y, draw: () => drawPrison(fg, pz, cx, cy) })
  floorLifeItems(items, cx, cy)
  for (const t of baked.tall) {
    const x = Math.round(t.x - cx)
    const y = Math.round(t.y - cy)
    if (x > VW || y > VH || x + t.img.width < 0 || y + t.img.height < 0) continue
    items.push({
      y: t.foot,
      draw: () => {
        const hides = party.some((p) => !p.dead && p.y < t.foot && p.y > t.y + 6 && p.x > t.x + 4 && p.x < t.x + t.img.width - 4)
        fg.globalAlpha = hides ? 0.5 : 1
        fg.drawImage(t.img, x, y)
        fg.globalAlpha = 1
        ng.drawImage(normalMapFor(t.img), x, y)
      },
    })
  }
  for (const it of items.sort((a, b) => a.y - b.y)) it.draw()
  drawLeadHealth(fg, cx, cy)
  for (const s of shots) {
    fg.fillStyle = COL[s.type] ?? '#fff'
    fg.fillRect(Math.round(s.x - cx - 2), Math.round(s.y - cy - 2), 4, 4)
    fg.fillStyle = '#fff'
    fg.fillRect(Math.round(s.x - cx - 1), Math.round(s.y - cy - 1), 2, 2)
  }
  // light: the map's torches and crystals, a lantern the lead carries, fire types, flying fire
  // Fog shortens every light's reach; a won fight brightens the lantern for a few seconds
  const fog = map.modifier === 'fog' ? 0.7 : 1
  const gk = glowK()
  const lights: Light[] = []
  for (const l of baked.lights) if (l.x > cx - l.r && l.x < cx + VW + l.r && l.y > cy - l.r && l.y < cy + VH + l.r) lights.push({ ...l, r: l.r * fog, x: l.x - cx, y: l.y - cy, power: l.power * (0.94 + 0.06 * Math.sin(time * 3 + l.x)) })
  if (shrine && !shrine.used) lights.push({ x: shrine.x - cx, y: shrine.y - cy - 10, z: 14, r: 34, color: [0.75, 1, 0.85], power: 1.1 })
  // the cage opening: a soft warm light, half a second to rise and two to settle
  if (prison?.state === 1) {
    const t = prison.t
    const k = t < 0.5 ? ease(t / 0.5) : 1 - ease((t - 0.5) / 2.3)
    if (k > 0) lights.push({ x: prison.x - cx, y: prison.y - cy - 12, z: 16, r: 64, color: [1, 0.94, 0.8], power: 1.5 * k })
  }
  // open stairs glow softly from below, so the way on reads across a dark room
  if (exit && exitOpen) lights.push({ x: exit.x - cx, y: exit.y - cy - 2, z: 6, r: 30, color: [1, 0.82, 0.5], power: 0.9 })
  // only the lantern and fire light a dark room; the lantern is warm and wide, its colour the place's
  // own (2026-12-01, Paul: the caves were "too dark and murky")
  const sky = themeLight(map)
  // Castform's sunshine: the whole floor is brighter and warmer for its hour
  if (sunny()) sky.ambient = [Math.min(1, sky.ambient[0] * 1.28 + 0.08), Math.min(1, sky.ambient[1] * 1.22 + 0.06), Math.min(1, sky.ambient[2] * 1.08 + 0.02)]
  const own: Light[] = [{ x: me.x - cx, y: me.y - cy - 10, z: 22, r: (sky.reach + 36 * gk) * (fog < 1 ? 0.65 : 1), color: sky.lantern, power: sky.power + 0.3 * gk }]
  for (const a of [...party, ...foes]) if (!a.dead && a.types.includes('fire')) own.push({ x: a.x - cx, y: a.y - cy - 8, z: 12, r: 40, color: [1, 0.6, 0.3], power: 1.1 })
  for (const s of shots) if (s.type === 'fire') own.push({ x: s.x - cx, y: s.y - cy, z: 8, r: 22, color: [1, 0.6, 0.3], power: 1.2 })
  for (const fp of firePools) own.push({ x: fp.x - cx, y: fp.y - cy - 4, z: 8, r: 34, color: [1, 0.5, 0.2], power: 1.0 * Math.min(1, (fp.until - time) / 0.8) })
  for (const s of shots) if (s.type === 'electric') lights.push({ x: s.x - cx, y: s.y - cy, z: 8, r: 22, color: [1, 0.95, 0.5], power: 1.2 })
  // outdoors there is no light pass at all: the explorations are in daylight, graded per place
  // (2026-11-18, Paul: the caves' lantern light was still on outside, and the beach should be
  // brighter, in warm sun)
  if (OUTDOOR[map.theme]) {
    sunlight(fg, map.theme)
    if (sunny()) sunlight(fg, 'shore') // Castform's sun on top: the warm wash of the beach
    return afterLight(cx, cy)
  }
  const dark = map.special?.kind === 'dark' ? map.special : null
  const dx0 = dark ? (dark.x - 1) * TILE - cx : 0
  const dy0 = dark ? (dark.y - 1) * TILE - cy : 0
  const seesDark = dark && dx0 < VW && dy0 < VH && dx0 + (dark.w + 2) * TILE > 0 && dy0 + (dark.h + 2) * TILE > 0
  if (seesDark) {
    dfg.globalCompositeOperation = 'copy'
    dfg.drawImage(frame, 0, 0)
    dng.globalCompositeOperation = 'copy'
    dng.drawImage(ncv, 0, 0)
  }
  applyLighting(fg, ng, sky.ambient, [...lights, ...own])
  if (seesDark) {
    applyLighting(dfg, dng, [0.02, 0.02, 0.04], own)
    fg.save()
    fg.beginPath()
    fg.rect(dx0, dy0, (dark!.w + 2) * TILE, (dark!.h + 2) * TILE)
    fg.clip()
    fg.drawImage(dcv, 0, 0)
    fg.restore()
  }
  if (blackout > 0) {
    // Phantom Force: near black, fading in and out, with a small glow left round the one you steer
    const k = Math.min(1, blackout / 0.4, (5 - blackout) / 0.4 + 0.15)
    const mx = me.x - cx
    const my = me.y - cy - 8
    const gr = fg.createRadialGradient(mx, my, 8, mx, my, 34)
    gr.addColorStop(0, 'rgba(6, 4, 12, 0)')
    gr.addColorStop(1, `rgba(6, 4, 12, ${0.94 * k})`)
    fg.fillStyle = gr
    fg.fillRect(0, 0, VW, VH)
  }
  afterLight(cx, cy)
}
/**
 * Daylight for the surface explorations (2026-11-18): no lights or lantern, just a grade for the
 * place. The shore is warm and bright with a soft sun from the top-left; the meadow is clear and
 * a little warm; the snowy woods bright and cool.
 */
const SUN: Record<string, { tint: string; a: number; sun: string; sunA: number }> = {
  shore: { tint: '#ffcf70', a: 0.3, sun: '#fff0c0', sunA: 0.42 },
  meadow: { tint: '#ffe8b0', a: 0.12, sun: '#fff8e0', sunA: 0.26 },
  snowwood: { tint: '#e8f4ff', a: 0.06, sun: '#ffffff', sunA: 0.18 },
}
function sunlight(g: CanvasRenderingContext2D, theme: string) {
  const s = SUN[theme]
  if (!s) return
  g.save()
  // a warm wash over everything, then a soft brightening from the top-left where the sun is
  g.globalCompositeOperation = 'soft-light'
  g.globalAlpha = s.a
  g.fillStyle = s.tint
  g.fillRect(0, 0, VW, VH)
  g.globalCompositeOperation = 'screen'
  const sun = g.createRadialGradient(-VW * 0.1, -VH * 0.2, 10, -VW * 0.1, -VH * 0.2, VW * 1.15)
  sun.addColorStop(0, s.sun)
  sun.addColorStop(1, 'rgba(0,0,0,0)')
  g.globalAlpha = s.sunA
  g.fillStyle = sun
  g.fillRect(0, 0, VW, VH)
  g.restore()
}
// ---------- the red outlines (v3) ----------
/**
 * Every enemy attack is drawn first as a red outline of exactly where it lands (Dungeon v3,
 * 2026-12-01, Paul: "a really brief indicator/heads up ... so that you can get out of range").
 * The shape is laid down pixel by pixel from the same tests that land the hit (inOval for a
 * circle or a ring, the distance to a segment for a lane), so it is crisp at game scale and
 * honest: a dark edge, a FireRed red line inside it, a faint red body, and a stronger red that
 * fills out from the attacker (a lane) or the middle (a circle) as it charges. When the fill
 * reaches the edge, it lands. The Perish Song's safe ring keeps its green.
 */
interface WarnShape {
  x0: number
  y0: number
  w: number
  h: number
  k: Float32Array // each pixel's place in the fill, 0 to 1 (-1 outside)
  edge: Uint8Array // 1 the dark edge, 2 the bright line inside it
  cv: HTMLCanvasElement
  g: CanvasRenderingContext2D
  img: ImageData
  px: Uint32Array
  step: number // the fill step last painted
  used: number
}
const warnShapes = new Map<string, WarnShape>()
/** A colour as one little-endian RGBA word for ImageData. */
const rgba = (hex: string, a: number) => ((Math.round(a * 255) << 24) | (parseInt(hex.slice(5, 7), 16) << 16) | (parseInt(hex.slice(3, 5), 16) << 8) | parseInt(hex.slice(1, 3), 16)) >>> 0
const WARN_INK = {
  red: { edge: rgba('#5c1408', 1), line: rgba('#f04028', 1), body: rgba('#f04028', 0.14), fill: rgba('#f04028', 0.5) },
  safe: { edge: rgba('#18502a', 1), line: rgba('#80e878', 1), body: rgba('#80e878', 0.14), fill: rgba('#80e878', 0.34) },
}
function warnShape(w: Warning): WarnShape {
  const key = `${w.kind}|${Math.round(w.x)}|${Math.round(w.y)}|${w.r}|${w.r0 ?? 0}|${Math.round(w.x2 ?? 0)}|${Math.round(w.y2 ?? 0)}`
  const had = warnShapes.get(key)
  if (had) {
    had.used = time
    return had
  }
  const lane = w.kind === 'lane'
  const x0 = Math.floor((lane ? Math.min(w.x, w.x2!) : w.x) - w.r - 2)
  const x1 = Math.ceil((lane ? Math.max(w.x, w.x2!) : w.x) + w.r + 2)
  const y0 = Math.floor((lane ? Math.min(w.y, w.y2!) - w.r : w.y - w.r * 0.6) - 2)
  const y1 = Math.ceil((lane ? Math.max(w.y, w.y2!) + w.r : w.y + w.r * 0.6) + 2)
  const W = Math.max(1, x1 - x0)
  const H = Math.max(1, y1 - y0)
  const k = new Float32Array(W * H).fill(-1)
  const dx = (w.x2 ?? w.x) - w.x
  const dy = (w.y2 ?? w.y) - w.y
  const L2 = dx * dx + dy * dy || 1
  const r0 = w.r0 ?? 0
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const px = x0 + i + 0.5
      const py = y0 + j + 0.5
      let v = -1
      if (lane) {
        const t = Math.max(0, Math.min(1, ((px - w.x) * dx + (py - w.y) * dy) / L2))
        if (Math.hypot(px - (w.x + dx * t), py - (w.y + dy * t)) < w.r) v = t
      } else {
        const e = Math.hypot((px - w.x) / w.r, (py - w.y) / (w.r * 0.6)) // 0 in the middle, 1 at the edge
        if (w.kind === 'ring') {
          if (e < 1 && e * w.r >= r0) v = (e * w.r - r0) / (w.r - r0 || 1)
        } else if (e < 1) v = e
      }
      k[j * W + i] = v
    }
  const inside = (i: number, j: number) => i >= 0 && j >= 0 && i < W && j < H && k[j * W + i] >= 0
  const edge = new Uint8Array(W * H)
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) if (inside(i, j) && (!inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1))) edge[j * W + i] = 1
  const isEdge = (i: number, j: number) => i >= 0 && j >= 0 && i < W && j < H && edge[j * W + i] === 1
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) if (inside(i, j) && !edge[j * W + i] && (isEdge(i - 1, j) || isEdge(i + 1, j) || isEdge(i, j - 1) || isEdge(i, j + 1))) edge[j * W + i] = 2
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')!
  const img = g.createImageData(W, H)
  const s: WarnShape = { x0, y0, w: W, h: H, k, edge, cv, g, img, px: new Uint32Array(img.data.buffer), step: -1, used: time }
  warnShapes.set(key, s)
  return s
}
function drawWarnings(cx: number, cy: number) {
  for (const w of warnings) {
    const s = warnShape(w)
    const step = Math.round(Math.min(1, w.t / w.at) * 48)
    if (step !== s.step) {
      s.step = step
      const ink = w.kind === 'safe' ? WARN_INK.safe : WARN_INK.red
      const prog = step / 48
      for (let i = 0; i < s.k.length; i++) {
        const v = s.k[i]
        s.px[i] = v < 0 ? 0 : s.edge[i] === 1 ? ink.edge : s.edge[i] === 2 ? ink.line : v <= prog ? ink.fill : ink.body
      }
      s.g.putImageData(s.img, 0, 0)
    }
    fg.drawImage(s.cv, s.x0 - cx, s.y0 - cy)
  }
  for (const [key, s] of warnShapes) if (time - s.used > 1) warnShapes.delete(key)
}
/** Your side's lanes: a streak of the move's colour, narrowing as it fades. */
function drawBeams(cx: number, cy: number) {
  for (const b of beams) {
    const k = b.t / BEAM_LIFE
    if (k >= 1) continue
    const len = Math.hypot(b.x2 - b.x, b.y2 - b.y) || 1
    const ux = (b.x2 - b.x) / len
    const uy = (b.y2 - b.y) / len
    const wide = Math.max(1, Math.round(b.w * 1.4 * (1 - k)))
    fg.globalAlpha = 0.55 * (1 - k)
    fg.fillStyle = b.col
    for (let s = 0; s <= len; s += 2) fg.fillRect(Math.round(b.x + ux * s - cx - wide / 2), Math.round(b.y + uy * s - cy - 6 - wide / 2), wide, wide)
    fg.globalAlpha = 0.9 * (1 - k)
    fg.fillStyle = '#ffffff'
    for (let s = 0; s <= len; s += 1) fg.fillRect(Math.round(b.x + ux * s - cx), Math.round(b.y + uy * s - cy - 6), 1, 1)
    fg.globalAlpha = 1
  }
}
/** Everything drawn over the light: warnings, bursts, HP bars, numbers. */
function afterLight(cx: number, cy: number) {
  // drawn after the light, so they always read: warnings, bursts, HP bars, numbers
  drawWarnings(cx, cy)
  drawBeams(cx, cy)
  for (const r of rings) {
    const k = r.t / 0.5
    if (k >= 1) continue
    fg.strokeStyle = r.col
    fg.globalAlpha = 1 - k
    fg.lineWidth = 2
    fg.beginPath()
    fg.ellipse(r.x - cx, r.y - cy, r.max * k, r.max * k * 0.6, 0, 0, Math.PI * 2)
    fg.stroke()
    fg.globalAlpha = 1
  }
  for (const f of foes) {
    if (f.dead || !f.awake || f.boss) continue
    const x = Math.round(f.x - cx - 8)
    const y = Math.round(f.y - cy - Math.min(f.sp.anims.Idle.ay, 30) - 4)
    fg.fillStyle = '#202020'
    fg.fillRect(x, y, 16, 3)
    const p = f.hp / f.maxHp
    fg.fillStyle = f.mini ? '#f8a040' : p > 0.5 ? '#58d058' : p > 0.2 ? '#f8c838' : '#f05040'
    fg.fillRect(x + 1, y + 1, Math.round(14 * p), 1)
  }
  fg.font = '8px "Island Digits", "Press Start 2P", monospace'
  fg.textAlign = 'center'
  for (const p of pops) {
    if (!p.text) continue
    const y = p.y - cy - p.t * 14
    fg.globalAlpha = Math.min(1, 1.6 - p.t * 1.4)
    fg.fillStyle = '#101010'
    fg.fillText(p.text, p.x - cx + 1, y + 1)
    fg.fillStyle = p.col
    fg.fillText(p.text, p.x - cx, y)
    fg.globalAlpha = 1
  }
  vg.imageSmoothingEnabled = false
  vg.drawImage(frame, 0, 0)
}

// ---------- HUD ----------
let toastTimer = 0
let toastKeep = 0 // an important line (a boss phase, the stairs) isn't covered by a minor one
function toast(t: string, minor = false, ms = 2600) {
  const el = hud.querySelector<HTMLElement>('.dg-toast')
  if (!el) return
  if (minor && performance.now() < toastKeep) return
  if (!minor) toastKeep = performance.now() + Math.min(2000, ms - 600)
  el.textContent = t
  el.classList.add('show')
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => el.classList.remove('show'), ms)
}
/**
 * First-time hints (2026-11-18, Paul: onboarding for the first dungeon). Each is shown once ever,
 * queued so one never covers another, and held a little longer than a normal line.
 */
const hints: string[] = []
function hint(id: string, text: string) {
  if (test || mode === 'guest') return
  const sv = latest()
  if (sv.tips?.includes(`dg:${id}`)) return
  sv.tips = [...(sv.tips ?? []), `dg:${id}`]
  game.persist()
  hints.push(text)
}
function showHints() {
  if (hints.length && performance.now() > toastKeep + 900) toast(hints.shift()!, false, 4800)
}
/** The hints for a floor you just arrived on. */
function floorHints() {
  if (foes.some((f) => f.mini && !f.dead)) hint('mini', 'A strong Pokémon guards the stairs. Beat it to go down.')
  if (map.sealed) hint('switch', 'The stairs on this floor are sealed. Step on its switch to open them.')
  if (sunny()) hint('sun', 'In the sun, fire moves hit harder and water moves hit softer. That goes for both sides.')
  if (map === hand && !isExplore()) hint('boss', `${bossName()} is ahead. Watch for its warnings and save your berries for the fight.`)
}
const hpClass = (p: number) => (p > 0.5 ? '' : p > 0.2 ? 'mid' : 'low')
/** A small brass key for the items box, pixel for pixel, ringed in its darkest tone. */
const KEY_ICON =
  '<svg class="dg-key-icon" viewBox="0 0 9 5" width="9" height="5" shape-rendering="crispEdges" aria-hidden="true">' +
  '<path fill="#6a4410" d="M1 0h3v1H1zM0 1h9v3H0zM1 4h3v1H1zM6 4h3v1H6z"/>' +
  '<path fill="#f8d060" d="M1 1h3v3H1zM4 2h4v1H4z"/><path fill="#c89838" d="M7 3h1v1H7zM1 3h3v1H1z"/><path fill="#6a4410" d="M2 2h1v1H2z"/></svg>'
let hudKey = ''
function renderHud() {
  const me = party[lead]
  if (!me || !run) return
  const boss = foes.find((f) => f.boss || (f.mini && f.awake && !f.dead))
  const it = run.items
  syncMoves(me)
  const key = party.map((p) => `${Math.round(p.hp)}:${p.dead}:${p.level}`).join() + `|${lead}|${boss?.hp}:${boss?.awake}|${it.oran}${it.sitrus}${it.seed}${it.elixir}|${run.floor}|${party.length}|${hasKey}`
  if (key === hudKey) return
  hudKey = key
  // the party, then a small Tab key when there is someone to switch to (2026-11-18, Paul)
  hud.querySelector('.dg-party')!.innerHTML =
    party
      .map((p, i) => `<div class="dg-panel dg-mon${i === lead ? ' on' : ''}${p.dead ? ' out' : ''}"><img src="${portrait(p.dex)}" alt="" /><div class="nm"><p>${p.name} <em>Lv${p.level}</em></p><span class="hp"><i class="${hpClass(p.hp / p.maxHp)}" style="width:${(p.hp / p.maxHp) * 100}%"></i></span></div></div>`)
      .join('') + (party.filter((p) => !p.dead && isMine(p)).length > 1 ? '<span class="dg-tab" aria-label="Tab switches who you steer">Tab</span>' : '')
  const bossEl = hud.querySelector<HTMLElement>('.dg-boss')!
  bossEl.hidden = !boss || !boss.awake || boss.dead
  if (boss) bossEl.innerHTML = `<p>${boss.name} <span style="color:#707070">Lv${boss.level}</span></p><span class="hp"><i class="${hpClass(boss.hp / boss.maxHp)}" style="width:${(boss.hp / boss.maxHp) * 100}%"></i></span>`
  const mod = map.modifier ? `<p class="dg-dim">${{ fog: 'Fog', flooded: 'Flooded', restless: 'Restless', echo: 'Echo', rich: 'Rich' }[map.modifier]}</p>` : ''
  hud.querySelector('.dg-floor')!.innerHTML = `<p>${isExplore() ? (map === hand ? 'The heart' : `Clearing ${run.floor}`) : map === hand ? 'Boss floor' : `B${run.floor}`}</p>${mod}`
  // the cage's key, while the room holds it (it never leaves this floor)
  const keyRow = hasKey ? `<p class="dg-key">${KEY_ICON}Cage key</p>` : ''
  hud.querySelector('.dg-items')!.innerHTML = `<p><b>Q</b> Berries ${it.oran}${it.sitrus ? ` +${it.sitrus}` : ''}</p><p><b>E</b> Elixirs ${it.elixir}</p><p><b>R</b> Seeds ${it.seed}</p>${keyRow}`
}
/**
 * The move strip (v3): the four moves of the Pokémon you steer, each a button you can click as
 * well as press. A button carries its type's colour, the move's name and its reach word, and
 * fills back up from the left while it cools down. Against the nearest awake enemy, a
 * super-effective move gets a gold mark and a weak one a grey mark. The buttons are built once per lead
 * and then only restyled, so a click never lands on a button that was just replaced.
 */
let movesSig = ''
function syncMoves(me: Actor) {
  const box = hud.querySelector<HTMLElement>('.dg-moves')
  if (!box) return
  const sig = `${me.id}:${me.moves.map((m) => m.id).join()}`
  if (sig !== movesSig || !box.childElementCount) {
    movesSig = sig
    box.innerHTML = me.moves
      .map((m, i) => `<button class="dg-move-b" data-move="${i + 1}" style="--type:${COL[m.type] ?? '#a8a878'}"><b>${i + 1}</b><span class="nm">${m.name}</span><span class="rc">${reachWord(m)}</span><i></i></button>`)
      .join('')
  }
  const near = nearest(me, foes.filter((f) => f.awake && !f.dead), 130)
  box.querySelectorAll<HTMLElement>('.dg-move-b').forEach((b, i) => {
    const m = me.moves[i]
    if (!m) return
    const cd = me.mcd[i] ?? 0
    const eff = near && m.shape !== 'support' ? effectiveness(m.type, near.types) : 1
    b.classList.toggle('cooling', cd > 0)
    b.classList.toggle('up', eff > 1)
    b.classList.toggle('down', eff < 1)
    b.classList.toggle('far', i === missSlot && time - missAt < 0.35)
    const fill = cd > 0 ? `${Math.round((1 - cd / m.cd) * 100)}%` : '0%'
    const bar = b.querySelector('i')!
    if (bar.style.width !== fill) bar.style.width = fill
  })
}
// ---------- the minimap ----------
/**
 * The minimap (2026-11-30, Paul: "very simplified map outline, with indicators of items/pokemon,
 * also should have it be revealed as you go"). A small navy panel in the bottom-right corner shows
 * the floor's outline, filled in only where your own Pokémon have seen: a flood out to a few tiles
 * from each of them through open ground (never through rock), and the whole room once one walks
 * into it. It marks your party (your lead in gold), friends' Pokémon, the stairs, unopened pots,
 * chests and crates, the cage and its iron chest, and enemies only while you can see them. M makes
 * it big, then hides it, then brings it back; a click on it switches between small and big. A guest
 * reveals from its own Pokémon. The fog isn't saved: a continued run sees each floor afresh.
 */
type MiniMode = 'corner' | 'big' | 'off'
const MINI_KEY = 'island-dungeon-minimap'
let miniMode: MiniMode = 'corner'
try {
  const m = localStorage.getItem(MINI_KEY)
  if (m === 'corner' || m === 'big' || m === 'off') miniMode = m
} catch {}
const mini = document.createElement('canvas')
mini.className = 'dg-mini'
mini.hidden = true
const mg = mini.getContext('2d')!
const terrain = document.createElement('canvas') // the seen outline, redrawn only when more is seen
const tg = terrain.getContext('2d')!
let explored = new Uint8Array(0) // tiles ever seen on this floor
let seenNow = new Uint8Array(0) // tiles in sight right now
let floodSeen = new Uint8Array(0)
let fogMap: DungeonMap | null = null
let fogBox = { x0: 0, y0: 0, w: 1, h: 1 } // the part of the floor worth showing, in tiles
let fogRooms: { x: number; y: number; w: number; h: number }[] = []
let fogCount = 0
let fogDrawn = ''
let miniHinted = false
/** FireRed HUD tones; every mark is ringed in the darkest tone of its own colour. */
const MINI = {
  floor: '#a8d4f8',
  edge: '#1c3a60',
  water: '#4a8ad0',
  lava: '#e47040',
  grid: 'rgba(150,196,240,0.16)', // the map still to fill: a faint grid every 8 px
  rim: 'rgba(212,236,255,0.5)', // the lit top and left edge of the ground you have seen
  lead: ['#f8d060', '#a06820'],
  mine: ['#f8f8f8', '#2c4c70'],
  friend: ['#a8e8a0', '#2c6830'],
  foe: ['#f05040', '#781810'],
  pot: ['#e0a060', '#6a3a14'],
  chest: ['#d88a40', '#5a3010'],
  crate: ['#dcc088', '#5a4020'],
  key: ['#c0cce0', '#262c38'],
  stairs: ['#f8f8f8', '#0e1628'],
  switchOff: ['#78b8f8', '#1c3a60'],
  switchOn: ['#80e890', '#1e5a2a'],
  shop: ['#68c26a', '#2e1440'],
} as const
const seeThrough = (t: number) => walkableTile(t) || t === T.Water
/** How far your Pokémon see, in tiles: further in daylight, less in fog. */
const seeR = () => (OUTDOOR[map.theme] ? 10 : map.modifier === 'fog' ? 6 : 8)
/** Is this point in sight of your own Pokémon right now? */
function seenAt(x: number, y: number) {
  if (fogMap !== map) return false
  const tx = Math.floor(x / TILE)
  const ty = Math.floor(y / TILE)
  return tx >= 0 && ty >= 0 && tx < map.w && ty < map.h && seenNow[ty * map.w + tx] === 1
}
function resetFog() {
  fogMap = map
  const n = map.w * map.h
  explored = new Uint8Array(n)
  seenNow = new Uint8Array(n)
  floodSeen = new Uint8Array(n)
  fogCount = 0
  fogDrawn = ''
  let x0 = map.w
  let y0 = map.h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++)
      if (seeThrough(baked.at(x, y))) {
        x0 = Math.min(x0, x)
        y0 = Math.min(y0, y)
        x1 = Math.max(x1, x)
        y1 = Math.max(y1, y)
      }
  // one tile of rock all round, for the outline
  const bx0 = Math.max(0, x0 - 1)
  const by0 = Math.max(0, y0 - 1)
  fogBox = { x0: bx0, y0: by0, w: Math.max(1, Math.min(map.w, x1 + 2) - bx0), h: Math.max(1, Math.min(map.h, y1 + 2) - by0) }
  // rooms and caverns, not corridors (two tiles wide)
  fogRooms = map.pieces.filter((p) => (p.type === 'room' || p.type === 'cavern') && p.w >= 3 && p.h >= 3).map(({ x, y, w, h }) => ({ x, y, w, h }))
}
function see(i: number) {
  seenNow[i] = 1
  if (!explored[i]) {
    explored[i] = 1
    fogCount++
  }
}
/** What your own Pokémon see now, added to what they have seen. */
function reveal() {
  seenNow.fill(0)
  const w = map.w
  const R = seeR()
  const eyes = party.filter((p) => !p.dead && isMine(p))
  const vt = viewTarget()
  if (vt && !eyes.includes(vt)) eyes.push(vt)
  for (const e of eyes) {
    const ex = Math.floor(e.x / TILE)
    const ey = Math.floor(e.y / TILE)
    if (ex < 0 || ey < 0 || ex >= w || ey >= map.h) continue
    for (const r of fogRooms)
      if (ex >= r.x && ex < r.x + r.w && ey >= r.y && ey < r.y + r.h)
        for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (seeThrough(baked.at(x, y))) see(y * w + x)
    floodSeen.fill(0)
    const q = [ey * w + ex]
    floodSeen[q[0]] = 1
    for (let i = 0; i < q.length; i++) {
      const c = q[i]
      see(c)
      const cx = c % w
      const cy = (c - cx) / w
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx
        const ny = cy + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= map.h) continue
        const n = ny * w + nx
        if (floodSeen[n] || !seeThrough(baked.at(nx, ny)) || (nx - ex) ** 2 + (ny - ey) ** 2 > R * R) continue
        floodSeen[n] = 1
        q.push(n)
      }
    }
  }
}
/**
 * The seen ground: a pale fill, water and lava in their colours, and a dark line where it meets
 * rock. What is still unseen shows a faint grid, so the map reads as a frame waiting to be filled
 * rather than an empty box (2026-12-01, Paul: on Snorlax's floor it was "an empty dark box").
 */
function drawTerrain(P: number) {
  const { x0, y0, w, h } = fogBox
  terrain.width = w * P
  terrain.height = h * P
  tg.clearRect(0, 0, terrain.width, terrain.height)
  // the grid keeps to the floor's own tiles, so it never shifts under what is drawn on it
  tg.fillStyle = MINI.grid
  const step = 8
  for (let X = (step - ((x0 * P) % step)) % step; X < terrain.width; X += step) tg.fillRect(X, 0, 1, terrain.height)
  for (let Y = (step - ((y0 * P) % step)) % step; Y < terrain.height; Y += step) tg.fillRect(0, Y, terrain.width, 1)
  const lava = map.theme === 'volcano'
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      const i = y * map.w + x
      if (!explored[i]) continue
      const t = baked.at(x, y)
      if (!seeThrough(t)) continue
      tg.fillStyle = t === T.Water ? (lava ? MINI.lava : MINI.water) : MINI.floor
      tg.fillRect((x - x0) * P, (y - y0) * P, P, P)
      // on the big map, a lit line where the ground meets rock above it, so rooms read as hollows
      if (P >= 4 && !seeThrough(baked.at(x, y - 1))) {
        tg.fillStyle = MINI.rim
        tg.fillRect((x - x0) * P, (y - y0) * P, P, 1)
      }
    }
  tg.fillStyle = MINI.edge
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      if (!explored[y * map.w + x] || !seeThrough(baked.at(x, y))) continue
      const X = (x - x0) * P
      const Y = (y - y0) * P
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || seeThrough(baked.at(x + dx, y + dy))) continue
          const lx = dx < 0 ? X - 1 : dx > 0 ? X + P : X
          const ly = dy < 0 ? Y - 1 : dy > 0 ? Y + P : Y
          tg.fillRect(lx, ly, dx ? 1 : P, dy ? 1 : P)
        }
    }
}
/** Reveal, then draw the minimap (about ten times a second). */
function minimap() {
  if (!baked || !map) return
  if (fogMap !== map) resetFog()
  const now = performance.now()
  if (miniAt >= 0 && now - miniAt < 100) return
  miniAt = now
  if (state === 'play' || state === 'paused') reveal()
  if (!miniHinted && fogCount > 160) {
    miniHinted = true
    hint('map', 'The map in the corner fills in as you explore. Press M to make it bigger or hide it.')
  }
  mini.hidden = miniMode === 'off' || !(state === 'play' || state === 'paused')
  mini.classList.toggle('big', miniMode === 'big')
  if (mini.hidden) return
  const small = hudW < 480
  const P = miniMode === 'big' ? (small ? 2 : 4) : small ? 1 : 2
  // in a very small window the move strip spans the bottom, so the map sits just above it
  const strip = hud.querySelector<HTMLElement>('.dg-moves')
  mini.style.bottom = small && miniMode === 'corner' && strip ? `${strip.offsetHeight + 10}px` : ''
  const sig = `${fogCount}:${P}:${map.id}`
  if (sig !== fogDrawn) {
    fogDrawn = sig
    drawTerrain(P)
    mini.width = terrain.width
    mini.height = terrain.height
    mini.style.width = `${mini.width}px`
    mini.style.height = `${mini.height}px`
  }
  mg.clearRect(0, 0, mini.width, mini.height)
  mg.drawImage(terrain, 0, 0)
  const z = P >= 4 ? 2 : 1 // marks grow with the big map
  const tile = (x: number, y: number) => {
    const tx = Math.floor(x / TILE)
    const ty = Math.floor(y / TILE)
    return tx >= 0 && ty >= 0 && tx < map.w && ty < map.h ? ty * map.w + tx : -1
  }
  const known = (x: number, y: number) => explored[tile(x, y)] === 1
  /** A mark of w×h (times z) centred on a world point, ringed in its darkest tone. */
  const mark = (x: number, y: number, w: number, h: number, [fill, ring]: readonly [string, string]) => {
    const W = w * z
    const H = h * z
    const mx = Math.round((x / TILE - fogBox.x0) * P - W / 2)
    const my = Math.round((y / TILE - fogBox.y0) * P - H / 2)
    mg.fillStyle = ring
    mg.fillRect(mx - 1, my - 1, W + 2, H + 2)
    mg.fillStyle = fill
    mg.fillRect(mx, my, W, H)
    return { mx, my }
  }
  // the stairs (the way out on the last floor): a little flight of steps
  if (exit && known(exit.x, exit.y)) {
    const { mx, my } = mark(exit.x, exit.y, 4, 4, ['#202c48', MINI.stairs[1]])
    mg.fillStyle = MINI.stairs[0]
    for (let r = 0; r < 4; r++) mg.fillRect(mx + (3 - r) * z, my + r * z, (r + 1) * z, z)
  }
  for (const th of things) {
    if (th.open || !known(th.x, th.y - 4)) continue
    if (th.kind === 'pot') mark(th.x, th.y - 4, 2, 2, MINI.pot)
    else mark(th.x, th.y - 4, th.big ? 4 : 3, th.big ? 3 : 2, th.holdsKey ? MINI.key : th.free ? MINI.crate : MINI.chest)
  }
  // v3: the floor switch (blue, green once pressed) and Kecleon's stall
  if (floorSwitch && known(floorSwitch.x, floorSwitch.y)) mark(floorSwitch.x, floorSwitch.y, 2, 2, floorSwitch.on ? MINI.switchOn : MINI.switchOff)
  if (shop && known(shop.x, shop.y - 8)) mark(shop.x, shop.y - 8, 4, 3, MINI.shop)
  // the cage: grey bars round a pink captive, until it has gone home
  if (prison && prison.state !== 2 && known(prison.x, prison.y - 4)) {
    const { mx, my } = mark(prison.x, prison.y - 4, 3, 3, ['#c0cce0', '#262c38'])
    mg.fillStyle = '#f890b8'
    mg.fillRect(mx + z, my + z, z, 2 * z)
  }
  for (const f of foes) if (!f.dead && f.hide <= 0 && seenAt(f.x, f.y - 4)) mark(f.x, f.y - 4, 2, 2, MINI.foe)
  const me = party[lead]
  for (const p of party) if (!p.dead && p !== me) mark(p.x, p.y - 4, 2, 2, isMine(p) ? MINI.mine : MINI.friend)
  if (me && !me.dead) mark(me.x, me.y - 4, 3, 3, MINI.lead)
}
/** M: small, big, hidden, and back. A click on the map switches between small and big. */
function cycleMini(toggle = false) {
  miniMode = toggle ? (miniMode === 'big' ? 'corner' : 'big') : miniMode === 'corner' ? 'big' : miniMode === 'big' ? 'off' : 'corner'
  try {
    localStorage.setItem(MINI_KEY, miniMode)
  } catch {}
  miniAt = -1
  minimap()
}
mini.addEventListener('click', () => cycleMini(true))

function message(html: string, buttons: { label: string; gold?: boolean; run: () => void }[]) {
  const el = document.createElement('div')
  el.className = 'dg-panel dg-msg'
  el.innerHTML = `${html}<div class="dg-row">${buttons.map((b, i) => `<button class="dg-btn${b.gold ? ' gold' : ''}" data-i="${i}">${b.label}</button>`).join('')}</div>`
  el.addEventListener('click', (e) => {
    const i = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')?.dataset.i
    if (i == null) return
    el.remove()
    buttons[Number(i)].run()
  })
  hud.append(el)
  ;(el.querySelector('.dg-btn.gold') as HTMLElement | null)?.focus()
}
const home = () => {
  if (state === 'play' || state === 'paused') saveRun() // Continue picks up exactly here (review 2 D1)
  location.href = BASE
}
// closing the tab mid-floor keeps the run as it is, so Continue can't restore health or refill pots
addEventListener('pagehide', () => {
  if (state === 'play' || state === 'paused') saveRun()
})

function end(win: boolean) {
  if (state === 'won' || state === 'lost') return
  state = win ? 'won' : 'lost'
  sfx(win ? 'success' : 'fail')
  if (mode === 'host' && guests.size) net?.sendEvent({ kind: 'end', win })
  const found = foundHtml()
  // the deep floors (L10): the boss is already beaten, so the special catch still waits, win or lose
  if (run.floor > FLOORS) {
    const deep = deepDone ? undefined : run.deep
    if (deep && mode === 'solo') {
      run.over = true
      saveRun()
    } else clearRun()
    const text = win ? `<p>You climbed back out of the deep floors of ${hand.name}.</p>` : `<p>Your party was carried out of the deep floors of ${hand.name}.</p>`
    return message(text + found, [deep ? { label: 'Continue', gold: true, run: () => deepCatch(deep) } : { label: 'Back to the island', gold: true, run: home }])
  }
  // the special Pokémon is rescued from its cage during the run now (2026-12-01), so no throw after
  // the boss; an older saved run whose Pokémon was already waiting still gets its throw
  const deep = win && !test && !deepDone ? run.deep : undefined
  run.deep = deep
  if (deep && mode === 'solo') {
    run.over = true
    saveRun()
  } else clearRun()
  if (!win) {
    message(`<p>Your party was carried out of ${hand.name}.</p>${found}<p class="dg-dim">Your Pokémon keep the EXP they earned.</p>`, [
      { label: 'Try again', gold: true, run: () => location.reload() },
      { label: 'Back to the island', run: home },
    ])
    return
  }
  const boss = foes.find((f) => f.boss)
  // a clear with a friend counts toward Victini's wish on the Friend Island (2026-11-30)
  if (!test && (mode === 'guest' || (mode === 'host' && guests.size > 0))) {
    latest()
    game.friendIsland.coop++
    game.persist()
  }
  let text = isExplore() ? `<p>You explored ${hand.name}!</p>` : `<p>You cleared ${hand.name}!</p>`
  const g = run.gate
  if (g && latest().island === g && !game.save.guardians.includes(g)) {
    game.save.guardians.push(g)
    game.save.starPieces += 3
    game.persist()
    const joined = game.guardianJoins()
    const next = ISLANDS.find((i) => i.unlock?.from === g)
    text += `<p>${joined ? `${game.name(joined)} joins you. ` : ''}3 Star Pieces.${next ? ` One step closer to ${next.name}.` : ''}</p>`
  } else if (test) text += `<p class="dg-dim">Test play: nothing was saved.</p>`
  else if (boss) text += `<p>${boss.name} is beaten.</p>`
  text += found
  // L10: once the gate has been cleared, a run can go on to three deeper floors
  const deeper = !test && mode !== 'guest' && !!g && latest().guardians.includes(g)
  if (deeper) text += `<p class="dg-dim">Three deeper floors wait below, at about Lv${Math.max(1, Math.max(...party.map((p) => p.level)) - 5)}. They hold chests but give no EXP.</p>`
  const after = deep ? { label: 'Continue', gold: !deeper, run: () => deepCatch(deep) } : { label: 'Back to the island', gold: !deeper, run: home }
  message(text, [...(deeper ? [{ label: 'Go deeper', gold: true, run: goDeeper }] : []), after])
}
let deepDone = false // the special catch has been offered this page (so the deep floors can't offer it twice)
/** After a clear: something stirs in the deep, for one throw. */
function deepCatch(dex: number) {
  deepDone = true
  const name = game.name(dex)
  const done = () => {
    run.deep = undefined
    clearRun()
    home()
  }
  const thrown = () => {
    // one throw: it is spent the moment you throw, even if the tab closes before the result
    run.deep = undefined
    clearRun()
  }
  const have = BALLS.filter((b) => latest().balls[b.id] > 0)
  const odds = (b: Ball) => Math.round(game.deepChance(run.dungeon, b) * 100)
  const img = `<img class="dg-deep" src="${portrait(dex)}" alt="" />`
  if (!have.length) return message(`${img}<p>A wild ${name} looked out from the deep, then slipped away.</p><p class="dg-dim">You had no balls to throw.</p>`, [{ label: 'Back to the island', gold: true, run: done }])
  message(
    `${img}<p>Something stirs in the deep. A wild ${name} appeared!</p><p class="dg-dim">One throw.</p>`,
    [
      ...have.map((b) => ({
        label: `${b.name} ${odds(b.id)}%`,
        gold: b.id === have[have.length - 1].id,
        run: () => {
          thrown()
          latest()
          const res = game.throwDeep(run.dungeon, dex, b.id)
          if (res?.caught) {
            game.note('catch', `Caught ${name} deep in ${hand.name}.`, { dex })
            message(`${img}<p>Gotcha! ${name} was caught!</p>`, [{ label: 'Back to the island', gold: true, run: done }])
          } else message(`${img}<p>${name} broke free and slipped back into the deep.</p><p class="dg-dim">It will be a little easier next time.</p>`, [{ label: 'Back to the island', gold: true, run: done }])
        },
      })),
      { label: 'Leave it', run: done },
    ],
  )
}

// ---------- input ----------
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase()
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) e.preventDefault()
  keys.add(k)
  if (state === 'paused' && k === 'escape') return resume()
  if (menuOpen && k === 'escape') return closeMenu()
  if (state !== 'play') return
  const me = party[lead]
  if (k === 'escape') return pause()
  if (k === 'm' && !e.repeat) return cycleMini()
  // Tab switches among your own Pokémon only (review 2 D5: never a friend's)
  if (k === 'tab') {
    if (mode === 'guest') switchGuestLead()
    else
      for (let i = 1; i <= party.length; i++) {
        const j = (lead + i) % party.length
        if (!party[j].dead && isMine(party[j])) {
          lead = j
          break
        }
      }
    hudKey = ''
    return
  }
  if (mode === 'guest') {
    // the guest dashes here (it moves itself) and sends its presses to the host
    if (k === ' ' && me.dashCd <= 0 && me.sleep <= 0) {
      me.dash = 0.16
      me.dashCd = 1.2
      guestActs.push('dash')
    }
    // a held move key repeats from guestUpdate, so only a fresh press is sent here
    // F at Kecleon's shop or beside a talker is answered here; anything else goes to the host
    const gme = actors.get(guestLeadId)
    if (k === 'f' && !e.repeat && gme && useHere(gme)) return
    if (['1', '2', '3', '4', 'q', 'e', 'f', 'r'].includes(k) && !e.repeat) guestActs.push(k)
    // a jab with nobody in reach: its button flashes here at once (the host shows the note)
    const jab = me.moves[Number(k) - 1]
    if (jab?.shape === 'jab' && !e.repeat && !inReach(me, REACH[jab.reach], 2)) {
      missAt = time
      missSlot = Number(k) - 1
    }
    return
  }
  if (/^[1-4]$/.test(k) && e.repeat) return // update() keeps a held key going
  act(me, k === ' ' ? 'dash' : k)
})
/** A button press for one lead: dash, the two moves, a berry, an Elixir. */
function act(me: Actor, k: string) {
  if (me.sleep > 0 || me.dead) return
  if (k === 'dash' && me.dashCd <= 0) {
    me.dash = 0.16
    me.dashCd = 1.2
  }
  if (k === 'q') useBerry()
  if (k === 'e') useElixir()
  if (k === 'r') useSeed(me)
  if (k === 'f' && !useHere(me)) pray(me)
  // a guest bought something at Kecleon's shop with its own shells: the run's items are here
  if (k.startsWith('buy:')) {
    const id = k.slice(4) as keyof Items
    if (Object.prototype.hasOwnProperty.call(run.items, id)) {
      run.items[id]++
      hudKey = ''
      saveRun()
    }
  }
  // keys 1 to 4: its four moves ('h1' to 'h4' from a guest holding the key: quiet when nothing is in reach)
  const held = k[0] === 'h'
  const i = Number(held ? k.slice(1) : k) - 1
  if (i >= 0 && i < 4 && /^h?[1-4]$/.test(k)) useMove(me, i, null, held)
}
/** The first other living Pokémon of the same player as `me` (its own on the host, a guest's for a guest). */
function second(me: Actor): Actor | undefined {
  if (mode === 'guest') return party.find((p) => p !== me && !p.dead && mine.has(p.id))
  return party.find((p) => p !== me && !p.dead && (me.owner ? p.owner === me.owner : !p.owner && isMine(p)))
}
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()))
addEventListener('blur', () => keys.clear())
function pause() {
  // in co-op the game can't stop for everyone, so Esc opens a menu while play goes on (review 2 D4)
  if (mode !== 'solo') {
    menuOpen = true
    message('<p>Menu</p><p class="dg-dim">The game keeps going for your friends.</p>', [
      { label: 'Back to the game', gold: true, run: () => (menuOpen = false) },
      { label: 'Leave the dungeon', run: home },
    ])
    return
  }
  state = 'paused'
  sfx('pause')
  message('<p>Paused.</p><p class="dg-dim">Leaving keeps your run where it is.</p>', [
    { label: 'Resume', gold: true, run: resume },
    { label: 'Leave the dungeon', run: home },
  ])
}
function resume() {
  hud.querySelector('.dg-msg')?.remove()
  state = 'play'
  sfx('start')
}
function closeMenu() {
  hud.querySelector('.dg-msg')?.remove()
  menuOpen = false
}
/** Guest: steer your other Pokémon (Tab, or on its own when your lead faints). */
function switchGuestLead() {
  const next = [...mine].map((id) => actors.get(id)).find((a) => a && a.id !== guestLeadId && !a.dead)
  if (!next) return false
  guestLeadId = next.id
  next.tx = next.x // its position comes from the host's snapshots until we steer it
  next.ty = next.y
  hudKey = ''
  return true
}

// ---------- boot ----------
/** Your three strongest residents on this island go in (strongest leads). */
/**
 * Everyone who can go in (Paul, 2026-12-04: "you should be able to pick your Pokémon for a dungeon
 * from your entire list of Pokémon not just your party"), so a dungeon invite accepted on another
 * island still offers your strongest. Only a Pokémon away on a trip stays behind.
 */
function canGo() {
  return game.save.mons.filter((m) => game.roleOf(m.id) !== 'expedition')
}
function pickParty() {
  // the team you chose at the door (Paul, 2026-12-01: "be able to choose the Pokémon you bring"),
  // topped up with the strongest; the first leads
  const all = canGo()
  const chosen = chosenTeam().map((id) => all.find((m) => m.id === id)).filter((m): m is (typeof all)[number] => !!m)
  const rest = all.filter((m) => !chosen.includes(m)).sort((a, b) => b.level - a.level)
  return [...chosen, ...rest].slice(0, 3)
}
/**
 * Set by whichever lobby is up, so Done in the team or moves picker rebuilds that side in place.
 * Before 2026-12-04 both pickers called `location.reload()`, which dropped the WebRTC room: the host
 * changing its team kicked every guest out with "The host left and the run ended", and a guest
 * changing theirs left its Pokémon behind on the host.
 */
let onTeamChanged: (() => void) | null = null
/** True while the team or moves picker is up: a lobby must not redraw over it. */
let pickerOpen = false
/** The local player's own Pokémon as actors, from the team chosen at the door. */
async function rebuildOwnTeam(max: number) {
  const team = pickParty().slice(0, max)
  await Promise.all(team.map(async (m) => species.set(m.dex, species.get(m.dex) ?? (await loadSpecies(manifest, String(m.dex).padStart(4, '0'))))))
  return team.map((m) => {
    const a = makeActor('you', m.dex, m.level, species.get(m.dex)!, game.species(m.dex)?.types ?? ['normal'], game.name(m), 0, 0, false, false, m.moves)
    a.monId = m.id
    return a
  })
}
const TEAM_KEY = 'island-dungeon-team'
function chosenTeam(): string[] {
  try {
    const t = JSON.parse(localStorage.getItem(TEAM_KEY) ?? '[]')
    return Array.isArray(t) ? t.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
/**
 * Choose who goes in: every Pokémon you own as faces, strongest first, tapped in order (the first
 * leads), up to three alone or two with friends. Done never reloads the page (2026-12-04: a reload
 * in a room dropped the connection and kicked everyone out); `back` is called with the new team
 * so the caller rebuilds its own side.
 */
function teamPicker(max: number, back: () => void) {
  pickerOpen = true
  const done = () => {
    pickerOpen = false
    back()
  }
  let pick = pickParty()
    .slice(0, max)
    .map((m) => m.id)
  const all = canGo().sort((a, b) => b.level - a.level || a.dex - b.dex)
  const draw = () => {
    hud.querySelectorAll('.dg-msg').forEach((m) => m.remove())
    // the chosen come first, so the ones going in are always in view at the top
    const sorted = [...all].sort((a, b) => {
      const ai = pick.indexOf(a.id)
      const bi = pick.indexOf(b.id)
      return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi)
    })
    const faces = sorted
      .map((m) => {
        const n = pick.indexOf(m.id)
        return `<button class="dg-face${n >= 0 ? ' on' : ''}" data-tm="${m.id}" aria-pressed="${n >= 0}" title="${game.name(m)} Lv${m.level}"><img src="${portrait(m.dex)}" alt="" /><span>Lv${m.level}</span>${n >= 0 ? `<i>${n + 1}</i>` : ''}</button>`
      })
      .join('')
    message(`<p>Who goes in?</p><p class="dg-dim">Tap up to ${max === 3 ? 'three' : 'two'}. The first one leads.</p><div class="dg-faces dg-faces-all">${faces}</div>`, [
      {
        label: 'Done',
        gold: true,
        run: () => {
          try {
            localStorage.setItem(TEAM_KEY, JSON.stringify(pick))
          } catch {}
          done()
        },
      },
      { label: 'Back', run: done },
    ])
    hud.querySelectorAll<HTMLElement>('[data-tm]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation()
        const id = b.dataset.tm!
        pick = pick.includes(id) ? pick.filter((x) => x !== id) : pick.length < max ? [...pick, id] : pick
        if (!pick.length) pick = [id]
        draw()
      }
    })
  }
  draw()
}
/** The room's players, their teams and who is ready (2026-12-04): the same list on both screens. */
function lobbyList(players: LobbyPlayer[]) {
  const rows = players
    .map((p) => {
      const faces = p.team.length ? p.team.map((m) => `<img src="${portrait(m.dex)}" alt="" title="Lv${m.level}" />`).join('') : '<span class="dg-dim">choosing</span>'
      return `<div class="dg-lp${p.ready ? ' on' : ''}"><span class="nm">${p.name}</span><span class="tm">${faces}</span><b>${p.ready ? 'Ready' : 'Not ready'}</b></div>`
    })
    .join('')
  return `<div class="dg-lobby">${rows}</div>`
}
/** The team row at the door: faces in order, and Change. Then the Moves row (v3). */
const teamRow = (team: { dex: number; level: number }[]) =>
  `<div class="dg-kv dg-team"><span>Team</span><b>${team.map((m) => `<img src="${portrait(m.dex)}" alt="" title="Lv${m.level}" />`).join('')}<button class="dg-btn" data-team="1">Change</button></b></div>` +
  `<div class="dg-kv dg-team"><span>Moves</span><b><button class="dg-btn" data-moves="1">Choose</button></b></div>`
const TYPE_NAME = (t: string) => t.toUpperCase()
/** Type badges in the games' own type colours, each edged and shadowed in its darkest tone. */
const TYPE_BADGE: Record<string, [string, string]> = {
  normal: ['#a8a878', '#5e5e40'], fire: ['#f08030', '#8a4418'], water: ['#6890f0', '#2e4a8c'], grass: ['#78c850', '#3e7228'], electric: ['#e0b820', '#7a6410'],
  ice: ['#70c0c0', '#336a6a'], fighting: ['#c03028', '#6a1814'], poison: ['#a040a0', '#5a205a'], ground: ['#c8a850', '#6e5a26'], flying: ['#a890f0', '#54489a'],
  psychic: ['#f85888', '#922e4c'], bug: ['#a8b820', '#5a6410'], rock: ['#b8a038', '#665818'], ghost: ['#705898', '#3a2c54'], dragon: ['#7038f8', '#38189a'],
  dark: ['#705848', '#382c22'], steel: ['#a0a0c0', '#545470'], fairy: ['#e080a8', '#8a3c60'],
}
const typeStyle = (t: string) => `--tb:${TYPE_BADGE[t]?.[0] ?? '#a8a878'};--te:${TYPE_BADGE[t]?.[1] ?? '#5e5e40'}`
/**
 * The Moves screen at the door (Dungeon v3, 2026-12-01): each team member can learn six moves
 * (src/moves.ts `learnable`: its own three on the left, two coverage moves and a support move on
 * the right) and uses four of them, numbered by their key. Tapping a numbered one drops it, and
 * tapping another puts it in the free number. Each shows its type, its reach and one plain line.
 * The choice is saved to the island save (`Mon.moves`) at once, and the Pokémon here use it
 * straight away; one left with fewer than four is topped up with its usual ones. The dungeon's
 * own types show at the bottom, to help pick moves they are weak to.
 */
function movesPicker(max: number, back: () => void) {
  pickerOpen = true
  const done = () => {
    pickerOpen = false
    back()
  }
  const team = pickParty().slice(0, max)
  let who = 0
  let note = ''
  const slotsFor = (m: (typeof team)[number]) => {
    const types = game.species(m.dex)?.types ?? ['normal']
    return movesFor(types, m.level, m.moves).map((x) => x.id as string | null)
  }
  const slots = team.map(slotsFor)
  // the types of the Pokémon down here (the host's or solo map; a guest waiting has none yet)
  const here = hand ? [...new Set(hand.entities.filter((e) => (e.kind === 'enemy' || e.kind === 'boss') && e.dex).flatMap((e) => game.species(e.dex!)?.types ?? []))] : []
  const save = () => {
    const m = team[who]
    const ids = slots[who].filter((x): x is string => !!x)
    const sv = latest()
    const mon = sv.mons.find((x) => x.id === m.id)
    if (!mon) return
    mon.moves = ids
    m.moves = ids
    game.persist()
    // the Pokémon already standing here learn them now
    for (const a of party)
      if (a.monId === m.id) {
        a.moves = movesFor(a.types, a.level, ids)
        a.mcd = a.moves.map(() => 0)
      }
  }
  const draw = () => {
    hud.querySelectorAll('.dg-msg').forEach((x) => x.remove())
    const m = team[who]
    const types = game.species(m.dex)?.types ?? ['normal']
    const all = learnable(types, m.level)
    const mine = slots[who]
    const faces = `<div class="dg-mv-who">${team.map((t, i) => `<button class="dg-mv-face${i === who ? ' on' : ''}" data-who="${i}" aria-pressed="${i === who}" title="${game.name(t)} Lv${t.level}"><img src="${portrait(t.dex)}" alt="" /></button>`).join('')}</div>`
    // six in two columns: its own three on the left, its coverage and support on the right
    const list = all
      .map((mv) => {
        const n = mine.indexOf(mv.id)
        return `<button class="dg-mv${n >= 0 ? ' on' : ''}" data-mv="${mv.id}" aria-pressed="${n >= 0}"><span class="ty" style="${typeStyle(mv.type)}">${TYPE_NAME(mv.type)}</span><span class="nm">${mv.name}</span><span class="ln"><b>${reachWord(mv)}</b> ${moveLine(mv)}</span>${n >= 0 ? `<i>${n + 1}</i>` : ''}</button>`
      })
      .join('')
    const hereRow = here.length ? `<div class="dg-mv-here"><span>Pokémon here</span>${here.map((t) => `<span class="dg-type" style="${typeStyle(t)}">${TYPE_NAME(t)}</span>`).join('')}</div>` : ''
    const empty = mine.filter((x) => !x).length
    message(
      `<div class="dg-mv-top"><p>${game.name(m)} <span class="dg-dim">Lv${m.level}</span></p>${team.length > 1 ? faces : ''}</div><p class="dg-dim">${note || (empty ? `Tap ${empty === 1 ? 'a move' : `${empty} moves`} to use in its place.` : 'It uses the numbered four. Tap one to drop it.')}</p><div class="dg-mvs">${list}</div>${hereRow}`,
      [{ label: 'Done', gold: true, run: done }],
    )
    note = ''
    const panel = [...hud.querySelectorAll<HTMLElement>('.dg-msg')].pop()
    panel?.classList.add('dg-moves-screen')
    panel?.querySelectorAll<HTMLElement>('[data-who]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation()
        who = Number(b.dataset.who)
        draw()
      }
    })
    panel?.querySelectorAll<HTMLElement>('[data-mv]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation()
        const id = b.dataset.mv!
        const s = slots[who]
        const at = s.indexOf(id)
        if (at >= 0) s[at] = null
        else {
          const free = s.indexOf(null)
          if (free < 0) note = 'It knows four already. Drop one first.'
          else s[free] = id
        }
        save()
        draw()
      }
    })
  }
  draw()
}
/** main.ts reads this: while it is fresh, the island tab keeps its music off. */
const DUNGEON_MUSIC_KEY = 'island-dungeon-music'
function syncDungeonMusic() {
  const on = !document.hidden
  wantsMusic(on)
  try {
    if (on) localStorage.setItem(DUNGEON_MUSIC_KEY, String(Date.now()))
    else localStorage.removeItem(DUNGEON_MUSIC_KEY)
  } catch {}
}
async function boot() {
  const [mf, roster] = await Promise.all([loadManifest(), fetch(`${BASE}data/roster.json?v=${__BUILD__}`).then((r) => r.json())])
  manifest = mf
  game = new Game((roster as { species: Roster }).species)
  sunUntil = game.save.castformSun ?? 0
  // the island's Sounds and Music settings; down here the music is FSM Team's "Above the Clouds"
  // (2026-11-19, Paul). It plays while this tab is in view, and the island tab goes quiet meanwhile.
  initAudio({ sounds: () => game.save.settings.sound !== false, music: () => game.save.settings.music !== false, volume: () => (game.save.settings.muted ? 0 : game.save.settings.volume ?? 1) })
  musicTrack('dungeon')
  syncDungeonMusic()
  setInterval(syncDungeonMusic, 1000)
  document.addEventListener('visibilitychange', syncDungeonMusic)
  addEventListener('pagehide', () => {
    try {
      localStorage.removeItem(DUNGEON_MUSIC_KEY)
    } catch {}
  })
  hud.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) click()
  }, true)
  // the move buttons can be clicked as well as pressed (2026-11-18, Paul)
  hud.addEventListener('click', (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>('[data-move]')?.dataset.move
    if (!k || state !== 'play' || !party[lead]) return
    if (mode === 'guest') guestActs.push(k)
    else act(party[lead], k)
  })
  if (mode === 'guest') return bootGuest()
  const id = params.get('id') ?? 'test'
  hand = test ? JSON.parse(localStorage.getItem('island-dungeon-play') ?? 'null') : params.get('id') ? await (await fetch(`${BASE}dungeons/${id}.json?v=${__BUILD__}`)).json() : null
  if (!hand) return message('<p>That dungeon could not be found.</p>', [{ label: 'Back to the island', gold: true, run: home }])
  if (game.inSession) return message('<p>Finish your focus session first. Dungeons are for breaks.</p>', [{ label: 'Back to the island', gold: true, run: home }])
  const team = pickParty()
  // the boss floor's Pokémon load now; the floors' (the same species) come with them
  const need = new Set<number>([...team.map((m) => m.dex), ...hand.entities.filter((e) => e.dex).map((e) => e.dex!)])
  await Promise.all([...need].map(async (d) => species.set(d, await loadSpecies(manifest, String(d).padStart(4, '0')))))
  party = team.map((m) => makeActor('you', m.dex, m.level, species.get(m.dex)!, game.species(m.dex)?.types ?? ['normal'], game.name(m), 0, 0, false, false, m.moves))
  team.forEach((m, i) => (party[i].monId = m.id))
  hud.innerHTML = `<div class="dg-party"></div><div class="dg-panel dg-boss" hidden></div><div class="dg-moves"></div><div class="dg-panel dg-toast"></div>
    <div class="dg-floor" hidden></div><div class="dg-panel dg-items"></div>`
  hud.prepend(mini) // under every panel and message

  let saved: Run | null = null
  try {
    saved = JSON.parse(localStorage.getItem(RUN_KEY) ?? 'null')
  } catch {}
  if (saved && (saved.dungeon !== id || saved.gate !== gate)) saved = null
  if (test || mode !== 'solo') saved = null
  const fresh = (): Run => ({ dungeon: id, gate, floor: 1, seed: Math.floor(Math.random() * 1e9), charged: false, items: { oran: 0, sitrus: 0, seed: 0, elixir: 0 }, hp: {}, found: [], opened: [], brought: 0 })
  const start = async (r: Run) => {
    run = r
    // a caged Pokémon: `prisoner=1` (or a dex number) in the address puts one on this floor, for testing
    if (params.has('prisoner') && !test && !run.freed && run.floor < FLOORS) run.prison = run.floor
    if (run.prison && !run.prisonDex) run.prisonDex = pickPrisonDex()
    if (!run.prisonDex) run.prison = 0
    for (const p of party) {
      const f = p.monId ? run.hp[p.monId] : undefined
      if (f !== undefined) {
        p.hp = Math.round(p.maxHp * f)
        p.dead = f <= 0
        if (p.dead) p.hp = 0
      }
    }
    if (party.every((p) => p.dead)) party.forEach((p) => ((p.dead = false), (p.hp = Math.round(p.maxHp * 0.5))))
    lead = Math.max(0, party.findIndex((p) => !p.dead && isMine(p)))
    if (!(await loadSafely(run.floor))) return
    saveRun()
    state = 'play'
    titleCard(run.floor)
    hint('moves4', 'Keys 1 to 4 use your four moves. Each one needs a moment before it works again.')
    hint('weak', 'A gold mark on a move means the nearest foe is weak to it.')
    hint('items', 'Press Q to eat a berry when someone is hurt.')
    floorHints()
    // co-op: tell each guest the seed and which Pokémon are theirs (their lead first)
    if (mode === 'host')
      for (const [peer, g] of guests) net?.sendStart(startMsg(id, g), peer)
  }
  // a cleared run whose special Pokémon is still waiting for its throw (a run on the deep floors
  // continues first; older saves from the boss floor have no `over`)
  if (saved?.deep && (saved.over ?? saved.floor <= FLOORS)) {
    run = saved
    await loadFloor(run.floor)
    renderHud()
    message(`<p>${hand.name}</p><p class="dg-dim">Something still stirs in the deep.</p>`, [{ label: 'Continue', gold: true, run: () => deepCatch(saved!.deep!) }])
    return startLoop()
  }
  // a preview of B1 behind the intro (the real run, with its own seed, starts on Enter)
  run = saved ?? fresh()
  await loadFloor(run.floor)
  renderHud()
  const lv = hand.entities.filter((e) => e.kind === 'enemy').map((e) => e.level ?? 10)
  const boss = hand.entities.find((e) => e.kind === 'boss')
  /** The entrance: what is down there, and whether to bring Oran Berries. "Start over" keeps the berries the old run already took. */
  const entrance = (kept?: Run) => {
    const berries = kept ? 0 : Math.min(2, game.save.berries)
    let bring = berries > 0
    // (Paul, 2026-11-12: the old entrance was "weird, unclear, too many buttons and uneven".) The
    // facts are label-and-value rows, the two choices are Yes/No switches on their rows, and there
    // is one Enter.
    const yesNo = (attr: string, on: boolean) =>
      `<span class="dg-seg"><button class="dg-btn${on ? ' on' : ''}" data-${attr}="1">Yes</button><button class="dg-btn${on ? '' : ' on'}" data-${attr}="0">No</button></span>`
    const row = (label: string, value: string) => `<div class="dg-kv"><span>${label}</span><b>${value}</b></div>`
    const firstVisit = !latest().tips?.includes('tab:dungeon')
    const intro = `<p>${hand.name}</p><div class="dg-kvs">${row(isExplore() ? 'Clearings' : 'Floors', test ? '1, a test' : isExplore() ? '3, then the heart of it' : `3, then ${boss ? `${game.name(boss.dex!)} Lv${boss.level}` : 'the deepest'}`)}${row('Levels', `${Math.min(...lv) - 6} to ${Math.max(...lv)}`)}${sunny() ? row('Weather', `Sunny for ${Math.max(1, Math.round((sunUntil - Date.now()) / 60000))} min`) : ''}${teamRow(pickParty().slice(0, mode === 'host' && guests.size ? 2 : 3))}${berries ? row(`Bring ${berries} Oran Berr${berries === 1 ? 'y' : 'ies'}`, yesNo('bring', bring)) : ''}</div>${
      // the first visit explains the run (2026-11-18, Paul: every window should be explained)
      firstVisit && !test
        ? '<p class="dg-dim">Your team goes in. Pots heal you on the way. Chests hold things to take home. The stairs heal everyone and save your place.</p>'
        : ''
    }`
    const enter = () => {
      if (starting) return // one Enter only, even if the lobby redraws (review 2 D12)
      starting = true
      if (firstVisit) {
        const sv = latest()
        sv.tips = [...(sv.tips ?? []), 'tab:dungeon']
        game.persist()
      }
      coop = mode === 'host' && guests.size > 0
      coopGuests = guests.size
      const r = fresh()
      r.charged = true
      rollPrison(r)
      if (kept) {
        r.brought = kept.brought ?? 0
        r.items.oran = r.brought
      } else {
        if (bring && berries) {
          latest().berries -= berries
          game.persist()
          r.items.oran = berries
          r.brought = berries
        }
      }
      hud.querySelectorAll('.dg-msg').forEach((m) => m.remove())
      void start(r)
    }
    const enterButtons = [{ label: 'Enter', gold: true, run: enter }]
    // the switches flip in place; they never close the panel
    const wire = () => {
      const per = mode === 'host' && guests.size ? 2 : 3
      // the lobby rebuilds itself; alone, the door redraws with the new team
      const after = () => {
        if (onTeamChanged) return onTeamChanged()
        void rebuildOwnTeam(3).then((p) => {
          party = p
          hudKey = ''
          entrance(kept)
        })
      }
      hud.querySelectorAll<HTMLElement>('[data-team]').forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation()
          teamPicker(per, after)
        }
      })
      hud.querySelectorAll<HTMLElement>('[data-moves]').forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation()
          movesPicker(per, after)
        }
      })
      for (const [attr, set] of [['bring', (v: boolean) => (bring = v)]] as const)
        hud.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) => {
          b.onclick = (e) => {
            e.stopPropagation()
            const v = b.dataset[attr] === '1'
            set(v)
            b.parentElement!.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b))
          }
        })
    }
    if (mode === 'host') hostLobby(id, intro, enterButtons, wire)
    else {
      message(intro, [...enterButtons, ...(test || kept ? [] : [{ label: 'With a friend', run: () => friendMenu(id) }]), { label: 'Back', run: home }])
      wire()
    }
  }
  if (saved)
    message(`<p>${hand.name}</p><p class="dg-dim">Your run is waiting on ${floorLabel(saved.floor)}.</p>`, [
      { label: 'Continue', gold: true, run: () => void start(saved!) },
      { label: 'Start over', run: () => (clearRun(), entrance(saved!)) },
      { label: 'Back', run: home },
    ])
  else entrance()
  startLoop()
}
function startLoop() {
  // a host whose window is hidden keeps the dungeon running for its guests. Hidden timers fire
  // about once a second, so it catches up in fixed steps (review 2 D13: it ran at a quarter speed)
  let hiddenAt = performance.now()
  setInterval(() => {
    const now = performance.now()
    if (mode === 'host' && document.hidden && state === 'play') {
      let left = Math.min(2, (now - hiddenAt) / 1000)
      catchingUp = true
      while (left > 0 && state === 'play') {
        if (left <= 0.05) catchingUp = false // the last step sends the snapshot
        update(Math.min(0.05, left))
        left -= 0.05
      }
      catchingUp = false
    }
    hiddenAt = now
  }, 50)
  let last = performance.now()
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (state !== 'paused' && state !== 'busy') (mode === 'guest' ? guestUpdate : update)(dt)
    render()
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}

// ---------- co-op: the lobby ----------
/** Host a room (a new code) or join one by typing a friend's code. */
function friendMenu(id: string) {
  const back = () => location.reload()
  message('<p>Play with friends</p><p class="dg-dim">Up to four of you, and each brings two Pokémon. Enemies get tougher for each Pokémon, and everyone keeps their own loot.</p>', [
    { label: 'Host a room', gold: true, run: () => (location.href = `${location.pathname}?id=${encodeURIComponent(id)}${gate ? `&gate=${gate}` : ''}&room=${makeRoomCode()}&host=1`) },
    {
      label: 'Join a room',
      run: () => {
        message('<p>Type the room code your friend sees.</p><input class="dg-code" maxlength="4" autocomplete="off" spellcheck="false" />', [
          { label: 'Join', gold: true, run: () => {
            // read the box we kept: the panel is already gone by the time a button runs (Paul, 2026-11-30)
            const code = input.value.trim().toUpperCase()
            if (/^[A-HJKMNP-Z2-9]{4}$/.test(code)) location.href = `${location.pathname}?room=${code}`
            else message('<p>Room codes have four letters or numbers, like the one your friend sees.</p>', [{ label: 'Try again', gold: true, run: () => friendMenu(id) }])
          } },
          { label: 'Back', run: back },
        ])
        const input = document.querySelector<HTMLInputElement>('.dg-code')!
        input.addEventListener('keydown', (e) => {
          e.stopPropagation() // letters and Enter belong to the box, not the game
          if (e.key === 'Enter') input.closest('.dg-msg')?.querySelector<HTMLElement>('.dg-btn.gold')?.click()
        })
        input.focus()
      },
    },
    { label: 'Back', run: back },
  ])
}
/** Host: what a guest needs to start (or rejoin) the run, with its Pokémon's ids and their four moves. */
function startMsg(id: string, g: Guest): Start {
  const its = g.actors.filter((a) => party.includes(a))
  return { dungeon: id, gate, seed: run.seed, floor: run.floor, mine: its.map((a) => a.id), prison: run.prison, moves: its.map((a) => a.moves.map((m) => m.id)) }
}
/**
 * The host waits in its room. Up to three friends join, and everyone brings two Pokémon
 * (you bring three alone). Enemies are tougher for each Pokémon past three.
 */
function hostLobby(id: string, intro: string, enterButtons: { label: string; gold?: boolean; run: () => void }[], wire: () => void) {
  // one room per page: entrance() can redraw the door many times, and a second join would make the
  // guests watch peers come and go (2026-12-04)
  net ??= connectRoom(roomCode!)
  hostTeam = [...party]
  let hostReady = false
  const solo = () => (location.href = `${location.pathname}?id=${encodeURIComponent(id)}${gate ? `&gate=${gate}` : ''}`)
  const rebuild = () => {
    const per = guests.size === 0 ? 3 : 2
    party = [...hostTeam.slice(0, per), ...[...guests.values()].flatMap((g) => g.actors.slice(0, per))]
    hudKey = ''
  }
  /** Everyone in the room, for the ready-up list on every screen. */
  const roster = (): LobbyPlayer[] => [
    { name: 'You', team: hostTeam.slice(0, guests.size ? 2 : 3).map((a) => ({ dex: a.dex, level: a.level })), ready: hostReady, host: true },
    ...[...guests.values()].map((g) => ({ name: g.name, team: g.team.slice(0, 2).map((m) => ({ dex: m.dex, level: m.level })), ready: g.ready })),
  ]
  const tellLobby = () => {
    if (!guests.size) return
    const players = roster()
    let i = 1
    for (const peer of guests.keys()) net?.sendEvent({ kind: 'lobby', players, slot: i++ }, peer)
  }
  const allReady = () => hostReady && [...guests.values()].every((g) => g.ready)
  // hellos repeat every 1.5 s; redrawing on each one wiped whatever screen the host had open
  const sig = () => `${guests.size}|${hostReady}|${hostTeam.map((a) => `${a.dex}.${a.level}`)}|${[...guests.values()].map((g) => `${g.ready}:${g.team.map((m) => `${m.dex}.${m.level}`)}`).join('|')}`
  let drawn = ''
  const showIfNew = () => {
    if (pickerOpen || sig() === drawn) return
    show()
  }
  // changing your own team in the lobby rebuilds your actors in place and tells everyone
  onTeamChanged = () => {
    void (async () => {
      hostTeam = await rebuildOwnTeam(guests.size ? 2 : 3)
      hostReady = false
      rebuild()
      show()
    })()
  }
  const show = () => {
    if (starting || pickerOpen) return
    drawn = sig()
    hud.querySelectorAll('.dg-msg').forEach((m) => m.remove())
    const waiting = `<p class="dg-dim">Room <b class="dg-room">${roomCode}</b>. ${guests.size < MAX_GUESTS ? 'More friends can still join.' : 'The room is full.'}</p>`
    if (guests.size) {
      // ready-up (Paul, 2026-12-04): everyone sets their team, then readies, and the run starts
      const ready = allReady()
      const btns = [
        { label: hostReady ? 'Not ready' : 'Ready', gold: !hostReady, run: () => {
          hostReady = !hostReady
          show()
          tellLobby()
          if (allReady()) enterButtons[0].run()
        } },
        ...(ready ? enterButtons : []),
        { label: 'Back', run: home },
      ]
      message(`${intro}${lobbyList(roster())}<p class="dg-dim">${ready ? 'Everyone is ready.' : 'The run starts once everyone is ready.'}</p>${waiting}${inviteList()}`, btns)
      wire()
      tellLobby()
    } else
      message(`<p>Room <b class="dg-room">${roomCode}</b></p><p class="dg-dim">${invitees?.length ? 'Invite a friend below, or tell them' : 'Tell a friend'} to choose With a friend at a dungeon door, then Join a room, and type ${roomCode}.</p>${inviteList()}<p class="dg-dim">Waiting for them…</p>`, [
        { label: 'Play alone', run: solo },
        { label: 'Back to the island', run: home },
      ])
    wireInvites()
  }
  // friends to invite from this screen (Paul, 2026-11-30): the online half loads only when a room is hosted
  type Invitee = { id: string; name: string; studying: boolean; sent?: string }
  let invitees: Invitee[] | null = null
  let inviteNote = ''
  const inviteList = () => {
    if (guests.size >= MAX_GUESTS) return ''
    if (invitees === null) return '<p class="dg-dim dg-inv-note">Looking for your friends…</p>'
    if (!invitees.length) return inviteNote ? `<p class="dg-dim dg-inv-note">${inviteNote}</p>` : ''
    return `<div class="dg-invites">${invitees
      .map((f) => `<div class="dg-inv"><span>${f.name}${f.studying ? '<span class="dg-dim"> studying</span>' : ''}</span>${f.sent ? `<span class="dg-dim">${f.sent}</span>` : `<button class="dg-btn" data-invite="${f.id}">Invite</button>`}</div>`)
      .join('')}</div>`
  }
  const wireInvites = () => {
    const panel = [...hud.querySelectorAll<HTMLElement>('.dg-msg')].pop()
    panel?.querySelectorAll<HTMLButtonElement>('[data-invite]').forEach((b) =>
      b.addEventListener('click', async (e) => {
        e.stopPropagation()
        const f = invitees?.find((x) => x.id === b.dataset.invite)
        if (!f) return
        b.disabled = true
        const cloud = await import('../cloud')
        const r = await cloud.inviteToDungeon(f.id, roomCode!, id)
        f.sent = r === 'ok' ? 'Invited' : r === 'too many' ? 'Too many today' : r === 'not friends' ? 'Not friends' : 'Not sent'
        if (r !== 'ok') toast(r === 'too many' ? 'Too many invites today.' : r)
        show()
      }),
    )
  }
  void (async () => {
    const cloud = await import('../cloud')
    const st = await cloud.initCloud()
    if (st !== 'ready') {
      invitees = []
      inviteNote = st === 'off' ? '' : 'Sign in on the island to invite friends from here.'
    } else {
      const { friends } = await cloud.listFriends()
      invitees = friends.map((f) => ({ id: f.id, name: f.name.replace(/[<>&"]/g, ''), studying: f.studying }))
      if (!invitees.length) inviteNote = 'Add friends on the island to invite them here.'
    }
    if (!guests.size) show()
  })()
  const startFor = (peer: string, g: Guest) =>
    net?.sendStart(startMsg(id, g), peer)
  net.onHello(async (h, peer) => {
    const known = guests.get(peer)
    if (known) {
      // hellos repeat, and a guest sends a fresh one when it changes its team or readies up
      known.heard = performance.now()
      known.ready = !!h.ready
      const changed = JSON.stringify(known.team.map((m) => [m.dex, m.level, m.moves])) !== JSON.stringify(h.team.slice(0, 2).map((m) => [m.dex, m.level, m.moves]))
      net?.sendEvent({ kind: 'toast', text: 'joined' }, peer)
      if (changed && state === 'intro' && !starting) {
        known.team = h.team.slice(0, 2)
        known.ready = !!h.ready
        await Promise.all(known.team.map(async (m) => species.set(m.dex, species.get(m.dex) ?? (await loadSpecies(manifest, String(m.dex).padStart(4, '0'))))))
        known.actors = known.team.map((m) => {
          const a = makeActor('you', m.dex, m.level, species.get(m.dex)!, m.types, m.name, 0, 0, false, false, m.moves)
          a.owner = peer
          a.expNow = m.exp ?? 0
          return a
        })
        known.lead = known.actors[0]?.id ?? -1
        rebuild()
      }
      if (state === 'intro' && !starting) {
        showIfNew()
        if (allReady()) enterButtons[0].run()
      }
      return
    }
    const running = run && (state === 'play' || state === 'paused' || state === 'busy')
    // a friend who reloaded mid-run (Paul, 2026-12-01: "didn't let her rejoin"): the same browser takes
    // its Pokémon back, wherever the run is
    if (running && h.cid) {
      const back = [...gone.entries(), ...guests.entries()].find(([p, g]) => g.cid === h.cid && p !== peer)
      if (back) {
        const [oldPeer, g] = back
        gone.delete(oldPeer)
        guests.delete(oldPeer)
        guests.set(peer, g)
        g.heard = performance.now()
        for (const a of g.actors) a.owner = peer
        net?.sendEvent({ kind: 'toast', text: 'joined' }, peer)
        startFor(peer, g)
        toast('Your friend is back.')
        return
      }
    }
    if (gone.has(peer)) return
    // a full room or a different build: say so instead of leaving them waiting. A run under way
    // takes a newcomer too, beside your lead
    const refuse = h.v !== __BUILD__ ? 'version' : guests.size >= MAX_GUESTS ? 'full' : (starting || state !== 'intro') && !running ? 'started' : ''
    if (refuse) return net?.sendEvent({ kind: 'refuse', text: refuse }, peer)
    const g: Guest = { team: h.team.slice(0, 2), actors: [], heard: performance.now(), lead: -1, charged: !!h.charged, cid: h.cid, ready: !!h.ready, name: (h.name || 'Your friend').slice(0, 16).replace(/[<>&"]/g, '') }
    guests.set(peer, g)
    await Promise.all(g.team.map(async (m) => species.set(m.dex, species.get(m.dex) ?? (await loadSpecies(manifest, String(m.dex).padStart(4, '0'))))))
    if (!guests.has(peer) || (starting && !running)) {
      guests.delete(peer) // left, or the run started while their Pokémon loaded
      return
    }
    g.actors = g.team.map((m) => {
      const a = makeActor('you', m.dex, m.level, species.get(m.dex)!, m.types, m.name, 0, 0, false, false, m.moves)
      a.owner = peer
      a.expNow = m.exp ?? 0
      return a
    })
    g.lead = g.actors[0]?.id ?? -1
    net?.sendEvent({ kind: 'toast', text: 'joined' }, peer)
    if (running) {
      // mid-run: they appear beside your lead and start on this floor
      const L = party[lead] ?? party[0]
      g.actors.forEach((a, i) => {
        a.x = (L?.x ?? 0) + 12 + i * 10
        a.y = (L?.y ?? 0) + 6
      })
      party.push(...g.actors)
      hudKey = ''
      startFor(peer, g)
      toast('A friend joined the run.')
      return
    }
    rebuild()
    show()
  })
  net.onInput((inp, peer) => {
    let g = guests.get(peer)
    // a friend who went quiet (a frozen tab) and speaks again takes their Pokémon back
    if (!g && gone.has(peer) && state === 'play') {
      g = gone.get(peer)!
      gone.delete(peer)
      guests.set(peer, g)
      for (const a of g.actors) a.owner = peer
      toast('Your friend is back.')
    }
    if (!g) return
    g.heard = performance.now()
    if (inp.floor !== run.floor || state !== 'play') return
    const a = party.find((p) => p.id === inp.id && p.owner === peer)
    if (!a) return
    g.lead = a.id
    if (!a.dead && a.sleep <= 0) {
      a.x = inp.x
      a.y = inp.y
      a.dir = inp.dir
      a.moving = inp.moving
    }
    for (const k of inp.acts) act(a, k)
  })
  const guestLeft = (peer: string) => {
    const g = guests.get(peer)
    if (!g) return
    guests.delete(peer)
    for (const p of party) if (p.owner === peer) p.owner = undefined
    if (state === 'intro' && !starting) {
      rebuild()
      show()
    } else {
      gone.set(peer, g)
      toast('Your friend dropped out. Their Pokémon fight on with you until they rejoin.', false, 4200)
    }
  }
  net.onPeerLeave(guestLeft)
  // a guest that has said nothing for a long while has really gone (a hiccup is not a reason to
  // take their Pokémon away, 2026-12-04)
  setInterval(() => {
    if (state !== 'play') return
    for (const [peer, g] of guests) if (performance.now() - g.heard > GUEST_QUIET) guestLeft(peer)
  }, 2000)
  show()
}
/** The guest: send our team, wait for the host to start, then play on their run. */
async function bootGuest() {
  if (game.inSession) return message('<p>Finish your focus session first. Dungeons are for breaks.</p>', [{ label: 'Back to the island', gold: true, run: home }])
  let team = pickParty().slice(0, 2)
  await Promise.all(team.map(async (m) => species.set(m.dex, await loadSpecies(manifest, String(m.dex).padStart(4, '0')))))
  hud.innerHTML = `<div class="dg-party"></div><div class="dg-panel dg-boss" hidden></div><div class="dg-moves"></div><div class="dg-panel dg-toast"></div>
    <div class="dg-floor" hidden></div><div class="dg-panel dg-items"></div>`
  hud.prepend(mini)
  net = connectRoom(roomCode!)
  message(`<p>Room <b class="dg-room">${roomCode}</b></p><p class="dg-dim">Joining. You go in together when your friend starts.</p>`, [{ label: 'Back to the island', run: home }])
  let ready = false
  let players: LobbyPlayer[] = []
  const hello = (): Hello => ({
    name: 'Your friend',
    team: team.map((m): TeamMon => ({ dex: m.dex, level: m.level, name: game.name(m), types: game.species(m.dex)?.types ?? ['normal'], moves: m.moves, exp: m.exp })),
    v: __BUILD__,
    charged: true,
    cid: coopId,
    ready,
  })
  const sayHello = () => net?.sendHello(hello())
  sayHello()
  const timer = setInterval(sayHello, 1500)
  // no word from a host in 45 seconds: a wrong code, or the host has gone
  const giveUp = setTimeout(() => {
    if (run || state !== 'intro') return
    clearInterval(timer)
    hud.querySelectorAll('.dg-msg').forEach((m) => m.remove())
    message(`<p>No one answered in room <b class="dg-room">${roomCode}</b>.</p><p class="dg-dim">Check the code with your friend, and that they are still in the room.</p>`, [
      { label: 'Try again', gold: true, run: () => location.reload() },
      { label: 'Back to the island', run: home },
    ])
  }, 45000)
  net.onStart(async (st: Start, peer) => {
    // a second start means the host has us again after a hiccup: take our Pokémon back on its floor
    if (run) {
      if (st.seed !== run.seed) return
      hostPeer = peer
      heardAt = performance.now()
      mine.clear()
      for (const i of st.mine) mine.add(i)
      st.mine.forEach((id, i) => guestMoves.set(id, st.moves?.[i] ?? team[i]?.moves ?? []))
      st.mine.forEach((id, i) => team[i] && guestMons.set(id, team[i].id))
      guestLeadId = st.mine[0] ?? guestLeadId
      if (st.floor !== run.floor) {
        run.floor = st.floor
        state = 'busy'
        try {
          await guestFloor(st.floor)
        } catch {
          /* the next snapshot puts us right */
        }
      }
      state = 'play'
      hudKey = ''
      backOn()
      return
    }
    clearInterval(timer)
    clearTimeout(giveUp)
    pickerOpen = false // the run starts over an open picker
    hostPeer = peer
    heardAt = performance.now()
    hand = await (await fetch(`${BASE}dungeons/${st.dungeon}.json?v=${__BUILD__}`)).json()
    run = { dungeon: st.dungeon, gate: st.gate as IslandId | null, floor: st.floor, seed: st.seed, charged: true, items: { oran: 0, sitrus: 0, seed: 0, elixir: 0 }, hp: {}, found: [], prison: st.prison }
    for (const i of st.mine) mine.add(i)
    // the four moves of each of ours, as the host runs them (our own choice, sent in our hello)
    st.mine.forEach((id, i) => guestMoves.set(id, st.moves?.[i] ?? team[i]?.moves ?? []))
    // which of our saved Pokémon each actor is, for the EXP the host sends
    st.mine.forEach((id, i) => team[i] && guestMons.set(id, team[i].id))
    guestLeadId = st.mine[0]
    await Promise.all(hand.entities.filter((e) => e.dex).map(async (e) => species.set(e.dex!, species.get(e.dex!) ?? (await loadSpecies(manifest, String(e.dex).padStart(4, '0'))))))
    await guestFloor(st.floor)
    hud.querySelectorAll('.dg-msg').forEach((m) => m.remove())
    state = 'play'
    titleCard(st.floor)
  })
  /** The waiting screen: who is in the room, your team, Ready, and Change. */
  const showLobby = () => {
    // the host's lobby news comes every second or so; redrawing on it closed the team and moves
    // pickers almost at once (Paul, 2026-12-07). The picker redraws the lobby when it closes.
    if (run || state !== 'intro' || pickerOpen) return
    hud.querySelectorAll('.dg-msg').forEach((m) => m.remove())
    const list = players.length ? lobbyList(players) : ''
    message(
      `<p>Room <b class="dg-room">${roomCode}</b></p>${list}<p class="dg-dim">${ready ? 'Waiting for your friend.' : 'Choose who comes with you, then press Ready.'}</p>${teamRow(team)}`,
      [
        { label: ready ? 'Not ready' : 'Ready', gold: !ready, run: () => {
          ready = !ready
          sayHello()
          showLobby()
        } },
        { label: 'Back to the island', run: home },
      ],
    )
    hud.querySelectorAll<HTMLElement>('[data-team]').forEach((b) => {
      b.onclick = (ev) => {
        ev.stopPropagation()
        teamPicker(2, () => void afterPick())
      }
    })
    hud.querySelectorAll<HTMLElement>('[data-moves]').forEach((b) => {
      b.onclick = (ev) => {
        ev.stopPropagation()
        movesPicker(2, () => void afterPick())
      }
    })
  }
  // changing your team sends a fresh hello; the host swaps your Pokémon without anyone reloading
  const afterPick = async () => {
    team = pickParty().slice(0, 2)
    await Promise.all(team.map(async (m) => species.set(m.dex, species.get(m.dex) ?? (await loadSpecies(manifest, String(m.dex).padStart(4, '0'))))))
    ready = false
    sayHello()
    showLobby()
  }
  onTeamChanged = () => void afterPick()
  net.onSnap((snap, peer) => {
    if (hostPeer && peer !== hostPeer) return
    heardAt = performance.now()
    applySnap(snap)
  })
  net.onEvent(async (e: NetEvent, peer) => {
    if (e.kind === 'refuse' && !run) {
      clearInterval(timer)
      clearTimeout(giveUp)
      const why = e.text === 'full' ? 'That room is full.' : e.text === 'version' ? 'You and your friend have different versions of the game. Reload both pages and try again.' : 'That run has already started.'
      hud.querySelectorAll('.dg-msg').forEach((m) => m.remove())
      return message(`<p>${why}</p>`, [{ label: 'Back to the island', gold: true, run: home }])
    }
    if (e.kind === 'toast' && e.text === 'joined' && !run) {
      // the host has us: stop the give-up timer and say so, once
      if (!hostPeer) {
        hostPeer = peer
        clearTimeout(giveUp)
      }
      heardAt = performance.now()
      if (!run) showLobby()
      return
    }
    if (e.kind === 'lobby' && run && state !== 'won' && state !== 'lost') {
      // the host is back at the dungeon door, so this run is over
      heardAt = performance.now()
      if (!lostPanel) {
        lostPanel = true
        hud.querySelectorAll('.dg-msg').forEach((m) => m.remove())
        message('<p>Your friend went back to the door.</p><p class="dg-dim">Rejoin to go in with them again.</p>', [
          { label: 'Rejoin', gold: true, run: () => location.reload() },
          { label: 'Back to the island', run: home },
        ])
      }
      return
    }
    if (e.kind === 'lobby' && !run) {
      heardAt = performance.now()
      players = (e.players ?? []).map((p, i) => ({ ...p, you: i === e.slot, name: i === e.slot ? 'You' : i === 0 ? 'Your friend' : 'Another friend' }))
      showLobby()
      return
    }
    if (!run || (hostPeer && peer !== hostPeer)) return
    if (e.kind === 'floor' && e.floor) {
      // the host chose to go deeper after the boss: the end screen gives way to the next floor
      if (state === 'won') hud.querySelectorAll('.dg-msg').forEach((m) => m.remove())
      if (e.level) run.deepLevel = e.level
      state = 'busy'
      view.style.transition = 'opacity .35s ease'
      view.style.opacity = '0'
      // the view always comes back (Paul, 2026-12-01: a guest's screen stayed black on Snorlax's floor)
      try {
        await guestFloor(e.floor, !!e.up)
      } catch (err) {
        console.error(err)
        view.style.opacity = '1'
        state = 'busy'
        return message('<p>This floor could not load.</p><p class="dg-dim">Reload the page to rejoin your friend. Your Pokémon wait for you.</p>', [
          { label: 'Reload', gold: true, run: () => location.reload() },
          { label: 'Back to the island', run: home },
        ])
      }
      view.style.opacity = '1'
      state = 'play'
      titleCard(e.floor, e.floor === FLOORS + 1 ? `The deep floors, at about Lv${run.deepLevel}.` : '')
    }
    if (e.kind === 'chest') {
      const lines = lootChest(!!e.big)
      run.found.push(...lines)
      toast(lines.join(' '))
    }
    // the cage opened: the Pokémon joins this player's own island too
    if (e.kind === 'freed' && e.dex && game.species(e.dex)) welcomeFreed(e.dex, e.level ?? 10)
    // EXP for one of ours: it goes on our own save (the host shows the level-up on its side)
    if (e.kind === 'exp' && e.id !== undefined && e.n) {
      const mon = latest().mons.find((m) => m.id === guestMons.get(e.id!))
      if (mon) {
        const was = mon.level
        expInto(mon, e.n)
        game.persist()
        if (mon.level > was) sfx('confirm', 0.6)
      }
    }
    if (e.kind === 'end') end(!!e.win)
  })
  /**
   * The line went quiet (Paul, 2026-12-04: "A lot of times you get randomly kicked out ... You should
   * be able to rejoin"). Losing the host is never the end of a run now: we keep calling out, your
   * Pokémon wait for you on your friend's screen, and a `start` from the host picks the run straight
   * back up wherever it has got to. The panel is only here to say what is happening.
   */
  let lostPanel = false
  const showLost = () => {
    if (lostPanel || state === 'won' || state === 'lost') return
    lostPanel = true
    hud.querySelectorAll('.dg-msg').forEach((m) => m.remove())
    message(
      run
        ? '<p>Lost your friend.</p><p class="dg-dim">Still trying. Your Pokémon are waiting for you in the dungeon.</p>'
        : '<p>Lost your friend.</p><p class="dg-dim">Still trying to reach the room.</p>',
      [
        { label: 'Keep trying', gold: true, run: () => (lostPanel = false) },
        { label: 'Rejoin', run: () => location.reload() },
        { label: 'Back to the island', run: home },
      ],
    )
  }
  const backOn = () => {
    if (!lostPanel) return
    lostPanel = false
    hud.querySelectorAll('.dg-msg').forEach((m) => m.remove())
    toast('Back with your friend.')
  }
  // review 2 D3: every player is connected to every other. A peer leaving used to end the run; now
  // it only starts us calling out again, because a host that reloads comes straight back.
  net.onPeerLeave((peer) => {
    if (hostPeer && peer === hostPeer) hostPeer = ''
  })
  setInterval(() => {
    if (state === 'won' || state === 'lost' || (!run && !hostPeer)) return
    const quiet = performance.now() - heardAt
    if (quiet < QUIET_SOFT) return void backOn()
    // keep saying hello: the host takes our Pokémon back by cid, wherever the run is
    sayHello()
    if (quiet > QUIET_HARD) showLost()
  }, 2000)
  // a hidden tab (or one with the menu open) stops drawing, but still tells the host it's here
  setInterval(() => {
    const me = actors.get(guestLeadId)
    if (document.hidden && run && state === 'play' && me && me.tx !== undefined)
      net?.sendInput({ id: guestLeadId, floor: run.floor, x: Math.round(me.x), y: Math.round(me.y), dir: me.dir, moving: false, acts: guestActs.splice(0) }, hostPeer || undefined)
  }, 1000)
  startLoop()
}
void boot()
;(window as unknown as { __dungeon: unknown }).__dungeon = {
  audio: audioState,
  get party() {
    return party
  },
  get foes() {
    return foes
  },
  get state() {
    return state
  },
  set state(s: typeof state) {
    state = s
  },
  get run() {
    return run
  },
  get map() {
    return map
  },
  get exit() {
    return exit
  },
  get things() {
    return things
  },
  get baked() {
    return baked
  },
  get net() {
    return { mode, snapsIn, snapsUsed, snapsOut, size: mode === 'host' && run && party.length ? JSON.stringify(snapshot()).length : 0, guestLeadId, guests: [...guests.keys()], actors: actors.size, peers: net?.peers(), time }
  },
  get warnings() {
    return warnings
  },
  get lead() {
    return lead
  },
  downstairs,
  keys,
  update,
  render,
  /** The view as a PNG data URL (dev: inspect the art with the pane hidden). */
  shot: () => (render(), view.toDataURL()),
  guestUpdate,
  leads,
  get guests() {
    return guests
  },
  get guestLeadId() {
    return guestLeadId
  },
  act,
  // the caged Pokémon and the minimap (2026-11-30): open with &prisoner=1 (or &prisoner=<dex>) to test
  get prison() {
    return prison
  },
  get hasKey() {
    return hasKey
  },
  set hasKey(v: boolean) {
    hasKey = v
    hudKey = ''
  },
  /** Put the lead (and its followers beside it) on tile (tx, ty), or as near as it can stand. */
  tp(tx: number, ty: number) {
    const spot = openNear(tx * TILE + 8, ty * TILE + 10)
    for (const p of party) if (!p.dead && isMine(p)) Object.assign(p, openNear(spot.x + (p === party[lead] ? 0 : 10), spot.y))
    const me = party[lead]
    if (me) Object.assign(me, spot)
  },
  /** Show the whole floor on the minimap. */
  revealAll() {
    explored.fill(1)
    fogCount = explored.length
    miniAt = -1
  },
  get fog() {
    return { mode: miniMode, count: fogCount, box: fogBox, rooms: fogRooms.length }
  },
  cycleMini,
  // the v3 fights (2026-12-01): for an autopilot and for inspecting moves and outlines
  canStand,
  inWarning,
  useMove,
  supportWanted,
  effectiveness,
  movesFor,
  REACH,
  get time() {
    return time
  },
  // v3 floor life (2026-12-01): packs, the switch, Kecleon's shop, talkers and the sun
  loadFloor,
  get floorSwitch() {
    return floorSwitch
  },
  get shop() {
    return shop
  },
  get talkers() {
    return talkers
  },
  openShop,
  talk,
  get upAt() {
    return upAt
  },
  upstairs,
  set sunUntil(v: number) {
    sunUntil = v
  },
}
