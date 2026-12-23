"use client";

import { applyLeague } from "@/lib/compute/applyLeague";
import { useLeagueConstants } from "@/components/shared/LeagueConstantsProvider";

import { useState, useMemo, useEffect, type ReactNode } from "react";
import Link from "next/link";
import { analystPlayerProfileHref } from "@/lib/analystRoutes";
import { comparePlayersByLastNameThenFull } from "@/lib/playerSort";
import { fmtDecimalNoLeadingZero, fmtPitchDecimal } from "@/lib/format";
import { REGULATION_INNINGS } from "@/lib/leagueConfig";
import { PITCHING_STAT_HEADER_TOOLTIPS } from "@/lib/statHeaderTooltips";
import type {
  Bats,
  BattingFinalCountBucketKey,
  Game,
  PitchEvent,
  PitchingRateLine,
  PitchingStats,
  PitchingStatsWithSplits,
  PlateAppearance,
  Player,
  StatsRunnersFilterKey,
} from "@/lib/types";
import { gameOurSideByIdFromGames } from "@/lib/compute/gameVenueSplits";
import { FINAL_COUNT_BUCKET_OPTIONS } from "@/components/analyst/battingStatsSheetModel";
import { aggregatePitchingTeamLine } from "@/lib/compute/pitchingStats";
import { isBasesEmpty, isBasesLoaded, isRisp, isRunnersOn } from "@/lib/compute/battingStats";
import { pasMatchFinalCount } from "@/lib/compute/battingStatsWithSplitsFromPas";
import {
  applyCountStateContactToPitchingStats,
  buildCountStateContactByPitcher,
  countStatePaQualificationForRunnersFilter,
} from "@/lib/compute/statsSheetCountStateContact";
import { normalizePitchTypeBucket } from "@/lib/compute/pitchTypeProfileFromPas";
import { pitchOutcomeIsSwing, pitchOutcomeStrikesThrownIncrement } from "@/lib/compute/pitchSequence";
import { GroupedStatsFiltersPanel } from "@/components/analyst/GroupedStatsFiltersPanel";
import {
  PITCH_TYPE_BAA_HELPER_TEXT,
  PITCH_TYPE_COLUMNS_MODE_LABEL,
  PITCH_TYPE_SHEET_RESULT_GROUPS,
  PITCH_TYPE_SHEET_SUFFIXES,
  allPitchTypeResultSortKeys,
  parsePitchTypeResultSortKey,
  pitchTypeBaaColumnLabel,
  pitchTypeProfileRate,
  pitchTypeSheetResultTooltip,
  type PitchTypeResultSortKey,
} from "@/lib/pitchTypeBaaDisplay";

import { StatsRunnersFilterSelect } from "@/components/analyst/StatsRunnersFilterSelect";
import { pitchingStatsForSheetLiveFilters, paMatchesStatsVenueFilter } from "@/lib/compute/statsSheetLiveFilters";
import { STATS_RUNNERS_LABEL } from "@/lib/statsRunnersFilter";
import { STATS_VENUE_LABEL, type StatsVenueFilter } from "@/lib/statsVenueFilter";
import { StatsVenueFilterSelect } from "@/components/analyst/StatsVenueFilterSelect";

const THROWS_LABEL: Record<string, string> = { L: "L", R: "R" };

/** Same idea as batting `SplitView` — which batter-handedness sample to show. */
export type PitchingSplitView = "overall" | "vsLHB" | "vsRHB";

type PitchSortKey =
  | "name"
  | "g"
  | "gs"
  | "ip"
  | "h"
  | "baa"
  | "r"
  | "ir"
  | "irs"
  | "er"
  | "hr"
  | "so"
  | "w"
  | "l"
  | "sv"
  | "bb"
  | "hbp"
  | "era"
  | "fip"
  | "fipMinus"
  | "babip"
  | "kBbPct"
  | "whip"
  | "k7"
  | "bb7"
  | "h7"
  | "hr7"
  | "kPct"
  | "bbPct"
  | "strikePct"
  | "fpsPct"
  | "pPa"
  | "bf"
  | "swingPct"
  | "whiffPct"
  | "foulPct"
  | "gbPct"
  | "ldPct"
  | "fbPct"
  | "iffPct"
  | "e"
  | "plTyped"
  | "plMixFB"
  | "plMixSI"
  | "plMixFC"
  | "plMixSL"
  | "plMixSW"
  | "plMixCB"
  | "plMixCH"
  | "plMixSP"
  | "plMixOT"
  | "plSwFB"
  | "plSwSI"
  | "plSwFC"
  | "plSwSL"
  | "plSwSW"
  | "plSwCB"
  | "plSwCH"
  | "plSwSP"
  | "plSwOT"
  | "plWhiffFB"
  | "plWhiffSI"
  | "plWhiffFC"
  | "plWhiffSL"
  | "plWhiffSW"
  | "plWhiffCB"
  | "plWhiffCH"
  | "plWhiffSP"
  | "plWhiffOT"
  | "plBaaFB"
  | "plBaaSI"
  | "plBaaFC"
  | "plBaaSL"
  | "plBaaSW"
  | "plBaaCB"
  | "plBaaCH"
  | "plBaaSP"
  | "plBaaOT"
  | PitchTypeResultSortKey;

type ColFormat =
  | "name"
  | "int"
  | "era"
  | "ip"
  | "rate7"
  | "pct"
  | "pPa"
  | "avgAgainst"
  | "avgPitchType";

const RI = REGULATION_INNINGS;

const COLUMNS: {
  key: PitchSortKey;
  label: string;
  align: "left" | "right";
  format: ColFormat;
  tooltip: string;
  borderLeft?: boolean;
}[] = [
  { key: "name", label: "Player", align: "left", format: "name", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.player },
  { key: "g", label: "G", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.g },
  { key: "gs", label: "GS", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.gs },
  { key: "w", label: "W", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.w },
  { key: "l", label: "L", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.l },
  { key: "sv", label: "SV", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.sv },
  { key: "ip", label: "IP", align: "right", format: "ip", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.ip },
  { key: "h", label: "H", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.h, borderLeft: true },
  { key: "baa", label: "BAA", align: "right", format: "avgAgainst", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.baa },
  { key: "babip", label: "BABIP", align: "right", format: "avgPitchType", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.babipPitch },
  { key: "r", label: "R", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.r },
  { key: "ir", label: "IR", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.ir },
  { key: "irs", label: "IRS", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.irs },
  { key: "er", label: "ER", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.er },
  { key: "hr", label: "HR", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.hr },
  { key: "so", label: "SO", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.so, borderLeft: true },
  { key: "bb", label: "BB", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.bb },
  { key: "hbp", label: "HBP", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.hbp },
  { key: "era", label: `ERA (${RI})`, align: "right", format: "era", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.era, borderLeft: true },
  { key: "fip", label: `FIP (${RI})`, align: "right", format: "era", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.fip },
  { key: "fipMinus", label: "FIP-", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.fipMinus },
  { key: "whip", label: "WHIP", align: "right", format: "era", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.whip },
  { key: "k7", label: `K/${RI}`, align: "right", format: "rate7", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.k7, borderLeft: true },
  { key: "bb7", label: `BB/${RI}`, align: "right", format: "rate7", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.bb7 },
  { key: "h7", label: `H/${RI}`, align: "right", format: "rate7", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.h7 },
  { key: "hr7", label: `HR/${RI}`, align: "right", format: "rate7", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.hr7 },
  { key: "kPct", label: "K%", align: "right", format: "pct", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.kPctPitch },
  { key: "bbPct", label: "BB%", align: "right", format: "pct", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.bbPctPitch },
  { key: "kBbPct", label: "K-BB%", align: "right", format: "pct", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.kBbPctPitch },
  { key: "strikePct", label: "Strike%", align: "right", format: "pct", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.strikePctPitch, borderLeft: true },
  { key: "fpsPct", label: "FPS%", align: "right", format: "pct", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.fpsPctPitch },
  { key: "pPa", label: "P/PA", align: "right", format: "pPa", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.pPaPitch },
  { key: "e", label: "E", align: "right", format: "int", tooltip: PITCHING_STAT_HEADER_TOOLTIPS.e, borderLeft: true },
];

export type PitchColumnMode = "standard" | "contact" | "pitchTypes" | "finalCount";

const PITCH_TYPE_COLUMN_KEYS = new Set<PitchSortKey>([
  "plTyped",
  "plMixFB",
  "plMixSI",
  "plMixFC",
  "plMixSL",
  "plMixSW",
  "plMixCB",
  "plMixCH",
  "plMixSP",
  "plMixOT",
  "plSwFB",
  "plSwSI",
  "plSwFC",
  "plSwSL",
  "plSwSW",
  "plSwCB",
  "plSwCH",
  "plSwSP",
  "plSwOT",
  "plWhiffFB",
  "plWhiffSI",
  "plWhiffFC",
  "plWhiffSL",
  "plWhiffSW",
  "plWhiffCB",
  "plWhiffCH",
  "plWhiffSP",
  "plWhiffOT",
  "plBaaFB",
  "plBaaSI",
  "plBaaFC",
  "plBaaSL",
  "plBaaSW",
  "plBaaCB",
  "plBaaCH",
  "plBaaSP",
  "plBaaOT",
  ...allPitchTypeResultSortKeys(),
]);

