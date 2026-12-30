import "./setup-env.js";
import assert from "node:assert/strict";
import test from "node:test";
import pool from "../src/config/db.js";
import messagesRepository from "../src/modules/messages/messages.repository.js";

test("conversation query uses LEAST/GREATEST pair index shape", async () => {
  const originalQuery = pool.query;
  pool.query = async (sql, params) => {
    assert.match(sql, /LEAST\(sender_id, receiver_id\) = \$1/);
    assert.match(sql, /GREATEST\(sender_id, receiver_id\) = \$2/);
    assert.deepEqual(params, [20, 40, 20, 50]);
    return { rows: [] };
  };
  try {
    await messagesRepository.findConversation({
      userAId: 40,
      userBId: 20,
      viewerId: 20,
      limit: 50,
    });
  } finally {
    pool.query = originalQuery;
  }
});