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
