// The island's shop. Kecleon stands behind his counter with the goods on the shelf beside him;
// tap one and he tells you what it does, what it costs and how many you already have. He buys
// things back at half price. It replaces the three flat lists that used to live in the Island
// menu's Shop sub-tab, and it is the same shopkeeper as the dungeon's stall.
//
// The room is painted in shop-art.ts; the goods are the games' own item sprites from
// public/items (Paul, 2026-12-05: drawing them by hand read as amateur beside the real thing).
// Everything the old shop did
// still happens through the same calls:
// balls through buyBall, lures through buyFood and setBait, island upgrades through buyUpgrade.
import type { HudHandlers } from './hud'
import { sfx } from './audio'
import { BALLS, Ball, FOODS, Game, LURE_HOURS, UPGRADES } from './game'
import type { Species } from './sprites'
import { frameAt, loadManifest, loadSpecies } from './sprites'
import { Plan, plan, shelfX, shopBack, shopFront } from './shop-art'
import './shop.css'

const BASE = import.meta.env.BASE_URL
const itemUrl = (id: string) => `${BASE}items/${id}.png`
const portrait = (dex: number, emo = 'Normal') => `${BASE}sprites/${String(dex).padStart(4, '0')}/${emo}.png`
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const shellIco = `<img class="ico-s" src="${itemUrl('shoal-shell')}" alt="shells" />`
const starIco = `<img class="ico-s" src="${itemUrl('star-piece')}" alt="Star Pieces" />`
const bigIco = (id: string, alt: string) => `<img class="ico" src="${itemUrl(id)}" alt="${alt}" />`
/**
 * An island upgrade is a thing built on the island, not a thing in a bag, so it borrows the item
 * sprite that reads closest to it: an egg for the nest, a pouch of sand for the warm sand, a coil
 * of dock rope for the pier and a plush for the guest beds.
 */
const UPGRADE_ITEM: Record<string, string> = {
  nest: 'lucky-egg',
  warmsand: 'soft-sand',
  longpier: 'escape-rope',
  guestbeds: 'poke-doll',
}

/** Shells and Star Pieces, for the right of the shop's title bar. */
export const shopWallet = (g: Game) =>
  `<span class="sheet-wallet"><span title="Shells">${bigIco('shoal-shell', 'shells')}<b>${g.save.shells}</b></span><span title="Star Pieces">${bigIco('star-piece', 'Star Pieces')}<b>${g.save.starPieces}</b></span></span>`

/** Kecleon, the same shopkeeper who keeps a stall in the dungeons. */
const KECLEON = 352
/** Half the asking price, rounded down, and never nothing. */
export const sellPrice = (buy: number) => Math.max(1, Math.floor(buy / 2))

type Sec = 'balls' | 'lures' | 'upgrades' | 'sell'
interface Good {
  id: string
  name: string
  pic: string
  /** Shells, or Star Pieces for an island upgrade. */
  price: number
  stars?: boolean
  own: number
  /** What it does, in his voice. One or two plain sentences. */
  line: string
  types?: string[]
  built?: boolean
}

const SEC_NAME: [Sec, string][] = [
  ['balls', 'Balls'],
  ['lures', 'Lures'],
  ['upgrades', 'Island'],
  ['sell', 'Sell'],
]
const SAY: Record<string, string> = {
  hello: 'Welcome in. Tap anything on the shelf.',
  balls: 'Balls, fresh off the boat.',
  lures: 'Lures. Put one out and the right sort come calling.',
  upgrades: 'Work for the island. I take Star Pieces for these.',
  sell: 'I pay half the asking price. What have you got?',
  short: "Oh dear, you're a few shells short.",
  bought: 'Thank you. Do come again.',
  sold: 'A fair price. Thank you.',
  locked: 'Come back when your session ends.',
  empty: 'Nothing I can take off you today.',
  nolures: 'My lures are not in yet.',
}
const BALL_LINE: Record<string, string> = {
  'poke-ball': 'A plain ball. It works on most visitors.',
  'great-ball': 'It catches half again as well as a Poké Ball.',
  'ultra-ball': 'My best ball. It catches twice as well as a Poké Ball.',
}
const UPGRADE_LINE: Record<string, string> = {
  nest: 'I will weave the nest wider. Room for a fourth egg.',
  warmsand: 'Warm sand under the nest. Eggs hatch a quarter faster.',
  longpier: 'More planks. A fifth Pokémon can wait on the pier.',
}

// ---------- what the shop is showing right now ----------
let sec: Sec = 'balls'
let picked: string | null = null
let qty = 1
let say = SAY.hello

