// The island's buildings and stonework, repainted (Paul, 2026-12-01: "can you improve some of the
// buildings on the island? (pc hub, sand castle, etc. looks off"). The old pieces were flat blocks of
// one or two tones beside Flurmimon's textured trees and grass: the Pokémon Center hut was a red
// triangle on a white box, and the windmill's sails were 1 px lines, so it read as a sand castle.
//
// Everything here follows the island's own rules: lit from the top left, a few clean tones a
// material (no dithering), and every shape ringed in the darkest tone of its own colour, never
// black. Stone takes the island's stone (PAL), so Frost Isle, Ember Cove and the sky island keep
// their colours.
import type { DecorArt } from './decor'
import { PAL } from './island'
import { Pix, RGB, hash2, hex } from './pixel'

// ---------- helpers ----------
const key = (c: RGB) => (c[0] << 16) | (c[1] << 8) | c[2]
/** Every tone of a ramp knows the ramp's darkest, so an outline takes the colour it rings. */
const DARKEST = new Map<number, RGB>()
function ramp(...tones: (string | RGB)[]): RGB[] {
  const r = tones.map((t) => (typeof t === 'string' ? hex(t) : t))
  for (const t of r) DARKEST.set(key(t), r[0])
  return r
}
const shadeOf = (c: RGB, k: number): RGB => [Math.round(c[0] * k), Math.round(c[1] * k), Math.round(c[2] * k)]
const lift = (c: RGB, k: number): RGB => [Math.round(c[0] + (255 - c[0]) * k), Math.round(c[1] + (255 - c[1]) * k), Math.round(c[2] + (255 - c[2]) * k)]
/** The island's stone as a ramp of five, darkest first (it changes with the island). */
const stoneRamp = () => ramp(shadeOf(PAL.stoneDark, 0.52), PAL.stoneDark, PAL.stone, PAL.stoneLight, lift(PAL.stoneLight, 0.45))
/** Ring every opaque shape in the darkest tone of the colour it touches. */
function outline(p: Pix) {
  const add: [number, number, RGB][] = []
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++) {
      if (p.alpha(x, y) > 0) continue
      for (const [dx, dy] of [
        [0, 1],
        [1, 0],
        [-1, 0],
        [0, -1],
      ]) {
        if (p.alpha(x + dx, y + dy) < 200) continue
        const i = ((y + dy) * p.w + x + dx) * 4
        const c: RGB = [p.data[i], p.data[i + 1], p.data[i + 2]]
        add.push([x, y, DARKEST.get(key(c)) ?? shadeOf(c, 0.4)])
        break
      }
    }
  for (const [x, y, c] of add) p.set(x, y, c)
}
const rect = (p: Pix, x0: number, y0: number, w: number, h: number, c: RGB | ((x: number, y: number) => RGB)) => {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) p.set(x, y, typeof c === 'function' ? c(x, y) : c)
}
/** A soft shadow on the ground under a piece: a flat oval in two steps, drawn under everything. */
function groundShadow(p: Pix, cx: number, cy: number, rx: number, ry: number) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2
      if (d < 1 && !p.alpha(x, y)) p.set(x, y, [24, 40, 20], d < 0.5 ? 70 : 40)
    }
}
/** Rounded stone lumps shaded from the top left: the cave's mound and the doorway's rock. */
function lump(p: Pix, cx: number, cy: number, rx: number, ry: number, R: RGB[], seed: number) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const u = (x + 0.5 - cx) / rx
      const v = (y + 0.5 - cy) / ry
      const d = u * u + v * v
      if (d > 1) continue
      const lit = -0.6 * u - 0.75 * v + 0.3 * (1 - d) + (hash2(x >> 1, y >> 1, seed) - 0.5) * 0.14
      // mostly mid stone like Flurmimon's rocks, the palest only where the light lands squarely
      p.set(x, y, lit > 0.72 ? R[4] : lit > 0.4 ? R[3] : lit > -0.05 ? R[2] : R[1])
    }
}

