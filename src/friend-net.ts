// Live visits to the Friend Island (2026-11-30, docs/FRIEND_ISLAND.md, F2): WebRTC through Trystero,
// the same way as the co-op dungeons, so there is no server and the room code is the handshake.
// Its own app id keeps these rooms apart from the dungeons'. Same two gotchas (dungeon/net.ts):
// the handlers are assignable properties, and send takes { target } inside an options object.
//
// Everyone says who they are every few seconds (a name, the party they brought, and whether they
// are focusing and until when). The host, whose island it is, also sends the island itself: its
// decorations and the mythicals who live there. Up to four people fit.
import { joinRoom, selfId } from 'trystero'

const APP_ID = 'island-friend-pjeon18'
export const FRIEND_ROOM_MAX = 4
export { selfId }

export interface Member {
  name: string
  uid?: string // their account id, so the host can count different friends (Hoopa's wish)
  host: boolean
  party: { dex: number; level: number; shiny?: boolean; name: string }[]
  /** Focusing until this wall-clock time (ms), or null. */
  focusUntil: number | null
  /** The session's whole length in seconds, for "focusing for 1 hour". */
  focusLen?: number
  v: string // the build
}
export interface IslandState {
  decor: { slots: Record<string, string | null>; pos?: Record<string, { x: number; y: number }> }
  residents: { id: string; dex: number; level: number; shiny?: boolean }[]
}
export interface Note {
  kind: 'focus' | 'bye' | 'full' | 'version'
  by?: string
  until?: number
  len?: number
}

export function connectFriendRoom(code: string) {
  const room = joinRoom({ appId: APP_ID }, code.toUpperCase())
  const ch = { hello: room.makeAction('hello'), island: room.makeAction('island'), note: room.makeAction('note') }
  const send = (c: keyof typeof ch, data: unknown, target?: string) => {
    try {
      ;(ch[c] as { send: (d: unknown, o?: { target: string }) => Promise<void> }).send(data, target ? { target } : undefined)?.catch?.(() => {})
    } catch {
      /* a peer vanished mid-send */
    }
  }
  const on = <T>(c: keyof typeof ch, cb: (data: T, peer: string) => void) => {
    ;(ch[c] as { onMessage: unknown }).onMessage = (data: T, ctx: unknown) => cb(data, peerIdOf(ctx))
  }
  return {
    sendHello: (m: Member, target?: string) => send('hello', m, target),
    sendIsland: (s: IslandState, target?: string) => send('island', s, target),
    sendNote: (n: Note, target?: string) => send('note', n, target),
    onHello: (cb: (m: Member, peer: string) => void) => on('hello', cb),
    onIsland: (cb: (s: IslandState, peer: string) => void) => on('island', cb),
    onNote: (cb: (n: Note, peer: string) => void) => on('note', cb),
    onPeerJoin: (cb: (peer: string) => void) => {
      room.onPeerJoin = (id) => cb(peerIdOf(id))
    },
    onPeerLeave: (cb: (peer: string) => void) => {
      room.onPeerLeave = (id) => cb(peerIdOf(id))
    },
    leave: () => {
      try {
        void room.leave()
      } catch {
        /* already gone */
      }
    },
  }
}
function peerIdOf(x: unknown): string {
  if (typeof x === 'string') return x
  if (x && typeof (x as { peerId?: unknown }).peerId === 'string') return (x as { peerId: string }).peerId
  return String(x ?? '')
}
export type FriendRoom = ReturnType<typeof connectFriendRoom>
