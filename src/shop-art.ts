// Kecleon's shop on the island, painted pixel by pixel in the house style: lit from the top left,
// a few clean tones per material, every shape outlined in the darkest tone of its own colour, no
// dithering and never flat black. It is the same shopkeeper as the dungeon's stall (src/dungeon/
// art.ts `shopRug`, `shopStall`), so the awning keeps the green and cream stripes and the counter
// the same wood. The dungeon builds separately, so none of that is imported: this is its own copy.
//
// `plan()` holds every measurement. The painter and the HTML that lays the goods over it both read
// the same numbers, so the goods always stand on the boards at any width and any HUD scale.
import { Pix, RGB, hash2, hex } from './pixel'

const ramp = (...t: string[]) => t.map(hex)
/** The back wall's planks. */
const WALL = ramp('#2e1c10', '#4a2e18', '#5e3c22', '#744e2c')
/** The counter, the shelves and the sign, all one wood. */
const WOOD = ramp('#3e2410', '#6e4420', '#9a6432', '#c48a4c', '#e2b070')
const GREEN = ramp('#1a4a26', '#2e7a3c', '#48a454', '#72c86e')
const CREAM = ramp('#8a7a58', '#d8ccaa', '#f4ecd2', '#fffaf0')
// the stock standing about the place: duller than anything for sale, so nothing invites a tap
const BOX = ramp('#3a2a16', '#6a5230', '#8a6e42', '#a88a58')
const SACK = ramp('#4a4028', '#8a7a58', '#a89470', '#c4b08a')
const JAR = ramp('#1a342c', '#2f5c4c', '#44806a', '#60a084')
const GLASS = ramp('#1e2e38', '#36505e', '#466676', '#5c8290')
const IRON = ramp('#22222a', '#3c3c48', '#54545e')
/** The Poké Ball on the shop's sign: the one glyph that reads at this size. */
const BALL = { red: ramp('#6c1418', '#b02020', '#e03838', '#f87070'), pale: ramp('#8a8a8a', '#c8c8c8', '#f0f0f0', '#ffffff'), ink: hex('#2a1a14') }

export interface Plan {
  h: number
  awning: number
  /** How big a good on the shelf is. */
  good: number
  gap: number
  /** Space inside the cabinet before the first good. */
  pad: number
  /** How tall a price tag is. */
  tag: number
  /** The cabinet's outer left edge. Kecleon and the sign have everything to the left of it. */
  cabX0: number
  /** The top of each board: the upper one, then the lower one. */
  boards: [number, number]
  counter: number
  feet: number
  kecX: number
  /** How many goods stand on each board. */
  rows: [number, number]
  /** The most a board holds. */
  per: number
}

/**
 * Every measurement, from the window's size and how many goods there are. A short list stands on
 * the lower board alone, nearest the keeper, and the upper board carries the shop's own stock.
 */
export function plan(compact: boolean, n: number): Plan {
  const awning = compact ? 8 : 13
  const good = compact ? 18 : 24
  const gap = compact ? 7 : 8
  const pad = compact ? 4 : 7
  const tag = compact ? 8 : 9
  const cabX0 = compact ? 56 : 88
  const per = 5
  const b1 = awning + good + 4
  const b2 = b1 + good + tag + (compact ? 8 : 10)
  const counter = b2 + tag + (compact ? 5 : 6)
  const rows: [number, number] = n <= per ? [0, n] : [Math.floor(n / 2), Math.ceil(n / 2)]
  return { h: counter + (compact ? 14 : 20), awning, good, gap, pad, tag, cabX0, boards: [b1, b2], counter, feet: counter + 8, kecX: compact ? 30 : 56, rows, per }
}

/** Where the first good on a board starts, and where the board's inside ends. */
export const shelfX = (pl: Plan) => pl.cabX0 + 4 + pl.pad
export const shelfEnd = (w: number, pl: Plan) => w - 5 - pl.pad

