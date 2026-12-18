import { Router } from "express";
import authenticate from "../../middlewares/authenticate.js";
import validate from "../../middlewares/validate.js";
import asyncHandler from "../../errors/asyncHandler.js";
import messagesController from "./messages.controller.js";
import {
  getConversationSchema,
  messageIdSchema,
  updateMessageSchema,
} from "../../validators/message.validator.js";

const router = Router();

router.use(authenticate);

router.get(
  "/:userId",
  validate(getConversationSchema),
  asyncHandler(messagesController.getConversation)
);
router.patch(
  "/:id",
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

export default router;
