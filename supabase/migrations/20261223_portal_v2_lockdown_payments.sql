-- ============================================================================
-- NIT7ER Academy Portal V2 Migration:
-- 1. Strict Single-Owner Admin Lockdown (qaasimkids6@gmail.com only)
-- 2. Manual Payment Ledger on Enrollments & Pre-Approved Whitelist
-- 3. Automatic Payment Carryover on Student Sign-Up
-- 4. Clean Admin Placeholder Enrollments so Student Headcounts are Exact
-- ============================================================================

-- 1. Add Payment Ledger columns (idempotent & additive)
alter table public.portal_enrollments
  add column if not exists payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'partial', 'paid', 'scholarship')),
  add column if not exists amount_paid_ngn int not null default 0
    check (amount_paid_ngn >= 0),
  add column if not exists payment_note text,
  add column if not exists paid_at timestamptz;

alter table public.portal_preapproved_emails
  add column if not exists payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'partial', 'paid', 'scholarship')),
  add column if not exists amount_paid_ngn int not null default 0
    check (amount_paid_ngn >= 0),
  add column if not exists payment_note text;

create index if not exists idx_portal_enrollments_payment
  on public.portal_enrollments(payment_status, program_code);

-- 2. Hard-lock is_portal_admin() strictly to owner email + admin role
create or replace function public.is_portal_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.portal_profiles
    where id = (select auth.uid())
      and role = 'admin'
      and lower(trim(email)) = 'qaasimkids6@gmail.com'
  );
$$;

revoke execute on function public.is_portal_admin() from public, anon;

-- 3. Guard trigger preventing ANY non-owner account from ever receiving admin role
create or replace function public.guard_single_owner_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role = 'admin' and lower(trim(coalesce(new.email, ''))) <> 'qaasimkids6@gmail.com' then
    raise exception 'Admin privileges are restricted strictly to the Academy Director owner account.';
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_single_owner_admin() from public, anon, authenticated;

create trigger trg_guard_single_owner_profiles
  before insert or update on public.portal_profiles
  for each row execute procedure public.guard_single_owner_admin();

create trigger trg_guard_single_owner_preapproved
  before insert or update on public.portal_preapproved_emails
  for each row execute procedure public.guard_single_owner_admin();

-- 4. Update sign-up trigger to carry payment ledger status from pre-whitelist
create or replace function public.handle_new_portal_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_email text;
  preapproved_row public.portal_preapproved_emails%rowtype;
  code_item text;
  assigned_role text;
begin
  normalized_email := lower(trim(coalesce(new.email, '')));

  select *
    into preapproved_row
    from public.portal_preapproved_emails
   where lower(trim(email)) = normalized_email
   limit 1;

  if normalized_email = 'qaasimkids6@gmail.com' then
    assigned_role := 'admin';
  else
    assigned_role := 'student';
  end if;

  insert into public.portal_profiles (
    id, email, full_name, role, vetted, cohort_label
  )
  values (
    new.id,
    normalized_email,
    coalesce(
      nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
      nullif(trim(preapproved_row.full_name), ''),
      split_part(normalized_email, '@', 1)
    ),
    assigned_role,
    (assigned_role = 'admin' or preapproved_row.id is not null),
    coalesce(preapproved_row.cohort_label, '2026/2027 Cohort')
  )
  on conflict (id) do nothing;

  if assigned_role = 'student'
     and preapproved_row.id is not null
     and preapproved_row.program_codes is not null then
    foreach code_item in array preapproved_row.program_codes
    loop
      if length(trim(code_item)) > 0 then
        insert into public.portal_enrollments (
          user_id,
          program_code,
          cohort_label,
          status,
          payment_status,
          amount_paid_ngn,
          payment_note,
          paid_at
        )
        values (
          new.id,
          trim(code_item),
          coalesce(preapproved_row.cohort_label, '2026/2027 Cohort'),
          'active',
          coalesce(preapproved_row.payment_status, 'unpaid'),
          coalesce(preapproved_row.amount_paid_ngn, 0),
          preapproved_row.payment_note,
          case
            when coalesce(preapproved_row.payment_status, 'unpaid') in ('paid', 'partial', 'scholarship')
            then now()
            else null
          end
        )
        on conflict (user_id, program_code) do update
          set status = 'active',
              payment_status = excluded.payment_status,
              amount_paid_ngn = excluded.amount_paid_ngn,
              payment_note = coalesce(excluded.payment_note, public.portal_enrollments.payment_note),
              paid_at = coalesce(excluded.paid_at, public.portal_enrollments.paid_at);
      end if;
    end loop;
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_new_portal_user() from public, anon, authenticated;

-- 5. Clean up placeholder student enrollments on owner admin account
update public.portal_enrollments
   set status = 'revoked'
 where user_id in (
   select id from public.portal_profiles where role = 'admin'
 );

update public.portal_preapproved_emails
   set program_codes = '{}'
 where lower(trim(email)) = 'qaasimkids6@gmail.com';
