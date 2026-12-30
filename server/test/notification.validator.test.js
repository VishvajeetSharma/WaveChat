import test from "node:test";
import assert from "node:assert/strict";
import "./setup-env.js";
import { PUSH_TTL_SECONDS } from "../src/modules/notifications/notification.worker.js";
import {
  subscribeSchema,
  notificationIdSchema,
} from "../src/validators/notification.validator.js";

test("accepts a valid browser push subscription", () => {
  const result = subscribeSchema.body.safeParse({
    endpoint: "https://push.example.test/subscription/123",
    keys: {
      p256dh: "base64-p256dh",
      auth: "base64-auth",
    },
  });
  assert.equal(result.success, true);
});

test("rejects a push subscription with missing keys", () => {
  const result = subscribeSchema.body.safeParse({
    endpoint: "https://push.example.test/subscription/123",
    keys: { p256dh: "" },
  });
  assert.equal(result.success, false);
});

test("accepts UUID notification identifiers", () => {
  const result = notificationIdSchema.params.safeParse({
    id: "11111111-1111-4111-8111-111111111111",
  });

  test("push TTL is at least 24 hours", () => {
    assert.equal(PUSH_TTL_SECONDS, 86400);
  });
  assert.equal(result.success, true);
});
