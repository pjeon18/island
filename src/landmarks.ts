// The restoration story's landmarks (docs/CONTENT_PLAN.md, L1, 2026-11-12): Home Island's
// Pokémon Center hut, lighthouse and old pier, each painted ruined and restored. They use the
// decoration art shape (DecorArt), so the scene draws, lights and blocks them like decorations.
import { volcano } from './buildings'
import { DecorArt } from './decor'
import { ISLET, PAL, TUFT, onIsland } from './island'
import { Pix, RGB, bayer, hex } from './pixel'
import { pcHut } from './buildings'

/** Where each landmark stands on Home Island (ground points, through onIsland like every fixed spot). */
// (2026-11-12, Paul: the ruins sat on the island's rim and hung over the beach; 2026-11-18: the
// side buildings crowded the lawn. The hut is no longer drawn: it lives in Goals only. The
// lighthouse stands on a rock in the sea and the pier stays at the shore.)
/**
 * Landmarks drawn on the island. The hut's ruin is not drawn (2026-11-18), but once rebuilt it stands
 * on the lawn west of the tree (Paul, 2026-11-30: "I fixed the Pokémon Center hut but I don't even
 * see where it is"). It is the one open patch near the nest where its 30 px fits clear of the tree,
 * the bench, the habitats and every decoration spot; decorations keep out of it (arrange.ts).
 */
// Home has one thing to fix (Paul, 2026-12-04): the lighthouse. The hut and the old pier are no
// longer landmarks, and neither is drawn. Their painters below are kept for saves that rebuilt them.
export const DRAWN_LANDMARKS = new Set(['lighthouse'])
export const drawnLandmark = (id: string, _restored: boolean) => DRAWN_LANDMARKS.has(id)
/** Where a landmark stands: the hut where you moved it in arrange mode (2026-11-30), the rest fixed. */
export const spotOf = (id: string, hutAt?: { x: number; y: number }) => (id === 'hut' && hutAt ? hutAt : LANDMARK_SPOTS[id])
export const LANDMARK_SPOTS: Record<string, { x: number; y: number }> = {
  hut: { x: 140, y: 60 },
  lighthouse: { x: ISLET.x, y: ISLET.y + 1 }, // on its own rock in the sea (2026-11-18)
  pier: { x: 92, y: 147 }, // the cliff's foot on the south shore, west of the dock (2026-11-18)
}

const outline = (p: Pix, c: RGB) => {
  const pts: [number, number][] = []
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++)
      if (!p.alpha(x, y) && (p.alpha(x - 1, y) || p.alpha(x + 1, y) || p.alpha(x, y - 1) || p.alpha(x, y + 1))) pts.push([x, y])
  for (const [x, y] of pts) p.set(x, y, c)
}
const rect = (p: Pix, x0: number, y0: number, w: number, h: number, c: RGB | ((x: number, y: number) => RGB)) => {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) p.set(x, y, typeof c === 'function' ? c(x, y) : c)
}

