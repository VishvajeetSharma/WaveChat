import test from "node:test";
import assert from "node:assert/strict";
import "./setup-env.js";
import pool from "../src/config/db.js";
import notificationRepository from "../src/modules/notifications/notification.repository.js";

test("subscription lookup excludes already delivered devices", async () => {
  const originalQuery = pool.query;
  pool.query = async (sql, params) => {
    assert.match(sql, /NOT EXISTS/);
    assert.match(sql, /notification_deliveries/);
    assert.deepEqual(params, [42, "notification-1"]);
    return { rows: [] };
  };
  try {
    await notificationRepository.findSubscriptions(42, "notification-1");
  } finally {
    pool.query = originalQuery;
  }
});

test("successful delivery records notification and subscription", async () => {
  const originalQuery = pool.query;
  pool.query = async (sql, params) => {
    assert.match(sql, /INSERT INTO notification_deliveries/);
    assert.deepEqual(params, ["notification-1", "subscription-1"]);
    return { rows: [] };
  };
  try {
    await notificationRepository.markDelivered({
      notificationId: "notification-1",
      subscriptionId: "subscription-1",
    });
  } finally {
    pool.query = originalQuery;
  }
});
