# Open work

Last reviewed: 2026-12-05. The original Phase 2 items are done: games/players UI, game lineups, auth + roles, role-based RLS, charts, date-range filters, PDF exports, and the PWA.

## Database / deployment
- [ ] Run `supabase/migrations/20261205_save_plate_appearance_rpc.sql` on every existing Supabase project (atomic PA + pitch log save).
- [ ] Decide on sign-in. The code currently has login turned off (`LOGIN_TEMPORARILY_DISABLED`). If the role-based RLS migration is applied, anonymous traffic sees no data.
- [ ] Team pitching saves (`getTeamPitchingStats`) count games that are not finalized. Per-player save counts only count finalized games. Make the two consistent.

## Code health
- [ ] Split `analyst/record/RecordPageClient.tsx` (~4,700 lines) into focused hooks/components (save flow, baserunning, pitch-tracker sync, substitutions).
- [ ] Convert the remaining client-only screens to server rendering: Lineup builder, Compare players, Coach pitch tracker.
- [ ] Expand unit tests beyond `lib/compute` core stats (splits, pitch-type profiles, insights rules).

## Product ideas
- [ ] CSV export of raw events for backup.
- [ ] Defensive event logging UI and derive `defense_trust` from outcomes.
