-- Dharti Agri Rentals: Phase 1 Initial Schema, Exclusion Constraints, Triggers & RLS
-- All monetary columns are stored as integer paise (bigint).
-- No GST on agricultural machinery hire (enforced via check constraint gst_paise = 0).

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- Private schema for RLS role helpers (not exposed via PostgREST Data API)
create schema if not exists private;

-- ============================================================================
-- 1. DISTRICTS, VILLAGES & TRAVEL MATRIX
-- ============================================================================
create table public.districts (
  id uuid primary key default gen_random_uuid(),
  name_en text not null unique,
  name_hi text not null,
  bigha_to_acre_factor numeric(8,5) not null check (bigha_to_acre_factor > 0),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.villages (
  id uuid primary key default gen_random_uuid(),
  district_id uuid not null references public.districts(id) on delete restrict,
  name_en text not null,
  name_hi text not null,
  default_travel_minutes integer not null default 25 check (default_travel_minutes >= 0),
  distance_km numeric(6,2) not null default 10 check (distance_km >= 0),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (district_id, name_en)
);

create index villages_district_id_idx on public.villages (district_id);

create table public.village_travel_times (
  id uuid primary key default gen_random_uuid(),
  from_village_id uuid not null references public.villages(id) on delete cascade,
  to_village_id uuid not null references public.villages(id) on delete cascade,
  travel_minutes integer not null check (travel_minutes >= 0),
  unique (from_village_id, to_village_id)
);

-- ============================================================================
-- 2. STAFF PROFILES & OWNER SETTINGS
-- ============================================================================
create table public.staff_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  phone text not null unique,
  role text not null check (role in ('owner', 'manager', 'staff', 'operator', 'mechanic')),
  hourly_pay_paise bigint not null default 15000 check (hourly_pay_paise >= 0),
  is_available boolean not null default true,
  unavailable_reason text,
  is_active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create index staff_profiles_user_id_idx on public.staff_profiles (user_id);
create index staff_profiles_role_idx on public.staff_profiles (role);

create table public.owner_settings (
  id integer primary key default 1 check (id = 1),
  tractor_rotavator_rate_paise_per_hour bigint not null default 100000 check (tractor_rotavator_rate_paise_per_hour > 0),
  seed_drill_rate_paise_per_acre bigint not null default 90000 check (seed_drill_rate_paise_per_acre > 0),
  combine_harvester_rate_paise_per_acre bigint not null default 200000 check (combine_harvester_rate_paise_per_acre > 0),
  straw_reaper_rate_paise_per_acre bigint not null default 120000 check (straw_reaper_rate_paise_per_acre > 0),
  small_tool_rate_paise_per_day bigint not null default 30000 check (small_tool_rate_paise_per_day > 0),
  small_tool_deposit_paise bigint not null default 100000 check (small_tool_deposit_paise >= 0),
  small_tool_late_fee_paise_per_day bigint not null default 15000 check (small_tool_late_fee_paise_per_day >= 0),
  group_discount_percent numeric(5,2) not null default 10.00 check (group_discount_percent >= 0 and group_discount_percent <= 50),
  operator_default_hourly_pay_paise bigint not null default 15000 check (operator_default_hourly_pay_paise >= 0),
  stuck_time_charge_percent numeric(5,2) not null default 0.00 check (stuck_time_charge_percent >= 0 and stuck_time_charge_percent <= 100),
  default_travel_buffer_minutes integer not null default 30 check (default_travel_buffer_minutes >= 0 and default_travel_buffer_minutes <= 240),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.owner_settings (id) values (1) on conflict (id) do nothing;

-- ============================================================================
-- 2B. PRIVATE RLS HELPER FUNCTIONS (SECURITY DEFINER, NO PUBLIC ACCESS)
-- ============================================================================
create or replace function private.current_staff_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id
  from public.staff_profiles
  where user_id = (select auth.uid())
    and is_active = true
  limit 1;
$$;

create or replace function private.has_staff_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.staff_profiles
    where user_id = (select auth.uid())
      and is_active = true
      and role = any(allowed_roles)
  );
$$;

grant usage on schema private to authenticated;
revoke all on function private.current_staff_id() from public, anon;
revoke all on function private.has_staff_role(text[]) from public, anon;
grant execute on function private.current_staff_id() to authenticated;
grant execute on function private.has_staff_role(text[]) to authenticated;

-- ============================================================================
-- 3. FLEET: MACHINES, SPARES, MAINTENANCE & BREAKDOWNS
-- ============================================================================
create table public.machines (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  category text not null check (category in ('tractor', 'seed_drill', 'combine_harvester', 'straw_reaper')),
  requires_tractor boolean not null default false,
  current_engine_hours numeric(10,1) not null default 0 check (current_engine_hours >= 0),
  service_interval_hours numeric(10,1) not null default 250 check (service_interval_hours > 0),
  last_service_hours numeric(10,1) not null default 0 check (last_service_hours >= 0),
  status text not null default 'available' check (status in ('available', 'busy', 'maintenance', 'breakdown')),
  loan_emi_paise bigint not null default 0 check (loan_emi_paise >= 0),
  subsidy_percent numeric(5,2) not null default 0 check (subsidy_percent >= 0 and subsidy_percent <= 100),
  subsidy_status text not null default 'none' check (subsidy_status in ('none', 'applied', 'approved', 'disbursed')),
  subsidy_claim_amount_paise bigint not null default 0 check (subsidy_claim_amount_paise >= 0),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create index machines_category_status_idx on public.machines (category, status);

create table public.spare_parts (
  id uuid primary key default gen_random_uuid(),
  part_code text not null unique,
  name_en text not null,
  name_hi text not null,
  machine_category text not null check (machine_category in ('tractor', 'seed_drill', 'combine_harvester', 'straw_reaper', 'small_tool')),
  quantity_in_stock integer not null default 0 check (quantity_in_stock >= 0),
  reorder_threshold integer not null default 2 check (reorder_threshold >= 0),
  unit_cost_paise bigint not null default 0 check (unit_cost_paise >= 0),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.maintenance_logs (
  id uuid primary key default gen_random_uuid(),
  machine_id uuid not null references public.machines(id) on delete cascade,
  mechanic_id uuid references public.staff_profiles(id) on delete set null,
  service_type text not null check (service_type in ('scheduled_service', 'repair', 'pre_season_check')),
  engine_hours_at_service numeric(10,1) not null check (engine_hours_at_service >= 0),
  cost_paise bigint not null default 0 check (cost_paise >= 0),
  parts_used jsonb not null default '[]'::jsonb,
  notes text,
  performed_at timestamptz not null default now(),
  is_demo boolean not null default false
);

create index maintenance_logs_machine_id_idx on public.maintenance_logs (machine_id);

-- ============================================================================
-- 4. FARMERS, FIELDS & FARMER GROUPS
-- ============================================================================
create table public.farmers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null unique,
  village_id uuid not null references public.villages(id) on delete restrict,
  preferred_language text not null default 'hi' check (preferred_language in ('hi', 'en')),
  notes text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create index farmers_village_id_idx on public.farmers (village_id);

create table public.fields (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  village_id uuid not null references public.villages(id) on delete restrict,
  name_label text not null,
  area_acres numeric(8,3) not null check (area_acres > 0),
  original_area_value numeric(8,3) not null check (original_area_value > 0),
  original_area_unit text not null check (original_area_unit in ('acre', 'bigha')),
  crop text not null default 'soybean' check (crop in ('soybean', 'wheat', 'other')),
  soil_type text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create index fields_farmer_id_idx on public.fields (farmer_id);
create index fields_village_id_idx on public.fields (village_id);

create table public.farmer_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sarpanch_farmer_id uuid references public.farmers(id) on delete set null,
  village_id uuid not null references public.villages(id) on delete restrict,
  agreed_discount_percent numeric(5,2) not null default 10.00 check (agreed_discount_percent >= 0 and agreed_discount_percent <= 50),
  notes text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 5. REQUEST INBOX, FAIR QUEUE & BOOKINGS (WITH EXCLUSION CONSTRAINTS)
-- ============================================================================
create table public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid references public.farmers(id) on delete set null,
  field_id uuid references public.fields(id) on delete set null,
  village_id uuid references public.villages(id) on delete set null,
  farmer_group_id uuid references public.farmer_groups(id) on delete set null,
  source text not null check (source in ('call', 'missed_call', 'whatsapp_text', 'whatsapp_voice', 'walk_in', 'auto_reaper')),
  caller_name text not null,
  caller_phone text not null,
  service_type text not null check (service_type in ('tractor_rotavator', 'seed_drill', 'combine_harvester', 'straw_reaper')),
  requested_date date not null default current_date,
  crop text not null default 'soybean' check (crop in ('soybean', 'wheat', 'other')),
  crop_urgency smallint not null default 1 check (crop_urgency in (1, 2, 3)),
  original_area_value numeric(8,3),
  original_area_unit text default 'bigha' check (original_area_unit in ('acre', 'bigha')),
  computed_acres numeric(8,3),
  notes text,
  voice_note_url text,
  whatsapp_message_id text,
  status text not null default 'new' check (status in ('new', 'triaged', 'scheduled', 'rejected', 'cancelled')),
  manual_rank integer,
  manual_override_reason text,
  manual_overridden_by uuid references auth.users(id) on delete set null,
  requested_at timestamptz not null default now(),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create index booking_requests_status_queue_idx on public.booking_requests (status, requested_at, crop_urgency desc);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.booking_requests(id) on delete set null,
  farmer_id uuid not null references public.farmers(id) on delete restrict,
  field_id uuid not null references public.fields(id) on delete restrict,
  village_id uuid not null references public.villages(id) on delete restrict,
  farmer_group_id uuid references public.farmer_groups(id) on delete set null,
  service_type text not null check (service_type in ('tractor_rotavator', 'seed_drill', 'combine_harvester', 'straw_reaper')),
  machine_id uuid not null references public.machines(id) on delete restrict,
  attachment_machine_id uuid references public.machines(id) on delete restrict,
  operator_id uuid not null references public.staff_profiles(id) on delete restrict,
  scheduled_start timestamptz not null,
  scheduled_end timestamptz not null,
  travel_buffer_minutes integer not null default 30 check (travel_buffer_minutes >= 0 and travel_buffer_minutes <= 240),
  blocked_window tstzrange not null,
  frozen_rate_paise bigint not null check (frozen_rate_paise > 0),
  rate_unit text not null check (rate_unit in ('per_hour', 'per_acre')),
  group_discount_percent numeric(5,2) not null default 0 check (group_discount_percent >= 0 and group_discount_percent <= 50),
  status text not null default 'confirmed' check (status in ('pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'rescheduled')),
  queue_override_reason text,
  is_rain_rescheduled boolean not null default false,
  reschedule_reason text,
  rescheduled_from_booking_id uuid references public.bookings(id) on delete set null,
  is_demo boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint bookings_valid_time_range check (scheduled_end > scheduled_start),
  constraint bookings_distinct_attachment check (attachment_machine_id is null or attachment_machine_id <> machine_id)
);

-- Maintain blocked_window = [scheduled_start, scheduled_end + travel_buffer_minutes)
create or replace function public.set_booking_blocked_window()
returns trigger
language plpgsql
as $$
begin
  new.blocked_window := tstzrange(
    new.scheduled_start,
    new.scheduled_end + (new.travel_buffer_minutes * interval '1 minute'),
    '[)'
  );
  return new;
end;
$$;

create trigger trg_bookings_blocked_window
  before insert or update of scheduled_start, scheduled_end, travel_buffer_minutes
  on public.bookings
  for each row
  execute function public.set_booking_blocked_window();

-- Server-side exclusion constraints preventing double-booking (including travel buffer)
alter table public.bookings
  add constraint bookings_no_machine_overlap
  exclude using gist (machine_id with =, blocked_window with &&)
  where (status in ('confirmed', 'in_progress'));

alter table public.bookings
  add constraint bookings_no_attachment_overlap
  exclude using gist (attachment_machine_id with =, blocked_window with &&)
  where (attachment_machine_id is not null and status in ('confirmed', 'in_progress'));

alter table public.bookings
  add constraint bookings_no_operator_overlap
  exclude using gist (operator_id with =, blocked_window with &&)
  where (status in ('confirmed', 'in_progress'));

create index bookings_farmer_id_idx on public.bookings (farmer_id);
create index bookings_operator_id_idx on public.bookings (operator_id);
create index bookings_status_start_idx on public.bookings (status, scheduled_start);

create table public.queue_override_audit (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.booking_requests(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete cascade,
  old_rank integer,
  new_rank integer,
  reason text not null check (length(trim(reason)) >= 3),
  overridden_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 6. JOB CARDS, DIESEL LOGS, BREAKDOWNS & AUTO STRAW REAPER FOLLOW-UP
-- ============================================================================
create table public.job_cards (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  operator_id uuid not null references public.staff_profiles(id) on delete restrict,
  machine_id uuid not null references public.machines(id) on delete restrict,
  hour_meter_start numeric(10,1) not null check (hour_meter_start >= 0),
  hour_meter_end numeric(10,1) not null check (hour_meter_end >= hour_meter_start),
  computed_hours numeric(8,2) generated always as (round((hour_meter_end - hour_meter_start)::numeric, 2)) stored,
  stuck_minutes integer not null default 0 check (stuck_minutes >= 0),
  stuck_reason text,
  actual_acres numeric(8,3) not null check (actual_acres > 0),
  photo_url text,
  notes text,
  confirmation_method text not null default 'pending' check (confirmation_method in ('pending', 'otp', 'signature', 'manager_override')),
  farmer_otp_hash text,
  farmer_otp_expires_at timestamptz,
  farmer_otp_attempts integer not null default 0 check (farmer_otp_attempts >= 0 and farmer_otp_attempts <= 5),
  farmer_signature_data_url text,
  confirmed_at timestamptz,
  dispute_flag boolean not null default false,
  dispute_reason text,
  manager_review_status text not null default 'not_needed' check (manager_review_status in ('not_needed', 'pending', 'approved', 'adjusted')),
  manager_adjusted_hours numeric(8,2),
  manager_adjusted_acres numeric(8,3),
  manager_reviewed_by uuid references auth.users(id) on delete set null,
  manager_review_notes text,
  synced_from_offline boolean not null default false,
  offline_client_id text unique,
  status text not null default 'in_progress' check (status in ('in_progress', 'awaiting_confirmation', 'disputed', 'completed')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index job_cards_operator_id_idx on public.job_cards (operator_id);
create index job_cards_status_idx on public.job_cards (status);

create table public.diesel_logs (
  id uuid primary key default gen_random_uuid(),
  machine_id uuid not null references public.machines(id) on delete cascade,
  job_card_id uuid references public.job_cards(id) on delete set null,
  operator_id uuid references public.staff_profiles(id) on delete set null,
  liters numeric(8,2) not null check (liters > 0),
  cost_paise bigint not null check (cost_paise >= 0),
  filled_at timestamptz not null default now(),
  notes text,
  is_demo boolean not null default false
);

create index diesel_logs_machine_id_idx on public.diesel_logs (machine_id);
create index diesel_logs_job_card_id_idx on public.diesel_logs (job_card_id);

create table public.breakdowns (
  id uuid primary key default gen_random_uuid(),
  machine_id uuid not null references public.machines(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete set null,
  reported_by uuid references public.staff_profiles(id) on delete set null,
  assigned_mechanic_id uuid references public.staff_profiles(id) on delete set null,
  description text not null,
  severity text not null default 'high' check (severity in ('low', 'medium', 'high', 'critical')),
  status text not null default 'open' check (status in ('open', 'acknowledged', 'in_repair', 'resolved')),
  reported_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution_notes text,
  is_demo boolean not null default false
);

create index breakdowns_machine_status_idx on public.breakdowns (machine_id, status);

-- ============================================================================
-- 7. BILLS (NO GST, INTEGER PAISE) & PAYMENTS
-- ============================================================================
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  bill_number text not null unique,
  booking_id uuid not null unique references public.bookings(id) on delete restrict,
  job_card_id uuid not null unique references public.job_cards(id) on delete restrict,
  farmer_id uuid not null references public.farmers(id) on delete restrict,
  village_id uuid not null references public.villages(id) on delete restrict,
  rate_paise bigint not null check (rate_paise > 0),
  rate_unit text not null check (rate_unit in ('per_hour', 'per_acre')),
  billable_quantity numeric(10,3) not null check (billable_quantity >= 0),
  gross_amount_paise bigint not null check (gross_amount_paise >= 0),
  stuck_deduction_paise bigint not null default 0 check (stuck_deduction_paise >= 0),
  discount_paise bigint not null default 0 check (discount_paise >= 0),
  gst_paise bigint not null default 0 check (gst_paise = 0),
  total_paise bigint not null check (total_paise >= 0),
  paid_paise bigint not null default 0 check (paid_paise >= 0),
  balance_paise bigint generated always as (greatest(0, total_paise - paid_paise)) stored,
  status text not null default 'unpaid' check (status in ('unpaid', 'partial', 'paid', 'disputed', 'void')),
  due_date date not null default (current_date + 15),
  line_items jsonb not null default '[]'::jsonb,
  issued_at timestamptz not null default now(),
  is_demo boolean not null default false
);

create index bills_farmer_id_idx on public.bills (farmer_id);
create index bills_village_status_idx on public.bills (village_id, status);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id) on delete restrict,
  farmer_id uuid not null references public.farmers(id) on delete restrict,
  amount_paise bigint not null check (amount_paise > 0),
  method text not null check (method in ('cash', 'upi', 'mandi_credit', 'bank_transfer')),
  reference_no text,
  received_by uuid references auth.users(id) on delete set null,
  paid_at timestamptz not null default now(),
  notes text,
  is_demo boolean not null default false
);

create index payments_bill_id_idx on public.payments (bill_id);
create index payments_farmer_id_idx on public.payments (farmer_id);

-- Automatically update bill paid_paise and status when a payment is recorded
create or replace function public.sync_bill_payment_totals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_paid bigint;
  v_total bigint;
begin
  select coalesce(sum(amount_paise), 0) into v_paid
  from public.payments
  where bill_id = new.bill_id;

  select total_paise into v_total
  from public.bills
  where id = new.bill_id;

  update public.bills
  set
    paid_paise = v_paid,
    status = case
      when v_paid >= v_total then 'paid'
      when v_paid > 0 then 'partial'
      else 'unpaid'
    end
  where id = new.bill_id
    and status not in ('void', 'disputed');

  return new;
end;
$$;

create trigger trg_payments_sync_bill
  after insert on public.payments
  for each row
  execute function public.sync_bill_payment_totals();

-- Automatically create a straw reaper follow-up request when a combine harvester booking completes
create or replace function public.create_straw_reaper_followup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_farmer record;
  v_field record;
begin
  if new.status = 'completed'
     and old.status is distinct from 'completed'
     and new.service_type = 'combine_harvester' then
    if not exists (
      select 1 from public.booking_requests
      where source = 'auto_reaper'
        and notes like '%' || new.id::text || '%'
    ) then
      select full_name, phone into v_farmer from public.farmers where id = new.farmer_id;
      select area_acres, original_area_value, original_area_unit into v_field from public.fields where id = new.field_id;

      insert into public.booking_requests (
        farmer_id, field_id, village_id, farmer_group_id,
        source, caller_name, caller_phone, service_type,
        requested_date, crop, crop_urgency,
        original_area_value, original_area_unit, computed_acres,
        notes, status, is_demo
      ) values (
        new.farmer_id, new.field_id, new.village_id, new.farmer_group_id,
        'auto_reaper', coalesce(v_farmer.full_name, 'Farmer'), coalesce(v_farmer.phone, ''),
        'straw_reaper', current_date + 2, 'wheat', 2,
        v_field.original_area_value, v_field.original_area_unit, v_field.area_acres,
        'Auto straw reaper follow-up for harvest booking ' || new.id::text || ' (stubble burning prevention)',
        'new', new.is_demo
      );
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_bookings_auto_reaper
  after update of status on public.bookings
  for each row
  execute function public.create_straw_reaper_followup();

-- ============================================================================
-- 8. SMALL TOOLS DESK (CHECKOUT, LATE FEES, DEPOSIT DEDUCTION, REFUND)
-- ============================================================================
create table public.tools (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_en text not null,
  name_hi text not null,
  category text not null check (category in ('battery_sprayer', 'water_pump', 'other')),
  daily_rate_paise bigint not null default 30000 check (daily_rate_paise > 0),
  deposit_paise bigint not null default 100000 check (deposit_paise >= 0),
  status text not null default 'available' check (status in ('available', 'checked_out', 'damaged', 'retired')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.tool_rentals (
  id uuid primary key default gen_random_uuid(),
  tool_id uuid not null references public.tools(id) on delete restrict,
  farmer_id uuid not null references public.farmers(id) on delete restrict,
  checked_out_by uuid references auth.users(id) on delete set null,
  checked_out_at timestamptz not null default now(),
  due_back_at timestamptz not null,
  returned_at timestamptz,
  checkout_condition text not null default 'good',
  return_condition text,
  daily_rate_paise bigint not null default 30000 check (daily_rate_paise > 0),
  deposit_paise bigint not null default 100000 check (deposit_paise >= 0),
  late_fee_paise_per_day bigint not null default 15000 check (late_fee_paise_per_day >= 0),
  rental_charge_paise bigint not null default 0 check (rental_charge_paise >= 0),
  late_charge_paise bigint not null default 0 check (late_charge_paise >= 0),
  damage_deduction_paise bigint not null default 0 check (damage_deduction_paise >= 0),
  refund_paise bigint not null default 0 check (refund_paise >= 0),
  balance_due_paise bigint not null default 0 check (balance_due_paise >= 0),
  status text not null default 'checked_out' check (status in ('checked_out', 'returned', 'overdue', 'lost')),
  notes text,
  is_demo boolean not null default false
);

create index tool_rentals_tool_status_idx on public.tool_rentals (tool_id, status);
create index tool_rentals_farmer_id_idx on public.tool_rentals (farmer_id);

-- ============================================================================
-- 9. WHATSAPP LOGS (SIMULATE | LIVE) & WEBHOOK IDEMPOTENCY
-- ============================================================================
create table public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  direction text not null check (direction in ('outbound', 'inbound')),
  mode text not null default 'simulate' check (mode in ('simulate', 'live')),
  farmer_id uuid references public.farmers(id) on delete set null,
  phone text not null,
  template_name text,
  language text not null default 'hi' check (language in ('hi', 'en')),
  body_text text not null,
  payload jsonb not null default '{}'::jsonb,
  provider_message_id text unique,
  status text not null default 'simulated' check (status in ('queued', 'simulated', 'sent', 'delivered', 'failed', 'received')),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create index whatsapp_messages_phone_idx on public.whatsapp_messages (phone, created_at desc);

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'whatsapp',
  external_event_id text not null unique,
  payload_hash text not null,
  processed_at timestamptz not null default now()
);

-- ============================================================================
-- 10. ENABLE ROW LEVEL SECURITY ON EVERY PUBLIC TABLE
-- ============================================================================
alter table public.districts enable row level security;
alter table public.villages enable row level security;
alter table public.village_travel_times enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.owner_settings enable row level security;
alter table public.machines enable row level security;
alter table public.spare_parts enable row level security;
alter table public.maintenance_logs enable row level security;
alter table public.farmers enable row level security;
alter table public.fields enable row level security;
alter table public.farmer_groups enable row level security;
alter table public.booking_requests enable row level security;
alter table public.bookings enable row level security;
alter table public.queue_override_audit enable row level security;
alter table public.job_cards enable row level security;
alter table public.diesel_logs enable row level security;
alter table public.breakdowns enable row level security;
alter table public.bills enable row level security;
alter table public.payments enable row level security;
alter table public.tools enable row level security;
alter table public.tool_rentals enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.webhook_events enable row level security;

-- Reference/geography tables: readable by all authenticated staff roles; writable by owner/manager
create policy districts_select on public.districts for select to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff', 'operator', 'mechanic'])));
create policy districts_write on public.districts for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager'])))
  with check ((select private.has_staff_role(array['owner', 'manager'])));

create policy villages_select on public.villages for select to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff', 'operator', 'mechanic'])));
create policy villages_write on public.villages for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager'])))
  with check ((select private.has_staff_role(array['owner', 'manager'])));

create policy travel_times_select on public.village_travel_times for select to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff', 'operator', 'mechanic'])));
create policy travel_times_write on public.village_travel_times for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager'])))
  with check ((select private.has_staff_role(array['owner', 'manager'])));

-- Staff profiles: owner/manager/staff read all; operator/mechanic read own profile; owner manages
create policy staff_profiles_select on public.staff_profiles for select to authenticated
  using (
    (select private.has_staff_role(array['owner', 'manager', 'staff']))
    or user_id = (select auth.uid())
  );
create policy staff_profiles_write on public.staff_profiles for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager'])))
  with check ((select private.has_staff_role(array['owner', 'manager'])));

-- Owner settings: all authenticated staff can read rates; ONLY owner can modify
create policy owner_settings_select on public.owner_settings for select to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff', 'operator', 'mechanic'])));
create policy owner_settings_update on public.owner_settings for update to authenticated
  using ((select private.has_staff_role(array['owner'])))
  with check ((select private.has_staff_role(array['owner'])));

-- Machines: all staff read; owner/manager manage; mechanic can update status/last_service_hours
create policy machines_select on public.machines for select to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff', 'operator', 'mechanic'])));
create policy machines_write_mgr on public.machines for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager'])))
  with check ((select private.has_staff_role(array['owner', 'manager'])));
create policy machines_update_mech on public.machines for update to authenticated
  using ((select private.has_staff_role(array['mechanic'])))
  with check ((select private.has_staff_role(array['mechanic'])));

-- Spare parts & maintenance logs: mechanic, manager, owner
create policy spare_parts_select on public.spare_parts for select to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff', 'mechanic'])));
create policy spare_parts_write on public.spare_parts for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'mechanic'])))
  with check ((select private.has_staff_role(array['owner', 'manager', 'mechanic'])));

create policy maintenance_logs_select on public.maintenance_logs for select to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'mechanic'])));
create policy maintenance_logs_write on public.maintenance_logs for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'mechanic'])))
  with check ((select private.has_staff_role(array['owner', 'manager', 'mechanic'])));

