# NIT7ER Student & Admin LMS Portal Implementation Plan (Phase 2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an authenticated, full-featured NIT7ER Student & Admin LMS Portal powered by Supabase (Auth + PostgreSQL + RLS + Private Storage) on Next.js 16 (`cacheComponents: true`), enabling vetted ongoing students (including private `SWE-100` students after Jan 28) to view Announcements, Online Class Links, Homework, Projects, submit URLs + bounded **4 MB** attachments, and track numeric grades & feedback — while giving Directors an Admin Console (`/portal/admin`) with an auto-synced `/apply` intake queue and 1-click vetting.

**Architecture:** Use `@supabase/ssr` with Next.js 16 `src/proxy.ts` scoped strictly to `/portal/:path*` and `/api/portal/:path*` (keeping all public marketing pages 100% static/PPR), wrap session-reading Server Components in `<Suspense>` for `cacheComponents: true` compliance, enforce **4 MB** + strict MIME/extension + URL + grade bounds in pure `src/lib/portal/limits.ts` shared across client and server Route Handlers, upload attachments via 3-step server-signed Supabase Storage URLs (deleting replaced files atomically so each student stores at most 1 file per assignment), and degrade gracefully to an actionable Setup Checklist when Supabase env vars are not yet set.

**Tech Stack:** Next.js 16.4.1 (`cacheComponents: true`, `src/proxy.ts`), React 19.3, TypeScript 5, Tailwind CSS v4, `@supabase/supabase-js`, `@supabase/ssr`, Node v24 `.mjs` test scripts.

---

## File Structure & Responsibilities

- **Modify `package.json`**: Add `@supabase/supabase-js` and `@supabase/ssr`.
- **Create `.env.example`**: Document `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PORTAL_ADMIN_EMAILS`, and optional `NEXT_PUBLIC_COHORT_DEADLINE_ISO`.
- **Create `supabase/migrations/20261223_portal_lms.sql`**: Complete idempotent SQL migration creating all 8 `portal_*` tables, helper functions, sign-up auto-vetting trigger, RLS policies, and the private `portal-submissions` storage bucket (`4194304` bytes = 4 MB limit).
- **Create `src/lib/portal/limits.ts`** & **`scripts/test-portal-limits.mjs`**: Pure zero-import inbound validation module (4 MB cap, extension/MIME allowlist, filename sanitizer, HTTP(S) URL check, text length & integer grade checks) + deterministic TDD suite.
- **Create `src/lib/portal/types.ts`**: Shared TypeScript interfaces for portal profiles, enrollments, sessions, assignments, submissions, announcements, and applications.
- **Create `src/lib/supabase/config.ts`, `client.ts`, `server.ts`, `admin.ts`**: Config guards (`isSupabaseConfigured`, `isSupabaseAdminConfigured`, `isBootstrapAdminEmail`) and typed browser/server/admin Supabase clients.
- **Create `src/lib/portal/auth.ts`**: Server-side `getPortalAuthContext()` using `supabase.auth.getUser()`, auto-bootstrapping `PORTAL_ADMIN_EMAILS`, and loading profile + active enrollments.
- **Create `src/proxy.ts`**: Next.js 16 Proxy refreshing Supabase cookies and handling `/portal` auth redirects cleanly.
- **Create `src/app/auth/callback/route.ts`**: Supabase email confirmation & password-reset code exchange route.
- **Modify `src/app/api/apply/route.ts`**: Persist accepted diagnostic intake submissions into `portal_applications` when Supabase service role is configured (graceful fallback otherwise).
- **Create Student Submission APIs**:
  - `src/app/api/portal/submissions/upload-url/route.ts`
  - `src/app/api/portal/submissions/route.ts`
  - `src/app/api/portal/submissions/[id]/download/route.ts`
