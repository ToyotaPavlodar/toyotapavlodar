import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { canonicalKzPhone, parseIgNick, type ZayavkaInput } from "./zayavka";

/**
 * Save a request from the public form. One lead per brand and phone:
 * a repeated request completes the existing lead and never creates a second one.
 */
export async function saveZayavka(d: ZayavkaInput): Promise<"created" | "updated"> {
  const phone = canonicalKzPhone(d.phone);
  if (!phone) throw new Error("invalid phone");
  // Generated RPC types omit SQL argument nullability; preserve actual NULLs at this boundary.
  const rpcClient = supabaseAdmin as unknown as {
    rpc: (name: string, args: Record<string, string | null>) => Promise<{ data: unknown; error: { message: string } | null }>;
  };
  const { data, error } = await rpcClient.rpc("upsert_ig_form_lead", {
    p_brand_code: d.brand,
    p_username: parseIgNick(d.ig),
    p_name: d.name.trim(),
    p_phone: phone,
    p_interest: d.interest?.trim() || null,
  });
  if (error) {
    await supabaseAdmin.from("sync_log").insert({ kind: "instagram_form_lead", status: "error", message: error.message.slice(0, 300) });
    throw new Error(error.message);
  }
  const created = (data as { created?: boolean } | null)?.created === true;
  if (created) {
    await supabaseAdmin.from("sync_log").insert({ kind: "instagram_form_lead", status: "ok", message: `лид из формы директа создан (${d.brand})` });
  }
  return created ? "created" : "updated";
}
