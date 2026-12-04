import config from "../../config/env.js";
import notificationRepository from "./notification.repository.js";
import { AppError } from "../../errors/AppError.js";

export const notificationService = {
  async subscribe({ userId, subscription, userAgent }) {
    if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
      throw AppError.badRequest("Invalid push subscription");
    }
    return notificationRepository.upsertSubscription({
      userId,
      endpoint: subscription.endpoint,
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
      userAgent,
    });
  },

  async unsubscribe({ userId, endpoint }) {
    const removed = await notificationRepository.removeSubscription({ userId, endpoint });
    if (!removed) throw AppError.notFound("Push subscription not found");
  },

  publicKey() {
    return config.vapid.publicKey;
  },

  list({ userId, limit, before }) {
    return notificationRepository.listNotifications({ userId, limit, before });
  },

  unreadCount(userId) {
    return notificationRepository.unreadCount(userId);
  },

  async markRead({ userId, notificationId }) {
    const notification = await notificationRepository.markRead({ userId, notificationId });
    if (!notification) throw AppError.notFound("Notification not found");
    return notification;
  },

  markAllRead(userId) {
    return notificationRepository.markAllRead(userId);
  },

  getPreferences(userId) {
    return notificationRepository.getPreferences(userId);
  },

  updatePreferences({ userId, values }) {
    return notificationRepository.upsertPreferences({ userId, values });
  },
};

export default notificationService;
