// Exercise island_stage10.sql (nine generations, invites, signpost messages, counter-offer trades)
// on PGlite with stubbed Supabase pieces. Stage 7 is skipped on purpose: stage 10 must stand in for it.
// Run with: node supabase/test/stage10.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
const here = path.dirname(fileURLToPath(import.meta.url))
const read = (f) => fs.readFileSync(path.join(here, f), 'utf8')
const db = new PGlite()
await db.exec(read('stub.sql'))
await db.exec(read('../island.sql'))
await db.exec(read('../island_stage5.sql'))
await db.exec(read('../island_stage8.sql'))
await db.exec(read('../island_stage9.sql'))
await db.exec(read('../island_stage10.sql'))
await db.exec(read('../island_stage10.sql'))
console.log('stage 10 applied twice (idempotent), without stage 7')

const A = '00000000-0000-0000-0000-00000000000a' // Ana, friends with Ben
const B = '00000000-0000-0000-0000-00000000000b' // Ben
const C = '00000000-0000-0000-0000-00000000000c' // Cy, nobody's friend
const as = (uid) => db.exec(`reset role; set request.jwt.claim.sub = '${uid ?? ''}'; set role ${uid ? 'authenticated' : 'anon'};`)
let fails = 0
const expect = async (label, sql, want) => {
  let got
  try {
    got = JSON.stringify((await db.query(sql)).rows)
  } catch (e) {
    got = 'ERROR: ' + e.message.split('\n')[0]
  }
  const ok = typeof want === 'function' ? want(got) : got.includes(want)
  if (!ok) fails++
  console.log(ok ? 'ok  ' : 'FAIL', label.padEnd(52), got)
}
await db.exec(`reset role; insert into public.island_profiles (user_id, verified_min) values ('${A}', 3000), ('${B}', 3000) on conflict (user_id) do update set verified_min = 3000;`)
const open = (who) => `(select id from public.island_trades where (sender = '${who}' or recipient = '${who}') and state not in ('done', 'returned') order by id desc limit 1)`

// nine generations
await as(A)
await expect('a party with a Sprigatito and a Snivy', `select public.island_publish('[{"dex":906,"level":12},{"dex":495,"level":20},{"dex":25,"level":18}]', 600) r`, '"ok"')
await expect('it was stored', `select party, dex_count from public.island_profiles where user_id = '${A}'`, (g) => g.includes('"dex":906') && g.includes('"dex_count":600'))
await expect('a made-up number past 1025', `select public.island_publish('[{"dex":1026,"level":5}]', 1) r`, '"bad entry"')
await expect('a Lillipup as a gift', `select public.island_send_gift('${B}', 'mon', '{"dex":506,"level":10}') r`, '"ok"')
await expect('another region\'s starter is not', `select public.island_send_gift('${B}', 'mon', '{"dex":906,"level":10}') r`, '"not giftable"')
await expect('a Floragato is not a first stage', `select public.island_send_gift('${B}', 'mon', '{"dex":907,"level":20}') r`, '"not giftable"')
await expect('a Dawn Stone', `select public.island_send_gift('${B}', 'item', '{"id":"dawn-stone","n":1}') r`, '"ok"')
await expect('petting a Sprigatito', `select public.island_visit_mark('${B}', 'pet', '{"dex":906}') r`, '"ok"')

// invites (stage 7's, carried in stage 10)
await expect('Ana invites Ben into Ember Crater', `select public.island_dungeon_invite('${B}', 'S3UT', 'ember-crater') r`, '"ok"')
await expect('not Cy', `select public.island_dungeon_invite('${C}', 'S3UT', 'ember-crater') r`, '"not friends"')
await as(B)
await expect('Ben sees it', `select sender_name, code, dungeon from public.island_dungeon_invites()`, (g) => g.includes('"code":"S3UT"') && g.includes('ember-crater'))

// signpost messages
await as(A)
await expect('Ana signs with a message', `select public.island_visit_mark('${B}', 'sign', '{"text":"  Lovely <b>pond</b>\\n see you   soon  "}') r`, '"ok"')
await as(B)
await expect('Ben reads it cleaned', `select payload from public.island_visit_marks() where kind = 'sign'`, (g) => g.includes('"text":"Lovely bpond/b see you soon"'))
await expect('Ben signs with a long message', `select public.island_visit_mark('${A}', 'sign', '{"text":"${'x'.repeat(90)}"}') r`, '"ok"')
await as(A)
await expect('it was cut to 40 characters', `select payload->>'text' t from public.island_visit_marks() where kind = 'sign'`, (g) => g.includes('"t":"' + 'x'.repeat(40) + '"'))

