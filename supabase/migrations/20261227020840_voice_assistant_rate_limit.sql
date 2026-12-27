-- Rate-limit log for farmer voice-booking assistant calls.
-- Only service_role inserts rows (via the voice-assistant Edge Function);
-- farmers may read their own rows for transparency.

create table if not exists public.voice_assistant_requests (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists voice_assistant_requests_farmer_created_idx
  on public.voice_assistant_requests (farmer_id, created_at desc);

alter table public.voice_assistant_requests enable row level security;

drop policy if exists voice_assistant_requests_farmer_select on public.voice_assistant_requests;
create policy voice_assistant_requests_farmer_select
  on public.voice_assistant_requests
  for select
  to authenticated
  using (farmer_id = private.current_farmer_id());

grant select on public.voice_assistant_requests to authenticated;
grant select, insert, delete on public.voice_assistant_requests to service_role;
