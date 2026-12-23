-- Baseball Analytics — Event-first schema (fresh install)
-- Run in Supabase SQL editor. No aggregates stored; stats derived from events.
--
-- This file is the full current table shape (all column migrations folded in) with OPEN
-- "allow all" policies, suitable for local development and the read-only demo.
-- For a real deployment with sign-in, also run, in order:
--   supabase/migrations/20260608_profiles_roles.sql
--   supabase/migrations/20260609_profiles_username.sql
--   supabase/migrations/20260610_login_username_lookup.sql
--   supabase/migrations/20260611_rls_role_based_security.sql   (replaces the open policies below)
-- Existing databases: apply any migrations in supabase/migrations/ you have not run yet.

-- Players first (games and events reference this table)
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  jersey text,
  positions text[] default '{}',
  bats text check (bats is null or bats in ('L', 'R', 'S')),
  throws text check (throws is null or throws in ('L', 'R')),
  height_in int check (height_in is null or (height_in >= 48 and height_in <= 96)),
  weight_lb int check (weight_lb is null or (weight_lb >= 80 and weight_lb <= 350)),
  hometown text,
  birth_date date,
  opponent_team text,
  primary_position text,
  roster_status text not null default 'active'
    check (roster_status in ('active', 'injured', 'inactive', 'other')),
  staff_notes text,
  is_active boolean default true,
  club text not null default 'mets' check (club in ('mets', 'leones')),
  mlb_person_id bigint,
  created_at timestamptz default now()
);

-- Games
create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  home_team text not null,
  away_team text not null,
  our_side text not null check (our_side in ('home', 'away')),
  game_time time,
  final_score_home int,
  final_score_away int,
  starting_pitcher_home_id uuid references public.players(id) on delete set null,
  starting_pitcher_away_id uuid references public.players(id) on delete set null,
  save_pitcher_id uuid references public.players(id) on delete set null,
  winning_pitcher_id uuid references public.players(id) on delete set null,
  losing_pitcher_id uuid references public.players(id) on delete set null,
  our_sp_plan_notes text,
  pitch_tracker_group_id uuid,
  pitch_tracker_batter_id uuid references public.players(id) on delete set null,
  pitch_tracker_batter_slot smallint,
  pitch_tracker_outs smallint not null default 0,
  pitch_tracker_pitcher_id uuid references public.players(id) on delete set null,
  pitch_tracker_mound_pitcher_id uuid references public.players(id) on delete set null,
  pitch_tracker_balls smallint not null default 0,
  pitch_tracker_strikes smallint not null default 0,
  club text not null default 'mets' check (club in ('mets', 'leones')),
  mlb_game_pk bigint,
  data_source text not null default 'live' check (data_source in ('live', 'imported')),
  created_at timestamptz default now()
);

