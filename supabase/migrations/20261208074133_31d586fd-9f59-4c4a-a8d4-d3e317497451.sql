CREATE TABLE public.ig_bot_forwards (
  ig_account_id text NOT NULL,
  mid text NOT NULL,
  is_echo boolean NOT NULL DEFAULT false,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ig_account_id, mid)
);
GRANT ALL ON public.ig_bot_forwards TO service_role;
ALTER TABLE public.ig_bot_forwards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Bot forwards are service only" ON public.ig_bot_forwards FOR SELECT TO authenticated USING (false);
CREATE INDEX ig_bot_forwards_retry_idx ON public.ig_bot_forwards(status, created_at) WHERE status <> 'sent';
CREATE TRIGGER ig_bot_forwards_updated BEFORE UPDATE ON public.ig_bot_forwards FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.upsert_ig_bot_lead(
  p_account text, p_sender text, p_username text, p_name text, p_phone text, p_interest text, p_summary text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  b uuid; account_name text; lid uuid; canonical text; was_created boolean := false;
  bot jsonb; summary text := nullif(btrim(coalesce(p_summary,'')),'');
BEGIN
  IF nullif(p_sender,'') IS NULL THEN RAISE EXCEPTION 'Sender ID is required'; END IF;
  SELECT brand_id, ig_username INTO b, account_name FROM public.ig_autoreply WHERE ig_account_id = p_account;
  IF b IS NULL THEN RAISE EXCEPTION 'Instagram account has no brand mapping'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_account||':'||p_sender,0));
  IF nullif(p_phone,'') IS NOT NULL THEN
    canonical := regexp_replace(p_phone,'[^0-9]','','g');
    IF canonical !~ '^77[0-9]{9}$' THEN RAISE EXCEPTION 'Invalid Kazakhstan phone'; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(b::text||':'||canonical,0));
    SELECT id INTO lid FROM public.leads WHERE brand_id = b
      AND (regexp_replace(phone,'[^0-9]','','g') = canonical
        OR regexp_replace(phone,'[^0-9]','','g') = '8'||substring(canonical FROM 2)
        OR regexp_replace(phone,'[^0-9]','','g') = substring(canonical FROM 2))
      ORDER BY created_at, id LIMIT 1 FOR UPDATE;
  END IF;
  IF lid IS NULL THEN
    SELECT id INTO lid FROM public.leads WHERE brand_id = b AND raw_payload->>'ig_sender_id' = p_sender
      ORDER BY created_at, id LIMIT 1 FOR UPDATE;
  END IF;
  bot := jsonb_strip_nulls(jsonb_build_object('name',nullif(p_name,''),'interest',nullif(p_interest,''),'summary',summary,'at',now()));
  IF lid IS NULL THEN
    IF canonical IS NULL THEN RETURN jsonb_build_object('lead_id',NULL,'created',false); END IF;
    INSERT INTO public.leads(name,phone,brand_id,source,source_ref,interest,comment,raw_payload,last_inbound_at)
    VALUES(coalesce(nullif(btrim(p_name),''), CASE WHEN nullif(p_username,'') IS NOT NULL THEN '@'||p_username END, 'Клиент из Instagram'),
      '+'||canonical, b, 'instagram', 'ig:'||b::text||':'||canonical, nullif(btrim(p_interest),''),
      left('Директ Instagram @'||coalesce(account_name,p_account)||coalesce(E'\nИтог бота: '||summary,''),2000),
      jsonb_build_object('ig_sender_id',p_sender,'ig_username',nullif(p_username,''),'ig_account',account_name,'bot',bot), now())
    RETURNING id INTO lid;
    was_created := true;
  ELSE
    UPDATE public.leads SET
      name = CASE WHEN nullif(btrim(p_name),'') IS NOT NULL
                   AND (nullif(btrim(name),'') IS NULL OR name = 'Клиент из Instagram' OR name LIKE '@%')
                  THEN btrim(p_name) ELSE name END,
      phone = CASE WHEN nullif(btrim(phone),'') IS NULL AND canonical IS NOT NULL THEN '+'||canonical ELSE phone END,
      interest = CASE WHEN nullif(btrim(interest),'') IS NULL THEN nullif(btrim(p_interest),'') ELSE interest END,
      comment = CASE WHEN summary IS NOT NULL AND position('Итог бота:' IN coalesce(comment,'')) = 0
                  THEN left(coalesce(nullif(comment,'')||E'\n','')||'Итог бота: '||summary,2000) ELSE comment END,
      raw_payload = coalesce(raw_payload,'{}'::jsonb) || jsonb_build_object('bot',bot)
        || CASE WHEN raw_payload->>'ig_sender_id' IS NULL THEN jsonb_build_object('ig_sender_id',p_sender) ELSE '{}'::jsonb END
    WHERE id = lid;
  END IF;
  UPDATE public.ig_direct_messages SET lead_id = lid WHERE ig_account_id = p_account AND sender_id = p_sender AND lead_id IS NULL;
  RETURN jsonb_build_object('lead_id',lid,'created',was_created);
END $$;
REVOKE ALL ON FUNCTION public.upsert_ig_bot_lead(text,text,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_ig_bot_lead(text,text,text,text,text,text,text) TO service_role;