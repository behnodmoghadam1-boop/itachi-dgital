alter table public.telegram_cart_sessions
  add column if not exists locale text not null default 'fa'
  check (locale in ('fa','en','ar'));