// ---------- the Pokémon Center hut ----------
const ROOF = ramp('#6a1820', '#a82a34', '#d8434c', '#ee6a6c', '#ffa49a')
const WALL = ramp('#7a6a52', '#c2b294', '#e6dac0', '#f8f0de')
const GLASS = ramp('#1e3a5a', '#3a6a9a', '#7ab8e0', '#cfeefa')
const FRAME = ramp('#2a3446', '#e8eef4')
const AWN = ramp('#7a1c24', '#d8434c', '#f4ece0')
const BOX = ramp('#2e4a1e', '#4e7a2e', '#6fa640')
const BLOOM = ramp('#8a2a4a', '#f07aa8', '#ffd0e0')
const BALL = ramp('#2a2024', '#e04848', '#ffffff', '#f2eee6')
/**
 * The rebuilt Pokémon Center hut, 32 by 30: a red tiled roof with a white Poké Ball roundel, cream
 * walls on a stone footing, a glass double door under a striped awning, two framed windows (one
 * with a flower box) and a step. Its windows and door glow warm after dark (`live`).
 */
export function pcHut(): DecorArt {
  const W = 32
  const H = 30
  const p = new Pix(W, H)
  const S = stoneRamp()
  // the roof: a hip seen from the front and a little above, wider at the eaves
  for (let y = 3; y <= 14; y++) {
    const half = 7 + Math.round((y - 3) * 0.75)
    const x0 = 16 - half
    const x1 = 15 + half
    for (let x = x0; x <= x1; x++) {
      const t = (x - x0) / (x1 - x0) // 0 at the lit left end
      // courses of tiles every three rows, their joints staggered course by course
      const course = Math.floor((y - 3) / 3)
      const joint = (x + (course % 2 ? 2 : 0)) % 4 === 0 && (y - 3) % 3 !== 2
      let c = t < 0.35 ? ROOF[3] : t < 0.78 ? ROOF[2] : ROOF[1]
      if ((y - 3) % 3 === 2) c = t < 0.78 ? ROOF[1] : ROOF[0] // the shadowed lip of each course
      else if (joint) c = t < 0.5 ? ROOF[2] : ROOF[1]
      if (y === 3) c = ROOF[4] // the ridge catches the light
      p.set(x, y, c)
    }
  }
  // a chimney on the right slope
  rect(p, 22, 1, 3, 5, (x) => (x === 22 ? S[3] : S[2]))
  rect(p, 21, 0, 5, 1, S[4])
  // the Poké Ball on the roof's face: a white plate, a dark ring, then the ball itself
  for (let y = 0; y < 11; y++)
    for (let x = 0; x < 11; x++) {
      const r = Math.hypot(x - 5, y - 5)
      if (r > 5.3) continue
      let c: RGB = BALL[3] // the plate
      if (r <= 4.3) c = BALL[0] // the ring
      if (r <= 3.4) c = y < 5 ? (x + y < 8 && r > 1.5 ? lift(BALL[1], 0.35) : BALL[1]) : y === 5 ? BALL[0] : BALL[2]
      if (r <= 1.1) c = y === 5 && x === 5 ? BALL[2] : BALL[0] // the button
      p.set(11 + x, 2 + y, c)
    }
  // the eave's shadow on the wall
  rect(p, 2, 15, 28, 1, WALL[1])
  // walls: lit on the left, the right end in shade, on a stone footing
  rect(p, 2, 16, 28, 10, (x) => (x < 4 ? WALL[3] : x > 26 ? WALL[1] : WALL[2]))
  rect(p, 1, 26, 30, 2, (x, y) => (y === 26 ? S[3] : (x + 1) % 5 === 0 ? S[1] : S[2]))
  // two framed windows; the left one has a flower box
  for (const wx of [4, 22]) {
    rect(p, wx, 17, 6, 6, FRAME[1])
    rect(p, wx + 1, 18, 4, 4, (x, y) => (x + y < wx + 20 ? GLASS[3] : y > 19 ? GLASS[1] : GLASS[2]))
    rect(p, wx + 1, 20, 4, 1, FRAME[1]) // the cross bar
    rect(p, wx, 23, 6, 1, WALL[1]) // the sill's shadow
  }
  rect(p, 3, 23, 8, 2, (x, y) => (y === 23 ? BOX[2] : BOX[1]))
  for (const [x, y] of [
    [4, 22],
    [6, 22],
    [8, 22],
    [9, 23],
  ])
    p.set(x, y, BLOOM[1])
  p.set(5, 22, BLOOM[2])
  // the striped awning over the door, then the glass double door
  for (let x = 11; x <= 20; x++) {
    p.set(x, 16, Math.floor((x - 11) / 2) % 2 ? AWN[2] : AWN[1])
    p.set(x, 17, Math.floor((x - 11) / 2) % 2 ? AWN[2] : AWN[1])
  }
  for (let x = 11; x <= 20; x += 2) p.set(x, 18, AWN[1]) // a scalloped edge
  rect(p, 12, 19, 8, 7, FRAME[0])
  rect(p, 13, 19, 3, 7, (x, y) => (x === 13 && y < 23 ? GLASS[3] : GLASS[2]))
  rect(p, 16, 19, 3, 7, (x, y) => (x === 16 && y < 22 ? GLASS[3] : GLASS[1]))
  // the step
  rect(p, 11, 28, 10, 1, S[3])
  rect(p, 11, 29, 10, 1, S[1])
  outline(p)
  groundShadow(p, 16, 28.5, 16, 2)
  const img = p.toCanvas()
  return {
    img,
    ax: 16,
    ay: 28,
    r: 12,
    glow: { x: 0, y: -8, r: 24, rgb: '255, 210, 160' },
    live: (g, x, y, _t, night) => {
      // lit windows and a lit door after dark
      if (night <= 0.02) return
      g.globalAlpha = night * 0.9
      g.fillStyle = '#ffd890'
      for (const wx of [4, 22]) {
        g.fillRect(x - 16 + wx + 1, y - 28 + 18, 4, 2)
        g.fillRect(x - 16 + wx + 1, y - 28 + 21, 4, 1)
      }
      g.fillRect(x - 16 + 13, y - 28 + 19, 6, 7)
      g.fillStyle = '#fff2c8'
      g.fillRect(x - 16 + 13, y - 28 + 19, 1, 3)
      g.globalAlpha = 1
    },
  }
}

