import { streamResponse } from "@lovable.dev/ai-gateway";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { DEFAULT_IG_AUTOREPLY_INSTRUCTIONS } from "./ig-autoreply-prompt";
import { buildAutoReplyInput, cleanReply, DM_INPUT_SUFFIX, dmText, shouldAutoReply } from "./ig-autoreply-rules";

const G = "https://graph.facebook.com/v21.0";
const db = supabaseAdmin as unknown as { from: (t: string) => any };

async function pageTokenFor(igAccountId: string): Promise<string | null> {
  return (await pageFor(igAccountId))?.token ?? null;
}

export async function pageFor(igAccountId: string): Promise<{ id: string; token: string } | null> {
  const { data } = await db.from("meta_integration").select("access_token").eq("id", 1).maybeSingle();
  const token = data?.access_token as string | undefined;
  if (!token) return null;
  let url: string | null =
    `${G}/me/accounts?fields=id,access_token,instagram_business_account&limit=100&access_token=${encodeURIComponent(token)}`;
  while (url) {
    const j: any = await (await fetch(url)).json();
    const hit = (j.data ?? []).find((p: any) => p.instagram_business_account?.id === igAccountId);
    if (hit) return { id: hit.id as string, token: hit.access_token as string };
    url = j.paging?.next ?? null;
  }
  return null;
}