-- Farmers, fields & farmer groups: owner/manager/staff manage; operators read for assigned jobs
create policy farmers_select on public.farmers for select to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff', 'operator'])));
create policy farmers_write on public.farmers for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff'])))
  with check ((select private.has_staff_role(array['owner', 'manager', 'staff'])));

create policy fields_select on public.fields for select to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff', 'operator'])));
create policy fields_write on public.fields for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff'])))
  with check ((select private.has_staff_role(array['owner', 'manager', 'staff'])));

create policy farmer_groups_select on public.farmer_groups for select to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff'])));
create policy farmer_groups_write on public.farmer_groups for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff'])))
  with check ((select private.has_staff_role(array['owner', 'manager', 'staff'])));

-- Booking requests & queue override audit: owner/manager/staff
create policy booking_requests_all on public.booking_requests for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff'])))
  with check ((select private.has_staff_role(array['owner', 'manager', 'staff'])));

create policy queue_audit_select on public.queue_override_audit for select to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff'])));
create policy queue_audit_insert on public.queue_override_audit for insert to authenticated
  with check ((select private.has_staff_role(array['owner', 'manager'])));

-- Bookings: owner/manager/staff full; operator sees only assigned bookings
create policy bookings_select on public.bookings for select to authenticated
  using (
    (select private.has_staff_role(array['owner', 'manager', 'staff', 'mechanic']))
    or operator_id = (select private.current_staff_id())
  );
