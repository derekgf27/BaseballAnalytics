/**
 * Supabase (PostgREST) caps every response at `max_rows` (1000 by default) and
 * truncates silently. Any read that can grow with the season — plate appearances,
 * pitch events, lineups, games — must page through results with these helpers.
 */

/** Rows per request. Must be ≤ the project's API `max_rows` setting. */
export const PAGE_SIZE = 1000;

/** IDs per `.in()` filter, keeps request URLs well under proxy length limits. */
export const IN_FILTER_CHUNK = 100;

type PageResult = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;

/**
 * A query builder that can be ranged; build a fresh one per page (builders are single-use).
 * Rows are cast to the caller's `T` (same as the `data as T[]` casts used across the query layer).
 */
type RangeableQuery = { range(from: number, to: number): PageResult };

export type FetchAllOptions = {
  /** Shown in the error log. */
  label?: string;
  /** Throw instead of logging and returning `[]`. */
  throwOnError?: boolean;
};

/**
 * Fetch every row of a query, one page at a time.
 *
 * The factory **must** apply a deterministic `.order(...)` (ending in a unique
 * column such as `id`) — otherwise rows can repeat or go missing between pages.
 *
 * On error, logs and returns `[]` (same contract as the old `data ?? []` reads)
 * or throws with `throwOnError` — never a partial result.
 */
export async function fetchAllRows<T>(
  buildQuery: () => RangeableQuery,
  options: FetchAllOptions = {}
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildQuery().range(from, from + PAGE_SIZE - 1);
    if (error) {
      if (options.throwOnError) throw new Error(error.message);
      console.error(`[db] ${options.label ?? "query"} failed: ${error.message}`);
      return [];
    }
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

/**
 * {@link fetchAllRows} for an `.in(column, ids)` filter: splits ids into chunks
 * (fetched in parallel) and pages within each chunk. Duplicate ids are removed.
 */
export async function fetchAllRowsByIds<T>(
  ids: readonly string[],
  buildQuery: (chunk: string[]) => RangeableQuery,
  options: FetchAllOptions = {}
): Promise<T[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return [];
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += IN_FILTER_CHUNK) {
    chunks.push(unique.slice(i, i + IN_FILTER_CHUNK));
  }
  const results = await Promise.all(chunks.map((chunk) => fetchAllRows<T>(() => buildQuery(chunk), options)));
  return results.flat();
}
