-- Run this in Supabase: SQL Editor -> New query -> Run
-- 1) Replace YOUR_ADMIN_EMAIL below with the email you will use to log in to /admin

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  text text not null check (char_length(text) between 1 and 200),
  amount integer not null check (amount >= 1),          -- in rupees; exact minimum comes from app_settings
  status text not null default 'pending' check (status in ('pending','paid','hidden')),
  razorpay_order_id text unique,
  created_at timestamptz not null default now()
);

alter table public.messages enable row level security;

-- Public (overlay) can only read paid messages
create policy "public reads paid" on public.messages
  for select to anon using (status = 'paid');

-- Admin (logged in with your email) can read everything and change status
create policy "admin reads all" on public.messages
  for select to authenticated using ((auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL');
create policy "admin updates" on public.messages
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL')
  with check ((auth.jwt() ->> 'email') = 'YOUR_ADMIN_EMAIL');

grant select on public.messages to anon;
grant select, update on public.messages to authenticated;
-- Edge Functions use the service role key (bypasses RLS but still needs table grants)
grant select, insert, update on public.messages to service_role;

-- Realtime for the overlay
alter publication supabase_realtime add table public.messages;
