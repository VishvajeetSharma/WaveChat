import test from "node:test";
import assert from "node:assert/strict";
import "./setup-env.js";
import { notificationBodyForPreference } from "../src/modules/messages/messages.repository.js";

test("notification body respects message preview preference", () => {
  assert.equal(
    notificationBodyForPreference(false, "edited text"),
    "You have received a new message."
  );
  assert.equal(notificationBodyForPreference(true, "edited text"), "edited text");
});
