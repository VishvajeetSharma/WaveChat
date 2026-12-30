import test from "node:test";
import assert from "node:assert/strict";
import "./setup-env.js";

process.env.PGDATABASE ||= "chatapp_test";
process.env.PGUSER ||= "postgres";
process.env.JWT_SECRET ||= "test-access-secret-with-enough-entropy";
process.env.NODE_ENV = "test";

const { signAuthToken, signRefreshToken, verifyAuthToken, verifyRefreshToken } = await import(
  "../src/utils/jwt.js"
);
const { clearRefreshCookie, getRefreshCookie, setRefreshCookie } = await import(
  "../src/modules/auth/auth.cookies.js"
);

const user = { id: 42, username: "test_user" };

test("access and refresh tokens use separate token types", () => {
  const accessToken = signAuthToken(user);
  const refresh = signRefreshToken(user);

  assert.equal(verifyAuthToken(accessToken).typ, "access");
  assert.equal(verifyRefreshToken(refresh.token).typ, "refresh");
  assert.throws(() => verifyAuthToken(refresh.token));
});

test("refresh tokens carry a unique revocation id and expiry", () => {
  const first = signRefreshToken(user);
  const second = signRefreshToken(user);

  assert.notEqual(first.jti, second.jti);
  assert.equal(verifyRefreshToken(first.token).jti, first.jti);
  assert.ok(first.expiresAt instanceof Date);
  assert.ok(first.expiresAt.getTime() > Date.now());
});

test("refresh cookies are HttpOnly and scoped to auth endpoints", () => {
  const refresh = signRefreshToken(user);
  let cookie;
  const response = {
    cookie: (...args) => {
      cookie = args;
    },
  };

  setRefreshCookie(response, refresh.token);
  assert.equal(cookie[0], "refreshToken");
  assert.equal(cookie[1], refresh.token);
  assert.equal(cookie[2].httpOnly, true);
  assert.equal(cookie[2].path, "/api/auth");
  assert.equal(cookie[2].sameSite, "lax");
  assert.ok(cookie[2].maxAge > 0);
  assert.equal(
    getRefreshCookie({ headers: { cookie: `other=value; refreshToken=${refresh.token}` } }),
    refresh.token
  );

  let cleared;
  clearRefreshCookie({ clearCookie: (...args) => { cleared = args; } });
  assert.equal(cleared[0], "refreshToken");
  assert.equal(cleared[1].path, cookie[2].path);
});