const wall = hex('#f4ecdc')
const wallShade = hex('#d8ccb4')
const roof = hex('#d8434c')
const roofDark = hex('#a8303a')
const roofLight = hex('#ee6a70')
const rubble = (x: number, y: number) => (bayer(x, y) > 0.5 ? PAL.stone : PAL.stoneDark)
/** A soft, dithered shadow on the grass under a landmark, so it sits in the ground. */
const shade = (p: Pix, cx: number, cy: number, rx: number, ry: number) => {
  const c = hex(TUFT.out)
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
      if (d < 1 && !p.alpha(x, y) && bayer(x, y) < 0.75 - d * 0.5) p.set(x, y, c, 110)
    }
}
/** A few blades of grass growing up through the ruin's edge. */
const blades = (p: Pix, pts: [number, number][]) => {
  for (const [x, y] of pts) {
    p.set(x, y, hex(TUFT.mid))
    p.set(x, y - 1, hex(TUFT.light))
  }
}
function hut(restored: boolean): DecorArt {
  // rebuilt: the Pokémon Center hut in buildings.ts (repainted 2026-12-01)
  if (restored) return pcHut()
  const p = new Pix(30, 26)
  // ruined: the hut's back wall stands to about knee height with its doorway, the red roof lies
  // in pieces in front, and the round Poké Ball sign leans against the step
  const tops = [5, 7, 8, 6, 7, 9, 0, 0, 0, 0, 0, 8, 6, 5, 7, 4, 6, 5, 3, 4]
  tops.forEach((h, i) => {
    if (!h) return
    rect(p, 5 + i, 19 - h, 1, h, (x, y) => (x > 21 ? wallShade : bayer(x, y) > 0.8 ? wallShade : wall))
  })
  rect(p, 11, 13, 4, 6, hex('#4a3a2e')) // the empty doorway
  // the floor's stone edge in front
  for (let x = 4; x < 26; x++) p.set(x, 19, bayer(x, 19) > 0.4 ? PAL.stone : PAL.stoneDark)
  // fallen roof: two red slabs, lit on top
  rect(p, 16, 17, 9, 3, (x, y) => (y === 17 ? roofLight : x > 22 ? roofDark : roof))
  rect(p, 3, 18, 6, 2, (x, y) => (y === 18 ? roofLight : roof))
  // the Poké Ball sign: red top, white bottom, a dark band and a white button
  const ball = hex('#e04848')
  for (let y = 0; y < 6; y++)
    for (let x = 0; x < 6; x++) {
      const d = (x - 2.5) ** 2 + (y - 2.5) ** 2
      if (d > 8.5) continue
      p.set(10 + x, 15 + y, y < 2 ? ball : y === 2 || y === 3 ? (x === 2 || x === 3 ? hex('#ffffff') : hex('#3a2a2a')) : hex('#f4f0e8'))
    }
  outline(p, hex('#6a5a4c'))
  blades(p, [[4, 20], [14, 20], [21, 20], [26, 19]])
  shade(p, 15, 20.5, 14, 3)
  return { img: p.toCanvas(), ax: 15, ay: 20, r: 10 }
}

/**
 * The lighthouse (2026-11-18, Paul: the old one was "small in scale", "awkward" and "a little toy").
 * At the island's scale a Pokémon is 20 to 30 px, so the tower stands about 54 px: a tapering
 * tower in broad red and white bands, lit from the left, with a door and two small windows, a
 * dark iron gallery, a glass lamp room with mullions, and a red domed cap. The ruin keeps the
 * whole tower but has lost its lamp room: the top is broken off at the gallery, with a bent
 * rail, dark gaps in the brickwork and rubble at the foot, so it still reads as a lighthouse.
 */
