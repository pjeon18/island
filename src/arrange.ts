// Arrange mode (Paul, 2026-11-18: "make all the decorations placeable in available space on the
// island via pick/drag and drop, an edit mode where it just shows the island and not Pokémon").
//
// Decorations keep their spots (a to i) as identities, so the number you can place still opens
// with focused hours and the Pokédex, and friends' saved scenes stay valid. Each one can now
// stand anywhere it fits: fully on land, clear of the tree, bush, habitats, the nest, the tall
// grass, the pier steps and the other decorations. Positions live in save.decor.pos.
import { click } from './audio'
import { CURSOR } from './cursors'
import { CATALOG, DecorArt, SLOTS, decorArt } from './decor'
import type { Game } from './game'
import { grassHabitatArt, habitatArt, habitatSpot } from './habitats'
import { HABITATS, type Habitat } from './game'
import type { Hud } from './hud'
import { H, W } from './island'
import { LANDMARK_SPOTS, landmarkArt, spotOf as landmarkSpot } from './landmarks'
import { NEST_SPOT, Scene, nestArt } from './scene'

interface Deps {
  canvas: HTMLCanvasElement
  scene: Scene
  game: Game
  hud: Hud
  /** Persist, publish and redraw the decorations. */
  save: () => void
  /** Redraw the landmarks, with the hut left out while it is being dragged. */
  landmarks: (hideHut?: boolean) => void
  /** Whose decorations: Home's by default, or the Friend Island's (2026-11-30). */
  place?: DecorPlace
}
export interface DecorState {
  owned: string[]
  slots: Record<string, string | null>
  pos?: Record<string, { x: number; y: number }>
}
/** The decorations an island arranges: their state, the spots, and which stored ones may go here. */
export interface DecorPlace {
  state: () => DecorState
  slots: { id: string; x: number; y: number; minHours?: number; milestone?: number }[]
  slotOpen: (sl: { minHours?: number; milestone?: number }) => boolean
  placeable: (id: string) => boolean
  name: (id: string) => string
  /** The Friend Island: no habitats, nest, pier, dock or hut to keep clear of. */
  friend?: boolean
}
/** The rebuilt hut moves like a decoration in arrange mode, but can't be put away (2026-11-30). */
const HUT = 'hut'
/**
 * Habitats move like decorations too (Paul, 2026-12-07: "could we have habitats be moveable?").
 * Each is a slot named `hab:<id>`, and where it stands is kept with the decorations' spots, so it
 * belongs to its island and friends see it where you put it. They can't be put away.
 */
const HAB = 'hab:'
const isHab = (slot: string) => slot.startsWith(HAB)
const habOf = (slot: string) => slot.slice(HAB.length) as Habitat
const habArt = (id: Habitat): DecorArt => {
  const a = id === 'grass' ? grassHabitatArt() : habitatArt(id)!
  return { img: a.img, ax: a.ax, ay: a.ay, r: 10 }
}
/** The egg nest moves too, and can't be put away (Paul, 2026-12-07: "should be ... moveable"). */
const NEST_SLOT = 'nest'
// its reach covers the eggs that sit up in the straw, so nothing stands over them
const nestDecor = (): DecorArt => ({ ...nestArt(), r: 8, reach: { x0: -8, x1: 8, y0: -9, y1: 2 } })
type Oval = { x: number; y: number; rx: number; ry: number }

