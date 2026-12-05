"use client";

import { useEffect, useMemo, useState } from "react";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import {
  DndContext,
  DragOverlay,
  useDraggable,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useTouchOptimizedDndSensors } from "@/lib/dndTouchSensors";
import {
  isActiveRosterPlayer,
  isPitcherPlayer,
  playersForGameSideWhenNoLineup,
} from "@/lib/opponentUtils";
import type { UnavailableBySide } from "@/lib/record/recordUnavailablePlayers";
import type { Game, LineupSide, Player } from "@/lib/types";
import { comparePlayersByLastNameThenFull } from "@/lib/playerSort";
import { getPlayerPrimaryPosition } from "@/lib/playerRoster";

/** Field positions only — pitchers are set on the game, not in this modal. */
const LINEUP_POSITIONS = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"] as const;

const POSITION_UNASSIGNED = "";

function isLineupPosition(pos: string): pos is (typeof LINEUP_POSITIONS)[number] {
  return LINEUP_POSITIONS.includes(pos as (typeof LINEUP_POSITIONS)[number]);
}

type LineupSlotState = { player: Player | null; position: string };

function defaultPositionForPlayer(_p: Player | undefined): (typeof LINEUP_POSITIONS)[number] {
  return "DH";
}

function lineupToSlotsState(
  order: string[],
  positionByPlayerId: Record<string, string>,
  playerMap: Map<string, Player>
): LineupSlotState[] {
  const next: LineupSlotState[] = Array.from({ length: 9 }, () => ({
    player: null,
    position: LINEUP_POSITIONS[0],
  }));
  for (let i = 0; i < Math.min(9, order.length); i++) {
    const pid = order[i]!;
    const p = playerMap.get(pid);
    const raw = positionByPlayerId[pid];
    const pos =
      raw && isLineupPosition(raw) ? raw : defaultPositionForPlayer(p);
    next[i] = { player: p ?? null, position: pos };
  }
  return dedupeFilledPositions(next);
}

function dedupeFilledPositions(lineup: LineupSlotState[]): LineupSlotState[] {
  const used = new Set<string>();
  const out = lineup.map((s) => ({ ...s }));
  for (let i = 0; i < out.length; i++) {
    if (!out[i].player) continue;
    const pos = out[i].position;
    if (!isLineupPosition(pos)) continue;
    if (used.has(pos)) {
      const alt = LINEUP_POSITIONS.find((p) => !used.has(p));
      if (alt) out[i] = { ...out[i], position: alt };
    }
    used.add(out[i].position);
  }
  return out;
}

function hasDuplicatePositionsAmongFilled(lineup: LineupSlotState[]): boolean {
  const seen = new Set<string>();
  for (const s of lineup) {
    if (!s.player) continue;
    if (!isLineupPosition(s.position)) continue;
    if (seen.has(s.position)) return true;
    seen.add(s.position);
  }
  return false;
}

function positionSelectValue(position: string): string {
  if (position === POSITION_UNASSIGNED) return POSITION_UNASSIGNED;
  if (isLineupPosition(position)) return position;
  return LINEUP_POSITIONS[0];
}

function batsShort(bats: string | null | undefined): string {
  if (bats == null || bats === "") return "—";
  const c = bats.toUpperCase()[0];
  return c === "S" ? "S" : c === "L" ? "L" : c === "R" ? "R" : "—";
}

function applyPlayerToSlot(
  prev: LineupSlotState[],
  player: Player,
  slotIndex: number
): LineupSlotState[] {
  if (slotIndex < 0 || slotIndex > 8) return prev;

  const currentSlot = prev.findIndex((s) => s.player?.id === player.id);
  const displacedSlot = prev[slotIndex];
  const next = prev.map((s) => ({ ...s }));

  const primaryPosition = getPlayerPrimaryPosition(player);
  const preferred =
    primaryPosition && LINEUP_POSITIONS.includes(primaryPosition as (typeof LINEUP_POSITIONS)[number])
      ? primaryPosition
      : defaultPositionForPlayer(player);
  const taken = new Set<string>();
  next.forEach((s, i) => {
    if (i === slotIndex || i === currentSlot) return;
    if (s.player && isLineupPosition(s.position)) taken.add(s.position);
  });
  const defaultPosition =
    !taken.has(preferred) ? preferred : LINEUP_POSITIONS.find((p) => !taken.has(p)) ?? preferred;

  next[slotIndex] = { player, position: defaultPosition };
  if (currentSlot >= 0) next[currentSlot] = { player: displacedSlot.player, position: displacedSlot.position };

  if (currentSlot >= 0 && next[currentSlot].player) {
    const t = new Set<string>();
    next.forEach((s, i) => {
      if (i === currentSlot) return;
      if (s.player && isLineupPosition(s.position)) t.add(s.position);
    });
    const curPos = next[currentSlot].position;
    if (isLineupPosition(curPos) && t.has(curPos)) {
      const alt = LINEUP_POSITIONS.find((p) => !t.has(p));
      if (alt) next[currentSlot] = { ...next[currentSlot], position: alt };
    }
  }
  return dedupeFilledPositions(next);
}

