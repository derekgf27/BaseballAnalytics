interface RecordPrimaryActionsProps {
  hasLastPa: boolean;
  destructivePending: boolean;
  saving: boolean;
  savePaDisabled: boolean;
  /** Why Save is not ready yet (e.g. "Pick an outcome"); shown on the button when disabled. */
  saveBlockedReason: string | null;
  isDemoGame: boolean;
  onUndoLastPa: () => void;
  onSubstitution: () => void;
  onSave: () => void;
}

/**
 * Save PA with the two everyday helpers. "Clear all PAs" lives in the page's Game menu, away from Save.
 */
export function RecordPrimaryActions({
  hasLastPa,
  destructivePending,
  saving,
  savePaDisabled,
  saveBlockedReason,
  isDemoGame,
  onUndoLastPa,
  onSubstitution,
  onSave,
}: RecordPrimaryActionsProps) {
  const ready = !savePaDisabled;
  return (
    <nav
      id="record-pa-primary-actions"
      className="scroll-mt-4 flex flex-wrap items-center gap-2 max-lg:sticky max-lg:bottom-0 max-lg:z-40 max-lg:-mx-2 max-lg:mt-2 max-lg:border-t max-lg:border-[var(--border)] max-lg:bg-[var(--bg-base)]/92 max-lg:px-2 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-lg:pt-3 max-lg:backdrop-blur-md max-lg:shadow-[0_-12px_40px_rgba(0,0,0,0.5)]"
      aria-label="Primary recording actions"
    >
      <button
        type="button"
        onClick={onUndoLastPa}
        disabled={!hasLastPa || destructivePending}
        title={
          hasLastPa
            ? "Remove the most recently saved plate appearance for this game."
            : "Save a plate appearance first — then you can undo the last one if you mis-entered it."
        }
        className="min-h-[52px] shrink-0 rounded-lg border-2 border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-muted)] transition hover:border-[var(--danger)] hover:text-[var(--danger)] touch-manipulation disabled:cursor-not-allowed disabled:opacity-50"
      >
        Undo last PA
      </button>
      <button
        type="button"
        onClick={onSubstitution}
        disabled={isDemoGame}
        className="min-h-[52px] shrink-0 cursor-pointer rounded-lg border-2 border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-semibold text-[var(--text)] transition hover:border-[var(--accent)]/60 hover:bg-[var(--accent-dim)]/20 disabled:cursor-not-allowed disabled:opacity-50 touch-manipulation"
      >
        Substitution
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={savePaDisabled}
        className={`flex min-h-[52px] min-w-[10rem] flex-1 flex-col items-center justify-center rounded-lg px-4 py-2 transition touch-manipulation ${
          ready
            ? "cursor-pointer bg-[var(--accent)] text-[var(--bg-base)] shadow-[0_0_0_3px_var(--accent-dim)] hover:opacity-90"
            : "cursor-not-allowed border-2 border-dashed border-[var(--border)] bg-transparent text-[var(--text-muted)]"
        }`}
      >
        <span className="text-base font-semibold">{saving ? "Saving…" : "Save PA"}</span>
        {!ready && !saving && saveBlockedReason ? (
          <span className="text-xs font-medium">{saveBlockedReason}</span>
        ) : null}
      </button>
    </nav>
  );
}
