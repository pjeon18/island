// The Friend Island's decorations (docs/FRIEND_ISLAND.md): the social set, sold for shells only
// there, and the wish decorations, never sold, that each draw one mythical Pokémon. Painted pixel
// by pixel like decor.ts: lit from the top left, outlined in each object's own darkest tone,
// pastel to sit on the mint lawn under a pink sky, and calm when they move.
import type { DecorArt } from './decor'
import { Pix, hex } from './pixel'
import type { RGB } from './pixel'

export interface FriendDecorDef {
  id: string
  name: string
  price: number // shells; 0 for a wish decoration
  blurb: string
  wish?: string // the mythical whose wish unlocks it
}

export const FRIEND_DECOR: FriendDecorDef[] = [
  { id: 'picnic', name: 'Picnic blanket', price: 120, blurb: 'A checked blanket with a little basket.' },
  { id: 'stringlights', name: 'String lights', price: 180, blurb: 'Small bulbs on a string that glow after dark.' },
  { id: 'paperlanterns', name: 'Paper lanterns', price: 220, blurb: 'Three paper lanterns that glow after dark.' },
  { id: 'longtable', name: 'Long table', price: 240, blurb: 'A wooden table set with tea and a little cake.' },
  { id: 'swing', name: 'Garden swing', price: 260, blurb: 'A wooden swing with a soft pink seat.' },
  { id: 'cloudbench', name: 'Cloud bench', price: 300, blurb: 'A soft bench shaped like a cloud.' },
  { id: 'flowerarch', name: 'Flower arch', price: 350, blurb: 'An arch covered in pink and white flowers.' },
  { id: 'bonfire', name: 'Bonfire', price: 400, blurb: 'Log seats around a fire that burns warm after dark.' },
  { id: 'wishstar', name: 'Wishing star lamp', price: 0, blurb: 'A golden star that glows after dark.', wish: 'Jirachi' },
  { id: 'musicstage', name: 'Music stage', price: 0, blurb: 'A small round stage where notes drift up.', wish: 'Meloetta' },
  { id: 'gracidea', name: 'Gracidea bed', price: 0, blurb: 'A low bed of pink gracidea flowers.', wish: 'Shaymin' },
  { id: 'victoryflag', name: 'Victory flag', price: 0, blurb: 'An orange flag with a V on it.', wish: 'Victini' },
  { id: 'ringarch', name: 'Ring arch', price: 0, blurb: 'A golden ring that shimmers inside.', wish: 'Hoopa' },
  { id: 'timeshrine', name: 'Time shrine', price: 0, blurb: 'A small mossy shrine with a leaf on its doors.', wish: 'Celebi' },
  { id: 'crystalgarden', name: 'Crystal garden', price: 0, blurb: 'Pink and white crystals that catch the light.', wish: 'Diancie' },
]

// ---------------------------------------------------------------------------------------------
// Palettes: each ramp is outline, dark, mid, light, highlight. The outline pass looks a pixel's
// colour up here, so every material is outlined in its own darkest tone.
type Ramp = [RGB, RGB, RGB, RGB, RGB]
const O = 0
const D = 1
const M = 2
const L = 3
const H = 4

const pack = (c: RGB) => (c[0] << 16) | (c[1] << 8) | c[2]
const OUTLINE = new Map<number, RGB>()
function ramp(o: string, d: string, m: string, l: string, h: string): Ramp {
  const r = [o, d, m, l, h].map(hex) as Ramp
  for (const c of r) if (!OUTLINE.has(pack(c))) OUTLINE.set(pack(c), r[0])
  return r
}
const css = (c: RGB) => `rgb(${c[0]}, ${c[1]}, ${c[2]})`
const lum = (c: RGB) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]

const WOOD = ramp('#6b3f2a', '#a8693f', '#c98b5a', '#e2ad7a', '#f4d2a6')
const BARK = ramp('#553220', '#83512f', '#a46b43', '#c48b5c', '#dcae7e')
const GRAIN = ramp('#8a5a36', '#c8925a', '#e3b67c', '#f2d3a0', '#fbe8c4')
const WICKER = ramp('#7a4a22', '#b8793a', '#d89a52', '#ecbd78', '#f8dca0')
const PINK = ramp('#b24e78', '#e27ca0', '#f6a8c2', '#ffcfdd', '#fff0f5')
const ROSE = ramp('#a8385e', '#dc5c8a', '#f585ad', '#ffb3cd', '#ffe3ee')
const CREAM = ramp('#a8865c', '#e5cda5', '#f6e8cb', '#fff6e2', '#fffdf7')
const GOLD = ramp('#8a531a', '#d4932c', '#f4c446', '#ffe27e', '#fff8c8')
const PEACH = ramp('#a4502e', '#ec8f66', '#ffb994', '#ffd9c0', '#fff2e8')
const STONE = ramp('#5d567a', '#958dad', '#b9b2cc', '#d7d1e4', '#efebf6')
const LEAF = ramp('#1f4d35', '#2f6e47', '#43915a', '#62ad62', '#8cca70')
const MOSS = ramp('#3d5a1e', '#5f8a2c', '#84b03e', '#a9cc58', '#cfe486')
const SKY = ramp('#406e9e', '#78a6d6', '#a6cef0', '#d2eaff', '#f2faff')
const LILAC = ramp('#5f4c94', '#9580c8', '#b9a8e6', '#dacffa', '#f3eeff')
const CLOUD = ramp('#b47494', '#ecbfd3', '#f9dfea', '#fff8fb', '#ffffff')
const ORANGE = ramp('#953c12', '#dc6222', '#fa8a3a', '#ffb266', '#ffd59c')
const ROOF = ramp('#4a2630', '#74404a', '#93565a', '#b07068', '#cc9282')
const BERRY = ramp('#8e2236', '#d03a50', '#ee5a68', '#ff8e92', '#ffd0cc')
const SHEER = ramp('#7864a6', '#cdc4ec', '#e8e3fa', '#f8f6ff', '#ffffff')
const TEA = hex('#a8683e')
const TEA_LIGHT = hex('#c88a58')
const SHADOW: RGB = [58, 96, 118]

// ---------------------------------------------------------------------------------------------
// Small pixel tools
const get = (p: Pix, x: number, y: number): RGB | null => {
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) return null
  const i = (y * p.w + x) * 4
  return p.data[i + 3] ? [p.data[i], p.data[i + 1], p.data[i + 2]] : null
}
const solid = (p: Pix, x: number, y: number) => p.alpha(x, y) === 255

/** A straight line, one pixel wide. */
function line(p: Pix, x0: number, y0: number, x1: number, y1: number, c: RGB) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
  for (let i = 0; i <= n; i++) p.set(Math.round(x0 + ((x1 - x0) * i) / (n || 1)), Math.round(y0 + ((y1 - y0) * i) / (n || 1)), c)
}

/** Fill an ellipse; `f` gets the pixel's offset from the centre in -1..1 and picks a colour. */
function oval(p: Pix, cx: number, cy: number, rx: number, ry: number, f: (nx: number, ny: number, x: number, y: number) => RGB | null) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx
      const ny = (y + 0.5 - cy) / ry
      if (nx * nx + ny * ny > 1) continue
      const c = f(nx, ny, x, y)
      if (c) p.set(x, y, c)
    }
}

