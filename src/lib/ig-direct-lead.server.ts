import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { pageFor } from "./ig-autoreply.server";
import { fetchIgProfile } from "./ig-thread.server";
import { parseDirectForm } from "./ig-direct-text";
import { findKzPhone, nameNearPhone, phoneVariants, pickLeadName } from "./ig-direct-lead";

const db = supabaseAdmin as unknown as { from: (t: string) => any };

type Msg = { mid: string; text: string; at: string };

async function notifyTelegram(chatId: string | null, text: string): Promise<string> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return "telegram: нет токена бота";
  if (!chatId) return "telegram: группа не указана";
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
    const j: any = await r.json();
    return j.ok ? "telegram: ok" : `telegram: ${j.description ?? r.status}`;
  } catch (e) {
    return `telegram: ${e instanceof Error ? e.message : "ошибка сети"}`;
  }
}

/**
 * Сообщение в директ с номером телефона → лид в разделе «Лиды» своего бренда.
 * Тот же номер в этом бренде второй лид не создаёт: сообщение дописывается в историю лида.
 */
export async function leadFromDirectMessage(args: {
  igAccountId: string;
  senderId: string;
  text: string | null | undefined;
  mid?: string;
  dealId?: string;
}): Promise<"created" | "updated" | "skipped" | "failed"> {
  const found = findKzPhone(args.text);
  if (!found) return "skipped";
  const text = (args.text ?? "").trim();

  const { data: acc } = await db
    .from("ig_autoreply")
    .select("ig_username, brand_id, tg_chat_id")
    .eq("ig_account_id", args.igAccountId)
    .maybeSingle();
  if (!acc?.brand_id) return "skipped"; // аккаунт не привязан к бренду — лиды брендов не смешиваем

  const msg: Msg = { mid: args.mid ?? `${args.senderId}:${text}`, text, at: new Date().toISOString() };
  const appendTo = async (lead: { id: string; raw_payload: any }) => {
    const raw = lead.raw_payload && typeof lead.raw_payload === "object" ? lead.raw_payload : {};
    const messages: Msg[] = Array.isArray(raw.ig_messages) ? raw.ig_messages : [];
    if (messages.some((m) => m.mid === msg.mid)) return "updated" as const; // повторная доставка от Meta
    const { error } = await db
      .from("leads")
      .update({ raw_payload: { ...raw, ig_messages: [...messages, msg].slice(-50) } })
      .eq("id", lead.id);
    return error ? ("failed" as const) : ("updated" as const);
  };
  const findExisting = async () => {
    const { data } = await db
      .from("leads")
      .select("id, raw_payload")
      .eq("brand_id", acc.brand_id)
      .in("phone", phoneVariants(found.phone))
      .order("created_at", { ascending: true })
      .limit(1);
    return (data?.[0] as { id: string; raw_payload: any } | undefined) ?? null;
  };

  const existing = await findExisting();
  if (existing) return appendTo(existing);

  let profile: { username: string | null; name: string | null } = { username: null, name: null };
  try {
    const page = await pageFor(args.igAccountId);
    if (page) profile = await fetchIgProfile(args.senderId, page.token);
  } catch {
    // без профиля возьмём имя из сообщения
  }
  const form = parseDirectForm(text);
  const name = pickLeadName({
    fromText: form.name ? null : nameNearPhone(text, found.raw),
    fromForm: form.name,
    profileName: profile.name,
    username: profile.username,
  });
  const who = profile.username ? ` · @${profile.username}` : "";
  const { error } = await db.from("leads").insert({
    source: "instagram",
    source_ref: `ig:${args.igAccountId}:${found.phone}`,
    brand_id: acc.brand_id,
    name,
    phone: found.phone,
    city: form.city,
    comment: `Директ Instagram @${acc.ig_username ?? args.igAccountId}${who}: ${text}`.slice(0, 2000),
    raw_payload: {
      ig_username: profile.username,
      ig_sender_id: args.senderId,
      ig_account: acc.ig_username,
      ig_messages: [msg],
    },
  });
  if (error) {
    // Два события одновременно: лид уже создан соседним запросом.
    if (/duplicate key|23505|unique constraint/i.test(error.message)) {
      const again = await findExisting();
      return again ? appendTo(again) : "failed";
    }
    await db.from("sync_log").insert({ kind: "instagram_lead", status: "error", message: error.message.slice(0, 300) });
    return "failed";
  }

  if (args.dealId) {
    // В карточке директа дополняем только пустые поля.
    await db.from("crm_deals").update({ phone: found.phone }).eq("id", args.dealId).is("phone", null);
    await db.from("crm_deals").update({ name }).eq("id", args.dealId).is("name", null);
  }
  const tg = await notifyTelegram(
    acc.tg_chat_id,
    `🆕 Лид из Instagram @${acc.ig_username}: ${name}, ${found.phone}, текст: ${text.slice(0, 500)}`,
  );
  await db.from("sync_log").insert({
    kind: "instagram_lead",
    status: tg === "telegram: ok" ? "ok" : "partial",
    message: `лид создан (@${acc.ig_username}); ${tg}`.slice(0, 300),
  });
  return "created";
}
