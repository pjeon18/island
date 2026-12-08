// The dungeon's things, painted once and cached (2026-12-01, Paul: "chests, traps, spikes, rock,
// all needs to be a little better and look realer"; "prettier like from Mystery Dungeon").
//
// Every piece is pixel art at the island's scale (a tile is 16 px, a Pokémon 20 to 30 px tall),
// lit from the top left, outlined in the darkest tone of its own colour (never flat black). Boxy
// pieces are drawn from letter templates so each pixel is chosen; round ones (rocks, boulders,
// plates) are shaded from their shape and cut into a few clean tones. Nothing is dithered.
//
// play.ts calls into this file from drawTrap, drawThing, drawFixtures, drawGround and drawPrison;
// map.ts uses the props (rocks, torches, crystals, spires). Two pieces are new for the next step:
// the floor switch (`switchArt`, `drawSwitch`) and Kecleon's shop (`shopRug`, `shopStall`).
import { Pix, RGB, hash2, hex } from '../pixel'
import type { Theme, TrapKind } from './map'

export interface Art {
  img: HTMLCanvasElement
  ax: number // the anchor (where it stands), from the top left
  ay: number
}

// ---------- helpers ----------
const cache = new Map<string, HTMLCanvasElement>()
function cached(key: string, make: () => HTMLCanvasElement) {
  let c = cache.get(key)
  if (!c) cache.set(key, (c = make()))
  return c
}
/** '#rrggbb' or '#rrggbbaa' to [r, g, b, a]. */
function rgba(h: string): [number, number, number, number] {
  const c = hex(h.slice(0, 7))
  return [c[0], c[1], c[2], h.length > 7 ? parseInt(h.slice(7, 9), 16) : 255]
}
/** A sprite from rows of letters: each letter is a colour in `pal`, '.' (or any unknown letter) is clear. */
function tpl(rows: string[], pal: Record<string, string>): HTMLCanvasElement {
  const w = Math.max(...rows.map((r) => r.length))
  const p = new Pix(w, rows.length)
  rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) {
      const c = pal[r[x]]
      if (!c) continue
      const [R, G, B, A] = rgba(c)
      p.set(x, y, [R, G, B], A)
    }
  })
  return p.toCanvas()
}
/** Mix two colours, t = 0 is a, 1 is b. */
function mix(a: string, b: string, t: number) {
  const A = hex(a)
  const B = hex(b)
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t))
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}
const key = (c: RGB) => (c[0] << 16) | (c[1] << 8) | c[2]
/** Every tone of a ramp knows its ramp's darkest, so an outline takes the colour it rings. */
const DARKEST = new Map<number, RGB>()
function ramp(...tones: string[]): RGB[] {
  const r = tones.map(hex)
  for (const t of r) if (!DARKEST.has(key(t))) DARKEST.set(key(t), r[0])
  return r
}
/** Ring every opaque shape in the darkest tone of the colour it touches (outlines are never black). */
function outline(p: Pix) {
  const add: [number, number, RGB][] = []
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) {
      if (p.alpha(x, y) > 0) continue
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
        const nx = x + dx
        const ny = y + dy
        if (p.alpha(nx, ny) < 200) continue
        const i = (ny * p.w + nx) * 4
        const c: RGB = [p.data[i], p.data[i + 1], p.data[i + 2]]
        add.push([x, y, DARKEST.get(key(c)) ?? (c.map((v) => Math.round(v * 0.38)) as RGB)])
        break
      }
    }
  for (const [x, y, c] of add) p.set(x, y, c)
}
/** A soft contact shadow under a standing thing: a flat oval in two steps of see-through dark. */
export function shadow(g: CanvasRenderingContext2D, x: number, y: number, w: number) {
  const h = Math.max(2, Math.round(w / 5))
  g.fillStyle = 'rgba(20,12,24,0.22)'
  for (let r = 0; r < h; r++) {
    const k = 1 - Math.abs((r + 0.5) / h - 0.5) * 2
    const half = Math.round((w / 2) * (0.7 + 0.3 * k))
    g.fillRect(Math.round(x - half), Math.round(y - h + 1 + r), half * 2, 1)
  }
  g.fillStyle = 'rgba(20,12,24,0.18)'
  g.fillRect(Math.round(x - w / 2 + 2), Math.round(y - Math.floor(h / 2)), Math.round(w - 4), 1)
}

// ---------- each place's own stone, rock and wood ----------
interface Tones {
  stone: string[] // plates, stairs, shrine: outline, dark, mid, light, highlight
  rock: string[] // rocks and boulders, same order
  accent: 'moss' | 'snow' | 'ember' | 'sand' | 'weed'
  outdoor: boolean
}
const TONES: Record<Theme, Tones> = {
  // a sea cave: slate-blue rock with green weed
  cave: { stone: ['#1c2838', '#3a4c62', '#587088', '#7c96ae', '#a8c0d2'], rock: ['#1c2838', '#40546c', '#5c7690', '#82a0b8', '#b4cadb'], accent: 'weed', outdoor: false },
  forest: { stone: ['#262a1e', '#4a5040', '#6c725a', '#90967a', '#b8bc9c'], rock: ['#22281e', '#4c5444', '#6c7660', '#929c80', '#bcc4a4'], accent: 'moss', outdoor: false },
  ice: { stone: ['#22345a', '#46649a', '#6a8cc2', '#98b8e2', '#d4e8fa'], rock: ['#22345a', '#4c6a9a', '#7090c0', '#9cbce0', '#dcecfa'], accent: 'snow', outdoor: false },
  volcano: { stone: ['#180e12', '#3a2a2c', '#56403e', '#745650', '#98786a'], rock: ['#1a1014', '#3e2c30', '#5a4244', '#785a58', '#9a7a72'], accent: 'ember', outdoor: false },
  meadow: { stone: ['#2a2e24', '#555c4c', '#7a8270', '#a2aa94', '#cad0ba'], rock: ['#2a2e24', '#555c4c', '#7a8270', '#a2aa94', '#cad0ba'], accent: 'moss', outdoor: true },
  snowwood: { stone: ['#2c3848', '#566476', '#7c8a9c', '#a6b2c2', '#d4dce6'], rock: ['#2c3848', '#566476', '#7c8a9c', '#a6b2c2', '#e4ecf4'], accent: 'snow', outdoor: true },
  shore: { stone: ['#4a2e1c', '#7a5434', '#a87a4e', '#cca070', '#ecca98'], rock: ['#3e2a1e', '#6e5040', '#94725a', '#b89678', '#dcbe9c'], accent: 'sand', outdoor: true },
  ruins: { stone: ['#1e2420', '#424c44', '#646e62', '#8a9484', '#b6bea8'], rock: ['#1e2420', '#444e44', '#647062', '#889682', '#b0bca2'], accent: 'moss', outdoor: false },
  tower: { stone: ['#14181e', '#343c4a', '#525c6c', '#76808e', '#a8b2be'], rock: ['#14181e', '#363e4c', '#56606e', '#7a8492', '#aab4c0'], accent: 'weed', outdoor: false },
  reef: { stone: ['#2a1426', '#5a2a4c', '#7c3a62', '#a8507a', '#f4a0b4'], rock: ['#1c2a34', '#3a5262', '#56788a', '#7aa0b0', '#a8cad6'], accent: 'weed', outdoor: false },
}
for (const t of Object.values(TONES)) {
  ramp(...t.stone)
  ramp(...t.rock)
}
const ACCENT: Record<Tones['accent'], string[]> = {
  moss: ['#244a24', '#3e7a34', '#62a848', '#8ccc64'],
  weed: ['#1c4a3a', '#2e7050', '#4a9a64', '#78c27c'],
  snow: ['#6e88b4', '#b4c8e4', '#e4eef8', '#ffffff'],
  ember: ['#5a1408', '#c03a10', '#f47a20', '#ffc850'],
  sand: ['#8a6a44', '#c8a874', '#e6cc98', '#f6e4b8'],
}
for (const a of Object.values(ACCENT)) ramp(...a)

