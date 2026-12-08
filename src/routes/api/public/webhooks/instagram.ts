import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import { initialStageForSource } from "@/lib/crm-stages";
import { botForwardPayload } from "@/lib/ig-bot-forward";

type IgBody = {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      field?: string;
      value?: { id?: string; text?: string; from?: { id?: string; username?: string }; media?: { id?: string } };
    }>;
    messaging?: Array<{
      sender?: { id?: string };
      recipient?: { id?: string };
      timestamp?: number;
      message?: { mid?: string; text?: string; is_echo?: boolean; attachments?: Array<{ type?: string }> };
    }>;
  }>;
};

/** Вебхук Instagram: комментарии → столбец «Комментарии», директ → «Директ». */
export const Route = createFileRoute("/api/public/webhooks/instagram")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const expected = process.env.META_WEBHOOK_VERIFY_TOKEN;
        if (
          url.searchParams.get("hub.mode") === "subscribe" &&
          expected &&
          url.searchParams.get("hub.verify_token") === expected
        ) {
          return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
        }
        return new Response("forbidden", { status: 403 });
      },
      POST: async ({ request }) => {
        const raw = await request.text();
        const secret = process.env.META_APP_SECRET;
        if (!secret) return new Response("webhook not configured", { status: 500 });
        const sig = request.headers.get("x-hub-signature-256") ?? "";
        const expected = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
        const a = Buffer.from(sig);
        const b = Buffer.from(expected);
        if (a.length !== b.length || !timingSafeEqual(a, b)) {
          return new Response("bad signature", { status: 401 });
        }
        let body: IgBody;
        try {
          body = JSON.parse(raw);
        } catch {
          return new Response("invalid json", { status: 400 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        let saved = 0;
        let failed = 0;
        let botSent = 0;
        let botFailed = 0;
        const rows: Array<Record<string, unknown>> = [];

        for (const entry of body.entry ?? []) {
          for (const ch of entry.changes ?? []) {
            if (ch.field !== "comments" || !ch.value?.id) continue;
            if (ch.value.from?.id && ch.value.from.id === entry.id) continue; // свой ответ
            rows.push({
              source: "ig_comment",
              stage: initialStageForSource("ig_comment"),
              source_ref: ch.value.id,
              ig_username: ch.value.from?.username ?? null,
              name: ch.value.from?.username ?? null,
              message: ch.value.text ?? null,
              ig_from_id: ch.value.from?.id ?? null,
              ig_account_id: entry.id ?? null,
              ig_media_id: ch.value.media?.id ?? null,
              raw_payload: JSON.parse(JSON.stringify(ch)),
            });
          }
          for (const m of entry.messaging ?? []) {
            if (!m.message || !m.sender?.id || !entry.id) continue;
            const incoming = !m.message.is_echo && m.sender.id !== entry.id;
            if (incoming) {
              try {
                const { ingestDirectMessage } = await import("@/lib/ig-direct-ingest.server");
                if (!m.message.mid) { failed++; continue; }
                await ingestDirectMessage({ account: entry.id, sender: m.sender.id, mid: m.message.mid,
                  text: m.message.text ?? "", attachments: m.message.attachments,
                  sentAt: m.timestamp ? new Date(m.timestamp).toISOString() : undefined });
                saved++;
              } catch { failed++; continue; }
            }
            // The message is saved first; a bot that is down must never cost the CRM a message.
            const payload = botForwardPayload(entry.id, m);
            if (!payload) continue;
            try {
              const { forwardDirectToBot } = await import("@/lib/ig-bot-forward.server");
              const result = await forwardDirectToBot(payload);
              if (result === "sent") botSent++;
              else if (result === "failed") botFailed++;
            } catch { botFailed++; }
          }
        }

        for (const row of rows) {
          const { data: existing, error: readErr } = await supabaseAdmin
            .from("crm_deals")
            .select("id")
            .eq("source", row.source as string)
            .eq("source_ref", row.source_ref as string)
            .maybeSingle();
          if (readErr) {
            failed++;
            continue;
          }
          const { error, data: inserted } = existing
            ? await supabaseAdmin
                .from("crm_deals")
                .update({ message: row.message as string, raw_payload: row.raw_payload as never })
                .eq("id", existing.id)
            : await supabaseAdmin.from("crm_deals").insert(row as never).select("id").single();
          if (error) failed++;
          else saved++;
          const dealId = existing?.id ?? (inserted as { id?: string } | null)?.id;
          if (!error && !existing && dealId && row.source === "ig_comment" && row.ig_account_id) {
            const { autoReplyToComment } = await import("@/lib/ig-autoreply.server");
            await autoReplyToComment({
              dealId,
              igAccountId: row.ig_account_id as string,
              commentId: row.source_ref as string,
              fromId: (row.ig_from_id as string) ?? undefined,
              text: (row.message as string) ?? undefined,
              mediaId: (row.ig_media_id as string) ?? undefined,
            });
          }
        }

        if (rows.length > 0 || saved || failed || botSent || botFailed) {
          await supabaseAdmin.from("sync_log").insert({
            kind: "instagram_webhook",
            status: failed || botFailed ? "partial" : "ok",
            message: `saved: ${saved}, failed: ${failed}` +
              (botSent || botFailed ? `; bot: sent ${botSent}, failed ${botFailed} (failed ones are retried)` : ""),
          });
        }
        return new Response(failed ? "retry" : "ok", { status: failed ? 503 : 200 });
      },
    },
  },
});