/** The goods on the shelf in a section, with what you own and what he says about each. */
function goods(g: Game, which: Sec): Good[] {
  const s = g.save
  if (which === 'balls')
    return BALLS.map((b) => ({ id: b.id, name: b.name, pic: itemUrl(b.id), price: b.price, own: s.balls[b.id] ?? 0, line: BALL_LINE[b.id] }))
  if (which === 'lures')
    return FOODS.map((f) => ({
      id: f.id,
      name: f.name,
      pic: itemUrl(f.id),
      price: f.price,
      own: s.foods[f.id] ?? 0,
      types: f.types,
      line: 'Put it out, then focus. It draws these types all session.',
    }))
  if (which === 'upgrades')
    return UPGRADES.map((u) => ({
      id: u.id,
      name: u.name,
      pic: itemUrl(UPGRADE_ITEM[u.id] ?? 'shoal-shell'),
      price: u.stars,
      stars: true,
      own: s.upgrades.includes(u.id) ? 1 : 0,
      built: s.upgrades.includes(u.id),
      line: UPGRADE_LINE[u.id] ?? u.text,
    }))
  // Sell: balls and lures only. Stones, Star Pieces, berries and Pokémon are never taken, since
  // nothing here can buy them back.
  return [...goods(g, 'balls'), ...goods(g, 'lures')].filter((x) => x.own > 0).map((x) => ({ ...x, price: sellPrice(x.price) }))
}

/** How many of the picked good this tap can be about, at most. */
function maxQty(g: Game, good: Good) {
  if (sec === 'sell') return good.own
  if (good.stars) return 1
  return Math.max(1, Math.min(99, Math.floor(g.save.shells / good.price)))
}

export interface ShopHud {
  refreshSheet(): void
  toast(text: string, long?: boolean, item?: string): void
}

/**
 * The Shop sub-tab. Called from the Island menu's render, which replaces the sheet's HTML, so the
 * canvas is painted again a tick later by `mount`.
 */
function shopView(g: Game, sheet: HTMLElement): string {
  const locked = g.inSession
  const compact = !!sheet.closest('.hud')?.classList.contains('compact')
  const all = goods(g, sec)
  const shown = sec === 'lures' && !g.luresOpen ? [] : all
  const pl = plan(compact, shown.length)
  lastPlan = pl
  const pick = picked ? all.find((x) => x.id === picked) ?? null : null

  // the tag under a good is always a price: what it costs, or what he pays for it
  const tag = (x: Good) => `${x.price}`
  const slot = (x: Good) =>
    `<button class="shop-good${x.id === picked ? ' on' : ''}${x.built ? ' done' : ''}" data-shopitem="${x.id}" title="${esc(x.name)}" style="width:${pl.good}px;height:${pl.good}px">
      <img src="${x.pic}" alt="${esc(x.name)}" /><span class="shop-tag">${tag(x)}</span></button>`
  // a short list stands on the lower board alone, nearest the keeper; the shop's own stock, painted
  // into the back, fills whatever the goods leave over
  const rows = [shown.slice(0, pl.rows[0]), shown.slice(pl.rows[0])]
  const shelf = (items: Good[], y: number) =>
    items.length ? `<div class="shop-shelf" style="left:${shelfX(pl)}px;bottom:${pl.h - y}px;height:${pl.good}px;gap:${pl.gap}px">${items.map(slot).join('')}</div>` : ''
  const scene = `<div class="shop-scene" style="height:${pl.h}px">
      <canvas class="shop-art"></canvas>
      ${shelf(rows[0], pl.boards[0])}${shelf(rows[1], pl.boards[1])}
    </div>`

  const secs = `<div class="segs shop-secs">${SEC_NAME.map(([id, label]) => `<button class="seg${id === sec ? ' on' : ''}" data-shopsec="${id}">${label}</button>`).join('')}</div>`
  const line = locked ? SAY.locked : sec === 'lures' && !g.luresOpen ? SAY.nolures : say
  const speech = `<div class="shop-say"><img class="shop-face" src="${portrait(KECLEON)}" alt="Kecleon" /><p>${esc(line)}</p></div>`

  return `<div class="shop">${secs}${scene}${speech}${body(g, pick, shown, locked)}</div>`
}

