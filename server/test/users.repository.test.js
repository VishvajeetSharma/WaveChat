import test from "node:test";
import assert from "node:assert/strict";
import "./setup-env.js";
import pool from "../src/config/db.js";
import usersRepository from "../src/modules/users/users.repository.js";

test("username lookup is case-insensitive", async () => {
  const originalQuery = pool.query;
  pool.query = async (sql, params) => {
    assert.match(sql, /lower\(username\) = lower\(\$1\)/);
    assert.deepEqual(params, ["Alice"]);
    return { rows: [{ id: 1, username: "alice" }] };
  };
  try {
    const user = await usersRepository.findByUsername("Alice");
    assert.equal(user.username, "alice");
  } finally {
    pool.query = originalQuery;
  }
});

test("sidebar query only selects existing conversations and paginates", async () => {
  const originalQuery = pool.query;
  pool.query = async (sql, params) => {
    assert.match(sql, /AND lm\.id IS NOT NULL/);
    assert.match(sql, /ORDER BY lm\.created_at DESC, lm\.id DESC/);
    assert.match(sql, /LIMIT \$2/);
    assert.deepEqual(params, [42, 50, "2026-01-01T00:00:00Z", 123]);
    return { rows: [] };
  };
  try {
    await usersRepository.listForSidebar({
      excludeId: 42,
      limit: 50,
      before: "2026-01-01T00:00:00Z",
      beforeId: 123,
    });
  } finally {
    pool.query = originalQuery;
  }
});
