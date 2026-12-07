import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { pageFor } from "./ig-autoreply.server";
import { directMessageText } from "./ig-direct-text";

const G = "https://graph.facebook.com/v21.0";
const db = supabaseAdmin as unknown as { from: (t: string) => any };

export type DealThread = {
  kind: "comment" | "direct" | "none";
  account: string | null;
  username: string | null;
  name: string | null;
  permalink: string | null;
  caption: string | null;
  image: string | null;
  items: Array<{ text: string; mine: boolean; author: string | null; at: string | null }>;
  error: string | null;
};

async function getJson(url: string): Promise<any> {
  try {
    return await (await fetch(url)).json();
  } catch (e) {
    return { error: { message: e instanceof Error ? e.message : "Сеть недоступна" } };
  }
}

export async function fetchIgProfile(igsid: string, token: string): Promise<{ username: string | null; name: string | null }> {
  const j = await getJson(`${G}/${igsid}?fields=name,username&access_token=${encodeURIComponent(token)}`);
  return { username: j?.username ?? null, name: j?.name ?? null };
}

type DealRow = {
  id: string;
  source: string;
  source_ref: string | null;
  name: string | null;
  ig_username: string | null;
  ig_from_id: string | null;
  ig_account_id: string | null;
  ig_media_id: string | null;
  message: string | null;
};

/** Подробности карточки из Instagram: пост и ответы под комментарием либо переписка в директе. */
export async function loadDealThread(deal: DealRow): Promise<DealThread> {
  const out: DealThread = {
    kind: deal.source === "ig_comment" ? "comment" : deal.source === "ig_direct" ? "direct" : "none",
    account: null,
    username: deal.ig_username,
    name: deal.name,
    permalink: null,
    caption: null,
    image: null,
    items: [],
    error: null,
  };
  if (out.kind === "none" || !deal.ig_account_id) return out;

  const { data: acc } = await db.from("ig_autoreply").select("ig_username").eq("ig_account_id", deal.ig_account_id).maybeSingle();
  out.account = acc?.ig_username ?? null;

  const page = await pageFor(deal.ig_account_id);
  if (!page) {
    out.error = "Нет доступа к этому аккаунту Instagram";
    return out;
  }
  const t = encodeURIComponent(page.token);

  if (out.kind === "comment") {
    if (deal.ig_media_id) {
      const m = await getJson(`${G}/${deal.ig_media_id}?fields=permalink,caption,media_type,media_url,thumbnail_url&access_token=${t}`);
      if (!m.error) {
        out.permalink = m.permalink ?? null;
        out.caption = m.caption ?? null;
        out.image = m.thumbnail_url ?? (m.media_type === "VIDEO" ? null : (m.media_url ?? null));
      }
    }
    if (deal.source_ref) {
      const r = await getJson(`${G}/${deal.source_ref}/replies?fields=text,username,timestamp&limit=50&access_token=${t}`);
      if (r.error) out.error = `Instagram: ${r.error.message}`;
      for (const x of r.data ?? []) {
        out.items.push({
          text: x.text ?? "",
          mine: !!out.account && x.username === out.account,
          author: x.username ?? null,
          at: x.timestamp ?? null,
        });
      }
      out.items.sort((a, b) => (a.at ?? "").localeCompare(b.at ?? ""));
    }
    return out;
  }

  // Директ
  if (!deal.ig_from_id) return out;
  if (!out.username && !out.name) {
    const prof = await fetchIgProfile(deal.ig_from_id, page.token);
    out.username = prof.username;
    out.name = prof.name ?? prof.username;
    if (prof.username || prof.name) {
      await db.from("crm_deals").update({ name: out.name, ig_username: prof.username }).eq("id", deal.id);
    }
  }
  const base = `${G}/${page.id}/conversations?platform=instagram&user_id=${deal.ig_from_id}&access_token=${t}`;
  let c = await getJson(`${base}&fields=${encodeURIComponent("messages.limit(30){message,from,created_time,attachments{mime_type}}")}`);
  if (c.error) c = await getJson(`${base}&fields=${encodeURIComponent("messages.limit(30){message,from,created_time}")}`);
  if (c.error) {
    out.error = `Instagram не отдал переписку: ${c.error.message}`;
    return out;
  }
  for (const x of c.data?.[0]?.messages?.data ?? []) {
    const mime: string | undefined = x.attachments?.data?.[0]?.mime_type;
    const type = mime ? mime.split("/")[0] : x.message ? undefined : "template";
    out.items.push({
      text: directMessageText(x.message, type ? [{ type }] : null),
      mine: x.from?.id !== deal.ig_from_id,
      author: x.from?.username ?? null,
      at: x.created_time ?? null,
    });
  }
  out.items.reverse();
  return out;
}