create policy bookings_write on public.bookings for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff'])))
  with check ((select private.has_staff_role(array['owner', 'manager', 'staff'])));

-- Job cards: owner/manager/staff full; operator reads/creates/updates own job cards
create policy job_cards_select on public.job_cards for select to authenticated
  using (
    (select private.has_staff_role(array['owner', 'manager', 'staff']))
    or operator_id = (select private.current_staff_id())
  );
create policy job_cards_insert on public.job_cards for insert to authenticated
  with check (
    (select private.has_staff_role(array['owner', 'manager', 'staff']))
    or operator_id = (select private.current_staff_id())
  );
create policy job_cards_update on public.job_cards for update to authenticated
  using (
    (select private.has_staff_role(array['owner', 'manager', 'staff']))
    or operator_id = (select private.current_staff_id())
  )
  with check (
    (select private.has_staff_role(array['owner', 'manager', 'staff']))
    or operator_id = (select private.current_staff_id())
  );

-- Diesel logs: owner/manager/staff full; operator reads/inserts own
create policy diesel_logs_select on public.diesel_logs for select to authenticated
  using (
    (select private.has_staff_role(array['owner', 'manager', 'staff']))
    or operator_id = (select private.current_staff_id())
  );
create policy diesel_logs_insert on public.diesel_logs for insert to authenticated
  with check (
    (select private.has_staff_role(array['owner', 'manager', 'staff']))
    or operator_id = (select private.current_staff_id())
  );

