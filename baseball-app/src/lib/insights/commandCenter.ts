/**
 * Command-center dashboard composition: summary callouts, coach actions, pitcher trends, pitch center.
 */

import type { InsightPriority } from "./types";
import type {
  DashboardRecommendation,
  KpiCard,
  PitchIntelligence,
  PitcherTrendRow,
  PlayerTrendRow,
} from "./dashboard";

/** Biggest positive, biggest concern and the one thing to do next (last 3 games vs the games before). */
export type ExecutiveSummary = {
  biggestPositive: { headline: string; detail: string } | null;
  biggestConcern: { headline: string; detail: string } | null;
  immediateRecommendation: string | null;
};

export type ActionItem = {
  id: string;
  action: string;
  reason: string;
  priority: InsightPriority;
};

export type ActionCenter = {
  offensive: ActionItem[];
  pitching: ActionItem[];
  defensive: ActionItem[];
};

export type PitcherTrendTableRow = {
  playerId: string;
  name: string;
  era: string;
  whip: string;
  strikePct: string | null;
  trendLabel: string;
  trendImproved: boolean;
  sampleLabel: string;
};

/** Pitchers only: hitters are covered by the dashboard's Players to watch card. */
export type PlayerTrendsSection = {
  hottestPitchers: PitcherTrendTableRow[];
  strugglingPitchers: PitcherTrendTableRow[];
};

export type PitchArsenalCard = {
  pitchType: string;
  pitchLabel: string;
  usagePct: number | null;
  avgAgainst: number | null;
  whiffPct: number | null;
  strikePct: number | null;
  twoStrikeWhiffPct: number | null;
};

export type PitchIntelligenceCenter = {
  arsenal: PitchArsenalCard[];
  bestPitch: PitchIntelligence["bestPitch"];
  mostDangerous: PitchIntelligence["worstPitch"];
  recommendedAdjustment: string | null;
  /** Strike%, whiff% and first-pitch strike%: last 3 games vs the games before. */
  trendKpis: KpiCard[];
};

export const EMPTY_EXECUTIVE: ExecutiveSummary = {
  biggestPositive: null,
  biggestConcern: null,
  immediateRecommendation: null,
};

export const EMPTY_ACTION_CENTER: ActionCenter = {
  offensive: [],
  pitching: [],
  defensive: [],
};

export const EMPTY_PLAYER_TRENDS: PlayerTrendsSection = {
  hottestPitchers: [],
  strugglingPitchers: [],
};

export const EMPTY_PITCH_CENTER: PitchIntelligenceCenter = {
  arsenal: [],
  bestPitch: null,
  mostDangerous: null,
  recommendedAdjustment: null,
  trendKpis: [],
};

export function buildExecutiveSummary(
  kpis: KpiCard[],
  recommendations: DashboardRecommendation[]
): ExecutiveSummary {
  const candidates: Array<{ kind: "pos" | "neg"; headline: string; detail: string; weight: number }> = [];

  for (const kpi of kpis) {
    if (kpi.positive == null || kpi.direction === "stable") continue;
    if (kpi.positive) {
      candidates.push({
        kind: "pos",
        headline: `Team ${kpi.metric} up ${kpi.diffLabel.replace("+", "")}`,
        detail: `${kpi.current} over the last 3 games vs ${kpi.previous} before`,
        weight: kpi.metric === "OPS" ? 100 : kpi.metric === "RISP AVG" ? 90 : 70,
      });
    } else {
      candidates.push({
        kind: "neg",
        headline: `Team ${kpi.metric} down to ${kpi.current}`,
        detail: `Last 3 games, from ${kpi.previous} before (${kpi.diffLabel})`,
        weight: kpi.metric === "RISP AVG" ? 95 : kpi.metric === "K%" ? 85 : 75,
      });
    }
  }

  const pos = candidates.filter((c) => c.kind === "pos").sort((a, b) => b.weight - a.weight)[0];
  const neg = candidates.filter((c) => c.kind === "neg").sort((a, b) => b.weight - a.weight)[0];
  const highRec = recommendations.find((r) => r.priority === "high") ?? recommendations[0];

  return {
    biggestPositive: pos ? { headline: pos.headline, detail: pos.detail } : null,
    biggestConcern: neg ? { headline: neg.headline, detail: neg.detail } : null,
    immediateRecommendation: highRec?.action ?? null,
  };
}

