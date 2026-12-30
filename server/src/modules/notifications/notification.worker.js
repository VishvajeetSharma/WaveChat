import webPush, { pushConfigured } from "../../config/webPush.js";
import pool from "../../config/db.js";
import logger from "../../utils/logger.js";
import notificationRepository from "./notification.repository.js";

const MAX_ATTEMPTS = 8;
const POLL_INTERVAL_MS = 5000;
export const PUSH_TTL_SECONDS = 86400;

function backoffMs(attempt) {
  const base = Math.min(30 * 60 * 1000, 30 * 1000 * 2 ** Math.max(0, attempt - 1));
  const jitter = Math.floor(Math.random() * Math.min(5000, base * 0.2));
  return base + jitter;
}

function isValidPayload(payload) {
  return (
    payload &&
    Number.isInteger(payload.messageId) &&
    Number.isInteger(payload.receiverId) &&
    Number.isInteger(payload.senderId) &&
    typeof payload.url === "string" &&
    payload.url.startsWith("/chat/")
  );
}

async function withTimeout(promise, ms = 10000) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Web Push request timed out")), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export const notificationWorker = {
  timer: null,
  stopped: false,

  start() {
    this.stopped = false;
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.poll().catch((error) =>
        logger.error("Notification outbox poll failed:", error)
      );
    }, POLL_INTERVAL_MS);
    this.timer.unref?.();
  },

  stop() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  },

  async recoverStaleJobs() {
    await pool.query(
      `UPDATE notification_outbox
       SET status = 'pending',
           next_attempt_at = now(),
           last_error = COALESCE(last_error, 'Recovered after worker restart')
       WHERE status = 'processing'
         AND created_at < now() - interval '10 minutes'`
    );
  },

  async poll() {
    if (this.stopped || !pushConfigured) return;
    await this.recoverStaleJobs();

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT id, notification_id, event_type, payload, attempts
         FROM notification_outbox
         WHERE status = 'pending'
           AND next_attempt_at <= now()
         ORDER BY created_at ASC
         LIMIT 10
         FOR UPDATE SKIP LOCKED`
      );

      for (const job of rows) {
        await client.query(
          `UPDATE notification_outbox
           SET status = 'processing', attempts = attempts + 1
           WHERE id = $1`,
          [job.id]
        );
      }
      await client.query("COMMIT");

      for (const job of rows) {
        try {
          await this.processJob(job);
        } catch (error) {
          await this.markRetry(job, error);
        }
      }
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async processJob(job) {
    if (!isValidPayload(job.payload)) {
      await pool.query(
        `UPDATE notification_outbox
         SET status = 'failed', last_error = 'Invalid notification payload',
             processed_at = now()
         WHERE id = $1`,
        [job.id]
      );
      return;
    }

    const { rows: currentNotifications } = await pool.query(
      `SELECT n.body, m.deleted_for_everyone_at
         FROM notifications n
         JOIN messages m ON m.id = n.message_id
        WHERE n.id = $1`,
      [job.notification_id]
    );
    if (!currentNotifications.length || currentNotifications[0].deleted_for_everyone_at) {
      await pool.query(
        `UPDATE notification_outbox
         SET status = 'completed', processed_at = now(), last_error = NULL
         WHERE id = $1`,
        [job.id]
      );
      return;
    }

    const payload = { ...job.payload, body: currentNotifications[0].body };
    const subscriptions = await notificationRepository.findSubscriptions(
      payload.receiverId,
      job.notification_id
    );
    if (subscriptions.length === 0) {
      await pool.query(
        `UPDATE notification_outbox
         SET status = 'completed', processed_at = now(), last_error = NULL
         WHERE id = $1`,
        [job.id]
      );
      return;
    }

    for (const subscription of subscriptions) {
      try {
        await withTimeout(
          webPush.sendNotification(
            {
              endpoint: subscription.endpoint,
              keys: { p256dh: subscription.p256dh, auth: subscription.auth },
            },
            JSON.stringify({
              title: payload.title,
              body: payload.body,
              messageId: String(payload.messageId),
              conversationId: String(payload.conversationId),
              senderId: String(payload.senderId),
              url: payload.url,
              showWhenChatOpen: payload.showWhenChatOpen === true,
              soundEnabled: payload.soundEnabled !== false,
            }),
            {
              TTL: PUSH_TTL_SECONDS,
              urgency: "high",
              topic: `message-${payload.messageId}`,
            }
          )
        );
        await notificationRepository.touchSubscription(subscription.id);
        await notificationRepository.markDelivered({
          notificationId: job.notification_id,
          subscriptionId: subscription.id,
        });
      } catch (error) {
        const statusCode = error.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await notificationRepository.removeSubscriptionById(subscription.id);
          logger.warn("Removed expired push subscription", {
            subscriptionId: subscription.id,
            statusCode,
          });
        } else if (statusCode === 400 || statusCode === 413) {
          await notificationRepository.removeSubscriptionById(subscription.id);
          logger.warn("Removed invalid push subscription", {
            subscriptionId: subscription.id,
            statusCode,
          });
        } else {
          logger.warn("Temporary push delivery failure", {
            notificationId: job.notification_id,
            statusCode: statusCode || null,
            message: error.message,
          });
          throw error;
        }
      }
    }

    await pool.query(
      `UPDATE notification_outbox
       SET status = 'completed', processed_at = now(), last_error = NULL
       WHERE id = $1`,
      [job.id]
    );
  },

  async markRetry(job, error) {
    const attempts = (job.attempts || 0) + 1;
    if (attempts >= MAX_ATTEMPTS) {
      await pool.query(
        `UPDATE notification_outbox
         SET status = 'failed', last_error = $2, processed_at = now()
         WHERE id = $1`,
        [job.id, error.message?.slice(0, 4000) || "Push delivery failed"]
      );
      return;
    }
    await pool.query(
      `UPDATE notification_outbox
       SET status = 'pending',
           next_attempt_at = now() + ($2 * interval '1 millisecond'),
           last_error = $3
       WHERE id = $1`,
      [
        job.id,
        backoffMs(attempts),
        error.message?.slice(0, 4000) || "Push delivery failed",
      ]
    );
  },
};

export default notificationWorker;
