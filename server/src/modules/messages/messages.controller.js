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
    const message = await messagesService.updateMessage({
      messageId: req.params.id,
      senderId: req.user.id,
      body: req.body.body,
    });

    req.app
      .get("io")
      .to(`user:${message.sender_id}`)
      .to(`user:${message.receiver_id}`)
      .emit("message:updated", message);
    res.json({ message });
  },

  async deleteMessage(req, res) {
    const message = await messagesService.deleteMessage({
      messageId: req.params.id,
      senderId: req.user.id,
    });

    req.app
      .get("io")
      .to(`user:${message.sender_id}`)
      .to(`user:${message.receiver_id}`)
      .emit("message:deleted", {
        messageId: message.id,
        senderId: message.sender_id,
        receiverId: message.receiver_id,
      });
    res.json({ deleted: true });
  },
};

export default messagesController;
