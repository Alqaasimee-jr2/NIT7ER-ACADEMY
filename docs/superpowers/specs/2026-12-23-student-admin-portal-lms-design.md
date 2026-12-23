# Design Specification: NIT7ER Student & Admin LMS Portal (Phase 2)

**Date**: 2026-12-23  
**Status**: Validated Design Spec  
**Target Project**: NIT7ER Academy (`nit7er-academy`)  
**Stack**: Supabase (Auth + PostgreSQL + Row Level Security + Private Storage) + Next.js 16 (`cacheComponents: true`, `src/proxy.ts`)  
**Approach**: Approach C — Server-Validated Full Student/Admin LMS + Strict 4 MB Inbound Guardrails + Auto-Synced `/apply` Intake Queue

---

## 1. Executive Summary & Goals

Phase 2 upgrades `nit7er-academy` from a public showcase and diagnostic intake site into an authenticated **Student & Director LMS Portal**:
- **Student Portal (`/portal`)**: Vetted, registered ongoing students (including enrolled `SWE-100` students even after `SWE-100` poofs from the public catalog on January 28) sign in to access **Announcements**, **Online Class Links** (Zoom / Google Meet / recordings), **Homework**, **Projects**, **URL + bounded 4 MB file submissions**, and **Numeric Grades & Director Feedback**.
- **Director / Admin Console (`/portal/admin`)**: Directors review incoming `/apply` applications with **1-click Approve & Pre-Whitelist**, vet pending student sign-ups, assign/revoke enrolled tracks across all 13 internal programs (including `SWE-100`), publish/edit/delete **Class Links**, **Homework**, **Projects**, and **Announcements**, and grade student submissions.
- **Strict Inbound Guardrails**: Every file upload, URL, text field, and grade is validated on **both client and server** (and backed by Supabase Storage bucket limits & Postgres RLS): **4 MB max file size**, strict extension & MIME allowlist, filename sanitization, max **1 active file per assignment per student** (re-uploads cleanly delete & replace previous files to prevent storage bloat), and short-lived signed download URLs.

### Success Criteria
- Unauthenticated visitors to `/portal` or `/portal/admin` are cleanly redirected to `/portal/login`.
- Authenticated **unvetted** users land on a locked **Pending Verification** holding state and cannot query or read any announcements, class links, assignments, or files (enforced at both server handler and Postgres RLS layers).
- Pre-whitelisted students (via manual entry OR 1-click approval from `/apply`) are automatically marked `vetted = true` and enrolled in their assigned tracks the moment they sign up.
- Vetted `SWE-100` students retain full portal access to `SWE-100` homework, projects, and class links even after `SWE-100` disappears from the public catalog after January 28.
- Inbound guardrails deterministically reject files `> 4 MB`, disallowed MIME types/extensions (`.exe`, `.sh`, `.mp4`, etc.), non-HTTP(S) URLs (`javascript:`, `data:`), oversized text, and out-of-range scores — proven by `scripts/test-portal-limits.mjs`.
- When Supabase environment variables are not yet configured locally or in preview, `npm run build` succeeds cleanly with zero crashes, `/api/apply` falls back gracefully, and `/portal` displays an actionable 3-step setup guide.

---

## 2. Supabase Database Schema & Row Level Security (`supabase/migrations/20261223_portal_lms.sql`)

All tables live in `public` with **Row Level Security (`ENABLE ROW LEVEL SECURITY`)** turned on unconditionally.

### 2.1 Helper SQL Functions
- `public.is_portal_admin()`: `security definer` SQL function returning `exists (select 1 from public.portal_profiles where id = auth.uid() and role = 'admin')`.
- `public.is_vetted_student()`: `security definer` SQL function returning `exists (select 1 from public.portal_profiles where id = auth.uid() and vetted = true)`.
- `public.is_enrolled_in(p_code text)`: `security definer` SQL function returning `public.is_portal_admin() or (public.is_vetted_student() and exists (select 1 from public.portal_enrollments where user_id = auth.uid() and program_code = p_code and status = 'active'))`.

### 2.2 Tables

1. **`portal_profiles`**
   - `id uuid primary key references auth.users(id) on delete cascade`
   - `email text not null unique`
   - `full_name text not null default ''`
   - `phone text`
   - `role text not null default 'student' check (role in ('student', 'admin'))`
   - `vetted boolean not null default false`
   - `cohort_label text not null default '2026/2027 Cohort'`
   - `created_at timestamptz not null default now()`
   - `updated_at timestamptz not null default now()`
   - **RLS**: Users can `SELECT` their own profile; admins can `SELECT`/`UPDATE` all profiles.

