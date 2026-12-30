import test from "node:test";
import assert from "node:assert/strict";
import "./setup-env.js";
import { errorHandler } from "../src/middlewares/errorHandler.js";

test("invalid JSON returns 400", () => {
  const error = new SyntaxError("Unexpected token");
  error.type = "entity.parse.failed";
  let status;
  let body;
  errorHandler(error, {}, {
    status(value) {
      status = value;
      return this;
    },
    json(value) {
      body = value;
    },
  }, () => {});
  assert.equal(status, 400);
  assert.deepEqual(body, { error: "Invalid JSON" });
});
