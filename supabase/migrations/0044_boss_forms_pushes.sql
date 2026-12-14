-- The boss changes form at each quarter of its health. Hint at it in the pushes without naming it.
do $$ declare d text; begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'raid_apply';
  d := replace(d,
$old$    if pct >= 0.5 and not ('boss50' = any(e.milestones)) then
      update public.raid_events set milestones = milestones || array['boss50'] where id = p_event;
      perform public.raid_push_all('The Glacier Oni is cracking!', 'Half its health is gone. Keep going!', 'raid-boss');
    end if;$old$,
$new$    if pct >= 0.25 and not ('boss25' = any(e.milestones)) then
      update public.raid_events set milestones = milestones || array['boss25'] where id = p_event;
      perform public.raid_push_all('Did you hear that?', 'Thunder is rumbling somewhere nearby...', 'raid-boss');
    end if;
    if pct >= 0.5 and not ('boss50' = any(e.milestones)) then
      update public.raid_events set milestones = milestones || array['boss50'] where id = p_event;
      perform public.raid_push_all('Something smells awful', 'The air is turning green...', 'raid-boss');
    end if;
    if pct >= 0.75 and not ('boss75' = any(e.milestones)) then
      update public.raid_events set milestones = milestones || array['boss75'] where id = p_event;
      perform public.raid_push_all('It''s getting hot', 'Steam is rising from the snow.', 'raid-boss');
    end if;$new$);
  if position('boss75' in d) = 0 then raise exception 'raid_apply did not match'; end if;
  execute d;
end $$;
