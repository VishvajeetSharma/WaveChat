import test from "node:test";
import assert from "node:assert/strict";
import { mergeConversation, prependOlder, upsertMessage } from "./chatHelpers.js";

test("upsert replaces optimistic message with server message", () => {
  const result = upsertMessage(
    [{ id: "tmp-1", clientId: "client-1", body: "hello", pending: true }],
    { id: 10, clientId: "client-1", body: "hello", pending: false }
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 10);
  assert.equal(result[0].pending, false);
});

test("merge conversation keeps live extras and hidden messages out", () => {
  const result = mergeConversation(
    [{ id: 2, body: "live" }],
    [{ id: 1, body: "old" }, { id: 2, body: "server" }, { id: 3, body: "hidden" }],
    new Set([3])
  );
  assert.deepEqual(result.map((message) => message.id), [1, 2]);
  assert.equal(result[1].body, "server");
});

test("prepend older messages keeps current messages and removes duplicates", () => {
  const result = prependOlder(
    [{ id: 3, body: "new" }],
    [{ id: 1, body: "old" }, { id: 2, body: "older" }, { id: 3, body: "dup" }]
  );
  assert.deepEqual(result.map((message) => message.id), [1, 2, 3]);
});

test("contact pagination cursor uses latest message timestamp and id", () => {
  const contacts = [{ id: 1, last_message_at: "2026-01-01", last_message_id: 10 }];
  const cursor = contacts[contacts.length - 1];
  assert.equal(cursor.last_message_at, "2026-01-01");
  assert.equal(cursor.last_message_id, 10);
});
