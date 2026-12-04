update public.locations
set address_en = '51 Osman Ibn Affan St, Ismailia Square, Heliopolis, Cairo',
    address_ar = '51 شارع عثمان بن عفان، ميدان الإسماعيلية، مصر الجديدة، القاهرة',
    map_url = 'https://maps.app.goo.gl/WnpPVxRtMMJXHEvo6'
where name_en ilike '%heliopolis%';

update public.locations
set address_en = '5th Settlement, Medical Park Premiere Bldg, behind Air Force Hospital, Clinic No. 121 (Cure Clinic)',
    address_ar = 'التجمع الخامس، مبنى ميديكال بارك بريمير خلف مستشفى القوات الجوية، عيادة رقم 121 (Cure Clinic)',
    map_url = 'https://maps.app.goo.gl/qH9EdKL5osnxqDEYA'
where name_en ilike '%new cairo%' or name_en ilike '%tagamo%';

create or replace function public.book_slot(
  p_slot_id uuid,
  p_name text,
  p_phone text,
  p_visit_type text,
  p_lang text,
  p_consent boolean,
  p_how_heard text default null,
  p_utm_source text default null,
  p_utm_medium text default null,
  p_utm_campaign text default null,
  p_landing_path text default null,
  p_referrer text default null
) returns table (ref text, starts_at timestamptz, location_id uuid)
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_slot public.slots%rowtype;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'));
  v_ref text;
  v_tries int := 0;
  v_active int;
begin
  if v_phone ~ '^00[1-9]' then v_phone := '+' || substr(v_phone, 3); end if;
  if v_phone ~ '^0[0-9]{10}$' then v_phone := '+20' || substr(v_phone, 2); end if;
  if p_consent is not true then raise exception 'consent_required'; end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'invalid_name'; end if;
  if v_phone !~ '^\+?[0-9]{8,15}$' then raise exception 'invalid_phone'; end if;
  if (select count(*) from public.bookings b where b.created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'busy';
  end if;
  if (select count(*) from public.bookings b where b.phone = v_phone and b.status in ('held', 'confirmed') and b.starts_at > now()) >= 2 then
    raise exception 'too_many_bookings';
  end if;

  select * into v_slot from public.slots s where s.id = p_slot_id for update;
  if not found or v_slot.status = 'blocked' or v_slot.starts_at < now() + interval '30 minutes' then
    raise exception 'slot_unavailable';
  end if;
  select count(*) into v_active from public.bookings b where b.slot_id = v_slot.id and b.status <> 'cancelled';
  if v_active >= v_slot.capacity then
    raise exception 'slot_unavailable';
  end if;
  if exists (select 1 from public.bookings b where b.slot_id = v_slot.id and b.phone = v_phone and b.status <> 'cancelled') then
    raise exception 'too_many_bookings';
  end if;

  loop
    v_tries := v_tries + 1;
    v_ref := (case when v_tries > 40 then 10000 + floor(random() * 90000) else 1000 + floor(random() * 9000) end)::int::text;
    exit when not exists (select 1 from public.bookings b where b.ref = v_ref);
  end loop;

  insert into public.bookings (ref, slot_id, location_id, starts_at, patient_name, phone, visit_type, lang, how_heard, utm_source, utm_medium, utm_campaign, landing_path, referrer, consent_at)
  values (v_ref, v_slot.id, v_slot.location_id, v_slot.starts_at, v_name, v_phone, p_visit_type,
          case when p_lang = 'en' then 'en' else 'ar' end,
          left(p_how_heard, 40), left(p_utm_source, 100), left(p_utm_medium, 100), left(p_utm_campaign, 150), left(p_landing_path, 300), left(p_referrer, 300), now());

  if v_active + 1 >= v_slot.capacity then
    update public.slots set status = 'held' where id = v_slot.id;
  end if;

  return query select v_ref, v_slot.starts_at, v_slot.location_id;
end;
$$;
