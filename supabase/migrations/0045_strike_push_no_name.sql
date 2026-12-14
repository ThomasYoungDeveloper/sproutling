-- Keep the boss nameless in the "it struck your team" push.
do $$ declare d text; begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'raid_strike';
  d := replace(d, '''The Glacier Oni struck your team!''', '''It struck your team!''');
  execute d;
end $$;