const PITCH_BF_COLUMN: (typeof COLUMNS)[number] = {
  key: "bf",
  label: "Batters faced",
  align: "right",
  format: "int",
  tooltip: PITCHING_STAT_HEADER_TOOLTIPS.paPitchContact,
};

/** Dropped from discipline, final-count, and pitch-type team tables (not the main standard sheet). */
const PITCHING_SHEET_SECONDARY_EXCLUDED_KEYS = new Set<PitchSortKey>([
  "g",
  "gs",
  "e",
  "w",
  "l",
  "sv",
  "ir",
  "irs",
  "pPa",
  "strikePct",
  "fpsPct",
  ...PITCH_TYPE_COLUMN_KEYS,
]);

/** Discipline & contact — PA + pitch-command / BIP rates only. */
const CONTACT_PITCH_COLUMNS: (typeof COLUMNS)[number][] = [
  COLUMNS[0]!,
  PITCH_BF_COLUMN,
  COLUMNS.find((c) => c.key === "fpsPct")!,
  COLUMNS.find((c) => c.key === "strikePct")!,
  {
    key: "swingPct",
    label: "Sw%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.swingPctPitchContact,
  },
  {
    key: "whiffPct",
    label: "Whiff%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.whiffPctPitchContact,
  },
  {
    key: "foulPct",
    label: "Foul%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.foulPctPitchContact,
  },
  {
    key: "gbPct",
    label: "GB%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.gbPctPitchContact,
  },
  {
    key: "ldPct",
    label: "LD%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.ldPctPitchContact,
  },
  {
    key: "fbPct",
    label: "FB%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.fbPctPitchContact,
  },
  {
    key: "iffPct",
    label: "IFF%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.iffPctPitchContact,
  },
];

/** By final count — standard outcomes without record, errors, or pitch-log extras. */
const FINAL_COUNT_PITCH_COLUMNS: (typeof COLUMNS)[number][] = COLUMNS.filter(
  (c) => !PITCHING_SHEET_SECONDARY_EXCLUDED_KEYS.has(c.key)
);

type PitchTypeSheetColumn = (typeof COLUMNS)[number];

function buildPitchTypeResultColumnsForGroup(
  group: (typeof PITCH_TYPE_SHEET_RESULT_GROUPS)[number]
): PitchTypeSheetColumn[] {
  return PITCH_TYPE_SHEET_SUFFIXES.map((row, idx) => ({
    key: `${group.prefix}${row.suffix}` as PitchSortKey,
    label: `${row.abbrev} ${group.labelSuffix}`,
    align: "right",
    format: "pct",
    tooltip: pitchTypeSheetResultTooltip(group.prefix, row.abbrev),
    borderLeft: idx === 0,
  }));
}

const PITCH_TYPE_PITCH_COLUMNS: PitchTypeSheetColumn[] = [
  COLUMNS[0]!,
  PITCH_BF_COLUMN,
  {
    key: "plMixFB",
    label: "FB%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plMixFBPitch,
  },
  {
    key: "plMixSI",
    label: "SK%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plMixSIPitch,
  },
  {
    key: "plMixFC",
    label: "CT%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plMixFCPitch,
  },
  {
    key: "plMixSL",
    label: "SL%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plMixSLPitch,
  },
  {
    key: "plMixSW",
    label: "SW%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plMixSWPitch,
  },
  {
    key: "plMixCB",
    label: "CB%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plMixCBPitch,
  },
  {
    key: "plMixCH",
    label: "CH%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plMixCHPitch,
  },
  {
    key: "plMixSP",
    label: "SP%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plMixSPPitch,
  },
  {
    key: "plMixOT",
    label: "OT%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plMixOTPitch,
  },
  {
    key: "plSwFB",
    label: "FB Sw%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plSwFBPitch,
  },
  {
    key: "plSwSI",
    label: "SK Sw%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plSwSIPitch,
  },
  {
    key: "plSwFC",
    label: "CT Sw%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plSwFCPitch,
  },
  {
    key: "plSwSL",
    label: "SL Sw%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plSwSLPitch,
  },
  {
    key: "plSwSW",
    label: "SW Sw%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plSwSWPitch,
  },
  {
    key: "plSwCB",
    label: "CB Sw%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plSwCBPitch,
  },
  {
    key: "plSwCH",
    label: "CH Sw%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plSwCHPitch,
  },
  {
    key: "plSwSP",
    label: "SP Sw%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plSwSPPitch,
  },
  {
    key: "plSwOT",
    label: "OT Sw%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plSwOTPitch,
  },
  {
    key: "plWhiffFB",
    label: "FB Whiff%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plWhiffFBPitch,
  },
  {
    key: "plWhiffSI",
    label: "SK Whiff%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plWhiffSIPitch,
  },
  {
    key: "plWhiffFC",
    label: "CT Whiff%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plWhiffFCPitch,
  },
  {
    key: "plWhiffSL",
    label: "SL Whiff%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plWhiffSLPitch,
  },
  {
    key: "plWhiffSW",
    label: "SW Whiff%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plWhiffSWPitch,
  },
  {
    key: "plWhiffCB",
    label: "CB Whiff%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plWhiffCBPitch,
  },
  {
    key: "plWhiffCH",
    label: "CH Whiff%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plWhiffCHPitch,
  },
  {
    key: "plWhiffSP",
    label: "SP Whiff%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plWhiffSPPitch,
  },
  {
    key: "plWhiffOT",
    label: "OT Whiff%",
    align: "right",
    format: "pct",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plWhiffOTPitch,
  },
  ...buildPitchTypeResultColumnsForGroup(PITCH_TYPE_SHEET_RESULT_GROUPS[0]!),
  {
    key: "plBaaFB",
    label: pitchTypeBaaColumnLabel("FB"),
    align: "right",
    format: "avgPitchType",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plBaaFBPitch,
  },
  {
    key: "plBaaSI",
    label: pitchTypeBaaColumnLabel("SK"),
    align: "right",
    format: "avgPitchType",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plBaaSIPitch,
  },
  {
    key: "plBaaFC",
    label: pitchTypeBaaColumnLabel("CT"),
    align: "right",
    format: "avgPitchType",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plBaaFCPitch,
  },
  {
    key: "plBaaSL",
    label: pitchTypeBaaColumnLabel("SL"),
    align: "right",
    format: "avgPitchType",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plBaaSLPitch,
  },
  {
    key: "plBaaSW",
    label: pitchTypeBaaColumnLabel("SW"),
    align: "right",
    format: "avgPitchType",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plBaaSWPitch,
  },
  {
    key: "plBaaCB",
    label: pitchTypeBaaColumnLabel("CB"),
    align: "right",
    format: "avgPitchType",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plBaaCBPitch,
  },
  {
    key: "plBaaCH",
    label: pitchTypeBaaColumnLabel("CH"),
    align: "right",
    format: "avgPitchType",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plBaaCHPitch,
  },
  {
    key: "plBaaSP",
    label: pitchTypeBaaColumnLabel("SP"),
    align: "right",
    format: "avgPitchType",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plBaaSPPitch,
  },
  {
    key: "plBaaOT",
    label: pitchTypeBaaColumnLabel("OT"),
    align: "right",
    format: "avgPitchType",
    tooltip: PITCHING_STAT_HEADER_TOOLTIPS.plBaaOTPitch,
  },
  ...PITCH_TYPE_SHEET_RESULT_GROUPS.slice(1).flatMap((group) => buildPitchTypeResultColumnsForGroup(group)),
];

/** No bold “leader” styling — usage / swing context is ambiguous in a max/min sense. */
const PITCH_SHEET_PITCH_TYPE_NEUTRAL = new Set<PitchSortKey>([
  "ir",
  "plTyped",
  "plMixFB",
  "plMixSI",
  "plMixFC",
  "plMixSL",
  "plMixSW",
  "plMixCB",
  "plMixCH",
  "plMixSP",
  "plMixOT",
  "plSwFB",
  "plSwSI",
  "plSwFC",
  "plSwSL",
  "plSwSW",
  "plSwCB",
  "plSwCH",
  "plSwSP",
  "plSwOT",
  ...allPitchTypeResultSortKeys().filter((k) => !k.startsWith("plK")),
]);

const PITCH_TYPE_K_SORT_KEYS = new Set<PitchSortKey>(allPitchTypeResultSortKeys().filter((k) => k.startsWith("plK")));

const LOWER_BETTER = new Set<PitchSortKey>([
  "era",
  "fip",
  "fipMinus",
  "babip",
  "whip",
  "h",
  "r",
  "irs",
  "er",
  "hr",
  "bb",
  "hbp",
  "baa",
  "bb7",
  "h7",
  "hr7",
  "bbPct",
  "pPa",
  "e",
  "plBaaFB",
  "plBaaSI",
  "plBaaFC",
  "plBaaSL",
  "plBaaSW",
  "plBaaCB",
  "plBaaCH",
  "plBaaSP",
  "plBaaOT",
  "l",
]);

const HIGHER_BETTER = new Set<PitchSortKey>([
  "so",
  "w",
  "sv",
  "k7",
  "kPct",
  "whiffPct",
  "plWhiffFB",
  "plWhiffSI",
  "plWhiffFC",
  "plWhiffSL",
  "plWhiffSW",
  "plWhiffCB",
  "plWhiffCH",
  "plWhiffSP",
  "plWhiffOT",
  ...PITCH_TYPE_K_SORT_KEYS,
]);