// ---------- the little windmill ----------
const PLASTER = ramp('#4a5262', '#8c96a8', '#c6ceda', '#eef2f6', '#ffffff')
const CAP = ramp('#3a2414', '#6a4228', '#8e5c36', '#b47c4c')
const DOOR = ramp('#3a2414', '#7a4e2c', '#a06a3c')
const SPAR = ramp('#3a2a1c', '#6a4e34', '#8c6a48')
const CLOTH = ramp('#7a6a4a', '#d8c8a2', '#f2e8cc', '#fffaea')
/**
 * The little windmill, 28 by 40: a whitewashed tower that tapers up from a stone footing, a
 * shingled wooden cap, an arched door and a small window. Its four sails are drawn each frame from
 * pre-painted turns (`sailFrames`): wooden spars with cream cloth on a lattice, about 13 px long.
 */
export function windmill(): DecorArt {
  const W = 28
  const H = 40
  const p = new Pix(W, H)
  const S = stoneRamp()
  // the tower: 8 px wide under the cap, 15 at the footing
  for (let y = 15; y <= 35; y++) {
    const half = 4 + Math.round(((y - 15) / 20) * 3.5)
    const x0 = 14 - half
    const x1 = 13 + half
    for (let x = x0; x <= x1; x++) {
      const t = (x - x0) / (x1 - x0)
      let c = t < 0.22 ? PLASTER[4] : t < 0.62 ? PLASTER[3] : t < 0.86 ? PLASTER[2] : PLASTER[1]
      if ((y - 15) % 5 === 4 && t > 0.1 && t < 0.9) c = t < 0.62 ? PLASTER[2] : PLASTER[1] // faint courses
      p.set(x, y, c)
    }
  }
  // the stone footing
  for (let y = 34; y <= 37; y++) for (let x = 5; x <= 22; x++) p.set(x, y, y === 34 ? S[3] : (x + y * 3) % 6 === 0 ? S[1] : x < 9 ? S[3] : x > 18 ? S[1] : S[2])
  // the cap: a shingled dome with a lit crown, overhanging the tower
  for (let y = 8; y <= 15; y++) {
    const half = y === 8 ? 3 : y === 9 ? 5 : 6 + (y >= 13 ? 1 : 0)
    for (let x = 14 - half; x <= 13 + half; x++) {
      const t = (x - (14 - half)) / (2 * half - 1)
      let c = t < 0.3 ? CAP[3] : t < 0.72 ? CAP[2] : CAP[1]
      if ((y - 8) % 2 === 1 && (x + y) % 3 === 0) c = CAP[1] // the shingles' edges
      if (y === 15) c = CAP[0]
      p.set(x, y, c)
    }
  }
  p.set(14, 7, CAP[2]) // the finial
  p.set(14, 6, CAP[3])
  // an arched door and a little window
  rect(p, 12, 29, 4, 5, (x) => (x === 12 ? DOOR[2] : DOOR[1]))
  p.set(13, 28, DOOR[1])
  p.set(14, 28, DOOR[1])
  p.set(15, 31, CAP[3]) // the handle
  rect(p, 13, 21, 2, 3, GLASS[1])
  p.set(13, 21, GLASS[3])
  outline(p)
  groundShadow(p, 14, 37.5, 12, 2)
  const frames = sailFrames()
  return {
    img: p.toCanvas(),
    ax: 14,
    ay: 37,
    r: 8,
    reach: { x0: -SAIL_R - 1, y0: -25 - SAIL_R - 1, x1: SAIL_R + 1, y1: 1 },
    live: (g, x, y, t) => {
      // a quarter turn every 3.5 seconds, as before (one turn in 14 s)
      const f = frames[Math.floor(((t / 14) * 4 * frames.length) % frames.length)]
      g.drawImage(f, x - SAIL_R - 1, y - 37 + 12 - SAIL_R - 1)
    },
  }
}
const SAIL_R = 14
let sails: HTMLCanvasElement[] | null = null
/** The sails at 24 steps of a quarter turn (they look the same every quarter turn). */
function sailFrames() {
  if (sails) return sails
  sails = []
  const N = 24
  const D = SAIL_R * 2 + 3
  const c = SAIL_R + 1
  for (let f = 0; f < N; f++) {
    const a0 = (f / N) * (Math.PI / 2)
    const p = new Pix(D, D)
    for (let y = 0; y < D; y++)
      for (let x = 0; x < D; x++) {
        const dx = x + 0.5 - c
        const dy = y + 0.5 - c
        const r = Math.hypot(dx, dy)
        if (r > SAIL_R + 0.4) continue
        // into the blade's own frame: along the spar (s) and across it (w)
        let a = Math.atan2(dy, dx) - a0
        a = ((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2)
        const s = r * Math.cos(a)
        const w = r * Math.sin(a)
        if (r < 2.2) {
          p.set(x, y, SPAR[2]) // the hub
          continue
        }
        if (w < 0.85) p.set(x, y, SPAR[1]) // the spar
        else if (s > 4 && s < SAIL_R && w < 4.6) {
          // the cloth on its lattice, lit nearer the hub
          const bar = Math.abs(((s - 4) % 3) - 1.5) < 0.45 || w > 3.75
          p.set(x, y, bar ? CLOTH[1] : s < 8 ? CLOTH[3] : CLOTH[2])
        }
      }
    p.set(c, c, SPAR[0])
    outline(p)
    sails.push(p.toCanvas())
  }
  return sails
}

// ---------- the stone lantern ----------
/**
 * A stone lantern, 14 by 24: a wide plinth, a short post, a ledge, the fire box with its window,
 * a broad roof with turned-up corners, and a small finial, with a little moss on the roof. The
 * window glows after dark (`live`).
 */
export function stoneLantern(): DecorArt {
  const p = new Pix(14, 24)
  const S = stoneRamp()
  const moss = ramp('#2b5a24', '#4e8a34', '#78b04a')
  const lit = (x: number, x0: number, x1: number) => (x === x0 ? S[4] : x === x1 ? S[1] : x - x0 < (x1 - x0) / 2 ? S[3] : S[2])
  // plinth, post and ledge
  rect(p, 2, 21, 10, 2, (x, y) => (y === 21 ? S[4] : lit(x, 2, 11)))
  rect(p, 5, 15, 4, 6, (x) => lit(x, 5, 8))
  rect(p, 3, 13, 8, 2, (x, y) => (y === 13 ? S[4] : lit(x, 3, 10)))
  // the fire box and its window
  rect(p, 3, 8, 8, 5, (x) => lit(x, 3, 10))
  rect(p, 5, 9, 4, 3, hex('#4a3428'))
  p.set(5, 9, hex('#6a4a34'))
  // the roof: broad eaves with turned-up corners, rising to a ridge
  for (let y = 3; y <= 7; y++) {
    const half = y === 3 ? 2 : y === 4 ? 4 : y === 5 ? 5 : 7
    for (let x = 7 - half; x <= 6 + half; x++) p.set(x, y, y === 7 ? S[1] : y === 3 ? S[4] : x < 7 ? S[3] : S[2])
  }
  p.set(0, 6, S[3])
  p.set(13, 6, S[2])
  // the finial
  rect(p, 6, 1, 2, 2, (x) => (x === 6 ? S[4] : S[2]))
  p.set(6, 0, S[3])
  // moss on the roof and the plinth
  for (const [x, y, t] of [
    [3, 5, 2],
    [4, 4, 1],
    [5, 4, 2],
    [2, 6, 1],
    [3, 21, 2],
    [4, 21, 1],
  ] as const)
    p.set(x, y, moss[t])
  outline(p)
  return {
    img: p.toCanvas(),
    ax: 7,
    ay: 22,
    r: 5,
    glow: { x: 0, y: -12, r: 22, rgb: '255, 196, 120' },
    live: (g, x, y, _t, night) => {
      if (night <= 0.02) return
      g.globalAlpha = night
      g.fillStyle = '#ffcf80'
      g.fillRect(x - 2, y - 13, 4, 3)
      g.fillStyle = '#fff4d0'
      g.fillRect(x - 1, y - 12, 2, 1)
      g.globalAlpha = 1
    },
  }
}

// ---------- the dungeon doorway ----------
/**
 * The dungeon doorway in the cliff beside the pier steps, 18 by 15: an arch of cut stone blocks
 * with a pale keystone, on two jambs, and stairs stepping down into the dark, with a tuft of moss
 * on top. Anchor at the threshold's middle.
 */
export function dungeonDoor(): { img: HTMLCanvasElement; ax: number; ay: number } {
  const W = 18
  const H = 15
  const p = new Pix(W, H)
  const S = stoneRamp()
  const cx = 9
  const cy = 8
  const dark = ramp('#0c0a0a', '#1c1816', '#2c2622', '#3e3630')
  const moss = ramp('#2b5a24', '#4e8a34', '#78b04a')
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const r = Math.hypot(dx, dy)
      const above = y < cy
      const outer = above ? r <= 8.6 : x >= 0 && x < W
      if (!outer) continue
      const innerOpen = above ? r < 5.2 : x >= 4 && x <= 13
      if (innerOpen) {
        // the way down: dark, with step edges catching a little light near the mouth
        const step = !above && (y - cy) % 2 === 0 && y > cy
        p.set(x, y, step ? (y < 12 ? dark[3] : dark[2]) : y < cy + 1 ? dark[0] : dark[1])
        continue
      }
      if (above) {
        // voussoirs: blocks between radial joints; the keystone at the top is pale
        const ang = Math.atan2(-dy, dx) // 0 right, pi/2 up
        const seg = Math.floor((ang / Math.PI) * 7)
        const jointA = Math.abs(((ang / Math.PI) * 7) % 1) < 0.12
        const key = seg === 3
        let c = key ? S[4] : dx < -2 ? S[3] : dx > 2 ? S[2] : S[3]
        if (r > 7.6) c = dx < 0 ? S[2] : S[1] // the arch's outer face
        if (jointA && r < 7.6) c = S[1]
        p.set(x, y, c)
      } else {
        // the jambs: stacked blocks, lit on the left one
        const left = x < 4
        const course = (y - cy) % 3 === 2
        p.set(x, y, course ? S[1] : left ? (x === 0 ? S[4] : S[3]) : x === W - 1 ? S[1] : S[2])
      }
    }
  for (const [x, y, t] of [
    [5, 1, 2],
    [6, 0, 1],
    [7, 1, 2],
    [4, 2, 1],
    [12, 1, 1],
  ] as const)
    p.set(x, y, moss[t])
  outline(p)
  return { img: p.toCanvas(), ax: 9, ay: 14 }
}