function DraggablePoolPlayer({ player, onAdd }: { player: Player; onAdd: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: player.id,
    data: { player },
  });
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      {...attributes}
      onClick={onAdd}
      className={`flex w-full min-w-0 touch-none select-none items-center gap-2 rounded border border-transparent bg-transparent px-0 py-0 text-left transition hover:border-[var(--accent)]/30 active:cursor-grabbing ${
        isDragging ? "opacity-50" : ""
      }`}
      title={`Add ${player.name} to lineup`}
    >
      <span className="truncate text-sm font-medium text-[var(--text)]">{player.name}</span>
      {player.jersey && <span className="shrink-0 text-xs text-[var(--text-muted)]">#{player.jersey}</span>}
    </button>
  );
}

function DraggablePlayer({ player }: { player: Player }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: player.id,
    data: { player },
  });
  return (
    <div ref={setNodeRef} {...listeners} {...attributes} className="min-w-0 flex-1 touch-none select-none">
      <div
        className={`flex cursor-grab items-center gap-2 active:cursor-grabbing ${isDragging ? "opacity-50" : ""}`}
      >
        <span className="truncate text-sm font-medium text-[var(--text)]">{player.name}</span>
        {player.jersey && <span className="shrink-0 text-xs text-[var(--text-muted)]">#{player.jersey}</span>}
      </div>
    </div>
  );
}

