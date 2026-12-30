import pool from "../../config/db.js";

export const authSessionsRepository = {
  async create({ jti, userId, expiresAt }) {
    await pool.query(
      `INSERT INTO refresh_sessions (jti, user_id, expires_at)
       VALUES ($1, $2, $3)`,
      [jti, userId, expiresAt]
    );
  },

  async rotate({ currentJti, nextJti, userId, expiresAt }) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rowCount } = await client.query(
        `UPDATE refresh_sessions
         SET revoked_at = now()
         WHERE jti = $1 AND user_id = $2
           AND revoked_at IS NULL AND expires_at > now()`,
        [currentJti, userId]
      );
      if (rowCount !== 1) {
        await client.query("ROLLBACK");
        return false;
      }

      await client.query(
        `DELETE FROM refresh_sessions
         WHERE revoked_at IS NOT NULL OR expires_at <= now()`
      );
      await client.query(
        `INSERT INTO refresh_sessions (jti, user_id, expires_at)
         VALUES ($1, $2, $3)`,
        [nextJti, userId, expiresAt]
      );
      await client.query("COMMIT");
      return true;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  },

  async revoke(jti) {
    await pool.query(
      `UPDATE refresh_sessions
       SET revoked_at = now()
       WHERE jti = $1 AND revoked_at IS NULL`,
      [jti]
    );
  },

  async revokeAll(userId) {
    await pool.query(
      `UPDATE refresh_sessions SET revoked_at = now()
       WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId]
    );
  },
};

export default authSessionsRepository;
