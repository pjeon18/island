// Habitats (stage 2): built once on their own spot with Star Pieces. Each one
// changes who comes (game.ts HABITATS) and is painted here in the island's
// palette. The tall grass habitat reuses the island's tuft drawing in scene.ts.
import type { Habitat } from './game'
import { caveMound, dungeonDoor } from './buildings'
import { PAL, islandName, onIsland, paintTallGrass } from './island'
import { piece } from './nature'
import { Pix, bayer, hash2, hex } from './pixel'

/** Fixed spots, chosen from the island map so they clear the props and decoration slots. */
export const HABITAT_SPOTS: Record<Habitat, { x: number; y: number; r: number }> = {
  pond: { ...onIsland(118, 84), r: 15 },
  rocks: { ...onIsland(64, 76), r: 9 },
  grass: { ...onIsland(146, 92), r: 9 },
  cave: { ...onIsland(66, 118), r: 9 },
  spring: { ...onIsland(118, 84), r: 13 }, // Ember Cove's hot spring, where the pond would be
  // the three islands of 2026-12-07 (docs/feedback-2026-12-07/NEXT_ISLANDS.md)
  shrine: { ...onIsland(66, 118), r: 9 }, // Ruin Isle, where the cave would be
  moss: { ...onIsland(118, 84), r: 13 }, // Ruin Isle, where the pond would be
  tower: { ...onIsland(66, 118), r: 8 }, // Storm Peak
  coral: { ...onIsland(118, 84), r: 14 }, // Coral Atoll
}

/** Where a habitat stands: where it was moved to (kept as `hab:<id>` with the decorations), else its fixed spot. */
export const habitatSpot = (id: Habitat, pos?: Record<string, { x: number; y: number }>) => {
  const at = pos?.[`hab:${id}`]
  return at ? { ...HABITAT_SPOTS[id], x: at.x, y: at.y } : HABITAT_SPOTS[id]
}

export interface HabitatArt {
  img: HTMLCanvasElement
  ax: number
  ay: number
  flat: boolean // drawn under everything (the pond), or y-sorted (the rocks)
  live?: (g: CanvasRenderingContext2D, x: number, y: number, t: number) => void
}

/** Ember Cove's hot spring (L2): a milky teal pool in dark stone, with steam rising slowly. */
function spring(): HabitatArt {
  const rx = 13
  const ry = 6.5
  const p = new Pix(30, 16)
  const cx = 15
  const cy = 8
  const rim = hex('#5a4e48')
  const rimLight = hex('#7a6c62')
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 30; x++) {
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)
      if (d > 1) continue
      let c = d > 0.86 ? (bayer(x, y) > 0.5 ? rim : rimLight) : d > 0.6 ? hex('#9ad8d0') : hex('#78c4c0')
      if (d <= 0.86 && d > 0.6 && y < cy - 1) c = hex('#6ab4b2')
      p.set(x, y, c)
    }
  return {
    img: p.toCanvas(),
    ax: cx,
    ay: cy,
    flat: true,
    live: (g, x, y, t) => {
      // three wisps of steam, each rising and fading on its own slow clock
      for (let i = 0; i < 3; i++) {
        const k = ((t / 4 + i / 3) % 1)
        g.globalAlpha = 0.35 * (1 - k)
        g.fillStyle = '#ffffff'
        g.fillRect(Math.round(x - 7 + i * 7 + Math.sin(t + i) * 1.5), Math.round(y - 2 - k * 14), 2, 2)
      }
      g.globalAlpha = 1
    },
  }
}