/** A tone of `r` for a rounded surface facing (nx, ny), lit from the top left. */
function lit(r: Ramp, nx: number, ny: number, bias = 0) {
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
  const k = -0.5 * nx - 0.62 * ny + 0.6 * nz + bias
  return k > 0.78 ? r[H] : k > 0.52 ? r[L] : k > 0.12 ? r[M] : r[D]
}

/** Fill a polygon (pixel centres inside it). */
function poly(p: Pix, pts: [number, number][], f: (x: number, y: number) => RGB | null) {
  const xs = pts.map((q) => q[0])
  const ys = pts.map((q) => q[1])
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
      const px = x + 0.5
      const py = y + 0.5
      let inside = false
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i]
        const [xj, yj] = pts[j]
        if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
      }
      if (!inside) continue
      const c = f(x, y)
      if (c) p.set(x, y, c)
    }
}

/**
 * The outline: every empty pixel touching the shape takes the darkest outline tone of the
 * materials it touches (or `c` for all of it).
 */
function edge(p: Pix, c?: RGB) {
  const pts: [number, number, RGB][] = []
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) {
      if (p.alpha(x, y)) continue
      let best: RGB | null = null
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
        if (!solid(p, x + dx, y + dy)) continue
        const n = get(p, x + dx, y + dy)!
        const o = c ?? OUTLINE.get(pack(n)) ?? ([n[0] * 0.5, n[1] * 0.45, n[2] * 0.55].map(Math.round) as RGB)
        if (!best || lum(o) < lum(best)) best = o
      }
      if (best) pts.push([x, y, best])
    }
  for (const [x, y, o] of pts) p.set(x, y, o)
}

/** Copy the painted pixels of `src` onto `dst` at (dx, dy). */
function blit(dst: Pix, src: Pix, dx: number, dy: number) {
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const c = get(src, x, y)
      if (c) dst.set(x + dx, y + dy, c, src.alpha(x, y))
    }
}

/** A soft shadow on the grass, only where nothing is painted yet. */
function shadow(p: Pix, cx: number, cy: number, rx: number, ry: number) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx
      const ny = (y + 0.5 - cy) / ry
      if (nx * nx + ny * ny <= 1 && !p.alpha(x, y) && x >= 0 && x < p.w) p.set(x, y, SHADOW, 72)
    }
}

/** A step darker within the same material (for contact shadows on a surface). */
const RAMPS = [WOOD, BARK, GRAIN, WICKER, PINK, ROSE, CREAM, GOLD, PEACH, STONE, LEAF, MOSS, SKY, LILAC, CLOUD, ORANGE, ROOF, BERRY, SHEER]
function dim(p: Pix, x: number, y: number) {
  const c = get(p, x, y)
  if (!c) return
  for (const r of RAMPS) {
    const i = r.findIndex((t) => pack(t) === pack(c))
    if (i > D) return p.set(x, y, r[i - 1])
    if (i >= 0) return
  }
}

/** Five-petal flower, 3x3 with a centre: [x, y] is its centre. */
function blossom(p: Pix, x: number, y: number, petal: Ramp, centre: RGB) {
  p.set(x, y - 1, petal[L])
  p.set(x - 1, y, petal[L])
  p.set(x + 1, y, petal[M])
  p.set(x, y + 1, petal[M])
  p.set(x + 1, y + 1, petal[D])
  p.set(x, y, centre)
}

// ---------------------------------------------------------------------------------------------
// The social set

/** Flat on the grass (r 0, drawn under everything): pink and cream checks and a wicker basket. */
function picnic(): DecorArt {
  const p = new Pix(30, 20)
  const x0 = 1
  const y0 = 6
  for (let y = y0; y <= 18; y++)
    for (let x = x0; x <= 28; x++) {
      const pinkSq = (Math.floor((x - x0) / 4) + Math.floor((y - y0) / 3)) % 2 === 0
      const hem = y === 18
      const far = y === y0
      p.set(x, y, pinkSq ? (hem ? PINK[D] : far ? PINK[L] : PINK[M]) : hem ? CREAM[D] : far ? CREAM[H] : CREAM[L])
    }
  edge(p, PINK[O])
  // the basket's contact shadow on the cloth
  for (let x = 19; x <= 27; x++) dim(p, x, 11)
  // a wicker basket with a pink napkin, sitting on the far right of the blanket
  const b = new Pix(11, 11)
  for (let x = 1; x <= 9; x++) {
    b.set(x, 5, x < 3 ? WICKER[H] : WICKER[L])
    b.set(x, 6, x === 9 ? WICKER[D] : WICKER[M])
    b.set(x, 7, x === 9 ? WICKER[M] : WICKER[L])
    b.set(x, 8, x === 9 ? WICKER[D] : WICKER[M])
    b.set(x, 9, WICKER[D])
  }
  for (let x = 2; x <= 8; x += 3) {
    b.set(x, 6, WICKER[D])
    b.set(x, 8, WICKER[D])
  }
  // the handle
  for (const [x, y] of [[4, 1], [5, 1], [6, 1], [3, 2], [7, 2], [2, 3], [8, 3], [2, 4], [8, 4]]) b.set(x, y, WICKER[M])
  b.set(4, 1, WICKER[L])
  b.set(3, 2, WICKER[L])
  // the napkin peeking out under the handle
  b.set(4, 4, PINK[L])
  b.set(5, 4, PINK[H])
  b.set(6, 4, PINK[M])
  edge(b, WICKER[O])
  blit(p, b, 17, 0)
  return { img: p.toCanvas(), ax: 15, ay: 19, r: 0 }
}

