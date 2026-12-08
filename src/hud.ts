// The interface inside the island window, in FireRed-style windows. It is
// laid out in HUD pixels at its own whole-number scale (see fit) and travels
// into the pop-out window with the canvas. Dialogs follow PMD: a portrait beside a text box. Everything
// you choose (befriend, feed, stones, party, decorations, friends) lives in
// the sheet, and the sheet's choices only unlock between sessions.
import type { CloudState, Friend, FriendRequest, Me, Trade } from './cloud'
import { click, sfx } from './audio'
import { GUIDE } from './guide'
import { learnable, moveLine, movesFor, reachWord } from './moves'
import { INTROS, OLD_INTRO, introKey } from './intros'
import { CATALOG, SLOTS, decorDef } from './decor'
import { CUSTOM_MAX, CUSTOM_MIN, DEX_MILESTONES, EXPEDITIONS, LAMPS, REACH, WEATHER_TYPES, Weather, BALLS, DESTINATIONS, GUIDE_DEX, RESTORE, STONES, TASK_HOURS, berryExp, LogEntry, BOND_FOR_FRIENDSHIP, Ball, DAYCARE_EVERY, DECOR_LOVES, Evolution, FOODS, GROWTH, Game, HABITATS, HABITAT_HOURS, Habitat, ISLANDS, IslandId, JOBS, JobId, Mon, PARTY_MAX, Role, aStone, expToNext, jobEvery, stoneName, MAX_LEVEL, taskIsland, landmarkName, ASKS } from './game'
import { shop, shopWallet } from './shop'

const BASE = import.meta.env.BASE_URL
export const portraitUrl = (dex: number, emo = 'Normal') => `${BASE}sprites/${String(dex).padStart(4, '0')}/${emo}.png`
/** Item icons from PokéAPI's sprite set (public/items). */
export const itemUrl = (id: string) => `${BASE}items/${id}.png`
const icon = (id: string, cls = 'ico') => `<img class="${cls}" src="${itemUrl(id)}" alt="" />`

// There is no Pokédex item icon, so this one is drawn here: a red handheld dex, 15×15.
const DEX_ICON = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 15 15" shape-rendering="crispEdges">
    <path fill="#5a1418" d="M3 1h9v1h1v12H2V2h1z"/>
    <path fill="#e03838" d="M3 2h9v11H3z"/>
    <path fill="#f87070" d="M3 2h9v1H3z"/>
    <path fill="#5a1418" d="M4 4h7v5H4z"/>
    <path fill="#a8e0f8" d="M5 5h5v3H5z"/>
    <path fill="#f8f8f8" d="M5 5h2v1H5z"/>
    <path fill="#5a1418" d="M4 10h2v2H4z"/><path fill="#f8d838" d="M8 10h3v1H8z"/>
    <path fill="#38a8f8" d="M2 3h1v2H2z"/>
  </svg>`,
)}`
// the Bag: a small brown satchel with a flap and a buckle, 15x15
const BAG_ICON = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 15 15" shape-rendering="crispEdges">
    <path fill="#4a2810" d="M5 1h5v1h1v2h-1V2H5v2H4V2h1z"/>
    <path fill="#4a2810" d="M2 4h11v1h1v8h-1v1H2v-1H1V5h1z"/>
    <path fill="#c8783c" d="M2 5h11v8H2z"/>
    <path fill="#e8a060" d="M2 5h11v1H2z"/>
    <path fill="#a0582c" d="M2 5h11v4H2z"/>
    <path fill="#e8a060" d="M3 5h9v1H3z"/>
    <path fill="#4a2810" d="M2 9h11v1H2z"/>
    <path fill="#f8d060" d="M6 8h3v3H6z"/>
    <path fill="#a06820" d="M7 9h1v1H7z"/>
  </svg>`,
)}`
const TABS: [Tab, string, string][] = [
  ['mons', 'Pokémon', itemUrl('poke-ball')],
  // the Bag right after your Pokémon (Paul, 2026-11-18: "pretty important and relevant")
  ['bag', 'Bag', BAG_ICON],
  // Kecleon's store is its own button (Paul, 2026-12-05: "a separate button that you just click
  // and it opens up that page, not another tab in island")
  ['shop', 'Shop', itemUrl('shoal-shell')],
  ['dex', 'Pokédex', DEX_ICON],
  ['island', 'Island', itemUrl('town-map')],
  // what you are working toward, out of the busy Island menu (Paul, 2026-11-17)
  ['goals', 'Goals', itemUrl('star-piece')],
  ['friends', 'Friends', itemUrl('pal-pad')],
  ['more', 'More', ''],
]
/** Sub-tabs inside a menu, so each view stays short instead of one long scroll. */
const SUBS: Partial<Record<Tab, [string, string][]>> = {
  mons: [['party', 'Party'], ['helpers', 'Helpers'], ['box', 'Box'], ['eggs', 'Eggs']],
  // the Journal is the island's log, so it lives here (Paul, 2026-11-18)
  island: [['habitats', 'Habitats'], ['decor', 'Decor'], ['journal', 'Journal']],
  goals: [['islands', 'Islands'], ['restore', 'Landmarks'], ['milestones', 'Pokédex']],
  more: [['focus', 'Focus'], ['guide', 'Guide'], ['settings', 'Settings'], ['credits', 'Credits']],
  // Mail keeps what friends sent, and the trades waiting on you (Paul, 2026-11-30)
  friends: [['friends', 'Friends'], ['mail', 'Mail']],
}
/** On the Friend Island the Island button opens its own pages instead (2026-11-30). */
const FRIEND_SUBS: [string, string][] = [['fdecor', 'Decor'], ['wishes', 'Wishes']]
/** One plain sentence for what a job does (2026-11-18). */
function jobLine(id: string, every: number) {
  const m = `every ${every} focused minutes`
  const lines: Record<string, string> = {
    bush: `At the berry bush, it grows an extra Oran Berry ${m}.`,
    dig: `Digging, it turns up an extra find ${m}.`,
    lookout: `On lookout, it spots an extra visitor ${m}.`,
    campfire: `At the campfire, it makes 3 shells ${m}.`,
    garden: `In the garden, it grows food for the dish ${m}.`,
    generator: 'At the generator, it keeps the lighthouse lit.',
    fortune: 'Reading fortunes, it shows who is likely to come next.',
    forge: `At the forge, it turns a stone into the one you choose ${m}.`,
  }
  return lines[id] ?? ''
}
/**
 * The HUD's whole-number scale for a canvas this wide. Small windows (the corner pop-out,
 * the desktop pet) use 1x or 2x of a 240-wide layout, the size of a GBA screen, so pixels
 * stay crisp; larger ones use 2x, and 3x above 1680 px.
 */
export const hudScale = (cw: number) => (cw < 600 ? Math.max(1, Math.floor(cw / 240)) : cw >= 1680 ? 3 : 2)
// the island arrows: a chunky pixel chevron, 7x11
const ARROW_R = `<svg viewBox="0 0 7 11" width="7" height="11" shape-rendering="crispEdges" aria-hidden="true"><path fill="#f8f8f8" d="M0 0h2v1h1v1h1v1h1v1h1v1h1v1H6v1H5v1H4v1H3v1H2v1H0v-1h1V9h1V8h1V7h1V4H3V3H2V2H1V1H0z"/></svg>`
const ARROW_L = ARROW_R.replace('<svg ', '<svg style="transform:scaleX(-1)" ')
// a padlock, 9×10, for helper tasks that haven't opened yet
const LOCK_SVG = `<svg viewBox="0 0 9 10" width="9" height="10" shape-rendering="crispEdges" aria-hidden="true"><path fill="#5c5c5c" d="M2 1h5v1H2zM1 2h1v3H1zM7 2h1v3H7zM0 5h9v5H0z"/><path fill="#d8d8d0" d="M1 6h7v3H1z"/><path fill="#5c5c5c" d="M4 7h1v1H4z"/></svg>`
// a small window with an arrow out of it, 15×15
const POP_ICON = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 15 15" shape-rendering="crispEdges">
    <path fill="#e8eef8" d="M2 4h8v1H3v7h7V8h1v5H2z"/>
    <path fill="#f8d060" d="M8 2h5v5h-1V4l-4 4-1-1 4-4H8z"/>
  </svg>`,
)}`
// the small window's way back: a box with an arrow pointing down into it (Paul's friend closed the
// tab and had no way to close the small window, 2026-11-17)
const BACK_ICON = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 15 15" shape-rendering="crispEdges">
    <path fill="#e8eef8" d="M2 4h4v1H3v7h9V5H9V4h4v9H2z"/>
    <path fill="#f8d060" d="M7 1h1v6h2l-2.5 3L5 7h2z"/>
  </svg>`,
)}`
// Mail's bottle, for letters with no Pokémon: the same green glass that lies on the beach
const BOTTLE_ICON = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 6" shape-rendering="crispEdges">
    <path fill="#3e6e64" d="M1 1h7v4H1zM8 2h2v2H8z"/>
    <path fill="#8fcfb8" d="M2 2h5v2H2z"/><path fill="#d8f4e8" d="M2 2h1v1H2z"/>
    <path fill="#f4ecd8" d="M3 2h3v2H3z"/><path fill="#d84848" d="M4 3h1v1H4z"/>
    <path fill="#6fb8a0" d="M8 2h1v2H8z"/><path fill="#a87838" d="M9 2h1v2H9z"/><path fill="#6a4426" d="M10 2h1v2h-1z"/>
  </svg>`,
)}`
// The Eggs view (2026-11-30): a big egg and a straw nest, as pixel maps in the island's own tones
const EGG_IMG = (() => {
  const rows = [3, 7, 9, 11, 11, 13, 13, 13, 13, 13, 13, 13, 11, 9, 5]
  let out = ''
  rows.forEach((w, y) => (out += `<rect x="${(13 - w) / 2}" y="${y}" width="${w}" height="1" fill="#7c7468"/>`))
  rows.forEach((w, y) => {
    if (y === 0 || y === rows.length - 1) return
    const x = (13 - w) / 2 + 1
    out += `<rect x="${x}" y="${y}" width="${w - 2}" height="1" fill="#fbf6e8"/><rect x="${x + w - 4}" y="${y}" width="2" height="1" fill="#e4d9bf"/>`
  })
  out += '<rect x="4" y="2" width="2" height="1" fill="#fff"/><rect x="3" y="3" width="1" height="2" fill="#fff"/>'
  out += '<rect x="7" y="4" width="2" height="2" fill="#7cc46a"/><rect x="3" y="8" width="2" height="2" fill="#7cc46a"/><rect x="8" y="10" width="2" height="1" fill="#7cc46a"/><rect x="7" y="4" width="1" height="1" fill="#5aa04c"/><rect x="3" y="8" width="1" height="1" fill="#5aa04c"/>'
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 13 15" shape-rendering="crispEdges">${out}</svg>`)}`
})()
const nestImgs = new Map<number, string>()
/** A straw nest with a hollow for each egg. */
function nestImg(n: number) {
  const hit = nestImgs.get(n)
  if (hit) return hit
  const w = n * 16 + 4
  const straw = ['#c8964c', '#e0b468', '#a87838']
  let out = ''
  const inset = [1, 0, 0, 1, 2, 4, 6]
  inset.forEach((k, y) => {
    // upright strands in three tones, like the nest on the island; a pale lip and a dark foot
    for (let x = k; x < w - k; x++) out += `<rect x="${x}" y="${y}" width="1" height="1" fill="${y === 6 ? '#8a6030' : y === 0 ? '#e8c47c' : straw[(x * 7 + (x >> 2)) % 3]}"/>`
  })
  for (let i = 0; i < n; i++) out += `<rect x="${2 + i * 16 + 3}" y="1" width="10" height="2" fill="#7a5226"/><rect x="${2 + i * 16 + 4}" y="3" width="8" height="1" fill="#8a6030"/>`
  const u = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 7" shape-rendering="crispEdges">${out}</svg>`)}`
  nestImgs.set(n, u)
  return u
}
// The sound tile (Paul, 2026-11-30: "a simple sound button on the main screen" that steps
// through muted, low and loud): a speaker, with a red cross, one wave or two
const SPEAKER = '<path fill="#e8eef8" d="M2 5h3l3-3h1v11H8l-3-3H2z"/>'
const SOUND_ICONS = {
  muted: `${SPEAKER}<path fill="#f08080" d="M10 5h1v1h-1zM14 5h1v1h-1zM11 6h1v1h-1zM13 6h1v1h-1zM12 7h1v1h-1zM11 8h1v1h-1zM13 8h1v1h-1zM10 9h1v1h-1zM14 9h1v1h-1z"/>`,
  low: `${SPEAKER}<path fill="#f8d060" d="M10 5h1v1h-1zM11 6h1v3h-1zM10 9h1v1h-1z"/>`,
  loud: `${SPEAKER}<path fill="#f8d060" d="M10 5h1v1h-1zM11 6h1v3h-1zM10 9h1v1h-1zM12 3h1v1h-1zM13 4h1v7h-1zM12 11h1v1h-1z"/>`,
} as const
export type SoundLevel = keyof typeof SOUND_ICONS
const SOUND_LABEL: Record<SoundLevel, string> = { muted: 'Sound off', low: 'Sound low', loud: 'Sound loud' }
// Weather icons, 15x15, shown in the top row while the weather is anything but clear (Paul,
// 2026-11-19: the fog read as a faded screen with nothing saying what it was)
const svgIcon = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 15 15" shape-rendering="crispEdges">${body}</svg>`)}`
// Each icon is a 15x15 pixel map. The cloud is three round lobes on a flat base, outlined in its
// darkest tone, with a pale top edge and a shaded underside.
type Px = Map<string, string>
const put = (m: Px, x: number, y: number, c: string) => {
  if (x >= 0 && x < 15 && y >= 0 && y < 15) m.set(`${x},${y}`, c)
}
const pxIcon = (m: Px) =>
  svgIcon([...m].map(([k, c]) => { const [x, y] = k.split(','); return `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>` }).join(''))
function cloud(m: Px, dy: number, o: string, b: string, hi: string, sh: string) {
  const inside = (x: number, y: number) => {
    const X = x + 0.5
    const Y = y + 0.5 - dy
    return (X - 4) ** 2 + (Y - 7) ** 2 < 4 || (X - 7.5) ** 2 + (Y - 5) ** 2 < 2.9 ** 2 || (X - 11) ** 2 + (Y - 6.5) ** 2 < 2.2 ** 2 || (X >= 2.5 && X <= 12.5 && Y >= 7 && Y <= 9)
  }
  for (let y = 0; y < 15; y++)
    for (let x = 0; x < 15; x++) {
      if (inside(x, y)) put(m, x, y, !inside(x, y + 1) ? sh : !inside(x, y - 1) ? hi : b)
      else if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) put(m, x, y, o)
    }
}
function sunIcon() {
  const m: Px = new Map()
  const inside = (x: number, y: number) => (x + 0.5 - 7.5) ** 2 + (y + 0.5 - 7.5) ** 2 < 3.6 ** 2
  for (let y = 0; y < 15; y++)
    for (let x = 0; x < 15; x++) {
      if (inside(x, y)) put(m, x, y, (x < 7 && y < 7 && (!inside(x - 1, y) || !inside(x, y - 1))) ? '#fff8b0' : '#f8d838')
      else if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) put(m, x, y, '#c87018')
    }
  for (const [x, y] of [[7, 0], [7, 1], [7, 13], [7, 14], [0, 7], [1, 7], [13, 7], [14, 7], [2, 2], [3, 3], [12, 2], [11, 3], [2, 12], [3, 11], [12, 12], [11, 11]]) put(m, x, y, '#f8a830')
  return pxIcon(m)
}
function weatherIcon(w: 'rain' | 'snow' | 'fog') {
  const m: Px = new Map()
  if (w === 'rain') {
    cloud(m, -1, '#3c4c68', '#b8c4d8', '#dce4f0', '#8494b0')
    for (const [x, y] of [[3, 10], [6, 12], [9, 10], [12, 12]]) { put(m, x, y, '#58b8f8'); put(m, x, y + 1, '#58b8f8') }
  } else if (w === 'snow') {
    cloud(m, -1, '#3c4c68', '#e8eef8', '#ffffff', '#b8c4d8')
    for (const [x, y] of [[4, 11], [10, 11]]) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) put(m, x + dx, y + dy, '#ffffff')
    put(m, 7, 13, '#ffffff')
    put(m, 13, 14, '#ffffff')
  } else {
    cloud(m, -1, '#5c6c88', '#d0d8e4', '#e8eef6', '#aab6c8')
    for (const [x0, x1, y] of [[1, 8, 10], [10, 12, 10], [3, 13, 12], [0, 6, 14], [8, 10, 14]]) for (let x = x0; x <= x1; x++) put(m, x, y, '#d0d8e4')
  }
  return pxIcon(m)
}
const WEATHER_ICON: Record<Exclude<Weather, 'clear'>, string> = { sun: sunIcon(), rain: weatherIcon('rain'), snow: weatherIcon('snow'), fog: weatherIcon('fog') }
const WEATHER_NAME: Record<Weather, string> = { clear: 'Clear', sun: 'Sunny', rain: 'Rain', fog: 'Fog', snow: 'Snow' }
const WEATHER_SAY: Record<Weather, string> = { clear: '', sun: "It's sunny.", rain: "It's raining.", fog: "It's foggy.", snow: "It's snowing." }

/** A session length in short words: "45 min", "1 h", "1 h 45". */
const fmtLen = (sec: number) => {
  const m = Math.round(sec / 60)
  const h = Math.floor(m / 60)
  return h ? `${h} h${m % 60 ? ` ${m % 60}` : ''}` : `${m} min`
}
const tabIcon = (src: string) => (src ? `<img class="ico" src="${src}" alt="" />` : `<span class="dots"><i></i><i></i><i></i></span>`)

