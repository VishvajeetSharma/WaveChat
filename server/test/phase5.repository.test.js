import test from "node:test";
import assert from "node:assert/strict";
import "./setup-env.js";
import pool from "../src/config/db.js";
import usersRepository from "../src/modules/users/users.repository.js";
import messagesRepository from "../src/modules/messages/messages.repository.js";
import authSessionsRepository from "../src/modules/auth/auth-sessions.repository.js";

test("user search is case-insensitive and excludes current user", async () => {
  const originalQuery = pool.query;
  pool.query = async (sql, params) => {
    assert.match(sql, /username ILIKE '%' \|\| \$2 \|\| '%'/);
    assert.deepEqual(params, [10, "ali", 20]);
    return { rows: [] };
  };
  try {
    await usersRepository.search({ query: "ali", excludeId: 10, limit: 20 });
  } finally {
    pool.query = originalQuery;
  }
});

test("block and report persist server-side", async () => {
  const originalQuery = pool.query;
  const queries = [];
  pool.query = async (sql, params) => {
    queries.push({ sql, params });
    return { rows: [] };
  };
  try {
    await usersRepository.block({ blockerId: 10, blockedId: 20 });
    await usersRepository.report({
      reporterId: 10,
      reportedId: 20,
      reason: "spam",
    });
    assert.match(queries[0].sql, /INSERT INTO user_blocks/);
    assert.deepEqual(queries[0].params, [10, 20]);
    assert.match(queries[1].sql, /INSERT INTO user_reports/);
    assert.deepEqual(queries[1].params, [10, 20, "spam"]);
  } finally {
    pool.query = originalQuery;
  }
});

test("message search uses full-text query and optional conversation", async () => {
  const originalQuery = pool.query;
  pool.query = async (sql, params) => {
    assert.match(sql, /plainto_tsquery\('simple', \$2\)/);
    assert.match(sql, /sender_id = \$4/);
    assert.deepEqual(params, [10, "hello", 50, 20]);
    return { rows: [] };
  };
  try {
    await messagesRepository.search({
      currentUserId: 10,
      conversationId: 20,
      query: "hello",
      limit: 50,
    });
  } finally {
    pool.query = originalQuery;
  }
});

test("reaction persistence inserts and removes emoji", async () => {
  const originalQuery = pool.query;
  const queries = [];
  pool.query = async (sql, params) => {
    queries.push({ sql, params });
    return { rows: [] };
  };
  try {
    await messagesRepository.addReaction({ messageId: 1, userId: 10, emoji: "👍" });
    await messagesRepository.removeReaction({ messageId: 1, userId: 10, emoji: "👍" });
    assert.match(queries[0].sql, /INSERT INTO message_reactions/);
    assert.match(queries[1].sql, /DELETE FROM message_reactions/);
  } finally {
    pool.query = originalQuery;
  }
});

test("logout all revokes every refresh session", async () => {
  const originalQuery = pool.query;
  pool.query = async (sql, params) => {
    assert.match(sql, /WHERE user_id = \$1 AND revoked_at IS NULL/);
    assert.deepEqual(params, [10]);
    return { rows: [] };
  };
  try {
    await authSessionsRepository.revokeAll(10);
  } finally {
    pool.query = originalQuery;
  }
});