- **Create Admin APIs**:
  - `src/app/api/portal/admin/applications/[id]/approve/route.ts`
  - `src/app/api/portal/admin/students/route.ts`
  - `src/app/api/portal/admin/sessions/route.ts` & `[id]/route.ts`
  - `src/app/api/portal/admin/assignments/route.ts` & `[id]/route.ts`
  - `src/app/api/portal/admin/announcements/route.ts` & `[id]/route.ts`
  - `src/app/api/portal/admin/submissions/[id]/route.ts`
- **Create Portal UI Pages & Components**:
  - `src/components/portal/PortalSetupGuide.tsx`
  - `src/components/portal/PortalAuthClient.tsx` & `src/app/portal/login/page.tsx`
  - `src/components/portal/StudentPortalClient.tsx` & `src/app/portal/page.tsx`
  - `src/components/portal/AdminConsoleClient.tsx` & `src/app/portal/admin/page.tsx`
- **Modify Site Navigation & Closed-Trial Gate**:
  - `src/components/layout/Navbar.tsx`, `src/components/layout/Footer.tsx`, `src/components/ui/CommandPalette.tsx`, `src/app/programs/[facultyId]/[programId]/page.tsx`

---

### Task 1: Dependencies, `.env.example`, and Supabase SQL Schema + RLS Migration

**Files:**
- Modify: `package.json` (via `npm install`)
- Create: `.env.example`
- Create: `supabase/migrations/20261223_portal_lms.sql`

- [ ] **Step 1: Install `@supabase/supabase-js` and `@supabase/ssr`**

Run (from `nit7er-academy/`):
```powershell
Set-Location "nit7er-academy"; npm install @supabase/supabase-js @supabase/ssr
```
Expected: Packages added cleanly to `package.json` and `package-lock.json` with exit code 0.

- [ ] **Step 2: Create `.env.example`**

Write `.env.example` documenting all required portal environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PORTAL_ADMIN_EMAILS`, `NEXT_PUBLIC_SITE_URL`, and optional `NEXT_PUBLIC_COHORT_DEADLINE_ISO`).

- [ ] **Step 3: Create `supabase/migrations/20261223_portal_lms.sql`**

Write the complete idempotent SQL migration:
- Tables: `portal_profiles`, `portal_preapproved_emails`, `portal_applications`, `portal_enrollments`, `portal_class_sessions`, `portal_assignments`, `portal_submissions` (with `file_size_bytes <= 4194304`), `portal_announcements`.
- Helper functions: `is_portal_admin()`, `is_vetted_student()`, `is_enrolled_in(text)`.
- Trigger: `handle_new_portal_user()` on `auth.users` insert (auto-vets and enrolls pre-approved emails).
- RLS policies on all 8 tables.
- Private Storage bucket `portal-submissions` with `file_size_limit = 4194304` (4 MB), strict `allowed_mime_types`, and folder-scoped Storage RLS policies.

- [ ] **Step 4: Commit**

```powershell
Set-Location "nit7er-academy"; git add package.json package-lock.json .env.example supabase/migrations/20261223_portal_lms.sql; if ($LASTEXITCODE -eq 0) { git commit -m "feat(portal): add Supabase packages, env template, and LMS database migration with 4MB RLS guardrails" }
```

---

### Task 2: TDD Inbound Guardrails (`limits.ts`) & Portal Types (`types.ts`)

**Files:**
- Create: `scripts/test-portal-limits.mjs`
- Create: `src/lib/portal/limits.ts`
- Create: `src/lib/portal/types.ts`

- [ ] **Step 1: Write failing unit tests in `scripts/test-portal-limits.mjs`**

Test:
- `PORTAL_LIMITS.MAX_FILE_SIZE_BYTES === 4 * 1024 * 1024` (4 MB)
- `validateUploadFile` accepts `4 * 1024 * 1024` bytes `.pdf` and `.zip`, rejects `4 * 1024 * 1024 + 1` bytes, rejects `0` bytes, rejects `.exe`/`.mp4`/`.svg`
- `sanitizeFilename` strips `../../secret/evil<script>.pdf` to safe lowercase/alphanumeric filename preserving `.pdf`
- `validateHttpUrl` accepts `https://github.com/nit7er/app`, rejects `javascript:alert(1)`, `data:text/html`, and URLs `> 500` chars
- `validateGradeScore` accepts `0`, `85`, `100` (for `maxScore = 100`), rejects `-1`, `101`, `85.5`, `NaN`
- `validateTextLength` rejects strings exceeding max length and empty required strings

