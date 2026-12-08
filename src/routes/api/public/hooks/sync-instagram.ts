import { createFileRoute } from "@tanstack/react-router";
import { assertCronSecret } from "@/lib/cron-auth";

/** Опрос комментариев Instagram и автоответы. Только для cron. */
async function run() {
  const { pollInstagramComments } = await import("@/lib/ig-autoreply.server");
  const { retryBotForwards } = await import("@/lib/ig-bot-forward.server");
  const [poll, bot] = await Promise.all([pollInstagramComments(), retryBotForwards()]);
  return { ...poll, bot };
}

export const Route = createFileRoute("/api/public/hooks/sync-instagram")({
  server: {
    handlers: {
      GET: async ({ request }) => (await assertCronSecret(request)) ?? Response.json(await run()),
      POST: async ({ request }) => (await assertCronSecret(request)) ?? Response.json(await run()),
    },
  },
});
