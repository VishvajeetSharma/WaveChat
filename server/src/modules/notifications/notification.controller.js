import notificationService from "./notification.service.js";

export const notificationController = {
  async vapidPublicKey(req, res) {
    res.json({ publicKey: notificationService.publicKey() });
  },

  async subscribe(req, res) {
    const subscription = await notificationService.subscribe({
      userId: req.user.id,
      subscription: req.body,
      userAgent: req.headers["user-agent"],
    });
    res.status(201).json({ subscription });
  },

  async unsubscribe(req, res) {
    await notificationService.unsubscribe({
      userId: req.user.id,
      endpoint: req.body.endpoint,
    });
    res.json({ unsubscribed: true });
  },

  async list(req, res) {
    const notifications = await notificationService.list({
      userId: req.user.id,
      limit: req.query.limit,
      before: req.query.before,
    });
    res.json({ notifications });
  },

  async unreadCount(req, res) {
    const count = await notificationService.unreadCount(req.user.id);
    res.json({ count });
  },

  async markRead(req, res) {
    const notification = await notificationService.markRead({
      userId: req.user.id,
      notificationId: req.params.id,
    });
    res.json({ notification });
  },

  async markAllRead(req, res) {
    const count = await notificationService.markAllRead(req.user.id);
    res.json({ count });
  },

  async getPreferences(req, res) {
    const preferences = await notificationService.getPreferences(req.user.id);
    res.json({ preferences });
  },

  async updatePreferences(req, res) {
    const preferences = await notificationService.updatePreferences({
      userId: req.user.id,
      values: req.body,
    });
    res.json({ preferences });
  },
};

export default notificationController;