// ---------- chests, crates, pots ----------
const WOOD = { o: '#4a2410', d: '#7e4220', m: '#a8602c', l: '#c87e3e', h: '#e8a65e' }
const GOLD = { O: '#6e4a10', G: '#b8861e', g: '#e8bc40', y: '#fff0a0' }
const LOCK_GOLD = { P: '#6e4a10', b: '#b8861e', B: '#e8bc40', Y: '#fff0a0', k: '#2a1406' }
const CHEST = [
  '..OOoooooooOO..',
  '.oyghhhhhhhygo.',
  'olgGlllllllgGmo',
  'omgGmmmmmmmgGdo',
  'odgGdPYYYPdgGdo',
  'ooGGoPBkBPoGGoo',
  'ohgGhPbkbPlgGmo',
  'olgGllPPPllgGmo',
  'omgGmmmmmmmgGdo',
  'odgGdddddddgGdo',
  'odGGdddddddGGdo',
  '.oOOoooooooOOo.',
]
const CHEST_OPEN = [
  '..OOoooooooOO..',
  '.oGgdddddddGgo.',
  '.oGgmmmmmmmGgo.',
  '.oOOoooooooOOo.',
  'ohhhhhhhhhhhhmo',
  'olkkkkkkkkkkkdo',
  'olkkkkkkkkkkkdo',
  'ohgGhhhhhhhgGmo',
  'omgGmmmmmmmgGdo',
  'odgGdddddddgGdo',
  'odGGdddddddGGdo',
  '.oOOoooooooOOo.',
]
const BIG = [
  '...OOoooooooooOO...',
  '..oyghhhhhhhhhygo..',
  '.olgGlllllllllgGmo.',
  'omlgGlllllllllgGmdo',
  'omdgGmmmmmmmmmgGddo',
  'oddgGddPYYYPddgGddo',
  'oooGGooPBrBPooGGooo',
  'ohhgGhhPbRbPhlgGmmo',
  'ollgGlllPPPlllgGmmo',
  'ollgGlllllllllgGmdo',
  'ommgGmmmmmmmmmgGddo',
  'oddgGdddddddddgGddo',
  'oddGGdddddddddGGddo',
  '.ooOOoooooooooOOoo.',
]
const BIG_OPEN = [
  '...OOoooooooooOO...',
  '..oGgdddddddddGgo..',
  '.oGgmmmmmmmmmmmGgo.',
  '.oOOoooooooooooOOo.',
  'ohhhhhhhhhhhhhhhhmo',
  'olkkkkkkkkkkkkkkkdo',
  'olkkkkkkkkkkkkkkkdo',
  'ohhgGhhhhhhhhhgGmmo',
  'ollgGlllllllllgGmmo',
  'ollgGlllllllllgGmdo',
  'ommgGmmmmmmmmmgGddo',
  'oddgGdddddddddgGddo',
  'oddGGdddddddddGGddo',
  '.ooOOoooooooooOOoo.',
]
const CRATE = [
  '.ooooooooooo.',
  'ohhrhhhhhrhlo',
  'ollrlllllrlmo',
  'oooRoooooRooo',
  'olmrmmmmmrmdo',
  'olmrmmmmmrmdo',
  'oddRdddddRddo',
  'olmrmmmmmrmdo',
  'olmrmmmmmrmdo',
  'oddRdddddRddo',
  'olmrmmmmmrmdo',
  'oddrdddddrddo',
  '.ooooooooooo.',
]
const CRATE_OPEN = [
  '.ooooooooooo.',
  'ohhhhhhhhhhlo',
  'olkkkkkkkkkdo',
  'ohhrhhhhhrhmo',
  'olmrmmmmmrmdo',
  'olmrmmmmmrmdo',
  'oddRdddddRddo',
  'olmrmmmmmrmdo',
  'olmrmmmmmrmdo',
  'oddRdddddRddo',
  'olmrmmmmmrmdo',
  'oddrdddddrddo',
  '.ooooooooooo.',
]
const POT = [
  '...ooooo...',
  '..ohkkklo..',
  '..ohhllmo..',
  '...omldo...',
  '..olllmdo..',
  '.ohllmmmdo.',
  'ohhlmmmmddo',
  'occcccCCCCo',
  'olmmmmmmddo',
  'olmmmmmdddo',
  '.odmmmdddo.',
  '..oddddoo..',
  '...ooooo...',
]
const POT_BROKEN = [
  '..o...o.o......',
  '.oho.oloho.....',
  'ohkkokkkkdo....',
  'olkkkkkkkdo....',
  'olmmmmmmddo....',
  'olmmmmmdddo.oo.',
  '.odmmmdddo.ohlo',
  '..oddddoo...oo.',
  '...ooooo.......',
]
const POT_PAL = { o: '#5c2410', d: '#8e3c1c', m: '#c05a2a', l: '#de7e3e', h: '#f6a868', c: '#f2dcae', C: '#caa874', k: '#2c1006' }
const CRATE_PAL = { o: '#553416', d: '#946230', m: '#be8846', l: '#dcac68', h: '#f2cf8e', r: '#f4e6b8', R: '#b8a070', k: '#2e1c0c' }
const IRON = { o: '#20242e', d: '#424c5e', m: '#646f84', l: '#8a96aa', h: '#b8c4d6', O: '#1a1d24', G: '#2e343f', g: '#4c5466', y: '#727c8e' }
const BRASS = { P: '#5a3a0c', b: '#a8761a', B: '#e0b038', Y: '#fff0a0', k: '#1a1006' }
const ROYAL = { o: '#3a1010', d: '#6a1c1a', m: '#962c24', l: '#c04a32', h: '#e07048' }
const GEM = { r: '#ff7a64', R: '#b81e1e' }
for (const p of [POT_PAL, CRATE_PAL, WOOD, GOLD, IRON, ROYAL]) ramp(...Object.values(p).sort((a, b) => lumOf(a) - lumOf(b)))
function lumOf(h: string) {
  const c = hex(h)
  return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
}

export type ThingKind = 'pot' | 'chest' | 'big' | 'crate' | 'iron'
/** A pot, chest, big chest, supply crate or the iron key chest, shut or opened. Anchor: its foot. */
export function thingArt(kind: ThingKind, open: boolean): Art {
  const img = cached(`thing:${kind}:${open}`, () => {
    if (kind === 'pot') return tpl(open ? POT_BROKEN : POT, POT_PAL)
    if (kind === 'crate') return tpl(open ? CRATE_OPEN : CRATE, CRATE_PAL)
    if (kind === 'big') return tpl(open ? BIG_OPEN : BIG, { ...ROYAL, ...GOLD, ...LOCK_GOLD, ...GEM, k: '#200806' })
    if (kind === 'iron') return tpl(open ? CHEST_OPEN : CHEST, { ...IRON, ...BRASS, k: '#12141a' })
    return tpl(open ? CHEST_OPEN : CHEST, { ...WOOD, ...GOLD, ...LOCK_GOLD })
  })
  return { img, ax: img.width >> 1, ay: img.height - 1 }
}
/** Draw a thing standing on (x, y) with its shadow. */
export function drawThingArt(g: CanvasRenderingContext2D, kind: ThingKind, open: boolean, x: number, y: number) {
  const a = thingArt(kind, open)
  shadow(g, x, y + 1, a.img.width + 1)
  g.drawImage(a.img, Math.round(x - a.ax), Math.round(y - a.ay))
}

