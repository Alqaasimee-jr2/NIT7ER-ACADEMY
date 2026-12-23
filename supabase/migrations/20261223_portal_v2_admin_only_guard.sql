-- ============================================================================
-- Enforce Strict Admin-Only Isolation for Owner Account (qaasimkids6@gmail.com)
-- Prevents any student enrollments or student coursework submissions on admin accounts
-- ============================================================================

create or replace function public.guard_no_admin_student_rows()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1
    from public.portal_profiles
    where id = new.user_id
      and (role = 'admin' or lower(trim(email)) = 'qaasimkids6@gmail.com')
  ) then
    raise exception 'Owner Admin account is strictly admin-only and cannot hold student enrollments or coursework submissions.';
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_no_admin_student_rows() from public, anon, authenticated;

create trigger trg_guard_no_admin_enrollments
  before insert or update on public.portal_enrollments
  for each row execute procedure public.guard_no_admin_student_rows();

create trigger trg_guard_no_admin_submissions
  before insert or update on public.portal_submissions
  for each row execute procedure public.guard_no_admin_student_rows();
