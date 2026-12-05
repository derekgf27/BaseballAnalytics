"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { PitchTrackerPitch } from "@/lib/types";

const FETCH_ERROR_DELAY_MS = 2_000;
const REALTIME_BAD_DELAY_MS = 2_000;

/** Subscribes to `pitches` for the current tracker session (coach iPad types). */
export function usePitchTrackerRows(trackerGroupId: string | null) {
  const [rows, setRows] = useState<PitchTrackerPitch[]>([]);
  /** Loading from an explicit (non-background) refresh. */
  const [manualLoading, setLoading] = useState(false);
  /** Tracker group whose first load has finished (success or error). */
  const [loadedGroupId, setLoadedGroupId] = useState<string | null>(null);
  const [realtimeOk, setRealtimeOk] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const supabase = getSupabaseBrowserClient();
  const fetchSeqRef = useRef(0);
  const fetchErrorTimerRef = useRef<number | null>(null);
  const realtimeBadTimerRef = useRef<number | null>(null);

  const clearFetchErrorTimer = useCallback(() => {
    if (fetchErrorTimerRef.current != null) {
      window.clearTimeout(fetchErrorTimerRef.current);
      fetchErrorTimerRef.current = null;
    }
  }, []);

  /** Fetch the group's pitches; returns a function that applies the result (stale results are dropped). */
  const loadRows = useCallback(async (): Promise<() => void> => {
    if (!supabase || !trackerGroupId) return () => {};
    const seq = ++fetchSeqRef.current;
    const groupId = trackerGroupId;
    const { data, error } = await supabase
      .from("pitches")
      .select("*")
      .eq("tracker_group_id", groupId)
      .order("pitch_number", { ascending: true })
      .then(
        (r) => r,
        (e: unknown) => ({ data: null, error: { message: e instanceof Error ? e.message : String(e) } })
      );
    return () => {
      if (seq !== fetchSeqRef.current) return;
      setLoadedGroupId(groupId);
      clearFetchErrorTimer();
      if (error) {
        const message = error.message || "Could not load iPad pitches.";
        fetchErrorTimerRef.current = window.setTimeout(() => {
          if (seq !== fetchSeqRef.current) return;
          setFetchError(message);
        }, FETCH_ERROR_DELAY_MS);
        return;
      }
      setRows((data ?? []) as PitchTrackerPitch[]);
      setFetchError(null);
    };
  }, [supabase, trackerGroupId, clearFetchErrorTimer]);

  /** Re-fetch now. `background` skips the loading flag (realtime / polling refreshes). */
  const refresh = useCallback(
    async (options?: { background?: boolean }) => {
      if (!options?.background) setLoading(true);
      try {
        (await loadRows())();
      } finally {
        if (!options?.background) setLoading(false);
      }
    },
    [loadRows]
  );

  // Initial load per tracker group; `loading` below covers it until the first response.
  useEffect(() => {
    void loadRows().then((apply) => apply());
  }, [loadRows]);

  useEffect(() => {
    return () => {
      clearFetchErrorTimer();
      if (realtimeBadTimerRef.current != null) {
        window.clearTimeout(realtimeBadTimerRef.current);
        realtimeBadTimerRef.current = null;
      }
    };
  }, [clearFetchErrorTimer, trackerGroupId]);

  useEffect(() => {
    if (!supabase || !trackerGroupId) return;
    const channel = supabase
      .channel(`pitches-seq-${trackerGroupId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pitches",
          filter: `tracker_group_id=eq.${trackerGroupId}`,
        },
        () => {
          void refresh({ background: true });
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          if (realtimeBadTimerRef.current != null) {
            window.clearTimeout(realtimeBadTimerRef.current);
            realtimeBadTimerRef.current = null;
          }
          setRealtimeOk(true);
          return;
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          if (realtimeBadTimerRef.current != null) {
            window.clearTimeout(realtimeBadTimerRef.current);
          }
          realtimeBadTimerRef.current = window.setTimeout(() => {
            setRealtimeOk(false);
            realtimeBadTimerRef.current = null;
          }, REALTIME_BAD_DELAY_MS);
        }
      });
    return () => {
      if (realtimeBadTimerRef.current != null) {
        window.clearTimeout(realtimeBadTimerRef.current);
        realtimeBadTimerRef.current = null;
      }
      void supabase.removeChannel(channel);
    };
  }, [supabase, trackerGroupId, refresh]);

  useEffect(() => {
    if (!trackerGroupId || realtimeOk) return;
    const id = window.setInterval(() => void refresh({ background: true }), 4000);
    return () => window.clearInterval(id);
  }, [trackerGroupId, realtimeOk, refresh]);

  const hasGroup = Boolean(supabase && trackerGroupId);
  const sorted = useMemo(
    () => (hasGroup ? [...rows].sort((a, b) => a.pitch_number - b.pitch_number) : []),
    [rows, hasGroup]
  );
  const loading = manualLoading || (hasGroup && loadedGroupId !== trackerGroupId);

  return { rows: sorted, loading, refresh, realtimeOk, fetchError: hasGroup ? fetchError : null };
}
