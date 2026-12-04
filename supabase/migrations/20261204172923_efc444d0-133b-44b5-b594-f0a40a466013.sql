CREATE TABLE public.crm_deals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stage text NOT NULL DEFAULT 'ig_comment' CHECK (stage IN ('ig_comment','ig_direct','contacted','qualified','meeting','deal_won','deal_lost')),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('ig_comment','ig_direct','manual')),
  source_ref text,
  name text,
  ig_username text,
  phone text,
  message text,
  note text,
  amount_kzt numeric,
  brand_id uuid REFERENCES public.brands(id),
  assigned_to uuid REFERENCES public.lead_assignees(id),
  raw_payload jsonb,
  position double precision NOT NULL DEFAULT extract(epoch from now()),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, source_ref)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_deals TO authenticated;
GRANT ALL ON public.crm_deals TO service_role;
ALTER TABLE public.crm_deals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "crm read" ON public.crm_deals FOR SELECT TO authenticated
  USING ((has_role(auth.uid(),'admin') OR has_role(auth.uid(),'manager') OR has_role(auth.uid(),'operator') OR has_role(auth.uid(),'marketer')) AND lead_visible_to_user(auth.uid(), brand_id));
CREATE POLICY "crm insert" ON public.crm_deals FOR INSERT TO authenticated
  WITH CHECK ((has_role(auth.uid(),'admin') OR has_role(auth.uid(),'manager') OR has_role(auth.uid(),'operator')) AND lead_visible_to_user(auth.uid(), brand_id));
CREATE POLICY "crm update" ON public.crm_deals FOR UPDATE TO authenticated
  USING ((has_role(auth.uid(),'admin') OR has_role(auth.uid(),'manager') OR has_role(auth.uid(),'operator')) AND lead_visible_to_user(auth.uid(), brand_id))
  WITH CHECK ((has_role(auth.uid(),'admin') OR has_role(auth.uid(),'manager') OR has_role(auth.uid(),'operator')) AND lead_visible_to_user(auth.uid(), brand_id));
CREATE POLICY "crm delete admin" ON public.crm_deals FOR DELETE TO authenticated USING (has_role(auth.uid(),'admin'));
CREATE TRIGGER crm_deals_updated BEFORE UPDATE ON public.crm_deals FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER PUBLICATION supabase_realtime ADD TABLE public.crm_deals;