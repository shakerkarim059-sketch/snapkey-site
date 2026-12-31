import { test } from "node:test";
import assert from "node:assert/strict";
import { withAdminPhotoStats } from "./admin-photo-stats.mjs";

function fakeDb(stats, queried) {
  return {
    from(table) {
      assert.equal(table, "photos");
      let id;
      const cursor = {
        select(fields, options) {
          assert.equal(fields, "created_at");
          assert.deepEqual(options, { count: "exact" });
          return this;
        },
        eq(key, value) {
          assert.equal(key, "event_id");
          queried.push(value);
          id = value;
          return this;
        },
        order(key, options) {
          assert.equal(key, "created_at");
          assert.deepEqual(options, { ascending: false, nullsFirst: false });
          return this;
        },
        async limit(n) {
          assert.equal(n, 1);
          return stats[id];
        }
      };
      return cursor;
    }
  };
}

test("actual per-album photo counts replace stale counters; latest upload is correct", async () => {
  const queried = [];
  const data = await withAdminPhotoStats(fakeDb({
    a: { count: 226, data: [{ created_at: "2026-05-21T11:00:00Z" }] },
    b: { count: 9, data: [{ created_at: "2026-05-15T12:00:00Z" }] },
    c: { count: 0, data: [] }
  }, queried), [
    { id: "a", photos_count: 0, title: "Test A" },
    { id: "b", photos_count: 0, title: "Test B" },
    { id: "c", photos_count: 10 }
  ]);
  assert.deepEqual(queried, ["a", "b", "c"]);
  assert.deepEqual(data.map(x => x.photos_count), [226, 9, 0]);
  assert.equal(data.reduce((n, x) => n + x.photos_count, 0), 235);
  assert.deepEqual(data.map(x => x.latest_upload_at), ["2026-05-21T11:00:00Z", "2026-05-15T12:00:00Z", null]);
  assert.equal(data[0].title, "Test A");
});

test("large counts are exact without loading all photo rows", async () => {
  const result = await withAdminPhotoStats(fakeDb({
    a: { count: 5000, data: [{ created_at: "2026-12-30T12:00:00Z" }] }
  }, []), [{ id: "a" }]);
  assert.equal(result[0].photos_count, 5000);
});

test("database failure or untrustworthy count does not masquerade as zero", async () => {
  for (const response of [
    { count: null, data: [], error: { message: "failed" } },
    { count: null, data: [] },
    { count: 4, data: [] }
  ]) {
    await assert.rejects(withAdminPhotoStats(fakeDb({ a: response }, []), [{ id: "a" }]));
  }
});

test("empty events list is empty; no database read required", async () => {
  assert.deepEqual(await withAdminPhotoStats({}, []), []);
});
