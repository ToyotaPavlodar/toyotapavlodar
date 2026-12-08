<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Serialize browser lead mutations per lead through the shared keyed queue so older saves cannot overwrite newer edits.
- Use the shared paginated collector for lead lists and exports; reject failed pages instead of displaying incomplete results.
- Keep webhook addresses on the active published origin, and report synchronization failures rather than counting failed writes as success.
- Use the shared page metadata helper in each content route to keep titles and social descriptions route-specific.
- Instagram comment auto-replies run inside the Instagram webhook via the AI Gateway, claim each deal with auto_reply_at first so Meta retries never reply twice, and are toggled per account in ig_autoreply.
- Instagram comments are also polled every 10 minutes (sync-instagram hook) as a fallback while Meta webhooks cannot be verified; poll replies only to comments under 30 minutes old so old comments never get answered.
- CRM card details (post, comment replies, Direct thread) are read live from Instagram through getDealThread, which checks the card with the signed-in user's own access first; only the client's name, nick, phone and last text are stored back (never over a value already set), so threads never go stale. Textless Direct events never overwrite a card's real text.
- After a public comment auto-reply, send the Direct follow-up as an Instagram private reply (recipient.comment_id) in the same claimed run, gated by ig_autoreply.dm_enabled, and record the outcome in auto_dm / auto_dm_error; Meta allows only one private reply per comment.
- Persist Instagram inbound messages through ingestDirectMessage and the service-only ingest_ig_direct_message transaction, shared by Meta, polling, and authenticated n8n intake; account/message uniqueness and brand/phone locks prevent lost history and duplicate leads.
- Keep n8n forwarding at /api/public/instagram-intake protected by INSTAGRAM_INTAKE_SECRET, with 503 on failed persistence; never change the owner's n8n webhook destination to connect it.
- A repeated Meta lead sync fills only empty fields of an existing lead (metaRefreshPatch) and writes nothing otherwise, so staff edits survive and re-syncs do not flood realtime.
- Forward every Instagram Direct event (incoming and echo) from the Meta webhook to the n8n bot through forwardDirectToBot after the message is saved; ig_bot_forwards claims each mid once, a failed delivery never fails the webhook and is retried by the sync-instagram hook. Polling and n8n intake do not forward, so old messages never reach the bot.
- Leads collected by the n8n bot arrive at /api/public/instagram-bot-lead (INSTAGRAM_INTAKE_SECRET) and go through the service-only upsert_ig_bot_lead transaction: one lead per brand and phone or Instagram client, staff-entered values are kept.
- Manager replies from a CRM Direct card go through sendManagerReply: send via the page's Messages API, then forward to the bot with managerReplyPayload (echo, Meta's returned message_id as mid) so Meta's own echo of the same mid is deduplicated by ig_bot_forwards.
- Show every staff-facing timestamp in BUSINESS_TZ (Pavlodar, UTC+5), never the browser time zone, so all employees see the same time.
- The public request form /zayavka saves through submitZayavka and the service-only upsert_ig_form_lead transaction: one lead per brand and phone, staff-entered values are kept; bots are dropped by the hidden field and minimum fill time without an error, and no request rate limiting is added.
