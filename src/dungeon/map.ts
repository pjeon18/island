// Dungeon maps, shared by the editor (editor.html) and the dungeon (dungeon.html).
//
// A map is a whiteboard of pieces rather than a painted grid: rooms, caverns,
// ponds, grass and wall blocks sit at tile positions and can be moved and
// resized at any time. compose() turns the pieces (in order, later on top),
// plus any single-tile touch-ups, into the tile grid the dungeon walks on.
// Props (trees, rocks, torches, crystals) and entities (start, exit, enemies,
// the boss) sit on tiles too.
import { Pix, RGB, hash2, hex } from '../pixel'
import { FLAT, Light, normalMapFor } from '../lighting'
import { piece, recolor } from '../nature'
import { crystalArt, pineArt, rockArt, spireArt, torchArt } from './art'
// the cage's tones moved to art.ts with the rest of the pieces (2026-12-01)
export { cageTones, type CageTones } from './art'

export const TILE = 16

export const enum T {
  Void = 0, // solid rock, drawn as wall where it meets open ground
  Floor = 1,
  Water = 2,
  Grass = 3,
  Wall = 4,
  Sand = 5, // a beach (2026-11-18: explorations start on a coast)
}
export type PieceType = 'room' | 'cavern' | 'pond' | 'grass' | 'wall'
export interface Piece {
  id: string
  type: PieceType
  x: number
  y: number
  w: number
  h: number
}
export type PropKind = 'tree' | 'tree2' | 'rock' | 'torch' | 'crystal' | 'flower' | 'bush' | 'boat'
export interface Prop {
  id: string
  kind: PropKind
  x: number
  y: number
}
// stairs, traps, pots, chests, levers, shrines, the miniboss and a rare caged Pokémon are placed by the floor generator (gen.ts)
// v3 (2026-12-01): a floor switch that opens sealed stairs, Kecleon's shop (x, y is the stall's
// foot tile), and a friendly Pokémon who only talks
export type EntityKind = 'start' | 'exit' | 'enemy' | 'boss' | 'stairs' | 'trap' | 'chest' | 'pot' | 'miniboss' | 'lever' | 'shrine' | 'prison' | 'switch' | 'shop' | 'talker'
// boulders (cave): a plate that rolls a boulder down a warned line; ice (Glacier): a slick patch
export type TrapKind = 'spikes' | 'spores' | 'alarm' | 'boulders' | 'ice'
export interface Entity {
  id: string
  kind: EntityKind
  x: number
  y: number
  dex?: number
  level?: number
  trap?: TrapKind
  big?: boolean // a big chest (a monster house's, or the deepest floor's)
  free?: boolean // a wooden supply crate (2026-11-18)
  holdsKey?: boolean // the iron chest with the key to the floor's cage (2026-11-30)
  phase?: number // spikes: where in the cycle they start (a vault's gate spikes move together)
  dir?: 'h' | 'v' // boulders: the line they roll along
  pack?: number // v3: enemies of one pack share a number and wake together
  leader?: boolean // v3: the pack's fully evolved leader, a miniboss of its own line
}
/** A generated floor's one special room (gen.ts). */
export interface Special {
  kind: 'house' | 'vault' | 'shrine' | 'dark'
  x: number // the room, in tiles
  y: number
  w: number
  h: number
  doors?: number[] // house: the doorway tiles (index y * w + x) that close while it fights
  gate?: number[] // vault: the gate tiles the lever opens
}
/** One per generated floor, named on arrival. */
export type Modifier = 'fog' | 'flooded' | 'restless' | 'echo' | 'rich'
export type Theme = 'cave' | 'forest' | 'ice' | 'volcano' | 'meadow' | 'snowwood' | 'shore' | 'ruins' | 'tower' | 'reef' // volcano: dark rock, and its ponds are lava
/**
 * Outdoor themes for the surface explorations (2026-11-18, Paul: "dungeons/exploration areas on
 * the surface ... naturally pretty areas"): daylight, Flurmimon's grass and trees, the woods for
 * walls. Each names its pieces: the ground tiles, the wall's canopy and trunks, and the props.
 */
export const OUTDOOR: Partial<Record<Theme, { ground: string; ground2: string; canopy: string; tree: string; tree2: string; rock: string; flowers: string[]; bush: string; tall: string }>> = {
  meadow: { ground: 'grass', ground2: 'grass2', canopy: 'tree-green', tree: 'tree-green', tree2: 'tree-pink', rock: 'rock-moss', flowers: ['flower0', 'flower1', 'flower2', 'flower3', 'flower4'], bush: 'bush2', tall: 'tallgrass' },
  snowwood: { ground: 'grass-snow', ground2: 'grass-snow', canopy: 'tree-snow', tree: 'tree-snow', tree2: 'tree-snowcap', rock: 'rock-snow', flowers: ['bush-frost', 'rock-snow-s', 'snowman'], bush: 'bush2-frost', tall: 'tallgrass-pale' },
  shore: { ground: 'grass2', ground2: 'grass', canopy: 'palm', tree: 'palm', tree2: 'palm-coco', rock: 'rock-brown', flowers: ['flower3', 'flower4', 'rock-s3', 'small-orange'], bush: 'bush', tall: 'tallgrass' },
}
export interface DungeonMap {
  v: 1
  id: string
  name: string
  theme: Theme
  w: number // tiles
  h: number
  dark: number // 0 (lit) .. 1 (pitch black); torches, crystals and fire types light it
  pieces: Piece[]
  props: Prop[]
  entities: Entity[]
  paint: Record<string, T> // single-tile touch-ups, "x,y" → tile
  special?: Special // generated floors only
  modifier?: Modifier
  wet?: { x: number; y: number; w: number; h: number }[] // Flooded: shallow water that slows everyone
  dock?: { x: number; y: number } // a coast floor: the tile where the boat is moored (walk back to it to leave)
  sealed?: boolean // v3: the stairs stay shut until someone steps on the floor's switch
}

export const uid = () => Math.random().toString(36).slice(2, 9)

export function emptyMap(): DungeonMap {
  return {
    v: 1,
    id: uid(),
    name: 'New dungeon',
    theme: 'cave',
    w: 60,
    h: 40,
    dark: 0.7,
    pieces: [{ id: uid(), type: 'room', x: 4, y: 4, w: 10, h: 8 }],
    props: [],
    entities: [{ id: uid(), kind: 'start', x: 8, y: 8 }],
    paint: {},
  }
}

/** Preset pieces for the palette: drag one onto the board, then move and resize it. */
export const PRESETS: { label: string; type: PieceType; w: number; h: number }[] = [
  { label: 'Small room', type: 'room', w: 7, h: 6 },
  { label: 'Big room', type: 'room', w: 12, h: 9 },
  { label: 'Corridor →', type: 'room', w: 10, h: 2 },
  { label: 'Corridor ↓', type: 'room', w: 2, h: 10 },
  { label: 'Cavern', type: 'cavern', w: 11, h: 9 },
  { label: 'Boss arena', type: 'cavern', w: 16, h: 12 },
  { label: 'Pond', type: 'pond', w: 6, h: 4 },
  { label: 'Tall grass', type: 'grass', w: 5, h: 4 },
  { label: 'Wall block', type: 'wall', w: 2, h: 2 },
]

