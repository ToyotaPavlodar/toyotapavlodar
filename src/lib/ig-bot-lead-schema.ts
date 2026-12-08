import { z } from "zod";

const optionalText = (max: number) => z.string().max(max).nullish();

/** Lead collected by the n8n Direct bot. */
export const igBotLeadSchema = z.object({
  event: z.enum(["lead_created", "lead_updated"]).optional(),
  ig_account_id: z.string().min(1).max(100),
  ig_user_id: z.string().min(1).max(100),
  ig_username: optionalText(200),
  brand: optionalText(50),
  name: optionalText(200),
  phone: optionalText(40),
  interest: optionalText(500),
  model: optionalText(200),
  payment: optionalText(200),
  city: optionalText(200),
  summary: optionalText(4000),
});
export type IgBotLead = z.infer<typeof igBotLeadSchema>;
