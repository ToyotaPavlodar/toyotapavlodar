CREATE OR REPLACE FUNCTION public.upsert_ig_form_lead(
  p_brand_code text, p_username text, p_name text, p_phone text, p_interest text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  b uuid; lid uuid; canonical text; was_created boolean := false;
  nick text := nullif(btrim(coalesce(p_username,'')),'');
  form jsonb;
BEGIN
  IF p_brand_code NOT IN ('toyota','lexus','asp') THEN RAISE EXCEPTION 'Unknown brand'; END IF;
  SELECT id INTO b FROM public.brands WHERE code = p_brand_code;
  IF b IS NULL THEN RAISE EXCEPTION 'Unknown brand'; END IF;
  canonical := regexp_replace(coalesce(p_phone,''),'[^0-9]','','g');
  IF canonical !~ '^77[0-9]{9}$' THEN RAISE EXCEPTION 'Invalid Kazakhstan phone'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(b::text||':'||canonical,0));
  SELECT id INTO lid FROM public.leads WHERE brand_id = b
    AND (regexp_replace(phone,'[^0-9]','','g') = canonical
      OR regexp_replace(phone,'[^0-9]','','g') = '8'||substring(canonical FROM 2)
      OR regexp_replace(phone,'[^0-9]','','g') = substring(canonical FROM 2))
    ORDER BY created_at, id LIMIT 1 FOR UPDATE;
  form := jsonb_strip_nulls(jsonb_build_object('name',nullif(btrim(p_name),''),'interest',nullif(btrim(p_interest),''),'ig_username',nick,'at',now()));
  IF lid IS NULL THEN
    INSERT INTO public.leads(name,phone,brand_id,source,source_ref,interest,comment,raw_payload,last_inbound_at)
    VALUES(coalesce(nullif(btrim(p_name),''), CASE WHEN nick IS NOT NULL THEN '@'||nick END, 'Клиент из Instagram'),
      '+'||canonical, b, 'instagram', 'ig:'||b::text||':'||canonical, nullif(btrim(p_interest),''),
      'Instagram, форма из директа'||coalesce(' (@'||nick||')',''),
      jsonb_strip_nulls(jsonb_build_object('ig_username',nick,'source_label','Instagram, форма из директа','form',form)), now())
    RETURNING id INTO lid;
    was_created := true;
  ELSE
    UPDATE public.leads SET
      name = CASE WHEN nullif(btrim(p_name),'') IS NOT NULL
                   AND (nullif(btrim(name),'') IS NULL OR name = 'Клиент из Instagram' OR name LIKE '@%')
                  THEN btrim(p_name) ELSE name END,
      interest = CASE WHEN nullif(btrim(interest),'') IS NULL THEN nullif(btrim(p_interest),'') ELSE interest END,
      raw_payload = coalesce(raw_payload,'{}'::jsonb) || jsonb_build_object('form',form)
        || CASE WHEN raw_payload->>'ig_username' IS NULL AND nick IS NOT NULL THEN jsonb_build_object('ig_username',nick) ELSE '{}'::jsonb END,
      last_inbound_at = now()
    WHERE id = lid;
  END IF;
  RETURN jsonb_build_object('lead_id',lid,'created',was_created);
END $$;

REVOKE ALL ON FUNCTION public.upsert_ig_form_lead(text,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_ig_form_lead(text,text,text,text,text) TO service_role;