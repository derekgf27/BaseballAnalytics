# Baseball Analytics — Architecture

## Overview

A Next.js App Router application backed by Supabase (Postgres, Auth, Realtime). There are two portals: **Analyst**, for full data entry and analysis, and **Coach**, for the dugout and tablet views. There is also an **Admin** area for user management. All stats are derived from stored events. The database never stores aggregates.

```
Browser ──► middleware.ts (auth + role routing when AUTH_REQUIRED=true)
        ──► app/ (server components fetch data → client components render)
                 │
                 ├── lib/db/queries/   Supabase reads/writes (paged, chunked)
                 ├── lib/compute/      pure stat math (no React, no Supabase)
                 ├── lib/insights/     rule-based insight engine (dashboard, alerts)
                 ├── lib/reports/      PDF builders (pre-game, post-game, player, charts)
                 └── lib/assistant/    reports assistant (rules first, optional OpenAI)
Supabase: tables + RLS (role-based) + save_plate_appearance() RPC + realtime (games, game_lineups, pitches, plate_appearances, pitch_events)
```

## Principles

1. **Event-first.** Persisted data is either an event or reference data:
   - events: plate appearances, pitch events, tracker pitches, baserunning events, defensive events
   - reference data: games, players, lineups, ratings
   Every stat is computed in `lib/compute/`.
2. **Compute is pure.** `lib/compute/` takes plain objects and returns numbers or rows. It is the place for unit tests.
3. **Server-rendered by default.** Pages are server components that load data and pass it to a `*Client.tsx` component. The `*ClientGate.tsx` files are thin client re-exports. No screen is client-only.
4. **Error, not-found and loading pages.** `error.tsx`, `not-found.tsx` and `loading.tsx` sit in `app/`, `app/analyst/` and `app/coach/` (plus `analyst/record/loading.tsx`), so failures and slow loads keep the portal menu. They share `components/shared/RouteErrorPanel`, `NotFoundPanel` and `PageSkeleton`. `app/global-error.tsx` covers a failing root layout.
5. **UI conventions.** Icons come from `lucide-react` (no emoji in the interface). Fonts: IBM Plex Sans for text, Plex Mono for numbers, Orbitron only for the logo, page and modal titles, and big hero numbers. Section headings use `.section-label`. Portal menus share `components/shared/SidebarShell.tsx`, which becomes a drawer with a top bar below 768px and starts as an icon rail on portrait tablets.
6. **One team time zone.** "Today" comes from `lib/teamDate.ts` (`NEXT_PUBLIC_TEAM_TIMEZONE`, default `America/New_York`), so server and browser render the same dates.
7. **Analyst can override.** A stored `player_ratings` row overrides the computed rating.

## Folder structure

```
src/
├── middleware.ts            auth session refresh, role-based route guard
├── app/
│   ├── page.tsx             portal picker
│   ├── analyst/             dashboard, record, games (+ log/review), roster, stats, charts,
│   │                        lineup, opponents, compare-players, reports, assistant
│   │                        (insights live on the dashboard; /analyst/insights redirects)
│   ├── coach/               today, matchup, players, stats, lineup, pitch-tracker, charts
│   ├── admin/users/         user + role management (service-role key, server only)
│   ├── reports/             reports hub
│   ├── api/assistant/       POST reports assistant (auth-checked, size-limited)
│   ├── api/supabase-status/ connectivity check
│   └── login, auth, forbidden
├── components/              analyst/, coach/, record/, shared/, ui/, theme/, auth/, demo/
├── hooks/                   useIsClient, useLocalStorageItem, pitch-tracker presence/rows, record form
└── lib/
    ├── db/queries/          one module per table/feature; paginate.ts = fetchAllRows / fetchAllRowsByIds
    ├── db/queries/stats/    batting.ts, pitching.ts (season/split aggregation inputs)
    ├── compute/             batting, pitching, box score, splits, pitch-type profiles, ratings, trends
    ├── auth/                flags, roles, profile lookup, requireRole (server action guards)
    ├── supabase/            browser / server / admin clients
    ├── insights/, reports/, assistant/, record/, pitchTracker/
    └── teamDate.ts, leagueConfig.ts, types.ts
```

## Data access rules

- **Never trust a single Supabase select to return everything.** PostgREST caps responses at 1000 rows and does not warn. Unbounded reads go through `fetchAllRows`, which pages with `.range()` and needs a stable `.order(..., "id")`. Reads with long id lists go through `fetchAllRowsByIds`, which splits the `.in()` filter into chunks.
- **Plate appearance + pitch log is saved atomically** with the `save_plate_appearance(p_pa, p_pitches)` SQL function (`SECURITY INVOKER`, so RLS still applies). If that function has not been deployed yet, the app falls back to two inserts and deletes the PA when the pitch insert fails.
- **Server actions** call `requireAnalystAccess()`, `requireWritableAnalystAccess()`, or `requireAppAccess()` from `lib/auth/requireRole.ts`. When `NEXT_PUBLIC_DEMO_MODE=true`, the `Writable*` variants block writes.
- **One place per task.** A game's lineup is edited only in the Lineup builder (`/analyst/lineup?gameId=…`, see `analystLineupHref`). Each game row has one main button: Record while the game is open, Review once it is finalized. Edit PAs (`games/[id]/log`) is reached from Record and Review.
- **Realtime:** the coach pitch tracker and the Record page sync through Supabase realtime on `games`, `game_lineups`, `pitches`, `plate_appearances` and `pitch_events`.

## Checks

GitHub Actions (`.github/workflows/ci.yml`) runs `tsc`, lint, `vitest` and `next build` on every push to `main` and on every pull request. It needs no secrets.

## Database

- Fresh install: `supabase/schema.sql`. It contains every table with open policies (dev and demo) and the `save_plate_appearance` function.
- Production with sign-in: also run the profiles migrations and `supabase/migrations/20260611_rls_role_based_security.sql`.
- Existing databases: apply pending files in `supabase/migrations/` in filename order.

## Configuration

See `.env.local.example`. The main settings:

| Variable | Controls |
|---|---|
| `AUTH_REQUIRED` | Sign-in and role routing |
| `NEXT_PUBLIC_REGULATION_INNINGS` | ERA/rate math and linescore width. Default 9. |
| `NEXT_PUBLIC_TEAM_TIMEZONE` | Team-local "today" |
| `NEXT_PUBLIC_DEMO_MODE` | Read-only portfolio mode |
| `OPENAI_API_KEY` | Optional LLM answers for the assistant |
| `SUPABASE_SERVICE_ROLE_KEY` | Admin user management. Server only. |

## Development checks

```
npx tsc --noEmit
npx eslint src
npm test          # Vitest unit tests for lib/compute and helpers
```