/** Build the tile grid from the pieces (in order) and the touch-ups. */
export function compose(m: DungeonMap) {
  const tiles = new Uint8Array(m.w * m.h) // all Void
  const set = (x: number, y: number, t: T) => {
    if (x >= 0 && y >= 0 && x < m.w && y < m.h) tiles[y * m.w + x] = t
  }
  for (const p of m.pieces) {
    const t = p.type === 'pond' ? T.Water : p.type === 'grass' ? T.Grass : p.type === 'wall' ? T.Wall : T.Floor
    const oval = p.type === 'cavern' || p.type === 'pond' || p.type === 'grass'
    for (let y = p.y; y < p.y + p.h; y++)
      for (let x = p.x; x < p.x + p.w; x++) {
        if (oval) {
          const dx = (x + 0.5 - (p.x + p.w / 2)) / (p.w / 2)
          const dy = (y + 0.5 - (p.y + p.h / 2)) / (p.h / 2)
          // caverns get a slightly ragged edge
          const rag = p.type === 'cavern' ? (hash2(x, y, 3) - 0.5) * 0.25 : 0
          if (dx * dx + dy * dy > 1 + rag) continue
        }
        set(x, y, t)
      }
  }
  for (const [k, t] of Object.entries(m.paint)) {
    const [x, y] = k.split(',').map(Number)
    set(x, y, t)
  }
  return tiles
}
/** Tiles you can stand on. Water and walls block; tall grass does not. */
export const walkableTile = (t: number) => t === T.Floor || t === T.Grass || t === T.Sand


// ---------- art ----------
/**
 * Each indoor place's colour story (2026-12-01, Paul: floors "bright, vibrant" and "pretty ...
 * like from Mystery Dungeon"). The ground is painted pixel by pixel over the whole map, so walls
 * and water know their neighbours: walls are a textured mass with a lit rim round the floor and a
 * clear face on their south side, floors are clean-edged patches of two or three tones with
 * shade along the walls, and water and lava run from a foam (or crust) edge to a deep middle.
 * Every ramp runs dark to light. Nothing is dithered.
 *
 * - cave (Pier Hollow, a sea cave): warm sand floor, cool slate-blue rock, turquoise tide pools.
 * - ice (Glacier Grotto): pale blue-white floor, faceted glacier walls, deep blue water.
 * - volcano (Ember Crater): warm ash-brown floor with ember cracks, black basalt, bright lava.
 * - forest: bright grass under hedges of leaves, trunks in shade below them.
 */
interface Look {
  floor: string[] // deep shade, shade, base, light, highlight
  wall: string[] // outline, crevice, dark, mid, light, rim
  face: string[] // outline, dark, mid, light, lip
  water: string[] // deep, mid, shallow, foam, glint (lava: crust, dark, orange, yellow, white-hot)
  grass: string[] // tall grass, dark to light
  rock: 'lumps' | 'facets' | 'basalt' | 'leaves'
  lava?: boolean
  patch: [number, number] // floor noise below the first is shade, above the second is light
  details: string[] // which floor details it scatters (see DETAILS)
}
type Indoor = 'cave' | 'ice' | 'volcano' | 'forest' | 'ruins' | 'tower' | 'reef'
const LOOKS: Record<Indoor, Look> = {
  cave: {
    floor: ['#a8825a', '#c8a274', '#d6b07e', '#e2c08e', '#f2d8a8'],
    wall: ['#14203a', '#1e3048', '#2a425c', '#385674', '#4a6c8c', '#7ea2c0'],
    face: ['#121c2c', '#28405a', '#365474', '#46688a', '#88acc6'],
    water: ['#12607c', '#1a7f9a', '#36a4b6', '#bfe9ec', '#ffffff'],
    grass: ['#1a4430', '#2a6444', '#46885a', '#6eae6c'],
    rock: 'lumps',
    patch: [0.3, 0.68],
    details: ['pebble', 'pebble', 'shell', 'crack', 'weed'],
  },
  ice: {
    floor: ['#7c9ac6', '#a6bfe2', '#bad0ee', '#cfe0f5', '#f2f8ff'],
    wall: ['#16264e', '#1e366c', '#2a4c8e', '#3a66ae', '#5486cc', '#a8ccf2'],
    face: ['#16264e', '#34589a', '#4672b6', '#6896d4', '#d8ecfe'],
    water: ['#163f80', '#20589e', '#3a7cbc', '#cfe6fa', '#ffffff'],
    grass: ['#4a6890', '#6a8cb4', '#94b4d8', '#c8dcf0'],
    rock: 'facets',
    patch: [0.32, 0.66],
    details: ['icecrack', 'icecrack', 'snow', 'shard'],
  },
  volcano: {
    floor: ['#4a2a24', '#7a4a3a', '#8a5642', '#9c6650', '#c08866'],
    wall: ['#120a0c', '#1e1216', '#2e1e24', '#3e2a30', '#563a40', '#b0603c'],
    face: ['#0e080a', '#2e1e22', '#402c30', '#56393a', '#c0703e'],
    water: ['#5a180c', '#b4360e', '#ee7418', '#ffbe3c', '#fff2b0'],
    grass: ['#3a2e26', '#5a4a3a', '#7e6a50', '#a8926c'],
    rock: 'basalt',
    lava: true,
    patch: [0.3, 0.68],
    details: ['ember', 'ember', 'cinder', 'ash'],
  },
  forest: {
    floor: ['#3a7432', '#56a046', '#5ea64a', '#6eb454', '#98d474'],
    wall: ['#0a2012', '#10301a', '#1a4424', '#265a2e', '#367438', '#62a452'],
    face: ['#0a2012', '#2a1e14', '#3e2e1e', '#584228', '#4e8a40'],
    water: ['#1a5494', '#2670b0', '#4492cc', '#c4e4f6', '#ffffff'],
    grass: ['#1a5424', '#2a7430', '#46963c', '#70b856'],
    rock: 'leaves',
    patch: [0.3, 0.68],
    details: ['flower', 'flower', 'clover', 'mushroom'],
  },
  // Sunken Ruins (Ruin Isle, 2026-12-07): pale flagstones gone green at the edges, mossy grey-green
  // masonry, still dark water
  ruins: {
    floor: ['#76785e', '#989a7c', '#a6a888', '#b6b898', '#d4d6b8'],
    wall: ['#161c18', '#202a24', '#2e3a32', '#3e4c40', '#546652', '#8eaa7a'],
    face: ['#141a16', '#2e3a32', '#3e4c42', '#506252', '#96b082'],
    water: ['#1a3a3c', '#24524e', '#3a6e62', '#a8cab4', '#ecf6ee'],
    grass: ['#2a4a2a', '#3e6634', '#5a8444', '#80a85a'],
    rock: 'lumps',
    patch: [0.3, 0.66],
    details: ['crack', 'moss', 'moss', 'pebble', 'clover'],
  },
  // the Weather Tower (Storm Peak): cool steel plates, dark riveted walls, rain pooled blue
  tower: {
    floor: ['#6c7684', '#8e98a6', '#9ca6b4', '#acb6c2', '#d2dae2'],
    wall: ['#12161e', '#1a2030', '#262e40', '#343e54', '#465270', '#9aaccc'],
    face: ['#10141c', '#2a3244', '#384258', '#4a5670', '#b4c4dc'],
    water: ['#1e3e70', '#28568e', '#4278b0', '#c8def4', '#ffffff'],
    grass: ['#3e4a40', '#56645a', '#728274', '#98a898'],
    rock: 'facets',
    patch: [0.32, 0.66],
    details: ['rivet', 'rivet', 'crack', 'pebble'],
  },
  // the Coral Trench (Coral Atoll): pale sand on the sea floor, coral walls, deep blue water
  reef: {
    floor: ['#8a9a8c', '#b2bca2', '#c0c8ac', '#d0d6ba', '#eef0d8'],
    wall: ['#2a1426', '#3c1c36', '#5a2a4c', '#7c3a62', '#a8507a', '#f4a0b4'],
    face: ['#26122a', '#4c2442', '#6a3258', '#8c4470', '#f8b0c0'],
    water: ['#0e3e6e', '#165a8e', '#2e80b4', '#bfe6f4', '#ffffff'],
    grass: ['#1e5a4e', '#2a7a62', '#46987a', '#6eba94'],
    rock: 'lumps',
    patch: [0.3, 0.68],
    details: ['shell', 'shell', 'coral', 'weed', 'pebble'],
  },
}
/** The explorations' water and sand (their ground and woods are Flurmimon's tiles). */
const OUT_WATER: Partial<Record<Theme, string[]>> = {
  meadow: ['#2462ac', '#3480c6', '#58a6de', '#d2ecfa', '#ffffff'],
  snowwood: ['#20528e', '#2e6eac', '#5494c8', '#d8ecfa', '#ffffff'],
  shore: ['#1872aa', '#2692c4', '#52bad8', '#d4f2f4', '#ffffff'],
}
const SAND: Record<'warm' | 'snow', string[]> = {
  warm: ['#b48e5e', '#d2b07a', '#e8cc96', '#f2dcaa', '#faecca'],
  snow: ['#9eb2c8', '#c4d4e4', '#e4ecf4', '#f2f6fa', '#ffffff'],
}
/** Floor details, placed on purpose: small pixel stamps keyed by letter colours. */
const DETAILS: Record<string, { rows: string[]; pal: Record<string, string>; wall?: boolean }> = {
  pebble: { rows: ['ab.', 'bcc'], pal: { a: '#c8d4dc', b: '#8a9aa8', c: '#5a6878' }, wall: true },
  shell: { rows: ['.d.', 'ded'], pal: { d: '#f6eadc', e: '#e2a89c' } },
  crack: { rows: ['x..', '.xx', '...', '..x'], pal: { x: '#a8845c' } },
  weed: { rows: ['g.g.', 'gh.g', '.gh.'], pal: { g: '#2e7050', h: '#5aa46c' }, wall: true },
  icecrack: { rows: ['x...', 'yx..', '.yxx', '...y'], pal: { x: '#7e9cc8', y: '#f4faff' } },
  snow: { rows: ['.ww.', 'wwws'], pal: { w: '#f8fcff', s: '#bcd0ea' }, wall: true },
  shard: { rows: ['.c', 'cd', 'cd'], pal: { c: '#e6f8ff', d: '#78aee0' } },
  ember: { rows: ['r...', 'oyr.', '.roy', '...r'], pal: { r: '#5a2012', o: '#e86a1c', y: '#ffd060' } },
  cinder: { rows: ['ab', 'bc'], pal: { a: '#6a5254', b: '#3e2c2e', c: '#281c1e' }, wall: true },
  ash: { rows: ['.aa.', 'aaab'], pal: { a: '#a09088', b: '#7c6c66' } },
  flower: { rows: ['.p.', 'pyp', '.p.'], pal: { p: '#fff4fa', y: '#ffd84a' } },
  clover: { rows: ['g.g', '.h.'], pal: { g: '#3a8a3a', h: '#2a6a2a' }, wall: true },
  mushroom: { rows: ['rRr', '.s.'], pal: { r: '#e04a3a', R: '#fff0e8', s: '#f2e6cc' }, wall: true },
  moss: { rows: ['.gg.', 'ghhg', '.g..'], pal: { g: '#4e7a3c', h: '#78a256' }, wall: true },
  rivet: { rows: ['ab', 'bc'], pal: { a: '#e4eaf0', b: '#8a94a2', c: '#4a5262' } },
  coral: { rows: ['p.p', 'ppq', '.q.'], pal: { p: '#f47890', q: '#b84462' }, wall: true },
}
const FACE = 7 // a wall's face toward the viewer, in px

