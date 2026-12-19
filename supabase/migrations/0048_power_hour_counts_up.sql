-- Power hour: cheer at 3 walkers, then again each time someone else joins (up to 6, then at 10 and when it's everyone).
do $m$ declare d text; begin
  d := pg_get_functiondef('public.report_team_day'::regproc);
  d := replace(d, $a$      if n >= 2 and walkers = least(3, n) then
        insert into public.chat_messages (room, sender, kind, body) values ('team:' || tid, null, 'system', 'Power hour! ' || walkers || ' of you are walking right now. Keep it going!');
      end if;$a$, $b$      -- Cheer at 3 walkers, then again each time someone else joins (up to 6, then at 10 and when it's everyone).
      if n >= 2 and (walkers between least(3, n) and 6 or walkers = 10 or walkers = n) then
        insert into public.chat_messages (room, sender, kind, body) values ('team:' || tid, null, 'system',
          case when walkers = n and n >= 3 then 'Power hour! All ' || walkers || ' of you are walking right now. Keep it going!'
               else 'Power hour! ' || walkers || ' of you are walking right now. Keep it going!' end);
      end if;$b$);
  if position('walkers between' in d) = 0 then raise exception 'pattern not found'; end if;
  execute d;
end $m$;