- [ ] **Step 2: Run test to confirm RED failure**

Run: `node scripts/test-portal-limits.mjs`  
Expected: FAIL (`Cannot find module '../src/lib/portal/limits.ts'`).

- [ ] **Step 3: Implement `src/lib/portal/limits.ts` and `src/lib/portal/types.ts`**

Write clean zero-import `src/lib/portal/limits.ts` and strongly typed `src/lib/portal/types.ts`.

- [ ] **Step 4: Run test to confirm GREEN pass**

Run: `node scripts/test-portal-limits.mjs`  
Expected: `PASS: All 4 MB upload limits, filename sanitization, URL validation, and grade bounds verified.`

- [ ] **Step 5: Commit**

```powershell
Set-Location "nit7er-academy"; git add scripts/test-portal-limits.mjs src/lib/portal/limits.ts src/lib/portal/types.ts; if ($LASTEXITCODE -eq 0) { git commit -m "feat(portal): add TDD 4MB inbound guardrails, validators, and LMS TypeScript types" }
```

---

### Task 3: Supabase Client Layer, Auth Context, Next.js 16 `proxy.ts`, Callback & `/api/apply` Sync

**Files:**
- Create: `src/lib/supabase/config.ts`
- Create: `src/lib/supabase/client.ts`
- Create: `src/lib/supabase/server.ts`
- Create: `src/lib/supabase/admin.ts`
- Create: `src/lib/portal/auth.ts`
- Create: `src/proxy.ts`
- Create: `src/app/auth/callback/route.ts`
- Modify: `src/app/api/apply/route.ts`

- [ ] **Step 1: Create Supabase config & client helpers (`config.ts`, `client.ts`, `server.ts`, `admin.ts`)**

- `config.ts`: `isSupabaseConfigured()`, `isSupabaseAdminConfigured()`, `getBootstrapAdminEmails()`, `isBootstrapAdminEmail(email)`.
- `client.ts`: browser client via `createBrowserClient`.
- `server.ts`: cookie-aware server client via `createServerClient` + `await cookies()` with safe `try/catch` inside `setAll` for Server Component renders.
- `admin.ts`: service-role client with `autoRefreshToken: false, persistSession: false`.

- [ ] **Step 2: Create `src/lib/portal/auth.ts`**

Implement `getPortalAuthContext()`:
- Returns `{ configured: false, user: null, profile: null, enrollments: [] }` cleanly when `!isSupabaseConfigured()`.
- Uses `supabase.auth.getUser()` (never `getSession()`).
- Ensures `portal_profiles` exists (and if `isBootstrapAdminEmail(user.email)` & admin client is available, elevates `role = 'admin'` and `vetted = true`).
- Loads active `portal_enrollments` for the user.

- [ ] **Step 3: Create `src/proxy.ts` and `src/app/auth/callback/route.ts`**

- `src/proxy.ts`: `export async function proxy(request: NextRequest)` with `matcher: ['/portal/:path*', '/api/portal/:path*']`. Skips cleanly if `!isSupabaseConfigured()`. Refreshes auth cookies via `supabase.auth.getUser()`, redirects unauthenticated `/portal` & `/portal/admin` visitors to `/portal/login`, redirects authenticated `/portal/login` visitors to `/portal` (unless `?mode=reset` is present).
- `src/app/auth/callback/route.ts`: exchanges `code` param via `exchangeCodeForSession`, redirects to sanitized `next` path (must start with `/`, defaults to `/portal`).