// ---------- traps ----------
/** A stone plate set in the floor, w×h, bevelled: lit along the top and left, shaded below and right. */
function plate(p: Pix, x0: number, y0: number, w: number, h: number, s: RGB[], round = 1) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const cx = Math.min(x, w - 1 - x)
      const cy = Math.min(y, h - 1 - y)
      if (cx + cy < round) continue // the corners cut off
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || cx + cy === round
      let c = s[2]
      if (edge) c = s[0]
      else if (y === 1 || x === 1) c = s[3]
      else if (y === h - 2 || x === w - 2) c = s[1]
      p.set(x0 + x, y0 + y, c)
    }
}
const STEEL = ramp('#262a34', '#464c5a', '#66707e', '#8a94a4', '#c8d0dc')
const SPIKE = ramp('#24283a', '#6a7486', '#a8b2c2', '#eef2f8')
/** Spikes: 'down' (holes in a steel plate), 'rise' (tips showing) or 'up'. */
function spikesArt(theme: Theme, st: 'down' | 'rise' | 'up') {
  const p = new Pix(15, 16)
  const s = TONES[theme].stone.map(hex)
  // a stone rim round a steel plate with five holes
  plate(p, 0, 4, 15, 12, s, 2)
  plate(p, 2, 6, 11, 8, STEEL, 1)
  const holes = [[4, 9], [10, 9], [7, 10], [4, 12], [10, 12]]
  for (const [hx, hy] of holes)
    for (let dx = -1; dx <= 1; dx++) {
      p.set(hx + dx, hy, STEEL[0])
      p.set(hx + dx, hy + 1, STEEL[3])
    }
  if (st === 'down') return p.toCanvas()
  // cones rising out of the holes: a bright left side, a mid middle, a shaded right side
  const q = new Pix(15, 16)
  const tall = st === 'up' ? 6 : 2
  for (const [hx, hy] of [...holes].sort((a, b) => a[1] - b[1]))
    for (let k = 0; k < tall; k++) {
      const y = hy - k
      if (k >= tall - 2 && st === 'up') q.set(hx, y, SPIKE[3])
      else if (st === 'rise') q.set(hx, y, k ? SPIKE[3] : SPIKE[2])
      else {
        q.set(hx - 1, y, SPIKE[3])
        q.set(hx, y, SPIKE[2])
        q.set(hx + 1, y, SPIKE[1])
      }
    }
  outline(q)
  const c = p.toCanvas()
  c.getContext('2d')!.drawImage(q.toCanvas(), 0, 0)
  return c
}
const SPORE = ramp('#3a1a4a', '#6a3a8a', '#9a62b8', '#c294dc', '#f4e8ff')
const SPORE_SPENT = ramp('#34303a', '#55505c', '#76707e', '#9690a0', '#b6b0c0')
const STEM = ramp('#5a4a34', '#a8987a', '#d8ccb0', '#f2ead6')
/** A cluster of two puffball mushrooms on a mossy patch; spent, they sag and darken. */
function sporesArt(theme: Theme, spent: boolean) {
  const p = new Pix(15, 13)
  const c = spent ? SPORE_SPENT : SPORE
  const moss = ACCENT[theme === 'ice' || theme === 'snowwood' ? 'snow' : 'moss'].map(hex)
  // a low mossy mound under them
  for (let y = 9; y < 12; y++)
    for (let x = 1; x < 14; x++) {
      const dx = (x - 7) / 6.5
      const dy = (y - 10.5) / 1.8
      if (dx * dx + dy * dy <= 1) p.set(x, y, y === 9 ? moss[2] : moss[1])
    }
  const cap = (cx: number, cy: number, rx: number, ry: number, stem: number) => {
    for (let y = cy; y < cy + stem; y++) {
      p.set(cx - 1, y, STEM[2])
      p.set(cx, y, STEM[2])
      p.set(cx + 1, y, STEM[1])
    }
    const squash = spent ? 0.7 : 1
    for (let y = -ry; y <= 1; y++)
      for (let x = -rx; x <= rx; x++) {
        const ny = y / (ry * squash)
        const nx = x / rx
        if (nx * nx + ny * ny > 1 || (y > 0 && Math.abs(x) > rx - 1)) continue
        const lit = -nx * 0.6 - ny * 0.8
        p.set(cx + x, cy + y - (spent ? 0 : 0), lit > 0.55 ? c[4] : lit > 0.15 ? c[3] : lit > -0.35 ? c[2] : c[1])
      }
    // the underside's rim
    for (let x = -rx + 1; x <= rx - 1; x++) p.set(cx + x, cy + 1, c[1])
    if (!spent)
      for (const [sx, sy] of [[-2, -2], [1, -3], [2, -1]]) if (Math.abs(sx) < rx && -sy <= ry) p.set(cx + sx, cy + sy, c[4])
  }
  cap(5, spent ? 6 : 5, 4, 3, 4)
  cap(10, spent ? 8 : 7, 3, 2, 3)
  outline(p)
  return p.toCanvas()
}
const ALARM = ramp('#5a1018', '#a82030', '#e04450', '#ff8a8a', '#ffe0e0')
const ALARM_USED = ramp('#2e2a2c', '#4e4a4c', '#6e6a6c', '#8e8a8c', '#aeaaac')
/** The alarm: a round stone plate with a red gem set in it; once tripped the gem goes dull. */
function alarmArt(theme: Theme, used: boolean) {
  const p = new Pix(14, 11)
  const s = TONES[theme].stone.map(hex)
  for (let y = 0; y < 11; y++)
    for (let x = 0; x < 14; x++) {
      const dx = (x + 0.5 - 7) / 7
      const dy = (y + 0.5 - 5.5) / 5.5
      const d = dx * dx + dy * dy
      if (d > 1) continue
      const lit = -dx * 0.5 - dy * 0.8
      p.set(x, y, d > 0.78 ? (lit > 0.1 ? s[3] : s[1]) : d > 0.6 ? s[1] : s[2])
    }
  const r = used ? ALARM_USED : ALARM
  // a diamond gem, lit on its upper left facets
  const gem = ['...0...', '..041..', '.04321.', '0332210', '.02211.', '..011..', '...0...']
  gem.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] !== '.') p.set(4 + x, 2 + y, r[Number(row[x])])
  })
  outline(p)
  return p.toCanvas()
}
/** The boulder plate: a cracked stone slab with a groove and arrowheads along the line the boulder runs. */
function boulderPlateArt(theme: Theme, dir: 'h' | 'v', spent: boolean) {
  const p = new Pix(15, 13)
  const s = TONES[theme].stone.map(hex)
  plate(p, 0, 0, 15, 13, s, 2)
  const groove = spent ? s[1] : s[0]
  const lip = s[3]
  if (dir === 'h') {
    for (let x = 3; x < 12; x++) {
      p.set(x, 6, groove)
      p.set(x, 7, lip)
    }
    for (const [x, d] of [[3, -1], [11, 1]]) {
      p.set(x + d, 5, groove)
      p.set(x + d, 7, groove)
      p.set(x + 2 * d, 6, groove)
    }
  } else {
    for (let y = 3; y < 10; y++) {
      p.set(7, y, groove)
      p.set(8, y, lip)
    }
    for (const [y, d] of [[3, -1], [9, 1]]) {
      p.set(6, y + d, groove)
      p.set(8, y + d, groove)
      p.set(7, y + 2 * d, groove)
    }
  }
  // a hairline crack in the corner
  for (const [x, y] of [[2, 9], [3, 10], [3, 11]]) p.set(x, y, s[1])
  return p.toCanvas()
}
export type TrapState = 'down' | 'rise' | 'up' | 'ready' | 'spent'
/**
 * A trap's art, cached. Spikes: 'down', 'rise', 'up'. Spores, alarm and boulders: 'ready' or
 * 'spent' (cooling down, or an alarm already tripped). Slick ice is drawn by `slickTile`.
 */
export function trapArt(kind: TrapKind, st: TrapState, theme: Theme, dir: 'h' | 'v' = 'h'): HTMLCanvasElement | null {
  if (kind === 'ice') return null
  return cached(`trap:${kind}:${st}:${theme}:${dir}`, () => {
    if (kind === 'spikes') return spikesArt(theme, st === 'up' ? 'up' : st === 'rise' ? 'rise' : 'down')
    if (kind === 'spores') return sporesArt(theme, st === 'spent')
    if (kind === 'alarm') return alarmArt(theme, st === 'spent')
    return boulderPlateArt(theme, dir, st === 'spent')
  })
}
/** Draw a trap on its tile: (x, y) is play.ts's trap point (the tile's centre, 2 px low). */
export function drawTrapArt(g: CanvasRenderingContext2D, kind: TrapKind, st: TrapState, theme: Theme, x: number, y: number, dir?: 'h' | 'v') {
  const a = trapArt(kind, st, theme, dir)
  if (!a) return
  g.drawImage(a, Math.round(x - a.width / 2), Math.round(y + 4 - a.height))
}

// ---------- the floor switch (new, for the next step) ----------
const SWITCH_UP = { B: '#1c3a74', b: '#3866b4', c: '#5c9ae0', C: '#9ccaf8', w: '#e8f6ff' }
const SWITCH_DOWN = { B: '#145a34', b: '#2c9a58', c: '#4ccc78', C: '#8af0a8', w: '#e4fff0' }
ramp(...Object.values(SWITCH_UP))
ramp(...Object.values(SWITCH_DOWN))
const SWITCH_ROWS_UP = [
  '.............',
  '.............',
  '.....BBB.....',
  '....BwCcB....',
  '...BCCccbB...',
  '...BbcccbB...',
  '...BbbbbbB...',
  '....BBBBB....',
]
const SWITCH_ROWS_DOWN = [
  '.............',
  '.............',
  '.............',
  '.....BBB.....',
  '....BCwCB....',
  '...BCcccbB...',
  '...BbcccbB...',
  '....BBBBB....',
]
/**
 * The floor switch: a square stone plate with a round blue button, raised; pressed, the button
 * sits flush and turns green. 13×13, anchor at the plate's centre (put it on a tile's centre).
 */
export function switchArt(theme: Theme, pressed: boolean): Art {
  const img = cached(`switch:${theme}:${pressed}`, () => {
    const p = new Pix(13, 13)
    plate(p, 0, 2, 13, 11, TONES[theme].stone.map(hex), 1)
    const rows = pressed ? SWITCH_ROWS_DOWN : SWITCH_ROWS_UP
    const pal = pressed ? SWITCH_DOWN : SWITCH_UP
    rows.forEach((r, y) => {
      for (let x = 0; x < r.length; x++) {
        const c = (pal as Record<string, string>)[r[x]]
        if (c) p.set(x, y + 1, hex(c))
      }
    })
    // the button's socket: a dark ring on the plate where it sinks in
    if (pressed) for (let x = 4; x < 9; x++) p.set(x, 9, TONES[theme].stone.map(hex)[1])
    return p.toCanvas()
  })
  return { img, ax: 6, ay: 7 }
}
/**
 * Draw the switch on a tile: `x, y` is the tile's centre in view pixels. A pressed switch
 * breathes a faint green light (slow, never a flash); pass the dungeon clock as `t`.
 */
