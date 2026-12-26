-- PostgREST ON CONFLICT (offline_client_id) requires a non-partial UNIQUE constraint.
drop index if exists public.diesel_logs_offline_client_id_uidx;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'diesel_logs_offline_client_id_key'
      and conrelid = 'public.diesel_logs'::regclass
  ) then
    alter table public.diesel_logs
      add constraint diesel_logs_offline_client_id_key unique (offline_client_id);
  end if;
end $$;
