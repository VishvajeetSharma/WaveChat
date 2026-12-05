import config from "../../config/env.js";
import { AppError } from "../../errors/AppError.js";

export function requireTrustedOrigin(req, res, next) {
  const origin = req.get("origin");
  if (!origin || !config.clientOrigins.includes(origin)) {
    return next(new AppError("Request origin is not allowed", 403));
  }
  next();
}

export default requireTrustedOrigin;
