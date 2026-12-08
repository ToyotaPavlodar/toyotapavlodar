import { z } from "zod";
export const igIntakeSchema = z.object({
  ig_account_id: z.string().min(1).max(100),
  sender_id: z.string().min(1).max(100),
  message_id: z.string().min(1).max(1000),
  text: z.string().max(20000),
  name: z.string().max(200).optional(),
  username: z.string().max(200).optional(),
  sent_at: z.string().datetime({ offset: true }).optional(),
});