const cache = new Map<string, HTMLCanvasElement>()
const cached = (key: string, make: () => HTMLCanvasElement) => {
  let c = cache.get(key)
  if (!c) cache.set(key, (c = make()))
  return c
}
const keyOf = (w: number, pl: Plan) => `${w}:${pl.h}:${pl.good}:${pl.rows[0]}:${pl.rows[1]}:${pl.cabX0}`

// ---------- the shop ----------
/** The back of the shop: the awning, the plank wall, the sign, the cabinet and the stock. */
export function shopBack(w: number, pl: Plan) {
  return cached(`back:${keyOf(w, pl)}`, () => {
    const p = new Pix(w, pl.h)
    wall(p, w, pl.h)
    sign(p, 6, pl.cabX0 - 14, pl.awning + 4, pl.awning + 36)
    cabinet(p, w, pl)
    cornerStock(p, pl)
    awningArt(p, w, pl.awning)
    return p.toCanvas()
  })
}

/** Upright planks with a seam between them, darker away from the light. */
function wall(p: Pix, w: number, h: number) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const col = Math.floor(x / 12)
      const t = hash2(col, 0, 7)
      const base = t < 0.3 ? 1 : t < 0.75 ? 2 : 3
      const away = (y > h * 0.6 ? 1 : 0) + (x > w * 0.74 ? 1 : 0)
      let i = Math.max(1, base - away)
      if (x % 12 === 0) i = 0
      else if ((y + col * 7) % 23 === 0) i = Math.max(0, i - 1)
      p.set(x, y, WALL[i])
    }
}

/** The striped awning over the whole shop front, with a scalloped lower edge. */
function awningArt(p: Pix, w: number, bottom: number) {
  const body = bottom - 2
  for (let y = 0; y < body; y++)
    for (let x = 0; x < w; x++) {
      const r = Math.floor(x / 6) % 2 === 0 ? GREEN : CREAM
      const lit = y === 0 || y < body * 0.45 ? r.length - 1 : y < body * 0.8 ? 2 : 1
      p.set(x, y, r[Math.min(r.length - 1, lit)])
    }
  for (let x = 0; x < w; x++) {
    const r = Math.floor(x / 6) % 2 === 0 ? GREEN : CREAM
    const k = x % 6
    if (k > 0 && k < 5) p.set(x, body, r[1])
    if (k > 1 && k < 4) p.set(x, body + 1, r[1])
    if (k === 2 || k === 3) p.set(x, body + 2, r[0])
  }
  for (let x = 0; x < w; x++) p.set(x, 0, CREAM[3])
}

/** The shop's sign: a board on two cords with a Poké Ball painted on it. */
function sign(p: Pix, x0: number, x1: number, y0: number, y1: number) {
  if (x1 - x0 < 26 || y1 - y0 < 16) return
  for (const x of [x0 + 8, x1 - 8]) for (let y = 0; y < y0; y++) p.set(x, y, WOOD[0])
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const edge = x === x0 || x === x1 || y === y0 || y === y1
      p.set(x, y, edge ? WOOD[0] : y === y0 + 1 ? WOOD[4] : y >= y1 - 1 ? WOOD[1] : WOOD[2])
    }
  pokeBall(p, (x0 + x1) >> 1, (y0 + y1) >> 1, Math.min(9, (y1 - y0 - 5) >> 1))
}

/** A Poké Ball: red over pale, a dark belt and a button in the middle. */
function pokeBall(p: Pix, cx: number, cy: number, r: number) {
  for (let dy = -r - 1; dy <= r + 1; dy++)
    for (let dx = -r - 1; dx <= r + 1; dx++) {
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d > r + 0.8) continue
      if (d > r - 0.4) {
        p.set(cx + dx, cy + dy, BALL.ink)
        continue
      }
      const belt = Math.abs(dy) <= (r > 7 ? 1 : 0)
      if (belt) {
        p.set(cx + dx, cy + dy, BALL.ink)
        continue
      }
      const side = dy < 0 ? BALL.red : BALL.pale
      const lit = dx < 0 && dy < 0 ? 3 : dx + dy > r * 0.7 ? 1 : 2
      p.set(cx + dx, cy + dy, side[lit])
    }
  const br = r > 7 ? 3 : 2
  for (let dy = -br; dy <= br; dy++)
    for (let dx = -br; dx <= br; dx++) {
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d > br + 0.3) continue
      p.set(cx + dx, cy + dy, d > br - 0.7 ? BALL.ink : BALL.pale[dx < 0 && dy < 0 ? 3 : 2])
    }
}

