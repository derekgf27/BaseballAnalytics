import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * `false` during the server render and hydration, `true` afterwards.
 *
 * Use instead of `const [mounted, setMounted] = useState(false); useEffect(() => setMounted(true), [])`:
 * same result without a cascading re-render from setState-in-effect.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
}