/** Value noise that repeats every `period` px (cells of `cell` px, which must divide it), 0..1. */
function pnoise(x: number, y: number, cell: number, period: number, seed: number) {
  const n = period / cell
  const fx = x / cell
  const fy = y / cell
  const xi = Math.floor(fx)
  const yi = Math.floor(fy)
  const h = (i: number, j: number) => hash2(((i % n) + n) % n, ((j % n) + n) % n, seed)
  const s = (t: number) => t * t * (3 - 2 * t)
  const a = h(xi, yi)
  const b = h(xi + 1, yi)
  const c = h(xi, yi + 1)
  const d = h(xi + 1, yi + 1)
  const u = s(fx - xi)
  const v = s(fy - yi)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const FP = 256 // the floor's pattern repeats every 256 px (16 tiles), the walls' every 128
const WP = 128
const floorTexs = new Map<string, Uint8Array>()
/** The floor's clean-edged patches: shade (1), base (2) and light (3), as ramp indices. */
function floorTex(id: string, patch: [number, number]) {
  let t = floorTexs.get(id)
  if (t) return t
  t = new Uint8Array(FP * FP)
  for (let y = 0; y < FP; y++)
    for (let x = 0; x < FP; x++) {
      const n = 0.62 * pnoise(x, y, 32, FP, 11) + 0.38 * pnoise(x, y, 16, FP, 23)
      t[y * FP + x] = n < patch[0] ? 1 : n > patch[1] ? 3 : 2
    }
  floorTexs.set(id, t)
  return t
}
const wallTexs = new Map<string, Uint8Array>()
/**
 * The walls' top surface, as wall ramp indices: crevices (1), dark (2), mid (3), light (4), and 9
 * for a glowing seam. Lumps of rock lit from the top left, glacier facets, basalt or leaf clumps,
 * from a cellular pattern that repeats every 128 px.
 */
function wallTex(style: Look['rock']) {
  let t = wallTexs.get(style)
  if (t) return t
  t = new Uint8Array(WP * WP)
  // a heap of rounded lumps: one big and one small per 16 px cell (8 px for basalt and leaves),
  // each a dome; a pixel takes the highest dome over it, seams run where two domes meet
  const C = style === 'leaves' ? 8 : 16
  const n = WP / C
  const lumps = (i: number, j: number) => {
    const wi = ((i % n) + n) % n
    const wj = ((j % n) + n) % n
    const out = [[i * C + 2 + hash2(wi, wj, 5) * (C - 4), j * C + 2 + hash2(wi, wj, 6) * (C - 4), C * (0.66 + 0.3 * hash2(wi, wj, 7))]]
    if (C === 16) out.push([i * C + hash2(wi, wj, 8) * C, j * C + hash2(wi, wj, 9) * C, 5 + 3 * hash2(wi, wj, 10)])
    return out
  }
  for (let y = 0; y < WP; y++)
    for (let x = 0; x < WP; x++) {
      const ci = Math.floor(x / C)
      const cj = Math.floor(y / C)
      let z1 = -1
      let z2 = -1
      let nx = 0
      let ny = 0
      let nz = 0
      for (let j = cj - 1; j <= cj + 1; j++)
        for (let i = ci - 1; i <= ci + 1; i++)
          for (const [px, py, R] of lumps(i, j)) {
            const dx = (x + 0.5 - px) / R
            const dy = (y + 0.5 - py) / R
            const q = 1 - dx * dx - dy * dy
            if (q <= 0) continue
            const z = R * Math.sqrt(q)
            if (z > z1) {
              z2 = z1
              z1 = z
              nx = dx
              ny = dy
              nz = Math.sqrt(q)
            } else if (z > z2) z2 = z
          }
      let v: number
      const lit = -nx * 0.55 - ny * 0.65 + nz * 0.5
      const seam = z1 < 0 || (z2 > 0 && z1 - z2 < (style === 'leaves' ? 1.2 : 0.9))
      if (style === 'facets') {
        // glacier ice: hard-edged bands, so each lump reads as a cut facet, with the odd bright glint
        v = seam ? 1 : lit > 0.5 ? 4 : lit > 0.02 ? 3 : 2
        if (v === 4 && lit > 0.86 && hash2(x >> 1, y >> 1, 12) < 0.5) v = 5
      } else {
        v = seam ? 1 : lit > 0.62 ? 4 : lit > 0.2 ? 3 : 2
        // a seam glowing from the heat below, in short runs here and there
        if (style === 'basalt' && seam && z1 > 0 && pnoise(x, y, 16, WP, 13) > 0.8 && pnoise(x, y, 8, WP, 14) > 0.55) v = 9
      }
      t[y * WP + x] = v
    }
  wallTexs.set(style, t)
  return t
}
/** The face's pattern (face ramp index 1..3) at column x, `r` rows below the lip. */
function faceIdx(style: Look['rock'], x: number, r: number): number {
  if (r === 1) return 3
  if (r === FACE - 2) return 1
  if (style === 'lumps') {
    // strata with the odd vertical crack
    const crack = hash2(x, 0, 31) < 0.07
    if (crack) return 1
    if (hash2(x - 1, 0, 31) < 0.07) return 3
    return r === 3 + (hash2(x >> 3, 0, 33) < 0.5 ? 0 : 1) ? 1 : 2
  }
  if (style === 'facets') {
    const s = hash2(x >> 1, 0, 41)
    return s < 0.28 ? 3 : s > 0.82 ? 1 : 2
  }
  if (style === 'basalt') {
    const k = (x + Math.floor(hash2(x >> 3, 0, 43) * 2)) % 5
    return k === 0 ? 1 : k === 1 ? 3 : r === 4 && (x >> 2) % 2 ? 1 : 2
  }
  // leaves: trunks and roots in the hedge's shade
  const k = (x + Math.floor(hash2(x >> 3, 0, 45) * 4)) % 9
  return k < 1 ? 3 : k < 3 ? 2 : 1
}

/** Smooth a mask: a pixel is set when at least half of the (2r+1)² square round it is. */
function smooth(mask: Uint8Array, W: number, H: number, r: number, outside: number) {
  const S = new Int32Array((W + 1) * (H + 1))
  for (let y = 0; y < H; y++) {
    let row = 0
    for (let x = 0; x < W; x++) {
      row += mask[y * W + x]
      S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row
    }
  }
  const out = new Uint8Array(W * H)
  const full = (2 * r + 1) * (2 * r + 1)
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - r)
    const y1 = Math.min(H - 1, y + r)
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(W - 1, x + r)
      const inside = (x1 - x0 + 1) * (y1 - y0 + 1)
      const sum = S[(y1 + 1) * (W + 1) + x1 + 1] - S[y0 * (W + 1) + x1 + 1] - S[(y1 + 1) * (W + 1) + x0] + S[y0 * (W + 1) + x0]
      out[y * W + x] = (sum + outside * (full - inside)) * 2 >= full ? 1 : 0
    }
  }
  return out
}
/** Distance (px, near-Euclidean) from each pixel to the nearest pixel where `target` is set. */
function distance(target: Uint8Array, W: number, H: number, out = new Float32Array(W * H)) {
  const D = 1.4142
  for (let i = 0; i < W * H; i++) out[i] = target[i] ? 0 : 1e6
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      let v = out[i]
      if (v === 0) continue
      if (x > 0) v = Math.min(v, out[i - 1] + 1)
      if (y > 0) {
        v = Math.min(v, out[i - W] + 1)
        if (x > 0) v = Math.min(v, out[i - W - 1] + D)
        if (x < W - 1) v = Math.min(v, out[i - W + 1] + D)
      }
      out[i] = v
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x
      let v = out[i]
      if (v === 0) continue
      if (x < W - 1) v = Math.min(v, out[i + 1] + 1)
      if (y < H - 1) {
        v = Math.min(v, out[i + W] + 1)
        if (x < W - 1) v = Math.min(v, out[i + W + 1] + D)
        if (x > 0) v = Math.min(v, out[i + W - 1] + D)
      }
      out[i] = v
    }
  return out
}
const rgbOf = (() => {
  const m = new Map<string, RGB>()
  return (h: string) => {
    let c = m.get(h)
    if (!c) m.set(h, (c = hex(h)))
    return c
  }
})()