/** A wooden table with a pink runner, two white teacups and a strawberry cake on a plate. */
function longtable(): DecorArt {
  const p = new Pix(30, 22)
  // the top: a lit far edge, planks, and a pink runner down its length
  for (let x = 1; x <= 28; x++) {
    p.set(x, 9, x < 6 ? WOOD[H] : WOOD[L])
    for (let y = 10; y <= 14; y++) p.set(x, y, WOOD[L])
    p.set(x, 15, WOOD[M])
    p.set(x, 16, WOOD[D])
  }
  for (let x = 3; x <= 26; x++) {
    p.set(x, 11, x < 8 ? PINK[H] : PINK[L])
    p.set(x, 12, PINK[M])
  }
  // the legs, front pair, with the back pair just showing under the apron
  for (let y = 17; y <= 20; y++)
    for (const x of [2, 26]) {
      p.set(x, y, WOOD[M])
      p.set(x + 1, y, WOOD[D])
    }
  for (let y = 17; y <= 18; y++) {
    p.set(6, y, WOOD[D])
    p.set(23, y, WOOD[D])
  }
  edge(p, WOOD[O])
  // a white teacup with a coloured band: rim with tea, band, body, handle on the right
  const cup = (r: Ramp) => {
    const c = new Pix(7, 6)
    c.set(1, 1, SHEER[L])
    c.set(2, 1, TEA)
    c.set(3, 1, TEA_LIGHT)
    c.set(4, 1, SHEER[M])
    for (let x = 1; x <= 4; x++) {
      c.set(x, 2, x === 1 ? r[L] : x === 4 ? r[D] : r[M])
      c.set(x, 3, x === 1 ? SHEER[H] : x === 4 ? SHEER[D] : SHEER[L])
    }
    c.set(5, 2, SHEER[M])
    edge(c, SHEER[O])
    return c
  }
  // the cake: a plate, cream and a pink layer, a strawberry on top
  const k = new Pix(12, 10)
  for (let x = 1; x <= 10; x++) k.set(x, 8, x < 3 ? SHEER[H] : x > 8 ? SHEER[D] : SHEER[L])
  for (let x = 2; x <= 9; x++) k.set(x, 7, x < 4 ? SHEER[H] : SHEER[M])
  for (let x = 3; x <= 8; x++) {
    const right = x === 8
    k.set(x, 3, x < 5 ? CREAM[H] : CREAM[L])
    k.set(x, 4, right ? CREAM[M] : CREAM[L])
    k.set(x, 5, right ? PINK[D] : PINK[M])
    k.set(x, 6, right ? CREAM[D] : CREAM[M])
  }
  k.set(5, 1, BERRY[L])
  k.set(6, 1, BERRY[M])
  k.set(5, 2, BERRY[M])
  k.set(6, 2, BERRY[D])
  edge(k, hex('#9a5a62'))
  // contact shadows on the table top
  for (const x of [4, 5, 6, 7, 22, 23, 24, 25]) dim(p, x, 13)
  for (let x = 11; x <= 20; x++) dim(p, x, 14)
  blit(p, cup(PINK), 3, 8)
  blit(p, cup(SKY), 21, 8)
  blit(p, k, 9, 5)
  shadow(p, 16, 20.5, 12, 1.5)
  return { img: p.toCanvas(), ax: 15, ay: 21, r: 10 }
}

/** A back log and two log stools around a stone fire pit; the flames are drawn live and sway slowly. */
function bonfire(): DecorArt {
  const p = new Pix(32, 18)
  // the log at the back, side on
  const back = new Pix(32, 18)
  for (let x = 9; x <= 22; x++) {
    back.set(x, 2, BARK[L])
    back.set(x, 3, BARK[M])
    back.set(x, 4, BARK[M])
    back.set(x, 5, BARK[D])
  }
  for (const [x, y] of [[12, 3], [13, 3], [18, 4], [19, 4], [16, 3]]) back.set(x, y, BARK[D])
  for (let y = 2; y <= 5; y++) back.set(9, y, y === 2 ? GRAIN[H] : GRAIN[L])
  edge(back, BARK[O])
  blit(p, back, 0, 0)
  // the stone ring and the fire bed inside it
  const pit = new Pix(32, 18)
  oval(pit, 16, 12, 5, 2.3, (_nx, ny) => (ny < -0.2 ? hex('#7a5a64') : hex('#5e4652')))
  // three sticks leaning together
  line(pit, 13, 13, 16, 9, BARK[M])
  line(pit, 19, 13, 16, 9, BARK[D])
  line(pit, 14, 13, 16, 9, BARK[L])
  pit.set(15, 12, hex('#e8803a'))
  pit.set(17, 12, hex('#ffb060'))
  pit.set(16, 13, hex('#e8803a'))
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3
    const sx = Math.round(16 + Math.cos(a) * 6.4 - 1)
    const sy = Math.round(12 + Math.sin(a) * 3 - 0.5)
    if (Math.sin(a) < -0.6 && Math.abs(Math.cos(a)) < 0.5) continue // the back stones hide behind the flame
    pit.set(sx, sy, STONE[L])
    pit.set(sx + 1, sy, STONE[M])
    pit.set(sx, sy + 1, STONE[M])
    pit.set(sx + 1, sy + 1, STONE[D])
  }
  edge(pit, STONE[O])
  blit(p, pit, 0, 0)
  // two round log stools either side, cut face up
  const seat = (x0: number) => {
    const s = new Pix(32, 18)
    for (let y = 10; y <= 14; y++)
      for (let x = x0; x <= x0 + 5; x++) s.set(x, y, x === x0 ? BARK[L] : x === x0 + 5 ? BARK[D] : y === 14 ? BARK[D] : x === x0 + 3 && y === 12 ? BARK[D] : BARK[M])
    oval(s, x0 + 3, 9.6, 3, 1.9, (nx, ny) => {
      const d = nx * nx + ny * ny
      return d < 0.12 ? GRAIN[D] : d < 0.45 ? GRAIN[M] : ny < 0.1 && nx < 0.4 ? GRAIN[H] : GRAIN[L]
    })
    edge(s, BARK[O])
    return s
  }
  blit(p, seat(1), 0, 0)
  blit(p, seat(25), 0, 0)
  shadow(p, 16, 16.4, 13, 1.2)
  const FLAME = ['#e0503a', '#ff9440', '#ffd45e', '#fff2c4']
  return {
    img: p.toCanvas(),
    ax: 16,
    ay: 17,
    r: 12,
    glow: { x: 0, y: -8, r: 32, rgb: '255, 150, 80' },
    live: (g, x, y, t, night) => {
      const bx = x
      const by = y - 5
      const sway = Math.sin(t * 1.5)
      g.globalAlpha = 0.88 + 0.12 * night
      // three nested tongues, each narrowing to a point and leaning with the sway
      const tongue = (col: string, half: number, h: number, dx = 0) => {
        g.fillStyle = col
        for (let r = 0; r < h; r++) {
          const k = r / h
          const w = Math.round(half * Math.pow(1 - k, 0.75))
          const cx = bx + dx + Math.round(sway * k * 1.6)
          g.fillRect(cx - w, by - r, w * 2 + 1, 1)
        }
      }
      const h = 9 + Math.round(Math.sin(t * 2) * 0.9)
      tongue(FLAME[0], 3, h)
      tongue(FLAME[0], 1, 4 + Math.round(Math.sin(t * 1.7 + 1) * 1), -3)
      tongue(FLAME[0], 1, 4 + Math.round(Math.sin(t * 1.9 + 2.5) * 1), 3)
      tongue(FLAME[1], 2, h - 2)
      tongue(FLAME[2], 1, h - 5)
      g.fillStyle = FLAME[3]
      g.fillRect(bx, by - 1, 1, 2)
      // a few embers drift up after dark and fade
      if (night > 0.1)
        for (let i = 0; i < 3; i++) {
          const k = (t / 3.4 + i / 3) % 1
          g.globalAlpha = night * 0.85 * Math.sin(Math.PI * k)
          g.fillStyle = '#ffc27a'
          g.fillRect(bx + (i - 1) * 2 + Math.round(Math.sin(t * 0.9 + i * 2) * 1.5), by - 9 - Math.round(k * 11), 1, 1)
        }
      g.globalAlpha = 1
    },
  }
}

