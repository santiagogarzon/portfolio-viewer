-- =====================================================================
-- Portfolio Viewer — Supabase schema
-- Run this in the SQL Editor of your Supabase project (once).
-- =====================================================================

-- Extensions
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------

-- Profiles (1:1 with auth.users). Role drives authorization.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  role text not null check (role in ('admin', 'client')),
  broker_id uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.brokers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  country text,
  default_currency text not null default 'USD'
    check (default_currency in ('USD', 'EUR', 'ARS')),
  created_at timestamptz not null default now()
);

-- broker FK now that brokers exists
alter table public.profiles
  drop constraint if exists profiles_broker_fk,
  add constraint profiles_broker_fk
    foreign key (broker_id) references public.brokers(id) on delete set null;

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  -- Legacy: clients may have a "default" broker, but each statement owns its own broker_id.
  broker_id uuid references public.brokers(id) on delete set null,
  account_number text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.statements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  broker_id uuid references public.brokers(id) on delete set null,
  period_start date,
  period_end date,
  year int,
  month int,
  -- Native currency of all monetary columns in this row.
  currency text not null default 'USD' check (currency in ('USD', 'EUR', 'ARS')),
  -- 1 unit of `currency` = fx_to_usd USD at period_end.
  fx_to_usd numeric,
  beginning_value numeric,
  ending_value numeric,
  deposits numeric,
  withdrawals numeric,
  dividends numeric,
  market_appreciation numeric,
  expenses numeric,
  realized_gain_loss numeric,
  unrealized_gain_loss numeric,
  pdf_path text,          -- Storage path inside 'statements' bucket
  raw_json jsonb,         -- raw extraction, admin-only via RLS
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now()
);

create index if not exists statements_client_idx on public.statements (client_id, period_end desc);
create index if not exists statements_period_idx on public.statements (year, month);
create index if not exists statements_broker_idx on public.statements (broker_id, period_end desc);
create index if not exists statements_currency_idx on public.statements (currency);

create table if not exists public.holdings (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.statements(id) on delete cascade,
  symbol text,
  description text,
  asset_type text,
  quantity numeric,
  price numeric,
  market_value numeric,
  cost_basis numeric,
  unrealized_gl numeric,
  pct_of_account numeric,
  est_yield numeric,
  est_annual_income numeric
);
create index if not exists holdings_statement_idx on public.holdings(statement_id);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.statements(id) on delete cascade,
  date date,
  category text,
  action text,
  symbol text,
  description text,
  quantity numeric,
  price numeric,
  amount numeric,
  realized_gl numeric
);
create index if not exists transactions_statement_idx on public.transactions(statement_id);
create index if not exists transactions_date_idx on public.transactions(date);

-- FX rates cache. Normalized: base='USD', quote in ('EUR','ARS').
-- rate = units of `quote` per 1 `base`. So USD→ARS rate≈1000 means 1 USD buys 1000 ARS.
create table if not exists public.fx_rates (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  base text not null,
  quote text not null,
  rate numeric not null,
  source text,
  created_at timestamptz not null default now(),
  unique (date, base, quote)
);
create index if not exists fx_rates_lookup_idx on public.fx_rates(base, quote, date desc);

create table if not exists public.access_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email text,
  ip text,
  user_agent text,
  action text not null,     -- 'login' | 'logout' | 'password_change' | ...
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Helper: is_admin() — checks role column on profiles.
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles      enable row level security;
alter table public.brokers       enable row level security;
alter table public.clients       enable row level security;
alter table public.statements    enable row level security;
alter table public.holdings      enable row level security;
alter table public.transactions  enable row level security;
alter table public.access_logs   enable row level security;
alter table public.fx_rates      enable row level security;

-- profiles: users can read/update their own; admin full access.
drop policy if exists "profiles self read"    on public.profiles;
drop policy if exists "profiles self update"  on public.profiles;
drop policy if exists "profiles admin all"    on public.profiles;

create policy "profiles self read"
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());

create policy "profiles self update"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()));

create policy "profiles admin all"
  on public.profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- brokers: any authenticated user can read; admin can write.
drop policy if exists "brokers read"      on public.brokers;
drop policy if exists "brokers admin all" on public.brokers;

create policy "brokers read"
  on public.brokers for select to authenticated
  using (true);

create policy "brokers admin all"
  on public.brokers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- clients: client sees only their own row; admin full access.
drop policy if exists "clients self read"  on public.clients;
drop policy if exists "clients admin all"  on public.clients;

create policy "clients self read"
  on public.clients for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "clients admin all"
  on public.clients for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- statements: clients see only PUBLISHED statements of their own client row;
-- admin full access.
drop policy if exists "statements client read" on public.statements;
drop policy if exists "statements admin all"   on public.statements;

create policy "statements client read"
  on public.statements for select to authenticated
  using (
    status = 'published'
    and client_id in (select id from public.clients where user_id = auth.uid())
  );

create policy "statements admin all"
  on public.statements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- holdings & transactions: clients can read rows linked to their published
-- statements; admin full access.
drop policy if exists "holdings client read" on public.holdings;
drop policy if exists "holdings admin all"   on public.holdings;

create policy "holdings client read"
  on public.holdings for select to authenticated
  using (
    statement_id in (
      select s.id from public.statements s
      join public.clients c on c.id = s.client_id
      where s.status = 'published' and c.user_id = auth.uid()
    )
  );

create policy "holdings admin all"
  on public.holdings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "transactions client read" on public.transactions;
drop policy if exists "transactions admin all"   on public.transactions;

create policy "transactions client read"
  on public.transactions for select to authenticated
  using (
    statement_id in (
      select s.id from public.statements s
      join public.clients c on c.id = s.client_id
      where s.status = 'published' and c.user_id = auth.uid()
    )
  );

create policy "transactions admin all"
  on public.transactions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- access_logs: only admin can read. Inserts happen via service-role API route.
drop policy if exists "access_logs admin read" on public.access_logs;
create policy "access_logs admin read"
  on public.access_logs for select to authenticated
  using (public.is_admin());

-- fx_rates: authenticated users can read (needed to render dashboard in
-- the currency they pick). Writes go through service-role API.
drop policy if exists "fx_rates read"      on public.fx_rates;
drop policy if exists "fx_rates admin all" on public.fx_rates;

create policy "fx_rates read"
  on public.fx_rates for select to authenticated
  using (true);

create policy "fx_rates admin all"
  on public.fx_rates for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- Seed initial brokers
-- ---------------------------------------------------------------------
insert into public.brokers (name, country) values
  ('Schwab (NY)',         'USA'),
  ('Broker Argentina 1',  'Argentina'),
  ('Broker Argentina 2',  'Argentina')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------
-- Storage bucket for uploaded PDFs (private — signed URLs only)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
  values ('statements', 'statements', false)
on conflict (id) do nothing;

-- Storage policies: admin full access; clients can read objects that live
-- under their own client id folder (path convention: <client_id>/<filename>).
drop policy if exists "statements admin storage"  on storage.objects;
drop policy if exists "statements client storage" on storage.objects;

create policy "statements admin storage"
  on storage.objects for all to authenticated
  using (bucket_id = 'statements' and public.is_admin())
  with check (bucket_id = 'statements' and public.is_admin());

create policy "statements client storage"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'statements'
    and (storage.foldername(name))[1] in (
      select id::text from public.clients where user_id = auth.uid()
    )
  );