const opaqueCols = new WeakMap<HTMLCanvasElement, number[]>()
function cols(img: HTMLCanvasElement) {
  let c = opaqueCols.get(img)
  if (c) return c
  const d = img.getContext('2d')!.getImageData(0, 0, img.width, img.height).data
  c = []
  for (let x = 0; x < img.width; x++)
    for (let y = 0; y < img.height; y++)
      if (d[(y * img.width + x) * 4 + 3] > 40) {
        c.push(x)
        break
      }
  opaqueCols.set(img, c)
  return c
}
/** A picture's solid pixels (shadows and soft edges left out) and how many there are. */
const masks = new WeakMap<HTMLCanvasElement, { a: Uint8Array; n: number }>()
function maskOf(img: HTMLCanvasElement) {
  let m = masks.get(img)
  if (m) return m
  const d = img.getContext('2d')!.getImageData(0, 0, img.width, img.height).data
  const a = new Uint8Array(img.width * img.height)
  let n = 0
  for (let i = 0; i < a.length; i++) if (d[i * 4 + 3] > 120) (a[i] = 1), n++
  m = { a, n: Math.max(1, n) }
  masks.set(img, m)
  return m
}
const SLIVER = 0.03
/** How far (island px) a refused drop looks for the nearest open spot. */
const SNAP = 24
/** How many solid pixels two pictures share, each placed by its top-left corner. */
function overlapPx(A: HTMLCanvasElement, ax: number, ay: number, B: HTMLCanvasElement, bx: number, by: number) {
  ax = Math.round(ax)
  ay = Math.round(ay)
  bx = Math.round(bx)
  by = Math.round(by)
  const x0 = Math.max(ax, bx)
  const x1 = Math.min(ax + A.width, bx + B.width)
  const y0 = Math.max(ay, by)
  const y1 = Math.min(ay + A.height, by + B.height)
  if (x0 >= x1 || y0 >= y1) return 0
  const ma = maskOf(A).a
  const mb = maskOf(B).a
  let n = 0
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) if (ma[(y - ay) * A.width + (x - ax)] && mb[(y - by) * B.width + (x - bx)]) n++
  return n
}
/** How many of a picture's solid pixels fall inside a box. */
function inBox(A: HTMLCanvasElement, ax: number, ay: number, b: { x0: number; x1: number; y0: number; y1: number }) {
  ax = Math.round(ax)
  ay = Math.round(ay)
  const x0 = Math.max(ax, Math.floor(b.x0))
  const x1 = Math.min(ax + A.width, Math.ceil(b.x1))
  const y0 = Math.max(ay, Math.floor(b.y0))
  const y1 = Math.min(ay + A.height, Math.ceil(b.y1))
  if (x0 >= x1 || y0 >= y1) return 0
  const ma = maskOf(A).a
  let n = 0
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (ma[(y - ay) * A.width + (x - ax)]) n++
  return n
}
const foot = (art: DecorArt, x: number, y: number): Oval => {
  const c = cols(art.img)
  const w = c.length ? c[c.length - 1] - c[0] + 1 : art.img.width
  return { x: x - art.ax + (c[0] ?? 0) + w / 2, y, rx: Math.max(5, w * 0.45), ry: 5 }
}
const hits = (a: Oval, b: Oval) => ((a.x - b.x) / (a.rx + b.rx)) ** 2 + ((a.y - b.y) / (a.ry + b.ry)) ** 2 < 1

/** The frontmost placed decoration under a point, by its pixels: its spot (a to i) and what it is. */
export function decorAt(scene: Scene, x: number, y: number) {
  let best: { slot: string; id: string; y: number } | null = null
  for (const p of scene.placedDecor) {
    if (!p.slot) continue
    const ix = Math.floor(x - (p.x - p.art.ax))
    const iy = Math.floor(y - (p.y - p.art.ay))
    if (ix < 0 || iy < 0 || ix >= p.art.img.width || iy >= p.art.img.height) continue
    if (p.art.img.getContext('2d')!.getImageData(ix, iy, 1, 1).data[3] < 40) continue
    if (!best || p.y > best.y) best = { slot: p.slot, id: p.id ?? '', y: p.y }
  }
  return best
}
const thumbs = new Map<string, string>()
/** A decoration's picture for the bar, cropped to its pixels. */
function thumb(id: string) {
  let u = thumbs.get(id)
  if (u) return u
  const art = decorArt(id)
  if (!art) return ''
  u = art.img.toDataURL()
  thumbs.set(id, u)
  return u
}