function contactPitchBorderLeft(key: PitchSortKey): boolean {
  return key === "pPa" || key === "swingPct" || key === "gbPct";
}

function pitchTypePitchBorderLeft(key: PitchSortKey): boolean {
  return (
    key === "bf" ||
    key === "plMixFB" ||
    key === "plSwFB" ||
    key === "plWhiffFB" ||
    key === "plStrikeFB" ||
    key === "plBaaFB" ||
    key === "plKFB" ||
    key === "e"
  );
}

function pitchSheetHeaderBorderLeft(
  columnMode: PitchColumnMode,
  key: PitchSortKey,
  borderLeft: boolean | undefined,
  idx: number
): boolean {
  if (columnMode === "contact") return contactPitchBorderLeft(key) || borderLeft === true || idx === 0;
  if (columnMode === "pitchTypes") return pitchTypePitchBorderLeft(key) || idx === 0;
  return borderLeft === true || idx === 0;
}

const OVERALL_PER7: PitchSortKey[] = ["k7", "bb7", "h7", "hr7"];

const STICKY_LEAD = {
  rank: "sticky left-0 z-[100] isolate [transform:translateZ(0)] w-12 min-w-[3rem] shrink-0",
  player:
    "sticky left-12 z-[100] isolate [transform:translateZ(0)] w-[12rem] min-w-[12rem] max-w-[12rem] shrink-0",
  throws:
    "sticky left-[15rem] z-[100] isolate [transform:translateZ(0)] w-10 min-w-[2.5rem] max-w-[2.5rem] shrink-0 shadow-[2px_0_0_0_var(--border)]",
} as const;

const SCROLL_CELL_Z = "relative !z-0";

/** Full-width rule above team totals (`border-separate` tables don’t paint `<tr>` borders reliably). */
const TEAM_FOOTER_TOP_RULE =
  "border-t-[3px] border-[color-mix(in_srgb,var(--accent)_85%,var(--border)_15%)]";

/** Stat-group dividers on the team row (plain `--border` reads too dim next to accent totals). */
const TEAM_FOOTER_GROUP_LEFT =
  "border-l-2 border-[color-mix(in_srgb,var(--accent)_58%,var(--border)_42%)]";

const PA_NON_AB_RESULTS = new Set(["bb", "ibb", "hbp", "sac_fly", "sac", "sac_bunt"]);
const PA_HIT_RESULTS = new Set(["single", "double", "triple", "hr"]);

function paCountsAsAtBatAgainst(pa: PlateAppearance): boolean {
  return !PA_NON_AB_RESULTS.has(pa.result);
}

function buildPitchTypeCountStateRatesByPitcher(
  players: Player[],
  pas: PlateAppearance[] | undefined,
  pitchEvents: PitchEvent[] | undefined,
  splitView: PitchingSplitView,
  runnersFilter: StatsRunnersFilterKey,
  finalCountBucket: BattingFinalCountBucketKey | null,
  batterBatsById: Record<string, Bats | null | undefined> | undefined,
  venueFilter: StatsVenueFilter = "all",
  gameOurSideById?: ReturnType<typeof gameOurSideByIdFromGames>
): Record<string, Partial<PitchingRateLine>> {
  if (!pas || !pitchEvents || !finalCountBucket) return {};
  const [ballsNeed, strikesNeed] = finalCountBucket.split("-").map((n) => Number(n));
  if (!Number.isFinite(ballsNeed) || !Number.isFinite(strikesNeed)) return {};
  const playerIds = new Set(players.map((p) => p.id));
  const paById = new Map<string, PlateAppearance>();
  for (const pa of pas) {
    if (!pa.pitcher_id || !playerIds.has(pa.pitcher_id)) continue;
    const bats = (batterBatsById?.[pa.batter_id] ?? null) as Bats | null;
    if (splitView === "vsLHB" && bats !== "L") continue;
    if (splitView === "vsRHB" && bats !== "R") continue;
    if (runnersFilter === "basesEmpty" && !isBasesEmpty(pa.base_state)) continue;
    if (runnersFilter === "runnersOn" && !isRunnersOn(pa.base_state)) continue;
    if (runnersFilter === "risp" && !isRisp(pa.base_state)) continue;
    if (runnersFilter === "basesLoaded" && !isBasesLoaded(pa.base_state)) continue;
    if (!paMatchesStatsVenueFilter(pa, venueFilter, gameOurSideById)) continue;
    if (!pasMatchFinalCount(pa, ballsNeed, strikesNeed)) continue;
    paById.set(pa.id, pa);
  }

  type Agg = {
    typed: number;
    n: Record<string, number>;
    swings: Record<string, number>;
    whiffs: Record<string, number>;
    strikes: Record<string, number>;
    txAb: Record<string, number>;
    txH: Record<string, number>;
  };
  const mkAgg = (): Agg => ({
    typed: 0,
    n: {},
    swings: {},
    whiffs: {},
    strikes: {},
    txAb: {},
    txH: {},
  });
  const aggByPitcher: Record<string, Agg> = {};
  for (const e of pitchEvents) {
    if (e.balls_before !== ballsNeed || e.strikes_before !== strikesNeed) continue;
    const pa = paById.get(e.pa_id);
    if (!pa?.pitcher_id) continue;
    const bucket = normalizePitchTypeBucket(e.pitch_type);
    if (!bucket) continue;
    const key = bucket;
    const a = aggByPitcher[pa.pitcher_id] ?? mkAgg();
    a.typed += 1;
    a.n[key] = (a.n[key] ?? 0) + 1;
    if (pitchOutcomeStrikesThrownIncrement(e.outcome) > 0) {
      a.strikes[key] = (a.strikes[key] ?? 0) + 1;
    }
    if (pitchOutcomeIsSwing(e.outcome)) a.swings[key] = (a.swings[key] ?? 0) + 1;
    if (e.outcome === "swinging_strike") a.whiffs[key] = (a.whiffs[key] ?? 0) + 1;
    if (e.outcome === "in_play" && paCountsAsAtBatAgainst(pa)) {
      a.txAb[key] = (a.txAb[key] ?? 0) + 1;
      if (PA_HIT_RESULTS.has(pa.result)) a.txH[key] = (a.txH[key] ?? 0) + 1;
    }
    aggByPitcher[pa.pitcher_id] = a;
  }

  const map: Record<string, Partial<PitchingRateLine>> = {};
  const keyMap = [
    ["fastball", "FB"],
    ["sinker", "SK"],
    ["cutter", "CT"],
    ["slider", "SL"],
    ["sweeper", "SW"],
    ["curveball", "CB"],
    ["changeup", "CH"],
    ["splitter", "SP"],
    ["other", "OT"],
  ] as const;
  for (const [pid, a] of Object.entries(aggByPitcher)) {
    const r: Partial<PitchingRateLine> = { plTyped: a.typed };
    for (const [bucket, suf] of keyMap) {
      const n = a.n[bucket] ?? 0;
      const sw = a.swings[bucket] ?? 0;
      const wh = a.whiffs[bucket] ?? 0;
      const ab = a.txAb[bucket] ?? 0;
      const h = a.txH[bucket] ?? 0;
      const st = a.strikes[bucket] ?? 0;
      if (a.typed > 0) (r as Record<string, number>)[`plMix${suf}`] = n / a.typed;
      if (n > 0) {
        (r as Record<string, number>)[`plSw${suf}`] = sw / n;
        (r as Record<string, number>)[`plStrike${suf}`] = st / n;
      }
      if (sw > 0) (r as Record<string, number>)[`plWhiff${suf}`] = wh / sw;
      if (ab > 0) {
        (r as Record<string, number>)[`plTxAb${suf}`] = ab;
        (r as Record<string, number>)[`plTxH${suf}`] = h;
      }
    }
    map[pid] = r;
  }
  return map;
}

function stickyLeadRowBg(selected: boolean, index: number): string {
  const isEven = index % 2 === 0;
  const hoverMix = isEven
    ? "group-hover:bg-[color-mix(in_srgb,var(--accent)_12%,var(--bg-base))]"
    : "group-hover:bg-[color-mix(in_srgb,var(--accent)_12%,var(--bg-elevated))]";
  if (selected) {
    const selMix = isEven
      ? "bg-[color-mix(in_srgb,var(--accent)_18%,var(--bg-base))]"
      : "bg-[color-mix(in_srgb,var(--accent)_18%,var(--bg-elevated))]";
    return `${selMix} ${hoverMix}`;
  }
  const baseSolid = isEven ? "bg-[var(--bg-base)]" : "bg-[var(--bg-elevated)]";
  return `${baseSolid} ${hoverMix}`;
}

function formatEraLike(value: number): string {
  return fmtPitchDecimal(value, 2);
}

/** Opponent AVG — three decimals, batting-style (drop leading 0). */
function formatOppBattingAvg(stats: PitchingStats): string {
  if (stats.abAgainst < 1) return "—";
  return fmtDecimalNoLeadingZero(stats.h / stats.abAgainst, 3);
}

function pitchTypeBaaFromRates(
  rates: PitchingRateLine,
  abKey: keyof PitchingRateLine,
  hKey: keyof PitchingRateLine
): number | undefined {
  const ab = rates[abKey];
  const h = rates[hKey];
  const abN = typeof ab === "number" && !Number.isNaN(ab) ? ab : 0;
  const hN = typeof h === "number" && !Number.isNaN(h) ? h : 0;
  return abN >= 1 ? hN / abN : undefined;
}

