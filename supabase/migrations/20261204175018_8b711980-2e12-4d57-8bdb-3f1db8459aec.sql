CREATE TABLE public.ig_autoreply (
  ig_account_id text PRIMARY KEY,
  ig_username text,
  enabled boolean NOT NULL DEFAULT false,
  instructions text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ig_autoreply TO authenticated;
GRANT ALL ON public.ig_autoreply TO service_role;
ALTER TABLE public.ig_autoreply ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ig_autoreply admin" ON public.ig_autoreply FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
INSERT INTO public.ig_autoreply (ig_account_id, ig_username, enabled) VALUES ('17841400181672129','toyota_center_pavlodar',true);
ALTER TABLE public.crm_deals
  ADD COLUMN ig_from_id text,
  ADD COLUMN ig_account_id text,
  ADD COLUMN ig_media_id text,
  ADD COLUMN auto_reply text,
  ADD COLUMN auto_reply_at timestamptz,
  ADD COLUMN auto_reply_error text;
CREATE INDEX crm_deals_ig_from_idx ON public.crm_deals (ig_account_id, ig_from_id);