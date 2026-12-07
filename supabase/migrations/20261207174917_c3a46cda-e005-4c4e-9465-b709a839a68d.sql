ALTER TYPE public.lead_source ADD VALUE IF NOT EXISTS 'instagram';

ALTER TABLE public.ig_autoreply
  ADD COLUMN IF NOT EXISTS brand_id uuid REFERENCES public.brands(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS tg_chat_id text;

UPDATE public.ig_autoreply
  SET brand_id = '1d31cd7b-22b2-40ba-b964-c6de84fec7b6', tg_chat_id = '-4992905330'
  WHERE ig_account_id = '17841400181672129';

INSERT INTO public.ig_autoreply (ig_account_id, ig_username, enabled, dm_enabled, brand_id, tg_chat_id)
VALUES
  ('17841459379415413', 'lexus_pavlodar', false, false, '90f1dc35-170e-431c-9b8b-422e87cc15cd', '-5206221066'),
  ('17841438527113332', 'toyota_tested_pavlodar', false, false, '9538c38e-5c81-4857-9298-439b82e0217f', '-5140498800')
ON CONFLICT (ig_account_id) DO UPDATE
  SET brand_id = EXCLUDED.brand_id, tg_chat_id = EXCLUDED.tg_chat_id;