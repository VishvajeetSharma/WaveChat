import apiClient from "../../../lib/apiClient.js";

export const chatApi = {
  getContacts() {
    return apiClient.get("/users").then((r) => r.data.users);
  },
  getConversation(userId) {
    return apiClient.get(`/messages/${userId}`).then((r) => r.data.messages);
  },
  updateMessage(messageId, body) {
    return apiClient.patch(`/messages/${messageId}`, { body }).then((r) => r.data.message);
  },
  deleteMessage(messageId) {
    return apiClient.delete(`/messages/${messageId}`);
  },
};

export default chatApi;
