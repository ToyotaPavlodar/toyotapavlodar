import { pageFor } from "./ig-autoreply.server";
import { managerReplyPayload } from "./ig-bot-forward";
import { forwardDirectToBot } from "./ig-bot-forward.server";

const G = "https://graph.facebook.com/v21.0";

export type ReplyResult = { ok: true; botNotified: boolean } | { ok: false; error: string };

/**
 * Send a manager's reply to the client in Instagram Direct, then tell the n8n
 * bot about it as an echo so the bot goes quiet in this conversation.
 */
export async function sendManagerReply(deal: {
  source: string;
  ig_account_id: string | null;
  ig_from_id: string | null;
}, text: string): Promise<ReplyResult> {
  if (deal.source !== "ig_direct" || !deal.ig_account_id || !deal.ig_from_id) {
    return { ok: false, error: "Ответить можно только в карточке из директа Instagram" };
  }
  const page = await pageFor(deal.ig_account_id);
  if (!page) return { ok: false, error: "Нет доступа к этому аккаунту Instagram" };

  let j: { message_id?: string; error?: { message?: string; code?: number; error_subcode?: number } };
  try {
    const r = await fetch(`${G}/${page.id}/messages?access_token=${encodeURIComponent(page.token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipient: { id: deal.ig_from_id }, messaging_type: "RESPONSE", message: { text } }),
      signal: AbortSignal.timeout(15000),
    });
    j = await r.json();
  } catch (e) {
    console.error("Instagram reply failed", e);
    return { ok: false, error: "Instagram не ответил. Сообщение не отправлено, попробуйте ещё раз." };
  }
  if (j.error || !j.message_id) {
    console.error("Instagram reply rejected", JSON.stringify(j.error ?? j));
    const outside = j.error?.error_subcode === 2018278 || j.error?.code === 10;
    return {
      ok: false,
      error: outside
        ? "Instagram не разрешил отправку: клиент писал больше 24 часов назад или у аккаунта нет права на сообщения."
        : `Instagram не принял сообщение: ${j.error?.message ?? "неизвестная ошибка"}`,
    };
  }

  const payload = managerReplyPayload(deal.ig_account_id, deal.ig_from_id, j.message_id, text);
  const forwarded = payload ? await forwardDirectToBot(payload) : "failed";
  // "failed" stays in ig_bot_forwards and is retried by the sync-instagram hook.
  return { ok: true, botNotified: forwarded === "sent" || forwarded === "duplicate" };
}
