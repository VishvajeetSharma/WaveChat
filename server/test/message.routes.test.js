import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import http from "node:http";
import "./setup-env.js";
import { messageEditLimiter } from "../src/modules/messages/messages.routes.js";

test("message edit limiter rejects requests over the configured limit", async () => {
  const app = express();
  app.use((req, res, next) => {
    req.user = { id: 42 };
    next();
  });
  app.use(messageEditLimiter);
  app.get("/", (req, res) => res.sendStatus(200));
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const url = `http://127.0.0.1:${address.port}/`;

  try {
    const statuses = [];
    for (let i = 0; i < 21; i += 1) {
      statuses.push((await fetch(url)).status);
    }
    assert.equal(statuses.filter((status) => status === 200).length, 20);
    assert.equal(statuses[20], 429);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
  }
});
