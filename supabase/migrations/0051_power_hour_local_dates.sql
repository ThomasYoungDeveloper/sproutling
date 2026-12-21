-- Power hour: the phone sends its local date while the server's current_date is UTC, so evening walks in the
-- Americas never counted. Accept the player's "today" in any time zone (and only their latest day).
do $m$ declare d text; begin
  d := pg_get_functiondef('public.report_team_day'::regproc);
  d := replace(d, '  if p_day = current_date then
    update public.team_power_pings', '  if p_day between current_date - 1 and current_date + 1 then
    update public.team_power_pings');
  d := replace(d, '  if p_day = current_date and prev is not null and p_steps - prev >= 300 then', '  if p_day between current_date - 1 and current_date + 1 and p_day >= (select max(day) from public.team_day_stats where team_id = tid and user_id = me) and prev is not null and p_steps - prev >= 300 then');
  if position('p_day = current_date' in d) > 0 then raise exception 'still has p_day = current_date'; end if;
  execute d;
end $m$;
