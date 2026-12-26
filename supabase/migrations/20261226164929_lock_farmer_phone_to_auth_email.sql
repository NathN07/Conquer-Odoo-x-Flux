-- Lock farmer-side writes on public.farmers so phone must match auth email farmer_<phone>@farmer.dharti.internal

drop policy if exists farmers_self_update on public.farmers;
create policy farmers_self_update on public.farmers
for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and phone = substring(coalesce((select auth.jwt() ->> 'email'), '') from '^farmer_([0-9]+)@farmer\.dharti\.internal$')
);

drop policy if exists farmers_self_insert on public.farmers;
create policy farmers_self_insert on public.farmers
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and phone = substring(coalesce((select auth.jwt() ->> 'email'), '') from '^farmer_([0-9]+)@farmer\.dharti\.internal$')
);
