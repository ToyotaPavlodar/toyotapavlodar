import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Подробности карточки CRM из Instagram. Доступ к карточке проверяется правами самого сотрудника. */
export const getDealThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dealId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const sb = context.supabase as unknown as { from: (t: string) => any };
    const { data: deal, error } = await sb
      .from("crm_deals")
      .select("id, source, source_ref, name, ig_username, phone, ig_from_id, ig_account_id, ig_media_id, message")
      .eq("id", data.dealId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!deal) throw new Error("Карточка не найдена");
    const { loadDealThread } = await import("./ig-thread.server");
    return loadDealThread(deal);
  });
