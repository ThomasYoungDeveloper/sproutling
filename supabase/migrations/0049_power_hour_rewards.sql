-- Power hour rewards: 2X XP for the rest of the hour for everyone walking once 3 (or the whole guild) walk
-- in the same hour, and a Power Hour chest for each walker when the WHOLE guild walks together.
create table if not exists public.power_full_hours (team_id uuid not null, hour timestamptz not null, primary key (team_id, hour));
create table if not exists public.power_chest_claims (team_id uuid not null, hour timestamptz not null, user_id uuid not null, primary key (team_id, hour, user_id));
alter table public.power_full_hours enable row level security;
alter table public.power_chest_claims enable row level security;

do $m$ declare d text; begin
  d := pg_get_functiondef('public.report_team_day'::regproc);
  d := replace(d, $a$        insert into public.chat_messages (room, sender, kind, body) values ('team:' || tid, null, 'system',
          case when walkers = n and n >= 3 then 'Power hour! All ' || walkers || ' of you are walking right now. Keep it going!'
               else 'Power hour! ' || walkers || ' of you are walking right now. Keep it going!' end);
      end if;$a$, $b$        insert into public.chat_messages (room, sender, kind, body) values ('team:' || tid, null, 'system',
          case when walkers = n and n >= 3 then 'Power hour! All ' || walkers || ' of you are walking. 2X XP for the rest of the hour, and a Power Hour chest for everyone!'
               else 'Power hour! ' || walkers || ' of you are walking. 2X XP for the rest of the hour!' end);
      end if;
      if n >= 3 and walkers = n then
        insert into public.power_full_hours (team_id, hour) values (tid, hr) on conflict do nothing;
      end if;$b$);
  if position('power_full_hours' in d) = 0 then raise exception 'pattern not found'; end if;
  execute d;
end $m$;

-- Your power hour right now (2X XP until the end of the hour) and any Power Hour chests waiting for you.
create or replace function public.power_status() returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); tid uuid := public.my_team(); hr timestamptz := date_trunc('hour', now()); n integer; walkers integer; mine boolean; chests jsonb;
begin
  if me is null or tid is null then return jsonb_build_object('until', null, 'chests', '[]'::jsonb); end if;
  select count(*) into n from public.team_members where team_id = tid;
  select count(*), bool_or(user_id = me) into walkers, mine from public.team_power_pings where team_id = tid and hour = hr;
  select coalesce(jsonb_agg(f.hour order by f.hour), '[]'::jsonb) into chests
    from public.power_full_hours f
    join public.team_power_pings p on p.team_id = f.team_id and p.hour = f.hour and p.user_id = me
    where f.team_id = tid and f.hour > now() - interval '3 days'
      and not exists (select 1 from public.power_chest_claims c where c.team_id = f.team_id and c.hour = f.hour and c.user_id = me);
  return jsonb_build_object(
    'until', case when n >= 2 and coalesce(mine, false) and walkers >= least(3, n) then hr + interval '1 hour' else null end,
    'walkers', walkers,
    'chests', chests);
end $$;

create or replace function public.claim_power_chest(p_hour timestamptz) returns text
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); tid uuid := public.my_team();
begin
  if me is null or tid is null then return 'no_team'; end if;
  if not exists (select 1 from public.power_full_hours where team_id = tid and hour = p_hour) then return 'none'; end if;
  if not exists (select 1 from public.team_power_pings where team_id = tid and hour = p_hour and user_id = me) then return 'none'; end if;
  insert into public.power_chest_claims (team_id, hour, user_id) values (tid, p_hour, me) on conflict do nothing;
  if not found then return 'already'; end if;
  return 'silver';
end $$;
revoke all on function public.power_status() from public, anon;
revoke all on function public.claim_power_chest(timestamptz) from public, anon;
grant execute on function public.power_status() to authenticated;
grant execute on function public.claim_power_chest(timestamptz) to authenticated;