/** Two slim posts and a drooping wire of small glass bulbs; the bulbs light softly at night. */
function stringlights(): DecorArt {
  const p = new Pix(32, 27)
  for (const x of [1, 29]) {
    for (let y = 4; y <= 25; y++) {
      p.set(x, y, WOOD[L])
      p.set(x + 1, y, WOOD[D])
    }
    // a little round cap and a footing
    p.set(x, 2, WOOD[H])
    p.set(x + 1, 2, WOOD[L])
    p.set(x, 3, WOOD[L])
    p.set(x + 1, 3, WOOD[M])
    p.set(x - 1, 25, WOOD[M])
    p.set(x + 2, 25, WOOD[D])
  }
  edge(p, WOOD[O])
  shadow(p, 3, 26, 2.6, 0.9)
  shadow(p, 31, 26, 2.6, 0.9)
  // the wire, sagging between the posts
  const wire = hex('#6a4c6e')
  const sag = (x: number) => Math.round(5 + 7 * (1 - ((x - 15.5) / 12.5) ** 2))
  for (let x = 4; x <= 28; x++) line(p, x - 1, sag(x - 1), x, sag(x), wire)
  const COLS = [PINK, GOLD, SKY, LILAC, PEACH, PINK]
  const BULB_X = [5, 9, 13, 18, 22, 26]
  const bulbs = BULB_X.map((bx, i) => ({ x: bx, y: sag(bx) + 2, r: COLS[i] }))
  // each bulb: a socket, then a round glass drop two wide and three tall
  for (const b of bulbs) {
    p.set(b.x, b.y - 1, hex('#8a7690'))
    p.set(b.x + 1, b.y - 1, hex('#6a4c6e'))
    p.set(b.x, b.y, b.r[H])
    p.set(b.x + 1, b.y, b.r[L])
    p.set(b.x, b.y + 1, b.r[M])
    p.set(b.x + 1, b.y + 1, b.r[D])
    p.set(b.x, b.y + 2, b.r[D])
    p.set(b.x + 1, b.y + 2, b.r[O])
  }
  const GLOW: Record<string, [string, string]> = {}
  const tint = (r: Ramp) => `${Math.min(255, r[M][0] + 30)}, ${Math.min(255, r[M][1] + 30)}, ${Math.min(255, r[M][2] + 30)}`
  for (const b of bulbs) GLOW[b.x] = [tint(b.r), css(b.r[L])]
  return {
    img: p.toCanvas(),
    ax: 16,
    ay: 26,
    r: 8,
    glow: { x: 0, y: -16, r: 26, rgb: '255, 214, 170' },
    live: (g, x, y, t, night) => {
      if (night <= 0.02) return
      const ox = x - 16
      const oy = y - 26
      bulbs.forEach((b, i) => {
        const breath = 0.5 + 0.5 * Math.sin(t * 0.9 + i * 1.9)
        const [rgb, core] = GLOW[b.x]
        const cx = ox + b.x + 1
        const cy = oy + b.y + 1
        g.globalCompositeOperation = 'lighter'
        const grad = g.createRadialGradient(cx, cy, 0, cx, cy, 5)
        grad.addColorStop(0, `rgba(${rgb}, ${0.32 * night * (0.7 + 0.3 * breath)})`)
        grad.addColorStop(1, `rgba(${rgb}, 0)`)
        g.fillStyle = grad
        g.fillRect(cx - 5, cy - 5, 10, 10)
        g.globalCompositeOperation = 'source-over'
        g.globalAlpha = night * (0.75 + 0.25 * breath)
        g.fillStyle = core
        g.fillRect(ox + b.x, oy + b.y, 2, 3)
        g.fillStyle = '#fffaf4'
        g.fillRect(ox + b.x, oy + b.y, 1, 1)
        g.globalAlpha = 1
      })
    },
  }
}

/** A swing frame of two posts and a beam, a cushioned seat on two ropes, blossoms on the beam. */
function swing(): DecorArt {
  const p = new Pix(30, 31)
  // two posts on little feet, each with a knee brace under the beam
  for (const x of [4, 24]) {
    for (let y = 4; y <= 28; y++) {
      p.set(x, y, WOOD[L])
      p.set(x + 1, y, WOOD[D])
    }
    for (let i = x - 2; i <= x + 3; i++) p.set(i, 29, i < x + 1 ? WOOD[L] : WOOD[M])
  }
  for (let i = 0; i < 3; i++) {
    p.set(6 + i, 7 - i, WOOD[M])
    p.set(23 - i, 7 - i, WOOD[M])
  }
  // the beam
  for (let x = 2; x <= 27; x++) {
    p.set(x, 2, x < 9 ? WOOD[H] : WOOD[L])
    p.set(x, 3, WOOD[M])
    p.set(x, 4, WOOD[D])
  }
  edge(p, WOOD[O])
  // the seat: a plank with a pink cushion
  const s = new Pix(30, 31)
  for (let x = 10; x <= 19; x++) {
    s.set(x, 22, x < 13 ? WOOD[H] : WOOD[L])
    s.set(x, 23, WOOD[D])
  }
  for (let x = 11; x <= 18; x++) {
    s.set(x, 20, x < 13 ? PINK[H] : PINK[L])
    s.set(x, 21, x === 18 ? PINK[D] : PINK[M])
  }
  edge(s)
  // ropes from the beam to the seat
  const rope = hex('#9a7a52')
  for (let y = 6; y <= 20; y++) {
    s.set(11, y, rope)
    s.set(18, y, rope)
  }
  blit(p, s, 0, 0)
  // blossoms on the beam
  const bl = new Pix(30, 31)
  for (const [x, y, r] of [[4, 2, PINK], [7, 3, CLOUD], [22, 3, CLOUD], [25, 2, PINK]] as [number, number, Ramp][]) blossom(bl, x, y, r, GOLD[L])
  edge(bl, PINK[O])
  blit(p, bl, 0, 0)
  shadow(p, 15, 28, 6, 1.4)
  return { img: p.toCanvas(), ax: 15, ay: 30, r: 9 }
}

/** A bench made of cloud: white puffs for the back, a pale pink puffy seat, two puff feet. */
function cloudbench(): DecorArt {
  const p = new Pix(28, 19)
  const puffs: [number, number, number][] = [[5.5, 7.5, 4.4], [11, 5.2, 5], [17, 5.2, 5], [22.5, 7.5, 4.4]]
  // the back: each pixel shaded by the puff it belongs to most, with a soft crease between puffs
  const owner = (x: number, y: number) => {
    let best = -1
    let depth = 0
    puffs.forEach((q, i) => {
      const d = q[2] - Math.hypot(x + 0.5 - q[0], y + 0.5 - q[1])
      if (d > depth) {
        depth = d
        best = i
      }
    })
    return best
  }
  for (let y = 0; y < 13; y++)
    for (let x = 0; x < 28; x++) {
      const i = owner(x, y)
      if (i < 0) {
        if (y >= 8 && x >= 2 && x <= 25) p.set(x, y, CLOUD[D])
        continue
      }
      const q = puffs[i]
      const nx = (x + 0.5 - q[0]) / q[2]
      const ny = (y + 0.5 - q[1]) / q[2]
      const left = owner(x - 1, y)
      const crease = left >= 0 && left !== i && ny > -0.3
      p.set(x, y, crease ? CLOUD[D] : lit(CLOUD, nx, ny, 0.12))
    }
  // the seat in front, pink and puffy
  for (let y = 11; y <= 14; y++)
    for (let x = 1; x <= 26; x++) {
      if ((x === 1 || x === 26) && (y === 11 || y === 14)) continue
      p.set(x, y, y === 11 ? (x < 8 ? PINK[H] : PINK[L]) : y === 12 ? PINK[L] : y === 13 ? PINK[M] : PINK[D])
    }
  // two puff feet
  for (const fx of [5, 22]) oval(p, fx, 16, 3, 2.4, (nx, ny) => lit(CLOUD, nx, ny, 0.1))
  edge(p, CLOUD[O])
  shadow(p, 14.5, 17.6, 9, 1)
  return { img: p.toCanvas(), ax: 14, ay: 18, r: 9 }
}

