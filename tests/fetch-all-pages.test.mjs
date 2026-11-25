import test from "node:test";
import assert from "node:assert/strict";
import { fetchAllPages } from "../supabase/functions/isomo-api/fetchAllPages.mjs";

test("fetches every page, including an exact full page followed by an empty page", async () => {
  const calls = [];
  const result = await fetchAllPages(async (offset, size) => {
    calls.push([offset, size]);
    const rows = [0,1,2,3,4];
    return { data: rows.slice(offset, offset + size), error: null };
  }, 2);
  assert.deepEqual(result, [0,1,2,3,4]);
  assert.deepEqual(calls, [[0,2],[2,2],[4,2],[6,2]]);
});

test("returns an empty dataset from the first short page", async () => {
  const result = await fetchAllPages(async () => ({ data: [], error: null }), 10);
  assert.deepEqual(result, []);
});

test("propagates page errors instead of returning partial data", async () => {
  const expected = new Error("page request failed");
  await assert.rejects(fetchAllPages(async (offset) => ({
    data: offset === 0 ? [1,2] : null,
    error: offset === 0 ? null : expected,
  }), 2), expected);
});

test("rejects invalid page sizes", async () => {
  await assert.rejects(fetchAllPages(async () => ({ data: [], error: null }), 0), /positive integer/);
});