2. **`portal_preapproved_emails`**
   - `id uuid primary key default gen_random_uuid()`
   - `email text not null unique` (stored lowercased & trimmed)
   - `full_name text`
   - `program_codes text[] not null default '{}'`
   - `role text not null default 'student' check (role in ('student', 'admin'))`
   - `cohort_label text not null default '2026/2027 Cohort'`
   - `created_by uuid references auth.users(id) on delete set null`
   - `created_at timestamptz not null default now()`
   - **RLS**: Admins only (`SELECT`, `INSERT`, `UPDATE`, `DELETE`).

3. **`portal_applications`** (Auto-synced from `/api/apply`)
   - `id uuid primary key default gen_random_uuid()`
   - `ref_code text not null unique`
   - `full_name text not null`
   - `email text not null`
   - `phone text`
   - `faculty text not null`
   - `program text not null`
   - `program_id text`
   - `program_code text`
   - `experience text`
   - `goals text`
   - `portfolio_url text`
   - `intake_type text not null default 'january-cohort'`
   - `status text not null default 'pending' check (status in ('pending', 'approved', 'rejected'))`
   - `created_at timestamptz not null default now()`
   - **RLS**: Admins only (`SELECT`, `UPDATE`, `DELETE`); public inserts happen server-side via service-role client inside `/api/apply`.

4. **`portal_enrollments`**
   - `id uuid primary key default gen_random_uuid()`
   - `user_id uuid not null references public.portal_profiles(id) on delete cascade`
   - `program_code text not null` (matches any internal track code in `FACULTIES`, including `SWE-100`)
   - `cohort_label text not null default '2026/2027 Cohort'`
   - `status text not null default 'active' check (status in ('active', 'completed', 'revoked'))`
   - `enrolled_at timestamptz not null default now()`
   - `unique (user_id, program_code)`
   - **RLS**: Users can `SELECT` own enrollments; admins have full access.

5. **`portal_class_sessions`** (Online Class Links & Recordings)
   - `id uuid primary key default gen_random_uuid()`
   - `program_code text not null`
   - `title text not null`
   - `meeting_url text not null`
   - `recording_url text`
   - `scheduled_at timestamptz not null`
   - `duration_minutes int not null default 90 check (duration_minutes between 15 and 480)`
   - `is_live boolean not null default false`
   - `notes text`
   - `created_by uuid references auth.users(id) on delete set null`
   - `created_at timestamptz not null default now()`
   - **RLS**: `SELECT` allowed only when `public.is_enrolled_in(program_code)`; `INSERT`/`UPDATE`/`DELETE` admins only.

6. **`portal_assignments`** (Homework & Projects)
   - `id uuid primary key default gen_random_uuid()`
   - `program_code text not null`
   - `type text not null check (type in ('homework', 'project'))`
   - `title text not null`
   - `instructions text not null`
   - `resource_url text`
   - `due_at timestamptz`
   - `max_score int not null default 100 check (max_score between 1 and 1000)`
   - `created_by uuid references auth.users(id) on delete set null`
   - `created_at timestamptz not null default now()`
   - **RLS**: `SELECT` allowed only when `public.is_enrolled_in(program_code)`; `INSERT`/`UPDATE`/`DELETE` admins only.

