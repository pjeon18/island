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

const cache: Partial<Record<Habitat, HabitatArt>> = {}
export function habitatArt(id: Habitat): HabitatArt | null {
  if (id === 'grass') return null // tufts, drawn by the scene
  return (cache[id] ??= id === 'pond' ? pond() : id === 'spring' ? spring() : id === 'cave' ? cave() : rocks())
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
