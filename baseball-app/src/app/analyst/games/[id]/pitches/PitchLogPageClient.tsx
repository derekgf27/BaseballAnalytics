"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { Check, Delete, RotateCcw, SkipForward } from "lucide-react";
import { MiniDiamond, OutDots } from "@/components/record/RecordScoreboardBar";
import { analystGameReviewHref } from "@/lib/analystRoutes";
import { countAfterPitch } from "@/lib/compute/pitchSequence";
import { matchupLabelUsFirst } from "@/lib/opponentUtils";
import {
  PITCH_TRACKER_TYPES,
  pitchTrackerAbbrev,
  pitchTrackerTypeChipClass,
  pitchTrackerTypeLabel,
} from "@/lib/pitchTrackerUi";
import { allowedNextOutcomes, pitchLogIsComplete, type LoggedPitch } from "@/lib/record/pitchLogForResult";
import type { Game, PAResult, PitchEvent, PitchOutcome, PitchTrackerPitchType, PlateAppearance, Player } from "@/lib/types";
import { savePaPitchLogAction } from "./actions";

const RESULT_LABEL: Record<PAResult, string> = {
  single: "Single",
  double: "Double",
  triple: "Triple",
  hr: "Home run",
  out: "Out",
  foul_out: "Foul out",
  bb: "Walk",
  ibb: "Intentional walk",
  hbp: "Hit by pitch",
  so: "Strikeout swinging",
  so_looking: "Strikeout looking",
  sac: "Sacrifice",
  sac_fly: "Sac fly",
  sac_bunt: "Sac bunt",
  gidp: "Ground into DP",
  fielders_choice: "Fielder's choice",
  other: "Other",
  reached_on_error: "Reached on error",
};

const OUTCOME_BUTTONS: { outcome: PitchOutcome; label: string; key: string; className: string }[] = [
  { outcome: "ball", label: "Ball", key: "B", className: "bg-[#1f6f43] text-white" },
  { outcome: "called_strike", label: "Called strike", key: "C", className: "bg-[#b42318] text-white" },
  { outcome: "swinging_strike", label: "Swinging strike", key: "S", className: "bg-[#c2410c] text-white" },
  { outcome: "foul", label: "Foul", key: "F", className: "bg-[#a16207] text-white" },
  { outcome: "in_play", label: "In play", key: "X", className: "bg-[#1d4ed8] text-white" },
  { outcome: "hbp", label: "Hit by pitch", key: "H", className: "bg-[#6d28d9] text-white" },
];

const OUTCOME_SHORT: Record<string, string> = {
  ball: "B",
  called_strike: "CS",
  swinging_strike: "SW",
  foul: "F",
  in_play: "X",
  hbp: "HBP",
};

function eventsToPitches(events: PitchEvent[]): Record<string, LoggedPitch[]> {
  const out: Record<string, LoggedPitch[]> = {};
  for (const e of [...events].sort((a, b) => a.pitch_index - b.pitch_index)) {
    (out[e.pa_id] ??= []).push({ outcome: e.outcome, pitch_type: e.pitch_type ?? null });
  }
  return out;
}

function countOf(pitches: readonly LoggedPitch[]) {
  let balls = 0;
  let strikes = 0;
  for (const p of pitches) ({ balls, strikes } = countAfterPitch(balls, strikes, p.outcome));
  return { balls: Math.min(balls, 4), strikes: Math.min(strikes, 3) };
}

const samePitches = (a: readonly LoggedPitch[], b: readonly LoggedPitch[]) =>
  a.length === b.length && a.every((p, i) => p.outcome === b[i]!.outcome && p.pitch_type === b[i]!.pitch_type);

