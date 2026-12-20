-- Run this in Supabase SQL Editor (project pjrxsqajfsgthajcatom) -> New query -> Run
-- 1) Lets the admin change the minimum amount from /admin (test with Rs 1, then set it back).

-- Allow amounts from Rs 1 (was hardcoded >= 10 in the messages check constraint)
alter table public.messages drop constraint if exists messages_amount_check;
alter table public.messages add constraint messages_amount_check check (amount >= 1);

-- Single-row settings table (id = 1)
create table if not exists public.app_settings (
  id int primary key check (id = 1),
  min_amount int not null default 10 check (min_amount between 1 and 50000),
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id, min_amount) values (1, 10)
  on conflict (id) do nothing;

alter table public.app_settings enable row level security;

-- Anyone (pay page) can READ the minimum amount. Nobody anonymous can write.
drop policy if exists "public reads settings" on public.app_settings;
create policy "public reads settings" on public.app_settings
  for select to anon using (true);

drop policy if exists "admin reads settings" on public.app_settings;
create policy "admin reads settings" on public.app_settings
  for select to authenticated
  using ((auth.jwt() ->> 'email') = 'soni.110051@gmail.com');

-- Only the admin email can UPDATE. A random signed-up user cannot change the price.
drop policy if exists "admin updates settings" on public.app_settings;
create policy "admin updates settings" on public.app_settings
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'soni.110051@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'soni.110051@gmail.com');

grant select on public.app_settings to anon;
grant select, update on public.app_settings to authenticated;
grant select, update on public.app_settings to service_role;
