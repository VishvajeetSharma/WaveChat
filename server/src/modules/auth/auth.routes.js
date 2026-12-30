import { Router } from "express";
import rateLimit from "express-rate-limit";
import validate from "../../middlewares/validate.js";
import asyncHandler from "../../errors/asyncHandler.js";
import authController from "./auth.controller.js";
import { signupSchema, loginSchema } from "../../validators/auth.validator.js";
import config from "../../config/env.js";
import requireTrustedOrigin from "./auth-origin.js";
import authenticate from "../../middlewares/authenticate.js";
import { changePasswordSchema } from "../../validators/auth.validator.js";

const router = Router();

// Slows down credential-stuffing / brute-force attempts against auth endpoints.
const authLimiter = rateLimit({
  windowMs: config.rateLimit.authWindowMs,
  max: config.rateLimit.authMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many attempts. Please try again later." },
});

router.post("/signup", authLimiter, validate(signupSchema), asyncHandler(authController.signup));
router.post("/login", authLimiter, validate(loginSchema), asyncHandler(authController.login));
router.post("/refresh", requireTrustedOrigin, asyncHandler(authController.refresh));
router.post("/logout", requireTrustedOrigin, asyncHandler(authController.logout));
router.patch(
  "/password",
  authenticate,
  validate(changePasswordSchema),
  asyncHandler(authController.changePassword)
);
router.post("/logout-all", authenticate, asyncHandler(authController.logoutAll));

export default router;