/** The cabinet on the right: two side posts and two boards, with stock in the space the goods leave. */
function cabinet(p: Pix, w: number, pl: Plan) {
  const x0 = pl.cabX0
  const x1 = w - 1
  for (const x of [x0, x1 - 3])
    for (let y = pl.awning; y < pl.counter; y++)
      for (let d = 0; d < 4; d++) p.set(x + d, y, d === 0 || d === 3 ? WOOD[0] : d === 1 ? WOOD[3] : WOOD[2])
  pl.boards.forEach((y, i) => {
    for (let x = x0; x <= x1; x++) {
      p.set(x, y, WOOD[4])
      p.set(x, y + 1, WOOD[3])
      p.set(x, y + 2, WOOD[2])
      p.set(x, y + 3, WOOD[0])
      for (let d = 4; d < 7; d++) shade(p, x, y + d, d === 4 ? 0.55 : d === 5 ? 0.72 : 0.86)
    }
    // whatever the goods do not use is filled with the shop's own stock, pushed to the back
    const n = pl.rows[i]
    const from = shelfX(pl) + (n ? n * pl.good + n * pl.gap : 0)
    fillStock(p, from, shelfEnd(w, pl), y, pl.good, i * 31 + 5)
  })
}

/** A barrel and a stack of crates behind the counter at the far left, where there is no board. */
function cornerStock(p: Pix, pl: Plan) {
  const right = pl.kecX - 24
  if (right < 30) return
  const base = pl.counter + 2
  crate(p, 17, base, 15, 14)
  crate(p, 18, base - 14, 13, 12)
  crate(p, 19, base - 26, 11, 10)
  barrel(p, 1, base, 28)
}

/** Darken a painted pixel, for a shadow that keeps the colour it falls on. */
function shade(p: Pix, x: number, y: number, k: number) {
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return
  const i = (y * p.w + x) * 4
  if (!p.data[i + 3]) return
  p.data[i] *= k
  p.data[i + 1] *= k
  p.data[i + 2] *= k
}

/** Stand jars, sacks, crates and bottles along a board until the space runs out. */
function fillStock(p: Pix, x0: number, x1: number, y: number, room: number, seed: number) {
  let x = x0 + 2
  let i = 0
  while (x1 - x > 10) {
    const pick = Math.floor(hash2(i, seed, 3) * 4)
    // heights wander, so a row of stock has a silhouette instead of reading as a row of blocks
    const t = 0.58 + hash2(i, seed, 11) * 0.42
    const tall = (f: number) => Math.max(8, Math.round(Math.min(room, room * f) * t))
    if (pick === 0) {
      jar(p, x, y, 11, tall(0.82))
      x += 16
    } else if (pick === 1) {
      sack(p, x, y, 14, tall(0.72))
      x += 20
    } else if (pick === 2) {
      crate(p, x, y, 15, tall(0.62))
      x += 21
    } else {
      bottle(p, x, y, 8, tall(1))
      x += 13
    }
    i++
  }
}

