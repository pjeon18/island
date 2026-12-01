-- Island stage 10 (2026-11-30): all nine generations online, dungeon invites, signpost
-- messages, and trades with a counter-offer. Run once in Studdy's Supabase SQL editor, after
-- island.sql, island_stage5.sql, island_stage8.sql and island_stage9.sql. It contains
-- everything in island_stage7.sql too, so it doesn't matter whether that file was run.
-- Additive and idempotent: safe to run again.
--
-- Nine generations: the game has had Pokémon up to #1025 since 2026-11-18, but the server
-- still stopped at #493. A friend with one newer Pokémon in their first three party slots
-- published no party at all, so their island looked empty when you visited (Paul,
-- 2026-11-30). Publishing, gifts, trades and petting now take every Pokémon the game has.
--
-- Dungeon invites (from stage 7): a player hosting a co-op dungeon can invite a friend. The
-- friend's island checks during breaks and offers to join. Invites last ten minutes.
--
-- Signpost messages: signing a friend's signpost can carry a short message (40 characters).
--
-- Trades with a counter-offer (Paul, 2026-11-30): you offer a Pokémon. Your friend answers
-- with one of theirs. You accept, and the swap happens, or you say no and both go home.
--   offered    your Pokémon waits here. Your friend counters or declines, or you take it back.
--   countered  both wait here. You accept (theirs comes to you now) or refuse (yours comes back
--              now). Either of you can still call it off.
--   agreed     your friend collects yours.
--   refused    your friend collects theirs back.
--   declined   you collect yours back.
-- Anything left unanswered for seven days goes back to its owner. Older one-step trades
-- (state 'accepted') still finish as before.

-- ---------- dungeon invites (same as island_stage7.sql) ----------
create table if not exists public.island_dungeon_invites (
  id bigint generated always as identity primary key,
  sender uuid not null references auth.users(id) on delete cascade,
  recipient uuid not null references auth.users(id) on delete cascade,
  code text not null check (code ~ '^[A-HJKMNP-Z2-9]{4}$'),
  dungeon text not null check (dungeon ~ '^[a-z0-9-]{1,40}$'),
  created_at timestamptz not null default now(),
  check (sender <> recipient)
);
alter table public.island_dungeon_invites enable row level security;
drop policy if exists "own invites read" on public.island_dungeon_invites;
create policy "own invites read" on public.island_dungeon_invites for select to authenticated using (recipient = auth.uid() or sender = auth.uid());
revoke all on public.island_dungeon_invites from anon, authenticated;
grant select on public.island_dungeon_invites to authenticated;
create index if not exists island_dungeon_invites_inbox on public.island_dungeon_invites (recipient, created_at desc);

create or replace function public.island_dungeon_invite(p_to uuid, p_code text, p_dungeon text)
returns text
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then return 'signed out'; end if;
  if not public._island_are_friends(auth.uid(), p_to) then return 'not friends'; end if;
  if p_code is null or p_code !~ '^[A-HJKMNP-Z2-9]{4}$' or p_dungeon is null or p_dungeon !~ '^[a-z0-9-]{1,40}$' then return 'bad invite'; end if;
  if (select count(*) from public.island_dungeon_invites
       where sender = auth.uid() and created_at > now() - interval '24 hours') >= 30 then
    return 'too many';
  end if;
  delete from public.island_dungeon_invites where sender = auth.uid() and recipient = p_to;
  insert into public.island_dungeon_invites (sender, recipient, code, dungeon) values (auth.uid(), p_to, upper(p_code), p_dungeon);
  return 'ok';
end $$;

create or replace function public.island_dungeon_invites()
returns table (id bigint, sender_name text, code text, dungeon text, created_at timestamptz)
language sql stable security definer set search_path = public, pg_temp
as $$
  select distinct on (i.sender) i.id, coalesce(p.name, 'A friend'), i.code, i.dungeon, i.created_at
    from public.island_dungeon_invites i
    left join public.profiles p on p.user_id = i.sender
   where auth.uid() is not null
     and i.recipient = auth.uid()
     and i.created_at > now() - interval '10 minutes'
     and public._island_are_friends(i.sender, auth.uid())
   order by i.sender, i.created_at desc