function UnavailablePlayerRow({ player }: { player: Player }) {
  return (
    <div className="flex items-center gap-2 rounded border border-[var(--border)]/60 bg-[var(--bg-base)] px-2 py-2 opacity-75">
      <span className="truncate text-sm text-[var(--text-muted)]">{player.name}</span>
      {player.jersey && <span className="shrink-0 text-xs text-[var(--text-faint)]">#{player.jersey}</span>}
    </div>
  );
}

function LineupRow({
  slotIndex,
  player,
  position,
  positionsTakenByOthers,
  onPositionChange,
}: {
  slotIndex: number;
  player: Player | null;
  position: string;
  positionsTakenByOthers: Set<string>;
  onPositionChange: (slotIndex: number, value: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `record-sub-slot-${slotIndex}` });

  return (
    <tr
      ref={setNodeRef}
      className={`border-b border-[var(--border)] transition ${isOver ? "bg-[var(--accent)]/10" : ""}`}
    >
      <td className="w-12 px-2 py-2 text-center">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded bg-[var(--accent)] text-sm font-bold text-[var(--bg-base)]">
          {slotIndex + 1}
        </span>
      </td>
      <td className="w-24 px-2 py-2 text-center">
        {player ? (
          <select
            value={positionSelectValue(position)}
            onChange={(e) => onPositionChange(slotIndex, e.target.value)}
            className="input-tech w-full rounded border border-[var(--border)] px-2 py-1 text-center text-xs font-medium text-[var(--text)]"
            aria-label={`Position for slot ${slotIndex + 1}`}
          >
            <option value={POSITION_UNASSIGNED}>—</option>
            {LINEUP_POSITIONS.map((pos) => (
              <option key={pos} value={pos} disabled={positionsTakenByOthers.has(pos)}>
                {pos}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs text-[var(--text-faint)]">—</span>
        )}
      </td>
      <td className="min-w-0 px-2 py-2">
        {player ? (
          <DraggablePlayer player={player} />
        ) : (
          <span className="text-sm text-[var(--text-faint)]">Drop player here</span>
        )}
      </td>
      <td className="w-10 px-2 py-2 text-center text-sm font-semibold text-[var(--text)]">
        {player ? batsShort(player.bats) : "—"}
      </td>
    </tr>
  );
}

function TeamSideToggle({
  game,
  side,
  activeSide,
  onSelect,
}: {
  game: Pick<Game, "home_team" | "away_team">;
  side: LineupSide;
  activeSide: LineupSide;
  onSelect: (side: LineupSide) => void;
}) {
  const label = side === "away" ? game.away_team : game.home_team;
  const active = side === activeSide;
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={() => onSelect(side)}
      className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
        active
          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--bg-base)]"
          : "border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:border-[var(--accent)]/50"
      }`}
    >
      {label}
    </button>
  );
}

function PlayerPoolDroppable({ children }: { children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: "record-sub-pool" });
  return (
    <div
      ref={setNodeRef}
      className={`transition ${isOver ? "rounded-lg ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--bg-base)]" : ""}`}
    >
      {children}
    </div>
  );
}

export interface RecordSubstitutionModalProps {
  open: boolean;
  onClose: () => void;
  gameId: string;
  game: Pick<Game, "home_team" | "away_team" | "our_side">;
  /** Which team’s lineup to open on (usually the team at bat). */
  defaultSide: LineupSide;
  awayLineup: { order: string[]; positionByPlayerId: Record<string, string> };
  homeLineup: { order: string[]; positionByPlayerId: Record<string, string> };
  players: Player[];
  onSave: (
    gameId: string,
    side: LineupSide,
    slots: { player_id: string; position?: string | null }[]
  ) => Promise<{ ok: boolean; error?: string }>;
  unavailableBySide: UnavailableBySide;
  onApplied: (
    side: LineupSide,
    order: string[],
    positionByPlayerId: Record<string, string>,
    unavailableForSide: string[]
  ) => void;
}

function emptyUnavailableBySide(): { away: Set<string>; home: Set<string> } {
  return { away: new Set(), home: new Set() };
}

function setsFromUnavailableBySide(data: UnavailableBySide): { away: Set<string>; home: Set<string> } {
  return {
    away: new Set(data.away),
    home: new Set(data.home),
  };
}

export function RecordSubstitutionModal({
  open,
  onClose,
  gameId,
  game,
  defaultSide,
  awayLineup,
  homeLineup,
  players,
  onSave,
  unavailableBySide,
  onApplied,
}: RecordSubstitutionModalProps) {
  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const [side, setSide] = useState<LineupSide>(defaultSide);
  const [lineup, setLineup] = useState<LineupSlotState[]>(() =>
    Array.from({ length: 9 }, () => ({ player: null, position: LINEUP_POSITIONS[0] }))
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [positionError, setPositionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sessionUnavailableBySide, setSessionUnavailableBySide] = useState(emptyUnavailableBySide);

  // Reset on open (or when the parent's unavailable list changes). Content-keyed so an
  // unrelated Record re-render never wipes the substitution in progress.
  const openKey = open
    ? `${defaultSide}|${unavailableBySide.away.join(",")}|${unavailableBySide.home.join(",")}`
    : null;
  const [prevOpenKey, setPrevOpenKey] = useState<string | null>(null);
  if (openKey !== prevOpenKey) {
    setPrevOpenKey(openKey);
    if (openKey != null) {
      setSide(defaultSide);
      setSessionUnavailableBySide(setsFromUnavailableBySide(unavailableBySide));
    }
  }

  const sessionUnavailable = sessionUnavailableBySide[side];

  function addUnavailableForSide(lineupSide: LineupSide, ...playerIds: string[]) {
    if (playerIds.length === 0) return;
    setSessionUnavailableBySide((prev) => {
      const nextSet = new Set(prev[lineupSide]);
      for (const id of playerIds) nextSet.add(id);
      return { ...prev, [lineupSide]: nextSet };
    });
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Load the chosen side's lineup when opened / side switched / that lineup really changes.
  const sideLineup = side === "away" ? awayLineup : homeLineup;
  const lineupKey = open
    ? `${side}|${sideLineup.order.map((id) => `${id}:${sideLineup.positionByPlayerId[id] ?? ""}`).join(",")}|${playerMap.size}`
    : null;
  const [prevLineupKey, setPrevLineupKey] = useState<string | null>(null);
  if (lineupKey !== prevLineupKey) {
    setPrevLineupKey(lineupKey);
    if (lineupKey != null) {
      setLineup(lineupToSlotsState(sideLineup.order, sideLineup.positionByPlayerId, playerMap));
      setPositionError(null);
    }
  }

  const pool = useMemo(
    () =>
      playersForGameSideWhenNoLineup(game, side, players).filter(
        (p) => isActiveRosterPlayer(p) && !isPitcherPlayer(p)
      ),
    [game, side, players]
  );

  const inLineupIds = new Set(lineup.filter((s) => s.player != null).map((s) => s.player!.id));
  const availablePlayers = [...pool.filter((p) => !inLineupIds.has(p.id) && !sessionUnavailable.has(p.id))].sort(
    comparePlayersByLastNameThenFull
  );
  const unavailablePlayers = [...pool.filter((p) => sessionUnavailable.has(p.id))].sort(
    comparePlayersByLastNameThenFull
  );

  const sensors = useTouchOptimizedDndSensors();

  const sideLabel = side === "away" ? game.away_team : game.home_team;

  function assignPlayerToSlot(player: Player, slotIndex: number) {
    if (isPitcherPlayer(player)) return;
    setPositionError(null);
    const currentSlot = lineup.findIndex((s) => s.player?.id === player.id);
    const displacedSlot = lineup[slotIndex];
    if (currentSlot < 0 && displacedSlot.player) {
      addUnavailableForSide(side, displacedSlot.player.id);
    }
    setLineup((prev) => applyPlayerToSlot(prev, player, slotIndex));
  }

  function placePlayerInFirstOpenSlot(player: Player) {
    if (isPitcherPlayer(player)) return;
    setPositionError(null);
    setLineup((prev) => {
      const openSlot = prev.findIndex((s) => s.player == null);
      if (openSlot < 0) return prev;
      return applyPlayerToSlot(prev, player, openSlot);
    });
  }

  function handleDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveId(null);
    setPositionError(null);
    const { active, over } = event;
    if (!over) return;
    const overId = String(over.id);
    const playerId = String(active.id);
    const player = pool.find((p) => p.id === playerId) ?? playerMap.get(playerId);
    if (!player) return;
    if (sessionUnavailable.has(playerId)) return;

    if (overId === "record-sub-pool") {
      const currentSlot = lineup.findIndex((s) => s.player?.id === playerId);
      if (currentSlot < 0) return;
      addUnavailableForSide(side, playerId);
      setLineup((prev) => {
        const next = prev.map((s) => ({ ...s }));
        next[currentSlot] = { player: null, position: LINEUP_POSITIONS[0] };
        return next;
      });
      return;
    }

    // No pitchers in lineup slots (bench pool already excludes them).
    if (isPitcherPlayer(player)) return;

    if (!overId.startsWith("record-sub-slot-")) return;
    const slotIndex = parseInt(overId.replace("record-sub-slot-", ""), 10);
    assignPlayerToSlot(player, slotIndex);
  }

  function setSlotPosition(slotIndex: number, position: string) {
    setPositionError(null);
    setLineup((prev) => {
      const n = prev.map((s) => ({ ...s }));
      if (position === POSITION_UNASSIGNED) {
        n[slotIndex] = { ...n[slotIndex], position: POSITION_UNASSIGNED };
        return dedupeFilledPositions(n);
      }
      const conflict = prev.findIndex(
        (s, i) =>
          i !== slotIndex &&
          s.player &&
          isLineupPosition(s.position) &&
          isLineupPosition(position) &&
          s.position === position
      );
      if (conflict >= 0) {
        const oldPos = n[slotIndex].position;
        n[slotIndex] = { ...n[slotIndex], position };
        n[conflict] = { ...n[conflict], position: oldPos };
      } else {
        n[slotIndex] = { ...n[slotIndex], position };
      }
      return dedupeFilledPositions(n);
    });
  }

  const positionsTakenByOthers = (slotIndex: number) => {
    const set = new Set<string>();
    lineup.forEach((s, i) => {
      if (i !== slotIndex && s.player && isLineupPosition(s.position)) set.add(s.position);
    });
    return set;
  };

  async function handleConfirm() {
    const hasPitcherInLineup = lineup.some((s) => s.player && isPitcherPlayer(s.player));
    if (hasPitcherInLineup) {
      setPositionError(
        "Remove or replace all pitchers in the lineup here — starting pitchers are set on the game, not in this modal."
      );
      return;
    }
    const missingPlayer = lineup.some((s) => !s.player);
    if (missingPlayer) {
      setPositionError("Fill all nine spots (click or drag players from the bench or swap within the order).");
      return;
    }
    const missingPos = lineup.some((s) => s.player && !isLineupPosition(s.position));
    if (missingPos) {
      setPositionError(
        "Assign a position for every player (use — only while swapping; everyone needs a spot to save)."
      );
      return;
    }
    if (hasDuplicatePositionsAmongFilled(lineup)) {
      setPositionError("Each position can only be used once. Fix duplicate positions before saving.");
      return;
    }
    const slots: { player_id: string; position: string | null }[] = lineup.map((s) => ({
      player_id: s.player!.id,
      position: isLineupPosition(s.position) ? s.position : null,
    }));
    setSaving(true);
    setPositionError(null);
    const result = await onSave(gameId, side, slots);
    setSaving(false);
    if (!result.ok) {
      setPositionError(result.error ?? "Failed to save lineup.");
      return;
    }
    const order = slots.map((s) => s.player_id);
    const positionByPlayerId: Record<string, string> = {};
    for (const s of slots) {
      if (s.position) positionByPlayerId[s.player_id] = s.position;
    }
    onApplied(side, order, positionByPlayerId, Array.from(sessionUnavailableBySide[side]));
    onClose();
  }

  const activePlayer = activeId ? playerMap.get(activeId) ?? null : null;
  const dialogRef = useFocusTrap(open);

  if (!open) return null;

  const poolEmpty = pool.length === 0;

  return (
    <div
      className="modal-overlay fixed inset-0 z-[60] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-sub-title"
    >
      <div
        ref={dialogRef}
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-card)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
          <h2
            id="record-sub-title"
            className="font-display text-sm font-semibold uppercase tracking-wider text-white"
          >
            Substitution
          </h2>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Team lineup">
            {(["away", "home"] as const).map((s) => (
              <TeamSideToggle key={s} game={game} side={s} activeSide={side} onSelect={setSide} />
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {positionError && (
            <p
              className="mb-3 rounded-lg border px-3 py-2 text-sm text-[var(--danger)]"
              style={{ borderColor: "var(--danger)", background: "var(--danger-dim)" }}
              role="alert"
            >
              {positionError}
            </p>
          )}
          {poolEmpty ? (
            <p className="rounded-lg border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-3 text-sm text-[var(--text-muted)]">
              No non-pitcher roster players for <span className="font-medium text-[var(--text)]">{sideLabel}</span>.
              Check opponent tags (away/home) or club roster. (Pitchers are set on the game.)
            </p>
          ) : (
            <DndContext
              sensors={sensors}
              autoScroll={false}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            >
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                <div className="flex min-h-[16rem] flex-col gap-3">
                  <PlayerPoolDroppable>
                    <div className="card-tech flex flex-1 flex-col rounded-lg border border-[var(--border)] p-3">
                      <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Bench / available ({availablePlayers.length})
                      </h3>
                      <div className="mt-2 max-h-[min(28vh,14rem)] space-y-2 overflow-y-auto pr-1">
                        {availablePlayers.length === 0 ? (
                          <p className="text-xs text-[var(--text-faint)]">No bench players available.</p>
                        ) : (
                          availablePlayers.map((p) => (
                            <div
                              key={p.id}
                              className="flex items-center gap-2 rounded border border-[var(--border)] bg-[var(--bg-elevated)] px-2 py-2 transition hover:border-[var(--accent)]/40"
                            >
                              <DraggablePoolPlayer player={p} onAdd={() => placePlayerInFirstOpenSlot(p)} />
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </PlayerPoolDroppable>
                  <div className="card-tech flex flex-col rounded-lg border border-[var(--border)] p-3">
                    <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Unavailable ({unavailablePlayers.length})
                    </h3>
                    <div className="mt-2 max-h-[min(22vh,12rem)] space-y-2 overflow-y-auto pr-1">
                      {unavailablePlayers.length === 0 ? (
                        <p className="text-xs text-[var(--text-faint)]">No players subbed out yet.</p>
                      ) : (
                        unavailablePlayers.map((p) => <UnavailablePlayerRow key={p.id} player={p} />)
                      )}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--bg-elevated)]">
                        <th className="font-display px-2 py-2 text-center text-xs font-semibold uppercase text-[var(--text-muted)]">
                          #
                        </th>
                        <th className="font-display px-2 py-2 text-center text-xs font-semibold uppercase text-[var(--text-muted)]">
                          Pos
                        </th>
                        <th className="font-display px-2 py-2 text-xs font-semibold uppercase text-[var(--text-muted)]">
                          Player
                        </th>
                        <th className="font-display px-2 py-2 text-center text-xs font-semibold uppercase text-[var(--text-muted)]">
                          B
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {lineup.map((slot, i) => (
                        <LineupRow
                          key={i}
                          slotIndex={i}
                          player={slot.player}
                          position={slot.position}
                          positionsTakenByOthers={positionsTakenByOthers(i)}
                          onPositionChange={setSlotPosition}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <DragOverlay dropAnimation={null}>
                {activePlayer ? (
                  <div className="will-change-transform rounded border border-[var(--accent)] bg-[var(--bg-card)] px-3 py-2 shadow-lg">
                    <span className="font-medium text-[var(--text)]">{activePlayer.name}</span>
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={saving || poolEmpty}
            className="font-display rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold tracking-wide text-[var(--bg-base)] disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save lineup"}
          </button>
        </div>
      </div>
    </div>
  );
}