function formatPitchTypeBaa(rate: number | undefined): string {
  if (rate === undefined) return "—";
  return fmtDecimalNoLeadingZero(rate, 3);
}

/** AB denominator for per–pitch-type AVG (for leader styling). */
const PITCH_BAA_AB_KEY: Partial<Record<PitchSortKey, keyof PitchingRateLine>> = {
  plBaaFB: "plTxAbFB",
  plBaaSI: "plTxAbSI",
  plBaaFC: "plTxAbFC",
  plBaaSL: "plTxAbSL",
  plBaaSW: "plTxAbSW",
  plBaaCB: "plTxAbCB",
  plBaaCH: "plTxAbCH",
  plBaaSP: "plTxAbSP",
  plBaaOT: "plTxAbOT",
};

function getPitchingLineForSheet(
  splits: Record<string, PitchingStatsWithSplits>,
  playerId: string,
  platoon: PitchingSplitView,
  venue: StatsVenueFilter,
  runners: StatsRunnersFilterKey
): PitchingStats | undefined {
  const s = splits[playerId];
  if (!s) return undefined;
  if (runners === "all") {
    if (venue === "home") return s.home ?? undefined;
    if (venue === "away") return s.away ?? undefined;
    if (platoon === "overall") return s.overall;
    if (platoon === "vsLHB") return s.vsLHB ?? undefined;
    return s.vsRHB ?? undefined;
  }
  if (venue !== "all") return undefined;
  const triple = s.runnerSituations?.[runners];
  if (!triple) return undefined;
  if (platoon === "overall") return triple.combined ?? undefined;
  if (platoon === "vsLHB") return triple.vsLHB ?? undefined;
  return triple.vsRHB ?? undefined;
}

function getPitchingFinalCountMapForSplit(
  splits: Record<string, PitchingStatsWithSplits>,
  playerId: string,
  split: PitchingSplitView,
  runners: StatsRunnersFilterKey
): Partial<Record<BattingFinalCountBucketKey, PitchingStats | null>> | undefined {
  if (runners !== "all") return undefined;
  const sfc = splits[playerId]?.statsByFinalCount;
  if (!sfc) return undefined;
  if (split === "overall") return sfc.overall;
  if (split === "vsLHB") return sfc.vsLHB;
  if (split === "vsRHB") return sfc.vsRHB;
  return undefined;
}

function getPitchingStatValue(stats: PitchingStats | undefined, key: PitchSortKey): number | undefined {
  if (!stats || key === "name") return undefined;
  switch (key) {
    case "g":
      return stats.g;
    case "gs":
      return stats.gs;
    case "ip":
      return stats.ip;
    case "h":
      return stats.h;
    case "baa":
      return stats.abAgainst >= 1 ? stats.h / stats.abAgainst : undefined;
    case "r":
      return stats.r;
    case "ir":
      return stats.ir;
    case "irs":
      return stats.irs;
    case "era":
      return stats.era;
    case "er":
      return stats.er;
    case "hr":
      return stats.hr;
    case "so":
      return stats.so;
    case "w":
      return stats.w;
    case "l":
      return stats.l;
    case "sv":
      return stats.sv;
    case "bb":
      return stats.bb;
    case "hbp":
      return stats.hbp;
    case "e":
      return stats.e ?? 0;
    case "fip":
      return stats.fip;
    case "fipMinus":
      return stats.fipMinus;
    case "babip":
      return stats.babip;
    case "kBbPct":
      return stats.rates.kBbPct ?? (stats.rates.pa > 0 ? stats.rates.kPct - stats.rates.bbPct : undefined);
    case "whip":
      return stats.whip;
    case "k7":
      return stats.rates.k7;
    case "bb7":
      return stats.rates.bb7;
    case "h7":
      return stats.rates.h7;
    case "hr7":
      return stats.rates.hr7;
    case "kPct":
      return stats.rates.kPct;
    case "bbPct":
      return stats.rates.bbPct;
    case "strikePct":
      return stats.rates.strikePct ?? undefined;
    case "fpsPct":
      return stats.rates.fpsPct ?? undefined;
    case "pPa":
      return stats.rates.pPa ?? undefined;
    case "bf":
      return stats.rates.pa;
    case "swingPct":
      return stats.rates.swingPct ?? undefined;
    case "whiffPct":
      return stats.rates.whiffPct ?? undefined;
    case "foulPct":
      return stats.rates.foulPct ?? undefined;
    case "gbPct":
      return stats.rates.gbPct ?? undefined;
    case "ldPct":
      return stats.rates.ldPct ?? undefined;
    case "fbPct":
      return stats.rates.fbPct ?? undefined;
    case "iffPct":
      return stats.rates.iffPct ?? undefined;
    case "plTyped":
      return stats.rates.plTyped ?? undefined;
    case "plMixFB":
      return stats.rates.plMixFB ?? undefined;
    case "plMixSI":
      return stats.rates.plMixSI ?? undefined;
    case "plMixFC":
      return stats.rates.plMixFC ?? undefined;
    case "plMixSL":
      return stats.rates.plMixSL ?? undefined;
    case "plMixSW":
      return stats.rates.plMixSW ?? undefined;
    case "plMixCB":
      return stats.rates.plMixCB ?? undefined;
    case "plMixCH":
      return stats.rates.plMixCH ?? undefined;
    case "plMixSP":
      return stats.rates.plMixSP ?? undefined;
    case "plMixOT":
      return stats.rates.plMixOT ?? undefined;
    case "plSwFB":
      return stats.rates.plSwFB ?? undefined;
    case "plSwSI":
      return stats.rates.plSwSI ?? undefined;
    case "plSwFC":
      return stats.rates.plSwFC ?? undefined;
    case "plSwSL":
      return stats.rates.plSwSL ?? undefined;
    case "plSwSW":
      return stats.rates.plSwSW ?? undefined;
    case "plSwCB":
      return stats.rates.plSwCB ?? undefined;
    case "plSwCH":
      return stats.rates.plSwCH ?? undefined;
    case "plSwSP":
      return stats.rates.plSwSP ?? undefined;
    case "plSwOT":
      return stats.rates.plSwOT ?? undefined;
    case "plWhiffFB":
      return stats.rates.plWhiffFB ?? undefined;
    case "plWhiffSI":
      return stats.rates.plWhiffSI ?? undefined;
    case "plWhiffFC":
      return stats.rates.plWhiffFC ?? undefined;
    case "plWhiffSL":
      return stats.rates.plWhiffSL ?? undefined;
    case "plWhiffSW":
      return stats.rates.plWhiffSW ?? undefined;
    case "plWhiffCB":
      return stats.rates.plWhiffCB ?? undefined;
    case "plWhiffCH":
      return stats.rates.plWhiffCH ?? undefined;
    case "plWhiffSP":
      return stats.rates.plWhiffSP ?? undefined;
    case "plWhiffOT":
      return stats.rates.plWhiffOT ?? undefined;
    case "plBaaFB":
      return pitchTypeBaaFromRates(stats.rates, "plTxAbFB", "plTxHFB");
    case "plBaaSI":
      return pitchTypeBaaFromRates(stats.rates, "plTxAbSI", "plTxHSI");
    case "plBaaFC":
      return pitchTypeBaaFromRates(stats.rates, "plTxAbFC", "plTxHFC");
    case "plBaaSL":
      return pitchTypeBaaFromRates(stats.rates, "plTxAbSL", "plTxHSL");
    case "plBaaSW":
      return pitchTypeBaaFromRates(stats.rates, "plTxAbSW", "plTxHSW");
    case "plBaaCB":
      return pitchTypeBaaFromRates(stats.rates, "plTxAbCB", "plTxHCB");
    case "plBaaCH":
      return pitchTypeBaaFromRates(stats.rates, "plTxAbCH", "plTxHCH");
    case "plBaaSP":
      return pitchTypeBaaFromRates(stats.rates, "plTxAbSP", "plTxHSP");
    case "plBaaOT":
      return pitchTypeBaaFromRates(stats.rates, "plTxAbOT", "plTxHOT");
    default: {
      const parsed = parsePitchTypeResultSortKey(key);
      if (!parsed) return undefined;
      const flat = (stats.rates as unknown as Record<string, number | undefined>)[key];
      if (typeof flat === "number" && !Number.isNaN(flat)) return flat;
      return pitchTypeProfileRate(stats.rates, parsed.bucket, parsed.field);
    }
  }
}

function getSortValue(stats: PitchingStats | undefined, key: PitchSortKey): number {
  if (key === "name") return 0;
  if (!stats) return key === "ip" ? -1 : 0;
  if (key === "ip") return stats.ip;
  const n = getPitchingStatValue(stats, key);
  return n ?? -1;
}

