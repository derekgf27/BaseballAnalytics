"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, Pencil } from "lucide-react";
import type { PitchTrackerPadHealthAlert } from "@/lib/record/pitchTrackerPadHealth";

export type ScoreboardBase = { occupied: boolean; name: string | null };

export interface RecordScoreboardBarProps {
  awayTeam: string;
  homeTeam: string;
  awayRuns: number;
  homeRuns: number;
  inning: number;
  half: "top" | "bottom";
  outs: number;
  balls: number;
  strikes: number;
  /** 1st, 2nd, 3rd */
  bases: [ScoreboardBase, ScoreboardBase, ScoreboardBase];
  batterLabel: string | null;
  /** Today's line, e.g. "1-3, K"; null before the first PA. */
  batterLine: string | null;
  pitcherLabel: string | null;
  pitchCount: number;
  strikeCount: number;
  /** Pitch tracker connection; null when no tracker is set up for this game. */
  padAlert: PitchTrackerPadHealthAlert | null;
  onChangePitcher: () => void;
  /** Inning / half / outs controls, shown when the situation editor is open. */
  situationEditor: ReactNode;
}

const PAD_DOT: Record<PitchTrackerPadHealthAlert["level"], string> = {
  success: "bg-[var(--success)]",
  info: "bg-sky-400",
  warning: "bg-amber-400",
  error: "bg-[var(--danger)]",
};

export function MiniDiamond({ bases }: { bases: RecordScoreboardBarProps["bases"] }) {
  // Squares rotated 45°: 2nd top, 1st right, 3rd left.
  const spots: [number, number][] = [
    [27, 17],
    [17, 7],
    [7, 17],
  ];
  const label = bases
    .map((b, i) => (b.occupied ? `${["1st", "2nd", "3rd"][i]}${b.name ? ` ${b.name}` : ""}` : null))
    .filter(Boolean)
    .join(", ");
  return (
    <svg viewBox="0 0 34 26" className="h-7 w-9 shrink-0" role="img" aria-label={label ? `Runners: ${label}` : "Bases empty"}>
      {spots.map(([x, y], i) => (
        <rect
          key={i}
          x={x - 4.5}
          y={y - 4.5}
          width={9}
          height={9}
          transform={`rotate(45 ${x} ${y})`}
          fill={bases[i]!.occupied ? "var(--accent)" : "transparent"}
          stroke={bases[i]!.occupied ? "var(--accent)" : "var(--text-muted)"}
          strokeWidth={1.5}
        />
      ))}
    </svg>
  );
}

export function OutDots({ outs }: { outs: number }) {
  return (
    <span className="flex items-center gap-1" role="img" aria-label={`${outs} out${outs === 1 ? "" : "s"}`}>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={`h-2.5 w-2.5 rounded-full border ${
            i < outs ? "border-[var(--accent)] bg-[var(--accent)]" : "border-[var(--text-muted)]"
          }`}
        />
      ))}
    </span>
  );
}

const DIVIDER = "hidden h-8 w-px shrink-0 bg-[var(--border)] sm:block";

/**
 * Sticky game situation: score, inning, outs, count, bases, batter and pitcher. The inning, half
 * and outs update on save, so their controls sit behind "Edit" for corrections.
 */
