-- Small Tools Desk RPCs (SECURITY INVOKER) + demo active & overdue checkouts

create or replace function public.checkout_small_tool(
  p_tool_id uuid,
  p_farmer_id uuid,
  p_expected_days integer default 1,
  p_checkout_condition text default 'Good - checked at store',
  p_notes text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_tool record;
  v_farmer record;
  v_settings record;
  v_rental_id uuid;
  v_days integer;
begin
  v_days := greatest(1, coalesce(p_expected_days, 1));

  select * into v_tool from public.tools where id = p_tool_id for update;
  if not found then
    raise exception 'Tool not found';
  end if;
  if v_tool.status <> 'available' then
    raise exception 'Tool % is currently % and cannot be checked out', v_tool.code, v_tool.status;
  end if;

  select * into v_farmer from public.farmers where id = p_farmer_id;
  if not found then
    raise exception 'Farmer not found';
  end if;

  select * into v_settings from public.owner_settings where id = 1;

  insert into public.tool_rentals (
    tool_id, farmer_id, checked_out_by, checked_out_at, due_back_at,
    checkout_condition, daily_rate_paise, deposit_paise, late_fee_paise_per_day,
    status, notes, is_demo
  ) values (
    v_tool.id,
    v_farmer.id,
    (select auth.uid()),
    now(),
    now() + make_interval(days => v_days),
    coalesce(nullif(trim(p_checkout_condition), ''), 'Good - checked at store'),
    coalesce(v_tool.daily_rate_paise, v_settings.small_tool_rate_paise_per_day, 30000),
    coalesce(v_tool.deposit_paise, v_settings.small_tool_deposit_paise, 100000),
    coalesce(v_settings.small_tool_late_fee_paise_per_day, 15000),
    'checked_out',
    nullif(trim(coalesce(p_notes, '')), ''),
    false
  )
  returning id into v_rental_id;

  update public.tools set status = 'checked_out' where id = v_tool.id;

  insert into public.whatsapp_messages (
    direction, mode, farmer_id, phone, template_name, language, body_text, payload, status, is_demo
  ) values (
    'outbound',
    'simulate',
    v_farmer.id,
    v_farmer.phone,
    'tool_checkout',
    'hi',
    format(
      'नमस्ते %s जी, औजार %s (%s) ₹%s/दिन किराए और ₹%s जमा राशि पर जारी किया गया है। वापसी तिथि: %s। - धरती कृषि रेंटल्स',
      v_farmer.full_name,
      v_tool.code,
      v_tool.name_hi,
      trim(to_char(v_tool.daily_rate_paise / 100.0, 'FM999999990.##')),
      trim(to_char(v_tool.deposit_paise / 100.0, 'FM999999990.##')),
      to_char((now() + make_interval(days => v_days)) at time zone 'Asia/Kolkata', 'DD Mon')
    ),
    jsonb_build_object('tool_rental_id', v_rental_id, 'tool_code', v_tool.code),
    'simulated',
    false
  );

  return v_rental_id;
end;
$$;

create or replace function public.checkin_small_tool(
  p_rental_id uuid,
  p_return_condition text default 'Good',
  p_damage_deduction_paise bigint default 0,
  p_mark_tool_damaged boolean default false,
  p_notes text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, extensions
as $$
declare
  v_rental record;
  v_tool record;
  v_farmer record;
  v_days_used integer;
  v_expected_days integer;
  v_late_days integer;
  v_base_days integer;
  v_rental_charge bigint;
  v_late_charge bigint;
  v_damage bigint;
  v_total_charges bigint;
  v_refund bigint;
  v_balance_due bigint;
begin
  select * into v_rental from public.tool_rentals where id = p_rental_id for update;
  if not found then
    raise exception 'Tool rental record not found';
  end if;
  if v_rental.status not in ('checked_out', 'overdue') then
    raise exception 'Tool rental is already %', v_rental.status;
  end if;

  select * into v_tool from public.tools where id = v_rental.tool_id for update;
  select * into v_farmer from public.farmers where id = v_rental.farmer_id;

  v_days_used := greatest(1, ceil(extract(epoch from (now() - v_rental.checked_out_at)) / 86400.0)::integer);
  v_expected_days := greatest(1, ceil(extract(epoch from (v_rental.due_back_at - v_rental.checked_out_at)) / 86400.0)::integer);
  v_late_days := greatest(0, v_days_used - v_expected_days);
  v_base_days := least(v_days_used, v_expected_days);

  v_rental_charge := v_base_days * v_rental.daily_rate_paise;
  v_late_charge := v_late_days * v_rental.late_fee_paise_per_day;
  v_damage := greatest(0, coalesce(p_damage_deduction_paise, 0));
  v_total_charges := v_rental_charge + v_late_charge + v_damage;
  v_refund := greatest(0, v_rental.deposit_paise - v_total_charges);
  v_balance_due := greatest(0, v_total_charges - v_rental.deposit_paise);

  update public.tool_rentals
  set
    returned_at = now(),
    return_condition = coalesce(nullif(trim(p_return_condition), ''), 'Good'),
    rental_charge_paise = v_rental_charge,
    late_charge_paise = v_late_charge,
    damage_deduction_paise = v_damage,
    refund_paise = v_refund,
    balance_due_paise = v_balance_due,
    status = 'returned',
    notes = coalesce(nullif(trim(coalesce(p_notes, '')), ''), notes)
  where id = v_rental.id;

  update public.tools
  set status = case when p_mark_tool_damaged then 'damaged' else 'available' end
  where id = v_tool.id;

  insert into public.whatsapp_messages (
    direction, mode, farmer_id, phone, template_name, language, body_text, payload, status, is_demo
  ) values (
    'outbound',
    'simulate',
    v_farmer.id,
    v_farmer.phone,
    'tool_returned',
    'hi',
    format(
      'नमस्ते %s जी, औजार %s वापस प्राप्त हुआ। किराया: ₹%s, लेट फीस (%s दिन): ₹%s, नुकसान कटौती: ₹%s, जमा वापसी: ₹%s%s। - धरती कृषि रेंटल्स',
      v_farmer.full_name,
      v_tool.code,
      trim(to_char(v_rental_charge / 100.0, 'FM999999990.##')),
      v_late_days,
      trim(to_char(v_late_charge / 100.0, 'FM999999990.##')),
      trim(to_char(v_damage / 100.0, 'FM999999990.##')),
      trim(to_char(v_refund / 100.0, 'FM999999990.##')),
      case when v_balance_due > 0
        then ', अतिरिक्त देय: ₹' || trim(to_char(v_balance_due / 100.0, 'FM999999990.##'))
        else ''
      end
    ),
    jsonb_build_object(
      'tool_rental_id', v_rental.id,
      'rental_charge_paise', v_rental_charge,
      'late_charge_paise', v_late_charge,
      'damage_deduction_paise', v_damage,
      'refund_paise', v_refund,
      'balance_due_paise', v_balance_due
    ),
    'simulated',
    v_rental.is_demo
  );

  return jsonb_build_object(
    'rental_id', v_rental.id,
    'days_used', v_days_used,
    'late_days', v_late_days,
    'rental_charge_paise', v_rental_charge,
    'late_charge_paise', v_late_charge,
    'damage_deduction_paise', v_damage,
    'refund_paise', v_refund,
    'balance_due_paise', v_balance_due
  );
end;
$$;

grant execute on function public.checkout_small_tool(uuid, uuid, integer, text, text) to authenticated;
grant execute on function public.checkin_small_tool(uuid, text, bigint, boolean, text) to authenticated;

-- Seed demo active & overdue small tool checkouts matching BS-02 and WP-01
insert into public.tool_rentals (
  id, tool_id, farmer_id, checked_out_at, due_back_at,
  checkout_condition, daily_rate_paise, deposit_paise, late_fee_paise_per_day,
  status, notes, is_demo
)
values
  (
    '00000000-0000-4000-8016-000000000001',
    '00000000-0000-4000-8004-000000000002',
    '00000000-0000-4000-8006-000000000004',
    now() - interval '3 days',
    now() - interval '2 days',
    'Good - 16L tank & nozzle intact, full charge',
    30000, 100000, 15000,
    'overdue',
    'Whitefly spray checkout - 2 days overdue',
    true
  ),
  (
    '00000000-0000-4000-8016-000000000002',
    '00000000-0000-4000-8004-000000000005',
    '00000000-0000-4000-8006-000000000002',
    now() - interval '7 days',
    now() - interval '5 days',
    'Good - Honda 3HP pump + suction pipe',
    30000, 100000, 15000,
    'overdue',
    'Water pump overdue 5 days - farmer not answering call',
    true
  )
on conflict (id) do nothing;