function displayCell(stats: PitchingStats | undefined, key: PitchSortKey, format: ColFormat): string {
  if (!stats) return "—";
  if (key === "name") return "";
  if (key === "ip") return stats.ipDisplay;
  if (format === "era") {
    const v = getPitchingStatValue(stats, key);
    if (v === undefined) return "—";
    if ((key === "era" || key === "fip" || key === "whip") && stats.ip <= 0) return "—";
    return formatEraLike(v);
  }
  if (format === "rate7") {
    const v = getPitchingStatValue(stats, key);
    if (v === undefined) return "—";
    if (OVERALL_PER7.includes(key) && stats.ip <= 0) return "—";
    return formatEraLike(v);
  }
  if (format === "pct") {
    const v = getPitchingStatValue(stats, key);
    if (v === undefined) return "—";
    return `${(v * 100).toFixed(1)}%`;
  }
  if (format === "pPa") {
    const p = stats.rates.pPa;
    if (p == null || Number.isNaN(p)) return "—";
    return fmtPitchDecimal(p, 2);
  }
  if (format === "avgAgainst") {
    return formatOppBattingAvg(stats);
  }
  if (format === "avgPitchType") {
    return formatPitchTypeBaa(getPitchingStatValue(stats, key));
  }
  const n = getPitchingStatValue(stats, key);
  if (n === undefined) return "—";
  return String(n);
}

function LeaderStat({ children, show }: { children: ReactNode; show: boolean }) {
  return show ? <span className="font-bold italic">{children}</span> : <>{children}</>;
}

function isLeaderMatch(key: PitchSortKey, val: number | undefined, best: number | undefined): boolean {
  if (val === undefined || best === undefined) return false;
  if (Number.isNaN(val) || Number.isNaN(best)) return false;
  return Math.abs(val - best) <= 1e-6;
}

/** Opponent + batter (opposition hitter) filters — mirrors batting sheet Opponent / Pitcher. */
export interface PitchingMatchupToolbarConfig {
  opponents: { key: string; label: string }[];
  battersByOpponent: Record<string, { id: string; name: string }[]>;
  opponentKey: string;
  batterId: string;
  onOpponentChange: (opponentKey: string) => void;
  onBatterChange: (batterId: string) => void;
  /** When set, the Opponent dropdown is hidden and this flat list is used (e.g. your batters vs this opponent). */
  battersFlat?: { id: string; name: string }[];
}

export interface PitchingStatsSheetProps {
  players?: Player[];
  pitchingStatsWithSplits?: Record<string, PitchingStatsWithSplits>;
  heading?: string;
  subheading?: string;
  toolbarEnd?: ReactNode;
  /** Shown beside the search field on the same row (e.g. reset URL filters). */
  sampleToolbarEnd?: ReactNode;
  matchupToolbar?: PitchingMatchupToolbarConfig;
  /** When true (e.g. specific batter selected), platoon split resets to Overall and is disabled. */
  splitDisabled?: boolean;
  finalCountBucket?: BattingFinalCountBucketKey | null;
  onFinalCountBucketChange?: (v: BattingFinalCountBucketKey | null) => void;
  runnersFilter?: StatsRunnersFilterKey;
  onRunnersFilterChange?: (v: StatsRunnersFilterKey) => void;
  venueFilter?: StatsVenueFilter;
  onVenueFilterChange?: (v: StatsVenueFilter) => void;
  /** With `onSplitViewChange`, platoon split is controlled by the parent. */
  splitView?: PitchingSplitView;
  onSplitViewChange?: (v: PitchingSplitView) => void;
  /** `grouped`: filter card. `section`: table only (parent supplies filters / locked slice). */
  toolbarVariant?: "default" | "grouped" | "section";
  /** When set, split/runners/venue/count/columns are fixed and hidden from the toolbar. */
  lockedSplitView?: PitchingSplitView;
  lockedRunnersFilter?: StatsRunnersFilterKey;
  lockedVenueFilter?: StatsVenueFilter;
  lockedFinalCountBucket?: BattingFinalCountBucketKey | null;
  lockedColumnMode?: PitchColumnMode;
  /** Shared search from the team stats page (all sections). */
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
  /** Hide the footnote under final-count / discipline filters (section parent may explain once). */
  hideFilterFootnote?: boolean;
  /** Player name link target (default: analyst roster profile). */
  playerProfileHref?: (playerId: string) => string;
  /** Optional PA/pitch-event scope for count-state pitch-type context. */
  pas?: PlateAppearance[];
  pitchEvents?: PitchEvent[];
  batterBatsById?: Record<string, Bats | null | undefined>;
  /** Games where each pitcher was listed as starting pitcher (for G/GS on live-filtered samples). */
  starterGameIdsByPlayer?: Record<string, string[]>;
  /** Games in the current sample (for home/away split live filters). */
  games?: Pick<Game, "id" | "our_side">[];
}