/**
 * Water or lava, pixel by pixel: a foam (or cooled crust) edge, a shallow band, then deeper
 * toward the middle, with a few still wave marks (lava: crust plates between bright seams). The
 * slow glints and swells are drawn over it in play (art.ts `drawLiquidLife`). Returns how far each
 * pixel off the water is from it (0 on the water), for the wet bank.
 */
function paintLiquid(cd: Uint8ClampedArray, water: Uint8Array, W: number, H: number, ramp: string[], lava: boolean, wide = false) {
  const notWater = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) notWater[i] = water[i] ? 0 : 1
  const dW = distance(notWater, W, H)
  const R = ramp.map(rgbOf)
  const set = (i: number, c: RGB) => {
    cd[i * 4] = c[0]
    cd[i * 4 + 1] = c[1]
    cd[i * 4 + 2] = c[2]
    cd[i * 4 + 3] = 255
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      if (!water[i]) continue
      const d = dW[i]
      if (lava) {
        let k = d <= 1.5 ? 0 : d <= 3 ? 1 : d <= 5.5 ? 2 : 3
        if (k === 3) {
          // crust plates drifting on the melt: darker cells, white-hot seams
          const n = pnoise(x, y, 8, 64, 91) + 0.5 * pnoise(x, y, 4, 64, 93)
          k = n > 0.98 ? 4 : n < 0.55 ? 2 : 3
        }
        set(i, R[k])
        continue
      }
      // outdoors in the sun the shallows run wider before the water deepens
      let k = d <= 1.2 ? 3 : d <= (wide ? 6 : 3.5) ? 2 : d <= (wide ? 16 : 7) ? 1 : 0
      // still wave marks: short pale dashes, placed on a loose grid
      if (k <= 1 && (y % 7 === 3) && hash2(x >> 3, y, 17) < 0.35 && (x & 7) < 3) k = k + 1
      set(i, R[k])
    }
  return distance(water, W, H)
}

/**
 * The indoor ground, pixel by pixel over the whole map: walls (a textured top, a lit rim round
 * the floor, a face on the south side with a bright lip), floors (clean patches with shade along
 * the walls), water or lava, and the details placed on purpose. Writes colours and normals.
 */
