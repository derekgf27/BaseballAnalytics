-- Ready the database for games imported from the league's public play-by-play.
--
--   1. Official MLB ids on games and players: re-running the importer skips games it already
--      saved, and a player traded between teams stays one player.
--   2. games.data_source: 'live' (recorded in the app) or 'imported' (league play-by-play).
--   3. Exact spray coordinates on plate appearances, next to the pulled / middle / opposite bucket.
--   4. (No change) contact_quality already exists; the importer fills it from MLB hardness.
--   5. league_constants: the league's own averages per club and season, for OPS+, wOBA and FIP.
--
-- Every existing row keeps its values: games become 'live', the new columns are empty, and a
-- club without a league_constants row keeps the app's current default numbers.
--
-- Run in the SQL editor of BOTH Supabase projects (real and demo) before deploying the code.
-- Safe to run twice.

-- 1. Official ids ------------------------------------------------------------------------------

alter table public.games add column if not exists mlb_game_pk bigint;
alter table public.players add column if not exists mlb_person_id bigint;

create unique index if not exists games_club_mlb_game_pk_idx
  on public.games (club, mlb_game_pk) where mlb_game_pk is not null;
create unique index if not exists players_club_mlb_person_id_idx
  on public.players (club, mlb_person_id) where mlb_person_id is not null;

comment on column public.games.mlb_game_pk is 'MLB Stats API gamePk for imported games; null for games recorded in the app.';
comment on column public.players.mlb_person_id is 'MLB Stats API person id, when known (set by the importer).';

-- 2. Where a game's data came from -------------------------------------------------------------

alter table public.games add column if not exists data_source text not null default 'live';

do $source$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'games_data_source_check' and conrelid = 'public.games'::regclass
  ) then
    alter table public.games
      add constraint games_data_source_check check (data_source in ('live', 'imported'));
  end if;
end
$source$;

comment on column public.games.data_source is 'live = recorded in the app; imported = from the league''s public play-by-play.';

-- 3. Exact spray coordinates -------------------------------------------------------------------

alter table public.plate_appearances add column if not exists hit_coord_x numeric(6, 2);
alter table public.plate_appearances add column if not exists hit_coord_y numeric(6, 2);

comment on column public.plate_appearances.hit_coord_x is 'Where the ball was fielded or landed, MLB chart coordinates (0-250, home plate near x=125, y=200).';
comment on column public.plate_appearances.hit_coord_y is 'See hit_coord_x. y grows toward home plate.';

-- 5. League constants per club and season ------------------------------------------------------

create table if not exists public.league_constants (
  club text not null check (club in ('mets', 'leones')),
  -- Year the season starts (the 2026-27 winter league season is 2026).
  season int not null check (season between 1900 and 2100),
  league_ops numeric(5, 3) not null,
  league_woba numeric(5, 3),
  woba_scale numeric(5, 3),
  w_bb numeric(4, 3) not null,
  w_hbp numeric(4, 3) not null,
  w_1b numeric(4, 3) not null,
  w_2b numeric(4, 3) not null,
  w_3b numeric(4, 3) not null,
  w_hr numeric(4, 3) not null,
  fip_constant numeric(4, 2) not null,
  league_era numeric(5, 2),
  runs_per_pa numeric(5, 4),
  -- What the numbers were computed from, e.g. 'MLB Stats API LBPRC team totals, 110 games'.
  source text,
  updated_at timestamptz not null default now(),
  primary key (club, season)
);

comment on table public.league_constants is 'League run environment per club and season. No row = the app''s default (MLB-like) numbers.';

alter table public.league_constants enable row level security;

-- Real project: same role rules as the other stats tables. The demo project has no roles
-- (it never ran 20260611_rls_role_based_security.sql), so there the table is read-only to all.
do $policies$
begin
  drop policy if exists "ba_staff_select" on public.league_constants;
  drop policy if exists "ba_stats_write_insert" on public.league_constants;
  drop policy if exists "ba_stats_write_update" on public.league_constants;
  drop policy if exists "ba_stats_write_delete" on public.league_constants;
  drop policy if exists "Allow read for demo" on public.league_constants;

  if to_regprocedure('public.ba_is_staff()') is not null
     and to_regprocedure('public.ba_can_write_stats()') is not null then
    create policy "ba_staff_select"
      on public.league_constants for select to authenticated
      using (public.ba_is_staff());
    create policy "ba_stats_write_insert"
      on public.league_constants for insert to authenticated
      with check (public.ba_can_write_stats());
    create policy "ba_stats_write_update"
      on public.league_constants for update to authenticated
      using (public.ba_can_write_stats())
      with check (public.ba_can_write_stats());
    create policy "ba_stats_write_delete"
      on public.league_constants for delete to authenticated
      using (public.ba_can_write_stats());
  else
    create policy "Allow read for demo"
      on public.league_constants for select
      using (true);
  end if;
end
$policies$;
