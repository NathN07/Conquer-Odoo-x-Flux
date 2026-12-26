-- 1. Revoke anon and authenticated access to legacy OTP RPCs
revoke all on function public.request_farmer_otp(text) from public, anon, authenticated;
revoke all on function public.verify_farmer_otp(text, text) from public, anon, authenticated;

-- 2. Replace farmer_get_assigned_operator_location to use auth.uid() (no farmer_sessions)
drop function if exists public.farmer_get_assigned_operator_location(text, uuid);

create or replace function public.farmer_get_assigned_operator_location(p_booking_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_farmer_id uuid;
  v_op_id uuid;
  v_op_name text;
  v_loc public.operator_live_locations%rowtype;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select id into v_farmer_id
  from public.farmers
  where user_id = v_uid
  limit 1;

  if v_farmer_id is null then
    return jsonb_build_object('sharing', false);
  end if;

  select b.operator_id, s.full_name
  into v_op_id, v_op_name
  from public.bookings b
  left join public.staff_profiles s on s.id = b.operator_id
  where b.id = p_booking_id
    and b.farmer_id = v_farmer_id
    and b.status = 'in_progress'
  limit 1;

  if v_op_id is null then
    return jsonb_build_object('sharing', false);
  end if;

  select * into v_loc
  from public.operator_live_locations
  where operator_id = v_op_id
    and booking_id = p_booking_id
    and is_sharing = true
  limit 1;

  if v_loc.operator_id is null then
    return jsonb_build_object('sharing', false);
  end if;

  return jsonb_build_object(
    'sharing', true,
    'operator_name', v_op_name,
    'lat', v_loc.lat,
    'lng', v_loc.lng,
    'updated_at', v_loc.updated_at
  );
end;
$$;

revoke all on function public.farmer_get_assigned_operator_location(uuid) from public, anon;
grant execute on function public.farmer_get_assigned_operator_location(uuid) to authenticated;

-- 3. Ensure farmers can only read/update their own row matching auth.uid()
drop policy if exists farmers_self_select on public.farmers;
create policy farmers_self_select on public.farmers
for select to authenticated
using (user_id = (select auth.uid()));

drop policy if exists farmers_self_update on public.farmers;
create policy farmers_self_update on public.farmers
for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
