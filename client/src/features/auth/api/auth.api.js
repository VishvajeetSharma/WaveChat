import apiClient, {
  logoutSession,
  refreshAccessToken,
} from "../../../lib/apiClient.js";

export const authApi = {
  login(username, password) {
    return apiClient.post("/auth/login", { username, password }).then((r) => r.data);
  },
  signup(username, password) {
    return apiClient.post("/auth/signup", { username, password }).then((r) => r.data);
  },
  refresh() {
    return refreshAccessToken();
  },
  logout() {
    return logoutSession();
  },
  changePassword(currentPassword, newPassword) {
    return apiClient.patch("/auth/password", { currentPassword, newPassword });
  },
  logoutAll() {
    return apiClient.post("/auth/logout-all");
  },
};

export default authApi;
