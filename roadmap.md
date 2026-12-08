# CRM reliability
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
- [ ] Direct bot gets no real messages: its "DM Webhook" (ig-dm-incoming, x-bot-secret header) only received dry tests; nothing forwards real Direct messages to it. Waiting for owner's decision: CRM forwards incoming Direct (and echoes) to the bot.
- [ ] n8n Config crm_lead_url / crm_lead_secret are empty (lead hand-off to CRM not connected); CRM already creates leads from Direct messages with a phone itself.
- [x] Revised n8n spec (v2): owner chose that the specialist configures Direct delivery to the bot; waiting for the specialist's answers (variant A or B).