function categorizeRecommendation(rec: DashboardRecommendation): keyof ActionCenter {
  const text = `${rec.action} ${rec.reason} ${rec.id}`.toLowerCase();
  if (
    text.includes("pitch") ||
    text.includes("slider") ||
    text.includes("curve") ||
    text.includes("fastball") ||
    text.includes("whiff") ||
    text.includes("strike")
  ) {
    return "pitching";
  }
  if (
    text.includes("shift") ||
    text.includes("defense") ||
    text.includes("outfield") ||
    text.includes("infield")
  ) {
    return "defensive";
  }
  return "offensive";
}

/**
 * What an action is about, so two differently worded actions on the same problem show once.
 * Returns null for actions with no recognised topic (deduped by exact text only).
 */
export function actionTopic(text: string): string | null {
  const t = text.toLowerCase();
  if (t.includes("scoring position") || t.includes("risp")) return "risp";
  if (t.includes("first-pitch strike") || t.includes("strike rate") || t.includes("strike%")) return "strikes";
  if (t.includes("two-strike") || t.includes("strikeout") || /\bk%/.test(t)) return "strikeouts";
  return null;
}

/**
 * Coach actions by area. Skips anything on the same topic as `alreadyShown` (the summary's
 * "Do this next"), so the dashboard never repeats an action.
 */
export function buildActionCenter(
  recommendations: DashboardRecommendation[],
  pitchIntel: PitchIntelligence,
  coldHitters: PlayerTrendRow[],
  hotHitters: PlayerTrendRow[],
  kpis: KpiCard[],
  alreadyShown: string | null = null
): ActionCenter {
  const center: ActionCenter = { offensive: [], pitching: [], defensive: [] };
  const seenText = new Set<string>();
  const seenTopics = new Set<string>();

  const markSeen = (action: string) => {
    seenText.add(action.toLowerCase());
    const topic = actionTopic(action);
    if (topic) seenTopics.add(topic);
  };
  if (alreadyShown) markSeen(alreadyShown);

  const push = (bucket: keyof ActionCenter, item: ActionItem) => {
    const topic = actionTopic(item.action);
    if (seenText.has(item.action.toLowerCase()) || (topic && seenTopics.has(topic))) return;
    markSeen(item.action);
    center[bucket].push(item);
  };

  for (const rec of recommendations) {
    push(categorizeRecommendation(rec), {
      id: rec.id,
      action: rec.action,
      reason: rec.reason,
      priority: rec.priority,
    });
  }

  if (pitchIntel.worstPitch) {
    push("pitching", {
      id: "action.reduce_worst_pitch",
      action: `Reduce ${pitchIntel.worstPitch.pitchLabel} usage in hitter counts`,
      reason: `Allowing ${pitchIntel.worstPitch.value} AVG against in the sample`,
      priority: "high",
    });
  }

  if (pitchIntel.highestWhiff && pitchIntel.mostUsed) {
    if (pitchIntel.highestWhiff.pitchType !== pitchIntel.mostUsed.pitchType) {
      push("pitching", {
        id: "action.more_whiff_pitch",
        action: `Increase ${pitchIntel.highestWhiff.pitchLabel} usage in two-strike counts`,
        reason: `${pitchIntel.highestWhiff.value} whiff rate — best miss pitch in the sample`,
        priority: "medium",
      });
    }
  }

  const strikeKpi = kpis.find((k) => k.metric === "Strike%");
  if (strikeKpi?.positive === false) {
    push("pitching", {
      id: "action.first_pitch_strikes",
      action: "Emphasize first-pitch strikes in bullpen and game prep",
      reason: `Strike rate ${strikeKpi.current} (${strikeKpi.diffLabel} vs prior)`,
      priority: "high",
    });
  }

  const rispKpi = kpis.find((k) => k.metric === "RISP AVG");
  if (rispKpi?.positive === false) {
    push("offensive", {
      id: "action.risp_contact",
      action: "Emphasize contact approach with runners in scoring position",
      reason: `RISP AVG ${rispKpi.current} (${rispKpi.diffLabel} vs prior sample)`,
      priority: "high",
    });
  }

  for (const p of hotHitters.slice(0, 2)) {
    push("offensive", {
      id: `action.hot.${p.playerId}`,
      action: `Keep ${p.name} in a run-production spot`,
      reason: `${p.primaryLine.label} ${p.primaryLine.formatted} (${p.sampleLabel.toLowerCase()})`,
      priority: "medium",
    });
  }

  for (const p of coldHitters.slice(0, 2)) {
    push("offensive", {
      id: `action.rest.${p.playerId}`,
      action: `Consider rest or platoon for ${p.name}`,
      reason: `${p.primaryLine.label} ${p.primaryLine.formatted} (${p.sampleLabel.toLowerCase()})`,
      priority: "medium",
    });
  }

  const kKpi = kpis.find((k) => k.metric === "K%");
  if (kKpi?.positive === false) {
    push("offensive", {
      id: "action.two_strike",
      action: "Shorten two-strike swings and hunt early-count pitches",
      reason: `Team K% ${kKpi.current} (${kKpi.diffLabel} vs prior)`,
      priority: "medium",
    });
  }

  const cap = (items: ActionItem[]) => items.slice(0, 4);
  return {
    offensive: cap(center.offensive),
    pitching: cap(center.pitching),
    defensive: cap(center.defensive),
  };
}