function lighthouse(restored: boolean, lit: boolean): DecorArt {
  const W = 24
  const H = 58
  const p = new Pix(W, H)
  const cx = 12
  const red = hex('#d84a4e')
  const redLit = hex('#ee7470')
  const redShade = hex('#a8343a')
  const white = hex('#f6f0e6')
  const whiteLit = hex('#ffffff')
  const whiteShade = hex('#d2c8b8')
  const iron = hex('#3a3c4a')
  const ironLit = hex('#5c6070')
  const base = 55 // the foot of the tower
  const top = 19 // where the tower meets the gallery
  const halfAt = (y: number) => 4 + ((y - top) / (base - top)) * 3.5 // 8 px wide at the top, 15 at the foot
  // the tower: four bands, each lit on the left and shaded on the right
  for (let y = top; y <= base; y++) {
    const half = halfAt(y)
    const band = Math.floor((y - top) / 9) % 2 === 0 ? 'r' : 'w'
    for (let x = Math.ceil(cx - half); x <= Math.floor(cx + half - 0.01); x++) {
      const u = (x - (cx - half)) / (half * 2) // 0 at the left edge, 1 at the right
      const c = band === 'r' ? (u < 0.22 ? redLit : u > 0.72 ? redShade : red) : u < 0.22 ? whiteLit : u > 0.72 ? whiteShade : white
      p.set(x, y, c)
    }
  }
  // the door at the foot and two small windows up the tower
  rect(p, cx - 2, base - 6, 4, 6, hex('#5a3a2a'))
  rect(p, cx - 1, base - 7, 2, 1, hex('#5a3a2a'))
  rect(p, cx - 1, base - 5, 2, 1, hex('#7a5038'))
  for (const wy of [41, 28]) rect(p, cx - 1, wy, 2, 3, hex('#3a4a5e')), p.set(cx - 1, wy, hex('#7ea0c0'))
  // a stone footing under it
  for (let x = cx - 9; x <= cx + 9; x++) {
    p.set(x, base + 1, x < cx - 3 ? PAL.stoneLight : PAL.stone)
    p.set(x, base + 2, PAL.stoneDark)
  }
  if (restored) {
    // the gallery: a dark ledge wider than the tower, with a railing
    rect(p, cx - 7, top - 1, 14, 2, iron)
    rect(p, cx - 7, top - 1, 14, 1, ironLit)
    for (let x = cx - 7; x <= cx + 6; x += 2) p.set(x, top - 3, iron), p.set(x, top - 2, iron)
    rect(p, cx - 7, top - 4, 14, 1, iron)
    // the lamp room: glass between iron mullions, warm when the Generator keeps it lit
    const glass = lit ? hex('#ffe68a') : hex('#a8cce0')
    const glassLit = lit ? hex('#fff6c8') : hex('#d8eef8')
    rect(p, cx - 4, 8, 8, 8, glass)
    rect(p, cx - 3, 9, 2, 6, glassLit)
    for (const mx of [cx - 4, cx - 1, cx + 2]) rect(p, mx, 8, 1, 8, iron)
    rect(p, cx + 3, 8, 1, 8, iron)
    rect(p, cx - 5, 15, 10, 1, iron)
    // the cap: a red dome with a vent and a little ball on top
    rect(p, cx - 5, 7, 10, 1, redShade)
    for (let y = 3; y < 7; y++) {
      const half = [2, 3, 4, 5][y - 3]
      for (let x = cx - half; x < cx + half; x++) p.set(x, y, x < cx - half + 2 ? redLit : x >= cx + half - 2 ? redShade : red)
    }
    rect(p, cx - 1, 1, 2, 2, iron)
    p.set(cx - 1, 0, ironLit)
  } else {
    // the ruin: the tower ends in a jagged break where the gallery was, with dark gaps and a bent rail
    const jag = [3, 1, 0, 2, 4, 2, 1, 3, 5, 3, 2, 4, 1, 3, 2]
    for (let x = 0; x < W; x++)
      for (let y = top; y <= top + 6; y++) if (p.alpha(x, y) && y < top + (jag[(x + 3) % jag.length] ?? 0)) p.set(x, y, [0, 0, 0], 0)
    for (const [x, y] of [[cx - 2, top + 4], [cx + 1, top + 6], [cx + 3, 33], [cx - 3, 37], [cx + 2, 46]] as [number, number][]) p.set(x, y, hex('#5a3a34'))
    // a bent piece of railing sticking up from the break
    for (let k = 0; k < 6; k++) p.set(cx + 3 + (k >> 1), top + 2 - k, iron)
    // rubble and a fallen pane of the lamp room at the foot
    for (const [x, y, c] of [[cx - 9, base, PAL.stoneDark], [cx - 8, base, PAL.stone], [cx + 8, base, PAL.stone], [cx + 9, base - 1, PAL.stoneLight], [cx + 6, base, redShade], [cx - 6, base, hex('#a8cce0')]] as [number, number, RGB][])
      p.set(x, y, c)
  }
  outline(p, hex('#5a2a2a'))
  const glowY = -(base - 11)
  return {
    img: p.toCanvas(),
    ax: cx,
    ay: base + 2,
    r: 7,
    glow: restored && lit ? { x: 0, y: glowY, r: 34, rgb: '255, 236, 160' } : undefined,
    live:
      restored && lit
        ? (g, x, y, t, night) => {
            // the beam sweeps slowly; only after dusk, and soft
            if (night <= 0.05) return
            const k = Math.sin((t * Math.PI * 2) / 8)
            g.globalAlpha = 0.2 * night
            g.fillStyle = '#fff2b0'
            const len = Math.round(40 * Math.abs(k))
            const by = y + glowY
            if (k > 0) g.fillRect(x + 5, by - 1, len, 3)
            else g.fillRect(x - 5 - len, by - 1, len, 3)
            g.globalAlpha = 1
          }
        : undefined,
  }
}

/**
 * The old pier, beside the new one on the south shore (2026-11-18: it moved here so the
 * lighthouse could have the south-east sea). It runs out from the cliff's foot, straight south.
 * Ruined, only its posts stand in the water, with the first plank still on and one floating loose.
 */
