import { z } from "zod";

export const sidebarListSchema = {
  query: z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    before: z.string().datetime().optional(),
    beforeId: z.coerce.number().int().positive().optional(),
  }),
};
