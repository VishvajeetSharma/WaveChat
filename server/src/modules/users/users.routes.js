import { Router } from "express";
import authenticate from "../../middlewares/authenticate.js";
import asyncHandler from "../../errors/asyncHandler.js";
import usersController from "./users.controller.js";
import validate from "../../middlewares/validate.js";
import { sidebarListSchema } from "../../validators/user.validator.js";
import { searchSchema, userActionSchema, reportSchema } from "../../validators/user.validator.js";

const router = Router();

router.use(authenticate);

router.get("/", validate(sidebarListSchema), asyncHandler(usersController.list));
router.get("/search", validate(searchSchema), asyncHandler(usersController.search));
router.post("/:id/block", validate(userActionSchema), asyncHandler(usersController.block));
router.post("/:id/report", validate(reportSchema), asyncHandler(usersController.report));

export default router;