export function PitchLogPageClient({
  game,
  pas: initialPas,
  initialEvents,
  players,
  canEdit,
}: {
  game: Game;
  pas: PlateAppearance[];
  initialEvents: PitchEvent[];
  players: Player[];
  canEdit: boolean;
}) {
  const [pas, setPas] = useState(initialPas);
  const [saved, setSaved] = useState<Record<string, LoggedPitch[]>>(() => eventsToPitches(initialEvents));
  const [idx, setIdx] = useState(() => Math.max(0, initialPas.findIndex((p) => !saved[p.id]?.length)));
  const [draft, setDraft] = useState<LoggedPitch[]>(() => saved[initialPas[idx]?.id ?? ""] ?? []);
  const [nextType, setNextType] = useState<PitchTrackerPitchType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const nameById = useMemo(() => new Map(players.map((p) => [p.id, p.name])), [players]);
  const pa = pas[idx] ?? null;
  const savedHere = pa ? (saved[pa.id] ?? []) : [];
  const dirty = !samePitches(draft, savedHere);
  const loggedCount = pas.filter((p) => saved[p.id]?.length).length;

  /** Runs before each PA (top = away batting). */
  const scoreBefore = useMemo(() => {
    const out: { away: number; home: number }[] = [];
    const total = { away: 0, home: 0 };
    for (const p of pas) {
      out.push({ ...total });
      const runs = p.runs_scored_player_ids?.length ?? 0;
      if (p.inning_half === "bottom") total.home += runs;
      else total.away += runs;
    }
    return out;
  }, [pas]);

  const goTo = useCallback(
    (i: number) => {
      if (i < 0 || i >= pas.length || i === idx) return;
      if (dirty && !window.confirm("Discard the pitches you haven't saved for this plate appearance?")) return;
      setIdx(i);
      setDraft(saved[pas[i]!.id] ?? []);
      setNextType(null);
      setError(null);
    },
    [dirty, idx, pas, saved]
  );

  const allowed = useMemo(
    () => (pa ? allowedNextOutcomes(draft, pa.result) : new Set<PitchOutcome>()),
    [draft, pa]
  );
  const complete = pitchLogIsComplete(draft);
  const count = countOf(draft);

  const addPitch = useCallback(
    (outcome: PitchOutcome) => {
      if (!canEdit || !allowed.has(outcome)) return;
      setDraft((d) => [...d, { outcome, pitch_type: nextType }]);
      setNextType(null);
      setError(null);
    },
    [allowed, canEdit, nextType]
  );

  const save = useCallback(
    (advance: boolean) => {
      if (!pa || !canEdit || pending) return;
      const paId = pa.id;
      startTransition(async () => {
        const res = await savePaPitchLogAction(game.id, paId, draft);
        if (!res.ok) {
          setError(res.error);
          return;
        }
        const nextSaved = { ...saved, [paId]: eventsToPitches(res.events)[paId] ?? [] };
        setSaved(nextSaved);
        setPas((list) => list.map((p) => (p.id === paId ? res.pa : p)));
        setError(null);
        if (advance && idx < pas.length - 1) {
          setIdx(idx + 1);
          setDraft(nextSaved[pas[idx + 1]!.id] ?? []);
          setNextType(null);
        } else {
          setDraft(nextSaved[paId] ?? []);
        }
      });
    },
    [canEdit, draft, game.id, idx, pa, pas, pending, saved]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const button = OUTCOME_BUTTONS.find((b) => b.key.toLowerCase() === k);
      if (button) {
        e.preventDefault();
        addPitch(button.outcome);
      } else if (/^[0-9]$/.test(k)) {
        const type = PITCH_TRACKER_TYPES[k === "0" ? 9 : Number(k) - 1];
        if (type) setNextType((cur) => (cur === type ? null : type));
      } else if (e.key === "Backspace") {
        e.preventDefault();
        setDraft((d) => d.slice(0, -1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        save(true);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        goTo(idx + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        goTo(idx - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addPitch, goTo, idx, save]);

  const paLabel = (p: PlateAppearance) => nameById.get(p.batter_id) ?? "Unknown";
  const halfLabel = (p: PlateAppearance) => `${p.inning_half === "bottom" ? "Bot" : "Top"} ${p.inning}`;

  if (pas.length === 0) {
    return (
      <div className="card-tech p-6 text-[var(--text-muted)]">
        This game has no plate appearances yet.{" "}
        <Link href={analystGameReviewHref(game.id)} className="text-[var(--accent)] hover:underline">
          Back to review
        </Link>
      </div>
    );
  }

  const bases = pa
    ? ([0, 1, 2].map((i) => ({ occupied: pa.base_state[i] === "1", name: null })) as Parameters<
        typeof MiniDiamond
      >[0]["bases"])
    : ([
        { occupied: false, name: null },
        { occupied: false, name: null },
        { occupied: false, name: null },
      ] as Parameters<typeof MiniDiamond>[0]["bases"]);

  return (
    <div className="space-y-4 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-sm font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Log pitches
          </p>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--text)]">
            {matchupLabelUsFirst(game, true)}
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Results come from the official play-by-play; tap only what each pitch was.{" "}
            <Link href={analystGameReviewHref(game.id)} className="font-medium text-[var(--accent)] hover:underline">
              Back to review
            </Link>
          </p>
        </div>
        <p className="text-sm tabular-nums text-[var(--text-muted)]">
          {loggedCount} / {pas.length} plate appearances logged
        </p>
      </header>

      {!canEdit ? (
        <p className="rounded border border-[var(--border)] p-3 text-sm text-[var(--text-muted)]">
          Read-only: you can see logged pitches but not change them.
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] xl:grid-cols-[230px_minmax(0,1fr)_380px]">
        {/* PA list: a picker below xl, a column at xl */}
        <div className="xl:hidden md:col-span-2">
          <label className="sr-only" htmlFor="pa-picker">
            Plate appearance
          </label>
          <select
            id="pa-picker"
            className="w-full rounded border border-[var(--border)] bg-[var(--bg-elevated)] p-2 text-[var(--text)]"
            value={idx}
            onChange={(e) => goTo(Number(e.target.value))}
          >
            {pas.map((p, i) => (
              <option key={p.id} value={i}>
                {saved[p.id]?.length ? "✓ " : ""}
                {halfLabel(p)} · {paLabel(p)} · {RESULT_LABEL[p.result]}
              </option>
            ))}
          </select>
        </div>
        <nav
          aria-label="Plate appearances"
          className="card-tech hidden max-h-[calc(100vh-12rem)] overflow-y-auto p-1 xl:block"
        >
          <ol>
            {pas.map((p, i) => {
              const newHalf = i === 0 || pas[i - 1]!.inning !== p.inning || pas[i - 1]!.inning_half !== p.inning_half;
              return (
                <li key={p.id}>
                  {newHalf ? (
                    <p className="px-2 pt-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">
                      {halfLabel(p)}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    aria-current={i === idx ? "true" : undefined}
                    className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm ${
                      i === idx ? "bg-[var(--accent)]/15 text-[var(--text)]" : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
                    }`}
                  >
                    <span className="w-4 shrink-0">
                      {saved[p.id]?.length ? <Check className="h-4 w-4 text-[var(--success)]" aria-label="Logged" /> : null}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{paLabel(p)}</span>
                    <span className="shrink-0 text-xs">{RESULT_LABEL[p.result]}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* Current PA */}
        {pa ? (
          <section className="card-tech space-y-4 p-4" aria-label="Current plate appearance">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-display text-lg font-semibold tabular-nums text-[var(--text)]">
                {game.away_team} {scoreBefore[idx]!.away} – {scoreBefore[idx]!.home} {game.home_team}
              </span>
              <span className="text-sm font-medium text-[var(--text-muted)]">{halfLabel(pa)}</span>
              <MiniDiamond bases={bases} />
              <OutDots outs={pa.outs} />
            </div>
            <div>
              <p className="text-xl font-semibold text-[var(--text)]">{paLabel(pa)}</p>
              <p className="text-sm text-[var(--text-muted)]">
                vs {pa.pitcher_id ? (nameById.get(pa.pitcher_id) ?? "Unknown") : "Unknown pitcher"}
              </p>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
              <p className="text-sm text-[var(--text-muted)]">
                Official result:{" "}
                <span className="font-semibold text-[var(--text)]">{RESULT_LABEL[pa.result]}</span>
              </p>
              <p className="font-display text-3xl font-semibold tabular-nums text-[var(--text)]" aria-label="Count">
                {count.balls}-{count.strikes}
              </p>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">
                Pitches ({draft.length})
              </p>
              {draft.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">No pitches yet.</p>
              ) : (
                <ol className="flex flex-wrap gap-2">
                  {draft.map((p, i) => (
                    <li
                      key={i}
                      className={`flex items-center gap-1 rounded border px-2 py-1 text-sm font-semibold ${pitchTrackerTypeChipClass(
                        (p.pitch_type as PitchTrackerPitchType | null) ?? null
                      )}`}
                      title={`${i + 1}. ${pitchTrackerTypeLabel((p.pitch_type as PitchTrackerPitchType | null) ?? null)}`}
                    >
                      <span className="text-xs opacity-70">{i + 1}</span>
                      {OUTCOME_SHORT[p.outcome] ?? p.outcome}
                      {p.pitch_type ? (
                        <span className="text-xs">{pitchTrackerAbbrev(p.pitch_type as PitchTrackerPitchType)}</span>
                      ) : null}
                    </li>
                  ))}
                </ol>
              )}
              {!complete && draft.length > 0 ? (
                <p className="mt-2 text-xs text-[var(--text-faint)]">
                  The pitch that ends the at-bat (ball four, in play, HBP) is added on save if you leave it off.
                </p>
              ) : null}
            </div>

            {error ? (
              <p role="alert" className="rounded border border-[var(--danger)] p-2 text-sm text-[var(--danger)]">
                {error}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!canEdit || draft.length === 0}
                onClick={() => setDraft((d) => d.slice(0, -1))}
                className="flex min-h-11 items-center gap-1.5 rounded border border-[var(--border)] px-3 text-sm font-medium text-[var(--text)] disabled:opacity-40"
              >
                <Delete className="h-4 w-4" /> Undo
              </button>
              <button
                type="button"
                disabled={!canEdit || draft.length === 0}
                onClick={() => setDraft([])}
                className="flex min-h-11 items-center gap-1.5 rounded border border-[var(--border)] px-3 text-sm font-medium text-[var(--text)] disabled:opacity-40"
              >
                <RotateCcw className="h-4 w-4" /> Clear
              </button>
              {dirty ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraft(savedHere);
                    setError(null);
                  }}
                  className="min-h-11 rounded px-3 text-sm font-medium text-[var(--text-muted)] hover:underline"
                >
                  Revert to saved
                </button>
              ) : null}
            </div>
          </section>
        ) : null}

        {/* Pitch pad (right side for right-handed iPad use) */}
        <section className="card-tech space-y-4 p-4" aria-label="Pitch pad">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">
              Pitch type (optional)
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {PITCH_TRACKER_TYPES.map((t, i) => (
                <button
                  key={t}
                  type="button"
                  disabled={!canEdit}
                  aria-pressed={nextType === t}
                  onClick={() => setNextType((cur) => (cur === t ? null : t))}
                  title={`${pitchTrackerTypeLabel(t)} (${i === 9 ? 0 : i + 1})`}
                  className={`min-h-11 rounded border text-sm font-semibold transition ${
                    nextType === t
                      ? `${pitchTrackerTypeChipClass(t)} ring-2 ring-[var(--accent)]`
                      : "border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                  }`}
                >
                  {pitchTrackerAbbrev(t)}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {OUTCOME_BUTTONS.map((b) => (
              <button
                key={b.outcome}
                type="button"
                disabled={!canEdit || !allowed.has(b.outcome)}
                onClick={() => addPitch(b.outcome)}
                className={`flex min-h-16 flex-col items-center justify-center rounded-lg text-base font-semibold shadow-sm transition active:scale-[0.98] disabled:opacity-25 ${b.className}`}
              >
                {b.label}
                <span className="text-xs font-normal opacity-75">{b.key}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button
              type="button"
              disabled={!canEdit || pending || !dirty}
              onClick={() => save(true)}
              className="min-h-14 rounded-lg bg-[var(--accent)] text-base font-semibold text-[var(--bg-base)] disabled:opacity-40"
            >
              {pending ? "Saving…" : idx < pas.length - 1 ? "Save & next" : "Save"}
            </button>
            <button
              type="button"
              disabled={idx >= pas.length - 1}
              onClick={() => goTo(idx + 1)}
              className="flex min-h-14 items-center gap-1.5 rounded-lg border border-[var(--border)] px-4 text-sm font-medium text-[var(--text)] disabled:opacity-40"
            >
              <SkipForward className="h-4 w-4" /> Skip
            </button>
          </div>
          <p className="hidden text-xs text-[var(--text-faint)] md:block">
            Keys: B C S F X H for pitches, 1–9 and 0 for type, Backspace undo, Enter save, ↑ ↓ move.
          </p>
        </section>
      </div>
    </div>
  );
}
