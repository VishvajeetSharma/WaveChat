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
};

export default chatApi;
