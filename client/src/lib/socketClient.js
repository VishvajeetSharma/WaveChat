import { io } from "socket.io-client";
import env from "../config/env.js";
import { refreshAccessToken } from "./apiClient.js";

let socket = null;

function authCallback(callback) {
  callback({ token: localStorage.getItem("chat_token") });
}

export function connectSocket() {
  if (socket) return socket;

  socket = io(env.apiUrl, { auth: authCallback, autoConnect: true });
  socket.on("connect_error", async () => {
    try {
      await refreshAccessToken();
      socket?.connect();
    } catch (error) {
      console.error("Could not refresh socket authentication:", error);
    }
  });
  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export default { connectSocket, getSocket, disconnectSocket };
