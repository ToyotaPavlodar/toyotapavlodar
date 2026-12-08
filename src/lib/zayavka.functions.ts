import { createServerFn } from "@tanstack/react-start";
import { looksLikeBot, zayavkaSchema } from "./zayavka";

/** Public: anyone with the link can send a request, so input is validated and bots are dropped silently. */
export const submitZayavka = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => zayavkaSchema.parse(d))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    if (looksLikeBot(data)) return { ok: true };
    try {
      const { saveZayavka } = await import("./zayavka.server");
      await saveZayavka(data);
      return { ok: true };
    } catch (e) {
      console.error("zayavka save failed", e instanceof Error ? e.message : e);
      return { ok: false };
    }
  });