/** How full a Pokémon's EXP bar is. At the top level it reads full (Paul, 2026-12-04). */
const expPct = (m: Mon) => (m.level >= MAX_LEVEL ? 100 : Math.max(0, Math.min(100, Math.round((m.exp / expToNext(m.level)) * 100))))

export interface DialogAction {
  label: string
  primary?: boolean
  run: () => void
}
export interface Dialog {
  dex?: number
  emotion?: string
  text: string
  actions?: DialogAction[]
  auto?: number
  onShow?: () => void
  /** Stay until clicked (or Space/Enter), instead of closing on a timer. */
  wait?: boolean
  /** Runs once when this line closes, however it closes. */
  onDone?: () => void
  /** An instruction to act elsewhere: shown at the top left, out of the way, and hidden while a menu or the catch screen is open. */
  task?: boolean
  /** A label to find this line again (the check-in is 'checkin'). */
  tag?: string
  /**
   * This line needs an answer and cannot be clicked away (Paul, 2026-12-04: everything else should
   * be clickable through at any point). Only the check-in, the tour's choices and the visitor's
   * prompt set it.
   */
  must?: boolean
  /**
   * A question raised by a tap (set by `ask`): 'menu' for one raised in a menu or a Pokémon's card,
   * which closes with them, 'island' for one raised on the island.
   */
  ask?: 'menu' | 'island'
}

export interface HudHandlers {
  start: () => void
  end: () => void
  back: () => void
  stillHere: () => void
  setLength: (sec: number | null) => void
  toggleParty: (id: string, on: boolean) => void
  allowEvolution: (id: string) => void
  feed: (id: string) => void
  giveStone: (id: string, item: string) => void
  takeStone: (id: string) => void
  buyDecor: (id: string) => void
  placeDecor: (id: string) => void
  moveDecor: (id: string) => void
  /** A lamp's reach (REACH): buys it first if needed. */
  setReach: (id: string, level: number) => void
  /** Arrange mode: drag decorations around the island. */
  arrange: () => void
  /** Arrange mode with this built habitat picked up. */
  moveHabitat?: (id: string) => void
  /** Give a Pokémon what it asked for (a request). */
  answerAsk?: (id: string) => void
  /** Arrange mode with the egg nest picked up. */
  moveNest?: () => void
  /** The Friend Island (2026-11-30): this page is it, it is open, going there and back, its decorations. */
  friendMode?: boolean
  friendUnlocked?: () => boolean
  flyFriend?: () => void
  flyHome?: () => void
  friendDecor?: (action: 'buy' | 'place' | 'move' | 'store', id: string) => void
  friendCatalog?: () => { id: string; name: string; price: number; blurb: string; wish?: string }[]
  /** The Friend Island's room, while you are up there: its code, whose it is, and who else is here. */
  friendRoom?: () => { code: string; host: boolean; hostName: string; members: string[] } | null
  inviteFriendIsland?: (friendId: string, name: string) => void
  joinFriendIsland?: (code: string) => void
  /** Each wish: the mythical, the goal, how far along, and whether it came true or the mythical lives here. */
  /** Castform's sunshine, once a day (2026-12-01). */
  castformSun?: () => void
  /** Who flies up to the Friend Island with you (up to three). */
  setFriendTeam?: (ids: string[]) => void
  wishes?: () => { dex: number; name: string; goal: string; have: number; need: number; unit: string; granted: boolean; decor?: string; caught: boolean; seen: boolean }[]
  /** An island arrow: -1 for the previous island, 1 for the next. */
  islandArrow?: (dir: number) => void
  storeDecor: (id: string) => void
  enableIdle: () => void
  buyBall: (ball: Ball, n: number) => void
  buildHabitat: (id: Habitat) => void
  buyFood: (id: string, n: number) => void
  setBait: (id: string) => void
  assign: (id: string, role: Role) => void
  expedition: (id: string, long: boolean, dest?: string) => void
  challenge: () => void
  cheats?: () => void
  pet: (id: string) => void
  release?: (id: string) => void
  toggleSound: () => void
  toggleMusic: () => void
  toggleAlarm: () => void
  setVolume: (v: number) => void
  /** The sound tile: muted, low or loud. */
  setSoundLevel: (level: SoundLevel) => void
  visit: (id: string) => void
  /** Host a co-op dungeon and invite this friend into it. */
  inviteDungeon?: (id: string) => void
  /** Friends' invites still open (each for a minute), and answering one. */
  invites?: () => { id: number; from: string; where: string }[]
  joinInvite?: (id: number) => void
  dropInvite?: (id: number) => void
  gift: (friendId: string, friendName: string, kind: 'mon' | 'egg' | 'item', ref: string) => void
  /** Trading (stage 8): offer, accept with one of yours, decline or take back; the pier's sailor. */
  trades?: () => Trade[]
  tradeOffer?: (friendId: string, monId: string) => void
  tradeAccept?: (tradeId: number, monId: string) => void
  tradeConfirm?: (tradeId: number) => void
  tradeDecline?: (tradeId: number) => void
  sailorTrade?: (monId: string) => void
  sail: (to: IslandId) => void
  popOut?: () => void
  /** Close the small window and go back to the full page (only while the island is in one). */
  closeSmall?: () => void
  quit?: () => void
  cloud: {
    state: () => CloudState
    me: () => Me | null
    friends: () => Promise<{ friends: Friend[]; requests: FriendRequest[]; error?: string }>
    signIn: (email: string) => Promise<string>
    signOut: () => Promise<void>
    claimName: (name: string) => Promise<string>
    request: (handle: string) => Promise<string>
    answer: (rowId: number, accept: boolean) => Promise<void>
    wave: (id: string) => Promise<string>
  }
}

type Tab = 'mons' | 'bag' | 'shop' | 'dex' | 'island' | 'goals' | 'friends' | 'more'
export interface CatchOpts {
  dex: number
  name: string
  level: number
  ball: Ball
  balls: Record<Ball, number>
  onBall: (b: Ball) => void
  onThrow: () => void
  onRun: () => void
  onBye?: () => void
  shiny?: boolean
}