/** An oval pond: a stony rim, shallow edges, deeper middle, and one of Flurmimon's lily pads. */
function pond(): HabitatArt {
  const rx = 16
  const ry = 8
  const p = new Pix(34, 18)
  const cx = 17
  const cy = 9
  for (let y = 0; y < 18; y++)
    for (let x = 0; x < 34; x++) {
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)
      if (d > 1) continue
      // clean rings, no dithering: a stone rim lit on the far side, pale shallows, the deep middle
      let c = d > 0.86 ? (y < cy ? PAL.stoneLight : PAL.stone) : d > 0.7 ? PAL.shallow2 : d > 0.45 ? PAL.shallow : PAL.sea
      // the far (north) inside edge sits in shadow, which reads as depth
      if (d <= 0.86 && d > 0.6 && y < cy - 1) c = PAL.sea
      if (d > 0.93 && y > cy + 2) c = PAL.stoneDark
      p.set(x, y, c)
    }
  const c = p.toCanvas()
  if (islandName() !== 'frost') c.getContext('2d')!.drawImage(piece('lily'), 5, 3)
  return {
    img: c,
    ax: cx,
    ay: cy,
    flat: true,
    // a slow glint that drifts across the water
    live: (g, x, y, t) => {
      const k = (t / 6) % 1
      const a = Math.sin(k * Math.PI)
      g.globalAlpha = a * 0.8
      g.fillStyle = '#ffffff'
      g.fillRect(Math.round(x - 6 + k * 10), Math.round(y - 1), 3, 1)
      g.globalAlpha = 1
    },
  }
}

/** Flurmimon's boulders: a big one with a small one in front, in each island's stone. */
function rocks(): HabitatArt {
  const id = islandName()
  const big = piece(id === 'frost' ? 'rock-snow' : id === 'ember' ? 'rock-brown' : 'rock-grey')
  const small = piece(id === 'frost' ? 'rock-s4' : 'rock-s1')
  const c = document.createElement('canvas')
  c.width = 38
  c.height = 30
  const g = c.getContext('2d')!
  g.drawImage(big, 0, 0)
  g.drawImage(small, 23, 16)
  return { img: c, ax: 15, ay: 27, flat: false }
}

/** A rocky mound with a dark mouth: the cave (opens at 10 focused hours). */
function cave(): HabitatArt {
  return caveMound(islandName() === 'frost') // repainted in buildings.ts (2026-12-01)
}

/** Fill a box of a Pix with one colour. */
function box(p: Pix, x0: number, y0: number, w: number, h: number, c: [number, number, number]) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) p.set(x, y, c)
}

/**
 * Ruin Isle's shrine (2026-12-07): a small stone shrine of three slabs with a dark alcove, where a
 * faint violet light breathes. Ghost and Psychic types come to it. The outline is the stone's own
 * darkest tone.
 */
function shrine(): HabitatArt {
  const p = new Pix(18, 24)
  const out = hex('#3c3a46')
  const dark = PAL.stoneDark
  const mid = PAL.stone
  const light = PAL.stoneLight
  const moss = hex('#6a9a4a')
  // the base slab
  box(p, 0, 19, 18, 5, out)
  box(p, 1, 20, 16, 3, mid)
  box(p, 1, 20, 16, 1, light)
  // the body with its alcove
  box(p, 3, 9, 12, 11, out)
  box(p, 4, 10, 10, 9, mid)
  box(p, 4, 10, 2, 9, light)
  box(p, 7, 12, 4, 6, hex('#1e1c28'))
  // the roof slab, wider, and its cap
  box(p, 1, 5, 16, 5, out)
  box(p, 2, 6, 14, 3, mid)
  box(p, 2, 6, 14, 1, light)
  box(p, 6, 2, 6, 4, out)
  box(p, 7, 3, 4, 2, dark)
  // moss on the roof and base, a few pixels each
  for (const [x, y] of [[3, 6], [4, 6], [12, 6], [2, 20], [3, 20], [14, 20], [15, 21]]) p.set(x, y, moss)
  return {
    img: p.toCanvas(),
    ax: 9,
    ay: 23,
    flat: false,
    // the light in the alcove breathes slowly
    live: (g, x, y, t) => {
      g.globalAlpha = 0.45 + 0.35 * Math.sin(t * 1.3)
      g.fillStyle = '#b898f0'
      g.fillRect(Math.round(x - 1), Math.round(y - 9), 2, 3)
      g.globalAlpha = 1
    },
  }
}

