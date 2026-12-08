ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS last_inbound_at timestamptz;
CREATE INDEX IF NOT EXISTS ig_autoreply_brand_id_idx ON public.ig_autoreply(brand_id);
CREATE TABLE public.ig_direct_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ig_account_id text NOT NULL REFERENCES public.ig_autoreply(ig_account_id),
 brand_id uuid NOT NULL REFERENCES public.brands(id),
 sender_id text NOT NULL,
 mid text NOT NULL,
 text text NOT NULL,
 lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL,
 sent_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (ig_account_id, mid)
);
GRANT SELECT ON public.ig_direct_messages TO authenticated;
GRANT ALL ON public.ig_direct_messages TO service_role;
ALTER TABLE public.ig_direct_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Direct messages scoped read" ON public.ig_direct_messages FOR SELECT TO authenticated USING (
 (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'manager') OR public.has_role(auth.uid(),'operator') OR public.has_role(auth.uid(),'marketer')) AND public.lead_visible_to_user(auth.uid(),brand_id)
);
CREATE INDEX ig_direct_messages_lead_idx ON public.ig_direct_messages(lead_id);
CREATE INDEX ig_direct_messages_sender_idx ON public.ig_direct_messages(ig_account_id,sender_id);
CREATE INDEX ig_direct_messages_brand_idx ON public.ig_direct_messages(brand_id);
CREATE TRIGGER ig_direct_messages_updated BEFORE UPDATE ON public.ig_direct_messages FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE OR REPLACE FUNCTION public.ingest_ig_direct_message(
 p_account text, p_sender text, p_mid text, p_text text, p_phone text, p_name text, p_username text, p_city text, p_at timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
 b uuid; account_name text; lid uuid; existing_message public.ig_direct_messages%ROWTYPE;
 canonical text; was_created boolean := false;
BEGIN
 IF nullif(p_mid,'') IS NULL OR nullif(p_sender,'') IS NULL THEN RAISE EXCEPTION 'Message and sender IDs are required'; END IF;
 SELECT brand_id,ig_username INTO b,account_name FROM public.ig_autoreply WHERE ig_account_id=p_account;
 IF b IS NULL THEN RAISE EXCEPTION 'Instagram account has no brand mapping'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_account||':'||p_sender,0));
 SELECT * INTO existing_message FROM public.ig_direct_messages WHERE ig_account_id=p_account AND mid=p_mid;
 IF FOUND THEN RETURN jsonb_build_object('lead_id',existing_message.lead_id,'created',false,'duplicate',true); END IF;
 IF p_phone IS NOT NULL THEN
  canonical := regexp_replace(p_phone,'[^0-9]','','g');
  IF canonical !~ '^77[0-9]{9}$' THEN RAISE EXCEPTION 'Invalid Kazakhstan phone'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(b::text||':'||canonical,0));
  SELECT id INTO lid FROM public.leads WHERE brand_id=b
   AND (regexp_replace(phone,'[^0-9]','','g')=canonical OR regexp_replace(phone,'[^0-9]','','g')='8'||substring(canonical FROM 2) OR regexp_replace(phone,'[^0-9]','','g')=substring(canonical FROM 2))
   ORDER BY created_at,id LIMIT 1 FOR UPDATE;
  IF lid IS NULL THEN
   INSERT INTO public.leads(name,phone,brand_id,source,source_ref,city,comment,raw_payload,created_at,last_inbound_at)
   VALUES(coalesce(nullif(p_name,''),'Клиент из Instagram'),'+'||canonical,b,'instagram','ig:'||b::text||':'||canonical,p_city,
    left('Директ Instagram @'||coalesce(account_name,p_account)||': '||p_text,2000),
    jsonb_build_object('ig_sender_id',p_sender,'ig_username',p_username,'ig_account',account_name),p_at,p_at)
   RETURNING id INTO lid;
   was_created := true;
  END IF;
 ELSE
  SELECT lead_id INTO lid FROM public.ig_direct_messages WHERE ig_account_id=p_account AND sender_id=p_sender AND lead_id IS NOT NULL ORDER BY sent_at DESC LIMIT 1;
  IF lid IS NULL THEN
   SELECT id INTO lid FROM public.leads WHERE brand_id=b AND raw_payload->>'ig_sender_id'=p_sender ORDER BY created_at LIMIT 1;
  END IF;
 END IF;
 INSERT INTO public.ig_direct_messages(ig_account_id,brand_id,sender_id,mid,text,lead_id,sent_at) VALUES(p_account,b,p_sender,p_mid,coalesce(p_text,''),lid,p_at);
 IF lid IS NOT NULL THEN
  UPDATE public.ig_direct_messages SET lead_id=lid WHERE ig_account_id=p_account AND sender_id=p_sender AND lead_id IS NULL;
  UPDATE public.leads SET last_inbound_at=greatest(last_inbound_at,p_at) WHERE id=lid;
 END IF;
 RETURN jsonb_build_object('lead_id',lid,'created',was_created,'duplicate',false);
END $$;
REVOKE ALL ON FUNCTION public.ingest_ig_direct_message(text,text,text,text,text,text,text,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ingest_ig_direct_message(text,text,text,text,text,text,text,text,timestamptz) TO service_role;