function paintIndoor(m: DungeonMap, at: (x: number, y: number) => number, cd: Uint8ClampedArray, nd: Uint8ClampedArray) {
  const L = LOOKS[m.theme as Indoor]
  const W = m.w * TILE
  const H = m.h * TILE
  const N = W * H
  const solid0 = new Uint8Array(N)
  const water0 = new Uint8Array(N)
  for (let ty = 0; ty < m.h; ty++)
    for (let tx = 0; tx < m.w; tx++) {
      const t = at(tx, ty)
      const s = t === T.Void || t === T.Wall ? 1 : 0
      const w = t === T.Water ? 1 : 0
      if (!s && !w) continue
      for (let y = 0; y < TILE; y++) {
        const row = (ty * TILE + y) * W + tx * TILE
        for (let x = 0; x < TILE; x++) {
          solid0[row + x] = s
          water0[row + x] = w
        }
      }
    }
  // rounded corners, inside and out, and ponds with soft shores rather than stairsteps
  const solid = smooth(solid0, W, H, 4, 1)
  const water = smooth(water0, W, H, 6, 0)
  for (let i = 0; i < N; i++) if (solid[i]) water[i] = 0
  const open = new Uint8Array(N)
  for (let i = 0; i < N; i++) open[i] = solid[i] ? 0 : 1
  const dIn = distance(open, W, H) // solid pixels: how far to open ground
  const dOut = distance(solid, W, H) // open pixels: how far to a wall
  // how far down each wall pixel is from open ground below it (the face is the last FACE px)
  const down = new Int16Array(N)
  for (let x = 0; x < W; x++) {
    let run = 999
    for (let y = H - 1; y >= 0; y--) {
      const i = y * W + x
      run = solid[i] ? Math.min(999, run + 1) : 0
      down[i] = run
    }
  }
  const notTop = new Uint8Array(N)
  for (let i = 0; i < N; i++) notTop[i] = solid[i] && down[i] > FACE ? 0 : 1
  const dTop = distance(notTop, W, H)
  const F = L.floor.map(rgbOf)
  const Wl = L.wall.map(rgbOf)
  const Fc = L.face.map(rgbOf)
  const ember = rgbOf('#e8642a')
  const ftex = floorTex(m.theme, L.patch)
  const wtex = wallTex(L.rock)
  const set = (i: number, c: RGB) => {
    cd[i * 4] = c[0]
    cd[i * 4 + 1] = c[1]
    cd[i * 4 + 2] = c[2]
    cd[i * 4 + 3] = 255
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      if (solid[i]) {
        const dn = down[i]
        if (dn <= FACE) {
          // the face: a bright lip, the pattern, a dark foot; its ends ringed where they meet floor
          const r = FACE - dn
          let c = r === 0 ? Fc[4] : dn === 1 ? Fc[0] : Fc[faceIdx(L.rock, x, r)]
          if (dIn[i] <= 1 && r > 0) c = Fc[0]
          set(i, c)
          nd[i * 4] = 128
          nd[i * 4 + 1] = 210
          nd[i * 4 + 2] = 190
          continue
        }
        const d = dTop[i]
        const south = dn - FACE <= d + 0.5 // the nearest edge is the face's lip below
        let v = wtex[(y & (WP - 1)) * WP + (x & (WP - 1))]
        // deep in the rock the lumps lose their highlights, so the mass stays calm behind the rooms
        const far = dIn[i]
        if (far > 18 && v >= 4) v = 3
        if (far > 34 && v === 3) v = 2
        let c = v === 9 ? ember : Wl[v]
        if (!south && dIn[i] <= d + 0.5) {
          if (d <= 1) c = Wl[0]
          else if (d <= 2.6) {
            // the rim: brighter where it faces the light (floor to the north or west)
            const gx = dTop[Math.min(N - 1, i + 1)] - dTop[Math.max(0, i - 1)]
            const gy = dTop[Math.min(N - 1, i + W)] - dTop[Math.max(0, i - W)]
            c = gx + gy > 0.2 ? Wl[5] : Wl[4]
          } else if (d <= 3.6) c = v >= 3 ? Wl[4] : Wl[3]
        }
        set(i, c)
        continue
      }
      if (water[i]) continue // painted below
      // the floor: its patch, shade along the walls, deeper where a wall stands to the north or west
      let k = ftex[(y & (FP - 1)) * FP + (x & (FP - 1))]
      const d = dOut[i]
      if (d <= 1) k -= 2
      else if (d <= 2.5) k -= 1
      else if (d <= 5) {
        const gx = dOut[Math.min(N - 1, i + 1)] - dOut[Math.max(0, i - 1)]
        const gy = dOut[Math.min(N - 1, i + W)] - dOut[Math.max(0, i - W)]
        if (gx * 0.6 + gy > 0.9) k -= 1
      }
      set(i, F[Math.max(0, Math.min(4, k))])
    }
  // water or lava, then the bank: a darker line of wet (or scorched) ground along it
  const toWater = water0.some((v) => v) ? paintLiquid(cd, water, W, H, L.water, !!L.lava) : null
  for (let i = 0; i < N && toWater; i++) {
    if (solid[i] || water[i] || toWater[i] > 1.5) continue
    const c: RGB = [cd[i * 4], cd[i * 4 + 1], cd[i * 4 + 2]]
    const j = F.findIndex((f) => f[0] === c[0] && f[1] === c[1] && f[2] === c[2])
    set(i, j > 0 ? F[j - 1] : F[0])
  }
  // icicles hang from the glacier's lips
  if (L.rock === 'facets')
    for (let y = 1; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        if (!solid[i] || down[i] !== FACE || hash2(x, y, 51) > 0.1) continue
        const len = 2 + Math.floor(hash2(x, y, 52) * 3)
        for (let k = 0; k < len; k++) set(i + k * W, rgbOf(k === len - 1 ? '#ffffff' : k === 0 ? '#e8f6ff' : '#a8d0f4'))
      }
  // details on the floor, placed on purpose: more of them by the walls, a few out in the open
  for (let ty = 0; ty < m.h; ty++)
    for (let tx = 0; tx < m.w; tx++) {
      const t = at(tx, ty)
      if (t !== T.Floor && t !== T.Sand) continue
      let byWall = false
      for (let j = -1; j <= 1 && !byWall; j++) for (let i = -1; i <= 1 && !byWall; i++) byWall = at(tx + i, ty + j) === T.Void || at(tx + i, ty + j) === T.Wall
      const h = hash2(tx, ty, 101)
      if (h > (byWall ? 0.24 : 0.08)) continue
      const pool = L.details.filter((k) => !byWall === !DETAILS[k].wall || hash2(tx, ty, 103) < 0.25)
      if (!pool.length) continue
      const D = DETAILS[pool[Math.floor(hash2(tx, ty, 102) * pool.length)]]
      const ox = tx * TILE + 3 + Math.floor(hash2(tx, ty, 104) * 9)
      const oy = ty * TILE + 3 + Math.floor(hash2(tx, ty, 105) * 9)
      D.rows.forEach((row, dy) => {
        for (let dx = 0; dx < row.length; dx++) {
          const col = D.pal[row[dx]]
          const i = (oy + dy) * W + ox + dx
          if (!col || solid[i] || water[i] || dOut[i] <= 1) continue
          set(i, rgbOf(col))
        }
      })
    }
}