/** Ruin Isle's moss bed: a soft oval of moss with two fallen, mossy blocks. Grass and Bug types. */
function moss(): HabitatArt {
  const rx = 14
  const ry = 6.5
  const p = new Pix(30, 15)
  const cx = 15
  const cy = 8
  const deep = hex('#3e6a32')
  const midC = hex('#5a8a3e')
  const lightC = hex('#86b45a')
  for (let y = 0; y < 15; y++)
    for (let x = 0; x < 30; x++) {
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)
      if (d > 1) continue
      p.set(x, y, d > 0.85 ? deep : (hash2(x, y, 7) > 0.7 ? lightC : midC))
    }
  // two fallen blocks, stone with moss on top
  for (const [bx, by, w] of [[6, 4, 6], [18, 7, 5]] as [number, number, number][]) {
    box(p, bx - 1, by - 1, w + 2, 5, hex('#3c3a46'))
    box(p, bx, by, w, 3, PAL.stone)
    box(p, bx, by, w, 1, lightC)
  }
  return { img: p.toCanvas(), ax: cx, ay: cy, flat: true }
}

/**
 * Storm Peak's lightning tower (2026-12-07): a steel lattice mast on a concrete foot, its lamp
 * flickering now and then with a spark. Electric and Steel types come to it.
 */
function tower(): HabitatArt {
  const p = new Pix(14, 36)
  const out = hex('#2a3442')
  const steel = hex('#7a8a9c')
  const light = hex('#b4c2d0')
  // the foot
  box(p, 1, 31, 12, 5, out)
  box(p, 2, 32, 10, 3, hex('#8c8a84'))
  box(p, 2, 32, 10, 1, hex('#b0aea6'))
  // two legs leaning in, with cross braces
  for (let y = 6; y < 32; y++) {
    const k = (y - 6) / 26
    const l = Math.round(6 - k * 4)
    const r = Math.round(7 + k * 4)
    p.set(l - 1, y, out)
    p.set(l, y, light)
    p.set(r, y, steel)
    p.set(r + 1, y, out)
    if (y % 6 === 2) for (let x = l + 1; x < r; x++) p.set(x, y, steel)
    else if (y % 6 === 5) for (let x = l + 1; x < r; x++) if ((x + y) % 2 === 0) p.set(x, y, out)
  }
  // the lamp and rod at the top
  box(p, 4, 2, 6, 5, out)
  box(p, 5, 3, 4, 3, hex('#e8d870'))
  box(p, 6, 0, 2, 3, out)
  return {
    img: p.toCanvas(),
    ax: 7,
    ay: 35,
    flat: false,
    live: (g, x, y, t) => {
      // a spark every few seconds, gone in a blink
      const k = (t / 3.7) % 1
      if (k > 0.08) return
      g.globalAlpha = 1 - k / 0.08
      g.fillStyle = '#fff6b0'
      const sx = Math.round(x - 1)
      const sy = Math.round(y - 36)
      g.fillRect(sx, sy, 2, 1)
      g.fillRect(sx + 2, sy - 2, 1, 2)
      g.fillRect(sx - 1, sy - 3, 1, 2)
      g.globalAlpha = 1
    },
  }
}

/**
 * Coral Atoll's coral bed (2026-12-07): a shallow pool on the sand with branches of pink and
 * orange coral and a bubble now and then. Water, Fairy and Dragon types come to it.
 */
