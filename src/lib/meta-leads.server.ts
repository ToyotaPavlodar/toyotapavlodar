import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { metaRefreshPatch } from "@/lib/meta-lead-merge";

/** Row payload from Meta Lead Ads webhook / sync. */
export type MetaLeadUpsert = {
  source: "manual" | "meta_lead_form" | "whatsapp";
  source_ref: string;
  name: string | null;
  phone: string | null;
  interest: string | null;
  city: string | null;
  /** From Meta form only — never overwrites CRM comment on update. */
  comment: string | null;
  brand_id: string | null;
  meta_form_id?: string | null;
  meta_campaign_id?: string | null;
  meta_adset_id?: string | null;
  meta_ad_id?: string | null;
  raw_payload?: Json;
  created_at?: string;
};

/**
 * Insert a new Meta lead, or fill what is still empty on an existing one.
 * A repeated sync never overwrites a lead staff already work with: the comment
 * is set only on INSERT and edited name/interest/city/brand are kept.
 */
export async function upsertMetaLeadPreservingComment(
  row: MetaLeadUpsert,
): Promise<{ error: string | null; created: boolean }> {
  const { comment, ...fields } = row;
  const { data: existing, error: readErr } = await supabaseAdmin
    .from("leads")
    .select(
      "id,name,phone,interest,city,brand_id,meta_form_id,meta_campaign_id,meta_adset_id,meta_ad_id",
    )
    .eq("source", row.source)
    .eq("source_ref", row.source_ref)
    .maybeSingle();
  if (readErr) return { error: readErr.message, created: false };

  if (existing) {
    const patch = metaRefreshPatch(existing, fields);
    if (!patch) return { error: null, created: false };
    const { error } = await supabaseAdmin.from("leads").update(patch).eq("id", existing.id);
    return { error: error?.message ?? null, created: false };
  }

  const { error } = await supabaseAdmin.from("leads").insert({ ...fields, comment });
  // Гонка двух одновременных синхронизаций: строку уже вставила другая — она полная.
  if (error && /duplicate key|23505|unique constraint/i.test(error.message)) {
    return { error: null, created: false };
  }
  return { error: error?.message ?? null, created: !error };
}
