import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { pageFor } from "./ig-autoreply.server";
import { fetchIgProfile } from "./ig-thread.server";
import { parseDirectForm } from "./ig-direct-text";
import { findKzPhone, nameNearPhone, pickLeadName } from "./ig-direct-lead";

export async function notifyTelegram(chatId: string | null, text: string): Promise<string> {
  const token = process.env["TELEGRAM_BOT_TOKEN"];
  if (!token || !chatId) return "telegram: не настроен";
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }), signal: AbortSignal.timeout(10000),
    });
    const j = await r.json() as { ok?: boolean; description?: string };
    return j.ok ? "telegram: ok" : `telegram: ${j.description ?? r.status}`;
  } catch { return "telegram: ошибка отправки"; }
}

/** Transactional history and phone/brand deduplication shared by Meta, polling and n8n. */
export async function leadFromDirectMessage(args: {
  igAccountId: string; senderId: string; mid: string; text: string | null | undefined;
  sentAt?: string | undefined; name?: string | undefined; username?: string | undefined;
}): Promise<"created" | "updated" | "skipped" | "failed"> {
  const text = (args.text ?? "").trim();
  const found = findKzPhone(text);
  const { data: acc, error: accountError } = await supabaseAdmin.from("ig_autoreply")
    .select("ig_username, brand_id, tg_chat_id").eq("ig_account_id", args.igAccountId).maybeSingle();
  if (accountError || !acc?.brand_id) return "failed";
  const form = parseDirectForm(text);
  const textName = found && !form.name ? nameNearPhone(text, found.raw) : null;
  let profile = { name: args.name ?? null, username: args.username ?? null };
  // Profile enrichment is optional; failure must never prevent saving the inbound message.
  if (found && !textName && !form.name && !profile.name) {
    try {
      const page = await pageFor(args.igAccountId);
      if (page) profile = await fetchIgProfile(args.senderId, page.token);
    } catch { /* The message itself is enough to create the lead. */ }
  }
  const name = pickLeadName({ fromText: textName, fromForm: form.name, profileName: profile.name, username: profile.username });
  // Generated RPC types omit SQL argument nullability; preserve actual NULLs at this boundary.
  const rpcClient = supabaseAdmin as unknown as {
    rpc: (name: string, args: Record<string, string | null>) => Promise<{ data: unknown; error: { message: string } | null }>;
  };
  const { data, error } = await rpcClient.rpc("ingest_ig_direct_message", {
    p_account: args.igAccountId, p_sender: args.senderId, p_mid: args.mid, p_text: text,
    p_phone: found?.phone ?? null, p_name: name, p_username: profile.username, p_city: form.city,
    p_at: args.sentAt ?? new Date().toISOString(),
  });
  if (error) {
    await supabaseAdmin.from("sync_log").insert({ kind: "instagram_lead", status: "error", message: error.message.slice(0,300) });
    return "failed";
  }
  const result = data as { lead_id?: string | null; created?: boolean } | null;
  if (!result?.created) return result?.lead_id ? "updated" : "skipped";
  const tg = await notifyTelegram(acc.tg_chat_id, `🆕 Лид из Instagram @${acc.ig_username}: ${name}, ${found?.phone}, текст: ${text.slice(0,500)}`);
  await supabaseAdmin.from("sync_log").insert({ kind: "instagram_lead", status: tg === "telegram: ok" ? "ok" : "partial", message: `лид создан (@${acc.ig_username}); ${tg}`.slice(0,300) });
  return "created";
}
