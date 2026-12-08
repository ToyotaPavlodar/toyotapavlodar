/** Fields a Meta sync may fill on a lead that already exists in the CRM. */
export const META_FILLABLE_FIELDS = [
  "name",
  "phone",
  "interest",
  "city",
  "brand_id",
  "meta_form_id",
  "meta_campaign_id",
  "meta_adset_id",
  "meta_ad_id",
] as const;

export type MetaFillableField = (typeof META_FILLABLE_FIELDS)[number];
export type MetaFillable = Partial<Record<MetaFillableField, string | null | undefined>>;

const isEmpty = (v: string | null | undefined) => v == null || v.trim() === "";

/**
 * A repeated Meta sync only fills what is still empty on the lead: anything
 * staff already typed or chose (name, interest, city, brand) is kept.
 * Returns null when there is nothing to write.
 */
export function metaRefreshPatch(
  existing: MetaFillable,
  incoming: MetaFillable,
): Partial<Record<MetaFillableField, string>> | null {
  const patch: Partial<Record<MetaFillableField, string>> = {};
  for (const key of META_FILLABLE_FIELDS) {
    const next = incoming[key];
    if (isEmpty(existing[key]) && !isEmpty(next)) patch[key] = next as string;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}
