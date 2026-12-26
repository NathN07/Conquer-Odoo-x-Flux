-- Server-side SECURITY INVOKER RPCs for Dharti Agri Rentals end-to-end workflows
-- All RPCs respect caller RLS permissions.

-- Allow operators to log outbound OTP WhatsApp messages during job confirmation
create policy whatsapp_messages_operator_otp on public.whatsapp_messages
  for insert to authenticated
  with check (
    (select private.has_staff_role(array['operator']))
    and direction = 'outbound'
    and template_name = 'job_otp'
  );

-- 1. Bulk Rain Reschedule (atomic, respects GiST exclusion constraints, logs Hindi WhatsApp)
create or replace function public.rain_reschedule_bookings(
  p_booking_ids uuid[],
  p_shift_hours integer,
  p_reason text
)
returns integer
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_booking record;
  v_new_start timestamptz;
  v_new_end timestamptz;
  v_count integer := 0;
begin
  if p_shift_hours is null or p_shift_hours < 1 or p_shift_hours > 720 then
    raise exception 'Shift hours must be between 1 and 720';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'Reschedule reason is required';
  end if;

  for v_booking in
    select b.*, f.full_name as farmer_name, f.phone as farmer_phone
    from public.bookings b
    join public.farmers f on f.id = b.farmer_id
    where b.id = any(p_booking_ids)
      and b.status in ('confirmed', 'pending')
    order by b.scheduled_start asc
  loop
    v_new_start := v_booking.scheduled_start + make_interval(hours => p_shift_hours);
    v_new_end := v_booking.scheduled_end + make_interval(hours => p_shift_hours);

    -- Updating directly runs the GiST exclusion constraint check on the new window
    update public.bookings
    set
      scheduled_start = v_new_start,
      scheduled_end = v_new_end,
      is_rain_rescheduled = true,
      reschedule_reason = trim(p_reason)
    where id = v_booking.id;

    insert into public.whatsapp_messages (
      direction, mode, farmer_id, phone, template_name, language, body_text, payload, status, is_demo
    ) values (
      'outbound',
      'simulate',
      v_booking.farmer_id,
      v_booking.farmer_phone,
      'rain_reschedule',
      'hi',
      format(
        'नमस्ते %s जी, %s के कारण आपकी बुकिंग का नया समय %s से तय किया गया है। असुविधा के लिए खेद है। - धरती कृषि रेंटल्स',
        v_booking.farmer_name,
        trim(p_reason),
        to_char(v_new_start at time zone 'Asia/Kolkata', 'DD Mon HH24:MI')
      ),
      jsonb_build_object(
        'booking_id', v_booking.id,
        'shift_hours', p_shift_hours,
        'reason', trim(p_reason)
      ),
      'simulated',
      v_booking.is_demo
    );

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- 2. Generate hashed 4-digit OTP for farmer confirmation (simulated WhatsApp delivery)
create or replace function public.generate_job_otp(
  p_job_card_id uuid
)
returns text
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_code text;
  v_job record;
begin
  select jc.id, b.farmer_id, f.full_name, f.phone, jc.is_demo
  into v_job
  from public.job_cards jc
  join public.bookings b on b.id = jc.booking_id
  join public.farmers f on f.id = b.farmer_id
  where jc.id = p_job_card_id;

  if not found then
    raise exception 'Job card not found';
  end if;

  v_code := lpad((floor(random() * 9000) + 1000)::int::text, 4, '0');

  update public.job_cards
  set
    farmer_otp_hash = encode(digest(v_code || ':' || p_job_card_id::text, 'sha256'), 'hex'),
    farmer_otp_expires_at = now() + interval '15 minutes',
    farmer_otp_attempts = 0,
    updated_at = now()
  where id = p_job_card_id;

  insert into public.whatsapp_messages (
    direction, mode, farmer_id, phone, template_name, language, body_text, payload, status, is_demo
  ) values (
    'outbound',
    'simulate',
    v_job.farmer_id,
    v_job.phone,
    'job_otp',
    'hi',
    format(
      'नमस्ते %s जी, आपका काम पूरा होने का OTP %s है (15 मिनट वैध)। कृपया ऑपरेटर को बताएं। - धरती कृषि रेंटल्स',
      v_job.full_name,
      v_code
    ),
    jsonb_build_object('job_card_id', p_job_card_id),
    'simulated',
    v_job.is_demo
  );

  -- Returned in simulate mode so staff/operator can verify the flow on-screen
  return v_code;
end;
$$;

-- 3. Verify hashed 4-digit OTP (enforces expiry and max 5 attempts)
create or replace function public.verify_job_otp(
  p_job_card_id uuid,
  p_otp text
)
returns boolean
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_jc record;
  v_candidate_hash text;
begin
  select * into v_jc from public.job_cards where id = p_job_card_id;
  if not found then
    raise exception 'Job card not found';
  end if;
  if v_jc.farmer_otp_hash is null or v_jc.farmer_otp_expires_at < now() then
    raise exception 'OTP has expired or was not generated';
  end if;
  if v_jc.farmer_otp_attempts >= 5 then
    raise exception 'Maximum OTP attempts exceeded. Use on-screen signature or manager review.';
  end if;

  v_candidate_hash := encode(digest(trim(p_otp) || ':' || p_job_card_id::text, 'sha256'), 'hex');
  if v_candidate_hash <> v_jc.farmer_otp_hash then
    update public.job_cards
    set farmer_otp_attempts = farmer_otp_attempts + 1, updated_at = now()
    where id = p_job_card_id;
    return false;
  end if;

  update public.job_cards
  set
    confirmation_method = 'otp',
    confirmed_at = now(),
    status = case when dispute_flag or stuck_minutes > 0 then 'disputed' else 'completed' end,
    updated_at = now()
  where id = p_job_card_id;

  return true;