$$;

create or replace function public.island_dungeon_invite_clear(p_id bigint)
returns void
language sql security definer set search_path = public, pg_temp
as $$
  delete from public.island_dungeon_invites where id = p_id and recipient = auth.uid()
$$;

-- ---------- nine generations ----------
alter table public.island_profiles drop constraint if exists island_profiles_dex_count_check;
alter table public.island_profiles add constraint island_profiles_dex_count_check check (dex_count between 0 and 1025);

create or replace function public.island_publish(p_party jsonb, p_dex_count int)
returns text
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v int;
  budget numeric;
  max_level int;
  e jsonb;
  clean jsonb := '[]'::jsonb;
  d int;
  l int;
begin
  if auth.uid() is null then return 'signed out'; end if;
  if jsonb_typeof(p_party) <> 'array' or jsonb_array_length(p_party) > 3 then return 'bad party'; end if;
  insert into public.island_profiles (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select verified_min into v from public.island_profiles where user_id = auth.uid();
  budget := v * 1.4 + 28;
  max_level := least(100, floor((1 + sqrt(1 + 8 * budget)) / 2)::int);
  for e in select * from jsonb_array_elements(p_party) loop
    if jsonb_typeof(e->'dex') <> 'number' or jsonb_typeof(e->'level') <> 'number' then return 'bad entry'; end if;
    d := (e->>'dex')::int;
    l := (e->>'level')::int;
    if d < 1 or d > 1025 or l < 1 or l > 100 then return 'bad entry'; end if;
    clean := clean || jsonb_build_object('dex', d, 'level', least(l, max_level));
  end loop;
  update public.island_profiles
     set party = clean,
         dex_count = greatest(0, least(coalesce(p_dex_count, 0), 1025)),
         updated_at = now()
   where user_id = auth.uid();
  return 'ok';
end $$;

-- gifts: a first-stage species that passes by an island (public/data/roster.json: stage 1,
-- on an island, rarity starter, common, uncommon, rare or baby; no guardians or deep species)
create or replace function public.island_send_gift(p_to uuid, p_kind text, p_payload jsonb)
returns text
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  clean jsonb;
  d int;
  l int;
  n int;
  item text;
  giftable int[] := array[1,4,7,10,16,25,37,41,43,54,60,74,77,86,90,92,104,133,163,179,187,194,215,218,220,225,228,231,238,240,263,270,276,280,313,314,322,324,361,363,393,396,403,449,459,506,524,535,540,546,551,554,580,582,587,607,613,631,659,661,669,672,677,694,698,702,712,736,739,742,744,747,749,753,757,759,761,764,767,769,776,778,819,821,827,831,833,835,840,843,850,872,875,915,917,919,921,924,926,932,935,951,957,960,963,974,996];
begin
  if auth.uid() is null then return 'signed out'; end if;
  if not public._island_are_friends(auth.uid(), p_to) then return 'not friends'; end if;
  if (select count(*) from public.island_gifts
       where sender = auth.uid() and created_at > now() - interval '24 hours') >= 10 then
    return 'too many';
  end if;
  if jsonb_typeof(p_payload) <> 'object' then return 'bad gift'; end if;
  if p_kind in ('mon', 'egg') then
    if jsonb_typeof(p_payload->'dex') <> 'number' then return 'bad gift'; end if;
    d := (p_payload->>'dex')::int;
    if not (d = any (giftable)) then return 'not giftable'; end if;
    if p_kind = 'mon' then
      if jsonb_typeof(p_payload->'level') <> 'number' then return 'bad gift'; end if;
      l := greatest(1, least((p_payload->>'level')::int, public._island_max_level(auth.uid())));
      clean := jsonb_build_object('dex', d, 'level', l);
    else
      clean := jsonb_build_object('dex', d);
    end if;
  elsif p_kind = 'item' then
    item := p_payload->>'id';
    if item is null or item not in ('poke-ball','great-ball','ultra-ball','oran-berry','honey','cheri-berry','pecha-berry','chesto-berry',
                                    'aspear-berry','rawst-berry','persim-berry','star-piece',
                                    'thunder-stone','water-stone','fire-stone','leaf-stone','ice-stone','sun-stone','moon-stone','dawn-stone') then
      return 'bad gift';
    end if;
    if jsonb_typeof(p_payload->'n') <> 'number' then return 'bad gift'; end if;
    n := (p_payload->>'n')::int;
    if item like '%-stone' then
      if n <> 1 then return 'bad gift'; end if;
      if exists (select 1 from public.island_gifts
                  where sender = auth.uid() and kind = 'item' and payload->>'id' like '%-stone'
                    and created_at > now() - interval '7 days') then
        return 'one stone a week';
      end if;
    elsif n < 1 or n > (case when item = 'star-piece' then 2 else 5 end) then
      return 'bad gift';
    end if;
    clean := jsonb_build_object('id', item, 'n', n);
  else
    return 'bad gift';
  end if;
  insert into public.island_gifts (sender, recipient, kind, payload) values (auth.uid(), p_to, p_kind, clean);
  return 'ok';
end $$;

-- a traded Pokémon: { dex, level, shiny }, the level clamped to what your verified minutes could earn
create or replace function public._island_trade_mon(p jsonb, u uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare d int;
begin
  if jsonb_typeof(p) <> 'object' or jsonb_typeof(p->'dex') <> 'number' or jsonb_typeof(p->'level') <> 'number' then return null; end if;
  d := (p->>'dex')::int;
  if d < 1 or d > 1025 or d in (59, 131, 143) then return null; end if; -- no guardians
  return jsonb_build_object('dex', d,
    'level', greatest(1, least((p->>'level')::int, public._island_max_level(u))),
    'shiny', coalesce((p->>'shiny')::boolean, false));
end $$;
revoke execute on function public._island_trade_mon(jsonb, uuid) from public, anon, authenticated;

-- ---------- signpost messages ----------
alter table public.island_visit_marks drop constraint if exists island_visit_marks_payload_check;
alter table public.island_visit_marks add constraint island_visit_marks_payload_check
  check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) < 256);

