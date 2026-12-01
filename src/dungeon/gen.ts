// Generated dungeon floors (B1 to B3). Each dungeon is three generated floors and
// then its hand-made map from the editor, where the boss waits.
//
// A floor is built from the same pieces the editor uses: rooms (or caverns) on a
// 3×3 grid, joined by 2-wide corridors along a random spanning tree plus a loop
// or two, with ponds, grass and props for the theme. Then it is filled: the
// start, the stairs in the room farthest from it (a miniboss guards them on B2
// and B3), the dungeon's own Pokémon, traps, pots and a chest or two. The same
// seed always builds the same floor, so co-op players can each build it.
//
// Every floor also gets one modifier (Fog, Flooded, Restless, Echo or Rich) and
// may get one special room: a monster house (its doors close while it fights,
// with a big chest), a vault (a lever opens a gated alcove behind timed spikes),
// a shrine (2 Oran Berries for a Reviver Seed) or a dark room (no ambient light).
// Those come from a second random stream, so the layout above them is unchanged.
import { rng } from '../pixel'
import { DungeonMap, Entity, Modifier, OUTDOOR, Piece, Prop, Special, T, Theme, TrapKind, compose, uid } from './map'

export interface FloorSpec {
  seed: number
  floor: number // 1..3
  name: string
  theme: Theme
  dark: number
  species: number[] // the dungeon's own Pokémon (from its hand-made map)
  mini: number[] // stronger forms for the miniboss
  levels: [number, number] // enemy levels on this floor
  miniboss: boolean
  bigChest?: boolean // the deepest of the deep floors holds a big chest
  coast?: boolean // the first clearing of an exploration: it starts on a beach with the boat (2026-11-18)
  prisoner?: boolean // a caged Pokémon and the iron chest with its key (2026-11-30, at most one a run)
}
/** Tiles of sea and beach added on the west of a coast floor. */
const COAST = 9
export const MODIFIERS: Modifier[] = ['fog', 'flooded', 'restless', 'echo', 'rich']

export const FLOOR_W = 58
export const FLOOR_H = 42
const GRID = 3

interface Room {
  x: number
  y: number
  w: number
  h: number
  cell: number
  cavern: boolean
}

