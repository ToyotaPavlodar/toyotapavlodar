ALTER TABLE public.ig_autoreply ADD COLUMN IF NOT EXISTS dm_enabled boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS dm_text text;
ALTER TABLE public.crm_deals ADD COLUMN IF NOT EXISTS auto_dm text, ADD COLUMN IF NOT EXISTS auto_dm_error text;
UPDATE public.ig_autoreply SET dm_enabled = true WHERE enabled = true;