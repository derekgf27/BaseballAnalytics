-- Plate appearance details for games imported from the league's public play-by-play.
--
-- 1. Unknown final count. The feed has no real pitch-by-pitch data (every walk is logged as four
--    balls, nearly every strikeout as three strikes, every ball in play as one pitch), so imported
--    PAs store no count instead of a made-up one. Count splits already skip PAs with no count.
--
-- 2. outs_on_play: outs made during the PA, runners included (a caught stealing during the at-bat,
--    a runner thrown out on a single, the second out of a double play, a dropped third strike that
--    makes no out). Null = count outs from the result, as before, so PAs recorded in the app keep
--    their innings pitched exactly. An inning-ending out on the bases before the next batter
--    finished is added to the PA before it.
--
-- Run in the SQL editor of BOTH Supabase projects before deploying the code. Safe to run twice.

alter table public.plate_appearances alter column count_balls drop not null;
alter table public.plate_appearances alter column count_strikes drop not null;

alter table public.plate_appearances add column if not exists outs_on_play smallint;

do $outs$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'plate_appearances_outs_on_play_check' and conrelid = 'public.plate_appearances'::regclass
  ) then
    alter table public.plate_appearances
      add constraint plate_appearances_outs_on_play_check check (outs_on_play is null or outs_on_play between 0 and 4);
  end if;
end
$outs$;

comment on column public.plate_appearances.outs_on_play is 'Outs made during this PA, runners included; null = count from the result.';
