import { z } from "zod";

export const sidebarListSchema = {
  query: z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    before: z.string().datetime().optional(),
    beforeId: z.coerce.number().int().positive().optional(),
  }),
};

export const searchSchema = {
  query: z.object({
    q: z.string().trim().min(1).max(32),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
};

export const userActionSchema = {
  params: z.object({ id: z.coerce.number().int().positive() }),
};

export const reportSchema = {
  ...userActionSchema,
  body: z.object({ reason: z.string().trim().min(3).max(1000) }),
};