export function drawSwitch(g: CanvasRenderingContext2D, x: number, y: number, pressed: boolean, theme: Theme, t = 0) {
  const a = switchArt(theme, pressed)
  g.drawImage(a.img, Math.round(x - a.ax), Math.round(y - a.ay))
  if (pressed) {
    g.globalAlpha = 0.18 + 0.1 * Math.sin(t * 1.6)
    g.fillStyle = '#8af0a8'
    g.fillRect(Math.round(x - 2), Math.round(y - 3), 5, 3)
    g.globalAlpha = 1
  }
}

// ---------- Kecleon's shop (new, for the next step) ----------
const RUG = { border: ramp('#2e1440', '#52266e', '#743c98', '#9a62bc'), field: ramp('#1e4a2a', '#2e7a3e', '#46a052', '#68c26a'), gold: ramp('#6a4a10', '#c09020', '#f0c848'), fringe: ramp('#8a7a5a', '#e8dcb8') }
/**
 * Kecleon's rug: a woven carpet in Kecleon's green with a purple border, a gold zig-zag inside it,
 * a diamond in the middle and cream fringes on the short ends. `w` and `h` are in tiles; the
 * canvas is w×16 by h×16 and covers those tiles exactly (the fringes stay inside them). Draw it
 * on the floor before items and Pokémon: `g.drawImage(shopRug(4, 3), tx * 16 - cx, ty * 16 - cy)`.
 */
export function shopRug(w: number, h: number): HTMLCanvasElement {
  return cached(`rug:${w}:${h}`, () => {
    const W = w * 16
    const H = h * 16
    const p = new Pix(W, H)
    const x0 = 3
    const y0 = 2
    const x1 = W - 4
    const y1 = H - 3
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const bx = Math.min(x - x0, x1 - x)
        const by = Math.min(y - y0, y1 - y)
        const b = Math.min(bx, by)
        let c: RGB
        if (b === 0) c = RUG.border[0]
        else if (b < 4) c = b === 1 ? RUG.border[3] : b === 3 ? RUG.border[1] : RUG.border[2]
        else if (b === 4) c = RUG.field[0]
        else {
          c = RUG.field[2]
          // a gold zig-zag running round inside the border
          const along = bx < by ? y : x
          const depth = b - 6
          if (depth >= 0 && depth < 3 && Math.abs(((along >> 1) % 4) - 1.5) - 0.5 === depth - 1) c = RUG.gold[2]
          // the woven grain: faint rows in the field
          else if (b > 9 && (y & 3) === 0) c = RUG.field[1]
          // the diamond in the middle
          const mx = Math.abs(x - (x0 + x1) / 2)
          const my = Math.abs(y - (y0 + y1) / 2) * 1.4
          const dd = mx + my
          if (dd < 7 && b > 8) c = dd < 3 ? RUG.gold[2] : dd < 4.5 ? RUG.border[2] : dd < 5.5 ? RUG.gold[1] : RUG.field[3]
        }
        p.set(x, y, c)
      }
    // fringes on the short ends
    for (let y = y0 + 1; y < y1; y += 2) {
      for (const [x, d] of [[x0 - 1, -1], [x1 + 1, 1]]) {
        p.set(x, y, RUG.fringe[1])
        p.set(x + d, y, RUG.fringe[1])
        p.set(x + 2 * d, y, RUG.fringe[0])
      }
    }
    // a soft shadow along the bottom edge, so it lies on the floor rather than floats
    for (let x = x0 + 1; x <= x1; x++) p.set(x, y1 + 1, [30, 20, 30], 70)
    return p.toCanvas()
  })
}
const STALL = { wood: ramp('#3e2410', '#6e4420', '#9a6432', '#c48a4c', '#e2b070'), green: ramp('#1a4a26', '#2e7a3c', '#48a454', '#72c86e'), cream: ramp('#8a7a58', '#d8ccaa', '#f4ecd2', '#fffaf0') }
/**
 * Kecleon's stall: a wooden counter under a striped green and cream awning on two poles. Two
 * layers so Kecleon can stand behind the counter: draw `back` (awning and poles), then Kecleon,
 * then `front` (the counter). Both are 40×36 and share the anchor (ax, ay) at the counter's foot
 * in the middle: `g.drawImage(s.back, x - s.ax, y - s.ay)` with (x, y) the stall's foot point.
 */
export function shopStall(): { back: HTMLCanvasElement; front: HTMLCanvasElement; ax: number; ay: number } {
  const back = cached('stall:back', () => {
    const p = new Pix(40, 36)
    const { wood, green, cream } = STALL
    // two poles
    for (const x of [3, 35]) for (let y = 8; y < 35; y++) (p.set(x, y, wood[3]), p.set(x + 1, y, wood[2]))
    // the awning: stripes, lit at the top, with a scalloped front edge
    for (let y = 2; y < 11; y++)
      for (let x = 1; x < 39; x++) {
        const stripe = Math.floor((x - 1) / 5) % 2 === 0
        const r = stripe ? green : cream
        const lit = y < 4 ? 3 : y < 8 ? 2 : 1
        p.set(x, y, r[Math.min(r.length - 1, lit)])
      }
    for (let x = 1; x < 39; x++) {
      const k = (x - 1) % 5
      const stripe = Math.floor((x - 1) / 5) % 2 === 0
      const r = stripe ? green : cream
      if (k > 0 && k < 4) p.set(x, 11, r[1])
      if (k === 2) p.set(x, 12, r[1])
    }
    for (let x = 2; x < 38; x++) p.set(x, 1, cream[3])
    outline(p)
    return p.toCanvas()
  })
  const front = cached('stall:front', () => {
    const p = new Pix(40, 36)
    const { wood } = STALL
    // the counter: a lit top board and a planked front
    for (let x = 4; x < 36; x++) {
      p.set(x, 23, wood[4])
      p.set(x, 24, wood[3])
      for (let y = 25; y < 35; y++) p.set(x, y, (y - 25) % 4 === 3 ? wood[1] : x < 6 ? wood[3] : x > 33 ? wood[1] : wood[2])
    }
    outline(p)
    return p.toCanvas()
  })
  return { back, front, ax: 20, ay: 35 }
}

// ---------- the stairs ----------
const ABYSS: Record<Theme, string> = { cave: '#0c1220', forest: '#0e1a10', ice: '#0e1630', volcano: '#1a0604', meadow: '#14200e', snowwood: '#141c2a', shore: '#1e120a', ruins: '#0e140f', tower: '#0c0e16', reef: '#081a2c' }
/**
 * The stairs down: a stone frame round a stairwell whose treads step down into the dark. Open
 * stairs (unguarded) glow warm at the bottom; guarded ones stay dark. Outdoors the frame and the
 * treads are logs and planks. 16×16, drawn over the stairs' tile.
 */
export function stairsArt(theme: Theme, open: boolean): HTMLCanvasElement {
  return cached(`stairs:${theme}:${open}`, () => {
    const T = TONES[theme]
    const s = T.outdoor ? ['#3e2410', '#6e4420', '#9a6432', '#c48a4c', '#e2b070'] : T.stone
    const deep = open ? mix(ABYSS[theme], '#ffb060', 0.3) : ABYSS[theme]
    const p = new Pix(16, 16)
    const S = s.map(hex)
    // the frame: an outline, a lit top and left, a shaded bottom and right
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const cx = Math.min(x, 15 - x)
        const cy = Math.min(y, 15 - y)
        if (cx + cy < 1) continue
        const edge = x === 0 || y === 0 || x === 15 || y === 15 || cx + cy === 1
        p.set(x, y, edge ? S[0] : y === 1 || x === 1 ? S[4] : y === 14 || x === 14 ? S[1] : S[2])
      }
    // the well: dark all through, then treads stepping down away from you, each one narrower and
    // darker than the one before, with a shadowed riser under its front edge
    const well = hex(mix(deep, s[0], 0.2))
    for (let y = 2; y <= 13; y++) for (let x = 2; x <= 13; x++) p.set(x, y, well)
    for (let x = 2; x <= 13; x++) p.set(x, 2, S[0])
    const steps = [
      { y: 4, x0: 5, x1: 10, k: 0.18 },
      { y: 6, x0: 4, x1: 11, k: 0.38 },
      { y: 8, x0: 3, x1: 12, k: 0.6 },
      { y: 10, x0: 2, x1: 13, k: 0.84 },
    ]
    for (const st of steps) {
      const top = mix(deep, s[3], st.k)
      for (let x = st.x0; x <= st.x1; x++) {
        p.set(x, st.y, hex(mix(top, s[4], 0.35)))
        p.set(x, st.y + 1, hex(top))
      }
      if (T.outdoor) p.set((st.x0 + st.x1) >> 1, st.y + 1, hex(mix(top, deep, 0.45)))
    }
    for (let x = 2; x <= 13; x++) {
      p.set(x, 12, hex(mix(s[3], s[2], 0.5)))
      p.set(x, 13, S[1])
    }
    return p.toCanvas()
  })
}
/** Draw the stairs centred on (x, y), the middle of their tile in view pixels. */
export function drawStairs(g: CanvasRenderingContext2D, x: number, y: number, open: boolean, theme: Theme) {
  g.drawImage(stairsArt(theme, open), Math.round(x - 8), Math.round(y - 8))
}

