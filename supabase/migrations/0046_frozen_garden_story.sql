-- The Big Freeze, frozen-garden story: the storm froze everyone's garden. Your own steps free your
-- sprites (one every 2,500 event steps), everyone together breaks the frost, then the boss steps out.
do $$ declare d text; begin
  -- 1. A push when your steps free another of your sprites (only while the frost holds).
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'raid_report_steps';
  d := replace(d,
    $o$    update public.raid_players set steps_total = steps_total + delta where event_id = p_event and user_id = me;$o$,
    $n$    update public.raid_players set steps_total = steps_total + delta where event_id = p_event and user_id = me;
    if e.broke_at is null and floor((p.steps_total + delta) / 2500.0) > floor(p.steps_total / 2500.0) then
      perform public.push_to_user(me, 'A sprite broke free!', 'Your steps cracked the ice. Open Sproutling to see who.', 'home', 'raid-free');
    end if;$n$);
  if position('raid-free' in d) = 0 then raise exception 'raid_report_steps did not match'; end if;
  execute d;

  -- 2. The story in the shared pushes.
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'raid_apply';
  d := replace(d, $o$'A huge piece of ice just broke off!', 'Something inside is starting to move...'$o$, $n$'The frost is cracking!', 'Keep walking. Your sprites can almost move...'$n$);
  d := replace(d, $o$'The ice shattered!', 'Something huge broke free. Open Sproutling to see what it is.'$o$, $n$'The ice shattered!', 'Every garden broke free... but something is stepping out of the storm.'$n$);
  if position('The frost is cracking' in d) = 0 or position('stepping out of the storm' in d) = 0 then raise exception 'raid_apply did not match'; end if;
  execute d;

  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'raid_announce';
  d := replace(d, $o$'Something huge is frozen in the ice', 'Every trainer, together: walk to break it free.'$o$, $n$'The storm hit. Your garden froze!', 'Your sprites are trapped in the ice. Walk with them to break free.'$n$);
  if position('Your garden froze' in d) = 0 then raise exception 'raid_announce did not match'; end if;
  execute d;
end $$;
