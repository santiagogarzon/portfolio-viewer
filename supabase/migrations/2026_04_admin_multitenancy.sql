-- =====================================================================
-- Portfolio Viewer — Admin multi-tenancy migration
-- Each admin sees only the clients / brokers they created.
-- A super-admin role ("owner") bypasses scoping and sees everything.
-- Idempotent. Run AFTER 2026_04_multi_broker_multi_currency.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Expand profiles.role check constraint: admin | client | owner
-- ---------------------------------------------------------------------
alter table public.profiles
  drop constraint if exists profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check
    check (role in ('admin', 'client', 'owner'));

-- ---------------------------------------------------------------------
-- 2. is_owner() helper — super-admin with global scope.
-- ---------------------------------------------------------------------
create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'owner'
  );
$$;

grant execute on function public.is_owner() to authenticated;

-- is_admin() should also return true for owners (owner ⊇ admin capabilities).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role in ('admin', 'owner')
  );
$$;

grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------
-- 3. Add created_by columns to clients and brokers.
-- ---------------------------------------------------------------------
alter table public.clients
  add column if not exists created_by uuid references auth.users(id) on delete set null;

alter table public.brokers
  add column if not exists created_by uuid references auth.users(id) on delete set null;

create index if not exists clients_created_by_idx on public.clients(created_by);
create index if not exists brokers_created_by_idx on public.brokers(created_by);

-- ---------------------------------------------------------------------
-- 4. Seed the super-admin (owner) and backfill ownership.
--    santiagogarzon04@gmail.com owns everything that pre-existed.
-- ---------------------------------------------------------------------
do $$
declare
  v_owner_id uuid;
begin
  select id into v_owner_id
    from auth.users
   where email = 'santiagogarzon04@gmail.com'
   limit 1;

  if v_owner_id is null then
    raise notice 'Owner user santiagogarzon04@gmail.com not found — skipping backfill.';
    return;
  end if;

  -- Promote Santi to owner (creates a profile row if somehow missing).
  insert into public.profiles (id, email, role)
    values (v_owner_id, 'santiagogarzon04@gmail.com', 'owner')
    on conflict (id) do update set role = 'owner';

  -- Backfill: every client / broker with no owner is now Santi's.
  update public.clients
     set created_by = v_owner_id
   where created_by is null;

  update public.brokers
     set created_by = v_owner_id
   where created_by is null;
end$$;