-- Plate appearance events (core)
create table if not exists public.plate_appearances (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  batter_id uuid not null references public.players(id),
  inning int not null check (inning >= 1),
  outs int not null check (outs >= 0 and outs <= 2),
  base_state text not null check (char_length(base_state) = 3 and base_state ~ '^[01]{3}$'),
  score_diff int not null,
  -- Null = count unknown (imported games: the league feed has no real pitch data).
  count_balls int check (count_balls >= 0 and count_balls <= 3),
  count_strikes int check (count_strikes >= 0 and count_strikes <= 2),
  result text not null check (result in (
    'single', 'double', 'triple', 'hr', 'out', 'foul_out', 'bb', 'ibb', 'hbp', 'so', 'so_looking', 'sac', 'sac_fly', 'sac_bunt', 'other', 'gidp', 'fielders_choice', 'reached_on_error'
  )),
  contact_quality text check (contact_quality is null or contact_quality in ('soft', 'medium', 'hard')),
  chase boolean,
  pitches_seen int check (pitches_seen is null or pitches_seen >= 0),
  strikes_thrown int check (strikes_thrown is null or strikes_thrown >= 0),
  first_pitch_strike boolean,
  rbi int default 0,
  runs_scored_player_ids uuid[] default '{}',
  unearned_runs_scored_player_ids uuid[] default '{}',
  runs_scored_charged_pitcher_by_scorer jsonb not null default '{}'::jsonb,
  stolen_bases int default 0 check (stolen_bases is null or (stolen_bases >= 0 and stolen_bases <= 10)),
  hit_direction text check (hit_direction is null or hit_direction in ('pulled', 'up_the_middle', 'opposite_field')),
  batted_ball_type text check (
    batted_ball_type is null
    or batted_ball_type in ('ground_ball', 'line_drive', 'fly_ball', 'infield_fly')
  ),
  pitcher_hand text check (pitcher_hand is null or pitcher_hand in ('L', 'R')),
  pitcher_id uuid references public.players(id) on delete set null,
  error_fielder_id uuid references public.players(id) on delete set null,
  error_fielder_ids uuid[] default '{}',
  inning_half text check (inning_half is null or inning_half in ('top', 'bottom')),
  hit_coord_x numeric(6, 2),
  hit_coord_y numeric(6, 2),
  -- Outs made during the PA, runners included; null = count from the result.
  outs_on_play smallint check (outs_on_play is null or outs_on_play between 0 and 4),
  notes text,
  created_at timestamptz default now()
);

create index if not exists idx_pa_game on public.plate_appearances(game_id);
create index if not exists idx_pa_batter on public.plate_appearances(batter_id);
create index if not exists idx_pa_game_batter on public.plate_appearances(game_id, batter_id);
create index if not exists idx_pa_pitcher on public.plate_appearances(pitcher_id);
create index if not exists idx_pa_error_fielder on public.plate_appearances(error_fielder_id);
create index if not exists idx_pa_error_fielder_ids on public.plate_appearances using gin (error_fielder_ids);

-- Pitch-by-pitch log (count before each pitch + outcome); optional per PA.
create table if not exists public.pitch_events (
  id uuid primary key default gen_random_uuid(),
  pa_id uuid not null references public.plate_appearances(id) on delete cascade,
  pitch_index int not null check (pitch_index >= 1),
  balls_before int not null check (balls_before >= 0 and balls_before <= 3),
  strikes_before int not null check (strikes_before >= 0 and strikes_before <= 2),
  outcome text not null check (outcome in (
    'ball', 'called_strike', 'swinging_strike', 'foul', 'in_play', 'hbp'
  )),
  pitch_type text,
  created_at timestamptz default now(),
  unique (pa_id, pitch_index)
);

create index if not exists idx_pitch_events_pa on public.pitch_events(pa_id);