-- island_visit_mark(friend, kind, payload) → 'ok' or a reason
--   berry: { food }   one of the island's foods; it becomes their next lure
--   sign:  { text }   your name in their signpost's guestbook, with a message of up to 40 characters
--   pet:   { dex }    which of their Pokémon you petted
create or replace function public.island_visit_mark(p_to uuid, p_kind text, p_payload jsonb)
returns text
language plpgsql security definer set search_path = public, pg_temp
as $$
declare clean jsonb := '{}'::jsonb; f text; d int; t text;
begin
  if auth.uid() is null then return 'signed out'; end if;
  if not public._island_are_friends(auth.uid(), p_to) then return 'not friends'; end if;
  if p_kind not in ('berry', 'sign', 'pet') then return 'bad mark'; end if;
  if jsonb_typeof(p_payload) <> 'object' then return 'bad mark'; end if;
  if p_kind = 'berry' then
    f := p_payload->>'food';
    if f is null or f not in ('honey','cheri-berry','pecha-berry','chesto-berry','aspear-berry','rawst-berry','persim-berry') then return 'bad mark'; end if;
    clean := jsonb_build_object('food', f);
  elsif p_kind = 'pet' then
    if jsonb_typeof(p_payload->'dex') <> 'number' then return 'bad mark'; end if;
    d := (p_payload->>'dex')::int;
    if d < 1 or d > 1025 then return 'bad mark'; end if;
    clean := jsonb_build_object('dex', d);
  else
    t := coalesce(p_payload->>'text', '');
    t := regexp_replace(t, '[[:cntrl:]<>]', '', 'g');
    t := btrim(regexp_replace(t, '\s+', ' ', 'g'));
    t := left(t, 40);
    if t <> '' then clean := jsonb_build_object('text', t); end if;
  end if;
  if exists (select 1 from public.island_visit_marks where sender = auth.uid() and recipient = p_to and kind = p_kind
              and created_at > now() - interval '20 hours') then
    return 'already today';
  end if;
  insert into public.island_visit_marks (sender, recipient, kind, payload) values (auth.uid(), p_to, p_kind, clean);
  return 'ok';