export function generateFloor(spec: FloorSpec): DungeonMap {
  const r = rng(spec.seed * 7919 + spec.floor * 104729)
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1))
  const pick = <X>(xs: X[]) => xs[Math.floor(r() * xs.length)]
  const ox = spec.coast ? COAST : 0 // a coast floor moves east to make room for the sea and beach
  const cw = Math.floor((FLOOR_W - 2) / GRID)
  const ch = Math.floor((FLOOR_H - 2) / GRID)
  const pieces: Piece[] = []
  const props: Prop[] = []
  const entities: Entity[] = []

  // one room per cell; two become small junctions
  const small = new Set<number>()
  while (small.size < 2) small.add(int(0, 8))
  const rooms: Room[] = []
  for (let c = 0; c < GRID * GRID; c++) {
    const gx = c % GRID
    const gy = Math.floor(c / GRID)
    const w = small.has(c) ? 4 : int(8, Math.min(13, cw - 3))
    const h = small.has(c) ? 4 : int(6, Math.min(9, ch - 3))
    const x = ox + 1 + gx * cw + int(1, Math.max(1, cw - w - 1))
    const y = 1 + gy * ch + int(1, Math.max(1, ch - h - 1))
    const cavern = spec.theme !== 'forest' && !small.has(c) && r() < 0.4
    rooms.push({ x, y, w, h, cell: c, cavern })
    pieces.push({ id: uid(), type: cavern ? 'cavern' : 'room', x, y, w, h })
  }

  // a random spanning tree over the grid, plus one or two loops
  const edges: [number, number][] = []
  const seen = new Set<number>([int(0, 8)])
  const near = (c: number) =>
    [
      [c % GRID > 0, c - 1],
      [c % GRID < GRID - 1, c + 1],
      [c >= GRID, c - GRID],
      [c < GRID * (GRID - 1), c + GRID],
    ]
      .filter(([ok]) => ok)
      .map(([, n]) => n as number)
  while (seen.size < GRID * GRID) {
    const from = pick([...seen])
    const to = pick(near(from).filter((n) => !seen.has(n)))
    if (to === undefined) continue
    seen.add(to)
    edges.push([from, to])
  }
  for (let i = 0; i < int(1, 2); i++) {
    const a = int(0, 8)
    const b = pick(near(a))
    if (!edges.some(([p, q]) => (p === a && q === b) || (p === b && q === a))) edges.push([a, b])
  }
  const centre = (rm: Room) => ({ x: rm.x + Math.floor(rm.w / 2), y: rm.y + Math.floor(rm.h / 2) })
  for (const [a, b] of edges) {
    const A = centre(rooms[a])
    const B = centre(rooms[b])
    // an L: across, then down (or the other way), 2 tiles wide
    if (r() < 0.5) {
      pieces.push({ id: uid(), type: 'room', x: Math.min(A.x, B.x), y: A.y, w: Math.abs(A.x - B.x) + 2, h: 2 })
      pieces.push({ id: uid(), type: 'room', x: B.x, y: Math.min(A.y, B.y), w: 2, h: Math.abs(A.y - B.y) + 2 })
    } else {
      pieces.push({ id: uid(), type: 'room', x: A.x, y: Math.min(A.y, B.y), w: 2, h: Math.abs(A.y - B.y) + 2 })
      pieces.push({ id: uid(), type: 'room', x: Math.min(A.x, B.x), y: B.y, w: Math.abs(A.x - B.x) + 2, h: 2 })
    }
  }

  // the start, and the stairs as far from it (along the tree) as possible
  const big = rooms.filter((rm) => !small.has(rm.cell))
  // a coast floor starts in the westmost column, beside the beach
  const west = big.filter((rm) => rm.cell % GRID === 0)
  const start = spec.coast && west.length ? pick(west) : pick(big)
  const dist = new Map<number, number>([[start.cell, 0]])
  const queue = [start.cell]
  while (queue.length) {
    const c = queue.shift()!
    for (const [a, b] of edges)
      for (const [p, q] of [
        [a, b],
        [b, a],
      ])
        if (p === c && !dist.has(q)) {
          dist.set(q, dist.get(c)! + 1)
          queue.push(q)
        }
  }
  const end = [...big].sort((a, b) => (dist.get(b.cell) ?? 0) - (dist.get(a.cell) ?? 0))[0]

  // the modifier and the special room come from their own stream
  const r2 = rng(spec.seed * 7919 + spec.floor * 104729 + 31337)
  // outdoors in daylight there is no fog or flooding: those are cave moods (2026-11-18, Paul)
  const mods = OUTDOOR[spec.theme] ? MODIFIERS.filter((m) => m !== 'fog' && m !== 'flooded') : MODIFIERS
  const modifier = mods[Math.floor(r2() * mods.length)]
  const roll = r2()
  const outdoor = !!OUTDOOR[spec.theme]
  let kind: Special['kind'] | null = roll < 0.25 ? 'house' : roll < 0.45 ? 'vault' : roll < 0.6 ? 'shrine' : roll < 0.75 && !outdoor ? 'dark' : null
  const candidates = big.filter((rm) => rm !== start && rm !== end && !rm.cavern && rm.w >= 8 && rm.h >= 6)
  const sroom = candidates.length ? candidates[Math.floor(r2() * candidates.length)] : null
  if (!sroom) kind = null

  // ponds and grass inside some rooms, then props for the theme
  for (const rm of big) {
    if (rm === start || rm === end || rm.w < 9 || rm === sroom) continue
    const roll = r()
    if (roll < 0.25) pieces.push({ id: uid(), type: 'pond', x: rm.x + int(2, rm.w - 6), y: rm.y + int(1, rm.h - 4), w: 4, h: 3 })
    else if (roll < 0.55) pieces.push({ id: uid(), type: 'grass', x: rm.x + int(1, rm.w - 5), y: rm.y + int(1, rm.h - 4), w: 4, h: 3 })
  }
  const map: DungeonMap = {
    v: 1,
    id: `floor-${spec.seed}-${spec.floor}`,
    name: `${spec.name} B${spec.floor}`,
    theme: spec.theme,
    w: FLOOR_W + ox,
    h: FLOOR_H,
    dark: spec.dark,
    pieces,
    props,
    entities,
    paint: {},
  }
  const used = new Set<string>()
  const idx = (x: number, y: number) => y * map.w + x
  // a vault: the two rows (or columns) along one side of the room become an alcove behind a
  // wall with a 2-tile gate in the middle; only a side no corridor touches will do
  let vault: { at: (u: number, v: number) => { x: number; y: number }; len: number; depth: number } | null = null
  if (kind === 'vault' && sroom) {
    const t0 = compose(map)
    const solid = (x: number, y: number) => x < 0 || y < 0 || x >= map.w || y >= FLOOR_H || t0[idx(x, y)] === T.Void || t0[idx(x, y)] === T.Wall
    const { x, y, w, h } = sroom
    const sides = [
      { at: (u: number, v: number) => ({ x: x + v, y: y + u }), len: w, depth: h },
      { at: (u: number, v: number) => ({ x: x + v, y: y + h - 1 - u }), len: w, depth: h },
      { at: (u: number, v: number) => ({ x: x + u, y: y + v }), len: h, depth: w },
      { at: (u: number, v: number) => ({ x: x + w - 1 - u, y: y + v }), len: h, depth: w },
    ]
    const first = Math.floor(r2() * 4)
    for (let k = 0; k < 4 && !vault; k++) {
      const sd = sides[(first + k) % 4]
      if (sd.depth - 3 < 3) continue
      let ok = true
      for (let u = -1; u <= 2 && ok; u++)
        for (let v = -1; v <= sd.len && ok; v++) {
          const p = sd.at(u, v)
          const outside = u === -1 || v === -1 || v === sd.len
          ok = outside ? solid(p.x, p.y) : t0[idx(p.x, p.y)] === T.Floor
        }
      if (ok) vault = sd
    }
    if (!vault) kind = 'shrine'
  }
  let special: Special | undefined = kind && sroom ? { kind, x: sroom.x, y: sroom.y, w: sroom.w, h: sroom.h } : undefined
  if (vault && special) {
    const mid = Math.floor(vault.len / 2)
    special.gate = []
    for (let v = 0; v < vault.len; v++) {
      const p = vault.at(2, v)
      if (v === mid - 1 || v === mid) special.gate.push(idx(p.x, p.y))
      else map.paint[`${p.x},${p.y}`] = T.Wall
      for (const u of [0, 1]) {
        const q = vault.at(u, v)
        used.add(`${q.x},${q.y}`)
      }
      used.add(`${p.x},${p.y}`)
    }
  }
  const tiles = compose(map)
  const floorAt = (x: number, y: number) => tiles[idx(x, y)] === T.Floor
  if (special?.kind === 'house') {
    // its doorways: the open tiles just outside the room, where the corridors come in
    special.doors = []
    for (let y = special.y - 1; y <= special.y + special.h; y++)
      for (let x = special.x - 1; x <= special.x + special.w; x++) {
        const inside = x >= special.x && x < special.x + special.w && y >= special.y && y < special.y + special.h
        if (inside || x < 0 || y < 0 || x >= map.w || y >= FLOOR_H) continue
        const t = tiles[idx(x, y)]
        if (t === T.Floor || t === T.Grass) special.doors.push(idx(x, y))
      }
    if (!special.doors.length) special = undefined
  }
  /** A free floor tile inside a room, away from its walls. */
  const spot = (rm: Room, pad = 1) => {
    for (let i = 0; i < 40; i++) {
      const x = int(rm.x + pad, rm.x + rm.w - 1 - pad)
      const y = int(rm.y + pad, rm.y + rm.h - 1 - pad)
      if (floorAt(x, y) && !used.has(`${x},${y}`)) {
        used.add(`${x},${y}`)
        return { x, y }
      }
    }
    return null
  }
  const lightKind = spec.theme === 'ice' ? 'crystal' : 'torch'
  const add = (e: Omit<Entity, 'id'>) => entities.push({ id: uid(), ...e })
  // the vault's lever, gate spikes, chest and pot; the shrine
  if (vault && special) {
    const mid = Math.floor(vault.len / 2)
    for (const v of [mid - 1, mid]) add({ kind: 'trap', ...vault.at(2, v), trap: 'spikes', phase: 0 })
    add({ kind: 'chest', ...vault.at(0, mid) })
    add({ kind: 'pot', ...vault.at(0, mid > 2 ? 1 : vault.len - 2) })
    for (let i = 0; i < 40; i++) {
      const p = vault.at(4 + Math.floor(r2() * Math.max(1, vault.depth - 5)), 1 + Math.floor(r2() * (vault.len - 2)))
      if (!floorAt(p.x, p.y) || used.has(`${p.x},${p.y}`)) continue
      used.add(`${p.x},${p.y}`)
      add({ kind: 'lever', ...p })
      break
    }
  }
  if (special?.kind === 'shrine' && sroom) {
    const p = { x: sroom.x + Math.floor(sroom.w / 2), y: sroom.y + Math.floor(sroom.h / 2) - 1 }
    used.add(`${p.x},${p.y}`)
    add({ kind: 'shrine', ...p })
  }
  for (const rm of rooms) {
    // outdoors in daylight: trees, a rock, bushes and flower clumps instead of lights
    if (outdoor) {
      if (!small.has(rm.cell))
        for (const [kind, n, pad] of [['tree', r() < 0.7 ? 1 : 0, 2], ['tree2', r() < 0.5 ? 1 : 0, 2], ['rock', r() < 0.4 ? 1 : 0, 1], ['bush', 1 + Math.floor(r() * 2), 1], ['flower', 2 + Math.floor(r() * 3), 1]] as [Prop['kind'], number, number][])
          for (let i = 0; i < n; i++) {
            const p = spot(rm, pad)
            if (p) props.push({ id: uid(), kind, x: p.x, y: p.y })
          }
      continue
    }
    // a light in most rooms, more in dark dungeons (never in a dark room)
    if (r() < 0.55 + spec.dark * 0.35 && !(special?.kind === 'dark' && rm === sroom)) {
      const p = spot(rm, 0)
      if (p) props.push({ id: uid(), kind: lightKind, x: p.x, y: p.y })
    }
    if (!small.has(rm.cell) && r() < 0.6) {
      const p = spot(rm, 1)
      if (p) props.push({ id: uid(), kind: spec.theme === 'forest' ? 'tree' : 'rock', x: p.x, y: p.y })
    }
  }

  // a coast floor: sea along the west edge, a beach by the start room with a sandy path in, and the
  // boat moored in the shallows; you land beside it and can walk back to it to row home
  let s0 = spot(start, 2) ?? centre(start)
  if (spec.coast) {
    const cy = centre(start).y
    for (let y = 0; y < map.h; y++) for (let x = 0; x < 4; x++) map.paint[`${x},${y}`] = T.Water
    for (let y = Math.max(1, cy - 4); y <= Math.min(map.h - 2, cy + 5); y++) for (let x = 4; x < ox + 1; x++) map.paint[`${x},${y}`] = T.Sand
    for (let y = cy; y <= cy + 1; y++) for (let x = ox; x < start.x + 1; x++) if (!map.paint[`${x},${y}`]) map.paint[`${x},${y}`] = T.Sand
    map.dock = { x: 2, y: cy }
    props.push({ id: uid(), kind: 'boat', x: 2, y: cy })
    s0 = { x: 6, y: cy }
    used.add(`6,${cy}`)
  }
  add({ kind: 'start', ...s0 })
  const st = spot(end, 2) ?? centre(end)
  add({ kind: 'stairs', ...st })
  if (spec.miniboss && spec.mini.length) {
    const m = spot(end, 1)
    if (m) add({ kind: 'miniboss', ...m, dex: pick(spec.mini), level: spec.levels[1] })
  }

  // the dungeon's own Pokémon: one or two a room, none in the start room
  for (const rm of rooms) {
    if (rm === start) continue
    const house = special?.kind === 'house' && rm === sroom
    const n = house ? 4 + Math.floor(r2() * 3) : small.has(rm.cell) ? int(0, 1) : int(1, 2)
    for (let i = 0; i < n; i++) {
      const p = spot(rm, 1)
      if (p) add({ kind: 'enemy', ...p, dex: pick(spec.species), level: int(spec.levels[0], spec.levels[1]) })
    }
  }
  if (special?.kind === 'house' && sroom) {
    const p = spot(sroom, 1)
    if (p) add({ kind: 'chest', ...p, big: true })
  }
  // traps: spikes anywhere, alarms in bigger rooms, spores in caves and forests, rolling
  // boulders in caves and volcanoes, slick ice in ice caves (never spores in either)
  const kinds: TrapKind[] =
    OUTDOOR[spec.theme] ? (spec.theme === 'snowwood' ? ['alarm', 'ice', 'spores'] : ['spores', 'alarm', 'spores']) : spec.theme === 'ice' ? ['spikes', 'alarm', 'ice', 'ice'] : spec.theme === 'cave' ? ['spikes', 'spores', 'alarm', 'boulders'] : spec.theme === 'volcano' ? ['spikes', 'alarm', 'boulders'] : ['spikes', 'spores', 'alarm']
  for (let i = 0; i < Math.min(7, 4 + spec.floor); i++) {
    const rm = pick(rooms.filter((x) => x !== start))
    const p = spot(rm, 1)
    const trap = pick(kinds)
    if (p) add({ kind: 'trap', ...p, trap, ...(trap === 'boulders' ? { dir: r2() < 0.5 ? ('h' as const) : ('v' as const) } : {}) })
  }
  // pots hold healing for the run; a chest or two holds loot for the island
  for (let i = 0; i < 3 + int(0, 1); i++) {
    const p = spot(pick(rooms), 1)
    if (p) add({ kind: 'pot', ...p })
  }
  const leaves = big.filter((rm) => rm !== start && rm !== end && edges.filter(([a, b]) => a === rm.cell || b === rm.cell).length === 1)
  for (const rm of (leaves.length ? leaves : big.filter((x) => x !== start)).slice(0, int(1, 2))) {
    const p = spot(rm, 1)
    if (p) add({ kind: 'chest', ...p })
  }
  // wooden supply crates (2026-11-18, Paul: more chests): one or two a floor, in rooms off the
  // main path where they can be
  for (const rm of (leaves.length > 1 ? leaves.slice(1) : big.filter((x) => x !== start && x !== end)).slice(0, int(1, 2))) {
    const p = spot(rm, 1)
    if (p) add({ kind: 'chest', ...p, free: true })
  }
  // Rich: one more chest; the deepest deep floor: a big one by the stairs
  if (modifier === 'rich') {
    const p = spot(pick(big.filter((x) => x !== start)), 1)
    if (p) add({ kind: 'chest', ...p })
  }
  if (spec.bigChest) {
    const p = spot(end, 1)
    if (p) add({ kind: 'chest', ...p, big: true })
  }
  map.special = special
  map.modifier = modifier
  // Flooded: two rooms stand in shallow water
  if (modifier === 'flooded') {
    const pool = big.filter((x) => x !== start && !(special?.kind === 'vault' && x === sroom))
    map.wet = []
    for (let i = 0; i < 2 && pool.length; i++) {
      const rm = pool.splice(Math.floor(r2() * pool.length), 1)[0]
      map.wet.push({ x: rm.x, y: rm.y, w: rm.w, h: rm.h })
    }
  }
  if (spec.prisoner) placePrison(map, spec, { rooms: big.filter((rm) => rm !== start && rm !== end && rm !== sroom), start, edges, used })
  return map
}

