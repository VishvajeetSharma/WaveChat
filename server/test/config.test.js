import test from "node:test";
import assert from "node:assert/strict";
import "./setup-env.js";
import { parseTrustProxy } from "../src/config/env.js";

test("trust proxy supports boolean, hop count, and string values", () => {
  assert.equal(parseTrustProxy("true"), true);
  assert.equal(parseTrustProxy("false"), false);
  assert.equal(parseTrustProxy("2"), 2);
  assert.equal(parseTrustProxy("loopback"), "loopback");
});