/** A post with a crossbar and three round paper lanterns; they light from inside at night. */
function paperlanterns(): DecorArt {
  const p = new Pix(32, 32)
  // the post and its stone foot
  for (let y = 4; y <= 28; y++) {
    p.set(15, y, WOOD[L])
    p.set(16, y, WOOD[D])
  }
  for (let x = 13; x <= 18; x++) {
    p.set(x, 29, x < 15 ? STONE[H] : STONE[L])
    p.set(x, 30, x === 18 ? STONE[D] : STONE[M])
  }
  // the crossbar, its ends turned up a little
  for (let x = 1; x <= 30; x++) {
    p.set(x, 3, x < 8 ? WOOD[H] : WOOD[L])
    p.set(x, 4, WOOD[D])
  }
  p.set(0, 2, WOOD[L])
  p.set(1, 2, WOOD[L])
  p.set(30, 2, WOOD[L])
  p.set(31, 2, WOOD[M])
  edge(p)
  shadow(p, 16.5, 31, 5, 0.9)
  // lanterns: 8 wide, a dark cap top and bottom, two ribs, a short tassel
  const CAP = hex('#6a3a3e')
  const LANTERNS: { x: number; y: number; r: Ramp; glow: [string, string, string] }[] = [
    { x: 2, y: 7, r: PINK, glow: ['#ffb8cc', '#ffd8e2', '#fff4ec'] },
    { x: 12, y: 10, r: PEACH, glow: ['#ffc290', '#ffe0b8', '#fff8e4'] },
    { x: 22, y: 7, r: LILAC, glow: ['#d4c2ff', '#ebe0ff', '#fdf8ff'] },
  ]
  const body: [number, number][] = []
  for (let y = 1; y <= 6; y++) for (let x = y === 1 || y === 6 ? 1 : 0; x <= (y === 1 || y === 6 ? 6 : 7); x++) body.push([x, y])
  const isRib = (y: number) => y === 2 || y === 5
  for (const lt of LANTERNS) {
    const q = new Pix(10, 11)
    for (const [x, y] of body) {
      const col = x <= 1 ? L : x >= 6 ? D : M
      const tone = isRib(y) ? Math.max(D, col - 1) : col
      q.set(x + 1, y + 1, lt.r[tone])
    }
    q.set(2, 3, lt.r[H])
    q.set(3, 3, lt.r[H])
    for (let x = 3; x <= 6; x++) {
      q.set(x, 1, CAP)
      q.set(x, 8, CAP)
    }
    q.set(4, 9, lt.r[D])
    q.set(5, 9, lt.r[D])
    edge(q, lt.r[O])
    // its string from the bar
    for (let y = 5; y < lt.y + 1; y++) if (!(lt.x + 5 >= 15 && lt.x + 5 <= 16)) p.set(lt.x + 5, y, hex('#6a4c6e'))
    blit(p, q, lt.x, lt.y)
  }
  return {
    img: p.toCanvas(),
    ax: 16,
    ay: 31,
    r: 5,
    glow: { x: 0, y: -19, r: 26, rgb: '255, 200, 160' },
    live: (g, x, y, t, night) => {
      if (night <= 0.02) return
      const ox = x - 16
      const oy = y - 31
      LANTERNS.forEach((lt, i) => {
        const breath = 0.5 + 0.5 * Math.sin((t * Math.PI * 2) / 7 + i * 2.1)
        const cx = ox + lt.x + 5
        const cy = oy + lt.y + 5
        g.globalCompositeOperation = 'lighter'
        const grad = g.createRadialGradient(cx, cy, 0, cx, cy, 9)
        grad.addColorStop(0, `rgba(255, 200, 160, ${0.28 * night * (0.8 + 0.2 * breath)})`)
        grad.addColorStop(1, 'rgba(255, 200, 160, 0)')
        g.fillStyle = grad
        g.fillRect(cx - 9, cy - 9, 18, 18)
        g.globalCompositeOperation = 'source-over'
        g.globalAlpha = night * (0.85 + 0.15 * breath)
        for (const [bx, by] of body) {
          const core = bx >= 2 && bx <= 5 && by >= 3 && by <= 4
          g.fillStyle = isRib(by) || bx === 0 || bx === 7 ? lt.glow[0] : core ? lt.glow[2] : lt.glow[1]
          g.fillRect(ox + lt.x + 1 + bx, oy + lt.y + 1 + by, 1, 1)
        }
        g.globalAlpha = 1
      })
    },
  }
}

/** A garden arch grown over with leaves and pink and white blossoms, on two white planters. */
function flowerarch(): DecorArt {
  const p = new Pix(30, 32)
  const cx = 15
  const cy = 14
  const RO = 13.6
  const RI = 9.4
  const inBand = (x: number, y: number) => {
    const px = x + 0.5
    const py = y + 0.5
    if (py <= cy) {
      const d = Math.hypot(px - cx, py - cy)
      return d <= RO && d >= RI
    }
    const ax = Math.abs(px - cx)
    return ax <= RO && ax >= RI && y <= 27
  }
  for (let y = 0; y < 28; y++)
    for (let x = 0; x < 30; x++) {
      if (!inBand(x, y)) continue
      const px = x + 0.5
      const py = y + 0.5
      const top = py <= cy
      const d = top ? Math.hypot(px - cx, py - cy) : Math.abs(px - cx)
      const u = (d - RI) / (RO - RI) // 0 inside edge, 1 outside edge
      const ux = top ? (px - cx) / d : Math.sign(px - cx)
      const uy = top ? (py - cy) / d : 0
      const face = -0.55 * ux - 0.8 * uy // the outside faces the light on the upper left
      const k = u > 0.5 ? face * 0.8 + 0.35 : -face * 0.3 - 0.05
      p.set(x, y, k > 0.6 ? LEAF[H] : k > 0.25 ? LEAF[L] : k > -0.2 ? LEAF[M] : LEAF[D])
    }
  // blossoms all along the band, pink and white, close enough to touch
  const spots: [number, number][] = []
  const RM = (RO + RI) / 2
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI + (i / 12) * Math.PI
    const r = RM + (i % 2 ? 1 : -0.8)
    spots.push([Math.floor(cx + Math.cos(a) * r), Math.floor(cy + Math.sin(a) * r)])
  }
  for (let y = 17; y <= 26; y += 3) {
    const out = (y - 17) % 6 === 0
    spots.push([Math.floor(cx - RM) + (out ? -1 : 1), y])
    spots.push([Math.floor(cx + RM) + (out ? 1 : -1), y])
  }
  spots.forEach(([x, y], i) => {
    const white = i % 3 === 1
    blossom(p, x, y, white ? CLOUD : PINK, white ? GOLD[L] : PINK[H])
  })
  // white planters at the feet
  for (const x0 of [1, 24]) {
    for (let y = 27; y <= 30; y++)
      for (let x = x0; x <= x0 + 4; x++) p.set(x, y, y === 27 ? CREAM[H] : x === x0 + 4 ? CREAM[D] : x === x0 ? CREAM[L] : CREAM[M])
  }
  edge(p)
  shadow(p, 3.5, 31.2, 3.4, 0.8)
  shadow(p, 26.5, 31.2, 3.4, 0.8)
  return { img: p.toCanvas(), ax: 15, ay: 31, r: 10 }
}

