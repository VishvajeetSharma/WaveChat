import { Router } from "express";
import rateLimit from "express-rate-limit";
import authenticate from "../../middlewares/authenticate.js";
import validate from "../../middlewares/validate.js";
import asyncHandler from "../../errors/asyncHandler.js";
import messagesController from "./messages.controller.js";
import {
  getConversationSchema,
  messageIdSchema,
  updateMessageSchema,
} from "../../validators/message.validator.js";
import { searchSchema, reactionSchema } from "../../validators/message.validator.js";
import config from "../../config/env.js";

const router = Router();
export const messageEditLimiter = rateLimit({
  windowMs: config.rateLimit.messageEditWindowMs,
  max: config.rateLimit.messageEditMax,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user.id),
  message: { error: "Too many edits. Please try again later." },
});

router.use(authenticate);

router.get("/search", validate(searchSchema), asyncHandler(messagesController.search));

router.get(
  "/:userId",
  validate(getConversationSchema),
  asyncHandler(messagesController.getConversation)
);
router.patch(
  "/:id",
  messageEditLimiter,
  validate(updateMessageSchema),
  asyncHandler(messagesController.updateMessage)
);
router.post(
  "/:id/delete-for-me",
  validate(messageIdSchema),
  asyncHandler(messagesController.deleteForMe)
);
router.delete(
  "/:id",
  validate(messageIdSchema),
  asyncHandler(messagesController.deleteForEveryone)
);
router.post(
  "/:id/reactions",
  validate(reactionSchema),
  asyncHandler(messagesController.addReaction)
);
router.delete(
  "/:id/reactions/:emoji",
  validate(reactionSchema),
  asyncHandler(messagesController.removeReaction)
);

export default router;
