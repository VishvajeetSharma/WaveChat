import { Router } from "express";
import authenticate from "../../middlewares/authenticate.js";
import validate from "../../middlewares/validate.js";
import asyncHandler from "../../errors/asyncHandler.js";
import notificationController from "./notification.controller.js";
import {
  subscribeSchema,
  unsubscribeSchema,
  notificationListSchema,
  notificationIdSchema,
  preferencesSchema,
} from "../../validators/notification.validator.js";

const router = Router();

router.get("/vapid-public-key", asyncHandler(notificationController.vapidPublicKey));

router.use(authenticate);
router.post(
  "/subscribe",
  validate(subscribeSchema),
  asyncHandler(notificationController.subscribe)
);
router.post(
  "/unsubscribe",
  validate(unsubscribeSchema),
  asyncHandler(notificationController.unsubscribe)
);
router.get(
  "/",
  validate(notificationListSchema),
  asyncHandler(notificationController.list)
);
router.get("/unread-count", asyncHandler(notificationController.unreadCount));
router.patch(
  "/read-all",
  asyncHandler(notificationController.markAllRead)
);
router.patch(
  "/:id/read",
  validate(notificationIdSchema),
  asyncHandler(notificationController.markRead)
);
router.get("/preferences", asyncHandler(notificationController.getPreferences));
router.patch(
  "/preferences",
  validate(preferencesSchema),
  asyncHandler(notificationController.updatePreferences)
);

export default router;
