import usersRepository from "../users/users.repository.js";
import authSessionsRepository from "./auth-sessions.repository.js";
import { hashPassword, comparePassword } from "../../utils/password.js";
import {
  signAuthToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../../utils/jwt.js";
import { AppError } from "../../errors/AppError.js";

async function issueTokens(user) {
  const token = signAuthToken(user);
  const refresh = signRefreshToken(user);
  await authSessionsRepository.create({
    jti: refresh.jti,
    userId: user.id,
    expiresAt: refresh.expiresAt,
  });
  return { token, refreshToken: refresh.token };
}

export const authService = {
  async signup({ username, password }) {
    const existing = await usersRepository.findByUsername(username);
    if (existing) {
      throw AppError.conflict("That username is already taken");
    }

    const passwordHash = await hashPassword(password);
    let user;
    try {
      user = await usersRepository.create({ username, passwordHash });
    } catch (error) {
      if (error.code === "23505") {
        throw AppError.conflict("That username is already taken");
      }
      throw error;
    }
    const tokens = await issueTokens(user);

    return { ...tokens, user: { id: user.id, username: user.username } };
  },

  async login({ username, password }) {
    const user = await usersRepository.findByUsername(username);
    if (!user) {
      throw AppError.unauthorized("Incorrect username or password");
    }

    const valid = await comparePassword(password, user.password_hash);
    if (!valid) {
      throw AppError.unauthorized("Incorrect username or password");
    }

    await usersRepository.touchLastSeen(user.id);
    const tokens = await issueTokens(user);

    return { ...tokens, user: { id: user.id, username: user.username } };
  },

  async refresh(refreshToken) {
    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw AppError.unauthorized("Invalid or expired refresh token");
    }

    const user = { id: payload.sub, username: payload.username };
    const token = signAuthToken(user);
    const refresh = signRefreshToken(user);
    const rotated = await authSessionsRepository.rotate({
      currentJti: payload.jti,
      nextJti: refresh.jti,
      userId: user.id,
      expiresAt: refresh.expiresAt,
    });
    if (!rotated) {
      throw AppError.unauthorized("Refresh token has expired or was revoked");
    }

    return { token, refreshToken: refresh.token, user };
  },

  async logout(refreshToken) {
    if (!refreshToken) return;
    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      return;
    }
    await authSessionsRepository.revoke(payload.jti);
  },

  async changePassword({ userId, currentPassword, newPassword }) {
    const user = await usersRepository.findByIdWithPassword(userId);
    if (!user || !(await comparePassword(currentPassword, user.password_hash))) {
      throw AppError.unauthorized("Current password is incorrect");
    }
    await usersRepository.updatePassword({
      userId,
      passwordHash: await hashPassword(newPassword),
    });
  },

  async logoutAll(userId) {
    await authSessionsRepository.revokeAll(userId);
  },
};

export default authService;
