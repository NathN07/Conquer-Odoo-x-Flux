-- Enforce owner-only settings/revenue summary and add operator_live_locations with RLS + Realtime

-- 1. Lock owner_settings writes to owner only
drop policy if exists owner_settings_write on public.owner_settings;
create policy owner_settings_write on public.owner_settings
for all to authenticated
using (private.has_staff_role(array['owner']))
with check (private.has_staff_role(array['owner']));

-- 2. Owner-only revenue summary RPC
create or replace function public.get_owner_revenue_summary()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_billed bigint;
  v_paid bigint;
  v_dues bigint;
begin
  if not private.has_staff_role(array['owner']) then
    raise exception 'Only owner can view revenue summary';
  end if;

  select
    coalesce(sum(total_paise), 0),
    coalesce(sum(paid_paise), 0),
    coalesce(sum(balance_paise), 0)
  into v_billed, v_paid, v_dues
  from public.bills;

  return jsonb_build_object(
    'total_billed_paise', v_billed,
    'total_paid_paise', v_paid,
    'total_dues_paise', v_dues
  );
end;
$$;

revoke all on function public.get_owner_revenue_summary() from public, anon;
grant execute on function public.get_owner_revenue_summary() to authenticated;

-- 3. Operator live locations (shared only with consent while a job is in_progress)
create table if not exists public.operator_live_locations (
  operator_id uuid primary key references public.staff_profiles(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete set null,
  lat double precision not null,
  lng double precision not null,
  is_sharing boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.operator_live_locations enable row level security;

drop policy if exists operator_live_locations_select on public.operator_live_locations;
create policy operator_live_locations_select on public.operator_live_locations
for select to authenticated
using (
  private.has_staff_role(array['owner', 'manager', 'staff'])
  or operator_id = private.current_staff_id()
);

drop policy if exists operator_live_locations_upsert on public.operator_live_locations;
create policy operator_live_locations_upsert on public.operator_live_locations
for all to authenticated
using (operator_id = private.current_staff_id())
with check (
  operator_id = private.current_staff_id()
  and (
    is_sharing = false
    or exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and b.operator_id = private.current_staff_id()
        and b.status = 'in_progress'
    )
  )
);

-- Enable Realtime on operator_live_locations
alter publication supabase_realtime add table public.operator_live_locations;

-- Farmer RPC: sees only their own assigned operator's live location
create or replace function public.farmer_get_assigned_operator_location(
  p_session_token text,
  p_booking_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_farmer_id uuid;
  v_op_id uuid;
  v_loc public.operator_live_locations%rowtype;
begin
  select farmer_id into v_farmer_id
  from public.farmer_sessions
  where session_token = p_session_token
    and expires_at > now()
  limit 1;

  if v_farmer_id is null then
    raise exception 'Invalid or expired farmer session';
  end if;

  select operator_id into v_op_id
  from public.bookings
  where id = p_booking_id
    and farmer_id = v_farmer_id
    and status = 'in_progress'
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
    'lat', v_loc.lat,
    'lng', v_loc.lng,
    'updated_at', v_loc.updated_at
  );
end;
$$;

revoke all on function public.farmer_get_assigned_operator_location(text, uuid) from public;
grant execute on function public.farmer_get_assigned_operator_location(text, uuid) to anon, authenticated;