// ---------- the cave ----------
/**
 * The cave habitat, 28 by 19: a mound of three rounded boulders lit from the top left, moss on
 * its crown, a dark mouth with a lip of lighter stone, and a pebble or two at its foot.
 */
export function caveMound(snow = false): { img: HTMLCanvasElement; ax: number; ay: number; flat: boolean } {
  const W = 28
  const H = 19
  const p = new Pix(W, H)
  const S = stoneRamp()
  // moss on the crown, or snow on Frost Isle, where green read as a mistake (2026-12-07)
  const moss = snow ? ramp('#5a6e8a', '#a8bcd4', '#d8e6f4', '#ffffff') : ramp('#2b5a24', '#4e8a34', '#78b04a', '#9ccc64')
  lump(p, 7.5, 12, 7.5, 7, S, 3)
  lump(p, 20, 12.5, 7.5, 6.5, S, 5)
  lump(p, 14, 9, 9.5, 8.5, S, 7)
  // moss on the crown
  for (let y = 0; y < 7; y++)
    for (let x = 0; x < W; x++) {
      if (!p.alpha(x, y)) continue
      const u = (x + 0.5 - 13) / 8
      const v = (y + 0.5 - 2) / 3.4
      if (u * u + v * v < 1 && hash2(x, y, 11) < 0.8) p.set(x, y, v < -0.2 ? moss[3] : u < 0 ? moss[2] : moss[1])
    }
  // the mouth: a lip of pale stone round a dark arch, darker the further in
  for (let y = 7; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5 - 14) / 5.6
      const v = (y + 0.5 - 18.5) / 10.5
      const d = u * u + v * v
      if (d > 1.18) continue
      if (d > 1) p.set(x, y, S[3])
      else p.set(x, y, d > 0.62 ? hex('#3a332e') : d > 0.3 ? hex('#241f1c') : hex('#15110f'))
    }
  // pebbles at its foot
  for (const [x, y] of [
    [3, 18],
    [24, 18],
  ]) {
    p.set(x, y, S[3])
    p.set(x + 1, y, S[2])
  }
  outline(p)
  return { img: p.toCanvas(), ax: 14, ay: 18, flat: false }
}