// ---------- fixtures: doors, gates, the lever, the shrine, rolling boulders ----------
/** A shut doorway's stone slab, rising: `h` of 16 px showing. */
export function drawDoor(g: CanvasRenderingContext2D, x: number, y: number, h: number, theme: Theme) {
  const s = TONES[theme].stone
  const top = y + 16 - h
  g.fillStyle = s[0]
  g.fillRect(x, top, 16, h)
  if (h < 3) return
  g.fillStyle = s[2]
  g.fillRect(x + 1, top + 1, 14, h - 2)
  g.fillStyle = s[4]
  g.fillRect(x + 1, top + 1, 14, 1)
  g.fillStyle = s[3]
  g.fillRect(x + 1, top + 2, 1, h - 3)
  g.fillStyle = s[1]
  g.fillRect(x + 14, top + 2, 1, h - 3)
  // block courses, offset row by row
  for (let r = top + 5, i = 0; r < y + 15; r += 5, i++) {
    g.fillStyle = s[1]
    g.fillRect(x + 2, r, 12, 1)
    g.fillRect(x + (i % 2 ? 5 : 10), r - 4, 1, 4)
  }
}
/** A vault's iron gate, rising: bars between a top and a bottom rail. */
export function drawGate(g: CanvasRenderingContext2D, x: number, y: number, h: number) {
  const top = y + 16 - h
  for (let c = 1; c < 16; c += 4) {
    g.fillStyle = STEEL_HEX[0]
    g.fillRect(x + c - 1, top, 4, h)
    g.fillStyle = STEEL_HEX[3]
    g.fillRect(x + c, top + 1, 1, h - 1)
    g.fillStyle = STEEL_HEX[1]
    g.fillRect(x + c + 1, top + 1, 1, h - 1)
  }
  g.fillStyle = STEEL_HEX[0]
  g.fillRect(x, top, 16, 3)
  g.fillStyle = STEEL_HEX[4]
  g.fillRect(x + 1, top + 1, 14, 1)
}
const STEEL_HEX = ['#262a34', '#464c5a', '#66707e', '#8a94a4', '#c8d0dc']
const LEVER_KNOB = { on: ramp('#6a4a10', '#c09020', '#f0c848', '#fff0a0'), off: ramp('#5a1018', '#a82030', '#e04450', '#ff9a9a') }
/** The vault's lever: an iron handle on a stone block, leaning left (off, red knob) or right (on, gold). */
export function leverArt(theme: Theme, on: boolean): Art {
  const img = cached(`lever:${theme}:${on}`, () => {
    const p = new Pix(15, 16)
    const s = TONES[theme].stone.map(hex)
    plate(p, 2, 10, 11, 6, s, 1)
    for (let x = 5; x < 10; x++) p.set(x, 12, s[0]) // the slot
    // the handle from the pivot (7, 12) to the knob
    const d = on ? 1 : -1
    for (let i = 0; i < 8; i++) {
      const x = 7 + Math.round((d * i) / 2)
      const y = 11 - i
      p.set(x, y, STEEL[3])
      p.set(x + 1, y, STEEL[1])
    }
    const k = on ? LEVER_KNOB.on : LEVER_KNOB.off
    const kx = 7 + Math.round((d * 8) / 2)
    for (const [x, y, c] of [[0, 0, 2], [1, 0, 1], [0, -1, 3], [1, -1, 2], [-1, 0, 2], [-1, -1, 2], [0, -2, 2], [1, 1, 1], [0, 1, 1]] as const) p.set(kx + x, 3 + y, k[c])
    outline(p)
    return p.toCanvas()
  })
  return { img, ax: 7, ay: 14 }
}
const ORB = { lit: ramp('#1a5a3a', '#3aa070', '#7ae0a8', '#d8fff0'), used: ramp('#2e3432', '#4e5654', '#727a78', '#9aa2a0') }
/** The shrine: a small stone pillar under a lintel, holding a green orb (grey once used). */
export function shrineArt(theme: Theme, used: boolean): Art {
  const img = cached(`shrine:${theme}:${used}`, () => {
    const p = new Pix(16, 20)
    const s = TONES[theme].stone.map(hex)
    // a stepped base, the pillar and a roof slab
    plate(p, 1, 15, 14, 5, s, 1)
    plate(p, 4, 7, 8, 9, s, 0)
    plate(p, 2, 4, 12, 4, s, 1)
    for (let x = 3; x < 13; x++) p.set(x, 3, s[4])
    // the orb in a niche
    for (let y = 9; y < 14; y++) for (let x = 6; x < 10; x++) p.set(x, y, s[0])
    const o = used ? ORB.used : ORB.lit
    for (const [x, y, c] of [[7, 10, 3], [8, 10, 2], [6, 11, 2], [7, 11, 2], [8, 11, 2], [9, 11, 1], [7, 12, 1], [8, 12, 1], [6, 12, 1]] as const) p.set(x, y, o[c])
    return p.toCanvas()
  })
  return { img, ax: 8, ay: 19 }
}
/** A rolling boulder, 16×16, in 8 turns of its crack marks; `turn` is how far it has rolled, in radians. */
export function boulderFrame(theme: Theme, turn: number): HTMLCanvasElement {
  const f = ((Math.floor(turn / (Math.PI / 4)) % 8) + 8) % 8
  return cached(`boulder:${theme}:${f}`, () => {
    const p = new Pix(16, 16)
    const r = TONES[theme].rock.map(hex)
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const nx = (x + 0.5 - 8) / 7
        const ny = (y + 0.5 - 8) / 7
        const d = nx * nx + ny * ny
        if (d > 1) continue
        const nz = Math.sqrt(1 - d)
        const lit = -nx * 0.5 - ny * 0.6 + nz * 0.62
        p.set(x, y, lit > 0.95 ? r[4] : lit > 0.62 ? r[3] : lit > 0.25 ? r[2] : r[1])
      }
    // two crack marks turning round the middle as it rolls
    const a = (f / 8) * Math.PI * 2
    for (const [off, len] of [[0, 4], [2.4, 3]] as const) {
      for (let i = 0; i < len; i++) {
        const rr = 2 + i
        const x = Math.round(8 + Math.cos(a + off + i * 0.18) * rr)
        const y = Math.round(8 + Math.sin(a + off + i * 0.18) * rr * 0.9)
        p.set(x, y, r[1])
        if (i === 0) p.set(x + 1, y + 1, r[3])
      }
    }
    outline(p)
    return p.toCanvas()
  })
}
/** Draw a rolling boulder standing on (x, y) with its shadow; `turn` in radians (distance / radius). */
export function drawBoulder(g: CanvasRenderingContext2D, x: number, y: number, turn: number, theme: Theme) {
  shadow(g, x, y + 1, 14)
  g.drawImage(boulderFrame(theme, turn), Math.round(x - 8), Math.round(y - 15))
}

