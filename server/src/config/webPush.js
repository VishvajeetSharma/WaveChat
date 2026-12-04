import * as webPushModule from "web-push";
import config from "./env.js";
import logger from "../utils/logger.js";

export const webPush = webPushModule.default || webPushModule;

export const pushConfigured =
  Boolean(config.vapid.publicKey) &&
  Boolean(config.vapid.privateKey) &&
  Boolean(config.vapid.subject);

export function initializeWebPush() {
  if (config.isProduction && !pushConfigured) {
    throw new Error(
      "VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT are required in production"
    );
  }

  if (!pushConfigured) {
    logger.warn("Web Push is not configured; notification delivery is disabled");
    return false;
  }

  webPush.setVapidDetails(
    config.vapid.subject,
    config.vapid.publicKey,
    config.vapid.privateKey
  );
  logger.info("Web Push VAPID configuration initialized");
  return true;
}

export default webPush;
