// The living island: static base + y-sorted props and Pokémon + calm ambient
// layers (water glints, lapping foam, swaying tall grass, day/night light).
import { Creature } from './creature'
import { Clear, FALL_WATER, H, ISLAND_SCALE, IslandLayout, PAL, TUFT, W, buildIsland, islandName, onIsland, paintBush, paintLantern, paintTallGrass, paintTree } from './island'
import { hash2, rng } from './pixel'
import { DecorArt, SLOTS, decorArt } from './decor'
import type { Species } from './sprites'
import type { AskKind, FindKind, Habitat, Weather } from './game'
import { HABITAT_SPOTS, HabitatArt, baitArt, habitatArt, habitatSpot, paintGate } from './habitats'
import { CRATER_SPOT, DRAWN_LANDMARKS, LANDMARK_SPOTS } from './landmarks'
import { FLAT, Light, applyLighting, normalMapFor } from './lighting'
import type { Intro } from './intro'
import { drawFrame, frameAt } from './sprites'

// Finds: tiny pixel items a party Pokémon dug up, drawn from these rows.
// '.' is clear; other letters index the palette below.
const FIND_ART: Record<FindKind, { rows: string[]; pal: Record<string, string> }> = {
  shells: { rows: ['..ab.', '.abba', 'abbcb', '.ccc.'], pal: { a: '#a86c58', b: '#f8e4d0', c: '#d8a088' } },
  berry: { rows: ['..g..', '.aba.', 'abbba', '.aaa.'], pal: { g: '#48a848', a: '#2858b8', b: '#5898f0' } },
  'poke-ball': { rows: ['.ara.', 'arrra', 'kkwkk', 'awwwa', '.aaa.'], pal: { a: '#383838', r: '#e83838', k: '#282828', w: '#f8f8f8' } },
  'star-piece': { rows: ['..o..', '.oyo.', 'oywyo', '.oyo.', '..o..'], pal: { o: '#c07818', y: '#f8d040', w: '#fff8c8' } },
  stone: { rows: ['.aaa.', 'abbca', 'abbba', 'acbba', '.aaa.'], pal: { a: '#3c5a48', b: '#6fa88a', c: '#d8f8e8' } },
}
function paintFind(kind: FindKind) {
  const { rows, pal } = FIND_ART[kind]
  const c = document.createElement('canvas')
  c.width = rows[0].length
  c.height = rows.length
  const g = c.getContext('2d')!
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch === '.') return
    g.fillStyle = pal[ch]
    g.fillRect(x, y, 1, 1)
  }))
  return c
}
const FIND_IMG = Object.fromEntries((Object.keys(FIND_ART) as FindKind[]).map((k) => [k, paintFind(k)])) as Record<FindKind, HTMLCanvasElement>
/** How far above its feet a Pokémon's head is: the first solid row of its standing frame. */
const heads = new WeakMap<CanvasImageSource, number>()
function headHeight(a: { img: CanvasImageSource; w: number; h: number; ay: number }) {
  let top = heads.get(a.img)
  if (top === undefined) {
    const c = document.createElement('canvas')
    c.width = a.w
    c.height = a.h
    const cg = c.getContext('2d', { willReadFrequently: true })!
    cg.drawImage(a.img, 0, 0, a.w, a.h, 0, 0, a.w, a.h)
    const d = cg.getImageData(0, 0, a.w, a.h).data
    top = 0
    find: for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) if (d[(y * a.w + x) * 4 + 3] > 60) { top = y; break find }
    heads.set(a.img, top)
  }
  return Math.max(8, a.ay - top)
}
/**
 * A request's bubble, 11 by 10 with its tail: warm white with an outline in the darkest tone of its
 * own cream, and inside, what is wanted: a heart for a pat, a berry, a food, a star, three dots for
 * a session together and two faces for a meeting.
 */