end $$;

-- ---------- trades with a counter-offer ----------
alter table public.island_trades add column if not exists countered_at timestamptz;
alter table public.island_trades add column if not exists sender_got boolean not null default false;
alter table public.island_trades add column if not exists recipient_got boolean not null default false;
alter table public.island_trades drop constraint if exists island_trades_state_check;
alter table public.island_trades add constraint island_trades_state_check
  check (state in ('offered', 'countered', 'agreed', 'refused', 'accepted', 'declined', 'done', 'returned'));

-- island_trade_counter(id, your mon) → 'ok' or a reason. The friend you were offered a Pokémon by
-- now sees yours and decides. Yours leaves your island and waits here.
create or replace function public.island_trade_counter(p_id bigint, p_mon jsonb)
returns text
language plpgsql security definer set search_path = public, pg_temp
as $$
declare m jsonb;
begin
  if auth.uid() is null then return 'signed out'; end if;
  m := public._island_trade_mon(p_mon, auth.uid());
  if m is null then return 'not tradeable'; end if;
  update public.island_trades set recipient_mon = m, state = 'countered', countered_at = now()
   where id = p_id and recipient = auth.uid() and state = 'offered' and created_at > now() - interval '7 days';
  if not found then return 'gone'; end if;
  return 'ok';
end $$;

-- island_trade_confirm(id) → the friend's Pokémon (it comes to you now), or null. Yours goes to them.
create or replace function public.island_trade_confirm(p_id bigint)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare got jsonb;
begin
  if auth.uid() is null then return null; end if;
  update public.island_trades set state = 'agreed', sender_got = true
   where id = p_id and sender = auth.uid() and state = 'countered' and countered_at > now() - interval '7 days'
  returning recipient_mon into got;
  return got;
end $$;

-- island_trade_decline(id): says no or calls it off.
--   offered:   the friend says no, or you take your offer back (you collect yours)
--   countered: either of you calls it off (each collects their own)
create or replace function public.island_trade_decline(p_id bigint)
returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  update public.island_trades set state = 'declined'
   where id = p_id and state = 'offered' and (recipient = auth.uid() or sender = auth.uid());
  update public.island_trades set state = 'refused'
   where id = p_id and state = 'countered' and (recipient = auth.uid() or sender = auth.uid());
end $$;

-- island_trade_claim(id) → { kind: 'traded' | 'returned', mon } for whichever of you calls it,
-- or null if there is nothing for you yet.
create or replace function public.island_trade_claim(p_id bigint)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $$
declare t public.island_trades%rowtype; out jsonb;
begin
  if auth.uid() is null then return null; end if;
  select * into t from public.island_trades where id = p_id and (sender = auth.uid() or recipient = auth.uid()) for update;
  if not found then return null; end if;
  -- a counter-offer nobody answered for seven days is called off
  if t.state = 'countered' and t.countered_at < now() - interval '7 days' then
    update public.island_trades set state = 'refused' where id = p_id;
    t.state := 'refused';
  end if;
  if t.sender = auth.uid() then
    if t.state = 'accepted' then -- an older one-step trade
      update public.island_trades set state = 'done', sender_got = true where id = p_id;
      return jsonb_build_object('kind', 'traded', 'mon', t.recipient_mon);
    end if;
    if t.state = 'declined' or (t.state = 'offered' and t.created_at < now() - interval '7 days') then
      update public.island_trades set state = 'returned', sender_got = true where id = p_id;
      return jsonb_build_object('kind', 'returned', 'mon', t.sender_mon);
    end if;
    if t.state = 'refused' and not t.sender_got then
      update public.island_trades set sender_got = true, state = case when t.recipient_got then 'returned' else 'refused' end where id = p_id;
      return jsonb_build_object('kind', 'returned', 'mon', t.sender_mon);
    end if;
    return null;
  end if;
  -- the friend who was offered it
  if t.state = 'agreed' and not t.recipient_got then
    update public.island_trades set recipient_got = true, state = 'done' where id = p_id;
    return jsonb_build_object('kind', 'traded', 'mon', t.sender_mon);
  end if;
  if t.state = 'refused' and not t.recipient_got then
    update public.island_trades set recipient_got = true, state = case when t.sender_got then 'returned' else 'refused' end where id = p_id;
    return jsonb_build_object('kind', 'returned', 'mon', t.recipient_mon);
  end if;
  return null;