- [ ] **Step 4: Enhance `src/app/api/apply/route.ts` to auto-sync applications to `portal_applications`**

When `isSupabaseAdminConfigured()`, insert `{ ref_code, full_name, email: email.trim().toLowerCase(), phone, faculty, program, program_id, program_code, experience, goals, portfolio_url, intake_type, status: 'pending' }` into `portal_applications` inside a non-blocking `try/catch` (logging on failure without failing the public intake response).

- [ ] **Step 5: Commit**

```powershell
Set-Location "nit7er-academy"; git add src/lib/supabase src/lib/portal/auth.ts src/proxy.ts src/app/auth/callback/route.ts src/app/api/apply/route.ts; if ($LASTEXITCODE -eq 0) { git commit -m "feat(portal): add Supabase SSR clients, Next.js 16 proxy, auth callback, and /api/apply intake sync" }
```

---

### Task 4: Student Submission & Signed Download Route Handlers (4 MB Guarded)

**Files:**
- Create: `src/app/api/portal/submissions/upload-url/route.ts`
- Create: `src/app/api/portal/submissions/route.ts`
- Create: `src/app/api/portal/submissions/[id]/download/route.ts`

- [ ] **Step 1: Create `POST /api/portal/submissions/upload-url`**

- Authenticates via `getPortalAuthContext()` (requires signed-in + `vetted` or `admin`).
- Validates `assignmentId`, looks up `portal_assignments` to verify the student has an active enrollment in `assignment.program_code` (or is admin).
- Validates `{ name, size, type }` via `validateUploadFile()` (**4 MB** max + strict extension/MIME allowlist).
- Builds scoped key `${user.id}/${assignmentId}/${Date.now()}-${sanitizedName}` and returns `createSignedUploadUrl(path)` (`{ path, token, sanitizedName }`).

- [ ] **Step 2: Create `POST /api/portal/submissions`**

