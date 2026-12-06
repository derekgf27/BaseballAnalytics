"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Live `matchMedia` result; `false` during server render and hydration. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    [query]
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  );
}

/** Below Tailwind `md` (768px): the sidebar becomes a slide-out drawer. */
export const PHONE_MEDIA_QUERY = "(max-width: 767px)";
/** Tailwind `md` to `lg` (768–1023px): portrait tablets start with the icon rail. */
export const TABLET_MEDIA_QUERY = "(min-width: 768px) and (max-width: 1023px)";
