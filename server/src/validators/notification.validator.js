import { z } from "zod";

export const subscribeSchema = {
  body: z.object({
    endpoint: z.string().url().max(2048),
    keys: z.object({
      p256dh: z.string().min(1).max(512),
      auth: z.string().min(1).max(512),
    }),
  }),
};

export const unsubscribeSchema = {
  body: z.object({
    endpoint: z.string().url().max(2048),
  }),
};

export const notificationListSchema = {
  query: z.object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    before: z.string().datetime().optional(),
  }),
};

export const notificationIdSchema = {
  params: z.object({
    id: z.string().uuid(),
  }),
};

export const preferencesSchema = {
  body: z.object({
    desktopEnabled: z.boolean().optional(),
    messagePreviewsEnabled: z.boolean().optional(),
    soundEnabled: z.boolean().optional(),
    showWhenChatOpen: z.boolean().optional(),
    mutedConversationIds: z.array(z.number().int().positive()).max(500).optional(),
  }),
};
