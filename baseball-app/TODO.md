# Open work

Last reviewed: 2026-12-05. The original Phase 2 items are done: games/players UI, game lineups, auth + roles, role-based RLS, charts, date-range filters, PDF exports, and the PWA.

## Database / deployment
- [x] Run `supabase/migrations/20261205_save_plate_appearance_rpc.sql` on the production project (atomic PA + pitch log save). Also run it on any other existing project.
- [ ] Decide on sign-in. The code currently has login turned off (`LOGIN_TEMPORARILY_DISABLED`). If the role-based RLS migration is applied, anonymous traffic sees no data.
- [x] Team pitching saves now count finalized games only, matching the per-player counts.

## Code health
- [ ] Keep splitting `analyst/record/RecordPageClient.tsx` (~4,700 lines). The header, notices and online status are already split out. Next: the save flow, baserunning, pitch-tracker sync, substitutions.
- [x] Server-render the Lineup builder, Compare players and Coach pitch tracker.
- [ ] `coach/pitch-tracker/CoachPitchTrackerClient.tsx` has six `react-hooks/set-state-in-effect` exceptions on async loaders. Remove them by moving those loaders to a shared fetch hook.
- [x] Error, not-found and loading pages; CI on GitHub Actions.
- [ ] Delete the one-off `scripts/*queries*.mjs` refactor scripts (stale; they reference the removed `mockData`).
- [ ] Expand unit tests beyond `lib/compute` core stats (splits, pitch-type profiles, insights rules).

## Product ideas
- [ ] CSV export of raw events for backup.
- [ ] Defensive event logging UI and derive `defense_trust` from outcomes.
