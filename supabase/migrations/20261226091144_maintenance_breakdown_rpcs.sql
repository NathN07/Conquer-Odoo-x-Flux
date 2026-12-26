-- Fleet, Maintenance, Spare Parts, Breakdowns & Straw Reaper Follow-up RPCs

create or replace function public.report_machine_breakdown(
  p_machine_id uuid,
  p_booking_id uuid default null,
  p_description text default 'Field breakdown reported',
  p_severity text default 'high'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_machine record;
  v_mechanic record;
  v_reporter_id uuid;
  v_breakdown_id uuid;
  v_waiting record;
  v_waiting_count integer := 0;
begin
  if not private.has_staff_role(array['owner', 'manager', 'staff', 'operator', 'mechanic']) then
    raise exception 'Unauthorized staff role' using errcode = '42501';
  end if;

  v_reporter_id := private.current_staff_id();

  select * into v_machine from public.machines where id = p_machine_id for update;
  if not found then
    raise exception 'Machine not found';
  end if;

  select * into v_mechanic
  from public.staff_profiles
  where role = 'mechanic' and is_active = true
  order by created_at asc
  limit 1;

  update public.machines set status = 'breakdown' where id = v_machine.id;

  insert into public.breakdowns (
    machine_id, booking_id, reported_by, assigned_mechanic_id,
    description, severity, status, is_demo
  ) values (
    v_machine.id,
    p_booking_id,
    v_reporter_id,
    v_mechanic.id,
    coalesce(nullif(trim(p_description), ''), 'Field breakdown reported'),
    case when p_severity in ('low', 'medium', 'high', 'critical') then p_severity else 'high' end,
    'open',
    v_machine.is_demo
  )
  returning id into v_breakdown_id;

  -- Notify mechanic via simulated WhatsApp
  if v_mechanic.id is not null then
    insert into public.whatsapp_messages (
      direction, mode, phone, template_name, language, body_text, payload, status, is_demo
    ) values (
      'outbound',
      'simulate',
      v_mechanic.phone,
      'breakdown_mechanic_alert',
      'hi',
      format(
        'अलर्ट %s जी: मशीन %s (%s) खेत में खराब हो गई है। समस्या: %s (%s)। कृपया तुरंत जांच करें। - धरती कृषि रेंटल्स',
        v_mechanic.full_name,
        v_machine.code,
        v_machine.name,
        coalesce(nullif(trim(p_description), ''), 'Field breakdown'),
        p_severity
      ),
      jsonb_build_object('breakdown_id', v_breakdown_id, 'machine_id', v_machine.id),
      'simulated',
      v_machine.is_demo
    );
  end if;

  -- Notify all waiting farmers with confirmed/pending/in_progress bookings on this machine
  for v_waiting in
    select distinct b.id as booking_id, b.scheduled_start, f.id as farmer_id, f.full_name, f.phone
    from public.bookings b
    join public.farmers f on f.id = b.farmer_id
    where (b.machine_id = v_machine.id or b.attachment_machine_id = v_machine.id)
      and b.status in ('confirmed', 'pending', 'in_progress')
    order by b.scheduled_start asc
  loop
    insert into public.whatsapp_messages (
      direction, mode, farmer_id, phone, template_name, language, body_text, payload, status, is_demo
    ) values (
      'outbound',
      'simulate',
      v_waiting.farmer_id,
      v_waiting.phone,
      'breakdown_farmer_alert',
      'hi',
      format(
        'नमस्ते %s जी, मशीन %s में तकनीकी खराबी आ गई है। हमारी टीम मरम्मत में लगी है; आपकी %s की बुकिंग का नया समय जल्द भेजा जाएगा। - धरती कृषि रेंटल्स',
        v_waiting.full_name,
        v_machine.code,
        to_char(v_waiting.scheduled_start at time zone 'Asia/Kolkata', 'DD Mon HH24:MI')
      ),
      jsonb_build_object('breakdown_id', v_breakdown_id, 'booking_id', v_waiting.booking_id),
      'simulated',
      v_machine.is_demo
    );
    v_waiting_count := v_waiting_count + 1;
  end loop;

  return jsonb_build_object(
    'breakdown_id', v_breakdown_id,
    'mechanic_notified', v_mechanic.id is not null,
    'waiting_farmers_notified', v_waiting_count
  );
end;
$$;

create or replace function public.complete_machine_service(
  p_machine_id uuid,
  p_service_type text default 'scheduled_service',
  p_spare_part_id uuid default null,
  p_spare_qty integer default 0,
  p_cost_paise bigint default 0,
  p_notes text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_machine record;
  v_part record;
  v_log_id uuid;
  v_parts_json jsonb := '[]'::jsonb;
begin
  select * into v_machine from public.machines where id = p_machine_id for update;
  if not found then
    raise exception 'Machine not found';
  end if;

  if p_spare_part_id is not null and coalesce(p_spare_qty, 0) > 0 then
    select * into v_part from public.spare_parts where id = p_spare_part_id for update;
    if not found then
      raise exception 'Spare part not found';
    end if;
    if v_part.quantity_in_stock < p_spare_qty then
      raise exception 'Insufficient stock for % (% left)', v_part.part_code, v_part.quantity_in_stock;
    end if;

    update public.spare_parts
    set quantity_in_stock = quantity_in_stock - p_spare_qty
    where id = v_part.id;

    v_parts_json := jsonb_build_array(
      jsonb_build_object('part_code', v_part.part_code, 'name', v_part.name_en, 'qty', p_spare_qty)
    );
  end if;

  insert into public.maintenance_logs (
    machine_id, mechanic_id, service_type, engine_hours_at_service,
    cost_paise, parts_used, notes, is_demo
  ) values (
    v_machine.id,
    private.current_staff_id(),
    case when p_service_type in ('scheduled_service', 'repair', 'pre_season_check') then p_service_type else 'scheduled_service' end,
    v_machine.current_engine_hours,
    greatest(0, coalesce(p_cost_paise, 0)),
    v_parts_json,
    nullif(trim(coalesce(p_notes, '')), ''),
    v_machine.is_demo
  )
  returning id into v_log_id;

  update public.machines
  set
    status = 'available',
    last_service_hours = case when p_service_type = 'scheduled_service' then current_engine_hours else last_service_hours end
  where id = v_machine.id;

  update public.breakdowns
  set
    status = 'resolved',
    resolved_at = now(),
    resolution_notes = coalesce(nullif(trim(coalesce(p_notes, '')), ''), 'Repaired & returned to fleet')
  where machine_id = v_machine.id
    and status in ('open', 'acknowledged', 'in_repair');

  return v_log_id;
end;
$$;

grant execute on function public.report_machine_breakdown(uuid, uuid, text, text) to authenticated;
grant execute on function public.complete_machine_service(uuid, text, uuid, integer, bigint, text) to authenticated;

-- Seed demo combine harvester booking + auto straw reaper follow-up + waiting farmer booking behind CH-02
insert into public.bookings (
  id, farmer_id, field_id, village_id, service_type, machine_id,
  operator_id, scheduled_start, scheduled_end, travel_buffer_minutes,
  frozen_rate_paise, rate_unit, group_discount_percent, status, is_demo
)
values
  (
    '00000000-0000-4000-8010-000000000004',
    '00000000-0000-4000-8006-000000000003',
    '00000000-0000-4000-8007-000000000003',
    '00000000-0000-4000-8001-000000000004',
    'combine_harvester',
    '00000000-0000-4000-8003-000000000022',
    '00000000-0000-4000-8002-000000000014',
    now() - interval '3 days',
    now() - interval '3 days' + interval '4 hours',
    30,
    200000,
    'per_acre',
    0,
    'completed',
    true
  ),
  (
    '00000000-0000-4000-8010-000000000005',
    '00000000-0000-4000-8006-000000000001',
    '00000000-0000-4000-8007-000000000001',
    '00000000-0000-4000-8001-000000000001',
    'combine_harvester',
    '00000000-0000-4000-8003-000000000022',
    '00000000-0000-4000-8002-000000000014',
    date_trunc('day', now()) + interval '2 days' + interval '7 hours',
    date_trunc('day', now()) + interval '2 days' + interval '11 hours',
    30,
    200000,
    'per_acre',
    0,
    'confirmed',
    true
  )
on conflict (id) do nothing;

insert into public.booking_requests (
  id, farmer_id, field_id, village_id, source, caller_name, caller_phone,
  service_type, requested_date, crop, crop_urgency,
  original_area_value, original_area_unit, computed_acres, notes, status, is_demo
)
values (
  '00000000-0000-4000-8009-000000000004',
  '00000000-0000-4000-8006-000000000003',
  '00000000-0000-4000-8007-000000000003',
  '00000000-0000-4000-8001-000000000004',
  'auto_reaper',
  'Kailash Mukati',
  '9826111003',
  'straw_reaper',
  current_date + 2,
  'wheat',
  2,
  8.000,
  'bigha',
  5.000,
  'Auto straw reaper follow-up for harvest booking 00000000-0000-4000-8010-000000000004 (stubble burning prevention)',
  'new',
  true
)
on conflict (id) do nothing;