-- Coach / analyst pitch tracker (real-time); `tracker_group_id` ties pitches before PA is saved.
create table if not exists public.pitches (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  at_bat_id uuid references public.plate_appearances(id) on delete set null,
  tracker_group_id uuid not null,
  pitch_number int not null check (pitch_number >= 1),
  pitch_type text check (
    pitch_type is null
    or pitch_type in (
      'fastball',
      'sinker',
      'cutter',
      'slider',
      'sweeper',
      'curveball',
      'changeup',
      'splitter',
      'off_speed',
      'breaking_ball'
    )
  ),
  result text check (result is null or result in ('ball', 'called_strike', 'swinging_strike', 'foul', 'in_play')),
  batter_id uuid not null references public.players(id) on delete cascade,
  pitcher_id uuid references public.players(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (tracker_group_id, pitch_number)
);

create index if not exists idx_pitches_game on public.pitches(game_id);
create index if not exists idx_pitches_tracker_group on public.pitches(tracker_group_id);
create index if not exists idx_pitches_at_bat on public.pitches(at_bat_id);

-- Baserunning (SB / CS per runner); can be saved without completing a plate appearance.
create table if not exists public.baserunning_events (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  inning int not null check (inning >= 1),
  inning_half text check (inning_half is null or inning_half in ('top', 'bottom')),
  outs int check (outs is null or (outs >= 0 and outs <= 2)),
  runner_id uuid not null references public.players(id) on delete cascade,
  event_type text not null check (event_type in ('sb', 'cs')),
  batter_id uuid references public.players(id) on delete set null,
  from_base smallint check (from_base is null or (from_base >= 0 and from_base <= 2)),
  created_at timestamptz default now()
);

create index if not exists idx_baserunning_game on public.baserunning_events(game_id);
create index if not exists idx_baserunning_runner on public.baserunning_events(runner_id);

-- Defensive decision events
create table if not exists public.defensive_events (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  inning int not null,
  outs int not null,
  base_state text not null check (char_length(base_state) = 3 and base_state ~ '^[01]{3}$'),
  decision_type text not null,
  outcome text check (outcome in ('success', 'fail', 'neutral')),
  notes text,
  created_at timestamptz default now()
);

create index if not exists idx_def_game on public.defensive_events(game_id);

-- Internal ratings (overridable by analyst; computed when overridden_at is null)
create table if not exists public.player_ratings (
  player_id uuid primary key references public.players(id) on delete cascade,
  contact_reliability int check (contact_reliability >= 1 and contact_reliability <= 5),
  damage_potential int check (damage_potential >= 1 and damage_potential <= 5),
  decision_quality int check (decision_quality >= 1 and decision_quality <= 5),
  defense_trust int check (defense_trust >= 1 and defense_trust <= 5),
  overridden_at timestamptz,
  overridden_by text,
  updated_at timestamptz default now()
);

-- Optional: lineup for a given game (slot 1-9, player_id). Allows "today's lineup" for coach.
create table if not exists public.game_lineups (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  side text not null check (side in ('home', 'away')),
  slot int not null check (slot >= 1 and slot <= 9),
  player_id uuid not null references public.players(id),
  position text,
  constraint game_lineups_game_side_slot_unique unique(game_id, side, slot)
);

create index if not exists idx_lineup_game on public.game_lineups(game_id);

-- Saved lineup templates (reusable; attach one when creating a game)
create table if not exists public.saved_lineups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  club text not null default 'mets' check (club in ('mets', 'leones')),
  created_at timestamptz default now()
);

create table if not exists public.saved_lineup_slots (
  id uuid primary key default gen_random_uuid(),
  lineup_id uuid not null references public.saved_lineups(id) on delete cascade,
  slot int not null check (slot >= 1 and slot <= 9),
  player_id uuid not null references public.players(id),
  position text,
  unique(lineup_id, slot)
);

create index if not exists idx_saved_lineup_slots_lineup on public.saved_lineup_slots(lineup_id);

-- Opponent names added without a game (Analyst → Opponents → Add opponent)
create table if not exists public.tracked_opponents (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  club text not null default 'mets' check (club in ('mets', 'leones')),
  created_at timestamptz default now() not null
);

-- The same opponent name may be saved once per club.
create unique index if not exists tracked_opponents_club_name_normalized_idx
  on public.tracked_opponents (club, lower(trim(name)));

create index if not exists players_club_idx on public.players (club);
create index if not exists games_club_date_idx on public.games (club, date desc);
create unique index if not exists games_club_mlb_game_pk_idx
  on public.games (club, mlb_game_pk) where mlb_game_pk is not null;
create unique index if not exists players_club_mlb_person_id_idx
  on public.players (club, mlb_person_id) where mlb_person_id is not null;

-- League run environment per club and season (no row = app defaults)
create table if not exists public.league_constants (
  club text not null check (club in ('mets', 'leones')),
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
  source text,
  updated_at timestamptz not null default now(),
  primary key (club, season)
);

alter table public.tracked_opponents enable row level security;

