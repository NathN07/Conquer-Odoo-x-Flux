-- Slot availability RPC for farmer self-booking (returns availability only, never other farmers' details)

alter table public.booking_requests
  add column if not exists preferred_time_slot text;

create or replace function public.get_service_slot_availability(
  p_service_type text,
  p_date date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_machine_type text;
  v_slots jsonb := '[]'::jsonb;
  v_hour int;
  v_start timestamptz;
  v_end timestamptz;
  v_buf_start timestamptz;
  v_buf_end timestamptz;
  v_free_machines int;
  v_free_operators int;
  v_label text;
begin
  v_machine_type := case p_service_type
    when 'tractor_rotavator' then 'tractor'
    when 'seed_drill' then 'seed_drill'
    when 'combine_harvester' then 'harvester'
    when 'straw_reaper' then 'straw_reaper'
    else 'tractor'
  end;

  foreach v_hour in array array[6, 9, 12, 15] loop
    v_start := ((p_date::text || ' ' || lpad(v_hour::text, 2, '0') || ':00:00')::timestamp at time zone 'Asia/Kolkata');
    v_end := v_start + interval '3 hours';
    v_buf_start := v_start - interval '30 minutes';
    v_buf_end := v_end + interval '30 minutes';
    v_label := lpad(v_hour::text, 2, '0') || ':00 - ' || lpad((v_hour + 3)::text, 2, '0') || ':00';

    select count(*) into v_free_machines
    from public.machines m
    where m.machine_type = v_machine_type
      and m.status in ('available', 'busy')
      and coalesce(m.engine_hours, 0) < coalesce(m.next_service_hours, 999999)
      and not exists (
        select 1 from public.bookings b
        where b.machine_id = m.id
          and b.status in ('confirmed', 'in_progress')
          and tstzrange(b.scheduled_start - interval '30 minutes', b.scheduled_end + interval '30 minutes', '[)')
              && tstzrange(v_buf_start, v_buf_end, '[)')
      );

    select count(*) into v_free_operators
    from public.staff_profiles s
    where s.role = 'operator'
      and s.is_active = true
      and s.approval_status = 'approved'
      and s.is_available = true
      and not exists (
        select 1 from public.bookings b
        where b.operator_id = s.id
          and b.status in ('confirmed', 'in_progress')
          and tstzrange(b.scheduled_start - interval '30 minutes', b.scheduled_end + interval '30 minutes', '[)')
              && tstzrange(v_buf_start, v_buf_end, '[)')
      );

    v_slots := v_slots || jsonb_build_object(
      'slot_start', v_start,
      'slot_end', v_end,
      'label', v_label,
      'available', (v_free_machines > 0 and v_free_operators > 0)
    );
  end loop;

  return v_slots;
end;
$$;

revoke all on function public.get_service_slot_availability(text, date) from public;
grant execute on function public.get_service_slot_availability(text, date) to anon, authenticated;