function coral(): HabitatArt {
  const rx = 15
  const ry = 7
  const p = new Pix(32, 22)
  const cx = 16
  const cy = 14
  for (let y = 0; y < 22; y++)
    for (let x = 0; x < 32; x++) {
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)
      if (d > 1) continue
      p.set(x, y, d > 0.86 ? PAL.sandDark : d > 0.65 ? PAL.shallow2 : PAL.shallow)
    }
  // branches standing up out of the water: pink, orange and a pale one
  const branch = (x: number, base: number, h: number, c: string, tip: string) => {
    const cc = hex(c)
    const tc = hex(tip)
    for (let i = 0; i < h; i++) p.set(x, base - i, cc)
    p.set(x - 1, base - h + 2, cc)
    p.set(x - 2, base - h + 1, tc)
    p.set(x + 1, base - h + 3, cc)
    p.set(x + 2, base - h + 2, tc)
    p.set(x, base - h, tc)
  }
  branch(9, 15, 8, '#e0607a', '#ffa0b4')
  branch(16, 14, 11, '#e8823a', '#ffc080')
  branch(23, 16, 7, '#d0507a', '#f8a0c0')
  return {
    img: p.toCanvas(),
    ax: cx,
    ay: cy,
    flat: true,
    live: (g, x, y, t) => {
      for (let i = 0; i < 2; i++) {
        const k = (t / 3 + i / 2) % 1
        g.globalAlpha = 0.7 * (1 - k)
        g.fillStyle = '#e8fbff'
        g.fillRect(Math.round(x - 5 + i * 9), Math.round(y - k * 6), 1, 1)
      }
      g.globalAlpha = 1
    },
  }
}

const cache: Partial<Record<Habitat, HabitatArt>> = {}
export function habitatArt(id: Habitat): HabitatArt | null {
  if (id === 'grass') return null // tufts, drawn by the scene
  const make: Record<Exclude<Habitat, 'grass'>, () => HabitatArt> = { pond, spring, cave, rocks, shrine, moss, tower, coral }
  return (cache[id] ??= make[id]())
}

const BAIT_COLORS: Record<string, string> = { honey: '#f8c030', 'cheri-berry': '#e83838', 'pecha-berry': '#f8a0c0', 'chesto-berry': '#5a5ab8' }
/** The lure dish on the island while one is out, as a tiny flat sprite. */
export function baitArt(food: string) {
  const p = new Pix(9, 5)
  const rim = PAL.stoneLight
  const dark = PAL.stoneDark
  for (let x = 1; x < 8; x++) {
    p.set(x, 3, rim)
    p.set(x, 4, dark)
  }
  p.set(0, 3, dark)
  p.set(8, 3, dark)
  const c = hex(BAIT_COLORS[food] ?? '#e83838')
  for (const [x, y] of [[3, 2], [4, 2], [5, 2], [4, 1], [3, 3], [4, 3], [5, 3]] as [number, number][]) p.set(x, y, c)
  p.set(4, 1, hex('#ffffff'))
  return p.toCanvas()
}

/** The dungeon gate: a stone doorway cut into the cliff beside the pier steps, with stairs going down. */
export function paintGate(): { img: HTMLCanvasElement; ax: number; ay: number } {
  return dungeonDoor() // repainted in buildings.ts (2026-12-01)
}

/**
 * The tall grass habitat as one picture, for arrange mode's ghost while you drag it (the island
 * itself draws it as swaying tufts). The same oval of tufts, shorter at the rim.
 */
let grassGhost: HabitatArt | null = null
export function grassHabitatArt(): HabitatArt {
  if (grassGhost) return grassGhost
  const tall = paintTallGrass()
  const r = HABITAT_SPOTS.grass.r
  const rx = r + 2
  const ry = r * 0.6 + 2
  const w = Math.ceil(rx * 2 + tall.width + 2)
  const h = Math.ceil(ry * 2 + tall.height + 2)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  const cx = w / 2
  const cy = h - ry - 2
  let row = 0
  for (let y = -ry; y <= ry; y += 4, row++)
    for (let x = -rx + (row % 2) * 5; x <= rx; x += 9) {
      const d = (x / rx) ** 2 + (y / ry) ** 2
      if (d > 1) continue
      const cut = Math.round(2 + Math.max(0, (Math.sqrt(d) - 0.55) / 0.45) * 9)
      const px = Math.round(cx + x - (tall.width >> 1))
      const py = Math.round(cy + y - tall.height + 1)
      g.drawImage(tall, 0, 0, tall.width, tall.height - cut, px, py + cut, tall.width, tall.height - cut)
    }
  grassGhost = { img: c, ax: Math.round(cx), ay: Math.round(cy), flat: false }
  return grassGhost
}
