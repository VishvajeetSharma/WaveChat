import axios from "axios";
import env from "../config/env.js";

export const TOKEN_STORAGE_KEY = "chat_token";
const AUTH_EVENT_TOKEN_REFRESHED = "auth:token-refreshed";
const AUTH_EVENT_SESSION_EXPIRED = "auth:session-expired";
const AUTH_SESSION_LOCK = "wavechat-auth-session";

export const apiClient = axios.create({
  baseURL: `${env.apiUrl}/api`,
  withCredentials: true,
});

let refreshPromise = null;
let logoutInProgress = false;

function withAuthSessionLock(callback) {
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return navigator.locks.request(AUTH_SESSION_LOCK, callback);
  }
  return callback();
}

export function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = Promise.resolve(
      withAuthSessionLock(() =>
        axios.post(`${env.apiUrl}/api/auth/refresh`, null, { withCredentials: true })
      )
    )
      .then(({ data }) => {
        localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
        window.dispatchEvent(new CustomEvent(AUTH_EVENT_TOKEN_REFRESHED, { detail: data.token }));
        return data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function logoutSession() {
  logoutInProgress = true;
  try {
    if (refreshPromise) {
      try {
        await refreshPromise;
      } catch {
        // Logout should still clear the cookie when an in-flight refresh fails.
      }
    }
    return await withAuthSessionLock(() => apiClient.post("/auth/logout"));
  } finally {
    logoutInProgress = false;
  }
}

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config;
    const isAuthRequest = request?.url?.startsWith("/auth/");
    if (
      error.response?.status !== 401 ||
      !request ||
      request._retry ||
      isAuthRequest ||
      logoutInProgress
    ) {
      return Promise.reject(error);
    }

    request._retry = true;
    try {
      const data = await refreshAccessToken();
      request.headers = request.headers || {};
      request.headers.Authorization = `Bearer ${data.token}`;
      return apiClient(request);
    } catch (refreshError) {
      if (refreshError.response?.status === 401) {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        window.dispatchEvent(new Event(AUTH_EVENT_SESSION_EXPIRED));
      }
      return Promise.reject(error);
    }
  }
);

export function extractApiError(err, fallback) {
  return err?.response?.data?.error || fallback || "Something went wrong";
}

export default apiClient;
