import apiClient from "../../../lib/apiClient.js";

export const notificationApi = {
  getPublicKey() {
    return apiClient
      .get("/notifications/vapid-public-key")
      .then((response) => response.data.publicKey);
  },
  subscribe(subscription) {
    return apiClient
      .post("/notifications/subscribe", subscription)
      .then((response) => response.data.subscription);
  },
  unsubscribe(endpoint, accessToken) {
    return apiClient
      .post("/notifications/unsubscribe", { endpoint }, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      })
      .then((response) => response.data);
  },
  list(limit = 20, before) {
    return apiClient
      .get("/notifications", { params: { limit, before } })
      .then((response) => response.data.notifications);
  },
  unreadCount() {
    return apiClient
      .get("/notifications/unread-count")
      .then((response) => response.data.count);
  },
  markRead(id) {
    return apiClient
      .patch(`/notifications/${id}/read`)
      .then((response) => response.data.notification);
  },
  markAllRead() {
    return apiClient
      .patch("/notifications/read-all")
      .then((response) => response.data.count);
  },
  getPreferences() {
    return apiClient
      .get("/notifications/preferences")
      .then((response) => response.data.preferences);
  },
  updatePreferences(preferences) {
    return apiClient
      .patch("/notifications/preferences", preferences)
      .then((response) => response.data.preferences);
  },
};

export default notificationApi;