export function RecordScoreboardBar(props: RecordScoreboardBarProps) {
  const [panel, setPanel] = useState<"situation" | "pad" | null>(null);
  const toggle = (p: "situation" | "pad") => setPanel((cur) => (cur === p ? null : p));
  const { padAlert } = props;
  const strikePct = props.pitchCount > 0 ? Math.round((props.strikeCount / props.pitchCount) * 100) : null;
  const battingAway = props.half === "top";

  return (
    <div className="sticky top-0 z-30 -mx-1 rounded-b-xl border-b border-[var(--border)] bg-[var(--bg-base)]/95 px-1 pb-2 pt-1 backdrop-blur-md">
      <div className="card-tech flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-3 py-2">
        <div className="flex items-center gap-3 tabular-nums">
          <div className="text-sm leading-tight">
            <p className={battingAway ? "font-semibold text-[var(--text)]" : "text-[var(--text-muted)]"}>
              {props.awayTeam} <span className="font-mono font-bold">{props.awayRuns}</span>
            </p>
            <p className={!battingAway ? "font-semibold text-[var(--text)]" : "text-[var(--text-muted)]"}>
              {props.homeTeam} <span className="font-mono font-bold">{props.homeRuns}</span>
            </p>
          </div>
        </div>

        <span className={DIVIDER} aria-hidden />

        <div className="flex items-center gap-3">
          <span className="font-mono text-lg font-bold text-[var(--text)]" aria-label={`${props.half} of inning ${props.inning}`}>
            {props.half === "top" ? "▲" : "▼"}
            {props.inning}
          </span>
          <OutDots outs={props.outs} />
          <span
            className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-lg font-bold tabular-nums text-[var(--accent)]"
            aria-label={`Count ${props.balls} balls, ${props.strikes} strikes`}
          >
            {props.balls}–{props.strikes}
          </span>
          <MiniDiamond bases={props.bases} />
        </div>

        <span className={DIVIDER} aria-hidden />

        <div className="flex min-w-[16rem] flex-1 flex-wrap items-center gap-x-6 gap-y-1 text-sm leading-tight">
          <p className="min-w-0 max-w-full truncate">
            <span className="text-[var(--text-muted)]">AB </span>
            <span className="font-semibold text-[var(--text)]">{props.batterLabel ?? "—"}</span>
            <span className="text-[var(--text-muted)]"> · {props.batterLine ?? "first PA"}</span>
          </p>
          <p className="min-w-0 max-w-full truncate">
            <span className="text-[var(--text-muted)]">P </span>
            <button
              type="button"
              onClick={props.onChangePitcher}
              className="font-semibold text-[var(--text)] underline decoration-dotted decoration-[var(--text-muted)] underline-offset-2 hover:text-[var(--accent)]"
              title="Change pitcher"
            >
              {props.pitcherLabel ?? "Pick pitcher"}
            </button>
            <span className="text-[var(--text-muted)]">
              {" "}
              · {props.pitchCount} {props.pitchCount === 1 ? "pitch" : "pitches"}
              {strikePct != null ? `, ${strikePct}% strikes` : ""}
            </span>
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {padAlert ? (
            <button
              type="button"
              onClick={() => toggle("pad")}
              aria-expanded={panel === "pad"}
              className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border)] px-2.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
              title={padAlert.title}
            >
              <span className={`h-2.5 w-2.5 rounded-full ${PAD_DOT[padAlert.level]}`} aria-hidden />
              Tracker
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => toggle("situation")}
            aria-expanded={panel === "situation"}
            className={`flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
              panel === "situation"
                ? "border-[var(--accent)] text-[var(--accent)]"
                : "border-[var(--border)] text-[var(--text)] hover:border-[var(--accent)]/60"
            }`}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            Edit
            <ChevronDown className={`h-3.5 w-3.5 transition ${panel === "situation" ? "rotate-180" : ""}`} aria-hidden />
          </button>
        </div>
      </div>

      {panel === "situation" ? (
        <div className="card-tech mt-2 rounded-xl border p-3">
          <p className="mb-2 text-xs text-[var(--text-muted)]">
            Inning, half and outs update when you save. Change them here only to fix a mistake.
          </p>
          {props.situationEditor}
        </div>
      ) : null}
      {panel === "pad" && padAlert ? (
        <div className="card-tech mt-2 rounded-xl border p-3 text-sm" role="status">
          <p className="font-semibold text-[var(--text)]">{padAlert.title}</p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">{padAlert.detail}</p>
        </div>
      ) : null}
    </div>
  );
}
