-- Prevent duplicate outbox jobs for a notification.

CREATE UNIQUE INDEX IF NOT EXISTS notification_outbox_notification_unique
  ON notification_outbox (notification_id);
