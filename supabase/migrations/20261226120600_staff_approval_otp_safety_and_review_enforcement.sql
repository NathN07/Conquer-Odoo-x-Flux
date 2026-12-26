-- Phase: Staff approval workflow, OTP safety for non-demo farmers, and DB-enforced manager review

-- 1. Staff approval columns on staff_profiles
alter table public.staff_profiles
  add column if not exists email text,
  add column if not exists requested_role text check (requested_role in ('manager', 'operator', 'mechanic')),
  add column if not exists approval_status text not null default 'approved' check (approval_status in ('pending', 'approved', 'rejected'));

create index if not exists staff_profiles_approval_status_idx on public.staff_profiles (approval_status);

-- Ensure current_staff_id() and has_staff_role() require approval_status = 'approved'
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
    and approval_status = 'approved'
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
      and approval_status = 'approved'
      and role = any(allowed_roles)
  );
$$;

-- Allow any authenticated user to read their own staff_profiles row (even when pending/rejected)
drop policy if exists staff_profiles_select on public.staff_profiles;
create policy staff_profiles_select on public.staff_profiles for select to authenticated
using (
  user_id = (select auth.uid())
  or private.has_staff_role(array['owner', 'manager', 'staff', 'operator', 'mechanic'])
);

-- RPC: Authenticated user requests staff access (role can only be manager, operator, or mechanic; never owner)
create or replace function public.request_staff_access(
  p_full_name text,
  p_phone text,
  p_email text,
  p_requested_role text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_existing public.staff_profiles%rowtype;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
  v_role text := lower(trim(coalesce(p_requested_role, '')));
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if v_role not in ('manager', 'operator', 'mechanic') then
    raise exception 'Requested role must be manager, operator, or mechanic';
  end if;

  if length(trim(coalesce(p_full_name, ''))) < 2 then
    raise exception 'Full name is required';
  end if;

  if length(v_phone) < 10 then
    raise exception 'Valid phone number is required';
  end if;

  select * into v_existing from public.staff_profiles where user_id = v_uid limit 1;
  if v_existing.id is not null then
    return jsonb_build_object(
      'id', v_existing.id,
      'approval_status', v_existing.approval_status,
      'role', v_existing.role
    );
  end if;

  insert into public.staff_profiles (
    user_id, full_name, phone, email, role, requested_role, approval_status, is_active, is_demo
  )
  values (
    v_uid,
    trim(p_full_name),
    v_phone,
    nullif(trim(coalesce(p_email, '')), ''),
    v_role,
    v_role,
    'pending',
    false,
    false
  )
  returning id into v_id;

  return jsonb_build_object(
    'id', v_id,
    'approval_status', 'pending',
    'role', v_role
  );
end;
$$;

revoke all on function public.request_staff_access(text, text, text, text) from public, anon;
grant execute on function public.request_staff_access(text, text, text, text) to authenticated;

-- RPCs: Owner-only staff management
create or replace function public.approve_staff_request(
  p_staff_id uuid,
  p_assigned_role text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := lower(trim(coalesce(p_assigned_role, '')));
begin
  if not private.has_staff_role(array['owner']) then
    raise exception 'Only owner can approve staff requests';
  end if;

  if v_role not in ('manager', 'staff', 'operator', 'mechanic') then
    raise exception 'Assigned role must be manager, staff, operator, or mechanic';
  end if;

  update public.staff_profiles
  set
    role = v_role,
    approval_status = 'approved',
    is_active = true
  where id = p_staff_id;

  if not found then
    raise exception 'Staff profile not found';
  end if;

  return jsonb_build_object('ok', true, 'id', p_staff_id, 'role', v_role, 'approval_status', 'approved');
end;
$$;

revoke all on function public.approve_staff_request(uuid, text) from public, anon;
grant execute on function public.approve_staff_request(uuid, text) to authenticated;

create or replace function public.reject_staff_request(p_staff_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.has_staff_role(array['owner']) then
    raise exception 'Only owner can reject staff requests';
  end if;

  update public.staff_profiles
  set
    approval_status = 'rejected',
    is_active = false
  where id = p_staff_id;

  if not found then
    raise exception 'Staff profile not found';
  end if;

  return jsonb_build_object('ok', true, 'id', p_staff_id, 'approval_status', 'rejected');
end;
$$;

revoke all on function public.reject_staff_request(uuid) from public, anon;
grant execute on function public.reject_staff_request(uuid) to authenticated;

create or replace function public.set_staff_active(p_staff_id uuid, p_is_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_staff_id();
begin
  if not private.has_staff_role(array['owner']) then
    raise exception 'Only owner can activate or deactivate staff';
  end if;

  if p_staff_id = v_me and p_is_active = false then
    raise exception 'Owner cannot deactivate their own account';
  end if;

  update public.staff_profiles
  set is_active = p_is_active
  where id = p_staff_id;

  if not found then
    raise exception 'Staff profile not found';
  end if;

  return jsonb_build_object('ok', true, 'id', p_staff_id, 'is_active', p_is_active);
end;
$$;

revoke all on function public.set_staff_active(uuid, boolean) from public, anon;
grant execute on function public.set_staff_active(uuid, boolean) to authenticated;

-- 2. OTP safety: never return demo_otp for a phone belonging to a non-demo farmer account
create or replace function public.request_farmer_otp(p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
  v_code text;
  v_hash text;
  v_recent_count int;
  v_farmer_is_demo boolean;
  v_return_demo_otp text;
begin
  if length(v_phone) < 10 then
    raise exception 'Valid 10-digit phone number required';
  end if;

  select count(*) into v_recent_count
  from public.farmer_otp_tokens
  where phone = v_phone
    and created_at > now() - interval '10 minutes';

  if v_recent_count >= 5 then
    raise exception 'Too many OTP requests. Please wait a few minutes.';
  end if;

  v_code := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
  v_hash := encode(extensions.digest(v_code || ':' || v_phone, 'sha256'), 'hex');

  insert into public.farmer_otp_tokens (phone, otp_hash, expires_at)
  values (v_phone, v_hash, now() + interval '10 minutes');

  select is_demo into v_farmer_is_demo
  from public.farmers
  where phone = v_phone
  limit 1;

  -- Only return demo_otp when the phone does NOT belong to a non-demo farmer account
  if v_farmer_is_demo is not null and v_farmer_is_demo = false then
    v_return_demo_otp := null;
  else
    v_return_demo_otp := v_code;
  end if;

  return jsonb_build_object(
    'ok', true,
    'phone', v_phone,
    'expires_in_seconds', 600,
    'demo_otp', v_return_demo_otp
  );
end;
$$;

-- 3. Enforce manager review in the database for disputed or stuck-time job cards
create or replace function private.enforce_job_card_manager_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_needs_review boolean;
  v_is_manager boolean;
begin
  v_needs_review := (coalesce(NEW.dispute_flag, false) = true or coalesce(NEW.stuck_minutes, 0) > 0);
  v_is_manager := private.has_staff_role(array['owner', 'manager', 'staff']);

  if TG_OP = 'INSERT' then
    if v_needs_review and not v_is_manager then
      NEW.manager_review_status := 'pending';
    end if;
    return NEW;
  end if;

  if TG_OP = 'UPDATE' then
    if v_needs_review then
      if NEW.manager_review_status is distinct from OLD.manager_review_status then
        if NEW.manager_review_status in ('approved', 'adjusted', 'not_needed') and not v_is_manager then
          raise exception 'Manager or owner review required for disputed or stuck-time job cards';
        end if;
      elsif (coalesce(NEW.dispute_flag, false) is distinct from coalesce(OLD.dispute_flag, false)
             or coalesce(NEW.stuck_minutes, 0) is distinct from coalesce(OLD.stuck_minutes, 0))
            and not v_is_manager then
        NEW.manager_review_status := 'pending';
      end if;
    end if;
    return NEW;
  end if;

  return NEW;
end;
$$;

drop trigger if exists trg_enforce_job_card_manager_review on public.job_cards;
create trigger trg_enforce_job_card_manager_review
  before insert or update on public.job_cards
  for each row
  execute function private.enforce_job_card_manager_review();
