create table if not exists public.telegram_cart_sessions (
  telegram_user_id bigint primary key check (telegram_user_id > 0),
  chat_id bigint not null,
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  pending_action jsonb not null default '{}'::jsonb check (jsonb_typeof(pending_action) = 'object'),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

alter table public.telegram_cart_sessions enable row level security;
revoke all on table public.telegram_cart_sessions from anon, authenticated;
grant all on table public.telegram_cart_sessions to service_role;

create index if not exists telegram_cart_sessions_expires_at_idx
  on public.telegram_cart_sessions (expires_at);