/** Sand, pixel by pixel: clean patches like the island's beach, darker where the sea wets it. */
function paintSand(cd: Uint8ClampedArray, sand: Uint8Array, W: number, H: number, ramp: string[], dW: Float32Array | null) {
  const R = ramp.map(rgbOf)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      if (!sand[i]) continue
      const n = 0.62 * pnoise(x, y, 32, FP, 61) + 0.38 * pnoise(x, y, 16, FP, 63)
      let k = n < 0.3 ? 1 : n > 0.64 ? 3 : 2
      // wind ripples: short pale arcs on a loose grid
      if (k === 2 && y % 9 === 4 && ((x + (y >> 2) * 5) & 15) < 4 && hash2(x >> 4, y, 65) < 0.5) k = 3
      if (dW && dW[i] <= 3) k = dW[i] <= 1.5 ? 0 : 1
      cd[i * 4] = R[k][0]
      cd[i * 4 + 1] = R[k][1]
      cd[i * 4 + 2] = R[k][2]
      cd[i * 4 + 3] = 255
    }
}

/** An outdoor tile: Flurmimon's ground, tall grass on it, or the woods; sand and water are repainted per pixel. */
function outdoorTile(theme: Theme, t: T, v: number, faceBelow: boolean): HTMLCanvasElement {
  const O = OUTDOOR[theme]!
  const c = document.createElement('canvas')
  c.width = TILE
  c.height = TILE
  const g = c.getContext('2d')!
  if (t === T.Water || (theme === 'shore' && t !== T.Wall) || t === T.Sand) {
    // painted per pixel in bakeMap (paintSand, paintLiquid); a flat base keeps the tile opaque
    g.fillStyle = t === T.Water ? (OUT_WATER[theme] ?? ['#3480c6'])[1] : SAND[theme === 'snowwood' ? 'snow' : 'warm'][2]
    g.fillRect(0, 0, TILE, TILE)
    if (theme === 'shore' && t === T.Grass) {
      const tall = piece(O.tall)
      g.drawImage(tall, 0, tall.height - TILE, TILE, TILE, 0, 0, TILE, TILE)
    }
    return c
  }
  if (t !== T.Wall) g.drawImage(piece(O.ground), 0, 0) // one ground tile: alternating two made a checkerboard
  if (t === T.Grass) {
    const tall = piece(O.tall)
    g.drawImage(tall, 0, tall.height - TILE, TILE, TILE, 0, 0, TILE, TILE)
  } else if (t === T.Wall) {
    // the woods from above: the canopy's leaves, and where open ground is below, trunks in shade
    const can = piece(O.canopy)
    g.drawImage(can, 14 + (v % 2) * 8, 12 + (v >> 1) * 6, TILE, TILE, 0, 0, TILE, TILE)
    if (faceBelow) {
      g.fillStyle = '#1e3a24'
      g.fillRect(0, 9, TILE, TILE - 9)
      g.fillStyle = '#4a3422'
      g.fillRect(3 + (v % 3), 9, 2, TILE - 9)
      g.fillRect(10 + (v % 2), 10, 2, TILE - 10)
      g.fillStyle = '#122416'
      g.fillRect(0, TILE - 1, TILE, 1)
    }
  }
  return c
}

/**
 * One 16×16 tile on its own (the dungeon paints whole maps with `bakeMap`; this is for previews):
 * outdoors Flurmimon's tile, indoors the tile as it looks in a 3×3 patch with open ground below
 * when `faceBelow`.
 */
export function paintTile(theme: Theme, t: T, v: number, faceBelow: boolean): HTMLCanvasElement {
  if (OUTDOOR[theme]) return outdoorTile(theme, t, v, faceBelow)
  const m: DungeonMap = { ...emptyMap(), theme, w: 3, h: 3, pieces: [], props: [], entities: [], paint: {} }
  const grid = [T.Void, T.Void, T.Void, T.Void, t, T.Void, T.Void, faceBelow ? T.Floor : T.Void, T.Void]
  const W = 3 * TILE
  const cd = new Uint8ClampedArray(W * W * 4)
  const nd = new Uint8ClampedArray(W * W * 4)
  paintIndoor(m, (x, y) => (x < 0 || y < 0 || x > 2 || y > 2 ? T.Void : grid[y * 3 + x]), cd, nd)
  const full = document.createElement('canvas')
  full.width = W
  full.height = W
  full.getContext('2d')!.putImageData(new ImageData(cd, W, W), 0, 0)
  const c = document.createElement('canvas')
  c.width = TILE
  c.height = TILE
  c.getContext('2d')!.drawImage(full, -TILE, -TILE)
  return c
}

/** The rowboat moored at a coast floor's beach: the same boat as at the island's pier. */
function paintBoat() {
  const p = new Pix(28, 16)
  const RX = 12
  const RY = 4.5
  const cx = 14
  const cy = 6
  const inHull = (x: number, y: number, k = 1) => {
    const t = x / (RX * k)
    const half = RY * k * Math.sqrt(Math.max(0, 1 - t * t)) * (t > 0 ? 1 - t * 0.35 : 1)
    return Math.abs(y) <= half
  }
  for (let y = -6; y <= 9; y++) for (let x = -RX - 1; x <= RX + 1; x++) if (inHull(x, y - 3)) p.set(cx + x, cy + y, y - 3 > 0 ? hex('#5e3a20') : hex('#8c5a35'))
  for (let y = -6; y <= 6; y++) for (let x = -RX - 1; x <= RX + 1; x++) if (inHull(x, y)) p.set(cx + x, cy + y, inHull(x, y, 0.78) ? hex('#6e4426') : hex('#d8a468'))
  for (const sx of [-5, 3]) for (let y = -3; y <= 3; y++) if (inHull(sx, y, 0.78)) p.set(cx + sx, cy + y, hex('#c88a54')), p.set(cx + sx + 1, cy + y, hex('#c88a54'))
  for (let k = 0; k < 10; k++) p.set(cx - 4 + k, cy - 2 + (k >> 2), hex('#e8c890'))
  return { img: p.toCanvas(), ax: 14, ay: 12 }
}

