-- Steps only: from the week of Dec 7, 2026, guild quests no longer pick water or sleep quests.
-- Earlier weeks keep their old picks so progress already made stays the same.
create or replace function public.guild_week_quests(p_team uuid, p_week date)
returns text[]
language sql
immutable
set search_path to ''
as $function$
  with h as (select abs(hashtext(p_team::text || p_week::text)) v),
  t as (select array['moon', 'fullhouse', 'hatch', 'water', 'sleep', 'explore'] a),
  t2 as (select array['moon', 'fullhouse', 'hatch', 'explore'] a),
  w as (select array['power', 'early', 'relay', 'rally'] a)
  select case when p_week < date '2026-12-07' then array[
    (select a[1 + (v % 6)] from t, h),
    (select a[1 + ((v % 6) + 1 + ((v / 6) % 5)) % 6] from t, h),
    (select a[1 + ((v / 31) % 4)] from w, h)]
  else array[
    (select a[1 + (v % 4)] from t2, h),
    (select a[1 + ((v % 4) + 1 + ((v / 4) % 3)) % 4] from t2, h),
    (select a[1 + ((v / 31) % 4)] from w, h)]
  end
$function$;
