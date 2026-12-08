import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";
import { igIntakeSchema } from "@/lib/ig-intake-schema";

export const Route = createFileRoute("/api/public/instagram-intake")({
  server: { handlers: { POST: async ({ request }) => {
    const expected = process.env["INSTAGRAM_INTAKE_SECRET"];
    if (!expected) return new Response("intake not configured",{ status:503 });
    const provided = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i,"");
    const a=Buffer.from(provided), b=Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a,b)) return new Response("unauthorized",{ status:401 });
    let json: unknown;
    try { json=await request.json(); } catch { return new Response("invalid JSON",{ status:400 }); }
    const parsed=igIntakeSchema.safeParse(json);
    if (!parsed.success) return new Response("invalid message fields",{ status:400 });
    const d=parsed.data;
    try {
      const { ingestDirectMessage }=await import("@/lib/ig-direct-ingest.server");
      const result=await ingestDirectMessage({ account:d.ig_account_id,sender:d.sender_id,mid:d.message_id,text:d.text,
        sentAt:d.sent_at,name:d.name,username:d.username });
      return Response.json({ ok:true,result });
    } catch {
      return Response.json({ ok:false,retry:true },{ status:503 });
    }
  } } },
});
