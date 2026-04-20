-- =====================================================================
-- Portfolio Viewer — Multi-broker + Multi-currency migration
-- Run this AFTER the base schema.sql. Idempotent.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Brokers: default currency hint (USD | EUR | ARS)
-- ---------------------------------------------------------------------
alter table public.brokers
  add column if not exists default_currency text;

update public.brokers
   set default_currency = 'USD'
 where default_currency is null
   and (country is null or country ilike 'usa' or country ilike '%united states%');

update public.brokers
   set default_currency = 'ARS'
 where default_currency is null
   and country ilike '%argentina%';

-- Eurozone fallback
update public.brokers
   set default_currency = 'EUR'
 where default_currency is null
   and country in ('Spain', 'Germany', 'France', 'Italy', 'Netherlands', 'Portugal', 'Ireland', 'Belgium', 'Austria', 'Finland');

-- Anything still null → USD
update public.brokers set default_currency = 'USD' where default_currency is null;

alter table public.brokers
  alter column default_currency set default 'USD';

alter table public.brokers
  drop constraint if exists brokers_currency_check;
alter table public.brokers
  add constraint brokers_currency_check
    check (default_currency in ('USD', 'EUR', 'ARS'));

-- ---------------------------------------------------------------------
-- 2. Statements: native currency + FX to USD
--    All monetary columns keep their *native* currency values.
--    fx_to_usd is "1 unit of currency = X USD" at period_end.
-- ---------------------------------------------------------------------
alter table public.statements
  add column if not exists currency text not null default 'USD';

alter table public.statements
  add column if not exists fx_to_usd numeric;

update public.statements
   set fx_to_usd = 1
 where fx_to_usd is null
   and currency = 'USD';

alter table public.statements
  drop constraint if exists statements_currency_check;
alter table public.statements
  add constraint statements_currency_check
    check (currency in ('USD', 'EUR', 'ARS'));

create index if not exists statements_broker_idx on public.statements(broker_id, period_end desc);
create index if not exists statements_currency_idx on public.statements(currency);

-- ---------------------------------------------------------------------
-- 3. Clients: broker_id now optional (N brokers per client via statements).
--    We keep the column for legacy display / default broker hint, but it
--    is no longer the source of truth.
-- ---------------------------------------------------------------------
alter table public.clients
  alter column broker_id drop not null;

-- ---------------------------------------------------------------------
-- 4. FX rates cache.
--    rate = how many `quote` you get for 1 `base`.
--    We normalize everything to USD, so base is always 'USD' and
--    quote is the foreign currency (EUR or ARS).
--    fx_to_usd(ccy, date) = 1 / rate(USD, ccy, date).
-- ---------------------------------------------------------------------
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

alter table public.fx_rates enable row level security;

drop policy if exists "fx_rates read"      on public.fx_rates;
drop policy if exists "fx_rates admin all" on public.fx_rates;

-- Any authenticated user can read rates (needed to render the dashboard
-- in the currency the user picks).
create policy "fx_rates read"
  on public.fx_rates for select to authenticated
  using (true);

-- Writes go through the service-role admin client only.
create policy "fx_rates admin all"
  on public.fx_rates for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