function pier(restored: boolean): DecorArt {
  const W = 12
  const H = 26
  const p = new Pix(W, H)
  const post = (x: number, y0: number, h: number) => {
    rect(p, x, y0, 2, h, PAL.woodDark)
    p.set(x, y0, PAL.wood)
    p.set(x - 1, y0 + h, PAL.foam)
    p.set(x, y0 + h, PAL.foam)
    p.set(x + 1, y0 + h, PAL.foam)
    p.set(x + 2, y0 + h, PAL.shallow2)
  }
  if (restored) {
    // the deck: planks across, a lit front edge every third row, dark sides, posts at the end
    for (let y = 0; y < 21; y++)
      for (let x = 1; x < W - 1; x++) {
        const r = y % 3
        p.set(x, y, x === 1 || x === W - 2 ? PAL.woodDark : r === 0 ? PAL.woodLight : r === 1 ? PAL.wood : PAL.woodDark)
      }
    rect(p, 1, 21, W - 2, 1, PAL.woodGap)
    post(1, 22, 3)
    post(W - 3, 22, 3)
    outline(p, PAL.woodGap)
    return { img: p.toCanvas(), ax: W >> 1, ay: 0, r: 0 }
  }
  // the first plank, then posts in pairs going out, and a loose plank adrift
  for (let x = 1; x < W - 1; x++) p.set(x, 0, PAL.woodLight), p.set(x, 1, PAL.wood), p.set(x, 2, PAL.woodDark)
  post(1, 6, 4)
  post(W - 3, 7, 3)
  post(1, 15, 3)
  post(W - 3, 17, 4)
  rect(p, 4, 12, 5, 1, PAL.woodLight)
  rect(p, 4, 13, 5, 1, PAL.woodDark)
  outline(p, PAL.woodGap)
  return { img: p.toCanvas(), ax: W >> 1, ay: 0, r: 0 }
}

const cache = new Map<string, DecorArt>()
export function landmarkArt(id: string, restored: boolean, lit = false): DecorArt {
  const key = `${id}:${restored}:${lit}`
  let a = cache.get(key)
  if (!a) {
    a = id === 'hut' ? hut(restored) : id === 'lighthouse' ? lighthouse(restored, lit) : pier(restored)
    cache.set(key, a)
  }
  return a
}

/** Ember Cove's crater (L2), on the island's north-east shoulder: a dark cone that glows and smokes. */
export const CRATER_SPOT = onIsland(181, 68)
export function craterArt(): DecorArt {
  const have = cache.get('crater')
  if (have) return have
  const a = volcano() // redrawn in buildings.ts (2026-12-07)
  cache.set('crater', a)
  return a
}

/**
 * Ruin Isle's empty plinth (2026-12-07), on the island's north-east shoulder where Ember's crater
 * stands: a stepped stone base with two broken column stubs and nothing on top. It is where a
 * fountain could stand later (Paul's wish idea); for now it is only ruins. Outlined in the stone's
 * own darkest tone.
 */
export const PLINTH_SPOT = onIsland(181, 68)
export function plinthArt(): DecorArt {
  const have = cache.get('plinth')
  if (have) return have
  const p = new Pix(30, 26)
  const out: RGB = hex('#3c3a46')
  const moss: RGB = hex('#6a9a4a')
  const fill = (x0: number, y0: number, w: number, h: number, c: RGB) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) p.set(x, y, c)
  }
  // two steps
  fill(0, 19, 30, 7, out)
  fill(1, 20, 28, 5, PAL.stone)
  fill(1, 20, 28, 1, PAL.stoneLight)
  fill(4, 14, 22, 6, out)
  fill(5, 15, 20, 4, PAL.stone)
  fill(5, 15, 20, 1, PAL.stoneLight)
  // two broken column stubs, one taller than the other
  for (const [x, top] of [[6, 4], [20, 8]] as [number, number][]) {
    fill(x - 1, top - 1, 6, 16 - top, out)
    fill(x, top, 4, 15 - top, PAL.stone)
    fill(x, top, 1, 15 - top, PAL.stoneLight)
    fill(x + 3, top, 1, 15 - top, PAL.stoneDark)
    // a broken, uneven top
    p.set(x + 2, top, out)
    p.set(x + 3, top, out)
  }
  // cracks and moss
  for (const [x, y] of [[12, 22], [13, 23], [22, 21]]) p.set(x, y, PAL.stoneDark)
  for (const [x, y] of [[2, 20], [3, 20], [26, 20], [9, 15], [17, 15], [6, 4], [7, 4]]) p.set(x, y, moss)
  for (let x = 0; x < 30; x++) if (bayer(x, 25) > 0.6) p.set(x, 25, PAL.stoneDark)
  const a: DecorArt = { img: p.toCanvas(), ax: 15, ay: 24, r: 14 }
  cache.set('plinth', a)
  return a
}
