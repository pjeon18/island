// Co-op dungeons over WebRTC (Trystero): no server and no accounts; the room code
// is the whole handshake, so it works straight off GitHub Pages. The pattern is
// MISCHIEF's (assets/mischief/src/net/net.js), including its two gotchas:
//   1. onMessage / onPeerJoin / onPeerLeave are assignable properties, not methods.
//   2. send(data, { target }) takes the target INSIDE an options object; a bare id
//      is read as options and the message goes to everyone.
//
// The host runs the whole dungeon and sends snapshots; the guest moves its own
// lead locally (so it never lags) and sends its position and button presses.
import { joinRoom, selfId } from 'trystero'

const APP_ID = 'island-dungeon-pjeon18'
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // no I, L, O, 0 or 1

export { selfId }
export const makeRoomCode = () => Array.from({ length: 4 }, () => ALPHABET[(Math.random() * ALPHABET.length) | 0]).join('')

export interface TeamMon {
  dex: number
  level: number
  name: string
  types: string[]
  moves?: string[] // its four dungeon moves (src/moves.ts), chosen at the door (v3, 2026-12-01)
  exp?: number // its EXP into its level, so the host can show its level-ups (2026-12-01)
}
/** guest -> host: here is my team. Repeats every 1.5 s, and again whenever the team or Ready changes. */
export interface Hello {
  name: string
  team: TeamMon[]
  v: string // the build: different builds would quietly generate different floors
  charged: boolean // always true since Lantern charges were removed (2026-11-18); kept for older builds
  cid?: string // this browser, so a guest who reloads mid-run takes their Pokémon back (2026-12-01)
  ready?: boolean // the ready-up lobby (2026-12-04): the run starts when everyone is ready
}
/** One player on the lobby screen (host -> guests, so everyone sees the same room). */
export interface LobbyMon {
  dex: number
  level: number
}
export interface LobbyPlayer {
  name: string
  team: LobbyMon[]
  ready: boolean
  you?: boolean // filled in by the guest for its own row
  host?: boolean
}
/** host -> guest: the run, and which actors are yours */
export interface Start {
  dungeon: string
  gate: string | null
  seed: number
  floor: number
  mine: number[] // actor ids the guest controls (its lead first)
  prison?: number // the floor with the caged Pokémon, so the guest builds the same floor (2026-11-30)
  moves?: string[][] // the four moves of each of `mine`, in the same order (v3, 2026-12-01)
}
/** guest -> host, about 20 times a second */
export interface Input {
  id: number // the guest's lead's actor id
  floor: number // inputs from an old floor are ignored
  x: number
  y: number
  dir: number
  moving: boolean
  acts: string[] // '1' to '4' (a move), 'h1' to 'h4' (a held move key), 'dash', 'q', 'e', 'f'
}
/** host -> guest, about 15 times a second (compact; see play.ts snapshot()) */
export type Snap = Record<string, unknown>
/** host -> guest: things that happen once */
export interface Event {
  // refuse: text is 'full', 'version' or 'started'. lobby: who is in the room and who is ready.
  kind: 'floor' | 'chest' | 'end' | 'toast' | 'refuse' | 'freed' | 'exp' | 'lobby'
  players?: LobbyPlayer[] // lobby
  slot?: number // lobby: which row is the guest being told
  floor?: number
  up?: boolean // floor: the host walked back up a staircase (2026-12-04)
  level?: number // floor: the deep floors' level, when the host goes deeper; freed: the Pokémon's level
  dex?: number // freed: the caged Pokémon, which joins each player's own island
  big?: boolean
  win?: boolean
  text?: string
  id?: number // exp: which of the guest's Pokémon (its actor id)
  n?: number // exp: how much, for the guest's own save
}

export function connectRoom(code: string) {
  const room = joinRoom({ appId: APP_ID }, code.toUpperCase())
  const ch = {
    hello: room.makeAction('hello'),
    start: room.makeAction('start'),
    input: room.makeAction('input'),
    snap: room.makeAction('snap'),
    event: room.makeAction('event'),
  }
  const send = (c: keyof typeof ch, data: unknown, target?: string) => {
    try {
      // the target must live inside the options object, or the message reaches everyone
      ;(ch[c] as { send: (d: unknown, o?: { target: string }) => Promise<void> }).send(data, target ? { target } : undefined)?.catch?.(() => {})
    } catch {
      /* a peer vanished mid-send */
    }
  }
  const on = <T>(c: keyof typeof ch, cb: (data: T, peer: string) => void) => {
    ;(ch[c] as { onMessage: unknown }).onMessage = (data: T, ctx: unknown) => cb(data, peerIdOf(ctx))
  }
  return {
    code: code.toUpperCase(),
    peers: () => Object.keys(room.getPeers()),
    leave: () => {
      try {
        void room.leave()
      } catch {
        /* already gone */
      }
    },
    sendHello: (h: Hello) => send('hello', h),
    sendStart: (s: Start, to?: string) => send('start', s, to),
    sendInput: (i: Input, to?: string) => send('input', i, to),
    sendSnap: (s: Snap) => send('snap', s),
    sendEvent: (e: Event, to?: string) => send('event', e, to),
    onHello: (cb: (h: Hello, peer: string) => void) => on('hello', cb),
    onStart: (cb: (s: Start, peer: string) => void) => on('start', cb),
    onInput: (cb: (i: Input, peer: string) => void) => on('input', cb),
    onSnap: (cb: (s: Snap, peer: string) => void) => on('snap', cb),
    onEvent: (cb: (e: Event, peer: string) => void) => on('event', cb),
    onPeerJoin: (cb: (peer: string) => void) => {
      room.onPeerJoin = (id) => cb(peerIdOf(id))
    },
    onPeerLeave: (cb: (peer: string) => void) => {
      room.onPeerLeave = (id) => cb(peerIdOf(id))
    },
  }
}
export type Net = ReturnType<typeof connectRoom>

/** Tolerate either shape, so a Trystero upgrade can't silently turn peer ids into objects. */
function peerIdOf(x: unknown): string {
  if (typeof x === 'string') return x
  if (x && typeof (x as { peerId?: unknown }).peerId === 'string') return (x as { peerId: string }).peerId
  return String(x ?? '')
}