/**
 * A caged Pokémon (2026-11-30, Paul): it sits at the far end of a dead-end room, where it blocks
 * no corridor and no way to the stairs, and its key waits in an iron chest in the room farthest
 * from it. A third random stream places both, so the rest of the floor is the same either way.
 */
function placePrison(map: DungeonMap, spec: FloorSpec, f: { rooms: Room[]; start: Room; edges: [number, number][]; used: Set<string> }) {
  const r3 = rng(spec.seed * 7919 + spec.floor * 104729 + 271828)
  const W = map.w
  const H = map.h
  const tiles = compose(map)
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? T.Void : tiles[y * W + x])
  const solid = new Set(map.props.filter((p) => p.kind === 'tree' || p.kind === 'tree2' || p.kind === 'rock').map((p) => `${p.x},${p.y}`))
  const walk = (x: number, y: number) => {
    const t = at(x, y)
    return (t === T.Floor || t === T.Grass || t === T.Sand) && !solid.has(`${x},${y}`)
  }
  // flowers and bushes are only paint on the ground: the cage may stand where they grew
  const soft = (p: Prop) => p.kind === 'flower' || p.kind === 'bush'
  const taken = new Set(f.used)
  for (const p of map.props) if (soft(p)) taken.delete(`${p.x},${p.y}`)
  for (const e of map.entities) taken.add(`${e.x},${e.y}`)
  for (const p of map.props) if (!soft(p)) taken.add(`${p.x},${p.y}`)
  const clear = (x0: number, y0: number, x1: number, y1: number) => (map.props = map.props.filter((p) => !(soft(p) && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1)))
  const crowded = (x: number, y: number, d: number) => {
    for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (taken.has(`${x + i},${y + j}`)) return true
    return false
  }
  // how much of the floor the start reaches, with one tile shut
  const s0 = map.entities.find((e) => e.kind === 'start')
  if (!s0) return
  const reach = (shut: string) => {
    const seen = new Set<string>([`${s0.x},${s0.y}`])
    const q = [[s0.x, s0.y]]
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i]
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${x + dx},${y + dy}`
        if (seen.has(k) || k === shut || !walk(x + dx, y + dy)) continue
        seen.add(k)
        q.push([x + dx, y + dy])
      }
    }
    return seen.size
  }
  const all = reach('')
  const degree = (rm: Room) => f.edges.filter(([a, b]) => a === rm.cell || b === rm.cell).length
  // dead ends first (one corridor in), then the rest, in the third stream's order
  const order = f.rooms
    .filter((rm) => rm.w >= 6 && rm.h >= 5)
    .map((rm) => ({ rm, k: (degree(rm) === 1 ? 0 : 1) + r3() * 0.9 }))
    .sort((a, b) => a.k - b.k)
    .map((o) => o.rm)
  for (const rm of order) {
    // the doorways: open tiles just outside the room
    const doors: { x: number; y: number }[] = []
    for (let y = rm.y - 1; y <= rm.y + rm.h; y++)
      for (let x = rm.x - 1; x <= rm.x + rm.w; x++) {
        const inside = x >= rm.x && x < rm.x + rm.w && y >= rm.y && y < rm.y + rm.h
        if (!inside && walk(x, y)) doors.push({ x, y })
      }
    // a floor tile with open floor all round it and nothing placed beside it, as far from the doorways as the room allows
    const spots: { x: number; y: number; far: number }[] = []
    for (let y = rm.y + 1; y < rm.y + rm.h - 1; y++)
      for (let x = rm.x + 1; x < rm.x + rm.w - 1; x++) {
        if (at(x, y) !== T.Floor || crowded(x, y, 1)) continue
        let open = true
        for (let j = -1; j <= 1 && open; j++) for (let i = -1; i <= 1 && open; i++) open = walk(x + i, y + j)
        if (!open) continue
        const far = doors.length ? Math.min(...doors.map((d) => Math.hypot(d.x - x, d.y - y))) : 0
        spots.push({ x, y, far: far + r3() * 0.4 })
      }
    spots.sort((a, b) => b.far - a.far)
    // the cage is solid: it must never cut anything off
    const cage = spots.find((s) => reach(`${s.x},${s.y}`) === all - 1)
    if (!cage) continue
    // the key: the room farthest from the cage along the corridors (never the start or the cage's own room)
    const dist = new Map<number, number>([[rm.cell, 0]])
    const q = [rm.cell]
    for (let i = 0; i < q.length; i++)
      for (const [a, b] of f.edges)
        for (const [p, n] of [
          [a, b],
          [b, a],
        ])
          if (p === q[i] && !dist.has(n)) {
            dist.set(n, dist.get(q[i])! + 1)
            q.push(n)
          }
    const keyRooms = f.rooms
      .filter((k) => k !== rm)
      .map((k) => ({ k, d: (dist.get(k.cell) ?? 0) + r3() * 0.9 }))
      .sort((a, b) => b.d - a.d)
      .map((o) => o.k)
    let key: { x: number; y: number } | null = null
    for (const k of keyRooms) {
      for (let i = 0; i < 60 && !key; i++) {
        const x = k.x + 1 + Math.floor(r3() * Math.max(1, k.w - 2))
        const y = k.y + 1 + Math.floor(r3() * Math.max(1, k.h - 2))
        if (at(x, y) === T.Floor && !solid.has(`${x},${y}`) && !crowded(x, y, 1)) key = { x, y }
      }
      if (key) break
    }
    if (!key) return
    map.entities.push({ id: uid(), kind: 'prison', x: cage.x, y: cage.y, level: spec.levels[1] })
    map.entities.push({ id: uid(), kind: 'chest', x: key.x, y: key.y, holdsKey: true })
    // nothing grows through the cage or the chest
    clear(cage.x - 1, cage.y - 2, cage.x + 1, cage.y)
    clear(key.x, key.y, key.x, key.y)
    return
  }
}
