-- The Big Freeze: keep the boss a mystery. Event title and the "it fell" push no longer say "Titan".
-- (Applied live; 0042 was also updated so a fresh setup matches.)
update public.raid_events set title = 'The Big Freeze' where id = 'frost26';