-- RLS (example: allow anon or authenticated; restrict coach to read-only computed views in app layer)
alter table public.games enable row level security;
alter table public.players enable row level security;
alter table public.plate_appearances enable row level security;
alter table public.pitch_events enable row level security;
alter table public.defensive_events enable row level security;
alter table public.player_ratings enable row level security;
alter table public.game_lineups enable row level security;
alter table public.saved_lineups enable row level security;
alter table public.saved_lineup_slots enable row level security;
alter table public.baserunning_events enable row level security;
alter table public.pitches enable row level security;
alter table public.league_constants enable row level security;

-- Policy: allow all for MVP (internal tool). Tighten later with roles.
create policy "Allow all for internal tool" on public.games for all using (true) with check (true);
create policy "Allow all for internal tool" on public.players for all using (true) with check (true);
create policy "Allow all for internal tool" on public.plate_appearances for all using (true) with check (true);
create policy "Allow all for internal tool" on public.pitch_events for all using (true) with check (true);
create policy "Allow all for internal tool" on public.defensive_events for all using (true) with check (true);
create policy "Allow all for internal tool" on public.player_ratings for all using (true) with check (true);
create policy "Allow all for internal tool" on public.game_lineups for all using (true) with check (true);
create policy "Allow all for internal tool" on public.saved_lineups for all using (true) with check (true);
create policy "Allow all for internal tool" on public.saved_lineup_slots for all using (true) with check (true);
create policy "Allow all for internal tool" on public.baserunning_events for all using (true) with check (true);
create policy "Allow all for internal tool" on public.pitches for all using (true) with check (true);
create policy "Allow all for internal tool" on public.tracked_opponents for all using (true) with check (true);
create policy "Allow all for internal tool" on public.league_constants for all using (true) with check (true);

-- Atomic plate appearance + pitch log save (same as migrations/20261205_save_plate_appearance_rpc.sql)
-- Atomic plate appearance save: the PA row and its pitch log are inserted in one
-- transaction, so a dropped connection can never leave a PA without its pitches.
--
-- Called from the app via supabase.rpc('save_plate_appearance', { p_pa, p_pitches }).
-- Until this migration is applied the app falls back to the old two-step insert.
--
-- SECURITY INVOKER: row level security on plate_appearances / pitch_events still applies.

create or replace function public.save_plate_appearance(p_pa jsonb, p_pitches jsonb default '[]'::jsonb)
returns public.plate_appearances
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_cols text;
  v_pa public.plate_appearances;
begin
  -- Insert only the columns the caller sent, so column defaults (id, created_at,
  -- rbi, runs arrays, ...) still apply. Keys are checked against the real table.
  select string_agg(quote_ident(k), ', ')
    into v_cols
    from jsonb_object_keys(p_pa) as k
   where k not in ('id', 'created_at')
     and exists (
       select 1
         from information_schema.columns c
        where c.table_schema = 'public'
          and c.table_name = 'plate_appearances'
          and c.column_name = k
     );

  if v_cols is null then
    raise exception 'save_plate_appearance: no plate appearance fields supplied';
  end if;

  execute format(
    'insert into public.plate_appearances (%1$s)
     select %1$s from jsonb_populate_record(null::public.plate_appearances, $1)
     returning *',
    v_cols
  )
  using p_pa
  into v_pa;

  if p_pitches is not null and jsonb_array_length(p_pitches) > 0 then
    insert into public.pitch_events (pa_id, pitch_index, balls_before, strikes_before, outcome, pitch_type)
    select v_pa.id,
           (e->>'pitch_index')::int,
           (e->>'balls_before')::int,
           (e->>'strikes_before')::int,
           e->>'outcome',
           nullif(e->>'pitch_type', '')
      from jsonb_array_elements(p_pitches) as e;
  end if;

  return v_pa;
end;
$$;

revoke all on function public.save_plate_appearance(jsonb, jsonb) from public;
grant execute on function public.save_plate_appearance(jsonb, jsonb) to authenticated, anon;
