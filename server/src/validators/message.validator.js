import { z } from "zod";

export const getConversationSchema = {
  params: z.object({
    userId: z.coerce.number().int().positive(),
  }),
  query: z.object({
    before: z.string().datetime().optional().or(z.literal("")).transform((v) => v || undefined),
    limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  }),
};

export const messageIdSchema = {
  params: z.object({
    id: z.coerce.number().int().positive(),
  }),
};

export const updateMessageSchema = {
  ...messageIdSchema,
  body: z.object({
    body: z.string().trim().min(1).max(4000),
  }),
};

export const searchSchema = {
  query: z.object({
    q: z.string().trim().min(1).max(100),
    conversationId: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  }),
};

export const reactionSchema = {
  params: z.object({
    id: z.coerce.number().int().positive(),
    emoji: z.string().optional(),
  }),
  body: z.object({ emoji: z.string().min(1).max(32) }).optional(),
};
