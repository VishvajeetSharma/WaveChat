import jwt from "jsonwebtoken";
import { randomUUID } from "crypto";
import config from "../config/env.js";

export function signAuthToken(user) {
  return jwt.sign(
    { sub: user.id, username: user.username, typ: "access" },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

export function signRefreshToken(user) {
  const jti = randomUUID();
  const token = jwt.sign(
    { sub: user.id, username: user.username, typ: "refresh", jti },
    config.jwt.refreshSecret,
    { expiresIn: config.jwt.refreshExpiresIn }
  );
  return { token, jti, expiresAt: new Date(jwt.decode(token).exp * 1000) };
}

export function verifyAuthToken(token) {
  const payload = jwt.verify(token, config.jwt.secret);
  if (payload.typ && payload.typ !== "access") {
    throw new Error("Invalid access token");
  }
  return payload;
}

export function verifyRefreshToken(token) {
  const payload = jwt.verify(token, config.jwt.refreshSecret);
  if (payload.typ !== "refresh" || typeof payload.jti !== "string") {
    throw new Error("Invalid refresh token");
  }
  return payload;
}
