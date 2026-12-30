import messagesRepository from "./messages.repository.js";
import { AppError } from "../../errors/AppError.js";

const MAX_MESSAGE_LENGTH = 4000;
export const MESSAGE_ACTION_WINDOW_MS = 6 * 60 * 60 * 1000;

export function isWithinMessageActionWindow(createdAt, now = Date.now()) {
  const timestamp = new Date(createdAt).getTime();
  return Number.isFinite(timestamp) && timestamp + MESSAGE_ACTION_WINDOW_MS >= now;
}

function assertMessageCanBeChanged(message) {
  if (message.deleted_for_everyone_at) {
    throw AppError.badRequest("Deleted messages cannot be changed");
  }
  if (!isWithinMessageActionWindow(message.created_at)) {
    throw AppError.badRequest("This action is only available for 6 hours after sending");
  }
}

export const messagesService = {
  async getConversation({ currentUserId, otherUserId, before, limit }) {
    const messages = await messagesRepository.findConversation({
      userAId: currentUserId,
      userBId: otherUserId,
      viewerId: currentUserId,
      before,
      limit,
    });

    // NOTE: loading history deliberately does NOT mark messages as seen.
    // "Seen" is reported over the socket (message:read) so the sender can be
    // notified in real time; the client emits it once the chat is actually
    // on screen.
    return messages;
  },

  async sendMessage({
    senderId,
    senderUsername,
    receiverId,
    body,
    clientId,
    replyToId,
  }) {
    const trimmed = (body || "").trim();

    if (!trimmed) {
      throw AppError.badRequest("Message cannot be empty");
    }
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      throw AppError.badRequest(`Message must be under ${MAX_MESSAGE_LENGTH} characters`);
    }
    if (!Number.isInteger(receiverId)) {
      throw AppError.badRequest("Invalid recipient");
    }
    if (receiverId === senderId) {
      throw AppError.badRequest("Cannot message yourself");
    }
    if (
      clientId !== undefined &&
      (typeof clientId !== "string" || clientId.length > 64)
    ) {
      throw AppError.badRequest("Invalid client id");
    }

    return messagesRepository.createWithNotification({
      senderId,
      senderUsername,
      receiverId,
      body: trimmed,
      clientId: clientId || null,
      replyToId,
    });
  },

  async search({ currentUserId, conversationId, query, limit }) {
    return messagesRepository.search({ currentUserId, conversationId, query, limit });
  },

  async addReaction({ messageId, userId, emoji }) {
    if (!/^.{1,32}$/u.test(emoji)) throw AppError.badRequest("Invalid emoji");
    await messagesRepository.addReaction({ messageId, userId, emoji });
  },

  async removeReaction({ messageId, userId, emoji }) {
    await messagesRepository.removeReaction({ messageId, userId, emoji });
  },

  async updateMessage({ messageId, senderId, body }) {
    const trimmed = body.trim();
    if (!trimmed) throw AppError.badRequest("Message cannot be empty");
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      throw AppError.badRequest(`Message must be under ${MAX_MESSAGE_LENGTH} characters`);
    }

    let existing = await messagesRepository.findOwnedMessage({ messageId, senderId });
    if (!existing) throw AppError.notFound("Message not found");
    assertMessageCanBeChanged(existing);

    const result = await messagesRepository.updateMessage({
      messageId,
      senderId,
      body: trimmed,
    });
    if (!result) {
      existing = await messagesRepository.findOwnedMessage({ messageId, senderId });
      if (!existing) throw AppError.notFound("Message not found");
      assertMessageCanBeChanged(existing);
      throw AppError.conflict("Message changed before the edit could be saved");
    }
    return result;
  },

  async deleteForEveryone({ messageId, senderId }) {
    let existing = await messagesRepository.findOwnedMessage({ messageId, senderId });
    if (!existing) throw AppError.notFound("Message not found");
    assertMessageCanBeChanged(existing);

    const result = await messagesRepository.deleteForEveryone({ messageId, senderId });
    if (!result) {
      existing = await messagesRepository.findOwnedMessage({ messageId, senderId });
      if (!existing) throw AppError.notFound("Message not found");
      assertMessageCanBeChanged(existing);
      throw AppError.conflict("Message changed before it could be deleted");
    }
    return result;
  },

  async deleteForMe({ messageId, userId }) {
    const message = await messagesRepository.deleteForMe({ messageId, userId });
    if (!message) throw AppError.notFound("Message not found");
    return message;
  },

  /** @returns {Promise<{id:number, read_at:string}[]>} messages that just turned "seen" */
  async markConversationRead({ senderId, receiverId }) {
    return messagesRepository.markRead({ senderId, receiverId });
  },

  async markDelivered(messageId) {
    return messagesRepository.markDelivered(messageId);
  },

  /** @returns {Promise<{id:number, sender_id:number, delivered_at:string}[]>} */
  async markAllDeliveredTo(receiverId) {
    return messagesRepository.markAllDelivered(receiverId);
  },
};

export default messagesService;