// a trade with a counter-offer, accepted
await as(A)
await expect('Ana offers a Haunter', `select public.island_trade_offer('${B}', '{"dex":93,"level":30}') r`, '"ok"')
await expect('Ana is waiting', `select todo from public.island_trades()`, '"todo":"wait"')
await as(C)
await expect('Cy cannot counter', `select public.island_trade_counter((select max(id) from public.island_trades), '{"dex":16,"level":5}') r`, '"gone"')
await as(B)
await expect('Ben has to answer', `select todo, sender_mon from public.island_trades()`, (g) => g.includes('"todo":"answer"') && g.includes('"dex":93'))
await expect('Ben counters with a Graveler', `select public.island_trade_counter(${open(B)}, '{"dex":75,"level":28}') r`, '"ok"')
await expect('Ben now waits', `select todo from public.island_trades()`, '"todo":"wait"')
await expect('countering twice does nothing', `select public.island_trade_counter(${open(B)}, '{"dex":16,"level":5}') r`, '"gone"')
await expect('Ben cannot confirm his own counter', `select public.island_trade_confirm(${open(B)}) r`, '"r":null')
await as(A)
await expect('Ana sees the counter-offer', `select todo, recipient_mon from public.island_trades()`, (g) => g.includes('"todo":"decide"') && g.includes('"dex":75'))
await expect('Ana accepts and gets the Graveler now', `select public.island_trade_confirm(${open(A)}) r`, '"dex":75')
await expect('nothing more for Ana', `select count(*)::int n from public.island_trades()`, '"n":0')
await as(B)
await expect('Ben has the Haunter to collect', `select todo from public.island_trades()`, '"todo":"claim"')
await expect('Ben collects the Haunter', `select public.island_trade_claim(${open(B)}) r`, (g) => g.includes('"traded"') && g.includes('"dex":93'))
await expect('then nothing is left', `select count(*)::int n from public.island_trades()`, '"n":0')

// refused: each gets their own back
await as(A)
await expect('Ana offers a shiny Pidgey', `select public.island_trade_offer('${B}', '{"dex":16,"level":5,"shiny":true}') r`, '"ok"')
await as(B)
await expect('Ben counters with a Rattata', `select public.island_trade_counter(${open(B)}, '{"dex":19,"level":5}') r`, '"ok"')
await as(A)
await db.query(`select public.island_trade_decline(${open(A)})`)
await expect('Ana gets her Pidgey back', `select public.island_trade_claim(${open(A)}) r`, (g) => g.includes('"returned"') && g.includes('"shiny":true'))
await expect('only once', `select public.island_trade_claim((select max(id) from public.island_trades)) r`, '"r":null')
await as(B)
await expect('Ben gets his Rattata back', `select public.island_trade_claim(${open(B)}) r`, (g) => g.includes('"returned"') && g.includes('"dex":19'))
await expect('the trade is over', `select state from public.island_trades where id = (select max(id) from public.island_trades)`, '"returned"')

// Ben calls off his own counter-offer
await as(A)
await expect('Ana offers a Pikachu', `select public.island_trade_offer('${B}', '{"dex":25,"level":9}') r`, '"ok"')
await as(B)
await expect('Ben counters with a Zubat', `select public.island_trade_counter(${open(B)}, '{"dex":41,"level":9}') r`, '"ok"')
await db.query(`select public.island_trade_decline(${open(B)})`)
await expect('Ben gets his Zubat back', `select public.island_trade_claim(${open(B)}) r`, '"dex":41')
await as(A)
await expect('Ana cannot accept it now', `select public.island_trade_confirm(${open(A)}) r`, '"r":null')
await expect('Ana gets her Pikachu back', `select public.island_trade_claim(${open(A)}) r`, '"dex":25')

// a counter-offer nobody answers for seven days
await as(A)
await expect('Ana offers a Wooper', `select public.island_trade_offer('${B}', '{"dex":194,"level":9}') r`, '"ok"')
await as(B)
await expect('Ben counters with an Oddish', `select public.island_trade_counter(${open(B)}, '{"dex":43,"level":9}') r`, '"ok"')
await db.exec(`reset role; update public.island_trades set countered_at = now() - interval '8 days' where state = 'countered';`)
await as(A)
await expect('Ana can no longer accept', `select public.island_trade_confirm(${open(A)}) r`, '"r":null')
await expect('Ana gets her Wooper back', `select public.island_trade_claim(${open(A)}) r`, '"dex":194')
await as(B)
await expect('Ben gets his Oddish back', `select public.island_trade_claim(${open(B)}) r`, '"dex":43')

// an older one-step trade still finishes
await as(A)
await expect('Ana offers a Geodude', `select public.island_trade_offer('${B}', '{"dex":74,"level":12}') r`, '"ok"')
await as(B)
await expect('an older game accepts in one step', `select public.island_trade_accept(${open(B)}, '{"dex":60,"level":12}') r`, '"dex":74')
await as(A)
await expect('Ana collects the Poliwag', `select public.island_trade_claim(${open(A)}) r`, (g) => g.includes('"traded"') && g.includes('"dex":60'))

await as(C)
await expect('Cy sees no trades', `select count(*)::int n from public.island_trades()`, '"n":0')
await as(null)
await expect('signed out cannot counter', `select public.island_trade_counter(1, '{"dex":16,"level":5}') r`, (g) => g.includes('ERROR') || g.includes('signed out'))
console.log(fails ? `${fails} FAILED` : 'all passed')
process.exit(fails ? 1 : 0)