/** Under the counter: the picked good's details, or a line about what is on the shelf. */
function body(g: Game, pick: Good | null, shown: Good[], locked: boolean) {
  if (!pick) {
    const idle = (text: string) => `<div class="shop-detail idle"><p class="act-why">${text}</p></div>`
    if (sec === 'lures' && !g.luresOpen) return idle(`Lures open after ${LURE_HOURS} focused hours.`)
    if (!shown.length) return idle(sec === 'sell' ? 'You have nothing Kecleon buys.' : 'The shelf is empty.')
    const hint =
      sec === 'sell'
        ? 'The tag is what he pays for one of them.'
        : sec === 'upgrades'
          ? 'These are built once and stay. The tag is Star Pieces.'
          : sec === 'lures'
            ? 'One lure is out at a time. The tag is its price in shells.'
            : 'The tag under each one is its price in shells.'
    return idle(hint)
  }
  const selling = sec === 'sell'
  const most = maxQty(g, pick)
  const n = Math.max(1, Math.min(qty, most))
  const total = pick.price * n
  const unit = pick.stars ? starIco : shellIco
  const types = pick.types?.length ? `<p class="lure-types">${pick.types.map((t) => `<span class="type t-${t}">${t.toUpperCase()}</span>`).join('')}</p>` : ''
  // price and what you have share one line, so the box stays short
  const rows = `<p><span>${selling ? 'He pays' : 'Price'} <b>${unit}${pick.price}${selling || pick.stars ? '' : ' each'}</b></span>${pick.stars ? '' : `<span>You have <b>×${pick.own}</b></span>`}</p>`
  const stepper = pick.stars || pick.built
    ? ''
    : `<div class="segs shop-step"><button class="seg" data-shopstep="-1" aria-label="One fewer">-</button><span class="step-v">${n}</span><button class="seg" data-shopstep="1" aria-label="One more">+</button><button class="seg wide" data-shopstep="max">Max</button></div>`

  let act = ''
  if (pick.built) {
    act = `<span class="hint">Built already.</span>`
  } else if (pick.stars) {
    const can = g.save.starPieces >= pick.price && !locked
    act = `<button class="px-btn small${can ? ' primary' : ''}" data-shopdo="build" ${can ? '' : 'disabled'}>Build ${starIco}${pick.price}</button>`
  } else if (selling) {
    const can = pick.own > 0 && !locked
    act = `<button class="px-btn small${can ? ' primary' : ''}" data-shopdo="sell" ${can ? '' : 'disabled'}>Sell ${shellIco}${total}</button>`
  } else {
    const can = g.save.shells >= total && !locked
    act = `<button class="px-btn small${can ? ' primary' : ''}" data-shopdo="buy" ${can ? '' : 'disabled'}>Buy ${shellIco}${total}</button>`
    if (pick.types) {
      // greyed but still tappable when it can't go out, so Kecleon can say why (no extra line here)
      const mine = g.save.bait === pick.id
      const can = !!pick.own && !g.save.bait && !locked
      act += `<button class="px-btn small${can ? '' : ' off'}" data-shopdo="bait">${mine ? 'Out now' : 'Put out'}</button>`
    }
  }
  // one fixed box under the counter (Paul, 2026-12-07: tapping a good should not move or scroll
  // the shop): the picture, its name with Back beside it, then the numbers, then the buttons
  return `<div class="shop-detail">
      <div class="shop-head"><img class="shop-big" src="${pick.pic}" alt="" />
        <div class="shop-info">
          <div class="shop-title"><strong>${esc(pick.name)}</strong><button class="px-btn small" data-shopdo="back">Back</button></div>
          ${types}<div class="shop-nums">${rows}</div>
        </div>
      </div>
      <div class="shop-buy">${stepper}<div class="row-actions row">${act}</div></div>
    </div>`
}

// ---------- painting the shop, once the menu's HTML is in the page ----------
let kec: Species | null = null
/** The measurements the open shop was laid out with, so the painter uses the same ones. */
let lastPlan: Plan | null = null
let kecTried = false
const wired = new WeakSet<HTMLElement>()
let timer = 0
let since = 0

function loadKecleon(after: () => void) {
  if (kecTried) return
  kecTried = true
  loadManifest()
    .then((m) => loadSpecies(m, String(KECLEON).padStart(4, '0')))
    .then((s) => {
      kec = s
      after()
    })
    .catch(() => {})
}

/** Draw the shop into its canvas: the back, then Kecleon, then the counter in front of him. */
function paint(c: HTMLCanvasElement, t: number) {
  const pl = lastPlan
  if (!pl) return
  const w = Math.max(80, Math.round(c.clientWidth))
  if (c.width !== w || c.height !== pl.h) {
    c.width = w
    c.height = pl.h
  }
  const x = c.getContext('2d')
  if (!x) return
  x.imageSmoothingEnabled = false
  x.clearRect(0, 0, w, pl.h)
  x.drawImage(shopBack(w, pl), 0, 0)
  // Kecleon at twice the sprite's size, so the shopkeeper reads as a person at the HUD's scale
  const a = kec?.anims.Idle
  if (a) {
    const f = frameAt(a, t)
    x.drawImage(a.img, f * a.w, 0, a.w, a.h, Math.round(pl.kecX - a.ax * 2), Math.round(pl.feet - a.ay * 2), a.w * 2, a.h * 2)
  }
  x.drawImage(shopFront(w, pl), 0, 0)
}

