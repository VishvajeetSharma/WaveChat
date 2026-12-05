import jwt from "jsonwebtoken";
import config from "../../config/env.js";

export const REFRESH_COOKIE_NAME = "refreshToken";

function cookieOptions() {
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: config.isProduction ? "none" : "lax",
    path: "/api/auth",
  };
}

export function getRefreshCookie(req) {
  const prefix = `${REFRESH_COOKIE_NAME}=`;
  const cookie = (req.headers.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return cookie ? cookie.slice(prefix.length) : null;
}

export function setRefreshCookie(res, token) {
  const { exp } = jwt.decode(token);
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...cookieOptions(),
    maxAge: Math.max(0, exp * 1000 - Date.now()),
  });
}

export function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, cookieOptions());
}