/** Each place's light (2026-12-01, Paul: the caves were "too dark and murky"). */
const LIGHT: Record<Theme, { tint: [number, number, number]; lantern: [number, number, number]; torch: [number, number, number]; power: number }> = {
  // the sea cave: a cool blue-green ambient under a warm amber lantern
  cave: { tint: [0.94, 1.0, 1.08], lantern: [1, 0.86, 0.64], torch: [1, 0.66, 0.36], power: 0.85 },
  // the glacier: cool and bright already, so a paler, softer lantern that doesn't wash it white
  ice: { tint: [0.9, 0.98, 1.1], lantern: [1, 0.94, 0.84], torch: [0.9, 0.85, 0.8], power: 0.6 },
  // the crater: a red-orange ambient, the lantern a deeper amber
  volcano: { tint: [1.2, 0.98, 0.9], lantern: [1, 0.82, 0.56], torch: [1, 0.56, 0.26], power: 0.85 },
  forest: { tint: [0.96, 1.04, 0.92], lantern: [1, 0.9, 0.68], torch: [1, 0.66, 0.36], power: 0.8 },
  meadow: { tint: [1, 1, 1], lantern: [1, 1, 1], torch: [1, 0.66, 0.36], power: 0 },
  snowwood: { tint: [1, 1, 1], lantern: [1, 1, 1], torch: [1, 0.66, 0.36], power: 0 },
  shore: { tint: [1, 1, 1], lantern: [1, 1, 1], torch: [1, 0.66, 0.36], power: 0 },
  // the ruins: a faint violet ambient for the ghosts, torches a little cooler than a cave's
  ruins: { tint: [0.98, 0.96, 1.08], lantern: [1, 0.9, 0.74], torch: [0.92, 0.7, 1], power: 0.85 },
  // the tower: a cool storm grey with yellow-white lamps
  tower: { tint: [0.94, 0.98, 1.06], lantern: [1, 0.96, 0.78], torch: [1, 0.92, 0.5], power: 0.8 },
  // the trench: blue-green, as if under water
  reef: { tint: [0.9, 1.02, 1.12], lantern: [0.86, 1, 0.96], torch: [0.6, 0.9, 1], power: 0.8 },
}
/**
 * The light for a map: the ambient (raised so floors read bright while the edges keep some mood,
 * tinted per place), and the lantern your lead carries (warm, wide). Used by play.ts and the editor.
 */
export function themeLight(m: DungeonMap): { ambient: [number, number, number]; lantern: [number, number, number]; reach: number; power: number } {
  const l = LIGHT[m.theme]
  const level = 1 - m.dark * 0.42
  return { ambient: [l.tint[0] * level, l.tint[1] * level, l.tint[2] * level], lantern: l.lantern, reach: 128, power: l.power }
}

/** Props: drawn standing on their tile (anchor at the bottom centre). */
export function paintProp(theme: Theme, kind: PropKind): { img: HTMLCanvasElement; ax: number; ay: number; light?: { color: [number, number, number]; r: number; y: number; power?: number } } {
  if (kind === 'boat') return paintBoat()
  const O = OUTDOOR[theme]
  if (O && kind !== 'torch' && kind !== 'crystal') {
    // outdoors, every prop is one of Flurmimon's pieces; flowers pick one of the theme's
    const name = kind === 'tree' ? O.tree : kind === 'tree2' ? O.tree2 : kind === 'rock' ? O.rock : kind === 'bush' ? O.bush : O.flowers[0]
    const img = piece(name)
    return { img, ax: img.width >> 1, ay: img.height - (kind === 'tree' || kind === 'tree2' ? 6 : 2) }
  }
  if (kind === 'torch') return { ...torchArt(), light: { color: LIGHT[theme].torch, r: 78, y: -15, power: 1.45 } }
  if (kind === 'crystal') return { ...crystalArt(), light: { color: [0.5, 0.82, 1], r: 64, y: -9, power: theme === 'ice' ? 0.7 : 0.95 } }
  if (kind === 'rock') return rockArt(theme)
  if (kind === 'tree' || kind === 'tree2') {
    if (theme === 'ice') return pineArt()
    if (theme === 'forest') {
      const img = piece(kind === 'tree2' ? 'tree-pink' : 'tree-green')
      return { img, ax: img.width >> 1, ay: img.height - 6 }
    }
    return spireArt(theme)
  }
  // flowers and bushes inside: the place's own small plants
  const name = theme === 'ice' ? (kind === 'bush' ? 'bush2-frost' : 'bush-frost') : theme === 'volcano' ? 'rock-s3' : kind === 'bush' ? 'bush2' : 'flower1'
  const img = piece(name)
  return { img, ax: img.width >> 1, ay: img.height - 2 }
}