// ---------------------------------------------------------------------------------------------
// The wish decorations

const STAR = ['....#....', '...###...', '#########', '.#######.', '..#####..', '.###.###.', '.##...##.', '#.......#']
const starPixels = (() => {
  const out: [number, number][] = []
  STAR.forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && out.push([x, y])))
  return out
})()

/** Jirachi's lamp: a slim silver post with a golden star and two wish tags. */
function wishstar(): DecorArt {
  const p = new Pix(13, 31)
  // the post and its foot
  for (let y = 10; y <= 27; y++) {
    p.set(5, y, STONE[H])
    p.set(6, y, STONE[M])
  }
  for (let x = 3; x <= 8; x++) {
    p.set(x, 28, x < 5 ? STONE[H] : STONE[L])
    p.set(x, 29, x === 8 ? STONE[D] : STONE[M])
  }
  edge(p, STONE[O])
  shadow(p, 7, 30.6, 4, 0.8)
  // the star
  const s = new Pix(13, 31)
  for (const [x, y] of starPixels) {
    const d = x - 4 + (y - 3) * 0.9
    s.set(x + 2, y + 1, d < -2.5 ? GOLD[H] : d < 0.5 ? GOLD[L] : d < 3.5 ? GOLD[M] : GOLD[D])
  }
  edge(s, GOLD[O])
  // two wish tags on threads under the star
  const tags = new Pix(13, 31)
  for (const [x, y0, r] of [[2, 12, SKY], [9, 13, PINK]] as [number, number, Ramp][]) {
    tags.set(x, y0, r[L])
    tags.set(x, y0 + 1, r[M])
    tags.set(x, y0 + 2, r[M])
    tags.set(x, y0 + 3, r[D])
  }
  edge(tags)
  blit(p, tags, 0, 0)
  blit(p, s, 0, 0)
  return {
    img: p.toCanvas(),
    ax: 6,
    ay: 30,
    r: 4,
    glow: { x: 0, y: -25, r: 24, rgb: '255, 232, 150' },
    live: (g, x, y, t, night) => {
      if (night <= 0.02) return
      const ox = x - 6 + 2
      const oy = y - 30 + 1
      const breath = 0.5 + 0.5 * Math.sin((t * Math.PI * 2) / 8)
      g.globalAlpha = night * (0.8 + 0.2 * breath)
      for (const [sx, sy] of starPixels) {
        const core = Math.abs(sx - 4) <= 1 && sy >= 2 && sy <= 4
        g.fillStyle = core ? '#ffffff' : '#fff0a8'
        g.fillRect(ox + sx, oy + sy, 1, 1)
      }
      // now and then a small twinkle at the top point, rising and settling slowly
      const k = (t % 9) / 9
      if (k < 0.3) {
        const a = Math.sin((Math.PI * k) / 0.3)
        g.globalAlpha = night * a * 0.9
        g.fillStyle = '#fffbe6'
        g.fillRect(ox + 4, oy - 3, 1, 2)
        g.globalAlpha = night * a * 0.5
        g.fillRect(ox + 3, oy - 2, 1, 1)
        g.fillRect(ox + 5, oy - 2, 1, 1)
      }
      g.globalAlpha = 1
    },
  }
}

const EIGHTH = ['..##.', '..#.#', '..#..', '###..', '##...']
const BEAMED = ['.#####', '.#...#', '.#...#', '##..##', '##..##']

/** Meloetta's stage: a low round plank stage with a striped skirt and a microphone; notes drift up. */
function musicstage(): DecorArt {
  const p = new Pix(30, 20)
  const cx = 15
  const cy = 11
  const rx = 14
  const ry = 4.4
  const bottom = new Map<number, number>()
  // the floor: pale planks with an edge board around them
  oval(p, cx, cy, rx, ry, (nx, ny, x, y) => {
    bottom.set(x, Math.max(bottom.get(x) ?? 0, y))
    const d = nx * nx + ny * ny
    if (d > 0.8) return ny < 0.3 && nx < 0.5 ? WOOD[L] : WOOD[M]
    if (y === cy - 2 || y === cy + 1) return x % 9 === 4 ? WOOD[L] : WOOD[M]
    return nx < -0.3 && ny < 0.3 ? WOOD[H] : WOOD[L]
  })
  // the skirt: pink and cream stripes, in shade toward the right
  for (const [x, yb] of bottom)
    for (let y = yb + 1; y <= yb + 4; y++) {
      const r = Math.floor((x + 1) / 2) % 2 ? PINK : CREAM
      p.set(x, y, y === yb + 4 ? r[D] : x > 21 ? r[D] : x < 7 ? r[L] : r[M])
    }
  edge(p)
  // a microphone at the back of the stage: a silver head on a thin stand
  const mic = new Pix(30, 20)
  mic.set(15, 1, STONE[H])
  mic.set(16, 1, STONE[L])
  mic.set(15, 2, STONE[L])
  mic.set(16, 2, STONE[D])
  for (let x = 14; x <= 16; x++) mic.set(x, 10, x === 14 ? STONE[L] : STONE[D])
  edge(mic, STONE[O])
  for (let y = 3; y <= 9; y++) mic.set(15, y, STONE[O])
  blit(p, mic, 0, 0)
  const NOTES: { shape: string[]; dx: number; col: string; phase: number }[] = [
    { shape: EIGHTH, dx: -8, col: '#b04c86', phase: 0 },
    { shape: BEAMED, dx: 4, col: '#6a4c9c', phase: 0.5 },
  ]
  return {
    img: p.toCanvas(),
    ax: 15,
    ay: 19,
    r: 0,
    live: (g, x, y, t) => {
      for (const n of NOTES) {
        const k = (t / 8 + n.phase) % 1
        g.globalAlpha = Math.min(1, Math.sin(Math.PI * k) * 1.8)
        g.fillStyle = n.col
        const nx = x + n.dx + Math.round(Math.sin(t * 0.8 + n.phase * 6) * 1.5)
        const ny = y - 17 - Math.round(k * 12)
        n.shape.forEach((row, r) => [...row].forEach((ch, c) => ch === '#' && g.fillRect(nx + c, ny + r, 1, 1)))
      }
      g.globalAlpha = 1
    },
  }
}

