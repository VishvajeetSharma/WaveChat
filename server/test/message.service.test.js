import test from "node:test";
import assert from "node:assert/strict";
import "./setup-env.js";
import messagesRepository from "../src/modules/messages/messages.repository.js";
import messagesService, {
  isWithinMessageActionWindow,
  MESSAGE_ACTION_WINDOW_MS,
} from "../src/modules/messages/messages.service.js";

test("message actions expire at the six-hour cutoff", () => {
  const now = Date.now();

  assert.equal(isWithinMessageActionWindow(now - MESSAGE_ACTION_WINDOW_MS, now), true);
  assert.equal(isWithinMessageActionWindow(now - MESSAGE_ACTION_WINDOW_MS - 1, now), false);
  assert.equal(isWithinMessageActionWindow("invalid timestamp", now), false);
});

test("expired messages cannot be edited or deleted for everyone", async () => {
  const originalFindOwnedMessage = messagesRepository.findOwnedMessage;
  const originalUpdateMessage = messagesRepository.updateMessage;
  const originalDeleteForEveryone = messagesRepository.deleteForEveryone;
  messagesRepository.findOwnedMessage = async () => ({
    created_at: new Date(Date.now() - MESSAGE_ACTION_WINDOW_MS - 1),
    deleted_for_everyone_at: null,
  });

  test("send passes client id to repository", async () => {
    const originalCreateWithNotification = messagesRepository.createWithNotification;
    let received;
    messagesRepository.createWithNotification = async (values) => {
      received = values;
      return { id: 1 };
    };
    try {
      await messagesService.sendMessage({
        senderId: 1,
        senderUsername: "alice",
        receiverId: 2,
        body: "hello",
        clientId: "client-1",
      });

      assert.equal(received.clientId, "client-1");
    } finally {
      messagesRepository.createWithNotification = originalCreateWithNotification;
    }
  });

  messagesRepository.updateMessage = async () => {
    assert.fail("expired edit must be rejected before persistence");
  };
  messagesRepository.deleteForEveryone = async () => {
    assert.fail("expired delete must be rejected before persistence");
  };

  try {
    await assert.rejects(
      messagesService.updateMessage({ messageId: 1, senderId: 1, body: "edited" }),
      (error) => error.statusCode === 400
    );
    await assert.rejects(
      messagesService.deleteForEveryone({ messageId: 1, senderId: 1 }),
      (error) => error.statusCode === 400
    );
  } finally {
    messagesRepository.findOwnedMessage = originalFindOwnedMessage;
    messagesRepository.updateMessage = originalUpdateMessage;
    messagesRepository.deleteForEveryone = originalDeleteForEveryone;
  }
});

test("send passes reply id to repository", async () => {
  const originalCreateWithNotification = messagesRepository.createWithNotification;
  let received;
  messagesRepository.createWithNotification = async (values) => {
    received = values;
    return { id: 1 };
  };
  try {
    await messagesService.sendMessage({
      senderId: 1,
      senderUsername: "alice",
      receiverId: 2,
      body: "reply",
      replyToId: 99,
    });
    assert.equal(received.replyToId, 99);
  } finally {
    messagesRepository.createWithNotification = originalCreateWithNotification;
  }
});
