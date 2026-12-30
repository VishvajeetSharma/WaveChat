import pool from "../../config/db.js";
import logger from "../../utils/logger.js";
import { AppError } from "../../errors/AppError.js";

const MESSAGE_COLUMNS =
  "id, sender_id, receiver_id, body, delivered_at, read_at, created_at, edited_at, deleted_for_everyone_at, reply_to_id";

export function notificationBodyForPreference(messagePreviewsEnabled, body) {
  return messagePreviewsEnabled ? body.slice(0, 240) : "You have received a new message.";
}

export const messagesRepository = {
  async findConversation({ userAId, userBId, viewerId, before, limit }) {
    const params = [userAId, userBId, viewerId];
    const pairLow = Math.min(userAId, userBId);
    const pairHigh = Math.max(userAId, userBId);
    params.splice(0, params.length, pairLow, pairHigh, viewerId);
    let query = `
      SELECT ${MESSAGE_COLUMNS}
      FROM messages
      WHERE LEAST(sender_id, receiver_id) = $1
        AND GREATEST(sender_id, receiver_id) = $2
        AND NOT EXISTS (
          SELECT 1
          FROM message_deletions
          WHERE message_deletions.message_id = messages.id
            AND message_deletions.user_id = $3
        )`;

    if (before) {
      params.push(before);
      query += ` AND created_at < $${params.length}`;
    }

    params.push(limit);
    query += ` ORDER BY created_at DESC LIMIT $${params.length}`;

    const { rows } = await pool.query(query, params);
    return rows.reverse();
  },

  /**
   * Marks everything `senderId` sent to `receiverId` as seen.
   * Also back-fills delivered_at (you cannot see what was never delivered).
   * Returns the rows that actually changed so the caller can notify the sender.
   */
  async markRead({ senderId, receiverId }) {
    const { rows } = await pool.query(
      `UPDATE messages
          SET read_at = now(),
              delivered_at = COALESCE(delivered_at, now())
        WHERE sender_id = $1 AND receiver_id = $2 AND read_at IS NULL
          AND deleted_for_everyone_at IS NULL
          AND NOT EXISTS (
            SELECT 1
            FROM message_deletions
            WHERE message_deletions.message_id = messages.id
              AND message_deletions.user_id = $2
          )
        RETURNING id, read_at`,
      [senderId, receiverId]
    );
    return rows;
  },

  /** Marks one message delivered (receiver is online right now). */
  async markDelivered(id) {
    const { rows } = await pool.query(
      `UPDATE messages
          SET delivered_at = COALESCE(delivered_at, now())
        WHERE id = $1
        RETURNING ${MESSAGE_COLUMNS}`,
      [id]
    );
    return rows[0] || null;
  },

  /**
   * Called when a user connects: everything that was waiting for them is now
   * delivered. Returns { id, sender_id, delivered_at } for each changed row.
   */
  async markAllDelivered(receiverId) {
    const { rows } = await pool.query(
      `UPDATE messages
          SET delivered_at = now()
        WHERE receiver_id = $1 AND delivered_at IS NULL
        RETURNING id, sender_id, delivered_at`,
      [receiverId]
    );
    return rows;
  },

  async create({ senderId, receiverId, body }) {
    const { rows } = await pool.query(
      `INSERT INTO messages (sender_id, receiver_id, body)
       VALUES ($1, $2, $3)
       RETURNING ${MESSAGE_COLUMNS}`,
      [senderId, receiverId, body]
    );
    return rows[0];
  },

  async search({ currentUserId, conversationId, query, limit }) {
    const params = [currentUserId, query, limit];
    let conversation = "";
    if (conversationId) {
      params.push(conversationId);
      conversation =
        "AND ((sender_id = $1 AND receiver_id = $4) OR (sender_id = $4 AND receiver_id = $1))";
    }
    const { rows } = await pool.query(
      `SELECT ${MESSAGE_COLUMNS}
         FROM messages
        WHERE (sender_id = $1 OR receiver_id = $1)
          AND to_tsvector('simple', body) @@ plainto_tsquery('simple', $2)
          ${conversation}
        ORDER BY created_at DESC
        LIMIT $3`,
      params
    );
    return rows;
  },

  async addReaction({ messageId, userId, emoji }) {
    await pool.query(
      `INSERT INTO message_reactions (message_id, user_id, emoji)
       VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [messageId, userId, emoji]
    );
  },

  async removeReaction({ messageId, userId, emoji }) {
    await pool.query(
      "DELETE FROM message_reactions WHERE message_id = $1 AND user_id = $2 AND emoji = $3",
      [messageId, userId, emoji]
    );
  },

  async getReactions(messageId) {
    const { rows } = await pool.query(
      `SELECT emoji, count(*)::int AS count
         FROM message_reactions
        WHERE message_id = $1
        GROUP BY emoji
        ORDER BY emoji`,
      [messageId]
    );
    return rows;
  },

  async updateMessage({ messageId, senderId, body }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `UPDATE messages
            SET body = $3, edited_at = now()
          WHERE id = $1 AND sender_id = $2
            AND deleted_for_everyone_at IS NULL
            AND created_at >= now() - interval '6 hours'
          RETURNING ${MESSAGE_COLUMNS}`,
        [messageId, senderId, body]
      );
      const message = rows[0] || null;

      if (message) {
        const preferences = await client.query(
          `SELECT message_previews_enabled
             FROM notification_preferences
            WHERE user_id = $1`,
          [message.receiver_id]
        );
        const notificationBody = notificationBodyForPreference(
          preferences.rows[0]?.message_previews_enabled !== false,
          body
        );
        await client.query(
          "UPDATE notifications SET body = $2 WHERE message_id = $1",
          [messageId, notificationBody]
        );
        await client.query(
          `UPDATE notification_outbox
              SET payload = jsonb_set(payload, '{body}', to_jsonb($2::text), true)
            WHERE notification_id IN (
              SELECT id FROM notifications WHERE message_id = $1
            )
              AND status = 'pending'`,
          [messageId, notificationBody]
        );
      }

      const { rows: hiddenRows } = message
        ? await client.query(
            "SELECT user_id FROM message_deletions WHERE message_id = $1",
            [messageId]
          )
        : { rows: [] };

      await client.query("COMMIT");
      return message
        ? { message, hiddenUserIds: hiddenRows.map((row) => row.user_id) }
        : null;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async findOwnedMessage({ messageId, senderId }) {
    const { rows } = await pool.query(
      `SELECT ${MESSAGE_COLUMNS}
         FROM messages
        WHERE id = $1 AND sender_id = $2`,
      [messageId, senderId]
    );
    return rows[0] || null;
  },

  async deleteForEveryone({ messageId, senderId }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `UPDATE messages
            SET body = 'This message was deleted.',
                edited_at = NULL,
                deleted_for_everyone_at = now()
          WHERE id = $1 AND sender_id = $2
            AND deleted_for_everyone_at IS NULL
            AND created_at >= now() - interval '6 hours'
          RETURNING ${MESSAGE_COLUMNS}`,
        [messageId, senderId]
      );
      const message = rows[0] || null;

      if (message) {
        await client.query(
          `UPDATE notifications
              SET body = 'This message was deleted.',
                  is_read = TRUE,
                  read_at = COALESCE(read_at, now())
            WHERE message_id = $1`,
          [messageId]
        );
        await client.query(
          `DELETE FROM notification_outbox
            WHERE notification_id IN (
              SELECT id FROM notifications WHERE message_id = $1
            )
              AND status = 'pending'`,
          [messageId]
        );
      }

      const { rows: hiddenRows } = message
        ? await client.query(
            "SELECT user_id FROM message_deletions WHERE message_id = $1",
            [messageId]
          )
        : { rows: [] };

      await client.query("COMMIT");
      return message
        ? { message, hiddenUserIds: hiddenRows.map((row) => row.user_id) }
        : null;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async deleteForMe({ messageId, userId }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT ${MESSAGE_COLUMNS}
           FROM messages
          WHERE id = $1 AND (sender_id = $2 OR receiver_id = $2)
          FOR SHARE`,
        [messageId, userId]
      );
      const message = rows[0] || null;

      if (message) {
        await client.query(
          `INSERT INTO message_deletions (message_id, user_id)
           VALUES ($1, $2)
           ON CONFLICT (message_id, user_id) DO NOTHING`,
          [messageId, userId]
        );
        await client.query(
          "DELETE FROM notifications WHERE message_id = $1 AND user_id = $2",
          [messageId, userId]
        );
      }

      await client.query("COMMIT");
      return message;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async createWithNotification({
    senderId,
    senderUsername,
    receiverId,
    body,
    clientId,
    replyToId,
  }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const receiver = await client.query(
        "SELECT id, username FROM users WHERE id = $1",
        [receiverId]
      );
      if (receiver.rowCount === 0) {
        const error = new Error("Recipient not found");
        error.isOperational = true;
        error.statusCode = 404;
        throw error;
      }

      const messageResult = await client.query(
        `INSERT INTO messages (sender_id, receiver_id, body, client_id, reply_to_id)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (sender_id, client_id) WHERE client_id IS NOT NULL
         DO NOTHING
         RETURNING ${MESSAGE_COLUMNS}`,
        [senderId, receiverId, body, clientId, replyToId || null]
      );
      let message = messageResult.rows[0] || null;
      if (!message && clientId) {
        const existingResult = await client.query(
          `SELECT ${MESSAGE_COLUMNS}
             FROM messages
            WHERE sender_id = $1 AND client_id = $2`,
          [senderId, clientId]
        );
        message = existingResult.rows[0] || null;
        if (
          !message ||
          message.receiver_id !== receiverId ||
          message.body !== body
        ) {
          throw AppError.conflict("Client id was already used for a different message");
        }
        await client.query("COMMIT");
        return message;
      }

      await client.query("SAVEPOINT notification_savepoint");
      try {
        const preferences = await client.query(
          `SELECT desktop_enabled, message_previews_enabled, sound_enabled,
                  show_when_chat_open, muted_conversation_ids
             FROM notification_preferences
            WHERE user_id = $1`,
          [receiverId]
        );
        const preference = preferences.rows[0] || {
          desktop_enabled: true,
          message_previews_enabled: true,
          sound_enabled: true,
          show_when_chat_open: false,
          muted_conversation_ids: [],
        };

        const title = senderUsername ? `${senderUsername}` : "New message";
        const notificationBody = notificationBodyForPreference(
          preference.message_previews_enabled,
          body
        );

        const notificationResult = await client.query(
          `INSERT INTO notifications
             (user_id, sender_id, message_id, conversation_id, type, title, body)
           VALUES ($1, $2, $3, $4, 'message', $5, $6)
           ON CONFLICT (message_id, user_id) DO NOTHING
           RETURNING id, user_id, sender_id, message_id, conversation_id,
                     type, title, body, is_read, created_at`,
          [receiverId, senderId, message.id, senderId, title, notificationBody]
        );
        const notification = notificationResult.rows[0] || null;

        const muted = preference.muted_conversation_ids?.includes(senderId) || false;
        if (notification && preference.desktop_enabled !== false && !muted) {
          await client.query(
            `INSERT INTO notification_outbox
               (notification_id, event_type, payload)
             VALUES ($1, 'message.new', $2::jsonb)
             ON CONFLICT DO NOTHING`,
            [
              notification.id,
              JSON.stringify({
                notificationId: notification.id,
                messageId: message.id,
                conversationId: senderId,
                receiverId,
                senderId,
                title,
                body: notificationBody,
                url: `/chat/${senderId}`,
                showWhenChatOpen: preference.show_when_chat_open,
                soundEnabled: preference.sound_enabled,
                muted: false,
              }),
            ]
          );
        }
        await client.query("RELEASE SAVEPOINT notification_savepoint");
      } catch (notificationError) {
        await client.query("ROLLBACK TO SAVEPOINT notification_savepoint");
        await client.query("RELEASE SAVEPOINT notification_savepoint");
        logger.error("Notification persistence failed; message remains delivered:", notificationError);
      }

      await client.query("COMMIT");
      return message;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },
};

export default messagesRepository;