/** Shaymin's flowers: a low mound of leaves thick with pink gracidea, edged with pale stones. */
function gracidea(): DecorArt {
  const p = new Pix(26, 13)
  oval(p, 13, 6.5, 12, 4.6, (nx, ny) => lit(LEAF, nx, ny, -0.1))
  // the gracidea: pink five-petal flowers with pale or rose hearts, and a few buds
  const SPOTS: [number, number, boolean][] = [[5, 4, true], [10, 3, false], [15, 3, true], [20, 4, false], [8, 7, false], [13, 6, true], [18, 7, true], [3, 8, false], [22, 8, true]]
  for (const [x, y, rose] of SPOTS) blossom(p, x, y, rose ? ROSE : PINK, rose ? CREAM[H] : ROSE[M])
  for (const [x, y] of [[7, 3], [12, 9], [17, 5], [24, 6], [2, 6], [10, 6]]) p.set(x, y, ROSE[M])
  edge(p)
  // pale stones along the front edge
  const st = new Pix(26, 13)
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * (0.1 + (i / 7) * 0.8)
    const x = Math.round(13 + Math.cos(a) * 11.2 - 1)
    const y = Math.round(7.2 + Math.sin(a) * 3.8)
    st.set(x, y, STONE[H])
    st.set(x + 1, y, STONE[L])
    st.set(x, y + 1, STONE[L])
    st.set(x + 1, y + 1, STONE[M])
  }
  edge(st, STONE[O])
  blit(p, st, 0, 0)
  return { img: p.toCanvas(), ax: 13, ay: 12, r: 8 }
}

/** Victini's flag: a cream pole with a gold finial and an orange swallowtail flag bearing a V. */
function victoryflag(): DecorArt {
  const p = new Pix(20, 31)
  for (let y = 3; y <= 27; y++) {
    p.set(3, y, CREAM[H])
    p.set(4, y, CREAM[D])
  }
  for (let x = 1; x <= 6; x++) {
    p.set(x, 28, x < 3 ? STONE[H] : STONE[L])
    p.set(x, 29, x === 6 ? STONE[D] : STONE[M])
  }
  edge(p)
  // the gold ball on top
  const b = new Pix(20, 31)
  b.set(3, 0, GOLD[H])
  b.set(4, 0, GOLD[L])
  b.set(2, 1, GOLD[L])
  b.set(3, 1, GOLD[L])
  b.set(4, 1, GOLD[M])
  b.set(5, 1, GOLD[D])
  b.set(3, 2, GOLD[M])
  b.set(4, 2, GOLD[D])
  edge(b, GOLD[O])
  blit(p, b, 0, 1)
  // the flag: which pixels are cloth, and which of those are the V
  const cloth: [number, number, boolean][] = []
  const V: Record<number, number[]> = { 6: [7, 8, 14, 15], 7: [8, 9, 13, 14], 8: [9, 10, 12, 13], 9: [10, 11, 12] }
  for (let y = 5; y <= 14; y++)
    for (let x = 5; x <= 17; x++) {
      const notch = x > 14 && Math.abs(y - 9.5) < x - 14 - 0.5 // the swallowtail cut
      if (notch) continue
      cloth.push([x, y, (V[y] ?? []).includes(x)])
    }
  const tone = (x: number, y: number, s: number) => (y === 5 ? L : y === 14 ? D : s > 0.55 ? L : s < -0.55 ? D : M)
  const f = new Pix(20, 31)
  for (const [x, y, v] of cloth) f.set(x, y, (v ? CREAM : ORANGE)[tone(x, y, Math.sin((x - 5) * 0.55))])
  edge(f, ORANGE[O])
  blit(p, f, 0, 0)
  shadow(p, 5, 30.6, 4, 0.8)
  return {
    img: p.toCanvas(),
    ax: 4,
    ay: 30,
    r: 4,
    live: (g, x, y, t) => {
      // light and shade roll slowly along the cloth, from the pole to the tails
      const ox = x - 4
      const oy = y - 30
      for (const [fx, fy, v] of cloth) {
        const s = Math.sin((fx - 5) * 0.55 - t * 1.8)
        g.fillStyle = css((v ? CREAM : ORANGE)[tone(fx, fy, s)])
        g.fillRect(ox + fx, oy + fy, 1, 1)
      }
    },
  }
}

/** Hoopa's ring: a standing golden ring on a stone plinth; the space inside shimmers faintly. */
function ringarch(): DecorArt {
  const p = new Pix(28, 30)
  const cx = 14
  const cy = 14
  const RO = 12
  const RI = 8.6
  const inside: [number, number][] = []
  const lx = -0.5
  const ly = -0.7
  const lz = 0.5
  const ll = Math.hypot(lx, ly, lz)
  for (let y = 0; y < 30; y++)
    for (let x = 0; x < 28; x++) {
      const px = x + 0.5 - cx
      const py = y + 0.5 - cy
      const d = Math.hypot(px, py)
      if (d < RI - 0.6 && y < 24) inside.push([x, y])
      if (d > RO || d < RI) continue
      // shade it as a tube: the outside faces outward, the inside inward
      const u = ((d - RI) / (RO - RI)) * 2 - 1
      const nx = (px / d) * u
      const ny = (py / d) * u
      const nz = Math.sqrt(Math.max(0, 1 - u * u))
      const k = (nx * lx + ny * ly + nz * lz) / ll
      p.set(x, y, k > 0.82 ? GOLD[H] : k > 0.5 ? GOLD[L] : k > 0.05 ? GOLD[M] : GOLD[D])
    }
  // the plinth, in front of the ring's foot
  for (let y = 24; y <= 28; y++)
    for (let x = 7; x <= 20; x++) p.set(x, y, y === 24 ? (x < 11 ? STONE[H] : STONE[L]) : x === 20 ? STONE[D] : y === 28 ? STONE[D] : STONE[M])
  edge(p)
  shadow(p, 15, 29.6, 8, 0.9)
  return {
    img: p.toCanvas(),
    ax: 14,
    ay: 29,
    r: 6,
    live: (g, x, y, t) => {
      const ox = x - 14
      const oy = y - 29
      // the faintest violet breath inside, and a few motes circling slowly
      const breath = 0.5 + 0.5 * Math.sin((t * Math.PI * 2) / 7)
      g.globalAlpha = 0.04 + 0.05 * breath
      g.fillStyle = '#d8c0ff'
      for (const [ix, iy] of inside) g.fillRect(ox + ix, oy + iy, 1, 1)
      for (let i = 0; i < 6; i++) {
        const a = (t * Math.PI * 2) / 14 + (i * Math.PI) / 3
        const rr = i % 2 ? 4.2 : 6
        g.globalAlpha = 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.1 + i * 1.7))
        g.fillStyle = i % 2 ? '#f4e4ff' : '#fff2b8'
        g.fillRect(Math.floor(ox + cx + Math.cos(a) * rr), Math.floor(oy + cy + Math.sin(a) * rr), 1, 1)
      }
      g.globalAlpha = 1
    },
  }
}