end;
$$;

-- 4. Generate GST-free itemised bill from a confirmed job card (in integer paise)
create or replace function public.generate_bill_for_job_card(
  p_job_card_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_jc record;
  v_booking record;
  v_settings record;
  v_existing_bill_id uuid;
  v_bill_id uuid;
  v_bill_number text;
  v_qty numeric(10,3);
  v_raw_hours numeric(10,3);
  v_stuck_hours numeric(10,3);
  v_uncharged_frac numeric(8,4);
  v_gross bigint;
  v_stuck_deduction bigint := 0;
  v_net_before_discount bigint;
  v_discount bigint := 0;
  v_total bigint;
  v_line_items jsonb;
begin
  select id into v_existing_bill_id from public.bills where job_card_id = p_job_card_id;
  if v_existing_bill_id is not null then
    return v_existing_bill_id;
  end if;

  select * into v_jc from public.job_cards where id = p_job_card_id;
  if not found then
    raise exception 'Job card not found';
  end if;
  if (v_jc.dispute_flag or v_jc.stuck_minutes > 0) and v_jc.manager_review_status = 'pending' then
    raise exception 'Manager review is required before billing disputed or stuck-time job cards';
  end if;

  select b.*, f.full_name as farmer_name, f.phone as farmer_phone
  into v_booking
  from public.bookings b
  join public.farmers f on f.id = b.farmer_id
  where b.id = v_jc.booking_id;

  select * into v_settings from public.owner_settings where id = 1;

  if v_booking.rate_unit = 'per_hour' then
    v_raw_hours := coalesce(v_jc.manager_adjusted_hours, v_jc.computed_hours);
    v_stuck_hours := least(v_raw_hours, greatest(0, v_jc.stuck_minutes)::numeric / 60.0);
    v_uncharged_frac := (100.0 - coalesce(v_settings.stuck_time_charge_percent, 0)) / 100.0;
    v_gross := round(v_raw_hours * v_booking.frozen_rate_paise)::bigint;
    v_stuck_deduction := round(v_stuck_hours * v_uncharged_frac * v_booking.frozen_rate_paise)::bigint;
    v_qty := round((v_raw_hours - (v_stuck_hours * v_uncharged_frac))::numeric, 2);
  else
    v_qty := round(coalesce(v_jc.manager_adjusted_acres, v_jc.actual_acres)::numeric, 3);
    v_gross := round(v_qty * v_booking.frozen_rate_paise)::bigint;
  end if;

  v_net_before_discount := greatest(0, v_gross - v_stuck_deduction);
  v_discount := round((v_net_before_discount * coalesce(v_booking.group_discount_percent, 0)) / 100.0)::bigint;
  v_total := greatest(0, v_net_before_discount - v_discount);

  v_bill_number := 'DH-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(p_job_card_id::text, '-', ''), 1, 6));

  v_line_items := jsonb_build_array(
    jsonb_build_object(
      'label', v_booking.service_type,
      'rate_paise', v_booking.frozen_rate_paise,
      'rate_unit', v_booking.rate_unit,
      'quantity', v_qty,
      'gross_paise', v_gross,
      'stuck_deduction_paise', v_stuck_deduction,
      'discount_paise', v_discount,
      'gst_paise', 0,
      'total_paise', v_total
    )
  );

  insert into public.bills (
    bill_number, booking_id, job_card_id, farmer_id, village_id,
    rate_paise, rate_unit, billable_quantity, gross_amount_paise,
    stuck_deduction_paise, discount_paise, gst_paise, total_paise,
    status, line_items, is_demo
  ) values (
    v_bill_number, v_booking.id, v_jc.id, v_booking.farmer_id, v_booking.village_id,
    v_booking.frozen_rate_paise, v_booking.rate_unit, v_qty, v_gross,
    v_stuck_deduction, v_discount, 0, v_total,
    'unpaid', v_line_items, v_jc.is_demo
  )
  returning id into v_bill_id;

  -- Mark job card & booking completed and increment machine engine hours
  update public.job_cards set status = 'completed', updated_at = now() where id = v_jc.id;
  update public.bookings set status = 'completed' where id = v_booking.id;
  update public.machines
    set current_engine_hours = current_engine_hours + v_jc.computed_hours
    where id = v_jc.machine_id;

  -- Log simulated Hindi bill WhatsApp message
  insert into public.whatsapp_messages (
    direction, mode, farmer_id, phone, template_name, language, body_text, payload, status, is_demo
  ) values (
    'outbound',
    'simulate',
    v_booking.farmer_id,
    v_booking.farmer_phone,
    'bill_issued',
    'hi',
    format(
      'नमस्ते %s जी, बिल #%s तैयार है। कुल राशि: ₹%s (0%% GST)। कृपया समय पर भुगतान करें। - धरती कृषि रेंटल्स',
      v_booking.farmer_name,
      v_bill_number,
      trim(to_char(v_total / 100.0, 'FM999999990.##'))
    ),
    jsonb_build_object('bill_id', v_bill_id, 'bill_number', v_bill_number, 'total_paise', v_total),
    'simulated',
    v_jc.is_demo
  );

  return v_bill_id;
end;
$$;
