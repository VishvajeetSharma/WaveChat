import pool from "../../config/db.js";

export const usersRepository = {
  async findByUsername(username) {
    const { rows } = await pool.query(
      `SELECT id, username, password_hash, created_at
         FROM users
        WHERE lower(username) = lower($1)`,
      [username]
    );
    return rows[0] || null;
  },

  async findById(id) {
    const { rows } = await pool.query(
      "SELECT id, username, created_at, last_seen_at FROM users WHERE id = $1",
      [id]
    );
    return rows[0] || null;
  },

  async findByIdWithPassword(id) {
    const { rows } = await pool.query(
      "SELECT id, password_hash FROM users WHERE id = $1",
      [id]
    );
    return rows[0] || null;
  },

  async create({ username, passwordHash }) {
    const { rows } = await pool.query(
      `INSERT INTO users (username, password_hash)
       VALUES ($1, $2)
       RETURNING id, username, created_at`,
      [username, passwordHash]
    );
    return rows[0];
  },

  async search({ query, excludeId, limit }) {
    const { rows } = await pool.query(
      `SELECT id, username, last_seen_at
         FROM users
        WHERE id != $1
          AND username ILIKE '%' || $2 || '%'
        ORDER BY username ASC
        LIMIT $3`,
      [excludeId, query, limit]
    );
    return rows;
  },

  async block({ blockerId, blockedId }) {
    await pool.query(
      `INSERT INTO user_blocks (blocker_id, blocked_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [blockerId, blockedId]
    );
  },

  async unblock({ blockerId, blockedId }) {
    await pool.query(
      "DELETE FROM user_blocks WHERE blocker_id = $1 AND blocked_id = $2",
      [blockerId, blockedId]
    );
  },

  async report({ reporterId, reportedId, reason }) {
    await pool.query(
      `INSERT INTO user_reports (reporter_id, reported_id, reason)
       VALUES ($1, $2, $3)`,
      [reporterId, reportedId, reason]
    );
  },

  async isBlocked({ userA, userB }) {
    const { rows } = await pool.query(
      `SELECT 1 FROM user_blocks
        WHERE (blocker_id = $1 AND blocked_id = $2)
           OR (blocker_id = $2 AND blocked_id = $1)
        LIMIT 1`,
      [userA, userB]
    );
    return rows.length > 0;
  },

  async updatePassword({ userId, passwordHash }) {
    await pool.query(
      "UPDATE users SET password_hash = $2 WHERE id = $1",
      [userId, passwordHash]
    );
  },

  async touchLastSeen(id) {
    await pool.query("UPDATE users SET last_seen_at = now() WHERE id = $1", [id]);
  },

  /**
   * All users except `excludeId`, each enriched with their most recent
   * message with the current user and an unread count — everything the
   * sidebar contact list needs in one query.
   */
  async listForSidebar({ excludeId, limit, before, beforeId }) {
    const params = [excludeId, limit];
    let cursor = "";
    if (before && beforeId) {
      params.push(before, beforeId);
      cursor = `AND (lm.created_at, lm.id) < ($3, $4)`;
    } else if (before) {
      params.push(before);
      cursor = `AND lm.created_at < $3`;
    }
    const { rows } = await pool.query(
      `SELECT
         u.id,
         u.username,
         u.last_seen_at,
         lm.id           AS last_message_id,
         lm.body         AS last_message_body,
         lm.created_at   AS last_message_at,
         lm.sender_id    AS last_message_sender_id,
         lm.delivered_at AS last_message_delivered_at,
         lm.read_at      AS last_message_read_at,
         COALESCE(unread.count, 0) AS unread_count
       FROM users u
       LEFT JOIN LATERAL (
         SELECT id, body, created_at, sender_id, delivered_at, read_at
         FROM messages
         WHERE ((sender_id = u.id AND receiver_id = $1)
            OR (sender_id = $1 AND receiver_id = u.id))
           AND NOT EXISTS (
             SELECT 1
             FROM message_deletions
             WHERE message_deletions.message_id = messages.id
               AND message_deletions.user_id = $1
           )
         ORDER BY created_at DESC
         LIMIT 1
       ) lm ON true
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS count
         FROM messages
         WHERE sender_id = u.id AND receiver_id = $1 AND read_at IS NULL
           AND deleted_for_everyone_at IS NULL
           AND NOT EXISTS (
             SELECT 1
             FROM message_deletions
             WHERE message_deletions.message_id = messages.id
               AND message_deletions.user_id = $1
           )
       ) unread ON true
       WHERE u.id != $1
         AND lm.id IS NOT NULL
         ${cursor}
       ORDER BY lm.created_at DESC, lm.id DESC
       LIMIT $2`,
      params
    );
    return rows;
  },
};

export default usersRepository;
