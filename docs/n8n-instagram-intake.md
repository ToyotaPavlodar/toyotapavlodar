# n8n → Instagram Direct → CRM

The existing Meta MarkVision AI webhook stays pointed at n8n. CRM comment auto-replies remain disabled.
After publication, forward **incoming** messaging events from that existing n8n workflow to:

`POST https://toyotapavlodar.lovable.app/api/public/instagram-intake`

Use an n8n Header Auth credential: `Authorization: Bearer <INSTAGRAM_INTAKE_SECRET>`.
The shared value is collected through Lovable's secure form, never stored in workflow exports or chat.

For each `entry.messaging` event, forward:

```json
{
  "ig_account_id": "17841459379415413",
  "sender_id": "<messaging.sender.id>",
  "message_id": "<messaging.message.mid>",
  "text": "<messaging.message.text or empty string>",
  "sent_at": "<ISO timestamp from messaging.timestamp>"
}
```

`name` and `username` are optional. Omit `sent_at` if the event has no timestamp.
Skip echoes, messages sent by the business itself, and events with no message ID.
Do not generate a fresh message ID on retries: Meta's `mid` is the deduplication key.

Allowed brand mappings currently configured:
- Toyota: `17841400181672129`
- Lexus: `17841459379415413`
- Used cars: `17841438527113332`

Successful responses are `{ "ok": true, "result": "created|updated|skipped" }`.
`skipped` with no phone means the message is safely stored but no new lead is created.
Errors: 401 wrong/missing credential; 400 invalid body; 503 persistence/configuration failed, retry the same message.
Enable retry on failure in n8n and retain/reprocess failed executions; never use “Continue on Fail” to count rejected messages as successful.

The CRM preserves each message in `ig_direct_messages`, links prior messages when a phone arrives,
and resolves the lead by normalized phone within its brand. Database locks serialize concurrent creation;
an existing lead's operator notes are not overwritten. Telegram failure is logged separately from successful lead persistence.

## Verification
Run `bun test --timeout 60000 src/lib/ig-direct-intake.integration.test.ts` with the sandbox service credentials.
The test creates isolated account fixtures, calls the live local endpoint, reads the persisted result, and removes its fixtures.
After connecting n8n, send a real message from another Instagram account to each brand, confirm the n8n execution
returns 200, and verify its lead and message in CRM. This live n8n-to-CRM step is not yet verified.

## Direct bot in n8n (Dec 8)
CRM -> n8n: every Direct event of the three mapped accounts is forwarded once to the bot's `ig-dm-incoming` webhook with the `x-bot-secret` header (`N8N_BOT_SECRET`). Fields: `ig_account_id, sender_id, recipient_id, sender_username, text, mid, timestamp, is_echo, attachments`. Failed deliveries are retried every 10 minutes for 24 hours.

n8n -> CRM: `POST /api/public/instagram-bot-lead` with `Authorization: Bearer <INSTAGRAM_INTAKE_SECRET>` and `{ event, ig_account_id, ig_user_id, ig_username, brand, name, phone, interest, model, payment, summary }`. Response `{ "ok": true, "result": "created|updated|skipped" }`; `skipped` means no phone yet and no existing lead. 400 invalid fields, 401 wrong secret, 503 retry.
