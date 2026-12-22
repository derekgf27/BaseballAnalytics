-- Club scope: keep each club's data (New York Mets, Leones de Ponce) entirely separate.
--
-- Every row that already exists belongs to the Mets, so the new column defaults to 'mets' and
-- nothing about the current data changes. The app filters its lists by the club picked in the
-- sidebar and stamps new rows with that club.
--
-- Plate appearances, pitches, lineups and baserunning rows need no column: they hang off a game
-- or a player, which already carries the club.
--
-- Run this in the SQL editor of every Supabase project the app uses (the real one and the
-- portfolio demo) BEFORE deploying the code that reads it. Safe to run twice.

alter table public.players
  add column if not exists club text not null default 'mets';
alter table public.games
  add column if not exists club text not null default 'mets';
alter table public.tracked_opponents
  add column if not exists club text not null default 'mets';
alter table public.saved_lineups
  add column if not exists club text not null default 'mets';

-- Only known clubs (add a value here when a new club is added in src/lib/clubs.ts).
do $checks$
declare
  t text;
begin
  foreach t in array array['players', 'games', 'tracked_opponents', 'saved_lineups'] loop
    if not exists (
      select 1 from pg_constraint
      where conname = t || '_club_check' and conrelid = ('public.' || t)::regclass
    ) then
      execute format(
        'alter table public.%I add constraint %I check (club in (''mets'', ''leones''))',
        t, t || '_club_check'
      );
    end if;
  end loop;
end
$checks$;

create index if not exists players_club_idx on public.players (club);
create index if not exists games_club_date_idx on public.games (club, date desc);

-- The same opponent name (e.g. "Santurce") may be saved once per club.
drop index if exists public.tracked_opponents_name_normalized_idx;
create unique index if not exists tracked_opponents_club_name_normalized_idx
  on public.tracked_opponents (club, lower(trim(name)));

comment on column public.players.club is 'Club whose data this row belongs to (mets | leones). Opponent players carry the club that tracked them.';
comment on column public.games.club is 'Club whose season this game belongs to (mets | leones).';
comment on column public.tracked_opponents.club is 'Club that tracks this opponent (mets | leones).';
comment on column public.saved_lineups.club is 'Club this lineup template belongs to (mets | leones).';
