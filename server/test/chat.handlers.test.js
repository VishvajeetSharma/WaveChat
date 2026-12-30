import test from "node:test";
import assert from "node:assert/strict";
import "./setup-env.js";
import messagesService from "../src/modules/messages/messages.service.js";
import usersRepository from "../src/modules/users/users.repository.js";
import {
  createSendRateLimiter,
  registerChatHandlers,
} from "../src/sockets/chat.handlers.js";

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
    emitted: [],
    to() {
      return this;
    },
    emit(event, payload) {
      this.emitted.push({ event, payload });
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
  const originalIsBlocked = usersRepository.isBlocked;
  messagesService.markAllDeliveredTo = async () => [];
  messagesService.sendMessage = async () => ({
    id: 1,
    sender_id: 10,
    receiver_id: 20,
    body: "hello",
    created_at: new Date().toISOString(),
  });
  usersRepository.isBlocked = async () => false;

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
    usersRepository.isBlocked = originalIsBlocked;
  }
});

test("message:new includes sender username", async () => {
  const originalMarkAllDelivered = messagesService.markAllDeliveredTo;
  const originalSendMessage = messagesService.sendMessage;
  const originalIsBlocked = usersRepository.isBlocked;
  messagesService.markAllDeliveredTo = async () => [];
  messagesService.sendMessage = async () => ({
    id: 1,
    sender_id: 10,
    receiver_id: 20,
    body: "hello",
    created_at: new Date().toISOString(),
  });
  usersRepository.isBlocked = async () => false;
  const { handlers, socket, io } = createHarness();
  try {
    registerChatHandlers(io, socket);
    await handlers["message:send"](
      { receiverId: 20, body: "hello", clientId: "client-1" },
      () => {}
    );
    const event = io.emitted.find((item) => item.event === "message:new");
    assert.equal(event.payload.sender_username, "alice");
  } finally {
    messagesService.markAllDeliveredTo = originalMarkAllDelivered;
    messagesService.sendMessage = originalSendMessage;
    usersRepository.isBlocked = originalIsBlocked;
  }
});

test("blocked users cannot send messages", async () => {
  const originalMarkAllDelivered = messagesService.markAllDeliveredTo;
  const originalSendMessage = messagesService.sendMessage;
  const originalIsBlocked = usersRepository.isBlocked;
  messagesService.markAllDeliveredTo = async () => [];
  messagesService.sendMessage = async () => {
    assert.fail("blocked send must not reach message service");
  };
  usersRepository.isBlocked = async () => true;
  const { handlers, socket, io } = createHarness();
  let ackResult;
  try {
    registerChatHandlers(io, socket);
    await handlers["message:send"](
      { receiverId: 20, body: "hello" },
      (result) => {
        ackResult = result;
      }
    );
    assert.equal(ackResult.error, "You cannot message this user");
  } finally {
    messagesService.markAllDeliveredTo = originalMarkAllDelivered;
    messagesService.sendMessage = originalSendMessage;
    usersRepository.isBlocked = originalIsBlocked;
  }
});

test("send limiter allows configured sends then rejects", () => {
  const limiter = createSendRateLimiter({ windowMs: 60_000, max: 2 });
  assert.equal(limiter.allow(10), true);
  assert.equal(limiter.allow(10), true);
  assert.equal(limiter.allow(10), false);
  assert.equal(limiter.allow(11), true);
});