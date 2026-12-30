import test from "node:test";
import assert from "node:assert/strict";
import messagesService from "../src/modules/messages/messages.service.js";
import { registerChatHandlers } from "../src/sockets/chat.handlers.js";

function createHarness() {
  const handlers = {};
  const socket = {
    id: "socket-1",
    user: { id: 10, username: "alice" },
    join() {},
    emit() {},
    on(event, handler) {
      handlers[event] = handler;
    },
  };
  const io = {
    emit() {},
    to() {
      return this;
    },
  };
  return { handlers, socket, io };
}

test("null socket payloads do not crash handlers", async () => {
  const originalMarkAllDelivered = messagesService.markAllDeliveredTo;
  messagesService.markAllDeliveredTo = async () => [];
  const { handlers, socket, io } = createHarness();
  let ackResult;

  try {
    registerChatHandlers(io, socket);
    await handlers["message:send"](null, (result) => {
      ackResult = result;
    });
    handlers["message:typing"](null);
    await handlers["message:read"](null);
    assert.equal(ackResult.error, "Invalid message payload");
  } finally {
    messagesService.markAllDeliveredTo = originalMarkAllDelivered;
  }
});

test("non-function send acknowledgement does not crash", async () => {
  const originalMarkAllDelivered = messagesService.markAllDeliveredTo;
  const originalSendMessage = messagesService.sendMessage;
  messagesService.markAllDeliveredTo = async () => [];
  messagesService.sendMessage = async () => ({
    id: 1,
    sender_id: 10,
    receiver_id: 20,
    body: "hello",
    created_at: new Date().toISOString(),
  });
  const { handlers, socket, io } = createHarness();

  try {
    registerChatHandlers(io, socket);
    await handlers["message:send"](
      { receiverId: 20, body: "hello", clientId: "client-1" },
      "not-a-function"
    );
  } finally {
    messagesService.markAllDeliveredTo = originalMarkAllDelivered;
    messagesService.sendMessage = originalSendMessage;
  }
});