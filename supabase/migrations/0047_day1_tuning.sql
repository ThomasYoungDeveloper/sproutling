-- Big Freeze day-1 tuning: faster ice and boss, lower team goal and egg tiers,
-- a freed sprite every 1,500 steps, and credit for steps lost to the day-1 baseline.
update public.raid_events set ice_max = 2200, boss_max = 9000, daily_goal = 10000 where id = 'frost26';

do $m$ declare d text; begin
  d := pg_get_functiondef('public.raid_claim_egg'::regproc);
  d := replace(d, 'p.steps_total >= 50000 and p.attacks_used >= 15', 'p.steps_total >= 25000 and p.attacks_used >= 10');
  d := replace(d, 'p.steps_total >= 25000 and p.attacks_used >= 5', 'p.steps_total >= 12000 and p.attacks_used >= 5');
  d := replace(d, 'p.steps_total >= 10000 then', 'p.steps_total >= 5000 then');
  execute d;
  d := pg_get_functiondef('public.raid_report_steps'::regproc);
  d := replace(d, '/ 2500.0', '/ 1500.0');
  execute d;
end $m$;

do $m$ declare r record; e public.raid_events; begin
  select * into e from public.raid_events where id = 'frost26';
  for r in select user_id, day_steps - steps_total as lost from public.raid_players
           where event_id = 'frost26' and day = '2026-12-16' and day_steps > steps_total loop
    update public.raid_players set steps_total = steps_total + r.lost where event_id = 'frost26' and user_id = r.user_id;
    update public.raid_days set steps = steps + r.lost where event_id = 'frost26' and day = '2026-12-16';
    perform public.raid_apply('frost26', r.user_id, r.lost / e.steps_per_dmg, 'steps');
  end loop;
end $m$;