-- ---------------------------------------------------------------------
-- 5. RLS — brokers: admin sees own rows; owner sees all.
--    Clients (role='client') still need to read brokers (dashboard
--    shows broker names), so we allow any authenticated user to read
--    brokers that belong to an admin who has them as a client. For
--    simplicity we keep reads open to all authenticated users but only
--    writes are scoped. (Broker names aren't sensitive.)
-- ---------------------------------------------------------------------
drop policy if exists "brokers read"       on public.brokers;
drop policy if exists "brokers admin all"  on public.brokers;
drop policy if exists "brokers admin own"  on public.brokers;
drop policy if exists "brokers owner all"  on public.brokers;

create policy "brokers read"
  on public.brokers for select to authenticated
  using (true);

-- Admins may insert/update/delete only brokers they created.
create policy "brokers admin own"
  on public.brokers for all to authenticated
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

-- Owner can do anything with any broker.
create policy "brokers owner all"
  on public.brokers for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- ---------------------------------------------------------------------
-- 6. RLS — clients: client sees own row; admin sees own-created rows;
--    owner sees all.
-- ---------------------------------------------------------------------
drop policy if exists "clients self read"  on public.clients;
drop policy if exists "clients admin all"  on public.clients;
drop policy if exists "clients admin own"  on public.clients;
drop policy if exists "clients owner all"  on public.clients;

create policy "clients self read"
  on public.clients for select to authenticated
  using (user_id = auth.uid());

create policy "clients admin own"
  on public.clients for all to authenticated
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

create policy "clients owner all"
  on public.clients for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- ---------------------------------------------------------------------
-- 7. RLS — statements: published visible to the client; admin/owner
--    scoped through the owning client row.
-- ---------------------------------------------------------------------
drop policy if exists "statements client read"  on public.statements;
drop policy if exists "statements admin all"    on public.statements;
drop policy if exists "statements admin own"    on public.statements;
drop policy if exists "statements owner all"    on public.statements;

create policy "statements client read"
  on public.statements for select to authenticated
  using (
    status = 'published'
    and client_id in (select id from public.clients where user_id = auth.uid())
  );

create policy "statements admin own"
  on public.statements for all to authenticated
  using (
    client_id in (select id from public.clients where created_by = auth.uid())
  )
  with check (
    client_id in (select id from public.clients where created_by = auth.uid())
  );

create policy "statements owner all"
  on public.statements for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- ---------------------------------------------------------------------
-- 8. RLS — holdings + transactions: inherit scope from the statement
--    (which inherits from client).
-- ---------------------------------------------------------------------
drop policy if exists "holdings client read"  on public.holdings;
drop policy if exists "holdings admin all"    on public.holdings;
drop policy if exists "holdings admin own"    on public.holdings;
drop policy if exists "holdings owner all"    on public.holdings;

create policy "holdings client read"
  on public.holdings for select to authenticated
  using (
    statement_id in (
      select s.id from public.statements s
      join public.clients c on c.id = s.client_id
      where s.status = 'published' and c.user_id = auth.uid()
    )
  );

create policy "holdings admin own"
  on public.holdings for all to authenticated
  using (
    statement_id in (
      select s.id from public.statements s
      join public.clients c on c.id = s.client_id
      where c.created_by = auth.uid()
    )
  )
  with check (
    statement_id in (
      select s.id from public.statements s
      join public.clients c on c.id = s.client_id
      where c.created_by = auth.uid()
    )
  );

create policy "holdings owner all"
  on public.holdings for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

drop policy if exists "transactions client read"  on public.transactions;
drop policy if exists "transactions admin all"    on public.transactions;
drop policy if exists "transactions admin own"    on public.transactions;
drop policy if exists "transactions owner all"    on public.transactions;

create policy "transactions client read"
  on public.transactions for select to authenticated
  using (
    statement_id in (
      select s.id from public.statements s
      join public.clients c on c.id = s.client_id
      where s.status = 'published' and c.user_id = auth.uid()
    )
  );

create policy "transactions admin own"
  on public.transactions for all to authenticated
  using (
    statement_id in (
      select s.id from public.statements s
      join public.clients c on c.id = s.client_id
      where c.created_by = auth.uid()
    )
  )
  with check (
    statement_id in (
      select s.id from public.statements s
      join public.clients c on c.id = s.client_id
      where c.created_by = auth.uid()
    )
  );

create policy "transactions owner all"
  on public.transactions for all to authenticated
  using (public.is_owner()) with check (public.is_owner());

-- ---------------------------------------------------------------------
-- 9. Storage — statement PDFs.
--    Admins can manage only files that live under a client_id folder
--    whose client row they created. Owners manage everything.
-- ---------------------------------------------------------------------
drop policy if exists "statements admin storage"  on storage.objects;
drop policy if exists "statements admin own storage" on storage.objects;
drop policy if exists "statements owner storage"  on storage.objects;
drop policy if exists "statements client storage" on storage.objects;

create policy "statements admin own storage"
  on storage.objects for all to authenticated
  using (
    bucket_id = 'statements'
    and (storage.foldername(name))[1] in (
      select id::text from public.clients where created_by = auth.uid()
    )
  )
  with check (
    bucket_id = 'statements'
    and (storage.foldername(name))[1] in (
      select id::text from public.clients where created_by = auth.uid()
    )
  );

create policy "statements owner storage"
  on storage.objects for all to authenticated
  using (bucket_id = 'statements' and public.is_owner())
  with check (bucket_id = 'statements' and public.is_owner());

create policy "statements client storage"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'statements'
    and (storage.foldername(name))[1] in (
      select id::text from public.clients where user_id = auth.uid()
    )
  );

-- ---------------------------------------------------------------------
-- 10. profiles admin-all policy: admins can see + edit profiles of their
--     own clients (for is_active toggling); owner sees everything.
-- ---------------------------------------------------------------------
drop policy if exists "profiles admin all"  on public.profiles;
drop policy if exists "profiles admin own"  on public.profiles;
drop policy if exists "profiles owner all"  on public.profiles;

create policy "profiles admin own"
  on public.profiles for all to authenticated
  using (
    id = auth.uid()
    or id in (select user_id from public.clients where created_by = auth.uid())
  )
  with check (
    id = auth.uid()
    or id in (select user_id from public.clients where created_by = auth.uid())
  );

create policy "profiles owner all"
  on public.profiles for all to authenticated
  using (public.is_owner()) with check (public.is_owner());