/** Автоответ на комментарий Instagram: ИИ по инструкции салона + публичный ответ под комментарием. */
export async function autoReplyToComment(args: {
  dealId: string;
  igAccountId: string;
  commentId: string;
  fromId?: string;
  text?: string;
  mediaId?: string;
}): Promise<void> {
  const { data: cfg } = await db.from("ig_autoreply").select("*").eq("ig_account_id", args.igAccountId).maybeSingle();
  if (!shouldAutoReply({ igAccountId: args.igAccountId, fromId: args.fromId, text: args.text, enabled: !!cfg?.enabled })) return;

  // Захват: Meta может прислать одно событие повторно — отвечаем один раз.
  const { data: claimed } = await db
    .from("crm_deals")
    .update({ auto_reply_at: new Date().toISOString() })
    .eq("id", args.dealId)
    .is("auto_reply_at", null)
    .select("id");
  if (!claimed?.length) return;

  const fail = async (msg: string) => {
    await db.from("crm_deals").update({ auto_reply_error: msg.slice(0, 500) }).eq("id", args.dealId);
  };
  try {
    const page = await pageFor(args.igAccountId);
    const token = page?.token;
    if (!page || !token) return fail("Нет доступа к странице этого Instagram");
    let caption: string | null = null;
    if (args.mediaId) {
      const m: any = await (await fetch(`${G}/${args.mediaId}?fields=caption&access_token=${token}`)).json();
      caption = m.caption ?? null;
    }
    const { data: history } = await db
      .from("crm_deals")
      .select("message,auto_reply")
      .eq("ig_account_id", args.igAccountId)
      .eq("ig_from_id", args.fromId)
      .neq("id", args.dealId)
      .order("created_at", { ascending: false })
      .limit(10);

    const instructions = (cfg?.instructions as string | null) || DEFAULT_IG_AUTOREPLY_INSTRUCTIONS;
    const input = buildAutoReplyInput(args.text ?? "", caption, ((history ?? []) as any[]).reverse());
    const ask = async (text: string) => {
      const stream = await streamResponse({ model: "openai/gpt-6-astra", instructions, input: text });
      let out = "";
      for await (const ev of stream) {
        if (ev.type === "response.output_text.delta") out += ev.delta;
      }
      return out;
    };
    const reply = cleanReply(await ask(input));
    if (!reply) return fail("ИИ вернул пустой ответ");

    const res: any = await (
      await fetch(`${G}/${args.commentId}/replies`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ message: reply, access_token: token }),
      })
    ).json();
    if (res.error) return fail(`Instagram: ${res.error.message}`);
    await db.from("crm_deals").update({ auto_reply: reply, auto_reply_error: null }).eq("id", args.dealId);

    // Личное сообщение в директ тому же человеку (Instagram разрешает одно на комментарий).
    if (cfg?.dm_enabled) {
      const dmFail = (msg: string) => db.from("crm_deals").update({ auto_dm_error: msg.slice(0, 500) }).eq("id", args.dealId);
      try {
        const template = cfg.dm_text as string | null;
        const dm = dmText(template, template?.trim() ? null : await ask(`${input}\n\nПубличный ответ уже отправлен: ${reply}${DM_INPUT_SUFFIX}`));
        if (!dm) return void (await dmFail("ИИ вернул пустое сообщение"));
        const sent: any = await (
          await fetch(`${G}/${page.id}/messages?access_token=${encodeURIComponent(token)}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ recipient: { comment_id: args.commentId }, message: { text: dm } }),
          })
        ).json();
        if (sent.error) await dmFail(`Instagram: ${sent.error.message}`);
        else await db.from("crm_deals").update({ auto_dm: dm, auto_dm_error: null }).eq("id", args.dealId);
      } catch (e) {
        await dmFail(e instanceof Error ? e.message : "Ошибка отправки в директ");
      }
    }
  } catch (e) {
    await fail(e instanceof Error ? e.message : "Ошибка автоответа");
  }
}

/** Отвечаем по опросу только на свежие комментарии, чтобы при первом запуске не ответить на старые. */
export const IG_POLL_REPLY_WINDOW_MIN = 30;

/**
 * Резервный приём без вебхука: забирает комментарии к последним постам аккаунтов из ig_autoreply,
 * кладёт новые в CRM и отвечает на свежие (если автоответ включён).
 */
export async function pollInstagramComments(): Promise<{ added: number; replied: number; errors: string[] }> {
  const { data: accounts } = await db.from("ig_autoreply").select("ig_account_id, ig_username, enabled");
  let added = 0;
  let replied = 0;
  const errors: string[] = [];
  for (const acc of (accounts ?? []) as Array<{ ig_account_id: string; ig_username: string | null; enabled: boolean }>) {
    const token = await pageTokenFor(acc.ig_account_id);
    if (!token) {
      errors.push(`${acc.ig_username}: нет доступа`);
      continue;
    }
    const media: any = await (
      await fetch(
        `${G}/${acc.ig_account_id}/media?fields=id,comments.limit(50){id,text,timestamp,from{id,username}}&limit=10&access_token=${token}`,
      )
    ).json();
    if (media.error) {
      errors.push(`${acc.ig_username}: ${media.error.message}`);
      continue;
    }
    for (const m of media.data ?? []) {
      for (const c of m.comments?.data ?? []) {
        if (!c.from?.id || c.from.id === acc.ig_account_id) continue;
        const { data: ins, error } = await db
          .from("crm_deals")
          .upsert(
            {
              source: "ig_comment",
              stage: "ig_comment",
              source_ref: c.id,
              ig_username: c.from.username ?? null,
              name: c.from.username ?? null,
              message: c.text ?? null,
              ig_from_id: c.from.id,
              ig_account_id: acc.ig_account_id,
              ig_media_id: m.id,
              raw_payload: c,
            },
            { onConflict: "source,source_ref", ignoreDuplicates: true },
          )
          .select("id");
        if (error) {
          errors.push(error.message);
          continue;
        }
        if (!ins?.length) continue;
        added++;
        const fresh = Date.now() - new Date(c.timestamp).getTime() < IG_POLL_REPLY_WINDOW_MIN * 60_000;
        if (acc.enabled && fresh) {
          await autoReplyToComment({
            dealId: ins[0].id,
            igAccountId: acc.ig_account_id,
            commentId: c.id,
            fromId: c.from.id,
            text: c.text,
            mediaId: m.id,
          });
          replied++;
        }
      }
    }
  }
  // Директ: последние диалоги (Meta отдаёт историю примерно за 30 дней). Одна карточка на собеседника.
  for (const acc of (accounts ?? []) as Array<{ ig_account_id: string; ig_username: string | null }>) {
    const page = await pageFor(acc.ig_account_id);
    if (!page) continue;
    const conv: any = await (
      await fetch(
        `${G}/${page.id}/conversations?platform=instagram&fields=id&limit=5&access_token=${page.token}`,
      )
    ).json();
    // Лёгкий список + детали по каждому диалогу: запрос со вложенными сообщениями Meta обрывает по таймауту.
    if (!conv.error) {
      const detailed: any[] = [];
      for (const c of conv.data ?? []) {
        const d: any = await (
          await fetch(`${G}/${c.id}?fields=participants,messages.limit(1){message,from}&access_token=${page.token}`)
        ).json();
        if (d.error) errors.push(`${acc.ig_username} диалог: ${d.error.message}`);
        else detailed.push(d);
      }
      conv.data = detailed;
    }
    if (conv.error) {
      errors.push(`${acc.ig_username} директ: ${conv.error.message}`);
      continue;
    }
    for (const c of conv.data ?? []) {
      const other = (c.participants?.data ?? []).find((u: any) => u.id !== acc.ig_account_id);
      if (!other?.id) continue;
      const last = c.messages?.data?.[0];
      const { data: ex } = await db
        .from("crm_deals")
        .select("id")
        .eq("source", "ig_direct")
        .eq("source_ref", `igsid:${other.id}`)
        .maybeSingle();
      const fields = {
        message: last?.message || "Сообщение без текста",
        ig_username: other.username ?? null,
        name: other.username ?? null,
        ig_from_id: other.id,
        ig_account_id: acc.ig_account_id,
      };
      const { error } = ex
        ? await db.from("crm_deals").update(fields).eq("id", ex.id)
        : await db.from("crm_deals").insert({ ...fields, source: "ig_direct", stage: "ig_direct", source_ref: `igsid:${other.id}`, raw_payload: c });
      if (error) errors.push(error.message);
      else if (!ex) added++;
    }
  }

  // Карточки директа без имени: вебхук присылает только номер собеседника, остальное берём из переписки.
  const { data: nameless } = await db
    .from("crm_deals")
    .select("id, source, source_ref, name, ig_username, phone, ig_from_id, ig_account_id, ig_media_id, message")
    .eq("source", "ig_direct")
    .is("name", null)
    .not("ig_from_id", "is", null)
    .limit(20);
  if (nameless?.length) {
    const { loadDealThread } = await import("./ig-thread.server");
    for (const d of nameless) await loadDealThread(d);
  }

  await db.from("sync_log").insert({
    kind: "instagram_poll",
    status: errors.length ? "partial" : "ok",
    message: `added: ${added}, replied: ${replied}${errors.length ? "; " + errors.join(" | ").slice(0, 300) : ""}`,
  });
  return { added, replied, errors };
}
