drop policy if exists villages_anon_select on public.villages; create policy villages_anon_select on public.villages for select to anon using (true);
