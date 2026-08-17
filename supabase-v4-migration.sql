-- MINHAS FINANÇAS V4 - MIGRAÇÃO DA V3 PARA INVESTIMENTOS
-- Execute UMA VEZ no SQL Editor do Supabase.

-- Permite o novo tipo de lançamento: investment
alter table public.transactions
  drop constraint if exists transactions_type_check;

alter table public.transactions
  add constraint transactions_type_check
  check (type in ('income', 'expense', 'investment'));

-- Guarda as atualizações manuais de valor bruto da carteira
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

create index if not exists investment_snapshots_user_id_idx
  on public.investment_snapshots (user_id);

create index if not exists investment_snapshots_user_date_idx
  on public.investment_snapshots (user_id, date desc);

alter table public.investment_snapshots enable row level security;

revoke all on table public.investment_snapshots from anon;
grant select, insert, update, delete on table public.investment_snapshots to authenticated;

drop policy if exists "Users can read own investment snapshots" on public.investment_snapshots;
create policy "Users can read own investment snapshots"
on public.investment_snapshots for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert own investment snapshots" on public.investment_snapshots;
create policy "Users can insert own investment snapshots"
on public.investment_snapshots for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update own investment snapshots" on public.investment_snapshots;
create policy "Users can update own investment snapshots"
on public.investment_snapshots for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete own investment snapshots" on public.investment_snapshots;
create policy "Users can delete own investment snapshots"
on public.investment_snapshots for delete to authenticated
using ((select auth.uid()) = user_id);
