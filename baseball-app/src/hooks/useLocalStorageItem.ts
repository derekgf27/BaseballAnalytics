import { useSyncExternalStore } from "react";

/**
 * `localStorage` as an external store for React.
 *
 * Replaces "read localStorage in useEffect, then setState" (an extra render on every
 * mount). Server render and hydration see `null`; the stored value is used right after.
 * Writes through {@link writeLocalStorageItem} update every subscribed component, and
 * the `storage` event keeps other tabs in sync.
 */

const listeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function readLocalStorageItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocalStorageItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode / quota: keep going, the in-memory UI state still updates below.
  }
  for (const notify of listeners) notify();
}

export function removeLocalStorageItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
  for (const notify of listeners) notify();
}

/** Current value for `key` (`null` on the server, during hydration, or when unset). */
export function useLocalStorageItem(key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => readLocalStorageItem(key),
    () => null
  );
}