end $$;

-- island_trades() → every trade that still needs something from you or is waiting on a friend
drop function if exists public.island_trades();
create or replace function public.island_trades()
returns table (id bigint, other_name text, mine boolean, state text, sender_mon jsonb, recipient_mon jsonb, expired boolean, todo text)
language sql stable security definer set search_path = public, pg_temp
as $$
  select t.id, coalesce(p.name, 'A friend'), t.sender = auth.uid(), t.state, t.sender_mon, t.recipient_mon,
         (t.state = 'offered' and t.created_at < now() - interval '7 days') or (t.state = 'countered' and t.countered_at < now() - interval '7 days'),
         case
           when t.sender = auth.uid() then case
             when t.state = 'offered' and t.created_at > now() - interval '7 days' then 'wait'
             when t.state = 'countered' and t.countered_at > now() - interval '7 days' then 'decide'
             else 'claim' end
           else case
             when t.state = 'offered' then 'answer'
             when t.state = 'countered' and t.countered_at > now() - interval '7 days' then 'wait'
             else 'claim' end
         end
    from public.island_trades t
    left join public.profiles p on p.user_id = case when t.sender = auth.uid() then t.recipient else t.sender end
   where auth.uid() is not null
     and ((t.sender = auth.uid() and (t.state in ('offered', 'countered', 'accepted', 'declined') or (t.state = 'refused' and not t.sender_got)))
       or (t.recipient = auth.uid() and ((t.state = 'offered' and t.created_at > now() - interval '7 days')
                                         or t.state = 'countered'
                                         or (t.state in ('agreed', 'refused') and not t.recipient_got))))
   order by t.created_at desc
   limit 20
$$;

-- ---------- who may call what ----------
revoke execute on function public.island_dungeon_invite(uuid, text, text) from public, anon;
revoke execute on function public.island_dungeon_invites() from public, anon;
revoke execute on function public.island_dungeon_invite_clear(bigint) from public, anon;
revoke execute on function public.island_publish(jsonb, int) from public, anon;
revoke execute on function public.island_send_gift(uuid, text, jsonb) from public, anon;
revoke execute on function public.island_visit_mark(uuid, text, jsonb) from public, anon;
revoke execute on function public.island_trade_counter(bigint, jsonb) from public, anon;
revoke execute on function public.island_trade_confirm(bigint) from public, anon;
revoke execute on function public.island_trade_decline(bigint) from public, anon;
revoke execute on function public.island_trade_claim(bigint) from public, anon;
revoke execute on function public.island_trades() from public, anon;
grant execute on function public.island_dungeon_invite(uuid, text, text) to authenticated;
grant execute on function public.island_dungeon_invites() to authenticated;
grant execute on function public.island_dungeon_invite_clear(bigint) to authenticated;
grant execute on function public.island_publish(jsonb, int) to authenticated;
grant execute on function public.island_send_gift(uuid, text, jsonb) to authenticated;
grant execute on function public.island_visit_mark(uuid, text, jsonb) to authenticated;
grant execute on function public.island_trade_counter(bigint, jsonb) to authenticated;
grant execute on function public.island_trade_confirm(bigint) to authenticated;
grant execute on function public.island_trade_decline(bigint) to authenticated;
grant execute on function public.island_trade_claim(bigint) to authenticated;
grant execute on function public.island_trades() to authenticated;
