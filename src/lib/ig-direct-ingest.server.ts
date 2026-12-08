import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { directMessageText, isDirectPlaceholder } from "./ig-direct-text";
import { findKzPhone, nameNearPhone } from "./ig-direct-lead";
import { parseDirectForm } from "./ig-direct-text";
import { leadFromDirectMessage } from "./ig-direct-lead.server";

/** All incoming paths share the same persistence and account-scoped conversation identity. */
export async function ingestDirectMessage(args: {
  account: string; sender: string; mid: string; text: string;
  sentAt?: string | undefined; name?: string | undefined; username?: string | undefined;
  attachments?: Array<{ type?: string | undefined }> | undefined;
}) {
  if (args.sender === args.account) return "skipped";
  const { data: account, error: accountError } = await supabaseAdmin.from("ig_autoreply")
    .select("brand_id").eq("ig_account_id",args.account).maybeSingle();
  if (accountError || !account?.brand_id) throw new Error("Instagram account has no brand mapping");
  // Commit the durable message BEFORE optional Graph reads or presentation updates.
  const result = await leadFromDirectMessage({ igAccountId: args.account, senderId: args.sender,
    mid: args.mid, text: args.text, sentAt: args.sentAt, name: args.name, username: args.username });
  if (result === "failed") throw new Error("Instagram message persistence failed");
  const { data: existing, error: readError } = await supabaseAdmin.from("crm_deals")
    .select("id,message,name,phone,ig_username").eq("source","ig_direct")
    .eq("ig_account_id",args.account).eq("ig_from_id",args.sender).maybeSingle();
  if (readError) throw readError;
  const { data: latest, error: latestError } = await supabaseAdmin.from("ig_direct_messages")
    .select("mid").eq("ig_account_id",args.account).eq("sender_id",args.sender)
    .order("sent_at",{ ascending:false }).order("created_at",{ ascending:false }).limit(1);
  if (latestError) throw latestError;
  const isLatest = latest?.[0]?.mid === args.mid;
  const form = parseDirectForm(args.text);
  const phone = findKzPhone(args.text);
  const name = form.name || (phone ? nameNearPhone(args.text,phone.raw) : null) || args.name || null;
  const message = directMessageText(args.text,args.attachments);
  const patch = {
    brand_id: account.brand_id,
    ...(!existing || (isLatest && !isDirectPlaceholder(message)) ? { message } : {}),
    ...(!existing?.phone && phone ? { phone: phone.phone } : {}),
    ...(!existing?.name && name ? { name } : {}),
    ...(!existing?.ig_username && args.username ? { ig_username: args.username } : {}),
  };
  if (existing) {
    const { error } = await supabaseAdmin.from("crm_deals").update(patch).eq("id",existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabaseAdmin.from("crm_deals").upsert({ ...patch, source:"ig_direct",stage:"ig_direct",
      source_ref:`igsid:${args.account}:${args.sender}`, ig_account_id:args.account,ig_from_id:args.sender },
      { onConflict:"source,source_ref",ignoreDuplicates:true });
    if (error) throw error;
  }
  return result;
}
