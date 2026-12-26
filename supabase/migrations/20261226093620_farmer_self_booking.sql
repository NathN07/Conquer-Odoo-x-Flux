-- Farmer Self-Booking: 'farmer_app' source, server-side hashed OTP with rate limits,
-- Auth user linking, and strict farmer-only RLS isolation.

-- 1. Allow 'farmer_app' as a booking_requests source
alter table public.booking_requests
  drop constraint if exists booking_requests_source_check;

alter table public.booking_requests
  add constraint booking_requests_source_check
  check (source in ('call', 'missed_call', 'whatsapp_text', 'whatsapp_voice', 'walk_in', 'auto_reaper', 'farmer_app'));

-- 2. Link farmers to Supabase Auth users
alter table public.farmers
  add column if not exists user_id uuid unique references auth.users(id) on delete set null;

create index if not exists farmers_user_id_idx on public.farmers (user_id);

create or replace function private.current_farmer_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id
  from public.farmers
  where user_id = (select auth.uid())
  limit 1;
$$;

revoke all on function private.current_farmer_id() from public, anon;
grant execute on function private.current_farmer_id() to authenticated;

-- 3. Server-side hashed OTP table (RLS enabled, no direct client access)
create table if not exists public.farmer_otps (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  otp_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts >= 0 and attempts <= 5),
  resend_count integer not null default 1 check (resend_count >= 1),
  window_started_at timestamptz not null default now(),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists farmer_otps_phone_idx on public.farmer_otps (phone, created_at desc);
alter table public.farmer_otps enable row level security;

-- 4. Request Farmer OTP (max 3 resends per 15 minutes, 10-min expiry, SHA-256 hashed)
create or replace function public.request_farmer_otp(p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text;
  v_existing record;
  v_resend_count integer := 1;
  v_window_start timestamptz := now();
  v_code text;
  v_hash text;
begin
  v_phone := regexp_replace(trim(coalesce(p_phone, '')), '^\+91', '');
  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a valid 10-digit Indian mobile number';
  end if;

  select * into v_existing
  from public.farmer_otps
  where phone = v_phone
  order by created_at desc
  limit 1;

  if found and v_existing.window_started_at > now() - interval '15 minutes' then
    if v_existing.resend_count >= 3 then
      raise exception 'Too many OTP requests. Please wait 15 minutes before retrying.';
    end if;
    v_resend_count := v_existing.resend_count + 1;
    v_window_start := v_existing.window_started_at;
  end if;

  v_code := lpad((floor(random() * 9000) + 1000)::int::text, 4, '0');
  v_hash := encode(extensions.digest(v_code || ':' || v_phone, 'sha256'), 'hex');

  insert into public.farmer_otps (
    phone, otp_hash, expires_at, attempts, resend_count, window_started_at
  ) values (
    v_phone, v_hash, now() + interval '10 minutes', 0, v_resend_count, v_window_start
  );

  insert into public.whatsapp_messages (
    direction, mode, phone, template_name, language, body_text, payload, status, is_demo
  ) values (
    'outbound',
    'simulate',
    v_phone,
    'farmer_login_otp',
    'hi',
    format('धरती कृषि रेंटल्स: आपका लॉगिन OTP %s है (10 मिनट वैध)। इसे किसी के साथ साझा न करें।', v_code),
    jsonb_build_object('phone', v_phone),
    'simulated',
    true
  );

  -- Demo mode returns demo_otp so it can be shown clearly labelled on screen
  return jsonb_build_object(
    'sent', true,
    'demo_otp', v_code,
    'expires_in_minutes', 10,
    'demo_only', true
  );
end;
$$;

-- 5. Verify Farmer OTP & mint a real Supabase Auth session (authenticated role)
create or replace function public.verify_farmer_otp(p_phone text, p_otp text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text;
  v_otp_rec record;
  v_candidate_hash text;
  v_email text;
  v_temp_pass text;
  v_uid uuid;
begin
  v_phone := regexp_replace(trim(coalesce(p_phone, '')), '^\+91', '');
  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'Enter a valid 10-digit Indian mobile number';
  end if;

  select * into v_otp_rec
  from public.farmer_otps
  where phone = v_phone
    and verified_at is null
  order by created_at desc
  limit 1
  for update;

  if not found or v_otp_rec.expires_at < now() then
    raise exception 'OTP expired or not requested. Please request a new OTP.';
  end if;

  if v_otp_rec.attempts >= 5 then
    raise exception 'Maximum OTP attempts reached. Please request a new OTP.';
  end if;

  v_candidate_hash := encode(extensions.digest(trim(coalesce(p_otp, '')) || ':' || v_phone, 'sha256'), 'hex');
  if v_candidate_hash <> v_otp_rec.otp_hash then
    update public.farmer_otps
    set attempts = attempts + 1
    where id = v_otp_rec.id;
    raise exception 'Invalid OTP. % attempt(s) remaining.', greatest(0, 4 - v_otp_rec.attempts);
  end if;

  update public.farmer_otps
  set verified_at = now()
  where id = v_otp_rec.id;

  v_email := 'farmer_' || v_phone || '@farmer.dharti.internal';
  v_temp_pass := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');

  select id into v_uid from auth.users where email = v_email limit 1;

  if v_uid is null then
    v_uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      is_super_admin, created_at, updated_at, is_sso_user, is_anonymous,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000',
      v_uid,
      'authenticated',
      'authenticated',
      v_email,
      extensions.crypt(v_temp_pass, extensions.gen_salt('bf')),
      now(),
      jsonb_build_object('provider', 'email', 'providers', array['email'], 'is_farmer', true),
      '{}'::jsonb,
      false, now(), now(), false, false, '', '', '', ''
    );

    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) values (
      v_uid,
      v_uid,
      jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
      'email',
      v_uid::text,
      now(), now(), now()
    );
  else
    update auth.users
    set encrypted_password = extensions.crypt(v_temp_pass, extensions.gen_salt('bf')),
        updated_at = now()
    where id = v_uid;
  end if;

  -- Link existing farmer record (e.g. seeded or staff-registered) to this auth user
  update public.farmers
  set user_id = v_uid
  where phone = v_phone
    and (user_id is null or user_id = v_uid);

  return jsonb_build_object(
    'verified', true,
    'email', v_email,
    'temp_password', v_temp_pass
  );
end;
$$;

revoke all on function public.request_farmer_otp(text) from public;
revoke all on function public.verify_farmer_otp(text, text) from public;
grant execute on function public.request_farmer_otp(text) to anon, authenticated;
grant execute on function public.verify_farmer_otp(text, text) to anon, authenticated;

-- 6. Strict Farmer RLS policies (farmer sees & creates ONLY own data; zero access to staff data)
create policy districts_farmer_select on public.districts
  for select to authenticated
  using (true);

create policy villages_farmer_select on public.villages
  for select to authenticated
  using (true);

create policy farmers_farmer_select on public.farmers
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy farmers_farmer_insert on public.farmers
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy farmers_farmer_update on public.farmers
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy fields_farmer_select on public.fields
  for select to authenticated
  using (farmer_id = (select private.current_farmer_id()));

create policy fields_farmer_insert on public.fields
  for insert to authenticated
  with check (farmer_id = (select private.current_farmer_id()));

create policy booking_requests_farmer_select on public.booking_requests
  for select to authenticated
  using (farmer_id = (select private.current_farmer_id()));

create policy booking_requests_farmer_insert on public.booking_requests
  for insert to authenticated
  with check (
    farmer_id = (select private.current_farmer_id())
    and source = 'farmer_app'
  );