export function createArrange(d: Deps) {
  const { canvas, scene, game, hud } = d
  let active = false
  let selected: string | null = null // a slot id
  let drag: { slot: string; dx: number; dy: number; x: number; y: number; ok: boolean; moved: boolean } | null = null
  const bar = document.createElement('div')
  bar.className = 'hud-arrange px-panel'
  bar.hidden = true
  hud.el.append(bar)

  const P: DecorPlace = d.place ?? {
    state: () => game.save.decor,
    slots: SLOTS,
    slotOpen: (sl) => game.slotOpen(sl),
    placeable: (id) => CATALOG.some((c) => c.id === id && (!c.frost || game.frostOpen)),
    name: (id) => CATALOG.find((c) => c.id === id)?.name ?? id,
  }
  const D = () => P.state()
  const isl = () => scene.island
  const pos = () => (D().pos ??= {})
  const hutHere = () => false // the hut is no longer a landmark (Paul, 2026-12-04)
  const hutSpot = () => landmarkSpot('hut', game.save.hutAt)
  const hutArt = () => landmarkArt('hut', true)
  /** The habitats built on this island (none on the Friend Island). */
  const habs = (): Habitat[] => (P.friend ? [] : game.save.habitats)
  const spotOf = (slot: string) =>
    slot === HUT ? hutSpot() : isHab(slot) ? habitatSpot(habOf(slot), pos()) : slot === NEST_SLOT ? pos().nest ?? NEST_SPOT : pos()[slot] ?? P.slots.find((s) => s.id === slot)!
  /** Pieces that move but are never put away: the hut, the habitats and the nest. */
  const fixedPiece = (slot: string | null) => slot === HUT || slot === NEST_SLOT || (!!slot && isHab(slot))
  /** What a slot shows: its decoration, the hut, or a habitat. */
  const artOf = (slot: string) =>
    slot === HUT ? hutArt() : isHab(slot) ? habArt(habOf(slot)) : slot === NEST_SLOT ? (P.friend ? undefined : nestDecor()) : D().slots[slot] ? decorArt(D().slots[slot]!) : undefined
  /** Ground a piece may not stand on that has no picture to compare. */
  function blocked(): Oval[] {
    const i = isl()
    if (P.friend) {
      const out: Oval[] = [{ x: i.tree.x, y: i.tree.y, rx: 12, ry: 6 }]
      const f = i.fall
      if (f) {
        // the spring and its stream down to the waterfall
        out.push({ x: f.pool.x, y: f.pool.y, rx: f.pool.rx + 4, ry: f.pool.ry + 3 })
        for (let y = f.pool.y + f.pool.ry; y <= Math.max(...f.lip); y += 4) out.push({ x: (f.x0 + f.x1) / 2, y, rx: 5, ry: 3 })
      }
      return out
    }
    // The tree, bush, tall grass, habitats and nest are tested by their pixels in `fits`; these
    // ovals are only for ground that has no picture to compare: the pier steps and the doorway.
    const out: Oval[] = [{ x: i.dock.x + i.dock.w / 2, y: i.dock.y0, rx: i.dock.w / 2 + 6, ry: 10 }]
    if (scene.gate) out.push({ x: scene.gate.x, y: scene.gate.y, rx: 10, ry: 6 })
    if (game.save.island === 'home') out.push({ ...LANDMARK_SPOTS.pier, rx: 16, ry: 8 })
    return out
  }
  /** The rebuilt hut's ground and the wall above it (2026-11-30): nothing stands on it or behind it. */
  function onHut(art: DecorArt, x: number, y: number) {
    if (!hutHere()) return false
    const h = hutSpot()
    if (hits(foot(art, x, y), { x: h.x, y: h.y, rx: 16, ry: 6 })) return true
    // the hut's whole picture: nothing stands where its roof would hide it (sized from the art, 2026-12-01)
    const a = hutArt()
    return x > h.x - a.ax - 1 && x < h.x + a.img.width - a.ax + 1 && y > h.y - a.ay - 1 && y <= h.y
  }
  /** Can this decoration stand here: fully on land and clear of everything else? */
  /** Why the last `fits` said no, for `__island.arrange.test` in dev. */
  let why = ''
  function fits(slot: string, art: DecorArt, x: number, y: number) {
    const { top, edge } = isl()
    for (const c of cols(art.img)) {
      const X = x - art.ax + c
      // the tall grass is centred on its spot, so its lower half must be on land too
      const rows = slot === HAB + 'grass' ? [y, y - 3, y + Math.round(art.img.height - art.ay) - 3] : [y, y - 3]
      for (const Y of rows) if (X < 0 || X >= W || Y < 0 || Y >= H || !top[Y * W + X] || edge[Y * W + X] < 2) { why = 'off land'; return false }
    }
    const me = foot(art, x, y)
    { const bb = blocked().find((b) => hits(me, b)); if (bb) { why = 'ground'; return false } }
    if (slot !== HUT && onHut(art, x, y)) { why = 'hut'; return false }
    // No two pictures may stand in each other (Paul, 2026-12-07: "things on top of each other"), but
    // the test is by their pixels, not their boxes: a tree's wide crown over a narrow trunk left no
    // room on the lawn around it when boxes were compared, so nothing could be moved at all. A sliver
    // of shared pixels (3% of the smaller picture) reads as depth and is allowed.
    type Box = { x0: number; x1: number; y0: number; y1: number }
    type Pic = { img: HTMLCanvasElement; ax: number; ay: number; reach?: Box }
    const clashPic = (b: Pic, bx: number, by: number) => {
      const shared = overlapPx(art.img, x - art.ax, y - art.ay, b.img, bx - b.ax, by - b.ay)
      if (shared > SLIVER * Math.min(maskOf(art.img).n, maskOf(b.img).n)) return true
      // turning sails are drawn live, beyond the picture: keep clear of their circle's box
      const r1 = art.reach
      const r2 = b.reach
      if (r2 && inBox(art.img, x - art.ax, y - art.ay, { x0: bx + r2.x0, x1: bx + r2.x1, y0: by + r2.y0, y1: by + r2.y1 }) > SLIVER * maskOf(art.img).n) return true
      if (r1 && inBox(b.img, bx - b.ax, by - b.ay, { x0: x + r1.x0, x1: x + r1.x1, y0: y + r1.y0, y1: y + r1.y1 }) > SLIVER * maskOf(b.img).n) return true
      return false
    }
    {
      const { tree, bush, grassPatch: gp } = isl()
      const fa = scene.fixedArt
      if (clashPic(fa.tree, tree.x, tree.y)) { why = 'tree'; return false }
      if (!P.friend) {
        if (clashPic(fa.bush, bush.x, bush.y)) { why = 'bush'; return false }
        // the island's tall grass: a patch of tufts, so its box
        if (gp.r > 0 && inBox(art.img, x - art.ax, y - art.ay, { x0: gp.x - gp.r - 6, y0: gp.y - gp.r * 0.6 - 16, x1: gp.x + gp.r + 6, y1: gp.y + gp.r * 0.6 + 3 }) > SLIVER * maskOf(art.img).n) { why = 'tall grass'; return false }
      }
      // the landmarks (Ember's volcano, Home's hut), the hut being moved excepted
      if (slot !== HUT) for (const l of scene.landmarkList) if (clashPic(l.art, l.x, l.y)) { why = 'landmark'; return false }
    }
    const others: [string, DecorArt][] = []
    for (const [s, id] of Object.entries(D().slots)) {
      const a = id ? decorArt(id) : undefined
      if (a && s !== slot) others.push([s, a])
    }
    for (const h of habs()) if (HAB + h !== slot) others.push([HAB + h, habArt(h)])
    // the nest, and the eggs and Day Care pair around it: a little room beyond its straw
    if (!P.friend && slot !== NEST_SLOT) others.push([NEST_SLOT, nestDecor()])
    for (const [s, a] of others) {
      const p = spotOf(s)
      if (clashPic(a, p.x, p.y)) { why = s; return false }
    }
    return true
  }
  /** The nearest spot this decoration fits, searching outward from (x, y). */
  function nearestFit(slot: string, art: DecorArt, x: number, y: number, maxR = 120) {
    for (let r = 0; r < maxR; r += 2)
      for (let k = 0; k < Math.max(1, r * 3); k++) {
        const a = (k / Math.max(1, r * 3)) * Math.PI * 2
        const px = Math.round(x + Math.cos(a) * r)
        const py = Math.round(y + Math.sin(a) * r * 0.6)
        if (fits(slot, art, px, py)) return { x: px, y: py }
      }
    return null
  }
  const toIsland = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }
  /** The frontmost habitat whose picture is under a point. */
  const habAt = (x: number, y: number) => {
    let best: { slot: string; y: number } | null = null
    for (const h of habs()) {
      const a = habArt(h)
      const p = spotOf(HAB + h)
      const ix = Math.floor(x - (p.x - a.ax))
      const iy = Math.floor(y - (p.y - a.ay))
      if (ix < 0 || iy < 0 || ix >= a.img.width || iy >= a.img.height) continue
      if (a.img.getContext('2d')!.getImageData(ix, iy, 1, 1).data[3] < 40) continue
      if (!best || p.y > best.y) best = { slot: HAB + h, y: p.y }
    }
    return best
  }
  /** The nest, if a point is on it (its straw and the eggs above). */
  const nestHit = (x: number, y: number) => {
    if (P.friend) return null
    const p = spotOf(NEST_SLOT)
    return Math.abs(x - p.x) <= 8 && y >= p.y - 8 && y <= p.y + 3 ? { slot: NEST_SLOT, y: p.y } : null
  }
  const pick = (x: number, y: number) => {
    const d = decorAt(scene, x, y)
    const hb = habAt(x, y)
    const ns = nestHit(x, y)
    const front = [d, hb, ns].filter(Boolean).sort((a, b) => b!.y - a!.y)[0]
    if (front) return front.slot
    if (!hutHere()) return null
    const a = hutArt()
    const h = hutSpot()
    const ix = Math.floor(x - (h.x - a.ax))
    const iy = Math.floor(y - (h.y - a.ay))
    if (ix < 0 || iy < 0 || ix >= a.img.width || iy >= a.img.height) return null
    return a.img.getContext('2d')!.getImageData(ix, iy, 1, 1).data[3] >= 40 ? HUT : null
  }
  const redraw = () => {
    scene.setDecor(D().slots, pos())
    if (!P.friend) scene.setHabitats(game.save.habitats, pos())
  }

  // ---------- the marker: a soft ring at the foot, gold when it fits and red when it doesn't ----------
  scene.arrangeOverlay = (g) => {
    const slot = drag?.slot ?? selected
    if (!slot) return
    const art = artOf(slot)
    if (!art) return
    const p = drag ? drag : spotOf(slot)
    const f = foot(art, p.x, p.y)
    const ok = drag ? drag.ok : true
    g.strokeStyle = ok ? '#f8d030' : '#e84848'
    g.lineWidth = 1
    g.beginPath()
    g.ellipse(Math.round(f.x) + 0.5, Math.round(f.y) + 0.5, f.rx + 1, f.ry + 1, 0, 0, Math.PI * 2)
    g.stroke()
    if (drag) {
      // the dragged piece follows the pointer, faded where it can't go
      g.globalAlpha = ok ? 0.9 : 0.5
      g.drawImage(art.img, drag.x - art.ax, drag.y - art.ay)
      g.globalAlpha = 1
    }
  }

  // ---------- pointer ----------
  const down = (e: PointerEvent) => {
    if (!active) return
    e.preventDefault()
    e.stopImmediatePropagation()
    const { x, y } = toIsland(e)
    const slot = pick(x, y)
    selected = slot
    if (slot) {
      const p = spotOf(slot)
      drag = { slot, dx: p.x - x, dy: p.y - y, x: p.x, y: p.y, ok: true, moved: false }
      canvas.setPointerCapture(e.pointerId)
      // hide the real one while its ghost follows the pointer
      if (slot === HUT) d.landmarks(true)
      else if (isHab(slot)) scene.hideHabitat(habOf(slot))
      else if (slot === NEST_SLOT) scene.nestHidden = true
      else scene.setDecor({ ...D().slots, [slot]: null }, pos())
    }
    render()
  }
  const move = (e: PointerEvent) => {
    if (!active) return
    const { x, y } = toIsland(e)
    if (!drag) {
      canvas.style.cursor = pick(x, y) ? CURSOR.grab : ''
      return
    }
    const nx = Math.round(x + drag.dx)
    const ny = Math.round(y + drag.dy)
    if (nx === drag.x && ny === drag.y) return
    drag.x = nx
    drag.y = ny
    drag.moved = true
    bar.classList.add('dragging') // the strip fades so the shore under it shows (Paul, 2026-11-30)
    const art = artOf(drag.slot)!
    drag.ok = fits(drag.slot, art, nx, ny)
    canvas.style.cursor = CURSOR.grabbing
  }
  const up = (e: PointerEvent) => {
    if (!active || !drag) return
    e.preventDefault()
    if (drag.moved && !drag.ok) {
      // a drop just off an open spot lands on the nearest one instead of being refused
      const at = nearestFit(drag.slot, artOf(drag.slot)!, drag.x, drag.y, SNAP)
      if (at) Object.assign(drag, at, { ok: true })
    }
    if (drag.moved && drag.ok) {
      if (drag.slot === HUT) game.save.hutAt = { x: drag.x, y: drag.y }
      else pos()[drag.slot] = { x: drag.x, y: drag.y }
      click()
    } else if (drag.moved) hud.toast("It doesn't fit there.")
    if (drag.slot === HUT) d.landmarks()
    if (isHab(drag.slot)) scene.hideHabitat(null)
    if (drag.slot === NEST_SLOT) scene.nestHidden = false
    bar.classList.remove('dragging')
    drag = null
    redraw()
    render()
  }
  // capture phase, so the island's own tap handlers never see arrange-mode presses
  canvas.addEventListener('pointerdown', down, true)
  canvas.addEventListener('pointermove', move, true)
  canvas.addEventListener('pointerup', up, true)
  canvas.addEventListener('click', (e) => active && (e.stopImmediatePropagation(), e.preventDefault()), true)

  // ---------- the bar: what's selected, what's stored, Done ----------
  function render() {
    const s = D()
    const open = P.slots.filter((sl) => P.slotOpen(sl))
    const free = open.filter((sl) => !s.slots[sl.id])
    const placed = new Set(Object.values(s.slots).filter(Boolean))
    const stored = s.owned.filter((id) => !placed.has(id) && P.placeable(id))
    const name = P.name
    const sel = selected === HUT ? 'Pokémon Center hut' : selected === NEST_SLOT ? 'Egg nest' : selected && isHab(selected) ? HABITATS.find((h) => h.id === habOf(selected!))?.name ?? 'Habitat' : selected && s.slots[selected] ? name(s.slots[selected]!) : null
    // one strip along the bottom edge, so the island stays in view (Paul, 2026-11-30): what to do and
    // the buttons on top, the stored decorations as pictures in a row you can scroll
    const tip = sel ? `${sel}. Drag it to move it.` : stored.length && !free.length ? 'No free spots. Put one away to make room.' : stored.length ? 'Drag a decoration or a habitat to move it, or tap a stored one to place it.' : 'Drag a decoration or a habitat to move it.'
    bar.innerHTML = `
      <div class="arr-top">
        <p>${tip}</p>
        <div class="row-actions">
          ${sel && !fixedPiece(selected) ? '<button class="px-btn small" data-a-store="1">Put away</button>' : ''}
          <button class="px-btn small primary" data-a-done="1">Done</button>
        </div>
      </div>
      ${stored.length ? `<div class="arr-items">${stored.map((id) => `<button class="arr-item" data-a-place="${id}" title="${name(id)}" aria-label="Place the ${name(id)}" ${free.length ? '' : 'disabled'}><img src="${thumb(id)}" alt="" /><span>${name(id)}</span></button>`).join('')}</div>` : ''}`
  }
  bar.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('button')
    if (!t) return
    e.stopPropagation()
    const s = D()
    if (t.dataset.aDone) return close()
    if (t.dataset.aStore && selected && !fixedPiece(selected)) {
      s.slots[selected] = null
      delete pos()[selected]
      selected = null
      redraw()
      return render()
    }
    const id = t.dataset.aPlace
    if (id) {
      const slot = P.slots.find((sl) => P.slotOpen(sl) && !s.slots[sl.id])
      const art = decorArt(id)
      if (!slot || !art) return
      // it goes to the nearest open ground to the middle of the island
      const at = nearestFit(slot.id, art, 120, 100)
      if (!at) return hud.toast('There is no room for it.')
      s.slots[slot.id] = id
      pos()[slot.id] = at
      selected = slot.id
      redraw()
      render()
    }
  })

  /** Arrange mode, with a decoration chosen by what it is, or by its spot (a double-click on it). */
  function open(select?: string, slot?: string) {
    if (game.inSession) return hud.toast('Arrange the island at your break.')
    active = true
    scene.arranging = true
    hud.closeSheet()
    hud.hideSummary()
    hud.dropAsks()
    hud.el.classList.add('arranging')
    selected = slot ?? (select ? (Object.entries(D().slots).find(([, v]) => v === select)?.[0] ?? null) : null)
    bar.hidden = false
    render()
  }
  function close() {
    active = false
    drag = null
    selected = null
    bar.classList.remove('dragging')
    scene.arranging = false
    hud.el.classList.remove('arranging')
    bar.hidden = true
    canvas.style.cursor = ''
    d.save()
  }
  return {
    open,
    close,
    get active() {
      return active
    },
    /** The habitat slot (`hab:<id>`) whose picture is under a point, for a double-click. */
    habitatAt: (x: number, y: number) => habAt(x, y)?.slot ?? null,
    test: (slot: string, x: number, y: number) => { why = ''; const a = artOf(slot); return a ? fits(slot, a, x, y) || why : 'no art' },
    /** Move any decoration standing where the rebuilt hut goes to the nearest place it fits. */
    makeRoomForHut() {
      const s = D()
      let moved = false
      for (const [slot, id] of Object.entries(s.slots)) {
        const art = id ? decorArt(id) : undefined
        if (!art) continue
        const p = spotOf(slot)
        if (!onHut(art, p.x, p.y)) continue
        const at = nearestFit(slot, art, p.x, p.y)
        if (at) pos()[slot] = at
        else s.slots[slot] = null // nowhere left: it goes back to storage
        moved = true
      }
      if (moved) d.save()
      return moved
    },
    /**
     * Every placed decoration that no longer fits where it stands (on another one, on a habitat
     * built since, off a default spot that collides) moves to the nearest place it does fit, and
     * the new spot is saved so friends see the same island (Paul, 2026-12-07: "things on top of
     * each other"). Run at start and whenever a habitat is built or moved.
     */
    settle() {
      const s = D()
      let moved = false
      // decorations give way first, so a habitat keeps its spot
      for (const [slot, id] of Object.entries(s.slots)) {
        const art = id ? decorArt(id) : undefined
        if (!art) continue
        const p = spotOf(slot)
        if (fits(slot, art, p.x, p.y)) continue
        const at = nearestFit(slot, art, p.x, p.y)
        if (!at) continue // nowhere better: it stays rather than vanishing into storage
        pos()[slot] = at
        moved = true
      }
      // then any habitat, then the nest, still on something fixed; one with nowhere to go stays
      for (const slot of [...habs().map((h) => HAB + h), ...(P.friend ? [] : [NEST_SLOT])]) {
        const art = artOf(slot)!
        const p = spotOf(slot)
        if (fits(slot, art, p.x, p.y)) continue
        const at = nearestFit(slot, art, p.x, p.y)
        if (!at) continue
        pos()[slot] = at
        moved = true
      }
      if (moved) {
        d.save()
        redraw()
      }
      return moved
    },
    /** Can this decoration go somewhere free right now (for Buy and Place)? Places it if so. */
    placeNew(id: string) {
      const s = D()
      const slot = P.slots.find((sl) => P.slotOpen(sl) && !s.slots[sl.id])
      const art = decorArt(id)
      if (!slot || !art) return false
      const at = nearestFit(slot.id, art, 120, 100)
      if (!at) return false
      s.slots[slot.id] = id
      pos()[slot.id] = at
      return true
    },
  }
}