/** Celebi's shrine: a little wooden shrine on stone steps, moss on its roof, a leaf on its doors. */
function timeshrine(): DecorArt {
  const p = new Pix(20, 29)
  // two stone steps
  for (let x = 1; x <= 18; x++) {
    p.set(x, 25, x < 6 ? STONE[H] : STONE[L])
    p.set(x, 26, x === 18 ? STONE[D] : STONE[M])
    p.set(x, 27, STONE[D])
  }
  for (let x = 3; x <= 16; x++) {
    p.set(x, 22, x < 7 ? STONE[H] : STONE[L])
    p.set(x, 23, x === 16 ? STONE[D] : STONE[M])
    p.set(x, 24, STONE[D])
  }
  // the body: posts either side, two doors
  for (let y = 12; y <= 21; y++) {
    p.set(5, y, WOOD[L])
    p.set(14, y, WOOD[D])
    for (let x = 6; x <= 13; x++) p.set(x, y, y === 12 ? WOOD[D] : x === 9 ? WOOD[D] : x === 10 ? WOOD[L] : x < 9 ? WOOD[M] : WOOD[M])
  }
  // the roof, a gable seen from the front with upturned eaves
  for (let y = 4; y <= 11; y++) {
    const half = Math.round(2 + (y - 4) * 1.15)
    for (let x = 10 - half; x <= 9 + half; x++) p.set(x, y, y === 11 ? ROOF[D] : (y - 4) % 2 === 1 ? ROOF[M] : x < 10 ? ROOF[L] : ROOF[M])
  }
  p.set(0, 10, ROOF[L])
  p.set(19, 10, ROOF[M])
  // the ridge beam
  for (let x = 7; x <= 12; x++) p.set(x, 3, x < 9 ? WOOD[L] : WOOD[M])
  edge(p)
  // moss on the roof and at the steps' corners
  const moss = new Pix(20, 29)
  for (const [x, y, t] of [
    [8, 4, L], [9, 4, H], [10, 4, L], [11, 4, M],
    [6, 6, L], [7, 6, H], [8, 6, L], [7, 7, M], [5, 8, M], [6, 8, L],
    [12, 6, M], [13, 6, M], [13, 8, D], [14, 8, M], [15, 8, M], [3, 10, M], [4, 10, L], [16, 10, D],
    [4, 11, M], [16, 11, D],
    [2, 24, L], [3, 21, M], [17, 24, M],
  ] as [number, number, number][])
    moss.set(x, y, MOSS[t])
  edge(moss, MOSS[O])
  for (let y = 0; y < 29; y++) for (let x = 0; x < 20; x++) if (moss.alpha(x, y) && !p.alpha(x, y)) moss.set(x, y, [0, 0, 0], 0) // keep moss on the shrine
  blit(p, moss, 0, 0)
  // the leaf emblem on the doors
  const LEAFG = ramp('#25653a', '#3f9a4c', '#5ebc5c', '#8ad870', '#c4f09a')
  const leaf: [number, number, number][] = [[10, 14, L], [11, 14, M], [9, 15, H], [10, 15, L], [11, 15, M], [8, 16, L], [9, 16, L], [10, 16, M], [8, 17, M], [9, 17, D], [8, 18, D]]
  const e = new Pix(20, 29)
  for (const [x, y, t] of leaf) e.set(x, y, LEAFG[t])
  edge(e, LEAFG[O])
  blit(p, e, 0, 0)
  // the eave's shadow on the doors
  for (let x = 6; x <= 13; x++) dim(p, x, 13)
  shadow(p, 11, 28, 9, 0.9)
  return { img: p.toCanvas(), ax: 10, ay: 28, r: 6 }
}

/** Diancie's crystals: pink and white points rising out of a lavender rock; a slow glint. */
function crystalgarden(): DecorArt {
  const p = new Pix(28, 24)
  oval(p, 14, 19, 13, 4, (nx, ny) => lit(STONE, nx, ny * 1.2, -0.05))
  edge(p, STONE[O])
  const CRYSTAL_PINK = ramp('#9a3e6e', '#e06aa0', '#f598c0', '#ffc6de', '#fff0f6')
  type Spike = { bx: number; by: number; a: number; len: number; w: number; r: Ramp }
  const SPIKES: Spike[] = [
    { bx: 8.5, by: 19, a: -24, len: 12, w: 4.4, r: SHEER },
    { bx: 20, by: 19, a: 22, len: 12, w: 5, r: CRYSTAL_PINK },
    { bx: 14, by: 20, a: 0, len: 18, w: 6.4, r: CRYSTAL_PINK },
    { bx: 5, by: 21, a: -40, len: 7, w: 3.4, r: CRYSTAL_PINK },
    { bx: 23, by: 21.5, a: 38, len: 7, w: 3.4, r: SHEER },
  ]
  const tips: [number, number][] = []
  for (const s of SPIKES) {
    const q = new Pix(28, 24)
    const a = (s.a * Math.PI) / 180
    const dx = Math.sin(a)
    const dy = -Math.cos(a)
    const qx = Math.cos(a)
    const qy = Math.sin(a)
    const tipLen = s.w * 0.75
    const at = (along: number, side: number): [number, number] => [s.bx + dx * along + qx * side, s.by + dy * along + qy * side]
    const pts = [at(0, -s.w / 2), at(s.len - tipLen, -s.w / 2), at(s.len, 0), at(s.len - tipLen, s.w / 2), at(0, s.w / 2)]
    poly(q, pts, (x, y) => {
      const rx = x + 0.5 - s.bx
      const ry = y + 0.5 - s.by
      const along = rx * dx + ry * dy
      const side = (rx * qx + ry * qy) / (s.w / 2)
      const nearTip = along > s.len - tipLen
      if (side < -0.25) return nearTip ? s.r[H] : along > s.len * 0.3 && along < s.len * 0.75 && side > -0.75 ? s.r[H] : s.r[L]
      if (side < 0.4) return nearTip ? s.r[L] : s.r[M]
      return s.r[D]
    })
    edge(q, s.r[O])
    blit(p, q, 0, 0)
    const [tx, ty] = at(s.len - 2.2, -0.6)
    tips.push([Math.round(tx), Math.round(ty)])
  }
  const ORDER = [2, 1, 0]
  return {
    img: p.toCanvas(),
    ax: 14,
    ay: 23,
    r: 9,
    live: (g, x, y, t) => {
      // every few seconds one crystal catches the light: a small star that rises and settles
      const k = (t % 5) / 5
      if (k > 0.32) return
      const [tx, ty] = tips[ORDER[Math.floor(t / 5) % ORDER.length]]
      const a = Math.sin((Math.PI * k) / 0.32)
      const gx = x - 14 + tx
      const gy = y - 23 + ty
      g.fillStyle = '#ffffff'
      g.globalAlpha = a
      g.fillRect(gx, gy, 1, 1)
      g.globalAlpha = a * 0.55
      g.fillRect(gx - 1, gy, 1, 1)
      g.fillRect(gx + 1, gy, 1, 1)
      g.fillRect(gx, gy - 1, 1, 1)
      g.fillRect(gx, gy + 1, 1, 1)
      g.globalAlpha = 1
    },
  }
}

const PAINTERS: Record<string, () => DecorArt> = {
  picnic,
  longtable,
  bonfire,
  stringlights,
  swing,
  cloudbench,
  paperlanterns,
  flowerarch,
  wishstar,
  musicstage,
  gracidea,
  victoryflag,
  ringarch,
  timeshrine,
  crystalgarden,
}
const cache = new Map<string, DecorArt>()
export function friendDecorArt(id: string): DecorArt | undefined {
  let a = cache.get(id)
  if (!a && PAINTERS[id]) {
    a = PAINTERS[id]()
    cache.set(id, a)
  }
  return a
}
export const friendDecorDef = (id: string) => FRIEND_DECOR.find((d) => d.id === id)
