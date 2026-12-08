import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { botLeadInterest } from "./ig-bot-forward";
import { findKzPhone } from "./ig-direct-lead";
import { notifyTelegram } from "./ig-direct-lead.server";
import type { IgBotLead } from "./ig-bot-lead-schema";

/**
 * Save a lead the n8n bot collected in Direct. One lead per client and brand:
 * an existing lead (by phone or by the same Instagram client) is completed,
 * never duplicated, and what staff already entered is kept.
 */
export async function saveBotLead(d: IgBotLead): Promise<"created" | "updated" | "skipped"> {
  const phone = d.phone ? findKzPhone(d.phone)?.phone ?? null : null;
  if (d.phone && d.phone.trim() && !phone) throw new BotLeadInputError("phone is not a Kazakhstan mobile number");
  const { data: acc, error: accError } = await supabaseAdmin
    .from("ig_autoreply")
    .select("ig_username, brand_id, tg_chat_id")
    .eq("ig_account_id", d.ig_account_id)
    .maybeSingle();
  if (accError) throw new Error(accError.message);
  if (!acc?.brand_id) throw new BotLeadInputError("unknown ig_account_id");
  const interest = botLeadInterest(d);
  const name = d.name?.trim() || null;
  const summary = d.summary?.trim() || null;
  // Generated RPC types omit SQL argument nullability; preserve actual NULLs at this boundary.
  const rpcClient = supabaseAdmin as unknown as {
    rpc: (name: string, args: Record<string, string | null>) => Promise<{ data: unknown; error: { message: string } | null }>;
  };
  const { data, error } = await rpcClient.rpc("upsert_ig_bot_lead", {
    p_account: d.ig_account_id, p_sender: d.ig_user_id, p_username: d.ig_username?.trim() || null,
    p_name: name, p_phone: phone, p_interest: interest, p_summary: summary,
  });
  if (error) {
    await supabaseAdmin.from("sync_log").insert({ kind: "instagram_bot_lead", status: "error", message: error.message.slice(0, 300) });
    throw new Error(error.message);
  }
  const result = data as { lead_id?: string | null; created?: boolean } | null;
  if (!result?.lead_id) return "skipped";
  if (!result.created) return "updated";
  const tg = await notifyTelegram(
    acc.tg_chat_id,
    `🆕 Лид из Instagram @${acc.ig_username} (бот): ${name ?? (d.ig_username ? "@" + d.ig_username : "клиент")}, ${phone}` +
      (interest ? `, интерес: ${interest}` : "") + (summary ? `\n${summary.slice(0, 500)}` : ""),
  );
  await supabaseAdmin.from("sync_log").insert({
    kind: "instagram_bot_lead", status: tg === "telegram: ok" ? "ok" : "partial",
    message: `лид от бота создан (@${acc.ig_username}); ${tg}`.slice(0, 300),
  });
  return "created";
}

export class BotLeadInputError extends Error {}