// ---------- props baked into the floor: rocks, torches, crystals, spires, pines ----------
/** A rock: two or three lumps of the place's own rock, lit from the top left, with its accent. */
export function rockArt(theme: Theme): Art {
  const img = cached(`rock:${theme}`, () => {
    const p = new Pix(18, 15)
    const T = TONES[theme]
    const r = T.rock.map(hex)
    const lumps = [
      [7.5, 8.5, 6.5, 5.5],
      [12, 10, 4.2, 3.6],
      [4, 11, 3.4, 2.8],
    ]
    for (let y = 0; y < 15; y++)
      for (let x = 0; x < 18; x++) {
        let best = -1
        let lit = 0
        for (const [cx, cy, rx, ry] of lumps) {
          const nx = (x + 0.5 - cx) / rx
          const ny = (y + 0.5 - cy) / ry
          const d = nx * nx + ny * ny
          if (d > 1) continue
          const nz = Math.sqrt(1 - d)
          const z = nz * ry
          if (z > best) {
            best = z
            lit = -nx * 0.55 - ny * 0.62 + nz * 0.58
          }
        }
        if (best < 0) continue
        p.set(x, y, lit > 0.92 ? r[4] : lit > 0.6 ? r[3] : lit > 0.2 ? r[2] : r[1])
      }
    // a crack across the big lump
    for (const [x, y] of [[9, 7], [10, 8], [10, 9], [11, 10]]) if (p.alpha(x, y)) p.set(x, y, r[1])
    const a = ACCENT[T.accent].map(hex)
    if (T.accent === 'snow') {
      // snow on the tops
      for (let x = 0; x < 18; x++)
        for (let y = 0; y < 15; y++)
          if (p.alpha(x, y)) {
            for (let k = 0; k < (x > 3 && x < 12 ? 2 : 1); k++) if (p.alpha(x, y + k)) p.set(x, y + k, k ? a[2] : a[3])
            break
          }
    } else if (T.accent === 'moss' || T.accent === 'weed') {
      for (const [x, y, c] of [[5, 4, 2], [6, 3, 3], [7, 3, 3], [8, 3, 2], [9, 4, 1], [4, 5, 1], [6, 4, 2], [7, 4, 2]] as const) if (p.alpha(x, y)) p.set(x, y, a[c])
    } else if (T.accent === 'ember') {
      for (const [x, y, c] of [[9, 7, 2], [10, 8, 3], [10, 9, 2], [11, 10, 1]] as const) p.set(x, y, a[c])
    }
    outline(p)
    // its shadow, to the lower right
    const out = p.toCanvas()
    const c = document.createElement('canvas')
    c.width = 19
    c.height = 16
    const g = c.getContext('2d')!
    shadow(g, 10, 15, 16)
    g.drawImage(out, 0, 0)
    return c
  })
  return { img, ax: 9, ay: 14 }
}
const FLAME = { r: '#a8301a', o: '#f08a2a', Y: '#ffd060', y: '#fff6c8' }
const FLAMES = [
  ['..r..', '..o..', '.roo.', '.oYo.', 'roYYo', 'oYyYo', 'oYyYo', '.oYo.'],
  ['.r...', '.o...', '.oo..', '.oYo.', 'roYYr', 'oYyYo', 'oYyYo', '.oYo.'],
  ['...r.', '...o.', '..oo.', '.oYo.', 'roYYo', 'oYyYo', 'oYyYo', '.oYo.'],
]
/** A torch's flame, one of three calm frames (5×8); the bottom sits on the bowl. */
export function flameFrame(i: number) {
  const f = ((i % 3) + 3) % 3
  return cached(`flame:${f}`, () => tpl(FLAMES[f], FLAME))
}
const TORCH = [
  'kIIIIIIk',
  '.kiiiik.',
  '..kiik..',
  '...wW...',
  '..kwWk..',
  '..kwWk..',
  '..kwWk..',
  '..kwWk..',
  '..kwWk..',
  '..kwWk..',
  '.kwwWWk.',
  '.kkkkkk.',
]
/**
 * A standing torch: an iron bowl on a wooden post, with the foot of its flame. In play the whole
 * flame is drawn over it each frame (`flameFrame`, at the torch's top left + (1, 1)), so the tip
 * can lean without leaving a second tip behind in the floor.
 */
export function torchArt(): Art {
  const img = cached('torch', () => {
    const c = document.createElement('canvas')
    c.width = 8
    c.height = 20
    const g = c.getContext('2d')!
    g.drawImage(tpl(TORCH, { k: '#2a2220', I: '#7a7068', i: '#4e4640', w: '#9a6a40', W: '#5e3e22' }), 0, 8)
    g.drawImage(flameFrame(0), 0, 4, 5, 4, 1, 5, 5, 4)
    return c
  })
  return { img, ax: 4, ay: 19 }
}
const CRYSTAL = ramp('#1c3e6e', '#2e74b4', '#4aa6e0', '#8ad6f8', '#e0f8ff')
/** A cluster of three glowing crystals, faceted: a lit left face, a shaded right face. */
export function crystalArt(): Art {
  const img = cached('crystal', () => {
    const p = new Pix(14, 18)
    const prism = (cx: number, base: number, h: number, w: number) => {
      for (let y = 0; y < h; y++) {
        const top = y < w ? y : w // a pointed tip
        for (let x = -top; x <= top; x++) {
          if (Math.abs(x) > w) continue
          const c = x < 0 ? (x === -top ? CRYSTAL[3] : CRYSTAL[3]) : x === 0 ? CRYSTAL[4] : x === top ? CRYSTAL[1] : CRYSTAL[2]
          p.set(cx + x, base - h + y + 1, c)
        }
      }
    }
    prism(4, 16, 8, 2)
    prism(10, 16, 10, 2)
    prism(7, 15, 14, 2)
    // the facet line down the tall one
    for (let y = 6; y < 14; y++) if (y % 4 === 0) p.set(6, y, CRYSTAL[4])
    outline(p)
    return p.toCanvas()
  })
  return { img, ax: 7, ay: 16 }
}
/** A stalagmite (the caves' and the crater's tall prop): a banded cone of the place's rock. */
export function spireArt(theme: Theme): Art {
  const img = cached(`spire:${theme}`, () => {
    const p = new Pix(16, 26)
    const r = TONES[theme].rock.map(hex)
    // a lumpy cone, wide at the foot, with darker rings where it grew in layers
    for (let y = 0; y < 26; y++) {
      const k = y / 25
      const half = 1.2 + Math.pow(k, 1.15) * 6.2 + Math.sin(y * 1.3) * 0.45
      for (let x = 0; x < 16; x++) {
        const nx = (x + 0.5 - 8) / half
        if (Math.abs(nx) > 1) continue
        const ring = y % 7 === 5 && y > 3
        const lit = -nx * 0.85 + (ring ? -0.45 : 0) + (k < 0.2 ? 0.2 : 0)
        p.set(x, y, lit > 0.55 ? r[4] : lit > 0.08 ? r[3] : lit > -0.45 ? r[2] : r[1])
      }
    }
    if (TONES[theme].accent === 'ember') for (const [x, y] of [[9, 12], [9, 13], [10, 14], [9, 19], [8, 20]]) p.set(x, y, hex(ACCENT.ember[2]))
    if (TONES[theme].accent === 'weed') for (const [x, y] of [[6, 22], [5, 23], [7, 23], [4, 24]]) p.set(x, y, hex(ACCENT.weed[2]))
    outline(p)
    const c = document.createElement('canvas')
    c.width = 18
    c.height = 28
    const g = c.getContext('2d')!
    shadow(g, 9, 27, 16)
    g.drawImage(p.toCanvas(), 1, 1)
    return c
  })
  return { img, ax: 9, ay: 26 }
}
const PINE = { green: ramp('#123828', '#1e5238', '#2e6e48', '#44905a'), snow: ramp('#6e88b4', '#b8cce6', '#e6f0fa', '#ffffff'), bark: ramp('#2e1c10', '#4e3220', '#6e4a30') }
/** A snowy pine for the ice caves: three tiers of branches, snow along the top of each. */
export function pineArt(): Art {
  const img = cached('pine', () => {
    const p = new Pix(26, 36)
    for (let y = 28; y < 35; y++) {
      p.set(12, y, PINE.bark[2])
      p.set(13, y, PINE.bark[1])
    }
    const tiers = [
      [13, 2, 13, 6],
      [13, 10, 21, 9],
      [13, 17, 28, 11],
    ]
    for (const [cx, top, bottom, half] of tiers)
      for (let y = top; y <= bottom; y++) {
        const k = (y - top) / (bottom - top)
        const w = Math.round(1 + k * half)
        for (let x = cx - w; x <= cx + w; x++) {
          const edge = y === bottom || Math.abs(x - cx) === w
          const lit = x < cx
          let c = lit ? PINE.green[3] : PINE.green[2]
          if (edge) c = PINE.green[1]
          // snow along the top of the tier, more on the left (lit) side
          const snowDepth = (lit ? 2 : 1) + (hash2(x, top, 7) < 0.4 ? 1 : 0)
          if (y - top < snowDepth + Math.abs(x - cx) * 0.7 * k && y < bottom - 1) c = lit ? PINE.snow[3] : PINE.snow[2]
          p.set(x, y, c)
        }
      }
    outline(p)
    const c = document.createElement('canvas')
    c.width = 26
    c.height = 37
    const g = c.getContext('2d')!
    shadow(g, 13, 36, 18)
    g.drawImage(p.toCanvas(), 0, 0)
    return c
  })
  return { img, ax: 13, ay: 34 }
}

// ---------- the cage ----------
/**
 * The cage a Pokémon is held in (2026-11-30): iron bars on a stone slab in the caves, poles of the
 * woods' own wood lashed with rope outdoors. Each ramp runs light, mid, dark; the dark is the outline.
 */