-- Breakdowns: all staff read; operator/mechanic/manager/owner can report & update
create policy breakdowns_select on public.breakdowns for select to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff', 'operator', 'mechanic'])));
create policy breakdowns_insert on public.breakdowns for insert to authenticated
  with check ((select private.has_staff_role(array['owner', 'manager', 'staff', 'operator', 'mechanic'])));
create policy breakdowns_update on public.breakdowns for update to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'mechanic'])))
  with check ((select private.has_staff_role(array['owner', 'manager', 'mechanic'])));

-- Bills & payments: owner/manager/staff only (operators/mechanics do not alter billing ledger)
create policy bills_all on public.bills for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff'])))
  with check ((select private.has_staff_role(array['owner', 'manager', 'staff'])));

create policy payments_all on public.payments for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff'])))
  with check ((select private.has_staff_role(array['owner', 'manager', 'staff'])));

-- Small tools & tool rentals: owner/manager/staff
create policy tools_all on public.tools for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff'])))
  with check ((select private.has_staff_role(array['owner', 'manager', 'staff'])));

create policy tool_rentals_all on public.tool_rentals for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff'])))
  with check ((select private.has_staff_role(array['owner', 'manager', 'staff'])));

-- WhatsApp messages: owner/manager/staff
create policy whatsapp_messages_all on public.whatsapp_messages for all to authenticated
  using ((select private.has_staff_role(array['owner', 'manager', 'staff'])))
  with check ((select private.has_staff_role(array['owner', 'manager', 'staff'])));

-- Webhook events: owner read-only; writes via service_role in Edge Functions
create policy webhook_events_owner_read on public.webhook_events for select to authenticated
  using ((select private.has_staff_role(array['owner'])));

-- ============================================================================
-- 11. STORAGE BUCKET FOR JOB PHOTOS
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('job-photos', 'job-photos', false)
on conflict (id) do nothing;

create policy job_photos_select on storage.objects for select to authenticated
  using (
    bucket_id = 'job-photos'
    and (select private.has_staff_role(array['owner', 'manager', 'staff', 'operator']))
  );

create policy job_photos_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'job-photos'
    and (select private.has_staff_role(array['owner', 'manager', 'staff', 'operator']))
  );

create policy job_photos_update on storage.objects for update to authenticated
  using (
    bucket_id = 'job-photos'
    and (select private.has_staff_role(array['owner', 'manager', 'staff', 'operator']))
  );
