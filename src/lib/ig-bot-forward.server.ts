import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { N8N_DM_WEBHOOK_URL, type BotForwardPayload } from "./ig-bot-forward";

const MAX_INLINE_ATTEMPTS = 3;
const MAX_TOTAL_ATTEMPTS = 9;

type ForwardResult = "sent" | "duplicate" | "failed" | "not_configured" | "unknown_account";

async function post(payload: BotForwardPayload, secret: string): Promise<string | null> {
  let last = "no attempt";
  for (let i = 0; i < MAX_INLINE_ATTEMPTS; i++) {
    try {
      const r = await fetch(N8N_DM_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-bot-secret": secret },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(4000),
      });
      if (r.ok) return null;
      last = `n8n ${r.status}`;
      if (r.status < 500) return last; // 4xx will not fix itself on retry
    } catch (e) {
      last = e instanceof Error ? e.message.slice(0, 200) : "network error";
    }
  }
  return last;
}

async function deliver(payload: BotForwardPayload, attemptsSoFar: number, secret: string): Promise<boolean> {
  const error = await post(payload, secret);
  await supabaseAdmin
    .from("ig_bot_forwards")
    .update({
      status: error ? "failed" : "sent",
      attempts: attemptsSoFar + MAX_INLINE_ATTEMPTS,
      last_error: error,
    })
    .eq("ig_account_id", payload.ig_account_id)
    .eq("mid", payload.mid);
  return !error;
}

/**
 * Hand one Direct event to the n8n bot exactly once. The claim row is written
 * first, so a Meta redelivery of the same message never reaches the bot twice;
 * a failed delivery stays in the table and is retried by retryBotForwards.
 */
export async function forwardDirectToBot(payload: BotForwardPayload): Promise<ForwardResult> {
  const secret = process.env["N8N_BOT_SECRET"];
  if (!secret) return "not_configured";
  const { data: account } = await supabaseAdmin
    .from("ig_autoreply")
    .select("ig_account_id")
    .eq("ig_account_id", payload.ig_account_id)
    .maybeSingle();
  if (!account) return "unknown_account";
  const { data: claimed, error } = await supabaseAdmin
    .from("ig_bot_forwards")
    .upsert(
      { ig_account_id: payload.ig_account_id, mid: payload.mid, is_echo: payload.is_echo, payload },
      { onConflict: "ig_account_id,mid", ignoreDuplicates: true },
    )
    .select("mid");
  if (error) return "failed";
  if (!claimed?.length) return "duplicate";
  return (await deliver(payload, 0, secret)) ? "sent" : "failed";
}

/** Retry deliveries the bot did not accept (last 24 hours, bounded attempts). */
export async function retryBotForwards(): Promise<{ retried: number; sent: number }> {
  const secret = process.env["N8N_BOT_SECRET"];
  if (!secret) return { retried: 0, sent: 0 };
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const stale = new Date(Date.now() - 2 * 60_000).toISOString();
  const { data } = await supabaseAdmin
    .from("ig_bot_forwards")
    .select("payload, attempts, status, updated_at")
    .neq("status", "sent")
    .gte("created_at", since)
    .lt("updated_at", stale)
    .lt("attempts", MAX_TOTAL_ATTEMPTS)
    .order("created_at")
    .limit(20);
  let sent = 0;
  for (const row of data ?? []) {
    if (await deliver(row.payload as unknown as BotForwardPayload, row.attempts, secret)) sent++;
  }
  return { retried: data?.length ?? 0, sent };
}
