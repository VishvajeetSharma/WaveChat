import messagesService from "./messages.service.js";

export const messagesController = {
  async getConversation(req, res) {
    const otherUserId = req.params.userId;
    const { before, limit } = req.query;

    const messages = await messagesService.getConversation({
      currentUserId: req.user.id,
      otherUserId,
      before,
      limit,
    });

    res.json({ messages });
  },

  async updateMessage(req, res) {
    const { message, hiddenUserIds } = await messagesService.updateMessage({
      messageId: req.params.id,
      senderId: req.user.id,
      body: req.body.body,
    });

    const io = req.app.get("io");
    for (const userId of [message.sender_id, message.receiver_id]) {
      io.to(`user:${userId}`).emit("message:updated", {
        ...message,
        hiddenForMe: hiddenUserIds.includes(userId),
      });
    }
    res.json({ message });
  },

  async deleteForEveryone(req, res) {
    const { message, hiddenUserIds } = await messagesService.deleteForEveryone({
      messageId: req.params.id,
      senderId: req.user.id,
    });

    const io = req.app.get("io");
    for (const userId of [message.sender_id, message.receiver_id]) {
      io.to(`user:${userId}`).emit("message:deleted-for-everyone", {
        ...message,
        hiddenForMe: hiddenUserIds.includes(userId),
        wasUnread:
          userId === message.receiver_id &&
          !message.read_at &&
          !hiddenUserIds.includes(userId),
      });
    }
    res.json({ message });
  },

  async deleteForMe(req, res) {
    const message = await messagesService.deleteForMe({
      messageId: req.params.id,
      userId: req.user.id,
    });

    req.app.get("io").to(`user:${req.user.id}`).emit("message:deleted-for-me", {
      messageId: message.id,
      userId: req.user.id,
      senderId: message.sender_id,
      receiverId: message.receiver_id,
      wasUnread: message.receiver_id === req.user.id && !message.read_at,
    });
    res.json({ deleted: true });
  },
};

export default messagesController;
