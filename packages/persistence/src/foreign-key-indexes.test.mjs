import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

import { applyMigrations } from './migrations.mjs';

// With foreign keys enforced, SQLite scans an unindexed child table for every
// parent row it deletes or re-keys. Deleting a save cascades through most of
// the schema, so every foreign key must lead some index (or the primary key).
test('every foreign key is the leading column set of an index', async () => {
  const database = new DatabaseSync(':memory:');
  try {
    await applyMigrations(database);
    const missing = [];
    const tables = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map(({ name }) => String(name));
    for (const table of tables) {
      const leading = new Set();
      for (const index of database.prepare(`PRAGMA index_list("${table}")`).all()) {
        const [first] = database.prepare(`PRAGMA index_info("${String(index.name)}")`).all();
        if (first !== undefined) leading.add(first.name);
      }
      for (const column of database.prepare(`PRAGMA table_info("${table}")`).all()) {
        if (column.pk === 1) leading.add(column.name);
      }
      const keys = new Map();
      for (const key of database.prepare(`PRAGMA foreign_key_list("${table}")`).all()) {
        const columns = keys.get(key.id) ?? [];
        columns[Number(key.seq)] = key.from;
        keys.set(key.id, columns);
      }
      for (const columns of keys.values()) {
        if (!leading.has(columns[0])) missing.push(`${table}(${columns.join(', ')})`);
      }
    }
    assert.deepEqual(missing, []);
  } finally {
    database.close();
  }
});

test('deleting a save cascades through the indexed schema', async () => {
  const database = new DatabaseSync(':memory:');
  try {
    await applyMigrations(database);
    database
      .prepare(
        `INSERT INTO campaigns (id, schema_version, state, created_at, updated_at)
         VALUES ('campaign-delete', 1, 'TAVERN', '2026-12-05T00:00:00.000Z',
                 '2026-12-05T00:00:00.000Z')`,
      )
      .run();
    const plan = database
      .prepare(
        "EXPLAIN QUERY PLAN SELECT 1 FROM tavern_scene_turns WHERE campaign_id = 'campaign-delete'",
      )
      .all()
      .map(({ detail }) => String(detail))
      .join('\n');
    assert.match(plan, /USING (COVERING )?INDEX/u);
    assert.equal(
      database.prepare("DELETE FROM campaigns WHERE id = 'campaign-delete'").run().changes,
      1,
    );
    assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    database.close();
  }
});
