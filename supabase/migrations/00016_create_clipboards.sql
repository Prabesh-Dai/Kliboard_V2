create table public.clipboards (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  content    text not null,
  updated_by uuid,
  updated_at timestamptz not null default now()
);

create table public.clipboard_devices (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  endpoint   text unique not null,
  p256dh     text not null,
  auth       text not null,
  updated_at timestamptz not null default now()
);

create index idx_clipboard_devices_user_id on public.clipboard_devices (user_id);

alter table public.clipboards enable row level security;
alter table public.clipboard_devices enable row level security;

revoke all on public.clipboards, public.clipboard_devices from anon, authenticated;

grant select, insert, update, delete on public.clipboards to service_role;
grant select, insert, update, delete on public.clipboard_devices to service_role;