7. **`portal_submissions`**
   - `id uuid primary key default gen_random_uuid()`
   - `assignment_id uuid not null references public.portal_assignments(id) on delete cascade`
   - `user_id uuid not null references public.portal_profiles(id) on delete cascade`
   - `submission_url text`
   - `notes text`
   - `file_path text`
   - `file_name text`
   - `file_size_bytes bigint check (file_size_bytes is null or (file_size_bytes > 0 and file_size_bytes <= 4194304))`
   - `file_mime_type text`
   - `status text not null default 'submitted' check (status in ('submitted', 'reviewed', 'needs_revision'))`
   - `score int check (score is null or score >= 0)`
   - `feedback text`
   - `submitted_at timestamptz not null default now()`
   - `graded_at timestamptz`
   - `graded_by uuid references auth.users(id) on delete set null`
   - `unique (assignment_id, user_id)`
   - **RLS**: Vetted students can `SELECT`/`INSERT`/`UPDATE` their own row (only when enrolled in the parent assignment's `program_code`); admins can `SELECT`/`UPDATE` all rows.

8. **`portal_announcements`**
   - `id uuid primary key default gen_random_uuid()`
   - `program_code text` (`null` = studio-wide announcement for all vetted students)
   - `title text not null`
   - `body text not null`
   - `pinned boolean not null default false`
   - `created_by uuid references auth.users(id) on delete set null`
   - `created_at timestamptz not null default now()`
   - **RLS**: `SELECT` allowed when `public.is_portal_admin() or (public.is_vetted_student() and (program_code is null or public.is_enrolled_in(program_code)))`; `INSERT`/`UPDATE`/`DELETE` admins only.

### 2.3 Automatic Sign-Up Trigger (`handle_new_portal_user`)
An `after insert on auth.users` trigger inserts into `portal_profiles` using normalized lowercase email, checks `portal_preapproved_emails` for a matching email, and if found:
- Sets `vetted = true`, `role = preapproved.role`, `cohort_label = preapproved.cohort_label`.
- Inserts active `portal_enrollments` for every code in `preapproved.program_codes` (ignoring conflicts).

### 2.4 Private Storage Bucket (`portal-submissions`)
- Created in migration with `public = false`, `file_size_limit = 4194304` (**4 MB**), and `allowed_mime_types` matching the server allowlist.
- Object key layout: `<user_id>/<assignment_id>/<timestamp>-<sanitized_filename>`.
- Storage RLS policies restrict `INSERT`/`SELECT`/`DELETE` to paths where `(storage.foldername(name))[1] = auth.uid()::text` (for vetted students) or `public.is_portal_admin()`.

---

## 3. Strict Inbound Guardrails (`src/lib/portal/limits.ts`)

Pure TypeScript module (zero runtime imports so `scripts/test-portal-limits.mjs` tests it natively in Node v24):
- **`PORTAL_LIMITS`**:
  - `MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024` (**4 MB** = `4194304` bytes)
  - `MAX_FILE_SIZE_LABEL = '4 MB'`
  - `ALLOWED_EXTENSIONS = ['.pdf', '.zip', '.png', '.jpg', '.jpeg', '.webp', '.md', '.txt', '.docx']`
  - `ALLOWED_MIME_TYPES = ['application/pdf', 'application/zip', 'application/x-zip-compressed', 'image/png', 'image/jpeg', 'image/webp', 'text/markdown', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']`
  - `MAX_URL_LENGTH = 500`
  - `MAX_TITLE_LENGTH = 160`
  - `MAX_NOTES_LENGTH = 2000`
  - `MAX_BODY_LENGTH = 8000`
  - `MAX_FEEDBACK_LENGTH = 2000`
- **Validators**:
  - `validateUploadFile({ name, size, type })` — checks non-empty (`size > 0`), `size <= 4 MB`, extension in allowlist, MIME type in allowlist (allowing empty MIME only when extension is `.md`/`.txt`/`.zip` which some browsers omit), and returns a clean error message or sanitized filename.
  - `sanitizeFilename(rawName)` — strips directory segments (`../`, `\`), replaces unsafe characters with `-`, clamps length to 80 chars, preserves validated extension.
  - `validateHttpUrl(rawUrl, { required })` — enforces `http:` / `https:` protocol only (blocking `javascript:`, `data:`, `file:`) and `<= 500` chars.
  - `validateTextLength(value, maxLen, fieldLabel, { required })` — trims and enforces min/max bounds.
  - `validateGradeScore(score, maxScore)` — enforces finite integer `0 <= score <= maxScore`.
- **Vercel-Safe 4 MB Signed Upload Flow & Per-Assignment Storage Hygiene**: File uploads stay comfortably below Vercel's 4.5 MB ceiling AND use a clean 3-step server-validated signed upload flow so large binary buffers never load into serverless RAM:
  1. `POST /api/portal/submissions/upload-url` (JSON `< 1 KB`): authenticates user, verifies vetting & track enrollment, runs `validateUploadFile` (`<= 4 MB`, strict extension & MIME allowlist), and mints a single-use Supabase `createSignedUploadUrl` scoped to `<user_id>/<assignment_id>/<timestamp>-<sanitized_name>`.
  2. Browser uploads directly to Supabase Storage via `uploadToSignedUrl` (where the bucket physically enforces `file_size_limit = 4194304` [4 MB] and `allowed_mime_types` even against forged requests).
  3. `POST /api/portal/submissions` (JSON `< 3 KB`): verifies the path belongs to `<user_id>/<assignment_id>/`, deletes any previous `file_path` for that student+assignment (enforcing at most **1 active file per assignment** with zero orphaned bloat), validates URL/notes, and upserts `portal_submissions`.

---

## 4. Auth, Proxy & Next.js 16 `cacheComponents` Architecture

1. **Supabase Client Helpers**:
   - `src/lib/supabase/config.ts` — checks `isSupabaseConfigured()` (`NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY`) and `isSupabaseAdminConfigured()` (`SUPABASE_SERVICE_ROLE_KEY`), plus `isBootstrapAdminEmail(email)` reading `PORTAL_ADMIN_EMAILS`.
   - `src/lib/supabase/client.ts` — browser client (`createBrowserClient`).
   - `src/lib/supabase/server.ts` — async cookie-aware server client (`createServerClient` using `await cookies()`).
   - `src/lib/supabase/admin.ts` — server-only service-role client (used strictly for `/api/apply` persistence, admin bootstrap promotion, and verified server-side admin operations).
2. **Next.js 16 Proxy (`src/proxy.ts`)**:
   - Exported `proxy(request: NextRequest)` with `matcher: ['/portal/:path*', '/api/portal/:path*']`.
   - When Supabase is configured, refreshes the auth session cookies via `@supabase/ssr` `supabase.auth.getUser()`.
   - Optimistically redirects unauthenticated `/portal` & `/portal/admin` requests to `/portal/login`, and redirects already-signed-in users away from `/portal/login` to `/portal`.
   - Does **not** intercept public pages (`/`, `/programs`, `/labs`, `/apply`, `/contact`), preserving 100% static/PPR speed.
3. **`cacheComponents: true` Compliance**:
   - `/portal/page.tsx`, `/portal/login/page.tsx`, and `/portal/admin/page.tsx` wrap their session-reading async Server Components inside `<Suspense fallback={<PortalSkeleton />}>` so `next build` succeeds cleanly with zero dynamic-data prerender errors.
   - Server-side authorization always calls `supabase.auth.getUser()` (never `getSession()`).
4. **Auth Callback (`src/app/auth/callback/route.ts`)**:
   - Exchanges auth codes (email confirmation / password reset links) for sessions and redirects safely to `/portal` (or `/portal/login?mode=reset`).

---

## 5. Server Route Handlers (API Surface)

All `/api/portal/*` handlers verify auth via `supabase.auth.getUser()`, enforce role/vetting checks, and run `src/lib/portal/limits.ts` validators:
- **`POST /api/portal/submissions/upload-url`**: Vetted enrolled student requests a signed upload URL for a single file (`<= 4 MB`, allowlisted MIME/extension). Validates all bounds and returns `{ path, token, sanitizedName }`.
- **`POST /api/portal/submissions`**: Vetted enrolled student commits URL, notes, and/or signed-uploaded `filePath` metadata. Verifies ownership prefix `<user_id>/<assignment_id>/`, deletes any replaced previous file from `portal-submissions`, upserts `portal_submissions` (resetting status to `'submitted'`), and returns the saved row.
- **`GET /api/portal/submissions/[id]/download`**: Verifies requester is either the owning student or an admin, generates a **60-second signed URL** for `file_path`, and returns `{ url, fileName }`.
- **`POST /api/portal/admin/applications/[id]/approve`**: Admin only. Marks application `approved`, upserts applicant email + `program_code` into `portal_preapproved_emails`, and if a `portal_profiles` account already exists for that email, immediately sets `vetted = true` and inserts their active enrollment!
- **`POST /api/portal/admin/students`**: Admin only. Actions: `preapprove` (add email + tracks to `portal_preapproved_emails` and auto-activate if already signed up), `update_student` (toggle `vetted`, update `role`, sync active `program_codes` enrollments).
- **`POST /api/portal/admin/sessions` & `DELETE /api/portal/admin/sessions/[id]`**: Admin only. Create/update/toggle-live/delete online class links & recordings.
- **`POST /api/portal/admin/assignments` & `DELETE /api/portal/admin/assignments/[id]`**: Admin only. Create/update/delete homework & project items with `max_score` and due dates.
- **`POST /api/portal/admin/announcements` & `DELETE /api/portal/admin/announcements/[id]`**: Admin only. Create/pin/delete studio-wide or track-specific announcements.
- **`PATCH /api/portal/admin/submissions/[id]`**: Admin only. Validates `0 <= score <= assignment.max_score`, feedback length, and status (`reviewed` | `needs_revision`), updates `portal_submissions` with `graded_at` and `graded_by`.
- **Enhanced `POST /api/apply`**: Keeps all existing Phase 1 validation and `SWE-100` `410 Gone` sunset guard; when Supabase service role is configured, also persists the intake record into `portal_applications` (logging gracefully on error so public applications never fail).

---

## 6. UI Pages & Site Integration

1. **`/portal/login` (`src/app/portal/login/page.tsx` + `PortalAuthClient.tsx`)**:
   - Branded NIT7ER Academy card (navy `#12345B`, sky `#1769AA`, gold `#E6AD3C`) with tabs for **Sign In**, **Create Student Account**, and **Reset Password** (plus setup checklist if Supabase env vars aren't set yet).
2. **`/portal` (`src/app/portal/page.tsx` + `StudentPortalClient.tsx`)**:
   - **Unconfigured state**: Actionable 3-step Supabase setup checklist (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PORTAL_ADMIN_EMAILS`, and running `supabase/migrations/20261223_portal_lms.sql`).
   - **Pending Verification state** (`vetted === false`): Clear status card displaying account email, waiting-for-vetting badge, 1-tap WhatsApp confirmation link to Director Abdullah, and Sign Out button.
   - **Vetted Student Dashboard** (`vetted === true`):
     - Top bar: Student name, cohort badge, quick switch to **Director Console** (if `role === 'admin'`), and Sign Out.
     - Summary stats strip: **Enrolled Tracks**, **Upcoming / Live Classes**, **Homework & Projects Submitted**, and **Average Grade**.
     - **Track Filter Pills** (resolving titles/metadata from internal `FACULTIES` so `SWE-100` renders seamlessly even after Jan 28!).
     - **Announcements Feed** (pinned first, studio-wide + track-scoped).
     - **Online Class Links** (Join Live / Join Session button, scheduled date/time, duration, live pulse badge, Watch Recording button, session notes).
     - **Homework & Projects** (filter: All / Homework / Projects; due date badge, instructions, resource link, inline Submission Drawer supporting URL + optional 4 MB drag/pick file upload with live client validation + replacement warning, signed download button for uploaded file, numeric score badge e.g. `94 / 100`, status pill, and Director feedback box).
3. **`/portal/admin` (`src/app/portal/admin/page.tsx` + `AdminConsoleClient.tsx`)**:
   - Strictly restricted to `role === 'admin'` (non-admins redirected cleanly to `/portal`).
   - 4 organized tabs:
     1. **Applications (`/apply` Queue)**: View incoming diagnostic intakes, filter Pending/Approved, and click **Approve & Pre-Whitelist** in 1 tap (selecting/confirming track code).
     2. **Students & Vetting**: Pre-whitelist form (email + multi-select from all 13 internal tracks including `SWE-100`), plus Student Roster table with 1-click **Approve / Revoke Vetting** and inline track checkboxes.
     3. **Content Manager**: Track selector (all 13 internal tracks + Studio-Wide for announcements) with clean forms & live lists for **Online Class Links** (with quick Live toggle), **Homework & Projects**, and **Announcements**.
     4. **Grading Queue**: List all student submissions (filterable by track or `Needs Grading`), open submitted URL or download 4 MB attachment via signed URL, enter numeric score (`0..max_score`), set status (`Reviewed` / `Needs Revision`), and publish Director feedback.
4. **Site-Wide Portal Links**:
   - `Navbar.tsx`: Add subtle **Portal** link cleanly in desktop actions and mobile drawer.
   - `Footer.tsx` & `CommandPalette.tsx`: Add **Student Portal (`/portal`)** links.
   - `src/app/programs/[facultyId]/[programId]/page.tsx`: Update the post-Jan-28 `SWE-100` closed-trial gate to link registered, vetted students straight to **`/portal`** ("Sign In to Student Portal →").

---

## 7. Verification & Testing Plan

1. **Automated Unit Tests (`scripts/test-portal-limits.mjs`)**:
   - File size: `4 MB` exact passes; `4 MB + 1 byte` fails; `0 bytes` fails.
   - Extensions/MIME: `.pdf`, `.zip`, `.png`, `.docx`, `.md` pass; `.exe`, `.sh`, `.mp4`, `.svg` fail.
   - Filename sanitization: strips `../../etc/passwd` traversal & special characters cleanly.
   - URL validation: `https://github.com/...` passes; `javascript:alert(1)` and `> 500` chars fail.
   - Grade bounds: `0` and `maxScore` pass; `-1`, `maxScore + 1`, and `95.5` (non-integer) fail.
2. **Existing & Build Checks**:
   - `node scripts/test-portal-limits.mjs`
   - `node scripts/test-cohort-lifecycle.mjs`
   - `node scripts/test-geo-apis.mjs`
   - `node scripts/test-schema-graph.js`
   - `node scripts/test-llms-endpoints.js`
   - `node scripts/verify-links.js`
   - `npm run lint`
   - `npm run build` (confirming `src/proxy.ts` + `<Suspense>` + `cacheComponents: true` compile and prerender with zero errors)
