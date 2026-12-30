import test from "node:test";
import assert from "node:assert/strict";
import "./setup-env.js";
import {
  messageIdSchema,
  updateMessageSchema,
} from "../src/validators/message.validator.js";

test("accepts a positive message id and a trimmed message body", () => {
  const result = updateMessageSchema.body.safeParse({ body: "  updated text  " });

  assert.equal(messageIdSchema.params.safeParse({ id: "23" }).success, true);
  assert.equal(result.success, true);
  assert.equal(result.data.body, "updated text");
});

test("rejects empty message edits and invalid message ids", () => {
  assert.equal(updateMessageSchema.body.safeParse({ body: "  " }).success, false);
  assert.equal(messageIdSchema.params.safeParse({ id: "0" }).success, false);
});
