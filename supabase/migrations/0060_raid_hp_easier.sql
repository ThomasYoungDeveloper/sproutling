-- Guild boss was ~2x too hard (5-member guild walked 95k-130k a week vs 200k needed). Now 2,000 per member, at least 6,000.
create or replace function public.raid_hp(members integer)
returns integer language sql immutable set search_path = ''
as $$ select greatest(6000, members * 2000) $$;
revoke execute on function public.raid_hp(integer) from public, anon, authenticated;
