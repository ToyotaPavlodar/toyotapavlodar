# CRM reliability
- [ ] Dec 26 health check: 45 leads in 24h (all with phone and assignee), Meta lead webhook and Lexus Direct forwarding ok (49 sent, 0 failed in 3 days), 250 latest n8n runs success, dry comment test ok, CRM auto-replies off, public pages 200. Direct replies still return no Meta message id (today 05:47 UTC Lexus, and no echo of the bot text came back). Page tokens are valid and carry instagram_manage_messages, so the refusal reason is still unknown. n8n nodes `DM: Send Reply` and `FU: Send` now output `send_errors` (backup /root/n8n/wf_backup_20261226.json): read it from the next live Direct execution to name the cause. Unanswered Lexus Direct clients Dec 25 have CRM leads with phones.
- [ ] Dec 23 health check: n8n workflow active, 467 runs since Dec 22 all success; ad-form leads arriving (3 today, 24 on Dec 22, all with phone and assignee); live comment cycles confirmed public reply + private reply (Meta ids returned); Lexus Direct reaches CRM and bot, bot leads reach CRM, auto-echo no longer pauses. OPEN: in all 5 live Direct replies checked (Dec 22-23, Lexus) `DM: Send Reply` returned no Meta message id, i.e. the reply text was generated but delivery is unconfirmed; Graph read of those threads returns 403 code 200 subcode 2534048 (no Advanced Access to instagram_manage_messages, user has no app role). The node swallows send errors (console.log only). Blocked on Meta App Review / owner decision to surface send errors in the workflow. CRM fallback Direct poll still times out; Toyota/ASP Direct still absent from CRM.
- [x] Dec 16 health check: fixed two stale n8n trigger references; 53 subsequent scheduled runs succeeded. Live comment cycles sent 17 public replies and 16 private replies; one private reply was rejected because Meta says the thread was deleted/archived. Direct polling succeeded across Toyota, Lexus and ASP, but no fresh Direct arrived after the fix for an end-to-end reply check. Live public form created the correct Toyota lead with @zapoinov and the test lead was removed. CRM auto-replies remain off; CRM fallback polling still reports timeouts.
- [ ] Set up daily CRM/bot health checks requested Dec 11 (blocked: no recurring assistant-task tool is available; an external scheduled monitor is not configured).
- [x] Audit current lead intake, Instagram Direct forwarding and n8n replies after the Dec 10 fixes: 7 Meta leads today; Lexus forwarding sent; CRM auto-replies off; public forms open; no n8n error executions returned. Live new-client replies remain unverified; Toyota/ASP Direct absent from CRM; fallback poll reports timeouts.
- [x] Audit Meta lead intake; reconcile seven days and restore the missing saved Direct lead.
- [x] Add durable Instagram message history, transactional dedupe, retryable failures, and verify with 25 focused tests.
- [x] Add and test secure n8n intake without changing the existing webhook address.
- [ ] Connect the existing n8n workflow to the published CRM intake and verify live Direct delivery (blocked: no n8n access; new intake needs publication).
- [x] Replace the disabled webhook address shown in Settings.
- [x] Prevent overlapping lead saves and hidden list-loading failures.
- [x] Report failed Meta/FX synchronization accurately.
- [x] Complete page metadata and verify public pages, endpoint protection, and focused tests.
- [ ] Verify signed-in flows (blocked: external Supabase has no managed test session).
- [ ] Restore old Vercel address (blocked: requires Vercel account access).- Instagram Direct history import: Meta conversations endpoint times out for toyota_center_pavlodar; live Direct via webhook works.

# Staff reports "system does not work" (Dec 8)
- [x] Edits not saved: Meta re-sync no longer overwrites staff edits (fill-empty only); needs publication.
- [x] Site does not open: published pages and sign-in page open in 2-3 s; cause of the 06:50 UTC save stalls not found.
- [x] Leads not arriving: Meta re-sync found nothing missing; daily pattern and ad spend normal.
- [ ] Bot not answering: CRM auto-reply is off on all accounts by owner's choice (n8n answers); waiting for owner's decision. n8n itself is not visible from here.
- [ ] Signed-out open of /leads logs a recoverable hydration error on the published build before redirecting to /auth (not reproduced in dev).
- [x] Connect n8n (connection "Тойота н8н", chat-only; instance URL must be the root address).
- [x] Inspect n8n: workflow "Instagram AI: комменты + директ (Тойота · Лексус · АСП)" is active, no failed runs; comment replies work (replied 06:46 UTC Dec 8).
- [x] Specialist chose: CRM forwards Direct to the n8n bot. Built forwarding (claim-once, retries) and the bot-lead endpoint; 43 tests pass incl. live local bot-lead integration.
- [ ] N8N_BOT_SECRET must be entered by the owner (value comes from the specialist); forwarding stays off until then.
- [ ] Owner needs the INSTAGRAM_INTAKE_SECRET value for n8n Credentials (hidden once saved; regenerate via the secure form and copy).
- [ ] Publish, then live check with the specialist: real Direct message reaches the bot, bot replies, bot lead reaches CRM.
- [ ] Meta refused the message_echoes subscription (permissions error 1929002): whether manager replies reach CRM/bot as echoes is unconfirmed.

# Toyota staff replacement (Dec 15)
- [x] Add Темир as an active Toyota manager and deactivate Альбина without changing her 326 lead assignments.
- [x] Create and verify Темир's separate Toyota login; disable Альбина's sign-in while retaining history (browser sign-in verified; 326 prior lead assignments preserved).
