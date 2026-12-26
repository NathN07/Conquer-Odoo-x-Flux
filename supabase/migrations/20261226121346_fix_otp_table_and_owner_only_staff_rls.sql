-- Fix OTP table name (public.farmer_otps) and lock staff_profiles writes to owner only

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
  from public.farmer_otps
  where phone = v_phone
    and created_at > now() - interval '10 minutes';

  if v_recent_count >= 5 then
    raise exception 'Too many OTP requests. Please wait a few minutes.';
  end if;

  v_code := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
  v_hash := encode(extensions.digest(v_code || ':' || v_phone, 'sha256'), 'hex');

  insert into public.farmer_otps (phone, otp_hash, expires_at)
  values (v_phone, v_hash, now() + interval '10 minutes');

  select is_demo into v_farmer_is_demo
  from public.farmers
  where phone = v_phone
  limit 1;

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

-- Security fix: Only owner may insert/update/delete staff_profiles directly
drop policy if exists staff_profiles_write on public.staff_profiles;
create policy staff_profiles_write on public.staff_profiles
for all to authenticated
using (private.has_staff_role(array['owner']))
with check (private.has_staff_role(array['owner']));