// ---------- the stock ----------
/** A wooden crate. (x, y) is its bottom left. */
function crate(p: Pix, x: number, y: number, w: number, h: number) {
  if (w < 6) return
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++) {
      const edge = dx === 0 || dy === 0 || dx === w - 1 || dy === h - 1
      const band = dy === 2 || dy === h - 3
      p.set(x + dx, y - h + 1 + dy, edge ? BOX[0] : band ? BOX[1] : dy < 2 ? BOX[3] : dx > w - 4 ? BOX[1] : BOX[2])
    }
}
/** A barrel with two iron bands. */
function barrel(p: Pix, x: number, y: number, h: number) {
  const w = 14
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++) {
      const bulge = Math.abs(dy - (h - 1) / 2) / ((h - 1) / 2)
      const inset = Math.round(bulge * 1.6)
      if (dx < inset || dx > w - 1 - inset) continue
      const yy = y - h + 1 + dy
      const edge = dx === inset || dx === w - 1 - inset || dy === 0 || dy === h - 1
      const band = dy === 3 || dy === h - 4
      p.set(x + dx, yy, edge ? BOX[0] : band ? IRON[dx < 5 ? 2 : 1] : dy < 3 ? BOX[3] : dx > w - 5 ? BOX[1] : BOX[2])
    }
}
/** A cloth sack, tied at the neck. */
function sack(p: Pix, x: number, y: number, w: number, h: number) {
  for (let dy = 0; dy < h; dy++) {
    const t = dy / (h - 1)
    const inset = t < 0.3 ? Math.round((0.3 - t) * 12) : 0
    for (let dx = inset; dx < w - inset; dx++) {
      const yy = y - h + 1 + dy
      const edge = dx === inset || dx === w - 1 - inset || dy === h - 1
      p.set(x + dx, yy, edge ? SACK[0] : t < 0.22 ? SACK[1] : dx < w / 3 ? SACK[3] : dx > w - 4 ? SACK[1] : SACK[2])
    }
  }
  for (let dx = 2; dx < w - 2; dx++) p.set(x + dx, y - h + 1 + Math.round(h * 0.26), SACK[0])
}
/** A stoppered jar. */
function jar(p: Pix, x: number, y: number, w: number, h: number) {
  for (let dy = 0; dy < h; dy++) {
    const yy = y - h + 1 + dy
    const neck = dy < 3
    const inset = neck ? 3 : dy === 3 ? 1 : 0
    for (let dx = inset; dx < w - inset; dx++) {
      const edge = dx === inset || dx === w - 1 - inset || dy === h - 1 || dy === 0
      const pal = neck ? SACK : JAR
      p.set(x + dx, yy, edge ? pal[0] : dx < w / 3 ? pal[3] : dx > w - 4 ? pal[1] : pal[2])
    }
  }
}
/** A narrow bottle. */
function bottle(p: Pix, x: number, y: number, w: number, h: number) {
  for (let dy = 0; dy < h; dy++) {
    const yy = y - h + 1 + dy
    const neck = dy < Math.round(h * 0.38)
    const inset = neck ? 2 : 0
    for (let dx = inset; dx < w - inset; dx++) {
      const edge = dx === inset || dx === w - 1 - inset || dy === h - 1 || dy === 0
      p.set(x + dx, yy, edge ? GLASS[0] : dx === inset + 1 ? GLASS[3] : dx > w - 3 ? GLASS[1] : GLASS[2])
    }
  }
}

/** The counter Kecleon stands behind, drawn after him so it passes in front of his body. */
export function shopFront(w: number, pl: Plan) {
  return cached(`front:${keyOf(w, pl)}`, () => {
    const p = new Pix(w, pl.h)
    const c = pl.counter
    for (let x = 0; x < w; x++) {
      p.set(x, c, WOOD[4])
      p.set(x, c + 1, WOOD[4])
      p.set(x, c + 2, WOOD[3])
      p.set(x, c + 3, WOOD[0])
      for (let y = c + 4; y < pl.h; y++) {
        const seam = (x + 3) % 11 === 0
        p.set(x, y, y >= pl.h - 2 ? WOOD[1] : seam ? WOOD[1] : y < c + 6 ? WOOD[3] : WOOD[2])
      }
    }
    return p.toCanvas()
  })
}