// ---------- baking: the whole map at 1×, colours and normals, plus its lights ----------
const tileCache = new Map<string, HTMLCanvasElement>()
const propCache = new Map<string, ReturnType<typeof paintProp>>()
export function bakeMap(m: DungeonMap) {
  const W = m.w * TILE
  const H = m.h * TILE
  const tiles = compose(m)
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= m.w || y >= m.h ? T.Void : tiles[y * m.w + x])
  const open = (t: number) => t === T.Floor || t === T.Grass || t === T.Water || t === T.Sand
  const art = (t: T, v: number, face: boolean) => {
    const k = `${m.theme}:${t}:${v}:${face}`
    let c = tileCache.get(k)
    if (!c) tileCache.set(k, (c = paintTile(m.theme, t, v, face)))
    return c
  }
  /** Tall things (trees) drawn each frame in depth order: top-left corner and the foot's y. */
  const tall: { img: HTMLCanvasElement; x: number; y: number; foot: number }[] = []
  const color = document.createElement('canvas')
  color.width = W
  color.height = H
  const g = color.getContext('2d', { willReadFrequently: true })!
  const normal = document.createElement('canvas')
  normal.width = W
  normal.height = H
  const ng = normal.getContext('2d', { willReadFrequently: true })!
  ng.fillStyle = FLAT
  ng.fillRect(0, 0, W, H)
  const outdoor = OUTDOOR[m.theme]
  if (!outdoor) {
    // indoors the whole ground is painted pixel by pixel (walls, floors, water, details)
    const ci = g.createImageData(W, H)
    const ni = ng.getImageData(0, 0, W, H)
    paintIndoor(m, at, ci.data, ni.data)
    g.putImageData(ci, 0, 0)
    ng.putImageData(ni, 0, 0)
    // tall grass: the island's grass in the place's own colours, flipped on every other tile
    const L = LOOKS[m.theme as Indoor]
    const grass = recolor('tallgrass', L.grass.map(hex))
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        if (at(x, y) !== T.Grass) continue
        g.save()
        if (hash2(x, y, 9) < 0.5) {
          g.translate(x * TILE + TILE, y * TILE)
          g.scale(-1, 1)
        } else g.translate(x * TILE, y * TILE)
        g.drawImage(grass, 0, grass.height - TILE, TILE, TILE, 0, 0, TILE, TILE)
        g.restore()
      }
  } else {
    g.fillStyle = '#0b0c0f'
    g.fillRect(0, 0, W, H)
    // outdoors the woods fill everything off the paths: a leafy canopy, darker than the trees
    const leaves = document.createElement('canvas')
    leaves.width = 32
    leaves.height = 32
    const lg = leaves.getContext('2d')!
    const can = piece(outdoor.canopy)
    for (const [sx, sy, dx, dy] of [[12, 10, 0, 0], [20, 14, 16, 0], [16, 18, 0, 16], [10, 12, 16, 16]]) lg.drawImage(can, sx, sy, 16, 16, dx, dy, 16, 16)
    lg.globalCompositeOperation = 'source-atop'
    // the woods are a little darker than the trees standing in front of them; less so in the sun
    lg.fillStyle = `rgba(10, 30, 20, ${m.theme === 'shore' ? 0.3 : m.theme === 'meadow' ? 0.35 : 0.4})`
    lg.fillRect(0, 0, 32, 32)
    g.fillStyle = g.createPattern(leaves, 'repeat')!
    g.fillRect(0, 0, W, H)
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        const t = at(x, y)
        const v = (x * 7 + y * 13) % 4
        if (open(t)) g.drawImage(art(t as T, v, false), x * TILE, y * TILE)
      }
    // sand and water, pixel by pixel: clean sand, and water from a foam edge to a deep middle
    const ci = g.getImageData(0, 0, W, H)
    const water = new Uint8Array(W * H)
    const sand = new Uint8Array(W * H)
    for (let ty = 0; ty < m.h; ty++)
      for (let tx = 0; tx < m.w; tx++) {
        const t = at(tx, ty)
        const isSand = t === T.Sand || (m.theme === 'shore' && t === T.Floor)
        if (t !== T.Water && !isSand) continue
        for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) (t === T.Water ? water : sand)[(ty * TILE + y) * W + tx * TILE + x] = 1
      }
    const sw = smooth(water, W, H, 5, 0)
    let dW: Float32Array | null = null
    if (sw.some((v) => v)) {
      dW = paintLiquid(ci.data, sw, W, H, OUT_WATER[m.theme]!, false, true)
      // where smoothing pulled the shore in, the land under it shows its sand or grass again
      for (let i = 0; i < W * H; i++) if (water[i] && !sw[i]) sand[i] = 1
    }
    paintSand(ci.data, sand, W, H, SAND[m.theme === 'snowwood' ? 'snow' : 'warm'], dW)
    // grass by the water gets a darker wet edge
    if (dW)
      for (let i = 0; i < W * H; i++)
        if (!sw[i] && !sand[i] && dW[i] <= 1.5) {
          ci.data[i * 4] = Math.round(ci.data[i * 4] * 0.72)
          ci.data[i * 4 + 1] = Math.round(ci.data[i * 4 + 1] * 0.78)
          ci.data[i * 4 + 2] = Math.round(ci.data[i * 4 + 2] * 0.8)
        }
    g.putImageData(ci, 0, 0)
    // the woods' shade falls a little way onto the ground below them
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++)
        if (open(at(x, y)) && at(x, y) !== T.Water && !open(at(x, y - 1))) {
          g.fillStyle = 'rgba(20, 50, 30, 0.22)'
          g.fillRect(x * TILE, y * TILE, TILE, 5)
          g.fillStyle = 'rgba(20, 50, 30, 0.14)'
          g.fillRect(x * TILE, y * TILE + 5, TILE, 3)
        }
    // small things placed on purpose: tufts and flowers by the woods' edge, a few out in the open
    const small = m.theme === 'snowwood' ? ['tuft2', 'stone1', 'small2'] : m.theme === 'shore' ? ['tuft', 'stone0', 'small4', 'stone2'] : ['tuft', 'tuft2', 'small0', 'small3', 'small5']
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        const t = at(x, y)
        if (t !== T.Floor && t !== T.Sand) continue
        const byWoods = !open(at(x - 1, y)) || !open(at(x + 1, y)) || !open(at(x, y + 1))
        if (hash2(x, y, 111) > (byWoods ? 0.3 : 0.07)) continue
        const img = piece(small[Math.floor(hash2(x, y, 112) * small.length)])
        g.drawImage(img, x * TILE + 2 + Math.floor(hash2(x, y, 113) * (TILE - 4 - img.width)), y * TILE + 3 + Math.floor(hash2(x, y, 114) * (TILE - 5 - img.height)))
      }
  }
  // outdoors: trees stand along the woods' edge above each opening (their canopies rise into the
  // woods, never over the path), and bushes and the odd rock soften the other edges
  if (outdoor) {
    const stamps: { img: HTMLCanvasElement; x: number; y: number }[] = []
    for (let y = 0; y < m.h; y++)
      for (let x = 0; x < m.w; x++) {
        if (open(at(x, y))) continue
        const h = hash2(x, y, 41)
        if (open(at(x, y + 1)) && (x + y) % 2 === 0) {
          const img = piece(h < 0.65 ? outdoor.tree : outdoor.tree2)
          stamps.push({ img, x: x * TILE + 8 - (img.width >> 1) + Math.round((h - 0.5) * 6), y: y * TILE + TILE + 3 - img.height })
        } else if ((open(at(x - 1, y)) || open(at(x + 1, y)) || open(at(x, y - 1))) && h < 0.5) {
          // a mix along the edge, with gaps, so it never reads as a fence
          const img = piece(h < 0.22 ? outdoor.bush : h < 0.4 ? (m.theme === 'snowwood' ? 'bush-frost' : m.theme === 'shore' ? 'bush2' : 'bush') : m.theme === 'snowwood' ? 'rock-snow-s' : m.theme === 'shore' ? 'rock-s3' : 'rock-s1')
          stamps.push({ img, x: x * TILE + (TILE - img.width) / 2 + Math.round((hash2(x, y, 42) - 0.5) * 4), y: y * TILE + TILE - img.height })
        }
      }
    for (const st of stamps.sort((a, b) => a.y + a.img.height - (b.y + b.img.height))) {
      // edge trees stand with Pokémon in depth order (drawn each frame); bushes stay in the floor
      if (st.img.height > 24) tall.push({ img: st.img, x: st.x, y: st.y, foot: st.y + st.img.height - 3 })
      else {
        g.drawImage(st.img, st.x, st.y)
        ng.drawImage(normalMapFor(st.img), st.x, st.y)
      }
    }
  }
  const lights: Light[] = []
  const solid: { x: number; y: number; r: number }[] = [] // trees and rocks block walking
  for (const p of [...m.props].sort((a, b) => a.y - b.y)) {
    // outdoor flowers come in the theme's several kinds, picked by where they stand
    const O = OUTDOOR[m.theme]
    const fi = p.kind === 'flower' && O ? (p.x * 7 + p.y * 3) % O.flowers.length : 0
    const key = `${m.theme}:${p.kind}:${fi}`
    let a = propCache.get(key)
    if (!a) {
      a = paintProp(m.theme, p.kind)
      if (fi && O) {
        const img = piece(O.flowers[fi])
        a = { img, ax: img.width >> 1, ay: img.height - 2 }
      }
      propCache.set(key, a)
    }
    const px = p.x * TILE + TILE / 2 - a.ax
    const py = p.y * TILE + TILE - a.ay - 1
    // trees are tall: they are drawn each frame in depth order with the Pokémon, so you can walk
    // behind one instead of over it (2026-11-18, Paul); everything else is part of the floor
    if (p.kind === 'tree' || p.kind === 'tree2') tall.push({ img: a.img, x: px, y: py, foot: p.y * TILE + TILE - 2 })
    else {
      g.drawImage(a.img, px, py)
      ng.drawImage(normalMapFor(a.img), px, py)
    }
    if (a.light) lights.push({ x: p.x * TILE + TILE / 2, y: p.y * TILE + TILE + a.light.y, z: 18, r: a.light.r, color: a.light.color, power: a.light.power ?? 1.4 })
    if (p.kind === 'tree' || p.kind === 'tree2' || p.kind === 'rock') solid.push({ x: p.x * TILE + TILE / 2, y: p.y * TILE + TILE - 3, r: p.kind === 'rock' ? 6 : OUTDOOR[m.theme] ? 8 : 5 })
  }
  // lava glows: a soft red light every few tiles of it
  if (m.theme === 'volcano')
    for (let y = 0; y < m.h; y += 2)
      for (let x = (y / 2) % 3; x < m.w; x += 3)
        if (at(x, y) === T.Water) lights.push({ x: x * TILE + 8, y: y * TILE + 8, z: 10, r: 52, color: [1, 0.46, 0.18], power: 1.15 })
  return { tiles, at, color, normal, lights, solid, tall }
}
