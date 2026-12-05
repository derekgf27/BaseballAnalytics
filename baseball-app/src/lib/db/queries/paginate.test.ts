import { describe, expect, it, vi } from "vitest";
import { fetchAllRows, fetchAllRowsByIds, IN_FILTER_CHUNK, PAGE_SIZE } from "@/lib/db/queries/paginate";

/** Fake table: answers `.range(from, to)` from an array. */
function fakeQuery(rows: number[], calls: Array<[number, number]>) {
  return () => ({
    range: (from: number, to: number) => {
      calls.push([from, to]);
      return Promise.resolve({ data: rows.slice(from, to + 1), error: null });
    },
  });
}

describe("fetchAllRows", () => {
  it("pages past the 1000-row cap", async () => {
    const rows = Array.from({ length: PAGE_SIZE * 2 + 5 }, (_, i) => i);
    const calls: Array<[number, number]> = [];
    const out = await fetchAllRows<number>(fakeQuery(rows, calls));
    expect(out).toHaveLength(rows.length);
    expect(calls).toEqual([
      [0, PAGE_SIZE - 1],
      [PAGE_SIZE, PAGE_SIZE * 2 - 1],
      [PAGE_SIZE * 2, PAGE_SIZE * 3 - 1],
    ]);
  });

  it("makes one extra request when the total is an exact multiple of the page size", async () => {
    const calls: Array<[number, number]> = [];
    const out = await fetchAllRows<number>(fakeQuery(Array.from({ length: PAGE_SIZE }, (_, i) => i), calls));
    expect(out).toHaveLength(PAGE_SIZE);
    expect(calls).toHaveLength(2);
  });

  it("returns [] (never a partial result) on error, or throws when asked", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    let page = 0;
    const failing = () => ({
      range: () => {
        page += 1;
        return Promise.resolve(
          page === 1
            ? { data: Array.from({ length: PAGE_SIZE }, (_, i) => i), error: null }
            : { data: null, error: { message: "boom" } }
        );
      },
    });
    expect(await fetchAllRows(failing, { label: "t" })).toEqual([]);
    page = 0;
    await expect(fetchAllRows(failing, { throwOnError: true })).rejects.toThrow("boom");
    spy.mockRestore();
  });
});

describe("fetchAllRowsByIds", () => {
  it("dedupes ids, chunks the filter, and flattens results", async () => {
    const ids = Array.from({ length: IN_FILTER_CHUNK * 2 + 1 }, (_, i) => `id${i}`);
    const chunks: string[][] = [];
    const out = await fetchAllRowsByIds<string>([...ids, "id0"], (chunk) => {
      chunks.push([...chunk]);
      return { range: () => Promise.resolve({ data: [...chunk], error: null }) };
    });
    expect(chunks.map((c) => c.length)).toEqual([IN_FILTER_CHUNK, IN_FILTER_CHUNK, 1]);
    expect(new Set(out)).toEqual(new Set(ids));
    expect(out).toHaveLength(ids.length);
  });

  it("skips the query entirely for an empty id list", async () => {
    const build = vi.fn();
    expect(await fetchAllRowsByIds([], build)).toEqual([]);
    expect(build).not.toHaveBeenCalled();
  });
});
