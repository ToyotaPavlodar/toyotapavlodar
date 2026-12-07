import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import { initialStageForSource } from "@/lib/crm-stages";
import { directMessageText, isDirectPlaceholder } from "@/lib/ig-direct-text";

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
            if (!m.message || m.message.is_echo || !m.sender?.id) continue;
            // Один диалог = одна карточка; новые сообщения обновляют текст.
            rows.push({
              source: "ig_direct",
              stage: initialStageForSource("ig_direct"),
              source_ref: `igsid:${m.sender.id}`,
              message: directMessageText(m.message.text, m.message.attachments),
              ig_from_id: m.sender.id,
              ig_account_id: entry.id ?? null,
              raw_payload: JSON.parse(JSON.stringify(m)),
            });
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
                // Служебное сообщение без текста не должно затирать настоящий текст клиента.
                .update(
                  row.source === "ig_direct" && isDirectPlaceholder(row.message as string)
                    ? { raw_payload: row.raw_payload as never }
                    : { message: row.message as string, raw_payload: row.raw_payload as never },
                )
                .eq("id", existing.id)
            : await supabaseAdmin.from("crm_deals").insert(row as never).select("id").single();
          if (error) failed++;
          else saved++;
          const dealId = existing?.id ?? (inserted as { id?: string } | null)?.id;
          if (!error && dealId && row.source === "ig_direct" && row.ig_account_id && row.ig_from_id) {
            // Вебхук присылает только номер собеседника: имя, телефон и текст заявки берём из переписки.
            try {
              const { loadDealThread } = await import("@/lib/ig-thread.server");
              const { data: full } = await supabaseAdmin
                .from("crm_deals")
                .select("id, source, source_ref, name, ig_username, phone, ig_from_id, ig_account_id, ig_media_id, message")
                .eq("id", dealId)
                .maybeSingle();
              if (full) await loadDealThread(full);
            } catch {
              // подтянется при следующей проверке или при открытии карточки
            }
          }
          if (!error && row.source === "ig_direct" && row.ig_account_id && row.ig_from_id) {
            // Клиент прислал номер телефона — заводим лид в разделе «Лиды» своего бренда.
            try {
              const { leadFromDirectMessage } = await import("@/lib/ig-direct-lead.server");
              const m = row.raw_payload as { message?: { mid?: string; text?: string } };
              const res = await leadFromDirectMessage({
                igAccountId: row.ig_account_id as string,
                senderId: row.ig_from_id as string,
                text: m.message?.text,
                mid: m.message?.mid,
                dealId,
              });
              if (res === "failed") failed++;
            } catch {
              failed++;
            }
          }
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

        if (rows.length > 0) {
          await supabaseAdmin.from("sync_log").insert({
            kind: "instagram_webhook",
            status: failed ? "partial" : "ok",
            message: `saved: ${saved}, failed: ${failed}`,
          });
        }
        return new Response("ok");
      },
    },
  },
});
