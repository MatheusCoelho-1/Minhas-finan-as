-- MINHAS FINANÇAS V4 - INSTALAÇÃO COMPLETA (projeto Supabase novo)
create table if not exists public.transactions (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  description text not null,
  amount numeric(14,2) not null check (amount > 0),
  type text not null check (type in ('income', 'expense', 'investment')),
  category text not null,
  date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  is_deleted boolean not null default false
);
create index if not exists transactions_user_id_idx on public.transactions (user_id);
create index if not exists transactions_user_date_idx on public.transactions (user_id, date desc);
alter table public.transactions enable row level security;
revoke all on table public.transactions from anon;
grant select, insert, update, delete on table public.transactions to authenticated;
drop policy if exists "Users can read own transactions" on public.transactions;
create policy "Users can read own transactions" on public.transactions for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert own transactions" on public.transactions;
create policy "Users can insert own transactions" on public.transactions for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update own transactions" on public.transactions;
create policy "Users can update own transactions" on public.transactions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete own transactions" on public.transactions;
create policy "Users can delete own transactions" on public.transactions for delete to authenticated using ((select auth.uid()) = user_id);

create table if not exists public.investment_snapshots (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  gross_total numeric(16,2) not null check (gross_total >= 0),
  category_values jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  is_deleted boolean not null default false
);
create index if not exists investment_snapshots_user_id_idx on public.investment_snapshots (user_id);
create index if not exists investment_snapshots_user_date_idx on public.investment_snapshots (user_id, date desc);
alter table public.investment_snapshots enable row level security;
revoke all on table public.investment_snapshots from anon;
grant select, insert, update, delete on table public.investment_snapshots to authenticated;
drop policy if exists "Users can read own investment snapshots" on public.investment_snapshots;
create policy "Users can read own investment snapshots" on public.investment_snapshots for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can insert own investment snapshots" on public.investment_snapshots;
create policy "Users can insert own investment snapshots" on public.investment_snapshots for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can update own investment snapshots" on public.investment_snapshots;
create policy "Users can update own investment snapshots" on public.investment_snapshots for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete own investment snapshots" on public.investment_snapshots;
create policy "Users can delete own investment snapshots" on public.investment_snapshots for delete to authenticated using ((select auth.uid()) = user_id);