export function buildPitchCenter(pitchIntel: PitchIntelligence, trendKpis: KpiCard[]): PitchIntelligenceCenter {
  const arsenal: PitchArsenalCard[] = pitchIntel.rows.slice(0, 6).map((r) => ({
    pitchType: r.pitchType,
    pitchLabel: r.pitchLabel,
    usagePct: r.usagePct,
    avgAgainst: r.avgAgainst,
    whiffPct: r.whiffPct,
    strikePct: r.strikePct,
    twoStrikeWhiffPct: r.twoStrikeWhiffPct,
  }));

  const recommendedAdjustment =
    pitchIntel.callouts[0]?.text ??
    (pitchIntel.highestWhiff && pitchIntel.mostUsed
      ? pitchIntel.highestWhiff.pitchType !== pitchIntel.mostUsed.pitchType
        ? `Increase ${pitchIntel.highestWhiff.pitchLabel} usage in two-strike counts.`
        : null
      : null);

  return {
    arsenal,
    bestPitch: pitchIntel.highestWhiff ?? pitchIntel.bestPitch,
    mostDangerous: pitchIntel.worstPitch,
    recommendedAdjustment,
    trendKpis,
  };
}

/** Map internal pitcher trend rows to table display rows. */
export function buildPlayerTrendsSection(
  hotPitchers: PitcherTrendRow[],
  coldPitchers: PitcherTrendRow[],
  pitcherStats: Map<string, { era: string; whip: string; strikePct: string | null }>
): PlayerTrendsSection {
  const toPitcher = (p: PitcherTrendRow, hot: boolean): PitcherTrendTableRow => {
    const stats = pitcherStats.get(p.playerId);
    return {
      playerId: p.playerId,
      name: p.name,
      era: stats?.era ?? "—",
      whip: stats?.whip ?? "—",
      strikePct: stats?.strikePct ?? null,
      trendLabel: hot ? "↑ On a roll" : "↓ Struggling",
      trendImproved: hot,
      sampleLabel: p.sampleLabel,
    };
  };

  return {
    hottestPitchers: hotPitchers.slice(0, 5).map((p) => toPitcher(p, true)),
    strugglingPitchers: coldPitchers.slice(0, 5).map((p) => toPitcher(p, false)),
  };
}