export function PitchingStatsSheet({
  players = [],
  pitchingStatsWithSplits = {},
  heading,
  subheading,
  toolbarEnd,
  sampleToolbarEnd,
  matchupToolbar,
  splitDisabled = false,
  finalCountBucket: finalCountBucketProp,
  onFinalCountBucketChange,
  runnersFilter: runnersFilterProp,
  onRunnersFilterChange,
  venueFilter: venueFilterProp,
  onVenueFilterChange,
  splitView: splitViewProp,
  onSplitViewChange,
  toolbarVariant = "default",
  lockedSplitView,
  lockedRunnersFilter,
  lockedVenueFilter,
  lockedFinalCountBucket,
  lockedColumnMode,
  searchQuery: searchQueryProp,
  onSearchQueryChange,
  hideFilterFootnote = false,
  playerProfileHref = analystPlayerProfileHref,
  pas,
  pitchEvents,
  batterBatsById,
  starterGameIdsByPlayer = {},
  games,
}: PitchingStatsSheetProps) {
  const league = useLeagueConstants();
  const [searchInternal, setSearchInternal] = useState("");
  const searchControlled = onSearchQueryChange != null;
  const search = searchControlled ? (searchQueryProp ?? "") : searchInternal;
  const setSearch = (v: string) => {
    if (searchControlled) onSearchQueryChange(v);
    else setSearchInternal(v);
  };
  const [splitViewInternal, setSplitViewInternal] = useState<PitchingSplitView>("overall");
  const splitControlled = onSplitViewChange != null;
  const splitView = splitControlled ? (splitViewProp ?? "overall") : splitViewInternal;
  const setSplitView = (v: PitchingSplitView) => {
    if (splitControlled) onSplitViewChange(v);
    else setSplitViewInternal(v);
  };
  const [runnersFilterInternal, setRunnersFilterInternal] = useState<StatsRunnersFilterKey>("all");
  const runnersControlled = onRunnersFilterChange != null;
  const runnersFilter = runnersControlled ? (runnersFilterProp ?? "all") : runnersFilterInternal;
  const setRunnersFilter = (v: StatsRunnersFilterKey) => {
    if (runnersControlled) onRunnersFilterChange(v);
    else setRunnersFilterInternal(v);
  };
  const [venueFilterInternal, setVenueFilterInternal] = useState<StatsVenueFilter>("all");
  const venueControlled = onVenueFilterChange != null;
  const venueFilter = venueControlled ? (venueFilterProp ?? "all") : venueFilterInternal;
  const setVenueFilter = (v: StatsVenueFilter) => {
    if (venueControlled) onVenueFilterChange(v);
    else setVenueFilterInternal(v);
  };
  const [columnMode, setColumnMode] = useState<PitchColumnMode>("standard");
  const [finalCountBucketInternal, setFinalCountBucketInternal] = useState<BattingFinalCountBucketKey | null>(null);
  const finalCountControlled = onFinalCountBucketChange != null;
  const finalCountBucket = finalCountControlled ? (finalCountBucketProp ?? null) : finalCountBucketInternal;
  const setFinalCountBucket = (v: BattingFinalCountBucketKey | null) => {
    if (finalCountControlled) onFinalCountBucketChange(v);
    else setFinalCountBucketInternal(v);
  };
  const effectiveSplitView = lockedSplitView ?? splitView;
  const effectiveRunnersFilter = lockedRunnersFilter ?? runnersFilter;
  const effectiveVenueFilter = lockedVenueFilter ?? venueFilter;
  const effectiveFinalCountBucket =
    lockedFinalCountBucket !== undefined ? lockedFinalCountBucket : finalCountBucket;
  const effectiveColumnMode = lockedColumnMode ?? columnMode;

  // Splits disabled → force "overall". Own state is adjusted during render; a controlled
  // parent is notified from an effect (it cannot be updated while this component renders).
  if (splitDisabled && !splitControlled && splitViewInternal !== "overall") {
    setSplitViewInternal("overall");
  }
  useEffect(() => {
    if (splitDisabled && splitControlled && splitViewProp !== "overall") onSplitViewChange?.("overall");
  }, [splitDisabled, splitControlled, splitViewProp, onSplitViewChange]);

  const batterBatsMap = useMemo(() => {
    const m = new Map<string, Bats | null | undefined>();
    if (batterBatsById) {
      for (const [id, bats] of Object.entries(batterBatsById)) m.set(id, bats);
    }
    return m;
  }, [batterBatsById]);

  const [sortKey, setSortKey] = useState<PitchSortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);

  const displayColumns =
    effectiveColumnMode === "contact"
      ? CONTACT_PITCH_COLUMNS
      : effectiveColumnMode === "pitchTypes"
        ? PITCH_TYPE_PITCH_COLUMNS
        : effectiveColumnMode === "finalCount"
          ? FINAL_COUNT_PITCH_COLUMNS
          : COLUMNS;
  const countStateMode = effectiveColumnMode === "contact" || effectiveColumnMode === "pitchTypes";
  const countFilterLabel = countStateMode ? "Count state" : "Final count";
  const countFilterAria =
    effectiveColumnMode === "pitchTypes"
      ? "Filter pitch-type context to pitches thrown at this ball-strike count state"
      : effectiveColumnMode === "contact"
        ? "Filter discipline rates to pitches thrown at this ball-strike count state"
        : "Filter stats to plate appearances ending at this ball-strike count";
  const countFilterTitle =
    effectiveColumnMode === "pitchTypes"
      ? "In Pitch-type mode, usage/swing/whiff and per-type AVG use pitches thrown at this count state."
      : effectiveColumnMode === "contact"
        ? "In Discipline mode, Sw% / Whiff% / Foul% / BIP% use pitches thrown at this count state."
        : "Optional. When set, table uses only PAs whose saved final count matches (combines with Runners when both are set).";

  // New column set → reset sort (adjust state during render, not in an effect).
  const [sortColumnMode, setSortColumnMode] = useState(effectiveColumnMode);
  if (sortColumnMode !== effectiveColumnMode) {
    setSortColumnMode(effectiveColumnMode);
    setSortKey("name");
    setSortDir("asc");
  }

  const groupedFiltersSummary = useMemo(() => {
    const parts: string[] = [];
    if (effectiveVenueFilter !== "all") parts.push(STATS_VENUE_LABEL[effectiveVenueFilter]);
    if (effectiveRunnersFilter !== "all") parts.push(STATS_RUNNERS_LABEL[effectiveRunnersFilter]);
    if (effectiveFinalCountBucket) {
      const label = FINAL_COUNT_BUCKET_OPTIONS.find((o) => o.value === effectiveFinalCountBucket)?.label;
      if (label) parts.push(label);
    }
    if (matchupToolbar?.opponentKey) {
      const opp = matchupToolbar.opponents.find((o) => o.key === matchupToolbar.opponentKey);
      parts.push(opp ? `vs ${opp.label}` : "Opponent");
    }
    if (matchupToolbar?.batterId) parts.push("Batter");
    if (search.trim()) parts.push("Search");
    return parts.length > 0 ? parts.join(" · ") : null;
  }, [effectiveVenueFilter, effectiveRunnersFilter, effectiveFinalCountBucket, matchupToolbar, search]);

  const gameOurSideById = useMemo(
    () => (games?.length ? gameOurSideByIdFromGames(games) : new Map()),
    [games]
  );

  const countStateContactByPitcher = useMemo(
    () =>
      effectiveColumnMode === "contact" && effectiveFinalCountBucket != null
        ? buildCountStateContactByPitcher(
            players,
            pas,
            pitchEvents,
            effectiveSplitView,
            effectiveRunnersFilter,
            effectiveFinalCountBucket,
            batterBatsById,
            countStatePaQualificationForRunnersFilter(effectiveRunnersFilter),
            effectiveVenueFilter,
            gameOurSideById.size ? gameOurSideById : undefined
          )
        : {},
    [
      effectiveColumnMode,
      effectiveFinalCountBucket,
      players,
      pas,
      pitchEvents,
      effectiveSplitView,
      effectiveRunnersFilter,
      effectiveVenueFilter,
      batterBatsById,
      gameOurSideById,
    ]
  );

  const pitchTypeCountStateRatesByPitcher = useMemo(
    () =>
      effectiveColumnMode === "pitchTypes" && effectiveFinalCountBucket != null
        ? buildPitchTypeCountStateRatesByPitcher(
            players,
            pas,
            pitchEvents,
            effectiveSplitView,
            effectiveRunnersFilter,
            effectiveFinalCountBucket,
            batterBatsById,
            effectiveVenueFilter,
            gameOurSideById.size ? gameOurSideById : undefined
          )
        : {},
    [
      effectiveColumnMode,
      effectiveFinalCountBucket,
      players,
      pas,
      pitchEvents,
      effectiveSplitView,
      effectiveRunnersFilter,
      effectiveVenueFilter,
      batterBatsById,
      gameOurSideById,
    ]
  );

  const initialPitchingStats = useMemo(() => {
    const out: Record<string, PitchingStats> = {};
    const usesVenueFilter = effectiveVenueFilter !== "all";
    const needsLiveFilter =
      pas != null &&
      pas.length > 0 &&
      (effectiveRunnersFilter !== "all" ||
        effectiveFinalCountBucket != null ||
        (usesVenueFilter && effectiveSplitView !== "overall"));
    for (const p of players) {
      let s: PitchingStats | undefined;
      if (effectiveFinalCountBucket != null) {
        if (needsLiveFilter) {
          const starters = new Set(starterGameIdsByPlayer[p.id] ?? []);
          s = applyLeague(pitchingStatsForSheetLiveFilters(
            p.id,
            pas,
            effectiveSplitView,
            effectiveVenueFilter,
            effectiveRunnersFilter,
            effectiveFinalCountBucket,
            starters,
            batterBatsMap,
            pitchEvents,
            gameOurSideById.size ? gameOurSideById : undefined
          ), league);
        } else {
          const map = getPitchingFinalCountMapForSplit(
            pitchingStatsWithSplits,
            p.id,
            effectiveSplitView,
            effectiveRunnersFilter
          );
          s = map?.[effectiveFinalCountBucket] ?? undefined;
        }
        if (s && effectiveColumnMode === "pitchTypes") {
          const countRates = pitchTypeCountStateRatesByPitcher[p.id];
          if (countRates) {
            s = {
              ...s,
              rates: {
                ...s.rates,
                ...countRates,
                plBuckets: undefined,
                plBucketCounts: undefined,
              },
            };
          }
        }
        if (s && effectiveColumnMode === "contact") {
          s = applyCountStateContactToPitchingStats(s, countStateContactByPitcher[p.id]);
        }
      } else if (needsLiveFilter) {
        const starters = new Set(starterGameIdsByPlayer[p.id] ?? []);
        s = applyLeague(pitchingStatsForSheetLiveFilters(
          p.id,
          pas!,
          effectiveSplitView,
          effectiveVenueFilter,
          effectiveRunnersFilter,
          null,
          starters,
          batterBatsMap,
          pitchEvents,
          gameOurSideById.size ? gameOurSideById : undefined
        ), league);
      } else {
        s = getPitchingLineForSheet(
          pitchingStatsWithSplits,
          p.id,
          effectiveSplitView,
          effectiveVenueFilter,
          effectiveRunnersFilter
        );
      }
      if (s) out[p.id] = s;
    }
    return out;
  }, [league, players, pitchingStatsWithSplits, effectiveSplitView, effectiveVenueFilter, effectiveFinalCountBucket, effectiveRunnersFilter, effectiveColumnMode, pitchTypeCountStateRatesByPitcher, countStateContactByPitcher, pas, pitchEvents, batterBatsMap, starterGameIdsByPlayer, gameOurSideById]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return players;
    return players.filter((p) => p.name.toLowerCase().includes(q));
  }, [players, search]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      if (sortKey === "name") {
        const cmp = comparePlayersByLastNameThenFull(a, b);
        return sortDir === "asc" ? cmp : -cmp;
      }
      const sa = initialPitchingStats[a.id];
      const sb = initialPitchingStats[b.id];
      const va = getSortValue(sa, sortKey);
      const vb = getSortValue(sb, sortKey);
      const cmp = va - vb;
      const diff = sortDir === "asc" ? cmp : -cmp;
      if (diff !== 0) return diff;
      return comparePlayersByLastNameThenFull(a, b);
    });
  }, [filtered, initialPitchingStats, sortKey, sortDir]);

  const teamColumnBest = useMemo(() => {
    const keys = displayColumns.filter((c) => c.key !== "name").map((c) => c.key);
    const best: Partial<Record<PitchSortKey, number>> = {};
    for (const key of keys) {
      if (PITCH_SHEET_PITCH_TYPE_NEUTRAL.has(key)) continue;
      const vals: number[] = [];
      for (const p of filtered) {
        const s = initialPitchingStats[p.id];
        const n = getPitchingStatValue(s, key);
        if (n === undefined || Number.isNaN(n)) continue;
        if ((key === "era" || key === "fip" || key === "whip") && s && s.ip <= 0) continue;
        if (OVERALL_PER7.includes(key) && s && s.ip <= 0) continue;
        if (key === "baa" && s && s.abAgainst < 1) continue;
        vals.push(n);
      }
      if (vals.length === 0) continue;
      if (HIGHER_BETTER.has(key)) {
        best[key] = Math.max(...vals);
      } else if (LOWER_BETTER.has(key)) {
        best[key] = Math.min(...vals);
      } else {
        best[key] = Math.max(...vals);
      }
    }
    return best;
  }, [filtered, initialPitchingStats, displayColumns]);

  const pitchingTeamLine = useMemo(() => {
    const lines = filtered
      .map((p) => initialPitchingStats[p.id])
      .filter((s): s is PitchingStats => s != null);
    return applyLeague(aggregatePitchingTeamLine(lines), league);
  }, [league, filtered, initialPitchingStats]);

  const handleSort = (key: PitchSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      if (key === "name") {
        setSortDir("asc");
      } else if (HIGHER_BETTER.has(key)) {
        setSortDir("desc");
      } else {
        setSortDir(LOWER_BETTER.has(key) ? "asc" : "desc");
      }
    }
  };

  const isL = (key: PitchSortKey, s: PitchingStats | undefined) => {
    if (key === "name" || PITCH_SHEET_PITCH_TYPE_NEUTRAL.has(key)) return false;
    const val = getPitchingStatValue(s, key);
    const b = teamColumnBest[key];
    if (val === undefined || b === undefined) return false;
    if ((key === "era" || key === "fip" || key === "whip") && s && s.ip <= 0) return false;
    if (OVERALL_PER7.includes(key) && s && s.ip <= 0) return false;
    if (key === "baa" && s && s.abAgainst < 1) return false;
    const baaAbK = PITCH_BAA_AB_KEY[key];
    if (baaAbK && s) {
      const ab = s.rates[baaAbK];
      if (typeof ab !== "number" || ab < 1) return false;
    }
    return isLeaderMatch(key, val, b);
  };

  return (
    <div className="space-y-4">
      {(heading || subheading) && (
        <div>
          {heading && (
            <h2 className="font-display text-lg font-semibold tracking-tight text-[var(--text)]">{heading}</h2>
          )}
          {subheading && <p className="mt-1 text-sm text-[var(--text-muted)]">{subheading}</p>}
        </div>
      )}

      {toolbarVariant === "section" ? null : toolbarVariant === "grouped" ? (
        <div className="flex flex-col gap-3">
          <GroupedStatsFiltersPanel activeSummary={groupedFiltersSummary}>
            <div
              className={`grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3 ${
                matchupToolbar
                  ? "xl:grid-cols-4 2xl:grid-cols-5 min-[1800px]:grid-cols-6"
                  : "xl:grid-cols-4 2xl:grid-cols-5"
              }`}
            >
                <div className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Split
                  </span>
                  <select
                    value={splitView}
                    onChange={(e) => setSplitView(e.target.value as PitchingSplitView)}
                    disabled={splitDisabled}
                    title={
                      splitDisabled
                        ? "Platoon split is off while a specific batter is selected."
                        : undefined
                    }
                    className="w-full min-w-0 rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label="Pitching split view"
                  >
                    <option value="overall">Overall</option>
                    <option value="vsLHB">vs LHB</option>
                    <option value="vsRHB">vs RHB</option>
                  </select>
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Venue
                  </span>
                  <StatsVenueFilterSelect
                    value={venueFilter}
                    onChange={setVenueFilter}
                    className="w-full min-w-0 rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Runners
                  </span>
                  <StatsRunnersFilterSelect
                    value={runnersFilter}
                    onChange={setRunnersFilter}
                    className="w-full min-w-0 rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    {countFilterLabel}
                  </span>
                  <select
                    value={finalCountBucket ?? ""}
                    onChange={(e) => {
                      const v = e.target.value;
                      setFinalCountBucket(v === "" ? null : (v as BattingFinalCountBucketKey));
                    }}
                    className="w-full min-w-0 rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label={countFilterAria}
                    title={countFilterTitle}
                  >
                    <option value="">All PAs</option>
                    {FINAL_COUNT_BUCKET_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                {matchupToolbar ? (
                  <>
                    {matchupToolbar.battersFlat === undefined ? (
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                          Opponent
                        </span>
                        <select
                          value={matchupToolbar.opponentKey}
                          onChange={(e) => {
                            const v = e.target.value;
                            matchupToolbar.onOpponentChange(v);
                            matchupToolbar.onBatterChange("");
                          }}
                          className="w-full min-w-0 rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                          aria-label="Filter by opponent"
                        >
                          <option value="">All opponents</option>
                          {matchupToolbar.opponents.map((o) => (
                            <option key={o.key} value={o.key}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Batter
                      </span>
                      <select
                        value={matchupToolbar.batterId}
                        onChange={(e) => matchupToolbar.onBatterChange(e.target.value)}
                        disabled={matchupToolbar.battersFlat === undefined ? !matchupToolbar.opponentKey : false}
                        className="w-full min-w-0 rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                        aria-label={
                          matchupToolbar.battersFlat !== undefined
                            ? "Filter by batter (lineup side)"
                            : "Filter by opposing batter"
                        }
                      >
                        <option value="">
                          {matchupToolbar.battersFlat !== undefined
                            ? "All batters"
                            : matchupToolbar.opponentKey
                              ? "All batters"
                              : "Choose opponent first"}
                        </option>
                        {(matchupToolbar.battersFlat ??
                          matchupToolbar.battersByOpponent[matchupToolbar.opponentKey] ??
                          []
                        ).map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                ) : null}
              <div
                className={`col-span-full grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3 ${
                  matchupToolbar
                    ? "xl:grid-cols-4 2xl:grid-cols-5 min-[1800px]:grid-cols-6"
                    : "xl:grid-cols-4 2xl:grid-cols-5"
                }`}
              >
                <div className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Columns
                  </span>
                  <select
                    value={columnMode}
                    onChange={(e) => setColumnMode(e.target.value as PitchColumnMode)}
                    className="w-full min-w-0 rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-2 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                    aria-label="Pitching stat column set"
                  >
                    <option value="standard">Standard</option>
                    <option value="contact">Discipline &amp; BIP</option>
                    <option value="pitchTypes">{PITCH_TYPE_COLUMNS_MODE_LABEL}</option>
                  </select>
                </div>
                <div
                  className={`flex min-w-0 flex-col gap-1.5 ${
                    matchupToolbar
                      ? "sm:col-span-1 lg:col-span-2 xl:col-span-3 2xl:col-span-4 min-[1800px]:col-span-5"
                      : "sm:col-span-1 lg:col-span-2 xl:col-span-3 2xl:col-span-4"
                  }`}
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Search
                  </span>
                  <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end sm:gap-3 sm:justify-start">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Player name…"
                      className="w-full max-w-[16rem] rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    {sampleToolbarEnd ? <div className="shrink-0">{sampleToolbarEnd}</div> : null}
                  </div>
                </div>
              </div>
            </div>
          </GroupedStatsFiltersPanel>
          {toolbarEnd ? <div className="flex shrink-0 justify-end">{toolbarEnd}</div> : null}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <label className="flex min-w-0 items-center gap-2 text-sm text-white">
              <span className="shrink-0">Split</span>
              <select
                value={splitView}
                onChange={(e) => setSplitView(e.target.value as PitchingSplitView)}
                disabled={splitDisabled}
                title={
                  splitDisabled
                    ? "Platoon split is off while a specific batter is selected."
                    : undefined
                }
                className="max-w-[11rem] rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="Pitching split view"
              >
                <option value="overall">Overall</option>
                <option value="vsLHB">vs LHB</option>
                <option value="vsRHB">vs RHB</option>
              </select>
            </label>
            <label className="flex min-w-0 items-center gap-2 text-sm text-white">
              <span className="shrink-0">Venue</span>
              <StatsVenueFilterSelect
                value={venueFilter}
                onChange={setVenueFilter}
                className="max-w-[12rem] rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <label className="flex min-w-0 items-center gap-2 text-sm text-white">
              <span className="shrink-0">Runners</span>
              <StatsRunnersFilterSelect
                value={runnersFilter}
                onChange={setRunnersFilter}
                className="max-w-[12rem] rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <label className="flex min-w-0 items-center gap-2 text-sm text-white">
              <span className="shrink-0">Columns</span>
              <select
                value={columnMode}
                onChange={(e) => setColumnMode(e.target.value as PitchColumnMode)}
                className="max-w-[12rem] rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                aria-label="Pitching stat column set"
              >
                <option value="standard">Standard</option>
                <option value="contact">Discipline &amp; BIP</option>
                <option value="pitchTypes">{PITCH_TYPE_COLUMNS_MODE_LABEL}</option>
              </select>
            </label>
            <label className="flex min-w-0 items-center gap-2 text-sm text-white">
              <span className="shrink-0">{countFilterLabel}</span>
              <select
                value={finalCountBucket ?? ""}
                onChange={(e) => {
                  const v = e.target.value;
                  setFinalCountBucket(v === "" ? null : (v as BattingFinalCountBucketKey));
                }}
                className="max-w-[7.5rem] rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                aria-label={countFilterAria}
                title={countFilterTitle}
              >
                <option value="">All PAs</option>
                {FINAL_COUNT_BUCKET_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            {matchupToolbar ? (
              <>
                {matchupToolbar.battersFlat === undefined ? (
                  <label className="flex min-w-0 max-w-full items-center gap-2 text-sm text-white">
                    <span className="shrink-0">Opponent</span>
                    <select
                      value={matchupToolbar.opponentKey}
                      onChange={(e) => {
                        const v = e.target.value;
                        matchupToolbar.onOpponentChange(v);
                        matchupToolbar.onBatterChange("");
                      }}
                      className="min-w-0 max-w-[14rem] rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none"
                      aria-label="Filter by opponent"
                    >
                      <option value="">All opponents</option>
                      {matchupToolbar.opponents.map((o) => (
                        <option key={o.key} value={o.key}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <label className="flex min-w-0 max-w-full items-center gap-2 text-sm text-white">
                  <span className="shrink-0">Batter</span>
                  <select
                    value={matchupToolbar.batterId}
                    onChange={(e) => matchupToolbar.onBatterChange(e.target.value)}
                    disabled={matchupToolbar.battersFlat === undefined ? !matchupToolbar.opponentKey : false}
                    className="min-w-0 max-w-[14rem] rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-1.5 text-sm text-[var(--text)] focus:border-[var(--accent)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    aria-label={
                      matchupToolbar.battersFlat !== undefined
                        ? "Filter by batter (lineup side)"
                        : "Filter by opposing batter"
                    }
                  >
                        <option value="">
                          {matchupToolbar.battersFlat !== undefined
                            ? "All batters"
                            : matchupToolbar.opponentKey
                              ? "All batters"
                              : "Choose opponent first"}
                        </option>
                    {(matchupToolbar.battersFlat ??
                      matchupToolbar.battersByOpponent[matchupToolbar.opponentKey] ??
                      []
                    ).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : null}
            <label className="flex min-w-0 items-center gap-2 text-sm text-white">
              <span className="shrink-0">Search</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Player name…"
                className="min-w-[8rem] max-w-[16rem] rounded border border-[var(--border)] bg-[var(--bg-base)] px-3 py-1.5 text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
        </div>
        {toolbarEnd ? <div className="flex shrink-0 items-center">{toolbarEnd}</div> : null}
      </div>
      )}
      {!hideFilterFootnote && effectiveFinalCountBucket != null && (
        <p className="text-xs leading-snug text-[var(--text-muted)]">
          {effectiveColumnMode === "contact" ? (
            <>
              <strong className="font-medium text-[var(--text)]">Batters faced</strong> uses PAs that match
              Runners + saved final count <strong className="font-medium text-[var(--text)]">{effectiveFinalCountBucket}</strong> (same as
              Standard). Sw%, Whiff%, Foul%, GB/LD/FB/IFF%, and P/PA use{" "}
              <strong className="font-medium text-[var(--text)]">pitches at that count state</strong> on those PAs only.
            </>
          ) : countStateMode ? (
            <>
              Showing pitch-type context from <strong className="font-medium text-[var(--text)]">pitches thrown at count state</strong>{" "}
              <strong className="font-medium text-[var(--text)]">{effectiveFinalCountBucket}</strong> (after Split/Runners). Team row
              uses the same count-state denominator.
            </>
          ) : (
            <>
              Showing stats for PAs whose <strong className="font-medium text-[var(--text)]">saved final count</strong> is{" "}
              <strong className="font-medium text-[var(--text)]">{effectiveFinalCountBucket}</strong>
              {effectiveRunnersFilter !== "all" ? (
                <>
                  {" "}
                  with <strong className="font-medium text-[var(--text)]">{STATS_RUNNERS_LABEL[effectiveRunnersFilter]}</strong> (after
                  Split).
                </>
              ) : (
                <> (after Split).</>
              )}{" "}
              Clear Final count to return to all PAs.
            </>
          )}
        </p>
      )}

      {effectiveColumnMode === "pitchTypes" && toolbarVariant !== "section" && (
        <p className="text-xs leading-snug text-[var(--text-muted)]">{PITCH_TYPE_BAA_HELPER_TEXT}</p>
      )}

      <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
        <table className="stats-sheet-table w-full border-separate border-spacing-0 text-left text-sm">
          <thead>
            <tr className="bg-[var(--bg-elevated)]">
              <th
                className={`font-display border-b border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] ${STICKY_LEAD.rank}`}
                title={PITCHING_STAT_HEADER_TOOLTIPS.rank}
              >
                #
              </th>
              <th
                title={COLUMNS[0].tooltip}
                className={`font-display border-b border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent)] ${STICKY_LEAD.player} ${COLUMNS[0].align === "right" ? "text-right" : "text-left"} cursor-pointer select-none hover:opacity-85 ${sortKey === COLUMNS[0].key ? "font-bold" : ""}`}
                onClick={() => handleSort(COLUMNS[0].key)}
              >
                {COLUMNS[0].label}
                {sortKey === COLUMNS[0].key && (
                      <span className="ml-1 text-[var(--accent)]" aria-hidden>
                        {sortDir === "asc" ? "↑" : "↓"}
                      </span>
                    )}
                  </th>
                    <th
                      title={PITCHING_STAT_HEADER_TOOLTIPS.throws}
                className={`font-display border-b border-[var(--border)] bg-[var(--bg-elevated)] px-2 py-2 text-center text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] ${STICKY_LEAD.throws}`}
                    >
                T
                    </th>
              {displayColumns.slice(1).map(({ key, label, align, tooltip, borderLeft }, idx) => (
                <th
                  key={`${key}-${idx}`}
                    title={tooltip}
                  className={`border-b border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent)] ${SCROLL_CELL_Z} ${pitchSheetHeaderBorderLeft(effectiveColumnMode, key, borderLeft, idx) ? "border-l border-[var(--border)]" : ""} ${align === "right" ? "text-right" : "text-left"} cursor-pointer select-none hover:opacity-85 ${sortKey === key ? "font-bold" : ""}`}
                    onClick={() => handleSort(key)}
                  >
                    {label}
                    {sortKey === key && (
                      <span className="ml-1 text-[var(--accent)]" aria-hidden>
                        {sortDir === "asc" ? "↑" : "↓"}
                      </span>
                    )}
                  </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((player, index) => {
              const s = initialPitchingStats[player.id];
              return (
                <tr
                  key={player.id}
                  tabIndex={0}
                  onClick={() => setSelectedPlayerId((prev) => (prev === player.id ? null : player.id))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedPlayerId((prev) => (prev === player.id ? null : player.id));
                    }
                  }}
                  className={`group cursor-pointer transition-colors ${
                    selectedPlayerId === player.id
                      ? index % 2 === 0
                        ? "bg-[color-mix(in_srgb,var(--accent)_18%,var(--bg-base))]"
                        : "bg-[color-mix(in_srgb,var(--accent)_18%,var(--bg-elevated))]"
                      : index % 2 === 0
                        ? "bg-[var(--bg-base)] hover:bg-[color-mix(in_srgb,var(--accent)_12%,var(--bg-base))]"
                        : "bg-[var(--bg-elevated)] hover:bg-[color-mix(in_srgb,var(--accent)_12%,var(--bg-elevated))]"
                  }`}
                >
                  <td
                    className={`px-3 py-2 text-center text-[var(--text-muted)] tabular-nums ${STICKY_LEAD.rank} ${stickyLeadRowBg(selectedPlayerId === player.id, index)}`}
                  >
                    {index + 1}
                  </td>
                  <td
                    className={`min-w-0 px-3 py-2 font-medium text-[var(--text)] ${STICKY_LEAD.player} ${stickyLeadRowBg(selectedPlayerId === player.id, index)}`}
                  >
                    <Link
                      href={playerProfileHref(player.id)}
                      onClick={(e) => e.stopPropagation()}
                      className="block truncate text-[var(--accent)] hover:underline"
                      title={player.name}
                    >
                      {player.name}
                      {player.jersey && (
                        <span className="ml-1 text-[var(--text-muted)]">#{player.jersey}</span>
                      )}
                    </Link>
                  </td>
                  <td
                    className={`${STICKY_LEAD.throws} px-2 py-2 text-center text-[var(--text)] ${stickyLeadRowBg(selectedPlayerId === player.id, index)}`}
                  >
                    {player.throws != null ? THROWS_LABEL[player.throws] ?? player.throws : "—"}
                  </td>
                  {displayColumns.slice(1).map((col, idx) => (
                    <td
                      key={`${col.key}-${idx}`}
                      className={`${SCROLL_CELL_Z} px-3 py-2 text-right tabular-nums text-[var(--text)] ${pitchSheetHeaderBorderLeft(effectiveColumnMode, col.key, col.borderLeft, idx) ? "border-l border-[var(--border)]" : ""}`}
                    >
                      <LeaderStat show={isL(col.key, s)}>{displayCell(s, col.key, col.format)}</LeaderStat>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          {sorted.length > 0 && pitchingTeamLine ? (
            <tfoot>
              <tr className="font-semibold text-[var(--text)] [&_td]:py-2.5">
                <td
                  className={`${TEAM_FOOTER_TOP_RULE} bg-[var(--bg-elevated)] px-3 py-2 text-center text-[var(--text-muted)] tabular-nums ${STICKY_LEAD.rank}`}
                >
                  —
                </td>
                <td
                  className={`${TEAM_FOOTER_TOP_RULE} min-w-0 bg-[var(--bg-elevated)] px-3 py-2 font-display font-semibold text-[var(--text)] ${STICKY_LEAD.player}`}
                >
                  Team
                </td>
                <td
                  className={`${TEAM_FOOTER_TOP_RULE} ${STICKY_LEAD.throws} bg-[var(--bg-elevated)] px-2 py-2 text-center text-[var(--text-muted)]`}
                >
                  —
                </td>
                {displayColumns.slice(1).map((col, idx) => (
                  <td
                    key={`team-total-${col.key}-${idx}`}
                    className={`${TEAM_FOOTER_TOP_RULE} ${SCROLL_CELL_Z} bg-[var(--bg-elevated)] px-3 py-2 text-right tabular-nums font-semibold text-[var(--accent)] ${pitchSheetHeaderBorderLeft(effectiveColumnMode, col.key, col.borderLeft, idx) ? TEAM_FOOTER_GROUP_LEFT : ""}`}
                    title={
                      col.key === "g" || col.key === "gs"
                        ? "Team total not shown: summing each pitcher’s games does not equal team games played."
                        : undefined
                    }
                  >
                    {col.key === "g" || col.key === "gs"
                      ? "—"
                      : displayCell(pitchingTeamLine, col.key, col.format)}
                  </td>
                ))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>

      {sorted.length === 0 && (
        <p className="py-8 text-center text-sm text-[var(--text-muted)]">
          {search.trim() ? "No pitchers match your search." : "No pitchers on roster."}
        </p>
      )}
    </div>
  );
}
