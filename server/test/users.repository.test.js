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
