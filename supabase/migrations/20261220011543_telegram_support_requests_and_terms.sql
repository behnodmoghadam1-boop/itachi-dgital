alter table public.telegram_cart_sessions
  add column if not exists terms_accepted_at timestamptz;

create table if not exists public.telegram_support_requests (
  id uuid primary key default gen_random_uuid(),
  telegram_user_id bigint not null check (telegram_user_id > 0),
  username text,
  customer_name text,
  request_type text not null default 'support' check (request_type in ('support','payment','refund')),
  message text not null check (length(trim(message)) between 3 and 4000),
  status text not null default 'pending' check (status in ('pending','in_progress','resolved','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.telegram_support_requests enable row level security;
revoke all on table public.telegram_support_requests from anon, authenticated;
grant all on table public.telegram_support_requests to service_role;

create index if not exists telegram_support_requests_status_created_idx
  on public.telegram_support_requests (status, created_at desc);