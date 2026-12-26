-- 1. Add idempotency key to diesel_logs so retrying never creates duplicates
alter table public.diesel_logs
  add column if not exists offline_client_id text;

create unique index if not exists diesel_logs_offline_client_id_uidx
  on public.diesel_logs (offline_client_id)
  where offline_client_id is not null;

-- Allow owner/manager/staff or the owning operator to update/ignore-conflict their diesel logs
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'diesel_logs' and policyname = 'diesel_logs_update'
  ) then
    create policy diesel_logs_update on public.diesel_logs for update to authenticated
      using (
        (select private.has_staff_role(array['owner', 'manager', 'staff']))
        or operator_id = (select private.current_staff_id())
      )
      with check (
        (select private.has_staff_role(array['owner', 'manager', 'staff']))
        or operator_id = (select private.current_staff_id())
      );
  end if;
end $$;

-- Ensure storage.objects update policy has explicit WITH CHECK for upsert: true
drop policy if exists job_photos_update on storage.objects;
create policy job_photos_update on storage.objects for update to authenticated
  using (
    bucket_id = 'job-photos'
    and (select private.has_staff_role(array['owner', 'manager', 'staff', 'operator']))
  )
  with check (
    bucket_id = 'job-photos'
    and (select private.has_staff_role(array['owner', 'manager', 'staff', 'operator']))
  );

-- 2. Make generate_bill_for_job_card SECURITY DEFINER with strict caller authorization
--    so operators can trigger billing on their own confirmed job card without opening
--    direct write access to bills, bookings, or machines tables.
create or replace function public.generate_bill_for_job_card(
  p_job_card_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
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
  select * into v_jc from public.job_cards where id = p_job_card_id;
  if not found then
    raise exception 'Job card not found';
  end if;

  if not (
    private.has_staff_role(array['owner', 'manager', 'staff'])
    or v_jc.operator_id = private.current_staff_id()
  ) then
    raise exception 'Unauthorized: only manager/staff or the assigned operator can generate this bill'
      using errcode = '42501';
  end if;

  -- Idempotency guard: never create a second bill or double-add engine hours
  select id into v_existing_bill_id from public.bills where job_card_id = p_job_card_id;
  if v_existing_bill_id is not null then
    update public.job_cards set status = 'completed', updated_at = now() where id = v_jc.id and status <> 'completed';
    update public.bookings set status = 'completed' where id = v_jc.booking_id and status <> 'completed';
    return v_existing_bill_id;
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

revoke all on function public.generate_bill_for_job_card(uuid) from public, anon;
grant execute on function public.generate_bill_for_job_card(uuid) to authenticated;