// ---------- the island upgrades, which have no item picture of their own ----------
const U: Record<string, RGB> = {
  o: hex('#3e2410'), s: hex('#9a6432'), d: hex('#6e4420'), l: hex('#c48a4c'),
  e: hex('#8a7a58'), w: hex('#f4ecd2'), f: hex('#fffaf0'),
  a: hex('#8a6a32'), b: hex('#d8b468'), c: hex('#f0dca0'),
  r: hex('#a8441c'), y: hex('#f08030'), g: hex('#f8c060'),
  k: hex('#2c4c70'), n: hex('#4e7ca8'), m: hex('#8cbce8'),
}
function tpl(rows: string[], pal: Record<string, RGB>) {
  const p = new Pix(Math.max(...rows.map((r) => r.length)), rows.length)
  rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) {
      const c = pal[r[x]]
      if (c) p.set(x, y, c)
    }
  })
  return p
}
const NEST = [
  '...............',
  '...............',
  '.....eeeee.....',
  '....ewwwwwe....',
  '...ewwfffwwe...',
  '...ewwfffwwe...',
  '...ewwwwwwwe...',
  '....ewwwwwe....',
  '..aaaaaaaaaaa..',
  '.abcbabcbabcba.',
  '.abcbabcbabcba.',
  '.aabcbabcbabaa.',
  '..aaaaaaaaaaa..',
  '...............',
  '...............',
]
const SAND = [
  '...............',
  '......r........',
  '...r.....r.....',
  '..y...y....y...',
  '...y...y..y....',
  '....y...y.y....',
  '...............',
  '.....ggg.......',
  '...ggcccgg.....',
  '..gccccccgg....',
  '.abccccccccba..',
  'abbcccccccccbba',
  'aabbbbbbbbbbbaa',
  '.aaaaaaaaaaaaa.',
  '...............',
]
const PIER = [
  '...............',
  '...............',
  '...............',
  'ooooooooooooooo',
  'ollllllllllllll',
  'osdsdsdsdsdsdso',
  'ossssssssssssso',
  'ooooooooooooooo',
  '..o.......o....',
  '..d.......d....',
  '..d.......d....',
  'mm.d.....m.d.mm',
  'nmmnmmnmmnmmnmm',
  'knnknnknnknnknn',
  'kkkkkkkkkkkkkkk',
]
const BED = [
  '...............',
  '.oo............',
  '.olo...........',
  '.olo..ewwwwe...',
  '.olo.ewffffwe..',
  '.olo..ewwwwe...',
  '.ololmmmmmmmmo.',
  '.ololnnnnnnnno.',
  '.ololnnnnnnnno.',
  '.olokkkkkkkkko.',
  '.oollllllllllo.',
  '..osssssssssso.',
  '..odo.......odo',
  '..odo.......odo',
  '..ooo.......ooo',
]
/** Anything the island builds that has no picture of its own: a crate of materials. */
const CRATE = [
  '...............',
  '...............',
  '..ooooooooooo..',
  '..olllllllllo..',
  '..ossssssssso..',
  '..odddddddddo..',
  '..ossssssssso..',
  '..ossssssssso..',
  '..odddddddddo..',
  '..ossssssssso..',
  '..ooooooooooo..',
  '...............',
  '...............',
  '...............',
  '...............',
]
const UP_ART: Record<string, string[]> = { nest: NEST, warmsand: SAND, longpier: PIER, guestbeds: BED }
const upCache = new Map<string, string>()
/**
 * A picture for an island upgrade, as a data URL. Drawn on a 15×15 grid and doubled to 30×30, so
 * it has the same source resolution as the real item pictures and scales on the shelf the way they do.
 */
export function upgradeIcon(id: string) {
  let u = upCache.get(id)
  if (!u) {
    const src = tpl(UP_ART[id] ?? CRATE, U).toCanvas()
    const c = document.createElement('canvas')
    c.width = src.width * 2
    c.height = src.height * 2
    const g = c.getContext('2d')!
    g.imageSmoothingEnabled = false
    g.drawImage(src, 0, 0, c.width, c.height)
    upCache.set(id, (u = c.toDataURL()))
  }
  return u
}