// ---------- Ember Cove's volcano ----------
const BASALT = ramp('#24140f', '#3e261d', '#5a3a2c', '#7a5240', '#9c7058')
const LAVA = ramp('#5a1408', '#a8301a', '#e0602a', '#ffa040', '#ffe08a')
/**
 * Ember Cove's volcano, 42 by 32 (Paul, 2026-12-07: "bottom of the volcano looks bad"). The old
 * one was a dithered trapezoid on a ruled bottom edge with a near-black outline. This one is a cone
 * whose flanks flare out into a rounded skirt, so its foot curves into the ground like a hill seen
 * from above; ridges run down the slope, the crater glows inside a lit rim, one lava channel runs
 * down the near side into a small pool, and a soft shadow sits under the skirt. Lit from the top
 * left and ringed in the darkest basalt, never black.
 */
export function volcano(): DecorArt {
  const W = 42
  const H = 32
  const p = new Pix(W, H)
  const cx = 21
  const top = 6
  const foot = 27 // the skirt's middle row
  const half = (y: number) => {
    const t = Math.max(0, Math.min(1, (y - top) / (foot - top)))
    return 6.5 + 12.5 * Math.pow(t, 1.6)
  }
  groundShadow(p, cx + 1, foot + 1, 20, 4)
  for (let y = top; y < H; y++)
    for (let x = 0; x < W; x++) {
      const hw = half(Math.min(y, foot))
      const u = (x + 0.5 - cx) / hw
      if (Math.abs(u) > 1) continue
      // the skirt rounds off below the middle row, so there is no ruled bottom edge
      if (y > foot && (y - foot) / 4.2 > Math.sqrt(1 - u * u)) continue
      const v = (y - top) / (foot - top)
      // light from the top left, a lit shoulder, a dark far flank, gullies down the slope
      let lit = -0.85 * u - 0.25 * v + 0.15
      const gully = Math.sin(u * 7.2 + v * 1.3) > 0.72 && v > 0.15
      if (gully) lit -= 0.35
      lit += (hash2(x >> 1, y >> 1, 41) - 0.5) * 0.08
      const tone = lit > 0.55 ? 4 : lit > 0.18 ? 3 : lit > -0.25 ? 2 : 1
      p.set(x, y, BASALT[tone])
    }
  // the crater: a lit rim, then the glow inside, brightest at the back where you look into it
  for (let y = top - 3; y <= top + 3; y++)
    for (let x = cx - 9; x <= cx + 9; x++) {
      const d = ((x + 0.5 - cx) / 8) ** 2 + ((y + 0.5 - top) / 2.6) ** 2
      if (d > 1) continue
      if (d > 0.62) p.set(x, y, y < top ? BASALT[4] : BASALT[3])
      else p.set(x, y, y < top - 0.5 ? LAVA[4] : d > 0.3 ? LAVA[2] : LAVA[3])
    }
  // one lava channel down the near side, wandering a little, pooling near the foot
  let lx = cx + 3
  for (let y = top + 3; y < foot - 2; y++) {
    lx += Math.round(Math.sin(y * 0.7) * 0.6)
    const w = y > foot - 7 ? 2 : 1
    for (let k = 0; k <= w; k++) p.set(lx + k, y, k === 0 ? LAVA[3] : LAVA[2])
    p.set(lx + w + 1, y, LAVA[1])
  }
  for (let x = lx - 2; x <= lx + 4; x++) {
    p.set(x, foot - 2, x === lx - 2 || x === lx + 4 ? LAVA[1] : LAVA[2])
    if (x > lx - 2 && x < lx + 4) p.set(x, foot - 1, LAVA[1])
  }
  p.set(lx + 1, foot - 2, LAVA[4])
  outline(p)
  return {
    img: p.toCanvas(),
    ax: cx,
    ay: foot + 2,
    r: 14,
    glow: { x: 0, y: -(foot + 2 - top), r: 34, rgb: '255, 140, 60' },
    live: (g, x, y, t) => {
      // smoke rising slowly from the crater, three puffs on their own clocks
      for (let i = 0; i < 3; i++) {
        const k = (t / 6 + i / 3) % 1
        g.globalAlpha = 0.3 * (1 - k)
        g.fillStyle = '#9a8e88'
        const s = 2 + Math.round(k * 3)
        g.fillRect(Math.round(x - 2 + Math.sin(t / 2 + i) * 3 + k * 6), Math.round(y - (foot + 2 - top) - 3 - k * 22), s, s)
      }
      g.globalAlpha = 1
    },
  }
}
