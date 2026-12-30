import apiClient from "../../../lib/apiClient.js";

export const chatApi = {
  getContacts({ before, beforeId, limit = 50 } = {}) {
    return apiClient
      .get("/users", { params: { before, beforeId, limit } })
      .then((r) => r.data.users);
  },
  getConversation(userId, { before, limit = 50 } = {}) {
    return apiClient
      .get(`/messages/${userId}`, { params: { before, limit } })
      .then((r) => r.data.messages);
  },
  updateMessage(messageId, body) {
    return apiClient.patch(`/messages/${messageId}`, { body }).then((r) => r.data.message);
  },
  deleteMessageForMe(messageId) {
    return apiClient.post(`/messages/${messageId}/delete-for-me`);
  },
  deleteMessageForEveryone(messageId) {
    return apiClient.delete(`/messages/${messageId}`).then((r) => r.data.message);
  },
  searchUsers(query) {
    return apiClient
      .get("/users/search", { params: { q: query, limit: 20 } })
      .then((r) => r.data.users);
  },
  blockUser(userId) {
    return apiClient.post(`/users/${userId}/block`);
  },
  reportUser(userId, reason) {
    return apiClient.post(`/users/${userId}/report`, { reason });
  },
  searchMessages(query, conversationId) {
    return apiClient
      .get("/messages/search", {
        params: { q: query, conversationId, limit: 50 },
      })
      .then((r) => r.data.messages);
  },
  addReaction(messageId, emoji) {
    return apiClient
      .post(`/messages/${messageId}/reactions`, { emoji })
      .then((r) => r.data.reactions);
  },
  removeReaction(messageId, emoji) {
    return apiClient
      .delete(`/messages/${messageId}/reactions/${encodeURIComponent(emoji)}`)
      .then((r) => r.data.reactions);
  },
};

export default chatApi;
