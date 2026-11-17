create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  price_cents bigint not null check (price_cents between 0 and 9007199254740991),
  billing_cycle text not null check (billing_cycle in ('monthly', 'quarterly', 'yearly')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscriptions_user_id_id_unique unique (user_id, id)
);

create index if not exists subscriptions_user_id_idx on public.subscriptions (user_id);

create or replace function public.set_subscription_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists subscriptions_set_updated_at on public.subscriptions;
create trigger subscriptions_set_updated_at
before update on public.subscriptions
for each row execute function public.set_subscription_updated_at();

alter table public.subscriptions enable row level security;

create policy "Users can read their own subscriptions"
  on public.subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own subscriptions"
  on public.subscriptions for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own subscriptions"
  on public.subscriptions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own subscriptions"
  on public.subscriptions for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.subscriptions from anon;
grant select, insert, update, delete on public.subscriptions to authenticated;