export interface CageTones {
  wood: boolean
  bar: [string, string, string]
  base: [string, string, string]
  rope?: [string, string]
  snow?: string // the snowy woods: snow along the top beam
}
const CAGES: Record<Theme, CageTones> = {
  cave: { wood: false, bar: ['#c8d4de', '#7a8a9a', '#26303c'], base: ['#7c96ae', '#587088', '#1c2838'] },
  forest: { wood: true, bar: ['#b07c4c', '#7a5232', '#3c2a1c'], base: ['#9a7048', '#6a4a2c', '#2a1e14'], rope: ['#ecdcac', '#a8946a'] },
  ice: { wood: false, bar: ['#eef4fc', '#94acc8', '#2c3e5e'], base: ['#98b8e2', '#6a8cc2', '#22345a'] },
  volcano: { wood: false, bar: ['#c0a090', '#76605a', '#1e1418'], base: ['#745650', '#56403e', '#180e12'] },
  meadow: { wood: true, bar: ['#b47e4c', '#7a5232', '#3c2a1c'], base: ['#9a7048', '#6a4a2c', '#2a1e14'], rope: ['#ecdcac', '#a8946a'] },
  snowwood: { wood: true, bar: ['#a88a6e', '#6e5646', '#3a2c24'], base: ['#8a7058', '#5e4a3c', '#2c2018'], rope: ['#ecdcc0', '#9a8a68'], snow: '#f8fbfd' },
  shore: { wood: true, bar: ['#d0a26a', '#8c5f3a', '#42291a'], base: ['#b08458', '#7a5232', '#42291a'], rope: ['#f2e2b2', '#a88c58'] },
  ruins: { wood: false, bar: ['#c8ccb8', '#7e8676', '#262c26'], base: ['#8a9484', '#646e62', '#1e2420'] },
  tower: { wood: false, bar: ['#dce2ea', '#808a98', '#1e2430'], base: ['#76808e', '#525c6c', '#14181e'] },
  reef: { wood: false, bar: ['#f8d0d8', '#c07890', '#3c1c36'], base: ['#a8507a', '#7c3a62', '#2a1426'] },
}
export const cageTones = (theme: Theme) => CAGES[theme]
/** A cage's box in view pixels: the front face from Ft to Fb, the back face and roof D px higher. */
export interface CageBox {
  L: number
  R: number
  W: number
  D: number
  Ft: number
  Fb: number
  Bt: number
  Bb: number
}
export function cageBox(px: number, py: number, body: { l: number; r: number; t: number }): CageBox {
  const hw = Math.max(9, Math.min(20, Math.max(-body.l, body.r) + 3))
  const D = 5
  const Fb = py + 3
  const Ft = Fb - Math.max(18, Math.min(44, -body.t + 7))
  return { L: px - hw, R: px + hw, W: 2 * hw, D, Ft, Fb, Bt: Ft - D, Bb: Fb - D }
}
function rect(g: CanvasRenderingContext2D, c: string, x: number, y: number, w: number, h: number) {
  g.fillStyle = c
  g.fillRect(x, y, w, h)
}
/** What sits behind the Pokémon: the shadow, the slab or planks, and the back face in shade. */
export function drawCageBack(g: CanvasRenderingContext2D, b: CageBox, theme: Theme) {
  const C = CAGES[theme]
  const { L, R, W, Fb, Bt, Bb } = b
  // a soft shadow under the whole cage
  g.fillStyle = 'rgba(20,12,24,0.25)'
  g.fillRect(L - 1, Fb + 4, W + 4, 2)
  g.fillRect(L + 1, Fb + 6, W, 1)
  // the floor of the cage, with its front edge
  rect(g, C.base[2], L - 2, Bb - 1, W + 4, Fb - Bb + 6)
  rect(g, C.base[1], L - 1, Bb, W + 2, Fb - Bb + 2)
  if (C.wood) for (let x = L + 4; x < R - 1; x += 6) rect(g, C.base[2], x, Bb, 1, Fb - Bb + 2)
  else for (let x = L + 3; x < R - 2; x += 7) rect(g, C.base[0], x, Bb + 1, 2, 1) // worn stone
  rect(g, C.base[0], L - 1, Fb + 2, W + 2, 1)
  rect(g, C.base[1], L - 1, Fb + 3, W + 2, 1)
  // the back face: its beam, posts and bars, seen between the front bars
  rect(g, C.bar[2], L, Bt, W, 2)
  for (const x of [L, R - 1]) rect(g, C.bar[2], x, Bt, 1, Bb - Bt)
  for (let x = L + 4; x < R - 2; x += 5) rect(g, C.bar[2], x, Bt + 2, 1, Bb - Bt - 2)
}
/**
 * What sits in front of the Pokémon: the roof, the front bars (k from 0 shut to 1, slid up into
 * the beam), the rails, the corner posts, rivets or rope, and snow on the snowy woods' cage.
 */
export function drawCageFront(g: CanvasRenderingContext2D, b: CageBox, theme: Theme, k: number) {
  const C = CAGES[theme]
  const { L, R, W, D, Ft, Fb, Bt } = b
  // the roof: bars running back from the front beam
  rect(g, C.bar[2], L - 2, Bt - 1, W + 4, D + 1)
  rect(g, C.bar[1], L - 1, Bt, W + 2, D)
  for (let x = L + 2; x < R - 2; x += 5) rect(g, C.bar[0], x, Bt, 1, D)
  // the front bars, each a little cylinder (a lit left side, a mid right side) with room between
  // them to see who is inside
  const barTop = Ft + 3
  const barBottom = Math.round(Fb - 2 - (Fb - 2 - barTop) * k)
  if (barBottom > barTop)
    for (let x = L + 2; x < R - 2; x += 5) {
      rect(g, C.bar[0], x, barTop, 1, barBottom - barTop)
      rect(g, C.bar[1], x + 1, barTop, 1, barBottom - barTop)
      if (k > 0) rect(g, C.bar[2], x, barBottom - 1, 2, 1)
    }
  // the top beam and the bottom rail
  for (const y of [Ft - 1, Fb - 2]) {
    rect(g, C.bar[2], L - 2, y, W + 4, 4)
    rect(g, C.bar[0], L - 1, y + 1, W + 2, 1)
    rect(g, C.bar[1], L - 1, y + 2, W + 2, 1)
  }
  // the front corner posts, from the roof to the slab
  for (const x of [L - 1, R - 1]) {
    rect(g, C.bar[2], x - 1, Bt - 1, 4, Fb - Bt + 3)
    rect(g, C.bar[0], x, Bt, 1, Fb - Bt + 1)
    rect(g, C.bar[1], x + 1, Bt, 1, Fb - Bt + 1)
  }
  if (!C.wood)
    // rivets where the rails meet the posts
    for (const x of [L - 1, R - 1]) for (const y of [Ft, Fb - 1]) rect(g, C.bar[0], x + 1, y, 1, 1)
  if (C.snow) {
    rect(g, C.snow, L - 2, Bt - 2, W + 4, 2)
    for (let x = L + 1; x < R - 1; x += 7) rect(g, C.snow, x, Bt, 2, 1)
  }
  if (C.rope)
    for (const x of [L - 1, R - 1])
      for (const y of [Ft, Fb - 1]) {
        rect(g, C.rope[1], x - 1, y, 4, 2)
        rect(g, C.rope[0], x - 1, y, 4, 1)
      }
}
/** The brass padlock on the bottom rail; `drop` 0 hanging, up to 1 fallen away. */
export function drawCageLock(g: CanvasRenderingContext2D, px: number, Fb: number, drop: number) {
  g.globalAlpha = 1 - drop
  const lx = px - 2
  const ly = Fb - 3 + Math.round(drop * 5)
  rect(g, '#6a4410', lx + 1, ly - 2, 3, 1)
  rect(g, '#6a4410', lx + 1, ly - 1, 1, 1)
  rect(g, '#6a4410', lx + 3, ly - 1, 1, 1)
  rect(g, '#6a4410', lx, ly, 5, 5)
  rect(g, '#f8d060', lx + 1, ly + 1, 3, 3)
  rect(g, '#fff0a0', lx + 1, ly + 1, 1, 1)
  rect(g, '#c89838', lx + 1, ly + 3, 3, 1)
  rect(g, '#6a4410', lx + 2, ly + 2, 1, 2)
  g.globalAlpha = 1
}

// ---------- the ground's life: water, lava, slick ice, flooding ----------
/** Slick ice over one tile; `edges` marks the sides with no slick neighbour (1 up, 2 right, 4 down, 8 left). */
export function slickTile(edges: number): HTMLCanvasElement {
  return cached(`slick:${edges}`, () => {
    const p = new Pix(16, 16)
    const fill: RGB = [150, 214, 250]
    const rim: RGB = [236, 250, 255]
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const top = edges & 1 && y === 0
        const right = edges & 2 && x === 15
        const down = edges & 4 && y === 15
        const left = edges & 8 && x === 0
        if ((top || left) && !(right || down)) p.set(x, y, rim, 220)
        else if (right || down) p.set(x, y, [70, 130, 190], 170)
        else p.set(x, y, fill, 105)
      }
    // reflections: two diagonal streaks
    for (const [x0, y0, n] of [[2, 6, 4], [8, 13, 5]])
      for (let i = 0; i < n; i++) p.set(x0 + i, y0 - i, [255, 255, 255], 210)
    return p.toCanvas()
  })
}
/**
 * The ground's slow motion, drawn each frame over water and lava in view: drifting glints on
 * water (each fades in, slides a few pixels and fades out over about four seconds) and slow
 * bright swells with a rare rising ember on lava. `isWater(tx, ty)` says which tiles to touch.
 */
