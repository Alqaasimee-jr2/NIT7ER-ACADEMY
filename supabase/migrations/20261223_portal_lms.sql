-- ============================================================================
-- NIT7ER Academy Student & Director LMS Portal Schema + RLS + 4MB Storage
-- Run this migration once in Supabase SQL Editor (Project -> SQL Editor)
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Core Tables
-- ----------------------------------------------------------------------------

create table if not exists public.portal_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  phone text,
  role text not null default 'student' check (role in ('student', 'admin')),
  vetted boolean not null default false,
  cohort_label text not null default '2026/2027 Cohort',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.portal_preapproved_emails (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text,
  program_codes text[] not null default '{}',
  role text not null default 'student' check (role in ('student', 'admin')),
  cohort_label text not null default '2026/2027 Cohort',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.portal_applications (
  id uuid primary key default gen_random_uuid(),
  ref_code text not null unique,
  full_name text not null,
  email text not null,
  phone text,
  faculty text not null,
  program text not null,
  program_id text,
  program_code text,
  experience text,
  goals text,
  portfolio_url text,
  intake_type text not null default 'january-cohort',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.portal_enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.portal_profiles(id) on delete cascade,
  program_code text not null,
  cohort_label text not null default '2026/2027 Cohort',
  status text not null default 'active' check (status in ('active', 'completed', 'revoked')),
  enrolled_at timestamptz not null default now(),
  unique (user_id, program_code)
);

create table if not exists public.portal_class_sessions (
  id uuid primary key default gen_random_uuid(),
  program_code text not null,
  title text not null,
  meeting_url text not null,
  recording_url text,
  scheduled_at timestamptz not null,
  duration_minutes int not null default 90 check (duration_minutes between 15 and 480),
  is_live boolean not null default false,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.portal_assignments (
  id uuid primary key default gen_random_uuid(),
  program_code text not null,
  type text not null check (type in ('homework', 'project')),
  title text not null,
  instructions text not null,
  resource_url text,
  due_at timestamptz,
  max_score int not null default 100 check (max_score between 1 and 1000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.portal_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.portal_assignments(id) on delete cascade,
  user_id uuid not null references public.portal_profiles(id) on delete cascade,
  submission_url text,
  notes text,
  file_path text,
  file_name text,
  file_size_bytes bigint check (file_size_bytes is null or (file_size_bytes > 0 and file_size_bytes <= 4194304)),
  file_mime_type text,
  status text not null default 'submitted' check (status in ('submitted', 'reviewed', 'needs_revision')),
  score int check (score is null or score >= 0),
  feedback text,
  submitted_at timestamptz not null default now(),
  graded_at timestamptz,
  graded_by uuid references auth.users(id) on delete set null,
  unique (assignment_id, user_id)
);

create table if not exists public.portal_announcements (
  id uuid primary key default gen_random_uuid(),
  program_code text,
  title text not null,
  body text not null,
  pinned boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Indexes for fast portal queries
create index if not exists idx_portal_enrollments_user on public.portal_enrollments(user_id);
create index if not exists idx_portal_enrollments_code on public.portal_enrollments(program_code);
create index if not exists idx_portal_sessions_code_date on public.portal_class_sessions(program_code, scheduled_at desc);
create index if not exists idx_portal_assignments_code_due on public.portal_assignments(program_code, due_at asc);
create index if not exists idx_portal_submissions_user on public.portal_submissions(user_id);
create index if not exists idx_portal_submissions_assignment on public.portal_submissions(assignment_id);
create index if not exists idx_portal_announcements_code on public.portal_announcements(program_code, pinned desc, created_at desc);
create index if not exists idx_portal_applications_status on public.portal_applications(status, created_at desc);

-- ----------------------------------------------------------------------------
-- 2. Security Definer Helper Functions for RLS
-- ----------------------------------------------------------------------------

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
    where id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.is_vetted_student()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.portal_profiles
    where id = auth.uid()
      and (vetted = true or role = 'admin')
  );
$$;

create or replace function public.is_enrolled_in(p_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_portal_admin()
    or (
      public.is_vetted_student()
      and exists (
        select 1
        from public.portal_enrollments
        where user_id = auth.uid()
          and program_code = p_code
          and status = 'active'
      )
    );
$$;

-- ----------------------------------------------------------------------------
-- 3. Automatic Profile Creation & Pre-Whitelist Auto-Vetting Trigger
-- ----------------------------------------------------------------------------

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
begin
  normalized_email := lower(trim(coalesce(new.email, '')));

  select *
    into preapproved_row
    from public.portal_preapproved_emails
   where lower(trim(email)) = normalized_email
   limit 1;

  insert into public.portal_profiles (
    id,
    email,
    full_name,
    role,
    vetted,
    cohort_label
  )
  values (
    new.id,
    normalized_email,
    coalesce(
      nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
      nullif(trim(preapproved_row.full_name), ''),
      split_part(normalized_email, '@', 1)
    ),
    coalesce(preapproved_row.role, 'student'),
    (preapproved_row.id is not null),
    coalesce(preapproved_row.cohort_label, '2026/2027 Cohort')
  )
  on conflict (id) do nothing;

  if preapproved_row.id is not null and preapproved_row.program_codes is not null then
    foreach code_item in array preapproved_row.program_codes
    loop
      if length(trim(code_item)) > 0 then
        insert into public.portal_enrollments (user_id, program_code, cohort_label, status)
        values (new.id, trim(code_item), coalesce(preapproved_row.cohort_label, '2026/2027 Cohort'), 'active')
        on conflict (user_id, program_code) do update
          set status = 'active';
      end if;
    end loop;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_portal on auth.users;
create trigger on_auth_user_created_portal
  after insert on auth.users
  for each row execute procedure public.handle_new_portal_user();

-- ----------------------------------------------------------------------------
-- 4. Enable Row Level Security & Policies
-- ----------------------------------------------------------------------------

alter table public.portal_profiles enable row level security;
alter table public.portal_preapproved_emails enable row level security;
alter table public.portal_applications enable row level security;
alter table public.portal_enrollments enable row level security;
alter table public.portal_class_sessions enable row level security;
alter table public.portal_assignments enable row level security;
alter table public.portal_submissions enable row level security;
alter table public.portal_announcements enable row level security;

-- portal_profiles
drop policy if exists "Profiles: self or admin read" on public.portal_profiles;
create policy "Profiles: self or admin read"
  on public.portal_profiles for select
  using (auth.uid() = id or public.is_portal_admin());

drop policy if exists "Profiles: admin update" on public.portal_profiles;
create policy "Profiles: admin update"
  on public.portal_profiles for update
  using (public.is_portal_admin())
  with check (public.is_portal_admin());

-- portal_preapproved_emails (Admins only)
drop policy if exists "Preapproved: admin all" on public.portal_preapproved_emails;
create policy "Preapproved: admin all"
  on public.portal_preapproved_emails for all
  using (public.is_portal_admin())
  with check (public.is_portal_admin());

-- portal_applications (public insert from /api/apply; read/update/delete strictly admins only)
drop policy if exists "Applications: public insert" on public.portal_applications;
create policy "Applications: public insert"
  on public.portal_applications for insert
  with check (true);

drop policy if exists "Applications: admin select" on public.portal_applications;
create policy "Applications: admin select"
  on public.portal_applications for select
  using (public.is_portal_admin());

drop policy if exists "Applications: admin update" on public.portal_applications;
create policy "Applications: admin update"
  on public.portal_applications for update
  using (public.is_portal_admin())
  with check (public.is_portal_admin());

drop policy if exists "Applications: admin delete" on public.portal_applications;
create policy "Applications: admin delete"
  on public.portal_applications for delete
  using (public.is_portal_admin());

-- portal_enrollments
drop policy if exists "Enrollments: self or admin read" on public.portal_enrollments;
create policy "Enrollments: self or admin read"
  on public.portal_enrollments for select
  using (auth.uid() = user_id or public.is_portal_admin());

drop policy if exists "Enrollments: admin write" on public.portal_enrollments;
create policy "Enrollments: admin write"
  on public.portal_enrollments for all
  using (public.is_portal_admin())
  with check (public.is_portal_admin());

-- portal_class_sessions
drop policy if exists "Sessions: enrolled students read" on public.portal_class_sessions;
create policy "Sessions: enrolled students read"
  on public.portal_class_sessions for select
  using (public.is_enrolled_in(program_code));

drop policy if exists "Sessions: admin write" on public.portal_class_sessions;
create policy "Sessions: admin write"
  on public.portal_class_sessions for all
  using (public.is_portal_admin())
  with check (public.is_portal_admin());

-- portal_assignments
drop policy if exists "Assignments: enrolled students read" on public.portal_assignments;
create policy "Assignments: enrolled students read"
  on public.portal_assignments for select
  using (public.is_enrolled_in(program_code));

drop policy if exists "Assignments: admin write" on public.portal_assignments;
create policy "Assignments: admin write"
  on public.portal_assignments for all
  using (public.is_portal_admin())
  with check (public.is_portal_admin());

-- portal_submissions
create or replace function public.guard_student_submission_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_portal_admin() then
    if new.score is distinct from old.score
       or new.feedback is distinct from old.feedback
       or new.graded_at is distinct from old.graded_at
       or new.graded_by is distinct from old.graded_by
       or new.status <> 'submitted' then
      raise exception 'Students cannot modify grades, feedback, or review status.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_student_submission_fields on public.portal_submissions;
create trigger trg_guard_student_submission_fields
  before update on public.portal_submissions
  for each row execute procedure public.guard_student_submission_fields();

drop policy if exists "Submissions: self or admin read" on public.portal_submissions;
create policy "Submissions: self or admin read"
  on public.portal_submissions for select
  using (auth.uid() = user_id or public.is_portal_admin());

drop policy if exists "Submissions: enrolled student insert" on public.portal_submissions;
create policy "Submissions: enrolled student insert"
  on public.portal_submissions for insert
  with check (
    auth.uid() = user_id
    and score is null
    and feedback is null
    and graded_at is null
    and graded_by is null
    and status = 'submitted'
    and exists (
      select 1
      from public.portal_assignments a
      where a.id = assignment_id
        and public.is_enrolled_in(a.program_code)
    )
  );

drop policy if exists "Submissions: self or admin update" on public.portal_submissions;
create policy "Submissions: self or admin update"
  on public.portal_submissions for update
  using (auth.uid() = user_id or public.is_portal_admin())
  with check (auth.uid() = user_id or public.is_portal_admin());

-- portal_announcements
drop policy if exists "Announcements: vetted read" on public.portal_announcements;
create policy "Announcements: vetted read"
  on public.portal_announcements for select
  using (
    public.is_portal_admin()
    or (
      public.is_vetted_student()
      and (program_code is null or public.is_enrolled_in(program_code))
    )
  );

drop policy if exists "Announcements: admin write" on public.portal_announcements;
create policy "Announcements: admin write"
  on public.portal_announcements for all
  using (public.is_portal_admin())
  with check (public.is_portal_admin());

-- ----------------------------------------------------------------------------
-- 5. Private Storage Bucket (4 MB Limit + Strict MIME Allowlist)
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'portal-submissions',
  'portal-submissions',
  false,
  4194304,
  array[
    'application/pdf',
    'application/zip',
    'application/x-zip-compressed',
    'image/png',
    'image/jpeg',
    'image/webp',
    'text/markdown',
    'text/plain',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = 4194304,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Portal Storage: student own folder read" on storage.objects;
create policy "Portal Storage: student own folder read"
  on storage.objects for select
  using (
    bucket_id = 'portal-submissions'
    and (
      public.is_portal_admin()
      or (
        public.is_vetted_student()
        and (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

drop policy if exists "Portal Storage: student own folder write" on storage.objects;
create policy "Portal Storage: student own folder write"
  on storage.objects for insert
  with check (
    bucket_id = 'portal-submissions'
    and (
      public.is_portal_admin()
      or (
        public.is_vetted_student()
        and (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

drop policy if exists "Portal Storage: student own folder update" on storage.objects;
create policy "Portal Storage: student own folder update"
  on storage.objects for update
  using (
    bucket_id = 'portal-submissions'
    and (
      public.is_portal_admin()
      or (
        public.is_vetted_student()
        and (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

drop policy if exists "Portal Storage: student own folder delete" on storage.objects;
create policy "Portal Storage: student own folder delete"
  on storage.objects for delete
  using (
    bucket_id = 'portal-submissions'
    and (
      public.is_portal_admin()
      or (
        public.is_vetted_student()
        and (storage.foldername(name))[1] = auth.uid()::text
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 6. Seed Primary Director Admin Pre-Approval (Idempotent)
-- ----------------------------------------------------------------------------

insert into public.portal_preapproved_emails (
  email,
  full_name,
  program_codes,
  role,
  cohort_label
)
values (
  'qaasimkids6@gmail.com',
  'Abdullah Qaasim-Falade',
  array[
    'SWE-100', 'SWE-101', 'SWE-102', 'SWE-103',
    'COG-201', 'COG-202',
    'WRT-301', 'WRT-302', 'WRT-303',
    'CMP-401', 'CMP-402', 'CMP-403', 'CMP-404'
  ],
  'admin',
  '2026/2027 Cohort'
)
on conflict (email) do update
  set role = 'admin';

update public.portal_profiles
   set role = 'admin',
       vetted = true
 where lower(trim(email)) = 'qaasimkids6@gmail.com';

-- ----------------------------------------------------------------------------
-- 7. Security Grants & Covering Audit Indexes
-- ----------------------------------------------------------------------------

revoke execute on function public.handle_new_portal_user() from public, anon, authenticated;
revoke execute on function public.guard_student_submission_fields() from public, anon, authenticated;
revoke execute on function public.is_portal_admin() from public, anon;
revoke execute on function public.is_vetted_student() from public, anon;
revoke execute on function public.is_enrolled_in(text) from public, anon;

create index if not exists idx_portal_announcements_created_by on public.portal_announcements(created_by);
create index if not exists idx_portal_assignments_created_by on public.portal_assignments(created_by);
create index if not exists idx_portal_sessions_created_by on public.portal_class_sessions(created_by);
create index if not exists idx_portal_preapproved_created_by on public.portal_preapproved_emails(created_by);
create index if not exists idx_portal_submissions_graded_by on public.portal_submissions(graded_by);
