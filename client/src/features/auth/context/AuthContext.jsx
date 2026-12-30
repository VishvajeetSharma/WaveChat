import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import authApi from "../api/auth.api.js";
import { extractApiError } from "../../../lib/apiClient.js";
import { connectSocket, disconnectSocket } from "../../../lib/socketClient.js";
import notificationApi from "../../notifications/api/notification.api.js";

const USER_STORAGE_KEY = "chat_user";
const TOKEN_STORAGE_KEY = "chat_token";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (token) connectSocket();
    else disconnectSocket();
  }, [token]);

  useEffect(() => {
    const onTokenRefreshed = (event) => setToken(event.detail);
    const onSessionExpired = () => {
      localStorage.removeItem(USER_STORAGE_KEY);
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      setUser(null);
      setToken(null);
    };
    window.addEventListener("auth:token-refreshed", onTokenRefreshed);
    window.addEventListener("auth:session-expired", onSessionExpired);
    return () => {
      window.removeEventListener("auth:token-refreshed", onTokenRefreshed);
      window.removeEventListener("auth:session-expired", onSessionExpired);
    };
  }, []);

  useEffect(() => {
    if (token) {
      setReady(true);
      return undefined;
    }

    let active = true;
    authApi
      .refresh()
      .then((data) => {
        if (active) persist(data.user, data.token);
      })
      .catch((error) => {
        localStorage.removeItem(USER_STORAGE_KEY);
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        if (error.response?.status !== 401) {
          console.error("Could not restore the authentication session:", error);
        }
      })
      .finally(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const persist = (nextUser, nextToken) => {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
    localStorage.setItem(TOKEN_STORAGE_KEY, nextToken);
    setUser(nextUser);
    setToken(nextToken);
  };

  const login = useCallback(async (username, password) => {
    try {
      const data = await authApi.login(username, password);
      persist(data.user, data.token);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: extractApiError(err, "Could not log in") };
    }
  }, []);

  const signup = useCallback(async (username, password) => {
    try {
      const data = await authApi.signup(username, password);
      persist(data.user, data.token);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: extractApiError(err, "Could not create account") };
    }
  }, []);

  const logout = useCallback(async () => {
    const accessToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    const pushCleanup = (async () => {
      try {
        if ("serviceWorker" in navigator) {
          const registration = await navigator.serviceWorker.ready;
          const subscription = await registration.pushManager.getSubscription();
          if (subscription) {
            await notificationApi.unsubscribe(subscription.endpoint, accessToken);
            await subscription.unsubscribe();
          }
        }
      } catch (error) {
        console.error("Could not remove push subscription on logout:", error);
      }
    })();
    const serverLogout = authApi.logout().catch((error) => {
      console.error("Could not revoke the refresh token on logout:", error);
    });

    localStorage.removeItem(USER_STORAGE_KEY);
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    disconnectSocket();
    setUser(null);
    setToken(null);
    await Promise.all([pushCleanup, serverLogout]);
  }, []);

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    try {
      await authApi.changePassword(currentPassword, newPassword);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: extractApiError(err, "Could not change password") };
    }
  }, []);

  const logoutAll = useCallback(async () => {
    await authApi.logoutAll();
    localStorage.removeItem(USER_STORAGE_KEY);
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    disconnectSocket();
    setUser(null);
    setToken(null);
  }, []);

  const value = useMemo(
    () => ({ user, token, ready, login, signup, logout, changePassword, logoutAll }),
    [user, token, ready, login, signup, logout, changePassword, logoutAll]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
