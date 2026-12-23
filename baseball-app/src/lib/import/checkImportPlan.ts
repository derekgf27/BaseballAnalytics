/**
 * Checks an import plan against the official box score in the same feed, using the app's own
 * stat code. Any line where the app would show a different number than the official box is
 * reported, so a preview shows exactly what the import gets right and what it cannot store.
 */
import { battingStatsFromPAs } from "@/lib/compute/battingStats";
import { totalErrorsChargedToAway, totalErrorsChargedToHome } from "@/lib/compute/boxScore";
import { buildPitchingStatsLine } from "@/lib/compute/pitchingStats";
import { RESULT_IS_HIT } from "@/lib/paResultSets";
import type { PlateAppearance } from "@/lib/types";
import { mlbPlayerKey, type ImportPlan } from "./mapMlbGame";
import type { MlbLiveFeed } from "./mlbFeedTypes";

export interface StatMismatch {
  who: string;
  stat: string;
  official: number;
  app: number;
}

export interface ImportCheck {
  batterLines: number;
  pitcherLines: number;
  mismatches: StatMismatch[];
  linescore: { side: "away" | "home"; team: string; officialRuns: number; appRuns: number; officialHits: number; appHits: number; officialErrors: number; appErrors: number }[];
}

function n(v: number | string | undefined): number {
  const x = typeof v === "number" ? v : Number(v ?? 0);
  return Number.isFinite(x) ? x : 0;
}

/** "4.1" → 13 outs. */
function outsFromIp(ip: number | string | undefined): number {
  const [whole, part] = String(ip ?? "0").split(".");
  return n(whole) * 3 + n(part);
}

/** Plan PAs as stored rows (the game id does not matter for the check). */
export function planPlateAppearances(plan: ImportPlan): PlateAppearance[] {
  return plan.pas.map((pa, i) => {
    const { atBatIndex: _atBatIndex, ...row } = pa;
    void _atBatIndex;
    return { ...row, id: `pa-${i}`, game_id: "preview" };
  });
}

export function checkImportPlan(plan: ImportPlan, feed: MlbLiveFeed): ImportCheck {
  const pas = planPlateAppearances(plan);
  const names = new Map(plan.players.map((p) => [mlbPlayerKey(p.mlbId), p.name]));
  const mismatches: StatMismatch[] = [];
  const compare = (who: string, stat: string, official: number, app: number) => {
    if (official !== app) mismatches.push({ who, stat, official, app });
  };

  const runsBy = new Map<string, number>();
  for (const pa of pas) for (const id of pa.runs_scored_player_ids ?? []) runsBy.set(id, (runsBy.get(id) ?? 0) + 1);

  let batterLines = 0;
  let pitcherLines = 0;
  for (const side of ["away", "home"] as const) {
    const team = feed.liveData.boxscore.teams[side];
    for (const id of team.batters) {
      const official = team.players[`ID${id}`]?.stats?.batting;
      if (!official || Object.keys(official).length === 0) continue;
      const k = mlbPlayerKey(id);
      const mine = pas.filter((p) => p.batter_id === k);
      const s = battingStatsFromPAs(mine);
      const who = names.get(k) ?? k;
      batterLines += 1;
      compare(who, "PA", n(official.plateAppearances), mine.length);
      compare(who, "AB", n(official.atBats), s?.ab ?? 0);
      compare(who, "H", n(official.hits), s?.h ?? 0);
      compare(who, "2B", n(official.doubles), s?.double ?? 0);
      compare(who, "HR", n(official.homeRuns), s?.hr ?? 0);
      compare(who, "R", n(official.runs), runsBy.get(k) ?? 0);
      compare(who, "RBI", n(official.rbi), s?.rbi ?? 0);
      compare(who, "BB", n(official.baseOnBalls), (s?.bb ?? 0) + (s?.ibb ?? 0));
      compare(who, "SO", n(official.strikeOuts), s?.so ?? 0);
    }
    for (const id of team.pitchers) {
      const official = team.players[`ID${id}`]?.stats?.pitching;
      if (!official || Object.keys(official).length === 0) continue;
      const k = mlbPlayerKey(id);
      const mine = pas.filter((p) => p.pitcher_id === k);
      const line = buildPitchingStatsLine(mine, new Set(), new Map(), { pitcherId: k, allPas: pas });
      const who = `${names.get(k) ?? k} (P)`;
      pitcherLines += 1;
      compare(who, "outs", outsFromIp(official.inningsPitched), Math.round((line?.ip ?? 0) * 3));
      compare(who, "H", n(official.hits), line?.h ?? 0);
      compare(who, "R", n(official.runs), line?.r ?? 0);
      compare(who, "ER", n(official.earnedRuns), line?.er ?? 0);
      compare(who, "BB", n(official.baseOnBalls), line?.bb ?? 0);
      compare(who, "SO", n(official.strikeOuts), line?.so ?? 0);
      compare(who, "HR", n(official.homeRuns), line?.hr ?? 0);
    }
  }

  const ls = feed.liveData.linescore.teams;
  const half = (h: "top" | "bottom") => pas.filter((p) => p.inning_half === h);
  const runs = (list: PlateAppearance[]) => list.reduce((s, p) => s + (p.runs_scored_player_ids?.length ?? 0), 0);
  const hits = (list: PlateAppearance[]) => list.filter((p) => RESULT_IS_HIT.has(p.result)).length;
  const linescore: ImportCheck["linescore"] = [
    {
      side: "away",
      team: plan.game.away_team,
      officialRuns: n(ls.away.runs),
      appRuns: runs(half("top")),
      officialHits: n(ls.away.hits),
      appHits: hits(half("top")),
      officialErrors: n(ls.away.errors),
      appErrors: totalErrorsChargedToAway(pas),
    },
    {
      side: "home",
      team: plan.game.home_team,
      officialRuns: n(ls.home.runs),
      appRuns: runs(half("bottom")),
      officialHits: n(ls.home.hits),
      appHits: hits(half("bottom")),
      officialErrors: n(ls.home.errors),
      appErrors: totalErrorsChargedToHome(pas),
    },
  ];

  return { batterLines, pitcherLines, mismatches, linescore };
}