const fmtClock = (sec: number) => {
  sec = Math.max(0, Math.floor(sec))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
export const fmtMinutes = (min: number) => {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (!h) return `${m} minute${m === 1 ? '' : 's'}`
  return `${h} hour${h === 1 ? '' : 's'}${m ? ` ${m} minute${m === 1 ? '' : 's'}` : ''}`
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`)

export class Hud {
  el: HTMLElement
  private focus: HTMLElement
  private party: HTMLElement
  private dialogEl: HTMLElement
  private toastEl: HTMLElement
  private sheet: HTMLElement
  private queue: Dialog[] = []
  private current: Dialog | null = null
  private autoTimer = 0
  private toastTimer = 0
  private tab: Tab = 'mons'
  private openMon: string | null = null
  private friendMore: string | null = null // the friend card showing its other buttons
  private stonePick: string | null = null
  // the Moves picker on a Pokémon's card (2026-12-01): whose, its four by key (null is a free key), and a note
  private movePick: string | null = null
  private moveSlots: (string | null)[] = []
  private moveNote = ''
  private dexPick: number | null = null
  private note = ''
  private friendsCache: { friends: Friend[]; requests: FriendRequest[]; error?: string } | null = null
  private lastFocusKey = ''
  private lastPartyKey = ''
  private lastSheetKey = ''
  /** True while a catch is playing: the party chips wait for the ball to stop wobbling (review 2 G4). */
  holdParty = false
  private catchEl!: HTMLElement
  private catchOpts: CatchOpts | null = null

  constructor(host: HTMLElement, private game: Game, private h: HudHandlers, private credits: () => string) {
    this.el = document.createElement('div')
    this.el.className = 'hud'
    this.el.innerHTML = `
      <div class="hud-focus"></div>
      <button class="hud-party" aria-label="Your Pokémon"></button>
      <button class="hud-weather" hidden><img class="ico" alt="" /></button>
      <nav class="hud-strip" aria-label="Menu">${TABS.map(([id, label, src]) => `<button class="strip-tab" data-open-tab="${id}" aria-label="${label}" data-label="${label}">${tabIcon(src)}</button>`).join('')}</nav>
      ${this.h.popOut || this.h.closeSmall ? `<button class="hud-pop" data-popout aria-label="Pop out to a small window" title="Pop out">${tabIcon(POP_ICON)}</button>` : ''}
      <button class="hud-sound${this.h.popOut || this.h.closeSmall ? ' beside-pop' : ''}" data-sound><img class="ico" alt="" /></button>
      <div class="hud-toast" aria-live="polite"></div>
      <div class="hud-dialog" hidden>
        <div class="hud-portrait-frame"><img class="hud-portrait" alt="" /></div>
        <div class="hud-dialog-body"><p class="hud-text"></p><div class="hud-actions"></div><i class="hud-next" aria-hidden="true"></i></div>
      </div>
      <div class="hud-sheet" hidden></div>
      <div class="hud-catch px-panel" hidden></div>
      <div class="hud-cheats px-panel" hidden></div>
      <div class="hud-summary px-panel" hidden></div>
      <button class="hud-isle left" data-isle="-1" hidden></button>
      <button class="hud-isle right" data-isle="1" hidden></button>
`
    host.append(this.el)
    this.applyLayout()
    this.el.querySelectorAll<HTMLButtonElement>('.hud-isle').forEach((b) =>
      b.addEventListener('click', (e) => {
        e.stopPropagation()
        click()
        this.h.islandArrow?.(Number(b.dataset.isle))
      }),
    )
    this.focus = this.el.querySelector('.hud-focus')!
    this.party = this.el.querySelector('.hud-party')!
    this.dialogEl = this.el.querySelector('.hud-dialog')!
    this.toastEl = this.el.querySelector('.hud-toast')!
    this.sheet = this.el.querySelector('.hud-sheet')!

    // every button in the window clicks softly, unless what it does makes its own sound
    this.el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) click()
    }, true)
    this.party.addEventListener('click', () => this.openSheet('mons'))
    this.el.querySelector('.hud-sound')!.addEventListener('click', (e) => {
      e.stopPropagation()
      const next: Record<SoundLevel, SoundLevel> = { muted: 'low', low: 'loud', loud: 'muted' }
      this.h.setSoundLevel(next[this.soundLevel])
      this.syncSound()
    })
    this.syncSound()
    this.el.querySelector('.hud-weather')!.addEventListener('click', (e) => {
      e.stopPropagation()
      const g = this.game
      const w = g.weather
      if (w === 'clear') return
      const types = WEATHER_TYPES[w].map((t) => t[0].toUpperCase() + t.slice(1))
      const list = types.length > 1 ? `${types.slice(0, -1).join(', ')} and ${types[types.length - 1]}` : types[0]
      const min = Math.max(1, Math.round((g.save.weather.until - g.now()) / 60000))
      // a toast, not a line in the dialogue queue, so the press answers at once even while Wooper is talking
      this.toast(`${WEATHER_SAY[w]} ${list} types come by more often. It should clear in about ${min} minute${min === 1 ? '' : 's'}.`, true)
    })
    this.dialogEl.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('button')) this.advance()
    })
    // a line that waits for you moves on with a click anywhere (Paul, 2026-11-12), not only on
    // the text box; the click is used up, so it doesn't also pet or throw on the island
    host.addEventListener(
      'click',
      (e) => {
        const d = this.current
        if (!this.canDismiss(d)) return
        const t = e.target as HTMLElement
        if (t.closest('button, input, select, .hud-dialog, .hud-sheet, .hud-catch, .hud-cheats, .hud-summary')) return
        e.stopPropagation()
        this.advance()
      },
      true,
    )
    this.el.querySelector('[data-popout]')?.addEventListener('click', (e) => {
      e.stopPropagation()
      return this.small ? this.h.closeSmall?.() : this.h.popOut?.()
    })
    // a long press shows the name instead of opening the menu (Paul, 2026-11-30: names on the strip)
    let pressTimer = 0
    let pressShown: HTMLElement | null = null
    const strip = this.el.querySelector<HTMLElement>('.hud-strip')!
    strip.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return
      const b = (e.target as HTMLElement).closest<HTMLElement>('.strip-tab')
      if (!b) return
      window.clearTimeout(pressTimer)
      pressTimer = window.setTimeout(() => {
        pressShown = b
        b.classList.add('show-label')
        window.setTimeout(() => b.classList.remove('show-label'), 1400)
      }, 420)
    })
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) strip.addEventListener(ev, () => window.clearTimeout(pressTimer))
    strip.addEventListener(
      'click',
      (e) => {
        if (!pressShown) return
        pressShown = null
        e.stopImmediatePropagation()
        e.preventDefault()
      },
      true,
    )
    this.el.querySelector('.hud-strip')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-open-tab]')
      if (!b) return
      if (!this.sheet.hidden && this.tab === b.dataset.openTab) this.closeSheet()
      else this.openSheet(b.dataset.openTab as Tab)
    })
    this.focus.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-f]')
      if (!b) return
      const f = b.dataset.f
      if (f === 'start') this.h.start()
      else if (f === 'end') this.h.end()
      else if (f === 'back') this.h.back()
      else if (f === 'still') this.h.stillHere()
      else if (f === 'len:next') {
        const len = this.game.save.settings.length
        const next = len === 1800 ? 3600 : len === 3600 ? (this.game.save.settings.custom ?? 90) * 60 : 1800
        this.h.setLength(next)
        this.lastFocusKey = ''
      } else if (f?.startsWith('len:')) {
        const v = f.slice(4)
        this.h.setLength(v === 'custom' ? (this.game.save.settings.custom ?? 90) * 60 : Number(v) * 60)
        this.lastFocusKey = ''
      } else if (f?.startsWith('cust:')) {
        this.stepCustom(Number(f.slice(5)))
        this.lastFocusKey = ''
      }
    })
    this.catchEl = this.el.querySelector('.hud-catch')!
    this.catchEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-c]')
      if (!b || !this.catchOpts) return
      const c = b.dataset.c!
      if (c === 'throw') this.catchOpts.onThrow()
      else if (c === 'run') this.catchOpts.onRun()
      else if (c === 'bye') this.catchOpts.onBye?.()
      else this.catchOpts.onBall(c as Ball)
    })
    this.sheet.addEventListener('click', (e) => void this.onSheetClick(e))
    this.sheet.addEventListener('submit', (e) => void this.onSheetSubmit(e))
  }

  // The HUD has its own whole-number scale (Press Start 2P sits on an 8px
  // grid), independent of the island's, so a bigger island does not mean
  // bigger menus. Its box is the canvas size divided by that scale.
  private lastWeather: Weather = 'clear'
  /** The weather tile sits just left of the party, top-aligned with it, whatever its width. */
  /** Muted, low (under 75%) or loud, from the settings. */
  get soundLevel(): SoundLevel {
    const st = this.game.save.settings
    return st.muted ? 'muted' : (st.volume ?? 1) < 0.75 ? 'low' : 'loud'
  }
  /** The sound tile shows the level it is at. */
  syncSound() {
    const b = this.el.querySelector<HTMLButtonElement>('.hud-sound')
    if (!b) return
    const lv = this.soundLevel
    b.querySelector<HTMLImageElement>('img')!.src = svgIcon(SOUND_ICONS[lv])
    b.setAttribute('aria-label', `${SOUND_LABEL[lv]}. Change the sound.`)
    b.title = SOUND_LABEL[lv]
  }
  private placeWeather() {
    const b = this.el.querySelector<HTMLElement>('.hud-weather')
    if (!b || b.hidden) return
    const gap = this.el.classList.contains('layout-float') || this.el.classList.contains('layout-rail') ? 3 : 2
    b.style.right = `${this.party.offsetLeft ? this.el.clientWidth - this.party.offsetLeft + gap : 6}px`
    b.style.top = `${this.party.offsetTop}px`
  }
  fit(canvas: HTMLCanvasElement) {
    const cw = canvas.clientWidth
    const ch = canvas.clientHeight
    const hs = hudScale(cw)
    this.el.style.width = `${cw / hs}px`
    this.el.style.height = `${ch / hs}px`
    this.el.style.transform = `scale(${hs})`
    this.el.classList.toggle('narrow', cw / hs < 480)
    // a small window: one compact layout (clock, Start, the lead, the menu strip; menus fill the window)
    this.el.classList.toggle('compact', cw / hs < 320)
    this.placeWeather()
  }

  /** The tutorial points at one control at a time: a selector, or null for none. */
  guide: (() => string | null) | null = null
  private guided: Element | null = null
  private markGuide() {
    const sel = this.guide?.() ?? null
    const el = sel ? this.el.querySelector(sel) : null
    if (el === this.guided) return
    this.guided?.classList.remove('guide-pulse')
    el?.classList.add('guide-pulse')
    this.guided = el
  }
  /** Which menu and sub-tab are open (the tutorial reads this to point at the next step). */
  get openView() {
    return this.sheet.hidden ? null : { tab: this.tab as string, sub: this.subOf(this.tab) }
  }

  // ---------- per-frame state ----------
  update() {
    const g = this.game
    this.markGuide()
    const last = g.save.log[g.save.log.length - 1]?.t ?? 0
    const lk = `${last}:${g.save.logSeen}:${this.sheet.hidden}:${this.tab}`
    if (lk !== this.lastLogKey) {
      this.lastLogKey = lk
      const open = this.journalOpen
      if (open && last > g.save.logSeen) {
        // a line written while the journal is open counts as seen, and shows up live
        g.save.logSeen = g.now()
        this.renderSheet()
      }
      this.journalFresh = !open && last > g.save.logSeen
      this.el.querySelector('[data-open-tab="island"]')?.classList.toggle('fresh', this.journalFresh)
      this.sheet.querySelector('[data-sub="journal"]')?.classList.toggle('fresh', this.journalFresh)
    }
    // a gold dot on Friends and on Mail while a letter is unread or a trade waits on you; never a count
    const waits = (this.h.trades?.() ?? []).some((t) => t.todo === 'answer' || t.todo === 'decide')
    const mailFresh = (g.unreadMail && !this.mailOpen) || waits
    if (mailFresh !== this.mailFresh) {
      this.mailFresh = mailFresh
      this.el.querySelector('[data-open-tab="friends"]')?.classList.toggle('fresh', mailFresh)
      this.sheet.querySelector('[data-sub="mail"]')?.classList.toggle('fresh', mailFresh)
    }
    const s = g.save.session
    const breakLeft = !s && g.save.breakUntil ? (g.save.breakUntil - g.now()) / 1000 : 0
    const key = !g.hasStarter || ['prologue', 'meet', 'catch', 'build'].includes(g.save.tutorial) ? 'none' : !s ? `idle:${g.save.settings.length}:${breakLeft > 0}` : `${s.state}:${g.together.join(',')}`
    if (key !== this.lastFocusKey) {
      this.lastFocusKey = key
      const len = g.save.settings.length
      const custom = len !== 1800 && len !== 3600
      // (2026-11-18, Paul: too big at medium sizes) one small navy strip like the menu strip: Start,
      // and one length button that steps 30 min, 1 hour, Custom; Custom adds its own stepper
      const lenLabel = len === 1800 ? '30 min' : len === 3600 ? '1 hour' : 'Custom'
      const stepper = custom ? `<div class="segs stepper"><button class="seg" data-f="cust:-15" aria-label="15 minutes less">-</button><span class="step-v">${fmtLen(len ?? 3600)}</span><button class="seg" data-f="cust:15" aria-label="15 minutes more">+</button></div>` : ''
      const bar = `<div class="focus-bar"><button class="px-btn primary small" data-f="start">Start focusing</button><button class="seg len-cycle" data-f="len:next" aria-label="Session length, ${lenLabel}. Tap to change.">${lenLabel}</button></div>${stepper}`
      this.focus.innerHTML =
        key === 'none'
          ? ''
          : !s
            ? breakLeft > 0
              ? `<div class="clock break"><span class="clock-t"></span><span class="clock-l">Break</span></div>${bar}`
              : bar
            : s.state === 'running'
              ? `<div class="clock"><span class="clock-t"></span><span class="clock-l">${g.together.length ? `With ${esc(g.together[0])}` : s.length ? 'Focusing' : 'Open'}</span></div>
                 <button class="px-btn small" data-f="end">End session</button>`
              : s.state === 'asking'
                ? `<div class="clock"><span class="clock-t"></span><span class="clock-l">Waiting for you</span></div>
                   <button class="px-btn primary small" data-f="still">I'm here</button>`
                : `<div class="clock away"><span class="clock-t"></span><span class="clock-l">Paused</span></div>
                   <div class="row-actions"><button class="px-btn primary small" data-f="back">Resume</button><button class="px-btn small" data-f="end">End session</button></div>`
      if (!this.sheet.hidden) this.renderSheet()
    }
    const t = this.focus.querySelector('.clock-t')
    if (t) t.textContent = s ? (s.length ? fmtClock(s.length - s.credited) : fmtClock(s.credited)) : fmtClock(breakLeft)

    const wk = key === 'none' ? 'clear' : g.weather
    if (wk !== this.lastWeather) {
      this.lastWeather = wk
      const b = this.el.querySelector<HTMLButtonElement>('.hud-weather')!
      b.hidden = wk === 'clear'
      if (wk !== 'clear') {
        b.querySelector('img')!.src = WEATHER_ICON[wk]
        b.title = WEATHER_NAME[wk]
        b.setAttribute('aria-label', `${WEATHER_NAME[wk]}. Tap to hear what it brings.`)
        this.placeWeather()
      }
    }

    if (this.summaryId) this.renderSummary()
    const pk = g.party.map((m) => `${m.id}:${m.dex}:${m.level}:${m.exp}`).join('|')
    if (pk !== this.lastPartyKey && !this.holdParty) {
      this.lastPartyKey = pk
      // small portrait tiles in a navy strip, like the menu strip, each with a thin EXP bar; levels
      // show in the menu and on a tap (2026-11-18, Paul: the big chips were too much at medium sizes)
      this.party.classList.add('tiles')
      this.party.innerHTML = g.party
        .map((m) => {
          const pct = expPct(m)
          return `<span class="ptile${m.shiny ? ' shiny' : ''}"><img src="${portraitUrl(m.dex)}" alt="" /><i><i style="width:${pct}%"></i></i></span>`
        })
        .join('')
      this.placeWeather()
      this.party.setAttribute('aria-label', `Your party: ${g.party.map((m) => `${g.name(m)}, level ${m.level}`).join('; ')}. Open your Pokémon.`)
      // EXP alone changes every focused minute; re-rendering the open menu for it reset focus and hover
      const sk = g.party.map((m) => `${m.id}:${m.dex}:${m.level}`).join('|')
      if (sk !== this.lastSheetKey) {
        this.lastSheetKey = sk
        if (!this.sheet.hidden && this.tab !== 'friends') this.renderSheet()
      }
    }
  }

  // ---------- dialog queue ----------
  say(d: Dialog) {
    this.queue.push(d)
    if (!this.current) this.next()
  }
  dismiss() {
    window.clearTimeout(this.autoTimer)
    const done = this.current?.onDone
    this.current = null
    this.dialogEl.classList.remove('show')
    this.dialogEl.hidden = true
    this.next()
    done?.()
  }
  /** Close this line if it is the one showing (or drop it from the queue). */
  close(d: Dialog) {
    if (this.current === d) this.dismiss()
    else this.queue = this.queue.filter((x) => x !== d)
  }
  /**
   * One rule for every line (Paul, 2026-12-04): a click anywhere that is not one of its buttons
   * closes it. A line with buttons can be clicked through too, which just dismisses it and leaves
   * the buttons working while it shows. Only a line marked `must` (the check-in, the tour's
   * choices, the visitor's prompt) and a tour instruction (`task`) stay.
   */
  canDismiss(d: Dialog | null = this.current) {
    return !!d && !d.must && !d.task
  }
  /** Advance the line showing (a click on the text box or the island, or Space/Enter). */
  advance() {
    if (!this.canDismiss()) return
    sfx('blip')
    this.dismiss()
  }
  get busy() {
    return !!this.current
  }
  get currentTag() {
    return this.current?.tag
  }
  /** Is a line with this tag showing or waiting? */
  hasTag(tag: string) {
    return this.current?.tag === tag || this.queue.some((d) => d.tag === tag)
  }
  get currentText() {
    return this.current?.text ?? ''
  }
  private next() {
    const d = this.queue.shift()
    if (!d) return
    this.current = d
    // someone starts to speak: a soft chirp, but never while you focus
    if (d.dex && !this.game.inSession) sfx('speak')
    const img = this.dialogEl.querySelector<HTMLImageElement>('.hud-portrait')!
    if (d.dex) {
      img.hidden = false
      img.src = portraitUrl(d.dex, d.emotion ?? 'Normal')
      img.onerror = () => (img.src = portraitUrl(d.dex!))
    } else img.hidden = true
    this.dialogEl.querySelector('.hud-text')!.textContent = d.text
    const acts = this.dialogEl.querySelector('.hud-actions')!
    acts.innerHTML = ''
    for (const a of d.actions ?? []) {
      const b = document.createElement('button')
      b.className = `px-btn small${a.primary ? ' primary' : ''}`
      b.textContent = a.label
      b.addEventListener('click', () => {
        if (this.current !== d) return
        a.run()
        if (this.current === d) this.dismiss()
      })
      acts.append(b)
    }
    this.dialogEl.classList.toggle('has-actions', !!d.actions?.length)
    this.dialogEl.hidden = false
    requestAnimationFrame(() => this.dialogEl.classList.add('show'))
    d.onShow?.()
    this.dialogEl.classList.toggle('waits', !!d.wait)
    this.dialogEl.classList.toggle('task', !!d.task)
    if (!d.actions?.length && !d.wait) this.autoTimer = window.setTimeout(() => this.current === d && this.dismiss(), d.auto ?? 4200)
  }
  /**
   * A question you raised with a tap (Paul, 2026-11-30): a new one replaces the one showing instead
   * of waiting behind it, a passing line steps aside for it, and a menu's question closes with the
   * menu or the card it came from. Lines that need an answer first (the check-in, a visitor, the
   * tour) still go first.
   */
  ask(d: Dialog, from: 'menu' | 'island' = 'menu') {
    d.ask = from
    this.queue = this.queue.filter((x) => !x.ask)
    this.queue.unshift(d)
    const c = this.current
    if (!c) return this.next()
    if (c.ask) {
      // swap in place, so a queued line never slips in between the two questions
      window.clearTimeout(this.autoTimer)
      const done = c.onDone
      this.current = null
      this.next()
      return done?.()
    }
    if (c.actions?.length || c.task) return // a line that needs an answer, or a tour step, goes first
    window.clearTimeout(this.autoTimer)
    this.current = null
    if (c.wait) {
      // a tip waiting for a click steps aside and comes back after the question, still unread
      this.queue.splice(1, 0, c)
      return this.next()
    }
    this.next()
    c.onDone?.()
  }
  /** Close the questions you raised: all of them, or only the menu's. */
  dropAsks(only?: 'menu') {
    const hit = (x: Dialog) => !!x.ask && (!only || x.ask === only)
    this.queue = this.queue.filter((x) => !hit(x))
    if (this.current && hit(this.current)) this.dismiss()
  }
  clearQueue(filter: (d: Dialog) => boolean) {
    this.queue = this.queue.filter((d) => !filter(d))
  }

  /** A short note at the top. `long` lets it wrap and stay longer (the weather tile's line). */
  toast(text: string, long = false, item?: string) {
    // an item's icon in front instead of its name (Paul, 2026-12-01: "a shell symbol instead of shells")
    this.toastEl.textContent = text
    if (item) this.toastEl.insertAdjacentHTML('afterbegin', icon(item, 'ico-s'))
    this.toastEl.classList.toggle('wrap', long)
    this.toastEl.classList.add('show')
    window.clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), long ? 6500 : 3800)
  }

  // ---------- catching ----------
  /** The catch window: pick a ball, then throw while the ring is small. */
  showCatch(o: CatchOpts) {
    this.catchOpts = o
    this.closeSheet()
    const balls = BALLS.map((b) => `<button class="ball-pick${o.ball === b.id ? ' on' : ''}" data-c="${b.id}" ${o.balls[b.id] ? '' : 'disabled'} title="${b.name}">${icon(b.id)}<span>×${o.balls[b.id]}</span></button>`).join('')
    // one thin bar along the bottom (2026-11-18, Paul: the tall box covered the Pokémon and fought
    // the dialogue): who it is, the balls, Throw and Run. The menu strip steps aside while it's up
    this.catchEl.innerHTML = `
      <span class="catch-who"><img class="catch-face" src="${portraitUrl(o.dex)}" alt="" /><span>${o.shiny ? '<span class="shiny-mark">Shiny</span> ' : ''}${o.name} <span class="hint">Lv${o.level}</span></span></span>
      <span class="catch-balls">${balls}</span>
      <span class="catch-actions"><button class="px-btn primary small" data-c="throw">Throw</button><button class="px-btn small" data-c="run">Run</button>${o.onBye ? '<button class="px-btn small" data-c="bye">Goodbye</button>' : ''}</span>`
    this.catchEl.hidden = false
    this.el.classList.add('catching')
  }
  hideCatch() {
    this.catchOpts = null
    this.catchEl.hidden = true
    this.el.classList.remove('catching')
  }

  // ---------- a Pokémon's summary card ----------
  private summaryId: string | null = null
  private summaryKey = ''
  /** The card you get from tapping one of your Pokémon: how it is doing, at a glance. */
  showSummary(id: string) {
    if (this.summaryId !== id) this.dropAsks('menu') // another Pokémon: the last one's question closes
    this.summaryId = id
    this.summaryKey = ''
    this.renderSummary()
  }
  hideSummary() {
    if (this.summaryId) this.dropAsks('menu')
    this.summaryId = null
    this.movePick = null
    this.el.querySelector<HTMLElement>('.hud-summary')!.hidden = true
  }
  private renderSummary() {
    const el = this.el.querySelector<HTMLElement>('.hud-summary')!
    const g = this.game
    const m = this.summaryId ? g.mon(this.summaryId) : undefined
    if (!m) return this.hideSummary()
    const key = `${m.id}:${m.dex}:${m.level}:${m.exp}:${m.focusedMin}:${g.roleOf(m.id)}:${m.heldItem}:${m.noEvolve}:${g.inSession}:${g.save.berries}:${this.stonePick}:${this.movePick}:${this.moveSlots.join(',')}:${this.moveNote}:${(m.moves ?? []).join(',')}:${!!g.save.expedition}:${g.save.party.length}:${g.castformReady}`
    if (key === this.summaryKey && !el.hidden) return
    this.summaryKey = key
    // the same card as in the menu (Paul, 2026-11-30), with Pet, since this one came from a tap
    el.innerHTML = this.monCard(m, 'data-s="close"', true)
    el.onclick = (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-s]')?.dataset.s
      if (!this.summaryId) return
      if (a === 'close') return this.hideSummary()
      if (a === 'pet') return this.h.pet(this.summaryId)
      // everything else works as it does in the menu
      void this.onSheetClick(e).then(() => {
        this.summaryKey = ''
        if (this.summaryId) this.renderSummary()
      })
    }
    el.hidden = false
  }

  // ---------- cheats (testing) ----------
  /** Show or hide the Cheats window: every event, one button each. */
  private cheatGroup = 0
  toggleCheats(groups: { title: string; items: [string, string][] }[], run: (id: string) => void) {
    const el = this.el.querySelector<HTMLElement>('.hud-cheats')!
    if (!el.hidden) {
      el.hidden = true
      return
    }
    this.closeSheet()
    this.hideSummary()
    // one tab per group, so the window never scrolls
    const draw = () => {
      const gr = groups[this.cheatGroup] ?? groups[0]
      el.innerHTML = `<div class="sheet-head"><p class="sheet-title">Cheats</p><button class="close-x" data-c-close aria-label="Close"></button></div>
        <div class="segs subtabs">${groups.map((g, i) => `<button class="seg${i === this.cheatGroup ? ' on' : ''}" data-c-group="${i}">${g.title}</button>`).join('')}</div>
        <div class="sheet-body"><div class="row-actions">${gr.items.map(([id, label]) => `<button class="px-btn small" data-cheat="${id}">${label}</button>`).join('')}</div></div>`
    }
    el.onclick = (e) => {
      const t = e.target as HTMLElement
      if (t.closest('[data-c-close]')) {
        el.hidden = true
        return
      }
      const gi = t.closest<HTMLElement>('[data-c-group]')?.dataset.cGroup
      if (gi != null) {
        this.cheatGroup = Number(gi)
        return draw()
      }
      const id = t.closest<HTMLElement>('[data-cheat]')?.dataset.cheat
      if (id) run(id)
    }
    draw()
    el.hidden = false
  }

  // ---------- the sheet ----------
  private markStrip() {
    this.el.querySelectorAll<HTMLElement>('.strip-tab').forEach((b) => b.classList.toggle('on', !this.sheet.hidden && b.dataset.openTab === this.tab))
  }
  get sheetHidden() {
    return this.sheet.hidden
  }
  /**
   * The arrows at the sides (2026-11-18, Paul): sail to the previous or next island. A locked one
   * shows a padlock; tapping it says what opens it. Hidden while you focus.
   */
  setIslandArrows(left: { name: string; open: boolean } | null, right: { name: string; open: boolean } | null) {
    for (const [sel, v, dir] of [['.hud-isle.left', left, -1], ['.hud-isle.right', right, 1]] as const) {
      const b = this.el.querySelector<HTMLButtonElement>(sel)!
      b.hidden = !v || this.game.inSession
      if (!v) continue
      b.classList.toggle('locked', !v.open)
      // no title tooltip: the name already slides out on hover
      b.setAttribute('aria-label', v.open ? `Sail to ${v.name}` : `${v.name} is locked`)
      b.innerHTML = `${dir < 0 ? ARROW_L : ''}<span>${v.name}</span>${v.open ? '' : LOCK_SVG}${dir > 0 ? ARROW_R : ''}`
    }
  }
  /**
   * How the HUD's buttons sit on the island (2026-11-18, Paul: "without the black box"): Floating
   * tiles (the default), Rails down the sides, or the Boxed strips.
   */
  applyLayout() {
    const l = this.game.save.settings.layout ?? 'float'
    this.el.classList.toggle('layout-float', l === 'float')
    this.el.classList.toggle('layout-rail', l === 'rail')
    this.placeWeather()
  }
  /** A gold dot on Goals while a landmark is ready to rebuild (2026-11-18: the hut has no art to show it). */
  setGoalsReady(on: boolean) {
    this.el.querySelector('[data-open-tab="goals"]')?.classList.toggle('fresh', on)
  }
  /** A green dot on the Friends button while a friend is studying. */
  setFriendsLive(n: number) {
    this.el.querySelector('[data-open-tab="friends"]')?.classList.toggle('live', n > 0)
  }
  /** Custom length: 15-minute steps between 15 minutes and 6 hours. */
  private stepCustom(d: number) {
    const st = this.game.save.settings
    const cur = Math.round((st.length ?? 3600) / 60)
    const next = Math.max(CUSTOM_MIN, Math.min(CUSTOM_MAX, Math.round((cur + d) / 15) * 15))
    st.custom = next
    this.h.setLength(next * 60)
  }
  /** In the small window the pop-out button turns into "Back to the full window". */
  small = false
  setSmall(on: boolean) {
    this.small = on
    this.el.classList.toggle('small-window', on)
    const b = this.el.querySelector<HTMLElement>('[data-popout]')
    if (!b) return
    b.innerHTML = tabIcon(on ? BACK_ICON : POP_ICON)
    b.title = on ? 'Close the small window' : 'Pop out'
    b.setAttribute('aria-label', on ? 'Close the small window' : 'Pop out to a small window')
  }
  /** Open a menu on one of its sub-tabs (a landmark's "See progress" opens Landmarks). */
  openTo(tab: Tab, sub: string) {
    this.sub[tab] = sub
    this.openSheet(tab)
  }
  openSheet(tab: Tab) {
    sfx(this.sheet.hidden ? 'open' : 'tab')
    this.el.querySelector<HTMLElement>('.hud-cheats')!.hidden = true
    if (tab !== 'mons' || !this.openMon) this.hideSummary()
    const was = this.journalOpen
    if (tab !== this.tab) this.dropAsks('menu')
    this.tab = tab
    this.note = ''
    this.sheet.hidden = false
    if (!was && this.journalOpen) this.seeJournal()
    this.renderSheet()
    this.markStrip()
    if (tab === 'friends') void this.loadFriends()
  }
  /**
   * A press outside an open window closes it (2026-11-18, Paul: not just the red X). Returns true
   * if it closed something, so the press doesn't also act on the island. The menu strip, dialogs
   * and the catch window don't count as outside.
   */
  closeOutside(t: Element) {
    if (t.closest('.hud-strip, .hud-pop, .hud-dialog, .hud-catch, .hud-arrange, .debug')) return false
    const cheats = this.el.querySelector<HTMLElement>('.hud-cheats')!
    if (!cheats.hidden && !t.closest('.hud-cheats')) {
      cheats.hidden = true
      return true
    }
    if (!this.sheet.hidden && !t.closest('.sheet-panel')) {
      this.closeSheet()
      return true
    }
    const sum = this.el.querySelector<HTMLElement>('.hud-summary')!
    // the island canvas handles its own taps (another Pokémon opens its card instead)
    if (!sum.hidden && !t.closest('.hud-summary') && t.tagName !== 'CANVAS') {
      this.hideSummary()
      return true
    }
    return false
  }
  closeSheet() {
    this.dropAsks('menu')
    this.mailNew.clear()
    if (!this.sheet.hidden) sfx('close')
    this.sheet.hidden = true
    this.markStrip()
  }
  refreshSheet() {
    if (!this.sheet.hidden) this.renderSheet()
  }
  private async loadFriends() {
    if (this.h.cloud.state() !== 'ready') return
    this.friendsCache = await this.h.cloud.friends()
    if (this.tab === 'friends' && !this.sheet.hidden) this.renderSheet()
  }

  private sub: Partial<Record<Tab, string>> = {}
  private journalFresh = false
  private mailFresh = false
  /** Letters that were unread when Mail opened: they stay marked new until it closes. */
  private mailNew = new Set<number>()
  private get mailOpen() {
    return !this.sheet.hidden && this.tab === 'friends' && this.subOf('friends') === 'mail'
  }
  private get journalOpen() {
    return !this.sheet.hidden && this.tab === 'island' && this.subOf('island') === 'journal'
  }
  /** Opening the Journal: what came since last time is marked new, and now counts as seen. */
  private seeJournal() {
    this.logFrom = this.game.save.logSeen
    this.logPage = 0
    this.game.save.logSeen = this.game.now()
    this.game.persist()
  }
  private lastView = ''
  private subsFor(tab: Tab) {
    return this.h.friendMode && tab === 'island' ? FRIEND_SUBS : SUBS[tab]
  }
  private subOf(tab: Tab) {
    const subs = this.subsFor(tab)
    const cur = this.sub[tab]
    return (cur && subs?.some(([id]) => id === cur) ? cur : subs?.[0][0]) ?? ''
  }
  /** A panel laid over the bottom of the open menu (the Box's picked Pokémon); set while a view renders. */
  private overlay = ''
  private renderSheet() {
    this.overlay = ''
    let title = this.h.friendMode && this.tab === 'island' ? 'Friend Island' : TABS.find(([id]) => id === this.tab)![1]
    // the shop's wallet rides in its title bar, so the whole shop fits one screen (Paul, 2026-12-07)
    if (this.tab === 'shop') title += shopWallet(this.game)
    const subs = this.subsFor(this.tab)
    const cur = this.subOf(this.tab)
    const count = (id: string) => {
      const s = this.game.save
      if (this.tab !== 'mons') return ''
      const n = id === 'box' ? s.mons.filter((m) => this.game.roleOf(m.id) === 'box').length : id === 'eggs' ? s.eggs.length : id === 'helpers' ? this.game.helpers.length + (s.expedition ? 1 : 0) : 0
      return n ? ` ${n}` : ''
    }
    const bar = subs ? `<div class="segs subtabs">${subs.map(([id, label]) => `<button class="seg${id === cur ? ' on' : ''}${(id === 'journal' && this.journalFresh) || (id === 'mail' && this.mailFresh) ? ' fresh' : ''}" data-sub="${id}">${label}${count(id)}</button>`).join('')}</div>` : ''
    const body =
      this.tab === 'mons'
        ? this.monsTab()
        : this.tab === 'bag'
          ? this.bagTab()
          : this.tab === 'shop'
          ? shop(this.game, this.h, this.sheet, this)
          : this.tab === 'dex'
          ? this.dexTab()
          : this.tab === 'island'
            ? this.islandTab()
            : this.tab === 'goals'
              ? this.goalsTab()
            : this.tab === 'friends'
              ? this.friendsTab()
              : this.moreTab()
    const view = `${this.tab}:${cur}`
    const scroll = view === this.lastView ? (this.sheet.querySelector('.sheet-body')?.scrollTop ?? 0) : 0
    this.lastView = view
    // in the small window the sub-tabs take the title's place, so the page keeps its room
    const small = this.el.classList.contains('compact') && !!bar
    this.sheet.innerHTML = `
      <div class="px-panel sheet-panel">
        <div class="sheet-head">${small ? bar : `<p class="sheet-title">${title}</p>`}<button class="close-x" data-act="close" aria-label="Close"></button></div>
        ${small ? '' : bar}
        <div class="sheet-body">${this.introCard(introKey(this.tab, cur))}${this.note ? `<p class="note flash">${esc(this.note)}</p>` : ''}${body}</div>
        ${this.overlay}
      </div>`
    const sb = this.sheet.querySelector('.sheet-body')
    if (sb) sb.scrollTop = scroll
  }

  /** Wooper's card the first time a view is opened (intros.ts); Got it puts it away for good. */
  private introCard(key: string) {
    const text = INTROS[key]
    const tips = this.game.save.tips ?? []
    if (!text || tips.includes(`tab:${key}`) || (OLD_INTRO[key] && tips.includes(`tab:${OLD_INTRO[key]}`))) return ''
    return `<div class="intro-card"><img class="intro-face" src="${portraitUrl(GUIDE_DEX)}" alt="" /><div><p>${text}</p><button class="px-btn small primary" data-introok="${key}">Got it</button></div></div>`
  }

  // Pokémon, in sub-tabs: Party, Helpers, Box, Eggs
  private monsTab() {
    const g = this.game
    const s = g.save
    const locked = g.inSession ? `<p class="note">Locked while focusing.</p>` : ''
    const view = this.subOf('mons')
    if (view === 'party') return locked + g.party.map((m) => this.monRow(m)).join('') + `<p class="hint">Party ${g.party.length} of ${PARTY_MAX}. Tap one for its choices.</p>`
    if (view === 'helpers') return locked + this.helpersView()
    if (view === 'box') {
      // a sort switch (Paul, 2026-11-30): newest first, highest level first, or by Pokédex number
      const sort = s.settings.boxSort ?? 'new'
      const box = s.mons.filter((m) => g.roleOf(m.id) === 'box')
      if (!box.length) return `<p class="hint">The box is empty.</p>`
      if (sort === 'new') box.reverse()
      else if (sort === 'level') box.sort((a, b) => b.level - a.level || a.dex - b.dex)
      else box.sort((a, b) => a.dex - b.dex || b.level - a.level)
      const sorter = `<div class="segs box-sort" role="group" aria-label="Sort the Box">${([['new', 'Newest'], ['level', 'Level'], ['dex', 'Pokédex']] as const).map(([k, l]) => `<button class="seg${sort === k ? ' on' : ''}" data-boxsort="${k}">${l}</button>`).join('')}</div>`
      const picked = box.find((m) => m.id === this.openMon)
      const grid = box.map((m) => `<button class="box-cell${m.id === this.openMon ? ' on' : ''}" data-open="${m.id}" title="${esc(g.name(m))}"><img src="${portraitUrl(m.dex)}" alt=""${m.shiny ? ' class="shiny-img"' : ''} /><span>Lv${m.level}${m.shiny ? '*' : ''}</span></button>`).join('')
      // the picked one's choices come up over the bottom of the Box, not far below the grid (2026-11-17)
      if (picked) this.overlay = `<div class="sheet-overlay">${this.monCard(picked, `data-open="${picked.id}"`)}</div>`
      return locked + sorter + `<div class="box-grid">${grid}</div>` + (picked ? '<div class="overlay-room"></div>' : `<p class="hint">Tap one for its choices.</p>`)
    }
    if (view === 'eggs') {
      // show, don't tell (Paul, 2026-11-30): the eggs stand side by side in the nest, each with its
      // meter under it, instead of a list of rows
      const n = g.eggMax
      const spots = Array.from({ length: n }, (_, i) => s.eggs[i])
      const extra = s.eggs.length - n
      return `<div class="nest-view" style="--n:${n}">
          <div class="nest-eggs">${spots.map((e) => `<div class="nest-spot">${e ? `<img class="nest-egg${e.progress / e.need >= 0.85 ? ' near' : ''}" src="${EGG_IMG}" alt="An egg" />` : ''}</div>`).join('')}</div>
          <img class="nest-bowl" src="${nestImg(n)}" alt="" />
          <div class="nest-meters">${spots.map((e) => (e ? `<div class="nest-meter"><span class="bar"><i style="width:${Math.round((e.progress / e.need) * 100)}%"></i></span><span class="hint"><span>${Math.max(0, Math.ceil(e.need - e.progress))}</span> <span>min</span></span></div>` : '<div class="nest-meter"><span class="hint">Empty</span></div>')).join('')}</div>
        </div>
        <p class="hint nest-line">${s.eggs.length ? 'Each egg hatches after the focused minutes under it.' : 'No eggs yet. They come from the Day Care, finds, streaks and trips.'}${extra > 0 ? ` ${extra === 1 ? 'One more egg waits' : `${extra} more eggs wait`} for room.` : ''}</p>
        ${this.h.friendMode ? '' : `<div class="row-actions nest-move"><button class="px-btn small" data-nestmove="1" ${g.inSession ? 'disabled' : ''}>Move the nest</button></div>`}`
    }
    return ''
  }

  /** The Bag: everything you carry, as a grid (its own button since 2026-11-18). */
  private bagTab() {
    const s = this.game.save
    const item = (id: string, name: string, n: number) => `<div class="bag-cell" title="${name}">${icon(id)}<span>${name}</span><b>×${n}</b></div>`
    const cells = [
      item('shoal-shell', 'Shells', s.shells),
      item('star-piece', 'Star Pieces', s.starPieces),
      item('oran-berry', 'Oran Berries', s.berries),
      ...BALLS.map((b) => item(b.id, b.name, s.balls[b.id])),
      ...FOODS.filter((f) => s.foods[f.id]).map((f) => item(f.id, f.name, s.foods[f.id]!)),
      ...Object.entries(s.bag).filter(([, n]) => n > 0).map(([k, n]) => item(k, stoneName(k), n)),
    ]
    return `<div class="bag-grid">${cells.join('')}</div>`
  }
  /**
   * Helpers (2026-11-18, Paul: too many choices at the start). Each task is one row: open ones have
   * an arrow that unfolds what it does, what it brings and who is on it; tasks not open yet are
   * greyed behind a lock with what opens them.
   */
  private openTasks = new Set<string>()
  private helpersView() {
    const g = this.game
    const s = g.save
    const here = s.island
    // the type a job needs is a badge, not a sentence, and each task says what it does in one short
    // sentence (Paul, 2026-11-30: "the descriptions are too long")
    const badges = (ts: string[]) => ts.map((t) => `<span class="type t-${t}">${t.toUpperCase()}</span>`).join(' ')
    type Task = { id: string; name: string; what: string; who: Mon[]; status: string; lockedBy?: string; extra?: string; role?: Role; room: boolean; types?: string[] }
    const job = (id: JobId) => JOBS.find((j) => j.id === id)!
    const onJob = (id: JobId) => (s.jobs[id] ? [g.mon(s.jobs[id]!)].filter((m): m is Mon => !!m) : [])
    const ex = s.expedition
    const traveller = ex ? g.mon(ex.id) : s.homecoming ? g.mon(s.homecoming.id) : undefined
    const dc = s.daycare.ids.filter(Boolean).map((id) => g.mon(id!)).filter((m): m is Mon => !!m)
    // a task opens on an island, then with focused hours (Paul, 2026-12-04)
    const islandLock = (id: string) => {
      const isl = taskIsland(id)
      return g.reached(isl) ? undefined : `Opens on ${ISLANDS.find((i) => i.id === isl)!.name}`
    }
    const hoursLock = (id: string) => islandLock(id) ?? (g.taskOpen(id) ? undefined : `At ${TASK_HOURS[id]} ${TASK_HOURS[id] === 1 ? 'hour' : 'hours'}`)
    const jobTask = (id: JobId, what: string): Task => {
      const j = job(id)
      const who = onJob(id)
      const lockedBy =
        hoursLock(id) ??
        (j.needsDecor && !Object.values(s.decor.slots).includes(j.needsDecor) ? 'Needs a Campfire' : undefined) ??
        (j.needsLandmark && !g.restored(j.needsLandmark) ? 'After the lighthouse' : undefined)
      return { id, name: j.name, what, who, status: who[0] ? g.name(who[0]) : 'Empty', lockedBy, role: `job:${id}`, room: !who.length, types: j.types }
    }
    const every = (id: JobId) => job(id).every
    const tasks: Task[] = [
      jobTask('bush', `It grows an Oran Berry every ${every('bush')} focused minutes.`),
      {
        id: 'trips',
        name: 'Trips',
        what: 'It comes back with shells and finds.',
        who: traveller ? [traveller] : [],
        status: s.homecoming ? 'Back' : ex && traveller ? `${ex.progress} of ${ex.need} min` : 'Nobody away',
        lockedBy: hoursLock('trips'),
        room: !ex && !s.homecoming,
      },
      {
        id: 'daycare',
        name: 'Day Care',
        what: `Two here lay an egg every ${DAYCARE_EVERY} focused minutes.`,
        who: dc,
        status: `${dc.length} of ${s.daycare.ids.length}`,
        lockedBy: hoursLock('daycare'),
        role: 'daycare',
        room: s.daycare.ids.includes(null),
      },
      jobTask('dig', `It digs up a find every ${every('dig')} focused minutes.`),
      jobTask('lookout', `It spots a visitor every ${every('lookout')} focused minutes.`),
      jobTask('campfire', `It makes 3 shells every ${every('campfire')} focused minutes.`),
      jobTask('garden', `It grows food every ${every('garden')} focused minutes.`),
      { ...jobTask('fortune', 'It shows who comes next.'), extra: onJob('fortune').length ? `<span class="fortune">${g.likelyVisitors(3).map((d) => `<img class="silhouette" src="${portraitUrl(d)}" alt="" />`).join('')}</span>` : '' },
      jobTask('generator', 'It keeps the lighthouse lit.'),
      ...(here === 'ember' ? [{ ...jobTask('forge', 'It turns a common stone into the one you choose.'), extra: onJob('forge').length ? `<button class="px-btn small" data-forge="1">${s.forgeTarget ? stoneName(s.forgeTarget) : 'Choose a stone'}</button>` : '' }] : []),
    ]
    return tasks
      .map((t) => {
        if (t.lockedBy)
          return `<div class="task-row locked"><span class="task-lock">${LOCK_SVG}</span><span class="task-name">${t.name}</span><span class="hint task-status">${t.lockedBy}</span></div>`
        const open = this.openTasks.has(t.id)
        // who is on it, as faces, with an empty circle for each free place (Paul, 2026-11-30)
        const cap = t.id === 'daycare' ? s.daycare.ids.length : 1
        const faces = `${t.who.map((m) => `<img class="task-face" src="${portraitUrl(m.dex)}" alt="${esc(g.name(m))}" title="${esc(g.name(m))}" />`).join('')}${'<i class="task-free" aria-hidden="true"></i>'.repeat(Math.max(0, cap - t.who.length))}`
        const note = t.id === 'trips' && t.who.length ? `<span class="hint">${t.status}</span>` : ''
        const head = `<button class="task-row" data-task="${t.id}" aria-expanded="${open}" aria-label="${t.name}, ${t.who.length ? t.who.map((m) => g.name(m)).join(' and ') : 'nobody yet'}"><i class="task-arrow${open ? ' open' : ''}"></i><span class="task-name">${t.name}</span><span class="task-status">${note}${faces}</span></button>`
        if (!open) return head
        const who = t.who.map((m) => this.monRow(m)).join('')
        return `${head}<div class="task-body"><p class="hint">${t.what}${t.types ? ` ${badges(t.types)}` : ''}</p>${t.extra ?? ''}${who}${t.room && !g.inSession ? this.helperPick(t.id, t.role) : ''}</div>`
      })
      .join('')
  }
  /** Who could go: a row of faces under an open task (Paul, 2026-11-30: send Pokémon from Helpers). */
  private tripPick: string | null = null
  private fteamPick = false
  private helperPick(task: string, role?: Role) {
    const g = this.game
    const s = g.save
    const can = s.mons
      .filter((m) => {
        const r = g.roleOf(m.id)
        if (g.isPartner(m.id) || (r !== 'party' && r !== 'box')) return false
        if (r === 'party' && s.party.length <= 1) return false
        if (role?.startsWith('job:')) return g.canDoJob(m, role.slice(4) as JobId)
        return true
      })
      .sort((a, b) => b.level - a.level)
      .slice(0, 18)
    if (!can.length) return `<p class="hint">Nobody here can do this yet.</p>`
    const faces = can.map((m) => `<button class="pick-face${this.tripPick === m.id && task === 'trips' ? ' on' : ''}" data-hpick="${task}|${m.id}" title="${g.name(m)} Lv${m.level}" aria-label="${g.name(m)}, level ${m.level}"><img src="${portraitUrl(m.dex)}" alt="" /><i>${m.level}</i></button>`).join('')
    let trips = ''
    const tm = task === 'trips' && this.tripPick ? g.mon(this.tripPick) : undefined
    if (tm) {
      const far = [...g.destinations].reverse().find((d) => tm.level >= d.level)
      trips = `<div class="row-actions"><button class="px-btn small" data-trip="${tm.id}|0">Shore</button><button class="px-btn small" data-trip="${tm.id}|1">Far shore</button>${far ? `<button class="px-btn small" data-trip="${tm.id}|${far.id}">${far.name}</button>` : ''}</div>`
    }
    return `<p class="hint pick-title">${task === 'trips' ? (tm ? `Where does ${g.name(tm)} go?` : 'Who goes?') : 'Who helps?'}</p><div class="pick-faces">${faces}</div>${trips}`
  }
  /** How a species evolves, for its Pokédex entry; with one of yours, its friendship bond too. */
  private evoText(dex: number, m?: Mon) {
    const g = this.game
    const opts = (g.species(dex)?.evolvesTo ?? []).filter((e) => g.species(e.dex))
    if (!opts.length) return 'It does not evolve further.'
    const own = !!m
    if (!m) m = { focusedMin: 0 } as Mon
    const bondLine = (on: boolean) => (on && own ? ` ${icon('soothe-bell', 'ico-s')}Bond ${fmtMinutes(Math.min(m.focusedMin, BOND_FOR_FRIENDSHIP))} of ${fmtMinutes(BOND_FOR_FRIENDSHIP)}.` : '')
    // many branches (Eevee): one short line instead of every form (Paul, 2026-11-11)
    if (opts.length > 2) {
      const ways = [opts.some((e) => e.item) ? 'with an evolution stone' : '', opts.some((e) => e.friendship) ? 'by friendship' : '', opts.some((e) => e.level) ? 'by leveling up' : ''].filter(Boolean)
      return `Evolves ${list(ways)}.${bondLine(opts.some((e) => e.friendship))}`
    }
    const lv = opts.filter((e) => e.level).map((e) => `at level ${e.level} into ${g.name(e.dex)}`)
    const st = opts.filter((e) => e.item).map((e) => `with ${aStone(e.item!)}${e.time ? ` at ${e.time}` : ''} into ${g.name(e.dex)}`)
    const tr = opts.filter((e) => e.trade).map((e) => `when traded into ${g.name(e.dex)}`)
    const fr = opts.filter((e) => e.friendship).map((e) => `by friendship ${e.time ? `during the ${e.time} ` : ''}into ${g.name(e.dex)}`)
    const bond = fr.length && own ? ` ${icon('soothe-bell', 'ico-s')}Bond ${fmtMinutes(Math.min(m.focusedMin, BOND_FOR_FRIENDSHIP))} of ${fmtMinutes(BOND_FOR_FRIENDSHIP)}.` : ''
    return `Evolves ${list([...lv, ...st, ...fr, ...tr])}.${bond}`
  }
  private confirm(m: Mon, text: string, yes: () => void) {
    this.ask({
      dex: m.dex,
      text,
      actions: [
        { label: 'Yes', primary: true, run: yes },
        { label: 'No', run: () => {} },
      ],
    })
  }
  private roleQuestion(m: Mon, r: Role) {
    const g = this.game
    const name = g.name(m)
    const lives = g.livesOn(m.id)
    if (r === 'party') return lives ? `Move ${name} here to your party? It leaves ${ISLANDS.find((i) => i.id === lives)!.name}.` : `Move ${name} to your party?`
    if (r === 'box') return `Put ${name} in the Box? It rests there and doesn't grow.`
    if (r === 'daycare') return `Leave ${name} at the Day Care?`
    const job = JOBS.find((j) => `job:${j.id}` === r)
    return job ? `Give ${name} the ${job.name.toLowerCase()} job?` : `Move ${name}?`
  }
  /** Where a Pokémon is, in a few words (its card's status line and its row). */
  private whereText(m: Mon) {
    const g = this.game
    const role = g.roleOf(m.id)
    const ex = g.save.expedition
    const lives = g.livesOn(m.id)
    if (lives && role === 'box') return `Lives on ${ISLANDS.find((i) => i.id === lives)!.name}`
    if (role === 'party') return g.isPartner(m.id) ? 'Your partner, in your party' : 'In your party'
    if (role === 'box') return 'Resting in the Box'
    if (role === 'daycare') return 'At the Day Care'
    if (role === 'expedition') return ex ? `Away, ${ex.progress} of ${ex.need} min` : 'Away on a trip'
    return JOBS.find((j) => `job:${j.id}` === role)?.name ?? ''
  }
  /**
   * A Pokémon's request on its card (Paul, 2026-12-07): what it wants in one plain sentence, what
   * it pays, and a button when you can give it from here.
   */
  private askHtml(m: Mon, btn: (attrs: string, label: string, dis?: boolean, primary?: boolean) => string) {
    const g = this.game
    const a = g.askOf(m.id)
    if (!a) return ''
    const name = esc(g.name(m))
    const thing = g.askThing(a)
    const locked = g.inSession
    const pay = `It will give you ${ASKS[a.kind].shells} shells, and it gains ${g.askExp(m, a.kind)} EXP.`
    let line = ''
    let act = ''
    if (a.kind === 'pat') {
      line = `${name} would like a pat.`
      act = btn(`data-ask="${a.id}"`, 'Pet', locked, true)
    } else if (a.kind === 'berry' || a.kind === 'food' || a.kind === 'star') {
      line = a.kind === 'berry' ? `${name} is hungry and would like ${thing}.` : a.kind === 'star' ? `${name} is looking for ${thing}.` : `${name} is craving ${thing}.`
      const have = g.canGive(a)
      act = btn(`data-ask="${a.id}"`, `Give ${thing}`, locked || !have, true)
      if (!have && !locked)
        act += `<span class="hint">${a.kind === 'berry' ? 'The bush grows them while you focus.' : a.kind === 'star' ? 'They come with new kinds of Pokémon and from dungeons.' : 'Kecleon sells it in the shop.'}</span>`
    } else if (a.kind === 'focus') {
      line = `${name} wants to focus with you. Finish a session with it in your party.`
    } else {
      const who = g.name(a.dex ?? 0)
      line = `${name} would like to meet your ${esc(who)}. Bring ${esc(who)} into your party here.`
      const other = g.save.mons.find((x) => x.dex === a.dex && g.roleOf(x.id) === 'box')
      if (other) act = btn(`data-role="${other.id}|party"`, `Bring ${esc(who)} here`, locked || g.save.party.length >= PARTY_MAX, true)
    }
    return `<p class="act-label">Asks</p><div class="ask-cell"><p class="ask-line">${line}</p><p class="hint">${pay}</p>${act ? `<div class="row-actions">${act}</div>` : ''}</div>`
  }
  /**
   * One card for a Pokémon wherever it opens (Paul, 2026-11-30): tapped on the island, picked in the
   * Box, or opened in Party or Helpers. Who it is, its EXP and where it is, then Care, Stay and Trip
   * with each label beside its buttons. `close` is the close button's attribute; `pet` adds Pet.
   */
  private monCard(m: Mon, close: string, pet = false) {
    const g = this.game
    const s = g.save
    const role = g.roleOf(m.id)
    const lives = g.livesOn(m.id)
    const need = expToNext(m.level)
    const maxed = m.level >= MAX_LEVEL
    const types = (g.species(m.dex)?.types ?? ['normal']).map((t) => `<span class="type t-${t}">${t.toUpperCase()}</span>`).join('')
    const locked = g.inSession
    const usable = g.evolutionOptions(m).filter((e: Evolution) => e.item && (s.bag[e.item] ?? 0) > 0)
    const btn = (attrs: string, label: string, dis = false, primary = false) => `<button class="px-btn small${primary ? ' primary' : ''}" ${attrs} ${dis ? 'disabled' : ''}>${label}</button>`
    const away = role === 'expedition' || g.isPartner(m.id) // your partner always stays with you
    const busy = locked || (role === 'party' && s.party.length <= 1)
    const stays = away
      ? []
      : [
          role !== 'party' ? btn(`data-role="${m.id}|party"`, lives ? 'Move here' : 'Party', locked || s.party.length >= PARTY_MAX) : '',
          role !== 'box' ? btn(`data-role="${m.id}|box"`, 'Box', busy) : '',
          role !== 'daycare' && g.taskOpen('daycare') ? btn(`data-role="${m.id}|daycare"`, 'Day Care', busy || !s.daycare.ids.includes(null)) : '',
          ...JOBS.filter((j) => g.canDoJob(m, j.id) && role !== `job:${j.id}`).map((j) => btn(`data-role="${m.id}|job:${j.id}"`, j.name, busy || !!s.jobs[j.id])),
        ].filter(Boolean)
    // which island it lives on (Paul, 2026-12-04): before this the only way to move one was to
    // sail there and add it to your party
    const reached = ISLANDS.filter((i) => g.reached(i.id))
    const livesNow = role === 'party' ? s.island : lives
    const islandRow =
      away || reached.length < 2
        ? ''
        : reached
            .map((i) => btn(`data-moveto="${m.id}|${i.id}"`, i.name, busy || livesNow === i.id, livesNow === i.id))
            .join('')
    // trips are named by where they go; the question says how long
    const far = [...g.destinations].reverse().find((d) => m.level >= d.level)
    const tripOff = busy || !!s.expedition || !!s.homecoming
    const trips = away || !g.taskOpen('trips') ? '' : [btn(`data-trip="${m.id}|0"`, 'Shore', tripOff), btn(`data-trip="${m.id}|1"`, 'Far shore', tripOff), far ? btn(`data-trip="${m.id}|${far.id}"`, far.name, tripOff) : ''].join('')
    const stoneRow =
      this.stonePick === m.id
        ? `<div class="row-actions stone-row">${usable.map((e) => btn(`data-give="${m.id}:${e.item}"`, `${icon(e.item!, 'ico-s')}${g.name(e.dex)}`)).join('')}${btn('data-stonecancel="1"', 'Cancel')}</div>`
        : ''
    const notes = [m.heldItem ? `${icon(m.heldItem, 'ico-s')}Holding ${aStone(m.heldItem)}.` : '', m.noEvolve ? 'Ready to evolve.' : ''].filter(Boolean).join(' ')
    const head = `<div class="sum-head"><img class="sum-face" src="${portraitUrl(m.dex, 'Happy')}" alt="" onerror="this.src='${portraitUrl(m.dex)}'" />
          <div class="sum-id"><p>${esc(g.name(m))} <span class="hint">Lv${m.level}</span>${m.shiny ? ' <span class="shiny-mark">Shiny</span>' : ''}</p><p class="sum-types">${types}</p></div>
          <button class="close-x" ${close} aria-label="Close"></button></div>`
    if (this.movePick === m.id) return `<div class="mon-card picking">${head}<div class="mon-detail compact-acts">${this.movesHtml(m, btn)}</div></div>`
    return `
      <div class="mon-card">
        <div class="sum-head"><img class="sum-face" src="${portraitUrl(m.dex, 'Happy')}" alt="" onerror="this.src='${portraitUrl(m.dex)}'" />
          <div class="sum-id"><p>${esc(g.name(m))} <span class="hint">Lv${m.level}</span>${m.shiny ? ' <span class="shiny-mark">Shiny</span>' : ''}</p><p class="sum-types">${types}</p></div>
          <button class="close-x" ${close} aria-label="Close"></button></div>
        <p class="sum-line"><span class="hint">EXP</span><span class="thin wide"><i style="width:${expPct(m)}%"></i></span><span class="hint">${maxed ? 'At its highest level.' : `${need - m.exp} to Lv${m.level + 1}`}</span></p>
        <p class="sum-line hint">${this.whereText(m)}. ${fmtMinutes(m.focusedMin)} together.</p>
        ${notes ? `<p class="sum-line hint">${notes}</p>` : ''}
        <div class="mon-detail compact-acts">
          ${this.askHtml(m, btn)}
          <p class="act-label">Care</p>
          <div class="row-actions">
            ${maxed ? `<button class="px-btn small primary off" data-feed="${m.id}">${icon('oran-berry', 'ico-s')}Feed</button>` : btn(`data-feed="${m.id}"`, `${icon('oran-berry', 'ico-s')}Feed +${berryExp(m.level)}`, locked || s.berries <= 0, true)}
            ${pet ? btn('data-s="pet"', 'Pet') : ''}
            ${m.dex === 351 ? btn('data-sunny="1"', g.castformReady ? 'Sunshine' : 'Sunny tomorrow', !g.castformReady) : ''}
            ${usable.length && !m.heldItem ? btn(`data-stones="${m.id}"`, 'Give a stone', locked) : ''}
            ${m.heldItem ? btn(`data-take="${m.id}"`, 'Take stone', locked) : ''}
            ${m.noEvolve ? btn(`data-allow="${m.id}"`, 'Let it evolve') : ''}
            ${g.canSailorTrade(m.id) ? btn(`data-sailor="${m.id}"`, "Sailor's trade", locked, true) : ''}
          </div>
          ${stoneRow}
          ${this.movesHtml(m, btn)}
          ${stays.length ? `<p class="act-label">Stay</p><div class="row-actions">${stays.join('')}</div>` : ''}
          ${islandRow ? `<p class="act-label">Island</p><div class="row-actions">${islandRow}</div>` : ''}
          ${trips ? `<p class="act-label">Trip</p><div class="row-actions">${trips}</div>` : ''}
          ${!away && !g.species(m.dex)?.guardian ? `<p class="act-label">Goodbye</p><div class="row-actions">${btn(`data-release="${m.id}"`, 'Release', !g.canRelease(m.id))}</div>` : ''}
        </div>
      </div>`
  }
  /**
   * Its dungeon moves on the card (2026-12-01): the four it uses, numbered by their key, and Change,
   * which opens the six it can learn in two columns (its own type on the left, coverage and support
   * on the right), the same picker as at the dungeon door.
   */
  private movesHtml(m: Mon, btn: (attrs: string, label: string, dis?: boolean, primary?: boolean) => string) {
    const types = this.game.species(m.dex)?.types ?? ['normal']
    if (this.movePick !== m.id) {
      const four = movesFor(types, m.level, m.moves)
      return `<p class="act-label">Moves</p><div class="row-actions mv-row">${four.map((mv, i) => `<span class="mv-chip"><span class="type t-${mv.type}">${i + 1}</span>${mv.name}</span>`).join('')}${btn(`data-moves="${m.id}"`, 'Change')}</div>`
    }
    const mine = this.moveSlots
    const empty = mine.filter((x) => !x).length
    const six = learnable(types, m.level)
      .map((mv) => {
        const n = mine.indexOf(mv.id)
        // one line each: the door's Moves screen has room for what each one does, the card keeps it in the tooltip
        return `<button class="mv-opt${n >= 0 ? ' on' : ''}" data-mvset="${mv.id}" aria-pressed="${n >= 0}" title="${moveLine(mv)}"><i>${n >= 0 ? n + 1 : ''}</i><span class="mv-nm">${mv.name}</span><span class="type t-${mv.type}">${mv.type.toUpperCase()}</span><span class="mv-rc">${reachWord(mv)}</span></button>`
      })
      .join('')
    const note = this.moveNote || (empty ? `Choose ${empty === 1 ? 'one more' : `${empty} more`}.` : 'Its four moves in dungeons.')
    return `<div class="mv-pick"><p class="hint">${note}</p><div class="mv-grid">${six}</div><div class="row-actions">${btn('data-movesdone="1"', 'Done', false, true)}</div></div>`
  }
  /** A Pokémon in a list: a row, or its card once opened. */
  private monRow(m: Mon) {
    const g = this.game
    const inParty = g.save.party.includes(m.id)
    if (this.openMon === m.id) return `<div class="mon-row open${inParty ? ' in' : ''}">${this.monCard(m, `data-open="${m.id}"`)}</div>`
    const pct = expPct(m)
    const role = g.roleOf(m.id)
    const status =
      role !== 'party' && role !== 'box'
        ? this.whereText(m)
        : g.livesOn(m.id) && role === 'box'
          ? this.whereText(m)
          : m.heldItem
            ? `${icon(m.heldItem, 'ico-s')} Holding ${aStone(m.heldItem)}.`
            : m.noEvolve
              ? 'Ready to evolve.'
              : `${g.isPartner(m.id) ? 'Your partner. ' : ''}${fmtMinutes(m.focusedMin)} together`
    return `
      <div class="mon-row${inParty ? ' in' : ''}">
        <button class="mon-head" data-open="${m.id}">
          <img src="${portraitUrl(m.dex)}" alt="" />
          <span class="mon-main">
            <span class="mon-name"><strong>${g.name(m)}</strong> <span>Lv ${m.level}</span></span>
            <span class="bar"><i style="width:${pct}%"></i></span>
            <span class="hint">${status}</span>
          </span>
        </button>
      </div>`
  }

  // Pokédex: every species on the island, and how to get the ones you lack
  private dexTab() {
    const g = this.game
    const seen = new Set(g.save.seen)
    const caught = new Set(g.save.caught)
    // the other regions' starters never pass by; they show only once you have one
    const all = Object.keys(g.roster)
      .map(Number)
      .filter((d) => (g.roster[d].islands?.length ?? 1) > 0 || seen.has(d) || caught.has(d))
      .sort((a, b) => a - b)
    const cells = all
      .map((d) => {
        const cls = caught.has(d) ? 'caught' : seen.has(d) ? 'seen' : 'unseen'
        if (caught.has(d)) seen.add(d)
        return `<button class="dex-cell ${cls}${this.dexPick === d ? ' on' : ''}" data-dex="${d}" aria-label="${seen.has(d) ? g.name(d) : 'Unknown'}">${seen.has(d) ? `<img src="${portraitUrl(d)}" alt="" />` : `<span>${d}</span>`}${g.save.shinies?.includes(d) ? '<i class="dex-shiny"></i>' : ''}</button>`
      })
      .join('')
    let caption = ''
    if (this.dexPick) {
      const d = this.dexPick
      const sp = g.species(d)
      const known = seen.has(d)
      const from = Object.entries(g.roster).find(([, s]) => s.evolvesTo.some((e) => e.dex === d))
      const how = (() => {
        if (sp.stage === 1 && sp.rarity === 'deep') return 'Locked in a cage in a dungeon. Find the key on that floor to free it.'
        if (sp.rarity === 'mythical') return d === 151 ? 'Mythical. It drifts over a Friend Island now and then.' : 'Mythical. It comes to a Friend Island when its wish comes true.'
        if (sp.stage === 1) return `${sp.rarity === 'starter' ? 'Starter.' : `${sp.rarity === 'common' ? 'Common' : sp.rarity === 'uncommon' ? 'Uncommon' : 'Rare'}.`} ${g.lureNotes(d, (id) => decorDef(id)?.name ?? id).join(' ')}`
        if (!from) return ''
        const e = from[1].evolvesTo.find((x) => x.dex === d)!
        const fromName = known || seen.has(Number(from[0])) ? from[1].name : 'another Pokémon'
        if (e.level) return `${fromName}, level ${e.level}.`
        if (e.item) return `${fromName} with ${aStone(e.item)}.`
        return `${fromName}, friendship${e.time ? ` by ${e.time}` : ''}.`
      })()
      // how it evolves lives here, not on each Pokémon's card (2026-11-18, Paul)
      const mine = g.save.mons.filter((x) => x.dex === d).sort((a, b) => b.focusedMin - a.focusedMin)[0]
      caption = `<strong>${known ? sp.name : `No. ${d}`}</strong>. ${how}${known ? ` ${this.evoText(d, mine)}` : ''}`
    }
    return `<p class="note">Seen ${seen.size} · Caught ${caught.size} · ${all.length}</p>
      <div class="dex-grid">${cells}</div><p class="hint dex-cap">${caption}</p>`
  }

  /** Where you are, its guardian, the other islands and what opens them, and how the island grows. */
  private islandsHtml() {
    const g = this.game
    const here = g.islandDef
    const gd = here.guardian
    const beaten = g.save.guardians.includes(here.id)
    const dex = g.dexOf(here.id)
    const others = ISLANDS.filter((i) => i.id !== here.id)
      .map((i) => {
        const needs = g.sailNeeds(i.id)
        const can = g.canSail(i.id)
        const list = g.save.stash[i.id] || !needs.length ? '' : needs.map((n) => `<p class="hint"><i class="tick${n.done ? ' on' : ''}"></i>${n.text}</p>`).join('')
        return `<div class="decor-row"><div class="mon-main"><p>${i.name}</p>${list}</div><div class="row-actions row"><button class="px-btn small${can ? ' primary' : ''}" data-sail="${i.id}" ${!can || g.inSession ? 'disabled' : ''}>Sail</button></div></div>`
      })
      .join('')
    const hours = Math.floor(g.totalHours())
    const tide = g.tide()
    const growth = here.id === 'home' ? GROWTH.map((x) => `<p class="hint"><i class="tick${hours >= x.hours ? ' on' : ''}"></i>${x.hours} h: ${x.text}</p>`).join('') : ''
    return `<p class="row-title">${here.name}</p>
      <div class="stat-rows"><p><span>Pokédex</span><b>${dex.caught} of ${dex.all.length}</b></p><p><span>Focused</span><b>${hours} ${hours === 1 ? 'hour' : 'hours'}</b></p><p><span>This week's tide</span><b>${tide.type[0].toUpperCase() + tide.type.slice(1)}</b></p></div>
      <div class="decor-row"><img class="shop-ico mini-face" src="${portraitUrl(gd.dex)}" alt="" /><div class="mon-main"><p>${g.name(gd.dex)} <span class="hint">Lv${gd.level}</span></p><p class="hint">${beaten ? 'Beaten. It joined you.' : `Guardian, ${gd.where}.`}</p></div><div class="row-actions row">${beaten ? '' : `<button class="px-btn small primary" data-act="challenge" ${g.inSession ? 'disabled' : ''}>Enter</button>`}</div></div>
      ${growth}
      <p class="row-title">Islands</p>${others}`
  }

  /** Goals: this island and the next ones, the landmarks, and the Pokédex milestones. */
  private goalsTab() {
    const g = this.game
    const view = this.subOf('goals')
    if (view === 'restore') {
      const wallet = `<p class="inv"><span title="Shells">${icon('shoal-shell')}<b>×${g.save.shells}</b></span><span title="Star Pieces">${icon('star-piece')}<b>×${g.save.starPieces}</b></span></p>${g.inSession ? '<p class="note">Locked while focusing.</p>' : ''}`
      return g.save.island === 'home' || g.save.restored?.length ? wallet + this.landmarksHtml(g.inSession) : '<p class="hint">The landmarks are on Home Island.</p>'
    }
    if (view === 'milestones') return this.milestonesHtml()
    return this.islandsHtml()
  }
  /** Each island's Pokédex milestones: what 25, 50, 75 and 100 percent give, ticked once paid. */
  private milestonesHtml() {
    const g = this.game
    const paid = new Set(g.save.dexPaid ?? [])
    const gift: Record<number, (home: boolean) => string> = {
      25: () => 'A decoration',
      50: () => 'An egg',
      75: () => 'One more decoration spot',
      100: (home) => (home ? "Wooper's own egg" : 'A Pokédex statue'),
    }
    return ISLANDS.filter((i) => i.id === 'home' || i.id === g.save.island || g.save.stash[i.id] || g.dexOf(i.id).caught > 0)
      .map((i) => {
        const d = g.dexOf(i.id)
        const rows = DEX_MILESTONES.map((pct) => `<p class="hint"><i class="tick${paid.has(`${i.id}:${pct}`) ? ' on' : ''}"></i>${pct}%: ${gift[pct](i.id === 'home')}</p>`).join('')
        return `<p class="row-title">${i.name}</p><div class="stat-rows"><p><span>Pokédex</span><b>${d.caught} of ${d.all.length}</b></p></div>${rows}`
      })
      .join('')
  }

  // Island: decorations bought with shells, placed on fixed spots
  /** The Friend Island's Decor page: its own set, bought with shells and placed up here only. */
  private friendIslandTab() {
    const g = this.game
    const fi = g.friendIsland
    if (this.subOf('island') === 'wishes') return this.wishesView()
    const room = this.h.friendRoom?.()
    if (room && !room.host) return `<p class="note">This is ${esc(room.hostName || 'a friend')}'s Friend Island. You can decorate your own when you fly up from home.</p>`
    const locked = g.inSession
    const placed = new Set(Object.values(fi.decor.slots).filter(Boolean) as string[])
    const cat = (this.h.friendCatalog?.() ?? []).filter((c) => !c.wish || fi.decor.owned.includes(c.id))
    const cards = cat
      .map((item) => {
        const owned = fi.decor.owned.includes(item.id)
        const act = !owned
          ? `<button class="px-btn small${g.save.shells >= item.price ? ' primary' : ''}" data-fbuy="${item.id}" ${g.save.shells < item.price || locked ? 'disabled' : ''}>${icon('shoal-shell', 'ico-s')}${item.price}</button>`
          : placed.has(item.id)
            ? `<button class="px-btn small" data-fmove="${item.id}" ${locked ? 'disabled' : ''}>Move</button><button class="px-btn small" data-fstore="${item.id}" ${locked ? 'disabled' : ''}>Store</button>`
            : `<button class="px-btn small primary" data-fplace="${item.id}" ${locked ? 'disabled' : ''}>Place</button>`
        const lamp = owned && LAMPS.has(item.id) ? g.save.lamps?.[item.id] ?? { on: 0, owned: 0 } : null
        const reach = lamp
          ? `<p class="hint reach-label">Reach</p><div class="segs reach">${REACH.map((r, i) => `<button class="seg${lamp.on === i ? ' on' : ''}" data-reach="${item.id}|${i}">${r.name}</button>`).join('')}</div>`
          : ''
        return `<div class="decor-card${placed.has(item.id) ? ' on' : ''}${item.wish ? ' wish' : ''}" title="${esc(item.blurb)}"><p>${item.name}</p><p class="hint">${item.wish ? `For ${item.wish}` : owned ? (placed.has(item.id) ? 'Placed' : 'Stored') : 'Shop'}</p><div class="row-actions">${act}</div>${reach}</div>`
      })
      .join('')
    const wallet = `<p class="inv"><span title="Shells">${icon('shoal-shell')}<b>×${g.save.shells}</b></span></p>${locked ? '<p class="note">Locked while focusing.</p>' : ''}`
    return `${wallet}<div class="row-actions"><button class="px-btn small primary" data-arrange="1" ${locked ? 'disabled' : ''}>Arrange the island</button></div><p class="act-why">These decorations are only for the Friend Island. Double-click one up here to move it.</p><div class="decor-grid">${cards}</div>`
  }
  /** Wishes: each mythical's goal, how far along it is, and what came true. */
  private wishesView() {
    const ws = this.h.wishes?.() ?? []
    const g = this.game
    const rows = ws
      .map((w) => {
        const pct = Math.min(100, Math.round((w.have / w.need) * 100))
        const who = w.seen || w.caught ? esc(w.name) : '???'
        const state = w.caught ? `${who} lives here.` : w.granted ? `Wish granted. Place the ${esc(w.decor ?? 'decoration')} and ${who} may come after a session up here.` : w.need === 1 ? 'Not yet.' : `${Math.min(w.have, w.need)} of ${w.need} ${w.unit}`
        // who it is stays a silhouette until you have seen it
        const face = `<img class="wish-face${w.caught || w.seen ? '' : ' silhouette'}" src="${portraitUrl(w.dex)}" alt="" />`
        return `<div class="wish-row${w.caught ? ' done' : w.granted ? ' granted' : ''}">${face}<div class="mon-main"><p>${w.goal}</p>${w.granted || w.caught || w.need === 1 ? '' : `<span class="bar"><i style="width:${pct}%"></i></span>`}<p class="hint">${state}</p></div></div>`
      })
      .join('')
    const mew = g.friendIsland.residents.some((r) => r.dex === 151)
    return `${rows}<p class="hint wish-note">${mew ? 'Mew lives here too.' : 'Some say a pink Pokémon drifts by now and then, when friends study up here.'}</p>`
  }
  private islandTab() {
    if (this.h.friendMode) return this.friendIslandTab()
    if (this.subOf('island') === 'journal') return this.logTab()
    const g = this.game
    const d = g.save.decor
    const placed = new Set(Object.values(d.slots).filter(Boolean) as string[])
    const open = SLOTS.filter((s) => g.slotOpen(s))
    const free = open.filter((s) => !d.slots[s.id]).length
    const locked = g.inSession
    const rows = CATALOG.filter((item) => (!item.frost || g.frostOpen) && (!item.gift || g.save.decor.owned.includes(item.id))).map((item) => {
      const owned = d.owned.includes(item.id)
      const act = !owned
        ? `<button class="px-btn small${g.save.shells >= item.price ? ' primary' : ''}" data-buy="${item.id}" ${g.save.shells < item.price || locked ? 'disabled' : ''}>${icon('shoal-shell', 'ico-s')}${item.price}</button>`
        : placed.has(item.id)
          ? `<button class="px-btn small" data-move="${item.id}" ${locked ? 'disabled' : ''}>Move</button><button class="px-btn small" data-store="${item.id}" ${locked ? 'disabled' : ''}>Store</button>`
          : `<button class="px-btn small primary" data-place="${item.id}" ${!free || locked ? 'disabled' : ''}>Place</button>`
      const loves = (DECOR_LOVES[item.id] ?? []).map((d) => (g.save.seen.includes(d) ? g.name(d) : '???')).join(', ')
      // a lamp's reach (2026-11-30): Near, Wide and Far, the ones not bought yet with their price
      const lamp = owned && LAMPS.has(item.id) ? g.save.lamps?.[item.id] ?? { on: 0, owned: 0 } : null
      const reach = lamp
        ? `<p class="hint reach-label">Reach</p><div class="segs reach">${REACH.map((r, i) => `<button class="seg${lamp.on === i ? ' on' : ''}" data-reach="${item.id}|${i}">${r.name}</button>`).join('')}</div>`
        : ''
      return `<div class="decor-card${placed.has(item.id) ? ' on' : ''}" title="${loves ? `Loved by ${loves}` : ''}"><p>${item.name}</p><p class="hint">${owned ? (placed.has(item.id) ? 'Placed' : 'Stored') : 'Shop'}</p><div class="row-actions">${act}</div>${reach}</div>`
    }).join('')
    const star = icon('star-piece', 'ico-s')
    const shell = icon('shoal-shell', 'ico-s')
    // only what this island has (Paul, 2026-12-04); one already built here stays listed
    const habitats = HABITATS.filter((h) => g.habitatHere(h.id) || g.save.habitats.includes(h.id)).map((h) => {
      const built = g.save.habitats.includes(h.id)
      const can = g.save.starPieces >= h.stars && g.save.shells >= h.shells
      const hrs = HABITAT_HOURS[h.id]
      // a built one moves like a decoration (Paul, 2026-12-07: "we cant rearrange habitats at all?")
      const act = built ? `<button class="px-btn small" data-habmove="${h.id}" ${locked ? 'disabled' : ''}>Move</button>` : !g.hoursOk(hrs) ? `<span class="hint">At ${hrs} h</span>` : `<button class="px-btn small${can ? ' primary' : ''}" data-habitat="${h.id}" ${!can || locked ? 'disabled' : ''}>${star}${h.stars} ${shell}${h.shells}</button>`
      return `<div class="decor-row"><div class="mon-main"><p>${h.name}</p><p class="hint">${h.types.map((t) => t[0].toUpperCase() + t.slice(1)).join(', ')} types</p></div><div class="row-actions row">${act}</div></div>`
    }).join('')
    const view = this.subOf('island')
    const wallet = `<p class="inv"><span title="Shells">${icon('shoal-shell')}<b>×${g.save.shells}</b></span><span title="Star Pieces">${icon('star-piece')}<b>×${g.save.starPieces}</b></span></p>${locked ? '<p class="note">Locked while focusing.</p>' : ''}`
    const habWhy = g.save.habitats.length ? `<p class="act-why">Tap Move, or double-click a habitat on the island, to drag it somewhere else.</p>` : ''
    if (view === 'habitats') return `${wallet}${habWhy}${habitats}`
    if (view === 'decor')
      return `${wallet.replace('</p>', `<span>${free} of ${open.length} spots free</span></p>`)}<div class="row-actions"><button class="px-btn small primary" data-arrange="1" ${locked ? 'disabled' : ''}>Arrange the island</button></div><p class="act-why">Double-click a decoration or a habitat on the island to move it. Tap a lamp to choose how far its light reaches.</p><div class="decor-grid">${rows}</div>`
    return `${wallet}${habitats}`
  }

  /**
   * Home Island's landmarks (L1): each one's needs as trainer-card rows, in order. Only the
   * next one can be restored; the ones after it show what they will need.
   */
  private landmarksHtml(locked: boolean) {
    const g = this.game
    const next = g.nextLandmark
    const row = (label: string, have: string, ok: boolean) => `<p class="${ok ? 'ok' : ''}"><span>${label}</span><b>${have}</b></p>`
    return RESTORE.map((r) => {
      if (g.restored(r.id)) return `<div class="landmark done"><p class="row-title">${r.name}</p><p class="hint">Restored. ${r.opens}</p></div>`
      const p = g.restoreProgress(r.id)
      const isNext = next?.id === r.id
      const rows = [
        row('Focused hours', `${Math.floor(Math.min(p.hours, r.hours))} of ${r.hours}`, p.hours >= r.hours),
        row('Species', `${Math.min(p.species, r.species)} of ${r.species}`, p.species >= r.species),
        row(icon('shoal-shell', 'ico-s'), `${r.shells}`, p.shells >= r.shells),
        row('Star Pieces', `${r.stars}`, p.stars >= r.stars),
        ...(r.guardian ? [row(`Beat ${g.name(ISLANDS.find((i) => i.id === r.guardian)!.guardian.dex)}`, p.guardian ? 'Done' : 'Not yet', p.guardian)] : []),
      ].join('')
      // what stands in the way: an island you have not sailed to, or the landmark before this one
      const waitFor = !p.island
        ? `Waits until you sail to ${ISLANDS.find((i) => i.id === r.island)!.name}`
        : `After ${next ? landmarkName(next.id) : 'the one before it'}`
      const act = isNext
        ? `<button class="px-btn small${p.ready ? ' primary' : ''}" data-restore="${r.id}" ${!p.ready || locked ? 'disabled' : ''}>Restore</button>`
        : `<span class="hint">${waitFor}</span>`
      return `<div class="landmark"><p class="row-title">${r.name}</p><div class="stat-rows">${rows}</div><p class="hint">${r.opens}</p><div class="row-actions row">${act}</div></div>`
    }).join('') + (g.save.island !== 'home' ? `<p class="hint">The landmarks are on Home Island.</p>` : `<p class="hint">Minutes focused with a friend count twice.</p>`)
  }

  // ---------- the journal ----------
  private logFrom = 0 // entries after this were new when the journal opened
  private logPage = 0
  private lastLogKey = ''
  /** What happened in these entries, as up to three big numbers. Only what actually happened shows. */
  private logSummary(xs: LogEntry[]) {
    const sum = (k: LogEntry['kind']) => xs.filter((x) => x.kind === k).reduce((a, x) => a + (x.n ?? 1), 0)
    const count = (k: LogEntry['kind'], has = '') => xs.filter((x) => x.kind === k && x.text.includes(has)).length
    const min = sum('focus')
    const time = min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, '0') : ''}` : `${min}m`
    // most telling first; one row of three at most, the list below has the rest
    const cells: [string, string | number][] = [
      ['Focused', time],
      ['Joined', count('catch')],
      ['Evolved', count('evolve')],
      ['Hatched', count('hatch', 'hatched')],
      ['Levels', sum('level')],
      ['Came by', count('visit')],
      ['Found', count('find')],
      ['Friends', count('friend')],
    ]
    return cells
      .filter(([, v], i) => i === 0 || v)
      .slice(0, 3)
      .map(([label, v]) => `<div class="log-cell"><b>${v}</b><span>${label}</span></div>`)
      .join('')
  }
  private logTab() {
    const log = this.game.save.log
    const day = (t: number) => new Date(t).toDateString()
    const today = day(this.game.now())
    const yest = day(this.game.now() - 864e5)
    const fresh = log.filter((x) => x.t > this.logFrom)
    const head = fresh.length ? 'Since you last looked' : 'Today'
    const pool = fresh.length ? fresh : log.filter((x) => day(x.t) === today)
    const summary = this.logSummary(pool)
    const PER = 8
    const newest = [...log].reverse()
    const pages = Math.max(1, Math.ceil(newest.length / PER))
    const page = Math.min(this.logPage, pages - 1)
    const shown = newest.slice(page * PER, page * PER + PER)
    let lastDay = ''
    const rows = shown
      .map((x) => {
        const d = day(x.t)
        const label = d === today ? 'Today' : d === yest ? 'Yesterday' : new Date(x.t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
        const sep = d !== lastDay ? `<p class="row-title log-day">${label}</p>` : ''
        lastDay = d
        const time = new Date(x.t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })
        const face = x.dex ? `<img class="log-face" src="${portraitUrl(x.dex)}" alt="" />` : `<span class="log-face none"></span>`
        return `${sep}<div class="log-row${x.t > this.logFrom ? ' new' : ''}">${face}<span class="log-time">${time}</span><p>${esc(x.text)}</p></div>`
      })
      .join('')
    const pager =
      pages > 1
        ? `<div class="log-pager"><button class="px-btn small" data-logpage="${page + 1}" ${page >= pages - 1 ? 'disabled' : ''}>Older</button><span>${page + 1} of ${pages}</span><button class="px-btn small" data-logpage="${page - 1}" ${page <= 0 ? 'disabled' : ''}>Newer</button></div>`
        : ''
    if (!log.length) return `<p class="note">Nothing yet. Start focusing and the island comes alive.</p>`
    return `<p class="row-title log-day">${head}</p><div class="log-cells">${pool.length ? summary : '<p class="hint">A quiet day so far.</p>'}</div>${rows}${pager}`
  }

  private sendTo: string | null = null
  /** What you can send a friend: a Pokémon (not the last in the party, not away), an egg, or one item. */
  private sendPicker(id: string, name: string) {
    const g = this.game
    const s = g.save
    const n = esc(name)
    const mons = s.mons.filter((m) => g.canGiveMon(m.id)).map((m) => `<button class="px-btn small" data-gift="${id}|${n}|mon|${m.id}">${g.name(m)} ${m.level}</button>`).join('')
    const eggs = s.eggs.map((e) => `<button class="px-btn small" data-gift="${id}|${n}|egg|${e.id}">${icon('lucky-egg', 'ico-s')}Egg</button>`).join('')
    const ids = [...BALLS.map((b) => b.id), 'star-piece', 'oran-berry', ...FOODS.map((f) => f.id), ...Object.keys(s.bag)]
    const items = ids.filter((x) => g.itemCount(x) > 0).map((x) => `<button class="px-btn small" data-gift="${id}|${n}|item|${x}" title="${x}">${icon(x, 'ico-s')}×${g.itemCount(x)}</button>`).join('')
    return `<div class="send-pick"><p class="hint">Pokémon</p><div class="row-actions">${mons || '<span class="hint">None to spare</span>'}</div>${eggs ? `<p class="hint">Eggs</p><div class="row-actions">${eggs}</div>` : ''}<p class="hint">Items (one at a time)</p><div class="row-actions">${items || '<span class="hint">None</span>'}</div></div>`
  }

  private tradeTo: string | null = null
  private tradeAnswer: number | null = null
  /** Your Pokémon that can leave (not your partner, not the last in the party, not away), as buttons. */
  private monPicker(kind: string, key: string | number, title: string) {
    const g = this.game
    const mons = g.save.mons.filter((m) => g.canTrade(m.id)).map((m) => `<button class="px-btn small" data-${kind}="${key}|${m.id}">${g.name(m)} ${m.level}</button>`).join('')
    return `<div class="send-pick"><p class="hint">${title}</p><div class="row-actions">${mons || '<span class="hint">None to spare</span>'}</div></div>`
  }
  /** Open trades: offers to you, and yours waiting for an answer (claims happen on their own at a break). */
  private tradesHtml() {
    // offer, counter-offer, accept (Paul, 2026-11-30): each row says which step it is on
    const ts = (this.h.trades?.() ?? []).filter((t) => t.todo !== 'claim')
    if (!ts.length) return ''
    const g = this.game
    const mon = (m: { dex: number; level: number; shiny?: boolean }) => `${m.shiny ? 'shiny ' : ''}${g.name(m.dex)} Lv${m.level}`
    const row = (face: number, text: string, buttons: string, extra = '') =>
      `<div class="decor-row"><img class="shop-ico mini-face" src="${portraitUrl(face)}" alt="" /><div class="mon-main"><p>${text}</p>${extra}</div><div class="row-actions">${buttons}</div></div>`
    return `<p class="row-title">Trades</p>` + ts.map((t) => {
      const who = esc(t.other)
      if (t.mine && t.todo === 'decide' && t.back)
        return row(t.back.dex, `${who} offers a ${mon(t.back)} for your ${mon(t.offered)}.`, `<button class="px-btn small primary" data-tconfirm="${t.id}">Accept</button><button class="px-btn small" data-tdecline="${t.id}">No thanks</button>`)
      if (t.mine) return row(t.offered.dex, `<span class="hint">Waiting for ${who} to answer your ${mon(t.offered)}.</span>`, `<button class="px-btn small" data-tdecline="${t.id}">Take it back</button>`)
      if (t.todo === 'wait' && t.back)
        return row(t.back.dex, `<span class="hint">You offered your ${mon(t.back)} for ${who}'s ${mon(t.offered)}. ${who} decides next.</span>`, `<button class="px-btn small" data-tdecline="${t.id}">Call it off</button>`)
      return row(
        t.offered.dex,
        `${who} offers a ${mon(t.offered)}.`,
        `<button class="px-btn small primary" data-tanswer="${t.id}">Offer one back</button><button class="px-btn small" data-tdecline="${t.id}">No thanks</button>`,
        this.tradeAnswer === t.id ? this.monPicker('taccept', t.id, 'Offer which one?') : '',
      )
    }).join('')
  }

  /** Mail: trades waiting on you, then every letter, newest first (Paul, 2026-11-30). */
  private mailTab() {
    const g = this.game
    const list = g.save.mail ?? []
    for (const m of list) if (!m.read) this.mailNew.add(m.id)
    g.readMail()
    const day = (t: number) => new Date(t).toDateString()
    const today = day(g.now())
    const yest = day(g.now() - 864e5)
    const when = (t: number) => (day(t) === today ? 'Today' : day(t) === yest ? 'Yesterday' : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))
    const placed = new Set(Object.values(g.save.decor.slots).filter(Boolean))
    const rows = [...list]
      .reverse()
      .map((m) => {
        const face = m.dex ? `<img class="mail-face" src="${portraitUrl(m.dex)}" alt="" />` : `<img class="mail-face bottle" src="${BOTTLE_ICON}" alt="" />`
        const act = m.place && !placed.has(m.place) ? `<div class="row-actions"><button class="px-btn small primary" data-place="${m.place}" ${g.inSession ? 'disabled' : ''}>Place it</button></div>` : ''
        return `<div class="mail-row${this.mailNew.has(m.id) ? ' new' : ''}">${face}<div class="mon-main"><p>${esc(m.text)}</p><p class="hint">${when(m.t)}</p></div>${act}</div>`
      })
      .join('')
    return `${this.tradesHtml()}${rows ? `<p class="row-title">Letters</p>${rows}` : `<p class="note">Nothing yet. Gifts, trades and messages from friends come here, and a bottle washes up on the beach when one arrives.</p>`}`
  }
  private friendsTab() {
    if (this.subOf('friends') === 'mail') return this.mailTab()
    // the Friend Island (2026-11-30): up and back from here
    const room = this.h.friendRoom?.()
    const here = room?.members.length ? ` Here now: ${room.members.map(esc).join(', ')}.` : ''
    const roomLine = room
      ? room.host
        ? `<p class="note">Your room code is <b class="room-code">${room.code}</b>. Invite a friend below, or give them the code.${here}</p>`
        : `<p class="note">You're on ${esc(room.hostName || 'a friend')}'s Friend Island.${here}</p>`
      : ''
    // who came along (Paul, 2026-12-01): up to three, changed here and seen by everyone at once
    const team = this.game.friendTeam
    const teamRow = `<div class="fteam"><span class="hint">With you</span>${team.map((m) => `<img src="${portraitUrl(m.dex)}" alt="${esc(this.game.name(m))}" title="${esc(this.game.name(m))}" />`).join('')}<button class="px-btn small" data-fteam="1">${this.fteamPick ? 'Done' : 'Change'}</button></div>`
    const picker = this.fteamPick
      ? `<div class="fteam-pick">${this.game.party.map((m) => `<button class="pick-face${team.includes(m) ? ' on' : ''}" data-ftm="${m.id}" title="${esc(this.game.name(m))}"><img src="${portraitUrl(m.dex)}" alt="" /><i>${m.level}</i></button>`).join('')}<p class="hint">Up to three come along.</p></div>`
      : ''
    const fly = this.h.friendMode
      ? `<div class="fly-row"><button class="px-btn small" data-act="flyhome">Fly home</button></div>${roomLine}${teamRow}${picker}`
      : this.h.friendUnlocked?.()
        ? `<div class="fly-row"><button class="px-btn small primary" data-act="flyfriend">Fly to the Friend Island</button></div>`
        : ''
    // a friend's room code, typed: their Friend Island, live (no invite needed)
    const join = !this.h.friendMode && this.h.cloud.state() === 'ready'
      ? `<form class="inline-form" data-form="fjoin"><input class="px-input" name="code" maxlength="4" placeholder="Friend Island code" autocomplete="off" spellcheck="false" /><button class="px-btn small">Join</button></form>`
      : ''
    return this.invitesHtml() + fly + join + this.friendsBody()
  }
  /** Friends' invites, at the top of the page for a minute each (Paul, 2026-12-07), so a missed pop-up costs nothing. */
  private invitesHtml() {
    const free = !this.game.inSession
    return (this.h.invites?.() ?? [])
      .map(
        (i) =>
          `<div class="fc-invite"><p>${esc(i.from)} invited you into ${esc(i.where)}.</p><div class="row-actions"><button class="px-btn small primary" data-joininv="${i.id}" ${free ? '' : 'disabled'}>Join</button><button class="px-btn small" data-dropinv="${i.id}">Not now</button></div></div>`,
      )
      .join('')
  }
  private friendsBody() {
    const c = this.h.cloud
    const st = c.state()
    if (st === 'off') return `<p class="note">Friends are not available here.</p>`
    if (st === 'signedOut')
      return `
        <p class="note">Sign in with your Studdy email.</p>
        <form class="inline-form" data-form="signin"><input class="px-input" type="email" name="email" placeholder="you@example.com" required /><button class="px-btn small primary">Send a link</button></form>`
    if (st === 'needsName')
      return `<p class="row-title">Choose a name</p>
        <p class="note">Pick a name friends can find.</p>
        <form class="inline-form" data-form="name"><input class="px-input" name="name" maxlength="20" placeholder="Your name" required /><button class="px-btn small primary">Save</button></form>`
    if (st === 'missingSchema') return `<p class="note">Friends are not set up yet.</p>`
    const me = c.me()!
    const fc = this.friendsCache
    const reqs = (fc?.requests ?? [])
      .map((r) => `<div class="decor-row"><div class="mon-main"><p><strong>${esc(r.name)}</strong> <span class="hint">@${esc(r.handle)} wants to be friends.</span></p></div><div class="row-actions"><button class="px-btn small primary" data-accept="${r.rowId}">Accept</button><button class="px-btn small" data-decline="${r.rowId}">Decline</button></div></div>`)
      .join('')
    // friend cards (Paul, 2026-11-17: "more prominent, streamlined, cooler"): the lead Pokémon's
    // face, a live line, one main button, and the rest behind More
    const g = this.game
    const free = !g.inSession
    const cards = (fc?.friends ?? [])
      .slice()
      .sort((a, b) => Number(b.studying) - Number(a.studying))
      .map((f) => {
        const lead = f.party[0]
        const party = f.party.slice(1, 4).map((p) => `<span class="mini"><img src="${portraitUrl(p.dex)}" alt="" /><i>${p.level}</i></span>`).join('')
        const status = f.studying ? '<span class="live-dot"></span>Studying now' : f.dayMin ? `${fmtLen(f.dayMin * 60)} today` : 'Resting'
        // one main move: join a friend who is studying, else go and see their island
        const room = this.h.friendRoom?.()
        const main = room?.host
          ? `<button class="px-btn small primary" data-finvite="${f.id}|${esc(f.name)}">Invite up here</button>`
          : f.studying && free && !g.save.session ? `<button class="px-btn small primary" data-together="1">Study together</button>` : free ? `<button class="px-btn small primary" data-visit="${f.id}">Visit</button>` : ''
        const open = this.friendMore === f.id
        const waveBtn = f.studying && free ? `<button class="px-btn small" data-wave="${f.id}">Wave</button>` : ''
        const dgBtn = free && !f.studying && this.h.inviteDungeon ? `<button class="px-btn small" data-dginvite="${f.id}">Dungeon</button>` : ''
        const tradeBtn = free && this.h.tradeOffer ? `<button class="px-btn small" data-tradeto="${f.id}">Trade</button>` : ''
        const visitBtn = f.studying && free ? `<button class="px-btn small" data-visit="${f.id}">Visit</button>` : ''
        const more = open && free ? `<div class="row-actions">${visitBtn}${waveBtn}<button class="px-btn small" data-sendto="${f.id}">Send a gift</button>${tradeBtn}${dgBtn}</div>` : ''
        const picker = this.sendTo === f.id ? this.sendPicker(f.id, f.name) : this.tradeTo === f.id ? this.monPicker(`toffer`, f.id, 'Offer which one?') : ''
        return `<div class="friend-card${f.studying ? ' live' : ''}">
          <div class="fc-top">
            <span class="fc-face">${lead ? `<img src="${portraitUrl(lead.dex)}" alt="" />` : ''}</span>
            <div class="fc-id"><p><strong>${esc(f.name)}</strong></p><p class="hint">${status}</p><p class="hint">@${esc(f.handle)}</p>${f.dexCount ? `<p class="hint">${f.dexCount} in the Pokédex</p>` : ''}</div>
            <div class="mini-party">${party}</div>
          </div>
          <div class="row-actions">${main}${free ? `<button class="px-btn small" data-fmore="${f.id}">${open ? 'Less' : 'More'}</button>` : ''}</div>
          ${more}${picker}
        </div>`
      })
      .join('')
    return `<div class="fc-me"><span class="hint">You are</span> <b>@${esc(me.handle)}</b></div>
      <form class="inline-form" data-form="add"><input class="px-input" name="handle" maxlength="21" placeholder="Friend's @handle" required /><button class="px-btn small">Add</button></form>
      ${reqs}
      ${(this.h.trades?.() ?? []).some((t) => t.todo !== 'claim') ? `<p class="note">A trade is waiting in Mail.</p>` : ''}
      ${fc ? cards || `<p class="note">No friends yet. Ask a friend for their @handle.</p>` : `<p class="note">Loading…</p>`}
      ${fc?.error ? `<p class="note">${esc(fc.error)}</p>` : ''}
      <button class="px-btn small quiet" data-act="signout">Sign out</button>`
  }

  private moreTab() {
    const g = this.game
    const len = g.save.settings.length
    const det = g.save.settings.detector
    const idleOk = typeof (window as unknown as { IdleDetector?: unknown }).IdleDetector === 'function'
    const streak = g.streak()
    const view = this.subOf('more')
    if (view === 'credits') return `<div class="credits-body">${this.credits()}</div>`
    if (view === 'guide') {
      const seen = new Set(g.save.tips ?? [])
      const known = GUIDE.filter((t) => seen.has(t.id))
      const left = GUIDE.length - known.length
      // what each place and job does, in one place instead of on every Pokémon (2026-11-18, Paul)
      const how = [
        ['Party', 'Lives on this island and grows while you focus.'],
        ['Box', 'Rests and does not grow.'],
        ['Day Care', `Two Pokémon there lay an egg every ${DAYCARE_EVERY} focused minutes.`],
        ['Jobs', 'A Pokémon with a job gets half the EXP. Stronger ones work faster.'],
        ...JOBS.filter((j) => g.reached(j.island) && (!j.needsIsland || j.needsIsland === g.save.island)).map((j) => [j.name, jobLine(j.id, j.every)]),
        ['Trips', `The shore takes 30 focused minutes and the far shore 90. ${g.destinations.map((d) => `${d.name} opens at Lv${d.level} and takes ${d.minutes}.`).join(' ')} A traveller comes back with shells and finds. Tap it when it returns.`],
      ]
      const howHtml = `<p class="row-title">How things work</p>${how.map(([t, x]) => `<div class="guide-entry"><p>${t}</p><p class="hint">${x}</p></div>`).join('')}<p class="row-title">Tips</p>`
      return howHtml + known.map((t) => `<div class="guide-entry"><p class="row-title">${t.title}</p><p class="hint">${t.text}</p></div>`).join('') + (left ? `<p class="note">${left} more ${left === 1 ? 'entry unlocks' : 'entries unlock'} as you play.</p>` : '')
    }
    if (view === 'settings')
      return `<p class="row-title">Sound</p><button class="px-btn small" data-act="sound">Sounds ${g.save.settings.sound === false ? 'off' : 'on'}</button> <button class="px-btn small" data-act="music">Music ${g.save.settings.music === false ? 'off' : 'on'}</button>
      <p class="row-title">Volume</p>
      <div class="segs wide">${[0.25, 0.5, 0.75, 1].map((v) => `<button class="seg${Math.abs((g.save.settings.volume ?? 1) - v) < 0.01 ? ' on' : ''}" data-vol="${v}">${v * 100}%</button>`).join('')}</div>
      <p class="row-title">Layout</p>
      <div class="segs wide">${(['float', 'rail', 'boxed'] as const).map((v) => `<button class="seg${(g.save.settings.layout ?? 'float') === v ? ' on' : ''}" data-layout="${v}">${{ float: 'Floating', rail: 'Rails', boxed: 'Boxed' }[v]}</button>`).join('')}</div>
      ${this.h.popOut ? `<p class="row-title">Window</p><button class="px-btn small" data-act="popout">Pop out</button>` : ''}
      ${this.h.quit ? `<p class="row-title">Window</p><button class="px-btn small" data-act="quit">Close</button>` : ''}
      ${this.h.cheats ? `<p class="row-title">Testing</p><button class="px-btn small" data-act="cheats">Cheats</button> <span class="hint">or press \`</span>` : ''}`
    return `
      <p class="row-title">Session length</p>
      <div class="segs wide">
        <button class="seg${len === 1800 ? ' on' : ''}" data-len="30">30 min</button>
        <button class="seg${len === 3600 ? ' on' : ''}" data-len="60">1 hour</button>
        <button class="seg${len !== 1800 && len !== 3600 ? ' on' : ''}" data-len="custom">Custom</button>
      </div>
      ${len !== 1800 && len !== 3600 ? `<div class="segs wide stepper"><button class="seg" data-cust="-15" aria-label="15 minutes less">-</button><span class="step-v">${fmtLen(len ?? 3600)}</span><button class="seg" data-cust="15" aria-label="15 minutes more">+</button></div>` : ''}
      <p class="row-title">When a session ends</p>
      <button class="px-btn small" data-act="alarm">Ring ${g.save.settings.alarm === false ? 'off' : 'on'}</button>
      <p class="row-title">Today</p>
      <p class="note">${fmtMinutes(g.todayMinutes())} focused${streak ? ` · ${streak} day${streak === 1 ? '' : 's'} in a row` : ''}</p>
      ${!det && idleOk ? `<p class="row-title">Idle detection</p><button class="px-btn small" data-act="idle">Turn on</button>` : ''}`
  }

  private async onSheetClick(e: Event) {
    const t = e.target as HTMLElement
    const at = (k: string) => t.closest<HTMLElement>(`[data-${k}]`)?.dataset[k.replace(/-./g, (x) => x[1].toUpperCase())]
    const btn = t.closest<HTMLButtonElement>('button')
    if (btn?.disabled) return
    const tab = at('tab')
    if (tab) return this.openSheet(tab as Tab)
    const subAt = at('sub')
    if (subAt) {
      sfx('tab')
      const was = this.journalOpen
      this.sub[this.tab] = subAt
      if (!was && this.journalOpen) this.seeJournal()
      return this.renderSheet()
    }
    if (at('forge')) {
      // the Ember forge: tap to choose which stone it makes
      const s = this.game.save
      const i = STONES.indexOf(s.forgeTarget ?? '')
      s.forgeTarget = STONES[(i + 1) % STONES.length]
      this.game.persist()
      return this.renderSheet()
    }
    const rs = at('restore')
    if (rs) {
      if (!this.game.restore(rs)) this.note = 'Not ready yet.'
      return this.renderSheet()
    }
    const up = at('upgrade')
    if (up) {
      if (!this.game.buyUpgrade(up)) this.note = 'Not enough Star Pieces.'
      return this.renderSheet()
    }
    const lp = at('logpage')
    if (lp != null) {
      this.logPage = Math.max(0, Number(lp))
      this.lastView = ''
      return this.renderSheet()
    }
    const act = at('act')
    if (act === 'close') return this.closeSheet()
    if (act === 'flyfriend' || act === 'flyhome') {
      this.closeSheet()
      return act === 'flyfriend' ? this.h.flyFriend?.() : this.h.flyHome?.()
    }
    if (at('fteam')) {
      this.fteamPick = !this.fteamPick
      return this.renderSheet()
    }
    const ftm = at('ftm')
    if (ftm) {
      const cur = this.game.friendTeam.map((m) => m.id)
      const next = cur.includes(ftm) ? cur.filter((x) => x !== ftm) : [...cur, ftm].slice(-3)
      if (next.length) this.h.setFriendTeam?.(next)
      return
    }
    const finv = at('finvite')
    if (finv) {
      const [fid, fname] = finv.split('|')
      return this.h.inviteFriendIsland?.(fid, fname)
    }
    const fd = at('fbuy') ? ['buy', at('fbuy')] : at('fplace') ? ['place', at('fplace')] : at('fmove') ? ['move', at('fmove')] : at('fstore') ? ['store', at('fstore')] : null
    if (fd) return this.h.friendDecor?.(fd[0] as 'buy' | 'place' | 'move' | 'store', fd[1]!)
    if (act === 'idle') return this.h.enableIdle()
    if (act === 'quit') return this.h.quit?.()
    if (act === 'challenge') return this.h.challenge()
    if (act === 'cheats') return this.h.cheats?.()
    if (act === 'sound') return this.h.toggleSound()
    if (act === 'music') return this.h.toggleMusic()
    if (act === 'alarm') return this.h.toggleAlarm()
    if (act === 'popout') {
      this.closeSheet()
      return this.h.popOut?.()
    }
    if (act === 'signout') {
      await this.h.cloud.signOut()
      this.friendsCache = null
      return this.renderSheet()
    }
    const visitId = at('visit')
    if (visitId) return this.h.visit(visitId)
    const dgId = at('dginvite')
    if (dgId) return this.h.inviteDungeon?.(dgId)
    const joinInv = at('joininv')
    if (joinInv) return this.h.joinInvite?.(Number(joinInv))
    const dropInv = at('dropinv')
    if (dropInv) return this.h.dropInvite?.(Number(dropInv))
    const sendto = at('sendto')
    if (sendto) {
      this.sendTo = this.sendTo === sendto ? null : sendto
      return this.renderSheet()
    }
    const tradeto = at('tradeto')
    if (tradeto) {
      this.tradeTo = this.tradeTo === tradeto ? null : tradeto
      this.sendTo = null
      return this.renderSheet()
    }
    const toffer = at('toffer')
    if (toffer) {
      const [fid, mid] = toffer.split('|')
      const m = this.game.mon(mid)
      const who = this.friendsCache?.friends.find((f) => f.id === fid)?.name ?? 'your friend'
      if (!m) return
      return this.confirm(m, `Offer ${this.game.name(m)} to ${who}? It waits at the pier until they answer.`, () => {
        this.tradeTo = null
        this.h.tradeOffer?.(fid, mid)
      })
    }
    const tanswer = at('tanswer')
    if (tanswer) {
      this.tradeAnswer = this.tradeAnswer === Number(tanswer) ? null : Number(tanswer)
      return this.renderSheet()
    }
    const taccept = at('taccept')
    if (taccept) {
      const [tid, mid] = taccept.split('|')
      const m = this.game.mon(mid)
      const t = this.h.trades?.().find((x) => x.id === Number(tid))
      if (!m) return
      return this.confirm(m, `Offer ${this.game.name(m)} back to ${t?.other ?? 'your friend'}? It waits at the pier until they decide.`, () => {
        this.tradeAnswer = null
        this.h.tradeAccept?.(Number(tid), mid)
      })
    }
    const tconfirmAsk = at('tconfirm')
    if (tconfirmAsk) {
      const t = this.h.trades?.().find((x) => x.id === Number(tconfirmAsk))
      if (!t?.back) return
      return this.ask({
        dex: t.back.dex,
        text: `Trade your ${this.game.name(t.offered.dex)} for ${t.other}'s ${this.game.name(t.back.dex)}?`,
        actions: [
          { label: 'Trade', primary: true, run: () => this.h.tradeConfirm?.(t.id) },
          { label: 'Not yet', run: () => {} },
        ],
      })
    }
    const tdecline = at('tdecline')
    if (tdecline) return this.h.tradeDecline?.(Number(tdecline))
    const sailor = at('sailor')
    if (sailor) return this.h.sailorTrade?.(sailor)
    const giftAt = at('gift')
    if (giftAt) {
      const [fid, fname, kind, ref] = giftAt.split('|')
      return this.h.gift(fid, fname, kind as 'mon' | 'egg' | 'item', ref)
    }
    const sailTo = at('sail')
    if (sailTo) return this.h.sail(sailTo as IslandId)
    const boxSort = at('boxsort')
    if (boxSort) {
      this.game.save.settings.boxSort = boxSort as 'new' | 'level' | 'dex'
      this.game.persist()
      return this.renderSheet()
    }
    if (at('sunny')) {
      return this.ask({
        dex: 351,
        text: 'Ask Castform for an hour of sunshine? It reaches the dungeons too. It can do this once a day.',
        actions: [
          { label: 'Yes', primary: true, run: () => this.h.castformSun?.() },
          { label: 'No', run: () => {} },
        ],
      })
    }
    const reachAt = at('reach')
    if (reachAt) {
      const [id, lv] = reachAt.split('|')
      return this.h.setReach(id, Number(lv))
    }
    const hpick = at('hpick')
    if (hpick) {
      const [task, id] = hpick.split('|')
      const m = this.game.mon(id)
      if (!m) return
      if (task === 'trips') {
        this.tripPick = this.tripPick === id ? null : id
        return this.renderSheet()
      }
      const role = (task === 'daycare' ? 'daycare' : `job:${task}`) as Role
      return this.confirm(m, this.roleQuestion(m, role), () => this.h.assign(id, role))
    }
    // a quick Yes or No before a Pokémon moves or leaves (Paul, 2026-11-30)
    const roleAt = at('role')
    if (roleAt) {
      const [id, r] = roleAt.split('|')
      const m = this.game.mon(id)
      if (!m) return
      return this.confirm(m, this.roleQuestion(m, r as Role), () => this.h.assign(id, r as Role))
    }
    const trip = at('trip')
    if (trip) {
      const [id, l] = trip.split('|')
      const m = this.game.mon(id)
      if (!m) return
      const dest = l.length > 1 ? DESTINATIONS.find((d) => d.id === l) : undefined
      const where = dest ? `to ${dest.name}` : l === '1' ? 'to the far shore' : 'to the shore'
      const min = dest ? dest.minutes : l === '1' ? EXPEDITIONS[1].minutes : EXPEDITIONS[0].minutes
      return this.confirm(m, `Send ${this.game.name(m)} ${where} for ${min} focused minutes?`, () => {
        this.tripPick = null
        this.h.expedition(id, l === '1', l.length > 1 ? l : undefined)
      })
    }
    if (at('nestmove')) return this.h.moveNest?.()
    const ask = at('ask')
    if (ask) return this.h.answerAsk?.(ask)
    const habMove = at('habmove')
    if (habMove) return this.h.moveHabitat?.(habMove)
    const hab = at('habitat')
    if (hab) return this.h.buildHabitat(hab as Habitat)
    const food = at('food')
    if (food) return this.h.buyFood(food, 1)
    const bait = at('bait')
    if (bait) return this.h.setBait(bait)
    const ball = at('ball')
    if (ball) {
      const [id, n] = ball.split(':')
      this.h.buyBall(id as Ball, Number(n))
      return this.renderSheet()
    }
    const lay = at('layout')
    if (lay) {
      this.game.save.settings.layout = lay as 'float' | 'rail' | 'boxed'
      this.game.persist()
      this.applyLayout()
      return this.renderSheet()
    }
    const vol = at('vol')
    if (vol) return this.h.setVolume(Number(vol))
    const fmore = at('fmore')
    if (fmore) {
      this.friendMore = this.friendMore === fmore ? null : fmore
      return this.renderSheet()
    }
    if (at('together')) {
      this.closeSheet()
      return this.h.start()
    }
    const len = at('len')
    if (len) {
      this.h.setLength(len === 'custom' ? (this.game.save.settings.custom ?? 90) * 60 : Number(len) * 60)
      this.lastFocusKey = ''
      return this.renderSheet()
    }
    const cust = at('cust')
    if (cust) {
      this.stepCustom(Number(cust))
      this.lastFocusKey = ''
      return this.renderSheet()
    }
    const mvFor = at('moves')
    if (mvFor) {
      const m = this.game.mon(mvFor)
      if (m) {
        this.movePick = m.id
        this.moveSlots = movesFor(this.game.species(m.dex)?.types ?? ['normal'], m.level, m.moves).map((x) => x.id)
        this.moveNote = ''
      }
      return this.renderSheet()
    }
    const mvSet = at('mvset')
    if (mvSet && this.movePick) {
      const m = this.game.mon(this.movePick)
      const s = this.moveSlots
      const i = s.indexOf(mvSet)
      this.moveNote = ''
      if (i >= 0) s[i] = null
      else if (s.indexOf(null) >= 0) s[s.indexOf(null)] = mvSet
      else this.moveNote = 'It knows four already. Drop one first.'
      // saved at once; a Pokémon left with fewer than four is topped up with its usual ones in a dungeon
      if (m) {
        m.moves = s.filter((x): x is string => !!x)
        this.game.persist()
      }
      sfx('tab')
      return this.renderSheet()
    }
    if (at('movesdone')) {
      this.movePick = null
      this.moveNote = ''
      return this.renderSheet()
    }
    const open = at('open')
    if (open) {
      this.openMon = this.openMon === open ? null : open
      this.stonePick = null
      this.movePick = null
      this.dropAsks('menu')
      return this.renderSheet()
    }
    const task = at('task')
    if (task) {
      if (this.openTasks.has(task)) this.openTasks.delete(task)
      else this.openTasks.add(task)
      return this.renderSheet()
    }
    const ok = at('introok')
    if (ok) {
      this.game.save.tips = [...(this.game.save.tips ?? []), `tab:${ok}`]
      this.game.persist()
      return this.renderSheet()
    }
    const id = (k: string) => at(k)
    let v: string | undefined
    if ((v = id('party'))) {
      const [mid, on] = v.split(':')
      this.h.toggleParty(mid, on === '1')
    } else if ((v = id('moveto'))) {
      const [mid, isl] = v.split('|')
      const mon = this.game.mon(mid)
      const name = ISLANDS.find((i) => i.id === isl)?.name ?? isl
      if (mon)
        this.confirm(mon, `Move ${this.game.name(mon)} to ${name}?`, () => {
          if (this.game.moveToIsland(mid, isl as IslandId)) this.toast(`${this.game.name(mon)} lives on ${name} now.`)
          else this.note = `${name} has no room.`
          this.renderSheet()
        })
    } else if ((v = id('release'))) {
      const mon = this.game.mon(v)
      const mid = v
      if (mon)
        this.confirm(mon, `Release ${this.game.name(mon)}? It leaves for good, with a few shells as thanks.`, () => {
          this.openMon = null
          this.h.release?.(mid)
          this.renderSheet()
        })
    } else if ((v = id('feed'))) {
      // at the top level the button is greyed but still answers, so the card need not say it twice
      const m = this.game.mon(v)
      if (m && m.level >= MAX_LEVEL) this.toast(`${this.game.name(m)} is at its highest level.`)
      else this.h.feed(v)
    }
    else if ((v = id('stones'))) this.stonePick = v
    else if (at('stonecancel')) this.stonePick = null
    else if ((v = id('give'))) {
      const [mid, item] = v.split(':')
      this.stonePick = null
      this.h.giveStone(mid, item)
    } else if ((v = id('take'))) this.h.takeStone(v)
    else if ((v = id('allow'))) this.h.allowEvolution(v)
    else if ((v = id('buy'))) this.h.buyDecor(v)
    else if ((v = id('place'))) this.h.placeDecor(v)
    else if ((v = id('move'))) this.h.moveDecor(v)
    else if (id('arrange')) this.h.arrange()
    else if ((v = id('store'))) this.h.storeDecor(v)
    else if ((v = id('dex'))) this.dexPick = Number(v)
    else if ((v = id('accept')) || (v = id('decline'))) {
      await this.h.cloud.answer(Number(v), !!at('accept'))
      await this.loadFriends()
    } else if ((v = id('wave'))) {
      this.note = await this.h.cloud.wave(v)
    } else return
    this.renderSheet()
  }

  private async onSheetSubmit(e: Event) {
    e.preventDefault()
    const f = e.target as HTMLFormElement
    const kind = f.dataset.form
    if (kind === 'fjoin') {
      const code = (new FormData(f).get('code') ?? '').toString().trim().toUpperCase()
      if (!/^[A-HJKMNP-Z2-9]{4}$/.test(code)) {
        this.note = 'Friend Island codes have four letters or numbers.'
        return this.renderSheet()
      }
      this.closeSheet()
      return this.h.joinFriendIsland?.(code)
    }
    const val = (name: string) => (f.elements.namedItem(name) as HTMLInputElement | null)?.value ?? ''
    if (kind === 'signin') this.note = await this.h.cloud.signIn(val('email'))
    if (kind === 'name') this.note = await this.h.cloud.claimName(val('name'))
    if (kind === 'add') {
      this.note = await this.h.cloud.request(val('handle'))
      await this.loadFriends()
    }
    this.renderSheet()
  }
}