export function drawLiquidLife(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, cx: number, cy: number, isWater: (tx: number, ty: number) => boolean, lava: boolean, time: number) {
  for (let ty = y0; ty <= y1; ty++)
    for (let tx = x0; tx <= x1; tx++) {
      if (!isWater(tx, ty)) continue
      const inner = isWater(tx - 1, ty) && isWater(tx + 1, ty) && isWater(tx, ty - 1) && isWater(tx, ty + 1)
      const px = tx * 16 - cx
      const py = ty * 16 - cy
      const h = hash2(tx, ty, 77)
      if (lava) {
        // a slow swell: a bright patch that brightens and fades on its own beat
        const k = 0.5 + 0.5 * Math.sin(time * 0.7 + h * 9)
        g.globalAlpha = 0.25 + 0.45 * k
        g.fillStyle = '#ffe07a'
        g.fillRect(px + 3 + Math.floor(h * 7), py + 4 + Math.floor(hash2(tx, ty, 3) * 7), 3, 1)
        g.fillRect(px + 4 + Math.floor(h * 7), py + 5 + Math.floor(hash2(tx, ty, 3) * 7), 1, 1)
        // now and then an ember rises and fades
        if (inner && h < 0.35) {
          const ph = (time * 0.35 + h * 7) % 1
          g.globalAlpha = Math.sin(ph * Math.PI) * 0.8
          g.fillStyle = '#ffb040'
          g.fillRect(px + 6 + Math.round(Math.sin(ph * 5 + h * 20) * 2), py + 10 - Math.round(ph * 12), 1, 1)
        }
        g.globalAlpha = 1
        continue
      }
      if (!inner && h > 0.5) continue
      // a glint: a short pale dash drifting east, fading in and out (never a flash)
      const ph = (time * 0.24 + h * 5) % 1
      const a = Math.sin(ph * Math.PI)
      g.globalAlpha = a * a * 0.75
      g.fillStyle = '#e8f8ff'
      const gx = px + 2 + Math.floor(hash2(tx, ty, 5) * 6) + Math.round(ph * 5)
      const gy = py + 3 + Math.floor(hash2(tx, ty, 6) * 10)
      g.fillRect(gx, gy, 3, 1)
      if (h < 0.3) g.fillRect(gx + 1, gy - 1, 1, 1)
      g.globalAlpha = 1
    }
}
const WET = new WeakMap<object, HTMLCanvasElement>()
/**
 * A Flooded floor's shallow water as one see-through layer the size of the map: soft rounded
 * edges and a pale rim, so the flood reads as water lying on the floor rather than blue squares.
 * Built once per map; `wet(tx, ty)` says which tiles are flooded.
 */
export function wetLayer(owner: object, w: number, h: number, wet: (tx: number, ty: number) => boolean): HTMLCanvasElement {
  let c = WET.get(owner)
  if (c) return c
  c = document.createElement('canvas')
  c.width = w * 16
  c.height = h * 16
  const g = c.getContext('2d')!
  const img = g.createImageData(c.width, c.height)
  const d = img.data
  for (let ty = 0; ty < h; ty++)
    for (let tx = 0; tx < w; tx++) {
      if (!wet(tx, ty)) continue
      const n = [wet(tx, ty - 1), wet(tx + 1, ty), wet(tx, ty + 1), wet(tx - 1, ty)]
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++) {
          // distance to the flood's edge inside this tile (the open sides only)
          let e = 99
          if (!n[0]) e = Math.min(e, y)
          if (!n[1]) e = Math.min(e, 15 - x)
          if (!n[2]) e = Math.min(e, 15 - y)
          if (!n[3]) e = Math.min(e, x)
          // round the outside corners
          const cxd = !n[3] && x < 3 ? 3 - x : !n[1] && x > 12 ? x - 12 : 0
          const cyd = !n[0] && y < 3 ? 3 - y : !n[2] && y > 12 ? y - 12 : 0
          if (cxd && cyd && cxd * cxd + cyd * cyd > 9) continue
          const i = ((ty * 16 + y) * c.width + tx * 16 + x) * 4
          const rim = e === 0 || (cxd && cyd && cxd * cxd + cyd * cyd > 4)
          // clear teal shallows (the floor shows through, tinted), deeper away from the edge
          d[i] = rim ? 196 : e < 3 ? 52 : 34
          d[i + 1] = rim ? 238 : e < 3 ? 158 : 136
          d[i + 2] = rim ? 246 : e < 3 ? 190 : 176
          d[i + 3] = rim ? 150 : e < 3 ? 84 : 104
        }
    }
  g.putImageData(img, 0, 0)
  WET.set(owner, c)
  return c
}

// ---------- run items, for Kecleon's shop and the items box (2026-12-01) ----------
// The Oran Berry has PokéAPI's icon in public/items; these three are painted here at the same size
// (16×16), lit from the top left and ringed in their own darkest tone.
const ITEM_TONES = {
  sitrus: ramp('#7a5a08', '#c89a18', '#f0cc38', '#fff09a'),
  leaf: ramp('#1e5a24', '#3a8a34', '#66b84a'),
  glass: ramp('#3a2a6a', '#6a58b8', '#a898e8', '#e8e2ff'),
  potion: ramp('#5a1a4a', '#a8307a', '#e05aa8', '#ffb0dc'),
  cap: ramp('#4a3010', '#8a6020', '#c89848'),
  seed: ramp('#4a2a10', '#8a5424', '#c88a3c', '#f0c070'),
}
/** A round body shaded from the top left: tone 0 is the darkest, the last the highlight. */
function roundBody(p: Pix, cx: number, cy: number, rx: number, ry: number, tones: RGB[]) {
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) {
      const u = (x + 0.5 - cx) / rx
      const v = (y + 0.5 - cy) / ry
      const d = u * u + v * v
      if (d > 1) continue
      const lit = -0.62 * u - 0.78 * v + 0.35 * (1 - d) // toward the top left, brighter in the middle
      const i = lit > 0.62 ? tones.length - 1 : lit > 0.18 ? tones.length - 2 : lit > -0.35 ? tones.length - 3 : Math.max(0, tones.length - 4)
      p.set(x, y, tones[i])
    }
}
export type RunItem = 'oran' | 'sitrus' | 'elixir' | 'seed'
const itemUrls = new Map<string, string>()
/** A run item's icon as an image address (the Oran Berry is PokéAPI's own). */
export function runItemIcon(id: RunItem, base: string): string {
  if (id === 'oran') return `${base}items/oran-berry.png`
  let url = itemUrls.get(id)
  if (url) return url
  const p = new Pix(16, 16)
  const T = ITEM_TONES
  if (id === 'sitrus') {
    // a yellow berry with a pale ridge down it and two leaves on top
    roundBody(p, 8, 9.5, 5.6, 5.2, T.sitrus)
    for (let y = 6; y < 14; y++) p.set(8, y, T.sitrus[y < 9 ? 3 : 2])
    for (const [x, y, t] of [[7, 3, 2], [8, 3, 1], [6, 2, 2], [7, 2, 1], [9, 3, 2], [10, 2, 1], [11, 2, 2], [8, 4, 1]] as const) p.set(x, y, T.leaf[t])
  } else if (id === 'elixir') {
    // a squat glass bottle of pink medicine with a cork
    for (let y = 7; y < 15; y++)
      for (let x = 4; x < 12; x++) {
        const corner = (y === 7 || y === 14) && (x === 4 || x === 11)
        if (corner) continue
        const tone = y < 9 ? T.glass[2] : x === 5 ? T.potion[3] : x > 9 ? T.potion[1] : T.potion[2]
        p.set(x, y, tone)
      }
    for (let y = 4; y < 7; y++) for (let x = 6; x < 10; x++) p.set(x, y, x === 6 ? T.glass[3] : T.glass[2])
    for (let x = 6; x < 10; x++) (p.set(x, 2, T.cap[2]), p.set(x, 3, T.cap[1]))
    p.set(6, 9, T.potion[3])
    p.set(6, 10, T.glass[3])
  } else {
    // the Reviver Seed: a golden seed with a green sprout
    roundBody(p, 8, 10, 4.6, 4.2, T.seed)
    for (const [x, y, t] of [[8, 5, 1], [8, 4, 1], [9, 3, 2], [10, 3, 2], [7, 3, 2], [6, 2, 1], [11, 2, 1]] as const) p.set(x, y, T.leaf[t])
  }
  outline(p)
  url = p.toCanvas().toDataURL()
  itemUrls.set(id, url)
  return url
}
