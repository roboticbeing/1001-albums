import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { ensureCollectionDailyItems } = await import("./collections.ts");

function createDatabase(t) {
  const database = new DatabaseSync(":memory:");
  t.after(() => database.close());
  database.exec(`
    CREATE TABLE collection_items (
      id INTEGER PRIMARY KEY, collection_id INTEGER NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE collection_daily_items (
      collection_id INTEGER NOT NULL, day TEXT NOT NULL, item_id INTEGER NOT NULL,
      PRIMARY KEY (collection_id, day), UNIQUE (collection_id, item_id)
    );
  `);
  return database;
}

function addedAt(day) {
  return new Date(`${day}T12:00:00`).toISOString();
}

test("new albums stay queued when today already has a pick, despite historical gaps", (t) => {
  const database = createDatabase(t);
  const insert = database.prepare("INSERT INTO collection_items VALUES (?, 1, ?)");
  insert.run(1, addedAt("2026-10-01"));
  insert.run(2, addedAt("2026-12-24"));
  insert.run(3, addedAt("2026-12-24"));
  database.exec("INSERT INTO collection_daily_items VALUES (1, '2026-10-01', 1), (1, '2026-12-24', 2)");

  ensureCollectionDailyItems(database, 1, "2026-12-24");
  ensureCollectionDailyItems(database, 1, "2026-12-24");

  assert.deepEqual(database.prepare("SELECT day, item_id FROM collection_daily_items ORDER BY day").all().map(({ day, item_id }) => [day, item_id]), [
    ["2026-10-01", 1],
    ["2026-12-24", 2],
  ]);
  ensureCollectionDailyItems(database, 1, "2026-12-25");
  assert.equal(database.prepare("SELECT day FROM collection_daily_items WHERE item_id = 3").get()?.day, "2026-12-25");
});

test("skips empty historical days and allows an album added today to be today's pick", (t) => {
  const database = createDatabase(t);
  const insert = database.prepare("INSERT INTO collection_items VALUES (?, 1, ?)");
  insert.run(1, addedAt("2026-10-01"));
  insert.run(2, addedAt("2026-12-24"));
  database.exec("INSERT INTO collection_daily_items VALUES (1, '2026-10-01', 1)");

  ensureCollectionDailyItems(database, 1, "2026-12-24");

  assert.equal(database.prepare("SELECT day FROM collection_daily_items WHERE item_id = 2").get()?.day, "2026-12-24");
});

test("backfills eligible older items in order without using items from another collection", (t) => {
  const database = createDatabase(t);
  const insert = database.prepare("INSERT INTO collection_items VALUES (?, ?, ?)");
  insert.run(1, 1, addedAt("2026-12-20"));
  insert.run(2, 1, addedAt("2026-12-20"));
  insert.run(3, 1, addedAt("2026-12-23"));
  insert.run(4, 2, addedAt("2026-12-20"));
  database.exec("INSERT INTO collection_daily_items VALUES (1, '2026-12-20', 1)");

  ensureCollectionDailyItems(database, 1, "2026-12-24");

  assert.deepEqual(database.prepare("SELECT day, item_id FROM collection_daily_items ORDER BY day").all().map(({ day, item_id }) => [day, item_id]), [
    ["2026-12-20", 1],
    ["2026-12-21", 2],
    ["2026-12-23", 3],
  ]);
});

test("uses local day boundaries for first picks and excludes items added the next day", (t) => {
  const database = createDatabase(t);
  const nextDay = new Date("2026-12-25T00:00:00");
  const insert = database.prepare("INSERT INTO collection_items VALUES (?, 1, ?)");
  insert.run(1, nextDay.toISOString());
  insert.run(2, new Date(nextDay.getTime() - 1000).toISOString());

  ensureCollectionDailyItems(database, 1, "2026-12-24");

  assert.deepEqual(database.prepare("SELECT day, item_id FROM collection_daily_items").all().map(({ day, item_id }) => [day, item_id]), [
    ["2026-12-24", 2],
  ]);
});
