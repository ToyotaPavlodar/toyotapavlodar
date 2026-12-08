import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { pageFor } from "./ig-autoreply.server";
import { fetchIgProfile } from "./ig-thread.server";
import { parseDirectForm } from "./ig-direct-text";
import { findKzPhone, nameNearPhone, pickLeadName } from "./ig-direct-lead";

/** Transactional history and phone/brand deduplication shared by Meta, polling and n8n. */
export async function leadFromDirectMessage(args: {
  igAccountId: string; senderId: string; mid: string; text: string | null | undefined;
  sentAt?: string | undefined; name?: string | undefined; username?: string | undefined;
}): Promise<"created" | "updated" | "skipped" | "failed"> {
  const text = (args.text ?? "").trim();
  const found = findKzPhone(text);
  const { data: acc, error: accountError } = await supabaseAdmin.from("ig_autoreply")
    .select("ig_username, brand_id").eq("ig_account_id", args.igAccountId).maybeSingle();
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
  await supabaseAdmin.from("sync_log").insert({ kind: "instagram_lead", status: "ok", message: `лид создан (@${acc.ig_username})`.slice(0,300) });
  return "created";
}
