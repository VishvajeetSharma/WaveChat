import pool from "../../config/db.js";

export const notificationRepository = {
  async upsertSubscription({ userId, endpoint, p256dh, auth, userAgent }) {
    const { rows } = await pool.query(
      `INSERT INTO push_subscriptions
         (user_id, endpoint, p256dh, auth, user_agent, updated_at)
       VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (endpoint) DO UPDATE SET
         user_id = EXCLUDED.user_id,
         p256dh = EXCLUDED.p256dh,
         auth = EXCLUDED.auth,
         user_agent = EXCLUDED.user_agent,
         updated_at = now()
       RETURNING id, user_id, endpoint, created_at, updated_at`,
      [userId, endpoint, p256dh, auth, userAgent || null]
    );
    return rows[0];
  },

  async removeSubscription({ userId, endpoint }) {
    const { rowCount } = await pool.query(
      "DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2",
      [userId, endpoint]
    );
    return rowCount > 0;
  },

  async findSubscriptions(userId, notificationId) {
    const { rows } = await pool.query(
      `SELECT id, endpoint, p256dh, auth
       FROM push_subscriptions s
       WHERE s.user_id = $1
         AND NOT EXISTS (
           SELECT 1 FROM notification_deliveries d
           WHERE d.notification_id = $2 AND d.subscription_id = s.id
         )`,
      [userId, notificationId]
    );
    return rows;
  },

  async removeSubscriptionById(subscriptionId) {
    await pool.query("DELETE FROM push_subscriptions WHERE id = $1", [subscriptionId]);
  },

  async touchSubscription(subscriptionId) {
    await pool.query(
      "UPDATE push_subscriptions SET last_used_at = now(), updated_at = now() WHERE id = $1",
      [subscriptionId]
    );
  },

  async markDelivered({ notificationId, subscriptionId }) {
    await pool.query(
      `INSERT INTO notification_deliveries (notification_id, subscription_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [notificationId, subscriptionId]
    );
  },

  async listNotifications({ userId, limit, before }) {
    const params = [userId];
    let query = `
      SELECT id, user_id, sender_id, message_id, conversation_id,
             type, title, body, is_read, read_at, created_at
      FROM notifications
      WHERE user_id = $1`;
    if (before) {
      params.push(before);
      query += ` AND created_at < $${params.length}`;
    }
    params.push(limit);
    query += ` ORDER BY created_at DESC LIMIT $${params.length}`;
    const { rows } = await pool.query(query, params);
    return rows;
  },

  async unreadCount(userId) {
    const { rows } = await pool.query(
      "SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE",
      [userId]
    );
    return rows[0].count;
  },

  async markRead({ userId, notificationId }) {
    const { rows } = await pool.query(
      `UPDATE notifications
       SET is_read = TRUE, read_at = COALESCE(read_at, now())
       WHERE id = $1 AND user_id = $2
       RETURNING id, is_read, read_at`,
      [notificationId, userId]
    );
    return rows[0] || null;
  },

  async markAllRead(userId) {
    const { rowCount } = await pool.query(
      `UPDATE notifications
       SET is_read = TRUE, read_at = COALESCE(read_at, now())
       WHERE user_id = $1 AND is_read = FALSE`,
      [userId]
    );
    return rowCount;
  },

  async getPreferences(userId) {
    const { rows } = await pool.query(
      `SELECT desktop_enabled, message_previews_enabled, sound_enabled,
              show_when_chat_open, muted_conversation_ids
       FROM notification_preferences WHERE user_id = $1`,
      [userId]
    );
    return rows[0] || {
      desktop_enabled: true,
      message_previews_enabled: true,
      sound_enabled: true,
      show_when_chat_open: false,
      muted_conversation_ids: [],
    };
  },

  async upsertPreferences({ userId, values }) {
    const current = await this.getPreferences(userId);
    const next = {
      desktop_enabled: values.desktopEnabled ?? current.desktop_enabled,
      message_previews_enabled:
        values.messagePreviewsEnabled ?? current.message_previews_enabled,
      sound_enabled: values.soundEnabled ?? current.sound_enabled,
      show_when_chat_open: values.showWhenChatOpen ?? current.show_when_chat_open,
      muted_conversation_ids:
        values.mutedConversationIds ?? current.muted_conversation_ids,
    };
    const { rows } = await pool.query(
      `INSERT INTO notification_preferences
         (user_id, desktop_enabled, message_previews_enabled, sound_enabled,
          show_when_chat_open, muted_conversation_ids)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (user_id) DO UPDATE SET
         desktop_enabled = EXCLUDED.desktop_enabled,
         message_previews_enabled = EXCLUDED.message_previews_enabled,
         sound_enabled = EXCLUDED.sound_enabled,
         show_when_chat_open = EXCLUDED.show_when_chat_open,
         muted_conversation_ids = EXCLUDED.muted_conversation_ids,
         updated_at = now()
       RETURNING desktop_enabled, message_previews_enabled, sound_enabled,
                 show_when_chat_open, muted_conversation_ids`,
      [
        userId,
        next.desktop_enabled,
        next.message_previews_enabled,
        next.sound_enabled,
        next.show_when_chat_open,
        next.muted_conversation_ids,
      ]
    );
    return rows[0];
  },
};

export default notificationRepository;