- Authenticates via `getPortalAuthContext()` (requires vetted + enrolled in assignment's track, or admin).
- Validates `submissionUrl` (`validateHttpUrl`), `notes` (`validateTextLength`), and optional `filePath`/`fileName`/`fileSizeBytes`/`fileMimeType` (ensuring `filePath` starts with `${user.id}/${assignmentId}/` and passes `validateUploadFile`).
- Requires at least one of `submissionUrl`, `filePath`, or `notes`.
- Queries existing submission for `(assignment_id, user_id)`: if a previous `file_path` existed and is being replaced or cleared, deletes the old object from `portal-submissions` via `supabaseAdmin.storage.from('portal-submissions').remove([oldPath])`.
- Upserts `portal_submissions` (resetting `status: 'submitted'`, updating `submitted_at: now()`).

- [ ] **Step 3: Create `GET /api/portal/submissions/[id]/download`**

- Authenticates user; fetches submission by `id`; verifies requester is `submission.user_id` (and vetted) OR `role === 'admin'`.
- Returns a **60-second signed URL** via `supabaseAdmin.storage.from('portal-submissions').createSignedUrl(submission.file_path, 60, { download: submission.file_name })`.

- [ ] **Step 4: Commit**

```powershell
Set-Location "nit7er-academy"; git add src/app/api/portal/submissions; if ($LASTEXITCODE -eq 0) { git commit -m "feat(portal): add 4MB-guarded signed upload, submission upsert, and signed download APIs" }
```

---

### Task 5: Director / Admin Management API Routes

**Files:**
- Create: `src/app/api/portal/admin/applications/[id]/approve/route.ts`
- Create: `src/app/api/portal/admin/students/route.ts`
- Create: `src/app/api/portal/admin/sessions/route.ts`
- Create: `src/app/api/portal/admin/sessions/[id]/route.ts`
- Create: `src/app/api/portal/admin/assignments/route.ts`
- Create: `src/app/api/portal/admin/assignments/[id]/route.ts`
- Create: `src/app/api/portal/admin/announcements/route.ts`
- Create: `src/app/api/portal/admin/announcements/[id]/route.ts`
- Create: `src/app/api/portal/admin/submissions/[id]/route.ts`

- [ ] **Step 1: Create shared admin auth guard helper in `src/lib/portal/auth.ts` (`requirePortalAdmin()`)**

Returns `{ ok: true, user, profile, adminClient }` or `{ ok: false, response: NextResponse (401/403/503) }`.

- [ ] **Step 2: Implement Applications Approve & Students/Pre-Whitelist APIs**

- `POST /api/portal/admin/applications/[id]/approve`: Marks application `approved` (or `rejected` if `action === 'reject'`), upserts `portal_preapproved_emails` merging `programCode` into existing `program_codes`, and if a `portal_profiles` user already exists with that email, sets `vetted = true` and upserts active `portal_enrollments`.
- `POST /api/portal/admin/students`: Supports `action: 'preapprove'` (add/update `portal_preapproved_emails` + activate existing account if present), `action: 'delete_preapprove'`, and `action: 'update_student'` (update `vetted`, `role`, and sync active `program_codes` in `portal_enrollments`).

- [ ] **Step 3: Implement Sessions, Assignments, Announcements & Grading APIs**

- `sessions`: `POST` creates/updates session (validates title, `meetingUrl`, optional `recordingUrl`, `scheduledAt`, `durationMinutes`), `PATCH`/`DELETE` on `[id]` toggles `is_live` or deletes.
- `assignments`: `POST` creates assignment (`homework` | `project`, validates title, instructions, optional `resourceUrl`, `dueAt`, `maxScore`), `DELETE` on `[id]` deletes.
- `announcements`: `POST` creates announcement (optional `programCode` for track-scoped or `null` for studio-wide, validates title & body), `PATCH`/`DELETE` on `[id]` toggles pin or deletes.
- `submissions/[id]`: `PATCH` validates `score` against assignment `max_score` via `validateGradeScore`, validates `feedback` length and `status` (`reviewed` | `needs_revision`), saves `graded_at` and `graded_by`.

- [ ] **Step 4: Commit**

```powershell
Set-Location "nit7er-academy"; git add src/lib/portal/auth.ts src/app/api/portal/admin; if ($LASTEXITCODE -eq 0) { git commit -m "feat(portal): add admin APIs for application vetting, roster management, LMS content, and grading" }
```

---

### Task 6: Portal Auth UI (`/portal/login`), Setup Guide & Pending Verification Screen

**Files:**
- Create: `src/components/portal/PortalSetupGuide.tsx`
- Create: `src/components/portal/PortalAuthClient.tsx`
- Create: `src/app/portal/login/page.tsx`

- [ ] **Step 1: Create `src/components/portal/PortalSetupGuide.tsx`**

Clean branded card shown whenever Supabase env vars are missing, displaying the exact 4 env vars (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `PORTAL_ADMIN_EMAILS`) and the SQL migration path (`supabase/migrations/20261223_portal_lms.sql`).

- [ ] **Step 2: Create `src/components/portal/PortalAuthClient.tsx` and `src/app/portal/login/page.tsx`**

- Branded NIT7ER Academy portal login/sign-up/reset-password card with clear inline errors, success states, and password update mode (`?mode=reset`).
- `src/app/portal/login/page.tsx` wraps session check in `<Suspense>` for `cacheComponents: true`, renders `PortalSetupGuide` if unconfigured, or `PortalAuthClient` otherwise.

- [ ] **Step 3: Commit**

```powershell
Set-Location "nit7er-academy"; git add src/components/portal/PortalSetupGuide.tsx src/components/portal/PortalAuthClient.tsx src/app/portal/login/page.tsx; if ($LASTEXITCODE -eq 0) { git commit -m "feat(portal): add student portal login, sign-up, password reset, and setup guide" }
```

---

### Task 7: Vetted Student Portal Dashboard (`/portal`)

**Files:**
- Create: `src/components/portal/StudentPortalClient.tsx`
- Create: `src/app/portal/page.tsx`

- [ ] **Step 1: Create `src/components/portal/StudentPortalClient.tsx`**

Full branded NIT7ER Academy Student LMS experience:
- **Pending Verification View** (`!profile.vetted && profile.role !== 'admin'`): Clear status badge, student email, explanation that access unlocks once Director Abdullah approves their account & assigns their track, 1-tap WhatsApp verification button, and Sign Out button.
- **Vetted Student Workspace**:
  - Top bar with student greeting, cohort label, **Director Console** button (when `role === 'admin'`), and Sign Out button.
  - 4 Summary KPI cards: Enrolled Tracks, Upcoming/Live Classes, Submitted Work (`submitted / total`), and Average Grade (`%` across graded items).
  - **Enrolled Track Switcher** (resolving track metadata from internal `FACULTIES` so `SWE-100` renders with its full title & syllabus metadata even after Jan 28!).
  - **Announcements Panel** (pinned items highlighted in gold/sky).
  - **Online Class Links Section** (LIVE NOW pulse indicator, scheduled date/time, duration, primary **Join Class Link ↗** CTA, **Watch Recording ↗** button if posted, and session notes).
  - **Homework & Projects Section** (filter pills: All / Homework / Projects; due date, max score, instructions, resource link, current status pill, numeric score e.g. `92 / 100`, Director feedback card, signed-URL attachment download button, and collapsible inline **Submit / Update Work** form with URL input, notes textarea, and **4 MB** validated file picker using the 3-step signed upload flow + automatic previous-file replacement notice).

- [ ] **Step 2: Create `src/app/portal/page.tsx`**

Server Component wrapping an async `<PortalGate />` inside `<Suspense>`:
- Unconfigured → renders `<PortalSetupGuide />`.
- Unauthenticated → `redirect('/portal/login')`.
- Unvetted non-admin → renders `<StudentPortalClient>` in pending-verification mode with empty data arrays (zero leakage).
- Vetted student (or admin previewing) → loads enrolled track `sessions`, `assignments`, `submissions`, and scoped `announcements` from Supabase and renders `<StudentPortalClient>`.

- [ ] **Step 3: Commit**

```powershell
Set-Location "nit7er-academy"; git add src/components/portal/StudentPortalClient.tsx src/app/portal/page.tsx; if ($LASTEXITCODE -eq 0) { git commit -m "feat(portal): build vetted Student Portal dashboard with class links, homework, projects, 4MB uploads, and grades" }
```

---

### Task 8: Director / Admin Console (`/portal/admin`)

**Files:**
- Create: `src/components/portal/AdminConsoleClient.tsx`
- Create: `src/app/portal/admin/page.tsx`

- [ ] **Step 1: Create `src/components/portal/AdminConsoleClient.tsx`**

Clean 4-tab Director Console matching NIT7ER Academy's design system:
1. **Applications Queue (`/apply` Sync)**: Lists pending & processed diagnostic intakes with applicant details, track code selector, and **1-Click Approve & Pre-Whitelist** / **Reject** buttons.
2. **Students & Vetting**:
   - Pre-Whitelist Form (email, full name, multi-select checkboxes across all 13 internal tracks including `SWE-100`, role selector).
   - Active & Pending Pre-Approved List with remove action.
   - Registered Student Roster: toggle **Vetted** status, toggle **Admin** role, check/uncheck assigned tracks across all 13 internal tracks (including `SWE-100`), and click **Save Changes**.
3. **Content Manager**: Track selector (all 13 internal tracks including `SWE-100`, plus `Studio-Wide` for announcements) with create forms + live management lists for:
   - **Online Class Links** (toggle Live Now on/off, add recording URL, delete)
   - **Homework & Projects** (choose `homework` or `project`, title, instructions, due date, max score, resource URL, delete)
   - **Announcements** (title, body, pin toggle, delete)
4. **Grading Queue**: Filterable by track or `Pending Review`; displays student name, assignment, submitted URL link, **Download Attachment (Signed URL)** button (showing file name & KB/MB size), inline numeric score (`0..max_score`), status selector (`Reviewed` / `Needs Revision`), and Director feedback box with **Save Grade** button.

- [ ] **Step 2: Create `src/app/portal/admin/page.tsx`**

Server Component wrapped in `<Suspense>`:
- Unconfigured → renders `<PortalSetupGuide />`.
- Unauthenticated → `redirect('/portal/login')`.
- Not `admin` → `redirect('/portal')`.
- Admin → loads applications, profiles, enrollments, preapproved emails, sessions, assignments, announcements, and submissions via `supabaseAdmin`, rendering `<AdminConsoleClient>`.

- [ ] **Step 3: Commit**

```powershell
Set-Location "nit7er-academy"; git add src/components/portal/AdminConsoleClient.tsx src/app/portal/admin/page.tsx; if ($LASTEXITCODE -eq 0) { git commit -m "feat(portal): build Director Admin Console for applications, vetting, LMS content, and grading" }
```

---

### Task 9: Site Navigation Integration & Full Production Verification

**Files:**
- Modify: `src/components/layout/Navbar.tsx`
- Modify: `src/components/layout/Footer.tsx`
- Modify: `src/components/ui/CommandPalette.tsx`
- Modify: `src/app/programs/[facultyId]/[programId]/page.tsx`

- [ ] **Step 1: Wire `/portal` entry points across Navbar, Footer, CommandPalette, and the post-Jan-28 `SWE-100` closed-trial gate**

- `Navbar.tsx`: Add subtle **Student Portal** link in desktop actions and mobile menu drawer (keeping top-level `NAV_LINKS` uncluttered).
- `Footer.tsx`: Add **Student Portal Sign-In** link under Institutional Links.
- `CommandPalette.tsx`: Add `Student Portal (/portal)` and `Portal Sign-In (/portal/login)` search entries.
- `src/app/programs/[facultyId]/[programId]/page.tsx`: Update the `isExpiredTrial` gate CTA button so registered, vetted `SWE-100` students can click **Sign In to Student Portal →** (`/portal`) directly!

- [ ] **Step 2: Run complete verification suite**

Run (from `nit7er-academy/`):
```powershell
Set-Location "nit7er-academy"; node scripts/test-portal-limits.mjs; if ($LASTEXITCODE -eq 0) { node scripts/test-cohort-lifecycle.mjs }; if ($LASTEXITCODE -eq 0) { node scripts/test-geo-apis.mjs }; if ($LASTEXITCODE -eq 0) { node scripts/test-schema-graph.js }; if ($LASTEXITCODE -eq 0) { node scripts/test-llms-endpoints.js }; if ($LASTEXITCODE -eq 0) { node scripts/verify-links.js }; if ($LASTEXITCODE -eq 0) { node scripts/verify-assets.js }; if ($LASTEXITCODE -eq 0) { npm run lint }; if ($LASTEXITCODE -eq 0) { npm run build }
```
Expected: ALL 7 Node verification scripts PASS, `npm run lint` exits 0 with zero errors/warnings, and `npm run build` succeeds cleanly with Next.js 16 `cacheComponents: true` + `src/proxy.ts`!

- [ ] **Step 3: Commit**

```powershell
Set-Location "nit7er-academy"; git add src/components/layout/Navbar.tsx src/components/layout/Footer.tsx src/components/ui/CommandPalette.tsx "src/app/programs/[facultyId]/[programId]/page.tsx"; if ($LASTEXITCODE -eq 0) { git commit -m "feat(portal): wire Student Portal navigation links and SWE-100 enrolled-student portal gate" }
```