/** Paint the scene and keep Kecleon breathing while the shop is open. */
function mount(sheet: HTMLElement) {
  const c = sheet.querySelector<HTMLCanvasElement>('.shop-art')
  if (!c) return
  if (!kec) loadKecleon(() => mount(sheet))
  paint(c, since)
  if (timer) return
  timer = window.setInterval(() => {
    // the menu's HTML stays in the page when it closes, so stop when nothing is on screen
    const live = sheet.querySelector<HTMLCanvasElement>('.shop-art')
    if (!live || !live.isConnected || live.clientWidth < 8) {
      window.clearInterval(timer)
      timer = 0
      return
    }
    since += 0.12
    paint(live, since)
  }, 120)
}

let soon = 0
function mountSoon(sheet: HTMLElement) {
  window.clearTimeout(soon)
  soon = window.setTimeout(() => mount(sheet), 0)
}

/** Everything the shop's own buttons do. The menu's own click handler ignores these names. */
function onClick(e: Event, g: Game, h: HudHandlers, hud: ShopHud) {
  const t = e.target as HTMLElement
  if (!t.closest('.shop')) return
  const btn = t.closest<HTMLButtonElement>('button')
  if (btn?.disabled) return
  const at = (k: string) => t.closest<HTMLElement>(`[data-${k}]`)?.dataset[k]
  const secAt = at('shopsec') as Sec | undefined
  if (secAt) {
    sec = secAt
    picked = null
    qty = 1
    say = sec === 'sell' && !goods(g, 'sell').length ? SAY.empty : SAY[sec]
    sfx('tab')
    return hud.refreshSheet()
  }
  const item = at('shopitem')
  if (item) {
    picked = picked === item ? null : item
    qty = 1
    const good = goods(g, sec).find((x) => x.id === item)
    say = picked && good ? good.line : SAY[sec]
    sfx('click')
    return hud.refreshSheet()
  }
  const step = at('shopstep')
  if (step) {
    const good = goods(g, sec).find((x) => x.id === picked)
    if (!good) return
    const most = maxQty(g, good)
    qty = step === 'max' ? most : Math.max(1, Math.min(most, qty + Number(step)))
    sfx('click')
    return hud.refreshSheet()
  }
  const act = at('shopdo')
  if (!act) return
  const good = goods(g, sec).find((x) => x.id === picked)
  if (act === 'back' || !good) {
    picked = null
    say = SAY[sec]
    sfx('cancel')
    return hud.refreshSheet()
  }
  const n = Math.max(1, Math.min(qty, maxQty(g, good)))
  if (act === 'buy') {
    const before = g.save.shells
    if (good.types) h.buyFood(good.id, n)
    else h.buyBall(good.id as Ball, n)
    say = g.save.shells === before ? SAY.short : SAY.bought
    qty = 1
  } else if (act === 'bait') {
    const out = g.save.bait ? FOODS.find((f) => f.id === g.save.bait)?.name : null
    if (g.save.bait === good.id) say = 'That one is out already.'
    else if (out) say = `${out} is out already. One lure at a time.`
    else if (g.inSession) say = SAY.locked
    else if (!good.own) say = 'Buy one first, then I will put it out for you.'
    else {
      h.setBait(good.id)
      say = 'Out it goes. Good luck.'
    }
  } else if (act === 'build') {
    if (g.buyUpgrade(good.id)) {
      sfx('buy')
      hud.toast(`${good.name} is done.`)
      say = SAY.bought
      picked = null
    } else say = g.inSession ? SAY.locked : 'Not enough Star Pieces.'
  } else if (act === 'sell') {
    say = sell(g, good, n, hud)
    qty = 1
    if (!goods(g, 'sell').some((x) => x.id === picked)) picked = null
  }
  hud.refreshSheet()
}

/** Buy a ball or a lure back off the player at half price. Nothing else is ever taken. */
function sell(g: Game, good: Good, n: number, hud: ShopHud) {
  if (g.inSession) return SAY.locked
  const have = goods(g, 'sell').find((x) => x.id === good.id)?.own ?? 0
  const take = Math.min(n, have)
  if (take < 1) return SAY.empty
  g.addItem(good.id, -take)
  g.save.shells += good.price * take
  g.persist()
  sfx('buy')
  hud.toast(`${good.price * take}`, false, 'shoal-shell')
  return SAY.sold
}

/**
 * The Island menu's Shop sub-tab. Returns the HTML and, a tick later, paints the shop into it and
 * wires its own buttons. Called from `islandTab` in hud.ts.
 */
export function shop(g: Game, h: HudHandlers, sheet: HTMLElement, hud: ShopHud): string {
  if (!wired.has(sheet)) {
    wired.add(sheet)
    sheet.addEventListener('click', (e) => onClick(e, g, h, hud))
  }
  mountSoon(sheet)
  return shopView(g, sheet)
}
