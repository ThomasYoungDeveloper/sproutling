-- Power hour, tiered by ACTIVE members (walked in the last 7 days):
--   3 walking (or all, if fewer active): 2X step XP for the hour
--   5 walking (or all active):            + 100 coins each
--   every active member walking (3+):      + a Silver Power Hour chest each
-- Rewards are paid after the hour from server-tracked steps, so they also work for hours walked before the app update.
alter table public.team_power_pings add column if not exists steps_first integer, add column if not exists steps_last integer;

create or replace function public.guild_active_count(p_team uuid) returns integer
language sql stable security definer set search_path to '' as $$
  select greatest(1, count(distinct m.user_id))::integer from public.team_members m
  where m.team_id = p_team and exists (select 1 from public.team_day_stats s where s.team_id = p_team and s.user_id = m.user_id and s.day >= current_date - 7 and s.steps > 0);
$$;

do $m$ declare d text; a text; b text; begin
  d := pg_get_functiondef('public.report_team_day'::regproc);
  a := substring(d from '  -- Power hour: 300\+ new steps.*?\n  end if;\n  return ''ok'';');
  if a is null then raise exception 'pattern not found'; end if;
  b := $b$  -- Power hour: 300+ new steps since the last report counts as walking this hour. Track your steps within the hour.
  if p_day = current_date then
    update public.team_power_pings set steps_last = greatest(coalesce(steps_last, 0), p_steps) where team_id = tid and user_id = me and hour = hr;
  end if;
  if p_day = current_date and prev is not null and p_steps - prev >= 300 then
    insert into public.team_power_pings (team_id, user_id, hour, steps_first, steps_last) values (tid, me, hr, prev, p_steps) on conflict do nothing;
    if found then
      select count(*) into walkers from public.team_power_pings where team_id = tid and hour = hr;
      n := public.guild_active_count(tid);
      if n >= 2 and walkers >= least(3, n) and (walkers <= 6 or walkers = 10 or walkers = n) then
        insert into public.chat_messages (room, sender, kind, body) values ('team:' || tid, null, 'system',
          case when walkers >= n and n >= 3 then 'Power hour! All ' || walkers || ' of you are walking. 2X XP, bonus coins and a Power Hour chest for everyone!'
               when walkers >= least(5, n) then 'Power hour! ' || walkers || ' of you are walking. 2X XP and bonus coins for everyone walking!'
               else 'Power hour! ' || walkers || ' of you are walking. 2X XP for everyone walking this hour!' end);
      end if;
    end if;
  end if;
  return 'ok';$b$;
  d := replace(d, a, b);
  execute d;
end $m$;

-- Live status for the garden pill: the tier your guild has reached this hour (if you're walking).
create or replace function public.power_status() returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); tid uuid := public.my_team(); hr timestamptz := date_trunc('hour', now()); n integer; walkers integer; mine boolean;
begin
  if me is null or tid is null then return jsonb_build_object('until', null); end if;
  n := public.guild_active_count(tid);
  select count(*), coalesce(bool_or(user_id = me), false) into walkers, mine from public.team_power_pings where team_id = tid and hour = hr;
  return jsonb_build_object(
    'until', case when n >= 2 and mine and walkers >= least(3, n) then hr + interval '1 hour' else null end,
    'walkers', walkers,
    'tier', case when n >= 3 and walkers >= n then 3 when n >= 2 and walkers >= least(5, n) then 2 when n >= 2 and walkers >= least(3, n) then 1 else 0 end);
end $$;

-- Finished power hours you walked in and haven't been paid for (last 7 days). Tier is judged against active members.
create or replace function public.power_rewards() returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); tid uuid := public.my_team(); n integer;
begin
  if me is null or tid is null then return '[]'::jsonb; end if;
  n := public.guild_active_count(tid);
  return coalesce((
    select jsonb_agg(jsonb_build_object('hour', x.hour, 'tier', x.tier, 'steps', x.steps) order by x.hour)
    from (
      select p.hour,
        case when n >= 3 and w.c >= n then 3 when n >= 2 and w.c >= least(5, n) then 2 when n >= 2 and w.c >= least(3, n) then 1 else 0 end as tier,
        -- Hours from before steps were tracked count as 2,000 steps.
        case when p.steps_first is null then 2000 else greatest(0, coalesce(p.steps_last, p.steps_first) - p.steps_first) end as steps
      from public.team_power_pings p
      join lateral (select count(*) c from public.team_power_pings q where q.team_id = p.team_id and q.hour = p.hour) w on true
      where p.team_id = tid and p.user_id = me and p.hour < date_trunc('hour', now()) and p.hour > now() - interval '7 days'
        and not exists (select 1 from public.power_chest_claims c where c.team_id = tid and c.hour = p.hour and c.user_id = me)
    ) x where x.tier > 0), '[]'::jsonb);
end $$;

create or replace function public.claim_power_reward(p_hour timestamptz) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); tid uuid := public.my_team(); r jsonb;
begin
  if me is null or tid is null then return null; end if;
  select e into r from jsonb_array_elements(public.power_rewards()) e where (e->>'hour')::timestamptz = p_hour;
  if r is null then return jsonb_build_object('error', 'none'); end if;
  insert into public.power_chest_claims (team_id, hour, user_id) values (tid, p_hour, me) on conflict do nothing;
  if not found then return jsonb_build_object('error', 'already'); end if;
  return r;
end $$;
drop function if exists public.claim_power_chest(timestamptz);
revoke all on function public.power_rewards() from public, anon;
revoke all on function public.claim_power_reward(timestamptz) from public, anon;
revoke all on function public.guild_active_count(uuid) from public, anon;
grant execute on function public.power_status() to authenticated;
grant execute on function public.power_rewards() to authenticated;
grant execute on function public.claim_power_reward(timestamptz) to authenticated;
