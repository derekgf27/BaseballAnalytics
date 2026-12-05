import { removeLocalStorageItem, writeLocalStorageItem } from "@/hooks/useLocalStorageItem";

export type UnavailableBySide = { away: string[]; home: string[] };

export function recordUnavailableStorageKey(gameId: string): string {
  return `record-unavailable-players:${gameId}`;
}

/** Parse the stored JSON (missing or malformed → nobody unavailable). */
export function parseUnavailablePlayers(raw: string | null): UnavailableBySide {
  if (!raw) return { away: [], home: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<UnavailableBySide>;
    return {
      away: Array.isArray(parsed.away) ? parsed.away.filter((id) => typeof id === "string") : [],
      home: Array.isArray(parsed.home) ? parsed.home.filter((id) => typeof id === "string") : [],
    };
  } catch {
    return { away: [], home: [] };
  }
}

/** Writes notify `useLocalStorageItem` subscribers (the Record page reads through that hook). */
export function writeUnavailablePlayers(gameId: string, data: UnavailableBySide): void {
  if (typeof window === "undefined") return;
  writeLocalStorageItem(recordUnavailableStorageKey(gameId), JSON.stringify(data));
}

export function clearUnavailablePlayers(gameId: string): void {
  if (typeof window === "undefined") return;
  removeLocalStorageItem(recordUnavailableStorageKey(gameId));
}
