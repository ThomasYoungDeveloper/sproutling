-- The Frozen Titan: a legendary raid for every player at once (Wed Dec 16 to Sun Dec 20, 2026).
-- Steps crack the ice, then steps and raid turns wear the Titan down. Everything shared lives here;
-- each phone reports its own steps and raid-turn damage.

create table if not exists public.raid_events (
  id text primary key,
  title text not null,
  teaser_at timestamptz not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  ice_max integer not null,
  boss_max integer not null,
  ice_dmg integer not null default 0,
  boss_dmg integer not null default 0,
  daily_goal integer not null default 20000,
  steps_per_dmg integer not null default 10,
  broke_at timestamptz,
  fell_at timestamptz,
  milestones text[] not null default '{}',
  last_heal_day date,
  updated_at timestamptz not null default now()
);

create table if not exists public.raid_players (
  event_id text not null references public.raid_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  steps_total integer not null default 0,
  dmg integer not null default 0,
  attacks_used integer not null default 0,
  best_hit integer not null default 0,
  day date,
  day_steps integer not null default 0,
  day_attacks integer not null default 0,
  struck_at timestamptz,
  egg_tier text,
  seen_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table if not exists public.raid_days (
  event_id text not null references public.raid_events(id) on delete cascade,
  day date not null,
  steps integer not null default 0,
  primary key (event_id, day)
);

create table if not exists public.raid_hits (
  id bigserial primary key,
  event_id text not null references public.raid_events(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  dmg integer not null,
  kind text not null check (kind in ('steps', 'attack')),
  at timestamptz not null default now()
);
create index if not exists raid_hits_event_at on public.raid_hits (event_id, at desc);

alter table public.raid_events enable row level security;
alter table public.raid_players enable row level security;
alter table public.raid_days enable row level security;
alter table public.raid_hits enable row level security;
-- No direct table access: everything goes through the functions below.

insert into public.raid_events (id, title, teaser_at, starts_at, ends_at, ice_max, boss_max, daily_goal)
values ('frost26', 'The Frozen Titan',
        '2026-12-14 05:00:00+00',   -- Mon Dec 14, midnight Eastern
        '2026-12-16 13:00:00+00',   -- Wed Dec 16, 8 AM Eastern
        '2026-12-21 01:00:00+00',   -- Sun Dec 20, 8 PM Eastern
        4500, 32000, 20000)
on conflict (id) do nothing;

create or replace function public.raid_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'America/Toronto')::date $$;

-- Pushes one message to every player who has notifications on.
create or replace function public.raid_push_all(p_title text, p_body text, p_key text)
returns void language plpgsql security definer set search_path = 'public' as $$
declare u uuid;
begin
  for u in select distinct user_id from public.push_tokens loop
    perform public.push_to_user(u, p_title, p_body, 'home', p_key);
  end loop;
end $$;
revoke all on function public.raid_push_all(text, text, text) from public, anon, authenticated;

-- How far behind schedule the raid is. If players fall well behind, the Titan weakens (damage x1.5)
-- so a normal amount of play still beats it by the end.
create or replace function public.raid_boost(e public.raid_events) returns numeric
language plpgsql stable set search_path = '' as $$
declare
  t numeric; done numeric;
begin
  if now() < e.starts_at or e.fell_at is not null then return 1; end if;
  if e.broke_at is null then
    -- The ice should be gone about 36 hours in.
    t := extract(epoch from now() - e.starts_at) / (36 * 3600);
    done := e.ice_dmg::numeric / greatest(1, e.ice_max);
  else
    t := extract(epoch from now() - e.broke_at) / greatest(3600, extract(epoch from e.ends_at - interval '4 hours' - e.broke_at));
    done := e.boss_dmg::numeric / greatest(1, e.boss_max);
  end if;
  return case when done < least(1, t) - 0.15 then 1.5 else 1 end;
end $$;

-- Adds damage from one player, moves from ice to boss when the ice breaks, and sends milestone pushes once each.
create or replace function public.raid_apply(p_event text, p_user uuid, p_dmg integer, p_kind text)
returns integer language plpgsql security definer set search_path = 'public' as $$
declare
  e public.raid_events;
  left_ice integer; d integer; spill integer := 0; pct numeric; m text;
begin
  if p_dmg <= 0 then return 0; end if;
  select * into e from public.raid_events where id = p_event for update;
  if e.fell_at is not null or now() < e.starts_at or now() > e.ends_at then return 0; end if;
  d := round(p_dmg * public.raid_boost(e));
  if e.broke_at is null then
    left_ice := e.ice_max - e.ice_dmg;
    if p_kind = 'attack' then d := greatest(1, d / 10); end if; -- battles barely scratch it while it's frozen
    if d >= left_ice then
      spill := case when p_kind = 'steps' then d - left_ice else 0 end;
      update public.raid_events set ice_dmg = ice_max, broke_at = now(), updated_at = now() where id = p_event;
      perform public.raid_push_all('The ice shattered!', 'Something huge broke free. Open Sproutling to see what it is.', 'raid-break');
      update public.raid_events set milestones = milestones || array['break'] where id = p_event;
      if spill > 0 then
        update public.raid_events set boss_dmg = least(boss_max, boss_dmg + spill) where id = p_event;
      end if;
    else
      update public.raid_events set ice_dmg = ice_dmg + d, updated_at = now() where id = p_event;
      pct := (e.ice_dmg + d)::numeric / e.ice_max;
      foreach m in array array['ice25', 'ice50', 'ice75'] loop
        if pct >= (substr(m, 4)::numeric / 100) and not (m = any(e.milestones)) then
          update public.raid_events set milestones = milestones || m where id = p_event;
          e.milestones := e.milestones || m;
          if m = 'ice50' then
            perform public.raid_push_all('A huge piece of ice just broke off!', 'Something inside is starting to move...', 'raid-ice');
          end if;
        end if;
      end loop;
    end if;
  else
    update public.raid_events set boss_dmg = least(boss_max, boss_dmg + d), updated_at = now() where id = p_event
      returning * into e;
    pct := e.boss_dmg::numeric / e.boss_max;
    if pct >= 0.5 and not ('boss50' = any(e.milestones)) then
      update public.raid_events set milestones = milestones || array['boss50'] where id = p_event;
      perform public.raid_push_all('The Glacier Oni is cracking!', 'Half its health is gone. Keep going!', 'raid-boss');
    end if;
    if pct >= 0.9 and not ('boss90' = any(e.milestones)) then
      update public.raid_events set milestones = milestones || array['boss90'] where id = p_event;
      perform public.raid_push_all('It''s almost down!', 'Only 10% left. Every attack counts now.', 'raid-boss');
    end if;
    if e.boss_dmg >= e.boss_max then
      update public.raid_events set fell_at = now() where id = p_event;
      perform public.raid_push_all('The Titan fell!', 'You did it! Open Sproutling to claim your Titan Egg.', 'raid-fell');
    end if;
  end if;
  insert into public.raid_hits (event_id, user_id, dmg, kind) values (p_event, p_user, d, p_kind);
  update public.raid_players set dmg = dmg + d, best_hit = greatest(best_hit, d) where event_id = p_event and user_id = p_user;
  return d;
end $$;
revoke all on function public.raid_apply(text, uuid, integer, text) from public, anon, authenticated;

create or replace function public.raid_join(p_event text) returns void
language sql security definer set search_path = 'public' as $$
  insert into public.raid_players (event_id, user_id) values (p_event, auth.uid())
  on conflict (event_id, user_id) do update set seen_at = now();
$$;

-- The phone reports today's step count (Eastern day). New steps since the last report become damage.
create or replace function public.raid_report_steps(p_event text, p_day date, p_day_steps integer)
returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare
  me uuid := auth.uid(); e public.raid_events; p public.raid_players;
  delta integer := 0; dmg integer := 0; today date := public.raid_today();
begin
  if me is null then return null; end if;
  select * into e from public.raid_events where id = p_event;
  if e.id is null or now() < e.starts_at or now() > e.ends_at then return jsonb_build_object('delta', 0, 'dmg', 0); end if;
  if abs(p_day - today) > 1 then return jsonb_build_object('delta', 0, 'dmg', 0); end if;
  perform public.raid_join(p_event);
  select * into p from public.raid_players where event_id = p_event and user_id = me for update;
  -- On the event's first day only steps after it started count, so the first report sets a starting point.
  if p.day is distinct from p_day then
    delta := case when p.day is null and p_day = (e.starts_at at time zone 'America/Toronto')::date then 0 else least(greatest(p_day_steps, 0), 60000) end;
    update public.raid_players set day = p_day, day_steps = least(greatest(p_day_steps, 0), 60000), day_attacks = 0 where event_id = p_event and user_id = me;
  else
    delta := least(greatest(p_day_steps, 0), 60000) - p.day_steps;
    if delta > 0 then update public.raid_players set day_steps = day_steps + delta where event_id = p_event and user_id = me; end if;
  end if;
  if delta > 0 then
    update public.raid_players set steps_total = steps_total + delta where event_id = p_event and user_id = me;
    insert into public.raid_days (event_id, day, steps) values (p_event, p_day, delta)
      on conflict (event_id, day) do update set steps = public.raid_days.steps + delta;
    dmg := public.raid_apply(p_event, me, delta / e.steps_per_dmg, 'steps');
  end if;
  return jsonb_build_object('delta', greatest(delta, 0), 'dmg', dmg);
end $$;

-- One raid turn's damage. Needs an attack: 1 free a day, +1 every 2,000 steps, up to 8 a day.
create or replace function public.raid_attack(p_event text, p_dmg integer)
returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare
  me uuid := auth.uid(); p public.raid_players; earned integer; d integer;
begin
  if me is null then return jsonb_build_object('ok', false, 'why', 'signin'); end if;
  perform public.raid_join(p_event);
  select * into p from public.raid_players where event_id = p_event and user_id = me for update;
  if p.day is distinct from public.raid_today() and p.day is distinct from public.raid_today() - 1 then
    update public.raid_players set day = public.raid_today(), day_steps = 0, day_attacks = 0 where event_id = p_event and user_id = me
      returning * into p;
  end if;
  earned := least(8, 1 + p.day_steps / 2000);
  if p.day_attacks >= earned then return jsonb_build_object('ok', false, 'why', 'none'); end if;
  update public.raid_players set day_attacks = day_attacks + 1, attacks_used = attacks_used + 1 where event_id = p_event and user_id = me;
  d := public.raid_apply(p_event, me, least(greatest(p_dmg, 0), 1500), 'attack');
  return jsonb_build_object('ok', true, 'dmg', d);
end $$;

-- Everything the raid screen shows. p_since: when this phone last looked (for "while you were away").
create or replace function public.raid_status(p_event text, p_since timestamptz default null)
returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare
  me uuid := auth.uid(); e public.raid_events; p public.raid_players; today date := public.raid_today();
  top jsonb; feed jsonb; away integer; away_n integer; players integer; today_steps integer;
begin
  select * into e from public.raid_events where id = p_event;
  if e.id is null then return null; end if;
  if me is not null then
    update public.raid_players set seen_at = now() where event_id = p_event and user_id = me;
    select * into p from public.raid_players where event_id = p_event and user_id = me;
  end if;
  select coalesce(jsonb_agg(x order by (x->>'dmg')::int desc), '[]') into top from (
    select jsonb_build_object('name', coalesce(pr.username, 'Trainer'), 'dmg', rp.dmg, 'me', rp.user_id = me) x
      from public.raid_players rp left join public.profiles pr on pr.id = rp.user_id
     where rp.event_id = p_event and rp.dmg > 0 order by rp.dmg desc limit 5) t;
  select coalesce(jsonb_agg(x order by (x->>'at') desc), '[]') into feed from (
    select jsonb_build_object('name', coalesce(pr.username, 'Trainer'), 'dmg', h.dmg, 'kind', h.kind, 'at', h.at, 'me', h.user_id = me) x
      from public.raid_hits h left join public.profiles pr on pr.id = h.user_id
     where h.event_id = p_event order by h.at desc limit 12) t;
  select coalesce(sum(dmg), 0), count(distinct user_id) into away, away_n from public.raid_hits
   where event_id = p_event and p_since is not null and at > p_since and user_id is distinct from me;
  select count(*) into players from public.raid_players where event_id = p_event;
  select coalesce(steps, 0) into today_steps from public.raid_days where event_id = p_event and day = today;
  return jsonb_build_object(
    'id', e.id, 'title', e.title, 'teaserAt', e.teaser_at, 'startsAt', e.starts_at, 'endsAt', e.ends_at,
    'iceMax', e.ice_max, 'iceDmg', e.ice_dmg, 'bossMax', e.boss_max, 'bossDmg', e.boss_dmg,
    'brokeAt', e.broke_at, 'fellAt', e.fell_at, 'stepsPerDmg', e.steps_per_dmg,
    'dailyGoal', e.daily_goal, 'todaySteps', coalesce(today_steps, 0), 'weak', public.raid_boost(e) > 1,
    'players', players, 'top', top, 'feed', feed, 'away', away, 'awayN', away_n, 'now', now(),
    'me', case when p.user_id is null then null else jsonb_build_object(
      'steps', p.steps_total, 'dmg', p.dmg, 'attacksUsed', p.attacks_used, 'bestHit', p.best_hit,
      'dayAttacks', case when p.day = today then p.day_attacks else 0 end,
      'daySteps', case when p.day = today then p.day_steps else 0 end,
      'struckAt', p.struck_at, 'eggTier', p.egg_tier) end);
end $$;

-- Claims the Titan Egg once the Titan has fallen (or the event ended). The tier depends on how much you helped.
create or replace function public.raid_claim_egg(p_event text)
returns text language plpgsql security definer set search_path = 'public' as $$
declare me uuid := auth.uid(); e public.raid_events; p public.raid_players; tier text;
begin
  select * into e from public.raid_events where id = p_event;
  if e.fell_at is null and now() < e.ends_at then return null; end if;
  select * into p from public.raid_players where event_id = p_event and user_id = me for update;
  if p.user_id is null then return null; end if;
  if p.egg_tier is not null then return p.egg_tier; end if;
  tier := case when p.steps_total >= 50000 and p.attacks_used >= 15 then 'gold'
               when p.steps_total >= 25000 and p.attacks_used >= 5 then 'silver'
               when p.steps_total >= 10000 then 'bronze' else null end;
  if tier is null then return 'none'; end if;
  update public.raid_players set egg_tier = tier where event_id = p_event and user_id = me;
  return tier;
end $$;

grant execute on function public.raid_join(text), public.raid_report_steps(text, date, integer), public.raid_attack(text, integer),
  public.raid_status(text, timestamptz), public.raid_claim_egg(text) to authenticated;
revoke execute on function public.raid_join(text), public.raid_report_steps(text, date, integer), public.raid_attack(text, integer),
  public.raid_status(text, timestamptz), public.raid_claim_egg(text) from anon, public;

-- Scheduled jobs ---------------------------------------------------------------------------------

-- Overnight: if everyone together missed yesterday's step goal, the Titan (or its ice) heals 5%.
create or replace function public.raid_nightly(p_event text) returns void
language plpgsql security definer set search_path = 'public' as $$
declare e public.raid_events; y date := public.raid_today() - 1; s integer;
begin
  select * into e from public.raid_events where id = p_event;
  if e.id is null or e.fell_at is not null or now() < e.starts_at + interval '12 hours' or now() > e.ends_at then return; end if;
  if e.last_heal_day = y then return; end if;
  select coalesce(steps, 0) into s from public.raid_days where event_id = p_event and day = y;
  update public.raid_events set last_heal_day = y where id = p_event;
  if coalesce(s, 0) >= e.daily_goal then return; end if;
  if e.broke_at is null then
    update public.raid_events set ice_dmg = greatest(0, ice_dmg - e.ice_max / 20) where id = p_event;
  else
    update public.raid_events set boss_dmg = greatest(0, boss_dmg - e.boss_max / 20) where id = p_event;
  end if;
end $$;

-- Every few hours during the fight, the Titan strikes a few random players' teams.
create or replace function public.raid_strike(p_event text) returns void
language plpgsql security definer set search_path = 'public' as $$
declare e public.raid_events; u uuid;
begin
  select * into e from public.raid_events where id = p_event;
  if e.broke_at is null or e.fell_at is not null or now() > e.ends_at then return; end if;
  for u in select user_id from public.raid_players where event_id = p_event and seen_at > now() - interval '2 days'
           order by random() limit 3 loop
    update public.raid_players set struck_at = now() where event_id = p_event and user_id = u;
    perform public.push_to_user(u, 'The Glacier Oni struck your team!', 'Your sprites are hurt. Walk to heal them, then strike back.', 'home', 'raid-strike');
  end loop;
end $$;

-- Evening nudge for players who have attacks waiting.
create or replace function public.raid_nudge(p_event text) returns void
language plpgsql security definer set search_path = 'public' as $$
declare e public.raid_events; r record; today date := public.raid_today();
begin
  select * into e from public.raid_events where id = p_event;
  if e.broke_at is null or e.fell_at is not null or now() > e.ends_at then return; end if;
  for r in select user_id, least(8, 1 + day_steps / 2000) - day_attacks as n from public.raid_players
            where event_id = p_event and day = today and least(8, 1 + day_steps / 2000) - day_attacks > 0 loop
    perform public.push_to_user(r.user_id, 'You have ' || r.n || case when r.n = 1 then ' attack' else ' attacks' end || ' ready',
                                'The others are attacking without you!', 'home', 'raid-nudge');
  end loop;
end $$;

-- Teasers and the start, each sent once on its own date.
create or replace function public.raid_announce(p_event text, p_which text) returns void
language plpgsql security definer set search_path = 'public' as $$
declare e public.raid_events; key text := 'announce-' || p_which;
begin
  select * into e from public.raid_events where id = p_event;
  if e.id is null or key = any(e.milestones) then return; end if;
  if p_which = 'tease1' and now()::date between (e.teaser_at at time zone 'America/Toronto')::date and e.starts_at::date then
    perform public.raid_push_all('Brr... did it just get colder?', 'Your sprites are shivering. Something is coming.', 'raid-tease');
  elsif p_which = 'tease2' and now() < e.starts_at then
    perform public.raid_push_all('The ground is freezing over', 'It''s close. You can feel it coming.', 'raid-tease');
  elsif p_which = 'start' and now() >= e.starts_at and now() < e.ends_at then
    perform public.raid_push_all('Something huge is frozen in the ice', 'Every trainer, together: walk to break it free.', 'raid-start');
  else
    return;
  end if;
  update public.raid_events set milestones = milestones || key where id = p_event;
end $$;

revoke all on function public.raid_nightly(text), public.raid_strike(text), public.raid_nudge(text), public.raid_announce(text, text) from public, anon, authenticated;

select cron.schedule('raid-frost26-tease1', '0 23 14 12 *', $$select public.raid_announce('frost26', 'tease1')$$);
select cron.schedule('raid-frost26-tease2', '0 23 15 12 *', $$select public.raid_announce('frost26', 'tease2')$$);
select cron.schedule('raid-frost26-start', '1 13 16 12 *', $$select public.raid_announce('frost26', 'start')$$);
select cron.schedule('raid-frost26-nightly', '0 10 * 12 *', $$select public.raid_nightly('frost26')$$);
select cron.schedule('raid-frost26-strike', '15 */4 * 12 *', $$select public.raid_strike('frost26')$$);
select cron.schedule('raid-frost26-nudge', '30 23 * 12 *', $$select public.raid_nudge('frost26')$$);