function drawAskBubble(g: CanvasRenderingContext2D, x: number, y: number, kind: AskKind) {
  const line = '#8c7c64'
  g.fillStyle = line
  g.fillRect(x + 1, y, 9, 1)
  g.fillRect(x + 1, y + 7, 9, 1)
  g.fillRect(x, y + 1, 1, 6)
  g.fillRect(x + 10, y + 1, 1, 6)
  g.fillRect(x + 4, y + 8, 2, 1)
  g.fillRect(x + 4, y + 9, 1, 1)
  g.fillStyle = '#fffaf0'
  g.fillRect(x + 1, y + 1, 9, 6)
  g.fillRect(x + 5, y + 7, 1, 1)
  const ix = x + 3
  const iy = y + 2
  const px = (c: string, pts: [number, number][]) => {
    g.fillStyle = c
    for (const [a, b] of pts) g.fillRect(ix + a, iy + b, 1, 1)
  }
  if (kind === 'pat')
    px('#e84a6a', [[0, 0], [1, 0], [3, 0], [4, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [1, 2], [2, 2], [3, 2], [2, 3]])
  else if (kind === 'berry' || kind === 'food') {
    const c = kind === 'berry' ? '#3a78c8' : '#e8743a'
    px(c, [[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2], [2, 3]])
    px(kind === 'berry' ? '#9ac8f0' : '#f8b888', [[1, 1]])
    px('#5aa848', [[2, 0], [3, 0]])
  } else if (kind === 'star') {
    px('#e8b020', [[2, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [1, 2], [2, 2], [3, 2], [1, 3], [3, 3]])
    px('#fff0a0', [[2, 1]])
  } else if (kind === 'focus') px('#7a6a52', [[0, 2], [2, 2], [4, 2]])
  // a meeting: two small faces side by side (a "!" is the wild visitors' mark)
  else {
    px('#e8743a', [[0, 1], [1, 1], [0, 2], [1, 2]])
    px('#4a8ad0', [[3, 1], [4, 1], [3, 2], [4, 2]])
  }
}
/** Where eggs rest by default, with the Day Care pair beside it: open ground east of the windmill. */
export const NEST_SPOT = onIsland(114, 66)
/**
 * Where the nest stands now. It moves in arrange mode (Paul, 2026-12-07: "The egg holder on the
 * island should be clickable to see the eggs and moveable"), kept per island as `decor.pos.nest`
 * beside the decorations' and habitats' spots. Everything that reads NEST.x and NEST.y follows it.
 */
export const NEST = { ...NEST_SPOT }
/** The straw nest as a picture (8 px left of and 6 px above its foot), for drawing and dragging. */
let nestImg: HTMLCanvasElement | null = null
export function nestArt() {
  if (!nestImg) {
    const c = document.createElement('canvas')
    c.width = 16
    c.height = 8
    const g = c.getContext('2d')!
    const straw = ['#c8964c', '#e0b468', '#a87838']
    for (let i = -7; i <= 7; i++) {
      const h = Math.round(Math.sqrt(1 - (i / 8) ** 2) * 2.4)
      g.fillStyle = straw[(i + 9) % 3]
      g.fillRect(8 + i, 6 - h, 1, h + 1)
    }
    g.fillStyle = '#8a6030'
    g.fillRect(2, 7, 13, 1)
    nestImg = c
  }
  return { img: nestImg, ax: 8, ay: 6 }
}
interface Drop {
  x: number
  y: number
  vy: number
  life: number
}

interface Tuft {
  x: number
  y: number
  phase: number
  flip: boolean
  cut: number // how far the tuft sinks into the ground: more at the patch's rim, so it slopes down
}
interface Glint {
  x: number
  y: number
  len: number
  t: number
  life: number
}

// Day/night light, by hour. Multiplied over the whole scene, so it shifts
// slowly with the real clock instead of switching.
const LIGHT: [number, string][] = [
  // night (Paul, 2026-11-17: "super dark at night when you first start"): lighter than the old #5f69a8
  [0, '#7a82b8'],
  [4.5, '#7a82b8'],
  [6, '#c7a2bb'],
  [7.5, '#ffe7d2'],
  [9, '#ffffff'],
  [16, '#ffffff'],
  [17.5, '#ffe3bf'],
  [19, '#eaa284'],
  [20.5, '#8a8cc0'],
  [24, '#7a82b8'],
]

function lerpHex(a: string, b: string, k: number) {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k)
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`
}

export function lightAt(hour: number) {
  const h = ((hour % 24) + 24) % 24
  for (let i = 0; i < LIGHT.length - 1; i++) {
    const [h0, c0] = LIGHT[i]
    const [h1, c1] = LIGHT[i + 1]
    if (h >= h0 && h <= h1) {
      const k = h1 === h0 ? 0 : (h - h0) / (h1 - h0)
      const e = k * k * (3 - 2 * k)
      return lerpHex(c0, c1, e)
    }
  }
  return LIGHT[0][1]
}

/** 0 by day, 1 at night, eased through dusk and dawn. */
export function nightness(hour: number) {
  const h = ((hour % 24) + 24) % 24
  const s = (a: number, b: number, x: number) => {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return k * k * (3 - 2 * k)
  }
  return Math.max(1 - s(5.5, 7.5, h), s(18, 20.5, h))
}

export class Scene {
  island: IslandLayout
  creatures: Creature[] = []
  time = 0
  hour = 10
  /** desktop-pet mode: no open sea, transparent around the island */
  float = false
  private mask = document.createElement('canvas')
  private tree = paintTree()
  private bush = paintBush()
  private tall = paintTallGrass()
  private lantern = paintLantern()
  private tufts: Tuft[] = []
  /** The island's own tree and berry bush pictures, for arrange mode's overlap test. */
  get fixedArt() {
    return { tree: this.tree, bush: this.bush }
  }
  private glints: Glint[] = []
  private rustle = 0
  private rand = rng(7)
  private seaPts: { x: number; y: number }[] = []
  private decor: { x: number; y: number; art: DecorArt; slot?: string; id?: string }[] = []
  /** How far each lamp's light reaches, as a multiple of its own (lamp reach, 2026-11-30). */
  lampReach: (id: string) => number = () => 1
  finds: { id: string; kind: FindKind; x: number; y: number }[] = []
  weather: Weather = 'clear'
  private wk = 0 // how far the current weather has rolled in, 0..1
  private shown: Weather = 'clear'
  private drops: Drop[] = []
  /** Show a small "!" over Pokémon waiting to be caught (only in the break). */
  markWild = false
  private habitats: { id: Habitat; x: number; y: number; art: HabitatArt | null }[] = []
  /** The island's own tall grass, and the tall grass habitat's, kept apart so either can move. */
  private patchTufts: Tuft[] = []
  private habTufts: Tuft[] = []
  /** A habitat being dragged in arrange mode is hidden; its ghost follows the pointer. */
  hiddenHabitat: Habitat | null = null
  /** The nest is hidden while its ghost follows the pointer in arrange mode. */
  nestHidden = false
  private decorBlockers: { x: number; y: number; r: number }[] = []
  private bait: { img: HTMLCanvasElement; x: number; y: number } | null = null
  /** The dungeon doorway in the cliff beside the pier steps (stage 6). */
  gate: { x: number; y: number } | null = null
  private gateArt = paintGate()
  /** Eggs in the nest (0..1 warmth each); the nest shows when there are eggs or a Day Care pair. */
  nest = { show: false, eggs: [] as number[] }
  /** The opening clouds (intro.ts), while they are parting. Updated here on sim time; main.ts draws them on their own full-window layer. */
  intro?: Intro
  festival = false // ten hours with friends this week: paper lanterns at night (L12)
  private lanternOn = false
  private lanternLitAt = -10
  /** Pokémon with a request open (by Mon id), each shown with a bubble over its head. */
  askFor = new Map<string, AskKind>()
  /** Little hearts that float up when you pet a Pokémon. */
  hearts: { x: number; y: number; t: number }[] = []
  /** Pokémon that give off light at night (fire types), by dex4; set by main.ts from the roster. */
  glowDex = new Set<string>()
  private ncv = document.createElement('canvas') // the scene's normals, drawn alongside the colours
  private baseN: HTMLCanvasElement | null = null
  /** Drawn last, above everything: the catch ring and the thrown ball. */
  overlay?: (g: CanvasRenderingContext2D) => void

  /** The Friend Island floats in a pink sky (2026-11-30): clouds and stars instead of water. */
  readonly sky = islandName() === 'sky'
  constructor() {
    // the ground's tufts and flowers keep off every spot where something stands
    this.island = buildIsland([
      ...SLOTS.map((sl) => ({ x: sl.x, y: sl.y, r: 13 })),
      ...Object.values(HABITAT_SPOTS).map((h) => ({ x: h.x, y: h.y, r: Math.max(h.r * 1.4, 14) })),
      ...Object.entries(LANDMARK_SPOTS).filter(([id]) => DRAWN_LANDMARKS.has(id)).map(([, l]) => ({ x: l.x, y: l.y, r: 16 })),
      { x: CRATER_SPOT.x, y: CRATER_SPOT.y, r: 20 },
      { x: NEST.x, y: NEST.y, r: 12 },
    ])
    if (this.sky) return // the Friend Island: no tall grass, no water
    this.patchTufts = this.addTufts(this.island.grassPatch)
    this.tufts = this.patchTufts
    // open sea positions for water glints
    const fp = this.island.footprint
    for (let y = 2; y < H - 2; y++)
      for (let x = 2; x < W - 6; x++) {
        let near = false
        for (let k = -6; k <= 6 && !near; k += 3) for (let j = -6; j <= 9 && !near; j += 3) near = !!fp[(Math.min(H - 1, Math.max(0, y + k))) * W + Math.min(W - 1, Math.max(0, x + j))]
        if (!near && this.clearWater(x, y)) this.seaPts.push({ x, y })
      }
    for (let i = 0; i < 22; i++) this.spawnGlint(true)
  }

  /**
   * Tall grass: Flurmimon's tall grass on a jittered, staggered grid inside a wobbly oval. Tufts
   * near the rim are cut shorter and every top is a little ragged, so the patch rises from the
   * ground in a soft mound instead of standing as a box (Paul, 2026-11-18: flat box edges).
   */
  private addTufts(gp: { x: number; y: number; r: number }, seed = 0): Tuft[] {
    const made: Tuft[] = []
    const rx = gp.r + 2
    const ry = gp.r * 0.6 + 2
    let row = 0
    for (let y = gp.y - ry; y <= gp.y + ry; y += 4, row++) {
      for (let x = gp.x - rx + (row % 2) * 5; x <= gp.x + rx; x += 9) {
        const i = seed + made.length + Math.round(x * 7 + y * 13)
        const jx = Math.round((hash2(i, 5, 90) - 0.5) * 4)
        const jy = Math.round((hash2(i, 6, 90) - 0.5) * 2)
        const px = x + jx
        const py = y + jy
        const wob = (hash2(Math.round(px / 6), Math.round(py / 4), 91) - 0.5) * 0.3
        const d = ((px - gp.x) / rx) ** 2 + ((py - gp.y) / ry) ** 2
        if (d > 1 + wob) continue
        const rim = Math.max(0, (Math.sqrt(d) - 0.55) / 0.45) // 0 inside, 1 at the edge
        const cut = Math.round(2 + rim * 9 + hash2(i, 7, 90) * 3)
        // a tuft stands wholly on the lawn, never over the sand rim or the cliff (2026-12-07)
        const tx = Math.round(px)
        const ty = Math.round(py)
        const half = (this.tall.width >> 1) + 1
        const on = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && !!this.island.top[y * W + x] && this.island.edge[y * W + x] > 6
        if (!on(tx - half, ty) || !on(tx + half, ty) || !on(tx, ty + 2)) continue
        made.push({ x: tx, y: ty, phase: hash2(i, 3, 90) * 6.28, flip: hash2(i, 4, 90) < 0.5, cut })
      }
    }
    return made
  }

  /**
   * Is the water open here for a moving line: its whole drift and length, and a row either side, are
   * plain water in the painted base? Rocks, the lighthouse's rock, the rowboat and foam are not
   * water tones, so no line is drawn over them (Paul, 2026-11-18).
   */
  private waterMask: Uint8Array | null = null
  private clearWater(x: number, y: number) {
    if (!this.waterMask) {
      const d = this.island.base.getContext('2d')!.getImageData(0, 0, W, H).data
      const tones = new Set([PAL.abyss, PAL.dusk, PAL.deep, PAL.sea, PAL.seaRipple, PAL.shallow, PAL.shallow2].map((c) => (c[0] << 16) | (c[1] << 8) | c[2]))
      this.waterMask = new Uint8Array(W * H)
      for (let i = 0; i < W * H; i++) this.waterMask[i] = tones.has((d[i * 4] << 16) | (d[i * 4 + 1] << 8) | d[i * 4 + 2]) ? 1 : 0
    }
    // a line drifts right by up to 8 px while it shows (1.2 px a second, at most 6.5 s) and is up to 4 long
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 13; k++) {
        const X = x + k
        const Y = y + j
        if (X < 0 || Y < 0 || X >= W || Y >= H || !this.waterMask[Y * W + X]) return false
      }
    return true
  }
  private spawnGlint(randomAge = false) {
    const p = this.seaPts[Math.floor(this.rand() * this.seaPts.length)]
    const life = 3.5 + this.rand() * 3
    this.glints.push({ x: p.x, y: p.y, len: 2 + Math.floor(this.rand() * 3), t: randomAge ? this.rand() * life : 0, life })
  }

  add(sp: Species, x: number, y: number) {
    const c = new Creature(sp, x, y, this.island, this.rand)
    this.creatures.push(c)
    return c
  }

  /** Place decorations by slot; also keeps their footprints clear of wandering Pokémon. */
  setDecor(slots: Record<string, string | null>, pos: Record<string, { x: number; y: number }> = {}) {
    this.slotDecor = []
    // any spots, not just Home's a to i: the Friend Island's are f1 to f20 (2026-11-30)
    for (const [slot, id] of Object.entries(slots)) {
      const art = id ? decorArt(id) : undefined
      if (!art) continue
      // a decoration stands where you put it (arrange mode, 2026-11-18), else on its spot's default
      const p = pos[slot] ?? SLOTS.find((s) => s.id === slot)
      if (!p) continue
      this.slotDecor.push({ x: p.x, y: p.y, art, slot, id: id! })
    }
    this.mergeDecor()
  }
  // ---------- the sea's visitors and flotsam (2026-11-18) ----------
  /** Bubbles over a water Pokémon waiting under the surface, and things floating; set by main.ts. */
  seaBubbles: { id: string; x: number; y: number }[] = []
  seaFloats: { id: string; kind: string; x: number; y: number }[] = []
  private nearWater: { x: number; y: number }[] | null = null
  /**
   * A spot in the island's own light water for something with this id: the same every time, a
   * few pixels off the shore, clear of the pier, the boat, the lighthouse's rock and the corners
   * the HUD covers.
   */
  seaSpot(id: string, taken: { x: number; y: number }[] = []) {
    if (!this.nearWater) {
      const { footprint: fp, dock, boat } = this.island
      const dist = (x: number, y: number) => {
        for (let r = 1; r <= 18; r++)
          for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]])
            if (fp[Math.min(H - 1, Math.max(0, y + dy)) * W + Math.min(W - 1, Math.max(0, x + dx))]) return r
        return 99
      }
      this.nearWater = []
      for (let y = 8; y < H - 10; y += 3)
        for (let x = 12; x < W - 12; x += 3) {
          if (fp[y * W + x]) continue
          const d = dist(x, y)
          if (d < 6 || d > 15) continue
          if (x > dock.x - 8 && x < dock.x + dock.w + 8 && y > dock.y0 - 4) continue
          if (Math.abs(x - boat.x) < 20 && Math.abs(y - boat.y) < 12) continue
          if (x > 196 && y > 95) continue // the lighthouse and its rock
          if ((x < 70 && y < 34) || (x > 160 && y < 40) || (x < 80 && y > 150)) continue // under the HUD
          // not just north of the land, where rocks and trees on the shore hang over the water
          let behind = false
          for (let k = 1; k <= 28 && !behind; k += 2) behind = !!fp[Math.min(H - 1, y + k) * W + x]
          if (behind) continue
          this.nearWater.push({ x, y })
        }
    }
    let h = 0
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
    const n = Math.max(1, this.nearWater.length)
    // the same spot every time, unless something else already floats there
    for (let k = 0; k < n; k++) {
      const p = this.nearWater[(h + k * 37) % n]
      if (p && taken.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 22)) return p
    }
    return this.nearWater[h % n] ?? { x: 30, y: 90 }
  }
  /** What is under the pointer in the water, if anything. */
  /** A bottle on the beach while Mail has something unread (Paul, 2026-11-30); set by main.ts. */
  mailBottle: { x: number; y: number } | null = null
  mailAt(x: number, y: number) {
    const b = this.mailBottle
    return !!b && Math.abs(b.x - x) < 8 && y > b.y - 7 && y < b.y + 4
  }
  /** Green glass lying on the sand, a rolled letter and a cork inside, and a slow glint. */
  private drawMailBottle(g: CanvasRenderingContext2D) {
    const b = this.mailBottle
    if (!b) return
    const x = Math.round(b.x) - 5
    const y = Math.round(b.y) - 3
    g.globalAlpha = 0.28
    g.fillStyle = '#6a5430'
    g.fillRect(x + 1, y + 4, 9, 1)
    g.globalAlpha = 1
    g.fillStyle = '#3e6e64' // the glass's darkest tone, as its outline
    g.fillRect(x, y, 7, 4)
    g.fillRect(x + 7, y + 1, 2, 2)
    g.fillStyle = '#8fcfb8'
    g.fillRect(x + 1, y + 1, 5, 2)
    g.fillStyle = '#d8f4e8'
    g.fillRect(x + 1, y + 1, 1, 1)
    g.fillStyle = '#f4ecd8' // the letter
    g.fillRect(x + 2, y + 1, 3, 2)
    g.fillStyle = '#d84848'
    g.fillRect(x + 3, y + 2, 1, 1)
    g.fillStyle = '#6fb8a0'
    g.fillRect(x + 7, y + 1, 1, 2)
    g.fillStyle = '#a87838' // the cork
    g.fillRect(x + 8, y + 1, 1, 2)
    g.fillStyle = '#6a4426'
    g.fillRect(x + 9, y + 1, 1, 2)
    // a glint now and then, rising and settling slowly
    const k = (this.time % 4) / 4
    if (k < 0.3) {
      const a = Math.sin((k / 0.3) * Math.PI)
      g.globalAlpha = a
      g.fillStyle = '#ffffff'
      g.fillRect(x + 2, y - 2, 1, 3)
      g.fillRect(x + 1, y - 1, 3, 1)
      g.globalAlpha = 1
    }
  }
  seaAt(x: number, y: number) {
    const b = this.seaBubbles.find((b) => Math.abs(b.x - x) < 8 && Math.abs(b.y - y) < 7)
    if (b) return { kind: 'bubble' as const, id: b.id }
    const f = this.seaFloats.find((f) => Math.abs(f.x - x) < 6 && Math.abs(f.y - y) < 6)
    if (f) return { kind: 'float' as const, id: f.id }
    return null
  }
  private drawSea(g: CanvasRenderingContext2D) {
    const t = this.time
    const px = (x: number, y: number, c: string, a = 1) => {
      g.globalAlpha = a
      g.fillStyle = c
      g.fillRect(Math.round(x), Math.round(y), 1, 1)
    }
    for (const b of this.seaBubbles) {
      let ph = 0
      for (const c of b.id) ph += c.charCodeAt(0)
      // a slow ring spreading where something moves under the surface
      const k = ((t * 0.35 + ph * 0.13) % 1)
      g.globalAlpha = 0.5 * (1 - k)
      g.strokeStyle = '#e6f6fb'
      g.lineWidth = 1
      g.beginPath()
      g.ellipse(b.x + 0.5, b.y + 0.5, 3 + k * 9, 1.5 + k * 4, 0, 0, Math.PI * 2)
      g.stroke()
      // a darker patch where it moves under the surface
      g.globalAlpha = 0.25
      g.fillStyle = '#1d4a7c'
      g.beginPath()
      g.ellipse(b.x + Math.sin(t * 0.7 + ph) * 1.5, b.y + 2, 5, 2, 0, 0, Math.PI * 2)
      g.fill()
      // four bubbles rising and popping, each on its own clock
      for (let i = 0; i < 4; i++) {
        const q = ((t * 0.9 + i * 0.37 + ph * 0.07) % 1)
        const bx = b.x - 4 + i * 3 + Math.sin(t * 2 + i) * 0.6
        const by = b.y - q * 5
        if (q < 0.85) {
          px(bx, by, '#ffffff', 0.9)
          if (i === 1) px(bx + 1, by, '#cfeaf5', 0.8), px(bx, by - 1, '#cfeaf5', 0.8)
        } else px(bx - 1, by, '#ffffff', 0.5), px(bx + 1, by, '#ffffff', 0.5)
      }
    }
    for (const f of this.seaFloats) {
      let ph = 0
      for (const c of f.id) ph += c.charCodeAt(0)
      const bob = Math.round(Math.sin(t * 1.4 + ph) * 0.8)
      const x = f.x
      const y = f.y + bob
      // a little ripple under it
      g.globalAlpha = 0.55
      g.fillStyle = '#e6f6fb'
      g.fillRect(x - 4, f.y + 3, 2, 1)
      g.fillRect(x + 3, f.y + 3, 2, 1)
      g.globalAlpha = 1
      if (f.kind === 'poke-ball') {
        // a small crate, rope-tied
        g.fillStyle = '#5e3a20'
        g.fillRect(x - 3, y - 3, 7, 6)
        g.fillStyle = '#b88a52'
        g.fillRect(x - 2, y - 2, 5, 4)
        g.fillStyle = '#e8d8a8'
        g.fillRect(x, y - 2, 1, 4)
      } else {
        // a bottle on its side: green glass, a light glint, a cork
        g.fillStyle = '#2f6a50'
        g.fillRect(x - 4, y - 1, 7, 3)
        g.fillStyle = '#5cb08a'
        g.fillRect(x - 3, y - 1, 5, 2)
        g.fillStyle = '#c8f0dc'
        g.fillRect(x - 2, y - 1, 2, 1)
        g.fillStyle = '#b88a52'
        g.fillRect(x + 3, y, 2, 1)
        // a rolled note inside, for a star piece
        if (f.kind === 'star-piece') px(x - 1, y, '#f8d060')
      }
    }
    g.globalAlpha = 1
  }

  /** Which bubble, if any, a creature shows (set by main.ts); wild Pokémon get "!" at a break by default. */
  statusOf?: (c: Creature) => BubbleKind | null
  /** Bubbles over fixed things, such as a landmark ready to rebuild: the bubble's bottom-centre point. */
  markers: { x: number; y: number; kind: BubbleKind }[] = []

  /** Arrange mode: the island without Pokémon, with a marker drawn by arrange.ts. */
  arranging = false
  arrangeOverlay?: (g: CanvasRenderingContext2D) => void
  /** Placed decorations (for arrange mode's hit tests). */
  get placedDecor() {
    return this.slotDecor
  }
  /** Home Island's landmarks, ruined or restored (L1); drawn, lit and blocked like decorations. */
  setLandmarks(list: { x: number; y: number; art: DecorArt }[]) {
    this.landmarks = list
    this.mergeDecor()
  }
  private slotDecor: { x: number; y: number; art: DecorArt; slot?: string; id?: string }[] = []
  private landmarks: { x: number; y: number; art: DecorArt }[] = []
  /** The landmarks standing on this island (arrange keeps decorations off them). */
  get landmarkList() {
    return this.landmarks
  }
  private mergeDecor() {
    this.groundDirty = true
    this.decor = [...this.slotDecor, ...this.landmarks]
    this.decorBlockers = this.decor.filter((d) => d.art.r).map((d) => ({ x: d.x, y: d.y, r: d.art.r }))
    this.rebuildBlockers()
  }
  /**
   * The boxes the ground's flowers and tufts keep out of: the picture of everything that stands on
   * the lawn, where it actually stands (decorations where you put them, built habitats, the tall
   * grass's tufts, the doorway). Painted again whenever one of them moves or is built.
   */
  private groundDirty = true
  private groundKey = ''
  private groundGate: { x: number; y: number } | null = null
  private standing(): Clear[] {
    const box = (x: number, y: number, img: { width: number; height: number }, ax: number, ay: number): Clear => ({ x0: x - ax, y0: y - ay, x1: x - ax + img.width, y1: y - ay + img.height })
    const out: Clear[] = []
    for (const d of this.decor) {
      out.push(box(d.x, d.y, d.art.img, d.art.ax, d.art.ay))
      const r = d.art.reach
      if (r) out.push({ x0: d.x + r.x0, y0: d.y + r.y0, x1: d.x + r.x1, y1: d.y + r.y1 })
    }
    for (const h of this.habitats) if (h.art && h.id !== this.hiddenHabitat) out.push(box(h.x, h.y, h.art.img, h.art.ax, h.art.ay))
    const tw = this.tall.width
    const th = this.tall.height
    for (const tf of this.tufts) out.push({ x0: tf.x - (tw >> 1) - 2, y0: tf.y - th + 1 + tf.cut, x1: tf.x - (tw >> 1) + tw + 2, y1: tf.y + 2 })
    if (this.gate) out.push(box(this.gate.x, this.gate.y, this.gateArt.img, this.gateArt.ax, this.gateArt.ay))
    out.push({ x: NEST.x, y: NEST.y, r: 12 })
    return out
  }
  private refreshGround() {
    this.groundDirty = false
    this.groundGate = this.gate
    const clear = this.standing()
    const key = JSON.stringify(clear)
    if (key === this.groundKey) return
    this.groundKey = key
    const fresh = buildIsland(clear)
    this.island.base = fresh.base
    this.island.floatBase = fresh.floatBase
  }
  /**
   * Built habitats: the pond and rocks are art, the tall grass is more tufts. Each stands where it
   * was moved to (Paul, 2026-12-07: "could we have habitats be moveable?"), kept with the island's
   * decoration spots as `hab:<id>`, else on its fixed spot.
   */
  setHabitats(ids: Habitat[], pos: Record<string, { x: number; y: number }> = {}) {
    // the nest stands where it was moved to on this island, like the habitats
    NEST.x = pos.nest?.x ?? NEST_SPOT.x
    NEST.y = pos.nest?.y ?? NEST_SPOT.y
    this.habitats = ids.map((id) => {
      const spot = habitatSpot(id, pos)
      return { id, x: spot.x, y: spot.y, art: habitatArt(id) }
    })
    const grass = this.habitats.find((h) => h.id === 'grass')
    this.habTufts = grass ? this.addTufts({ x: grass.x, y: grass.y, r: HABITAT_SPOTS.grass.r }, 500) : []
    this.refreshTufts()
    this.groundDirty = true
    this.rebuildBlockers()
  }
  /** Tall grass gives way to anything built over it (the cave's mound sat in it, 2026-12-07). */
  private refreshTufts() {
    const shown = this.habitats.filter((h) => h.art && h.id !== this.hiddenHabitat)
    const boxes = shown.map((h) => ({ x0: h.x - h.art!.ax - 1, y0: h.y - h.art!.ay, x1: h.x - h.art!.ax + h.art!.img.width + 1, y1: h.y + 3 }))
    const tw = this.tall.width
    const hab = this.hiddenHabitat === 'grass' ? [] : this.habTufts
    this.tufts = [...this.patchTufts, ...hab].filter((tf) => !boxes.some((b) => tf.x - (tw >> 1) < b.x1 && tf.x + (tw >> 1) > b.x0 && tf.y + 1 > b.y0 && tf.y - this.tall.height + tf.cut < b.y1))
  }
  /** Hide one habitat while arrange mode drags it, or show it again. */
  hideHabitat(id: Habitat | null) {
    this.hiddenHabitat = id
    this.refreshTufts()
  }
  /** Where a built habitat stands now. */
  habitatAt(id: Habitat) {
    return this.habitats.find((h) => h.id === id) ?? null
  }
  hasHabitat(id: Habitat) {
    return this.habitats.some((h) => h.id === id)
  }
  setBait(food: string | null) {
    this.bait = food ? { img: baitArt(food), x: 112, y: 106 } : null
  }
  private rebuildBlockers() {
    const b = this.island.blockers
    b.length = 0
    b.push(...this.decorBlockers)
    for (const h of this.habitats) {
      const r = HABITAT_SPOTS[h.id].r
      if (h.id === 'pond') {
        // an oval: a row of circles across it
        for (const dx of [-8, 0, 8]) b.push({ x: h.x + dx, y: h.y, r: 5 })
      } else b.push({ x: h.x, y: h.y, r: r - 2 })
    }
  }

  remove(c: Creature) {
    this.creatures = this.creatures.filter((x) => x !== c)
  }

  byMon(id: string) {
    return this.creatures.find((c) => c.monId === id && c.state !== 'gone' && c.state !== 'leave')
  }

  /** A free walkable spot, away from everyone else. */
  freeSpot(near?: { x: number; y: number }) {
    for (let i = 0; i < 200; i++) {
      const x = near ? near.x + (this.rand() - 0.5) * 70 : 60 + this.rand() * 130
      const y = near ? near.y + (this.rand() - 0.5) * 40 : 62 + this.rand() * 60
      if (!this.island.walkable(x, y)) continue
      if (this.creatures.some((c) => Math.hypot(c.x - x, c.y - y) < 20)) continue
      return { x, y }
    }
    return { x: 120, y: 92 }
  }

  /** Where the dock meets the island: the way on and off. */
  get dockTop() {
    const d = this.island.dock
    return { x: d.x + d.w / 2, y: d.y0 + 1 }
  }

  /**
   * Pokémon never stand on top of each other: any two closer than about one
   * body apart drift apart, gently (depth counts more than width, since the
   * view is three-quarter top-down). Pinned ones hold still and others step
   * around them.
   */
  private separate(dt: number) {
    const cs = this.creatures.filter((c) => c.state !== 'gone' && !c.hidden)
    // how far apart two must stand grows with their size (Paul, 2026-11-12: Venusaur and
    // Charizard overlapped at the old fixed 12 px)
    const body = (c: Creature) => [6, 8, 12][c.sp.meta.shadowSize] ?? 8
    for (let i = 0; i < cs.length; i++)
      for (let j = i + 1; j < cs.length; j++) {
        const a = cs[i]
        const b = cs[j]
        const MIN = body(a) + body(b)
        let dx = b.x - a.x
        let dy = (b.y - a.y) * 1.7
        let d = Math.hypot(dx, dy)
        if (d >= MIN) continue
        if (d < 0.01) {
          dx = this.rand() - 0.5
          dy = this.rand() - 0.5
          d = Math.hypot(dx, dy)
        }
        const push = ((MIN - d) / MIN) * 22 * dt
        const nx = dx / d
        const ny = dy / d / 1.7
        const shove = (c: Creature, sx: number, sy: number) => {
          if (c.pinned) return
          const x = c.x + sx
          const y = c.y + sy
          // stay on land (or wherever it already is, like the pier)
          if (this.island.walkable(x, y) || !this.island.walkable(c.x, c.y)) {
            c.x = x
            c.y = y
          }
        }
        const both = !a.pinned && !b.pinned
        shove(a, -nx * push * (both ? 1 : 2), -ny * push * (both ? 1 : 2))
        shove(b, nx * push * (both ? 1 : 2), ny * push * (both ? 1 : 2))
      }
  }
  /** Pet a Pokémon: it hops and a heart floats up. */
  petAt(c: Creature) {
    if (c.pet()) this.hearts.push({ x: c.x, y: c.y - Math.min(c.sp.anims.Idle.ay, 26) - 2, t: 0 })
  }

  rustleGrass(seconds: number) {
    this.rustle = Math.max(this.rustle, seconds)
  }

  update(dt: number) {
    this.time += dt
    this.intro?.update(dt)
    // weather rolls in and out slowly (about 4 s), never switches
    if (this.weather !== this.shown) {
      this.wk = Math.max(0, this.wk - dt / 4)
      if (this.wk === 0) this.shown = this.weather
    } else this.wk = Math.min(1, this.wk + dt / 4)
    if (this.shown === 'snow' && this.wk > 0) {
      while (this.drops.length < 90 * this.wk) this.drops.push({ x: this.rand() * W, y: -this.rand() * H, vy: 10 + this.rand() * 10, life: this.rand() * 6 })
    }
    if (this.shown === 'rain' && this.wk > 0) {
      while (this.drops.length < 130 * this.wk) this.drops.push({ x: this.rand() * (W + 40), y: -this.rand() * H, vy: 70 + this.rand() * 30, life: 0 })
    }
    for (const d of this.drops) {
      d.y += d.vy * dt
      // rain slants; snow sways
      d.x += this.shown === 'snow' ? Math.sin(this.time * 0.9 + d.life) * 4 * dt : -d.vy * 0.25 * dt
    }
    // when the rain eases off, the drops already falling finish their fall
    this.drops = this.drops.filter((d) => d.y < H + 4)
    this.rustle = Math.max(0, this.rustle - dt)
    for (const c of this.creatures) c.update(dt, this.creatures)
    this.creatures = this.creatures.filter((c) => c.state !== 'gone')
    this.separate(dt)
    for (const h of this.hearts) h.t += dt
    this.hearts = this.hearts.filter((h) => h.t < 1.4)
    for (const gl of this.glints) gl.t += dt
    const before = this.glints.length
    this.glints = this.glints.filter((gl) => gl.t < gl.life)
    for (let i = this.glints.length; i < before; i++) this.spawnGlint()
  }

  render(g: CanvasRenderingContext2D, dt: number) {
    // arrange mode shows the island alone: no Pokémon in the way of moving things
    if (!this.arranging) return this.renderWorld(g, dt)
    const keep = this.creatures
    this.creatures = []
    try {
      this.renderWorld(g, dt)
    } finally {
      this.creatures = keep
    }
    this.arrangeOverlay?.(g)
  }
  private renderWorld(g: CanvasRenderingContext2D, dt: number) {
    if ((this.groundDirty || this.gate !== this.groundGate) && !this.arranging) this.refreshGround()
    const night = nightness(this.hour)
    g.imageSmoothingEnabled = false
    g.globalCompositeOperation = 'source-over'
    if (this.float) {
      g.clearRect(0, 0, W, H)
      g.drawImage(this.island.floatBase, 0, 0)
      this.drawWater(g, night, true)
    } else if (this.sky) {
      g.drawImage(this.island.base, 0, 0)
      this.drawSkyLife(g, night)
    } else {
      g.drawImage(this.island.base, 0, 0)
      this.drawWater(g, night)
    }

    if (!this.float && !this.sky) {
      this.drawSea(g)
      this.drawMailBottle(g)
    }

    // y-sorted world: props, tufts, Pokémon
    type Item = { y: number; draw: () => void; norm?: (n: CanvasRenderingContext2D) => void }
    const items: Item[] = []
    const { tree, bush, lantern } = this.island
    const prop = (img: HTMLCanvasElement, x: number, y: number) => (n: CanvasRenderingContext2D) => n.drawImage(normalMapFor(img), x, y)
    items.push({ y: tree.y, draw: () => g.drawImage(this.tree.img, tree.x - this.tree.ax, tree.y - this.tree.ay), norm: prop(this.tree.img, tree.x - this.tree.ax, tree.y - this.tree.ay) })
    if (!this.sky) {
      items.push({ y: bush.y, draw: () => g.drawImage(this.bush.img, bush.x - this.bush.ax, bush.y - this.bush.ay), norm: prop(this.bush.img, bush.x - this.bush.ax, bush.y - this.bush.ay) })
      items.push({ y: lantern.y, draw: () => g.drawImage(this.lantern.img, lantern.x - this.lantern.ax, lantern.y - this.lantern.ay), norm: prop(this.lantern.img, lantern.x - this.lantern.ax, lantern.y - this.lantern.ay) })
    }
    for (const tf of this.tufts) items.push({ y: tf.y, draw: () => this.drawTuft(g, tf) })
    for (const d of this.decor) {
      // flat ground pieces (no footprint) sit under everything
      items.push({
        y: d.art.r ? d.y : -1,
        norm: d.art.r ? prop(d.art.img, d.x - d.art.ax, d.y - d.art.ay) : undefined,
        draw: () => {
          g.drawImage(d.art.img, d.x - d.art.ax, d.y - d.art.ay)
          // moving parts that are not light (windmill sails) take the day/night grade
          if (!d.art.glow) d.art.live?.(g, d.x, d.y, this.time, nightness(this.hour))
        },
      })
    }
    for (const h of this.habitats) {
      const art = h.art
      if (!art || h.id === this.hiddenHabitat) continue
      items.push({
        y: art.flat ? -2 : h.y,
        norm: art.flat ? undefined : prop(art.img, h.x - art.ax, h.y - art.ay),
        draw: () => {
          g.drawImage(art.img, h.x - art.ax, h.y - art.ay)
          art.live?.(g, h.x, h.y, this.time)
        },
      })
    }
    // arrange mode shows the nest even when empty, so it can be moved
    if ((this.nest.show || this.arranging) && !this.nestHidden && !this.sky) items.push({ y: NEST.y, draw: () => this.drawNest(g) })
    if (this.gate) {
      const gt = this.gate
      const a = this.gateArt
      items.push({ y: -2, draw: () => g.drawImage(a.img, gt.x - a.ax, gt.y - a.ay) })
    }
    if (this.bait) {
      const bt = this.bait
      items.push({ y: -1, draw: () => g.drawImage(bt.img, bt.x - 4, bt.y - 4) })
    }
    for (const f of this.finds) {
      const img = FIND_IMG[f.kind]
      items.push({ y: f.y, draw: () => g.drawImage(img, Math.round(f.x - img.width / 2), Math.round(f.y - img.height)) })
    }
    for (const c of this.creatures)
      items.push({
        y: c.y,
        draw: () => c.draw(g),
        norm: (n) => {
          if (c.state === 'gone' || c.hidden) return
          const { a, t, loop } = c.currentAnim()
          const dir = c.state === 'sleep' || c.state === 'lay' ? (a.rows === 1 ? 0 : c.dir) : c.dir
          drawFrame(n, { ...a, img: normalMapFor(a.img) as unknown as HTMLImageElement }, frameAt(a, t, loop), dir, c.x, c.y)
        },
      })
    items.sort((a, b) => a.y - b.y)
    for (const it of items) it.draw()

    // after dark: real lights instead of a flat tint (lighting.ts)
    const lit = night > 0.04
    if (lit) {
      const n = this.normals()
      for (const it of items) it.norm?.(n)
    }

    // light: multiply the whole scene by the hour's colour
    if (this.float) {
      // multiply would paint the transparent desktop too, so keep a copy of the
      // scene's alpha and cut the tint back to it
      this.mask.width = W
      this.mask.height = H
      const mg = this.mask.getContext('2d')!
      mg.clearRect(0, 0, W, H)
      mg.drawImage(g.canvas, 0, 0)
    }
    if (lit) {
      const [r0, g0, b0] = lightAt(this.hour).match(/\d+/g)!.map(Number)
      // the night ambient, deepened so lights can read against it
      const deep = 1 - 0.25 * night
      applyLighting(g, this.ncv.getContext('2d', { willReadFrequently: true })!, [(r0 / 255) * deep, (g0 / 255) * deep, (b0 / 255) * deep], this.lights(night))
    } else {
      g.globalCompositeOperation = 'multiply'
      g.fillStyle = lightAt(this.hour)
      g.fillRect(0, 0, W, H)
    }
    g.globalCompositeOperation = 'source-over'
    this.drawWeather(g)
    if (this.float && !lit) {
      g.globalCompositeOperation = 'destination-in'
      g.drawImage(this.mask, 0, 0)
    }
    g.globalCompositeOperation = 'source-over'

    // the lantern at dusk and night: feathered warm light that breathes slowly
    if (night > 0.02 && !this.sky) {
      const fx = lantern.x - this.lantern.ax + this.lantern.flame.x
      const fy = lantern.y - this.lantern.ay + this.lantern.flame.y
      const breath = 0.85 + 0.15 * Math.sin((this.time * Math.PI * 2) / 9)
      g.globalCompositeOperation = 'lighter'
      const r = 30
      const grad = g.createRadialGradient(fx, fy, 0, fx, fy, r)
      grad.addColorStop(0, `rgba(255, 190, 110, ${0.14 * night * breath})`)
      grad.addColorStop(0.35, `rgba(255, 160, 80, ${0.05 * night * breath})`)
      grad.addColorStop(1, 'rgba(255, 140, 60, 0)')
      g.fillStyle = grad
      g.fillRect(fx - r, fy - r, r * 2, r * 2)
      g.globalCompositeOperation = 'source-over'
      g.globalAlpha = night
      g.fillStyle = '#fff1c4'
      g.fillRect(fx - 1, fy - 1, 3, 4)
      g.fillStyle = '#ffffff'
      g.fillRect(fx, fy, 1, 1)
      g.globalAlpha = 1
    }

    // evolution: a soft halo that rises and settles with the sprite's glow
    for (const c of this.creatures) {
      if (c.white <= 0) continue
      const cx = c.x
      const cy = c.y - 10
      const r = 26
      g.globalCompositeOperation = 'lighter'
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r)
      grad.addColorStop(0, `rgba(255, 246, 220, ${0.42 * c.white})`)
      grad.addColorStop(0.45, `rgba(255, 236, 200, ${0.16 * c.white})`)
      grad.addColorStop(1, 'rgba(255, 230, 190, 0)')
      g.fillStyle = grad
      g.fillRect(cx - r, cy - r, r * 2, r * 2)
      g.globalCompositeOperation = 'source-over'
    }
    // a festival night (L12): a ring of paper lanterns around the island, each breathing slowly
    if (this.festival && night > 0.05) {
      const cols = ['255, 170, 90', '255, 120, 140', '255, 220, 120', '170, 210, 255']
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2
        const lx = Math.round(120 + Math.cos(a) * 86)
        const ly = Math.round(92 + Math.sin(a) * 44)
        const breath = 0.8 + 0.2 * Math.sin(this.time * 0.9 + i * 1.7)
        g.globalCompositeOperation = 'lighter'
        const grad = g.createRadialGradient(lx, ly, 0, lx, ly, 10)
        grad.addColorStop(0, `rgba(${cols[i % 4]}, ${0.35 * night * breath})`)
        grad.addColorStop(1, `rgba(${cols[i % 4]}, 0)`)
        g.fillStyle = grad
        g.fillRect(lx - 10, ly - 10, 20, 20)
        g.globalCompositeOperation = 'source-over'
        g.fillStyle = `rgba(${cols[i % 4]}, ${Math.min(1, night * 1.5)})`
        g.fillRect(lx - 1, ly - 2, 2, 3)
      }
    }
    // decorations that glow or move: feathered light first, then their live pixels
    for (const d of this.decor) {
      const gl = d.art.glow
      if (gl && night > 0.02) {
        const cx = d.x + gl.x
        const cy = d.y + gl.y
        const r = gl.r * (d.id ? this.lampReach(d.id) : 1)
        const breath = 0.88 + 0.12 * Math.sin((this.time * Math.PI * 2) / 9 + d.x)
        g.globalCompositeOperation = 'lighter'
        const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r)
        grad.addColorStop(0, `rgba(${gl.rgb}, ${0.06 * night * breath})`)
        grad.addColorStop(0.5, `rgba(${gl.rgb}, ${0.035 * night * breath})`)
        grad.addColorStop(1, `rgba(${gl.rgb}, 0)`)
        g.fillStyle = grad
        g.fillRect(cx - r, cy - r, r * 2, r * 2)
        g.globalCompositeOperation = 'source-over'
      }
      if (gl) d.art.live?.(g, d.x, d.y, this.time, night)
    }
    for (const c of this.creatures) c.drawZs(g)
    // a request: a small speech bubble over the head, bobbing gently, with what it wants inside
    for (const c of this.creatures) {
      const kind = c.monId ? this.askFor.get(c.monId) : undefined
      if (!kind || c.hidden || c.state === 'leave') continue
      const x = Math.round(c.x - 5)
      const y = Math.round(c.y - headHeight(c.sp.anims.Idle) - 12 + Math.sin(this.time * 2.2 + c.x) * 1)
      drawAskBubble(g, x, y, kind)
    }
    // hearts from petting: a 5×4 pixel heart that rises and fades
    for (const h of this.hearts) {
      const k = h.t / 1.4
      const x = Math.round(h.x - 2 + Math.sin(h.t * 5) * 1)
      const y = Math.round(h.y - k * 12)
      g.globalAlpha = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.6) / 0.4)
      g.fillStyle = '#e84a6a'
      g.fillRect(x, y, 2, 1)
      g.fillRect(x + 3, y, 2, 1)
      g.fillRect(x, y + 1, 5, 1)
      g.fillRect(x + 1, y + 2, 3, 1)
      g.fillRect(x + 2, y + 3, 1, 1)
      g.fillStyle = '#ffc0cc'
      g.fillRect(x, y, 1, 1)
      g.globalAlpha = 1
    }

    // finds twinkle now and then: one soft pixel that fades in and out
    for (const f of this.finds) {
      const k = ((this.time + hash2(Math.round(f.x), Math.round(f.y), 3) * 5) % 5) / 5
      if (k > 0.14) continue
      g.globalAlpha = Math.sin((k / 0.14) * Math.PI)
      g.fillStyle = '#ffffff'
      g.fillRect(Math.round(f.x) + 1, Math.round(f.y) - 6, 1, 1)
      g.fillRect(Math.round(f.x), Math.round(f.y) - 7, 3, 1)
      g.fillRect(Math.round(f.x) + 1, Math.round(f.y) - 8, 1, 3)
      g.globalAlpha = 1
    }
    // status bubbles over anything waiting on you (2026-11-18): a red "!" over a Pokémon to catch,
    // a green check over one back from a trip with finds to collect, a gold arrow over a landmark
    // ready to rebuild
    for (const c of this.creatures) {
      if (c.hidden || c.state === 'leave' || c.state === 'gone') continue
      const kind = this.statusOf?.(c) ?? (this.markWild && c.wildId ? 'catch' : null)
      if (!kind) continue
      const bob = Math.round(Math.sin(this.time * 2.2 + c.x) * 0.8)
      drawBubble(g, Math.round(c.x) - 3, Math.round(c.y - Math.min(c.sp.anims.Idle.ay, 28)) - 7 + bob, kind)
    }
    for (const m of this.markers) drawBubble(g, m.x - 3, m.y - 8 + Math.round(Math.sin(this.time * 2.2 + m.x) * 0.8), m.kind)
    this.overlay?.(g)
    // the opening clouds cover everything, dimmed by the hour's light
  }

  /** The normals buffer for this frame, starting from the island's own (flat top, cliff faces turned south). */
  private normals() {
    if (this.ncv.width !== W) {
      this.ncv.width = W
      this.ncv.height = H
    }
    const n = this.ncv.getContext('2d', { willReadFrequently: true })!
    if (!this.baseN) {
      const b = document.createElement('canvas')
      b.width = W
      b.height = H
      const bg = b.getContext('2d')!
      bg.fillStyle = FLAT
      bg.fillRect(0, 0, W, H)
      // the cliff face below the grass leans toward the viewer (south)
      const top = this.island.top
      const fp = this.island.footprint
      bg.fillStyle = 'rgb(128,200,200)'
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (fp[y * W + x] && !top[y * W + x]) bg.fillRect(x, y, 1, 1)
      this.baseN = b
    }
    n.globalCompositeOperation = 'source-over'
    n.drawImage(this.baseN, 0, 0)
    return n
  }
  /** Every light on the island right now: lanterns, the campfire, fire-type Pokémon. */
  private lights(night: number): Light[] {
    const out: Light[] = []
    const t = this.time
    const k = Math.min(1, night * 1.4)
    const warm: [number, number, number] = [1, 0.66, 0.36]
    const L = this.island.lantern
    // at dusk the stone lantern catches: a couple of soft flickers, then steady (L11)
    const on = night > 0.15
    if (on && !this.lanternOn) this.lanternLitAt = t
    this.lanternOn = on
    const since = t - this.lanternLitAt
    const catching = since < 1.6 ? [0.25, 0.8, 0.4, 1][Math.floor(since / 0.4)] : 1
    if (!this.sky) out.push({ x: L.x - this.lantern.ax + this.lantern.flame.x, y: L.y - this.lantern.ay + this.lantern.flame.y + 4, z: 14, r: 46, color: warm, power: 1.7 * k * catching * (0.94 + 0.06 * Math.sin((t * Math.PI * 2) / 9)) })
    for (const d of this.decor) {
      const gl = d.art.glow
      if (!gl) continue
      const fire = gl.r >= 28
      const flick = fire ? 0.88 + 0.08 * Math.sin(t * 2.3 + d.x) + 0.04 * Math.sin(t * 5.1) : 0.95 + 0.05 * Math.sin((t * Math.PI * 2) / 9)
      const reach = d.id ? this.lampReach(d.id) : 1
      // softer at the source and spread further (Paul, 2026-12-01: "way too intense at the source")
      out.push({ x: d.x + gl.x, y: d.y + gl.y + 3, z: fire ? 10 : 14, r: (fire ? 62 : 44) * reach, color: fire ? [1, 0.56, 0.26] : warm, power: (fire ? 1.3 : 0.9) * k * flick, curve: 1.35 })
    }
    for (const c of this.creatures) {
      if (c.state === 'gone' || c.hidden || !this.glowDex.has(c.sp.dex)) continue
      out.push({ x: c.x, y: c.y - 8, z: 12, r: 34, color: [1, 0.6, 0.3], power: 1.2 * k * (0.92 + 0.08 * Math.sin(t * 3 + c.x)) })
    }
    return out
  }

  /** Is a point on the nest (with its eggs), while it shows? For a tap that opens the eggs. */
  nestAt(x: number, y: number) {
    if (!this.nest.show || this.sky) return false
    return Math.abs(x - NEST.x) <= 8 && y >= NEST.y - 8 && y <= NEST.y + 3
  }
  /** A straw nest; eggs close to hatching rock gently. */
  private drawNest(g: CanvasRenderingContext2D) {
    const x = NEST.x
    const y = NEST.y
    const a = nestArt()
    g.drawImage(a.img, x - a.ax, y - a.ay)
    this.nest.eggs.slice(0, 3).forEach((p, i) => {
      const ex = x - 5 + i * 5
      const rock = p > 0.85 ? Math.round(Math.sin(this.time * 5 + i) * 1) : 0
      const ey = y - 5
      g.fillStyle = '#7c7468'
      g.fillRect(ex + rock, ey, 4, 5)
      g.fillStyle = '#fbf6e8'
      g.fillRect(ex + 1 + rock, ey, 2, 1)
      g.fillRect(ex + rock, ey + 1, 4, 3)
      g.fillRect(ex + 1 + rock, ey + 4, 2, 1)
      g.fillStyle = '#7cc46a'
      g.fillRect(ex + 1 + rock, ey + 2, 1, 1)
      g.fillRect(ex + 3 + rock, ey + 3, 1, 1)
    })
  }

  /** Rain, fog or a sunny spell, faded in by wk. Calm: no flashes, no lightning. */
  private drawWeather(g: CanvasRenderingContext2D) {
    const k = this.wk
    if (k <= 0 || this.shown === 'clear') return
    if (this.shown === 'rain') {
      g.globalCompositeOperation = 'multiply'
      g.fillStyle = `rgba(120, 140, 175, ${0.55 * k})`
      g.fillRect(0, 0, W, H)
      g.globalCompositeOperation = 'source-over'
      g.fillStyle = `rgba(220, 236, 255, ${0.7 * k})`
      for (const d of this.drops) {
        const x = Math.round(d.x)
        const y = Math.round(d.y)
        g.fillRect(x, y, 1, 1)
        g.fillRect(x + 1, y - 1, 1, 2)
        g.fillRect(x + 2, y - 3, 1, 2)
      }
      // small splashes where drops land
      g.fillStyle = `rgba(230, 242, 255, ${0.55 * k})`
      for (let i = 0; i < 14; i++) {
        const t = (this.time * 3 + i * 0.37) % 1
        const px = Math.floor(hash2(i, Math.floor(this.time * 3 + i * 0.37), 9) * W)
        const py = Math.floor(hash2(i, Math.floor(this.time * 3 + i * 0.37), 11) * H)
        const r = t < 0.5 ? 1 : 2
        g.fillRect(px - r, py, 1, 1)
        g.fillRect(px + r, py, 1, 1)
      }
    } else if (this.shown === 'snow') {
      g.globalCompositeOperation = 'multiply'
      g.fillStyle = `rgba(214, 226, 240, ${0.35 * k})`
      g.fillRect(0, 0, W, H)
      g.globalCompositeOperation = 'source-over'
      for (const d of this.drops) {
        g.fillStyle = `rgba(255, 255, 255, ${0.85 * k})`
        const big = d.life > 4
        g.fillRect(Math.round(d.x), Math.round(d.y), big ? 2 : 1, big ? 2 : 1)
      }
    } else if (this.shown === 'fog') {
      // wide soft bands that drift sideways
      g.fillStyle = `rgba(226, 234, 242, ${0.38 * k})`
      g.fillRect(0, 0, W, H)
      for (let i = 0; i < 4; i++) {
        const y = 20 + i * 44 + Math.sin(this.time / 9 + i) * 6
        const x = ((this.time * (3 + i)) % (W + 160)) - 80
        const grad = g.createRadialGradient(x, y, 0, x, y, 90)
        grad.addColorStop(0, `rgba(240, 244, 248, ${0.75 * k})`)
        grad.addColorStop(1, 'rgba(240, 244, 248, 0)')
        g.fillStyle = grad
        g.fillRect(x - 90, y - 90, 180, 180)
        const x2 = x - (W + 160) / 2
        const grad2 = g.createRadialGradient(x2, y + 20, 0, x2, y + 20, 90)
        grad2.addColorStop(0, `rgba(240, 244, 248, ${0.65 * k})`)
        grad2.addColorStop(1, 'rgba(240, 244, 248, 0)')
        g.fillStyle = grad2
        g.fillRect(x2 - 90, y - 70, 180, 180)
      }
    } else if (this.shown === 'sun') {
      g.globalCompositeOperation = 'lighter'
      const grad = g.createRadialGradient(W * 0.85, -10, 0, W * 0.85, -10, 220)
      grad.addColorStop(0, `rgba(255, 224, 150, ${0.42 * k})`)
      grad.addColorStop(1, 'rgba(255, 224, 150, 0)')
      g.fillStyle = grad
      g.fillRect(0, 0, W, H)
      // slow diagonal shafts of light from the top right
      for (let i = 0; i < 3; i++) {
        const sway = Math.sin(this.time / 7 + i * 2) * 0.04
        g.fillStyle = `rgba(255, 236, 180, ${(0.07 + sway) * k})`
        g.beginPath()
        const x0 = W * (0.55 + i * 0.16)
        g.moveTo(x0, 0)
        g.lineTo(x0 + 18, 0)
        g.lineTo(x0 - 70, H)
        g.lineTo(x0 - 100, H)
        g.closePath()
        g.fill()
      }
      g.globalCompositeOperation = 'source-over'
    }
  }

  /**
   * The Friend Island's sky: small clouds drifting slowly past below and around the island, fading
   * well before the window's edge, and a few stars that come out at night and twinkle slowly.
   */
  private skyClouds = Array.from({ length: 7 }, (_, i) => ({ x: hash2(i, 1, 70) * W, y: [140, 158, 168, 30, 18, 116, 150][i], k: 0.45 + hash2(i, 2, 70) * 0.35, v: 1.2 + hash2(i, 3, 70) * 1.4 }))
  private drawSkyLife(g: CanvasRenderingContext2D, night: number) {
    const fp = this.island.footprint
    const dt = Math.min(0.1, this.time - (this.skyT ?? this.time))
    this.skyT = this.time
    for (const c of this.skyClouds) {
      c.x += c.v * dt
      if (c.x > W + 30) c.x = -30
      const fade = Math.max(0, Math.min(1, (Math.min(c.x, W - c.x) - 8) / 30, (Math.min(c.y, H - c.y) - 4) / 10))
      if (fade <= 0) continue
      const lobes = [[-8, 1, 5], [-2, -2, 6.5], [6, 0, 5.5], [0, 2, 6]].map(([x, y, r]) => [c.x + x * c.k * 1.6, c.y + y * c.k * 1.6, r * c.k * 1.6])
      const inC = (x: number, y: number) => lobes.some(([lx, ly, r]) => (x - lx) ** 2 + ((y - ly) * 1.3) ** 2 < r * r)
      const x0 = Math.floor(c.x - 20 * c.k)
      for (let y = Math.floor(c.y - 12 * c.k); y <= c.y + 4; y++)
        for (let x = x0; x <= c.x + 20 * c.k; x++) {
          if (x < 0 || y < 0 || x >= W || y >= H || fp[y * W + x] || !inC(x, y) || y > c.y + 2 * c.k) continue
          g.globalAlpha = fade * 0.9
          g.fillStyle = !inC(x, y + 2) ? '#f3d2e2' : !inC(x - 1, y - 2) ? '#ffffff' : '#fdeef4'
          g.fillRect(x, y, 1, 1)
        }
    }
    g.globalAlpha = 1
    this.drawFall(g)
    if (night < 0.05) return
    for (let i = 0; i < 26; i++) {
      const x = Math.floor(hash2(i, 5, 71) * (W - 16)) + 8
      const y = Math.floor(hash2(i, 6, 71) * (H - 16)) + 8
      if (fp[y * W + x]) continue
      const tw = 0.5 + 0.5 * Math.sin(this.time * (0.6 + hash2(i, 7, 71)) + i * 1.7)
      g.globalAlpha = night * (0.3 + 0.7 * tw)
      g.fillStyle = '#fff6fb'
      g.fillRect(x, y, 1, 1)
      if (i % 5 === 0 && tw > 0.8) g.fillRect(x - 1, y, 3, 1), g.fillRect(x, y - 1, 1, 3)
    }
    g.globalAlpha = 1
  }
  private skyT?: number
  /**
   * The Friend Island's waterfall (2026-12-07). The pool, stream and the water on the rock are in the
   * base; here light streaks run down the stream and the rock face, the water leaves the rock's tip
   * as a thinning ribbon that breaks into drops, and a little mist breathes where it fades out.
   */
  private drawFall(g: CanvasRenderingContext2D) {
    const f = this.island.fall
    if (!f) return
    const t = this.time
    const n = f.x1 - f.x0
    // streaks: the stream flows slowly on the lawn, then fast down the face
    g.fillStyle = FALL_WATER.foam
    for (let i = 0; i <= n; i++) {
      const x = f.x0 + i
      for (let y = f.pool.y + f.pool.ry; y <= f.tip[i]; y++) {
        const onFace = y > f.lip[i]
        const v = onFace ? 34 : 9
        // each column has its own phase and spacing, so the streaks fall as separate threads
        const sp = 8 + Math.floor(hash2(i, 3, 90) * 5)
        const ph = (y - t * v + hash2(i, 1, 90) * sp) % sp
        const m = ph < 0 ? ph + sp : ph
        if (m < (onFace ? 2.5 : 1) && i > 0 && i < n) {
          g.globalAlpha = onFace ? 0.75 : 0.5
          g.fillRect(x, y, 1, 1)
        }
      }
    }
    // the lip: a white roll where the stream tips over
    g.globalAlpha = 0.85
    for (let i = 0; i <= n; i++) g.fillRect(f.x0 + i, f.lip[i] + 1 + ((Math.floor(t * 6) + i) % 2), 1, 1)
    // below the rock: the ribbon thins and fades, breaking into drops near its end
    const drop = 26
    for (let i = 0; i <= n; i++) {
      const x = f.x0 + i
      for (let k = 1; k <= drop; k++) {
        const y = f.tip[i] + k
        if (y >= H) break
        const u = k / drop
        // the ribbon narrows from both sides as it falls
        if (i < Math.floor(u * 2.2) || n - i < Math.floor(u * 2.2)) continue
        const ph = (y - t * 40 + hash2(i, 2, 90) * 7) % 7
        const m = ph < 0 ? ph + 7 : ph
        if (u > 0.55 && m > 2.5) continue // broken into drops
        g.globalAlpha = (1 - u) * 0.95
        g.fillStyle = m < 1.2 ? FALL_WATER.foam : i === 0 ? FALL_WATER.light : i === n ? FALL_WATER.dark : FALL_WATER.mid
        g.fillRect(x, y, 1, 1)
      }
    }
    // mist: a few soft puffs that breathe where the water gives out
    const cx = (f.x0 + f.x1) / 2
    const my = Math.min(H - 4, Math.max(...f.tip) + drop - 6)
    for (let j = 0; j < 5; j++) {
      const a = 0.5 + 0.5 * Math.sin(t * 1.3 + j * 1.9)
      const px = Math.round(cx + Math.sin(t * 0.7 + j * 2.4) * (3 + j))
      const py = Math.round(my + Math.cos(t * 0.9 + j) * 2 + (j % 2) * 3)
      g.globalAlpha = 0.18 + a * 0.22
      g.fillStyle = '#ffffff'
      g.fillRect(px - 1, py, 3, 1)
      g.fillRect(px, py - 1, 1, 3)
    }
    g.globalAlpha = 1
  }
  private drawWater(g: CanvasRenderingContext2D, night: number, lagoonOnly = false) {
    // glints: short light dashes that drift and fade in and out
    for (const gl of lagoonOnly ? [] : this.glints) {
      const k = gl.t / gl.life
      const a = Math.sin(k * Math.PI) ** 2
      g.globalAlpha = a * (0.75 - night * 0.35)
      g.fillStyle = k < 0.5 ? '#bfe6f5' : '#e6f6fb'
      g.fillRect(Math.round(gl.x + gl.t * 1.2), gl.y, gl.len, 1)
    }
    // shoreline foam: each pixel breathes on a slow wave that travels round the island
    const T = this.time
    g.fillStyle = '#e6f6fb'
    for (const p of this.island.shoreline) {
      const v = Math.sin(T * 0.9 - p.x * 0.08 - p.y * 0.05)
      const a = 0.35 + 0.45 * (v * 0.5 + 0.5)
      g.globalAlpha = a
      g.fillRect(p.x, p.y, 1, 1)
    }
    // a second, fainter lap one pixel further out on the wave's crest
    for (const p of this.island.shoreline) {
      const v = Math.sin(T * 0.9 - p.x * 0.08 - p.y * 0.05 - 1.2)
      if (v < 0.55) continue
      const dx = p.x < 120 ? -1 : 1
      const dy = p.y < 90 ? -1 : 1
      const ox = Math.abs(p.x - 120) / (76 * ISLAND_SCALE) > Math.abs(p.y - 90) / (42 * ISLAND_SCALE) ? dx : 0
      const oy = ox === 0 ? dy : 0
      g.globalAlpha = (v - 0.55) * 1.1
      g.fillRect(p.x + ox * 2, p.y + oy * 2, 1, 1)
    }
    g.globalAlpha = 1
  }

  private drawTuft(g: CanvasRenderingContext2D, tf: Tuft) {
    const r = this.rustle > 0 ? Math.min(1, this.rustle / 0.6) : 0
    const calm = Math.sin(this.time * 0.8 + tf.phase) * 0.8
    const shake = r * Math.sin(this.time * 20 + tf.phase * 3) * 1.8
    const lean = calm + shake
    const img = this.tall
    const h = img.height
    const x0 = tf.x - (img.width >> 1)
    const y0 = tf.y - h + 1
    // row by row, the tips leaning furthest and the roots still. A shorter tuft keeps its natural
    // tips and sinks into the ground instead: its bottom `cut` rows are the ones left off
    for (let i = 0; i < h - tf.cut; i++) {
      const k = 1 - i / (h - tf.cut)
      const off = Math.round(lean * k * k)
      if (tf.flip) {
        g.save()
        g.translate(x0 + img.width + off, 0)
        g.scale(-1, 1)
        g.drawImage(img, 0, i, img.width, 1, 0, y0 + tf.cut + i, img.width, 1)
        g.restore()
      } else g.drawImage(img, 0, i, img.width, 1, x0 + off, y0 + tf.cut + i, img.width, 1)
    }
  }
}

export type BubbleKind = 'catch' | 'collect' | 'build' | 'quest'
/** A 7x8 speech bubble with a tail, in the HUD's navy and white, holding a small glyph. */
function drawBubble(g: CanvasRenderingContext2D, x: number, y: number, kind: BubbleKind) {
  const px = (dx: number, dy: number, w: number, h: number, c: string) => {
    g.fillStyle = c
    g.fillRect(x + dx, y + dy, w, h)
  }
  px(0, 0, 7, 8, '#2c4c70')
  px(1, 1, 5, 6, '#f8f8f8')
  px(3, 8, 1, 1, '#2c4c70')
  if (kind === 'catch' || kind === 'quest') {
    // a "!": red for a Pokémon to catch, gold for somewhere to go
    const c = kind === 'catch' ? '#e03838' : '#d89818'
    px(3, 2, 1, 3, c)
    px(3, 6, 1, 1, c)
  } else if (kind === 'collect') {
    // a green check
    px(1, 4, 1, 1, '#28a048')
    px(2, 5, 1, 1, '#28a048')
    px(3, 4, 1, 1, '#28a048')
    px(4, 3, 1, 1, '#28a048')
    px(5, 2, 1, 1, '#28a048')
  } else {
    // a gold arrow pointing up
    px(3, 2, 1, 5, '#d89818')
    px(2, 3, 3, 1, '#d89818')
    px(1, 4, 1, 1, '#d89818')
    px(5, 4, 1, 1, '#d89818')
  }
}
