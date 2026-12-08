import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";
import { igBotLeadSchema } from "@/lib/ig-bot-lead-schema";

/** Lead collected by the n8n Direct bot; same shared secret as the n8n message intake. */
export const Route = createFileRoute("/api/public/instagram-bot-lead")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const expected = process.env["INSTAGRAM_INTAKE_SECRET"];
        if (!expected) return new Response("intake not configured", { status: 503 });
        const provided = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
        const a = Buffer.from(provided);
        const b = Buffer.from(expected);
        if (a.length !== b.length || !timingSafeEqual(a, b)) return new Response("unauthorized", { status: 401 });
        let json: unknown;
        try {
          json = await request.json();
        } catch {
          return new Response("invalid JSON", { status: 400 });
        }
        const parsed = igBotLeadSchema.safeParse(json);
        if (!parsed.success) return new Response("invalid lead fields", { status: 400 });
        const { saveBotLead, BotLeadInputError } = await import("@/lib/ig-bot-lead.server");
        try {
          return Response.json({ ok: true, result: await saveBotLead(parsed.data) });
        } catch (e) {
          if (e instanceof BotLeadInputError) return Response.json({ ok: false, error: e.message }, { status: 400 });
          return Response.json({ ok: false, retry: true }, { status: 503 });
        }
      },
    },
  },
});
